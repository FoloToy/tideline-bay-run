const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const mock = require('./race-pad-mock.cjs');

const game = pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../site/dist/index.html'))).href;
const MID = 2, LEFT = 4, RIGHT = 1;
// In menus the keys work as they do in the pad's own menu.
const PREV = RIGHT, NEXT = MID, OK = LEFT;
const errors = [];

async function pair(browser) {
  const page = await browser.newPage({viewport:{width:1000,height:720}}); await page.addInitScript(()=>{window.__AP_LANG="zh";});
  page.on('pageerror', e => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(mock);
  await page.goto(game);
  const button = name => page.locator('#sheet').getByRole('button',{name,exact:true});
  const heading = name => page.getByRole('heading',{name,exact:typeof name === 'string'});
  await page.evaluate(() => {
    rig.dual=true;rig.angle=90;rig.pitch=0;
    rig.races=0;rig.steps=0;rig.uses=0;rig.unexpectedSteering=0;rig.pointerOrKey=0;
    const step=BayRace.Race.prototype.step, use=BayRace.Race.prototype.use;
    BayRace.Race.prototype.step=function(dt,steer,gas) {
      if(this!==rig.state)rig.races++;
      if(!rig.fastForward){
        rig.steps++;
        if(rig.checkNeutral && (Math.abs(steer)>.015 || Math.abs(gas)>.015))rig.unexpectedSteering++;
      }
      return step.call(this,dt,steer,gas);
    };
    BayRace.Race.prototype.use=function(){rig.uses++;return use.call(this);};
  });
  await page.locator('#connect').click();
  await button('配对手柄').click();
  await page.waitForFunction(()=>rig.mode===2);
  await page.evaluate(()=>{
    rig.mask=0;rig.drive();rig.heartbeat=setInterval(rig.drive,40);
    for(const type of ['pointerdown','keydown'])document.addEventListener(type,e=>{if(e.isTrusted)rig.pointerOrKey++;},true);
  });
  const hold = mask => page.evaluate(m=>{
    rig.mask=m;
    // Multiple actual GATT notifications belonging to one physical press.
    for(let i=0;i<4;i++)rig.drive();
  },mask);
  const tap = async mask => {await hold(mask);await hold(0);};
  const focus = name => page.waitForFunction(n=>
    document.querySelector('#sheet [data-pad-selected="true"]')?.textContent.trim()===n,name,{timeout:5000});
  const selected = id=>page.locator('#'+id+' [aria-pressed=true]').getAttribute('data-id');
  const saved = key=>page.evaluate(k=>JSON.parse(localStorage.getItem('tideline.garage.v1'))[k],key);
  const menu = page.locator('#garage-pad');
  await tap(OK);
  assert(!await page.locator('#sheet').isVisible() && await menu.isVisible());
  return {page,button,heading,hold,tap,focus,selected,saved,menu};
}

// Only the passage of simulation time is abbreviated. The production physics
// crosses the start line / 20 s timer / finish, then the normal animation loop
// observes the result and opens the next screen.
async function advance(page, point) {
  await page.evaluate(target=>{
    const state=rig.state;
    const pending=()=>target==='green'?state.phase==='countdown':
      target==='practice'?state.time<20.01:state.phase!=='finished';
    rig.fastForward=true;
    try{
      let i=0;while(pending() && i++<24000)state.step(1/60,0,0);
      if(pending())throw Error('Physics failed to reach '+target);
    }finally{rig.fastForward=false;}
  },point);
}

async function guardNeutral(page) {
  return page.evaluate(()=>{rig.checkNeutral=true;rig.unexpectedSteering=0;return {uses:rig.uses,number:rig.races};});
}
async function runningWhileHeld(ui,guard,expectedNumber,cars) {
  const {page}=ui;
  await page.waitForFunction(([count,n])=>rig.races===n && rig.state?.cars.length===count,[cars,expectedNumber]);
  await advance(page,'green');
  const first=await page.evaluate(()=>rig.steps);
  await page.waitForFunction(from=>rig.steps>from+5 && rig.state?.phase==='running',first);
  const seen=await page.evaluate(()=>({held:rig.mask,opened:document.querySelector('#sheet').open,
    steering:rig.unexpectedSteering,item:rig.state.item,uses:rig.uses,number:rig.races}));
  assert.deepEqual(seen,{held:OK,opened:false,steering:0,item:'disc',uses:guard.uses,number:expectedNumber});
  await ui.hold(0);
  await page.evaluate(()=>{rig.checkNeutral=false;});
}
async function readyAndLaunch(ui,expectedNumber) {
  const {page,heading,tap,hold}=ui;
  await heading('发车准备区').waitFor();
  const seat=page.locator('#sheet .grid-seat[data-slot="1"]');
  // Entered with confirm held: this same edge must not confirm the model or
  // accidentally advance another one of the three choices.
  await hold(OK);
  await seat.locator('.grid-model.grid-focus').waitFor();
  assert.equal(await seat.getAttribute('data-state'),'editing');
  await hold(0);
  for(const field of ['paint','kit']){
    await tap(OK);await seat.locator('.grid-'+field+'.grid-focus').waitFor();
  }
  await tap(OK);await seat.locator('[data-action="ready"].grid-focus').waitFor();
  await hold(OK);await page.locator('.grid-launch.grid-focus').waitFor();
  await hold(OK);assert.equal(await seat.getAttribute('data-state'),'ready');
  await hold(0);
  const launch=await guardNeutral(page);
  await hold(OK);await runningWhileHeld(ui,launch,expectedNumber,6);
}

async function skipAndRace(browser) {
  const ui=await pair(browser);
  const {page,menu,button,heading,tap,hold,focus,selected,saved}=ui;
  try{
    assert.equal(await menu.getAttribute('data-section'),'model');
    await tap(PREV);assert.equal(await menu.getAttribute('data-section'),'go');
    await tap(NEXT);assert.equal(await menu.getAttribute('data-section'),'model');
    for(const [key,id,next] of [['model','model-cards','paint'],['paint','paints','kit'],['kit','kits','go']]){
      const previous=await selected(id);await tap(OK);
      assert.equal(await menu.getAttribute('data-mode'),'edit');await tap(NEXT);
      const picked=await selected(id);assert.notEqual(picked,previous);assert.equal(await saved(key),previous);
      await tap(PREV);assert.equal(await selected(id),previous);
      await tap(NEXT);await tap(OK);assert.equal(await saved(key),picked);
      assert.equal(await menu.getAttribute('data-section'),next);assert.equal(await menu.getAttribute('data-mode'),'browse');
    }
    await hold(OK);await readyAndLaunch(ui,1);
    assert.equal(await page.evaluate(()=>rig.pointerOrKey),0,'A browser click or keyboard event was needed after pairing');

    await page.locator('#pause').click();
    await heading('比赛暂停').waitFor();await focus('继续比赛');
    const pausedAt=await page.evaluate(()=>rig.state.time);
    // Diagnostics must record each switch exactly once and leave this race and its item untouched.
    await button('手柄设置').click();await button('测试手柄').click();await heading('测试手柄').waitFor();
    for(const mask of [RIGHT,MID,LEFT])await tap(mask);
    for(const bit of [0,1,2])await page.locator('[data-bit="'+bit+'"]').getByText('已松开 · 1 次').waitFor();
    assert(await heading('测试手柄').isVisible());
    assert.deepEqual(await page.evaluate(()=>[rig.state.time,rig.uses,rig.state.item,rig.races]),[pausedAt,0,'disc',1]);
    await button('返回暂停菜单').click();await focus('继续比赛');
    const resume=await guardNeutral(page);await hold(OK);
    await runningWhileHeld(ui,resume,1,6);
    assert(await page.evaluate(t=>rig.state.time>t,pausedAt));

    // Fresh race inputs still work after release. Holding the item cannot fire twice.
    // Tilting steers. The right key straightens a slightly crooked grip, never a bend, and a
    // short middle press does nothing.
    await page.evaluate(()=>{rig.angle=60;rig.pitch=90;});await page.waitForFunction(()=>rig.steer>.7);
    await hold(RIGHT);await page.waitForTimeout(150);assert(await page.evaluate(()=>rig.steer>.7));await hold(0);
    await page.evaluate(()=>{rig.angle=77;rig.pitch=90;});await page.waitForFunction(()=>rig.steer>.2&&rig.steer<.6);
    await hold(RIGHT);await page.waitForFunction(()=>rig.steer===0);await hold(0);
    await page.evaluate(()=>{rig.angle=90;rig.pitch=0;});await page.waitForFunction(()=>rig.steer<-.2);
    await hold(RIGHT);await page.waitForFunction(()=>rig.steer===0);await hold(0);
    await hold(MID);assert.equal(await page.evaluate(()=>rig.steer),0);await hold(0);
    await hold(LEFT);await page.waitForFunction(()=>rig.uses===1);
    await hold(LEFT);await hold(0);
    assert.equal(await page.evaluate(()=>rig.uses),1);

    await advance(page,'finish');await heading(/第 .* 名冲线/).waitFor();await focus('再跑一场');
    await hold(OK);await readyAndLaunch(ui,2);
    assert.equal(await page.evaluate(()=>rig.state.lap),1);
    await page.locator('#pause').click();await button('返回车库').click();

    // A pairing drop cancels the temporary selection and preserves the prior save.
    for(let i=0;i<4 && await menu.getAttribute('data-section')!=='paint';i++)await tap(NEXT);
    assert.equal(await menu.getAttribute('data-section'),'paint');
    const paint=await saved('paint');await tap(OK);await tap(NEXT);assert.notEqual(await selected('paints'),paint);
    await page.evaluate(()=>rig.disconnect());assert(!await menu.isVisible());assert.equal(await selected('paints'),paint);
    await page.reload();assert.equal(await selected('paints'),paint);
  }finally{await page.close();}
}

async function calibrateAndStart(browser, practice) {
  const ui=await pair(browser);
  const {page,hold,tap,focus,heading}=ui;
  try{
    await page.locator('#driving-school').click();await heading('驾驶练习与调校').waitFor();
    await focus('开始姿势校准');await tap(OK);
    const poses=[['竖起手柄',90,0],['左手那侧压低',66,-90],['右手那侧压低',66,90],
      ['前压上边加速',70,0],['回拉上边刹车',70,180]];
    for(const [title,roll,pitch] of poses){
      await heading(title).waitFor();
      await page.evaluate(([r,p])=>{rig.angle=r;rig.pitch=p;rig.drive();},[roll,pitch]);
    }
    await heading('校准完成').waitFor();
    await page.evaluate(()=>{rig.angle=90;rig.pitch=0;rig.drive();});
    await focus('开始正式比赛');
    if(practice){
      await tap(NEXT);await focus('单车练习 20 秒');
      const solo=await guardNeutral(page);await hold(OK);await runningWhileHeld(ui,solo,1,1);
      await advance(page,'practice');await heading('练习小结').waitFor();await focus('开始正式比赛');
    }
    await hold(OK);await readyAndLaunch(ui,practice?2:1);
    assert.equal(await page.evaluate(()=>rig.pointerOrKey),1,'Only the explicit driving-school entry required a click');
  }finally{await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  try{
    await skipAndRace(browser);await calibrateAndStart(browser,false);await calibrateAndStart(browser,true);
    assert.deepEqual(errors,[]);
    console.log('PASS BLE only after pairing: garage customization, physical grid ready/start to 6 running, calibrate directly to 6 running, calibrate to solo and then 6 running, pause/resume, real 3-lap finish and restart, holds and diagnostic isolation, disconnect and persistence.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
