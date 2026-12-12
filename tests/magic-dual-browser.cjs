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
    await page.route("**/api/session", route => route.fulfill({ json: { csrfToken: "local" } }));
    await page.route("**/api/motion/enrolments", route => route.fulfill({ json: {
      sn: route.request().postDataJSON().sn, stage: 10, house: "tide", lessons: {}
    } }));
    await page.route("**/motion-games/started/*", route => {
      starts.push([new URL(route.request().url()).pathname, route.request().headers()["x-motion-start"]]);
      return route.fulfill({ status: 200, body: "" });
    });
    await page.goto(url + "?lang=zh");
    await page.click("[data-mode=pvp]");
    await page.click("#btn-connect-wand");
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => document.querySelector("#room-message").textContent.includes("已经连接"));
    assert(await page.evaluate(() => wands[0].gatt.connected));
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => window.__magic.state.duel?.dual);
    assert.deepEqual(await page.evaluate(() => wands.map(pad => pad.slot)), [1, 2]);
    assert(await page.locator("#p2-controls").isHidden());
    await page.keyboard.press("2");
    assert.deepEqual(await page.evaluate(() => window.__magic.state.duel.choices), [null, null]);
    assert.deepEqual(starts, []);
    await page.evaluate(() => {
      for (let pitch = -105; pitch <= -76; pitch++) for (const pad of wands) sample(pad, 2, pitch);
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
    await page.click("#btn-connect-wand");
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => window.__magic.state.duel?.dual);
    await page.evaluate(() => wands[0].gatt.disconnect());
    await page.locator("#step-welcome").waitFor();
    assert(!await page.evaluate(() => wands[1].gatt.connected));
    assert.deepEqual(errors, []);
    console.log("Two Bluetooth streams, duplicate rejection, two casts, independent clash, play count and both disconnects passed.");
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
