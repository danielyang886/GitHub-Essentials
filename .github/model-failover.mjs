import { modelFiles } from "../src/search/translation/model-cache.mjs";
import assert from "node:assert/strict";
const original = globalThis.fetch;
const requests = [];
globalThis.fetch = async (url, opts) => {
  const host = new URL(url).hostname;
  requests.push(host);
  if (host !== "storage.googleapis.com") throw new Error("Controlled primary-host failure.");
  return original(url, opts);
};
const files = await modelFiles("en", "es", AbortSignal.timeout(90000));
assert.deepEqual(files.map(file=>file.byteLength).length,3);
assert.equal(requests.filter(host=>host==="storage.googleapis.com").length,3);
console.log(JSON.stringify({requests,sizes:files.map(file=>file.byteLength)}));

