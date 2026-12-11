import { cancelQueryTranslations, queueQueryTranslation } from "./engine.js";

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || !message) return false;
  if (message.type === "ghe-cancel-translation") {
    cancelQueryTranslations();
    return false;
  }
  if (message.type !== "ghe-translate-on-device") return false;
  queueQueryTranslation(message, ready => {
    if (message.progress) {
      void chrome.runtime.sendMessage({ type: "ghe-translation-progress", ...message.progress,
        ready, total: message.targets.length - 1 }).catch(() => {});
    }
  }).then(reply, () => reply({ failed: true }));
  return true;
});
