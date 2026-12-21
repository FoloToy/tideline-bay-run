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
function packet(t,hz,keys=2,rate=-75){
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
  link.handlePacket(packet(520,50,2));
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
