# Bergamot translation runtime

This directory contains two unmodified runtime artifacts from the published `@browsermt/bergamot-translator` 0.4.9 package. Its SHA-256 is `9011be93222d839d7448ffdf00549d53ce8f541fd782ffc79779d1756397c41f`. [Package metadata](https://registry.npmjs.org/@browsermt/bergamot-translator/0.4.9) · [Source archive on npm](https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz)

| File | SHA-256 |
| --- | --- |
| bergamot-translator-worker.js | `748b2418418a2ffc6e70721aeb10098d8e6fb589ea156b91f4ae8bc3490d8f7a` |
| bergamot-translator-worker.wasm | `95a2b58dd6773bf1b3f345d71f9149928b9f75f4ec9c9064c0b3e42c298671b2` |

The generated JavaScript identifies the compiled engine as `v0.4.5+4917c11`. The engine's C++ sources, build instructions and pinned submodules are available at that revision. The npm package records its own source revision as `8cc5d049` and its build configuration specifies Emscripten 3.1.8. [Engine source](https://github.com/browsermt/bergamot-translator/tree/4917c1124e394acd8deb78100b7c81a69999ffe8) · [Package source](https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98/wasm/module)

`translator-worker.js` is the source of this extension's adapted MPL-2.0 Worker. It loads the packaged engine, accepts one language pair per Worker, translates plain text or aligned HTML, and releases native handles after use. The attached license file reproduces the Bergamot license and notices for its component libraries and build runtime. [Upstream Worker source](https://github.com/browsermt/bergamot-translator/blob/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98/wasm/module/worker/translator-worker.js) · [Licenses and notices](LICENSES.txt)

The extension downloads pinned, compressed language data from the public Mozilla Translations model registry. Mozilla publishes the model files under MPL-2.0. The extension verifies the uncompressed weights, vocabularies and shortlist against the digests in its bundled manifest. [Model source and license](https://github.com/mozilla/translations#firefox-translations) · [Mozilla model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json)
