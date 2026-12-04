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
    const picker = document.getElementById("ref-picker-repos-header-ref-selector");
    const tag = picker?.getAttribute("aria-label")?.match(/^(.+) tag$/)?.[1];
    const tail = decodeURIComponent(code[1]);
    if (tag && (tail === tag || tail.startsWith(tag + "/"))) return tag.replace(/^refs\/tags\//, "");
    if (tag && (tail === "refs/tags/" + tag || tail.startsWith("refs/tags/" + tag + "/"))) return tag;
  }

  async function deviceArchitecture() {
    try {
      const info = await navigator.userAgentData?.getHighEntropyValues(["architecture", "bitness", "wow64"]);
      if (!info || info.wow64 || !["32", "64"].includes(info.bitness)) return "";
      if (info.architecture === "x86") return info.bitness === "64" ? "x64" : "x86";
      if (info.architecture === "arm") return info.bitness === "64" ? "arm64" : "arm";
    } catch { /* Architecture hints are optional. */ }
    return "";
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

  function alternateLinks(repository, tag, { source, official }) {
    const base = `/${repository.owner}/${repository.repo}`;
    const links = [];
    if (official) links.push({ href: official.href, label: "Official downloads" });
    if (source) {
      const ref = tag ? "refs/tags/" + tag.split("/").map(encodeURIComponent).join("/") : "HEAD";
      links.push({ href: `${base}/archive/${ref}.zip`, label: "Source code (ZIP)", download: true });
    }
    links.push({ href: `${base}/releases`, label: "All releases on GitHub" });
    return links;
  }

  async function saveScript(choice, dialog, status) {
    if (dialog.hasAttribute("aria-busy")) return;
    dialog.setAttribute("aria-busy", "true");
    const path = location.pathname;
    status.hidden = false;
    status.textContent = "Preparing download…";
    try {
      const response = await fetch(choice.url.href, { credentials: "omit", signal: AbortSignal.timeout(20000) });
      const finalUrl = safeUrl(response.url);
      if (response.status !== 200 || !["github.com", "raw.githubusercontent.com"].includes(finalUrl?.hostname)) throw new Error();
      const bytes = await GHESelection.readBytes(response, 1024 * 1024, "This script is larger than 1 MiB.");
      if (!bytes.length || GHESelection.isLfsPointer(bytes)) throw new Error();
      if (panel !== dialog || location.pathname !== path) return;
      GHESelection.save(new Blob([bytes]), choice.name);
      closePanel(true);
    } catch (error) {
      status.textContent = error.message === "This script is larger than 1 MiB." ? error.message :
        "The file could not be downloaded. Select it to try again.";
    } finally {
      dialog.removeAttribute("aria-busy");
    }
  }

  function showPanel(message, group, alternatives) {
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
    status.hidden = !message;
    status.textContent = message || "";
    dialog.append(header, status);

    function fileList(choices) {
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
      return list;
    }
    if (group) {
      const version = document.createElement("p");
      version.textContent = group.tag + (group.latest ? " · Latest" : group.prerelease ? " · Pre-release" : "");
      dialog.append(version);
      const [first] = group.choices;
      const matches = group.choices.length === 1 || first.kind === "script" ? group.choices :
        group.choices.filter(choice => choice.rank > 0 && choice.rank === first.rank);
      const preferred = matches.slice(0, 5);
      if (preferred.length) dialog.append(fileList(preferred));
      const other = group.choices.filter(choice => !preferred.includes(choice));
      if (other.length || group.allFiles) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = preferred.length ? "Other files" : "Available files";
        details.append(summary);
        details.addEventListener("toggle", () => {
          if (!details.open || details.childElementCount > 1) return;
          if (other.length) details.append(fileList(other));
          if (group.allFiles) {
            const all = document.createElement("a");
            all.href = group.allFiles;
            all.textContent = "View all files on GitHub";
            details.append(all);
          }
        });
        dialog.append(details);
      }
    }
    for (const { href, label, download } of alternatives) {
      const link = download ? downloadLink(href, "") : document.createElement("a");
      if (!download) {
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      link.textContent = label;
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
    let tag;
    try {
      tag = visibleTag(path);
      const arch = await deviceArchitecture();
      if (!current()) return;
      const query = {
        type: "quick-download", ...repository, tag, arch, os: navigator.userAgentData?.platform || navigator.platform
      };
      let result = await chrome.runtime.sendMessage(query).catch(() => null);
      if (!current()) return;
      if (!result || result.error || result.notice) {
        const web = await GHEReleasePage.find(query).catch(() => null);
        if (web && (!result?.groups?.length || web.groups.length || web.official || !web.notice)) result = web;
      }
      if (!current()) return;
      if (!result || result.error) throw new Error();
      const groups = [];
      for (const group of result.groups) {
        const choices = [];
        for (const asset of group.choices) {
          const url = safeUrl(asset.url);
          const kind = assetKind(url, repository);
          if (kind && asset.name) choices.push({ ...asset, url, kind });
        }
        const allFiles = group.moreFiles ? `/${repository.owner}/${repository.repo}/releases/tag/${GHEWeb.encodePath(group.tag)}` : null;
        if (choices.length) groups.push({ ...group, choices, allFiles });
      }
      const direct = groups[0]?.choices.find(choice => choice.kind === "release" && choice.url.href === result.direct);
      if (direct) {
        downloadLink(direct.url.href, direct.name).click();
        return;
      }
      const official = safeUrl(result.official?.url);
      const source = result.source || (!groups.length && !official);
      const alternatives = alternateLinks(repository, result.sourceTag, { source, official });
      showPanel(result.notice, groups[0], alternatives);
    } catch {
      if (current()) showPanel("Could not check releases. Try again.", null,
        alternateLinks(repository, tag, { source: true }));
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
