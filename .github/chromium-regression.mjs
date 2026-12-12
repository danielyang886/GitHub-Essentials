import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const { chromium } = await import(pathToFileURL(process.env.GHE_PLAYWRIGHT).href);
const executable = process.env.GHE_BROWSER_BIN;
const label = process.env.GHE_BROWSER_NAME || "chrome";
const extension = resolve(process.env.GHE_TEST_EXTENSION || "src");
const evidence = { label, executable, platform: process.platform, arch: process.arch, responses: [] };
const profiles = process.env.GHE_PROFILES || tmpdir();
await mkdir(profiles, {recursive:true});
const profile = await mkdtemp(join(profiles, label + "-"));
const appUrl = "https://github.com/pallets/click";
const flags = [
  "--no-first-run", "--no-default-browser-check", "--disable-search-engine-choice-screen",
  "--enable-unsafe-extension-debugging", "--disable-features=DisableLoadExtensionCommandLineSwitch",
  "--user-data-dir=" + profile, "--remote-debugging-port=0", "--no-proxy-server", "--window-size=1250,850"
];
if (process.env.GHE_HEADLESS === "1") flags.push("--headless=new");
if (process.platform === "linux") flags.push("--no-sandbox");
flags.push(process.env.GHE_PWA === "1" ? "--app=" + appUrl : "about:blank");
const child = spawn(executable, flags, {stdio:"ignore", windowsHide:true});
let browser;
try {
  let port;
  for (let round=0; round<170 && !port; round++) {
    try {
      const value = (await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];
      if ((await fetch("http://127.0.0.1:" + value + "/json/version",{signal:AbortSignal.timeout(500)})).ok) port=value;
    } catch {}
    if (!port) await wait(150);
  }
  assert(port, "DevTools server was unavailable");
  browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  evidence.version = browser.version();
  const context = browser.contexts()[0];
  const cdp = await browser.newBrowserCDPSession();
  const installed = await cdp.send("Extensions.loadUnpacked",{path:extension});
  evidence.extensionId = installed.id;
  const page = await context.newPage();
  await page.setViewportSize({ width: 1250, height: 850 });
  page.on("response", response => {
    const url = new URL(response.url());
    if (url.origin === "https://github.com" && url.pathname === "/search") {
      evidence.responses.push({ status:response.status(), q:url.searchParams.get("q"), sort:url.searchParams.get("s"),
        order:url.searchParams.get("o"), p:url.searchParams.get("p") });
    }
  });

  const errorsPage = await context.newPage();
  await errorsPage.goto("chrome://extensions/").catch(()=>{});
  evidence.manifest = await errorsPage.evaluate(async id => {
    if (!globalThis.chrome?.developerPrivate?.getExtensionsInfo) return null;
    const all = await new Promise(done => chrome.developerPrivate.getExtensionsInfo({includeDisabled:true, includeTerminated:true}, done));
    const info = all
      .find(item => item.id === id);
    return info ? {version:info.version, warnings:info.installWarnings, manifestErrors:info.manifestErrors,
      runtimeErrors:info.runtimeErrors, state:info.state, views:info.views} : null;
  }, installed.id).catch(()=>null);
  await errorsPage.close();
  assert.equal(evidence.manifest?.warnings?.length || 0, 0);
  assert.equal(evidence.manifest?.manifestErrors?.length || 0, 0);

  await page.goto("https://github.com/octocat/Hello-World");
  const downloadSelector = 'button[aria-label="Download file: README"]:visible';
  await page.locator(downloadSelector).first().waitFor({timeout:20000});
  assert.equal(await page.locator("#ghe-site-translation").count(), 0);
  const downloadRequests = [];
  function recordDownloadResponse(response) {
    const { hostname, pathname } = new URL(response.url());
    if (["api.github.com", "raw.githubusercontent.com"].includes(hostname) && pathname.includes("/octocat/Hello-World/")) {
      downloadRequests.push({ hostname, pathname, status: response.status() });
    }
  }
  context.on("response", recordDownloadResponse);
  try {
    const [file] = await Promise.all([
      page.waitForEvent("download", { timeout: 65000 }),
      page.locator(downloadSelector).first().click()
    ]);
    assert.equal(file.suggestedFilename(), "README");
    assert.match(await readFile(await file.path(), "utf8"), /Hello World/i);
    evidence.download = file.suggestedFilename();
  } catch (error) {
    evidence.downloadError = String(error.message);
    evidence.downloadStatus = await page.locator(".ghe-selection-notice [role=status]").allTextContents();
  } finally {
    context.off("response", recordDownloadResponse);
    evidence.downloadRequests = downloadRequests;
  }

  if (process.platform === "win32") {
    await page.goto("https://github.com/peco/peco/releases/latest");
    const [zip] = await Promise.all([page.waitForEvent("download",{timeout:28000}),page.locator("#ghe-quick-download").click()]);
    assert.match(zip.suggestedFilename(), /windows.*(amd64|x64).*\.zip/i);
    assert.equal((await readFile(await zip.path())).subarray(0,2).toString(),"PK");
    evidence.release = zip.suggestedFilename();
    await page.goto("https://github.com/pallets/click/tree/8.1.7/examples");
    const folder = page.getByRole("button",{name:"Download folder: complex",exact:true}).first();
    const [directory] = await Promise.all([page.waitForEvent("download",{timeout:32000}),folder.click()]);
    assert.equal(directory.suggestedFilename(),"complex.zip");
    assert.equal((await readFile(await directory.path())).subarray(0,2).toString(),"PK");
    evidence.folder=directory.suggestedFilename();
  }
  if (process.env.GHE_PWA === "1") {
    const app = context.pages().find(p => p !== page && p.url().startsWith(appUrl));
    assert(app,"Standalone browser window was unavailable");
    await app.reload();
    await app.locator("#ghe-history-navigation").waitFor({timeout:20000});
    const history = app.locator("#ghe-history-navigation");
    assert(await history.getByRole("button",{name:"Go back"}).isDisabled());
    const issues = app.locator('a[href="/pallets/click/issues"]:visible').first();
    await issues.click();
    await app.waitForURL(/\/issues/);
    await history.getByRole("button",{name:"Go back"}).click();
    await app.waitForURL(appUrl);
    await history.getByRole("button",{name:"Go forward"}).click();
    await app.waitForURL(/\/issues/);
    evidence.pwa = true;
  }
  const query = process.env.GHE_QUERY || "task queue in:description stars:>=5";
  const url = "https://github.com/search?" + new URLSearchParams({q:query,type:"repositories",s:"stars",o:"desc"});
  await page.goto(url);
  const toggle = page.locator("#ghe-cross-language-toggle");
  await toggle.waitFor({timeout:20000});
  assert.equal(await toggle.getAttribute("aria-pressed"),"false");
  const began = performance.now();
  await toggle.click();
  await page.waitForFunction(() =>
    document.querySelectorAll("[data-ghe-search-row]").length > 0 ||
    (document.querySelector(".ghe-search-status")?.textContent || "").includes("limiting"),{},{timeout:105000});
  evidence.searchMs = Math.round(performance.now()-began);
  evidence.search = await page.locator("[data-ghe-search-row] h3 a").evaluateAll(items=>items.map(item=>item.getAttribute("href")));
  evidence.status = await page.locator(".ghe-search-status:not([hidden])").allTextContents();
  assert(evidence.search.length > 0, JSON.stringify({status:evidence.status,responses:evidence.responses}));
  assert.equal(new Set(evidence.search.map(path=>path.toLowerCase())).size,evidence.search.length);
  assert(evidence.responses.every(item => item.status !== 200 || item.q.includes("in:description stars:>=5")));
  await toggle.click();
  await page.waitForFunction(() => !document.querySelector("[data-ghe-search-row]"));
  await page.reload();
  await toggle.waitFor({timeout:20000});
  assert.equal(await toggle.getAttribute("aria-pressed"),"false");
  evidence.reload = true;
  console.log(JSON.stringify(evidence));
  assert.equal(evidence.download, "README", evidence.downloadError);
} catch (error) {
  evidence.error = String(error.stack || error);
  throw error;
} finally {
  await writeFile(process.env.GHE_EVIDENCE, JSON.stringify(evidence,null,2));
  await browser?.close().catch(()=>{});
  child.kill();
}
