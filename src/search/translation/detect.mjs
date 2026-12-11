import { eld } from "eld/extrasmall";
import { scriptLanguage, supportedLanguage } from "./language.mjs";
import { technicalTerms } from "./terms.mjs";

const han = /\p{sc=Han}/u;
const latin = /\p{sc=Latin}/u;
const shortEnglish = /^[a-z\s'’\-‐‑]+$/i;
const indonesianHints = new Set(["jv", "ms", "su"]);

function localEvidence(text, languages) {
  const value = eld.detect(text);
  const [, next = 0] = Object.values(value.getScores());
  const score = value.getScores()[value.language] || 0;
  return {
    language: supportedLanguage(value.language, languages),
    reliable: value.isReliable(),
    margin: score - next,
    raw: value.language
  };
}

export function pageSource(text, context, tagged, declared, languages) {
  const script = scriptLanguage(text);
  if (script) return script;
  const tag = supportedLanguage(tagged, languages);
  const local = localEvidence(text, languages);
  if (han.test(text) && !latin.test(text)) {
    if (tag === "ja" || tag === "zh-Hans") return tag;
    if (scriptLanguage(context) === "ja" || local.language === "ja" && local.margin >= 0.1) return "ja";
    return "zh-Hans";
  }
  const confidentClause = local.language && local.margin >= 0.055 &&
    text.trim().split(/\s+/u).length >= 4;
  if (local.reliable && (local.margin >= 0.1 || confidentClause) && (local.language || !tag)) {
    return local.language || (indonesianHints.has(local.raw) ? "id" : undefined);
  }
  if (tag) return tag;
  if (tagged && tagged !== "und") return;
  const nearby = context === text || !context ? local : localEvidence(context, languages);
  if (nearby.reliable && nearby.margin >= 0.05 && nearby.language) return nearby.language;
  if (local.language && local.reliable && local.margin >= 0.055) return local.language;
  return supportedLanguage(declared, languages) || local.language;
}

export async function querySource(texts, languages, detectLanguage) {
  const known = technicalTerms(texts)?.source;
  if (languages.includes(known)) return known;
  const text = texts.join(" ").normalize("NFC");
  const script = scriptLanguage(text);
  if (script) return script;
  const local = localEvidence(text, languages);
  const detection = await Promise.resolve().then(() => detectLanguage?.(text)).catch(() => undefined);
  const first = detection?.languages?.[0];
  const candidate = supportedLanguage(first?.language, languages);
  if (detection?.isReliable && candidate) return candidate;
  if (han.test(text) && !latin.test(text)) return local.language === "ja" && local.margin >= 0.1 ? "ja" : "zh-Hans";
  // An unambiguous browser hint can help on longer or accented Latin phrases.
  if (candidate && first.percentage >= 85 && candidate === local.language) return candidate;
  if (languages.includes("id") && first?.percentage >= 95 && indonesianHints.has(first.language) &&
      text.trim().split(/\s+/u).length >= 3) return "id";
  if (local.language && local.reliable && local.margin >= 0.055) return local.language;
  // The browser sometimes assigns short Indonesian queries to neighbouring languages.
  if (languages.includes("id") && local.reliable && indonesianHints.has(local.raw) &&
      (local.margin >= 0.09 || local.raw === first?.language)) return "id";
  if (candidate && first.percentage >= 95 && latin.test(text) && !shortEnglish.test(text)) return candidate;
  if (shortEnglish.test(text)) return "en";
}
