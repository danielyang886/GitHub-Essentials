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

function releaseGroup(release, path, latest, os, arch) {
  const tag = release.tag_name;
  const base = "https://github.com/" + path + "/releases/download/" + encodeURIComponent(tag) + "/";
  const choices = (release.assets || []).filter(asset => asset.state === "uploaded" && asset.size > 0 &&
    !isSidecar(asset.name)).map(({ name }) => {
    const tokens = name.toLowerCase().replaceAll("_", "-");
    const labels = platforms.filter(([, pattern, extension]) => pattern.test(tokens) || extension.test(name))
      .map(([label]) => label);
    return { name, platform: labels.join(" / "), arch: assetArchitecture(tokens),
      url: base + encodeURIComponent(name) };
  });
  function rank(choice) {
    if (choice.platform !== os || !os) return 0;
    if (choice.arch === "universal" || (arch && choice.arch === arch)) return 2;
    return !choice.arch || !arch ? 1 : 0;
  }
  choices.sort((a, b) => rank(b) - rank(a));
  const matching = choices.filter(choice => rank(choice));
  const [first] = matching;
  const direct = matching.length === 1 && rank(first) === 2 && !release.prerelease &&
    /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|dmg|pkg|appimage|apk|zip|7z|tgz|tar\.(?:gz|xz|bz2|zst))$/i.test(first.name) &&
    !/\b(?:src|source|sources|ubuntu|debian|alpine|fedora|musl|glibc)\b/i.test(first.name.replaceAll("_", "-"));
  return { tag, latest: tag === latest, prerelease: release.prerelease,
    choices: choices.slice(0, 60), moreFiles: choices.length > 60, direct: direct ? first.url : null };
}

function deviceOS(value) {
  if (/android/i.test(value)) return "Android";
  if (/iphone|ipad|ios/i.test(value)) return "iOS";
  if (/^win/i.test(value)) return "Windows";
  if (/^mac/i.test(value)) return "macOS";
  if (/linux/i.test(value)) return "Linux";
  return "";
}
