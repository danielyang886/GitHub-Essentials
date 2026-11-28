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

function releaseChoices(release, owner, repo, platform) {
  // Construct the canonical link from the API's release and file names.
  const base = "https://github.com/" + owner + "/" + repo + "/releases/download/" +
    encodeURIComponent(release.tag_name) + "/";
  const selected = GHEMatch.select(release.assets, platform);
  return {
    choices: selected.choices.map(({name}) => ({ name, url: base + encodeURIComponent(name) })),
    direct: selected.direct && !release.prerelease,
    tag: release.tag_name + (release.prerelease ? " (pre-release)" : "")
  };
}

function externalUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password &&
        url.hostname !== "github.com" && !url.hostname.endsWith(".github.com")) return url;
  } catch { /* The repository homepage is optional and may be free-form text. */ }
  return null;
}

function officialDownload(homepage, notes, specificTag) {
  const site = externalUrl(homepage);
  if (!site) return null;
  // A release can point to an official download on the project's declared website.
  for (const link of (notes || "").matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/gi)) {
    if (!/\bdownload\b|下载/i.test(link[1])) continue;
    const url = externalUrl(link[2]);
    if (url?.origin === site.origin) return { name: "Project download page", url: url.href };
  }
  if (!specificTag && /(?:^|\/)downloads?(?:\/|$)/i.test(site.pathname)) {
    return { name: "Project download page", url: site.href };
  }
  return null;
}

function rootScripts(files, project, refPath, platform) {
  const scripts = files.filter(file => {
    if (file.type !== "file" || !file.download_url || !file.size || file.size > 1024 * 1024) return false;
    const name = file.name.toLowerCase();
    const stem = name.replace(/\.(?:sh|ps1|bat|cmd|py|pl|rb)$/, "");
    // A project-named script or installable userscript is a plausible deliverable.
    return name.endsWith(".user.js") || (stem !== name && stem === project.name.toLowerCase());
  });
  const selected = GHEMatch.select(scripts, platform);
  return selected.choices.map(({name}) => ({
    name, url: "https://github.com/" + project.full_name + "/raw/" + refPath + "/" +
      encodeURIComponent(name) + "?download=1"
  }));
}

async function findDownloads({ owner, repo, tag, platform }) {
  const path = owner + "/" + repo;
  const signal = AbortSignal.timeout(20000);
  const read = (suffix, optional) => readApi(path + suffix, signal, optional);
  let release = await read(tag ? "/releases/tags/" + encodeURIComponent(tag) : "/releases/latest", true);
  // Repositories with only pre-releases still have useful files. Ask before downloading one.
  if (!release && !tag) {
    const recent = await read("/releases?per_page=1");
    release = recent.find(item => !item.draft);
  }
  const result = release ? releaseChoices(release, owner, repo, platform) : { choices: [], direct: false, tag };
  if (result.choices.length) return result;

  const project = await read("");
  const ref = release?.tag_name || tag || project.default_branch;
  const files = await read("/contents?ref=" + encodeURIComponent(ref), true);
  if (tag && !release && !files) throw new Error("This tag is unavailable through GitHub’s public API.");
  if (Array.isArray(files)) {
    const refPath = (release || tag ? "refs/tags/" : "refs/heads/") + ref.split("/").map(encodeURIComponent).join("/");
    result.choices = rootScripts(files, project, refPath, platform);
    if (result.choices.length) result.tag ||= ref;
  }
  result.official = officialDownload(project.homepage, release?.body, tag);
  // Check recent stable alternatives only when the current release offers no route.
  // Always let the user see the older tag before choosing its file.
  if (release && !tag && !result.choices.length && !result.official && !release.prerelease) {
    const recent = await read("/releases?per_page=10");
    for (const alternative of recent) {
      if (alternative.tag_name === release.tag_name || alternative.draft || alternative.prerelease) continue;
      const older = releaseChoices(alternative, owner, repo, platform);
      if (older.choices.length) return { ...older, direct: false };
    }
  }
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!["quick-download", "selected-download"].includes(message?.type) || !isRepositoryRequest(message, sender)) return false;
  const request = message.type === "quick-download" ? findDownloads(message) : selectedFiles(message);
  request.then(reply, error => reply({ error: error.message }));
  return true;
});
