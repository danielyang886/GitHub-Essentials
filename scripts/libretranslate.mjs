const MINIMUM_CONFIDENCE = 80;

export function createLocalTranslator({ endpoint = "http://127.0.0.1:5000", fetchImpl = fetch } = {}) {
  const base = new URL(endpoint);
  if (base.protocol !== "http:" || base.hostname !== "127.0.0.1" || base.username || base.password ||
      base.pathname !== "/" || base.search || base.hash) {
    throw new Error("Use a local LibreTranslate address such as http://127.0.0.1:5000.");
  }

  async function request(path, body, signal = AbortSignal.timeout(5000)) {
    const response = await fetchImpl(new URL(path, base), {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body && JSON.stringify(body),
      signal,
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer"
    });
    if (!response.ok) throw new Error(`Local LibreTranslate returned HTTP ${response.status} for ${path}.`);
    return response.json();
  }

  return {
    async supports(languages) {
      const available = await request("/languages");
      return Array.isArray(available) && languages.every(source => available.some(item =>
        item?.code === source && Array.isArray(item.targets) && languages.every(target =>
          target === source || item.targets.includes(target))));
    },
    async translateBatch({ texts, source, targets }) {
      const signal = AbortSignal.timeout(5000);
      if (!source) {
        const detections = await request("/detect", { q: texts.join(" ") }, signal);
        const candidate = Array.isArray(detections) && detections[0];
        if (!candidate || !targets.includes(candidate.language) || !Number.isFinite(candidate.confidence) ||
            candidate.confidence < MINIMUM_CONFIDENCE) return undefined;
        source = candidate.language;
      }

      const translations = new Map();
      let firstError;
      for (const target of targets) {
        if (target === source) continue;
        try {
          const data = await request("/translate", { q: texts, source, target, format: "text" }, signal);
          const outputs = data?.translatedText;
          if (Array.isArray(outputs) && outputs.length === texts.length &&
              outputs.every(output => typeof output === "string")) translations.set(target, outputs);
        } catch (error) {
          firstError ??= error;
          if (signal.aborted) break;
        }
      }
      if (!translations.size && firstError) throw firstError;
      return { source, translations };
    }
  };
}
