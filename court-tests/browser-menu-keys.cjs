/* The middle key beside a rally: factory firmware reports releases only while it detects
   swings, so two presses by one player ask for a menu. Everything else must not. */
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path"),{pathToFileURL}=require("node:url");
function pads(){
  window.pick=0;
  window.P=Array.from({length:2},(_,n)=>{
    const input=new EventTarget(),device=new EventTarget(),p={n,slot:0,mode:0,mask:0,flags:235,lcd:[]};
    const emit=b=>{input.value=new DataView(Uint8Array.from(b).buffer);input.dispatchEvent(new Event("characteristicvaluechanged"));};
    input.startNotifications=async()=>input;
    const output={writeValueWithResponse:async v=>{
      const b=[...new Uint8Array(v.buffer||v)];
      if(b[0]===1){p.slot=b[2];p.mode=b[3]||0;if(p.slot)setTimeout(()=>emit([1,1,p.slot,p.flags]),4);}
      if(b[0]>=16&&b[0]<=18)p.lcd[b[0]-16]=new TextDecoder().decode(Uint8Array.from(b.slice(2)));
    }};
    device.id="pad"+n;device.name="Passport-000"+n;
    device.gatt={connected:false,async connect(){this.connected=true;return this;},disconnect(){this.connected=false;device.dispatchEvent(new Event("gattserverdisconnected"));},
      getPrimaryService:async()=>({getCharacteristic:async id=>id.startsWith("97c10002")?input:output})};
    setInterval(()=>{if(p.slot&&p.mode===3)emit([6,0,0,232,3,0,0,0,0,0,0,0,0,p.mask,1]);},40);
    p.down=mask=>{p.mask=mask;};
    p.up=()=>{const key=Math.log2(p.mask);p.mask=0;if(p.slot&&p.mode===0)emit([3,key]);};
    p.press=mask=>{p.down(mask);setTimeout(p.up,120);};
    p.swing=()=>emit([2,144,1,127]);
    p.device=device;return p;
  });
  Object.defineProperty(navigator,"bluetooth",{configurable:true,value:{requestDevice:async()=>P[pick].device}});
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]});
  try{
    const page=await (await browser.newContext({viewport:{width:1100,height:680}})).newPage(),errors=[];
    page.setDefaultTimeout(9000);page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(pads);
    await page.goto(pathToFileURL(path.resolve("site/dist/badminton/index.html")).href+"?lang=zh");
    const wait=ms=>page.waitForTimeout(ms),press=async(i,mask)=>{await page.evaluate(([i,mask])=>P[i].press(mask),[i,mask]);await wait(260);};
    const sheet=()=>page.evaluate(()=>document.querySelector("#sheet").open?document.querySelector("#sheet h2")?.textContent||"open":"");
    const chosen=()=>page.evaluate(()=>document.querySelector("#sheet-content [aria-current=true]")?.textContent);
    const taps=()=>page.evaluate(()=>MotionRuntime.menuTaps);

    await page.click('[data-mode="duel"]');
    for(const i of [0,1]){await page.evaluate(i=>{pick=i;document.querySelector("#link"+i).click();},i);await page.waitForSelector("#slot"+i+".ready");await page.evaluate(()=>document.querySelector("#sheet").open&&document.querySelector("#close").click());}
    await page.waitForFunction(()=>P.every(p=>p.mode===3));
    assert.equal(await taps(),false,"menus see held keys, no double press there");

    // A menu closed with a key that is still down does not hand its release to the game.
    await press(0,4);
    const before=await chosen();
    await page.evaluate(async()=>{const nap=ms=>new Promise(r=>setTimeout(r,ms));MotionRuntime.pause();P[0].down(2);await nap(700);MotionRuntime.resume();await nap(200);P[0].up();});
    await wait(300);
    assert.equal(await chosen(),before);
    await press(0,2);
    assert.notEqual(await chosen(),before,"an ordinary press still moves on");

    // Practice: swings count, top switches the two buttons, middle belongs to the main menu.
    await page.evaluate(()=>[...document.querySelectorAll("#sheet-content button")].find(b=>b.textContent==="挥拍练习").click());
    await page.waitForFunction(()=>P[0].mode===0);
    assert.equal(await taps(),true);
    assert.equal(await chosen(),"跳过这一步");
    await press(0,2);await press(0,2);
    assert.equal(await chosen(),"跳过这一步","two middle presses leave the practice alone");
    await press(0,1);
    assert.equal(await chosen(),"完成练习");
    await press(0,4);
    await page.waitForFunction(()=>P.every(p=>p.mode===3));

    // A match: one middle press each is not a request, two by the same player are.
    await page.evaluate(()=>document.querySelector("#sheet-content [data-lcd=play]").click());
    await page.waitForFunction(()=>P.every(p=>p.mode===0));
    assert.equal(await taps(),true);
    await press(0,2);await press(1,2);
    assert.equal(await sheet(),"","two players pressed once each");
    await press(1,2);
    assert.match(await sheet(),/暂停/);
    await press(0,4);
    assert.equal(await sheet(),"");

    // A pad without a motion sensor plays shots with that key, so the arcade keeps out.
    await page.evaluate(()=>{P[0].flags=234;});
    await page.waitForFunction(()=>MotionRuntime.menuTaps===false,null,{timeout:9000});
    assert.deepEqual(errors,[]);
    console.log("Badminton menu keys, practice, double press per player and sensorless pads passed.");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
