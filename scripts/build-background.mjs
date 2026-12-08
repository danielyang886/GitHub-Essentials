import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../", import.meta.url);
const outputPath = "src/background.js";
const manifest = JSON.parse(await readFile(new URL("src/manifest.json", root), "utf8"));
if (manifest.background?.service_worker !== "background.js" || manifest.background.type !== "module") {
  throw new Error("The manifest must register the bundled background.js as a module service worker.");
}

const built = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ["src/background-entry.js"],
  outfile: outputPath,
  bundle: true,
  format: "esm",
  platform: "browser",
  charset: "utf8",
  banner: { js: "// Generated from src/background-entry.js. Run npm run build:background." },
  metafile: true,
  write: false
});

if (built.outputFiles.length !== 1 || built.metafile.outputs[outputPath]?.imports.length !== 0) {
  throw new Error("The browser must be able to load the background worker from a single script.");
}

const output = new URL(outputPath, root);
const { text } = built.outputFiles[0];
if (process.argv.includes("--check")) {
  const installed = await readFile(output, "utf8");
  if (installed.replace(/\r\n/g, "\n") !== text) {
    throw new Error("The background worker is out of date. Run npm run build:background.");
  }
  console.log("Background worker matches the source and has no module imports.");
} else {
  await writeFile(output, text);
}
