(() => {
  "use strict";

  const cellSelector = ".react-directory-row .react-directory-filename-cell";
  const dataSelector = 'react-app[app-name="code-view"] script[data-target="react-app.embeddedData"]';
  const oldScripts = new WeakSet();
  let embedded, snapshot;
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
    if (embedded) oldScripts.add(embedded);
    job?.abort();
    notice?.remove();
    job = returnFocus = null;
    page = location.pathname;
    snapshot = null;
  }

  function rowTarget(link) {
    if (!link || link.origin !== location.origin) return null;
    const row = link.pathname.match(/^\/([^/]+)\/([^/]+)\/(tree|blob)\/(.+)$/);
    const listing = location.pathname.match(/^\/([^/]+)\/([^/]+)(?:\/tree\/(.+?))?\/?$/);
    if (!row || !listing || row[1].toLowerCase() !== listing[1].toLowerCase() ||
        row[2].toLowerCase() !== listing[2].toLowerCase()) return null;
    return { owner: row[1], repo: row[2], kind: row[3] === "tree" ? "folder" : "file",
      tail: decodeURIComponent(row[4]), directory: decodeURIComponent(listing[3] || "") };
  }

  async function loadRoute(script) {
    const originalPath = script?.closest("react-app")?.getAttribute("initial-path")?.split("?")[0];
    let payload;
    if (script && !oldScripts.has(script) && originalPath === location.pathname) {
      payload = JSON.parse(script.textContent).payload;
    } else {
      // React keeps the initial script. Capture the cached navigation response as the
      // new listing mounts, before a later visit can update the same branch's cache.
      const response = await fetch(location.pathname + location.search, {
        cache: "only-if-cached", mode: "same-origin", credentials: "omit", redirect: "error",
        headers: {
          Accept: "application/json", "X-Requested-With": "XMLHttpRequest",
          "X-GitHub-Client-Version": document.querySelector('meta[name="release"]')?.content || ""
        }
      });
      if (!response.ok || !response.headers.get("Content-Type")?.includes("json")) return null;
      payload = (await response.json()).payload;
    }
    const route = payload?.codeViewTreeRoute || payload?.codeViewRepoRoute;
    if (!/^[a-f0-9]{40}$/i.test(route?.refInfo?.currentOid) || !Array.isArray(route.tree?.items)) return null;
    return { ref: route.refInfo, folder: route.path === "/" ? "" : route.path,
      paths: new Set(route.tree.items.map(item => item.path)) };
  }

  function captureRoute() {
    const script = document.querySelector(dataSelector);
    if (!snapshot || embedded !== script) {
      embedded = script;
      snapshot = loadRoute(script).catch(() => null);
    }
  }

  async function displayedItem({ owner, repo, kind, tail, directory }) {
    const pinned = directory.split("/", 1)[0];
    if (/^[a-f0-9]{40}$/i.test(pinned) && tail.startsWith(directory + "/")) {
      return { owner, repo, kind, commit: pinned, path: tail.slice(pinned.length + 1) };
    }
    const route = await snapshot;
    if (route && tail.startsWith(route.ref.name + "/")) {
      const { ref, folder, paths } = route;
      const path = tail.slice(ref.name.length + 1);
      const shownRef = folder ? directory.slice(0, -(folder.length + 1)) : directory;
      const matchesRef = shownRef === ref.name || shownRef === "HEAD" || (!directory && !folder) ||
        (/^[a-f0-9]{4,39}$/i.test(shownRef) && ref.currentOid.startsWith(shownRef));
      if (matchesRef && (!folder || directory.endsWith("/" + folder)) && paths.has(path)) {
        return { owner, repo, kind, path, commit: ref.currentOid };
      }
    }
    throw new Error("Could not confirm the displayed commit. Refresh this directory or press Y to pin its version, then try again.");
  }

  async function start(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const target = rowTarget(button.parentElement.querySelector("a[href]"));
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
      const item = await displayedItem(target);
      signal.throwIfAborted();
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
    if (cells.size) captureRoute();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  window.navigation?.addEventListener("currententrychange", () => { if (page !== location.pathname) resetPage(); });
  window.addEventListener("popstate", () => { if (page !== location.pathname) resetPage(); });
  window.addEventListener("pagehide", () => { job?.abort(); notice?.remove(); });
  const initialCells = document.querySelectorAll(cellSelector);
  if (initialCells.length) captureRoute();
  initialCells.forEach(syncCell);
})();
