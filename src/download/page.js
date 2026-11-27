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

  async function getPlatform() {
    const hints = navigator.userAgentData;
    const source = hints?.platform || navigator.userAgent;
    let os = "";
    if (/iphone|ipad|ipod|ios/i.test(source) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) os = "ios";
    else if (/android/i.test(source)) os = "android";
    else if (/chrome\s?os|cros/i.test(source)) os = "chromeos";
    else if (/windows/i.test(source)) os = "windows";
    else if (/mac/i.test(source)) os = "macos";
    else if (/linux/i.test(source)) os = "linux";

    let arch = "";
    // The reduced user-agent string can report Intel on ARM hardware.
    try {
      const { architecture, bitness } = await hints.getHighEntropyValues(["architecture", "bitness"]);
      if (architecture === "arm64" || (architecture === "arm" && bitness === "64")) arch = "arm64";
      if (architecture === "arm" && bitness === "32") arch = "arm";
      if (architecture === "x86_64" || (architecture === "x86" && bitness === "64")) arch = "x64";
      if (architecture === "x86" && bitness === "32") arch = "x86";
    } catch {
      // Browsers may withhold client hints. Leave the architecture unknown.
    }
    return { os, arch };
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

  function startDownload(href, name) {
    const link = downloadLink(href, name);
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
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
      const objectUrl = URL.createObjectURL(blob);
      startDownload(objectUrl, choice.name);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      closePanel(true);
    } catch {
      status.textContent = "The file could not be downloaded. Select it to try again.";
    } finally {
      dialog.removeAttribute("aria-busy");
    }
  }

  function showPanel(message, choices = [], official = null) {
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
    close.textContent = "×";
    close.setAttribute("aria-label", "Close Quick Download");
    close.addEventListener("click", () => closePanel(true));
    header.append(title, close);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = message;
    dialog.append(header, status);

    if (choices.length) {
      const list = document.createElement("ul");
      for (const choice of choices) {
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
        list.append(item);
      }
      dialog.append(list);
    }
    if (official) {
      const link = document.createElement("a");
      link.href = official.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `Official downloads on ${official.hostname}`;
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
      const message = { type: "quick-download", ...repository, platform: await getPlatform() };
      if (!current()) return;
      message.tag = visibleTag(path);
      const result = await chrome.runtime.sendMessage(message);
      if (!current()) return;
      if (!result || result.error) {
        showPanel(result?.error || "GitHub could not be reached. Try again.");
        return;
      }
      const choices = [];
      for (const asset of result.choices) {
        const url = safeUrl(asset.url);
        const kind = assetKind(url, repository);
        if (kind && typeof asset.name === "string" && asset.name) choices.push({ name: asset.name, url, kind });
      }
      if (result.direct && result.choices.length === 1 && choices[0]?.kind === "release") {
        startDownload(choices[0].url.href, choices[0].name);
        return;
      }
      const version = result.tag ? ` for ${result.tag}` : "";
      const prompt = choices.length ? `Choose a download${version}.` : `No matching download was found${version}.`;
      showPanel(prompt, choices, safeUrl(result.official?.url));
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
