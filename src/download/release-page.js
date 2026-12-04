const GHEReleasePage = (() => {
  "use strict";

  const { deviceOS, isRootScript, officialDownload, releaseGroup } = globalThis.GHEDownloadMatch;

  function releaseCard(container, base) {
    const fragment = container.querySelector('include-fragment[src*="/releases/expanded_assets/"]');
    if (!fragment) return null;
    const prefix = base + "/releases/expanded_assets/";
    const url = new URL(fragment.getAttribute("src"), location.origin);
    if (url.origin !== location.origin || !url.pathname.toLowerCase().startsWith(prefix.toLowerCase())) return null;
    const tag = decodeURIComponent(url.pathname.slice(prefix.length));
    if (!tag || tag.split("/").some(part => !part || part === "." || part === "..")) return null;
    const latest = [...container.querySelectorAll("a[href] > .Label--success")]
      .some(label => label.parentElement.getAttribute("href")?.toLowerCase() === (base + "/releases/latest").toLowerCase());
    const prerelease = Boolean(container.querySelector(".Label--warning"));
    const count = Number(fragment.closest("details")?.querySelector("summary .Counter")?.textContent.replaceAll(",", ""));
    const links = [...container.querySelectorAll('[data-test-selector="body-content"] a[href]')]
      .map(link => [link.textContent, link.getAttribute("href")]);
    return { tag_name: tag, latest, prerelease, count, links, route: url.pathname };
  }

  async function assets(release, base, read) {
    const fragment = await read(release.route);
    const list = fragment?.querySelector("ul");
    if (!list) throw new Error("GitHub did not return the release’s download list.");
    const files = [];
    const seen = new Set();
    const expected = (base + "/releases/download/").toLowerCase();
    let complete = release.count === list.children.length;
    for (const row of list.children) {
      if (row.querySelector(".octicon-file-zip")) continue; // Generated source archives.
      const link = row.querySelector("a[href]");
      const url = link && new URL(link.getAttribute("href"), location.origin);
      const tail = url?.pathname.toLowerCase().startsWith(expected) ?
        decodeURIComponent(url.pathname.slice(expected.length)) : "";
      const name = tail.slice(release.tag_name.length + 1);
      if (url?.origin !== location.origin || !tail.startsWith(release.tag_name + "/") ||
          !name || name === "." || name === ".." || /[\/\\]/.test(name) || seen.has(name)) {
        complete = false;
        continue;
      }
      seen.add(name);
      files.push({ name, url: url.href });
    }
    return { files, complete };
  }

  async function find({ owner, repo, tag, os, arch }) {
    const base = "/" + owner + "/" + repo;
    const signal = AbortSignal.timeout(20000);
    let notice;
    const read = (route, optional = false) => GHEWeb.read(route, signal, { optional });
    async function available(load) {
      try { return await load(); }
      catch (error) { notice ||= error.message; return null; }
    }
    async function single(ref) {
      const page = await read(base + "/releases/" + ref, true);
      if (!page) return null;
      const card = releaseCard(page.querySelector("#repo-content-pjax-container") || page, base);
      if (!card) throw new Error("GitHub did not return readable release information.");
      return card;
    }
    async function index() {
      const page = await read(base + "/releases");
      const results = page.querySelector('[aria-label="Releases results"]') ||
        page.querySelector("#repo-content-pjax-container [data-hpc]");
      if (!results) throw new Error("GitHub did not return a readable releases list.");
      const cards = [...results.querySelectorAll("[data-release-anchor]")].map(card => releaseCard(card, base));
      if (cards.some(card => !card)) notice ||= "GitHub returned an incomplete releases list.";
      return cards.filter(Boolean);
    }

    // Try the release most likely to start a direct download before reading the other versions.
    const requested = tag && await available(() => single("tag/" + GHEWeb.encodePath(tag)));
    const specific = requested?.tag_name === tag ? requested : null;
    const marked = !tag && await available(() => single("latest"));
    const first = specific || marked;
    const platform = deviceOS(os);
    const results = new Map();
    async function group(release, latest) {
      if (!results.has(release.tag_name)) {
        results.set(release.tag_name, await available(() => assets(release, base, read)));
      }
      const files = results.get(release.tag_name);
      if (!files) return null;
      if (!files.complete) notice ||= "GitHub returned an incomplete download list.";
      const value = releaseGroup(release, files.files, latest, platform, arch);
      return files.complete ? value : { ...value, direct: null, moreFiles: true };
    }
    if (first) {
      const primary = await group(first, first.latest || first === marked ? first.tag_name : null);
      if (primary?.choices.length && (specific || !platform || primary.choices.some(choice => choice.rank > 0))) {
        return { groups: [primary], direct: !notice && primary.direct, notice };
      }
    }

    const releases = await available(index) || [];
    let latest = marked || releases.find(release => release.latest);
    if (tag && !latest && releases.length) latest = await available(() => single("latest"));
    latest ||= releases.find(release => !release.prerelease);
    const primary = tag ? specific : latest;
    const candidates = [primary, ...(tag ? [latest] : releases.slice(0, 4))];
    const cards = candidates.filter((release, i) => release &&
      candidates.findIndex(item => item?.tag_name === release.tag_name) === i);
    const groups = [];
    for (const release of cards) {
      const value = await group(release, latest?.tag_name);
      if (!value?.choices.length) continue;
      groups.push(value);
      if (!tag && !value.prerelease && value.choices.some(choice => choice.rank > 0)) break;
    }
    const primaryGroup = groups.find(value => value.tag === primary?.tag_name);
    const sourceTag = tag || primary?.tag_name;
    let official = null;
    if (!groups.length || (tag && !primaryGroup)) {
      const [project, root] = await Promise.all([
        available(() => read(base)),
        available(() => GHEWeb.tree(base, sourceTag ? "refs/tags/" + sourceTag : "", "", signal))
      ]);
      const website = project?.querySelector('svg.octicon-link + span a[href^="https:"], a[href^="https:"]:has(> svg.octicon-link)')
        ?.getAttribute("href");
      official = officialDownload(website, cards.flatMap(card => card.links));
      if (root) {
        const choices = root.items.filter(item => item.contentType === "file" && isRootScript(item.name, repo))
          .map(({ name }) => ({ name, url: location.origin + base + "/raw/" + root.revision + "/" + encodeURIComponent(name) }));
        if (choices.length) groups.unshift({ tag: sourceTag || "Scripts", latest: Boolean(sourceTag && sourceTag === latest?.tag_name),
          prerelease: Boolean(primary?.prerelease), choices });
      }
    }
    const compatible = tag ? primaryGroup : groups.find(value => !value.prerelease &&
      value.choices.some(choice => choice.rank > 0));
    const choice = compatible || groups[0];
    return { groups: choice ? [choice] : [], direct: !notice && compatible?.direct,
      official, source: !primaryGroup && !official, sourceTag, notice };
  }

  return { find };
})();
