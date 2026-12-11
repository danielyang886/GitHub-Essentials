import net from "node:net";
import assert from "node:assert/strict";
import {execFileSync, spawn} from "node:child_process";
import {resolve} from "node:path";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";
const profile=resolve(process.env.RUNNER_TEMP,"ghe-ff-"+Date.now());
await mkdir(profile);
const marionettePort=28442;
await writeFile(resolve(profile,"user.js"), 'user_pref("marionette.port", '+marionettePort+');\nuser_pref("browser.translations.enable", true);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("browser.translations.automaticallyPopup", false);\nuser_pref("browser.startup.page", 0);\nuser_pref("browser.download.alwaysOpenPanel", false);\n');
const proc=spawn(process.env.GHE_BROWSER_BIN,["-no-remote","-headless","-profile",profile,"--marionette","--remote-allow-system-access"], {windowsHide:true,stdio:"ignore",env:{...process.env,MOZ_REMOTE_ALLOW_SYSTEM_ACCESS:"1"}});
let socket;
try {
  for(let i=0;i<100&&!socket;i++){
    socket=await new Promise(done=>{const s=net.connect(marionettePort,"127.0.0.1");s.once("connect",()=>done(s));s.once("error",()=>done(null));});
    if(!socket) await wait(150);
  }
  if(!socket) throw Error("Firefox Marionette not available");
  let buffer=Buffer.alloc(0);
  let id=0;
  const pending=new Map();
  socket.on("data",data=>{
    buffer=Buffer.concat([buffer,data]);
    while(true){
      const colon=buffer.indexOf(58);
      if(colon<0) return;
      const length=Number(buffer.subarray(0,colon).toString());
      if(buffer.length<colon+1+length) return;
      const message=JSON.parse(buffer.subarray(colon+1,colon+1+length).toString());
      buffer=buffer.subarray(colon+1+length);
      if(!Array.isArray(message)) continue;
      const [,id,error,value]=message;
      const completion=pending.get(id);
      if(completion){pending.delete(id);error?completion.reject(Error(JSON.stringify(error))):completion.resolve(value);}
    }
  });
  function run(method,params={}){
    return new Promise((resolve,reject)=>{
      const key=++id; pending.set(key,{resolve,reject});
      const msg=JSON.stringify([0,key,method,params]);
      socket.write(Buffer.byteLength(msg)+":"+msg);
    });
  }
  const context=value=>run("Marionette:SetContext",{value});
  const execute=(script,args=[],async=false)=>run(async?"WebDriver:ExecuteAsyncScript":"WebDriver:ExecuteScript",
    {script,args,sandbox:"system",newSandbox:true});
  const {capabilities} = await run("WebDriver:NewSession",{capabilities:{alwaysMatch:{}}});
  await run("WebDriver:SetTimeouts",{script:35000,pageLoad:60000});
  const src=process.argv[2];
  const evidence={ version:capabilities.browserVersion, platform:capabilities.platformName };
  try {
    evidence.install=await run("Addon:Install",{path:src,temporary:true});
    await context("chrome");
    const inspect = await execute("return (Services.console.getMessageArray() || []).map(m=>m.message).filter(m=>/Warning processing.*(offscreen|service_worker)|Reading manifest.*(offscreen|service_worker)/i.test(m));");
    evidence.manifest = inspect.value;
    assert.deepEqual(evidence.manifest, []);
    await context("content");
    const send = async (script, args = []) => (await execute(script,args)).value;
    const eventually = async (script, rounds = 130) => {
      for (let time=0;time<rounds;time++) {
        const result=await send(script);
        if (result) return result;
        await wait(500);
      }
      throw new Error("Timed out: "+script);
    };
    await run("WebDriver:Navigate",{url:"https://github.com/search?"+new URLSearchParams({q:"task queue",type:"repositories"})});
    await eventually("return Boolean(document.querySelector('#ghe-cross-language-toggle'))");
    assert.equal(await send("return document.querySelector('#ghe-cross-language-toggle').getAttribute('aria-pressed')"),"false");
    await send("document.querySelector('#ghe-cross-language-toggle').click()");
    evidence.search=await eventually("return document.querySelectorAll('[data-ghe-search-row]').length");
    assert(evidence.search > 0);
    if (process.env.GHE_MODEL_QUERY) {
      const q = process.env.GHE_MODEL_QUERY;
      const query = new URLSearchParams({q, type:"repositories", s:"stars", o:"desc"});
      const started = performance.now();
      await run("WebDriver:Navigate", {url:"https://github.com/search?" + query});
      const rows = await eventually("const rows=[...document.querySelectorAll('[data-ghe-search-row]')].map(row=>row.querySelector('h3 a')?.href).filter(Boolean); return rows.length ? rows : null;", 290);
      evidence.model = { query:q, rows, ms:Math.round(performance.now()-started), url:await send("return location.href") };
      assert.equal(new URL(evidence.model.url).searchParams.get("q"), q);
      assert.equal(new Set(rows).size, rows.length);
      assert(rows.some(url => /\/(gh-ost|sql-migrate)$/i.test(url)), rows.join("\n"));
    }
    await send("document.querySelector('#ghe-cross-language-toggle').click()");
    await eventually("return !document.querySelector('[data-ghe-search-row]')");
    await run("WebDriver:Refresh");
    evidence.reload = await eventually("return document.querySelector('#ghe-cross-language-toggle')?.getAttribute('aria-pressed') === 'false'");
    await run("WebDriver:Navigate",{url:"https://github.com/octocat/Hello-World"});
    const download=resolve(process.env.RUNNER_TEMP,"firefox-0110-downloads");
    await mkdir(download,{recursive:true});
    await context("chrome");
    await execute("Services.prefs.setIntPref('browser.download.folderList',2); Services.prefs.setStringPref('browser.download.dir',arguments[0]);",[download]);
    await context("content");
    await eventually("return Array.from(document.querySelectorAll('[aria-label=\"Download file: README\"]')).some(el=>el.getClientRects().length)");
    await send("Array.from(document.querySelectorAll('[aria-label=\"Download file: README\"]')).find(el=>el.getClientRects().length).click()");
    const {readFile}=await import("node:fs/promises");
    for(let index=0;index<50;index++){
      const content=await readFile(resolve(download,"README"),"utf8").catch(()=>null);
      if(content){assert.match(content,/Hello World/i);evidence.download="README";break;}
      await wait(600);
    }
    assert.equal(evidence.download,"README");
    if (process.env.GHE_FOLDER_DOWNLOAD === "1") {
      await run("WebDriver:Navigate",{url:"https://github.com/pallets/click/tree/8.1.7/examples"});
      await eventually("return [...document.querySelectorAll('button')].some(el=>el.getAttribute('aria-label')==='Download folder: complex' && el.getClientRects().length)");
      await send("[...document.querySelectorAll('button')].find(el=>el.getAttribute('aria-label')==='Download folder: complex' && el.getClientRects().length).click()");
      const archive = resolve(download, "complex.zip");
      for(let index=0;index<65;index++) {
        const bytes = await readFile(archive).catch(()=>null);
        if (bytes && bytes.subarray(0,2).toString() === "PK") {
          const entries = execFileSync("/usr/bin/unzip", ["-Z1", archive], {encoding:"utf8"}).trim().split(/\r?\n/);
          assert(entries.some(entry => entry.endsWith(".py")), entries.join("\n"));
          execFileSync("/usr/bin/unzip", ["-t", archive], {stdio:"ignore"});
          evidence.folder = {name:"complex.zip", entries};
          break;
        }
        await wait(600);
      }
      assert.equal(evidence.folder?.name, "complex.zip");
    }
    console.log(JSON.stringify(evidence));
  } catch (error) {
    evidence.error=String(error.stack);
    evidence.status=(await execute("return document.querySelector('.ghe-search-status')?.textContent ?? null;").catch(()=>({}))).value;
    throw error;
  } finally {
    await writeFile(resolve(process.env.RUNNER_TEMP,"firefox-regression-0120.json"),JSON.stringify(evidence,null,2));
    await run("Marionette:Quit").catch(()=>{});
  }
}finally{socket?.destroy();proc.kill();}
