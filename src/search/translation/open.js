import { cancelQueryTranslations, queuePageTranslation, queueQueryTranslation } from "./engine.js";

const api = globalThis.browser ?? globalThis.chrome;
export const translationDocument = "search/translation/index.html";
let opening;

async function openTranslator() {
  if (opening) return opening;
  const url = api.runtime.getURL(translationDocument);
  opening = (async () => {
    if (api.runtime.getContexts) {
      const documents = await api.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url]
      });
      if (documents.length) return;
    } else if ((await clients.matchAll()).some(client => client.url === url)) {
      return;
    }
    await api.offscreen.createDocument({
      url: translationDocument,
      reasons: ["WORKERS"],
      justification: "Translate GitHub text on this device."
    });
  })();
  try {
    await opening;
  } finally {
    opening = undefined;
  }
}

export async function translatePageLocally(items, target) {
  if (typeof document !== "undefined") return queuePageTranslation(items, target);
  await openTranslator();
  return api.runtime.sendMessage({ type: "ghe-translate-page-batch", items, target });
}

export async function translateQueryLocally(message, notify) {
  if (typeof document !== "undefined") return queueQueryTranslation(message, notify);
  await openTranslator();
  return api.runtime.sendMessage({ type: "ghe-translate-on-device", ...message });
}

export function cancelTranslation() {
  if (typeof document !== "undefined") cancelQueryTranslations();
  else void api.runtime.sendMessage({ type: "ghe-cancel-translation" }).catch(() => {});
}
