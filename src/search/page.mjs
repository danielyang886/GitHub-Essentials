import { copyCard, nextPage, repositoryRows, resultArea } from "./native-results.mjs";

const { enabledKey, repositoryQuery } = globalThis.gheSearchScope;
const toggle = document.createElement("button");
toggle.id = "ghe-cross-language-toggle";
toggle.className = "ghe-button";
toggle.type = "button";
toggle.textContent = "文/A";
toggle.setAttribute("aria-label", "Cross-language repository search");

let enabled = false;
let changing = false;
let active;
let session;
let frame;
let retryAt = 0;

function placeToggle() {
  toggle.setAttribute("aria-pressed", String(enabled));
  toggle.title = "Cross-language search · " + (enabled ? "On" : "Off");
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
  if (changing) return;
  changing = true;
  try {
    const value = !enabled;
    await chrome.storage.local.set({ [enabledKey]: value });
    enabled = value;
    sync();
  } catch (error) {
    toggle.title = error.message;
  } finally {
    changing = false;
  }
});

function restore() {
  if (!active) return;
  active.abort.abort();
  active.more?.disconnect();
  for (const row of active.added) row.remove();
  active.createdList?.remove();
  active.area.empty?.removeAttribute("data-ghe-search-replaced");
  const nativeList = active.area.list;
  if (nativeList?.getAttribute("translate") === "no") {
    if (active.previousTranslate === null) nativeList.removeAttribute("translate");
    else nativeList.setAttribute("translate", active.previousTranslate);
  }
  active = undefined;
}

function isCurrent(state) {
  return enabled && active === state && location.href === state.original.href && state.slot.isConnected;
}

async function getPage(url, abort) {
  const response = await fetch(url, {
    credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    headers: { Accept: "text/html" },
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)])
  });
  if (response.status === 403 || response.status === 429) {
    const header = response.headers.get("retry-after");
    const retry = header === null ? 0 : Number.isFinite(Number(header)) ?
      Date.now() + Number(header) * 1000 : Date.parse(header);
    retryAt = Math.max(Date.now() + 60000, retry || 0);
  }
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return;
  const template = document.createElement("template");
  template.innerHTML = await response.text();
  const area = resultArea(template.content);
  const initialPath = area?.app.getAttribute("initial-path");
  if (initialPath && new URL(initialPath, url).href === url.href) return area;
}

async function addPage(state, page) {
  if (!isCurrent(state) || Date.now() < retryAt) return;
  const url = new URL(state.original);
  url.searchParams.set("q", state.variant);
  if (page > 1) url.searchParams.set("p", String(page));
  else if (url.searchParams.has("p")) url.searchParams.set("p", "1");
  url.searchParams.delete("page");
  const donor = await getPage(url, state.abort);
  if (!donor?.list || !isCurrent(state)) return;

  const fragment = document.createDocumentFragment();
  let last;
  for (const { key, row } of repositoryRows(donor.list)) {
    if (state.nativeSeen.has(key)) continue;
    const seenOn = state.supplementalSeen.get(key);
    if (seenOn !== undefined && seenOn !== state.page) continue;
    if (state.inserted.has(key)) continue;
    const card = copyCard(row, state.original.href);
    if (!card) continue;
    card.setAttribute("data-ghe-search-row", "");
    card.setAttribute("translate", "no");
    state.inserted.add(key);
    state.supplementalSeen.set(key, state.page);
    state.added.push(card);
    fragment.append(card);
    last = card;
  }
  if (!last) return;
  if (!state.area.list && !state.createdList) {
    const list = document.createElement("div");
    list.className = donor.list.className;
    list.setAttribute("data-testid", "results-list");
    list.setAttribute("data-ghe-search-list", "");
    list.setAttribute("translate", "no");
    state.area.empty.before(list);
    state.area.empty.setAttribute("data-ghe-search-replaced", "");
    state.createdList = list;
  }
  (state.area.list || state.createdList).append(fragment);

  const next = nextPage(donor.app, url);
  if (next && !nextPage(state.area.app, state.original)) {
    state.more = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      state.more.disconnect();
      void addPage(state, next).catch(() => {});
    });
    state.more.observe(last);
  }
}

async function supplement(state, query) {
  const result = await chrome.runtime.sendMessage({ type: "ghe-repository-search", href: state.original.href });
  if (result?.query !== query || !result.variant || !isCurrent(state)) return;
  state.variant = result.variant;
  await addPage(state, state.page);
}

function sync() {
  placeToggle();
  const original = new URL(location.href);
  const query = enabled && repositoryQuery(original);
  const area = query && resultArea(document);
  if (!area) {
    restore();
    if (!enabled) session = undefined;
    return;
  }

  const { list, empty } = area;
  const slot = list || empty;
  const rows = repositoryRows(list);
  const row = rows[0]?.row;
  if (active?.original.href === original.href && active.slot === slot && active.row === row) return;
  restore();
  if (!slot?.isConnected) return;
  const page = Number(original.searchParams.get("p") || original.searchParams.get("page") || "1");
  const base = new URL(original);
  base.searchParams.delete("p");
  base.searchParams.delete("page");
  base.searchParams.sort();
  if (session?.key !== base.href) {
    session = { key: base.href, nativeSeen: new Set(), supplementalSeen: new Map() };
  }
  for (const { key } of rows) session.nativeSeen.add(key);
  active = {
    ...session, area, slot, row, original, page, abort: new AbortController(), added: [], inserted: new Set(),
    previousTranslate: list?.getAttribute("translate")
  };
  list?.setAttribute("translate", "no");
  void supplement(active, query).catch(() => {});
}

function scheduleSync() {
  if (frame !== undefined) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    sync();
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !(enabledKey in changes)) return;
  enabled = changes[enabledKey].newValue === true;
  scheduleSync();
});
enabled = (await chrome.storage.local.get(enabledKey))[enabledKey] === true;
new MutationObserver(scheduleSync).observe(document.body, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["open", "aria-expanded"]
});
document.addEventListener("turbo:before-cache", restore);
for (const event of ["turbo:load", "turbo:render", "turbo:frame-load", "pjax:end"]) {
  document.addEventListener(event, scheduleSync);
}
window.addEventListener("popstate", scheduleSync);
window.navigation?.addEventListener("currententrychange", scheduleSync);
window.addEventListener("resize", scheduleSync);
sync();
