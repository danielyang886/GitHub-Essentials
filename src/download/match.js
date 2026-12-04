"use strict";

// Release attachments are publisher-selected. Exclude recognizable sidecars and
// keep unfamiliar formats, including source files that are themselves the product.
function isSidecar(name) {
  // Only interpret descriptive words inside archive or metadata filenames.
  const stem = name.replace(/\.(?:(?:tar\.)?(?:gz|xz|bz2|zst)|tar|tgz|zip|7z|txt|md|json|xml|ya?ml|html?)$/i, "");
  if (/\.(?:asc|sig|sign|p7s|minisig|map|sha(?:1|224|256|384|512)(?:sums?)?|md5|checksum|blockmap|zsync|sigstore|dbg|debug|pdb|dsym|ddeb|snupkg|admx|adml)$/i.test(stem)) return true;
  if (/^(?:checksums?|sha(?:1|224|256|384|512)sums?|md5sums?|release[-_. ]*notes|changelogs?|readme|licenses?)$/i.test(stem)) return true;
  if (stem === name) return false;
  return /(?:^|[^a-z0-9])(?:checksums?|sha(?:1|224|256|384|512)(?:sums?)?|signatures?|attestations?|sbom|spdx|debug(?:$|[-_. ]?(?:info|symbols?))|dbgsym|symbols|pdb|admx|adml|group[-_. ]*polic(?:y|ies)(?:[-_. ]*(?:objects?|templates?|files?))+)(?=$|[^a-z0-9])/i.test(stem);
}

const platforms = [
  ["Windows", /\b(?:win(?:dows)?(?:32|64)?|msvc)\b/i, /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|bat|cmd)$/i],
  ["macOS", /\b(?:mac(?:osx?|intosh)?|osx|darwin)\b/i, /\.dmg$/i],
  ["Linux", /\b(?:linux|ubuntu|debian|alpine|fedora)\b/i, /\.(?:deb|rpm|appimage|flatpak(?:ref)?)$/i],
  ["Android", /\bandroid\b/i, /\.(?:apks?|aab)$/i],
  ["iOS", /\b(?:ios|ipados)\b/i, /\.ipa$/i]
];

function assetArchitecture(name) {
  if (/\b(?:universal2?|noarch|anycpu)\b/.test(name)) return "universal";
  const matches = name.match(/\b(?:x86-64|x64|amd64|aarch64|arm64|x86|i[3-6]86|armhf|armv[67]l?)\b/g) || [];
  const arches = new Set(matches.map(arch => {
    if (/^(?:x86-64|x64|amd64)$/.test(arch)) return "x64";
    if (/^(?:aarch64|arm64)$/.test(arch)) return "arm64";
    return /^(?:x86|i[3-6]86)$/.test(arch) ? "x86" : "arm";
  }));
  return arches.size === 1 ? [...arches][0] : "";
}

function installationPreference(name) {
  const format = name.match(/\.(?:tar\.\w+|\w+)$/)?.[0].toLowerCase() || "";
  const stem = name.slice(0, name.length - format.length)
    .replace(/([a-z\d])([A-Z])/g, "$1-$2").toLowerCase().replace(/[_ ]+/g, "-");
  const user = /\b(?:user-?(?:setup|installer)|per-user|current-user)\b/;
  const system = /\b(?:(?:system|machine)-?(?:setup|installer)|machine-?wide|per-machine|all-?users)\b/;
  const portable = /\b(?:portable|stand-?alone|no-?install)\b/;
  const family = stem.replace(user, "-").replace(system, "-").replace(portable, "-")
    .replace(/\b(?:setup|installer|install|windows|win(?:32|64)?|msvc|mac(?:osx?)?|osx|darwin|linux|android|ios|x86-64|x64|amd64|aarch64|arm64|x86|i[3-6]86|universal2?|noarch|anycpu)\b/g, "-")
    .replace(/[-.]+/g, "-").replace(/^-|-$/g, "");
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
  const families = new Map();
  for (const choice of choices) {
    if (choice.rank !== first.rank) break;
    const { family, priority } = installationPreference(choice.name);
    // Group only files whose names still identify the same product after removing packaging details.
    const key = family || choice.name;
    const best = families.get(key);
    if (!best || priority > best.priority) families.set(key, { priority, choices: [choice] });
    else if (priority === best.priority) best.choices.push(choice);
  }
  return [...families.values()].flatMap(group => group.choices);
}

function releaseGroup(release, assets, latest, os, arch) {
  const tag = release.tag_name;
  function rank(name) {
    if (!os) return 0;
    const tokens = name.toLowerCase().replaceAll("_", "-");
    const systems = platforms.filter(([, pattern, extension]) => pattern.test(tokens) || extension.test(name));
    if (systems.length !== 1 || systems[0][0] !== os) return 0;
    const target = assetArchitecture(tokens);
    if (arch && target === arch) return 3;
    if (target === "universal") return 2;
    return !target || !arch ? 1 : 0;
  }
  const choices = assets.filter(({ name }) => !isSidecar(name))
    .map(({ name, url }) => ({ name, url, rank: rank(name) }));
  choices.sort((a, b) => b.rank - a.rank);
  const [first, second] = choices;
  const direct = first?.rank >= 2 && first.rank !== second?.rank && !release.prerelease &&
    /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|dmg|pkg|appimage|apk|zip|7z|tgz|tar\.(?:gz|xz|bz2|zst))$/i.test(first.name) &&
    !/\b(?:src|source|sources|ubuntu|debian|alpine|fedora|musl|glibc)\b/i.test(first.name.replaceAll("_", "-"));

  return { tag, latest: tag === latest, prerelease: release.prerelease,
    choices, direct: direct ? first.url : null };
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
  return name.endsWith(".user.js") || (script && (script[1] === repo.toLowerCase() || script[1] === "install"));
}

function officialDownload(homepage, links) {
  // A download link in the maintainer's notes must belong to their declared site.
  let site;
  try { site = new URL(homepage); } catch { return null; }
  if (site.protocol !== "https:" || site.username || site.password || site.port ||
      /(^|\.)github\.com$/i.test(site.hostname)) return null;
  for (const [text, href] of links) {
    if (!/\bdownloads?\b|下载/i.test(text)) continue;
    try {
      const url = new URL(href);
      if (url.origin === site.origin && !url.username && !url.password) return { url: url.href };
    } catch { /* Ignore malformed links in release notes. */ }
  }
  return /(?:^|\/)downloads?(?:\/|\.html?$|$)/i.test(site.pathname) ? { url: site.href } : null;
}

globalThis.GHEDownloadMatch = { deviceOS, isRootScript, officialDownload, preferredFiles, releaseGroup };
