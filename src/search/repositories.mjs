const RANK_CONSTANT = 60;

export function nativeRepositoryResults(payload, href) {
  const route = payload?.blackbirdSearchRoute;
  if (route?.logged_in !== false || route.type !== "repositories" || route.page !== 1 ||
      !Array.isArray(route.results) || !Array.isArray(route.errors) || route.errors.length ||
      !Number.isSafeInteger(route.result_count) || route.result_count < route.results.length ||
      (!route.results.length && route.result_count !== 0)) return;

  // The sign-in link identifies which query produced this payload, including after SPA navigation.
  try {
    const current = new URL(href);
    const login = new URL(route.sign_in_path, current);
    if (login.origin !== current.origin || login.pathname !== "/login") return;
    const requested = new URL(login.searchParams.get("return_to"), current);
    if (requested.origin !== current.origin || requested.pathname !== current.pathname ||
        requested.searchParams.toString() !== current.searchParams.toString()) return;
  } catch {
    return;
  }

  const items = [];
  for (const result of route.results.slice(0, 10)) {
    const repo = result?.repo?.repository;
    if (result?.public !== true || !Number.isSafeInteger(repo?.id) || repo.id <= 0 ||
        typeof repo.owner_login !== "string" || typeof repo.name !== "string") return;
    const full_name = `${repo.owner_login}/${repo.name}`;
    if (!/^[\w.-]+\/[\w.-]+$/u.test(full_name)) return;
    items.push({ id: repo.id, full_name });
  }
  return { items, incomplete: route.warn_limited_results === true };
}

export function mergeRepositoryResults(lists) {
  const repositories = new Map();

  for (const [listIndex, { language, items }] of lists.entries()) {
    const seen = new Set();
    for (const [index, item] of items.entries()) {
      if (!Number.isSafeInteger(item?.id) || item.id <= 0 || seen.has(item.id)) continue;
      seen.add(item.id);

      const rank = index + 1;
      let entry = repositories.get(item.id);
      if (!entry) {
        entry = { item, matches: [], score: 0, bestRank: rank, firstList: listIndex };
        repositories.set(item.id, entry);
      }
      entry.score += 1 / (RANK_CONSTANT + rank);
      entry.bestRank = Math.min(entry.bestRank, rank);
      entry.matches.push({ language, rank });
    }
  }

  return [...repositories.values()]
    .sort((left, right) => right.score - left.score || left.bestRank - right.bestRank ||
      left.firstList - right.firstList || left.item.id - right.item.id)
    .map(({ item, matches }) => ({ item, matches }));
}
