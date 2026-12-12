import "./scope.js";
import { buildSearchQueries, groupRepositoryQueries, repositoryQueryFallback } from "./query.mjs";
import { querySource } from "./translation/detect.mjs";
import { languages, technicalTerms } from "./translation/terms.mjs";
import { cancelTranslation, translateQueryLocally, translationDocument } from "./translation/open.js";

{
  const api = globalThis.browser ?? globalThis.chrome;
  const { repositoryQuery, enabledKey } = globalThis.gheSearchScope;
  const plans = new Map();
  // Keep only anonymous, validated search responses in memory. A reload or
  // full navigation loses the content script, but can reuse the same tab's
  // recent pages while this background context is alive.
  const pages = new Map();

  function cachedPage(tabId, href, html) {
    const key = JSON.stringify([tabId, href]);
    const now = Date.now();
    for (const [id, page] of pages) if (page.expires <= now) pages.delete(id);
    if (typeof html !== "string") return pages.get(key)?.html || null;
    if (html.length > 600000) return null;
    pages.delete(key);
    pages.set(key, { html, expires: now + 90000 });
    if (pages.size > 12) pages.delete(pages.keys().next().value);
    return null;
  }

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || changes[enabledKey]?.newValue !== false) return;
    plans.clear();
    pages.clear();
    cancelTranslation();
  });

  function reportProgress(progress) {
    const { tabId, requestId, ready, total } = progress;
    void api.tabs.sendMessage(tabId, { type: "ghe-translation-progress", requestId, ready, total },
      { frameId: 0 }).catch(() => {});
  }

  async function translate(source, texts, targets, progress) {
    const reply = await translateQueryLocally({ source, texts, targets, progress }, ready => {
      if (progress) reportProgress({ ...progress, ready, total: targets.length - 1 });
    });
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
          const detect = api.i18n.detectLanguage?.bind(api.i18n);
          const source = await querySource(texts, languages, detect);
          const result = await translate(source, texts, targets, progress);
          failed = !result || result.entries.length !== targets.length - 1;
          if (result) return { source: result.source, translations: new Map(result.entries) };
        } catch {
          failed = true;
        }
      }
    }).then(([, ...translated]) => {
      if (failed && plans.get(query) === job) plans.delete(query);
      const groups = groupRepositoryQueries(translated.map(plan => plan.query));
      return {
        groups: groups.length ? groups : null,
        fallback: failed ? undefined : repositoryQueryFallback(query, translated, groups),
        partial: failed
      };
    });
    if (plans.size >= 16) plans.delete(plans.keys().next().value);
    plans.set(query, job);
    return job;
  }

  async function handle(query, progress) {
    const prefs = await api.storage.local.get(enabledKey);
    if (prefs[enabledKey] !== true) return null;
    return { query, ...await variants(query, progress) };
  }

  api.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === "ghe-translation-progress" && sender.id === api.runtime.id && !sender.tab &&
        sender.url === api.runtime.getURL(translationDocument)) {
      reportProgress(message);
      return false;
    }
    if (!["ghe-repository-search", "ghe-search-page"].includes(message?.type) ||
        sender.id !== api.runtime.id || sender.frameId !== 0 ||
        !sender.tab || (sender.origin ?? URL.parse(sender.url)?.origin) !== "https://github.com" ||
        typeof message.href !== "string" || !URL.canParse(message.href)) return false;
    if (message.type === "ghe-search-page") {
      const url = new URL(message.href);
      if (Number.isInteger(sender.tab.id) && url.origin === "https://github.com" && url.pathname === "/search") {
        reply(cachedPage(sender.tab.id, url.href, message.html));
      }
      return false;
    }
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
