// Run with NODE_PATH/CHROME_BIN as in the other Chromium browser tests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=path.resolve(__dirname,'../site/dist');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
 try{
  for(const software of [false,true]){
   const page=await browser.newPage({viewport:{width:1064,height:650},deviceScaleFactor:1}); await page.addInitScript(()=>{window.__AP_LANG="zh";});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(software)await page.addInitScript(()=>{
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:get.call(this,type,...args);};
   });
   const url=pathToFileURL(dir+'/index.html').href;
   const markup=fs.readFileSync(dir+'/index.html','utf8').replace('<script src="race.js"></script>','');
   await page.route(url,route=>route.fulfill({contentType:'text/html',body:markup}));
   await page.goto(url);
   await page.evaluate(async()=>{
    await GarageCars.ready;
    const root=document.getElementById('race');root.hidden=false;
    const course=new BayView.Course(document.getElementById('world'));
    const loaded=new Promise(ok=>{THREE.DefaultLoadingManager.onLoad=ok;});
    course.prepare();
    if(course.r)await loaded;
    window.harness={course,root};
   });
   const snap=async(name)=>{
    if(!process.env.BAY_QA_DIR)return;
    fs.mkdirSync(process.env.BAY_QA_DIR,{recursive:true});
    await page.screenshot({path:path.join(process.env.BAY_QA_DIR,'views-'+(software?'2d-':'3d-')+name+'.png')});
   };
   const viewportPixels=async(box)=>{
    const shot=await page.screenshot({clip:box});
    return page.evaluate(async(b64)=>{
      const blob=await (await fetch('data:image/png;base64,'+b64)).blob();
      const img=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const c=canvas.getContext('2d');c.drawImage(img,0,0);
      return c.getImageData(0,0,img.width,img.height).data.some((x,i)=>i%4!==3&&x!==0);
    },shot.toString('base64'));
   };
   for(const count of [1,4,3,2,1]){
    const metrics=await page.evaluate(n=>{
      const {course,root}=harness,race=new BayRace.Race(course.track,{players:n});
      const builds=GarageCars.models.slice(0,n).map(m=>({model:m.id,paint:m.paint,kit:'stock'}));
      race.cars.forEach((c,i)=>{c.d=course.track.length*.035+82*i;c.speed=27+3*i;c.lane=i%2?-2.3:1.5;c.steer=i*.05;});
      race.cars.slice(0,n).forEach((c,i)=>{c.item=['boost','buoy','disc',null][i];});
      race.phase='running';race.time=4;course.start(race,builds[0],builds);
      const initial=course.cameras.map(c=>c.position.clone());
      const prev=race.cars.map(c=>({d:c.d,lane:c.lane,steer:c.steer}));
      race.cars.forEach(c=>c.d+=3);race.time+=.1;course.draw(race,.35,prev);
      BaySplit.update(root,race,course.rivalColors);
      if(n===1){
        BayView.map(root.querySelector('#map'),course.track,race,course.rivalColors);
        root.querySelector('#speed').textContent=String(Math.round(race.player.speed*3.6));
        root.querySelector('#place').textContent=String(race.rank);
      }
      harness.race=race;
      const own=course.cameras.map((c,i)=>{
       const p=race.cars[i];const mount=course.track.sample(p.d-8.8,p.lane*.82);
       return Math.hypot(c.position.x-mount.x,c.position.z-mount.z);
      });
      return {count:course.count,gl:!!course.r,panes:[...root.querySelectorAll('.split-view')].map(p=>({
       seat:p.dataset.seat,name:p.querySelector('.split-seat').textContent,
       speed:p.querySelector('.split-speed').textContent,lap:p.querySelector('.split-lap').textContent,
       rank:p.querySelector('.split-place').textContent,item:p.querySelector('button').textContent,
       rect:p.getBoundingClientRect().toJSON()})),markers:course.vehicles.map(v=>!!v.userData.marker),own,
       movement:course.cameras.map((c,i)=>c.position.distanceTo(initial[i])),
       single:root.dataset.views==='1'&&getComputedStyle(root.querySelector('.race-label'),'::before').content.includes('1P'),
       slots:race.cars.slice(0,n).map((c,i)=>[race.rankOf(i),race.lapOf(i)])};
    },count);
    assert.equal(metrics.count,count);assert.equal(metrics.gl,!software);
    assert.equal(metrics.panes.length,count===1?0:count);
    if(count===1)assert(metrics.single);
    if(!software){assert(metrics.own.every(x=>x<10),'Every camera follows its own driver');assert(metrics.movement.every(x=>x>.1&&x<2),'Every seat uses interpolated position');assert.equal(metrics.markers.filter(Boolean).length,count);}
    metrics.panes.forEach((p,i)=>{
      assert.equal(p.name,(i+1)+'P');assert.equal(p.speed,String(Math.round((27+3*i)*3.6)));
      assert.equal(p.rank,'第 '+metrics.slots[i][0]+' 名');assert.equal(p.lap,metrics.slots[i][1]+'/3 圈');
      assert.equal(p.item,['涡轮加速','浮标路障','追风飞盘','道具空槽'][i]);
      assert.equal(p.rect.x,(i%2)*532);assert.equal(p.rect.y,(count>2&&i>=2)?325:0);
      assert.equal(p.rect.width,532);assert.equal(p.rect.height,count>2?325:650);
    });
    if(count===3)assert.equal(await viewportPixels({x:534,y:327,width:525,height:319}),false,'Unused quadrant must be pure black');
    if(count===4){
      assert(await viewportPixels({x:534,y:327,width:525,height:319}),'Fourth player sees the race');
      const seat=await page.evaluate(()=>{
       let index=-1;harness.root.addEventListener('bay-item',e=>index=e.detail.player,{once:true});
       harness.root.querySelector('[data-seat="3"] .split-item').click();return index;
      });assert.equal(seat,2);
    }
    await snap(count+'p');
   }
   await page.setViewportSize({width:390,height:844});
   await page.evaluate(()=>{
     const {root,course}=harness, race=new BayRace.Race(course.track,{players:3});
     course.start(race,{model:'tide-gt',paint:'cobalt',kit:'stock'});BaySplit.update(root,race,course.rivalColors);
   });
   assert.equal(await viewportPixels({x:197,y:424,width:189,height:412}),false);await snap('3p-phone');
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Single through four local views, interpolated cameras, per-seat HUD and maps, black third-seat quadrant, 2D fallback and mobile layout passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
