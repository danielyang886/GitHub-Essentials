import "./match.js";
import { selectedFiles } from "./selection-tree.js";

const { deviceOS, isRootScript, officialDownload, releaseGroup } = globalThis.GHEDownloadMatch;
const api = globalThis.browser ?? globalThis.chrome;

class GitHubApiError extends Error {}

const rateLimitMessage = "GitHub’s request limit has been reached. Try again later.";
let apiQueue = Promise.resolve();
let resumeApi;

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

function readApi(path, signal, optional = false) {
  const request = apiQueue.then(() => fetchApi(path, signal, optional));
  apiQueue = request.catch(() => {});
  return request;
}

async function fetchApi(path, signal, optional) {
  resumeApi ??= (await api.storage.session?.get("resumeApi").catch(() => ({})))?.resumeApi || 0;
  if (Date.now() < resumeApi) throw new GitHubApiError(rateLimitMessage);
  let response;
  try {
    response = await fetch("https://api.github.com/repos/" + path, {
      signal,
      credentials: "omit",
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" }
    });
  } catch {
    throw new GitHubApiError(signal.aborted ? "GitHub took too long to respond. Try again." :
      "Could not reach GitHub. Check your connection and try again.");
  }
  const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
  const retryAfter = response.headers.get("retry-after");
  const limited = response.status === 429 || (response.status === 403 &&
    (exhausted || retryAfter !== null || /rate limit/i.test((await response.json().catch(() => null))?.message)));
  if (limited || (exhausted && (response.ok || response.status === 404))) {
    const now = Date.now();
    const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1000 : 0;
    const retry = retryAfter === null ? 0 :
      Number.isFinite(Number(retryAfter)) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter);
    const until = Math.max(reset || 0, retry || 0);
    resumeApi = until > now ? until : now + 60000;
    await api.storage.session?.set({ resumeApi }).catch(() => {});
    if (limited) throw new GitHubApiError(rateLimitMessage);
  }
  if (optional && response.status === 404) return null;
  if ([401, 403, 404].includes(response.status)) {
    throw new GitHubApiError("GitHub could not provide public access to this repository or release.");
  }
  if (!response.ok) throw new GitHubApiError("GitHub returned HTTP " + response.status + ". Try again later.");
  return response.json().catch(() => {
    throw new GitHubApiError("GitHub did not return readable download information.");
  });
}

function rootScripts(files, project, ref, isTag) {
  const base = "https://github.com/" + project.full_name + "/raw/refs/" + (isTag ? "tags/" : "heads/") +
    ref.split("/").map(encodeURIComponent).join("/") + "/";
  return files.filter(file => {
    if (file.type !== "file" || !file.download_url || !file.size || file.size > 1024 * 1024) return false;
    return isRootScript(file.name, project.name);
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
  const marked = !tag && await read("/releases/latest", true);
  const markedGroup = marked && !marked.draft && apiReleaseGroup(marked, path, marked.tag_name, platform, arch);
  if (markedGroup?.choices.some(choice => choice.rank > 0) || (!platform && markedGroup?.choices.length)) {
    return { groups: [markedGroup], direct: markedGroup.direct };
  }
  const page = !notice && (tag ? await read("/releases/tags/" + encodeURIComponent(tag), true) :
    await read("/releases?per_page=4", true));
  const recent = Array.isArray(page) ? page : [];
  const latest = [marked, ...recent].find(r => r && !r.draft && !r.prerelease);
  const primary = tag ? page || (latest?.tag_name === tag ? latest : null) : latest;
  const others = tag ? [latest] : recent;
  const candidates = [primary, ...others];
  const releases = candidates.filter((r, i) => r && !r.draft &&
    candidates.findIndex(item => item?.tag_name === r.tag_name) === i);
  const groups = releases.map(r => apiReleaseGroup(r, path, latest?.tag_name, platform, arch))
    .filter(group => group.choices.length);
  const primaryGroup = groups.find(group => group.tag === primary?.tag_name);
  if (tag && primaryGroup) groups.splice(1);

  let official = null;
  let source = false;
  const sourceTag = tag || primary?.tag_name;
  if (!notice && (!groups.length || (tag && !primaryGroup))) {
    const project = await read("");
    if (project) {
      const links = releases.flatMap(release => [...(release.body || "")
        .matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/gi)].map(([, text, href]) => [text, href]));
      official = officialDownload(project.homepage, links);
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

  const compatible = tag ? primaryGroup : groups.find(group => !group.prerelease &&
    group.choices.some(choice => choice.rank > 0));
  const choice = compatible || groups[0];
  return { groups: choice ? [choice] : [], direct: !notice && compatible?.direct,
    official, source, sourceTag, notice };
}

function apiReleaseGroup(release, path, latest, os, arch) {
  const base = "https://github.com/" + path + "/releases/download/" + encodeURIComponent(release.tag_name) + "/";
  const assets = (release.assets || []).filter(asset => asset.state === "uploaded" && asset.size > 0)
    .map(({ name }) => ({ name, url: base + encodeURIComponent(name) }));
  return releaseGroup(release, assets, latest, os, arch);
}

api.runtime.onMessage.addListener((message, sender, reply) => {
  if (!["quick-download", "selected-download"].includes(message?.type) || !isRepositoryRequest(message, sender)) return false;
  const request = message.type === "quick-download" ? findDownloads(message) : selectedFiles(message, readApi, GitHubApiError);
  request.then(reply, error => reply({ error: error.message, webFallback: error instanceof GitHubApiError }));
  return true;
});
