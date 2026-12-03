(() => {
  const { repositoryQuery, enabledKey } = globalThis.gheSearchScope;
  const translationDocument = "search/translation/index.html";
  const rateLimitMessage = "GitHub is limiting preview requests. Try again later.";
  let repositoryQueue = Promise.resolve();
  let resumeSearch;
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
    if (!Array.isArray(texts) || !texts.length || texts.length > 128 ||
        !texts.every(text => typeof text === "string" && text.trim() && text.length <= 256) ||
        texts.join(" ").length > 256) throw new Error("Invalid translation request.");
    try {
      await openTranslator();
      const reply = await chrome.runtime.sendMessage({ type: "ghe-translate-on-device", texts });
      if (!reply || reply.failed) throw new Error("Translation failed.");
      return reply.translation;
    } catch {
      throw new Error("The on-device translator could not finish this search.");
    }
  }

  async function readRepositories(query) {
    resumeSearch ??= (await chrome.storage.session.get("gheResumeRepositorySearch")).gheResumeRepositorySearch || 0;
    if (Date.now() < resumeSearch) throw new Error(rateLimitMessage);

    const url = new URL("https://api.github.com/search/repositories");
    url.searchParams.set("q", query);
    url.searchParams.set("per_page", "10");
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5500), credentials: "omit", redirect: "error", cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" }
    }).catch(() => { throw new Error("The preview could not reach GitHub."); });
    const data = await response.json().catch(() => null);
    const remaining = response.headers.get("x-ratelimit-remaining");
    const retry = response.headers.get("retry-after");
    const exhausted = remaining === "0";
    const limited = response.status === 429 || (response.status === 403 &&
      (exhausted || retry !== null || /rate limit/i.test(data?.message)));
    if (limited || exhausted) {
      const now = Date.now();
      const resetAt = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1000 : 0;
      const retryAt = retry === null ? 0 : Number.isFinite(Number(retry)) ? now + Number(retry) * 1000 : Date.parse(retry);
      resumeSearch = Math.max(resetAt || 0, retryAt || 0);
      if (resumeSearch <= now) resumeSearch = now + 60000;
      await chrome.storage.session.set({ gheResumeRepositorySearch: resumeSearch });
      if (limited) throw new Error(rateLimitMessage);
    }
    if (!response.ok || !Array.isArray(data?.items)) throw new Error("GitHub could not supply preview results.");

    return {
      incomplete: data.incomplete_results === true,
      items: data.items.filter(item => item?.private === false &&
        typeof item.full_name === "string" && /^[\w.-]+\/[\w.-]+$/u.test(item.full_name))
        .map(({ id, full_name, description }) => ({ id, full_name, description }))
    };
  }

  function enqueueRepositories(query) {
    const result = repositoryQueue.then(() => readRepositories(query));
    repositoryQueue = result.catch(() => {});
    return result;
  }

  async function handle(message, sender) {
    const nativeQuery = repositoryQuery(sender.url);
    const prefs = await chrome.storage.local.get(enabledKey);
    if (!nativeQuery || prefs[enabledKey] !== true) throw new Error("The repository search preview is off.");

    if (message.operation === "translate") return translate(message.texts);
    if (message.operation === "repositories" && typeof message.query === "string") {
      const variant = new URL(sender.url);
      variant.searchParams.set("q", message.query);
      if (repositoryQuery(variant) !== null) return enqueueRepositories(message.query);
    }
    throw new Error("Invalid repository search request.");
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== "ghe-repository-search" || sender.frameId !== 0 ||
        !sender.url || new URL(sender.url).origin !== "https://github.com") return false;
    handle(message, sender).then(data => reply({ data }), error => reply({ error: error.message }));
    return true;
  });
})();
