const WORD = /^\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*$/u;
const OPERATOR = /^(?:AND|OR|NOT)$/;
const QUOTED = /"(?:\\[\s\S]|[^"\\])*"/gu;

// A contiguous token can include a quoted qualifier value with spaces.
function findTextSpans(query) {
  const tokens = /(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|[^\s"\\])+/gu;
  const spans = [];
  let end = 0;
  let span;

  for (const { 0: token, index } of query.matchAll(tokens)) {
    if (query.slice(end, index).trim()) return [];
    end = index + token.length;
    // This first pass handles repository queries. Leave ambiguous regex,
    // grouping and code-style literals to GitHub's original search.
    const unquoted = token.replace(QUOTED, "");
    if (/^-?\//.test(unquoted) || /[()\x60]/.test(unquoted)) return [];
    if (!WORD.test(token) || /^[A-Z]{2,}$/.test(token) || /.[A-Z]/.test(token)) {
      span = undefined;
      continue;
    }
    if (span) {
      span.end = end;
    } else {
      span = { start: index, end };
      spans.push(span);
    }
  }
  return query.slice(end).trim() ? [] : spans;
}

function plainText(output) {
  if (typeof output !== "string") return undefined;
  const text = output.trim().replace(/[.!?。！？]+$/u, "").trimEnd();
  return text && text.split(/ +/u).every(word => WORD.test(word) && !OPERATOR.test(word))
    ? text
    : undefined;
}

export async function buildSearchQueries(query, { source, languages, translate }) {
  const queries = [{ language: source, query }];
  if (!languages.includes(source)) return queries;

  const spans = findTextSpans(query);
  if (!spans.length) return queries;
  const seen = new Set([query.normalize().toLowerCase()]);

  for (const language of new Set(languages)) {
    if (language === source) continue;

    let cursor = 0;
    let variant = "";
    for (const { start, end } of spans) {
      let output;
      try {
        output = plainText(await translate(query.slice(start, end), source, language));
      } catch {
        break;
      }
      if (!output) break;
      variant += query.slice(cursor, start) + output;
      cursor = end;
    }
    if (cursor !== spans.at(-1).end) continue;

    variant += query.slice(cursor);
    const key = variant.normalize().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    queries.push({ language, query: variant });
  }
  return queries;
}
