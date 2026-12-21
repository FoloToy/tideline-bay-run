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
