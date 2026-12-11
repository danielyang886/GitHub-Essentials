import { chromium } from "/__TOOLS__/node_modules/playwright-core/index.mjs";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const initial = "https://github.com/js-primer/js-primer";
const folder = await mkdtemp(join(tmpdir(), "ghe-desktop-"));
const binary = process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" :
  "/usr/bin/google-chrome";
const proc = spawn(binary, [
  "--headless=new", "--no-sandbox", "--no-first-run", "--no-default-browser-check",
  "--enable-unsafe-extension-debugging", "--disable-features=DisableLoadExtensionCommandLineSwitch",
  "--disable-sync", "--remote-debugging-port=0", "--user-data-dir=" + folder, "--window-size=1250,860"
], { stdio: "ignore" });
let browser;
const evidence = { platform:process.platform, architecture:process.arch };
try {
  for (let index=0;index<70&&!browser;index++) {
    try {
      const port=(await readFile(join(folder,"DevToolsActivePort"),"utf8")).split("\n")[0];
      browser=await chromium.connectOverCDP("http://127.0.0.1:"+port,{timeout:1500});
    } catch { await wait(250); }
  }
  assert(browser, "Chrome CDP connection unavailable");
  evidence.browser=browser.version();
  const context=browser.contexts()[0];
  const admin=context.pages()[0] || await context.newPage();
  await admin.goto("chrome://extensions/");
  await admin.evaluate(()=>chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode:true}));
  const cdp=await browser.newBrowserCDPSession();
  const {id}=await cdp.send("Extensions.loadUnpacked",{path:resolve("src")});
  const page=await context.newPage();
  const goto=url=>page.goto(url,{waitUntil:"commit",timeout:60000});
  await goto(initial);
  const panel=page.locator("#ghe-site-translation");
  await panel.locator("summary").click({timeout:25000});
  await panel.locator("select").selectOption("en");
  evidence.languages=await panel.locator("option").count();
  assert.equal(evidence.languages,17);
  const intro=page.locator("article.markdown-body p").first();
  evidence.original=await intro.textContent();
  assert.match(evidence.original, /ECMAScript 2015以降/u);
  await panel.getByRole("button",{name:"Translate",exact:true}).click();
  await page.waitForFunction(()=>/introduction to JavaScript/i.test(document.querySelector("article.markdown-body p")?.textContent), null,{timeout:150000});
  evidence.translated=await intro.textContent();
  await panel.getByRole("button",{name:"Show original"}).click();
  await page.waitForFunction(text=>document.querySelector("article.markdown-body p")?.textContent===text,evidence.original);
  evidence.restored=true;
  evidence.searchResponses=[];
  page.on("response", response => {
    let url;
    try { url=new URL(response.url()); } catch { return; }
    if(url.origin==="https://github.com" && url.pathname==="/search") {
      evidence.searchResponses.push({q:url.searchParams.get("q"),status:response.status()});
    }
  });
  const search="https://github.com/search?"+new URLSearchParams({q:"task queue",type:"repositories"});
  await goto(search);
  await page.locator("#ghe-cross-language-toggle").click({timeout:25000});
  await page.locator("[data-ghe-search-list]").waitFor({timeout:30000}).catch(() => {});
  evidence.searchStatus=await page.locator(".ghe-search-status").allTextContents();
  evidence.searchCount=await page.locator("[data-ghe-search-row]").count();

  await goto("https://github.com/octocat/Hello-World");

  const [readme]=await Promise.all([
    page.waitForEvent("download",{timeout:40000}),
    page.getByRole("button",{name:"Download file: README",exact:true}).first().click()
  ]);
  assert.equal(readme.suggestedFilename(),"README");
  assert.match(await readFile(await readme.path(),"utf8"),/Hello World/i);
  evidence.download=readme.suggestedFilename();
  console.log(JSON.stringify(evidence));
  assert(evidence.searchCount>0, "Additional GitHub search results did not render");
} catch(error) {
  evidence.error=String(error.stack);
  throw error;
} finally {
  await writeFile(process.env.RUNNER_TEMP+"/chrome-evidence.json",JSON.stringify(evidence,null,2));
  await browser?.close().catch(()=>{});
  proc.kill();
}

