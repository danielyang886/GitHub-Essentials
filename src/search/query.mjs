const WORD = /^\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*$/u;
const TRANSLATED_WORD = /^\p{L}[\p{L}\p{M}]*(?:['’\-‐‑]\p{L}[\p{L}\p{M}]*)*$/u;
const DECORATIVE_QUOTES = new Map([["«", "»"], ["“", "”"], ["‘", "’"], ["「", "」"], ["『", "』"]]);
const OPERATOR = /^(?:AND|OR|NOT)$/;
const QUOTED = /"(?:\\[\s\S]|[^"\\])*"/gu;
const REPOSITORY_QUALIFIERS = new Set([
  "archived", "created", "deployable", "deployed", "followers", "fork", "forks", "good-first-issues", "has",
  "help-wanted-issues", "in", "is", "language", "license", "mirror", "org", "pushed", "repo", "size", "stars",
  "sort", "template", "topic", "topics", "user", "visibility"
]);
const QUALIFIER = /^-?([a-z][\w.-]*):\S/i;
const UNSPACED_PHRASE = /^[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{M}]+$/u;
const tokens = /(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|[^\s"\\])+/gu;

function isPlainWord(token) {
  return WORD.test(token) && !/^[A-Z]{2,}$/.test(token) && !/.[A-Z]/.test(token);
}

function isCompoundWord(token) {
  const parts = token.split(/[-‐‑]/u);
  return parts.length > 1 && !/.[A-Z]/.test(token) && parts.every(isPlainWord);
}

function isRepositoryQualifier(token) {
  const qualifier = QUALIFIER.exec(token)?.[1].toLowerCase();
  return REPOSITORY_QUALIFIERS.has(qualifier) || qualifier?.startsWith("props.");
}

// A contiguous token can include a quoted qualifier value with spaces.
function findTextSpans(query, isKnownTerm) {
  const spans = [];
  let end = 0;
  let span;
  let onlyTerm;
  let termCount = 0;

  for (const { 0: token, index } of query.matchAll(tokens)) {
    if (query.slice(end, index).trim()) return [];
    end = index + token.length;
    // This first pass handles repository queries. Leave ambiguous regex,
    // grouping and code-style literals to GitHub's original search.
    const unquoted = token.replace(QUOTED, "");
    if (/^-?\//.test(unquoted) || /[()\x60]/.test(unquoted)) return [];
    if (!isRepositoryQualifier(token)) {
      termCount++;
      if (termCount === 1) onlyTerm = { token, index };
    }
    const plain = isPlainWord(token);
    if (!plain && !isCompoundWord(token)) {
      span = undefined;
      continue;
    }
    if (span) {
      span.end = end;
      span.hasPlainWord ||= plain;
    } else {
      span = { start: index, end, hasPlainWord: plain };
      spans.push(span);
    }
  }
  if (query.slice(end).trim()) return [];
  // A hyphenated word can be a repository name. Use it only in a natural-language span.
  const textSpans = spans.filter(span => span.hasPlainWord);
  if (textSpans.length || termCount !== 1) return textSpans;

  // A standalone natural-language phrase can also be searched in translation.
  // Keep GitHub's original quotes and leave quoted literals in mixed queries intact.
  const { token, index } = onlyTerm;
  if (isKnownTerm?.(token)) return [{ start: index, end: index + token.length }];
  if (!token.startsWith('"') || !token.endsWith('"')) return [];
  const phrase = token.slice(1, -1);
  const words = phrase.split(/\s+/u);
  if (isKnownTerm?.(phrase) || (words.some(isPlainWord) &&
      words.every(word => isPlainWord(word) || isCompoundWord(word)) &&
      (words.length > 1 || UNSPACED_PHRASE.test(phrase)))) {
    return [{ start: index + 1, end: index + token.length - 1 }];
  }
  return [];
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

export async function buildSearchQueries(query, { source, languages, translate, translateBatch, isKnownTerm,
  onInvalidTranslation }) {
  const queries = [{ language: source, query }];
  const supported = new Set(languages);
  if (supported.size < 2 || (source !== undefined && !supported.has(source))) return queries;
  if (source === undefined && !translateBatch) return queries;

  const spans = findTextSpans(query, isKnownTerm);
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
      if (Array.isArray(values)) {
        outputs = Array.from(values, plainText);
        if (outputs.length !== spans.length || outputs.some(output => !output)) onInvalidTranslation?.(language);
      }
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

function unionTerm(query) {
  let cursor = 0;
  let start;
  let end;
  let afterTerm = false;
  let quoted = false;
  for (const { 0: token, index } of query.matchAll(tokens)) {
    if (query.slice(cursor, index).trim()) return;
    cursor = index + token.length;
    if (isRepositoryQualifier(token)) {
      afterTerm ||= start !== undefined;
      continue;
    }
    if (afterTerm || quoted) return;
    const literal = token.startsWith('"') && token.endsWith('"');
    if (literal && start !== undefined) return;
    const words = literal ? token.slice(1, -1).split(/\s+/u) : [token];
    if (words.some(word => !TRANSLATED_WORD.test(word) || OPERATOR.test(word))) return;
    quoted = literal;
    start ??= index;
    end = cursor;
  }
  if (start === undefined || query.slice(cursor).trim()) return;
  return { prefix: query.slice(0, start), term: query.slice(start, end), suffix: query.slice(end) };
}

export function repositoryQueryFallback(original, translations, groups) {
  const source = unionTerm(original);
  if (!source || source.term.startsWith('"')) return;
  const candidates = translations.filter(({ query }) => {
    const part = unionTerm(query);
    return part && !part.term.startsWith('"') && /\s/u.test(part.term) && !groups.includes(query);
  });
  return (candidates.find(({ language }) => language === "en") ?? candidates[0])?.query;
}

// GitHub repository search accepts at most five Boolean operators per query.
// Keep shared qualifiers outside the disjunction and leave complex expressions intact.
export function groupRepositoryQueries(queries) {
  const groups = [];
  let group = [];
  let length = 0;
  function flush() {
    const first = group[0];
    if (group.length === 1) groups.push(first.query);
    if (group.length > 1) {
      const alternatives = group.map(({ term }) => term.startsWith('"') ? term : '"' + term + '"');
      // GitHub can treat parentheses as search text. Shared repository
      // qualifiers still apply to the whole top-level disjunction.
      groups.push(first.prefix + alternatives.join(" OR ") + first.suffix);
    }
    group = [];
    length = 0;
  }

  for (const query of queries) {
    const part = unionTerm(query);
    if (!part) {
      flush();
      groups.push(query);
      continue;
    }
    const { term, prefix, suffix } = part;
    const size = Array.from(term).length + (term.startsWith('"') ? 0 : 2);
    if (group.length && (group.length === 6 || length + size > 250 ||
        group[0].prefix !== prefix || group[0].suffix !== suffix)) {
      flush();
    }
    group.push({ query, term, prefix, suffix });
    length += size;
  }
  flush();
  return groups;
}
