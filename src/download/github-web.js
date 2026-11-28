const GHEWeb = (() => {
  "use strict";

  const origin = "https://github.com";
  const encodePath = path => path.split("/").map(encodeURIComponent).join("/");
  const validPath = value => typeof value === "string" && value.split("/").every(part =>
    part && part !== "." && part !== ".." && !/^[a-z]:/i.test(part) && !/[\\\x00-\x1f\x7f]/.test(part));
  const objectId = /^[0-9a-f]{40}$/;

  async function read(route, signal, { json = false, optional = false } = {}) {
    const url = new URL(route, origin);
    if (url.origin !== origin) throw new Error("Invalid GitHub page.");
    const response = await fetch(url, {
      credentials: "omit", signal,
      headers: json ? { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } : { Accept: "text/html" }
    });
    if (optional && response.status === 404) return null;
    const finalUrl = new URL(response.url);
    const repository = url.pathname.split("/").slice(1, 3).join("/").toLowerCase();
    if (finalUrl.origin !== origin ||
        finalUrl.pathname.split("/").slice(1, 3).join("/").toLowerCase() !== repository) {
      throw new Error("GitHub did not return the requested public repository.");
    }
    if (response.status === 429 || (response.status === 403 && response.headers.has("retry-after"))) {
      throw new Error("GitHub’s download page is temporarily rate limited. Try again later.");
    }
    if (!response.ok) throw new Error("GitHub’s download page returned HTTP " + response.status + ".");
    if (json) {
      return response.json().catch(() => {
        signal.throwIfAborted();
        throw new Error("GitHub did not return a readable directory listing.");
      });
    }
    // Parse in a detached template, whose contents cannot run scripts or load assets.
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    return template.content;
  }

  async function tree(base, ref, path, signal) {
    const route = base + (ref ? "/tree/" + encodePath(ref) : "") + (path ? "/" + encodePath(path) : "");
    const payload = (await read(route, signal, { json: true })).payload;
    const listing = payload?.codeViewTreeRoute || payload?.codeViewRepoRoute;
    const revision = listing?.refInfo?.currentOid;
    const name = listing?.refInfo?.name;
    const refMatches = !ref || ref === name || (ref === "HEAD" && name === revision) ||
      (/^[0-9a-f]{4,40}$/i.test(ref) && revision?.startsWith(ref.toLowerCase()));
    if (!objectId.test(revision || "") || !refMatches || (listing.path || "/") !== (path || "/")) {
      throw new Error("GitHub could not confirm the selected version or path.");
    }
    const items = listing.tree?.items;
    // GitHub displays single-child directory chains as one row (for example, src/click).
    if (!Array.isArray(items) || items.length !== listing.tree.totalCount ||
        items.some(item => typeof item?.name !== "string" ||
          (item.name.includes("/") && item.contentType !== "directory") ||
          item.path !== (path ? path + "/" : "") + item.name) ||
        new Set(items.map(item => item.name)).size !== items.length) {
      throw new Error("GitHub could not provide the complete directory listing. Try a smaller selection.");
    }
    return { revision, items };
  }

  async function selectedFiles({ owner, repo, ref, path, kind }, abort) {
    if (!validPath(ref) || !validPath(path) || !["file", "folder"].includes(kind)) {
      throw new Error("The selected path or version cannot be downloaded safely.");
    }
    const signal = AbortSignal.any([abort, AbortSignal.timeout(30000)]);
    const base = "/" + owner + "/" + repo;
    const parent = path.split("/").slice(0, -1).join("/");
    const { revision, items } = await tree(base, ref, parent, signal);
    const selected = items.find(item => item.path === path);
    if (!selected || selected.contentType !== (kind === "folder" ? "directory" : "file")) {
      throw new Error("This selection is unavailable or includes a symbolic link, submodule, or unsupported Git entry.");
    }
    if (kind === "file") return { revision, files: [{ path }] };

    const files = [];
    const folders = [path];
    while (folders.length) {
      const directory = await tree(base, revision, folders.pop(), signal);
      if (!directory.items.length) throw new Error("This selection contains an empty Git directory that cannot be included.");
      for (const item of directory.items) {
        if (!validPath(item.path)) throw new Error("A path in this selection cannot be saved safely.");
        if (item.contentType === "directory") folders.push(item.path);
        else if (item.contentType === "file") files.push({ path: item.path });
        else throw new Error("This selection includes a symbolic link, submodule, or unsupported Git entry.");
        if (files.length > 1000) throw new Error("Select up to 1,000 files totaling at most 32 MiB per download.");
      }
    }
    return { revision, files };
  }

  return { read, tree, encodePath, selectedFiles };
})();
