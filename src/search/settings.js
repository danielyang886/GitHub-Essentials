import "./scope.js";
import { languages } from "./translation/terms.mjs";

{
  const { enabledKey } = globalThis.gheSearchScope;
  const button = document.getElementById("ghe-enable-search");
  const status = document.getElementById("ghe-enable-status");

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await chrome.storage.local.set({ [enabledKey]: true });
      status.textContent = "Enabled. Return to GitHub and submit a repository search.";
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

  const translator = globalThis.Translator;
  if (translator) {
    const prepare = document.getElementById("ghe-prepare-translation");
    const progress = document.getElementById("ghe-prepare-status");
    const detector = globalThis.LanguageDetector;
    const names = new Intl.DisplayNames(["en"], { type: "language" });
    const pairs = languages.filter(language => language !== "en" && language !== "zh-Hans").flatMap(language => [
      { sourceLanguage: "en", targetLanguage: language },
      { sourceLanguage: language, targetLanguage: "en" }
    ]);
    let next;
    let ready = 0;
    let detectionReady = false;
    let cursor = 0;

    async function refresh() {
      const [states, detection] = await Promise.all([
        Promise.all(pairs.map(pair => translator.availability(pair).catch(() => "unavailable"))),
        detector?.availability().catch(() => "unavailable")
      ]);
      ready = states.filter(state => state === "available").length;
      detectionReady = detection === "available";
      next = Array.from({ length: pairs.length }, (_, index) => (index + cursor) % pairs.length)
        .find(index => ["downloadable", "downloading"].includes(states[index]));
      prepare.disabled = next === undefined && !["downloadable", "downloading"].includes(detection);
      const status = ready + " of " + pairs.length + " optional translation directions are ready.";
      if (next !== undefined) {
        const pair = pairs[next];
        progress.textContent = status + " Next model is " + names.of(pair.sourceLanguage) + " → " + names.of(pair.targetLanguage) + ".";
      } else if (!prepare.disabled) {
        progress.textContent = status + " Prepare automatic language detection next.";
      } else {
        progress.textContent = status;
      }
    }

    prepare.hidden = false;
    progress.hidden = false;
    prepare.disabled = true;
    void refresh();
    prepare.addEventListener("click", async () => {
      prepare.disabled = true;
      progress.textContent = "Preparing a local model in this browser…";
      const signal = AbortSignal.timeout(180000);
      const previous = ready;
      const languageDetection = detectionReady;
      try {
        const session = next === undefined ? await detector.create({ signal }) :
          await translator.create({ ...pairs[next], signal });
        session.destroy();
      } catch {
        if (next !== undefined) cursor = (next - next % 2 + 2) % pairs.length;
      } finally {
        await refresh();
        if (ready !== previous || detectionReady !== languageDetection) {
          void chrome.storage.local.set({ gheTranslatorReadyAt: Date.now() }).catch(() => {});
        } else {
          progress.textContent += " The browser could not prepare the previous model.";
        }
      }
    });
  }
}
