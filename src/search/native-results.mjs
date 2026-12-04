const listSelector = '[data-testid="results-list"]:not([data-ghe-search-list])';
const appSelector = 'main > react-app[app-name="blackbird-search"]';
const titleSelector = 'h3 .search-title a[href]';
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
  if (list || empty) return { app, list, empty };
}

export function nextPage(app, href) {
  const next = urlFor(app.querySelector('a[aria-label="Next Page"][href]:not([aria-disabled="true"])')?.getAttribute("href"));
  const current = new URL(href);
  const page = Number(next?.searchParams.get("p"));
  if (!Number.isSafeInteger(page) || page <= Number(current.searchParams.get("p") || "1")) return;
  current.searchParams.delete("p");
  next.searchParams.delete("p");
  next.searchParams.sort();
  current.searchParams.sort();
  if (next.href === current.href) return page;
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
