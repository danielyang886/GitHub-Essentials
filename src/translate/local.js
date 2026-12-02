import { translateWithContext } from "./context.js";
import { loadModel } from "./models.js";
import { modelPacks } from "./packs.js";

// One dedicated worker per session. Transferring verified buffers avoids keeping
// a second copy in the page. Destroying the worker also releases its WASM heap.
export async function openLocalTranslator(source, target, { signal, onProgress } = {}) {
  const pack = modelPacks[`${source}-${target}`];
  if (!pack) throw new RangeError("Unsupported translation direction.");
  const data = await loadModel(pack, signal ?? new AbortController().signal, onProgress);
  signal?.throwIfAborted();
  const worker = new Worker(new URL("./vendor/translator-worker.js", import.meta.url));
  const pair = { from: pack.from, to: pack.to };
  const pending = new Map();
  let serial = 0;
  let closed = false;

  function destroy(reason = new DOMException("Translation cancelled.", "AbortError")) {
    if (closed) return;
    closed = true;
    worker.terminate();
    for (const job of pending.values()) job.reject(reason);
    pending.clear();
  }
  worker.onerror = () => destroy(new Error("Translation worker failed."));
  worker.onmessageerror = () => destroy(new Error("Invalid translation response."));
  worker.onmessage = ({ data: { id, result, error } }) => {
    const job = pending.get(id);
    if (!job) return;
    if (error) job.reject(new Error(error.message));
    else job.resolve(result);
  };

  async function call(name, args, abort, transfer = []) {
    abort?.throwIfAborted();
    if (closed) throw new Error("Translation session closed.");
    const id = ++serial;
    const cancel = () => destroy(abort.reason);
    const timer = setTimeout(() => destroy(new Error("Translation worker timed out.")), 120000);
    abort?.addEventListener("abort", cancel, { once: true });
    try {
      return await new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, name, args }, transfer);
      });
    } finally {
      clearTimeout(timer);
      pending.delete(id);
      abort?.removeEventListener("abort", cancel);
    }
  }
  try {
    await call("initialize", [{}], signal);
    await call("loadTranslationModel", [pair, data], signal, [data.model, data.shortlist, ...data.vocabs]);
  } catch (error) {
    destroy();
    throw error;
  }
  return {
    destroy,
    async translate(text, { context, signal } = {}) {
      return translateWithContext(text, context, async (input, html = false) => {
        const [result] = await call("translate", [{ models: [pair], texts: [{ text: input, html }] }], signal);
        return result.target.text;
      }, source);
    }
  };
}
