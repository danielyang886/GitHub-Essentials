import { pageSource } from "../search/translation/detect.mjs";
import { languages } from "../search/translation/terms.mjs";
import { translatePageLocally } from "../search/translation/open.js";

const api = globalThis.browser ?? globalThis.chrome;

function translate(items, target, declared) {
  const resolved = items.map(({ text, context, language }) => ({
    text,
    source: /\p{L}/u.test(text) ? pageSource(text, context, language, declared, languages) : target
  }));
  return translatePageLocally(resolved, target);
}

api.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== api.runtime.id || sender.frameId !== 0 || !sender.tab ||
      (sender.origin ?? URL.parse(sender.url)?.origin) !== "https://github.com") return false;
  if (message.type === "ghe-page-language-list") {
    reply(languages);
    return false;
  }
  if (message.type !== "ghe-page-translate" || !languages.includes(message.target) ||
      typeof message.declared !== "string" || message.declared.length > 45 ||
      !Array.isArray(message.items) || !message.items.length || message.items.length > 64 ||
      !message.items.every(item => typeof item?.text === "string" && item.text.length <= 2400 &&
        typeof item.language === "string" && item.language.length <= 45 &&
        typeof item.context === "string" && item.context.length <= 640)) return false;
  translate(message.items, message.target, message.declared).then(reply, () => reply(null));
  return true;
});
