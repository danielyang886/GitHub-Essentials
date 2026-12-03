(() => {
  const { repositoryQuery, enabledKey, languages, localUrl, localPermission } = globalThis.gheSearchScope;
  const permissions = { origins: [localPermission] };
  const rateLimitMessage = "GitHub is limiting preview requests. Try again later.";
  let repositoryQueue = Promise.resolve();
  let resumeSearch;

  function checkedLocalBody(operation, body) {
    const text = value => typeof value === "string" && value.trim().length && value.length <= 256;
    if (operation === "languages") return undefined;
    if (operation === "detect" && text(body?.q)) return { q: body.q };
    if (operation === "translate" && Array.isArray(body?.q) && body.q.length > 0 &&
        body.q.length <= 128 && body.q.every(text) && body.q.join(" ").length <= 256 &&
        languages.includes(body.source) && languages.includes(body.target) && body.source !== body.target) {
      return { q: body.q, source: body.source, target: body.target, format: "text" };
    }
    throw new Error("Invalid local translation request.");
  }

  async function localRequest(operation, requestedBody) {
    if (!(await chrome.permissions.contains(permissions))) throw new Error("Allow the local translator in settings.");
    const body = checkedLocalBody(operation, requestedBody);
    const response = await fetch(`${localUrl}/${operation}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(4500), credentials: "omit", redirect: "error", cache: "no-store",
      referrerPolicy: "no-referrer"
    }).catch(() => { throw new Error(`Local translation is unavailable at ${localUrl}.`); });
    if (!response.ok) throw new Error(`Local translation returned HTTP ${response.status}.`);
    return response.json();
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
    if (message.operation === "permission") return chrome.permissions.contains(permissions);
    if (message.operation === "settings") return chrome.runtime.openOptionsPage();

    const nativeQuery = repositoryQuery(sender.url);
    const prefs = await chrome.storage.local.get(enabledKey);
    if (!nativeQuery || prefs[enabledKey] !== true) throw new Error("The repository search preview is off.");

    if (["languages", "detect", "translate"].includes(message.operation)) {
      return localRequest(message.operation, message.body);
    }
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

  chrome.permissions.onRemoved.addListener(({ origins }) => {
    if (origins?.includes(localPermission)) void chrome.storage.local.remove(enabledKey);
  });
})();
