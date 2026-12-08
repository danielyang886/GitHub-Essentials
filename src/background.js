// Generated from src/background-entry.js. Run npm run build:background.

// src/download/match.js
function isSidecar(name) {
  const stem = name.replace(/\.(?:(?:tar\.)?(?:gz|xz|bz2|zst)|tar|tgz|zip|7z|txt|md|json|xml|ya?ml|html?)$/i, "");
  if (/\.(?:asc|sig|sign|p7s|minisig|map|sha(?:1|224|256|384|512)(?:sums?)?|md5|checksum|blockmap|zsync|sigstore|dbg|debug|pdb|dsym|ddeb|snupkg|admx|adml)$/i.test(stem)) return true;
  if (/^(?:checksums?|sha(?:1|224|256|384|512)sums?|md5sums?|release[-_. ]*notes|changelogs?|readme|licenses?)$/i.test(stem)) return true;
  if (stem === name) return false;
  return /(?:^|[^a-z0-9])(?:checksums?|sha(?:1|224|256|384|512)(?:sums?)?|signatures?|attestations?|sbom|spdx|debug(?:$|[-_. ]?(?:info|symbols?))|dbgsym|symbols|pdb|admx|adml|group[-_. ]*polic(?:y|ies)(?:[-_. ]*(?:objects?|templates?|files?))+)(?=$|[^a-z0-9])/i.test(stem);
}
var platforms = [
  ["Windows", /\b(?:win(?:dows)?(?:32|64)?|msvc)\b/i, /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|bat|cmd)$/i],
  ["macOS", /\b(?:mac(?:osx?|intosh)?|osx|darwin)\b/i, /\.dmg$/i],
  ["Linux", /\b(?:linux|ubuntu|debian|alpine|fedora)\b/i, /\.(?:deb|rpm|appimage|flatpak(?:ref)?)$/i],
  ["Android", /\bandroid\b/i, /\.(?:apks?|aab)$/i],
  ["iOS", /\b(?:ios|ipados)\b/i, /\.ipa$/i]
];
function assetArchitecture(name) {
  if (/\b(?:universal2?|noarch|anycpu)\b/.test(name)) return "universal";
  const matches = name.match(/\b(?:x86-64|x64|amd64|aarch64|arm64|x86|i[3-6]86|armhf|armv[67]l?)\b/g) || [];
  const arches = new Set(matches.map((arch) => {
    if (/^(?:x86-64|x64|amd64)$/.test(arch)) return "x64";
    if (/^(?:aarch64|arm64)$/.test(arch)) return "arm64";
    return /^(?:x86|i[3-6]86)$/.test(arch) ? "x86" : "arm";
  }));
  return arches.size === 1 ? [...arches][0] : "";
}
function installationPreference(name) {
  const format = name.match(/\.(?:tar\.\w+|\w+)$/)?.[0].toLowerCase() || "";
  const stem = name.slice(0, name.length - format.length).replace(/([a-z\d])([A-Z])/g, "$1-$2").toLowerCase().replace(/[_ ]+/g, "-");
  const user = /\b(?:user-?(?:setup|installer)|per-user|current-user)\b/;
  const system = /\b(?:(?:system|machine)-?(?:setup|installer)|machine-?wide|per-machine|all-?users)\b/;
  const portable = /\b(?:portable|stand-?alone|no-?install)\b/;
  const family = stem.replace(user, "-").replace(system, "-").replace(portable, "-").replace(/\b(?:setup|installer|install|windows|win(?:32|64)?|msvc|mac(?:osx?)?|osx|darwin|linux|android|ios|x86-64|x64|amd64|aarch64|arm64|x86|i[3-6]86|universal2?|noarch|anycpu)\b/g, "-").replace(/[-.]+/g, "-").replace(/^-|-$/g, "");
  if (portable.test(stem)) return { family, priority: format === ".exe" || format === ".zip" ? 1 : 0 };
  if (user.test(stem)) return { family, priority: 8 };
  if (system.test(stem)) return { family, priority: 2 };
  if (/\b(?:setup|installer|install)\b/.test(stem)) return { family, priority: 7 };
  if (/^\.(?:exe|dmg|appimage|apk)$/.test(format)) return { family, priority: 6 };
  if (/^\.(?:msi|msix(?:bundle)?|appx(?:bundle)?|pkg|deb|rpm|flatpak(?:ref)?)$/.test(format)) {
    return { family, priority: 5 };
  }
  return { family, priority: format === ".zip" ? 4 : 3 };
}
function preferredFiles(choices) {
  const [first] = choices;
  if (!first || choices.length === 1 || first.kind === "script") return choices;
  if (!first.rank) return [];
  const families = /* @__PURE__ */ new Map();
  for (const choice of choices) {
    if (choice.rank !== first.rank) break;
    const { family, priority } = installationPreference(choice.name);
    const key = family || choice.name;
    const best = families.get(key);
    if (!best || priority > best.priority) families.set(key, { priority, choices: [choice] });
    else if (priority === best.priority) best.choices.push(choice);
  }
  return [...families.values()].flatMap((group) => group.choices);
}
function releaseGroup(release, assets, latest, os, arch) {
  const tag = release.tag_name;
  function rank(name) {
    if (!os) return 0;
    const tokens2 = name.toLowerCase().replaceAll("_", "-");
    const systems = platforms.filter(([, pattern, extension]) => pattern.test(tokens2) || extension.test(name));
    if (systems.length !== 1 || systems[0][0] !== os) return 0;
    const target = assetArchitecture(tokens2);
    if (arch && target === arch) return 3;
    if (target === "universal") return 2;
    return !target || !arch ? 1 : 0;
  }
  const choices = assets.filter(({ name }) => !isSidecar(name)).map(({ name, url }) => ({ name, url, rank: rank(name) }));
  choices.sort((a, b) => b.rank - a.rank);
  const [first, second] = choices;
  const direct = first?.rank >= 2 && first.rank !== second?.rank && !release.prerelease && /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|dmg|pkg|appimage|apk|zip|7z|tgz|tar\.(?:gz|xz|bz2|zst))$/i.test(first.name) && !/\b(?:src|source|sources|ubuntu|debian|alpine|fedora|musl|glibc)\b/i.test(first.name.replaceAll("_", "-"));
  return {
    tag,
    latest: tag === latest,
    prerelease: release.prerelease,
    choices,
    direct: direct ? first.url : null
  };
}
function deviceOS(value) {
  if (/android/i.test(value)) return "Android";
  if (/iphone|ipad|ios/i.test(value)) return "iOS";
  if (/^win/i.test(value)) return "Windows";
  if (/^mac/i.test(value)) return "macOS";
  if (/linux/i.test(value)) return "Linux";
  return "";
}
function isRootScript(name, repo) {
  name = name.toLowerCase();
  const script = name.match(/^(.+)\.(?:sh|ps1|bat|cmd|py|js|mjs|pl|rb|lua)$/);
  return name.endsWith(".user.js") || script && (script[1] === repo.toLowerCase() || script[1] === "install");
}
function officialDownload(homepage, links) {
  let site;
  try {
    site = new URL(homepage);
  } catch {
    return null;
  }
  if (site.protocol !== "https:" || site.username || site.password || site.port || /(^|\.)github\.com$/i.test(site.hostname)) return null;
  for (const [text, href] of links) {
    if (!/\bdownloads?\b|下载/i.test(text)) continue;
    try {
      const url = new URL(href);
      if (url.origin === site.origin && !url.username && !url.password) return { url: url.href };
    } catch {
    }
  }
  return /(?:^|\/)downloads?(?:\/|\.html?$|$)/i.test(site.pathname) ? { url: site.href } : null;
}
globalThis.GHEDownloadMatch = { deviceOS, isRootScript, officialDownload, preferredFiles, releaseGroup };

// src/download/selection-tree.js
async function selectedFiles({ owner, repo, ref, path, kind }, readApi2, GitHubApiError2) {
  const isObjectId = (value) => typeof value === "string" && /^[0-9a-f]{40}$/i.test(value);
  const validPath = (value) => typeof value === "string" && value.split("/").every((part) => part && part !== "." && part !== ".." && !/^[a-z]:/i.test(part) && !/[\\\x00-\x1f\x7f]/.test(part));
  if (!validPath(ref) || !validPath(path) || !["file", "folder"].includes(kind)) {
    throw new Error("The selected path or version cannot be downloaded safely.");
  }
  const signal = AbortSignal.timeout(3e4);
  const repoPath = owner + "/" + repo;
  let revision = ref;
  let root = ref;
  if (!isObjectId(ref)) {
    const resolved = await readApi2(repoPath + "/commits/" + encodeURIComponent(ref), signal, true);
    revision = resolved?.sha;
    root = resolved?.commit?.tree?.sha;
    if (!isObjectId(revision) || !isObjectId(root)) {
      throw new GitHubApiError2("This version is unavailable through GitHub’s public API.");
    }
  }
  async function readTree(sha, recursive = false) {
    if (!isObjectId(sha)) throw new Error("GitHub returned an invalid tree identifier.");
    const query = recursive ? "?recursive=1" : "";
    const result = await readApi2(repoPath + "/git/trees/" + sha + query, signal, true);
    if (!result) throw new GitHubApiError2("This version or folder is unavailable through GitHub’s public API.");
    if (result.truncated !== false || !Array.isArray(result.tree)) {
      throw new GitHubApiError2("GitHub could not provide the complete directory listing. Try a smaller selection.");
    }
    return result.tree;
  }
  function entryKind(entry) {
    if (entry.type === "tree" && entry.mode === "040000") return "folder";
    if (entry.type === "blob" && ["100644", "100755"].includes(entry.mode)) return "file";
    throw new Error("This selection includes a symbolic link, submodule, or unsupported Git entry.");
  }
  let node = { type: "tree", mode: "040000", sha: root };
  for (const part of path.split("/")) {
    if (entryKind(node) !== "folder") throw new Error("The selected path is unavailable at this version.");
    node = (await readTree(node.sha)).find((entry) => entry.path === part);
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
      if (entry.sha === "4b825dc642cb6eb9a060e54bf8d69288fbee4904") {
        throw new Error("This selection contains an empty Git directory that cannot be included.");
      }
      continue;
    }
    if (!Number.isSafeInteger(entry.size) || entry.size < 0) throw new Error("GitHub could not verify a file size.");
    bytes += entry.size;
    if (files.length >= 1e3 || bytes > 32 * 1024 * 1024) {
      throw new Error("Select up to 1,000 files totaling at most 32 MiB per download.");
    }
    files.push({ path: kind === "file" ? path : path + "/" + entry.path, size: entry.size, sha: entry.sha });
  }
  if (!files.length) throw new Error("The selected folder has no downloadable files.");
  return { revision, files };
}

// src/download/background.js
var { deviceOS: deviceOS2, isRootScript: isRootScript2, officialDownload: officialDownload2, releaseGroup: releaseGroup2 } = globalThis.GHEDownloadMatch;
var GitHubApiError = class extends Error {
};
var rateLimitMessage = "GitHub’s request limit has been reached. Try again later.";
var apiQueue = Promise.resolve();
var resumeApi;
function isRepositoryRequest(message, sender) {
  const validPart = (part) => typeof part === "string" && /^[\w.-]+$/.test(part) && part !== "." && part !== "..";
  if (!validPart(message.owner) || !validPart(message.repo) || !sender.url) return false;
  const page = new URL(sender.url);
  const [, owner, repo] = page.pathname.toLowerCase().split("/");
  return page.origin === "https://github.com" && owner === message.owner.toLowerCase() && repo === message.repo.toLowerCase() && (!message.tag || typeof message.tag === "string" && message.tag.split("/").every((p) => p && p !== "." && p !== ".."));
}
function readApi(path, signal, optional = false) {
  const request = apiQueue.then(() => fetchApi(path, signal, optional));
  apiQueue = request.catch(() => {
  });
  return request;
}
async function fetchApi(path, signal, optional) {
  resumeApi ??= (await chrome.storage.session.get("resumeApi").catch(() => ({}))).resumeApi || 0;
  if (Date.now() < resumeApi) throw new GitHubApiError(rateLimitMessage);
  let response;
  try {
    response = await fetch("https://api.github.com/repos/" + path, {
      signal,
      credentials: "omit",
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" }
    });
  } catch {
    throw new GitHubApiError(signal.aborted ? "GitHub took too long to respond. Try again." : "Could not reach GitHub. Check your connection and try again.");
  }
  const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
  const retryAfter = response.headers.get("retry-after");
  const limited = response.status === 429 || response.status === 403 && (exhausted || retryAfter !== null || /rate limit/i.test((await response.json().catch(() => null))?.message));
  if (limited || exhausted && (response.ok || response.status === 404)) {
    const now = Date.now();
    const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1e3 : 0;
    const retry = retryAfter === null ? 0 : Number.isFinite(Number(retryAfter)) ? now + Number(retryAfter) * 1e3 : Date.parse(retryAfter);
    const until = Math.max(reset || 0, retry || 0);
    resumeApi = until > now ? until : now + 6e4;
    await chrome.storage.session.set({ resumeApi }).catch(() => {
    });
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
  const base = "https://github.com/" + project.full_name + "/raw/refs/" + (isTag ? "tags/" : "heads/") + ref.split("/").map(encodeURIComponent).join("/") + "/";
  return files.filter((file) => {
    if (file.type !== "file" || !file.download_url || !file.size || file.size > 1024 * 1024) return false;
    return isRootScript2(file.name, project.name);
  }).map(({ name }) => ({ name, url: base + encodeURIComponent(name) + "?download=1" }));
}
async function findDownloads({ owner, repo, tag, os, arch }) {
  const path = owner + "/" + repo;
  const signal = AbortSignal.timeout(2e4);
  const platform = deviceOS2(os);
  let notice;
  async function read(suffix, optional) {
    try {
      return await readApi(path + suffix, signal, optional);
    } catch (error) {
      notice ||= error.message;
      return null;
    }
  }
  const marked = !tag && await read("/releases/latest", true);
  const markedGroup = marked && !marked.draft && apiReleaseGroup(marked, path, marked.tag_name, platform, arch);
  if (markedGroup?.choices.some((choice2) => choice2.rank > 0) || !platform && markedGroup?.choices.length) {
    return { groups: [markedGroup], direct: markedGroup.direct };
  }
  const page = !notice && (tag ? await read("/releases/tags/" + encodeURIComponent(tag), true) : await read("/releases?per_page=4", true));
  const recent = Array.isArray(page) ? page : [];
  const latest = [marked, ...recent].find((r) => r && !r.draft && !r.prerelease);
  const primary = tag ? page || (latest?.tag_name === tag ? latest : null) : latest;
  const others = tag ? [latest] : recent;
  const candidates = [primary, ...others];
  const releases = candidates.filter((r, i) => r && !r.draft && candidates.findIndex((item) => item?.tag_name === r.tag_name) === i);
  const groups = releases.map((r) => apiReleaseGroup(r, path, latest?.tag_name, platform, arch)).filter((group) => group.choices.length);
  const primaryGroup = groups.find((group) => group.tag === primary?.tag_name);
  if (tag && primaryGroup) groups.splice(1);
  let official = null;
  let source = false;
  const sourceTag = tag || primary?.tag_name;
  if (!notice && (!groups.length || tag && !primaryGroup)) {
    const project = await read("");
    if (project) {
      const links = releases.flatMap((release) => [...(release.body || "").matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/gi)].map(([, text, href]) => [text, href]));
      official = officialDownload2(project.homepage, links);
      const ref = sourceTag || project.default_branch;
      const files = ref && await read("/contents?ref=" + encodeURIComponent(ref), true);
      if (Array.isArray(files)) {
        const choices = rootScripts(files, project, ref, Boolean(sourceTag));
        if (choices.length) groups.unshift({
          tag: ref,
          latest: ref === latest?.tag_name,
          prerelease: Boolean(primary?.prerelease),
          choices
        });
      }
    }
    source = !official;
  }
  const compatible = tag ? primaryGroup : groups.find((group) => !group.prerelease && group.choices.some((choice2) => choice2.rank > 0));
  const choice = compatible || groups[0];
  return {
    groups: choice ? [choice] : [],
    direct: !notice && compatible?.direct,
    official,
    source,
    sourceTag,
    notice
  };
}
function apiReleaseGroup(release, path, latest, os, arch) {
  const base = "https://github.com/" + path + "/releases/download/" + encodeURIComponent(release.tag_name) + "/";
  const assets = (release.assets || []).filter((asset) => asset.state === "uploaded" && asset.size > 0).map(({ name }) => ({ name, url: base + encodeURIComponent(name) }));
  return releaseGroup2(release, assets, latest, os, arch);
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!["quick-download", "selected-download"].includes(message?.type) || !isRepositoryRequest(message, sender)) return false;
  const request = message.type === "quick-download" ? findDownloads(message) : selectedFiles(message, readApi, GitHubApiError);
  request.then(reply, (error) => reply({ error: error.message, webFallback: error instanceof GitHubApiError }));
  return true;
});

// src/search/scope.js
(() => {
  function repositoryQuery(href) {
    const url = new URL(href);
    const params = url.searchParams;
    if (url.origin !== "https://github.com" || url.pathname !== "/search" || params.has("type") && params.get("type").toLowerCase() !== "repositories" || ["p", "page"].some((key) => params.has(key) && !/^[1-9]\d{0,2}$/.test(params.get(key)))) return null;
    const query = params.get("q");
    if (!query?.trim() || query.length > 256 || /[\r\n]/u.test(query) || /(?:^|\s)(?:is|visibility):(?:"?(?:private|internal|unlisted)\b)/iu.test(query)) return null;
    return query;
  }
  globalThis.gheSearchScope = Object.freeze({
    repositoryQuery,
    enabledKey: "gheCrossLanguageEnabled"
  });
})();

// src/search/query.mjs
var WORD = /^\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*$/u;
var TRANSLATED_WORD = /^\p{L}[\p{L}\p{M}]*(?:['’\-‐‑]\p{L}[\p{L}\p{M}]*)*$/u;
var DECORATIVE_QUOTES = /* @__PURE__ */ new Map([["«", "»"], ["“", "”"], ["‘", "’"], ["「", "」"], ["『", "』"]]);
var OPERATOR = /^(?:AND|OR|NOT)$/;
var QUOTED = /"(?:\\[\s\S]|[^"\\])*"/gu;
var REPOSITORY_QUALIFIERS = /* @__PURE__ */ new Set([
  "archived",
  "created",
  "deployable",
  "deployed",
  "followers",
  "fork",
  "forks",
  "good-first-issues",
  "has",
  "help-wanted-issues",
  "in",
  "is",
  "language",
  "license",
  "mirror",
  "org",
  "pushed",
  "repo",
  "size",
  "stars",
  "sort",
  "template",
  "topic",
  "topics",
  "user",
  "visibility"
]);
var QUALIFIER = /^-?([a-z][\w.-]*):\S/i;
var UNSPACED_PHRASE = /^[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{M}]+$/u;
var tokens = /(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|[^\s"\\])+/gu;
function isPlainWord(token) {
  return WORD.test(token) && !/^[A-Z]{2,}$/.test(token) && !/.[A-Z]/.test(token);
}
function isCompoundWord(token) {
  const parts = token.split(/[-‐‑]/u);
  return parts.length > 1 && !/.[A-Z]/.test(token) && parts.every(isPlainWord);
}
function isRepositoryQualifier(token) {
  const qualifier = QUALIFIER.exec(token)?.[1].toLowerCase();
  return REPOSITORY_QUALIFIERS.has(qualifier) || qualifier?.startsWith("props.");
}
function findTextSpans(query, isKnownTerm) {
  const spans = [];
  let end = 0;
  let span;
  let onlyTerm;
  let termCount = 0;
  for (const { 0: token2, index: index2 } of query.matchAll(tokens)) {
    if (query.slice(end, index2).trim()) return [];
    end = index2 + token2.length;
    const unquoted = token2.replace(QUOTED, "");
    if (/^-?\//.test(unquoted) || /[()\x60]/.test(unquoted)) return [];
    if (!isRepositoryQualifier(token2)) {
      termCount++;
      if (termCount === 1) onlyTerm = { token: token2, index: index2 };
    }
    const plain = isPlainWord(token2);
    if (!plain && !isCompoundWord(token2)) {
      span = void 0;
      continue;
    }
    if (span) {
      span.end = end;
      span.hasPlainWord ||= plain;
    } else {
      span = { start: index2, end, hasPlainWord: plain };
      spans.push(span);
    }
  }
  if (query.slice(end).trim()) return [];
  const textSpans = spans.filter((span2) => span2.hasPlainWord);
  if (textSpans.length || termCount !== 1) return textSpans;
  const { token, index } = onlyTerm;
  if (isKnownTerm?.(token)) return [{ start: index, end: index + token.length }];
  if (!token.startsWith('"') || !token.endsWith('"')) return [];
  const phrase = token.slice(1, -1);
  const words = phrase.split(/\s+/u);
  if (isKnownTerm?.(phrase) || words.some(isPlainWord) && words.every((word) => isPlainWord(word) || isCompoundWord(word)) && (words.length > 1 || UNSPACED_PHRASE.test(phrase))) {
    return [{ start: index + 1, end: index + token.length - 1 }];
  }
  return [];
}
function plainText(output) {
  if (typeof output !== "string") return void 0;
  const text = output.trim().replace(/[.!?。！？؟।]+$/u, "").trimEnd().replace(/\p{Zs}+/gu, " ");
  const words = text.split(" ").map((word) => {
    const closing = DECORATIVE_QUOTES.get(word[0]);
    return closing && word.endsWith(closing) ? word.slice(1, -1) : word;
  });
  if (words.every((word) => TRANSLATED_WORD.test(word) && !OPERATOR.test(word))) return words.join(" ");
}
async function translateSeparately(texts, source, target, translate2) {
  const outputs = [];
  try {
    for (const text of texts) {
      const output = plainText(await translate2(text, source, target));
      if (!output) return void 0;
      outputs.push(output);
    }
  } catch {
    return void 0;
  }
  return outputs;
}
async function buildSearchQueries(query, {
  source,
  languages: languages2,
  translate: translate2,
  translateBatch,
  isKnownTerm,
  onInvalidTranslation
}) {
  const queries = [{ language: source, query }];
  const supported = new Set(languages2);
  if (supported.size < 2 || source !== void 0 && !supported.has(source)) return queries;
  if (source === void 0 && !translateBatch) return queries;
  const spans = findTextSpans(query, isKnownTerm);
  if (!spans.length) return queries;
  const texts = spans.map(({ start, end }) => query.slice(start, end));
  const targets = [...supported].filter((language) => language !== source);
  let batch;
  if (translateBatch) {
    try {
      batch = await translateBatch({ texts, source, targets });
    } catch {
      return queries;
    }
    const detected = source ?? batch?.source;
    if (!supported.has(detected)) return queries;
    queries[0].language = detected;
  }
  const queryKey = (value) => value.normalize().toLowerCase().trim().replace(/\s+/gu, " ");
  const seen = /* @__PURE__ */ new Set([queryKey(query)]);
  for (const language of targets) {
    if (language === queries[0].language) continue;
    let outputs;
    if (translateBatch) {
      const values = batch?.translations instanceof Map ? batch.translations.get(language) : void 0;
      if (Array.isArray(values)) {
        outputs = Array.from(values, plainText);
        if (outputs.length !== spans.length || outputs.some((output) => !output)) onInvalidTranslation?.(language);
      }
    } else {
      outputs = await translateSeparately(texts, source, language, translate2);
    }
    if (outputs?.length !== spans.length || outputs.some((output) => !output)) continue;
    let cursor = 0;
    let variant = "";
    for (const [index, { start, end }] of spans.entries()) {
      variant += query.slice(cursor, start) + outputs[index];
      cursor = end;
    }
    variant += query.slice(cursor);
    const key = queryKey(variant);
    if (seen.has(key)) continue;
    seen.add(key);
    queries.push({ language, query: variant });
  }
  return queries;
}
function unionTerm(query) {
  let cursor = 0;
  let start;
  let end;
  let afterTerm = false;
  let quoted = false;
  for (const { 0: token, index } of query.matchAll(tokens)) {
    if (query.slice(cursor, index).trim()) return;
    cursor = index + token.length;
    if (isRepositoryQualifier(token)) {
      afterTerm ||= start !== void 0;
      continue;
    }
    if (afterTerm || quoted) return;
    const literal = token.startsWith('"') && token.endsWith('"');
    if (literal && start !== void 0) return;
    const words = literal ? token.slice(1, -1).split(/\s+/u) : [token];
    if (words.some((word) => !TRANSLATED_WORD.test(word) || OPERATOR.test(word))) return;
    quoted = literal;
    start ??= index;
    end = cursor;
  }
  if (start === void 0 || query.slice(cursor).trim()) return;
  return { prefix: query.slice(0, start), term: query.slice(start, end), suffix: query.slice(end) };
}
function groupRepositoryQueries(queries) {
  const groups = [];
  let group = [];
  let length = 0;
  function flush() {
    const first = group[0];
    if (group.length === 1) groups.push(first.query);
    if (group.length > 1) {
      const alternatives = group.map(({ term }) => term.startsWith('"') ? term : '"' + term + '"');
      groups.push(first.prefix + alternatives.join(" OR ") + first.suffix);
    }
    group = [];
    length = 0;
  }
  for (const query of queries) {
    const part = unionTerm(query);
    if (!part) {
      flush();
      groups.push(query);
      continue;
    }
    const { term, prefix, suffix } = part;
    const size = Array.from(term).length + (term.startsWith('"') ? 0 : 2);
    if (group.length && (group.length === 6 || length + size > 250 || group[0].prefix !== prefix || group[0].suffix !== suffix)) {
      flush();
    }
    group.push({ query, term, prefix, suffix });
    length += size;
  }
  flush();
  return groups;
}

// src/search/translation/language.mjs
var scripts = /* @__PURE__ */ new Map([
  ["ar", /\p{sc=Arabic}/u],
  ["hi", /\p{sc=Devanagari}/u],
  ["ja", /[\p{sc=Hiragana}\p{sc=Katakana}]/u],
  ["ko", /\p{sc=Hangul}/u],
  ["ru", /\p{sc=Cyrillic}/u],
  ["th", /\p{sc=Thai}/u]
]);
var han = /\p{sc=Han}/u;
var latin = /\p{sc=Latin}/u;
var shortEnglish = /^[a-z\s'’\-‐‑]+$/i;
var indonesianHints = /* @__PURE__ */ new Set(["jv", "ms", "su"]);
function supportedLanguage(candidate, languages2) {
  const language = /^zh(?:-CN|-Hans)?$/i.test(candidate) ? "zh-Hans" : candidate;
  if (languages2.includes(language)) return language;
}
async function querySource(texts, languages2, detectLanguage) {
  const text = texts.join(" ").normalize("NFC");
  const detection = await detectLanguage?.(text);
  const scriptMatches = [...scripts].filter(([, pattern]) => pattern.test(text));
  if (scriptMatches.length === 1) return scriptMatches[0][0];
  if (scriptMatches.length > 1) return;
  const first = detection?.languages?.[0];
  const candidate = supportedLanguage(first?.language, languages2);
  if (detection?.isReliable) return candidate;
  if (han.test(text)) return "zh-Hans";
  if (candidate && first.percentage >= 95 && latin.test(text) && (text.trim().split(/\s+/u).length >= 3 || !shortEnglish.test(text))) return candidate;
  if (first?.percentage >= 95 && indonesianHints.has(first.language) && languages2.includes("id") && text.trim().split(/\s+/u).length >= 3) return "id";
  if (shortEnglish.test(text)) return "en";
}

// src/search/translation/terms.mjs
var languages = Object.freeze([
  "en",
  "zh-Hans",
  "es",
  "pt",
  "ru",
  "ja",
  "ko",
  "de",
  "fr",
  "id",
  "hi",
  "ar",
  "it",
  "tr",
  "vi",
  "th",
  "pl"
]);
var concepts = [
  "task queue|任务队列|cola de tareas|fila de tarefas|очередь задач|タスクキュー|작업 큐|Aufgabenwarteschlange|file de tâches|antrean tugas|कार्य कतार|طابور المهام|coda di attività|görev kuyruğu|hàng đợi tác vụ|คิวงาน|kolejka zadań",
  "database backup|数据库备份|copia de seguridad de base de datos|backup de banco de dados|резервное копирование базы данных|データベースバックアップ|데이터베이스 백업|Datenbanksicherung|sauvegarde de base de données|cadangan basis data|डेटाबेस बैकअप|نسخ احتياطي لقاعدة البيانات|backup del database|veritabanı yedekleme|sao lưu cơ sở dữ liệu|สำรองฐานข้อมูล|kopia zapasowa bazy danych",
  "machine learning|机器学习|aprendizaje automático|aprendizado de máquina|машинное обучение|機械学習|기계 학습|maschinelles Lernen|apprentissage automatique|pembelajaran mesin|मशीन लर्निंग|تعلم الآلة|apprendimento automatico|makine öğrenmesi|học máy|การเรียนรู้ของเครื่อง|uczenie maszynowe",
  "machine translation|机器翻译|traducción automática|tradução automática|машинный перевод|機械翻訳|기계 번역|maschinelle Übersetzung|traduction automatique|terjemahan mesin|मशीन अनुवाद|الترجمة الآلية|traduzione automatica|makine çevirisi|dịch máy|การแปลด้วยเครื่อง|tłumaczenie maszynowe",
  "incremental backup|增量备份|copia de seguridad incremental|backup incremental|инкрементное резервное копирование|増分バックアップ|증분 백업|inkrementelle Sicherung|sauvegarde incrémentielle|pencadangan inkremental|वृद्धिशील बैकअप|نسخ احتياطي تزايدي|backup incrementale|artımlı yedekleme|sao lưu gia tăng|การสำรองข้อมูลส่วนเพิ่ม|przyrostowa kopia zapasowa",
  "rate limiter|限流器|limitador de tasa|limitador de taxa|ограничитель частоты запросов|レートリミッター|요청 제한기|Ratenbegrenzer|limiteur de débit|pembatas laju permintaan|अनुरोध दर सीमक|محدد معدل الطلبات|limitatore di frequenza|istek hız sınırlayıcı|bộ giới hạn tốc độ yêu cầu|ตัวจำกัดอัตราคำขอ|ogranicznik częstotliwości żądań",
  "cache invalidation|缓存失效|invalidación de caché|invalidação de cache|инвалидация кэша|キャッシュ無効化|캐시 무효화|Cache-Invalidierung|invalidation du cache|invalidasi cache|कैश अमान्यकरण|إبطال ذاكرة التخزين المؤقت|invalidazione della cache|önbellek geçersiz kılma|vô hiệu hóa bộ nhớ đệm|การทำให้แคชใช้ไม่ได้|unieważnianie pamięci podręcznej",
  "static site generator|静态网站生成器|generador de sitios estáticos|gerador de sites estáticos|генератор статических сайтов|静的サイトジェネレーター|정적 사이트 생성기|statischer Seitengenerator|générateur de sites statiques|generator situs statis|स्थिर साइट जनरेटर|مولد مواقع ثابتة|generatore di siti statici|statik site oluşturucu|trình tạo trang web tĩnh|ตัวสร้างเว็บไซต์แบบคงที่|generator stron statycznych",
  "event-driven architecture|事件驱动架构|arquitectura dirigida por eventos|arquitetura orientada a eventos|событийно-ориентированная архитектура|イベント駆動アーキテクチャ|이벤트 기반 아키텍처|ereignisgesteuerte Architektur|architecture événementielle|arsitektur berbasis peristiwa|घटना संचालित वास्तुकला|معمارية مدفوعة بالأحداث|architettura guidata dagli eventi|olay güdümlü mimari|kiến trúc hướng sự kiện|สถาปัตยกรรมขับเคลื่อนด้วยเหตุการณ์|architektura sterowana zdarzeniami",
  "password manager|密码管理器|gestor de contraseñas|gerenciador de senhas|менеджер паролей|パスワードマネージャー|비밀번호 관리자|Passwortmanager|gestionnaire de mots de passe|pengelola kata sandi|पासवर्ड प्रबंधक|مدير كلمات المرور|gestore di password|parola yöneticisi|trình quản lý mật khẩu|ตัวจัดการรหัสผ่าน|menedżer haseł",
  "file manager|文件管理器|gestor de archivos|gerenciador de arquivos|файловый менеджер|ファイルマネージャー|파일 관리자|Dateimanager|gestionnaire de fichiers|pengelola berkas|फ़ाइल प्रबंधक|مدير الملفات|gestore di file|dosya yöneticisi|trình quản lý tệp|ตัวจัดการไฟล์|menedżer plików",
  "unit testing|单元测试|pruebas unitarias|testes unitários|модульное тестирование|単体テスト|단위 테스트|Komponententests|tests unitaires|pengujian unit|इकाई परीक्षण|اختبار الوحدة|test unitari|birim testi|kiểm thử đơn vị|การทดสอบหน่วย|testy jednostkowe",
  "load balancer|负载均衡器|balanceador de carga|balanceador de carga|балансировщик нагрузки|ロードバランサー|로드 밸런서|Lastverteiler|répartiteur de charge|penyeimbang beban|लोड बैलेंसर|موازن الحمل|bilanciatore di carico|yük dengeleyici|bộ cân bằng tải|ตัวกระจายภาระงาน|moduł równoważenia obciążenia",
  "command line interface|命令行界面|interfaz de línea de comandos|interface de linha de comando|интерфейс командной строки|コマンドラインインターフェース|명령줄 인터페이스|Kommandozeilenschnittstelle|interface en ligne de commande|antarmuka baris perintah|कमांड लाइन इंटरफ़ेस|واجهة سطر الأوامر|interfaccia a riga di comando|komut satırı arayüzü|giao diện dòng lệnh|ส่วนติดต่อบรรทัดคำสั่ง|interfejs wiersza poleceń",
  "dependency injection|依赖注入|inyección de dependencias|injeção de dependências|внедрение зависимостей|依存性の注入|의존성 주입|Abhängigkeitsinjektion|injection de dépendances|injeksi dependensi|निर्भरता इंजेक्शन|حقن التبعيات|iniezione delle dipendenze|bağımlılık enjeksiyonu|tiêm phụ thuộc|การฉีดการพึ่งพา|wstrzykiwanie zależności",
  "full-text search|全文搜索|búsqueda de texto completo|busca de texto completo|полнотекстовый поиск|全文検索|전문 검색|Volltextsuche|recherche en texte intégral|pencarian teks lengkap|पूर्ण पाठ खोज|البحث في النص الكامل|ricerca a testo completo|tam metin arama|tìm kiếm toàn văn|การค้นหาข้อความแบบเต็ม|wyszukiwanie pełnotekstowe",
  "terminal emulator|终端模拟器|emulador de terminal|emulador de terminal|эмулятор терминала|端末エミュレーター|터미널 에뮬레이터|Terminalemulator|émulateur de terminal|emulator terminal|टर्मिनल एमुलेटर|محاكي طرفية|emulatore di terminale|terminal emülatörü|trình giả lập thiết bị đầu cuối|โปรแกรมจำลองเทอร์มินัล|emulator terminala",
  "package manager|包管理器|gestor de paquetes|gerenciador de pacotes|менеджер пакетов|パッケージマネージャー|패키지 관리자|Paketmanager|gestionnaire de paquets|pengelola paket|पैकेज प्रबंधक|مدير الحزم|gestore di pacchetti|paket yöneticisi|trình quản lý gói|ตัวจัดการแพ็กเกจ|menedżer pakietów",
  "syntax highlighting|语法高亮|resaltado de sintaxis|realce de sintaxe|подсветка синтаксиса|シンタックスハイライト|구문 강조|Syntaxhervorhebung|coloration syntaxique|penyorotan sintaks|सिंटैक्स हाइलाइटिंग|تمييز بناء الجملة|evidenziazione della sintassi|sözdizimi vurgulama|tô sáng cú pháp|การเน้นไวยากรณ์|podświetlanie składni",
  "image compression|图像压缩|compresión de imágenes|compressão de imagens|сжатие изображений|画像圧縮|이미지 압축|Bildkompression|compression d’image|kompresi gambar|छवि संपीड़न|ضغط الصور|compressione delle immagini|görüntü sıkıştırma|nén hình ảnh|การบีบอัดรูปภาพ|kompresja obrazów",
  "log rotation|日志轮转|rotación de registros|rotação de logs|ротация логов|ログローテーション|로그 로테이션|Log-Rotation|rotation des journaux|rotasi log|लॉग रोटेशन|تدوير السجلات|rotazione dei log|günlük döndürme|xoay vòng nhật ký|การหมุนเวียนบันทึก|rotacja logów",
  "filesystem snapshots|文件系统快照|instantáneas del sistema de archivos|instantâneos do sistema de arquivos|снимки файловой системы|ファイルシステムのスナップショット|파일시스템 스냅샷|Dateisystem-Snapshots|instantanés du système de fichiers|snapshot sistem berkas|फ़ाइल सिस्टम स्नैपशॉट|لقطات نظام الملفات|istantanee del file system|dosya sistemi anlık görüntüleri|ảnh chụp hệ thống tệp|สแนปช็อตระบบไฟล์|migawki systemu plików"
].map((row) => row.split("|"));
function exactKey(text) {
  return text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");
}
function termKey(text) {
  return exactKey(text).replace(/[-‐‑\s]+/gu, " ");
}
var termIndex = /* @__PURE__ */ new Map();
for (const terms of concepts) {
  for (const [index, term] of terms.entries()) {
    const key = termKey(term);
    const previous = termIndex.get(key);
    if (previous?.terms === terms) previous.sources.add(languages[index]);
    else termIndex.set(key, { terms, sources: /* @__PURE__ */ new Set([languages[index]]) });
  }
}
function technicalTerms(texts) {
  if (!texts.length) return;
  const matches = texts.map((text) => termIndex.get(termKey(text)));
  if (matches.some((match) => !match)) return;
  const candidates = [...matches[0].sources].filter((language) => matches.every((match) => match.sources.has(language)));
  const source = candidates.find((language) => matches.every(({ terms }, index) => exactKey(terms[languages.indexOf(language)]) === exactKey(texts[index]))) || candidates[0];
  if (!source) return;
  return {
    source,
    translations: new Map(languages.map((language, index) => [language, matches.map(({ terms }) => terms[index])]))
  };
}

// src/search/translation/open.js
var translationDocument = "search/translation/index.html";
var opening;
async function openTranslator() {
  if (opening) return opening;
  const url = chrome.runtime.getURL(translationDocument);
  opening = (async () => {
    if (chrome.runtime.getContexts) {
      const documents = await chrome.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"],
        documentUrls: [url]
      });
      if (documents.length) return;
    } else if ((await clients.matchAll()).some((client) => client.url === url)) {
      return;
    }
    await chrome.offscreen.createDocument({
      url: translationDocument,
      reasons: ["WORKERS"],
      justification: "Translate GitHub text on this device."
    });
  })();
  try {
    await opening;
  } finally {
    opening = void 0;
  }
}

// src/search/background.js
{
  const { repositoryQuery, enabledKey } = globalThis.gheSearchScope;
  const plans = /* @__PURE__ */ new Map();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || changes[enabledKey]?.newValue !== false) return;
    plans.clear();
    void chrome.runtime.sendMessage({ type: "ghe-cancel-translation" }).catch(() => {
    });
  });
  async function translate2(source, texts, targets, progress) {
    await openTranslator();
    const reply = await chrome.runtime.sendMessage({ type: "ghe-translate-on-device", source, texts, targets, progress });
    if (!reply || reply.failed) throw new Error("Translation failed.");
    return reply.translation;
  }
  const isKnownTerm = (term) => Boolean(technicalTerms([term]));
  async function variants(query, progress) {
    if (plans.has(query)) return plans.get(query);
    let failed = false;
    const job = buildSearchQueries(query, {
      languages,
      isKnownTerm,
      onInvalidTranslation() {
        failed = true;
      },
      async translateBatch({ texts, targets }) {
        const known = technicalTerms(texts);
        if (known) return known;
        try {
          const source = await querySource(texts, languages, (text) => chrome.i18n.detectLanguage(text));
          const result = await translate2(source, texts, targets, progress);
          failed = !result || result.entries.length !== targets.length - 1;
          if (result) return { source: result.source, translations: new Map(result.entries) };
        } catch {
          failed = true;
        }
      }
    }).then(([, ...translated]) => {
      if (failed && plans.get(query) === job) plans.delete(query);
      const supplements = translated.map((plan) => plan.query);
      return {
        groups: supplements.length ? groupRepositoryQueries(supplements) : null,
        partial: failed
      };
    });
    if (plans.size >= 16) plans.delete(plans.keys().next().value);
    plans.set(query, job);
    return job;
  }
  async function handle(query, progress) {
    const prefs = await chrome.storage.local.get(enabledKey);
    if (prefs[enabledKey] !== true) return null;
    return { query, ...await variants(query, progress) };
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === "ghe-translation-progress" && sender.id === chrome.runtime.id && !sender.tab && sender.url === chrome.runtime.getURL(translationDocument)) {
      const { tabId: tabId2, requestId, ready, total } = message;
      void chrome.tabs.sendMessage(tabId2, { type: message.type, requestId, ready, total }, { frameId: 0 }).catch(() => {
      });
      return false;
    }
    if (message?.type !== "ghe-repository-search" || sender.id !== chrome.runtime.id || sender.frameId !== 0 || sender.origin !== "https://github.com" || typeof message.href !== "string" || !URL.canParse(message.href)) return false;
    const query = repositoryQuery(message.href);
    if (!query) return false;
    const tabId = sender.tab?.id;
    const progress = Number.isInteger(tabId) && typeof message.requestId === "string" && /^[a-f0-9-]{36}$/.test(message.requestId) ? { tabId, requestId: message.requestId } : void 0;
    handle(query, progress).then(reply, () => reply(null));
    return true;
  });
}

// src/site-translation/background.js
function pageLanguage(tag) {
  if (typeof tag !== "string") return;
  const exact = supportedLanguage(tag, languages);
  if (exact) return exact;
  const base = tag.toLowerCase().split("-")[0];
  if (base !== "zh" && languages.includes(base)) return base;
}
async function translate(items, target, declared) {
  const fallback = pageLanguage(declared);
  const resolved = await Promise.all(items.map(async ({ text, language }) => {
    if (!text) return { text, source: target };
    const tagged = pageLanguage(language);
    if (tagged) return { text, source: tagged };
    if (language && language !== "und") return { text };
    let evidence;
    const source = await querySource([text], languages, async (sample) => {
      evidence = await chrome.i18n.detectLanguage(sample).catch(() => void 0);
      return evidence;
    });
    return { text, source: source || (!evidence?.isReliable ? fallback : void 0) };
  }));
  await openTranslator();
  return chrome.runtime.sendMessage({ type: "ghe-translate-page-batch", items: resolved, target });
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== chrome.runtime.id || sender.frameId !== 0 || sender.origin !== "https://github.com" || !sender.tab) return false;
  if (message.type === "ghe-page-language-list") {
    reply(languages);
    return false;
  }
  if (message.type !== "ghe-page-translate" || !languages.includes(message.target) || !Array.isArray(message.items) || !message.items.length || message.items.length > 32 || !message.items.every((item) => typeof item?.text === "string" && item.text.length <= 2400 && typeof item.language === "string" && item.language.length <= 45)) return false;
  translate(message.items, message.target, message.declared).then(reply, () => reply(null));
  return true;
});
