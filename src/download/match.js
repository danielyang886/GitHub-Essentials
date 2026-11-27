(() => {
  "use strict";

  // Match complete filename components so "darwin" never matches "win".
  const token = pattern => new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?=$|[^a-z0-9])`);
  const systems = {
    windows: token("windows(?:7|8|10|11)?|win(?:32|64|7|8|10|11|dowsnt)?|mingw(?:32|64)?|msvc|cygwin"),
    macos: token("mac(?:osx|os)?|osx|darwin|macintosh"),
    linux: token("linux(?:32|64)?|ubuntu|debian|fedora|centos|alpine|archlinux|rhel|opensuse|nixos|manylinux[0-9]*|musllinux"),
    android: token("android"),
    ios: token("ios|iphoneos|ipados"),
    chromeos: token("chromeos|cros"),
    other: token("freebsd|openbsd|netbsd|dragonflybsd|solaris|illumos|aix|haiku|openwrt|tvos|watchos"),
  };
  const architectures = {
    x64: token("amd64|x64|intel64|x86-64"),
    x86: token("x86|i[3-6]86|ia32|386"),
    arm64: token("aarch64|arm64(?:e|ec)?|armv8a|apple[ ._-]?silicon"),
    arm: token("arm|arm32|armhf|armel|armv[5-8][a-z0-9]*|armeabi(?:-v7a)?"),
    other: token("ppc(?:32|64(?:le)?)?|powerpc(?:64(?:le)?)?|s390x?|riscv(?:32|64)?|mips[a-z0-9]*|sparc[a-z0-9]*|loongarch[a-z0-9]*|ia64"),
  };
  const auxiliary = token("src|nosrc|sources?|source[ ._-]?code|checksums?|sha(?:1|224|256|384|512)(?:sums?)?|md5(?:sums?)?|signatures?|attestations?|sbom|blockmap|zsync|debug(?:info|symbols)?|dbgsym|dbg|symbols?|dsym|pdb|headers?|devel|javadoc|documentation|docs|changelogs?|readme|licenses?|release[ ._-]?notes");
  const conditional = token("forge|neoforge|fabric|quilt|minecraft|bukkit|spigot|paper|musl|musleabi(?:hf)?|glibc|gnu|gnueabi(?:hf)?|avx(?:2|512)?|cuda[0-9]*|rocm|sse[0-9]*|arm64e|arm64ec|armel|armhf|armv[5-8][a-z0-9]*|win(?:dows)?(?:7|8|10|11)|ubuntu|debian|fedora|centos|alpine|archlinux|rhel|opensuse|nixos");
  const packages = [
    ["windows", /\.(?:exe|msi|msix|appx|msixbundle|appxbundle)$/],
    ["macos", /\.(?:dmg|pkg|app)$/],
    ["linux", /\.(?:appimage|deb|rpm|snap|flatpak|flatpakref)$/],
    ["android", /\.(?:apk|apks|xapk|aab)$/],
    ["ios", /\.ipa$/],
  ];
  const archive = /\.(?:zip|7z|rar|tar(?:\.(?:gz|xz|bz2|zst))?|tgz|tbz2?|txz|tzst|gz|xz|bz2|zst)$/;
  const script = /\.(?:ps1|bat|cmd|sh|bash|zsh|py|pyz|js|mjs|cjs|pl|rb|lua|fish)$/;
  const runtimePackage = /\.(?:jar|vsix|xpi|crx|whl|mrpack|mcpack|mcaddon|iso|img)$/;
  const companionExtension = /\.(?:sha[0-9]+|asc|sig|sign|p7s|pem|pdb|dll|lib|dylib|so(?:\.[0-9.]+)?|a|o|patch|diff|map|txt|json|xml|ya?ml|md)(?:\.(?:zip|gz|xz|bz2|zst))?$/;

  function matches(table, name) {
    return Object.keys(table).filter(key => table[key].test(name));
  }

  function classify(asset, platform) {
    if (!asset || typeof asset.name !== "string" || asset.size === 0 ||
        (asset.state && asset.state !== "uploaded")) return null;

    const name = asset.name.toLowerCase().trim();
    if (!name || auxiliary.test(name) || companionExtension.test(name)) return null;
    // Normalize overlapping aliases before matching the independent OS/CPU components.
    const normalized = name.replace(/(^|[^a-z0-9])x86[-_]64(?=$|[^a-z0-9])/g, "$1amd64")
      .replace(/(^|[^a-z0-9])(win|linux|macos|darwin)(x64|arm64|x86)(?=$|[^a-z0-9])/g, "$1$2-$3")
      .replace(/(^|[^a-z0-9])arm64[-_]v8a(?=$|[^a-z0-9])/g, "$1arm64");
    let os = matches(systems, normalized);
    const arch = matches(architectures, normalized);
    if (!arch.length && token32.test(normalized)) arch.push("x86");
    if (!arch.length && token64.test(normalized)) arch.push("x64");

    const payloadName = name.replace(archive, "");
    const native = packages.find(([, extension]) => extension.test(payloadName));
    const isScript = script.test(name);
    const isRuntime = runtimePackage.test(payloadName);
    const isArchive = archive.test(name);
    if (native) {
      // Alpine packages also use .apk. Its name must explicitly identify Alpine.
      os = [native[0] === "android" && alpine.test(name) ? "linux" : native[0]];
    } else if (/\.(?:bat|cmd)$/.test(name)) {
      os = ["windows"];
    } else if (!os.length && /\.(?:sh|bash|zsh|fish)$/.test(name)) {
      os = ["linux", "macos"];
    }

    if (platform.os && os.length && !os.includes(platform.os)) return null;
    if (platform.arch && arch.length && !arch.includes(platform.arch)) return null;

    const suffix = name.match(/\.([a-z][a-z0-9]*)$/)?.[1];
    const bareBinary = (!suffix || matches(systems, suffix).length || matches(architectures, suffix).length) &&
      (os.length || arch.length || /^(?:application\/(?:octet-stream|x-executable|x-mach-binary))$/.test(asset.content_type));
    if (!native && !isScript && !isRuntime && !isArchive && !bareBinary) return null;

    // Java/game loaders, distro packages and interpreter, CPU or OS requirements
    // that the browser cannot establish always go through the choice panel.
    const platformScript = /\.(?:bat|cmd|ps1)$/.test(name) && platform.os === "windows";
    const uncertain = isRuntime || (isScript && !platformScript) ||
      conditional.test(normalized) || /(?:amd64|x64)[._-]v[2-4](?:$|[^a-z0-9])/.test(normalized) ||
      /\.(?:deb|rpm|snap|flatpak(?:ref)?|apk[s]?|xapk|aab|ipa|iso|img)$/.test(payloadName);
    const knownOS = os.length === 1 && os[0] === platform.os;
    const knownCPU = arch.length === 1 && arch[0] === platform.arch;
    const universalMac = platform.os === "macos" && !arch.length && universal.test(name) &&
      (platform.arch === "x64" || platform.arch === "arm64");
    const confident = !uncertain && (platformScript && (!arch.length || knownCPU) ||
      knownOS && (knownCPU || universalMac));
    return { asset, confident };
  }

  const token32 = token("win32|linux32|mingw32");
  const token64 = token("win64|linux64|mingw64");
  const alpine = token("alpine");
  const universal = token("universal2?");

  function select(assets, platform = {}) {
    const candidates = assets.map(asset => classify(asset, platform)).filter(Boolean);
    return {
      choices: candidates.map(candidate => candidate.asset),
      direct: candidates.length === 1 && candidates[0].confident,
    };
  }

  globalThis.GHEMatch = { select };
})();
