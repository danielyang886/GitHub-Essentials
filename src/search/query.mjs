const WORD = /^\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*$/u;
const TRANSLATED_WORD = /^\p{L}[\p{L}\p{M}]*(?:['’\-‐‑]\p{L}[\p{L}\p{M}]*)*$/u;
const DECORATIVE_QUOTES = new Map([["«", "»"], ["“", "”"], ["‘", "’"], ["「", "」"], ["『", "』"]]);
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
  const text = output.trim().replace(/[.!?。！？؟।]+$/u, "").trimEnd().replace(/\p{Zs}+/gu, " ");
  const words = text.split(" ").map(word => {
    const closing = DECORATIVE_QUOTES.get(word[0]);
    return closing && word.endsWith(closing) ? word.slice(1, -1) : word;
  });
  if (words.every(word => TRANSLATED_WORD.test(word) && !OPERATOR.test(word))) return words.join(" ");
}

async function translateSeparately(texts, source, target, translate) {
  const outputs = [];
  try {
    for (const text of texts) {
      const output = plainText(await translate(text, source, target));
      if (!output) return undefined;
      outputs.push(output);
    }
  } catch {
    return undefined;
  }
  return outputs;
}

export async function buildSearchQueries(query, { source, languages, translate, translateBatch }) {
  const queries = [{ language: source, query }];
  const supported = new Set(languages);
  if (supported.size < 2 || (source !== undefined && !supported.has(source))) return queries;
  if (source === undefined && !translateBatch) return queries;

  const spans = findTextSpans(query);
  if (!spans.length) return queries;
  const texts = spans.map(({ start, end }) => query.slice(start, end));
  const targets = [...supported].filter(language => language !== source);

  let batch;
  if (translateBatch) {
    try {
      batch = await translateBatch({ texts, source, targets });
    } catch {
      return queries;
    }
    const detected = source ?? batch?.source;
    if (!supported.has(detected)) return queries;
    queries[0].language = detected;
  }

  const queryKey = value => value.normalize().toLowerCase().trim().replace(/\s+/gu, " ");
  const seen = new Set([queryKey(query)]);

  for (const language of targets) {
    if (language === queries[0].language) continue;
    let outputs;
    if (translateBatch) {
      const values = batch?.translations instanceof Map ? batch.translations.get(language) : undefined;
      if (Array.isArray(values)) outputs = Array.from(values, plainText);
    } else {
      outputs = await translateSeparately(texts, source, language, translate);
    }
    if (outputs?.length !== spans.length || outputs.some(output => !output)) continue;

    let cursor = 0;
    let variant = "";
    for (const [index, { start, end }] of spans.entries()) {
      variant += query.slice(cursor, start) + outputs[index];
      cursor = end;
    }

    variant += query.slice(cursor);
    const key = queryKey(variant);
    if (seen.has(key)) continue;
    seen.add(key);
    queries.push({ language, query: variant });
  }
  return queries;
}
