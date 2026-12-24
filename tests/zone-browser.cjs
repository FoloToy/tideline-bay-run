const grip = require("./wand-grip.cjs");
/* Motion zone: one pairing for every game. The zone holds the link, the pad's keys pick
   a game, the game borrows the link without a chooser, and leaving releases the claim so
   the keys come back to the zone. Served over HTTP: same-origin frames need a real origin. */
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http'),fs=require('node:fs');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../site/dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg',
  '.webp':'image/webp','.png':'image/png','.json':'application/json','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
function serve(){
  return new Promise(ok=>{
    const server=http.createServer((req,res)=>{
      let file=path.join(root,decodeURIComponent(new URL(req.url,'http://zone').pathname));
      if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
      if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
      fs.readFile(file,(err,data)=>{
        if(err){res.writeHead(404);res.end();return;}
        res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});res.end(data);
      });
    });
    server.listen(0,'127.0.0.1',()=>ok(server));
  });
}
/* Mirrors the firmware: a claim acks, [1,1,0] releases, keys reach an unclaimed link or a court claim. */
function mockPad(){
  const uuid=n=>"97c1000"+n+"-46f9-4b71-b6df-0c6cde4117a0";
  if(window.top!==window){
    Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>{window.top.gameChooser=(window.top.gameChooser||0)+1;throw new DOMException("no","NotFoundError");},getDevices:async()=>[]}});
    return;
  }
  class Pad extends EventTarget{
    constructor(){
      super();Object.assign(this,{id:"A12B",name:"Passport-A12B",slot:0,mode:0,writes:[],chooser:0,reachable:true,subscribed:false});
      this.input=new EventTarget();this.input.startNotifications=async()=>{this.subscriptions=(this.subscriptions||0)+1;this.subscribed=true;return this.input;};
      this.out={writeValueWithResponse:async b=>{
        if(!this.gatt.connected)throw Error("disconnected");
        const bytes=[...b];this.writes.push(bytes);
        if(bytes[0]!==1)return;
        if(bytes.length===3&&bytes[2]===0){this.slot=0;this.mode=0;return;}
        this.slot=bytes[2];this.mode=bytes[3]||0;
        if(this.mode===3 && !this.sampled){
          this.sampled=true;
          const x=this.name.charCodeAt(9)%8;
          for(let i=0;i<11;i++)setTimeout(()=>{
            if(!this.held && this.mode===3)this.notify([6,0,0,232,3,0,0,x,0,0,0,0,0,0,1]);
          },40+i*55);
        }
        setTimeout(()=>this.notify([1,1,this.slot,3|8|32|64|128|(this.mode===1||this.mode===2?16:0)]),5);
      }};
      this.gatt={connected:false,
        connect:async()=>{if(this.busy){this.busy=false;throw Error("Connection attempt failed");}if(!this.reachable)throw Error("unreachable");this.gatt.connected=true;
          return {getPrimaryService:async()=>({getCharacteristic:async id=>id===uuid(2)?this.input:this.out})};},
        disconnect:()=>{if(!this.gatt.connected)return;this.gatt.connected=false;this.subscribed=false;this.slot=0;this.sampled=false;
          setTimeout(()=>this.dispatchEvent(new Event("gattserverdisconnected")),0);}};
    }
    notify(bytes){this.input.value=new DataView(Uint8Array.from(bytes).buffer);this.input.dispatchEvent(new Event("characteristicvaluechanged"));}
    key(k){if(this.subscribed&&(!this.slot||this.mode===0))this.notify([3,k]);}
    exitPadMode(){this.reachable=false;this.gatt.disconnect();}
  }
  window.pad=new Pad();
  window.others=["B123","C456","D789"].map(id=>Object.assign(new Pad(),{id,name:"Passport-"+id}));
  Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>{window.pad.chooser++;return window.nextPad || window.pad;},getDevices:async()=>[]}});
}
async function run(){
  const server=await serve(),base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']});
  const shots=process.env.ZONE_QA;
  try{
    const p=await browser.newPage({viewport:{width:1180,height:760}}),errors=[]; await p.addInitScript(()=>{window.__AP_LANG="zh";});
    p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(mockPad);
    await p.route("**/motion-games/plays.json", route => route.fulfill({json:{counts:{race:10,badminton:8,magic:5,fishing:5}}}));
    await p.goto(base+'/motion/');
    const chip=p.locator('#chip-text'),cards=p.locator('.card');
    assert.equal(await cards.count(),4);
    assert.equal(await p.locator("#newest").textContent(),"最近更新");
    assert(await p.evaluate(()=>MotionGames.list.every((g,i,a)=>g.updatedAt>=g.released && (!i||g.updatedAt<=a[i-1].updatedAt))));
    const order=()=>cards.evaluateAll(nodes=>nodes.map(card=>card.dataset.game));
    const byUpdate=await p.evaluate(()=>[...MotionGames.list].sort((a,b)=>b.updatedAt-a.updatedAt).map(g=>g.id));
    assert.deepEqual(await order(),byUpdate);
    assert.equal(await chip.textContent(),'手柄未连接');
    if(shots)await p.screenshot({path:path.join(shots,'zone-idle.png')});
    /* Every game card carries the firmware entry; all games share one guide. */
    const guide=p.locator('dialog.pad-setup');
    await p.locator('.tile').filter({has:p.locator('[data-game=magic]')}).getByRole('link',{name:'恢复默认固件'}).click();await guide.waitFor();
    assert.match(await guide.locator('.ps-lead').textContent(),/魔法学院/);
    assert.match(await guide.getByRole('link',{name:/图文教程/}).getAttribute('href'),/\/guides\/restore-factory-firmware\/$/);
    const steps = await guide.innerText();
    assert.match(steps,/背面.*二维码[^]*复制设备链接到电脑[^]*连接并核对设备[^]*执行完整恢复[^]*体感手柄[^]*Passport-XXXX/);
    assert.doesNotMatch(steps,/网页刷机|固件包|玩法社区/);
    assert.equal(await guide.locator('a').count(),1);
    assert.equal(await p.evaluate(()=>pad.chooser),0);
    if(shots)await p.screenshot({path:path.join(shots,'zone-setup.png')});
    await guide.getByRole('button',{name:'知道了'}).click();await guide.waitFor({state:'hidden'});
    assert.equal(await p.evaluate(()=>pad.chooser),0);
    await p.locator("#most-played").click();
    await p.locator(".card[data-game=race] strong").waitFor();
    const popularity=["race","badminton",...byUpdate.filter(id=>id==="fishing"||id==="magic")];
    assert.deepEqual(await order(),popularity);
    await p.locator('#connect').click();
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent==='Passport-A12B 已连接');
    assert.equal(await p.evaluate(()=>pad.chooser),1);
    assert.equal(await p.evaluate(()=>PassportZone.channels.motionZero),undefined,"pairing asks nobody to hold still");
    assert.match(await p.locator('#connect').textContent(),/管理手柄.*1.*4/);
    const current=()=>p.evaluate(()=>[...document.querySelectorAll('.card')].findIndex(c=>c.getAttribute('aria-current')==='true'));
    await p.evaluate(()=>pad.key(1));assert.equal(await current(),1);
    await p.evaluate(()=>pad.key(1));assert.equal(await current(),2);
    await p.evaluate(()=>pad.key(1));assert.equal(await current(),3);
    await p.evaluate(()=>pad.key(1));assert.equal(await current(),0);
    await p.evaluate(()=>pad.key(0));assert.equal(await current(),3);
    await p.evaluate(()=>pad.key(0));assert.equal(await current(),2);
    await p.evaluate(()=>pad.key(0));assert.equal(await current(),1);
    if(shots)await p.screenshot({path:path.join(shots,'zone-linked.png')});
    /* Bottom opens the focused game; it borrows the zone's link with no chooser. */
    await p.evaluate(()=>pad.key(2));
    await p.waitForFunction(()=>!document.querySelector('#stage').hidden&&pad.slot===1);
    assert.equal(await p.locator('#playing').textContent(),'潮汐羽球');
    assert.match(p.url(),/#badminton$/);
    const game=p.frameLocator('#stage iframe');
    await game.locator('#paddle-0').filter({hasText:'体感就绪'}).waitFor();
    assert.equal(await p.evaluate(()=>window.gameChooser||0),0);
    await p.evaluate(()=>pad.key(0));assert.equal(await current(),1,'keys belong to the game while it claims the pad');
    if(shots)await p.screenshot({path:path.join(shots,'zone-game.png')});
    for (const width of [720,780,975,1060,1180]) {
      await p.setViewportSize({width,height:760});
      const bar = await p.evaluate(()=>["#back","#tabs","#chip","#connect"].map(s=>{
        const {left,top,right,bottom}=document.querySelector(s).getBoundingClientRect();
        return {left,top,right,bottom};
      }));
      assert(bar.every((rect,i)=> rect.top>=0 && rect.bottom<=60 && rect.right<=width &&
        (!i || rect.left>=bar[i-1].right)),JSON.stringify({width,bar}));
    }
    /* Back releases the claim but keeps the link; the keys pick games again. */
    await p.locator('#back').click();
    await p.waitForFunction(()=>document.querySelector('#stage').hidden&&pad.slot===0);
    assert(await p.evaluate(()=>pad.gatt.connected&&pad.subscribed));
    assert.deepEqual(await p.evaluate(()=>pad.writes.at(-1)),[1,1,0]);
    assert.doesNotMatch(p.url(),/#/);
    await p.evaluate(()=>pad.key(0));assert.equal(await current(),0);
    /* The race borrows the same link; browser Back returns to the zone. */
    await p.evaluate(()=>pad.key(2));
    await p.waitForFunction(()=>!document.querySelector('#stage').hidden&&pad.slot===1,null,{timeout:20000});
    assert.equal(await p.locator('#playing').textContent(),'海湾竞速');
    assert.equal(await p.evaluate(()=>window.gameChooser||0),0);
    await p.evaluate(()=>history.back());
    await p.waitForFunction(()=>document.querySelector('#stage').hidden&&pad.slot===0);
    /* Counts are tied for the last two. Follow the updated card order. */
    const academy=popularity.indexOf("magic");
    for(let i=3;i>=academy;i--){
      await p.evaluate(()=>pad.key(0));assert.equal(await current(),i);
    }
    await p.evaluate(()=>pad.key(2));
    await p.waitForFunction(()=>!document.querySelector('#stage').hidden&&pad.slot===1,null,{timeout:20000});
    assert.equal(await p.locator('#playing').textContent(),'Folo 魔法学院');
    assert.match(p.url(),/#magic$/);
    assert.equal(await p.evaluate(()=>window.gameChooser||0),0);
    await p.evaluate(()=>history.back());
    await p.waitForFunction(()=>document.querySelector('#stage').hidden&&pad.slot===0);
    assert.equal(await p.evaluate(()=>pad.chooser),1,'one pairing for the whole session');
    assert.equal(await p.evaluate(()=>pad.subscriptions),1,'P1 shares one notification subscription across games');
    /* A connected chip opens the manager, never silently disconnects everyone. */
    await p.locator('#connect').click();
    await p.locator('dialog [data-seat-action="1"]').click();
    await p.locator('[data-seat-close]').click();
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent==='已断开手柄'&&!pad.gatt.connected);
    /* Long press on the device: the link drops and the pad stops advertising. */
    await p.locator('#connect').click();
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent.endsWith('已连接'));
    await p.evaluate(()=>pad.exitPadMode());
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent.includes('正在重连'));
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent.startsWith('手柄已断开'),null,{timeout:9000});
    assert.equal(await p.locator('#connect').textContent(),'连接手柄');
    /* Deep link opens a game straight away, before any pad is connected. */
    await p.goto(base+'/motion/?fresh=1#badminton');
    await p.waitForFunction(()=>!document.querySelector('#stage').hidden);
    assert.equal(await p.locator('#playing').textContent(),'潮汐羽球');
    await p.setViewportSize({width:2858,height:1488});
    const court=await game.locator('.court-setup').boundingBox();
    assert(court.width>2858*.9&&court.height>1488*.5);
    await game.locator('#link0').click();
    await game.locator('#slot0.ready').waitFor();
    assert.deepEqual(await p.evaluate(()=>[pad.chooser,pad.subscriptions,window.gameChooser||0]),[1,1,0]);
    await p.setViewportSize({width:1180,height:760});
    // Deliberately deny Bluetooth inside the iframe. All four slots must use the arcade picker.
    await game.locator("#close").click();
    await game.locator('[data-mode="four"]').click();
    await game.locator("#link1").click(); // accidental P1 selection
    await game.locator("#sheet").filter({hasText:"已分配"}).waitFor({timeout:3500});
    assert(await p.evaluate(()=>pad.slot===1&&pad.gatt.connected));
    await game.locator("#close").click();
    await p.evaluate(()=>others[0].busy=true);
    for(let i=1;i<=3;i++){
      await p.evaluate(i=>window.nextPad=others[i-1],i);
      await game.locator("#link"+i).click();
      await p.waitForFunction(()=>window.gameChooser || nextPad.slot,null,{timeout:3500});
      assert.equal(await p.evaluate(()=>window.gameChooser||0),0,"secondary pads must never open an iframe picker");
      await p.waitForFunction(i=>others[i-1].slot===i%2+1,i);
      await game.locator("#slot"+i+".ready").waitFor({timeout:4500});
      await game.locator("#close").click();
    }
    assert.deepEqual(await p.evaluate(()=>[pad,...others].map(d=>[d.slot,d.subscriptions])),[[1,1],[2,1],[1,1],[2,1]]);
    const zeros=()=>p.evaluate(()=>[PassportZone.channels,...PassportZone.seats.slice(1)].map(s=>JSON.parse(s.motionZero)));
    // Each pad teaches its zero while it rests in the badminton menus, unnoticed.
    await p.waitForFunction(()=>[PassportZone.channels,...PassportZone.seats.slice(1)].every(s=>s.motionZero),null,{timeout:3000});
    const before=await zeros();
    assert.deepEqual(before.map(v=>v[0]),[1,2,3,4]);
    // Keep the exact four subscriptions when switching between games of different sizes.
    const picks=await p.evaluate(()=>pad.chooser);
    await p.route("**/api/session",route=>route.fulfill({json:{csrfToken:"local"}}));
    const actions=[];
    await p.route("**/api/motion/enrolments",route=>{
      const {sn,action}=route.request().postDataJSON();actions.push(action);
      return route.fulfill({json:{sn,stage:0,lessons:{}}});
    });
    const switchGame=async id=>{
      await p.locator("#tabs [data-game="+id+"]").click();
      await p.waitForFunction(id=>document.querySelector("iframe")?.contentDocument?.body?.dataset.game===id,id);
    };
    await switchGame("race");
    await game.locator("#crew-count").filter({hasText:"4 / 4"}).waitFor({timeout:10000});
    await switchGame("fishing");
    await game.locator("#rod-device").filter({hasText:"A12B"}).waitFor({timeout:10000});
    await p.waitForFunction(()=>others[0].slot===2&&!others[1].slot&&!others[2].slot,null,{timeout:5000});
    await switchGame("magic");
    // Fresh browser must lock PK until the browser completes onboarding.
    await game.locator("[data-mode=pvp][data-locked=true]").waitFor({timeout:9000});
    // Mark browser onboarding complete, as an older version stored it, to test returning 4-pad switching.
    await p.evaluate(()=>{
      localStorage.setItem("folo_magic_profile_v3/guest",JSON.stringify({
        version:3,stage:10,seed:"Passport-A12B",legacySeed:null,wandSkipped:false,house:"tide",lessons:{},gripCalibrated:false
      }));
    });
    await switchGame("badminton");
    await switchGame("magic");
    await game.locator("[data-mode=pvp][aria-pressed=true]").waitFor({timeout:9000});
    await game.locator("#mode-detail").filter({hasText:/两支魔杖都连好了/}).waitFor({timeout:4000});
    // Both borrowed pads go straight into the duel. Nobody is asked for a grip check.
    await game.locator("#btn-connect-wand").click();
    await game.locator("#duel-scores").waitFor({timeout:10000});
    const rights=()=>game.locator("#duel-scores").evaluate(el=>el.ownerDocument.defaultView.__magic.state.duel.inputs.map(i=>Math.round(i.calibration.right[2])));
    assert.deepEqual(await rights(),[1,1]);
    assert.equal(await game.locator("#step-grip").isVisible(),false);
    // P2 holds the pad the other way round and teaches it in the wand settings. P1 stays as it is.
    await game.locator("#room-back").click();
    await game.locator("#btn-exit-room").click();
    await game.locator("#wand-settings").click();
    await game.locator("#wand-calibrate-p2").click();
    await grip(game,2,-1);
    await game.locator("#step-welcome").waitFor({timeout:4000});
    await game.locator("#btn-connect-wand").click();
    await game.locator("#duel-scores").waitFor({timeout:10000});
    assert.deepEqual(await rights(),[1,-1]);
    assert.equal(await game.locator("#p2-controls").isVisible(),false);
    assert.equal(await game.locator("#room-create").count(),0);
    assert(await game.locator("#duel-scores").evaluate(el=>el.ownerDocument.defaultView.__magic.state.duel.dual));
    assert(actions.every(a=>a==="open"),"guest PK must not advance enrolment");
    await switchGame("badminton");
    await game.locator("[data-mode=four][aria-pressed=true]").waitFor({timeout:7500});
    assert.deepEqual(await p.evaluate(()=>[pad,...others].map(d=>[d.slot,d.subscriptions])),[[1,1],[2,1],[1,1],[2,1]]);
    await switchGame("magic");
    await game.locator("[data-mode=pvp][aria-pressed=true]").waitFor();
    await game.locator("#mode-detail").filter({hasText:/两支魔杖都连好了/}).waitFor({timeout:4000});
    await game.locator("#btn-connect-wand").click();
    await game.locator("#duel-scores").waitFor({timeout:6500});
    // What P2 taught survives the visit to another game.
    assert.deepEqual(await rights(),[1,-1]);
    assert.equal(await p.evaluate(()=>pad.chooser),picks);
    assert.deepEqual(await zeros(),before);
    await p.locator("#back").click();
    await p.waitForFunction(()=>[pad,...others].every(d=>d.gatt.connected&&!d.slot),null,{timeout:4000});
    await p.locator("#connect").click();
    await p.locator("[data-seats-clear]").click();
    await p.waitForFunction(()=>[pad,...others].every(d=>!d.gatt.connected),null,{timeout:4000});
    /* #setup opens the guide (games and uploads link here); connecting from it pairs and clears the hash. */
    await p.goto(base+'/motion/index.html#setup');
    await guide.waitFor();
    await guide.getByRole('button',{name:'去连接手柄'}).click();
    await p.waitForFunction(()=>document.querySelector('#chip-text').textContent==='Passport-A12B 已连接');
    assert.equal(await p.evaluate(()=>location.hash),'');
    await p.setViewportSize({width:360,height:640});
    await p.locator('.card[data-game="magic"]').click();
    const picker=p.locator('#game-picker');
    assert.equal(await picker.inputValue(),'magic');
    assert.equal(await picker.locator('option').count(),4);
    await picker.selectOption('badminton');
    assert.match(p.url(),/#badminton$/);
    await p.locator('#back').click();
    await p.locator('#hall').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Motion zone: one pairing, pad keys pick games, games borrow the link, release on leave, disconnect and device exit passed.');
  }finally{await browser.close();server.close();}
}
module.exports={serve,mockPad};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
