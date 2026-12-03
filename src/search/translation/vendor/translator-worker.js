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

const modelFiles = {
  "en-zh": [
    "model.enzh.intgemm.alphas.bin.gz",
    "lex.50.50.enzh.s2t.bin.gz",
    "srcvocab.enzh.spm.gz",
    "trgvocab.enzh.spm.gz"
  ],
  "zh-en": [
    "model.zhen.intgemm.alphas.bin.gz",
    "lex.50.50.zhen.s2t.bin.gz",
    "vocab.zhen.spm.gz"
  ]
};

async function initialize() {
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
}

async function loadModel(direction) {
  const files = modelFiles[direction];
  if (!files) throw new Error("Unsupported translation direction");
  const handles = [];
  const list = new Module.AlignedMemoryList();
  try {
    for (const [index, file] of files.entries()) {
      const response = await fetch(`models/${direction}/${file}`);
      if (!response.ok || !response.body) throw new Error("Could not load the packaged translation model");
      const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
      const buffer = await new Response(stream).arrayBuffer();
      const handle = new Module.AlignedMemory(buffer.byteLength, index === 0 ? 256 : 64);
      handles.push(handle);
      handle.getByteArrayView().set(new Uint8Array(buffer));
      if (index >= 2) list.push_back(handle);
    }
    // The native constructor moves the contents into the model. JS still
    // owns the empty AlignedMemory wrappers and their pointer vector.
    return new Module.TranslationModel(modelConfig, handles[0], handles[1], list, null);
  } finally {
    list.delete();
    for (const handle of handles) handle.delete();
  }
}

function translate(service, model, texts) {
  const input = new Module.VectorString();
  const options = new Module.VectorResponseOptions();
  let responses;
  try {
    for (const text of texts) {
      input.push_back(text);
      options.push_back({ html: false, alignment: false, qualityScores: false });
    }
    responses = service.translate(model, input, options);
    return texts.map((_, index) => {
      const response = responses.get(index);
      try {
        return response.getTranslatedText();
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

self.onmessage = async ({ data: { direction, texts } }) => {
  let service;
  let model;
  try {
    await initialize();
    model = await loadModel(direction);
    service = new Module.BlockingService({ cacheSize: 0 });
    self.postMessage({ texts: translate(service, model, texts) });
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  } finally {
    model?.delete();
    service?.delete();
  }
};
