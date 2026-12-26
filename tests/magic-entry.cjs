// Reach the lobby as a first-time visitor, without granting access to
// duels, pre-pairing a pad or altering any enrolment data.
const assert = require("node:assert/strict");
async function visitAcademy(page, url) {
  await page.goto(url);
  await page.waitForSelector("body:not(.awaiting-post)", { state:"attached" });
  if (!await page.isVisible("#invitation")) return;
  if (!await page.isVisible("#post-page")) await page.click("#post-skip");
  await page.click("#post-home");
  assert.equal(await page.isVisible("#invitation"), false);
  assert.equal(await page.evaluate(() => __magic.profile.stage), 0);
}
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
  const picks = window.choices = [0, 0, 1, 1];
  Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => wands[picks.shift()] } });
  window.sample = (pad, keys, pitch) => pad.notify([5, 0, 0, pitch * 100 & 255, (pitch * 100 >> 8) & 255, keys, 1]);
}

module.exports = { visitAcademy, mockWands };
