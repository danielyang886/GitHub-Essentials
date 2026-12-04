import "./scope.js";
import { buildSearchQueries, groupRepositoryQueries } from "./query.mjs";
import { querySource } from "./translation/language.mjs";
import { languages, technicalTerms } from "./translation/terms.mjs";

{
  const { repositoryQuery, enabledKey } = globalThis.gheSearchScope;
  const translationDocument = "search/translation/index.html";
  const plans = new Map();
  let openingTranslator;

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || changes[enabledKey]?.newValue !== false) return;
    plans.clear();
    void chrome.runtime.sendMessage({ type: "ghe-cancel-translation" }).catch(() => {});
  });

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
        justification: "Translate search keywords on this device."
      });
    })();
    try {
      await openingTranslator;
    } finally {
      openingTranslator = undefined;
    }
  }

  async function translate(source, texts, targets, progress) {
    await openTranslator();
    const reply = await chrome.runtime.sendMessage({ type: "ghe-translate-on-device", source, texts, targets, progress });
    if (!reply || reply.failed) throw new Error("Translation failed.");
    return reply.translation;
  }

  const isKnownTerm = term => Boolean(technicalTerms([term]));

  async function variants(query, progress) {
    if (plans.has(query)) return plans.get(query);
    let failed = false;
    const job = buildSearchQueries(query, {
      languages,
      isKnownTerm,
      onInvalidTranslation() { failed = true; },
      async translateBatch({ texts, targets }) {
        const known = technicalTerms(texts);
        if (known) return known;
        try {
          const source = await querySource(texts, languages, text => chrome.i18n.detectLanguage(text));
          const result = await translate(source, texts, targets, progress);
          failed = !result || result.entries.length !== targets.length - 1;
          if (result) return { source: result.source, translations: new Map(result.entries) };
        } catch {
          failed = true;
        }
      }
    }).then(([, ...translated]) => {
      if (failed && plans.get(query) === job) plans.delete(query);
      const supplements = translated.map(plan => plan.query);
      return {
        groups: supplements.length ? groupRepositoryQueries(supplements) : null,
        partial: failed
      };
    });
    if (plans.size >= 16) plans.delete(plans.keys().next().value);
    plans.set(query, job);
    return job;
  }

  async function handle(query, progress) {
    const prefs = await chrome.storage.local.get(enabledKey);
    if (prefs[enabledKey] !== true) return null;
    return { query, ...await variants(query, progress) };
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === "ghe-translation-progress" && sender.id === chrome.runtime.id && !sender.tab &&
        sender.url === chrome.runtime.getURL(translationDocument)) {
      const { tabId, requestId, ready, total } = message;
      void chrome.tabs.sendMessage(tabId, { type: message.type, requestId, ready, total }, { frameId: 0 }).catch(() => {});
      return false;
    }
    if (message?.type !== "ghe-repository-search" || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
        sender.origin !== "https://github.com" || typeof message.href !== "string" || !URL.canParse(message.href)) return false;
    // Chromium may report the original sender URL after a same-document navigation.
    const query = repositoryQuery(message.href);
    if (!query) return false;
    const tabId = sender.tab?.id;
    const progress = Number.isInteger(tabId) && typeof message.requestId === "string" &&
      /^[a-f0-9-]{36}$/.test(message.requestId) ? { tabId, requestId: message.requestId } : undefined;
    handle(query, progress).then(reply, () => reply(null));
    return true;
  });
}
