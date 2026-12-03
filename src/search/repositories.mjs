const RANK_CONSTANT = 60;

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
