// Generated from src/search/page.mjs. Run npm run build:background.
(() => {
  // src/search/native-results.mjs
  var listSelector = '[data-testid="results-list"]:not([data-ghe-search-list])';
  var appSelector = 'main > react-app[app-name="blackbird-search"]';
  var titleSelector = "h3 .search-title a[href]";
  var actionGroup = '[data-component="ActionList.Group"]';
  var actionLabel = '[data-component="ActionList.Item.Label"]';
  var github = "https://github.com";
  var htmlTags = /* @__PURE__ */ new Set(["a", "b", "code", "div", "em", "h3", "img", "li", "mark", "p", "small", "span", "strong", "time", "ul"]);
  var svgTags = /* @__PURE__ */ new Set(["svg", "path"]);
  var attributes = /* @__PURE__ */ new Set([
    "alt",
    "aria-hidden",
    "aria-label",
    "class",
    "d",
    "data-align",
    "data-component",
    "data-inline",
    "data-size",
    "data-variant",
    "datetime",
    "fill",
    "height",
    "role",
    "title",
    "viewBox",
    "width"
  ]);
  function urlFor(value) {
    if (typeof value !== "string" || !value) return;
    try {
      const url = new URL(value, github);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url;
    } catch {
    }
  }
  function repositoryKey(href) {
    const url = urlFor(href);
    if (url?.origin === github && /^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname)) {
      return url.pathname.replace(/\/$/, "").toLowerCase();
    }
  }
  function repositoryRows(list) {
    if (!list) return [];
    return [...list.children].flatMap((row) => {
      if (row.hasAttribute("data-ghe-search-row")) return [];
      const key = repositoryKey(row.querySelector(titleSelector)?.getAttribute("href"));
      return key ? [{ key, row }] : [];
    });
  }
  function resultArea(root) {
    const app = root.querySelector(appSelector);
    if (!app) return;
    const list = app.querySelector(listSelector);
    const empty = list ? null : app.querySelector('[data-hpc][class^="container__"]:has(h3[class^="heading__"])');
    if (list || empty) return {
      app,
      list,
      empty,
      pagination: app.querySelector('nav[aria-label="Pagination"]:not([data-ghe-search-list])')
    };
  }
  function languageGroup(app) {
    return [...app.querySelectorAll(actionGroup)].find((group) => group.querySelector("h3")?.textContent.trim() === "Languages");
  }
  function addLanguageFacets(app, groups, original) {
    const current = languageGroup(app);
    const incoming = groups.filter(Boolean);
    if (!incoming.length) return [];
    const created = !current;
    const group = current || copyCard(incoming[0], original.href);
    const list = group.querySelector("ul");
    if (!list) return [];
    if (created) list.replaceChildren();
    const added = [];
    const labels = new Set([...list.querySelectorAll("a " + actionLabel)].map((label) => label.textContent));
    const more = list.querySelector("button")?.closest("li");
    for (const donor of incoming) {
      for (const link of donor.querySelectorAll("a[href]")) {
        const label = link.querySelector(actionLabel)?.textContent;
        if (!label || labels.has(label)) continue;
        const donorUrl = urlFor(link.getAttribute("href"));
        const qualifier = donorUrl?.searchParams.get("q")?.match(/(?:^|\s)(language:(?:"[^"]+"|\S+))$/i)?.[1];
        if (!qualifier) continue;
        const item = copyCard(link.closest("li"), original.href);
        const target = pageUrl(original, 1, original.searchParams.get("q") + " " + qualifier);
        item.querySelector("a").href = target.href;
        list.insertBefore(item, more || null);
        labels.add(label);
        added.push(item);
      }
    }
    if (!created) return added;
    const filters = app.querySelector(actionGroup)?.parentElement;
    if (!filters || !added.length) return [];
    filters.append(group);
    return [group];
  }
  var pageSize = 10;
  function pageUrl(base, page, query = base.searchParams.get("q")) {
    const url = new URL(base);
    url.hash = "";
    url.searchParams.set("q", query);
    url.searchParams.delete("page");
    url.searchParams.delete("p");
    if (page > 1) url.searchParams.set("p", String(page));
    url.searchParams.sort();
    return url;
  }
  function readSearchPayload(app, url) {
    const initialPath = app.getAttribute("initial-path");
    if (!initialPath) return;
    const script = app.querySelector('script[type="application/json"][data-target="react-app.embeddedData"]');
    if (!script) return;
    try {
      const initialUrl = new URL(initialPath, url);
      const data = JSON.parse(script.textContent).payload?.blackbirdSearchRoute;
      if (!initialUrl.searchParams.has("type") && url.searchParams.get("type") === "repositories" && data?.type === "repositories") initialUrl.searchParams.set("type", "repositories");
      initialUrl.searchParams.sort();
      if (initialUrl.href !== url.href) return;
      return data;
    } catch {
      return;
    }
  }
  function readResultPage(area, url) {
    if (!area) return;
    const { app, list, pagination } = area;
    const data = readSearchPayload(app, url);
    if (data?.type !== "repositories" || data.errors?.length || !Array.isArray(data.results) || data.page !== Number(url.searchParams.get("p") || 1) || data.page_count < 0 || data.result_count < data.results.length || data.result_count > 0 && data.page <= data.page_count && !data.results.length || data.results.length > pageSize || !Number.isSafeInteger(data.page) || !Number.isSafeInteger(data.page_count) || !Number.isSafeInteger(data.result_count)) return;
    const cards = new Map(repositoryRows(list).map(({ key, row }) => [key, row]));
    const rows = [];
    for (const [index, item] of data.results.entries()) {
      const repository = item.repo?.repository;
      const key = repositoryKey("/" + repository?.owner_login + "/" + repository?.name);
      const row = cards.get(key);
      if (!row || !item.id) return;
      rows.push({ id: String(item.id), key, row: row.cloneNode(true), item, rank: (data.page - 1) * pageSize + index });
    }
    return {
      rows,
      total: data.result_count,
      pages: data.page_count,
      listClass: list?.className,
      pagination: pagination?.cloneNode(true),
      languageGroup: languageGroup(app)?.cloneNode(true)
    };
  }
  function searchOrder(url) {
    const query = url.searchParams.get("q");
    const tokens = query.match(/(?:[^\s"]|"(?:\\.|[^"\\])*")+/gu) || [];
    const qualifier = tokens.find((token) => /^sort:/i.test(token));
    const [, sort, direction] = /^sort:([\w-]+?)(?:-(asc|desc))?$/i.exec(qualifier || "") || [];
    const field = (qualifier ? sort || "unsupported" : url.searchParams.get("s"))?.toLowerCase() || "best-match";
    return { field, ascending: (qualifier ? direction : url.searchParams.get("o"))?.toLowerCase() === "asc" };
  }
  function paginationFor(original, page, pages, source) {
    if (pages < 2) return;
    const nav = document.createElement("nav");
    nav.className = source?.className || "prc-Pagination-PaginationContainer-HEhGo";
    nav.dataset.component = "Pagination";
    const ui2 = globalThis.GHELabels;
    nav.lang = ui2.lang;
    nav.setAttribute("aria-label", ui2.pagination);
    nav.setAttribute("data-ghe-search-list", "");
    const steps = document.createElement("div");
    steps.className = source?.firstElementChild?.className || "prc-Pagination-TablePaginationSteps-cAXs3";
    const linkClass = source?.querySelector('[data-component="Pagination.Page"]')?.className || "prc-Pagination-Page-Etgqf";
    steps.setAttribute("data-hidden-viewport-ranges", "");
    nav.append(steps);
    function addLink(target, label, type, text) {
      const originalLink = type !== "Page" && source?.querySelector('[data-component="Pagination.' + type + '"]');
      const link = originalLink && copyCard(originalLink, original.href) || document.createElement("a");
      link.className = linkClass;
      link.dataset.component = "Pagination." + type;
      if (!link.textContent) link.textContent = text;
      else if (originalLink) {
        const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (/^(Previous|Next)$/.test(node.data.trim())) node.data = node.data.replace(/Previous|Next/, text);
        }
      }
      link.setAttribute("aria-label", label);
      if (target < 1 || target > pages) {
        link.removeAttribute("href");
        link.setAttribute("aria-disabled", "true");
      } else {
        link.removeAttribute("aria-disabled");
        link.href = pageUrl(original, target).href;
      }
      if (type === "Page" && page === target) link.setAttribute("aria-current", "page");
      if (type !== "Page") link.rel = type === "PreviousPage" ? "prev" : "next";
      steps.append(link);
    }
    addLink(page - 1, ui2.previous, "PreviousPage", ui2.previous);
    let last = 0;
    for (const value of [.../* @__PURE__ */ new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((value2) => value2 >= 1 && value2 <= pages).sort((a, b) => a - b)) {
      if (value > last + 1) {
        const ellipsis = document.createElement("span");
        ellipsis.className = linkClass;
        ellipsis.dataset.component = "Pagination.Page";
        ellipsis.textContent = "…";
        ellipsis.setAttribute("role", "presentation");
        steps.append(ellipsis);
      }
      addLink(value, ui2.page.replace("$1", value), "Page", String(value));
      last = value;
    }
    addLink(page + 1, ui2.next, "NextPage", ui2.next);
    return nav;
  }
  function copyCard(source, original) {
    if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.data);
    const tag = source.localName;
    if (!htmlTags.has(tag) && !svgTags.has(tag)) return null;
    const element = document.createElementNS(source.namespaceURI, tag);
    for (const { name, value } of source.attributes) {
      if (attributes.has(name)) element.setAttribute(name, value);
    }
    if (tag === "a") {
      const url = urlFor(source.getAttribute("href"));
      if (url?.origin === github) {
        if (url.pathname === "/login") url.searchParams.set("return_to", original);
        element.href = url.href;
      }
    }
    if (tag === "img") {
      const url = urlFor(source.getAttribute("src"));
      if (url?.origin === github || url?.hostname === "avatars.githubusercontent.com") {
        element.loading = "lazy";
        element.src = url.href;
      }
    }
    for (const name of ["background-color", "margin-right", "--avatarSize-regular", "--truncate-max-width"]) {
      const value = source.style.getPropertyValue(name);
      if (/^(?:#[\da-f]{3,8}|\d{1,3}px)$/i.test(value)) element.style.setProperty(name, value);
    }
    for (const child of source.childNodes) {
      const copy = copyCard(child, original);
      if (copy) element.append(copy);
    }
    return element;
  }

  // src/search/merge.mjs
  var metrics = {
    stars: (item) => item.followers,
    forks: (item) => item.forks_count,
    updated: (item) => Date.parse(item.repo?.repository?.updated_at),
    "help-wanted-issues": (item) => item.help_wanted_issues_count,
    "good-first-issues": (item) => item.good_first_issue_issues_count
  };
  function repositoryOrder({ field, ascending }) {
    if (field === "best-match") return (a, b) => a.rank - b.rank || b.item.followers - a.item.followers || a.key.localeCompare(b.key, "en");
    if (!Object.hasOwn(metrics, field)) return;
    const direction = ascending ? 1 : -1;
    return (a, b) => {
      const first = metrics[field](a.item);
      const second = metrics[field](b.item);
      if (!Number.isFinite(first) || !Number.isFinite(second)) {
        throw new Error("GitHub did not provide the selected sort value.");
      }
      return (first - second) * direction || a.rank - b.rank || a.key.localeCompare(b.key, "en");
    };
  }
  function createMerge(queries, original, fallback) {
    return {
      streams: queries.map((query) => ({ query, optional: original !== void 0 && query !== original, page: 1, rows: [] })),
      items: [],
      ids: /* @__PURE__ */ new Set(),
      keys: /* @__PURE__ */ new Set(),
      languageGroups: [],
      fallback
    };
  }
  async function mergedPage(merge, page, compare, load, signal, parallel = 1) {
    const end = page * pageSize;
    const hasUnreadMatch = () => merge.streams.some((stream) => stream.page && stream.total > merge.items.length || stream.rows.some((row) => !merge.ids.has(row.id) && !merge.keys.has(row.key)));
    async function read(stream) {
      try {
        const result = await load(stream.query, stream.page);
        if (result) {
          for (const row of result.rows) compare(row, row);
          if (stream.page > 1 && !result.rows.length) throw new Error("Search results changed.");
          return result;
        }
        throw new Error("GitHub search page unavailable.");
      } catch (error) {
        signal.throwIfAborted();
        if (!stream.optional || stream.page > 1) throw error;
      }
    }
    while (merge.items.length < end || merge.items.length === end && !hasUnreadMatch()) {
      signal.throwIfAborted();
      const missing = merge.streams.filter((stream) => !stream.rows.length && stream.page);
      const results = new Array(missing.length);
      let next = 0;
      let failed = false;
      async function readAvailable() {
        while (!failed && next < missing.length) {
          const index = next++;
          try {
            signal.throwIfAborted();
            results[index] = await read(missing[index]);
          } catch (error) {
            failed = true;
            throw error;
          }
        }
      }
      if (missing.length) await Promise.all(Array.from({ length: Math.min(parallel, missing.length) }, readAvailable));
      signal.throwIfAborted();
      for (const [index, stream] of missing.entries()) {
        const result = results[index];
        if (!result) {
          merge.incomplete = true;
          stream.page = 0;
          continue;
        }
        if (stream.page === 1) {
          stream.total = result.total;
          if (result.languageGroup) merge.languageGroups.push(result.languageGroup);
        }
        stream.limited ||= result.total > result.pages * pageSize;
        merge.listClass ||= result.listClass;
        merge.pagination ||= result.pagination;
        stream.rows = result.rows.slice().sort(compare);
        stream.page = stream.page < result.pages && result.rows.length ? stream.page + 1 : 0;
      }
      if (merge.fallback && merge.streams.every((stream) => stream.total === 0)) {
        merge.streams.push({ query: merge.fallback, optional: true, page: 1, rows: [] });
        merge.fallback = void 0;
        continue;
      }
      if (merge.streams.every((stream) => !stream.optional || !stream.total) && merge.streams.some((stream) => stream.optional)) break;
      if (merge.items.length === end && hasUnreadMatch()) break;
      let best;
      for (const stream of merge.streams) {
        if (stream.rows.length && (!best || compare(stream.rows[0], best.rows[0]) < 0)) best = stream;
      }
      if (!best) break;
      const row = best.rows.shift();
      const duplicate = merge.ids.has(row.id) || merge.keys.has(row.key);
      merge.ids.add(row.id);
      merge.keys.add(row.key);
      if (duplicate) continue;
      merge.items.push(row);
    }
    const remaining = merge.streams.some((stream) => stream.page || stream.limited) || hasUnreadMatch();
    const available = merge.items.length + Number(hasUnreadMatch());
    return {
      rows: merge.items.slice(end - pageSize, end),
      pages: Math.ceil(available / pageSize),
      total: Math.max(merge.items.length, ...merge.streams.map((stream) => stream.total || 0)),
      approximate: remaining || Boolean(merge.incomplete),
      incomplete: Boolean(merge.incomplete),
      listClass: merge.listClass,
      pagination: merge.pagination,
      languageGroups: merge.languageGroups
    };
  }

  // src/search/page.mjs
  var ui = globalThis.GHELabels;
  var api = globalThis.browser ?? globalThis.chrome;
  var { enabledKey, repositoryQuery } = globalThis.gheSearchScope;
  var retryKey = "gheRepositorySearchRetryAt";
  var toggle = document.createElement("button");
  toggle.lang = ui.lang;
  toggle.id = "ghe-cross-language-toggle";
  toggle.className = "ghe-button";
  toggle.type = "button";
  toggle.textContent = "文/A";
  toggle.setAttribute("aria-label", ui.search);
  var enabled = false;
  var changing = false;
  var reloadRequired = false;
  var active;
  var session;
  var recent = /* @__PURE__ */ new Map();
  var frame;
  var retryAt = 0;
  function placeToggle() {
    if (!reloadRequired) {
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.title = ui.search + " · " + (enabled ? ui.on : ui.off);
    }
    const anchors = 'input[aria-label="Search or jump to"], query-builder input[role="combobox"], header button[aria-haspopup="dialog"][aria-label$=", type / to search"], button[data-target="qbsearch-input.inputButton"]';
    const visible = [...document.querySelectorAll(anchors)].filter((element) => element.getClientRects().length);
    const input = visible.find((element) => element.tagName === "INPUT");
    const header = window.innerWidth >= 800 ? visible.find((element) => element.tagName === "BUTTON") : void 0;
    const anchor = input || header?.parentElement;
    if (!anchor) toggle.remove();
    else if (anchor.nextElementSibling !== toggle) anchor.after(toggle);
  }
  toggle.addEventListener("click", async (event) => {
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
    active = void 0;
  }
  function requireReload() {
    reloadRequired = true;
    restore();
    toggle.removeAttribute("aria-pressed");
    toggle.textContent = ui.reload;
    toggle.title = ui.reconnect;
    toggle.setAttribute("aria-label", toggle.title);
  }
  function searchStatus(state, text) {
    if (!isCurrent(state)) return;
    if (!state.status) {
      const status = document.createElement("p");
      status.lang = ui.lang;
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
      credentials,
      referrerPolicy: "no-referrer",
      redirect: "error",
      headers: { Accept: accept },
      signal: AbortSignal.any([signal, AbortSignal.timeout(8e3)])
    });
    if (response.status === 403 || response.status === 429) {
      const header = response.headers.get("retry-after");
      const retry = header === null ? 0 : Number.isFinite(Number(header)) ? Date.now() + Number(header) * 1e3 : Date.parse(header);
      const reset = Number(response.headers.get("x-ratelimit-reset")) * 1e3;
      retryAt = Math.max(retryAt, Date.now() + 6e4, retry || 0, reset || 0);
      void api.storage.local.set({ [retryKey]: retryAt }).catch(() => {
      });
    }
    if (!response.ok || !response.headers.get("content-type")?.includes(accept)) {
      throw new Error("GitHub search could not be loaded.");
    }
    return response;
  }
  async function forkCounts(url, rows, order, signal) {
    if (!rows.length) return;
    const api2 = new URL("https://api.github.com/search/repositories");
    api2.searchParams.set("q", url.searchParams.get("q"));
    api2.searchParams.set("page", url.searchParams.get("p") || "1");
    api2.searchParams.set("per_page", "10");
    api2.searchParams.set("sort", "forks");
    api2.searchParams.set("order", order.ascending ? "asc" : "desc");
    const response = await request(api2, signal, "omit", "application/json");
    const body = await response.json();
    const counts = new Map(body.items?.map((item) => [String(item.id), item.forks_count]));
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
      const cache = (html2) => api.runtime.sendMessage({ type: "ghe-search-page", href: url.href, html: html2 }).catch(() => null);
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
    for (const [element, text] of [
      [accessible, ui.results.replace("$1", count)],
      [visible, ui.results.replace("$1", count)],
      [sidebar, count],
      [mobile, count]
    ]) {
      if (!element) continue;
      const replacement = element.cloneNode(false);
      replacement.removeAttribute("id");
      replacement.removeAttribute("data-react-autofocus");
      replacement.textContent = text;
      if (result.approximate) replacement.title = ui.minimum.replace("$1", value);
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
      nav.addEventListener("click", (event) => {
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
    state.message = ui.searching;
    if (state.area.empty) {
      state.area.empty.setAttribute("data-ghe-search-waiting", "");
      searchStatus(state, state.message);
    } else {
      state.waiting = setTimeout(() => searchStatus(state, state.message), 600);
    }
    const result = state.session.plan ?? await api.runtime.sendMessage({
      type: "ghe-repository-search",
      href: state.original.href,
      requestId: state.requestId
    });
    if (!isCurrent(state)) return;
    if (result?.query !== query) throw new Error("Search plan unavailable.");
    state.pending = false;
    if (!result.groups) return result.partial ? ui.unsupportedQuery : "";
    state.message = ui.searching;
    if (state.status) searchStatus(state, state.message);
    let incomplete = result.partial ? ui.partial : "";
    if (!result.partial) state.session.plan = result;
    const signedIn = Boolean(document.querySelector('meta[name="user-login"]')?.content);
    const queries = [query, ...result.groups];
    const order = searchOrder(state.original);
    const load = (value, page, mergeOrder) => getPage(state, value, page, signedIn && value === query ? "same-origin" : "omit", mergeOrder);
    const compare = repositoryOrder(order);
    if (!compare) return ui.unsupportedSort;
    const cursor = state.session.merge;
    if (!cursor || cursor.incomplete && state.page === 1 && Date.now() >= retryAt || cursor.queries.join("\n") !== queries.join("\n")) {
      state.session.merge = { ...createMerge(queries, query, result.fallback), queries };
    }
    const output = await mergedPage(
      state.session.merge,
      state.page,
      compare,
      (value, page) => load(value, page, order),
      state.abort.signal,
      order.field === "forks" ? 1 : 2
    );
    if (output.incomplete) incomplete = Date.now() < retryAt ? ui.limited : ui.partial;
    if (output.rows.length && state.session.merge.streams.some((stream) => stream.optional && stream.total > 0) && isCurrent(state)) render(state, output);
    return incomplete;
  }
  function showCachedPage(state) {
    const current = state.session.merge;
    const offset = (state.page - 1) * pageSize;
    let source = current;
    let rows = source?.items.slice(offset, offset + pageSize);
    if (!rows?.length) {
      const order = searchOrder(state.original);
      const compare = repositoryOrder(order);
      if (!compare || order.field === "best-match" || offset) return;
      source = void 0;
      for (const { merge } of session.sorts.values()) {
        if (!merge?.items.length || merge.items.length <= (source?.items.length || 0)) continue;
        try {
          for (const row of merge.items) compare(row, row);
          source = merge;
        } catch {
        }
      }
      if (!source) return;
      rows = [...source.items].sort(compare).slice(0, pageSize);
    }
    if (!source.listClass) return;
    renderRows(state, { rows, listClass: source.listClass });
    if (state.area.empty) showCount(state, { total: source.items.length, approximate: true });
    return ui.cached;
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
    if (!area || !area.limited && !original.searchParams.has("type") && !area.app.querySelector('[data-active="true"] [data-testid="nav-item-repositories"]') && readSearchPayload(area.app, pageUrl(original, page))?.type !== "repositories") {
      restore();
      if (!enabled) {
        recent.clear();
        session = void 0;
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
    if (active?.original.href === original.href && active.slot === slot && active.row === row && active.area.pagination === area.pagination && active.added.every((node) => node.isConnected || !node.matches("[data-ghe-search-row], [data-ghe-search-list]"))) return;
    restore();
    const base = pageUrl(original, 1);
    base.searchParams.delete("s");
    base.searchParams.delete("o");
    base.searchParams.set("type", "repositories");
    base.searchParams.sort();
    const key = JSON.stringify([document.querySelector('meta[name="user-login"]')?.content || "", base.href]);
    for (const [id, value] of recent) if (Date.now() >= value.expires) recent.delete(id);
    session = recent.get(key) || { expires: Date.now() + 12e4, sorts: /* @__PURE__ */ new Map(), emptyQueries: /* @__PURE__ */ new Set() };
    recent.delete(key);
    recent.set(key, session);
    if (recent.size > 3) recent.delete(recent.keys().next().value);
    const { field, ascending } = searchOrder(original);
    const sort = field === "best-match" ? field : field + ":" + ascending;
    const selected = session.sorts.get(sort) || { emptyQueries: session.emptyQueries };
    session.sorts.delete(sort);
    if (session.sorts.size >= 3) {
      const unused = [...session.sorts].find(([, value]) => !value.merge?.items.length);
      session.sorts.delete(unused?.[0] ?? session.sorts.keys().next().value);
    }
    session.sorts.set(sort, selected);
    const state = active = {
      session: selected,
      area,
      slot,
      row,
      original,
      page,
      abort: new AbortController(),
      added: [],
      hidden: [],
      previousTranslate: list?.getAttribute("translate"),
      requestId: crypto.randomUUID(),
      pending: true
    };
    list?.setAttribute("translate", "no");
    function settled(message) {
      clearTimeout(state.waiting);
      state.pending = false;
      if (!isCurrent(state)) return;
      state.area.empty?.removeAttribute("data-ghe-search-waiting");
      if (area.limited || area.empty && message && Date.now() < retryAt && !state.added.some((node) => node.hasAttribute("data-ghe-search-list"))) {
        message = showCachedPage(state) || message;
      }
      if (message || state.status) searchStatus(state, message || "");
    }
    if (area.limited) {
      settled("");
      return;
    }
    state.start = setTimeout(() => {
      if (!isCurrent(state)) return;
      void supplement(state, query).then(settled, () => {
        if (isCurrent(state) && !api.runtime?.id) requireReload();
        else settled(Date.now() < retryAt ? ui.limited : ui.unavailable);
      });
    }, 120);
  }
  function scheduleSync() {
    if (frame !== void 0) return;
    frame = requestAnimationFrame(() => {
      frame = void 0;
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
    if (sender.id !== api.runtime.id || message?.type !== "ghe-translation-progress" || !state?.pending || message.requestId !== state.requestId || !isCurrent(state)) return;
    state.message = ui.local + " " + message.ready + "/" + message.total;
    if (state.status) searchStatus(state, state.message);
  });
  new MutationObserver(scheduleSync).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["open", "aria-expanded", "aria-current"]
  });
  document.addEventListener("turbo:before-cache", restore);
  for (const event of ["turbo:load", "turbo:render", "turbo:frame-load", "pjax:end"]) {
    document.addEventListener(event, scheduleSync);
  }
  window.addEventListener("popstate", scheduleSync);
  window.addEventListener("pageshow", scheduleSync);
  window.navigation?.addEventListener("currententrychange", scheduleSync);
  window.addEventListener("resize", scheduleSync);
  void api.storage.local.get([enabledKey, retryKey]).then((prefs) => {
    enabled = prefs[enabledKey] === true;
    retryAt = Math.max(retryAt, Number(prefs[retryKey]) || 0);
    sync();
  }, scheduleSync);
})();
