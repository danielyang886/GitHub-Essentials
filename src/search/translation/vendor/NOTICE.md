# Bergamot translation runtime

This directory contains two unmodified runtime artifacts from the published `@browsermt/bergamot-translator` 0.4.9 package. Its SHA-256 is `9011be93222d839d7448ffdf00549d53ce8f541fd782ffc79779d1756397c41f`. [Package metadata](https://registry.npmjs.org/@browsermt/bergamot-translator/0.4.9) · [Source archive on npm](https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz)

| File | SHA-256 |
| --- | --- |
| bergamot-translator-worker.js | `748b2418418a2ffc6e70721aeb10098d8e6fb589ea156b91f4ae8bc3490d8f7a` |
| bergamot-translator-worker.wasm | `95a2b58dd6773bf1b3f345d71f9149928b9f75f4ec9c9064c0b3e42c298671b2` |

The generated JavaScript identifies the compiled engine as `v0.4.5+4917c11`. The engine's C++ sources, build instructions and pinned submodules are available at that revision. The npm package records its own source revision as `8cc5d049` and its build configuration specifies Emscripten 3.1.8. [Engine source](https://github.com/browsermt/bergamot-translator/tree/4917c1124e394acd8deb78100b7c81a69999ffe8) · [Package source](https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98/wasm/module)

`translator-worker.js` is the source of this extension's adapted MPL-2.0 Worker. It loads the packaged engine and one language model per Worker, translates plain text, and releases native handles after use. The attached license file reproduces the Bergamot license and notices for its component libraries and build runtime. [Upstream Worker source](https://github.com/browsermt/bergamot-translator/blob/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98/wasm/module/worker/translator-worker.js) · [Licenses and notices](LICENSES.txt)

## Mozilla translation model files

The extension includes the original compressed model weights, shortlists and vocabularies from Mozilla Translations, which distributes these files under MPL-2.0. Each filename below is relative to `models/`. The two directories correspond to `models/en-zh/llmaat_finetune10M_qe8_f2_ByQcSxGXQRqGi-UTxYE43g/exported/` and `models/zh-en/cjk_icu_base_LQeOIbF7Sbq3XA8lsRPotw/exported/` in the registry's storage bucket, respectively. The extension reads these files from its installation directory. [Model source and license](https://github.com/mozilla/translations#firefox-translations) · [Mozilla model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json) · [MPL-2.0 text](LICENSES.txt)

| File | SHA-256 (gzip) |
| --- | --- |
| `en-zh/model.enzh.intgemm.alphas.bin.gz` | `7f255403b3bb2502f08ac4d5ca397a8a5a13f899d2f2e987a4934e089d241d16` |
| `en-zh/srcvocab.enzh.spm.gz` | `7846e3c236388390f4e5d321f8413d67f34c1bab5f066165eeb673bfd07607cc` |
| `en-zh/trgvocab.enzh.spm.gz` | `4d641ce165b1f8478ee2ffb5149d2d46fab3779dc8fa1e9b97f9af1d2206c091` |
| `en-zh/lex.50.50.enzh.s2t.bin.gz` | `806f75821c0b838f4a8f4afe5bab3db8289cb7e5187753ba04c3bceadd75687a` |
| `zh-en/lex.50.50.zhen.s2t.bin.gz` | `b1bef5f75f5068877afdb2db0eeb670129165976bfa2af4889928f59c264b7b9` |
| `zh-en/vocab.zhen.spm.gz` | `fd0cc08ddcbe480e3be06e6a86cb8aaf75f946263a5d9fc7d2773a197990cfb2` |
| `zh-en/model.zhen.intgemm.alphas.bin.gz` | `820f50dc36b1e25c97208fff0470bae7fda62bd6f371c4c4bf94947a9de58497` |
