const listSelector = '[data-testid="results-list"]:not([data-ghe-search-list])';
const appSelector = 'main > react-app[app-name="blackbird-search"]';
const titleSelector = 'h3 .search-title a[href]';
const actionGroup = '[data-component="ActionList.Group"]';
const actionLabel = '[data-component="ActionList.Item.Label"]';
const github = "https://github.com";
const htmlTags = new Set(["a", "b", "code", "div", "em", "h3", "img", "li", "mark", "p", "small", "span", "strong", "time", "ul"]);
const svgTags = new Set(["svg", "path"]);
const attributes = new Set(["alt", "aria-hidden", "aria-label", "class", "d", "data-align", "data-component",
  "data-inline", "data-size", "data-variant", "datetime", "fill", "height", "role", "title", "viewBox", "width"]);

function urlFor(value) {
  if (typeof value !== "string" || !value) return;
  try {
    const url = new URL(value, github);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url;
  } catch { /* Skip malformed links in an unexpected search response. */ }
}

export function repositoryKey(href) {
  const url = urlFor(href);
  if (url?.origin === github && /^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname)) {
    return url.pathname.replace(/\/$/, "").toLowerCase();
  }
}

export function repositoryRows(list) {
  if (!list) return [];
  return [...list.children].flatMap(row => {
    if (row.hasAttribute("data-ghe-search-row")) return [];
    const key = repositoryKey(row.querySelector(titleSelector)?.getAttribute("href"));
    return key ? [{ key, row }] : [];
  });
}

export function resultArea(root) {
  const app = root.querySelector(appSelector);
  if (!app) return;
  const list = app.querySelector(listSelector);
  const empty = list ? null : app.querySelector('[data-hpc][class^="container__"]:has(h3[class^="heading__"])');
  if (list || empty) return {
    app, list, empty,
    pagination: app.querySelector('nav[aria-label="Pagination"]:not([data-ghe-search-list])')
  };
}

function languageGroup(app) {
  return [...app.querySelectorAll(actionGroup)].find(group => group.querySelector("h3")?.textContent.trim() === "Languages");
}

export function addLanguageFacets(app, groups, original) {
  const current = languageGroup(app);
  const incoming = groups.filter(Boolean);
  if (!incoming.length) return [];
  const created = !current;
  const group = current || copyCard(incoming[0], original.href);
  const list = group.querySelector("ul");
  if (!list) return [];
  if (created) list.replaceChildren();

  const added = [];
  const labels = new Set([...list.querySelectorAll("a " + actionLabel)].map(label => label.textContent));
  const more = list.querySelector('button')?.closest("li");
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

export const pageSize = 10;

export function pageUrl(base, page, query = base.searchParams.get("q")) {
  const url = new URL(base);
  url.hash = "";
  url.searchParams.set("q", query);
  url.searchParams.delete("page");
  url.searchParams.delete("p");
  if (page > 1) url.searchParams.set("p", String(page));
  url.searchParams.sort();
  return url;
}

export function readSearchPayload(app, url) {
  const initialPath = app.getAttribute("initial-path");
  if (!initialPath) return;
  const script = app.querySelector('script[type="application/json"][data-target="react-app.embeddedData"]');
  if (!script) return;
  try {
    const initialUrl = new URL(initialPath, url);
    const data = JSON.parse(script.textContent).payload?.blackbirdSearchRoute;
    // GitHub can add type=repositories after hydrating an untyped URL.
    if (!initialUrl.searchParams.has("type") && url.searchParams.get("type") === "repositories" &&
        data?.type === "repositories") initialUrl.searchParams.set("type", "repositories");
    initialUrl.searchParams.sort();
    if (initialUrl.href !== url.href) return;
    return data;
  } catch {
    return;
  }
}

export function readResultPage(area, url) {
  if (!area) return;
  const { app, list, pagination } = area;
  const data = readSearchPayload(app, url);
  if (data?.type !== "repositories" || data.errors?.length || !Array.isArray(data.results) ||
      data.page !== Number(url.searchParams.get("p") || 1) || data.page_count < 0 ||
      data.result_count < data.results.length || (data.result_count > 0 && data.page <= data.page_count && !data.results.length) ||
      data.results.length > pageSize || !Number.isSafeInteger(data.page) ||
      !Number.isSafeInteger(data.page_count) || !Number.isSafeInteger(data.result_count)) return;
  const cards = new Map(repositoryRows(list).map(({ key, row }) => [key, row]));
  const rows = [];
  for (const [index, item] of data.results.entries()) {
    const repository = item.repo?.repository;
    const key = repositoryKey("/" + repository?.owner_login + "/" + repository?.name);
    const row = cards.get(key);
    if (!row || !item.id) return;
    rows.push({ id: String(item.id), key, row: row.cloneNode(true), item, rank: (data.page - 1) * pageSize + index });
  }
  return { rows, total: data.result_count, pages: data.page_count, listClass: list?.className,
    pagination: pagination?.cloneNode(true), languageGroup: languageGroup(app)?.cloneNode(true) };
}

export function searchOrder(url) {
  const query = url.searchParams.get("q");
  const tokens = query.match(/(?:[^\s"]|"(?:\\.|[^"\\])*")+/gu) || [];
  const qualifier = tokens.find(token => /^sort:/i.test(token));
  const [, sort, direction] = /^sort:([\w-]+?)(?:-(asc|desc))?$/i.exec(qualifier || "") || [];
  const field = (qualifier ? sort || "unsupported" : url.searchParams.get("s"))?.toLowerCase() || "best-match";
  return { field, ascending: (qualifier ? direction : url.searchParams.get("o"))?.toLowerCase() === "asc" };
}

export function paginationFor(original, page, pages, source) {
  if (pages < 2) return;
  const nav = document.createElement("nav");
  nav.className = source?.className || "prc-Pagination-PaginationContainer-HEhGo";
  nav.dataset.component = "Pagination";
  const ui = globalThis.GHELabels;
  nav.lang = ui.lang;
  nav.setAttribute("aria-label", ui.pagination);
  nav.setAttribute("data-ghe-search-list", "");
  const steps = document.createElement("div");
  steps.className = source?.firstElementChild?.className || "prc-Pagination-TablePaginationSteps-cAXs3";
  const linkClass = source?.querySelector('[data-component="Pagination.Page"]')?.className ||
    "prc-Pagination-Page-Etgqf";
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

  addLink(page - 1, ui.previous, "PreviousPage", ui.previous);
  let last = 0;
  for (const value of [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])]
    .filter(value => value >= 1 && value <= pages).sort((a, b) => a - b)) {
    if (value > last + 1) {
      const ellipsis = document.createElement("span");
      ellipsis.className = linkClass;
      ellipsis.dataset.component = "Pagination.Page";
      ellipsis.textContent = "…";
      ellipsis.setAttribute("role", "presentation");
      steps.append(ellipsis);
    }
    addLink(value, ui.page.replace("$1", value), "Page", String(value));
    last = value;
  }
  addLink(page + 1, ui.next, "NextPage", ui.next);
  return nav;
}

// Copy GitHub's card structure without attaching scripts or remote behavior.
// Public Star links, repository links, highlights and metadata use GitHub's markup.
export function copyCard(source, original) {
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
