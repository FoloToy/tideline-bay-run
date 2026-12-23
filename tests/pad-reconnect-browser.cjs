// Bluetooth resilience during a race: transient write failure, automatic reconnect after a
// dropout, giving up on a pad that is gone, and one-click reconnect to a remembered device.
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
    await p.addInitScript(gamepadMock);
    await p.goto(pathToFileURL(html).href);
    await p.waitForFunction(()=>document.querySelectorAll('.car-card img').length===5);
    const connectLabel=()=>p.locator('#connect span').textContent();

    await p.locator('#connect').click();
    await p.getByRole('button',{name:'配对手柄',exact:true}).click();
    await p.waitForFunction(()=>rig.frames.includes('已连接'));
    assert.equal(await connectLabel(),'手柄已连接');
    await p.locator('#close').click();
    await p.evaluate(()=>{rig.angle=0;rig.drive();window.driveTimer=setInterval(rig.drive,40);});

    await p.locator('#go').click();
    await p.locator('.grid-seat[data-slot="1"] [data-action="ready"]').click();
    await p.locator('.grid-launch').click();
    await p.waitForFunction(()=>rig.state?.phase==='running');

    // A single failed write is retried instead of dropping the controller.
    const before=await p.evaluate(()=>rig.frames.length);
    await p.evaluate(()=>{rig.failWrites=1;});
    await p.waitForFunction(n=>rig.frames.length>n+3,before);
    assert.equal(await connectLabel(),'手柄已连接');
    assert.equal(await p.evaluate(()=>rig.connects),1);

    // A short dropout pauses the race, reconnects without the chooser, and the bottom key resumes.
    await p.evaluate(()=>rig.blip());
    await p.getByRole('heading',{name:'比赛暂停'}).waitFor();
    await p.getByText('手柄已重新连接，按下键「继续比赛」回到赛道。').waitFor();
    assert.equal(await p.evaluate(()=>rig.connects),2);
    assert.equal(await connectLabel(),'手柄已连接');
    await p.evaluate(()=>{rig.mask=4;});await p.waitForTimeout(120);await p.evaluate(()=>{rig.mask=0;});
    await p.locator('#sheet').waitFor({state:'hidden'});
    await p.waitForFunction(()=>rig.state?.phase==='running');

    // A pad that is gone keeps retrying in the background; the player can stop it explicitly.
    await p.evaluate(()=>rig.disconnect());
    await p.getByRole('heading',{name:'比赛暂停'}).waitFor();
    await p.locator('#sheet').getByText(/正在自动重连（第 \d 次）/).first().waitFor();
    assert.equal(await connectLabel(),'正在重连');
    await p.getByRole('button',{name:'手柄设置'}).click();
    await p.getByRole('button',{name:'停止重连'}).click();
    await p.locator('#sheet').getByText('已停止自动重连').first().waitFor();
    assert.equal(await connectLabel(),'连接手柄');
    await p.getByRole('button',{name:'返回暂停菜单'}).click();
    await p.getByRole('button',{name:'返回车库'}).click();

    // Chrome's remembered devices allow reconnecting without the device chooser.
    await p.evaluate(async()=>{const d=await navigator.bluetooth.requestDevice();navigator.bluetooth.getDevices=async()=>[d];});
    await p.locator('#connect').click();
    await p.getByRole('button',{name:'重连 Tideline-TEST'}).click();
    await p.waitForFunction(()=>document.querySelector('#connect span').textContent==='手柄已连接');
    assert.equal(await p.evaluate(()=>rig.connects),3);

    assert.deepEqual(errors,[]);
    console.log('PASS: write retry, auto-reconnect and pad resume, give-up/stop retry, remembered-device reconnect.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
