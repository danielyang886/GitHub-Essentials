(() => {
  const { enabledKey } = globalThis.gheSearchScope;
  const button = document.getElementById("ghe-enable-search");
  const status = document.getElementById("ghe-enable-status");

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await chrome.storage.local.set({ [enabledKey]: true });
      status.textContent = "Preview enabled. Return to GitHub and submit a repository search.";
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
})();
