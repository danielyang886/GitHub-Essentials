(() => {
  const { enabledKey, localPermission } = globalThis.gheSearchScope;
  const button = document.getElementById("ghe-connect-translator");
  const status = document.getElementById("ghe-connect-status");

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      if (!(await chrome.permissions.request({ origins: [localPermission] }))) {
        status.textContent = "Local translator permission was declined. The preview is off.";
        return;
      }
      await chrome.storage.local.set({ [enabledKey]: true });
      status.textContent = "Preview enabled. Return to GitHub and submit a repository search.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
})();
