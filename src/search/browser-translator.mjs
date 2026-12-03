const MINIMUM_CONFIDENCE = 0.8;

export function createBrowserTranslator({ translator = globalThis.Translator, detector = globalThis.LanguageDetector } = {}) {
  async function supports(languages) {
    if (!translator || !detector) return false;
    try {
      if (await detector.availability() !== "available") return false;
      const directions = languages.flatMap(sourceLanguage => languages
        .filter(targetLanguage => sourceLanguage !== targetLanguage)
        .map(targetLanguage => translator.availability({ sourceLanguage, targetLanguage })));
      return (await Promise.all(directions)).every(state => state === "available");
    } catch {
      return false;
    }
  }

  async function translateBatch({ texts, source, targets }) {
    const signal = AbortSignal.timeout(5000);
    if (!source) {
      if (await detector.availability() !== "available") return;
      const session = await detector.create({ signal });
      try {
        const [candidate] = await session.detect(texts.join(" "), { signal });
        if (!targets.includes(candidate?.detectedLanguage) || !Number.isFinite(candidate.confidence) ||
            candidate.confidence < MINIMUM_CONFIDENCE) return;
        source = candidate.detectedLanguage;
      } finally {
        session.destroy?.();
      }
    }

    const translations = new Map();
    for (const target of targets) {
      if (target === source) continue;
      const options = { sourceLanguage: source, targetLanguage: target };
      if (await translator.availability(options) !== "available") continue;
      const session = await translator.create({ ...options, signal });
      try {
        const translated = [];
        for (const text of texts) translated.push(await session.translate(text, { signal }));
        translations.set(target, translated);
      } finally {
        session.destroy();
      }
    }
    return { source, translations };
  }

  return { supports, translateBatch };
}
