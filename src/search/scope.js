(() => {
  function repositoryQuery(href) {
    const url = new URL(href);
    const params = url.searchParams;
    if (url.origin !== "https://github.com" || url.pathname !== "/search" ||
        params.get("type")?.toLowerCase() !== "repositories" ||
        ["p", "page"].some(key => params.has(key) && !/^[1-9]\d{0,2}$/.test(params.get(key)))) return null;

    const query = params.get("q");
    if (!query?.trim() || query.length > 256 || /[\r\n]/u.test(query) ||
        /(?:^|\s)(?:is|visibility):(?:"?(?:private|internal|unlisted)\b)/iu.test(query)) return null;
    return query;
  }

  globalThis.gheSearchScope = Object.freeze({
    repositoryQuery,
    enabledKey: "gheCrossLanguageEnabled",
    languages: Object.freeze(["en", "zh-Hans"])
  });
})();
