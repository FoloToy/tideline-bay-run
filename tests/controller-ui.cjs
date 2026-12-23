// Reproduce the narrow controller test sheet and verify text *against its
// painted background*, including alpha, disabled controls and pressed keys.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const mock=require('./race-pad-mock.cjs');

function checkContrast(root) {
  const errors=[];
  const rgb=str=>str.match(/[\d.]+/g).map(Number);
  const blend=(a,b,alpha=a[3]??1)=>a.slice(0,3).map((v,i)=>v*alpha+b[i]*(1-alpha));
  function lum(color){
    const c=color.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*c[0]+.7152*c[1]+.0722*c[2];
  }
  for(const el of root.querySelectorAll('*')){
    if(!el.getClientRects().length || ![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const css=getComputedStyle(el);
    const layers=[];
    for(let n=el;n;n=n.parentElement)layers.unshift(getComputedStyle(n));
    let bg=[255,255,255],parent;
    for(const l of layers){parent=bg;bg=blend(rgb(l.backgroundColor),bg);}
    const fg=blend(blend(rgb(css.color),bg),parent,Number(css.opacity));
    const lv=[lum(fg),lum(blend(bg,parent,Number(css.opacity)))].sort((a,b)=>b-a);
    const ratio=(lv[0]+.05)/(lv[1]+.05);
    if(ratio<4.48 && parseFloat(css.fontSize)<21 || ratio<3)errors.push([el.textContent.trim().slice(0,20),+ratio.toFixed(2)]);
  }
  if(root.scrollWidth>root.clientWidth+2)errors.push('horizontal overflow');
  return errors;
}

module.exports=checkContrast;
if(require.main===module)(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:1280,height:760},colorScheme:'light'});
    const faults=[];
    p.on("pageerror",e=>faults.push(e.message));
    await p.addInitScript(mock);
    // The optional studio reflection map may be unavailable on a cold
    // game switch. The garage and pairing sheet must still be usable.
    let missed=0;
    await p.route("**/models/studio.js*",route=>{missed++;return route.abort();});
    await p.goto(pathToFileURL(resolve('site/dist/index.html')).href+'?lang=zh');
    assert.equal(missed,1);
    assert.deepEqual(faults,[]);
    await p.locator('.car-card img').first().waitFor({timeout:6000});
    await p.evaluate(()=>{Object.assign(rig,{dual:true,widgets:true,angle:90});setInterval(()=>{if(rig.mode)rig.drive();},40);});
    await p.click('#test-pad');
    await p.getByRole('button',{name:'配对手柄',exact:true}).click();
    await p.waitForSelector('[data-zero]:enabled');
    for(const colorScheme of ['light','dark']){
      await p.emulateMedia({colorScheme});
      // The race lobby is a night scene in either scheme.
      await p.waitForSelector('html[data-theme="dark"]');
      for(const width of [360,700,1280]){
        await p.setViewportSize({width,height:800});
        await p.evaluate(()=>{rig.mask=4;});
        await p.waitForSelector('.check-keys .held');
        if(process.env.MAGIC_QA)await p.screenshot({path:resolve(process.env.MAGIC_QA,'controller-'+colorScheme+'-'+width+'.jpg')});
        const errors=await p.locator('#sheet').evaluate(checkContrast);
        assert.deepEqual(errors,[],JSON.stringify({width,colorScheme,errors}));
        await p.evaluate(()=>{rig.mask=0;rig.valid=0;});
        await p.waitForSelector('[data-zero]:disabled');
        assert.deepEqual(await p.locator('#sheet').evaluate(checkContrast),[]);
        await p.evaluate(()=>{rig.valid=1;});
        await p.waitForSelector('[data-zero]:enabled');
      }
    }
    await p.setViewportSize({width:360,height:800});
    for(const dual of [true,false]){
      await p.goto(pathToFileURL(resolve('site/dist/index.html')).href+'?lang=en');
      await p.evaluate(dual=>{
        Object.assign(rig,{dual,widgets:dual,angle:dual?90:0});
        setInterval(()=>{if(rig.mode)rig.drive();},40);
      },dual);
      const english=async()=>{
        assert.doesNotMatch(await p.innerText('#sheet'),/[\u4e00-\u9fff]/);
        assert.deepEqual(await p.locator('#sheet').evaluate(checkContrast),[]);
      };
      await p.click('#test-pad');
      await english();
      await p.locator('#sheet button').filter({hasText:/^pair/i}).first().click();
      await p.waitForSelector('[data-zero]:enabled');
      await english();
      await p.evaluate(()=>{rig.mask=4;rig.pitch=20;});
      await p.waitForSelector('.check-keys .held');
      await english();
      if(dual && process.env.MAGIC_QA)await p.screenshot({path:resolve(process.env.MAGIC_QA,'controller-en-360.jpg')});
      await p.evaluate(()=>{rig.mask=0;});
      await p.waitForSelector('.check-keys .held',{state:'detached'});
      assert.match(await p.innerText('.check-keys'),/Released.*1/);
      await p.click('[data-lcd]');
      assert.match(await p.innerText('[data-code]'),/\d{4}/);
      await english();
      await p.evaluate(()=>{rig.valid=0;});
      await p.waitForSelector('[data-zero]:disabled');
      await english();
    }
    assert.deepEqual(faults,[]);
    console.log('Controller sheet stays dark and legible in either system scheme at 360, 700 and 1280 px.');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
