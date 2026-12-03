import assert from "node:assert/strict";
import { buildSearchQueries } from "../src/search/query.mjs";
import { mergeRepositoryResults, nativeRepositoryResults } from "../src/search/repositories.mjs";
import { createAzureTranslator } from "./azure-translator.mjs";
import { createBrowserTranslator } from "../src/search/browser-translator.mjs";
import { createLocalTranslator } from "../src/search/libretranslate.mjs";
import "../src/search/scope.js";

const args = new Set(process.argv.slice(2));
const providerFlags = ["--azure", "--mymemory", "--local"].filter(flag => args.has(flag));
const provider = providerFlags[0]?.slice(2);
const bilingualLocal = provider === "local" && args.has("--bilingual");
assert.ok(providerFlags.length <= 1 && [...args].every(arg =>
  arg === "--live" || arg === providerFlags[0] || (arg === "--bilingual" && bilingualLocal)),
  "Usage: node scripts/check-cross-language-query.mjs [--live] [--azure | --mymemory | --local [--bilingual]]");

const languages = ["en", "zh", "es"];
const repositorySearch = new URL("https://github.com/search");
const queryWithFilters = 'task queue language:Rust stars:>=5 "exact phrase"';
repositorySearch.searchParams.set("q", queryWithFilters);
repositorySearch.searchParams.set("type", "repositories");
const { repositoryQuery } = globalThis.gheSearchScope;
assert.equal(repositoryQuery(repositorySearch), queryWithFilters);
for (const [key, value] of [["type", "issues"], ["page", "2"], ["s", "stars"], ["q", "task queue is:private"],
  ["q", "task queue visibility:internal"], ["q", "task queue sort:stars"], ["q", "a".repeat(257)]]) {
  const outside = new URL(repositorySearch);
  outside.searchParams.set(key, value);
  assert.equal(repositoryQuery(outside), null);
}
assert.equal(repositoryQuery("https://example.com/search?q=hello&type=repositories"), null);

for (const source of languages) {
  const translated = { en: "database", zh: "数据库", es: "base de datos" };
  const input = `  ${translated[source]}  language:Rust -label:"needs review" HTTP 404 `;
  const called = [];
  const result = await buildSearchQueries(input, {
    source, languages,
    translate(text, from, to) {
      assert.equal(text, translated[source]);
      assert.equal(from, source);
      called.push(to);
      return translated[to] + "。";
    }
  });
  const targets = languages.filter(language => language !== source);
  assert.deepEqual(called, targets);
  assert.deepEqual(result, [
    { language: source, query: input },
    ...targets.map(language => ({ language, query: input.replace(translated[source], translated[language]) }))
  ]);
}

const fromEnglish = { source: "en", languages: ["en", "zh"], translate: () => "数据库" };
const input = 'database OR cache -fork:false "exact phrase" src/index.js RequestTimeout';
assert.deepEqual((await buildSearchQueries(input, fromEnglish)).map(item => item.query), [
  input, '数据库 OR 数据库 -fork:false "exact phrase" src/index.js RequestTimeout'
]);

for (const query of ['topic:database "README.md"', 'database "unclosed', 'database /a b/',
  'database (open OR closed)', 'database `code term`', '"RequestTimeout"', '"HTTP 404"',
  '-"task queue"', '"task queue" "job scheduling"', '"task queue" OR HTTP 404',
  '"task queue" postgresql.conf', 'topic:"task queue"', '"foo任务队列"', String.raw`"task \"queue\""`,
  'https://example.com "task queue"', String.raw`C:\repos "task queue"`, 'literal:prefix "task queue"',
  'node-fetch in:name', '"node-fetch" in:name', 'node-fetch async-queue', 'owner/node-fetch']) {
  let calls = 0;
  assert.deepEqual(await buildSearchQueries(query, {
    ...fromEnglish,
    translate() { calls++; return "数据库"; }
  }), [{ language: "en", query }]);
  assert.equal(calls, 0);
}

const exactTerms = { en: "task queue", zh: "任务队列", es: "cola de tareas" };
const exactQuery = word => `  in:description "${word}" stars:>=5 -topic:"private projects"  `;
for (const source of languages) {
  const results = await buildSearchQueries(exactQuery(exactTerms[source]), {
    source, languages,
    translateBatch({ texts, targets }) {
      assert.deepEqual(texts, [exactTerms[source]]);
      return { translations: new Map(targets.map(target => [target, [exactTerms[target]]])) };
    }
  });
  assert.deepEqual(results, [source, ...languages.filter(language => language !== source)]
    .map(language => ({ language, query: exactQuery(exactTerms[language]) })));
}

const exactInput = exactQuery(exactTerms.en);
assert.deepEqual(await buildSearchQueries(exactInput, { ...fromEnglish, translate: () => '队列" org:other' }),
  [{ language: "en", query: exactInput }]);

assert.deepEqual(await buildSearchQueries('"タスクキュー"', {
  source: "ja", languages: ["ja", "en"], translate: () => "task queue"
}), [{ language: "ja", query: '"タスクキュー"' }, { language: "en", query: '"task queue"' }]);

for (const phrase of ["event-driven architecture", "event‑driven architecture"]) {
  for (const wrap of [text => text, text => `"${text}"`]) {
    const original = `in:description ${wrap(phrase)} stars:>=5`;
    const plans = await buildSearchQueries(original, {
      ...fromEnglish,
      translate(text) {
        assert.equal(text, phrase);
        return "事件驱动架构";
      }
    });
    assert.deepEqual(plans, [{ language: "en", query: original },
      { language: "zh", query: `in:description ${wrap("事件驱动架构")} stars:>=5` }]);
  }
}

const excludedCompound = "-event-driven architecture repo:example/demo-app";
assert.deepEqual(await buildSearchQueries(excludedCompound, {
  ...fromEnglish,
  translate(text) {
    assert.equal(text, "architecture");
    return "架构";
  }
}), [{ language: "en", query: excludedCompound },
  { language: "zh", query: "-event-driven 架构 repo:example/demo-app" }]);

for (const output of ["database", "Database", "org:other", "database OR cache", '"database"', "«OR»", "", undefined]) {
  assert.deepEqual(await buildSearchQueries("database", { ...fromEnglish, translate: () => output }), [
    { language: "en", query: "database" }
  ]);
}

const snapshotQuery = "filesystem snapshots without root privileges in:description stars:>=5";
assert.deepEqual(await buildSearchQueries(snapshotQuery, {
  source: "en", languages: ["en", "es"],
  translate: () => "Instantáneas del sistema de archivos sin privilegios de «root»"
}), [
  { language: "en", query: snapshotQuery },
  { language: "es", query: "Instantáneas del sistema de archivos sin privilegios de root in:description stars:>=5" }
]);

const result = await buildSearchQueries("database", {
  source: "en", languages: ["en", "zh", "es", "es"],
  translate(_text, _from, to) {
    if (to === "zh") throw new Error("Unavailable language pack");
    return "base de datos";
  }
});
assert.deepEqual(result, [
  { language: "en", query: "database" }, { language: "es", query: "base de datos" }
]);

const trialLanguages = ["en", "zh-Hans", "es"];
const sampleQuery = '  incremental backup -label:"private staging" repair queue HTTP 404  ';
const batchResponse = [
  { detectedLanguage: { language: "en", score: 0.99 }, translations: [
    { to: "es", text: "copia de seguridad incremental" }, { to: "zh-Hans", text: "增量备份" }
  ] },
  { detectedLanguage: { language: "en", score: 0.96 }, translations: [
    { to: "zh-Hans", text: "修复队列。" }, { to: "es", text: "cola de reparación" }
  ] }
];
const expectedBatch = [
  { language: "en", query: sampleQuery },
  { language: "zh-Hans", query: '  增量备份 -label:"private staging" 修复队列 HTTP 404  ' },
  { language: "es", query: '  copia de seguridad incremental -label:"private staging" cola de reparación HTTP 404  ' }
];
let batchRequests = 0;
const mockAzure = fetchImpl => createAzureTranslator({ key: "unit-test", region: "test-region", fetchImpl });
const plannedBatch = await buildSearchQueries(sampleQuery, {
  languages: trialLanguages,
  translateBatch: mockAzure((url, request) => {
    batchRequests++;
    assert.equal(url.origin, "https://api.cognitive.microsofttranslator.com");
    assert.deepEqual(url.searchParams.getAll("to"), trialLanguages);
    assert.equal(url.searchParams.has("from"), false);
    assert.equal(url.href.includes("incremental"), false);
    assert.equal(request.method, "POST");
    assert.equal(request.credentials, "omit");
    assert.equal(request.redirect, "error");
    assert.equal(request.referrerPolicy, "no-referrer");
    assert.equal(request.headers["Ocp-Apim-Subscription-Region"], "test-region");
    assert.deepEqual(JSON.parse(request.body), [{ Text: "incremental backup" }, { Text: "repair queue" }]);
    return Response.json(batchResponse);
  })
});
assert.equal(batchRequests, 1);
assert.deepEqual(plannedBatch, expectedBatch);

for (const [label, getResponse] of Object.entries({
  unauthorized: () => new Response(null, { status: 401 }),
  throttled: () => new Response(null, { status: 429 }),
  timeout: () => { throw new DOMException("Timed out", "TimeoutError"); },
  malformed: () => Response.json({ translations: [] }),
  uncertainLanguage: () => Response.json([batchResponse[0], {
    ...batchResponse[1], detectedLanguage: { language: "en", score: 0.35 }
  }]),
  mixedLanguage: () => Response.json([batchResponse[0], {
    ...batchResponse[1], detectedLanguage: { language: "es", score: 0.96 }
  }])
})) {
  assert.deepEqual(await buildSearchQueries(sampleQuery, {
    languages: trialLanguages, translateBatch: mockAzure(getResponse)
  }), [{ language: undefined, query: sampleQuery }], label);
}

const protectedQuery = 'repo:octocat/Hello-World "exact phrase" HTTP 404';
let protectedRequests = 0;
assert.deepEqual(await buildSearchQueries(protectedQuery, {
  languages: trialLanguages, translateBatch() { protectedRequests++; }
}), [{ language: undefined, query: protectedQuery }]);
assert.equal(protectedRequests, 0);

const sampleTexts = { en: "task queue", "zh-Hans": "任务队列", es: "cola de tareas" };
for (const source of trialLanguages) {
  const targets = trialLanguages.filter(target => target !== source);
  const plans = await buildSearchQueries(sampleTexts[source], {
    source, languages: trialLanguages,
    translateBatch: mockAzure(url => {
      assert.equal(url.searchParams.get("from"), source);
      assert.deepEqual(url.searchParams.getAll("to"), targets);
      return Response.json([{ translations: targets.map(to => ({ to, text: sampleTexts[to] })) }]);
    })
  });
  assert.deepEqual(plans, [source, ...targets].map(language => ({ language, query: sampleTexts[language] })));
}

for (const text of [undefined, "org:other", "cache OR backup"]) {
  const translations = [{ to: "es", text: "cola de reparación" }, { to: "zh-Hans", text }];
  assert.deepEqual(await buildSearchQueries(sampleQuery, {
    languages: trialLanguages,
    translateBatch: mockAzure(() => Response.json([batchResponse[0], { ...batchResponse[1], translations }]))
  }), [expectedBatch[0], expectedBatch[2]]);
}

for (const endpoint of ["https://127.0.0.1:5000", "http://example.com", "http://127.0.0.1@host.test",
  "http://127.0.0.1:5000/proxy", "http://127.0.0.1:5000/?q=test"]) {
  assert.throws(() => createLocalTranslator({ endpoint }), /local LibreTranslate address/);
}

for (const source of trialLanguages) {
  const sent = [];
  const local = createLocalTranslator({ fetchImpl(url, options) {
    assert.equal(url.origin, "http://127.0.0.1:5000");
    assert.equal(url.search, "");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    if (url.pathname === "/languages") {
      return Response.json(trialLanguages.map(code => ({ code, targets: trialLanguages })));
    }
    const body = JSON.parse(options.body);
    sent.push(body);
    assert.equal(options.method, "POST");
    if (url.pathname === "/detect") return Response.json([{ language: source, confidence: 90 }]);
    assert.equal(url.pathname, "/translate");
    return Response.json({ translatedText: [sampleTexts[body.target]] });
  } });
  assert.equal(await local.supports(trialLanguages), true);
  assert.equal(await local.supports([...trialLanguages, "ja"]), false);
  const tasks = trialLanguages.filter(target => target !== source);
  const query = `${sampleTexts[source]} language:Rust -label:"private staging"`;
  const plans = await buildSearchQueries(query, { languages: trialLanguages, translateBatch: local.translateBatch });
  assert.deepEqual(plans, [source, ...tasks].map(language => ({ language,
    query: `${sampleTexts[language]} language:Rust -label:"private staging"` })));
  assert.deepEqual(sent, [{ q: sampleTexts[source] }, ...tasks.map(target =>
    ({ q: [sampleTexts[source]], source, target, format: "text" }))]);
}

const localFallbackPaths = [];
const localFallback = createLocalTranslator({ fetchImpl(url) {
  localFallbackPaths.push(url.pathname);
  return Response.json([{ language: "en", confidence: 62 }]);
} });
assert.deepEqual(await buildSearchQueries(sampleQuery, { languages: trialLanguages,
  translateBatch: localFallback.translateBatch }), [{ language: undefined, query: sampleQuery }]);
assert.deepEqual(localFallbackPaths, ["/detect"]);

const localPartial = createLocalTranslator({ fetchImpl(_url, { body }) {
  const { target } = JSON.parse(body);
  return target === "zh-Hans" ? new Response(null, { status: 503 }) :
    Response.json({ translatedText: [sampleTexts.es] });
} });
assert.deepEqual(await buildSearchQueries(sampleTexts.en, { source: "en", languages: trialLanguages,
  translateBatch: localPartial.translateBatch }), [
  { language: "en", query: sampleTexts.en }, { language: "es", query: sampleTexts.es }
]);

const browserLanguages = ["en", "zh-Hans"];
const browserCalls = [];
let detectorStatus = "downloadable";
let pairStatus = "available";
let detectedLanguage = "en";
let confidence = 0.99;
const browser = createBrowserTranslator({
  detector: {
    availability: async () => detectorStatus,
    async create() {
      assert.equal(detectorStatus, "available");
      return {
        async detect(text) {
          browserCalls.push(text);
          return [{ detectedLanguage, confidence }];
        },
        destroy() { browserCalls.push("detector closed"); }
      };
    }
  },
  translator: {
    availability: async ({ targetLanguage }) => targetLanguage === "zh-Hans" ? pairStatus : "available",
    async create({ sourceLanguage, targetLanguage }) {
      assert.equal(pairStatus, "available");
      assert.notEqual(sourceLanguage, targetLanguage);
      return {
        async translate(text) { browserCalls.push(text); return sampleTexts[targetLanguage]; },
        destroy() { browserCalls.push("translator closed"); }
      };
    }
  }
});
const browserRequest = { texts: [sampleTexts.en], targets: browserLanguages };
assert.equal(await browser.supports(browserLanguages), false);
assert.equal(await browser.translateBatch(browserRequest), undefined);
detectorStatus = "available";
pairStatus = "downloadable";
assert.equal(await browser.supports(browserLanguages), false);
assert.equal((await browser.translateBatch({ ...browserRequest, source: "en" })).translations.size, 0);
pairStatus = "available";
assert.equal(await browser.supports(browserLanguages), true);
for (const source of browserLanguages) {
  detectedLanguage = source;
  const target = browserLanguages.find(language => language !== source);
  const text = sampleTexts[source];
  const plans = await buildSearchQueries(`${text} in:description`, { languages: browserLanguages,
    translateBatch: browser.translateBatch });
  assert.deepEqual(plans, [{ language: source, query: `${text} in:description` },
    { language: target, query: `${sampleTexts[target]} in:description` }]);
  assert.deepEqual(browserCalls.splice(0), [text, "detector closed", text, "translator closed"]);
}
for (const [language, score] of [["en", 0.5], ["ja", 0.95]]) {
  detectedLanguage = language;
  confidence = score;
  assert.equal(await browser.translateBatch(browserRequest), undefined);
  assert.deepEqual(browserCalls.splice(0), [sampleTexts.en, "detector closed"]);
}

const ranked = mergeRepositoryResults([
  { language: "en", items: [{ id: 1 }, { id: 3 }, { id: 1 }, { full_name: "missing/id" }] },
  { language: "zh-Hans", items: [{ id: 2 }, { id: 3 }] },
  { language: "es", items: [] }
]);
assert.deepEqual(ranked.map(result => result.item.id), [3, 1, 2]);
assert.deepEqual(ranked[0].matches, [{ language: "en", rank: 2 }, { language: "zh-Hans", rank: 2 }]);
assert.deepEqual(ranked[1].matches, [{ language: "en", rank: 1 }]);

const nativeRoute = {
  logged_in: false, type: "repositories", page: 1, result_count: 1, errors: [],
  sign_in_path: `/login?${new URLSearchParams({ return_to: repositorySearch.href })}`,
  results: [{ public: true, repo: { repository: { id: 4, owner_login: "example", name: "queue" } } }]
};
const nativeResults = route => nativeRepositoryResults({ blackbirdSearchRoute: route }, repositorySearch);
assert.deepEqual(nativeResults(nativeRoute), { incomplete: false, items: [{ id: 4, full_name: "example/queue" }] });
assert.deepEqual(nativeResults({ ...nativeRoute, results: [], result_count: 0, warn_limited_results: true }),
  { incomplete: true, items: [] });
for (const changes of [{ logged_in: true }, { logged_in: undefined }, { page: 2 }, { type: "issues" },
  { sign_in_path: "/login?return_to=%2Fsearch%3Fq%3Dstale%26type%3Drepositories" },
  { sign_in_path: "/login?return_to=https%3A%2F%2Fexample.com" }, { sign_in_path: "http://[" }, { results: [] },
  { results: [{ ...nativeRoute.results[0], public: false }] }, { results: [{}] }]) {
  assert.equal(nativeResults({ ...nativeRoute, ...changes }), undefined);
}

console.log("Verified query preservation, symmetric language planning, batching, fallback, and repository ranking.");

const repositoryResults = new Map();
async function searchRepositories(query) {
  if (repositoryResults.has(query)) return repositoryResults.get(query);
  const url = new URL("https://api.github.com/search/repositories");
  url.searchParams.set("q", query);
  url.searchParams.set("per_page", "10");
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`GitHub search returned HTTP ${response.status} for ${query}`);
  const data = await response.json();
  assert.ok(Array.isArray(data.items));
  const results = {
    query, total: data.total_count, incomplete: data.incomplete_results,
    items: data.items.map(({ id, full_name, description }) => ({ id, full_name, description }))
  };
  repositoryResults.set(query, results);
  return results;
}

async function compareRepositories([original, ...supplemental], references) {
  const native = await searchRepositories(original.query);
  const nativeIds = new Set(native.items.map(({ id }) => id));
  const lists = [{ language: original.language, items: native.items }];
  for (const { language, query } of supplemental) {
    const other = await searchRepositories(query);
    lists.push({ language, items: other.items });
    const added = other.items.filter(({ id }) => !nativeIds.has(id));
    const referenceQuery = references?.get(language);
    let reference;
    if (referenceQuery) {
      const known = await searchRepositories(referenceQuery);
      const translatedIds = new Set(other.items.map(({ id }) => id));
      const missed = known.items.filter(({ id }) => !translatedIds.has(id));
      reference = {
        query: referenceQuery, total: known.total, incomplete: known.incomplete,
        returned: known.items.length, sharedInTopTen: known.items.length - missed.length,
        examplesMissingFromTranslation: missed.slice(0, 3)
      };
    }
    console.log(JSON.stringify({
      source: original.language, target: language, original: original.query, supplemental: query,
      originalTotal: native.total, supplementalTotal: other.total,
      incomplete: native.incomplete || other.incomplete, addedInTopTen: added.length, added: added.slice(0, 3),
      reference
    }));
  }
  const merged = mergeRepositoryResults(lists);
  assert.deepEqual(new Set(merged.map(({ item }) => item.id)), new Set(lists.flatMap(({ items }) =>
    items.map(item => item.id))));
  console.log(JSON.stringify({ source: original.language, uniqueResults: merged.length,
    ranked: merged.slice(0, 5).map(({ item, matches }) => ({ repository: item.full_name, matches })) }));
}

async function queryMyMemory(text, source, target) {
  const code = language => language === "zh-Hans" ? "zh-CN" : language;
  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", text);
  url.searchParams.set("langpair", `${code(source)}|${code(target)}`);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000), credentials: "omit", redirect: "error", referrerPolicy: "no-referrer"
  });
  if (!response.ok) throw new Error(`MyMemory HTTP ${response.status}`);
  const data = await response.json();
  if (data.responseStatus !== 200 || typeof data.responseData?.translatedText !== "string") {
    throw new Error(`MyMemory returned no translation (${data.responseStatus}).`);
  }
  return data.responseData.translatedText;
}

if (provider) {
  // Only these public trial phrases are sent to the translator. Never pass user queries here.
  const samples = [
    sampleTexts,
    { en: "filesystem snapshots without root privileges", "zh-Hans": "无管理员权限的文件系统快照", es: "instantáneas del sistema de archivos sin privilegios de administrador" }
  ];
  const azure = provider === "azure"
    ? createAzureTranslator({ key: process.env.GHE_AZURE_TRANSLATOR_KEY, region: process.env.GHE_AZURE_TRANSLATOR_REGION })
    : undefined;
  const local = provider === "local" ? createLocalTranslator({ endpoint: process.env.GHE_LIBRETRANSLATE_URL }) : undefined;
  const checkedLanguages = bilingualLocal ? ["en", "zh-Hans"] : trialLanguages;
  const filters = " in:description stars:>=5";
  if (local && !(await local.supports(checkedLanguages))) {
    throw new Error(`Local LibreTranslate must support all directions between ${checkedLanguages.join(", ")}.`);
  }
  const translateBatch = azure ?? local?.translateBatch;
  const failures = [];
  for (const [index, sample] of samples.entries()) {
    const references = index === 0 && args.has("--live")
      ? new Map(checkedLanguages.map(language => [language, sample[language] + filters])) : undefined;
    for (const source of checkedLanguages) {
      const text = sample[source];
      const start = performance.now();
      let serviceError;
      const observeFailure = translate => async (...values) => {
        try {
          return await translate(...values);
        } catch (error) {
          serviceError = error;
          throw error;
        }
      };
      const translation = translateBatch
        ? { translateBatch: observeFailure(translateBatch) }
        : { source, translate: observeFailure(queryMyMemory) };
      const plans = await buildSearchQueries(text + filters, {
        languages: checkedLanguages, ...translation
      });
      console.log(JSON.stringify({ provider, source, ms: Math.round(performance.now() - start), plans }));
      if (serviceError || plans[0].language !== source || plans.length !== checkedLanguages.length) {
        failures.push({ text, expectedSource: source, available: plans.map(plan => plan.language),
          error: serviceError?.message });
      }
      if (references && plans.length > 1) await compareRepositories(plans, references);
    }
  }
  assert.deepEqual(failures, [], "Expected a correctly detected source and a distinct query for each language.");
}

if (args.has("--live") && !provider) {
  // Reference pairs measure GitHub retrieval with known translations independently of a provider.
  const samples = [
    { en: "database backup", zh: "数据库备份" },
    { en: "chinese word segmentation", zh: "中文分词" },
    { en: "rate limiter", zh: "限流器" },
    { en: "static site generator", zh: "静态网站生成器" }
  ];
  const filters = " in:description stars:>=5";
  const trialLanguages = ["en", "zh"];

  for (const sample of samples) {
    for (const source of trialLanguages) {
      const original = sample[source] + filters;
      const plans = await buildSearchQueries(original, {
        source, languages: trialLanguages,
        translate(text, from, to) {
          assert.equal(text, sample[from]);
          return sample[to];
        }
      });
      assert.deepEqual(plans, [source, trialLanguages.find(language => language !== source)]
        .map(language => ({ language, query: sample[language] + filters })));

      await compareRepositories(plans);
    }
  }
}
