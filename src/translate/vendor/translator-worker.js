// Adapted from @browsermt/bergamot-translator (MPL-2.0). See NOTICE.md.
// The packaged Emscripten script looks up this global during importScripts().
var Module;

const modelConfig = `beam-size: 1
normalize: 1.0
word-penalty: 0
cpu-threads: 0
gemm-precision: int8shiftAlphaAll
skip-cost: true
alignment: soft
quiet: true
quiet-translation: true
max-length-break: 128
mini-batch-words: 256
workspace: 16
max-length-factor: 2.0`;

const gemmExports = {
  int8_prepare_a: "int8PrepareAFallback",
  int8_prepare_b: "int8PrepareBFallback",
  int8_prepare_b_from_transposed: "int8PrepareBFromTransposedFallback",
  int8_prepare_b_from_quantized_transposed: "int8PrepareBFromQuantizedTransposedFallback",
  int8_prepare_bias: "int8PrepareBiasFallback",
  int8_multiply_and_add_bias: "int8MultiplyAndAddBiasFallback",
  int8_select_columns_of_b: "int8SelectColumnsOfBFallback"
};

let service;
let model;
let sourceLanguage;
let targetLanguage;

async function initialize() {
  if (Module) throw new Error("Worker already initialized");
  const response = await fetch(new URL("bergamot-translator-worker.wasm", self.location));
  if (!response.ok) throw new Error("Could not load the packaged translation engine");
  await new Promise((resolve, reject) => {
    Module = {
      onRuntimeInitialized: resolve,
      onAbort: reason => reject(new Error(String(reason))),
      instantiateWasm(imports, accept) {
        const gemm = {};
        for (const [symbol, name] of Object.entries(gemmExports)) {
          gemm[symbol] = (...args) => Module.asm[name](...args);
        }
        WebAssembly.instantiateStreaming(response, { ...imports, wasm_gemm: gemm })
          .then(({ instance }) => accept(instance)).catch(reject);
        return {};
      }
    };
    importScripts("bergamot-translator-worker.js");
  });
  service = new Module.BlockingService({ cacheSize: 0 });
}

function loadTranslationModel({ from, to }, { model: weights, shortlist, vocabs }) {
  if (!service || model) throw new Error("Worker requires one model after initialization");
  const buffers = [weights, shortlist, ...vocabs];
  if ((vocabs.length !== 1 && vocabs.length !== 2) ||
      !buffers.every(buffer => buffer instanceof ArrayBuffer && buffer.byteLength > 0)) {
    throw new Error("Incomplete translation model");
  }
  const handles = [];
  const list = new Module.AlignedMemoryList();
  try {
    for (const [index, buffer] of buffers.entries()) {
      const handle = new Module.AlignedMemory(buffer.byteLength, index === 0 ? 256 : 64);
      handles.push(handle);
      handle.getByteArrayView().set(new Uint8Array(buffer));
      if (index >= 2) list.push_back(handle);
    }
    // The native constructor moves the contents into the model. JS still
    // owns the empty AlignedMemory wrappers and their pointer vector.
    model = new Module.TranslationModel(modelConfig, handles[0], handles[1], list, null);
    sourceLanguage = from;
    targetLanguage = to;
  } finally {
    list.delete();
    for (const handle of handles) handle.delete();
  }
}

function translate({ models, texts }) {
  if (!model || models.length !== 1 || models[0].from !== sourceLanguage || models[0].to !== targetLanguage) {
    throw new Error("Requested model has not been loaded");
  }
  const input = new Module.VectorString();
  const options = new Module.VectorResponseOptions();
  let responses;
  try {
    for (const { text, html } of texts) {
      input.push_back(text);
      options.push_back({ html: html === true, alignment: false, qualityScores: false });
    }
    responses = service.translate(model, input, options);
    return texts.map((_, index) => {
      const response = responses.get(index);
      try {
        return { target: { text: response.getTranslatedText() } };
      } finally {
        response.delete();
      }
    });
  } finally {
    responses?.delete();
    options.delete();
    input.delete();
  }
}

self.onmessage = async ({ data: { id, name, args } }) => {
  try {
    let result;
    switch (name) {
      case "initialize": await initialize(); break;
      case "loadTranslationModel": loadTranslationModel(...args); break;
      case "translate": result = translate(...args); break;
      default: throw new Error("Unknown translation worker operation");
    }
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: { name: error.name || "Error", message: error.message || String(error) } });
  }
};
