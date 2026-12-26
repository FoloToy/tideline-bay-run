// First visit, returning profiles, real keyboard play, two BLE test doubles
// and the end-of-duel camera, on a private static copy with no live backend.
"use strict";
const { launch, open } = require("../tools/lab/stage.cjs");
const { mockWands } = require("./magic-entry.cjs");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const dist = path.resolve(__dirname, "../site/dist");
const qa = process.env.MAGIC_QA;
if (qa) fs.mkdirSync(qa,{recursive:true});
const check = process.argv[2] || "all";
const use = name => check === "all" || check === name;

function testRig(p) {
  const tick = async (n=1) => p.evaluate(count => {
    for (let i=0;i<count;i++) labClock.tick(1000/30);
    labClock.settle();
  },n);
  const start = async () => {
    await p.waitForFunction(() => window.__magic?.world?.court?.mere.value.image?.width && !document.body.classList.contains("awaiting-post"));
    await p.evaluate(() => labClock.start());
    await tick(2);
  };
  const click = async (selector,touch=false) => {
    const [x,y] = await p.locator(selector).first().evaluate(e => {
      const b=e.getBoundingClientRect();
      const x=b.x+b.width*.5,y=b.y+b.height*.5;
      if(!e.contains(document.elementFromPoint(x,y)))throw new Error(e.id+" is obscured");
      return [x,y];
    });
    if(touch) await p.touchscreen.tap(x,y);
    else await p.mouse.click(x,y);
    await tick(2);
  };
  const until = async (ready,limit=32) => {
    for(let i=0;i<limit;i++){
      if(await p.evaluate(ready))return;
      await tick(3);
      await p.waitForTimeout(18);
    }
    throw Error("Timed out: " + ready);
  };
  const snap = name => qa && p.screenshot({path:path.join(qa,name+".png")});
  const memory = () => p.evaluate(()=>({...__magic.world.renderer.info.memory}));
  const fight = async () => {
    for(const i of Array.from({length:30},(_,i)=>[1,3,5,4][i%4])){
      if(await p.evaluate(()=>__magic.state.duel.match.status !== "playing")) break;
      await p.keyboard.press("Digit"+i);
      await tick(15);
    }
    await until(()=>__magic.state.duel.finished);
    await tick(51);
    assert.equal(await p.getAttribute("#sheet","data-kind"),"result");
    const summary=await p.evaluate(()=>{
      const d=__magic.state.duel;
      return {
        title:document.querySelector("#sheet-title").textContent,
        rows:[...document.querySelectorAll("#finish-record tr")].map(tr=>Array.from(tr.cells).slice(1).map(c=>+c.textContent)),
        numbers:d.combat.fighters.map((f,i)=>[d.match.hp[i],f.hits,f.best]),
        wands:d.wands.map(w=>w.design.id),winner:d.match.winner
      };
    });
    assert.equal(summary.winner,0);
    assert.deepEqual(summary.numbers,summary.rows);
    assert.notEqual(...summary.wands);
    return summary;
  };
  return {tick,start,click,until,snap,memory,fight};
}

async function context(b,opts={}){
  const env=await open(b,dist,"magic/",{byHand:true,lang:"zh",...opts});
  const {page:p,problems}=env;
  await p.route("**/motion-games/started/*",r=>r.fulfill({status:204}));
  await p.route("**/api/session",r=>r.fulfill({json:{csrfToken:"local"}}));
  const rig=testRig(p);
  await rig.start();
  const end=async()=>{assert.deepEqual(problems,[]);await env.context.close();};
  return {p,end,...rig};
}

async function post(b){
  const {p,tick,start,click,snap,until,end}=await context(b);
  const phase=()=>p.getAttribute("#invitation","data-phase");
  assert.equal(await phase(),"flight");
  await until(()=>document.querySelector("#invitation").dataset.phase==="sealed",90);
  await snap("sealed");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"post-break");
  await click("#post-break");
  assert.equal(await phase(),"opening");
  await tick(90);
  assert.equal(await phase(),"choice");
  assert.equal(await p.locator("#post-page button:visible").count(),2);
  await snap("choice");
  await p.keyboard.press("ArrowDown");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"post-play");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Enter");
  await tick(23);
  assert.equal(await p.evaluate(()=>__magic.state.step),"choosing");
  const identity=()=>p.evaluate(()=>[__magic.profile.seed,__magic.state.pendingWand.seal,...__magic.state.trial.wands.map(w=>w.design.id)]);
  const bond=await identity();
  assert.match(bond[0],/^R2-[0-9A-F]{12}$/);
  assert.equal(new Set(bond.slice(2)).size,3);
  await snap("shop");
  await p.reload();await start();
  assert.equal(await p.isVisible("#invitation"),false);
  await click("#btn-mouse-start");await tick(27);
  assert.deepEqual(await identity(),bond);
  await click("#btn-skip-wand");await tick(15);
  assert.equal(await p.evaluate(()=>__magic.state.wand.seal),bond[1]);
  assert.equal(await p.evaluate(()=>__magic.profile.stage),5);
  await snap("learn");
  console.log("PASS flight / break wax / keyboard / tutorial / three designs / reload / bond");
  await end();
}

async function resume(b){
  const {p,start,tick,click,end,snap,memory}=await context(b,{lang:"en",size:{width:390,height:844,dpr:1,touch:true}});
  // Interrupted first post opens at the letter instead of playing the flight twice.
  await p.reload();await start();
  assert.equal(await p.getAttribute("#invitation","data-phase"),"choice");
  await snap("resumed");
  await click("#post-play",true);await tick(9);
  const origin=await p.evaluate(()=>__magic.state.duel.wands[0].seal);
  assert(origin);
  assert.deepEqual(await p.evaluate(()=>[__magic.profile.stage,__magic.state.duel.rival.id,__magic.state.duel.match.status]),[0,"dummy","playing"]);
  await p.keyboard.press("Escape");await tick(2);
  await click("#btn-exit-room",true);await tick(8);
  assert.equal(await p.getAttribute("[data-mode=pvp]","data-locked"),null);
  await p.reload();await start();
  assert.equal(await p.isVisible("#invitation"),false);
  assert.equal(await p.getAttribute("[data-mode=duel]","aria-pressed"),"true");
  await tick(14);
  const before=await memory();
  for(let i=0;i<3;i++){
    await click("#post-replay",true);
    assert.equal(await p.getAttribute("#invitation","data-phase"),"flight");
    await click("#post-skip",true);await tick(4);
    await click("#post-home",true);await tick(7);
    assert.equal(await p.isVisible("#invitation"),false);
  }
  const after=await memory();
  assert(after.textures<=before.textures+1 && after.geometries<=before.geometries+1,JSON.stringify({before,after}));
  assert.equal(await p.evaluate(()=>__magic.profile.stage),0);
  await click("#post-replay",true);await click("#post-skip",true);
  await click("#post-learn",true);await tick(7);
  assert.equal(await p.evaluate(()=>__magic.state.step),"choosing");
  assert.equal(await p.getAttribute("[data-mode=pvp]","data-locked"),null);
  assert.equal(await p.evaluate(()=>__magic.state.pendingWand.seal),origin);
  assert.equal(await p.evaluate(()=>__magic.profile.stage),1);
  console.log("PASS mobile / interrupted / skip / reload / 4 replays / return to classes",before,after);
  await end();
}

async function profiles(b){
  const {p,start,tick,click,end}=await context(b);
  let id=451;
  await p.route("**/api/me",r=>r.fulfill({json:{ok:true,user:{id}}}));
  await p.emulateMedia({reducedMotion:"reduce"});
  const next=async()=>{await p.reload();await start();assert.equal(await p.evaluate(()=>__magic.profile.scope),"u:"+id);};
  await next();
  assert.equal(await p.getAttribute("#invitation","data-phase"),"choice");
  await click("#post-learn");await tick(9);
  const first=await p.evaluate(()=>__magic.profile.seed);
  id=452;await next();assert(await p.isVisible("#post-play"));
  assert.equal(await p.evaluate(()=>__magic.profile.seed),"");
  await click("#post-learn");await tick(8);
  const second=await p.evaluate(()=>__magic.profile.seed);
  assert.notEqual(first,second);assert.match(second,/^R2-/);
  id=451;await next();assert(!await p.isVisible("#invitation"));
  assert.equal(await p.evaluate(()=>__magic.profile.seed),first);
  id=452;await next();assert(!await p.isVisible("#invitation"));
  assert.equal(await p.evaluate(()=>__magic.profile.seed),second);
  console.log("PASS reduced motion / account switching / independent random draws / account restore");
  await end();
}


async function pads(b){
  const {p,tick,click,until,end,snap,fight}=await context(b,{before:{run:mockWands},size:"film"});
  let hold=false,release;
  await p.route("**/api/motion/enrolments",async r=>{
    if(hold)await new Promise(done=>{release=done;});
    await r.fulfill({json:{sn:r.request().postDataJSON().sn,stage:0,lessons:{}}});
  });
  await click("#post-skip");await click("#post-play");await tick(10);
  const first=await fight();
  await snap("result");
  await click("#btn-rematch");await tick(8);
  assert.deepEqual(await p.evaluate(()=>__magic.state.duel.wands.map(w=>w.design.id)),first.wands);
  await fight();
  await p.keyboard.press("ArrowDown");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"btn-result-pk");
  await p.keyboard.press("Enter");await tick(4);
  await click("#finish-link");await until(()=>document.querySelector("#finish-seats .connected"));
  await click("#finish-link");
  await until(()=>!document.querySelector("#finish-link").disabled);
  assert.equal(await p.locator("#finish-seats .connected").count(),1);
  assert.match(await p.innerText("#finish-pair-tip"),/已经连接|另一|重复|不同/);
  await snap("duplicate");
  await click("#finish-link");
  await until(()=>document.querySelectorAll("#finish-seats .connected").length===2);
  assert.equal(await p.innerText("#finish-link"),"开始双人 PK");
  await snap("paired");
  await p.evaluate(()=>choices.unshift(1,0));
  for (const seat of [2,1]) {
    await click("#finish-release-"+seat);
    await until(()=>document.querySelectorAll("#finish-seats .connected").length===1);
    assert.equal(await p.innerText("#finish-link"),"连接 "+seat+" 号手柄");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"finish-link");
    await click("#finish-link");
    await until(()=>document.querySelectorAll("#finish-seats .connected").length===2);
  }
  // An in-flight lookup must not be allowed to pull a player off the scorecard.
  hold=true;
  await click("#finish-link");
  for(let i=0;i<40&&!release;i++)await p.waitForTimeout(15);
  assert(release,"second pad lookup");
  await click("#finish-back");hold=false;release();
  await p.waitForTimeout(60);await tick(8);
  assert(await p.isVisible("#result-summary"));
  await click("#btn-result-pk");await click("#finish-link");
  await until(()=>__magic.state.duel.dual&&wands.every(d=>d.mode===3));
  assert.deepEqual(await p.evaluate(()=>wands.map(d=>d.slot)),[1,2]);
  const devices=await p.evaluate(()=>__magic.state.duel.wands.map(w=>w.design.id));
  assert.notEqual(...devices);
  assert.equal(devices[0],first.wands[0]);
  const seals=await p.evaluate(()=>__magic.state.duel.wands.map(w=>w.seal));
  assert(seals[0] && seals[1] && seals[0]!==seals[1]);
  assert.equal(await p.evaluate(()=>__magic.profile.stage),0);
  await tick(8);
  assert.equal(await p.evaluate(()=>!!__magic.world.finale),false);
  await snap("joined");
  // A last raw stroke from P2 wins. Limit P1's HP to avoid repeating the same BLE packet train.
  await p.evaluate(()=>{
    __magic.state.duel.match.hp[0]=1;
    const send=(x,k)=>wands[1].notify([6,232,3,0,0,0,0,x,x>>8,0,0,0,0,k,1]);
    send(0,0);for(let i=0;i<16;i++)send(-105,1);send(0,0);
  });
  await until(()=>__magic.state.duel.finished,60);await tick(60);
  assert.equal(await p.evaluate(()=>__magic.state.duel.match.winner),1);
  await snap("p2");
  await p.evaluate(()=>wands[1].gatt.disconnect());
  await until(()=>document.querySelector("#btn-rematch").hidden);
  assert(await p.isVisible("#result-summary"));
  await click("#btn-result-pk");await click("#finish-link");
  await until(()=>document.querySelectorAll("#finish-seats .connected").length===2);
  await click("#finish-back");assert(!await p.isVisible("#btn-rematch"));
  await click("#btn-result-pk");await click("#finish-link");
  await until(()=>__magic.state.duel.dual&&!__magic.state.duel.finished);
  assert.deepEqual(await p.evaluate(()=>__magic.state.duel.match.hp),[30,30]);
  assert.deepEqual(await p.evaluate(()=>__magic.state.duel.wands.map(w=>w.seal)),seals);
  console.log("PASS keyboard duel / rematch / BLE P1 + duplicate + P2 / cancel lookup / stroke / P2 wins / reconnect");
  await end();
}

async function shared(b){
  const {p,tick,click,until,end,snap,fight}=await context(b,{
    size:{width:844,height:390,dpr:1,touch:true},
    before:{run:()=>Object.defineProperty(navigator,"bluetooth",{value:undefined})}
  });
  await click("#post-skip",true);await click("#post-play",true);await tick(15);
  await fight();
  await click("#btn-result-pk",true);await tick(6);
  assert.equal(await p.isVisible("#finish-link"),false);
  assert.equal(await p.evaluate(()=>document.activeElement.id),"finish-screen");
  assert.match(await p.innerText("#finish-pair-tip"),/蓝牙/);
  await snap("offline");
  await click("#finish-screen",true);await tick(9);
  assert.equal(await p.evaluate(()=>__magic.state.duel.kind),"local");
  await fight();await snap("touch");
  await click("#btn-duel-exit",true);await tick(8);
  await until(()=>!__magic.state.duel);
  assert.equal(await p.isVisible("#sheet"),false);
  assert.equal(await p.isVisible("#duel-select-overlay"),true);
  await p.keyboard.press("Escape");await tick(4);
  assert.equal(await p.isVisible("#step-welcome"),true);
  assert.equal(await p.evaluate(()=>__magic.profile.stage),0);
  console.log("PASS same screen / touch / change opponent / lobby");
  await end();
}

(async()=>{
  const b=await launch();
  try {
    for(const [name,run] of Object.entries({post,resume,profiles,pads,shared}))if(use(name))await run(b);
  }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
