import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("src/manifest.json", root), "utf8"));
if (manifest.background?.service_worker !== "background.js" ||
    manifest.background.scripts?.join() !== "background.js" || manifest.background.type !== "module") {
  throw new Error("The manifest must register the bundled background for workers and background pages.");
}

for (const [entry, outputPath] of [
  ["src/background-entry.js", "src/background.js"],
  ["src/search/page.mjs", "src/search/content.js"]
]) {
  const built = await build({
    absWorkingDir: fileURLToPath(root),
    entryPoints: [entry],
    outfile: outputPath,
    bundle: true,
    format: "iife",
    platform: "browser",
    charset: "utf8",
    banner: { js: "// Generated from " + entry + ". Run npm run build:background." },
    metafile: true,
    write: false
  });
  if (built.outputFiles.length !== 1 || built.metafile.outputs[outputPath]?.imports.length !== 0) {
    throw new Error(outputPath + " must be loadable without module imports.");
  }

  const output = new URL(outputPath, root);
  const { text } = built.outputFiles[0];
  if (process.argv.includes("--check")) {
    const installed = await readFile(output, "utf8");
    if (installed.replace(/\r\n/g, "\n") !== text) {
      throw new Error(outputPath + " is out of date. Run npm run build:background.");
    }
    console.log(outputPath + " matches the source and has no module imports.");
  } else {
    await writeFile(output, text);
  }
}
