import { packs } from "./packs.mjs";

const directory = "https://moz-fx-translations-data--303e-prod-translations-data.storage.googleapis.com/";
const alternate = "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/";
const cacheName = "ghe-translation-models-v1";
const aliases = new Map();
for (const file of Object.values(packs).flat()) {
  const hash = file[3];
  if (!aliases.has(hash)) aliases.set(hash, []);
  aliases.get(hash).push(file);
}

async function readBytes(stream, size, signal) {
  if (!stream) throw new Error("Translation model file is unavailable.");
  const reader = stream.getReader();
  const bytes = new Uint8Array(size);
  let offset = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (offset !== size) throw new Error("Translation model has the wrong size.");
  return bytes;
}

async function decode(compressed, size, hash, signal) {
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await readBytes(stream, size, signal);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== hash) throw new Error("Translation model failed its integrity check.");
  return bytes.buffer;
}

async function download(url, signal) {
  const headers = new AbortController();
  const timer = setTimeout(() => headers.abort(), 9000);
  try {
    return await fetch(url, {
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store",
      signal: AbortSignal.any([signal, headers.signal])
    });
  } finally {
    clearTimeout(timer);
  }
}

async function loadFile(cache, [file, gzipSize, size, hash], signal) {
  signal.throwIfAborted();
  const url = directory + file;
  const alternatives = aliases.get(hash);
  for (const [path, compressedSize] of alternatives) {
    const cachedUrl = directory + path;
    const cached = await cache?.match(cachedUrl).catch(() => undefined);
    if (!cached) continue;
    try {
      return await decode(await readBytes(cached.body, compressedSize, signal), size, hash, signal);
    } catch {
      signal.throwIfAborted();
      await cache.delete(cachedUrl).catch(() => {});
    }
  }
  let response = await download(url, signal).catch(() => undefined);
  signal.throwIfAborted();
  if (!response || response.status >= 500) {
    await response?.body?.cancel().catch(() => {});
    response = await download(alternate + file, signal);
  }
  if (!response.ok) throw new Error("Translation model file is unavailable.");
  const gzip = await readBytes(response.body, gzipSize, signal);
  const bytes = await decode(gzip, size, hash, signal);
  await cache?.put(url, new Response(gzip)).catch(() => {});
  return bytes;
}

export async function modelFiles(source, target, signal, sharedFiles) {
  const files = packs[source + "-" + target];
  if (!files) throw new Error("Unsupported translation direction.");
  const cache = await globalThis.caches?.open(cacheName).catch(() => undefined);
  return Promise.all(files.map(async file => {
    const hash = file[3];
    if (!sharedFiles || aliases.get(hash).length < 2) return loadFile(cache, file, signal);
    if (!sharedFiles.has(hash)) {
      const loading = loadFile(cache, file, signal).catch(error => {
        sharedFiles.delete(hash);
        throw error;
      });
      sharedFiles.set(hash, loading);
    }
    const bytes = await sharedFiles.get(hash);
    signal.throwIfAborted();
    // The receiving worker takes ownership of its copy.
    return bytes.slice(0);
  }));
}
