const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const mock=require('./race-pad-mock.cjs');
const html=path.resolve(process.argv[2]||path.join(__dirname,'../site/dist/index.html'));

async function inspectWorld(page,n){
  const screenshot=await page.locator('#world').screenshot({timeout:20000});
  if(process.env.BAY_QA_DIR){
    fs.mkdirSync(process.env.BAY_QA_DIR,{recursive:true});
    fs.writeFileSync(path.join(process.env.BAY_QA_DIR,'race-party-'+n+'p.png'),screenshot);
  }
  // Sampling a composited screenshot works with both a preserved 2D canvas
  // and a WebGL context that discards its color buffer after presentation.
  const lit=await page.evaluate(async encoded=>{
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const img=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);img.close();
    const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
    return Array.from({length:4},(_,q)=>{
      let bright=0,total=0;
      for(let i=0;i<20;i++)for(let j=0;j<20;j++){
        const x=Math.floor((q%2*.5+.07+i*.018)*canvas.width);
        const y=Math.floor((Math.floor(q/2)*.5+.07+j*.018)*canvas.height);
        const k=4*(y*canvas.width+x);
        bright+=Math.max(data[k],data[k+1],data[k+2])>18;total++;
      }
      return bright/total;
    });
  },screenshot.toString('base64'));
  if(n===3){assert(lit[3]<.01,'Unused viewport contains painted pixels: '+lit);assert(lit.slice(0,3).every(x=>x>.30));}
  else assert(lit.every(x=>x>.30),'Expected all viewports to render scenery: '+lit);
}

async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:1}); await page.addInitScript(()=>{window.__AP_LANG="zh";});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.context().setOffline(true);await page.addInitScript(mock,{count:5});
    await page.goto(pathToFileURL(html).href);
    const sheet=page.locator('#sheet'),button=name=>sheet.getByRole('button',{name,exact:true});
    const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:12000});
    const key=async(i,mask)=>page.evaluate(([i,mask])=>{
      const p=rigs[i];p.mask=mask;p.drive();p.drive();p.drive();p.mask=0;p.drive();
    },[i,mask]);
    await page.evaluate(()=>{
      for(const pad of rigs){pad.dual=true;pad.widgets=true;pad.angle=90;pad.pitch=0;}
      setInterval(()=>{for(const p of rigs)if(p.mode&&!p.offline)p.drive();},40);
    });

    const seat=i=>page.locator('.grid-seat[data-slot="'+(i+1)+'"]');
    const action=(i,id)=>seat(i).locator('[data-action="'+id+'"]').first();
    const launch=page.locator('.grid-launch');
    async function join(i){
      await page.locator('#go').click();await page.locator('.grid-seat').first().waitFor();
      assert.equal(await page.locator('.grid-seat').count(),4);
      assert(await launch.isDisabled());
      await page.evaluate(i=>rig.choose=i,i);
      await action(i,'pair').click();
      await wait(i=>rigs[i].mode===2,i);
      await wait(i=>document.querySelectorAll('.grid-seat')[i].dataset.state==='editing',i);
      await page.evaluate(()=>{for(const pad of rigs)if(pad.mode)pad.drive();});
      const carBefore=await seat(i).locator('.grid-model b').textContent();
      await key(i,1);
      assert.notEqual(await seat(i).locator('.grid-model b').textContent(),carBefore);
      await key(i,2); // confirm car, select paint
      await key(i,1);await key(i,2); // paint → kit
      await key(i,1);await key(i,2); // kit → ready
      assert.equal(await seat(i).locator('.grid-focus').getAttribute('data-action'),'ready');
      assert.equal(await page.evaluate(()=>rig.chooserCount),i+1);
    }
    async function start(n){
      for(let j=0;j<n;j++){
        assert(await launch.isDisabled());
        await action(j,'ready').click();
      }
      assert(await launch.isEnabled());
      await action(n-1,'undo').click();
      assert(await launch.isDisabled());
      await action(n-1,'ready').click();
      await key(n-1,2); // Start from the last player's own pad.
      await wait(n=>rig.state?.playerCount===n && !document.querySelector('#sheet').open,n);
      await page.evaluate(()=>{
        const r=rig.state;
        for(let frame=0;r.phase==='countdown'&&frame<230;frame++)r.step(1/60,0,0);
      });
      await wait(n=>rig.state.phase==='running'&&document.querySelector('#race').dataset.views===String(n),n);
      assert.equal(await page.evaluate(()=>rig.state.cars.length),6);
      assert.equal(await page.locator('.split-view').count(),n===1?0:n);
      if(n>1)assert.deepEqual(await page.locator('.split-seat').allTextContents(),Array.from({length:n},(_,i)=>(i+1)+'P'));
    }
    async function leaveRace(){
      await page.locator('#pause').click();
      await button('返回车库').click();
      await page.locator('#crew-join').waitFor();
    }
    async function distinctInputs(n){
      // Raw centidegree BLE samples from the real wheel grip, each on a different characteristic.
      const poses=[[66,-90],[66,90],[70,0],[70,180]];
      await page.evaluate(poses=>{poses.forEach(([r,p],i)=>{rigs[i].angle=r;rigs[i].pitch=p;rigs[i].drive();});},poses.slice(0,n));
      await wait(n=>{
        if(rig.inputs.length<n || rig.inputs[0].steer>-.70)return false;
        return (n<2||rig.inputs[1].steer>.7) && (n<3||rig.inputs[2].gas>.7) && (n<4||rig.inputs[3].gas<-.7);
      },n);
      await page.evaluate(()=>{for(const p of rigs){p.angle=90;p.pitch=0;if(p.mode)p.drive();}});
      await wait(n=>rig.inputs.slice(0,n).every(v=>Math.abs(v.steer)<.02&&Math.abs(v.gas)<.02),n);
    }
    async function finish(n){
      // Advance the same production 60 Hz race through all three laps. Nothing
      // writes distances, ranks or finishTime directly.
      await page.evaluate(()=>{
        const r=rig.state;
        const pads=[{steer:-.12,gas:.5},{steer:.15,gas:-.35},{steer:0,gas:1}];
        for(let i=0;i<9000&&r.phase==='running';i++)r.step(1/60,0,.7,pads);
        if(r.phase!=='finished')throw Error('Race did not finish');
      });
      await sheet.waitFor();
      const positions=await page.evaluate(()=>{
        const r=rig.state;
        return Array.from({length:r.playerCount},(_,i)=>({seat:i+1,rank:r.rankOf(i),seconds:r.cars[i].finishTime}));
      });
      assert(positions.every(p=>p.seconds>30 && p.rank>=1 && p.rank<=6));
      assert.equal(new Set(positions.map(p=>p.rank)).size,n);
      const shown=await sheet.locator('.crew-result b').allTextContents();
      assert.deepEqual(shown,positions.sort((a,b)=>a.rank-b.rank).map(p=>p.seat+'P · 第 '+p.rank+' 名'));
      const times=positions.map(p=>{
        const ticks=Math.round(100*p.seconds);
        return Math.floor(ticks/6000)+':'+String(Math.floor(ticks/100)%60).padStart(2,'0')+'.'+String(ticks%100).padStart(2,'0');
      });
      assert.deepEqual(await sheet.locator('.crew-result span').allTextContents(),times);
      for(const p of positions)await wait(({seat,rank})=>{
        const log=rigs[seat-1].frames,j=log.lastIndexOf(seat+'P 冲线');
        return j>=0 && log[j+1]==='第 '+rank+' / 6 名';
      },p);
      await button('返回车库').click();
    }

    for(let n=1;n<=4;n++){
      console.log('Joining and starting '+n+'P');
      await join(n-1);
      if(n===4){
        assert.equal(await page.locator('.grid-seat[data-state="empty"]').count(),0);
        assert.equal(await page.evaluate(()=>rigs[4].connects),0);
      }
      await start(n);await distinctInputs(n);
      if(n<3){await leaveRace();continue;}
      await inspectWorld(page,n);
      if(n===4){
        for(let i=0;i<4;i++)await wait(i=>rigs[i].frames.some(f=>f.startsWith((i+1)+'P 1/3圈 第')),i);
        // Press the item key on 3P while everyone still has their starting disc.
        await key(2,4);
        const items=await page.evaluate(()=>rig.state.cars.slice(0,4).map(c=>c.item));
        assert.equal(items[0],'disc');assert.equal(items[1],'disc');assert.notEqual(items[2],'disc');assert.equal(items[3],'disc');

        const chooserBefore=await page.evaluate(()=>rig.chooserCount);
        await page.evaluate(()=>rigs[2].blip());
        await sheet.getByRole('heading',{name:'比赛暂停'}).waitFor();
        await wait(()=>rigs[2].connects===2&&rigs[2].mode===2);
        assert.deepEqual(await page.evaluate(()=>rigs.slice(0,4).map(p=>p.connects)),[1,1,2,1]);
        assert.equal(await page.evaluate(()=>rig.chooserCount),chooserBefore);
        await button('继续比赛').click();
        await distinctInputs(4);
      }
      await finish(n);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS offline Chrome: 1–4 independent GATT devices; four-seat join/independent customization/all-ready gate, fifth seat limit, split frames, unique controls and items, seat LCD, reconnection, ranked multiplayer finish.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
