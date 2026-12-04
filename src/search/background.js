import "./scope.js";
import { buildSearchQueries } from "./query.mjs";
import { bilingualSource } from "./translation/language.mjs";

{
  const { repositoryQuery, enabledKey, languages } = globalThis.gheSearchScope;
  const translationDocument = "search/translation/index.html";
  const plans = new Map();
  let openingTranslator;

  async function openTranslator() {
    if (openingTranslator) return openingTranslator;
    const url = chrome.runtime.getURL(translationDocument);
    openingTranslator = (async () => {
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
        justification: "Run the packaged query translation model on this device."
      });
    })();
    try {
      await openingTranslator;
    } finally {
      openingTranslator = undefined;
    }
  }

  async function translate(texts) {
    await openTranslator();
    const reply = await chrome.runtime.sendMessage({ type: "ghe-translate-on-device", texts });
    if (!reply || reply.failed) throw new Error("Translation failed.");
    return reply.translation;
  }

  async function variant(query) {
    if (plans.has(query)) return plans.get(query);
    let failed = false;
    const job = buildSearchQueries(query, {
      languages,
      async translateBatch({ texts }) {
        if (!bilingualSource(texts)) return;
        try {
          const result = await translate(texts);
          if (result) return { source: result.source, translations: new Map([[result.target, result.texts]]) };
        } catch {
          failed = true;
        }
      }
    }).then(([, plan]) => {
      if (failed && plans.get(query) === job) plans.delete(query);
      return plan?.query;
    });
    if (plans.size >= 16) plans.delete(plans.keys().next().value);
    plans.set(query, job);
    return job;
  }

  async function handle(query) {
    const prefs = await chrome.storage.local.get(enabledKey);
    if (prefs[enabledKey] !== true) return null;
    return { query, variant: await variant(query) };
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== "ghe-repository-search" || sender.frameId !== 0 || !sender.url) return false;
    const query = repositoryQuery(sender.url);
    if (!query) return false;
    handle(query).then(reply, () => reply(null));
    return true;
  });
}
