const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../site/dist/magic/gesture.js");
global.window=globalThis;
global.addEventListener=()=>{};
global.MotionPadAccess={device:()=>null,remember(){},angularRate(_,v){
  assert.equal(v.byteLength,15);
  return [7,9,11].map(i=>v.getInt16(i,true));
}};
require("../site/dist/magic/pad-wand.js");
const {WandPen,WandCalibration,recognize}=MagicGesture;
function packet(t,hz,keys=1,rate=-75){
  const v=new DataView(new ArrayBuffer(hz?20:15));
  v.setUint8(0,6);v.setInt16(1,1000,true);v.setInt16(7,rate,true);
  v.setUint8(13,keys);v.setUint8(14,1);
  if(hz){v.setUint8(15,hz);v.setUint32(16,t,true);}
  return v;
}
function paired(){
  const samples=[],writes=[];
  const link=new MagicWandPad(0,{onSample:s=>samples.push(s)});
  link.phase="paired";link.flags=128;
  link.write=async data=>writes.push([...data]);
  return {samples,writes,link};
}
for(const hz of [25,50])test(hz+" Hz: grouped delivery, wrap, duplicate and key edge",()=>{
  const {link,samples}=paired(),pen=new WandPen(new WandCalibration());
  link.setRate(hz);
  for(let t=0;t<=400;t+=1000/hz)link.handlePacket(packet(0xffffff38+t,hz));
  const pts=samples.map(s=>pen.point(s));
  assert(Math.abs(pts.at(-1).x-30)<1e-5,JSON.stringify(pts.at(-1)));
  assert.equal(recognize(pts,null,{minSize:5,wand:true}).id,"stupefy");
  const len=samples.length;
  link.handlePacket(packet(0xffffff38+400,hz));
  link.handlePacket(packet(0xffffff38+380,hz));
  assert.equal(samples.length,len);
  link.handlePacket(packet(0xffffff38+400,hz,0,0));
  assert.equal(samples.length,len+1);
  assert.equal(samples.at(-1).keys,0);
  assert.equal(pen.point(samples.at(-1)).x,pts.at(-1).x);
});
test("old firmware remains on 06, timed rate is confirmed by data only",()=>{
  const {link,samples,writes}=paired();
  link.handlePacket(packet(1,0,0));
  assert.deepEqual(writes.at(-1),[1,1,1,3,25]);
  assert.equal(link.activeHz,0);
  link.handlePacket(packet(10,25,0));
  assert.equal(link.activeHz,25);
  assert.equal(link.setRate(60),false);
  assert.equal(link.setRate(50),true);
  assert.equal(link.activeHz,25);
  assert.deepEqual(writes.at(-1),[1,1,1,3,50]);
  link.handlePacket(packet(40,50,0));
  assert.equal(link.activeHz,50);
  link.handlePacket(packet(520,50,1));
  assert.equal(samples.at(-1).gap,true);
  link.fallbackRate();
  assert.deepEqual(writes.at(-1),[1,1,1,3]);
  link.handlePacket(packet(530,0,0));
  assert.equal(link.activeHz,0);assert.equal(samples.at(-1).valid,true);
});
test("shorten only completed, stationary timed releases",()=>{
  const p=new WandPen(new WandCalibration());
  const pts=[];
  for(let i=0;i<=12;i++)pts.push(p.point({at:1,sensorAt:i*20,gyro:[i<11?-80:0,0,0],roll:-90,pitch:-90}));
  assert(p.delay(pts,true)<96);assert(p.delay(pts,false)<235);
  assert(p.delay(pts.slice(0,3),true)>=120);
  p.point({at:2,sensorAt:260,gyro:[-85,0,0],roll:-90,pitch:-90});
  assert(p.delay(pts,true)>=225);
});

function aimedStroke(hz, lean, id, width) {
  const motion=require("./wand-motion.cjs");
  const {link,samples}=paired();
  link.setRate(hz);
  const calibration=new WandCalibration();
  assert(calibration.setCenter({roll:0,pitch:-90}));
  assert(calibration.recordRight({roll:0,pitch:-65}));
  const pen=new WandPen(calibration);
  const angle=lean*Math.PI/180;
  let time=0;
  // The player has already tilted sideways to aim. Use the same angular
  // velocities at both rates. Deliver the notifications as one BLE batch.
  for(const {a:[x,y,z],gyro,keys} of motion(id,0,width)) {
    for(let i=0;i<hz/25;i++) {
      const v=packet(time,hz,keys);
      const accel=[x,y*Math.cos(angle)-z*Math.sin(angle),y*Math.sin(angle)+z*Math.cos(angle)];
      [...accel,...gyro].forEach((n,j)=>v.setInt16(1+2*j,Math.round(n),true));
      link.handlePacket(v);
      time+=1000/hz;
    }
  }
  return samples.filter(s=>s.valid && s.keys).map(s=>pen.point(s,calibration.tilt(s)));
}
for(const hz of [25,50])test(hz+" Hz: pressing at either side of the aim area keeps the calibrated casting axes",()=>{
  for(const lean of [-30,-25,-20,-15,0,15,20,25,30]) for(const id in MagicGesture.GUIDES) {
    for(const width of [14,24,36]) {
      const points=aimedStroke(hz,lean,id,width);
      const result=recognize(points,null,{minSize:5,wand:true});
      assert.equal(result?.id,id,JSON.stringify({hz,lean,id,width,tip:points.at(-1)}));
      if(id==="stupefy") {
        assert(Math.abs(points.at(-1).x-width)<1);
        assert(points.every(p=>Math.abs(p.y)<.5));
      }
    }
  }
});
test("50 Hz: a late browser batch with consecutive device times is not a broken stroke",()=>{
  const {link,samples}=paired();
  link.setRate(50);
  link.handlePacket(packet(100,50));
  link.lastFresh-=320;
  link.handlePacket(packet(120,50));
  assert.equal(samples.at(-1).gap,false);
  link.handlePacket(packet(280,50));
  assert.equal(samples.at(-1).gap,true);
  link.lastFresh-=650;
  link.handlePacket(packet(300,50));
  assert.equal(samples.at(-1).gap,true);
});
test("50 Hz: a completed loop cannot change drawing axes when it returns to its origin",()=>{
  const calibration=new WandCalibration();
  calibration.setCenter({roll:0,pitch:-70});
  const pen=new WandPen(calibration);
  const pose={roll:0,pitch:-70};
  let i=0;
  for(const rate of [0,-100,-100,-100,0,100,100,100,0])pen.point({...pose,sensorAt:20*i++,gyro:[rate,0,0]});
  const yaw=MagicGesture.upVector(pose.roll,pose.pitch).map(w=>-w*90);
  pen.point({...pose,sensorAt:20*i++,gyro:yaw});
  assert(!pen.trackHorizon);
});

test("live stroke assistance keeps existing ink fixed through a 50 Hz corner",()=>{
  const pen=new WandPen(new WandCalibration()),raw=[];
  let visible=[];
  for(let i=0;i<=45;i++){
    const x=i<=30?i:60-i, y=i<=30?.32*i+.4*Math.sin(i*.5):9.6+(i-30)*1.05;
    raw.push({x,y});
    const ink=pen.ink(raw);
    assert.deepEqual(ink.slice(0,-1),visible);
    if(i){
      const last=visible.at(-1);
      const distance=Math.hypot(x-raw[i-1].x,y-raw[i-1].y);
      assert(Math.hypot(ink[i].x-last.x,ink[i].y-last.y)<=1.5*distance+1e-6);
    }
    assert.deepEqual(raw.at(-1),{x,y});
    visible=ink.slice();
  }
  assert(visible.at(-1).y-visible[30].y>13);
  assert.deepEqual(pen.ink(raw.concat(raw.at(-1))).at(-1),visible.at(-1));
});

require("../site/dist/magic/overlay2d.js");
function stage(w,h,id) {
  return Object.assign(Object.create(WandOverlay2D.prototype),{
    w,h,guideOffset:.08,guideSpellId:id,showGuide:true
  });
}

test("a 24 degree stroke uses the stage, grows with it, and still starts on the lesson dot",()=>{
  for(const [w,h] of [[1007,782],[890,605],[1600,950],[364,334],[320,500],[720,232]]) {
    const overlay=stage(w,h,"stupefy");
    const start={x:-5,y:7};
    const at=deg=>overlay.penPath([start,{x:start.x+deg,y:start.y}])[1];
    const {size,bx,by}=overlay.guideBox();
    const anchor=MagicGesture.GUIDES.stupefy[0];
    assert(Math.abs(at(0).x*w-(bx+anchor.x*size))<.01);
    assert(Math.abs(at(0).y*h-(by+anchor.y*size))<.01);
    const length=deg=>(at(deg).x-at(0).x)*w;
    const short=Math.min(w,h);
    assert(length(24)>.53*short, JSON.stringify({w,h,span:length(24)}));
    assert(length(24)<.65*short);
    assert(Math.abs(length(12)*2-length(24))<1);
    assert(length(36)>1.24*length(24));
    assert(length(50)>length(36));
    const trained=at(18);
    overlay.showGuide=false;
    assert.deepEqual(at(18),trained);
  }
});

test("horizontal and vertical pen travel share the same pixel scale and stay visible at the edges",()=>{
  const start={x:0,y:0};
  for(const [w,h] of [[1007,782],[1700,900],[330,469],[766,210]]) {
    for(const id of [null,...Object.keys(MagicGesture.GUIDES)]) {
      const overlay=stage(w,h,id);
      const at=(x,y)=>overlay.penPath([start,{x,y}])[1];
      const origin=at(0,0), diag=at(5,5);
      assert(Math.abs((diag.x-origin.x)*w-(diag.y-origin.y)*h)<.01);
      for(const x of [-250,-42,0,42,250])for(const y of [-250,-42,0,42,250]){
        const p=at(x,y);
        assert(p.x>0 && p.x<1 && p.y>0 && p.y<1, JSON.stringify({id,w,h,x,y,p}));
      }
    }
    const overlay=stage(w,h,"patronum");
    const circle=MagicGesture.GUIDES.patronum;
    const screen=overlay.penPath(circle.map(p=>({x:24*(p.x-circle[0].x)/.76,y:24*(p.y-circle[0].y)/.76})));
    const diameterX=(screen[6].x-screen[18].x)*w;
    const diameterY=(screen[12].y-screen[0].y)*h;
    assert(Math.abs(diameterX-diameterY)<1);
    assert(diameterX>.53*Math.min(w,h));
  }
});

// ---------- Casting without any calibration ----------
// side leans the tip to the player's right, forward leans it to the screen, and
// bank twists the pad around its own length. Degrees, away from upright.
const OPTS={minSize:5,wand:true},RAD=Math.PI/180;
function heldStroke(id,{asked="",side=0,forward=0,bank=0,width=26,turned=0,calibration=new WandCalibration(),idle=12,from=0}={}) {
  const motion=require("./wand-motion.cjs")(id,0,width),bc=Math.cos(bank*RAD),bs=Math.sin(bank*RAD);
  const twist=([x,y,z])=>[x*bc+z*bs,y,z*bc-x*bs];
  let time=from;
  const sample=({a:[x,y,z],gyro,keys})=>{
    const s=side*RAD,f=forward*RAD,t=turned*RAD;
    [y,z]=[y*Math.cos(s)-z*Math.sin(s),y*Math.sin(s)+z*Math.cos(s)];
    [x,y]=[x*Math.cos(f)+y*Math.sin(f),y*Math.cos(f)-x*Math.sin(f)];
    [x,y,z]=twist([x,y,z]);
    // turned: the player draws in this direction instead, clockwise from the right one.
    const w=twist([gyro[0]*Math.cos(t)-gyro[2]*Math.sin(t),gyro[1],gyro[0]*Math.sin(t)+gyro[2]*Math.cos(t)]);
    const g=Math.hypot(x,y,z);
    time+=40;
    return {roll:Math.asin(-x/g)/RAD,pitch:Math.atan2(-y,z)/RAD,gyro:w,keys,valid:true,at:time,sensorAt:time};
  };
  // The wand rests in the hand first, exactly as the game sees it between strokes.
  for(let i=0;i<idle;i++)calibration.follow(sample({...motion[0],gyro:[0,0,0],keys:0}));
  const samples=motion.filter(f=>f.keys).map(sample),pen=new WandPen(calibration);
  const points=samples.map(s=>pen.point(s,calibration.tilt(s)));
  return {calibration,pen,points,time,result:calibration.read(pen,points,OPTS,asked)};
}
const heading=points=>Math.atan2(points.at(-1).y-points[0].y,points.at(-1).x-points[0].x);
const everySpell=(hold,note)=>{
  for(const id in MagicGesture.GUIDES)for(const width of [18,26,38]) {
    const {result,calibration}=heldStroke(id,{...hold,width});
    assert.equal(result?.matched && result.id,id,JSON.stringify({note,id,width,...hold,calibration:undefined}));
    if(!hold.calibration)assert.equal(calibration.calibrated,false,"casting must not pretend to be a calibration");
  }
};
const TWISTS=[0,25,45,60,90,-45,-60,-90,135,180];
test("first cast: every spell works on a wand that was never calibrated",()=>{
  everySpell({},"upright");
  everySpell({idle:0},"the very first sample already draws");
  const {points}=heldStroke("stupefy");
  assert(points.at(-1).x>20 && Math.abs(points.at(-1).y)<1,"right is right");
  assert(heldStroke("protego").points.at(-1).y<-20,"pulling the tip back is up");
  assert(heldStroke("terra").points.at(-1).y>20,"pressing the tip to the screen is down");
});
test("with the tip leaning to the screen, gravity reads every twist of the pad from the first stroke",()=>{
  for(const forward of [20,25,35,50,70])for(const bank of TWISTS)everySpell({forward,bank},"twist");
});
test("a small lean in any direction keeps the built-in grip",()=>{
  for(const side of [-15,15])everySpell({side},"side");
  for(const forward of [-15,8,15])everySpell({forward},"forward");
  for(const bank of [-30,-15,15,30])everySpell({bank},"twisted in the hand");
});
test("between 8 and 19 degrees gravity takes over when the built-in grip makes no sense of the stroke",()=>{
  for(const forward of [9,12,16])for(const bank of [40,-40,45,-45,48,-48])for(const id of ["stupefy","protego","terra","expelliarmus"])
    assert.equal(heldStroke(id,{forward,bank}).result?.id,id,JSON.stringify({forward,bank,id}));
  // A Z cannot be read turned or mirrored, so one Z settles a quarter turn for good.
  for(const bank of [90,-90]) {
    const first=heldStroke("expelliarmus",{forward:12,bank});
    assert.equal(first.result?.id,"expelliarmus");
    first.calibration.settle(first.pen,true,first.result);
    everySpell({forward:12,bank,calibration:first.calibration},"after a Z");
  }
});
test("where a stroke ends is not a new hold: combos go on from there without returning",()=>{
  for(const [first,then,side,forward] of [["stupefy","terra",26,10],["stupefy","protego",26,10],["expelliarmus","terra",21,10],["terra","stupefy",0,36],["expelliarmus","expelliarmus",21,10]]) {
    const a=heldStroke(first,{forward:10});
    a.calibration.settle(a.pen,true,a.result);
    a.calibration.hold=null; // Also without the proof a Z gives.
    const b=heldStroke(then,{side,forward,calibration:a.calibration,from:a.time});
    assert.equal(b.result?.id,then,first+" then "+then+" "+JSON.stringify(b.points.at(-1)));
  }
  // Once the wand has been moved on purpose, or after a miss, gravity decides again.
  const a=heldStroke("stupefy",{bank:90});
  a.calibration.settle(a.pen,false,a.result);
  assert.equal(heldStroke("stupefy",{bank:90,forward:25,calibration:a.calibration,from:a.time}).result?.id,"stupefy");
});
test("a spell misread upright cannot keep gravity out once the tip leans to the screen",()=>{
  for(const bank of [90,-90])for(const first of ["terra","protego"]) {
    const c=new WandCalibration();
    let time=0,result;
    for(const [id,forward] of [[first,0],["stupefy",25],["stupefy",25],["stupefy",25]]) {
      const s=heldStroke(id,{bank,forward,calibration:c,from:time});
      c.settle(s.pen,!!s.result?.matched,s.result);
      ({result,time}=s);
    }
    assert.equal(result?.matched && result.id,"stupefy",first+" "+bank);
  }
});
test("a player's wrong direction is never learned as a grip, a pad turned up to 60 degrees is",()=>{
  const want={stupefy:0,protego:-Math.PI/2,terra:Math.PI/2};
  const adjust=(id,s)=>{
    const d=heading(s.points)-want[id];
    return s.calibration.adjust(s.pen,s.points,Math.atan2(Math.sin(d),Math.cos(d)),OPTS,r=>r.id===id);
  };
  for(const id in want)for(const width of [22,30,40]) {
    // Left for right, up for down, and sloppy versions of the same mistake.
    for(const turned of [90,-90,180,75,-75,105,-105,150,-150]) {
      const s=heldStroke(id,{turned,width}),before=JSON.stringify([s.calibration.right,s.calibration.hold]);
      assert.equal(adjust(id,s),null,id+" drawn "+turned+" off");
      assert.equal(JSON.stringify([s.calibration.right,s.calibration.hold]),before);
    }
    for(const bank of [37,39,42,45,49,55,58,-37,-39,-45,-49,-58]) {
      const s=heldStroke(id,{bank,width});
      if(s.result?.matched && s.result.id===id)continue;
      assert.equal(adjust(id,s)?.id,id,"turned "+bank+" in "+id);
      assert.equal(s.calibration.calibrated,false,"never saved");
      everySpell({bank,calibration:s.calibration},"after "+id);
      // Had the player only been sloppy, the clean direction must still be read.
      everySpell({calibration:s.calibration},"sloppy "+id+" "+bank);
    }
  }
  const s=heldStroke("stupefy",{bank:50});
  s.calibration.passed=s.pen.start;
  assert.equal(adjust("stupefy",s),null,"a passed straight lesson closes the matter");
});
test("a second look by gravity never turns a stroke to the left into a spell",()=>{
  for(const width of [22,30,40])for(const side of [-16,-12,-9,0,9,12,16])for(const forward of [-8,0,8,12]) {
    if(Math.hypot(side,forward)>18)continue; // From 19 degrees on gravity decides from the start.
    const s=heldStroke("stupefy",{turned:180,side,forward,width});
    if(s.pen.trackHorizon)continue; // A clean swing around gravity: same rule as before.
    assert(!s.result?.matched,JSON.stringify({width,side,forward,as:s.result?.id}));
  }
});
test("where gravity already told the direction, the lesson learns nothing from a miss",()=>{
  for(const bank of [0,45,90]) {
    const s=heldStroke("stupefy",{bank,forward:25,turned:45});
    assert.equal(s.calibration.adjust(s.pen,s.points,heading(s.points),OPTS,()=>true),null);
    assert.equal(s.calibration.hold,null);
  }
});
test("the top key learns the hold from gravity, and never guesses near upright",()=>{
  for(const bank of TWISTS) {
    const s=heldStroke("stupefy",{bank,forward:25});
    const pose={...s.pen.samples[0]};
    s.calibration.center(pose);
    assert.equal(s.calibration.calibrated,false);
    const t=s.calibration.tilt(pose);
    assert(Math.hypot(t.x,t.y)<.01,"the light is centred");
    for(const forward of [25,10,0])everySpell({bank,forward,calibration:s.calibration},"after the top key");
  }
  const c=new WandCalibration(),right=c.right;
  c.center({roll:-5,pitch:-90});
  assert.equal(c.hold,null);
  assert(right.every((v,i)=>Math.abs(v-c.right[i])<.02));
  // Taught in the settings: the direction stays, only the centre moves.
  c.setCenter({roll:0,pitch:-90});c.recordRight({roll:0,pitch:-120});
  c.center({roll:0,pitch:-65});
  assert(c.calibrated && c.right[2]<-.8);
});
test("a wand tipped to the side passes its lessons at once, without a wrong grip being kept",()=>{
  for(const side of [-35,-28,-22,22,28,35])for(const width of [22,30,40]) {
    for(const id of ["stupefy","protego","terra"]) {
      const s=heldStroke(id,{side,width,asked:id});
      assert.equal(s.result?.matched && s.result.id,id,JSON.stringify({side,width,id}));
      s.calibration.settle(s.pen,true,s.result);
      assert.equal(s.calibration.hold,null);
      // Left for right, up for down: never, however the wand is tipped.
      const wrong=heldStroke(id,{side,width,asked:id,turned:180});
      assert.notEqual(wrong.result?.matched && wrong.result.id,id,JSON.stringify({side,width,wrong:id}));
    }
    // The Z of the third lesson settles it, also in a duel where nothing is asked.
    const z=heldStroke("expelliarmus",{side,width});
    assert.equal(z.result?.id,"expelliarmus");
    z.calibration.settle(z.pen,true,z.result);
    for(const next of [side,side/2,0,-side])everySpell({side:next,calibration:z.calibration},"tipped, after a Z");
    everySpell({forward:35,calibration:z.calibration},"to the screen, after a Z");
  }
  for(const bank of TWISTS)for(const id of ["stupefy","protego","terra"]) {
    const wrong=heldStroke(id,{bank,forward:25,asked:id,turned:180});
    assert.notEqual(wrong.result?.matched && wrong.result.id,id,"gravity told the direction: "+bank);
  }
});
test("play never forgets a proven hold, two misses in a row do",()=>{
  const z=heldStroke("expelliarmus",{side:-27}),c=z.calibration;
  c.settle(z.pen,true,z.result);
  let time=z.time;
  for(const pose of [{side:34},{side:-34},{forward:38},{forward:-34}]) {
    const s=heldStroke("stupefy",{...pose,calibration:c,idle:40,from:time});time=s.time;
    assert(c.hold,"still known at "+JSON.stringify(pose));
    assert.equal(s.result?.id,"stupefy");
  }
  // Someone else takes the pad over, turned by a quarter, without putting it down.
  const theirs={bank:90,forward:25,calibration:c};
  for(let i=0;i<2;i++) {
    const s=heldStroke("stupefy",{...theirs,from:time});time=s.time;
    c.settle(s.pen,false,s.result);
  }
  assert.equal(c.hold,null);
  assert.equal(heldStroke("stupefy",{...theirs,from:time}).result?.id,"stupefy");
  // Or their first Z tells at once.
  const again=heldStroke("expelliarmus",{side:0,calibration:new WandCalibration()});
  again.calibration.settle(again.pen,true,again.result);
  const zed=heldStroke("expelliarmus",{...theirs,calibration:again.calibration});
  assert.equal(zed.result?.id,"expelliarmus");
  again.calibration.settle(zed.pen,true,zed.result);
  everySpell({bank:90,forward:25,calibration:again.calibration},"taken over");
});
test("putting the pad down forgets the hold",()=>{
  const s=heldStroke("expelliarmus",{bank:90,forward:25});
  s.calibration.settle(s.pen,true,s.result);
  assert(s.calibration.hold);
  for(let i=1;i<30;i++)s.calibration.follow({roll:0,pitch:0,at:s.time+i*40,sensorAt:s.time+i*40});
  assert.equal(s.calibration.hold,null);
  everySpell({calibration:s.calibration},"picked up by someone else");
});
test("the light stays on screen and keeps its directions without centring",()=>{
  const at=(side,back,t)=>{
    const r=Math.PI/180,x=-Math.sin(back*r)*Math.cos(side*r),z=Math.sin(side*r),y=Math.cos(side*r)*Math.cos(back*r);
    return {roll:Math.asin(-x)/r,pitch:Math.atan2(-y,z)/r,at:t,sensorAt:t};
  };
  const c=new WandCalibration();
  let t=0;
  const go=(side,back,n=1)=>{let s;for(let i=0;i<n;i++){s=at(side,back,t+=40);c.follow(s);}return c.tilt(s);};
  const start=go(0,-10,5);
  for(let i=0;i<=40;i++)go(i,-10);
  assert(go(40,-10).x<=33,"the edge follows the wand");
  assert(go(30,-10).x<28,"and lets go at once on the way back");
  // Wide circles must not twist left and right.
  for(let i=0;i<720;i++)go(38*Math.sin(i/18),-10+34*Math.cos(i/18));
  const a=go(0,-10),b=go(8,-10),d=go(8,0);
  assert(b.x-a.x>6 && Math.abs(b.y-a.y)<2.5,JSON.stringify([start,a,b]));
  assert(d.y-b.y<-7 && Math.abs(d.x-b.x)<2.5,JSON.stringify([b,d]));
  assert.equal(c.calibrated,false);
});
