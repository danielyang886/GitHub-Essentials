importScripts("match.js", "selection-tree.js");

// Only the repository shown in the sending tab can be queried.
function isRepositoryRequest(message, sender) {
  const validPart = (part) => typeof part === "string" && /^[\w.-]+$/.test(part) &&
    part !== "." && part !== "..";
  if (!validPart(message.owner) || !validPart(message.repo) || !sender.url) return false;
  const page = new URL(sender.url);
  const [, owner, repo] = page.pathname.toLowerCase().split("/");
  return page.origin === "https://github.com" && owner === message.owner.toLowerCase() &&
    repo === message.repo.toLowerCase() && (!message.tag ||
      (typeof message.tag === "string" && message.tag.split("/").every(p => p && p !== "." && p !== "..")));
}

async function readApi(path, signal, optional = false) {
  let response;
  try {
    response = await fetch("https://api.github.com/repos/" + path, {
      signal,
      credentials: "omit",
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" }
    });
  } catch {
    throw new Error(signal.aborted ? "GitHub took too long to respond. Try again." :
      "Could not reach GitHub. Check your connection and try again.");
  }
  if (optional && response.status === 404) return null;
  if (response.status === 429 || (response.status === 403 &&
      (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after")))) {
    throw new Error("GitHub’s request limit has been reached. Try again later.");
  }
  if ([401, 403, 404].includes(response.status)) {
    throw new Error("GitHub could not provide public access to this repository or release.");
  }
  if (!response.ok) throw new Error("GitHub returned HTTP " + response.status + ". Try again later.");
  return response.json();
}

function officialDownload(homepage, releases) {
  // A download link in the maintainer's notes must belong to their declared site.
  let site;
  try { site = new URL(homepage); } catch { return null; }
  if (site.protocol !== "https:" || site.username || site.password || site.port ||
      /(^|\.)github\.com$/i.test(site.hostname)) return null;
  for (const release of releases) {
    for (const link of (release.body || "").matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/gi)) {
      if (!/\bdownloads?\b|下载/i.test(link[1])) continue;
      try {
        const url = new URL(link[2]);
        if (url.origin === site.origin && !url.username && !url.password) return { url: url.href };
      } catch { /* Ignore malformed links in release notes. */ }
    }
  }
  return /(?:^|\/)downloads?(?:\/|\.html?$|$)/i.test(site.pathname) ? { url: site.href } : null;
}

function rootScripts(files, project, ref, isTag) {
  const base = "https://github.com/" + project.full_name + "/raw/refs/" + (isTag ? "tags/" : "heads/") +
    ref.split("/").map(encodeURIComponent).join("/") + "/";
  return files.filter(file => {
    if (file.type !== "file" || !file.download_url || !file.size || file.size > 1024 * 1024) return false;
    const name = file.name.toLowerCase();
    const script = name.match(/^(.+)\.(?:sh|ps1|bat|cmd|py|js|mjs|pl|rb|lua)$/);
    return name.endsWith(".user.js") || (script && (script[1] === project.name.toLowerCase() || script[1] === "install"));
  }).map(({ name }) => ({ name, url: base + encodeURIComponent(name) + "?download=1" }));
}

async function findDownloads({ owner, repo, tag, os, arch }) {
  const path = owner + "/" + repo;
  const signal = AbortSignal.timeout(20000);
  const platform = deviceOS(os);
  let notice;
  async function read(suffix, optional) {
    try { return await readApi(path + suffix, signal, optional); }
    catch (error) { notice ||= error.message; return null; }
  }

  // GitHub's Latest designation can refer to a release outside the recent page.
  const [marked, page] = await Promise.all([read("/releases/latest", true),
    tag ? read("/releases/tags/" + encodeURIComponent(tag), true) : read("/releases?per_page=4")]);
  const recent = Array.isArray(page) ? page : [];
  const latest = [marked, ...recent].find(r => r && !r.draft && !r.prerelease);
  const primary = tag ? page || (latest?.tag_name === tag ? latest : null) : latest;
  const others = tag ? [latest] : recent;
  const candidates = [primary, ...others];
  const releases = candidates.filter((r, i) => r && !r.draft &&
    candidates.findIndex(item => item?.tag_name === r.tag_name) === i);
  const groups = releases.map(r => releaseGroup(r, path, latest?.tag_name, platform, arch))
    .filter(group => group.choices.length);
  const primaryGroup = groups.find(group => group.tag === primary?.tag_name);
  if (tag && primaryGroup) groups.splice(1);

  let official = null;
  let source = false;
  const sourceTag = tag || primary?.tag_name;
  if (!groups.length || (tag && !primaryGroup)) {
    const project = await read("");
    if (project) {
      official = officialDownload(project.homepage, releases);
      const ref = sourceTag || project.default_branch;
      const files = ref && await read("/contents?ref=" + encodeURIComponent(ref), true);
      if (Array.isArray(files)) {
        const choices = rootScripts(files, project, ref, Boolean(sourceTag));
        if (choices.length) groups.unshift({ tag: ref, latest: ref === latest?.tag_name,
          prerelease: Boolean(primary?.prerelease), choices });
      }
    }
    source = !official;
  }

  const more = Boolean(notice || (tag ? latest && latest.tag_name !== tag : recent.length === 4));
  return { groups, direct: !notice && primaryGroup?.direct, official, source, sourceTag, more, notice };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!["quick-download", "selected-download"].includes(message?.type) || !isRepositoryRequest(message, sender)) return false;
  const request = message.type === "quick-download" ? findDownloads(message) : selectedFiles(message);
  request.then(reply, error => reply({ error: error.message }));
  return true;
});
