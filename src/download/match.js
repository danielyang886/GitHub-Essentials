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

function releaseGroup(release, assets, latest, os, arch) {
  const tag = release.tag_name;
  function rank(name) {
    if (!os) return 0;
    const tokens = name.toLowerCase().replaceAll("_", "-");
    const systems = platforms.filter(([, pattern, extension]) => pattern.test(tokens) || extension.test(name));
    if (systems.length !== 1 || systems[0][0] !== os) return 0;
    const target = assetArchitecture(tokens);
    if (target === "universal" || (arch && target === arch)) return 2;
    return !target || !arch ? 1 : 0;
  }
  const choices = assets.filter(({ name }) => !isSidecar(name))
    .map(({ name, url }) => ({ name, url, rank: rank(name) }));
  choices.sort((a, b) => b.rank - a.rank);
  const matching = choices.filter(choice => choice.rank > 0);
  const [first] = matching;
  const direct = matching.length === 1 && first.rank === 2 && !release.prerelease &&
    /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|dmg|pkg|appimage|apk|zip|7z|tgz|tar\.(?:gz|xz|bz2|zst))$/i.test(first.name) &&
    !/\b(?:src|source|sources|ubuntu|debian|alpine|fedora|musl|glibc)\b/i.test(first.name.replaceAll("_", "-"));

  // Install scope still counts when deciding whether a download is unambiguous.
  const machineSetups = new Set(choices.filter(({ name }) => /usersetup[-_. ].*\.exe$/i.test(name))
    .map(({ name }) => name.replace(/usersetup(?=[-_. ])/i, match => match.slice(4))));
  const visible = choices.filter(({ name }) => !machineSetups.has(name)).slice(0, 12)
    .map(({ name, url }) => ({ name, url }));
  return { tag, latest: tag === latest, prerelease: release.prerelease,
    choices: visible, moreFiles: choices.length > visible.length, direct: direct ? first.url : null };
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
