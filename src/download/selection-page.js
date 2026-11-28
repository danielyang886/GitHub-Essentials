(() => {
  "use strict";

  let mount, button, notice, status, job;
  let pagePath = location.pathname;
  let dataScript, scheduled = false;
  const oldScripts = new WeakSet();

  function pageSelection() {
    const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/(blob|tree)\/(.+?)\/?$/);
    if (!match) return null;
    const [, owner, repo, view, tail] = match;
    const app = document.querySelector('react-app[app-name="code-view"]');
    const crumbs = app?.querySelector('nav[id^="repos-header-breadcrumb"]');
    const header = crumbs?.parentElement;
    const heading = header?.querySelector('[data-testid="breadcrumbs-filename"] h1');
    const root = crumbs?.querySelector('a[data-testid="breadcrumbs-repo-link"]');
    if (!heading || !root || root.origin !== location.origin) return null;

    // GitHub's repository breadcrumb contains the entire ref, including any slashes.
    const prefix = `/${owner}/${repo}/tree/`;
    if (!root.pathname.toLowerCase().startsWith(prefix.toLowerCase())) return null;
    try {
      const ref = decodeURIComponent(root.pathname.slice(prefix.length));
      const target = decodeURIComponent(tail);
      let urlRef = ref;
      if (!target.startsWith(ref + "/") && /^[0-9a-f]{40}$/i.test(ref)) {
        // GitHub expands HEAD and abbreviated commit IDs in the breadcrumb.
        const first = target.split("/", 1)[0];
        if (first === "HEAD" || (/^[0-9a-f]{4,39}$/i.test(first) && ref.startsWith(first.toLowerCase()))) urlRef = first;
      }
      if (!urlRef || !target.startsWith(urlRef + "/")) return null;
      const path = target.slice(urlRef.length + 1);
      if (!path || path.split("/").at(-1) !== heading.textContent) return null;
      return { owner, repo, ref, path, kind: view === "blob" ? "file" : "folder", header, app };
    } catch {
      return null;
    }
  }

  function snapshotFrom(script, selection) {
    if (!script) return null;
    let payload;
    try {
      payload = JSON.parse(script.textContent).payload;
    } catch { return null; }
    const repository = payload?.codeViewLayoutRoute?.repo;
    const file = payload?.codeViewBlobLayoutRoute;
    const route = file || payload?.codeViewTreeRoute || payload?.codeViewRepoRoute;
    const ref = route?.refInfo;
    if (repository?.ownerLogin?.toLowerCase() === selection.owner.toLowerCase() &&
        repository?.name?.toLowerCase() === selection.repo.toLowerCase() &&
        ref?.name === selection.ref && /^[0-9a-f]{40}$/i.test(ref.currentOid)) {
      return { commit: ref.currentOid, path: route.path, kind: file ? "file" : "folder" };
    }
    return null;
  }

  async function readCommit(selection, signal) {
    const embedded = selection.app.querySelector('script[data-target="react-app.embeddedData"]');
    const initial = snapshotFrom(embedded, selection);
    const matches = snapshot => snapshot?.path === selection.path && snapshot.kind === selection.kind;
    if (!oldScripts.has(embedded) && matches(initial)) return initial.commit;
    if (/^[0-9a-f]{40}$/i.test(selection.ref)) return selection.ref;

    const confirmVersion = "Could not confirm this version. Press Y on GitHub to pin the displayed commit, or refresh the page, then try again.";
    if (!initial) throw new Error(confirmVersion);

    // After in-page navigation the original and current routes must agree on the ref's commit.
    // Otherwise a push between displaying the item and clicking could change the download.
    const response = await fetch(location.pathname, {
      credentials: "omit", redirect: "error", headers: { Accept: "text/html" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)])
    });
    if ([401, 403, 404].includes(response.status)) {
      throw new Error("This version is unavailable through public access to GitHub.");
    }
    if (!response.ok) throw new Error("GitHub could not confirm the version (HTTP " + response.status + "). Try again later.");
    if (response.headers.get("Content-Type")?.includes("text/html")) {
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const data = doc.querySelector('react-app[app-name="code-view"] script[data-target="react-app.embeddedData"]');
      const current = snapshotFrom(data, selection);
      if (matches(current) && current.commit === initial.commit) return current.commit;
    }
    throw new Error(confirmVersion);
  }

  function setStatus(message) {
    status.textContent = message;
    notice.hidden = !message;
  }

  async function start() {
    const selection = pageSelection();
    if (!selection || pagePath !== location.pathname) return;
    if (job) return;
    const controller = new AbortController();
    const { owner, repo, path, kind } = selection;
    const current = () => job === controller && !controller.signal.aborted && pagePath === location.pathname;
    job = controller;
    button.setAttribute("aria-busy", "true");
    setStatus("Preparing download…");
    try {
      const commit = await readCommit(selection, controller.signal);
      if (!current()) return;
      await GHESelection.download({ owner, repo, commit, path, kind }, controller.signal, message => {
        if (current()) setStatus(message);
      });
      if (current()) setStatus("Download started.");
    } catch (error) {
      if (current()) setStatus(error.message || "The download could not be prepared. Try again.");
    } finally {
      if (job === controller) {
        job = null;
        button.removeAttribute("aria-busy");
      }
    }
  }

  function unmount() {
    job?.abort();
    job = null;
    mount?.remove();
    mount = button = notice = status = null;
  }

  function clearPreviousPage() {
    if (location.pathname !== pagePath) {
      if (dataScript) oldScripts.add(dataScript);
      pagePath = location.pathname;
      unmount();
    }
  }

  function sync() {
    scheduled = false;
    clearPreviousPage();
    const selection = pageSelection();
    if (!selection) {
      if (mount?.isConnected) mount.remove();
      return;
    }
    dataScript = selection.app.querySelector('script[data-target="react-app.embeddedData"]');
    if (!mount) {
      mount = document.createElement("span");
      mount.className = "ghe-selection-control";
      mount.dataset.turboTemporary = "";
      button = document.createElement("button");
      button.type = "button";
      button.id = "ghe-selected-download";
      button.textContent = selection.kind === "file" ? "Download file" : "Download folder";
      button.addEventListener("click", start);
      notice = document.createElement("span");
      notice.className = "ghe-selection-notice";
      notice.hidden = true;
      status = document.createElement("span");
      status.setAttribute("role", "status");
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.textContent = "×";
      dismiss.setAttribute("aria-label", "Dismiss download message");
      dismiss.addEventListener("click", () => {
        setStatus("");
        button.focus({ preventScroll: true });
      });
      notice.append(status, dismiss);
      mount.append(button, notice);
    }
    if (mount.parentElement !== selection.header) selection.header.append(mount);
  }

  function schedule() {
    if (scheduled || (mount?.isConnected && pagePath === location.pathname)) return;
    scheduled = true;
    requestAnimationFrame(sync);
  }

  function onNavigation() {
    clearPreviousPage();
    schedule();
  }

  window.navigation?.addEventListener("currententrychange", onNavigation);
  window.addEventListener("popstate", onNavigation);
  window.addEventListener("pagehide", unmount);
  window.addEventListener("pageshow", schedule);
  document.addEventListener("turbo:before-cache", unmount);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  sync();
})();
