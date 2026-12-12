import assert from "node:assert/strict";
import { buildSearchQueries, groupRepositoryQueries, repositoryQueryFallback } from "../src/search/query.mjs";
import { repositoryKey, searchOrder } from "../src/search/native-results.mjs";
import { createMerge, mergedPage, repositoryOrder } from "../src/search/merge.mjs";
import { createAzureTranslator } from "./azure-translator.mjs";
import { querySource } from "../src/search/translation/detect.mjs";
import { packs } from "../src/search/translation/packs.mjs";
import { languages as productLanguages, technicalTerms } from "../src/search/translation/terms.mjs";
import { createLocalTranslator } from "./libretranslate.mjs";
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
for (const [key, value] of [["type", "issues"], ["p", "-2"], ["q", "task queue is:private"],
  ["q", 'task queue visibility:"internal"'], ["q", "a".repeat(257)]]) {
  const outside = new URL(repositorySearch);
  outside.searchParams.set(key, value);
  assert.equal(repositoryQuery(outside), null);
}
for (const [key, value] of [["type", "Repositories"], ["p", "2"], ["s", "stars"], ["o", "asc"]]) {
  const supported = new URL(repositorySearch);
  supported.searchParams.set(key, value);
  assert.equal(repositoryQuery(supported), queryWithFilters);
}
const sortedQuery = new URL(repositorySearch);
sortedQuery.searchParams.set("q", "task queue sort:stars-asc");
assert.equal(repositoryQuery(sortedQuery), "task queue sort:stars-asc");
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

for (const [text, expected] of [["task queue", "en"], ["文本分析", "zh-Hans"], ["タスクキュー", "ja"],
  ["задача", "ru"], ["작업 큐", "ko"], ["คิวงาน", "th"], ["طابور المهام", "ar"], ["कार्य कतार", "hi"]]) {
  assert.equal(await querySource([text], productLanguages), expected);
}
assert.equal(await querySource(["gestionnaire de fichiers"], productLanguages, async () => ({
  isReliable: true, languages: [{ language: "fr" }]
})), "fr");
for (const [text, hint, expected] of [
  ["copia de seguridad incremental", "es", "es"], ["sauvegarde incrémentielle", "fr", "fr"],
  ["przyrostowa kopia zapasowa", "pl", "pl"], ["incremental backup", "id", "en"],
  ["rotasi log otomatis", "jv", "id"], ["aturan penamaan cabang", "su", "id"]
]) {
  assert.equal(await querySource([text], productLanguages, async () => ({
    isReliable: false, languages: [{ language: hint, percentage: 100 }]
  })), expected);
}
assert.equal(await querySource([], productLanguages), undefined);
assert.equal(await querySource(["herramienta para migración de esquemas"], productLanguages), "es");
assert.equal(await querySource(["daftar perubahan"], productLanguages, async () => {
  throw new Error("The browser has no detector");
}), "id");

const productTerms = technicalTerms(["task queue"]).translations;
const isKnownTerm = text => Boolean(technicalTerms([text]));
assert.equal(productLanguages.length, 17);
const pivotDirections = productLanguages.filter(language => language !== "en")
  .flatMap(language => [`${language}-en`, `en-${language}`]);
assert.deepEqual(Object.keys(packs).sort(), pivotDirections.sort());
for (const [direction, files] of Object.entries(packs)) {
  assert.ok(files.length === 3 || files.length === 4, direction);
  assert.match(files[0][0], /intgemm\.alphas\.bin\.gz$/);
  assert.match(files[1][0], /\.s2t\.bin\.gz$/);
  for (const [path, gzipSize, size, hash] of files) {
    assert.match(path, /^models\/[A-Za-z0-9_./-]+\.gz$/);
    assert.ok(Number.isSafeInteger(gzipSize) && gzipSize > 0 && size > gzipSize, path);
    assert.match(hash, /^[a-f0-9]{64}$/);
  }
}
for (const [source, [term]] of productTerms) {
  for (const quote of ["", '"']) {
    const input = `in:description ${quote}${term}${quote} stars:>=5`;
    const planned = await buildSearchQueries(input, {
      languages: productLanguages, isKnownTerm, translateBatch: ({ texts }) => technicalTerms(texts)
    });
    assert.equal(planned.length, 17, source);
    assert.deepEqual(planned[0], { language: source, query: input });
    for (const [target, [translation]] of productTerms) {
      assert.ok(planned.some(item => item.language === target &&
        item.query === `in:description ${quote}${translation}${quote} stars:>=5`), source + " → " + target);
    }
    const groups = groupRepositoryQueries(planned.map(plan => plan.query));
    assert.equal(groups.length, 3, source);
    for (const query of groups) {
      assert.ok(query.startsWith("in:description ") && query.endsWith(" stars:>=5"));
      assert.ok(query.split(" OR ").length <= 6);
    }
    for (const [translation] of productTerms.values()) {
      assert.ok(groups.some(query => query.includes(quote + translation + quote)), translation);
    }
  }
}
for (const term of ["database backup", "machine learning", "machine translation", "incremental backup", "rate limiter",
  "cache invalidation", "static site generator",
  "event-driven architecture", "password manager", "file manager", "unit testing", "load balancer",
  "command line interface", "dependency injection", "full-text search", "terminal emulator", "syntax highlighting",
  "image compression", "log rotation", "filesystem snapshots"]) {
  const definition = technicalTerms([term]);
  assert.equal(definition.translations.size, productLanguages.length);
  for (const [translation] of definition.translations.values()) {
    const result = await buildSearchQueries('"' + translation + '" in:description', {
      languages: productLanguages, isKnownTerm, translateBatch: ({ texts }) => technicalTerms(texts)
    });
    // Identical terms in two languages are sent once.
    assert.equal(result.length, new Set([...definition.translations.values()].map(([value]) =>
      value.toLowerCase())).size, translation);
  }
}
assert.deepEqual(groupRepositoryQueries(["task queue language:Go", "任务队列 language:Go"]),
  ['"task queue" OR "任务队列" language:Go']);
assert.deepEqual(groupRepositoryQueries(["language:Python task queue", "language:Python 任务队列"]),
  ['language:Python "task queue" OR "任务队列"']);
assert.deepEqual(groupRepositoryQueries(["task queue", "任务队列", '"coda di attività"']),
  ['"task queue" OR "任务队列" OR "coda di attività"']);
for (const term of ["数据库备份", "タスクキュー", "aprendizado de máquina"]) {
  const definition = technicalTerms([term]);
  for (const [source, [input]] of definition.translations) {
    const [original, ...translations] = await buildSearchQueries(input, {
      languages: productLanguages, isKnownTerm, translateBatch: ({ texts }) => technicalTerms(texts)
    });
    assert.deepEqual(original, { language: source, query: input });
    assert.equal(translations.length, 16);
    const groups = groupRepositoryQueries(translations.map(translation => translation.query));
    assert.equal(groups.length, 3);
    assert.ok(groups.every(query => query.startsWith('"') && query.split(" OR ").length <= 6));
    for (const [target, [translation]] of definition.translations) {
      if (source !== target) assert.ok(groups.some(query => query.includes('"' + translation + '"')), target);
    }
  }
}
assert.deepEqual(groupRepositoryQueries(["task queue AND cache", "任务队列 AND 缓存"]),
  ["task queue AND cache", "任务队列 AND 缓存"]);
assert.deepEqual(groupRepositoryQueries(["Dateisystem-Snapshots in:description stars:>=5",
  "cache CLI in:description stars:>=5", "文件系统快照 in:description stars:>=5"]),
  ['"Dateisystem-Snapshots" OR "cache CLI" OR "文件系统快照" in:description stars:>=5']);
const qualifiers = " in:description stars:>=3";
const schemaQuery = "herramienta para migración de esquemas" + qualifiers;
const schemaTranslations = [
  { language: "de", query: "Werkzeug für Schemamigration" + qualifiers },
  { language: "en", query: "Tool for Schema Migration" + qualifiers }
];
const schemaGroups = groupRepositoryQueries(schemaTranslations.map(({ query }) => query));
assert.equal(repositoryQueryFallback(schemaQuery, schemaTranslations, schemaGroups), schemaTranslations[1].query);
assert.equal(repositoryQueryFallback(schemaQuery, schemaTranslations, [...schemaGroups, schemaTranslations[1].query]),
  schemaTranslations[0].query);
assert.equal(repositoryQueryFallback('"migración de esquemas"' + qualifiers, schemaTranslations, schemaGroups), undefined);
assert.equal(repositoryQueryFallback("migración OR esquemas" + qualifiers, schemaTranslations, schemaGroups), undefined);
const order = searchOrder(new URL("https://github.com/search?q=queue+sort%3Astars-asc&type=repositories"));
assert.deepEqual(order, { field: "stars", ascending: true });
assert.deepEqual(searchOrder(new URL("https://github.com/search?q=%22sort%3Aupdated%22&s=forks&o=desc")),
  { field: "forks", ascending: false });

const objectFor = stars => ({ id: String(stars), key: "/example/" + stars, rank: stars,
  item: { followers: stars } });
const streams = new Map([
  ["original", [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 22]],
  ["translated", [2, 3, 4, 6, 8, 10, 11, 12, 14, 16, 18, 20, 22]]
]);
const loads = [];
const load = (query, page) => {
  loads.push([query, page]);
  const values = streams.get(query);
  return { rows: values.slice((page - 1) * 10, page * 10).map(objectFor),
    pages: Math.ceil(values.length / 10), total: values.length };
};
const merge = createMerge([...streams.keys()]);
const signal = new AbortController().signal;
const page = number => mergedPage(merge, number, repositoryOrder(order), load, signal, 2);
assert.deepEqual((await page(1)).rows.map(row => Number(row.id)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
assert.deepEqual(loads, [["original", 1], ["translated", 1]]);
assert.deepEqual((await page(2)).rows.map(row => Number(row.id)), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
const last = await page(3);
assert.deepEqual(last.rows.map(row => Number(row.id)), [22]);
assert.equal(last.total, 21);
assert.equal(last.approximate, false);

const pending = new Map();
const scheduled = mergedPage(createMerge(["original", "first", "second"], "original"), 1,
  repositoryOrder(order), query => new Promise(resolve => pending.set(query, resolve)), signal, 2);
const deliver = (query, values) => pending.get(query)({ rows: values.map(objectFor), pages: 1, total: values.length });
assert.deepEqual([...pending.keys()], ["original", "first"]);
deliver("first", [2, 3]);
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual([...pending.keys()], ["original", "first", "second"]);
deliver("second", [3, 5]);
deliver("original", [1, 4]);
assert.deepEqual((await scheduled).rows.map(row => Number(row.id)), [1, 2, 3, 4, 5]);

loads.length = 0;
const noMatches = await mergedPage(createMerge(["original", "empty"], "original"), 1,
  repositoryOrder(order), async (query, page) => {
    if (query === "empty") return { rows: [], pages: 0, total: 0 };
    return load(query, page);
  }, signal);
assert.deepEqual(loads, [["original", 1]]);
assert.equal(noMatches.incomplete, false);

const fallbackLoads = [];
const loadWithFallback = (query, page) => {
  fallbackLoads.push([query, page]);
  return query === "translated" ? load(query, page) : { rows: [], pages: 0, total: 0 };
};
const rescue = createMerge(["original", "empty"], "original", "translated");
const rescuePage = page => mergedPage(rescue, page, repositoryOrder(order), loadWithFallback, signal);
const firstRescue = await rescuePage(1);
assert.equal(firstRescue.rows.length, 10);
assert.equal(firstRescue.pages, 2);
assert.deepEqual(fallbackLoads, [["original", 1], ["empty", 1], ["translated", 1]]);
assert.equal((await rescuePage(2)).rows.length, 3);
assert.deepEqual(fallbackLoads.at(-1), ["translated", 2]);
assert.equal(fallbackLoads.length, 4);

fallbackLoads.length = 0;
const strictMatch = await mergedPage(createMerge(["translated", "empty"], "empty", "fallback"), 1,
  repositoryOrder(order), loadWithFallback, signal);
assert.equal(strictMatch.rows.length, 10);
assert.equal(fallbackLoads.some(([query]) => query === "fallback"), false);

fallbackLoads.length = 0;
const failedStrict = await mergedPage(createMerge(["original", "unavailable"], "original", "translated"), 1,
  repositoryOrder(order), (query, page) => {
    if (query === "unavailable") throw new Error("HTTP 429");
    return loadWithFallback(query, page);
  }, signal);
assert.equal(failedStrict.incomplete, true);
assert.deepEqual(fallbackLoads, [["original", 1]]);

const availableMatches = await mergedPage(createMerge(["original", "unavailable", "translated"], "original"), 1,
  repositoryOrder(order), (query, page) => {
    if (query === "unavailable") throw new Error("HTTP 429");
    return load(query, page);
  }, signal, 2);
assert.deepEqual(availableMatches.rows.map(row => Number(row.id)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
assert.equal(availableMatches.incomplete, true);
assert.equal(availableMatches.approximate, true);
assert.deepEqual((await page(2)).rows.map(row => Number(row.id)), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
assert.ok(repositoryOrder({ field: "best-match" })(objectFor(1), objectFor(2)) < 0);
assert.ok(repositoryOrder({ field: "stars", ascending: false })(objectFor(1), objectFor(2)) > 0);

assert.equal(repositoryKey("/Example/Queue"), "/example/queue");
assert.equal(repositoryKey("https://github.com/example/QUEUE/?q=ignored"), "/example/queue");
assert.equal(repositoryKey("//other.example/example/queue"), undefined);
assert.equal(repositoryKey("/Example/Queue/issues"), undefined);
assert.equal(repositoryKey(undefined), undefined);

console.log("Verified query preservation, symmetric language planning, batching, fallback, and GitHub repository identity.");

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
  const merged = new Map(native.items.map(item => [item.id, item]));
  for (const { language, query } of supplemental) {
    const other = await searchRepositories(query);
    for (const item of other.items) if (!merged.has(item.id)) merged.set(item.id, item);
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
  console.log(JSON.stringify({ source: original.language, uniqueResults: merged.size }));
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
