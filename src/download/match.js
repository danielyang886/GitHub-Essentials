"use strict";

// Release attachments are publisher-selected. Exclude recognizable sidecars and
// keep unfamiliar formats, including source files that are themselves the product.
function isSidecar(name) {
  // Only interpret descriptive words inside archive or metadata filenames.
  const stem = name.replace(/\.(?:(?:tar\.)?(?:gz|xz|bz2|zst)|tar|tgz|zip|7z|txt|md|json|xml|ya?ml|html?)$/i, "");
  if (/\.(?:asc|sig|sign|p7s|map|sha(?:1|224|256|384|512)(?:sums?)?|md5|blockmap|zsync|sigstore|dbg|debug|pdb|dsym|ddeb|snupkg|admx|adml)$/i.test(stem)) return true;
  if (/^(?:checksums?|sha(?:1|224|256|384|512)sums?|md5sums?|release[-_. ]*notes|changelogs?|readme|licenses?)$/i.test(stem)) return true;
  if (stem === name) return false;
  return /(?:^|[^a-z0-9])(?:checksums?|sha(?:1|224|256|384|512)(?:sums?)?|signatures?|attestations?|sbom|spdx|debug[-_. ]?(?:info|symbols?)|dbgsym|symbols|admx|adml|group[-_. ]*polic(?:y|ies)(?:[-_. ]*(?:objects?|templates?|files?))+)(?=$|[^a-z0-9])/i.test(stem);
}

const platforms = [
  ["Windows", /\b(?:win(?:dows)?(?:32|64)?|msvc)\b/i, /\.(?:exe|msi|msix(?:bundle)?|appx(?:bundle)?|bat|cmd)$/i],
  ["macOS", /\b(?:mac(?:osx?|intosh)?|osx|darwin)\b/i, /\.dmg$/i],
  ["Linux", /\b(?:linux|ubuntu|debian|alpine|fedora)\b/i, /\.(?:deb|rpm|appimage|flatpak(?:ref)?)$/i],
  ["Android", /\bandroid\b/i, /\.(?:apks?|aab)$/i],
  ["iOS", /\b(?:ios|ipados)\b/i, /\.ipa$/i]
];

function releaseGroup(release, path, latest, os) {
  const tag = release.tag_name;
  const base = "https://github.com/" + path + "/releases/download/" + encodeURIComponent(tag) + "/";
  const choices = release.assets.filter(asset => asset.state === "uploaded" && asset.size > 0 &&
    !isSidecar(asset.name)).map(({ name }) => {
    const tokens = name.replaceAll("_", "-");
    const labels = platforms.filter(([, pattern]) => pattern.test(tokens)).map(([label]) => label);
    const platform = labels.join(" / ") || platforms.find(([, , extension]) => extension.test(name))?.[0] || "";
    return { name, platform, url: base + encodeURIComponent(name) };
  });
  // Stable sort keeps GitHub's ordering within each tier.
  if (os) choices.sort((a, b) => Number(b.platform === os) - Number(a.platform === os));
  return { tag, latest: tag === latest, prerelease: release.prerelease,
    choices: choices.slice(0, 60), moreFiles: choices.length > 60 };
}

function deviceOS(value) {
  if (/android/i.test(value)) return "Android";
  if (/iphone|ipad|ios/i.test(value)) return "iOS";
  if (/^win/i.test(value)) return "Windows";
  if (/^mac/i.test(value)) return "macOS";
  if (/linux/i.test(value)) return "Linux";
  return "";
}
