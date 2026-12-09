const scripts = new Map([
  ["ar", /\p{sc=Arabic}/u], ["hi", /\p{sc=Devanagari}/u],
  ["ja", /[\p{sc=Hiragana}\p{sc=Katakana}]/u], ["ko", /\p{sc=Hangul}/u],
  ["ru", /\p{sc=Cyrillic}/u], ["th", /\p{sc=Thai}/u]
]);
const han = /\p{sc=Han}/u;
const latin = /\p{sc=Latin}/u;
export function supportedLanguage(candidate, languages) {
  if (typeof candidate !== "string") return;
  const language = /^zh(?:-CN|-Hans|-SG)?$/i.test(candidate) ? "zh-Hans" : candidate.toLowerCase().split("-")[0];
  if (languages.includes(language)) return language;
}

export function bilingualScript(text) {
  if ([...scripts.values()].some(pattern => pattern.test(text))) return;
  if (han.test(text)) return "zh-Hans";
  if (latin.test(text)) return "en";
}

export function scriptLanguage(text) {
  const matches = [...scripts].filter(([, pattern]) => pattern.test(text));
  return matches.length === 1 ? matches[0][0] : undefined;
}

