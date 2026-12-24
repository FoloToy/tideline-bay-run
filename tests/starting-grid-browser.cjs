// Exercise independent practice, adding an authorized controller from the pad,
// and a non-contiguous starting lineup through the real offline UI and BLE parser.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const mock=require('./race-pad-mock.cjs');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1150,height:760}}),errors=[]; await page.addInitScript(()=>{window.__AP_LANG="zh";});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(mock,{count:4});await page.context().setOffline(true);
    await page.goto(pathToFileURL(resolve(process.argv[2]||'site/dist/index.html')).href);
    const seat=n=>page.locator('.grid-seat[data-slot="'+n+'"]');
    const action=(n,k)=>seat(n).locator('[data-action="'+k+'"]').first();
    const launch=page.locator('.grid-launch');
    await page.evaluate(async()=>{
      // An already granted fourth device can reconnect with no native user gesture.
      rig.choose=3;const d=await navigator.bluetooth.requestDevice();
      navigator.bluetooth.getDevices=async()=>[d];rig.choose=0;rig.chooserCount=0;
      for(const p of rigs){p.dual=true;p.widgets=true;p.valid=0;p.angle=90;}
      setInterval(()=>{for(const p of rigs)if(p.mode&&!p.offline)p.drive();},30);
    });
    const choose=async n=>{
      await page.evaluate(n=>{rig.choose=n-1;},n);await action(n,'pair').click();
      await page.waitForFunction(n=>rigs[n-1].mode===2,n);
    };
    const tap=async(n,m)=>page.evaluate(([n,m])=>{const p=rigs[n-1];p.mask=m;p.drive();p.mask=0;p.drive();},[n,m]);
    const step=async(n,id)=>seat(n).locator('[data-step="'+id+'"]').waitFor();
    const pose=async(n,angle,pitch)=>page.evaluate(([n,a,b])=>{Object.assign(rigs[n-1],{valid:1,angle:a,pitch:b});},[n,angle,pitch]);
    await page.locator('#practice').click();
    await choose(1);await choose(3);
    await step(1,'grip');await step(3,'grip');assert(await launch.isDisabled());
    await pose(1,90,0);await step(1,'left');
    for(const [angle,pitch,next] of [[66,-90,'right'],[66,90,'down'],[70,180,'up'],[70,0,'item']]){
      await pose(1,angle,pitch);await step(1,next);await step(3,'grip');
    }
    await tap(3,4);await step(1,'item');
    await tap(1,4);
    assert(await action(1,'ready').isVisible());await tap(1,4);
    assert.equal(await seat(1).getAttribute('data-state'),'ready');
    await step(3,'grip');assert(await launch.isDisabled());
    // The far right key is the way out of a practice for whoever holds that pad, and nobody else.
    await tap(1,1);await step(3,'grip');
    await tap(3,1);await action(3,'ready').click();assert(await launch.isEnabled());

    // From 1P's launch cursor: undo, empty 2P, empty 4P, then confirm.
    for(let i=0;i<3;i++)await tap(1,2);
    assert.equal(await seat(4).getAttribute('data-focused'),'true');await tap(1,4);
    await action(4,'known-0').waitFor();assert(await launch.isDisabled());await tap(1,4);
    await page.waitForFunction(()=>rigs[3].mode===2);
    assert.equal(await page.evaluate(()=>rig.chooserCount),2);
    await step(4,'grip');
    await action(4,'end-practice').click();await action(4,'ready').click();
    await page.evaluate(()=>rigs[3].blip());
    await page.waitForFunction(()=>rigs[3].connects===2&&document.querySelector('[data-slot="4"]').dataset.state==='editing');
    assert(await launch.isDisabled(),'Reconnect must not restore readiness without consent');
    await action(4,'ready').click();await action(1,'remove').click();
    assert(await launch.isEnabled());
    await launch.click();await page.waitForFunction(()=>rig.state?.playerCount===2);
    assert.deepEqual(await page.locator('.split-seat').allTextContents(),['3P','4P']);
    assert.deepEqual(await page.evaluate(()=>rig.state.seatIds),[2,3]);
    assert.deepEqual(errors,[]);
    console.log('PASS independent BLE training and ready states, item ownership, pad-driven authorized join, reconnect, and sparse 3P/4P race.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
