import { buildSearchQueries } from "./query.mjs";
import { createBrowserTranslator } from "./browser-translator.mjs";
import { createLocalTranslator } from "./libretranslate.mjs";
import { mergeRepositoryResults, nativeRepositoryResults } from "./repositories.mjs";

const { enabledKey, languages, repositoryQuery } = globalThis.gheSearchScope;
const labels = { en: "English", "zh-Hans": "简体中文" };
const toggle = document.createElement("button");
toggle.id = "ghe-cross-language-toggle";
toggle.className = "ghe-button";
toggle.type = "button";
toggle.textContent = "文/A";
toggle.setAttribute("aria-label", "Cross-language repository search preview");

let enabled = false;
let changing = false;
let current;
let frame;

async function send(operation, args = {}) {
  const reply = await chrome.runtime.sendMessage({ type: "ghe-repository-search", operation, ...args });
  if (!reply || reply.error) throw new Error(reply?.error || "The search preview is unavailable.");
  return reply.data;
}

const browser = createBrowserTranslator();
const local = createLocalTranslator({
  async fetchImpl(url, { body, signal }) {
    signal.throwIfAborted();
    const data = await send(url.pathname.slice(1), { body: body && JSON.parse(body) });
    signal.throwIfAborted();
    return Response.json(data);
  }
});

function updateToggle() {
  toggle.setAttribute("aria-pressed", String(enabled));
  toggle.title = `Cross-language search preview · ${enabled ? "On" : "Off"}`;
}

toggle.addEventListener("click", async event => {
  event.stopPropagation();
  if (changing) return;
  changing = true;
  try {
    if (!enabled && !(await browser.supports(languages)) && !(await send("permission"))) {
      await send("settings");
      return;
    }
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

function placeToggle() {
  updateToggle();
  const anchors = 'input[aria-label="Search or jump to"], query-builder input[role="combobox"], ' +
    'header button[aria-haspopup="dialog"][aria-label$=", type / to search"], button[data-target="qbsearch-input.inputButton"]';
  const visible = [...document.querySelectorAll(anchors)].filter(element => element.getClientRects().length);
  const input = visible.find(element => element.tagName === "INPUT");
  const header = window.innerWidth >= 800 ? visible.find(element => element.tagName === "BUTTON") : undefined;
  const anchor = input || header?.parentElement;
  if (!anchor) toggle.remove();
  else if (anchor.nextElementSibling !== toggle) anchor.after(toggle);
}

function makePreview(query, resultsHost) {
  const section = document.createElement("section");
  section.id = "ghe-search-preview";
  section.setAttribute("aria-labelledby", "ghe-search-preview-title");
  const title = document.createElement("h2");
  title.id = "ghe-search-preview-title";
  title.textContent = "Cross-language repository preview";
  const notice = document.createElement("p");
  notice.setAttribute("role", "status");
  notice.textContent = "Checking on-device translation…";
  section.append(title, notice);
  resultsHost.before(section);
  return { query, section, notice };
}

function stillCurrent(preview) {
  return enabled && current === preview && repositoryQuery(location.href) === preview.query;
}

function readNativeResults() {
  const app = document.querySelector('main > react-app[app-name="blackbird-search"]');
  const data = app?.querySelector(':scope > script[data-target="react-app.embeddedData"]');
  if (!data) return;
  let payload;
  try {
    payload = JSON.parse(data.textContent)?.payload;
  } catch {
    return;
  }
  const results = nativeRepositoryResults(payload, location.href);
  if (!results) return;

  const descriptions = new Map([...app.querySelectorAll('[data-testid="results-list"] h3 .search-title a[href]')]
    .map(link => [link.getAttribute("href"), link.closest("h3").nextElementSibling?.querySelector(".search-match")?.textContent]));
  for (const item of results.items) item.description = descriptions.get(`/${item.full_name}`);
  return results;
}

function showResults(preview, runs) {
  const supplemental = runs.slice(1);
  const hasAdditional = supplemental.some(run => run.items.length);
  if (!hasAdditional) {
    preview.notice.textContent = "No public repositories matched the translated search.";
    return;
  }

  const repositories = mergeRepositoryResults(runs);
  const list = document.createElement("ol");
  const trailing = document.createElement("ol");
  const visibleCount = 4;
  trailing.start = visibleCount + 1;
  for (const [index, { item, matches }] of repositories.entries()) {
    const row = document.createElement("li");
    const link = document.createElement("a");
    link.href = new URL(`/${item.full_name}`, location.origin).href;
    link.textContent = item.full_name;
    const sources = document.createElement("span");
    sources.className = "ghe-search-sources";
    sources.textContent = matches.map(({ language }) => labels[language]).join(" · ");
    row.append(link, sources);
    if (item.description) {
      const description = document.createElement("p");
      description.textContent = item.description;
      row.append(description);
    }
    (index < visibleCount ? list : trailing).append(row);
  }
  preview.section.append(list);
  if (trailing.childElementCount) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `Show ${trailing.childElementCount} more matches`;
    details.append(summary, trailing);
    preview.section.append(details);
  }
  preview.notice.textContent = `${repositories.length} public repository matches across the original and translated searches.` +
    (runs.some(run => run.incomplete) ? " GitHub returned partial results." : "");
}

async function loadPreview(preview) {
  try {
    let translationError;
    const plans = await buildSearchQueries(preview.query, {
      languages,
      async translateBatch(request) {
        try {
          if (!stillCurrent(preview)) return;
          const browserReady = await browser.supports(languages);
          if (!stillCurrent(preview)) return;
          if (browserReady) {
            const translated = await browser.translateBatch(request).catch(() => undefined);
            if (translated?.translations.size) return translated;
            if (!stillCurrent(preview) || !(await send("permission"))) return;
          }
          if (!(await local.supports(languages))) throw new Error("The local translator needs both English–Chinese directions.");
          if (stillCurrent(preview)) return await local.translateBatch(request);
        } catch (error) {
          translationError = error;
        }
      }
    });
    if (!stillCurrent(preview)) return;
    if (translationError) throw translationError;
    if (plans.length < 2) {
      preview.notice.textContent = "No usable English or Simplified Chinese search was generated. GitHub’s results are below.";
      return;
    }

    preview.notice.textContent = "Finding public repositories in English and Simplified Chinese…";
    const native = readNativeResults();
    const runs = [];
    for (const { language, query } of plans) {
      if (!stillCurrent(preview)) return;
      const cached = runs.length === 0 ? native : undefined;
      runs.push({ language, ...(cached ?? await send("repositories", { query })) });
    }
    if (stillCurrent(preview)) showResults(preview, runs);
  } catch (error) {
    if (stillCurrent(preview)) preview.notice.textContent = `${error.message} GitHub’s results are below.`;
  }
}

function sync() {
  placeToggle();
  const query = enabled && repositoryQuery(location.href);
  const resultsHost = query && document.querySelector('main > react-app, main [data-testid="results-list"]');
  if (!resultsHost) {
    current?.section.remove();
    current = undefined;
    return;
  }
  if (current?.query === query) {
    if (current.section.nextElementSibling !== resultsHost) resultsHost.before(current.section);
    return;
  }
  current?.section.remove();
  current = makePreview(query, resultsHost);
  void loadPreview(current);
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
for (const event of ["turbo:load", "turbo:render", "turbo:frame-load", "pjax:end"]) {
  document.addEventListener(event, scheduleSync);
}
window.addEventListener("popstate", scheduleSync);
window.addEventListener("resize", scheduleSync);
sync();
