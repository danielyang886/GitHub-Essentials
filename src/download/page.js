(() => {
  "use strict";

  const buttonId = "ghe-quick-download";
  const panelId = "ghe-download-panel";
  let mount, button, panel;
  let pagePath;
  let revision = 0;
  let scheduled = false;

  function currentRepository() {
    const name = document.head.querySelector('meta[name="octolytics-dimension-repository_nwo"]')?.content;
    const [, owner, repo] = location.pathname.split("/");
    if (!name || name.toLowerCase() !== `${owner}/${repo}`.toLowerCase()) return null;
    return { owner, repo };
  }

  function visibleTag(path) {
    const release = path.match(/^\/[^/]+\/[^/]+\/releases\/tag\/(.+?)\/?$/);
    if (release) return decodeURIComponent(release[1]);
    const code = path.match(/^\/[^/]+\/[^/]+\/(?:tree|blob)\/(.+)/);
    if (!code) return;
    const data = document.querySelector('script[data-target="react-app.embeddedData"]');
    if (!data) return;
    try {
      const { payload } = JSON.parse(data.textContent);
      const ref = (payload?.codeViewTreeRoute || payload?.codeViewBlobLayoutRoute)?.refInfo;
      const tail = decodeURIComponent(code[1]);
      if (ref?.refType === "tag" && (tail === ref.name || tail.startsWith(ref.name + "/"))) return ref.name;
    } catch { /* Repository pages can use other layouts. */ }
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url;
    } catch { /* An invalid URL cannot be offered for download. */ }
    return null;
  }

  function assetKind(url, repository) {
    if (url?.hostname !== "github.com") return null;
    const [, owner, repo, area, action, ...rest] = url.pathname.split("/");
    if (owner?.toLowerCase() !== repository.owner.toLowerCase() || repo?.toLowerCase() !== repository.repo.toLowerCase()) return null;
    if (area === "releases" && action === "download" && rest.length >= 2) return "release";
    if (area === "raw" && action && rest.length) return "script";
    return null;
  }

  function closePanel(restoreFocus = false) {
    panel?.remove();
    panel = null;
    button?.setAttribute("aria-expanded", "false");
    if (restoreFocus) button?.focus({ preventScroll: true });
  }

  function downloadLink(href, name) {
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    link.dataset.turbo = "false";
    return link;
  }

  async function saveScript(choice, dialog, status) {
    if (dialog.hasAttribute("aria-busy")) return;
    dialog.setAttribute("aria-busy", "true");
    const path = location.pathname;
    status.textContent = "Preparing download…";
    try {
      const response = await fetch(choice.url.href, { credentials: "omit", signal: AbortSignal.timeout(20000) });
      const finalUrl = safeUrl(response.url);
      if (!response.ok || !["github.com", "raw.githubusercontent.com"].includes(finalUrl?.hostname)) throw new Error();
      const blob = await response.blob();
      if (panel !== dialog || location.pathname !== path) return;
      GHESelection.save(blob, choice.name);
      closePanel(true);
    } catch {
      status.textContent = "The file could not be downloaded. Select it to try again.";
    } finally {
      dialog.removeAttribute("aria-busy");
    }
  }

  function showPanel(message, groups = [], official = null, releases = null) {
    closePanel();
    const dialog = document.createElement("section");
    dialog.id = panelId;
    dialog.dataset.turboTemporary = "";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-labelledby", panelId + "-title");
    dialog.tabIndex = -1;

    const header = document.createElement("div");
    header.className = "ghe-download-heading";
    const title = document.createElement("h2");
    title.id = panelId + "-title";
    title.textContent = "Quick Download";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "ghe-button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close Quick Download");
    close.addEventListener("click", () => closePanel(true));
    header.append(title, close);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = message;
    dialog.append(header, status);

    for (const group of groups) {
      const details = document.createElement("details");
      details.open = group === groups[0];
      const summary = document.createElement("summary");
      summary.textContent = group.tag + (group.prerelease ? " (pre-release)" : "");
      if (group.latest) {
        const latest = document.createElement("span");
        latest.className = "ghe-latest";
        latest.textContent = "Latest";
        summary.append(" ", latest);
      }
      const list = document.createElement("ul");
      for (const choice of group.choices) {
        const item = document.createElement("li");
        const link = downloadLink(choice.url.href, choice.name);
        link.textContent = choice.name;
        if (choice.kind === "script") {
          link.addEventListener("click", event => {
            event.preventDefault();
            saveScript(choice, dialog, status);
          });
        }
        item.append(link);
        if (choice.platform) {
          const label = document.createElement("span");
          label.className = "ghe-platform";
          label.textContent = choice.platform;
          item.append(label);
        }
        list.append(item);
      }
      details.append(summary, list);
      if (group.allFiles) {
        const all = document.createElement("a");
        all.href = group.allFiles;
        all.textContent = "View all files on GitHub";
        details.append(all);
      }
      dialog.append(details);
    }
    for (const url of [official, releases].filter(Boolean)) {
      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = url === releases ? "Browse all releases on GitHub" : `Official downloads on ${url.hostname}`;
      dialog.append(link);
    }
    document.body.append(dialog);
    panel = dialog;
    button.setAttribute("aria-expanded", "true");
    dialog.focus({ preventScroll: true });
  }

  async function quickDownload() {
    if (panel) return closePanel(true);
    const repository = currentRepository();
    if (!repository || button.hasAttribute("aria-busy")) return;
    const path = location.pathname;
    const request = ++revision;
    const current = () => revision === request && path === location.pathname && button;
    button.setAttribute("aria-busy", "true");
    button.textContent = "Checking…";
    try {
      const tag = visibleTag(path);
      const result = await chrome.runtime.sendMessage({
        type: "quick-download", ...repository, tag, os: navigator.userAgentData?.platform || navigator.platform
      });
      if (!current()) return;
      if (!result || result.error) {
        showPanel(result?.error || "GitHub could not be reached. Try again.");
        return;
      }
      const groups = [];
      for (const group of result.groups) {
        const choices = [];
        for (const asset of group.choices) {
          const url = safeUrl(asset.url);
          const kind = assetKind(url, repository);
          if (kind && asset.name) choices.push({ ...asset, url, kind });
        }
        const allFiles = group.moreFiles ? `/${repository.owner}/${repository.repo}/releases/tag/${encodeURIComponent(group.tag)}` : null;
        if (choices.length) groups.push({ ...group, choices, allFiles });
      }
      const only = groups[0]?.choices[0];
      if (result.direct && groups.length === 1 && groups[0].choices.length === 1 && only.kind === "release") {
        downloadLink(only.url.href, only.name).click();
        return;
      }
      const official = safeUrl(result.official?.url);
      const releases = result.more ? new URL(`/${repository.owner}/${repository.repo}/releases`, location.origin) : null;
      let prompt = "Choose a file to download.";
      if (!groups.length) {
        if (official) prompt = "The project provides an official download page.";
        else if (releases) prompt = "Check the remaining releases for downloadable files.";
        else prompt = `No downloadable product or official download page was found${tag ? " for " + tag : ""}.`;
      }
      if (result.notice) prompt = groups.length || official ? prompt + " " + result.notice : result.notice;
      showPanel(prompt, groups, official, releases);
    } catch {
      if (current()) showPanel("Quick Download could not complete the request. Refresh the page and try again.");
    } finally {
      if (current()) {
        button.removeAttribute("aria-busy");
        button.textContent = "Quick Download";
      }
    }
  }

  function unmount() {
    ++revision;
    closePanel();
    mount?.remove();
    mount = button = null;
    pagePath = null;
  }

  function syncPage() {
    scheduled = false;
    if (mount?.isConnected && pagePath === location.pathname) return;
    if (pagePath !== location.pathname) {
      unmount();
      pagePath = location.pathname;
    }
    if (!currentRepository()) return;
    const actions = document.querySelector('[data-testid="repo-header-actions"], .pagehead-actions');
    const target = actions || document.getElementById("repo-content-pjax-container");
    if (!target) return;
    // GitHub may replace its header while a request is in flight on the same page.
    if (mount) {
      target.prepend(mount);
      return;
    }
    mount = document.createElement(actions?.matches("ul,ol") ? "li" : "div");
    mount.dataset.turboTemporary = "";
    if (!actions) mount.className = "ghe-download-row";
    button = document.createElement("button");
    button.type = "button";
    button.className = "ghe-button";
    button.id = buttonId;
    button.textContent = "Quick Download";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", panelId);
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", quickDownload);
    mount.append(button);
    target.prepend(mount);
  }

  function scheduleSync() {
    if (scheduled || (pagePath === location.pathname && mount?.isConnected)) return;
    scheduled = true;
    requestAnimationFrame(syncPage);
  }

  document.addEventListener("turbo:before-cache", unmount);
  for (const event of ["turbo:load", "turbo:render", "turbo:frame-load", "pjax:end"]) {
    document.addEventListener(event, scheduleSync);
  }
  window.addEventListener("popstate", scheduleSync);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && panel && (panel.contains(document.activeElement) || document.activeElement === button)) {
      event.stopPropagation();
      closePanel(true);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (panel && !panel.contains(event.target) && !mount?.contains(event.target)) closePanel();
  });
  new MutationObserver(scheduleSync).observe(document.documentElement, { childList: true, subtree: true });
  syncPage();
})();
