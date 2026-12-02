import { openLocalTranslator } from "./local.js";
import { modelPacks } from "./packs.js";

const form = document.querySelector("form");
const direction = document.querySelector("#direction");
const source = document.querySelector("#source");
const submit = document.querySelector("#translate");
const cancel = document.querySelector("#cancel");
const status = document.querySelector("#status");
const result = document.querySelector("#result");
const contextFields = Array.from(document.querySelectorAll("#context input, #context textarea"));
let session;
let request;

function setBusy(busy) {
  source.readOnly = busy;
  direction.disabled = busy;
  for (const field of contextFields) field.readOnly = busy;
  submit.disabled = busy;
  cancel.hidden = !busy;
}

function release() {
  request?.abort();
  session?.destroy();
  session = undefined;
}

function clearResult() {
  status.textContent = "";
  result.textContent = "";
}

direction.addEventListener("change", () => {
  release();
  clearResult();
  updateSize();
});
for (const field of contextFields) field.addEventListener("input", clearResult);
source.addEventListener("input", clearResult);
cancel.addEventListener("click", () => request?.abort());
window.addEventListener("pagehide", release);

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (request) return;
  clearResult();
  if (!source.value.trim()) {
    status.textContent = "请输入要翻译的原文。";
    source.focus();
    return;
  }
  const from = direction.value;
  const to = from === "en" ? "zh" : "en";
  request = new AbortController();
  const { signal } = request;
  setBusy(true);
  try {
    if (!session) {
      status.textContent = "正在准备本地翻译，首次下载可能需要几分钟。";
      session = await openLocalTranslator(from, to, { signal, onProgress(fraction) {
        if (!signal.aborted) status.textContent = `正在准备本地翻译（${Math.round(fraction * 100)}%）…`;
      } });
    }
    signal.throwIfAborted();
    status.textContent = "正在本机翻译…";
    const context = Object.fromEntries(contextFields.map(field => [field.id, field.value]));
    const translation = await session.translate(source.value, { signal, context });
    signal.throwIfAborted();
    result.lang = to;
    result.textContent = translation;
    status.textContent = "翻译完成。";
  } catch (error) {
    if (error.name !== "DataError") {
      session?.destroy();
      session = undefined;
    }
    if (signal.aborted) status.textContent = "已取消，可以重试。";
    else if (error.name === "DataError") {
      status.textContent = "模型未能从语境中可靠分离所选文字。请扩大选区或调整前后文重试。";
    } else if (error.name === "QuotaExceededError") {
      status.textContent = "语言包存储空间不足。请释放磁盘空间后重试。";
    } else {
      status.textContent = "本地翻译未完成。请检查语言包下载网络和可用磁盘空间，然后重试。";
    }
  } finally {
    request = undefined;
    setBusy(false);
  }
});

function updateSize() {
  const pack = modelPacks[direction.value === "en" ? "en-zh" : "zh-en"];
  const size = pack.downloadBytes;
  document.querySelector("#size").textContent =
    `首次使用此方向约需下载 ${(size / 1e6).toFixed(1)} MB，准备完成后可离线翻译。`;
}
updateSize();

const tab = new URL(location.href).searchParams.get("tab");
if (tab && /^\d+$/.test(tab)) {
  try {
    const selected = await chrome.tabs.sendMessage(Number(tab), { type: "ghe-translation-selection" });
    if (selected?.text) {
      source.value = selected.text;
      direction.value = /\p{Script=Han}/u.test(selected.text) ? "zh" : "en";
      for (const field of contextFields) field.value = selected.context[field.id] || "";
      document.querySelector("#context").open = true;
      updateSize();
    } else {
      status.textContent = "请在 GitHub 页面选中一段文字后再点击扩展图标，也可在这里输入。";
    }
  } catch {
    status.textContent = "请打开或刷新 GitHub 页面后选中文字，也可在这里输入。";
  }
}
