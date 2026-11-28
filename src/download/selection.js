const GHESelection = (() => {
  "use strict";

  async function readFile(base, file, signal) {
    const url = base + file.path.split("/").map(encodeURIComponent).join("/");
    const timeout = AbortSignal.timeout(30000);
    try {
      const response = await fetch(url, {
        credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
        signal: AbortSignal.any([signal, timeout])
      });
      if (!response.ok) {
        throw new Error("GitHub could not provide " + file.path + " (HTTP " + response.status + ").");
      }
      // Raw responses can be chunked or compressed. Bound the decoded bytes by the Git tree size.
      const bytes = new Uint8Array(file.size);
      const reader = response.body.getReader();
      let offset = 0;
      const mismatch = "The contents of " + file.path + " do not match this revision.";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.length > bytes.length - offset) {
          await reader.cancel();
          throw new Error(mismatch);
        }
        bytes.set(value, offset);
        offset += value.length;
      }
      if (offset !== bytes.length) throw new Error(mismatch);
      const header = new TextEncoder().encode("blob " + bytes.length + "\0");
      const object = new Blob([header, bytes]);
      const digest = await crypto.subtle.digest("SHA-1", await object.arrayBuffer());
      const sha = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (sha !== file.sha) throw new Error(mismatch);
      const lfsPointer = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n(?:ext-[^\n]*\n)*oid sha256:[0-9a-f]{64}\r?\nsize \d+\s*$/;
      if (bytes.length <= 1024 && lfsPointer.test(new TextDecoder().decode(bytes))) {
        throw new Error(file.path + " is stored in Git LFS. Use the file’s GitHub download instead.");
      }
      return bytes;
    } catch (error) {
      signal.throwIfAborted();
      if (timeout.aborted) throw new Error("GitHub took too long to send " + file.path + ". Try again.");
      if (error instanceof TypeError) throw new Error("Could not read " + file.path + " from GitHub. Check your connection or try again later.");
      throw error;
    }
  }

  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.dataset.turbo = "false";
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function download(selection, signal, onProgress) {
    signal.throwIfAborted();
    let result;
    try {
      result = await chrome.runtime.sendMessage({ ...selection, type: "selected-download" });
    } catch {
      throw new Error("Could not reach the extension. Refresh this GitHub page and try again.");
    }
    signal.throwIfAborted();
    if (result?.error) throw new Error(result.error);
    if (!Array.isArray(result?.files) || !result.files.length) {
      throw new Error("GitHub did not return any files for this selection.");
    }

    const { owner, repo, commit, path, kind } = selection;
    const base = "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" + commit + "/";
    const files = result.files;
    const start = path.lastIndexOf("/") + 1;
    const name = path.slice(start);
    const entries = new Array(files.length);
    const group = new AbortController();
    const transfer = AbortSignal.any([signal, group.signal]);
    let next = 0;
    let finished = 0;
    async function worker() {
      while (next < files.length) {
        transfer.throwIfAborted();
        const index = next++;
        const file = files[index];
        const bytes = await readFile(base, file, transfer);
        transfer.throwIfAborted();
        entries[index] = { name: file.path.slice(start), bytes };
        finished++;
        if (files.length > 1) onProgress("Preparing files (" + finished + "/" + files.length + ")…");
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(files.length, 4) }, worker));
      signal.throwIfAborted();
      if (kind === "file") {
        save(new Blob([entries[0].bytes], { type: "application/octet-stream" }), name);
      } else {
        save(GHEZip.create(entries), name + ".zip");
      }
    } finally {
      group.abort();
    }
  }

  return { download, save };
})();
