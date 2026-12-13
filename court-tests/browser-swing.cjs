const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),{mockBluetooth}=require('./browser-duel.cjs');
const median=a=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.floor(s.length/2)];};
const output=process.env.COURT_QA;
async function run(){
 const files=process.argv.slice(2);if(!files.length)files.push('site/dist/badminton/index.html');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
  for(const [index,filename] of files.entries()){
   const current=index===files.length-1;
   const p=await browser.newPage({viewport:{width:920,height:650}}),errors=[]; await p.addInitScript(()=>{window.__AP_LANG="zh";});
   p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(mockBluetooth);
   await p.addInitScript(()=>{
     let Match;Object.defineProperty(window,'TidelineMatch',{get:()=>Match,set:C=>{
       Match=class extends C{constructor(...args){super(...args);window.played=this;}};
     }});
     let create;Object.defineProperty(window,'createArena',{get:()=>create,set:f=>{create=(...args)=>{
       const arena=f(...args),render=arena.render;arena.render=(m,dt)=>{
         const result=render(m,dt),q=window.shotProbe;
         if(q && q.draw==null && m.players[0].swing>0)q.draw=performance.now()-q.at;
         return result;
       };return arena;
     };}});
     const osc=AudioContext.prototype.createOscillator;
     AudioContext.prototype.createOscillator=function(){
       const q=window.shotProbe;if(q&&q.audio==null)q.audio=performance.now()-q.at;
       return osc.call(this);
     };
   });
   await p.goto(pathToFileURL(path.resolve(filename)).href);
   if(current){
     for(const [name,count] of [['双人',2],['三人双打',3],['四人双打',4],['人机',1]]){
       await p.getByRole('button',{name,exact:true}).click();
       assert.equal(await p.locator('.pair-slots .slot:visible').count(),count);
       assert.equal(await p.locator('#difficulty').isVisible(),count===1);
     }
     await p.getByRole('button',{name:'人机',exact:true}).press('ArrowRight');
     assert.equal(await p.locator('[data-mode=duel]').getAttribute('aria-pressed'),'true');
     await p.getByRole('button',{name:'四人双打',exact:true}).click();
     if(output)await p.screenshot({path:path.join(output,'badminton-mode-desktop.png')});
     for(const width of [320,390,768]){
       await p.setViewportSize({width,height:780});
       assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
       const four=await p.locator('[data-mode=four]').boundingBox();
       assert(four.y+four.height<780,'all four formats visible without scrolling at '+width);
       if(width===390&&output)await p.screenshot({path:path.join(output,'badminton-mode-mobile.png')});
     }
     await p.setViewportSize({width:640,height:420});await p.getByRole('button',{name:'人机',exact:true}).click();
   }else await p.setViewportSize({width:640,height:420});
   await p.locator('#link0').click();await p.locator('#sheet-content').getByRole('button',{name:'开始比赛',exact:true}).click();
   await p.waitForFunction(()=>window.played);
   const shots=await p.evaluate(async()=>{
     const m=window.played,rows=[];
     const frame=()=>new Promise(ok=>requestAnimationFrame(ok));
     for(let shot=0;shot<7;shot++){
       if(!document.querySelector('#court')||m.phase==='over')throw Error('wrong match');
       m.ball={x:-.2,y:1.78,z:-4};Object.assign(m.players[0],{x:-.3,z:4.55,swing:0,vx:0,vz:0,impact:null});
       m.players[0].lastAttempt=-Infinity;m.launch(1,.9,4.4,1.32,1.9,'高远球');
       const mo=new MutationObserver(()=>{
         const q=window.shotProbe;if(q && q.hud==null && /已挥拍|准备迎球/.test(document.querySelector('#signal-label').textContent))q.hud=performance.now()-q.at;
       });
       mo.observe(document.querySelector('#signal-label'),{childList:true,characterData:true,subtree:true});
       // Identical incoming flight/threshold for both builds, with alternating fractional-frame receipt times.
       while(m.flight.t<.50)await frame();
       await new Promise(ok=>setTimeout(ok,shot%3*2));
       const at=performance.now(),q=window.shotProbe={at,clock:m.clock};
       rig.devices.A001.swing(305,132);
       q.inline=m.players[0].swing>0;
       const timeout=at+3000;
       while(performance.now()<timeout&&(q.draw==null||q.audio==null||q.hud==null||m.flight.side!==0))await frame();
       q.hit=m.flight.side===0;q.returnMs=Math.round((m.clock-q.clock)*1000);
       rows.push({...q});window.shotProbe=null;mo.disconnect();
       await frame();
     }return rows;
   });
   const numeric=(q,k)=>{assert.equal(typeof q[k],'number',k+' missing '+JSON.stringify(q));return q[k];};
   const result={build:current?'current':'previous',shots:shots.length,inline:shots.filter(q=>q.inline).length,
     hudMs:+median(shots.map(q=>numeric(q,'hud'))).toFixed(1),audioScheduledMs:+median(shots.map(q=>numeric(q,'audio'))).toFixed(1),
     firstRacketRenderMs:+median(shots.map(q=>numeric(q,'draw'))).toFixed(1),returns:shots.filter(q=>q.hit).length};
   console.log(JSON.stringify(result));assert.equal(result.returns,7);
   if(current){assert.equal(result.inline,7);assert(result.hudMs<25&&result.audioScheduledMs<25);}
   assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
