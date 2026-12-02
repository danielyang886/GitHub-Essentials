import assert from "node:assert/strict";
import { buildSearchQueries } from "../src/search/query.mjs";

const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === "--live"),
  "Usage: node scripts/check-cross-language-query.mjs [--live]");

const languages = ["en", "zh", "es"];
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

for (const query of ['topic:database "exact phrase"', 'database "unclosed', 'database /a b/',
  'database (open OR closed)', 'database `code term`']) {
  let calls = 0;
  assert.deepEqual(await buildSearchQueries(query, {
    ...fromEnglish,
    translate() { calls++; return "数据库"; }
  }), [{ language: "en", query }]);
  assert.equal(calls, 0);
}

for (const output of ["database", "Database", "org:other", "database OR cache", '"database"', "", undefined]) {
  assert.deepEqual(await buildSearchQueries("database", { ...fromEnglish, translate: () => output }), [
    { language: "en", query: "database" }
  ]);
}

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

console.log("Verified query preservation, symmetric language planning, deduplication, and fallback.");

if (args.includes("--live")) {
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
    const results = new Map();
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

      for (const { language, query } of plans) {
        if (results.has(language)) continue;
        const url = new URL("https://api.github.com/search/repositories");
        url.searchParams.set("q", query);
        url.searchParams.set("per_page", "10");
        const response = await fetch(url, {
          headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" },
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
          throw new Error(`GitHub search returned HTTP ${response.status} for ${query}`);
        }
        const data = await response.json();
        assert.ok(Array.isArray(data.items));
        results.set(language, {
          query, total: data.total_count, incomplete: data.incomplete_results,
          items: data.items.map(({ id, full_name, description }) => ({ id, full_name, description }))
        });
      }

      const [native, supplemental] = plans.map(({ language }) => results.get(language));
      const nativeIds = new Set(native.items.map(({ id }) => id));
      const added = supplemental.items.filter(({ id }) => !nativeIds.has(id));
      console.log(JSON.stringify({
        source, original, supplemental: supplemental.query, originalTotal: native.total,
        supplementalTotal: supplemental.total, incomplete: native.incomplete || supplemental.incomplete,
        addedInTopTen: added.length, added: added.slice(0, 3)
      }));
    }
  }
}
