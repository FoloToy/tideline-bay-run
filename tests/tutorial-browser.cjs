// Guided first drive: each keyboard task advances the coach, the item and box steps use the
// real race state, the end card offers the race, and a connected pad gets matching LCD prompts.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const gamepadMock=require('./race-pad-mock.cjs');

(async()=>{
  const html=resolve(process.argv[2]||resolve(__dirname,'../site/dist/index.html'));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1}); await p.addInitScript(()=>{window.__AP_LANG="zh";});
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(gamepadMock);
    await p.goto(pathToFileURL(html).href);
    await p.waitForFunction(()=>document.querySelectorAll('.car-card img').length===5);
    const step=n=>p.waitForFunction(n=>document.querySelector('#coach .coach-step')?.textContent==='新手教学 '+n+' / 7',n,{timeout:60000});
    const hold=async(key,n)=>{await p.keyboard.down(key);await step(n);await p.keyboard.up(key);};

    // The seven-part track tutorial remains available beside the independent
    // ready-room practice. Enter the real tutorial from its garage link.
    assert(await p.locator('#practice').isVisible());
    await p.locator('#tutorial-link').click();
    await p.waitForFunction(()=>rig.state?.phase==='running');
    assert(await p.locator('#coach').isVisible());
    assert.equal(await p.evaluate(()=>rig.state.cars.length),1);
    await step(1);
    assert.match(await p.locator('#coach .coach-do').innerHTML(),/<kbd>←<\/kbd>/);
    await hold('ArrowLeft',2);
    await hold('ArrowRight',3);
    await hold('ArrowUp',4);
    await hold('ArrowDown',5);
    assert.equal(await p.evaluate(()=>rig.state.item),'boost');
    await p.keyboard.press(' ');
    await step(6);
    assert.match(await p.locator('#coach .coach-note').textContent(),/还有 \d+ 米/);
    // Hold the centreline so the box step completes by driving through a real box.
    await p.waitForFunction(()=>rig.state.item!==null,undefined,{timeout:60000});
    await step(7);
    await p.getByRole('heading',{name:/教学完成/}).waitFor({timeout:20000});
    assert(!await p.locator('#coach').isVisible());
    await p.getByRole('button',{name:'开始正式比赛'}).click();
    const seat=p.locator('#sheet .grid-seat[data-slot="1"]');
    await seat.locator('[data-action="keyboard"]').click();await seat.locator('[data-action="ready"]').click();
    await p.locator('#sheet .grid-launch').click();
    await p.waitForFunction(()=>rig.state?.cars.length===6&&rig.state.phase==='running');
    // First races coach the item key once.
    await p.waitForFunction(()=>/空格使用/.test(document.querySelector('#announce').textContent),undefined,{timeout:8000});
    await p.keyboard.press('Escape');await p.getByRole('button',{name:'返回车库'}).click();

    // Skipping from the garage link, with a 1.5 pad: LCD shows the tutorial prompt.
    await p.locator('#connect').click();await p.getByRole('button',{name:'配对手柄',exact:true}).click();
    await p.waitForFunction(()=>rig.frames.includes('已连接'));await p.locator('#close').click();
    await p.evaluate(()=>{rig.dual=true;});
    await p.locator('#connect').click();await p.getByRole('button',{name:'断开手柄'}).click();
    await p.getByRole('button',{name:'配对手柄',exact:true}).click();
    await p.waitForFunction(()=>rig.frames.includes('已连接')&&rig.mode===2);await p.locator('#close').click();
    await p.evaluate(()=>{rig.angle=90;rig.pitch=0;rig.drive();window.t=setInterval(rig.drive,40);});
    await p.locator('#tutorial-link').click();
    await p.waitForFunction(()=>rig.frames.includes('左手压低左转'),undefined,{timeout:15000});
    assert.equal(await p.locator('#coach .coach-do').textContent(),'左手那端往下压');
    await p.getByRole('button',{name:'跳过教学'}).click();
    await p.getByRole('heading',{name:'新手教学'}).waitFor();
    await p.getByRole('button',{name:'返回车库'}).click();
    await p.evaluate(()=>clearInterval(window.t));

    assert.deepEqual(errors,[]);
    console.log('PASS: garage tutorial entry, 7 keyboard tasks, real item and box, end card to race, first-race tip, pad LCD prompts, skip.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
