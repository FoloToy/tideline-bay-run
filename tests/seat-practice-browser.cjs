/* Run with NODE_PATH for Playwright and CHROME_BIN for the local browser. */
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const dir=path.join(__dirname,'../site/dist');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:820,height:600},hasTouch:true}); await page.addInitScript(()=>{window.__AP_LANG="zh";});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main id="a"></main><main id="b"></main>');
    await page.addStyleTag({path:path.join(dir,'seat-practice.css')});
    await page.addScriptTag({path:path.join(dir,'pose-guide.js')});
    await page.addScriptTag({path:path.join(dir,'seat-practice.js')});
    await page.evaluate(()=>{
      window.fixtures={};window.timings={};
      window.mount=(name,options={})=>{
        const state={done:0,changes:0};fixtures[name]=state;timings[name]=0;
        state.game=new SeatPractice(document.getElementById(name),{...options,onComplete:()=>state.done++,onChange:()=>state.changes++});
      };
      window.feed=(id,vals={},count=1,dt=40)=>{
        const state=fixtures[id],game=state.game;
        for(let i=0;i<count;i++)game.input({valid:true,roll:0,pitch:0,steer:0,throttle:0,held:0,edge:0,...vals,now:(timings[id]+=dt)});
        return game.done?'done':game.step.id;
      };
      mount('a',{dual:true});mount('b',{dual:true});
    });
    const step=(id='a')=>page.locator('#'+id+' .seat-practice').getAttribute('data-step');
    const feed=(vals={},n=1,dt=40,id='a')=>page.evaluate(([id,v,n,dt])=>window.feed(id,v,n,dt),[id,vals,n,dt]);
    const lcd=(id='a')=>page.evaluate(id=>fixtures[id].game.lcd(),id);
    const readout=(id='a')=>page.locator('#'+id+' .sp-readout').textContent();

    // First ensure each step's real device drawing changes with time. This covers
    // the grip and physical item press too, which formerly had no moving geometry.
    const artwork=await page.evaluate(()=>{
      return ['grip','left','right','down','up','item'].map(id=>{
        const box=document.createElement('div');const draw=PoseGuide.illustration(box,id,true);
        draw(0);const rest=box.innerHTML;draw(1);const action=box.innerHTML;
        return {id,moving:rest!==action,pitchSide:box.querySelector('[data-side-view]').textContent,
          keys:box.textContent.includes('三键在底边'),numbers:/NaN|Infinity/.test(action)};
      });
    });
    for(const item of artwork){assert(item.moving&&item.keys&&!item.numbers,item.id);}
    assert.match(artwork.at(-1).pitchSide,/底部按键特写.*按下投出/);
    assert.match(artwork[3].pitchSide,/往回拉/);assert.match(artwork[4].pitchSide,/向前压/);
    await page.waitForTimeout(650);
    assert.equal(await step(),'grip','Animation must never simulate the practiced pose');
    await feed({valid:false},30);await feed({pitch:75},30);assert.equal(await step(),'grip');
    await feed({},6);const partial=await page.locator('#a progress').evaluate(p=>p.value);
    await feed({valid:false},6);await feed({},1,1300);
    assert.equal(await page.locator('#a progress').evaluate(p=>p.value),partial);
    await feed({},12);assert.equal(await step(),'left');
    await feed({steer:-1,held:1},30);assert.equal(await step(),'left','Button cannot stand in for an IMU gesture');
    for(const [id,input] of [['left',{steer:-.65}],['right',{steer:.65}],['down',{throttle:-.6}],['up',{throttle:.6}]]){
      assert.equal(await step(),id);
      assert((await lcd()).every(t=>Buffer.byteLength(t,'utf8')<=18));
      await feed(input,11);
    }
    assert.equal(await step(),'item');assert.equal(await step('b'),'grip');
    for(const mask of [1,2,6]){await feed({edge:mask,held:mask});await feed();}
    await feed({held:4});await feed();assert.equal(await step(),'item');
    await feed({edge:4,held:4});assert.equal(await readout(),'松开道具键');
    await feed({held:4});assert.equal(await page.evaluate(()=>fixtures.a.done),0);
    await feed();await feed({edge:4,held:4});await feed();
    assert.equal(await page.evaluate(()=>fixtures.a.done),1);
    assert.equal(await lcd().then(a=>a[0]),'练习完成');
    assert.equal(await page.evaluate(()=>fixtures.b.done),0);
    await page.evaluate(()=>{fixtures.a.game.stop();fixtures.b.game.stop();mount('a',{dual:false});});
    assert(!await page.locator('#b .seat-practice').count());
    for(const [id,values] of [['grip',{}],['left',{steer:-.6}],['right',{steer:.6}]]){
      assert.equal(await step(),id);await feed(values,18);
    }
    assert.equal(await step(),'item');assert.equal((await lcd())[2],'按下键用道具');
    await feed({edge:4,held:4});await feed();assert.equal(await page.evaluate(()=>fixtures.a.done),1);

    await page.evaluate(()=>{fixtures.a.game.stop();mount('a',{keyboard:true});});
    await page.waitForTimeout(700);assert.equal(await step(),'grip','Neutral keyboard must not auto-pass');
    const until=next=>page.waitForFunction(id=>fixtures.a.game.step?.id===id,next);
    for(const [key,next] of [['Enter','left'],['ArrowLeft','right'],['KeyD','down']]){
      await page.keyboard.down(key);await until(next);await page.keyboard.up(key);
    }
    const cdp=await page.context().newCDPSession(page);
    for(const next of ['up','item']){
      const box=await page.locator('#a .sp-touch').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+15,y:box.y+12}]});
      await until(next);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    await page.keyboard.down('Space');assert.equal(await page.evaluate(()=>fixtures.a.done),0);
    await page.keyboard.up('Space');await page.waitForFunction(()=>fixtures.a.done===1);
    await page.evaluate(()=>fixtures.a.game.stop());assert.deepEqual(errors,[]);
    console.log('PASS all six animated equipment poses, independent seats, fresh sampled gesture validation, release-only item, partial progress, single-axis, keyboard, physical touch and disposal.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
