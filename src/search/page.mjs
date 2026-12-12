import { createMerge, mergedPage, repositoryOrder } from "./merge.mjs";
import { addLanguageFacets, copyCard, pageUrl, paginationFor, readResultPage, readSearchPayload, resultArea,
  searchOrder, pageSize } from "./native-results.mjs";

const api = globalThis.browser ?? globalThis.chrome;
const { enabledKey, repositoryQuery } = globalThis.gheSearchScope;
const retryKey = "gheRepositorySearchRetryAt";
const toggle = document.createElement("button");
toggle.id = "ghe-cross-language-toggle";
toggle.className = "ghe-button";
toggle.type = "button";
toggle.textContent = "文/A";
toggle.setAttribute("aria-label", "Cross-language repository search");

let enabled = false;
let changing = false;
let reloadRequired = false;
let active;
let session;
const recent = new Map();
let frame;
let retryAt = 0;

function placeToggle() {
  if (!reloadRequired) {
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.title = "Cross-language search · " + (enabled ? "On" : "Off");
  }
  const anchors = 'input[aria-label="Search or jump to"], query-builder input[role="combobox"], ' +
    'header button[aria-haspopup="dialog"][aria-label$=", type / to search"], button[data-target="qbsearch-input.inputButton"]';
  const visible = [...document.querySelectorAll(anchors)].filter(element => element.getClientRects().length);
  const input = visible.find(element => element.tagName === "INPUT");
  const header = window.innerWidth >= 800 ? visible.find(element => element.tagName === "BUTTON") : undefined;
  const anchor = input || header?.parentElement;
  if (!anchor) toggle.remove();
  else if (anchor.nextElementSibling !== toggle) anchor.after(toggle);
}

toggle.addEventListener("click", async event => {
  event.stopPropagation();
  if (reloadRequired) {
    location.reload();
    return;
  }
  if (changing) return;
  changing = true;
  try {
    const value = !enabled;
    await api.storage.local.set({ [enabledKey]: value });
    enabled = value;
    sync();
  } catch (error) {
    if (!api.runtime?.id) requireReload();
    else toggle.title = error.message;
  } finally {
    changing = false;
  }
});

function restore() {
  if (!active) return;
  active.abort.abort();
  clearTimeout(active.start);
  clearTimeout(active.waiting);
  for (const node of active.added) node.remove();
  for (const node of active.hidden) node.removeAttribute("data-ghe-search-replaced");
  active.area.empty?.removeAttribute("data-ghe-search-waiting");
  const nativeList = active.area.list;
  if (nativeList?.getAttribute("translate") === "no") {
    if (active.previousTranslate === null) nativeList.removeAttribute("translate");
    else nativeList.setAttribute("translate", active.previousTranslate);
  }
  active = undefined;
}

function requireReload() {
  reloadRequired = true;
  restore();
  toggle.removeAttribute("aria-pressed");
  toggle.textContent = "Reload page";
  toggle.title = "Reload GitHub to reconnect cross-language search";
  toggle.setAttribute("aria-label", toggle.title);
}

function searchStatus(state, text) {
  if (!isCurrent(state)) return;
  if (!state.status) {
    const status = document.createElement("p");
    status.className = "ghe-search-status";
    status.setAttribute("role", "status");
    state.slot.before(status);
    state.status = status;
    state.added.push(status);
  }
  if (state.status.textContent !== text) state.status.textContent = text;
  state.status.hidden = !text;
}

function isCurrent(state) {
  return enabled && active === state && location.href === state.original.href && state.slot.isConnected;
}

async function request(url, signal, credentials, accept) {
  if (Date.now() < retryAt) throw new Error("GitHub search is cooling down.");
  const response = await fetch(url, {
    credentials, referrerPolicy: "no-referrer", redirect: "error",
    headers: { Accept: accept },
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])
  });
  if (response.status === 403 || response.status === 429) {
    const header = response.headers.get("retry-after");
    const retry = header === null ? 0 : Number.isFinite(Number(header)) ?
      Date.now() + Number(header) * 1000 : Date.parse(header);
    const reset = Number(response.headers.get("x-ratelimit-reset")) * 1000;
    retryAt = Math.max(retryAt, Date.now() + 60000, retry || 0, reset || 0);
    void api.storage.local.set({ [retryKey]: retryAt }).catch(() => {});
  }
  if (!response.ok || !response.headers.get("content-type")?.includes(accept)) {
    throw new Error("GitHub search could not be loaded.");
  }
  return response;
}

async function forkCounts(url, rows, order, signal) {
  if (!rows.length) return;
  const api = new URL("https://api.github.com/search/repositories");
  api.searchParams.set("q", url.searchParams.get("q"));
  api.searchParams.set("page", url.searchParams.get("p") || "1");
  api.searchParams.set("per_page", "10");
  api.searchParams.set("sort", "forks");
  api.searchParams.set("order", order.ascending ? "asc" : "desc");
  const response = await request(api, signal, "omit", "application/json");
  const body = await response.json();
  const counts = new Map(body.items?.map(item => [String(item.id), item.forks_count]));
  for (const { id, item } of rows) {
    item.forks_count = counts.get(id);
    if (!Number.isFinite(item.forks_count)) throw new Error("GitHub fork counts could not be matched.");
  }
}

async function getPage(state, query, page, credentials, order) {
  const { emptyQueries } = state.session;
  if (page === 1 && emptyQueries.has(query)) return { rows: [], total: 0, pages: 0 };
  const url = pageUrl(state.original, page, query);
  if (query !== state.original.searchParams.get("q") && !url.searchParams.has("type")) {
    url.searchParams.set("type", "repositories");
    url.searchParams.sort();
  }
  const signal = state.abort.signal;
  let data;
  if (query === state.original.searchParams.get("q") && page === state.page) {
    data = readResultPage(state.area, url);
  }
  if (!data) {
    const reusable = credentials === "omit";
    const cache = html => api.runtime.sendMessage({ type: "ghe-search-page", href: url.href, html })
      .catch(() => null);
    const cached = reusable && await cache();
    signal.throwIfAborted();
    const html = cached || await (await request(url, signal, credentials, "text/html")).text();
    signal.throwIfAborted();
    const template = document.createElement("template");
    template.innerHTML = html;
    data = readResultPage(resultArea(template.content), url);
    if (data && reusable && !cached) void cache(html);
  }
  if (data && order?.field === "forks") await forkCounts(url, data.rows, order, signal);
  if (page === 1 && data?.total === 0 && !signal.aborted) emptyQueries.add(query);
  return data;
}

function hide(state, node) {
  node.setAttribute("data-ghe-search-replaced", "");
  state.hidden.push(node);
}

function showCount(state, result) {
  const value = new Intl.NumberFormat(document.documentElement.lang || "en").format(result.total);
  const count = result.approximate ? "≥" + value : value;
  const app = state.area.app;
  const accessible = app.querySelector("#search-results-count");
  const visible = app.querySelector('[data-testid="search-sub-header"] [class^="inlineDisplay__"]');
  const sidebar = app.querySelector('[data-active="true"] [data-testid="resolved-count-label"]');
  const mobile = app.querySelector('[data-testid="type-switcher"] [data-testid="resolved-count-label"]');

  for (const [element, text] of [[accessible, count + " results"], [visible, count + " results"],
    [sidebar, count], [mobile, count]]) {
    if (!element) continue;
    const replacement = element.cloneNode(false);
    replacement.removeAttribute("id");
    replacement.removeAttribute("data-react-autofocus");
    replacement.textContent = text;
    if (result.approximate) replacement.title = "At least " + value + " matching repositories";
    element.after(replacement);
    hide(state, element);
    state.added.push(replacement);
  }
}

function renderRows(state, result) {
  const { list, empty } = state.area;
  if (result.rows.length && result.listClass) {
    const rows = result.rows.map(({ row }) => {
      const card = copyCard(row, state.original.href);
      card.setAttribute("data-ghe-search-row", "");
      return card;
    });
    // Keep React's list and children intact. GitHub can replace all its
    // rows after a history change, even after our requests have settled.
    const combined = document.createElement("div");
    combined.className = list?.className || result.listClass;
    combined.setAttribute("data-testid", "results-list");
    combined.setAttribute("data-ghe-search-list", "");
    combined.setAttribute("data-ghe-combined-active", "");
    combined.setAttribute("translate", "no");
    combined.append(...rows);
    state.slot.before(combined);
    state.added.push(combined);
    if (list || empty) hide(state, list || empty);
  }
}

function render(state, result) {
  const { pagination } = state.area;
  renderRows(state, result);
  if (pagination) hide(state, pagination);
  const nav = paginationFor(state.original, state.page, result.pages, result.pagination || pagination);
  if (nav) {
    // A merged page can extend beyond GitHub's native pagination. Give
    // each page its own document history entry, including after a reload.
    nav.addEventListener("click", event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest("a[href]");
      if (!link) return;
      event.preventDefault();
      location.assign(link.href);
    });
    if (pagination) pagination.before(nav);
    else state.slot.after(nav);
    state.added.push(nav);
  }
  showCount(state, result);
  state.added.push(...addLanguageFacets(state.area.app, result.languageGroups || [result.languageGroup], state.original));
}

async function supplement(state, query) {
  state.message = "Searching across languages…";
  if (state.area.empty) {
    state.area.empty.setAttribute("data-ghe-search-waiting", "");
    searchStatus(state, state.message);
  } else {
    state.waiting = setTimeout(() => searchStatus(state, state.message), 600);
  }
  const result = state.session.plan ?? await api.runtime.sendMessage({
    type: "ghe-repository-search", href: state.original.href, requestId: state.requestId
  });
  if (!isCurrent(state)) return;
  if (result?.query !== query) throw new Error("Search plan unavailable.");
  state.pending = false;
  if (!result.groups) return result.partial ? "Cross-language results are unavailable for this query." : "";
  state.message = "Searching across languages…";
  if (state.status) searchStatus(state, state.message);
  let incomplete = result.partial ? "Some languages could not be searched." : "";
  if (!result.partial) state.session.plan = result;
  const signedIn = Boolean(document.querySelector('meta[name="user-login"]')?.content);
  const queries = [query, ...result.groups];
  const order = searchOrder(state.original);
  const load = (value, page, mergeOrder) =>
    getPage(state, value, page, signedIn && value === query ? "same-origin" : "omit", mergeOrder);

  const compare = repositoryOrder(order);
  if (!compare) return "Cross-language results are unavailable for this sort.";
  const cursor = state.session.merge;
  if (!cursor || (cursor.incomplete && state.page === 1 && Date.now() >= retryAt) ||
      cursor.queries.join("\n") !== queries.join("\n")) {
    state.session.merge = { ...createMerge(queries, query, result.fallback), queries };
  }
  // Overlap at most two GitHub web pages. Fork sorting also uses the REST
  // API, where requests stay serial. The request function applies cooldowns.
  const output = await mergedPage(state.session.merge, state.page, compare,
    (value, page) => load(value, page, order), state.abort.signal, order.field === "forks" ? 1 : 2);
  if (output.incomplete) incomplete = Date.now() < retryAt ?
    "GitHub is limiting additional searches." : "Some languages could not be searched.";
  if (output.rows.length && state.session.merge.streams.some(stream => stream.optional && stream.total > 0) &&
      isCurrent(state)) render(state, output);
  return incomplete;
}

// A rate-limited response says nothing about how many matches exist. Keep
// GitHub's own error visible and label a local ordering as a partial view.
function showCachedPage(state) {
  const current = state.session.merge;
  const offset = (state.page - 1) * pageSize;
  let source = current;
  let rows = source?.items.slice(offset, offset + pageSize);
  if (!rows?.length) {
    const order = searchOrder(state.original);
    const compare = repositoryOrder(order);
    if (!compare || order.field === "best-match" || offset) return;
    // Only reuse a prefix from the same account, query and filters. Never
    // infer missing metrics or present a partial local sort as a full page.
    source = undefined;
    for (const { merge } of session.sorts.values()) {
      if (!merge?.items.length || merge.items.length <= (source?.items.length || 0)) continue;
      try {
        for (const row of merge.items) compare(row, row);
        source = merge;
      } catch { /* This snapshot lacks the requested sort values. */ }
    }
    if (!source) return;
    rows = [...source.items].sort(compare).slice(0, pageSize);
  }
  if (!source.listClass) return;
  renderRows(state, { rows, listClass: source.listClass });
  if (state.area.empty) showCount(state, { total: source.items.length, approximate: true });
  return "GitHub is limiting searches. Showing cached matches only.";
}

function sync() {
  placeToggle();
  const original = new URL(location.href);
  const query = !reloadRequired && enabled && repositoryQuery(original);
  let area = query && resultArea(document);
  if (query && !area && session) {
    const app = document.querySelector('main > react-app[app-name="blackbird-search"]');
    if (app && /Status:\s*429\b/.test(app.innerText)) area = { app, limited: true };
  }
  const page = Number(original.searchParams.get("p") || original.searchParams.get("page") || "1");
  // After in-page sorting the embedded payload still describes the first
  // visit. The selected sidebar item reflects the current search type.
  if (!area || (!area.limited && !original.searchParams.has("type") &&
      !area.app.querySelector('[data-active="true"] [data-testid="nav-item-repositories"]') &&
      readSearchPayload(area.app, pageUrl(original, page))?.type !== "repositories")) {
    restore();
    if (!enabled) {
      recent.clear();
      session = undefined;
    }
    return;
  }

  const { list, empty } = area;
  const slot = list || empty || area.app;
  const row = list?.firstElementChild;
  const nativePage = area.pagination?.querySelector('[aria-current="page"]')?.textContent.trim();
  if (nativePage && Number(nativePage) > 0 && Number(nativePage) !== page) {
    restore();
    return;
  }
  if (active?.original.href === original.href && active.slot === slot && active.row === row &&
      active.area.pagination === area.pagination &&
      active.added.every(node => node.isConnected || !node.matches("[data-ghe-search-row], [data-ghe-search-list]"))) return;
  restore();
  // Keep a short-lived set of independent cursors for this query and its
  // filters. GitHub emits s=&o=desc when returning to Best match.
  const base = pageUrl(original, 1);
  base.searchParams.delete("s");
  base.searchParams.delete("o");
  base.searchParams.set("type", "repositories");
  base.searchParams.sort();
  const key = JSON.stringify([document.querySelector('meta[name="user-login"]')?.content || "", base.href]);
  for (const [id, value] of recent) if (Date.now() >= value.expires) recent.delete(id);
  session = recent.get(key) || { expires: Date.now() + 120000, sorts: new Map(), emptyQueries: new Set() };
  recent.delete(key);
  recent.set(key, session);
  if (recent.size > 3) recent.delete(recent.keys().next().value);
  const { field, ascending } = searchOrder(original);
  const sort = field === "best-match" ? field : field + ":" + ascending;
  const selected = session.sorts.get(sort) || { emptyQueries: session.emptyQueries };
  session.sorts.delete(sort);
  if (session.sorts.size >= 3) {
    // A failed sort must not evict the last usable snapshot during cooldown.
    const unused = [...session.sorts].find(([, value]) => !value.merge?.items.length);
    session.sorts.delete(unused?.[0] ?? session.sorts.keys().next().value);
  }
  session.sorts.set(sort, selected);
  const state = active = {
    session: selected, area, slot, row, original, page, abort: new AbortController(), added: [], hidden: [],
    previousTranslate: list?.getAttribute("translate"), requestId: crypto.randomUUID(), pending: true
  };
  list?.setAttribute("translate", "no");
  function settled(message) {
    clearTimeout(state.waiting);
    state.pending = false;
    if (!isCurrent(state)) return;
    state.area.empty?.removeAttribute("data-ghe-search-waiting");
    if (area.limited || (area.empty && message && Date.now() < retryAt &&
        !state.added.some(node => node.hasAttribute("data-ghe-search-list")))) {
      message = showCachedPage(state) || message;
    }
    if (message || state.status) searchStatus(state, message || "");
  }
  if (area.limited) {
    settled("");
    return;
  }
  // Let native URL normalization and React's result replacement settle
  // before spending the search quota on a transient page.
  state.start = setTimeout(() => {
    if (!isCurrent(state)) return;
    void supplement(state, query).then(settled, () => {
      if (isCurrent(state) && !api.runtime?.id) requireReload();
      else settled(Date.now() < retryAt ? "GitHub is limiting additional searches." :
        "Cross-language results are temporarily unavailable.");
    });
  }, 120);
}

function scheduleSync() {
  if (frame !== undefined) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    sync();
  });
}

api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (retryKey in changes) retryAt = Math.max(retryAt, Number(changes[retryKey].newValue) || 0);
  if (!(enabledKey in changes)) return;
  enabled = changes[enabledKey].newValue === true;
  scheduleSync();
});
api.runtime.onMessage.addListener((message, sender) => {
  const state = active;
  if (sender.id !== api.runtime.id || message?.type !== "ghe-translation-progress" ||
      !state?.pending || message.requestId !== state.requestId || !isCurrent(state)) return;
  state.message = "Preparing local translations… " + message.ready + " of " + message.total + " ready";
  if (state.status) searchStatus(state, state.message);
});
new MutationObserver(scheduleSync).observe(document.body, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["open", "aria-expanded", "aria-current"]
});
document.addEventListener("turbo:before-cache", restore);
for (const event of ["turbo:load", "turbo:render", "turbo:frame-load", "pjax:end"]) {
  document.addEventListener(event, scheduleSync);
}
window.addEventListener("popstate", scheduleSync);
window.addEventListener("pageshow", scheduleSync);
window.navigation?.addEventListener("currententrychange", scheduleSync);
window.addEventListener("resize", scheduleSync);
void api.storage.local.get([enabledKey, retryKey]).then(prefs => {
  enabled = prefs[enabledKey] === true;
  retryAt = Math.max(retryAt, Number(prefs[retryKey]) || 0);
  sync();
}, scheduleSync);
