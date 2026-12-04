const HAN = /\p{Script=Han}/u;
const LATIN = /\p{Script=Latin}/u;
const BILINGUAL_TEXT = /^[\p{Script=Han}\p{Script=Latin}\p{M}\s'’\-‐‑.!?。！？«»“”‘’「」『』]+$/u;
const SHORT_ENGLISH_TEXT = /^[a-z\s'’\-‐‑]+$/i;
// Common simplified forms outside the standard Japanese EUC-JP repertoire.
// Shared Han characters alone are insufficient evidence for routing a query to Chinese.
const SIMPLIFIED_HAN = /[这们吗么谁让说话谈论语读请问过还进远边选连递逻辑络库备识别图视频显简码义译词书签务队页软开发结关统记录压缩释轻级线创调试资监测错误纠删补链驱动项协处变换转滤归习训练预计编查询检缓权态验证导载传输设维环单终桥扩节时间盘块临绘颜样标规则杂值复现拟实]/u;

export function bilingualScript(text) {
  if (!BILINGUAL_TEXT.test(text)) return undefined;
  if (HAN.test(text)) return "zh-Hans";
  if (LATIN.test(text)) return "en";
}

export async function bilingualSource(texts, detectLanguage) {
  const text = texts.join(" ").normalize("NFC");
  const script = bilingualScript(text);
  if (script === "zh-Hans") return SIMPLIFIED_HAN.test(text) ? script : undefined;
  if (script !== "en") return;
  const detection = await detectLanguage?.(text);
  if (detection?.isReliable) return detection.languages[0]?.language === "en" ? "en" : undefined;
  // The browser often reports a spurious language for one or two English words.
  if (SHORT_ENGLISH_TEXT.test(text)) return "en";
}
