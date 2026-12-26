// Run against the loopback arcade. Simulate the BLE transport, not the game logic.
const {chromium}=require("playwright");
const {visitAcademy}=require("./magic-entry.cjs");
const assert=require("node:assert/strict");
const {test,before,after}=require("node:test");
const base=process.env.ARCADE_URL||"http://127.0.0.1:8916/";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname));
let browser;
before(async()=>{ browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]}); });
after(async()=>browser.close());

function controllers(){
  class Pad extends EventTarget {
    constructor(id){
      super();
      this.id=id;this.name="Passport-"+id;
      this.input=new EventTarget();
      this.input.startNotifications=async()=>this.input;
      const output={writeValueWithResponse:async bytes=>{
        if(this.failScreen && bytes[0]>=16)throw new Error("GATT busy");
        if(bytes[0]!==1)return;
        if(bytes.length===5 && !this.timed) return;
        this.hz=bytes[4]||0;
        this.slot=bytes[2];this.mode=bytes[3];
        if(this.slot)setTimeout(()=>this.send([1,1,this.slot,(this.mode===2?51:35)|(this.raw?128:0)]),5);
      }};
      this.gatt={connected:false,connect:async()=>{
        this.gatt.connected=true;
        return {getPrimaryService:async()=>({getCharacteristic:async id=>id.startsWith("97c10002")?this.input:output})};
      },disconnect:()=>{this.gatt.connected=false;this.dispatchEvent(new Event("gattserverdisconnected"));}};
    }
    send(bytes){this.input.value=new DataView(Uint8Array.from(bytes).buffer);this.input.dispatchEvent(new Event("characteristicvaluechanged"));}
    // Side grip. +X is the key rail under the thumb, +Y the forward end.
    rod(elevation,keys=0,valid=1){
      this.pose(-90+Math.abs(elevation),elevation<0?90:-90,keys,valid);
    }
    pose(roll,pitch,keys=0,valid=1){
      const a=Math.round(roll*100),b=Math.round(pitch*100);
      this.send([5,a,a>>8,b,b>>8,keys,valid]);
    }
  }
  const pads=window.pads=[new Pad("AF32"),new Pad("B234")];
  let index=window===window.top?0:1; // In the arcade P1 belongs to the parent.
  Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>pads[index++],getDevices:async()=>[]}});
}
async function pageFor(name,stage=10,calibrated=stage>0,lang="zh") {
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(12000);
  await p.addInitScript(controllers);
  if(name==="magic" && stage>0){
    // Map legacy test stage hints (3=expelliarmus lesson, 9=house, 10=enrolled) to local browser profile stages.
    const localStage = stage===3 ? 7 : stage===9 ? 4 : stage;
    await p.addInitScript(({localStage,calibrated})=>{
      const profile={version:3,stage:localStage,seed:"Passport-AF32",legacySeed:null,wandSkipped:false,
        house:localStage>=5?"tide":"",lessons:{},gripCalibrated:calibrated};
      localStorage.setItem("folo_magic_profile_v3/guest",JSON.stringify(profile));
      if(calibrated){
        localStorage.setItem("folo_wand_grip_v2/Passport-AF32",JSON.stringify({ calibrated:true }));
      }
    },{localStage,calibrated});
  }
  await p.route("**/api/session",r=>r.fulfill({json:{csrfToken:"local"}}));
  await p.route("**/api/motion/enrolments",r=>{
    const v=r.request().postDataJSON();
    if(v.action==="advance")stage++;
    return r.fulfill({json:{sn:v.sn,stage,advanced:v.action==="advance",house:v.house||"tide",lessons:{}}});
  });
  if(name==="magic" && stage===0)await visitAcademy(p,base+name+"/?lang="+lang);
  else await p.goto(base+name+"/?lang="+lang);
  return p;
}
// Invert the nonlinear compass to aim at actual button centers with 05 frames.
async function aim(p,selector,hold=0,hoverOnly=false) {
  await p.evaluate(selector=>{
    const b=document.querySelector(selector).getBoundingClientRect();
    const angle=(v,r)=>Math.sign(v)*(.55+r*(Math.sqrt(.76**2+.96*Math.abs(v))-.76)/.48);
    const x=angle((b.x+b.width/2)/innerWidth*2-1,31)*Math.PI/180;
    const y=angle((b.y+b.height/2)/innerHeight*2-1,24)*Math.PI/180;
    const a=Math.sin(x),c=Math.sin(y),s=Math.sqrt(1-a*a-c*c),l=Math.PI/18;
    const roll=-Math.asin(c*Math.cos(l)+s*Math.sin(l))*180/Math.PI;
    const pitch=Math.atan2(c*Math.sin(l)-s*Math.cos(l),a)*180/Math.PI;
    clearInterval(window.stream);
    window.hoverAngles={roll,pitch};
    window.keys=0;
    window.stream=setInterval(()=>pads[0].pose(roll,pitch,window.keys),32);
  },selector);
  await p.locator(selector+".wand-hover").waitFor();
  await p.waitForTimeout(115);
  if(hoverOnly)return;
  await p.evaluate(async ms=>{
    const {roll,pitch}=window.hoverAngles;
    // Deliver both edges on the same clock as the 32 ms notifications.
    window.keys=1;
    pads[0].pose(roll,pitch,1);
    await new Promise(resolve=>setTimeout(resolve,ms));
    window.keys=0;
    pads[0].pose(roll,pitch,0);
  },hold || 130);
}
test("local wand check waits for a press of the top key and samples BLE frames without changing grip",async()=>{
  const p=await browser.newPage({viewport:{width:1440,height:840}});
  p.setDefaultTimeout(5500);
  try{
    await p.addInitScript(controllers);
    await p.route("**/api/session",r=>r.fulfill({json:{csrfToken:"local"}}));
    await p.route("**/api/motion/enrolments",r=>r.fulfill({json:{sn:r.request().postDataJSON().sn,stage:10,house:"tide",lessons:{}}}));
    await p.goto(base+"motion/?lang=zh#magic");
    await p.click("#connect");
    const f=p.frameLocator("iframe");
    await f.locator("#invitation[open]").waitFor();
    if (!await f.locator("#post-page").isVisible()) await f.locator("#post-skip").click();
    await f.locator("#post-home").click();
    await f.locator("#wand-test").waitFor();
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{window.keys=0;setInterval(()=>pads[0].pose(0,-90,window.keys),38);});
    await f.locator("#wand-test").click();
    await f.getByText("按一下上键开始",{exact:true}).waitFor({timeout:1200});
    await f.locator("#test-angle").fill("40.8");
    await f.locator("#test-apply").click();
    await f.getByText(/已试用.*40.8/).waitFor();
    await p.evaluate(()=>{window.keys=1;});
    await f.getByText("竖握，保持不动",{exact:true}).waitFor();
    await p.evaluate(()=>{window.keys=0;});
    await f.getByText("向右倾斜，停住",{exact:true}).waitFor({timeout:8000});
    assert.match(await f.locator("#test-report").innerText(),/光点/);
    await p.evaluate(()=>pads[0].gatt.disconnect());
    await f.getByText("手柄已断开",{exact:true}).waitFor();
    await f.locator("#test-close").click();
    assert(!await f.locator("#wand-test-sheet").isVisible());
  }finally{await p.close();}
});
test("the arcade can read a six-axis swipe from 15-byte notifications with no change in gravity",async()=>{
  const p=await pageFor("magic",10);
  try{
    await p.evaluate(()=>{pads[0].raw=true;});
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===3,null,{timeout:1900});
    await p.click("#wand-lab");
    await p.evaluate(async()=>{
      const send=(x,keys)=>pads[0].send([6,232,3,0,0,0,0,x,x>>8,0,0,0,0,keys,1]);
      send(0,0);
      for(let i=0;i<15;i++) {send(-55,i>=6 && i<=9 ? 0 : 1);await new Promise(r=>setTimeout(r,40));}
      send(0,0);
    });
    await p.getByText("流星击 1/1",{exact:true}).waitFor({timeout:1800});
    assert.match(await p.innerText("#lab-link"),/六轴/);
  }finally{await p.close();}
});
test("AI live combat takes consecutive raw strokes, reports misses, pauses on request and rematches cleanly",async()=>{
  const p=await pageFor("magic",10);
  try{
    await p.evaluate(()=>{
      const pad=pads[0];
      pad.raw=true;
      setInterval(()=>{
        if(pad.mode===3 && pad.gatt.connected)pad.send([6,232,3,0,0,0,0,0,0,0,0,0,0,0,1]);
      },250);
    });
    await p.click("[data-mode=duel]");
    await p.click("#btn-connect-wand");
    await p.waitForFunction(()=>pads[0].mode===3);
    await p.click("#rival-list button");
    assert.equal(await p.textContent("#duel-round"),"连击对决");
    // Send the follow-up as soon as the page frames show the first cast.
    // The Node process may be descheduled longer than a whole combo.
    const impact=await p.evaluate(async()=>{
      window.sweepRaw = x=>{
        const send=(x,keys)=>pads[0].send([6,232,3,0,0,0,0,x,x>>8,0,0,0,0,keys,1]);
        send(0,0);
        for(let i=0;i<16;i++) send(x,1);
        send(0,0);
      };
      const hero=__magic.state.duel.combat.fighters[0];
      const until=async check=>{
        const deadline=performance.now()+12000;
        while(!check()){
          if(performance.now()>deadline)throw Error("timed out waiting for a live hit");
          await new Promise(requestAnimationFrame);
        }
      };
      sweepRaw(-110);
      await until(()=>hero.last==="metal");
      sweepRaw(-110);
      await until(()=>hero.hits===2);
      return [document.querySelector("#chain-1 strong").textContent,document.querySelector("#p2-hp-text").textContent];
    });
    assert.deepEqual(impact,["2","27 / 30"]);
    await p.evaluate(()=>sweepRaw(0));
    await p.waitForFunction(()=>document.querySelector("#p1-status").textContent.includes("太小"));
    await p.click("#room-back");
    const paused=await p.evaluate(()=>__magic.state.duel.combat.time);
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(()=>__magic.state.duel.combat.time),paused);
    await p.click("#btn-resume");
    for(let i=0;i<14 && !await p.isVisible("#sheet");i++){
      const playing=await p.evaluate(()=>{
        if(__magic.state.duel.match.status!=="playing")return false;
        ["expelliarmus","terra","stupefy"].forEach(id=>document.querySelector('.rail-item[data-spell="'+id+'"]').click());
        return true;
      });
      if(!playing)break;
      await p.waitForTimeout(1140);
    }
    await p.waitForSelector("#sheet[open]");
    assert.match(await p.innerText("#result-detail"),/最高.*连击.*识别出招 2\/3/);
    assert.equal(await p.innerText("#finish-record tr:first-child .gesture-total"),"2/3");
    await p.click("#btn-rematch");
    assert.deepEqual(await p.evaluate(()=>__magic.state.duel.match.hp),[30,30]);
    assert(await p.isHidden("#chain-1"));
    assert(await p.isHidden("#combat-call"));
  }finally{await p.close();}
});
test("gesture lab counts misses, never awards the prompted spell, separates retests",async()=>{
  const p=await pageFor("magic",10);
  try {
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.click("#wand-lab");
    await p.waitForSelector("#lab-sheet[open]");
    await p.evaluate(()=>pads[0].pose(-10,-90,0));
    const sweep = async dir=>{
      await p.evaluate(dir=>{
        for(let i=0;i<15;i++)pads[0].pose(-10,-90+i*dir,1);
        pads[0].pose(-10,-90,0);
      },dir);
      await p.waitForTimeout(145);
    };
    await sweep(-1);
    await sweep(1);
    await sweep(1);
    assert.match(await p.innerText("#lab-stats"),/流星击 2[ ]*\/[ ]*3/);
    assert.match(await p.innerText("#lab-heading"),/星盾术/);
    await p.click("#lab-verify");
    await sweep(-1);
    assert.match(await p.innerText("#lab-stats"),/流星击 0[ ]*\/[ ]*1/);
    await p.click("#lab-focus");
    assert.match(await p.innerText("#lab-heading"),/雷霆夺杖/);
    for(let i=0;i<5;i++) await sweep(1);
    assert.match(await p.innerText("#lab-heading"),/星辉光环/);
    assert.match(await p.innerText("#lab-stats"),/雷霆夺杖 0[ ]*\/[ ]*5/);
    await p.getByRole("button",{name:"雷霆夺杖 0/5",exact:true}).click();
    assert.match(await p.innerText("#lab-heading"),/雷霆夺杖.*1 \/ 5/);
    assert.match(await p.innerText("#lab-stats"),/雷霆夺杖 0\/0/);
    for(let i=0;i<6;i++) await sweep(1);
    assert.match(await p.innerText("#lab-heading"),/本轮验收完成/);
    assert.match(await p.innerText("#lab-stats"),/雷霆夺杖 0\/5/);
    await p.click("#lab-train");
    assert.match(await p.innerText("#lab-stats"),/流星击 2[ ]*\/[ ]*3/);
    await p.click("#lab-close");
    assert(await p.isVisible("#wand-lab"));
  } finally {await p.close();}
});
test("a spell drawn over a menu button never navigates away, a still tap works", async()=>{
  const p=await pageFor("magic",3);
  try {
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#step-lesson");
    await aim(p,"#room-back",0,true);
    await p.evaluate(()=>{
      clearInterval(window.stream);
      const q=window.hoverAngles;
      for(let i=0;i<15;i++)pads[0].pose(q.roll,q.pitch+i*1.6,1);
      pads[0].pose(q.roll,q.pitch+22,0);
    });
    await p.waitForTimeout(200);
    assert(await p.isVisible("#step-lesson"));
    assert.equal(await p.evaluate(()=>__magic.strokeLog.length),1);
    await aim(p,"#room-back");
    await p.waitForSelector("#step-welcome:visible",{timeout:2600});
  }finally{await p.close();}
});
test("a wand spell starts on the guide even from the edge and doesn't leave a stale score",async()=>{
  const p=await pageFor("magic",3);
  try{
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#step-lesson");
    const {pts,dotVisible}=await p.evaluate(()=>{
      window.drawPose=([x,y],key=1)=>{
        const sinX=Math.sin(x*Math.PI/180),sinY=Math.sin(y*Math.PI/180),n=Math.sqrt(1-sinX*sinX-sinY*sinY);
        const l=Math.PI/18;
        pads[0].pose(-Math.asin(sinY*Math.cos(l)+n*Math.sin(l))*180/Math.PI,
          Math.atan2(sinY*Math.sin(l)-n*Math.cos(l),sinX)*180/Math.PI,key);
      };
      drawPose([-6,21],0);
      for(let i=0;i<6;i++)drawPose([-6,21]);
      for(let x=0;x<24;x+=3)drawPose([x,21]);
      const pts=__magic.state.stroke.screen.slice();
      const dotVisible=document.querySelector("#wand-dot").checkVisibility();
      drawPose([21,21],0);
      return {pts,dotVisible};
    });
    assert(pts.length>=3 && pts.every(p=>p.x>0 && p.x<1 && p.y>0 && p.y<1));
    assert(pts[0].x<.5 && pts[0].y<.5);
    assert(!dotVisible);
    await p.waitForFunction(()=>__magic.strokeLog.length===1);
    assert.doesNotMatch(await p.innerText("#hud-text"),/正在画|%/);
    assert(!await p.evaluate(()=>__magic.state.lesson.results.expelliarmus));
    // Two live pad strokes ran into the old 2.4 second cut-off while still drawing.
    await p.evaluate(async()=>{
      const drawing=setInterval(()=>drawPose([-6,21]),40);
      await new Promise(resolve=>setTimeout(resolve,2570));
      clearInterval(drawing);
      const path=[[-6,21],[-8,21],[3,25],[18,28],[23,33],[16,46],[14,50],[22,52],[26,56],[34,49],[35,46],[32,45],[31,44]];
      for(const point of path)drawPose(point);
      drawPose(path.at(-1),0);
    });
    await p.waitForFunction(()=>__magic.state.lesson.results.expelliarmus);
    assert.match(await p.innerText("#hud-text"),/雷霆夺杖/);
  }finally{await p.close();}
});
test("point at a mode and start in the lobby, then aim at each row of the house grid",async()=>{
  const p=await pageFor("magic",9);
  try{
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===2);
    await aim(p,"[data-mode=practice]");
    assert.equal(await p.getAttribute("[data-mode=practice]","aria-pressed"),"true");
    await aim(p,"#btn-connect-wand");
    await p.waitForSelector(".house-banner");
    await aim(p,".house-banner[data-idx='0']");
    assert.equal(await p.evaluate(()=>__magic.state.houseHover),0);
    await aim(p,".house-banner[data-idx='3']",1150);
    await p.waitForFunction(()=>__magic.state.houseChosen);
    assert.equal(await p.evaluate(()=>__magic.state.house.id),"harvest");
  }finally{await p.close();}
});
test("twelve inspectable wands and a read-only replay for an enrolled pad",async()=>{
  const p=await pageFor("magic",10);
  const writes=[], errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{if(r.url().endsWith("/enrolments") && r.postDataJSON().action!=="open") writes.push(r.url());});
  const snap=async file=>{if(process.env.MAGIC_QA) await p.screenshot({path:process.env.MAGIC_QA+"/"+file+".png"});};
  try{
    await p.click("#link0");
    await p.click("#btn-view-cert");
    const before=await p.evaluate(()=>JSON.stringify([__magic.state.wand,__magic.state.house,__magic.state.calibration.toJSON()]));
    const name=await p.evaluate(()=>__magic.state.wand.design.name.zh);
    assert.equal(await p.textContent("#wand-title"),name);
    const stars=await p.getAttribute("#wand-plaque polyline","points");
    assert(stars);
    await p.click("#btn-cert-atlas");
    const cells=p.locator("#wand-atlas-list button");
    assert.equal(await cells.count(),12);
    await p.waitForFunction(()=>[...document.querySelectorAll("#wand-atlas-list img")].every(im=>im.naturalWidth>0));
    assert.equal(await p.locator("#atlas-title").textContent(),name);
    await snap("wand-atlas");
    for(const cell of await cells.all()){
      await cell.click();
      assert.equal(await cell.getAttribute("aria-pressed"),"true");
      assert.equal(await cell.locator("b").textContent(),await p.textContent("#atlas-title"));
    }
    await p.setViewportSize({width:390,height:760});
    await snap("atlas-phone");
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.click("#btn-atlas-done");
    await p.setViewportSize({width:1440,height:900});
    await p.click("#btn-replay-wand");
    await p.click("#btn-try-wand");
    await p.click("#btn-stop-replay");
    await p.waitForSelector("#step-wand-cert:visible");
    await p.click("#btn-replay-wand");
    const cues = ["misfire", "fizzle", "wand-chose-you"];
    for(let i=0;i<3;i++){
      await p.waitForSelector("#btn-try-wand:enabled");
      assert.equal(await p.locator("#choose-trials .sealed").count(),3-Math.min(i+1,2));
      assert(!(await p.innerText("#step-choosing")).includes(name));
      await p.click("#btn-try-wand");
      await p.waitForFunction(cue=>MagicAudio.voice.currentSrc.endsWith("/"+cue+".mp3") &&
        MagicAudio.voice.currentTime>.1 && !MagicAudio.voice.paused, cues[i]);
      if(i<2) assert.equal(await p.locator("#choose-trials .bonded").count(),0);
      if(process.env.MAGIC_QA){
        await p.waitForTimeout([160,360,680][i]);
        await snap(["wand-sparks","wand-smoke","wand-chosen"][i]);
      }
    }
    await p.waitForSelector("#choose-trials .bonded");
    assert.equal(await p.evaluate(()=>__magic.state.trial.winner),2);
    assert(await p.isVisible("#choose-trials > :last-child.bonded"));
    assert.equal(await p.textContent("#choose-trials .bonded b"),name);
    assert.match(await p.textContent("#choose-sub"),new RegExp(name));
    await snap("wand-return");
    await p.waitForSelector("#step-wand-cert:visible");
    assert.equal(await p.textContent("#wand-title"),name);
    assert.equal(await p.evaluate(()=>JSON.stringify([__magic.state.wand,__magic.state.house,__magic.state.calibration.toJSON()])),before);
    assert.equal(await p.getAttribute("#wand-plaque polyline","points"),stars);
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    await snap("wand-cert");
  }finally{await p.close();}
});
test("an enrolled player can teach a reversed grip and return to the same lobby",async()=>{
  const p=await pageFor("magic",10);
  try{
    await p.click("#link0");
    await p.waitForFunction(()=>pads[0].mode===2 && __magic.state.houseChosen);
    await p.click("#wand-settings");
    await p.click("#wand-calibrate");
    await p.waitForSelector("#step-grip");
    await p.evaluate(()=>{
      window.pitch=-90;
      window.keys=1;
      window.stream=setInterval(()=>pads[0].pose(0,pitch,keys),35);
    });
    await p.waitForFunction(()=>__magic.state.gripPhase==="flick");
    await p.evaluate(()=>{window.keys=0;window.pitch=-110;});
    await p.waitForTimeout(370);
    await p.evaluate(()=>{window.pitch=-90;});
    await p.waitForFunction(()=>__magic.state.gripPhase==="check");
    await p.evaluate(()=>{window.pitch=-109;});
    await p.waitForFunction(()=>document.querySelector("#wand-dot").getBoundingClientRect().left>innerWidth*.7);
    assert(await p.isVisible("#tilt-pad [data-dir=right].on"));
    await p.evaluate(()=>{window.pitch=-90;});
    await p.waitForTimeout(460);
    await p.evaluate(()=>{window.keys=1;});
    await p.waitForSelector("#step-welcome:visible");
    assert(await p.evaluate(()=>__magic.state.houseChosen && __magic.state.calibration.rightOffsetDegrees()>170));
  }finally{await p.close();}
});
test("P1 first, swing cast, short dropout, real lift, display write failure and reconnect",async()=>{
  const p=await pageFor("fishing");
  try{
    assert(await p.isVisible("#connect-rod"));
    assert(!await p.isVisible("#drag-setting"));
    await p.click("#connect-rod");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{
      window.pitch=0;
      window.stream=setInterval(()=>{if(!window.skip)pads[0].rod(-pitch);},35);
    });
    // Nothing to teach: the rod answers the hand as soon as the pad is there.
    await p.waitForSelector("#start:visible");
    assert(await p.isVisible("#add-reel"));
    await p.click("#fish-drill");
    await p.waitForSelector('#rod-demo[data-clip="cast"] .lesson-pose');
    await p.evaluate(async()=>{
      for(const angle of [0,0,0,0,-12,-25,-40,-47,-42,-29,-9,0]){
        window.pitch=angle;
        await new Promise(r=>setTimeout(r,65));
      }
    });
    await p.waitForSelector('#rod-demo[data-clip="strike"]');
    await p.evaluate(()=>{window.pitch=-36;});
    await p.waitForSelector('#rod-class[data-stage="done"]');
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"ready");
    assert.match(await p.textContent("#class-hint"),/自动收线/);
    if(process.env.MAGIC_QA)await p.screenshot({path:process.env.MAGIC_QA+"/fish-drill.jpg"});
    // The rod is still up from the practice. That must not become its resting height.
    await p.click("#start");
    await p.evaluate(()=>{window.pitch=0;});
    await p.waitForTimeout(200);
    await p.evaluate(async()=>{
      for(const angle of [0,-12,-25,-40,-47,-42,-29,-9,0]){
        window.pitch=angle;
        await new Promise(r=>setTimeout(r,55));
      }
    });
    await p.waitForFunction(()=>Lakeside.game.phase!=="ready");
    // Observe the actual prompt and respond in the same browser, without
    // spending the bite window on a round trip to a busy test process.
    const bite=await p.evaluate(async capture=>{
      window.skip=true;
      pads[0].pose(0,0,0,0);
      await new Promise(resolve=>setTimeout(resolve,540));
      const paused=Lakeside.game.paused;
      window.skip=false;
      const deadline=performance.now()+35000;
      const cue=document.querySelector("#bite");
      while(cue.hidden || !cue.checkVisibility() || !cue.getBoundingClientRect().height){
        if(performance.now()>deadline)throw Error("No visible bite cue in "+Lakeside.game.phase);
        await new Promise(requestAnimationFrame);
      }
      const chime=Lakeside.mixer.events.some(e=>e.name==="bite-chime");
      if(!capture)window.pitch=-30;
      return {paused,chime,phase:Lakeside.game.phase};
    },!!process.env.MAGIC_QA);
    assert.deepEqual(bite,{paused:false,chime:true,phase:"bite"});
    if (process.env.MAGIC_QA) {
      await p.screenshot({path:process.env.MAGIC_QA+"/bite.jpg"});
      await p.evaluate(()=>{window.pitch=-30;});
    }
    await p.waitForFunction(()=>Lakeside.game.phase==="fight");
    await p.waitForFunction(()=>Lakeside.game.turns>.1 && Lakeside.game.reelRate>0,null,{timeout:4500});
    assert.match(await p.textContent("#reel-state"),/自动/);
    await p.evaluate(async()=>{pads[0].failScreen=true;await Lakeside.pads.rod.write([16,123,1]);});
    assert.equal(await p.evaluate(()=>Lakeside.pads.rod.phase),"paired");
    await p.evaluate(()=>{pads[0].failScreen=false;pads[0].gatt.disconnect();});
    await p.waitForFunction(()=>Lakeside.game.paused);
    await p.waitForFunction(()=>Lakeside.pads.rod.phase==="paired" && Lakeside.motion.rod.fresh(performance.now()));
    // Still the raised rod of the fight, measured from the same zero.
    assert(await p.evaluate(()=>Lakeside.motion.rod.rawLift)>.5);
    await p.click("#resume");
    assert.equal(await p.evaluate(()=>Lakeside.game.paused),false);
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"fight");
  }finally{await p.close();}
});
test("borrow P1 from the arcade, wind P2 untaught, recover a hosted GATT disconnect and skip P2",async()=>{
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  try{
    p.setDefaultTimeout(13000);
    await p.addInitScript(controllers);
    await p.goto(base+"motion/#fishing");
    const rodButton=p.frameLocator("iframe").locator("#connect-rod");
    await rodButton.click();
    let game=p.frames().find(f=>f.url().includes("/fishing/"));
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{
      window.pitch=0;
      window.stream=setInterval(()=>pads[0].rod(-pitch),38);
    });
    await game.waitForSelector("#start:visible");
    await game.click("#add-reel");
    await p.waitForFunction(()=>pads[1].mode===2);
    await p.evaluate(()=>{
      window.spinning=false;
      window.stream=setInterval(()=>{
        const a=performance.now()/130;
        pads[1].pose(spinning?18*Math.cos(a):0,spinning?18*Math.sin(a):0);
      },39);
    });
    await game.waitForSelector("#start:visible");
    await game.waitForTimeout(400);
    assert.equal(await game.locator("#class-progress").evaluate(el=>el.value),0,"idle frames aren't winding progress");
    await game.waitForSelector('#rod-demo[data-clip="wind"] .lesson-pose');
    await p.evaluate(()=>{window.spinning=true;});
    await game.waitForFunction(()=>Lakeside.motion.reel.rate>.3 && Lakeside.motion.reel.reelTurns>.1);
    assert.equal(await game.evaluate(()=>Lakeside.motion.reel.reelCalibrated),false,"line comes in before the circle is learned");
    await game.waitForFunction(()=>Lakeside.motion.reel.reelCalibrated);
    assert(await game.evaluate(()=>Lakeside.pads.rod.hosted));
    await p.evaluate(()=>window.spinning=false);
    // P2's keys do not run the setup, and re-centring P1 leaves the learned circle alone.
    await p.evaluate(()=>{for(const key of [4,2]){pads[1].pose(0,0,key);pads[1].pose(0,0);}});
    await game.waitForTimeout(450);
    assert(await game.isVisible("#setup"));
    await p.evaluate(()=>{window.pitch=-25;});
    await game.waitForFunction(()=>Lakeside.motion.rod.rawLift>.4);
    await game.click("#more-settings");
    await game.click("#rod-neutral");
    assert(await game.evaluate(()=>Lakeside.motion.rod.rawLift)<.06);
    await game.click("#more-settings");
    await game.waitForSelector("#start:visible");
    assert(await game.evaluate(()=>Lakeside.motion.reel.reelCalibrated));
    await p.click("#tabs [data-game=badminton]");
    await p.frameLocator("iframe").locator("#slot1.ready").waitFor();
    await p.click("#tabs [data-game=fishing]");
    await p.frameLocator("iframe").locator("#start:visible").waitFor();
    const resumed=p.frames().find(f=>f.url().includes("/fishing/"));
    // The learned circle comes back by itself at the first quiet moment.
    await resumed.waitForFunction(()=>Lakeside.motion.reel.reelCalibrated && Lakeside.motion.rod.rodCalibrated);
    game=resumed;
    await p.evaluate(()=>pads[0].gatt.disconnect());
    await game.waitForFunction(()=>Lakeside.pads.rod.phase!=="paired");
    await game.waitForFunction(()=>Lakeside.pads.rod.phase==="paired" && Lakeside.motion.rod.fresh(performance.now()));
    assert(await game.evaluate(()=>Lakeside.motion.rod.rodCalibrated));
    await game.click("#skip-reel");
    assert.equal(await game.evaluate(()=>Lakeside.mode),"single");
    await game.click("#start");
    assert(!await game.isVisible("#setup"));
    assert(await p.evaluate(()=>pads[0].gatt.connected));
  }finally{await p.close();}
});
test("lobbies use the same desktop margins",async()=>{
  const p=await browser.newPage({viewport:{width:2400,height:1200}});
  try{
    const widths=[];
    for (const [route,sel] of [[""," .garage-grid"],["badminton/",".court-setup"],["magic/",".lobby-grid"],["fishing/","#setup"]]) {
      await p.goto(base+route+"index.html");
      await p.locator(sel).waitFor();
      widths.push(Math.round((await p.locator(sel).boundingBox()).width));
    }
    assert(Math.max(...widths)-Math.min(...widths)<8,JSON.stringify(widths));
  }finally{await p.close();}
});

test("short OK taps are enough for an optional grip check and for a fresh enrolment, also between lost samples",async()=>{
  const p=await pageFor("magic",0);
  try{
    await p.click("#link0");
    await p.click("#wand-settings");
    await p.click("#wand-calibrate");
    await p.waitForSelector("#step-grip");
    await p.evaluate(()=>{
      window.pitch=-90; window.mask=0;
      window.tap=()=>{pads[0].pose(0,pitch,4);pads[0].pose(0,pitch,0);};
      let tick=0;
      setInterval(()=>pads[0].pose(0,pitch,mask,++tick%4?1:0),60);
      tap();
    });
    await p.waitForFunction(()=>__magic.state.gripPhase==="flick",null,{timeout:3500});
    await p.evaluate(()=>{window.pitch=-67;});
    await p.waitForTimeout(530);
    await p.evaluate(()=>{window.pitch=-90;});
    await p.waitForFunction(()=>__magic.state.gripPhase==="check");
    await p.evaluate(()=>tap());
    await p.waitForSelector("#step-welcome:visible",{timeout:3500});
    assert.equal(await p.evaluate(()=>__magic.profile.stage),0);
    // Enrolment itself has no grip step: one more short OK leads to the wands.
    await p.waitForTimeout(300);
    await p.evaluate(()=>tap());
    await p.waitForSelector("#step-choosing",{timeout:3500});
    assert(!await p.isVisible("#step-grip"));
    await p.click("#btn-skip-wand");
    await p.waitForSelector("#step-lesson",{timeout:3500});
    assert.equal(await p.evaluate(()=>__magic.state.lesson.index),0);
  }finally{await p.close();}
});

test("independent raw grips survive a silent start, opposite directions and concurrent packets",async()=>{
  const p=await pageFor("magic",10,false);
  const writes=[];
  p.on("request",r=>{if(r.url().endsWith("/motion/enrolments"))writes.push(r.postDataJSON().action);});
  try{
    await p.evaluate(()=>pads.forEach(pad=>pad.raw=true));
    await p.click('[data-mode=pvp]');
    await p.click("#btn-connect-wand");
    await p.click("#btn-pvp-local");
    // Two silent wands with no saved grip start the duel at once.
    await p.waitForSelector("#duel-scores");
    assert.deepEqual(await p.evaluate(()=>__magic.state.duel.inputs.map(i=>i.calibration.calibrated)),[false,false]);
    assert(!await p.isVisible("#step-grip"));
    await p.click("#room-back");
    await p.click("#btn-exit-room");
    // Both players turn their pads and teach them in the wand settings.
    await p.click("#wand-settings");
    await p.click("#wand-calibrate-p2");
    await p.waitForSelector("#step-grip");
    await p.evaluate(()=>{
      window.tilt=[0,0];
      window.frame06=(i,keys=0,valid=1)=>{
        const a=tilt[i]*Math.PI/180,y=Math.round(1000*Math.cos(a)),z=Math.round(1000*Math.sin(a));
        pads[i].send([6,0,0,y,y>>8,z,z>>8,0,0,0,0,0,0,keys,valid]);
      };
      frame06(1,4,0);frame06(1,0,0);
    });
    await p.locator("#grip-feedback").filter({hasText:"姿态"}).waitFor({timeout:2750});
    await p.evaluate(()=>setInterval(()=>{if(!window.streamPaused){frame06(0);frame06(1);}},40));
    for(const i of [1,0]){
      if(i===0){
        await p.click("#wand-settings");
        await p.click("#wand-calibrate");
      }
      assert.match(await p.innerText("#grip-heading"),new RegExp("P"+(i+1)));
      if(i===0)await p.evaluate(()=>{frame06(0,1);frame06(0);});
      await p.waitForFunction(()=>__magic.state.gripPhase==="flick",null,{timeout:4000});
      await p.evaluate(i=>tilt[i]=i?-30:30,i);
      await p.waitForTimeout(650);
      await p.evaluate(i=>tilt[i]=0,i);
      await p.waitForFunction(()=>__magic.state.gripPhase==="check",null,{timeout:3600});
      if(i===1){
        await p.click("#btn-grip-flip");
        assert.equal(await p.evaluate(()=>__magic.state.gripPhase),"sweep");
        await p.evaluate(async frames=>{
          window.streamPaused=true;
          for(const {a,gyro,keys} of frames){
            const v=[6];
            for(const x of [...a,...gyro])v.push(x,x>>8);
            pads[1].send([...v,keys,1]);
            await new Promise(resolve=>setTimeout(resolve,40));
          }
          window.streamPaused=false;
        },require("./wand-motion.cjs")("stupefy",-90,32));
        await p.waitForFunction(()=>__magic.state.gripPhase==="check");
        assert.match(await p.innerText("#grip-feedback"),/右扫/);
      }
      await p.evaluate(i=>{frame06(i,4,0);frame06(i);},i);
      await p.waitForSelector("#step-welcome:visible");
    }
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#duel-scores");
    assert.deepEqual(await p.evaluate(()=>__magic.state.duel.inputs.map(i=>Math.round(i.calibration.right[2]))),[1,-1]);
    // Keep using the opposite grips learned above. No synthetic pose,
    // calibration or damage injection. Both wands stream actual 06 packets.
    const motion=require("./wand-motion.cjs");
    const spells=["stupefy","protego","expelliarmus","patronum","terra"];
    for(let turn=0;turn<spells.length;turn++){
      const ids=[spells[turn],spells[(turn+2)%spells.length]];
      const streams=ids.map((id,i)=>motion(id,i?-90:0,42));
      await p.evaluate(async streams=>{
        window.streamPaused=true;
        const wait=t=>new Promise(r=>setTimeout(r,t));
        const still={a:[0,1000,0],gyro:[0,0,0],keys:0};
        const send=(i,f)=>{
          const bytes=[6];
          for(const v of [...f.a,...f.gyro])bytes.push(v,v>>8);
          pads[i].send([...bytes,f.keys,1]);
        };
        for(let i=0;i<12;i++){pads.forEach((_,j)=>send(j,still));await wait(40);}
        for(let i=0;i<Math.max(...streams.map(s=>s.length));i+=3){
          streams.forEach((s,j)=>{
            for(let k=0;k<3;k++){
              const frame=s[i+k]||still;
              send(j,i+k===5 ? {...frame,keys:0}:frame);
            }
          });
          await wait(120);
        }
        pads.forEach((_,j)=>send(j,still));
      },streams);
      await p.waitForFunction(n=>__magic.strokeLog.length>=n,(turn+1)*2,{timeout:3000});
      const result=await p.evaluate(()=>__magic.strokeLog.slice(-2).sort((a,b)=>a.side-b.side).map(s=>s.res?.id));
      assert.deepEqual(result,ids);
    }
    assert.equal(await p.evaluate(()=>__magic.strokeLog.length),10);
    assert(writes.every(a=>a==="open"));
  }finally{await p.close();}
});

test("slow six-axis rod samples survive interspersed invalid notifications while lifting and starting",async()=>{
  const p=await pageFor("fishing");
  try{
    await p.evaluate(()=>pads[0].raw=true);
    await p.click("#connect-rod");
    await p.waitForFunction(()=>pads[0].mode===3);
    await p.evaluate(()=>{
      window.lifting=false;window.flickers=0;window.middle=0;
      let tick=0;
      setInterval(()=>{
        const a=lifting?707:0,b=lifting?707:1000;
        pads[0].send(++tick%2?[6,b,b>>8,a,a>>8,0,0,1,0,1,0,0,0,middle,1]:[6,...Array(14).fill(0)]);
      },52);
    });
    await p.waitForSelector("#start:visible",{timeout:4500});
    await p.evaluate(()=>{
      const start=document.getElementById("start");
      new MutationObserver(()=>{if(start.hidden)window.flickers++;}).observe(start,{attributes:true,attributeFilter:["hidden"]});
    });
    await p.waitForTimeout(450);
    await p.evaluate(()=>{window.lifting=true;});
    await p.waitForFunction(()=>Lakeside.motion.rod.rawLift>.8);
    await p.evaluate(()=>{window.lifting=false;});
    await p.waitForFunction(()=>Lakeside.motion.rod.rawLift<.06);
    await p.waitForTimeout(450);
    assert.equal(await p.evaluate(()=>window.flickers),0);
    // The packet rate halves, the key press still arrives once.
    await p.evaluate(()=>window.middle=4);
    await p.waitForSelector("#setup",{state:"hidden"});
    await p.evaluate(()=>window.middle=0);
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"ready");
  }finally{await p.close();}
});

// Read both split-screen cues and send the BLE event on the same frame.
// Separate driver round trips can outlast the whole receive window on software GL.
async function playCourtRally(page,raw){
  await page.evaluate(async raw=>{
    const cue=side=>document.getElementById("side"+side+"-cue");
    async function wait(side,label,ms){
      const end=performance.now()+ms;
      for(;;){
        const el=cue(side);
        if(el?.getClientRects().length && getComputedStyle(el).visibility==="visible" &&
          el.textContent.includes(label))return el;
        if(performance.now()>end)throw Error("P"+(1+side)+" expected "+label+", got "+el?.textContent);
        await new Promise(requestAnimationFrame);
      }
    }
    await wait(0,"轻挥发球",4000);
    for(let i=0;i<4;i++){
      const side=i%2;
      if(i){
        const active=await wait(side,"现在挥拍",raw?5200:4500);
        if(active.dataset.swing!=="now" || cue(1-side).dataset.swing==="now")
          throw Error("Wrong receiver highlight on stroke "+(i+1));
      }
      const d=pads[side];
      if(raw){
        d.speed=side?-295:295;
        setTimeout(()=>{d.speed=-d.speed;},115);
        setTimeout(()=>{d.speed=0;},210);
      }else d.send([2,8,1,127]);
      await wait(side,"对手接球",raw?2400:2200);
    }
  },raw);
}

test("two court controllers serve and exchange real swing notifications in split screen",async()=>{
  const p=await pageFor("badminton");
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  try{
    // Motion firmware advertises 06 even when its native stroke detector
    // is running. A claim with mode=3 silently turns off 02 and 03, so it is
    // for the menus only, where held keys matter and nobody swings.
    await p.evaluate(()=>pads.forEach(d=>d.raw=true));
    await p.click("[data-mode=duel]");
    for(let i=0;i<2;i++){
      await p.click("#link"+i);
      await p.waitForSelector("#slot"+i+".ready");
      await p.click("#close");
    }
    await p.waitForTimeout(180);
    assert.deepEqual(await p.evaluate(()=>pads.map(d=>d.mode??0)),[3,3]);
    // The second pad's next key must not silently change how many people play.
    await p.evaluate(()=>{for(const keys of [0,2,0])pads[1].send([6,0,0,232,3,0,0,0,0,0,0,0,0,keys,1]);});
    assert.equal(await p.getAttribute('[data-mode=duel]','aria-pressed'),'true');
    await p.click("#play");
    await p.waitForFunction(()=>pads.every(d=>!d.mode));
    await playCourtRally(p,false);
    assert.deepEqual(errors,[]);
  }catch(e){console.log(errors,await p.locator("#court").innerText().catch(()=>""));throw e;}finally{await p.close();}
});

test("dual raw pads learn idle separately, P1 serves, P2 returns and only the right side responds",async()=>{
  const p=await pageFor("badminton");
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  try{
    await p.evaluate(()=>{for(const d of pads)d.raw=true;});
    await p.click("[data-mode=duel]");
    for(let i=0;i<2;i++){
      await p.click("#link"+i);
      await p.waitForSelector("#slot"+i+".ready");
      await p.locator('[data-lcd="test"]').click();
      await p.locator('[data-lcd="switchStroke"]').click();
      await p.waitForFunction(i=>pads[i].mode===3,i);
      if(i===0)assert.equal(await p.evaluate(()=>pads[1].mode),undefined);
      await p.click("#close");
    }
    await p.waitForFunction(()=>pads.every(d=>d.mode===3),null,{timeout:2200});
    await p.evaluate(()=>{
      pads.forEach(d=>{
        d.speed=0;
        d.tick=()=>{const s=d.speed;d.send([6,0,0,232,3,0,0,s,s>>8,1,0,0,0,d.keys||0,1]);};
        setInterval(d.tick,42);
      });
    });
    await p.waitForTimeout(580);
    await p.click("#play");
    await playCourtRally(p,true);
    assert.deepEqual(errors,[]);
  }finally{await p.close();}
});

test("P2 uses six-axis motion and its visible handle follows a left-hand circle without P1 reeling",async()=>{
  const p=await pageFor("fishing");
  try{
    await p.evaluate(()=>{
      window.lean=0;window.speed=0;window.angle=0;
      pads.forEach(pad=>pad.raw=true);
      window.emit=(i,a,g)=>{
        const bytes=[6];
        for(const value of [...a,...g]){const n=Math.round(value);bytes.push(n,n>>8);}
        pads[i].send([...bytes,0,1]);
      };
      setInterval(()=>{
        if(pads[0].mode===3)emit(0,[1000*Math.cos(lean),1000*Math.sin(lean),0],[0,0,0]);
        if(pads[1].mode!==3)return;
        angle-=speed*Math.PI*2*.04;
        emit(1,[0,1000,0],[speed*100*Math.cos(angle),0,speed*96*Math.sin(angle)]);
      },40);
    });
    await p.click("#connect-rod");
    await p.click("#add-reel");
    await p.waitForFunction(()=>pads[1].mode===3);
    await p.waitForSelector("#start:visible");
    await p.evaluate(()=>window.speed=1.25);
    await p.waitForFunction(()=>Lakeside.motion.reel.rate>.6);
    assert.equal(await p.evaluate(()=>Lakeside.motion.reel.reelSource),null,"winds before any circle is known");
    await p.waitForFunction(()=>Lakeside.motion.reel.reelSource==="tip");
    await p.locator('#reel-cal-status').filter({hasText:"圈/秒"}).waitFor();
    await p.click("#start");
    await p.waitForFunction(()=>!document.querySelector("#setup").open && Lakeside.scene.crank);
    const read=()=>p.evaluate(()=>[Lakeside.motion.reel.reelTurns,-Lakeside.scene.crank.rotation.x/(2*Math.PI)]);
    await p.waitForTimeout(680);
    const start=await read();
    await p.waitForTimeout(1400);
    await p.evaluate(()=>window.speed=0);
    await p.waitForTimeout(460);
    const end=await read();
    assert(end[0]>start[0]+.6);
    assert(Math.abs((end[0]-start[0])-(end[1]-start[1]))<.22,JSON.stringify({start,end}));
    await p.waitForTimeout(325);
    assert(Math.abs((await read())[1]-end[1])<.025);
    assert(await p.evaluate(()=>Lakeside.motion.reel.rate===0 && Lakeside.motion.rod.rawLift<.06));
  }finally{await p.close();}
});

test("the bottom key starts from a pad that has only just connected, and never casts",async()=>{
  const p=await pageFor("fishing");
  try{
    await p.click("#connect-rod");
    await p.waitForFunction(()=>Lakeside.pads.rod.phase==="paired" && Lakeside.pads.rod.axes);
    await p.evaluate(()=>{
      window.angle=0;window.key=0;
      window.tapRod=k=>{key=k;pads[0].rod(angle,key);key=0;pads[0].rod(angle,key);};
      window.stream=setInterval(()=>pads[0].rod(angle,key),40);
      // Two packets, then the key. No rest, no second pose.
      pads[0].rod(0);tapRod(4);
    });
    await p.waitForFunction(()=>!document.getElementById("setup").open);
    await p.waitForTimeout(300);
    await p.evaluate(()=>tapRod(4));
    await p.evaluate(()=>{key=4;});
    await p.waitForTimeout(700);
    await p.evaluate(()=>{key=0;});
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"ready","the bottom key never casts");
  }finally{await p.close();}
});

test("P1 plays flat or on edge, and each setup key press acts once and never as a cast",async()=>{
  const p=await pageFor("fishing");
  try{
    await p.click("#connect-rod");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{
      window.angle=0;window.key=0;window.flat=true;
      window.sendRod=()=>flat?pads[0].pose(0,-angle,key):pads[0].rod(angle,key);
      window.tapRod=k=>{key=k;sendRod();key=0;sendRod();};
      window.stream=setInterval(sendRod,40);
    });
    const lift=()=>p.waitForFunction(()=>Lakeside.motion.rod.rawLift>.75);
    const rest=()=>p.waitForFunction(()=>Lakeside.motion.rod.rawLift<.06);
    const setupStays=async why=>{await p.waitForTimeout(350);assert(await p.isVisible("#setup"),why);};
    // Lying flat used to be refused. Now it lifts, and so does the lesson's side grip.
    await p.waitForSelector("#start:visible");
    await p.waitForTimeout(450);
    await p.evaluate(()=>{angle=41;});await lift();
    await p.evaluate(()=>{angle=0;});await rest();
    await p.evaluate(()=>{flat=false;});await rest();
    await p.waitForTimeout(450);
    await p.evaluate(()=>{angle=41;});await lift();
    if(process.env.MAGIC_QA)await p.screenshot({path:process.env.MAGIC_QA+"/p1-lift.jpg"});
    await p.evaluate(()=>{angle=0;});await rest();
    const lcd=await p.evaluate(()=>Lakeside.padLines('rod',performance.now()));
    assert.match(lcd.join(""),/开始钓鱼.*下键确认/);
    assert(lcd.every(line=>Buffer.byteLength(line)<=18));
    // Top and middle only choose. A long middle press belongs to the arcade.
    await p.evaluate(()=>tapRod(1));await setupStays("the top key does not confirm");
    await p.evaluate(()=>{key=2;});await p.waitForTimeout(1200);
    await p.evaluate(()=>{key=0;});await setupStays("a held middle key does nothing here");
    // Nothing gets through the lesson, not even a key that is still down when it closes.
    await p.click("#watch-lesson");
    await p.waitForSelector("#motion-lesson[open]");
    await p.evaluate(()=>tapRod(4));
    await p.waitForTimeout(100);
    await p.evaluate(()=>{key=4;});
    await p.waitForTimeout(100);
    await p.click("#close-lesson");
    await setupStays("a key held since the lesson is not a new press");
    await p.evaluate(()=>{key=0;pads[0].rod(0,0,0);});await setupStays("nor is letting go of it");
    // The top and middle presses above moved the choice. Put it back on Start.
    await p.evaluate(()=>{while(document.querySelector(".pad-choice")?.id!=="start")tapRod(1);});
    await p.evaluate(()=>{key=4;sendRod();});
    await p.waitForSelector("#setup",{state:"hidden"});
    await p.waitForTimeout(350);
    await p.evaluate(()=>{key=0;});
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"ready","the start press cannot double as a cast");
    const grip=await p.evaluate(()=>JSON.parse(localStorage.getItem("passport-fishing-bindings-v1")).rod);
    assert(grip.rodCalibrated && grip.neutral[0]>.98 && grip.rodTangent[1]>.98,JSON.stringify(grip));
  }finally{await p.close();}
});

test("P1 setup mirrors the lifted pad from two sides, ignores keys in settings and fits small phones",async()=>{
  const p=await pageFor("fishing");
  try {
    await p.click("#connect-rod");
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{
      window.angle=0;
      window.stream=setInterval(()=>pads[0].rod(angle),48);
    });
    await p.waitForSelector("#start:visible");
    await p.click("#more-settings");
    await p.waitForSelector("#tuning:visible");
    await p.evaluate(()=>{for(const key of [4,2,1]){pads[0].rod(angle,key);pads[0].rod(angle);}});
    await p.waitForTimeout(500);
    assert(await p.isVisible("#tuning"),"the pad does not act on a page it cannot steer");
    await p.click("#more-settings");
    await p.waitForSelector('#rod-class[data-stage="grip"]');
    await p.evaluate(()=>{angle=43;});
    // Both strips show the same moment of the lift the hand is really making.
    await p.waitForFunction(()=>{
      const [front,side]=Array.from(document.querySelectorAll('#rod-demo .lesson-pose > span'),n=>n.style);
      return side && /rod\.webp\?v=/.test(front.backgroundImage) && /rod-side\.webp\?v=/.test(side.backgroundImage) &&
        front.backgroundPosition===side.backgroundPosition && side.backgroundPosition!=='0% 0%';
    });
    await p.evaluate(()=>{angle=0;});
    for(const [width,height] of [[390,844],[320,568],[568,320]]){
      await p.setViewportSize({width,height});
      for(const selector of ['#rod-demo .rod-side','#start','#watch-lesson']){
        const bounds=await p.locator(selector).boundingBox();
        assert(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+1 &&
          bounds.y>=0 && bounds.y+bounds.height<=height+1,selector+' must be on screen at '+width);
      }
    }
    assert.equal(await p.evaluate(()=>Lakeside.game.phase),"ready");
  }finally{await p.close();}
});

test("a bad old saved pose is harmless, and the pose that replaces it reconnects ready",async()=>{
  const p=await pageFor("fishing");
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('passport-fishing-bindings-v1')).rod);
  const connect=async()=>{
    await p.reload();
    await p.click('#connect-rod');
    await p.waitForFunction(()=>pads[0].mode===2);
    await p.evaluate(()=>{window.angle=0;window.stream=setInterval(()=>pads[0].rod(angle),42);});
    await p.waitForFunction(()=>Lakeside.motion.rod.steadyProgress()===1);
  };
  try{
    await p.evaluate(()=>{
      const rod={id:pads[0].id,name:pads[0].name,neutral:[0,0,1],rodTangent:[0,1,0],
        rodSpan:.7,rodCalibrated:true};
      localStorage.setItem('passport-fishing-bindings-v1',JSON.stringify({rod,mode:'single'}));
    });
    await connect();
    await p.waitForSelector('#start:visible');
    assert(await p.evaluate(()=>Lakeside.motion.rod.rawLift)<.06);
    await p.evaluate(()=>{angle=42;});
    await p.waitForFunction(()=>Lakeside.motion.rod.rawLift>.8);
    await p.evaluate(()=>{angle=0;});
    await p.waitForFunction(()=>Lakeside.motion.rod.rawLift<.06);
    await p.click('#start');
    const grip=await saved();
    assert(grip.neutral[0]>.98 && grip.rodTangent[1]>.98);
    await connect();
    assert(await p.isVisible('#start'));
    assert.deepEqual(await saved(),grip);
  }finally{await p.close();}
});

for (const lang of ["zh","en"]) test("wand rate is confirmed on the wire and reversible / "+lang, async()=>{
  const p=await pageFor("magic",10,true,lang);
  try {
    await p.evaluate(()=>{
      const pad=pads[0];pad.raw=pad.timed=true;
      let tick=0;
      function emit(){
        const hz=pad.hz;
        if(pad.mode===3 && pad.gatt.connected) {
          const raw=[6,232,3,0,0,0,0,0,0,0,0,0,0,0,1];
          tick+=hz===50?20:40;
          if(hz)raw.push(hz,tick,tick>>8,tick>>16,tick>>24);
          pad.send(raw);
        }
        setTimeout(emit,hz===50?20:40);
      }
      emit();
    });
    await p.click("#link0");
    const active=hz=>p.locator('.wand-rate:visible [data-hz="'+hz+'"][aria-pressed=true]').waitFor();
    await active(25);
    await p.click('.wand-rate:visible [data-hz="50"]');
    await active(50);
    await p.waitForFunction(()=>pads[0].hz===50 && /[0-9]/.test(document.querySelector(".rate-readout").textContent));
    for (const width of [1440,390,320]){
      await p.setViewportSize({width,height:width>600?900:800});
      const el=p.locator(".wand-rate:visible");
      await el.scrollIntoViewIfNeeded();
      // Wait for the responsive layout and the selected-button transition to settle.
      await p.waitForFunction(()=>{
        const el=[...document.querySelectorAll(".wand-rate")].find(node=>node.getClientRects().length);
        const active=el?.querySelector('[aria-pressed="true"]');
        if(!active)return false;
        const rect=active.getBoundingClientRect();
        return getComputedStyle(active).backgroundColor!==getComputedStyle(el.querySelector('[aria-pressed="false"]')).backgroundColor &&
          active.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      },null,{timeout:2000});
      const b=await el.boundingBox();
      assert(b.x>=0 && b.x+b.width<=width+1, JSON.stringify(b));
      if(process.env.MAGIC_QA)await p.screenshot({path:process.env.MAGIC_QA+"/rate-"+lang+"-"+width+".png"});
    }
    await p.setViewportSize({width:1280,height:800});
    await p.click("[data-mode=duel]");
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#rival-list button");
    await p.click('#game-room [data-hz="25"]');
    await active(25);
    if(process.env.MAGIC_QA)await p.screenshot({path:process.env.MAGIC_QA+"/rate-room-"+lang+".png"});
    assert.equal(await p.evaluate(()=>pads[0].hz),25);
    await p.evaluate(()=>pads[0].gatt.disconnect());
    await p.waitForFunction(()=>![...document.querySelectorAll(".wand-rate")].some(e=>!e.hidden));
  } finally { await p.close(); }
});
test("a legacy pad ignores the extension and stays on 25 Hz",async()=>{
  const p=await pageFor("magic");
  try {
    await p.evaluate(()=>{
      const pad=pads[0];pad.raw=true;
      setInterval(()=>{if(pad.mode===3)pad.send([6,232,3,0,0,0,0,0,0,0,0,0,0,0,1]);},40);
    });
    await p.click("#link0");
    await p.waitForFunction(()=>document.querySelector(".rate-readout").textContent.includes("旧版"));
    assert(await p.locator('.wand-rate:visible [data-hz="50"]').isDisabled());
    assert.equal(await p.evaluate(()=>pads[0].mode),3);
  }finally{await p.close();}
});

async function connectTimedWand(p) {
  await p.evaluate(()=>{
    const pad=pads[0];
    pad.raw=pad.timed=true;
    let tick=0;
    window.playWandFrame=(speed=0,keys=0,elapsed)=>{
      const hz=pad.hz;
      if(pad.mode!==3 || !pad.gatt.connected)return;
      // 25 degrees to the right of vertical when the button goes down.
      const raw=[6,0,0,906,906>>8,423,423>>8,speed,speed>>8,0,0,0,0,keys,1];
      tick+=elapsed ?? (hz===50?20:40);
      if(hz)raw.push(hz,tick,tick>>8,tick>>16,tick>>24);
      pad.send(raw);
    };
    window.sampleTimer=setInterval(()=>window.playWandFrame(),40);
  });
  await p.click("#link0");
  await p.click('.wand-rate:visible [data-hz="50"]:enabled');
  await p.waitForSelector('.wand-rate:visible [data-hz="50"][aria-pressed=true]');
}
test("50 Hz wand: a top-key sweep after aiming off-centre stays horizontal on the canvas and casts once",async()=>{
  const p=await pageFor("magic",3);
  try {
    await connectTimedWand(p);
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#step-lesson:visible");
    const trace=await p.evaluate(()=>{
      clearInterval(window.sampleTimer);
      for(let i=0;i<3;i++)playWandFrame(0,1);
      for(let i=0;i<15;i++)playWandFrame(-80,1);
      for(let i=0;i<2;i++)playWandFrame(0,1);
      const screen=__magic.state.stroke.screen.slice();
      playWandFrame(0,0);
      playWandFrame(0,0);
      return screen;
    });
    const stage=await p.locator("#trail-canvas").boundingBox();
    assert((trace.at(-1).x-trace[0].x)*stage.width>.53*Math.min(stage.width,stage.height));
    assert(trace.every(q=>Math.abs(q.y-trace[0].y)<.01));
    await p.waitForFunction(()=>__magic.strokeLog.length===1);
    assert.deepEqual(await p.evaluate(()=>__magic.strokeLog.map(l=>l.res?.id)),["stupefy"]);
    assert(!await p.evaluate(()=>__magic.state.lesson.results.expelliarmus));
  }finally{await p.close();}
});

test("50 Hz wand lab discards a real gap, waits for release and records the next stroke once",async()=>{
  const p=await pageFor("magic");
  try {
    await connectTimedWand(p);
    await p.click("#wand-lab");
    await p.click("#lab-level");
    await p.evaluate(()=>{
      clearInterval(window.sampleTimer);
      playWandFrame();
      for(let i=0;i<10;i++)playWandFrame(-80,1);
      playWandFrame(-80,1,160);
      for(let i=0;i<10;i++)playWandFrame(-80,1);
      playWandFrame();
    });
    await p.waitForTimeout(430);
    assert.equal(await p.textContent("#lab-log"),"");
    assert.equal(await p.locator("#lab-path polyline").count(),0);
    const drawn=await p.evaluate(()=>{
      for(let i=0;i<3;i++)playWandFrame(0,1);
      for(let i=0;i<15;i++)playWandFrame(-80,1);
      for(let i=0;i<2;i++)playWandFrame(0,1);
      const line=()=>document.querySelector("#lab-path polyline:last-of-type").getAttribute("points");
      const first=line();
      for(let i=0;i<12;i++)playWandFrame(-80,1);
      const last=line();
      playWandFrame();
      return {first,last};
    });
    await p.waitForFunction(()=>document.querySelector("#lab-log").textContent.length);
    assert.match(await p.innerText("#lab-stats"),/流星击 1[ ]*\/[ ]*1/);
    const firstPoints=drawn.first.split(" ");
    const finalPoints=drawn.last.split(" ");
    assert.equal(finalPoints.length,firstPoints.length+12);
    assert.deepEqual(finalPoints.slice(0,firstPoints.length),firstPoints);
    assert.equal(await p.locator("#lab-path polyline").last().getAttribute("points"),drawn.last);
  }finally{await p.close();}
});

test("50 Hz wand keeps the first dot and the full visible path during a long stroke",async()=>{
  const p=await pageFor("magic",3);
  try {
    await connectTimedWand(p);
    await p.click("#btn-connect-wand");
    await p.waitForSelector("#step-lesson:visible");
    const report=await p.evaluate(async()=>{
      clearInterval(sampleTimer);
      const proto=WandOverlay2D.prototype, render=proto.render;
      let frame;
      proto.render=function(){
        render.call(this);
        frame=this.trail.slice();
      };
      try {
        for(let i=0;i<3;i++)playWandFrame(0,1);
        for(let i=0;i<75;i++)playWandFrame(-10,1);
        const firstHalf=__magic.state.stroke.screen.slice();
        for(let i=0;i<75;i++)playWandFrame(-10,1);
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const {pts,screen}=__magic.state.stroke;
        return {firstHalf,frame,screen,degrees:pts.at(-1).x};
      } finally {
        proto.render=render;
        playWandFrame();
      }
    });
    assert(report.degrees>29 && report.degrees<31);
    assert(report.screen.length>150);
    assert.deepEqual(report.frame,report.screen);
    assert.deepEqual(report.frame.slice(0,report.firstHalf.length),report.firstHalf);
  }finally{await p.close();}
});

// Observe real media requests without replacing the player's event handling or timing.
async function listenToCalibration(page) {
  await page.evaluate(()=>{
    window.cueFiles=[];
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      const match=this.src.match(/\/(?:calibration|voices)\/([^/]+)\/(grip(?:-[a-z]+)?|[a-z-]+)\.mp3$/);
      if(match)cueFiles.push(match[1]+"/"+match[2]);
      return play.apply(this,args);
    };
  });
}
for(const lang of ["zh","en"]){
  const locale=lang==="en"?"en-GB":"zh";
  test("calibration voices follow a diagonal wand tilt and the extra left step / "+lang,async()=>{
    const p=await pageFor("magic",0,false,lang);
    try{
      await listenToCalibration(p);
      await p.click("#link0");
      await p.click("#wand-settings");
      await p.click("#wand-calibrate");
      await p.waitForSelector("#step-grip");
      await p.evaluate(()=>{
        window.angle=0;
        pads[0].pose(0,-90,4);pads[0].pose(0,-90,0);
        window.timer=setInterval(()=>pads[0].pose(angle,-90+angle,0),45);
      });
      for(const [phase,angle] of [["flick",16],["left",-16]]){
        await p.waitForFunction(phase=>__magic.state.gripPhase===phase,phase);
        await p.evaluate(a=>{window.angle=a;},angle);
        await p.waitForTimeout(480);
        await p.evaluate(()=>{window.angle=0;});
      }
      await p.waitForFunction(()=>__magic.state.gripPhase==="check");
      await p.evaluate(()=>clearInterval(timer));
      assert.deepEqual(await p.evaluate(()=>cueFiles.filter(x=>x.includes("/grip"))),
        ["grip-right","grip-left"].map(x=>locale+"/"+x),"the two lines that name the old casting key stay silent");
      const spoken=await p.evaluate(()=>cueFiles.length);
      await p.click("#btn-grip-redo");
      assert.equal(await p.evaluate(()=>cueFiles.length),spoken);
    }finally{await p.close();}
  });
  test("calibration voices track the four swing exercises / "+lang,async()=>{
    const p=await pageFor("badminton",10,true,lang);
    try{
      await listenToCalibration(p);
      await p.click("#link0");
      await p.waitForSelector("#slot0.ready");
      await p.click('[data-lcd="drill"]');
      for(let n=0;n<4;n++)await p.click('[data-lcd="skipDrill"]');
      assert.deepEqual(await p.evaluate(()=>cueFiles),["forehand","backhand","drop","fast","ready"].map(x=>locale+"/"+x));
      await p.click("#close");
    }finally{await p.close();}
  });
  test("no calibration voice is ever played for the rod or the reel / "+lang,async()=>{
    const p=await pageFor("fishing",10,true,lang);
    try{
      await listenToCalibration(p);
      await p.click("#connect-rod");
      await p.waitForFunction(()=>pads[0].mode===2);
      await p.evaluate(()=>{
        window.angle=0;
        setInterval(()=>pads[0].rod(angle),40);
        window.tap=key=>{pads[0].rod(angle,key);pads[0].rod(angle,0);};
      });
      // Everything that used to speak: resting, lifting, confirming, adding P2, starting.
      await p.waitForSelector("#start:visible");
      await p.waitForTimeout(500);
      await p.evaluate(()=>{angle=41;});
      await p.waitForTimeout(450);
      await p.evaluate(()=>{angle=0;});
      await p.click("#add-reel");
      await p.waitForFunction(()=>pads[1].mode===2);
      await p.evaluate(()=>setInterval(()=>pads[1].pose(0,0),40));
      await p.waitForSelector("#start:visible");
      await p.click("#more-settings");
      await p.click("#rod-neutral");
      await p.click("#reel-start");
      await p.click("#more-settings");
      await p.waitForTimeout(450);
      await p.evaluate(()=>tap(4));
      await p.waitForSelector("#setup",{state:"hidden"});
      await p.waitForTimeout(600);
      assert.deepEqual(await p.evaluate(()=>cueFiles),[]);
      assert.doesNotMatch(await p.evaluate(()=>document.body.innerText),/校准|calibrat/i);
    }finally{await p.close();}
  });
}
