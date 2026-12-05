import { bilingualScript, supportedLanguage } from "./language.mjs";
import { modelFiles } from "./model-cache.mjs";
import { technicalTerms } from "./terms.mjs";

let queue = Promise.resolve();
let pageQueue = Promise.resolve();
let cancellation = new AbortController();
const jobs = new Map();
let engine;

function compiledEngine() {
  engine ||= WebAssembly.compileStreaming(fetch("./vendor/bergamot-translator-worker.wasm"))
    .catch(error => {
      engine = undefined;
      throw error;
    });
  return engine;
}

function runWorker(files, texts, module, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker("./vendor/translator-worker.js");
    const timeout = setTimeout(() => finish(reject, new Error("Translation timed out.")), 20000);
    const abort = () => finish(reject, signal.reason);
    signal.addEventListener("abort", abort, { once: true });

    function finish(callback, result) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      worker.terminate();
      callback(result);
    }

    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, data.texts);
    };
    worker.onerror = () => finish(reject, new Error("Translation worker failed."));
    worker.onmessageerror = () => finish(reject, new Error("Invalid translation response."));
    worker.postMessage({ files, texts, module }, files);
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
  if ((output.match(/\p{L}/gu)?.length || 0) < 8) return true;
  if (target === "zh-Hans" && targetScripts.ja.test(output)) return false;
  return (targetScripts[target] || /\p{sc=Latin}/u).test(output);
}

async function translatePair(source, target, texts, signal) {
  const ready = await browserTranslation(source, target, texts, signal).catch(() => undefined);
  if (ready?.every(text => matchesTargetScript(text, target))) return ready;
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(75000)]);
  const [files, module] = await Promise.all([modelFiles(source, target, timeout), compiledEngine()]);
  return runWorker(files, texts, module, signal);
}

async function translatePage(items, target) {
  const result = items.map(({ source, text }) => source === target ? text : null);
  const groups = new Map();
  items.forEach(({ source, text }, index) => {
    if (!source || source === target) return;
    if (!groups.has(source)) groups.set(source, []);
    groups.get(source).push({ text, index });
  });

  const pending = [...groups];
  const throughEnglish = [];
  async function nextGroup() {
    while (pending.length) {
      const [source, group] = pending.shift();
      try {
        const signal = AbortSignal.timeout(160000);
        const texts = group.map(item => item.text);
        const usesPivot = source !== "en" && target !== "en";
        const direct = usesPivot && await browserTranslation(source, target, texts, signal).catch(() => undefined);
        const output = direct && direct.every(text => matchesTargetScript(text, target)) ? direct :
          await translatePair(source, usesPivot ? "en" : target, texts, signal);
        const final = !usesPivot || output === direct;
        group.forEach(({ index }, offset) => {
          const text = output[offset];
          if (!matchesTargetScript(text, final ? target : "en")) return;
          if (final) result[index] = text;
          else throughEnglish.push({ index, text });
        });
      } catch { /* A failed language group keeps its original text. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, pending.length) }, nextGroup));
  if (throughEnglish.length) {
    try {
      const texts = [...new Set(throughEnglish.map(item => item.text))];
      const output = await translatePair("en", target, texts, AbortSignal.timeout(100000));
      const translated = new Map(texts.map((text, index) => [text, output[index]]));
      for (const { index, text } of throughEnglish) {
        const value = translated.get(text);
        if (matchesTargetScript(value, target)) result[index] = value;
      }
    } catch { /* Source text remains available if the target model fails. */ }
  }
  return result;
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
  const english = source === "en" ? texts : await translatePair(source, "en", texts, signal);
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
        const output = await translatePair("en", target, english, signal);
        if (target !== "zh-Hans" || bilingualScript(output.join(" ")) === target) {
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

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || !message) return false;
  if (message.type === "ghe-translate-page-batch") {
    const job = pageQueue.then(() => translatePage(message.items, message.target));
    pageQueue = job.catch(() => {});
    job.then(reply, () => reply(null));
    return true;
  }
  if (message.type === "ghe-cancel-translation") {
    cancellation.abort();
    cancellation = new AbortController();
    jobs.clear();
    return false;
  }
  if (message.type !== "ghe-translate-on-device") return false;
  const key = JSON.stringify([message.source, message.texts, message.targets]);
  let job = jobs.get(key);
  if (!job) {
    const signal = cancellation.signal;
    const notify = ready => {
      if (!message.progress || signal.aborted) return;
      void chrome.runtime.sendMessage({ type: "ghe-translation-progress", ...message.progress,
        ready, total: message.targets.length - 1 }).catch(() => {});
    };
    job = queue.then(() => translate(message.source, message.texts, message.targets, signal, notify));
    queue = job.then(() => {}, () => {});
    jobs.set(key, job);
    function discard() {
      if (jobs.get(key) === job) jobs.delete(key);
    }
    job.then(result => {
      if (result.translation?.entries.length !== message.targets.length - 1) discard();
      if (jobs.size > 16) jobs.delete(jobs.keys().next().value);
    }, discard);
  }
  job.then(reply, () => reply({ failed: true }));
  return true;
});
