(() => {
  function repositoryQuery(href) {
    const url = new URL(href);
    const params = url.searchParams;
    if (url.origin !== "https://github.com" || url.pathname !== "/search" ||
        params.get("type") !== "repositories" ||
        ["p", "page"].some(key => params.has(key) && params.get(key) !== "1") ||
        ["s", "o", "sort", "order"].some(key => params.has(key))) return null;

    const query = params.get("q");
    if (!query?.trim() || query.length > 256 || /[\r\n]/u.test(query) ||
        /(?:^|\s)(?:sort:|is:private\b|is:internal\b|visibility:(?:private|internal)\b)/iu.test(query)) return null;
    return query;
  }

  globalThis.gheSearchScope = Object.freeze({
    repositoryQuery,
    enabledKey: "gheCrossLanguageEnabled",
    languages: Object.freeze(["en", "zh-Hans"]),
    localUrl: "http://127.0.0.1:5000",
    localPermission: "http://127.0.0.1/*"
  });
})();
