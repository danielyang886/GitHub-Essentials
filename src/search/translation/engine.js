import { supportedLanguage } from "./language.mjs";
import { modelFiles } from "./model-cache.mjs";
import { technicalTerms } from "./terms.mjs";

const api = globalThis.browser ?? globalThis.chrome;
const packaged = path => api.runtime.getURL("search/translation/" + path);
let queue = Promise.resolve();
let cancellation = new AbortController();
const jobs = new Map();
let engine;

function compiledEngine() {
  engine ||= fetch(packaged("vendor/bergamot-translator-worker.wasm")).then(response => {
    if (!response.ok) throw new Error("Translation engine is unavailable.");
    return response.headers.get("content-type") === "application/wasm" ?
      WebAssembly.compileStreaming(response) : response.arrayBuffer().then(bytes => WebAssembly.compile(bytes));
  })
    .catch(error => {
      engine = undefined;
      throw error;
    });
  return engine;
}

function runWorker(files, texts, module, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(packaged("vendor/translator-worker.js"));
    const timeout = setTimeout(() => fail(new Error("Translation timed out.")), 20000);
    const abort = () => fail(signal.reason);
    signal.addEventListener("abort", abort, { once: true });

    function finish() {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }

    function fail(error) {
      finish();
      reject(error);
    }

    worker.onmessage = ({ data }) => {
      if (!Array.isArray(data?.texts)) {
        fail(new Error(data?.error || "Invalid translation response."));
        return;
      }
      finish();
      resolve(data.texts);
    };
    worker.onerror = () => fail(new Error("Translation worker failed."));
    worker.onmessageerror = () => fail(new Error("Invalid translation response."));
    try {
      worker.postMessage({ files, texts, module }, files);
    } catch (error) {
      fail(error);
    }
  });
}

async function browserTranslation(sourceLanguage, targetLanguage, texts, requestSignal) {
  const translator = globalThis.Translator;
  const options = { sourceLanguage, targetLanguage };
  if (!translator || await translator.availability(options) !== "available") return;
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(3500)]);
  const session = await translator.create({ ...options, signal });
  try {
    return await Promise.all(texts.map(text => session.translate(text, { signal })));
  } finally {
    session.destroy();
  }
}

const targetScripts = {
  ar: /\p{sc=Arabic}/u, hi: /\p{sc=Devanagari}/u, ja: /[\p{sc=Hiragana}\p{sc=Katakana}]/u,
  ko: /\p{sc=Hangul}/u, ru: /\p{sc=Cyrillic}/u, th: /\p{sc=Thai}/u,
  "zh-Hans": /\p{sc=Han}/u
};

function matchesTargetScript(output, target) {
  if (typeof output !== "string" || !output.trim()) return false;
  if (target === "ja" && /\p{sc=Han}/u.test(output)) return true;
  if (target === "zh-Hans" && targetScripts.ja.test(output)) return false;
  return (targetScripts[target] || /\p{sc=Latin}/u).test(output);
}

function usable(text, target, input) {
  if (!matchesTargetScript(text, target)) return false;
  const normalize = value => value.normalize().trim().toLowerCase().replace(/[.!?。！？]+$/u, "");
  return !/\s/u.test(input.trim()) || normalize(text) !== normalize(input);
}

async function translatePair(source, target, texts, signal, sharedFiles) {
  const ready = await browserTranslation(source, target, texts, signal).catch(() => undefined);
  if (ready?.every((text, i) => usable(text, target, texts[i]))) return ready;
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(75000)]);
  const [files, module] = await Promise.all([modelFiles(source, target, timeout, sharedFiles), compiledEngine()]);
  // A title-cased phrase can be copied as a proper name. Try sentence form
  // in the same worker batch so a retry does not reload the model.
  const alternate = texts.map(text => text.toLowerCase() + ".");
  const output = await runWorker(files, [...texts, ...alternate], module, signal);
  return texts.map((input, i) => {
    if (usable(output[i], target, input)) return output[i];
    const retry = output[i + texts.length]?.trim().replace(/[.!?。！？؟।]+$/u, "");
    if (!usable(retry, target, input)) throw new Error("Incomplete translation.");
    return retry;
  });
}

async function detectSource(fallback, texts, targets) {
  const api = globalThis.LanguageDetector;
  try {
    if (!api || await api.availability() !== "available") return fallback;
    const signal = AbortSignal.timeout(1500);
    const detector = await api.create({ signal });
    try {
      const [match, runnerUp] = await detector.detect(texts.join(" "), { signal });
      if (match?.confidence >= 0.65 && match.confidence - (runnerUp?.confidence || 0) >= 0.2) {
        return supportedLanguage(match.detectedLanguage, targets) || fallback;
      }
    } finally {
      detector.destroy();
    }
  } catch { /* The local translator can still use the browser's language hint. */ }
  return fallback;
}

async function translate(fallback, texts, targets, signal, notify) {
  signal.throwIfAborted();
  const source = await detectSource(fallback, texts, targets);
  if (!source) return { failed: true };
  notify(0);
  const sharedFiles = new Map();
  const english = source === "en" ? texts : await translatePair(source, "en", texts, signal, sharedFiles);
  if (!english.every(text => matchesTargetScript(text, "en"))) return { failed: true };
  const translations = new Map(source === "en" ? [] : [["en", english]]);
  // The remaining models would all receive this same English text.
  const glossary = technicalTerms(english);
  if (glossary?.source === "en") {
    for (const target of targets) {
      if (target !== source && target !== "en") translations.set(target, glossary.translations.get(target));
    }
    notify(translations.size);
    return { translation: { source, entries: [...translations] } };
  }
  if (translations.size) notify(translations.size);
  const pending = targets.filter(target => target !== "en" && target !== source);

  async function nextPairs() {
    while (pending.length && !signal.aborted) {
      const target = pending.shift();
      try {
        const output = await translatePair("en", target, english, signal, sharedFiles);
        if (output.every(text => matchesTargetScript(text, target))) {
          translations.set(target, output);
          notify(translations.size);
        }
      } catch { /* Keep the other language pairs available. */ }
    }
  }

  await Promise.all(Array.from({ length: 4 }, nextPairs));
  signal.throwIfAborted();
  return { translation: { source, entries: targets.filter(target => translations.has(target))
    .map(target => [target, translations.get(target)]) } };
}

export function cancelQueryTranslations() {
  cancellation.abort();
  cancellation = new AbortController();
  jobs.clear();
}

export function queueQueryTranslation({ source, texts, targets }, notify) {
  const key = JSON.stringify([source, texts, targets]);
  let job = jobs.get(key);
  if (!job) {
    const signal = cancellation.signal;
    job = queue.then(() => translate(source, texts, targets, signal, notify));
    queue = job.catch(() => {});
    jobs.set(key, job);
    function discard() {
      if (jobs.get(key) === job) jobs.delete(key);
    }
    job.then(result => {
      if (result.translation?.entries.length !== targets.length - 1) discard();
      if (jobs.size > 16) jobs.delete(jobs.keys().next().value);
    }, discard);
  }
  return job;
}
