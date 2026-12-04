const scripts = new Map([
  ["ar", /\p{sc=Arabic}/u], ["hi", /\p{sc=Devanagari}/u],
  ["ja", /[\p{sc=Hiragana}\p{sc=Katakana}]/u], ["ko", /\p{sc=Hangul}/u],
  ["ru", /\p{sc=Cyrillic}/u], ["th", /\p{sc=Thai}/u]
]);
const han = /\p{sc=Han}/u;
const latin = /\p{sc=Latin}/u;
const shortEnglish = /^[a-z\s'’\-‐‑]+$/i;
const indonesianHints = new Set(["jv", "ms", "su"]);

export function supportedLanguage(candidate, languages) {
  const language = /^zh(?:-CN|-Hans)?$/i.test(candidate) ? "zh-Hans" : candidate;
  if (languages.includes(language)) return language;
}

export function bilingualScript(text) {
  if ([...scripts.values()].some(pattern => pattern.test(text))) return;
  if (han.test(text)) return "zh-Hans";
  if (latin.test(text)) return "en";
}

export async function querySource(texts, languages, detectLanguage) {
  const text = texts.join(" ").normalize("NFC");
  const detection = await detectLanguage?.(text);
  const scriptMatches = [...scripts].filter(([, pattern]) => pattern.test(text));
  if (scriptMatches.length === 1) return scriptMatches[0][0];
  if (scriptMatches.length > 1) return;
  const first = detection?.languages?.[0];
  const candidate = supportedLanguage(first?.language, languages);
  if (detection?.isReliable) return candidate;
  if (han.test(text)) return "zh-Hans";
  // An unambiguous browser hint can help on longer or accented Latin phrases.
  if (candidate && first.percentage >= 95 && latin.test(text) &&
      (text.trim().split(/\s+/u).length >= 3 || !shortEnglish.test(text))) return candidate;
  // The browser sometimes assigns short Indonesian queries to neighbouring languages.
  if (first?.percentage >= 95 && indonesianHints.has(first.language) && languages.includes("id") &&
      text.trim().split(/\s+/u).length >= 3) return "id";
  if (shortEnglish.test(text)) return "en";
}
