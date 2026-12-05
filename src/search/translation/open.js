export const translationDocument = "search/translation/index.html";
let opening;

export async function openTranslator() {
  if (opening) return opening;
  const url = chrome.runtime.getURL(translationDocument);
  opening = (async () => {
    if (chrome.runtime.getContexts) {
      const documents = await chrome.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url]
      });
      if (documents.length) return;
    } else if ((await clients.matchAll()).some(client => client.url === url)) {
      return;
    }
    await chrome.offscreen.createDocument({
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
