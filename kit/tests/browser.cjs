/* Test the extracted package, including the existing arcade with one temporary
   route substitution. No network, no device permissions, no registry edits. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const mock = require("../../tests/race-pad-mock.cjs");
const game = path.resolve(process.argv[2]);
const cases = JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
const dist = path.resolve(__dirname, "../../site/dist");
const origin = "http://127.0.0.1:8916";
const entry = origin + "/preview/index.html";
const errors = [];
const state = (context, name) => context.locator('body[data-state="'+name+'"]').waitFor({timeout:4500});

async function fixture(browser, width) {
  const p = await browser.newPage({viewport:{width,height:820},serviceWorkers:"block"});
  p.setDefaultTimeout(5500);
  p.on("pageerror", e => errors.push(e.message));
  await p.addInitScript(mock);
  await p.addInitScript(() => {
    window.__AP_LANG="zh";
    window.rig.dual=true;
    window.rig.angle=90;
  });
  await p.route("**/*", async route => {
    const u=new URL(route.request().url());
    if (u.origin!==origin) {
      // Block the existing hall's remote branding as well. Only the package is under test.
      if (!route.request().frame().url().startsWith(origin+"/motion/") || u.origin!=="https://ai-passport.folotoy.cn")
        errors.push("External request: "+u.origin);
      return route.abort();
    }
    if (u.pathname==="/motion-games/plays.json") return route.fulfill({json:{counts:{race:1,magic:2,badminton:3,fishing:4}}});
    const preview=u.pathname.startsWith("/preview/");
    const root=preview?game:dist;
    let rel=decodeURIComponent(u.pathname.slice(preview?9:1));
    if(rel.endsWith("/")) rel+="index.html";
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()){
      if(preview) errors.push("Missing asset: "+u.pathname);
      return route.fulfill({status:404,body:""});
    }
    if(rel==="motion/games.js")return route.fulfill({contentType:"text/javascript",
      body:fs.readFileSync(file,"utf8").replace('page: "index.html"', 'page: "preview/index.html"')});
    return route.fulfill({path:file});
  });
  return p;
}

async function run(browser) {
  const p=await fixture(browser,390);
  await p.goto(entry+"?lang=en");
  assert.equal(await p.locator("html").getAttribute("lang"),"en");
  await p.locator("#action").click();
  await state(p,"left");
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.KIT_SHOTS)await p.screenshot({path:path.join(process.env.KIT_SHOTS,"practice.jpg")});
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(110);
  await state(p,"left");
  await p.keyboard.press("ArrowLeft");await state(p,"right");
  await p.locator("#right").click(); await state(p,"ready");
  await p.locator("#action").click(); await state(p,"play");
  await p.locator("#pause").click(); await state(p,"paused");
  await p.keyboard.press("ArrowLeft");assert.equal(await p.locator("body").getAttribute("data-score"),"0");
  await p.locator("#action").click();
  for(const [i,turn] of cases.turns.entries()) {
    await p.locator("#"+turn).click();
    await p.locator('body[data-score="'+cases.scores[i]+'"]').waitFor();
    await p.waitForTimeout(100);
  }
  await state(p,"done");
  await p.locator("#action").click();await state(p,"play");
  assert.equal(await p.locator("body").getAttribute("data-score"),"0");
  await p.locator("#retry").click();await state(p,"level");
  await p.close();
  console.log("PASS touch, keyboard, practice gate, pause, project scoring, finish, replay and retry");

  const zone=await fixture(browser,1280);
  await zone.goto(origin+"/motion/");
  await zone.locator("#connect").click();
  await zone.waitForFunction(()=>PassportZone.device?.gatt.connected && PassportZone.channels);
  const launch=async()=>{
    await zone.evaluate(()=>PassportZone.open("race"));
    const frame=zone.frameLocator("#stage iframe");
    await frame.locator('body[data-mode="pad"]').waitFor();
    await zone.evaluate(()=>{
      const r=window.rig;
      r.angle=90; r.pitch=0; r.mask=0;
      clearInterval(window.stream);
      window.stream=setInterval(()=>r.drive(),35);
    });
    await state(frame,"left");
    return frame;
  };
  const f=await launch();
  if(process.env.KIT_SHOTS)await zone.screenshot({path:path.join(process.env.KIT_SHOTS,"controller.jpg")});
  async function move(direction, mask=0){
    await zone.evaluate(([d,m])=>{
      Object.assign(rig,{angle:d?66:90,pitch:d*90,mask:m});rig.drive();
    },[direction,mask]);
    await zone.waitForTimeout(90);
  }
  await move(1);await state(f,"left");
  await move(0);await move(-1);await state(f,"right");
  await move(0);await move(1);await move(0);await state(f,"ready");
  await move(0,2);await state(f,"play");
  await move(0);await move(cases.turns[0]==="left"?-1:1);
  assert.equal(await f.locator("body").getAttribute("data-score"),String(cases.scores[0]));
  await zone.evaluate(()=>clearInterval(window.stream));
  await state(f,"paused");
  await move(0);await f.locator("#action").click();await state(f,"play");
  await f.locator("#home").click();
  await zone.locator("#hall").waitFor();
  await zone.waitForFunction(()=>rig.claims.at(-1)?.[2]===0 && PassportZone.device.gatt.connected);
  const again=await launch();
  assert.deepEqual(await zone.evaluate(()=>[rig.chooserCount,rig.connects]),[1,1]);
  await zone.evaluate(()=>{clearInterval(window.stream);rig.blip();});
  await state(again,"idle");
  await again.locator('body[data-mode="pad"][data-state="level"]').waitFor();
  assert.equal(await zone.evaluate(()=>rig.chooserCount),1);
  await zone.evaluate(()=>rig.disconnect());
  await state(again,"idle");
  // Let the hall finish its three automatic retries before manual pairing.
  await zone.waitForFunction(()=>document.querySelector("#chip-text").textContent.includes("手柄已断开"),null,{timeout:8500});
  await again.locator("#pair").click();
  await again.locator('body[data-mode="pad"][data-state="level"]').waitFor();
  assert.equal(await zone.evaluate(()=>rig.chooserCount),2);
  await zone.close();
  console.log("PASS arcade → P1 → 05 frames → pause → release → reuse → disconnect → re-pair");

  const host=await fixture(browser,320);
  await host.addInitScript(()=>{
    window.readyCount=0;
    window.PassportGame={version:"1.0",getEnv:()=>({phase:"active"}),ready(){readyCount++},exit(){}};
  });
  await host.goto(entry+"?lang=zh");
  await host.waitForFunction(()=>window.readyCount===1);
  await host.locator("#action").click();await state(host,"left");
  await host.evaluate(()=>window.dispatchEvent(new Event("passport:pause")));
  await state(host,"paused");
  await host.evaluate(()=>window.dispatchEvent(new Event("passport:resume")));
  await host.locator("#action").click();
  await host.locator("#home").click();
  assert.deepEqual(await host.evaluate(()=>[MotionRuntime.phase,MotionRuntime.pending,readyCount]),["exited",0,1]);
  await host.close();
  console.log("PASS SDK ready once, pause, manual resume and exit without pending timers");
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
  try { await run(browser); }
  finally { await browser.close(); }
})().catch(e=>{console.error(errors,e);process.exitCode=1;});
