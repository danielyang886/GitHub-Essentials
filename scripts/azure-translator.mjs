const ENDPOINT = "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0";
const DETECTION_THRESHOLD = 0.8;

export function createAzureTranslator({ key, region, fetchImpl = fetch }) {
  if (!key) throw new Error("Set GHE_AZURE_TRANSLATOR_KEY to run the Azure translation check.");

  const headers = { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": key };
  if (region) headers["Ocp-Apim-Subscription-Region"] = region;

  return async ({ texts, source, targets }) => {
    const url = new URL(ENDPOINT);
    if (source) url.searchParams.set("from", source);
    for (const target of targets) url.searchParams.append("to", target);

    const response = await fetchImpl(url, {
      method: "POST",
      headers,
      body: JSON.stringify(texts.map(Text => ({ Text }))),
      signal: AbortSignal.timeout(5000),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer"
    });
    if (!response.ok) throw new Error(`Azure Translator HTTP ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== texts.length ||
        rows.some(row => !Array.isArray(row?.translations))) {
      throw new Error("Unexpected Azure Translator response");
    }

    if (!source) {
      source = rows[0]?.detectedLanguage?.language;
      const certain = targets.includes(source) && rows.every(({ detectedLanguage }) =>
        detectedLanguage?.language === source && Number.isFinite(detectedLanguage.score) &&
        detectedLanguage.score >= DETECTION_THRESHOLD);
      if (!certain) return undefined;
    }

    const translations = new Map();
    for (const target of targets) {
      if (target === source) continue;
      const outputs = rows.map(row => row.translations.find(item => item?.to === target)?.text);
      if (outputs.every(output => typeof output === "string")) translations.set(target, outputs);
    }
    return { source, translations };
  };
}
