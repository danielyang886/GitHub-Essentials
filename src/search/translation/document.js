import { bilingualScript } from "./language.mjs";

let queue = Promise.resolve();

function runWorker(direction, texts) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("./vendor/translator-worker.js");
    const timeout = setTimeout(() => finish(reject, new Error("Translation timed out.")), 20000);

    function finish(callback, result) {
      clearTimeout(timeout);
      worker.terminate();
      callback(result);
    }

    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, data.texts);
    };
    worker.onerror = () => finish(reject, new Error("Translation worker failed."));
    worker.onmessageerror = () => finish(reject, new Error("Invalid translation response."));
    worker.postMessage({ direction, texts });
  });
}

async function translate(source, texts) {
  if (source !== "en" && source !== "zh-Hans") return {};
  const target = source === "en" ? "zh-Hans" : "en";
  const outputs = await runWorker(source === "en" ? "en-zh" : "zh-en", texts);
  if (bilingualScript(outputs.join(" ")) !== target) return {};
  return { translation: { source, target, texts: outputs } };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== "ghe-translate-on-device" || sender.id !== chrome.runtime.id || sender.tab) return false;
  const job = queue.then(() => translate(message.source, message.texts));
  queue = job.then(() => {}, () => {});
  job.then(reply, () => reply({ failed: true }));
  return true;
});
