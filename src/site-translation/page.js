(() => {
  const panel = document.createElement("details");
  panel.id = "ghe-site-translation";
  panel.translate = false;
  const summary = document.createElement("summary");
  summary.className = "ghe-button";
  summary.textContent = "Translate page";
  const form = document.createElement("form");
  const label = document.createElement("label");
  label.textContent = "Translate to";
  const languages = document.createElement("select");
  const apply = document.createElement("button");
  apply.textContent = "Translate";
  apply.className = "ghe-button";
  apply.disabled = true;
  const restore = document.createElement("button");
  restore.type = "button";
  restore.textContent = "Show original";
  restore.hidden = true;
  const reloadPage = document.createElement("button");
  reloadPage.type = "button";
  reloadPage.textContent = "Reload GitHub page";
  reloadPage.className = "ghe-button";
  reloadPage.hidden = true;
  const status = document.createElement("output");
  status.setAttribute("aria-live", "polite");
  label.append(languages);
  form.append(label, apply, restore, status, reloadPage);
  panel.append(summary, form);

  const excluded = ["script", "style", "template", "noscript", "pre", "code", "kbd", "samp", "svg",
    "input", "textarea", "select", "[role='textbox']", "[contenteditable]:not([contenteditable='false'])",
    "[hidden]", "[inert]", "[aria-hidden='true']", "[translate='no']", ".notranslate",
    ".sr-only", ".visually-hidden", ".react-directory-filename-cell", "[itemprop='name']",
    "[data-testid='result-repo-name']", "a[href*='/releases/download/']"].join(",");
  const setting = "ghe-page-target";
  let loadingLanguages = false;
  let session;

  function mount() {
    if (!document.body || panel.parentNode === document.body) return;
    document.body.append(panel);
    if (session) observeBody(session);
  }

  function connectionLost(error) {
    return !globalThis.chrome?.runtime?.id || error?.message === "Extension context invalidated.";
  }

  function showDisconnected() {
    showOriginal();
    apply.disabled = true;
    languages.disabled = true;
    status.textContent = "The extension connection ended. Reload this GitHub page to reconnect.";
    reloadPage.hidden = false;
  }

  async function populateLanguages() {
    if (!panel.open) return;
    if (connectionLost()) return showDisconnected();
    if (loadingLanguages || languages.length) return;
    loadingLanguages = true;
    try {
      const supported = await chrome.runtime.sendMessage({ type: "ghe-page-language-list" });
      if (!supported?.length) throw new Error("Translation unavailable");
      const preference = (await chrome.storage.local.get(setting))[setting];
      const names = new Intl.DisplayNames(navigator.languages, { type: "language" });
      const choices = supported.map(code => new Option(names.of(code), code));
      choices.sort((left, right) => left.text.localeCompare(right.text));
      languages.append(...choices);
      const browser = navigator.language;
      languages.value = [preference, browser, /^zh(?:-CN|-Hans)?$/i.test(browser) ? "zh-Hans" :
        browser.split("-")[0], "en"].find(code => supported.includes(code));
      apply.disabled = false;
      status.textContent = "";
    } catch (error) {
      if (connectionLost(error)) showDisconnected();
      else status.textContent = "Page translation is unavailable. Close and reopen to retry.";
    } finally {
      loadingLanguages = false;
    }
  }

  function consider(state, node) {
    const parent = node.parentElement;
    if (!parent?.isConnected || parent.closest(excluded) || !/\p{L}/u.test(node.data)) return;
    if (!parent.getClientRects().length && getComputedStyle(parent).display !== "contents") return;
    if (getComputedStyle(parent).visibility !== "visible") return;
    if (state.seen.get(node) === node.data) return;
    state.failed.delete(node);
    const previous = state.originals.get(node);
    if (previous && previous.translation !== node.data) state.originals.delete(node);
    state.pending.add(node);
  }

  function scan(state, root) {
    if (root.nodeType === Node.TEXT_NODE) return consider(state, root);
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return node.matches(excluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) consider(state, node);
  }

  function parts(text) {
    const chunks = [];
    while (text.length > 2200) {
      let end = text.lastIndexOf(" ", 2200);
      if (end < 1000) end = /[\uD800-\uDBFF]/u.test(text[2199]) ? 2199 : 2200;
      chunks.push(text.slice(0, end));
      text = text.slice(end);
    }
    chunks.push(text);
    return chunks;
  }

  async function flush(state) {
    if (state.running || !state.pending.size || state !== session) return;
    state.running = true;
    apply.disabled = true;
    status.textContent = "Translating on this device. First use may download language files.";
    while (state === session && state.pending.size) {
      const entries = [];
      for (const node of state.pending) {
        state.pending.delete(node);
        if (!node.isConnected || node.parentElement.closest(excluded)) continue;
        const original = node.data;
        const language = node.parentElement.closest("[lang]:not(html)")?.lang.slice(0, 45) || "";
        const chunks = parts(original);
        state.seen.set(node, original);
        entries.push({ node, original, chunks, language });
        if (entries.length === 32) break;
      }

      const items = entries.flatMap(entry => entry.chunks.map(text => ({ text: text.trim(), language: entry.language })));
      const results = [];
      for (let start = 0; start < items.length && state === session; start += 32) {
        const batch = items.slice(start, start + 32);
        let output;
        try {
          output = await chrome.runtime.sendMessage({ type: "ghe-page-translate", target: state.target,
            declared: document.documentElement.lang, items: batch });
        } catch (error) {
          if (state === session && connectionLost(error)) return showDisconnected();
        }
        results.push(...(output?.length === batch.length ? output : batch.map(() => null)));
      }
      if (state !== session) return;

      let offset = 0;
      for (const { node, original, chunks } of entries) {
        const output = results.slice(offset, offset + chunks.length);
        offset += chunks.length;
        if (!node.isConnected || node.data !== original || node.parentElement.closest(excluded)) continue;
        if (output.some(text => typeof text !== "string")) {
          state.failed.add(node);
          continue;
        }
        const translation = chunks.map((chunk, index) => chunk.trim() ?
          chunk.replace(/\S[\s\S]*\S|\S/u, () => output[index]) : chunk).join("");
        if (translation === original) continue;
        state.originals.set(node, { original, translation });
        state.seen.set(node, translation);
        node.data = translation;
      }
    }
    state.running = false;
    apply.disabled = false;
    const remaining = [...state.failed].some(node => node.isConnected);
    status.textContent = remaining ? "Some text is still in the original language. You can retry." :
      (state.originals.size ? "Page translated." : "No translation needed.");
    apply.textContent = remaining ? "Retry" : "Translate";
  }

  const mountObserver = new MutationObserver(mount);
  mountObserver.observe(document.documentElement, { childList: true });
  mount();
  window.addEventListener("pageshow", mount);

  function showOriginal() {
    const previous = session;
    if (!previous) return;
    session = undefined;
    previous.observer.disconnect();
    for (const [node, { original, translation }] of previous.originals) {
      if (node.data === translation) node.data = original;
    }
    apply.disabled = false;
    apply.textContent = "Translate";
    restore.hidden = true;
    status.textContent = "";
  }

  function start(target) {
    showOriginal();
    const state = { target, seen: new WeakMap(), originals: new Map(), pending: new Set(), failed: new Set() };
    session = state;
    restore.hidden = false;
    state.observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") consider(state, record.target);
        else if (record.type === "attributes") scan(state, record.target);
        else for (const node of record.addedNodes) scan(state, node);
      }
      for (const node of state.originals.keys()) if (!node.isConnected) state.originals.delete(node);
      for (const node of state.failed) if (!node.isConnected) state.failed.delete(node);
      void flush(state);
    });
    observeBody(state);
  }

  function observeBody(state) {
    state.observer.disconnect();
    state.observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ["hidden", "open", "aria-hidden", "class", "translate", "lang"] });
    scan(state, document.body);
    void flush(state);
  }

  async function saveTarget(target) {
    try {
      await chrome.storage.local.set({ [setting]: target });
    } catch (error) {
      if (connectionLost(error)) showDisconnected();
    }
  }

  restore.addEventListener("click", showOriginal);
  reloadPage.addEventListener("click", () => window.location.reload());
  panel.addEventListener("toggle", populateLanguages);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (connectionLost()) return showDisconnected();
    const target = languages.value;
    if (!target || apply.disabled) return;
    void saveTarget(target);
    if (session?.target !== target || !session.failed.size) return start(target);
    for (const node of session.failed) {
      session.seen.delete(node);
      consider(session, node);
    }
    void flush(session);
  });
  languages.addEventListener("change", () => { apply.textContent = "Translate"; });
  panel.addEventListener("keydown", event => {
    if (!panel.open || event.key !== "Escape") return;
    panel.open = false;
    summary.focus();
  });
})();
