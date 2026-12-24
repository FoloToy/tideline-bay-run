const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const url = process.env.MAGIC_URL || "http://127.0.0.1:8788/magic/";

function mockWands() {
  const uuid=n=>"97c1000"+n+"-46f9-4b71-b6df-0c6cde4117a0";
  class Pad extends EventTarget{
    constructor(){
      super();Object.assign(this,{id:"A12B",name:"Passport-A12B",slot:0,mode:0,writes:[],chooser:0,reachable:true,subscribed:false});
      this.input=new EventTarget();this.input.startNotifications=async()=>{this.subscribed=true;return this.input;};
      this.out={writeValueWithResponse:async b=>{
        if(!this.gatt.connected)throw Error("disconnected");
        const bytes=[...b];this.writes.push(bytes);
        if(bytes[0]!==1)return;
        if(bytes.length===3&&bytes[2]===0){this.slot=0;this.mode=0;return;}
        this.slot=bytes[2];this.mode=bytes[3]||0;
        setTimeout(()=>this.notify([1,1,this.slot,3|8|32|64|128|(this.mode===1||this.mode===2?16:0)]),5);
      }};
      this.gatt={connected:false,
        connect:async()=>{if(!this.reachable)throw Error("unreachable");this.gatt.connected=true;
          return {getPrimaryService:async()=>({getCharacteristic:async id=>id===uuid(2)?this.input:this.out})};},
        disconnect:()=>{if(!this.gatt.connected)return;this.gatt.connected=false;this.subscribed=false;this.slot=0;
          setTimeout(()=>this.dispatchEvent(new Event("gattserverdisconnected")),0);}};
    }
    notify(bytes){this.input.value=new DataView(Uint8Array.from(bytes).buffer);this.input.dispatchEvent(new Event("characteristicvaluechanged"));}
    key(k){if(this.subscribed&&(!this.slot||this.mode===0))this.notify([3,k]);}
    exitPadMode(){this.reachable=false;this.gatt.disconnect();}
  }
  window.wands = [new Pad(), Object.assign(new Pad(), { id: "B34C", name: "Passport-B34C" })];
  // Raw-capable pads continue to send 06 frames while idle.
  setInterval(()=>{
    for (const pad of wands) if(pad.mode===3 && pad.gatt.connected && !pad.held) {
      pad.notify([6,232,3,0,0,0,0,0,0,0,0,0,0,0,1]);
    }
  },250);
  const picks = [0, 0, 1, 1];
  Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => wands[picks.shift()] } });
  window.sample = (pad, keys, pitch) => pad.notify([5, 0, 0, pitch * 100 & 255, (pitch * 100 >> 8) & 255, keys, 1]);
}

async function run() {
  assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(8500);
    const errors = [], starts = [];
    page.on("pageerror", error => { errors.push(error.message); console.log(error.message); });
    await page.addInitScript(mockWands);
    await page.addInitScript(()=>{
      window.gripCalls=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        if(this.src.includes("/voices/zh/grip"))gripCalls.push(this.src.split("/").pop());
        return play.apply(this,args);
      };
    });
    await page.route("**/api/session", route => route.fulfill({ json: { csrfToken: "local" } }));
    await page.route("**/api/motion/enrolments", route => route.fulfill({ json: {
      sn: route.request().postDataJSON().sn, stage: 10, house: "tide", lessons: {}
    } }));
    // Chrome can dispatch keepalive requests outside Playwright's route handler.
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/motion-games/started/")) starts.push([path, request.headers()["x-motion-start"]]);
    });
    await page.route("**/motion-games/started/*", route => route.fulfill({ status: 200, body: "" }));
    await page.goto(url + "?lang=zh");
    // A brand-new browser must finish onboarding (wand -> lessons) before PK,
    // even when the server returns stage=10 for this physical pad SN.
    assert.equal(await page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await page.click("[data-mode=pvp]");
    assert.match(await page.innerText("#bt-status"), /解锁 PK/);
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#step-choosing:visible");
    await page.click("#btn-skip-wand");
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => window.__magic.state.step === "lesson" && window.__magic.state.lesson.index === n, i);
      await page.click("#btn-lesson-skip");
    }
    await page.waitForSelector("#step-wand-cert:visible");
    await page.click("#btn-cert-pvp");
    await page.waitForSelector("#btn-pvp-local:visible");
    assert.equal(await page.locator("#room-entry,#room-create,#room-code,#friends-heading").count(),0);
    assert.match(await page.innerText("#local-hint"),/同一台/);
    await page.click("#combat-classic");
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => document.querySelector("#room-message").textContent.includes("已经连接"));
    assert(await page.evaluate(() => wands[0].gatt.connected));
    await page.click("#btn-pvp-local");
    // Neither wand is ever asked for a grip check, by picture or by voice.
    await page.waitForFunction(() => window.__magic.state.duel?.dual);
    assert.deepEqual(await page.evaluate(()=>gripCalls),[]);
    assert(await page.locator("#step-grip").isHidden());
    assert.deepEqual(await page.evaluate(()=>window.__magic.state.duel.inputs.map(i=>i.calibration.calibrated)),[false,false]);
    assert.deepEqual(await page.evaluate(() => wands.map(pad => pad.slot)), [1, 2]);
    const names = await page.evaluate(() => wands.map(pad => MagicCatalog.chooseWand({},pad.name).design.name.zh));
    assert.notEqual(names[0],names[1]);
    assert.deepEqual(await page.locator(".fighter .wand-name").allTextContents(),names);
    assert(await page.locator("#p2-controls").isHidden());
    await page.keyboard.press("2");
    assert.deepEqual(await page.evaluate(() => window.__magic.state.duel.choices), [null, null]);
    assert.deepEqual(starts, []);
    await page.evaluate(() => {
      for (let pitch = -105; pitch <= -76; pitch++) for (const pad of wands) sample(pad, 1, pitch);
      for (const pad of wands) sample(pad, 0, -76);
    });
    await page.locator("#clash-meter").waitFor();
    assert(await page.locator("#clash-p2").isHidden());
    if (process.env.MAGIC_QA) await page.screenshot({ path: path.join(process.env.MAGIC_QA, "double-wand.png") });
    await page.evaluate(async () => {
      for (let index = 0; index < 30; index++) {
        sample(wands[1], 0, index % 2 ? -67 : -112);
        await new Promise(resolve => setTimeout(resolve, 32));
      }
    });
    await page.waitForFunction(() => window.__magic.state.duel.match.last?.clash);
    assert.deepEqual(await page.evaluate(() => window.__magic.state.duel.match.last.damage), [0, 2]);
    assert.deepEqual(starts, [["/motion-games/started/magic", "1"]]);
    await page.evaluate(() => wands[1].gatt.disconnect());
    await page.locator("#step-welcome").waitFor();
    assert(await page.evaluate(() => wands[0].gatt.connected));
    await page.click("[data-mode=pvp]");
    await page.click("#btn-connect-wand");
    await page.click("#combat-live");
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => window.__magic.state.duel?.dual && window.__magic.state.duel.combat);
    assert.deepEqual(await page.evaluate(()=>gripCalls),[]);
    await page.waitForFunction(() => wands.every(p=>p.mode===3));
    await page.evaluate(() => {
      window.duelCalls=[];
      MagicDuelAudio.voice.addEventListener("playing",()=>duelCalls.push(MagicDuelAudio.voice.currentSrc.split("/").pop()));
      window.swing = (sides, release=true) => {
        const send=(p,x,k)=>p.notify([6,232,3,0,0,0,0,x,x>>8,0,0,0,0,k,1]);
        for(const side of sides) {
          const pad=wands[side];
          pad.held=!release;
          send(pad,0,0);
          for(let j=0;j<16;j++) send(pad,-105,1);
          if(release)send(pad,0,0);
        }
      };
      swing([0]);
    });
    await page.waitForFunction(()=>window.__magic.state.duel.combat.fighters[0].last==="metal");
    await page.evaluate(()=>swing([0]));
    await page.waitForFunction(()=>window.__magic.state.duel.combat.fighters[0].best===2);
    assert.equal(await page.textContent("#p2-hp-text"),"27 / 30");
    await page.evaluate(()=>swing([1]));
    await page.waitForFunction(()=>window.__magic.state.duel.combat.fighters[1].hits===1);
    assert.equal(await page.textContent("#p1-hp-text"),"28 / 30");
    await page.evaluate(()=>swing([0,1],false));
    await page.waitForFunction(()=>window.__magic.state.duel.inputs.every(i=>i.points.length>=15));
    if (process.env.MAGIC_QA) await page.screenshot({path:path.join(process.env.MAGIC_QA,"combat-dual.png")});
    await page.evaluate(()=>wands.forEach(p=>{p.held=false;p.notify([6,232,3,0,0,0,0,0,0,0,0,0,0,0,1]);}));
    await page.waitForFunction(()=>document.querySelector("#round-result").textContent.includes("同招抵消"));
    assert(await page.isHidden("#clash-meter"));
    assert.deepEqual(await page.evaluate(()=>window.__magic.state.duel.match.hp),[28,27]);
    await page.waitForFunction(()=>duelCalls.includes("arena-both-stupefy.mp3"));
    assert(await page.evaluate(()=>duelCalls.includes("arena-one-stupefy.mp3") && duelCalls.includes("arena-two-stupefy.mp3")));
    assert(await page.evaluate(()=>!MagicDuelAudio.music.paused));
    await page.evaluate(()=>swing([1],false));
    await page.click("#room-back");
    await page.waitForFunction(()=>window.__magic.state.duel.inputs.every(i=>!i.points.length));
    assert(await page.evaluate(()=>MagicDuelAudio.voice.paused && MagicDuelAudio.music.paused));
    assert.deepEqual(await page.locator("#duel-wands h3").allTextContents(),names);
    const seals = await page.locator("#duel-wands .bond-stars polyline").evaluateAll(lines=>lines.map(l=>l.getAttribute("points")));
    assert.equal(new Set(seals).size,2);
    if (process.env.MAGIC_QA) await page.screenshot({path:path.join(process.env.MAGIC_QA,"pair-wands.png")});
    await page.click("#btn-resume");
    await page.evaluate(()=>wands.forEach(p=>{p.held=false;sample(p,0,-90);}));
    await page.waitForTimeout(240);
    assert.deepEqual(await page.evaluate(()=>window.__magic.state.duel.match.hp),[28,27]);
    await page.evaluate(() => wands[0].gatt.disconnect());
    await page.locator("#step-welcome").waitFor();
    assert(await page.evaluate(() => wands[1].gatt.connected), "P1 loss must leave P2 connected");
    assert(await page.evaluate(()=>MagicDuelAudio.voice.paused && MagicDuelAudio.music.paused));
    assert.deepEqual(errors, []);
    console.log("Dual BLE streams, independent live combos, combined and individual calls, classic clash, pause, duplicate rejection and disconnects passed.");
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
