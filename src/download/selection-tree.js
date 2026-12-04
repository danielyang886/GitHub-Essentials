"use strict";

export async function selectedFiles({ owner, repo, ref, path, kind }, readApi, GitHubApiError) {
  const isObjectId = value => typeof value === "string" && /^[0-9a-f]{40}$/i.test(value);
  const validPath = value => typeof value === "string" && value.split("/").every(part =>
    part && part !== "." && part !== ".." && !/^[a-z]:/i.test(part) && !/[\\\x00-\x1f\x7f]/.test(part));
  if (!validPath(ref) || !validPath(path) || !["file", "folder"].includes(kind)) {
    throw new Error("The selected path or version cannot be downloaded safely.");
  }

  const signal = AbortSignal.timeout(30000);
  const repoPath = owner + "/" + repo;
  let revision = ref;
  let root = ref;
  if (!isObjectId(ref)) {
    // Resolve the ref once so the tree and every file come from the same revision.
    const resolved = await readApi(repoPath + "/commits/" + encodeURIComponent(ref), signal, true);
    revision = resolved?.sha;
    root = resolved?.commit?.tree?.sha;
    if (!isObjectId(revision) || !isObjectId(root)) {
      throw new GitHubApiError("This version is unavailable through GitHub’s public API.");
    }
  }
  async function readTree(sha, recursive = false) {
    if (!isObjectId(sha)) throw new Error("GitHub returned an invalid tree identifier.");
    const query = recursive ? "?recursive=1" : "";
    const result = await readApi(repoPath + "/git/trees/" + sha + query, signal, true);
    if (!result) throw new GitHubApiError("This version or folder is unavailable through GitHub’s public API.");
    if (result.truncated !== false || !Array.isArray(result.tree)) {
      throw new GitHubApiError("GitHub could not provide the complete directory listing. Try a smaller selection.");
    }
    return result.tree;
  }

  function entryKind(entry) {
    if (entry.type === "tree" && entry.mode === "040000") return "folder";
    if (entry.type === "blob" && ["100644", "100755"].includes(entry.mode)) return "file";
    throw new Error("This selection includes a symbolic link, submodule, or unsupported Git entry.");
  }

  // Non-recursive lookups only read the ancestors needed to reach the selected node.
  let node = { type: "tree", mode: "040000", sha: root };
  for (const part of path.split("/")) {
    if (entryKind(node) !== "folder") throw new Error("The selected path is unavailable at this version.");
    node = (await readTree(node.sha)).find(entry => entry.path === part);
    if (!node) throw new Error("The selected path is unavailable at this version.");
  }
  if (entryKind(node) !== kind) throw new Error("The selected item has a different type at this version.");

  const entries = kind === "file" ? [node] : await readTree(node.sha, true);
  const files = [];
  let bytes = 0;
  for (const entry of entries) {
    if (!validPath(entry.path) || !isObjectId(entry.sha)) {
      throw new Error("A path or object identifier in this selection cannot be saved safely.");
    }
    if (entryKind(entry) === "folder") {
      // A tree created by Git plumbing can represent an empty directory.
      if (entry.sha === "4b825dc642cb6eb9a060e54bf8d69288fbee4904") {
        throw new Error("This selection contains an empty Git directory that cannot be included.");
      }
      continue;
    }
    if (!Number.isSafeInteger(entry.size) || entry.size < 0) throw new Error("GitHub could not verify a file size.");
    bytes += entry.size;
    if (files.length >= 1000 || bytes > 32 * 1024 * 1024) {
      throw new Error("Select up to 1,000 files totaling at most 32 MiB per download.");
    }
    files.push({ path: kind === "file" ? path : path + "/" + entry.path, size: entry.size, sha: entry.sha });
  }
  if (!files.length) throw new Error("The selected folder has no downloadable files.");
  return { revision, files };
}
