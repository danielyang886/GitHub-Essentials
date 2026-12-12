import { pageSize } from "./native-results.mjs";

const metrics = {
  stars: item => item.followers,
  forks: item => item.forks_count,
  updated: item => Date.parse(item.repo?.repository?.updated_at),
  "help-wanted-issues": item => item.help_wanted_issues_count,
  "good-first-issues": item => item.good_first_issue_issues_count
};

export function repositoryOrder({ field, ascending }) {
  if (field === "best-match") return (a, b) =>
    a.rank - b.rank || b.item.followers - a.item.followers || a.key.localeCompare(b.key, "en");
  if (!Object.hasOwn(metrics, field)) return;
  const direction = ascending ? 1 : -1;
  return (a, b) => {
    const first = metrics[field](a.item);
    const second = metrics[field](b.item);
    if (!Number.isFinite(first) || !Number.isFinite(second)) {
      throw new Error("GitHub did not provide the selected sort value.");
    }
    return (first - second) * direction || a.rank - b.rank || a.key.localeCompare(b.key, "en");
  };
}

export function createMerge(queries, original, fallback) {
  return {
    streams: queries.map(query => ({ query, optional: original !== undefined && query !== original, page: 1, rows: [] })),
    items: [], ids: new Set(), keys: new Set(), languageGroups: [], fallback
  };
}

// Read another upstream page only when its first unread row is needed to
// determine the next result. Each source is already ordered by GitHub.
export async function mergedPage(merge, page, compare, load, signal, parallel = 1) {
  const end = page * pageSize;
  // A source with more distinct results than the entire merged prefix
  // guarantees another match without fetching the next page just to peek.
  const hasUnreadMatch = () => merge.streams.some(stream =>
    (stream.page && stream.total > merge.items.length) ||
    stream.rows.some(row => !merge.ids.has(row.id) && !merge.keys.has(row.key)));

  async function read(stream) {
    try {
      const result = await load(stream.query, stream.page);
      if (result) {
        // A missing metric must not silently pass when only one stream remains.
        for (const row of result.rows) compare(row, row);
        if (stream.page > 1 && !result.rows.length) throw new Error("Search results changed.");
        return result;
      }
      throw new Error("GitHub search page unavailable.");
    } catch (error) {
      signal.throwIfAborted();
      // Never drop a source halfway through a cursor. Retry the same frontier
      // on the next visit instead of publishing a differently ordered prefix.
      if (!stream.optional || stream.page > 1) throw error;
    }
  }

  while (merge.items.length < end || (merge.items.length === end && !hasUnreadMatch())) {
    signal.throwIfAborted();
    const missing = merge.streams.filter(stream => !stream.rows.length && stream.page);
    const results = new Array(missing.length);
    let next = 0;
    let failed = false;
    async function readAvailable() {
      while (!failed && next < missing.length) {
        const index = next++;
        try {
          signal.throwIfAborted();
          results[index] = await read(missing[index]);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }
    if (missing.length) await Promise.all(Array.from({ length: Math.min(parallel, missing.length) }, readAvailable));
    signal.throwIfAborted();
    // Keep the source order independent of request completion order.
    for (const [index, stream] of missing.entries()) {
      const result = results[index];
      if (!result) {
        merge.incomplete = true;
        stream.page = 0;
        continue;
      }
      if (stream.page === 1) {
        stream.total = result.total;
        if (result.languageGroup) merge.languageGroups.push(result.languageGroup);
      }
      stream.limited ||= result.total > result.pages * pageSize;
      merge.listClass ||= result.listClass;
      merge.pagination ||= result.pagination;
      stream.rows = result.rows.slice().sort(compare);
      stream.page = stream.page < result.pages && result.rows.length ? stream.page + 1 : 0;
    }
    // Batched alternatives use exact phrases. Try ordinary term matching once
    // when GitHub confirmed that every original and batched search was empty.
    if (merge.fallback && merge.streams.every(stream => stream.total === 0)) {
      merge.streams.push({ query: merge.fallback, optional: true, page: 1, rows: [] });
      merge.fallback = undefined;
      continue;
    }
    if (merge.streams.every(stream => !stream.optional || !stream.total) &&
        merge.streams.some(stream => stream.optional)) break;
    // Peeking for a next link must not consume a row from the next page.
    if (merge.items.length === end && hasUnreadMatch()) break;
    let best;
    for (const stream of merge.streams) {
      if (stream.rows.length && (!best || compare(stream.rows[0], best.rows[0]) < 0)) best = stream;
    }
    if (!best) break;
    const row = best.rows.shift();
    const duplicate = merge.ids.has(row.id) || merge.keys.has(row.key);
    merge.ids.add(row.id);
    merge.keys.add(row.key);
    if (duplicate) continue;
    merge.items.push(row);
  }

  const remaining = merge.streams.some(stream => stream.page || stream.limited) || hasUnreadMatch();
  const available = merge.items.length + Number(hasUnreadMatch());
  return {
    rows: merge.items.slice(end - pageSize, end),
    pages: Math.ceil(available / pageSize),
    total: Math.max(merge.items.length, ...merge.streams.map(stream => stream.total || 0)),
    approximate: remaining || Boolean(merge.incomplete),
    incomplete: Boolean(merge.incomplete),
    listClass: merge.listClass,
    pagination: merge.pagination,
    languageGroups: merge.languageGroups
  };
}
