const GHESelection = (() => {
  "use strict";

  const maxBytes = 32 * 1024 * 1024;
  const sizeLimit = "Select up to 1,000 files totaling at most 32 MiB per download.";

  async function readBytes(response, limit, limitMessage, reserve = () => {}) {
    const reader = response.body.getReader();
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > limit) throw new Error(limitMessage);
        reserve(value.length);
        chunks.push(value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }

  function isLfsPointer(bytes) {
    const pointer = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n(?:ext-[^\n]*\n)*oid sha256:[0-9a-f]{64}\r?\nsize \d+\s*$/;
    return bytes.length <= 1024 && pointer.test(new TextDecoder().decode(bytes));
  }

  async function readFile(base, file, signal, reserve) {
    const url = base + file.path.split("/").map(encodeURIComponent).join("/");
    const timeout = AbortSignal.timeout(30000);
    try {
      const response = await fetch(url, {
        credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
        signal: AbortSignal.any([signal, timeout])
      });
      if (response.status !== 200) {
        throw new Error("GitHub could not provide " + file.path + " (HTTP " + response.status + ").");
      }
      const mismatch = "The contents of " + file.path + " do not match this revision.";
      const bytes = await readBytes(response, file.size ?? maxBytes, file.sha ? mismatch : sizeLimit, reserve);
      // The GitHub directory page pins the revision. The REST tree also supplies each blob's hash and size.
      if (file.sha) {
        if (bytes.length !== file.size) throw new Error(mismatch);
        const header = new TextEncoder().encode("blob " + bytes.length + "\0");
        const object = new Blob([header, bytes]);
        const digest = await crypto.subtle.digest("SHA-1", await object.arrayBuffer());
        const sha = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        if (sha !== file.sha) throw new Error(mismatch);
      }
      if (isLfsPointer(bytes)) {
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
      result = await (globalThis.browser ?? globalThis.chrome).runtime.sendMessage({ ...selection, type: "selected-download" });
    } catch {
      // An open tab can lose its background connection after an extension update.
    }
    signal.throwIfAborted();
    if (!result || result.webFallback) {
      try { result = await GHEWeb.selectedFiles(selection, signal); }
      catch (error) {
        signal.throwIfAborted();
        throw new Error(error.name === "TimeoutError" ? "GitHub took too long to list this selection. Try again." :
          error instanceof TypeError ? "Could not read this selection from GitHub. Check your connection and try again." :
          error.message);
      }
    }
    signal.throwIfAborted();
    if (result?.error) throw new Error(result.error);
    if (!Array.isArray(result?.files) || !result.files.length) {
      throw new Error("GitHub did not return any files for this selection.");
    }

    const { owner, repo, path, kind } = selection;
    const base = "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" + result.revision + "/";
    const files = result.files;
    const start = path.lastIndexOf("/") + 1;
    const name = path.slice(start);
    const entries = new Array(files.length);
    const group = new AbortController();
    const transfer = AbortSignal.any([signal, group.signal]);
    let next = 0;
    let finished = 0;
    let transferred = 0;
    function reserve(count) {
      transferred += count;
      if (transferred > maxBytes) throw new Error(sizeLimit);
    }
    async function worker() {
      while (next < files.length) {
        transfer.throwIfAborted();
        const index = next++;
        const file = files[index];
        const bytes = await readFile(base, file, transfer, reserve);
        transfer.throwIfAborted();
        entries[index] = { name: file.path.slice(start), bytes };
        finished++;
        if (files.length > 1) onProgress(globalThis.GHELabels.files + " (" + finished + "/" + files.length + ")…");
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

  return { download, save, readBytes, isLfsPointer };
})();
