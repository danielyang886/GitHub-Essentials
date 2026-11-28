(() => {
  "use strict";

  const cellSelector = ".react-directory-row .react-directory-filename-cell";
  let page = location.pathname;
  let job, notice, returnFocus;

  function setStatus(message) {
    if (!notice) {
      notice = document.createElement("div");
      notice.className = "ghe-selection-notice";
      notice.dataset.turboTemporary = "";
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "ghe-button";
      dismiss.textContent = "×";
      dismiss.setAttribute("aria-label", "Dismiss download message");
      dismiss.onclick = () => { notice.remove(); returnFocus?.focus({ preventScroll: true }); };
      notice.append(status, dismiss);
    }
    if (!notice.isConnected) document.body.append(notice);
    notice.firstElementChild.textContent = message;
  }

  function resetPage() {
    job?.abort();
    notice?.remove();
    job = returnFocus = null;
    page = location.pathname;
  }

  function rowTarget(link) {
    if (!link || link.origin !== location.origin) return null;
    const row = link.pathname.match(/^\/([^/]+)\/([^/]+)\/(tree|blob)\/(.+)$/);
    const listing = location.pathname.match(/^\/([^/]+)\/([^/]+)(?:\/tree\/(.+?))?\/?$/);
    if (!row || !listing || row[1].toLowerCase() !== listing[1].toLowerCase() ||
        row[2].toLowerCase() !== listing[2].toLowerCase()) return null;
    return { owner: row[1], repo: row[2], kind: row[3] === "tree" ? "folder" : "file",
      tail: row[4], directory: listing[3] || "" };
  }

  function displayedItem({ owner, repo, kind, tail, directory }, name) {
    const item = decodeURIComponent(tail);
    const current = decodeURIComponent(directory);
    const picker = document.getElementById("ref-picker-repos-header-ref-selector");
    const label = picker?.getAttribute("aria-label")?.match(/^(.+) (branch|tag)$/);
    const base = `/${owner}/${repo}/tree/`;
    // The GitHub breadcrumb marks the end of the ref, even when its name contains slashes.
    const root = [...document.querySelectorAll('a[data-testid="breadcrumbs-repo-link"]')]
      .map(link => link.origin === location.origin && decodeURIComponent(link.pathname))
      .find(path => path && path.startsWith(base) && item.startsWith(path.slice(base.length) + "/"));
    const named = label && item.startsWith(label[1] + "/") ? label[1] : "";
    const rowRef = !current && name && item.endsWith("/" + name) ? item.slice(0, -name.length - 1) : "";
    const ref = root?.slice(base.length) || named || rowRef || decodeURIComponent(tail.split("/", 1)[0]);
    const path = item.slice(ref.length + 1);
    // GitHub normalizes HEAD and short commits to a full ID in its row links.
    const routeRef = current.split("/", 1)[0];
    const alias = /^[a-f0-9]{40}$/i.test(ref) && (routeRef === "HEAD" ||
      (/^[a-f0-9]{4,39}$/i.test(routeRef) && ref.startsWith(routeRef.toLowerCase())));
    const shown = alias ? ref + current.slice(routeRef.length) : current;
    if (!item.startsWith(ref + "/") || (shown && shown !== ref &&
        !(shown.startsWith(ref + "/") && item.startsWith(shown + "/")))) {
      throw new Error("This file or folder is unavailable at the current version.");
    }
    const namespace = ref === named && !/^refs\/(?:heads|tags)\//.test(ref) ?
      (label[2] === "tag" ? "refs/tags/" : "refs/heads/") : "";
    return { owner, repo, kind, path, ref: namespace + ref };
  }

  async function start(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const link = button.parentElement.querySelector("a[href]");
    const target = rowTarget(link);
    if (!target || button.hasAttribute("aria-busy")) return;
    if (page !== location.pathname) resetPage();
    if (job) {
      setStatus("A download is in progress. Wait for it to finish, then select the next item.");
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    job = controller;
    returnFocus = button;
    button.setAttribute("aria-busy", "true");
    setStatus("Preparing download…");
    try {
      const item = displayedItem(target, link.title);
      await GHESelection.download(item, signal, message => { if (!signal.aborted) setStatus(message); });
      if (!signal.aborted) setStatus("Download started.");
    } catch (error) {
      if (!signal.aborted) setStatus(error.message || "Could not prepare this download. Try again.");
    } finally {
      button.removeAttribute("aria-busy");
      if (job === controller) job = null;
    }
  }

  function syncCell(cell) {
    const link = cell.querySelector("a[href]");
    let button = cell.querySelector(".ghe-row-download");
    const target = rowTarget(link);
    if (!target) {
      button?.remove();
      return;
    }
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "ghe-button ghe-row-download";
      button.dataset.turboTemporary = "";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", "M8 2v8m-3-3 3 3 3-3M2.5 10v3.5h11V10");
      svg.append(path);
      button.append(svg);
      button.addEventListener("click", start);
      cell.append(button);
    }
    const label = "Download " + target.kind + ": " + link.textContent.trim();
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  // GitHub renders distinct name cells for narrow and wide screens and may replace either.
  new MutationObserver(changes => {
    if (page !== location.pathname) resetPage();
    const cells = new Set();
    for (const change of changes) {
      const containing = change.target.closest?.(cellSelector);
      if (containing) cells.add(containing);
      else for (const node of change.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(cellSelector)) cells.add(node);
        node.querySelectorAll(cellSelector).forEach(cell => cells.add(cell));
      }
    }
    for (const cell of cells) if (cell.isConnected) syncCell(cell);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  window.navigation?.addEventListener("currententrychange", () => { if (page !== location.pathname) resetPage(); });
  window.addEventListener("popstate", () => { if (page !== location.pathname) resetPage(); });
  window.addEventListener("pagehide", () => { job?.abort(); notice?.remove(); });
  document.querySelectorAll(cellSelector).forEach(syncCell);
})();
