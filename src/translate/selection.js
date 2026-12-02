// Run only when the user opens the translator from the toolbar.
(() => {
  const blockSelector = "p, li, td, th, h1, h2, h3, h4, summary, label, button, a, blockquote";
  const compact = text => (text || "").replace(/\s+/g, " ").trim();

  function nearby(range, before) {
    const node = before ? range.startContainer : range.endContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const block = element.closest(blockSelector) || element;
    const part = document.createRange();
    part.selectNodeContents(block);
    if (before) part.setEnd(node, range.startOffset);
    else part.setStart(node, range.endOffset);
    const inside = compact(part.toString());
    const sibling = before ? block.previousElementSibling : block.nextElementSibling;
    const neighbor = compact(sibling?.innerText);
    const text = before ? [neighbor, inside].join(" ") : [inside, neighbor].join(" ");
    return before ? text.trim().slice(-240) : text.trim().slice(0, 240);
  }

  function pageType() {
    const [, owner, , area, , section] = location.pathname.split("/");
    if (owner === "search") return "GitHub search";
    if (area === "pull") return section === "files" ? "Pull request diff" : "Pull request review";
    return ({
      issues: "GitHub issue", discussions: "GitHub discussion", actions: "GitHub Actions workflow",
      releases: "GitHub release", blob: "Repository file", commit: "Git commit", tree: "Repository directory"
    })[area] || "GitHub repository";
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== "ghe-translation-selection" || sender.id !== chrome.runtime.id) return;
    const selection = getSelection();
    const text = selection?.toString().trim();
    if (!text || !selection.rangeCount) {
      reply(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const topics = Array.from(document.querySelectorAll("a.topic-tag"), link => link.textContent.trim()).slice(0, 3);
    const domain = [document.title, ...topics].filter(Boolean).join(" · ");
    reply({ text, context: {
      pageType: pageType(), domain: domain.slice(0, 180), before: nearby(range, true), after: nearby(range, false)
    } });
  });
})();
