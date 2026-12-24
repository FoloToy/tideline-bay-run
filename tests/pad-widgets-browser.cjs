// Pad widget screen: a widget-capable 1.5 pad gets a landscape layout per scene (garage,
// race, menu), live steer/gas/speed values, and a persistent rotation flip. Every write
// must fit the 20-byte ATT payload (the mock throws otherwise).
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const gamepadMock=require('./race-pad-mock.cjs');

(async()=>{
  const html=resolve(process.argv[2]||'playtest/Bay-Run.html');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1}); await p.addInitScript(()=>{window.__AP_LANG="zh";});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='warning'&&/truncated/.test(m.text()))errors.push(m.text());});
    await p.addInitScript(gamepadMock);
    await p.goto(pathToFileURL(html).href);
    await p.waitForFunction(()=>document.querySelectorAll('.car-card img').length===5);
    const keys=()=>p.evaluate(()=>rig.layout?.widgets.find(w=>w.type===5)?.label);
    const waitKeys=label=>p.waitForFunction(l=>rig.layout?.widgets.find(w=>w.type===5)?.label===l,label);

    await p.evaluate(()=>{rig.dual=true;rig.widgets=true;rig.angle=76;rig.pitch=-5;});
    await p.locator('#connect').click();await p.getByRole('button',{name:'配对手柄',exact:true}).click();
    await p.waitForFunction(()=>rig.mode===2&&rig.frames.includes('已连接'));
    await p.evaluate(()=>{rig.drive();window.t=setInterval(rig.drive,40);});
    await p.locator('#close').click();

    // Garage: landscape, live tilt bars, menu keys, case orientation measured relative to the three-keys-down grip.
    await waitKeys('确认|下|上');
    const garage=await p.evaluate(()=>rig.layout);
    assert.equal(garage.rotation,1);
    assert.deepEqual(garage.widgets.map(w=>w.type),[3,3,5,6]);
    assert.deepEqual([garage.widgets[3].src,garage.widgets[3].range,garage.widgets[3].label],[3,50,'三键朝下']);
    // The display compares abs(value) to the range. Raw +90 is perfectly
    // upright, +15 can be a full turn, -90 is the wrong way up.
    await p.waitForFunction(()=>rig.values.length===4);
    assert.equal(await p.evaluate(()=>rig.values[1]),0,"no acceleration spike while picking up the pad");
    await p.waitForTimeout(960);
    assert.deepEqual(await p.evaluate(()=>rig.values.slice(0,2)),[0,0],
      "garage must learn a stable natural grip before Ready");
    await p.evaluate(()=>{rig.angle=8;rig.pitch=3;});
    await p.waitForTimeout(900);
    assert((await p.evaluate(()=>rig.values[1]))>90,"a deep push is not a parked pad");
    await p.evaluate(()=>{rig.angle=73;rig.pitch=175;});
    await p.waitForTimeout(850);
    assert((await p.evaluate(()=>rig.values[1]))< -90,"a held brake must not be learned as center");
    await p.evaluate(()=>{rig.angle=76;rig.pitch=-5;});
    await p.waitForFunction(()=>rig.values[0]===0 && rig.values[1]===0);
    await p.evaluate(()=>{rig.angle=53;rig.pitch=-67;});
    await p.waitForFunction(()=>rig.values[0] < -80);
    await p.waitForTimeout(700);
    assert(await p.evaluate(()=>rig.values[0]<-80),"a long turn is not a new center");
    const guard=()=>p.evaluate(()=>Math.abs(rig.values[rig.layout.widgets[3].src])>rig.layout.widgets[3].range);
    assert.equal(await guard(),false);
    await p.evaluate(()=>{rig.angle=15;rig.pitch=90;});
    await p.waitForTimeout(460);
    assert.equal(await guard(),false);
    await p.evaluate(()=>{rig.angle=-88;rig.drive();rig.valid=0;});
    await p.waitForTimeout(480);
    assert.equal(await guard(),false,"one inverted sample followed by invalid frames must not trigger the warning");
    await p.evaluate(()=>{rig.valid=1;});
    await p.waitForFunction(()=>rig.values[3]===100);
    assert.equal(await guard(),true);
    await p.evaluate(()=>{rig.angle=90;rig.pitch=0;});
    await p.waitForFunction(()=>rig.values[3]===0);
    await p.evaluate(()=>{rig.angle=70;rig.pitch=90;});           // right hand down 20 degrees
    await p.waitForFunction(()=>rig.values[0]>30);
    await p.evaluate(()=>{rig.angle=90;rig.pitch=0;});
    await p.waitForFunction(()=>rig.values[0]===0);

    // Race: item and menu keys, speed readout from the page. Tilting alone steers.
    await p.locator('#go').click();
    await p.locator('.grid-seat[data-slot="1"] [data-action="ready"]').click();
    await p.locator('.grid-launch').click();
    await p.waitForFunction(()=>rig.state?.phase==='running');
    await waitKeys('道具|菜单|');
    assert((await p.evaluate(()=>rig.layout.widgets.map(w=>w.label))).includes('时速'));
    await p.waitForFunction(()=>rig.values[2]>60);
    assert.equal(await p.evaluate(()=>rig.values[3]),0);
    assert(await p.evaluate(()=>rig.frames.some(f=>f.startsWith('1P 1/3圈 第'))));

    // No key steers. A tap of the middle one makes a nearly level grip straight ahead.
    const tapMiddle=async()=>{await p.evaluate(()=>{rig.mask=2;});await p.waitForTimeout(140);await p.evaluate(()=>{rig.mask=0;});};
    await p.evaluate(()=>{rig.angle=77;rig.pitch=90;});await p.waitForFunction(()=>rig.steer>.2);
    await p.evaluate(()=>{rig.mask=1;});await p.waitForTimeout(200);
    assert(await p.evaluate(()=>rig.steer>.2),'the top key leaves the wheel alone');
    await p.evaluate(()=>{rig.mask=0;});await p.waitForTimeout(80);
    await tapMiddle();await p.waitForFunction(()=>rig.steer===0);
    await p.evaluate(()=>{rig.angle=90;rig.pitch=0;});await p.waitForFunction(()=>rig.steer<-.2);
    await tapMiddle();await p.waitForFunction(()=>rig.steer===0);
    await p.waitForTimeout(200);
    assert.equal(await p.locator('#sheet[open]').count(),0,'a short middle press is not a menu');
    // Holding it opens the menu even without the arcade around the game.
    await p.evaluate(()=>{rig.mask=2;});await p.getByRole('heading',{name:'比赛暂停'}).waitFor();
    await p.evaluate(()=>{rig.mask=0;});
    // Pause: the screen keeps the landscape grip and shows only the menu keys.
    await waitKeys('确认|下|上');
    assert.equal(await p.evaluate(()=>rig.layout.widgets.length),1);
    await p.getByRole('button',{name:'返回车库'}).click();

    // Rotation flip in the pad test sheet persists across reloads.
    await p.locator('#test-pad').click();
    await waitKeys('1|2|3');
    await p.getByRole('button',{name:'小屏画面倒了？翻转方向'}).click();
    await p.waitForFunction(()=>rig.layout.rotation===3);
    assert.equal(await p.evaluate(()=>localStorage.getItem('tideline.pad.rotation')),'3');
    assert(await p.evaluate(()=>rig.packets.every(b=>b.length<=20)));
    await p.evaluate(()=>clearInterval(window.t));

    assert.deepEqual(errors,[]);
    console.log('PASS: widget capability, garage/race/menu/test layouts, live values, local grip guard, rotation flip, MTU-sized writes.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
