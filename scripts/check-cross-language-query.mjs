import assert from "node:assert/strict";
import { buildSearchQueries } from "../src/search/query.mjs";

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
