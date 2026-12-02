const base = "https://moz-fx-translations-data--303e-prod-translations-data.storage.googleapis.com/";
const cacheName = "ghe-translation-models-v1";

async function verify(bytes, file) {
  if (bytes.byteLength !== file.size) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") === file.sha256;
}

async function readPart(cache, file, signal, report) {
  const url = base + file.file;
  const stored = await cache.match(url);
  if (stored) {
    const bytes = await stored.arrayBuffer();
    if (await verify(bytes, file)) {
      report(file.size);
      return bytes;
    }
    await cache.delete(url);
  }
  const downloadSignal = AbortSignal.any([signal, AbortSignal.timeout(300000)]);
  const response = await fetch(url, {
    signal: downloadSignal, credentials: "omit", referrerPolicy: "no-referrer"
  });
  if (!response.ok || !response.body) throw new Error("Model download failed.");
  const reader = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  const bytes = new Uint8Array(file.size);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.length) throw new Error("Unexpected model size.");
      bytes.set(value, offset);
      offset += value.byteLength;
      report(offset);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (offset !== file.size || !await verify(bytes, file)) throw new Error("Model integrity check failed.");
  signal.throwIfAborted();
  await cache.put(url, new Response(bytes));
  return bytes.buffer;
}

export async function loadModel(pack, signal, onProgress) {
  const cache = await caches.open(cacheName);
  const entries = Object.entries(pack.files);
  const total = entries.reduce((sum, [, file]) => sum + file.size, 0);
  const parts = {};
  let ready = 0;
  let percent = -1;
  for (const [name, file] of entries) {
    signal.throwIfAborted();
    parts[name] = await readPart(cache, file, signal, bytes => {
      const next = Math.floor(100 * (ready + bytes) / total);
      if (percent !== next) onProgress?.(next / 100);
      percent = next;
    });
    ready += file.size;
  }
  return {
    model: parts.model, shortlist: parts.lex,
    vocabs: parts.vocab ? [parts.vocab] : [parts.srcvocab, parts.trgvocab]
  };
}
