// Connect a pad, press the bottom key, fish. No setup step on the way, in zh and en.
// Serve site/dist on ARCADE_URL and run with Playwright + Chromium. SHOTS=<folder> keeps pictures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.ARCADE_URL||'http://127.0.0.1:8916/';
const CALIBRATION=/校准|校正|握稳|静止|保持不动|calibrat|hold still|keep still/i;

// Two factory pads sending the 25 Hz six-axis stream (06), moved by a small simulated hand.
function controllers(){
  const RAD=Math.PI/180;
  class Pad extends EventTarget {
    constructor(id){
      super();
      this.id=id;this.name='Passport-'+id;this.keys=0;this.screen=['','',''];this.longest=0;
      this.face=20;this.tip=12;this.goal=12;this.speed=260;this.turns=0;this.angle=0;
      this.raw=true;this.mute=false;
      this.input=new EventTarget();
      this.input.startNotifications=async()=>this.input;
      const output={writeValueWithResponse:async data=>{
        const b=new Uint8Array(data.buffer||data,data.byteOffset||0,data.byteLength);
        if(b[0]>=16 && b[0]<=18){
          this.longest=Math.max(this.longest,b.length-2);
          this.screen[b[0]-16]=new TextDecoder('utf-8',{fatal:true}).decode(b.slice(2));
        }
        if(b[0]!==1)return;
        this.slot=b[2];this.mode=b[3];
        if(this.slot)setTimeout(()=>this.send([1,1,this.slot,(this.raw?128:0)|(this.mode>=2?51:35)]),5);
      }};
      this.gatt={connected:false,connect:async()=>{
        this.gatt.connected=true;
        this.timer??=setInterval(()=>this.sample(),40);
        return {getPrimaryService:async()=>({getCharacteristic:async id=>id.startsWith('97c10002')?this.input:output})};
      },disconnect:()=>{this.gatt.connected=false;this.dispatchEvent(new Event('gattserverdisconnected'));}};
    }
    send(bytes){this.input.value=new DataView(Uint8Array.from(bytes).buffer);this.input.dispatchEvent(new Event('characteristicvaluechanged'));}
    sample(){
      if(!this.gatt.connected || !(this.mode>=2))return;
      const step=Math.max(-this.speed*.04,Math.min(this.speed*.04,this.goal-this.tip));
      this.tip+=step;
      const e=(this.tip+.3*Math.sin(performance.now()/97))*RAD,f=this.face*RAD;
      let up=[Math.cos(e)*Math.cos(f),Math.sin(e),Math.cos(e)*Math.sin(f)];
      let gyro=[-Math.sin(f)*step/.04,0,Math.cos(f)*step/.04].map(x=>-x);
      if(this.turns){
        const w=.32,rate=360*this.turns*w;
        this.angle+=2*Math.PI*this.turns*.04;
        up=[Math.cos(w),Math.sin(w)*Math.cos(this.angle),Math.sin(w)*Math.sin(this.angle)];
        gyro=[0,rate*Math.sin(this.angle),-rate*Math.cos(this.angle)];
      }
      if(this.mute)return;
      if(this.mode===2){
        const pose=[Math.atan2(-up[0],Math.hypot(up[1],up[2])),Math.atan2(-up[1],up[2])].map(a=>Math.round(a/RAD*100));
        return this.send([5,...pose.flatMap(x=>[x&255,x>>8&255]),this.keys,1]);
      }
      const words=[...up.map(x=>Math.round(x*1000)),...gyro.map(x=>Math.round(x))];
      this.send([6,...words.flatMap(x=>[x&255,x>>8&255]),this.keys,1]);
    }
  }
  const pads=window.pads=[new Pad('AF32'),new Pad('B234')];
  let index=window===window.top?0:1; // In the arcade P1 belongs to the parent page.
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>pads[index++],getDevices:async()=>[]}});
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  const shot=(page,name)=>process.env.SHOTS?page.screenshot({path:process.env.SHOTS+'/fish-'+name+'.png'}):null;
  const catchFish=async lang=>{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(l=>window.__AP_LANG=l,lang);
    await page.addInitScript(controllers);
    await page.goto(new URL('fishing/index.html?lang='+lang,base).href);
    await page.locator('#setup[open]').waitFor();
    const press=async(key,ms=110)=>{
      await page.evaluate(k=>{pads[0].keys=k;pads[0].sample();},key);
      await page.waitForTimeout(ms);
      await page.evaluate(()=>{pads[0].keys=0;pads[0].sample();});
      await page.waitForTimeout(80);
    };
    const screen=()=>page.evaluate(()=>pads[0].screen);
    const setupText=()=>page.evaluate(()=>document.getElementById('setup').innerText);
    const phase=()=>page.evaluate(()=>Lakeside.game.phase);

    // 1. Connecting is the only step. The hand never holds still for it.
    await page.evaluate(()=>{window.sway=setInterval(()=>{pads[0].goal=12+14*Math.sin(performance.now()/260);},40);});
    const connected=Date.now();
    await page.locator('#connect-rod').click();
    await page.locator('#start').waitFor({state:'visible'});
    const wait=Date.now()-connected;
    assert(wait<2500,'Start appears '+wait+' ms after connecting a moving pad');
    assert.doesNotMatch(await setupText(),CALIBRATION);
    await page.waitForFunction(()=>pads[0].screen[1]);
    assert.equal((await screen())[1],lang==='zh'?'开始钓鱼':'START');
    await page.evaluate(()=>{clearInterval(sway);pads[0].goal=12;});
    await page.waitForTimeout(500);
    await shot(page,lang+'-setup');

    // 2. Middle moves the choice, a long middle press does not, bottom confirms.
    await press(2);
    assert.equal(await page.evaluate(()=>document.querySelector('.pad-choice')?.id),'fish-drill');
    await press(2,1500);
    assert.equal(await page.evaluate(()=>document.querySelector('.pad-choice')?.id),'fish-drill');
    await press(1);
    assert.equal(await page.evaluate(()=>document.querySelector('.pad-choice')?.id),'start');
    await press(4);
    await page.locator('#setup').waitFor({state:'hidden'});
    assert.equal(await phase(),'ready','the confirming press does not cast');
    assert(await page.evaluate(()=>Lakeside.motion.rod.rawLift)<.06,'the start press is the zero, tilted hold and all');

    // 3. A held top key charges in under a second, then only waits. Releasing casts.
    await page.evaluate(()=>{pads[0].keys=1;pads[0].sample();});
    await page.waitForTimeout(1000);
    await page.waitForFunction(()=>pads[0].screen[1]==='100%');
    await shot(page,lang+'-charge');
    await page.waitForTimeout(1500);
    assert.equal(await phase(),'ready');
    await page.evaluate(()=>{pads[0].keys=0;pads[0].sample();});
    await page.waitForFunction(()=>Lakeside.game.phase==='casting');

    // 4. Pause from the page, resume from the pad.
    await page.waitForFunction(()=>Lakeside.game.phase==='waiting');
    await page.keyboard.press('p');
    await page.waitForFunction(()=>Lakeside.game.paused && /下键继续|BOTTOM: RESUME/.test(pads[0].screen[1]));
    await press(4);
    assert.equal(await page.evaluate(()=>Lakeside.game.paused),false);

    // 5. Lift on the bite and land the fish by following the cues.
    await page.waitForFunction(()=>Lakeside.game.phase==='bite',null,{timeout:45000});
    await page.waitForFunction(()=>/LIFT NOW|现在扬竿/.test(pads[0].screen[1]));
    await page.evaluate(()=>{pads[0].goal=48;});
    await page.waitForFunction(()=>Lakeside.game.phase==='fight',null,{timeout:4000});
    await page.waitForTimeout(700);
    await shot(page,lang+'-fight');
    await page.evaluate(()=>{window.angler=setInterval(()=>{
      const g=Lakeside.game,c=g.fightCue;
      pads[0].goal=c==='jump'?14:c==='reef'||c==='pump'?52:38;
      pads[0].face=20+(c==='lean-left'?-38:c==='lean-right'?38:0);
    },60);});
    await page.waitForFunction(()=>['caught','lost'].includes(Lakeside.game.phase),null,{timeout:120000});
    const result=await page.evaluate(()=>[Lakeside.game.phase,Lakeside.game.reason]);
    assert.equal(result[0],'caught',result[1]);
    await page.evaluate(()=>{clearInterval(angler);pads[0].face=20;pads[0].goal=12;});
    await page.waitForTimeout(500);
    await shot(page,lang+'-caught');

    // 6. P2 joins and winds at once. Its circle is remembered for that pad.
    await page.locator('#settings').click();
    await page.locator('#add-reel').click();
    await page.waitForFunction(()=>Lakeside.pads.reel.phase==='paired' && Lakeside.motion.reel.ready);
    await page.locator('#start').waitFor({state:'visible'});
    assert.doesNotMatch(await setupText(),CALIBRATION);
    const wound=await page.evaluate(async()=>{
      const reel=Lakeside.motion.reel,from=performance.now();
      pads[1].turns=1.2;
      while(reel.rate<.5 && performance.now()-from<4000)await new Promise(r=>setTimeout(r,20));
      return {ms:performance.now()-from,learned:reel.reelCalibrated,rate:reel.rate};
    });
    assert(wound.rate>=.5 && wound.ms<900 && !wound.learned,'P2 winds before anything is learned '+JSON.stringify(wound));
    await shot(page,lang+'-reel');
    await page.waitForFunction(()=>Lakeside.motion.reel.reelCalibrated);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('passport-fishing-bindings-v1')).reelFits[0].id),'B234');
    await page.evaluate(()=>{pads[1].turns=0;});

    // 7. Re-centring is there for those who look for it, and nowhere else.
    await page.locator('#more-settings').click();
    const tools=page.locator('#pad-tools');
    await tools.scrollIntoViewIfNeeded();
    assert.match(await tools.innerText(),lang==='zh'?/鱼竿回中[\s\S]*重新适应转轮/:/Re-centre rod[\s\S]*Relearn reel/);
    await shot(page,lang+'-settings');
    await page.evaluate(()=>{pads[0].goal=30;});
    await page.waitForTimeout(300);
    await page.locator('#rod-neutral').click();
    assert(await page.evaluate(()=>Lakeside.motion.rod.rawLift)<.06);
    if(lang==='en')assert.doesNotMatch(await setupText(),/[\u4e00-\u9fff]/);

    assert(await page.evaluate(()=>Math.max(...pads.map(p=>p.longest)))<=18,'pad lines fit 18 bytes');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(lang,'start ready in',wait,'ms; P2 winding after',Math.round(wound.ms),'ms; caught a fish');
  };

  // An older pad (05, roll and pitch only), thrown by hand, over a radio that drops out.
  const olderPad=async()=>{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>window.__AP_LANG='zh');
    await page.addInitScript(controllers);
    await page.goto(new URL('fishing/index.html?lang=zh',base).href);
    await page.evaluate(()=>{for(const p of pads)p.raw=false;});
    await page.locator('#connect-rod').click();
    await page.locator('#start').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>pads[0].mode),2);
    const swing=()=>page.evaluate(async()=>{
      const at=(deg,ms)=>{pads[0].goal=deg;return new Promise(r=>setTimeout(r,ms));};
      pads[0].speed=330;
      await at(12,300);await at(62,420);await at(8,360);await at(12,200);
    });
    // The practice throw needs no setup either.
    await page.locator('#fish-drill').click();
    await page.locator('#rod-class[data-stage="cast"]').waitFor();
    await swing();
    await page.locator('#rod-class[data-stage="strike"]').waitFor();
    await page.evaluate(()=>{pads[0].goal=48;});
    await page.locator('#rod-class[data-stage="done"]').waitFor();
    await page.evaluate(()=>{pads[0].goal=12;});
    await page.waitForTimeout(500);
    await page.locator('#start').click();
    // Wait for the sea, as a player would. Then stall the radio and throw with the first
    // packet after it: one low sample is all the game gets before the rod goes back.
    await page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
    await page.evaluate(async()=>{
      const p=pads[0], at=ms=>new Promise(r=>setTimeout(r,ms));
      p.mute=true;await at(600);
      p.mute=false;p.sample();
      p.goal=62;await at(420);p.goal=8;await at(360);p.goal=12;
    });
    await page.waitForFunction(()=>Lakeside.game.phase!=='ready');
    assert(await page.evaluate(()=>Lakeside.game.thrown),'cast by throwing, no key');
    await page.evaluate(()=>{pads[0].mute=true;});
    await page.waitForTimeout(540);
    assert.equal(await page.evaluate(()=>{const p=Lakeside.game.paused;pads[0].mute=false;return p;}),false,'half a second without data does not pause');
    await page.waitForFunction(()=>Lakeside.game.phase==='bite',null,{timeout:45000});
    // In one go, so a busy test machine cannot let the fish go first.
    const [before,...cut]=await page.evaluate(async()=>{
      const g=Lakeside.game,until=performance.now()+8000;
      pads[0].goal=44;
      while((g.phase!=='fight' || pads[0].tip<44) && performance.now()<until)await new Promise(r=>setTimeout(r,15));
      await new Promise(r=>setTimeout(r,120));
      const lift=Lakeside.motion.rod.rawLift,phase=g.phase;
      pads[0].gatt.disconnect();
      return [lift,phase,g.reason,g.paused];
    });
    assert.deepEqual([cut[0],cut[2]],['fight',true],'a lost link pauses the fight: '+cut);
    await page.waitForFunction(()=>Lakeside.pads.rod.phase==='paired' && Lakeside.motion.rod.fresh(performance.now()));
    const after=await page.evaluate(()=>Lakeside.motion.rod.rawLift);
    assert(Math.abs(before-after)<.08,'the same raised rod after reconnecting: '+before+' / '+after);
    await page.waitForTimeout(150);
    await page.evaluate(()=>{pads[0].keys=4;pads[0].sample();});
    await page.waitForFunction(()=>!Lakeside.game.paused);
    assert.equal(await page.evaluate(()=>Lakeside.game.phase),'fight');
    await page.close();
    console.log('05 pad: practice, thrown cast, dropout and reconnect in a fight passed');
  };

  // Another player, or a hand that changes keys, can open the menu while a cast is charging.
  // It freezes the game with the key still down, and lets go once the key is up.
  const menuOverCharge=async()=>{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>window.__AP_LANG='zh');
    await page.addInitScript(controllers);
    await page.goto(new URL('fishing/index.html?lang=zh',base).href);
    await page.locator('#connect-rod').click();
    await page.locator('#start').waitFor({state:'visible'});
    const key=k=>page.evaluate(k=>{pads[0].keys=k;pads[0].sample();},k);
    await key(4);await page.waitForTimeout(100);await key(0);
    await page.locator('#setup').waitFor({state:'hidden'});
    const read=()=>page.evaluate(()=>({phase:Lakeside.game.phase,button:document.getElementById('cast').textContent,
      lines:Lakeside.padLines('rod',performance.now()).join('|')}));
    const idle=async why=>{
      await page.waitForTimeout(350);
      const now=await read();
      assert.equal(now.phase,'ready',why+' must not cast');
      assert.doesNotMatch(now.button+now.lines,/蓄力|松开抛竿|%/,why+' leaves no charge behind: '+JSON.stringify(now));
    };
    const openMenu=async()=>{
      await page.waitForTimeout(300);
      await key(1);
      await page.waitForTimeout(1900);
      assert.match((await read()).button,/100%/,'the cast was charging');
      assert.equal(await page.evaluate(()=>MotionRuntime.pause()),true);
      assert.doesNotMatch((await read()).lines,/蓄力/,'the charge ends as the menu opens');
    };
    const close=()=>page.evaluate(()=>new Promise(done=>{MotionRuntime.resume();
      const wait=setInterval(()=>{if(MotionRuntime.phase==='active'){clearInterval(wait);done();}},10);}));
    // Released under the menu.
    await openMenu();
    await page.waitForTimeout(250);await key(0);await page.waitForTimeout(250);
    await close();await idle('a key released under the menu');
    // A quick menu, closed before the radio would call it a gap.
    await openMenu();
    await key(0);
    await close();await idle('a menu closed at once');
    // Still down when the menu closes, then released.
    await openMenu();
    await close();await page.waitForTimeout(200);await key(0);
    await idle('a key held through the menu');
    // A press that lands while the game is still waking belongs to the menu.
    await openMenu();
    await key(0);await page.waitForTimeout(400);
    await page.evaluate(()=>MotionRuntime.resume());
    await page.waitForTimeout(150);
    await key(1);await page.waitForTimeout(80);await key(0);
    await page.waitForFunction(()=>MotionRuntime.phase==='active');
    await idle('a tap while the game wakes');
    // And the next ordinary press works as ever.
    await key(1);await page.waitForTimeout(500);
    assert.match((await read()).button,/蓄力/);
    await key(0);
    await page.waitForFunction(()=>Lakeside.game.phase==='casting');
    await page.close();
    console.log('menu over a charging cast: cancelled four ways, next press casts');
  };

  // Inside the arcade the rod is the pad the arcade already holds.
  const insideArcade=async()=>{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(15000);
    await page.addInitScript(controllers);
    await page.goto(new URL('motion/?lang=zh#fishing',base).href);
    await page.locator('#connect').click();
    let frame;
    for(let i=0;i<80 && !(frame=page.frames().find(f=>/\/fishing\//.test(f.url())));i++)await page.waitForTimeout(150);
    assert(frame,'fishing opens in the arcade');
    await frame.locator('#start').waitFor({state:'visible'});
    assert.doesNotMatch(await frame.evaluate(()=>document.getElementById('setup').innerText),CALIBRATION);
    await page.evaluate(()=>{pads[0].keys=4;pads[0].sample();});
    await page.waitForTimeout(120);
    await page.evaluate(()=>{pads[0].keys=0;pads[0].sample();});
    await frame.locator('#setup').waitFor({state:'hidden'});
    await page.waitForTimeout(700);
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/fish-arcade.png'});
    await page.close();
    console.log('arcade: borrowed P1 starts with the bottom key');
  };
  const started=Date.now(), only=process.argv[2];
  const parts={zh:()=>catchFish('zh'),en:()=>catchFish('en'),older:olderPad,menu:menuOverCharge,arcade:insideArcade};
  try{
    // Each part has its own page and pads, so they can share the clock.
    const results=await Promise.allSettled(Object.entries(parts).filter(([name])=>!only || name===only).map(async([name,run])=>{
      try{await run();}catch(error){error.message=name+': '+error.message;throw error;}
    }));
    const failures=results.filter(r=>r.status==='rejected');
    for(const {reason} of failures)console.error(reason);
    if(failures.length)process.exitCode=1;
    console.log(results.length-failures.length+' of '+results.length+' parts passed in '+Math.round((Date.now()-started)/1000)+' s');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
