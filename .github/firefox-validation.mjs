import net from "node:net";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {resolve} from "node:path";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";
const profile=resolve(process.env.RUNNER_TEMP,"ghe-ff-"+Date.now());
await mkdir(profile);
const marionettePort=28442;
await writeFile(resolve(profile,"user.js"), 'user_pref("marionette.port", '+marionettePort+');\nuser_pref("browser.translations.enable", true);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("browser.translations.automaticallyPopup", false);\nuser_pref("browser.startup.page", 0);\nuser_pref("browser.download.alwaysOpenPanel", false);\n');
const proc=spawn(process.env.GHE_BROWSER_BIN,["-no-remote","-headless","-profile",profile,"--marionette","--remote-allow-system-access"], {windowsHide:true,stdio:"ignore"});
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
  console.log((await run("WebDriver:NewSession",{capabilities:{alwaysMatch:{}}})).capabilities?.browserVersion);
  await run("WebDriver:SetTimeouts",{script:35000,pageLoad:60000});
  const src=process.argv[2];
  const evidence={};
  try {
    evidence.install=await run("Addon:Install",{path:src,temporary:true});
    await context("content");
    const url = "https://github.com/js-primer/js-primer";
    await run("WebDriver:Navigate",{url});
    const readme = "article.markdown-body p";
    const send = async (script, args = []) => (await execute(script,args)).value;
    const eventually = async script => {
      for (let time=0;time<300;time++) {
        const result=await send(script);
        if (result) return result;
        await wait(500);
      }
      throw new Error("Timed out: "+script);
    };
    const paragraph = "Array.from(document.querySelectorAll('"+readme+"')).find(el=>/[ぁ-ん]/u.test(el.textContent))";
    evidence.original = await eventually("return ("+paragraph+")?.textContent;");
    await eventually("return Boolean(document.querySelector('#ghe-site-translation summary'));");
    await send("document.querySelector('#ghe-site-translation summary').click();");
    evidence.languages=await eventually("return document.querySelector('#ghe-site-translation select').options.length;");
    assert.equal(evidence.languages,17);
    await send("const p=document.querySelector('#ghe-site-translation'); p.querySelector('select').value='en'; p.querySelector('button[type=submit], button.ghe-button').click();");
    evidence.translated = await eventually("const t=document.querySelector('"+readme+"')?.textContent; return /introduction to JavaScript/i.test(t) && t;");
    await send("document.querySelector('#ghe-site-translation button[type=button]').click();");
    evidence.restored=await eventually("return ("+paragraph+")?.textContent;");
    assert.equal(evidence.restored,evidence.original);
    evidence.url=url;
    await run("WebDriver:Navigate",{url:"https://github.com/search?"+new URLSearchParams({q:"task queue",type:"repositories"})});
    await eventually("return Boolean(document.querySelector('#ghe-cross-language-toggle'))");
    await send("document.querySelector('#ghe-cross-language-toggle').click()");
    evidence.search=await eventually("return document.querySelectorAll('[data-ghe-search-row]').length");
    assert(evidence.search > 0);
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
    console.log(JSON.stringify(evidence));
  } catch (error) {
    evidence.error=String(error.stack);
    evidence.status=(await execute("return document.querySelector('#ghe-site-translation output')?.textContent ?? null;").catch(()=>({}))).value;
    throw error;
  } finally {
    await writeFile(resolve(process.env.RUNNER_TEMP,"firefox-regression-0110.json"),JSON.stringify(evidence,null,2));
    await run("Marionette:Quit").catch(()=>{});
  }
}finally{socket?.destroy();proc.kill();}


