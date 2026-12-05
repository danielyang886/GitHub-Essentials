import { supportedLanguage, querySource } from "../search/translation/language.mjs";
import { languages } from "../search/translation/terms.mjs";
import { openTranslator } from "../search/translation/open.js";

function pageLanguage(tag) {
  if (typeof tag !== "string") return;
  const exact = supportedLanguage(tag, languages);
  if (exact) return exact;
  const base = tag.toLowerCase().split("-")[0];
  if (base !== "zh" && languages.includes(base)) return base;
}

async function translate(items, target, declared) {
  const fallback = pageLanguage(declared);
  const resolved = await Promise.all(items.map(async ({ text, language }) => {
    if (!text) return { text, source: target };
    const tagged = pageLanguage(language);
    if (tagged) return { text, source: tagged };
    if (language && language !== "und") return { text };
    let evidence;
    const source = await querySource([text], languages, async sample => {
      evidence = await chrome.i18n.detectLanguage(sample).catch(() => undefined);
      return evidence;
    });
    return { text, source: source || (!evidence?.isReliable ? fallback : undefined) };
  }));
  await openTranslator();
  return chrome.runtime.sendMessage({ type: "ghe-translate-page-batch", items: resolved, target });
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      sender.origin !== "https://github.com" || !sender.tab) return false;
  if (message.type === "ghe-page-language-list") {
    reply(languages);
    return false;
  }
  if (message.type !== "ghe-page-translate" || !languages.includes(message.target) ||
      !Array.isArray(message.items) || !message.items.length || message.items.length > 32 ||
      !message.items.every(item => typeof item?.text === "string" && item.text.length <= 2400 &&
        typeof item.language === "string" && item.language.length <= 45)) return false;
  translate(message.items, message.target, message.declared).then(reply, () => reply(null));
  return true;
});
