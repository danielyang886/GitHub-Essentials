// Short repository searches often contain too little text for statistical
// detection. In this bilingual preview route Han and Latin text by script.
const HAN = /\p{Script=Han}/u;
const LATIN = /\p{Script=Latin}/u;
const BILINGUAL_TEXT = /^[\p{Script=Han}\p{Script=Latin}\p{M}\s'’\-‐‑.!?。！？«»“”‘’「」『』]+$/u;

export function bilingualSource(texts) {
  const text = texts.join(" ");
  if (!BILINGUAL_TEXT.test(text)) return undefined;
  if (HAN.test(text)) return "zh-Hans";
  if (LATIN.test(text)) return "en";
}
