const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {mockBluetooth}=require('./browser-duel.cjs');
const verifyLCD=require('./lcd.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const url=pathToFileURL(path.resolve(process.argv[2]||'site/dist/badminton/index.html')).href;
  for(const count of [3,4]){
    const page=await browser.newPage({viewport:{width:960,height:640}}),errors=[]; await page.addInitScript(()=>{window.__AP_LANG="zh";});
    page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(mockBluetooth);
    await page.addInitScript(()=>{
      // Observe the actual match object. Test input enters only through GATT notifications.
      let api;Object.defineProperty(window,'TidelineMatch',{get:()=>api,set:C=>{
        api=class extends C{constructor(...args){super(...args);window.played=this;}};
      }});
    });
    await page.goto(url);
    await page.getByRole('button',{name:count===3?'三人双打':'四人双打',exact:true}).click();
    await page.locator('#play').click();await page.getByRole('button',{name:'连接 P1 手柄',exact:true}).click();
    const device=(i)=>['A001','B002','C003','D004'][i];
    for(let i=0;i<count;i++){
      await page.getByRole('heading',{name:'P'+(i+1)+' 已准备'}).waitFor();
      if(i===0){
        await page.evaluate(()=>rig.devices.A001.notify([3,1]));
        await page.getByRole('heading',{name:'测试 P1 的手柄'}).waitFor();
        await page.evaluate(()=>rig.devices.A001.swing(320));
        await page.waitForFunction(()=>document.querySelector('#test-live')?.textContent.includes('320'));
        await page.evaluate(()=>rig.devices.A001.notify([3,1]));
        await page.getByRole('heading',{name:'P1 已准备'}).waitFor();
      }
      if(i+1<count){
        await page.evaluate(name=>{rig.selected=name;rig.devices.A001.notify([3,0]);rig.devices.A001.notify([3,1]);},device(i+1));
      }else{
        // When everyone is connected the default action is Play.
        assert.equal(await page.locator('#sheet-content [aria-current=true]').getAttribute('data-lcd'),'play');
        await page.evaluate(()=>rig.devices.A001.notify([3,1]));
      }
    }
    await page.locator('#court').waitFor({state:'visible'});
    assert.deepEqual(await page.evaluate(()=>Object.values(rig.devices).filter(d=>d.gatt.connected).map(d=>d.slot)),[1,2,1,2].slice(0,count));
    assert.equal(await page.locator('#split-hud>div').count(),4);
    const frames=await page.screenshot(process.env.COURT_QA?{path:path.join(process.env.COURT_QA,'badminton-'+count+'p.png')}:{});
    const colours=await page.evaluate(async bytes=>{
      const image=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]));
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const colors=[];
      for(const fx of [.25,.75])for(const fy of [.25,.75]){
        // A three-player game leaves one solid quadrant, paper in light
        // mode and near-black in dark mode. Test for a rendered scene.
        const block=ctx.getImageData(Math.floor(fx*image.width)-60,Math.floor(fy*image.height)-50,120,100).data;
        let textured=0;
        for(let i=4;i<block.length;i+=4){
          if(Math.abs(block[i]-block[0])+Math.abs(block[i+1]-block[1])+Math.abs(block[i+2]-block[2])>40)textured++;
        }
        colors.push(textured>120);
      }
      return colors;
    },frames.toString('base64'));
    assert.deepEqual(colours,[true,true,true,count===4],'three active views and one solid empty quadrant, or four rendered views');
    await page.evaluate(()=>{
      const devices=Object.values(rig.devices),shotCounts=[0,0];window.returners=[];
      const timer=setInterval(()=>{
        const m=window.played;
        if(!m||m.phase==='over'){clearInterval(timer);return;}
        if(m.phase==='serve'&&m.players[m.serverId].human)devices[m.serverId].swing(300);
        if(m.phase==='flight'&&m.players[m.receiver].human&&m.canHit(m.receiver)){
          const id=m.receiver,before=m.rally;
          devices[id].swing(380,shotCounts[id%2]++%2?245:9);
          if(m.rally>before)window.returners.push(id);
        }
      },15);
      window.testTimer=timer;
    });
    await page.waitForFunction(n=>new Set(window.returners).size===n,count,{timeout:90000});
    await page.evaluate(()=>clearInterval(testTimer));
    await page.waitForFunction(()=>played.phase==='point'||played.phase==='over',null,{timeout:15000});
    assert.match(await page.locator('#side0-power').textContent(),/界内|触网|出界/);
    assert(await page.evaluate(n=>Object.values(rig.devices).slice(0,n).every((d,i)=>d.frames.some(f=>f[0].startsWith('P'+(i+1)+' '))),count));
    await page.evaluate(()=>rig.devices.C003.gatt.disconnect());
    await page.waitForFunction(()=>document.querySelector('#resume')?.disabled);
    for(const lines of await page.evaluate(()=>Object.values(rig.devices).flatMap(d=>d.frames)))verifyLCD(lines);
    assert.deepEqual(errors,[]);await page.close();
    console.log(count+'-player real WebGL, unique legal BLE claims and LCD identities, menu keys, test, scoring, all human returns, view pixels and disconnect pause passed.');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
