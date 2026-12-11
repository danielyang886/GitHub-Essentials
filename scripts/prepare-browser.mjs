import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [browser] = process.argv.slice(2);
if (browser !== "firefox" && browser !== "safari") {
  throw new Error("Specify firefox or safari.");
}

const root = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const source = join(root, "src");
const dist = join(root, "dist");
const destination = join(dist, browser);
const manifest = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));

manifest.background = { scripts: [manifest.background.service_worker] };
manifest.permissions = manifest.permissions.filter(permission => permission !== "offscreen");
if (browser === "safari") {
  // The native WebKit event page delivers extension messages with this entry type.
  manifest.background.type = "module";
} else {
  manifest.browser_specific_settings = {
    gecko: {
      id: "github-essentials@danielyang886.github.io",
      strict_min_version: "140.0",
      data_collection_permissions: { required: ["searchTerms"] }
    }
  };
}

await mkdir(dist, { recursive: true });
if (await realpath(dist) !== dist) throw new Error("dist must be within this checkout.");
const existing = await lstat(destination).catch(error => {
  if (error.code !== "ENOENT") throw error;
});
if (existing) {
  if (!existing.isDirectory() || existing.isSymbolicLink() || await realpath(destination) !== destination) {
    throw new Error("The package directory must be within dist.");
  }
  await rm(destination, { recursive: true });
}
await cp(source, destination, { recursive: true });
await writeFile(join(destination, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(destination);
