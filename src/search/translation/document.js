import { bilingualScript, supportedLanguage } from "./language.mjs";

let queue = Promise.resolve();

function runWorker(direction, texts) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("./vendor/translator-worker.js");
    const timeout = setTimeout(() => finish(reject, new Error("Translation timed out.")), 20000);

    function finish(callback, result) {
      clearTimeout(timeout);
      worker.terminate();
      callback(result);
    }

    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, data.texts);
    };
    worker.onerror = () => finish(reject, new Error("Translation worker failed."));
    worker.onmessageerror = () => finish(reject, new Error("Invalid translation response."));
    worker.postMessage({ direction, texts });
  });
}

async function browserTranslation(sourceLanguage, targetLanguage, texts) {
  const translator = globalThis.Translator;
  const options = { sourceLanguage, targetLanguage };
  if (!translator || await translator.availability(options) !== "available") return;
  const signal = AbortSignal.timeout(3500);
  const session = await translator.create({ ...options, signal });
  try {
    return await Promise.all(texts.map(text => session.translate(text, { signal })));
  } finally {
    session.destroy();
  }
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
  } catch { /* The bundled translation path can still use the browser's language hint. */ }
  return fallback;
}

async function translate(fallback, texts, targets) {
  const source = await detectSource(fallback, texts, targets);
  if (!source) return {};
  let english;
  const toEnglish = () => english ||= source === "zh-Hans" ? runWorker("zh-en", texts) :
    browserTranslation(source, "en", texts);
  const translations = await Promise.all(targets.filter(target => target !== source).map(async target => {
    try {
      const bundled = (source === "en" && target === "zh-Hans") || (source === "zh-Hans" && target === "en");
      let output = target === "en" ? await toEnglish() :
        bundled ? await runWorker("en-zh", texts) : await browserTranslation(source, target, texts);
      if (!output && source !== "en" && target !== "en") {
        const pivot = await toEnglish();
        if (pivot) output = target === "zh-Hans" ? await runWorker("en-zh", pivot) :
          await browserTranslation("en", target, pivot);
      }
      const checkScript = bundled || target === "zh-Hans";
      if (output && (!checkScript || bilingualScript(output.join(" ")) === target)) {
        return [target, output];
      }
    } catch {
      // Keep translations from the other language pairs.
    }
  }));
  return { translation: { source, entries: translations.filter(Boolean) } };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== "ghe-translate-on-device" || sender.id !== chrome.runtime.id || sender.tab) return false;
  const job = queue.then(() => translate(message.source, message.texts, message.targets));
  queue = job.then(() => {}, () => {});
  job.then(reply, () => reply({ failed: true }));
  return true;
});
