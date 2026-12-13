'use strict';
const assert = require('node:assert/strict');
const D = require('../site/dist/drive-tuning.js');
const near = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
const wrap = a => (a+540)%360-180;
const packet = (roll,pitch,at,valid=true) => ({roll,pitch,at,valid});
const anchor = {roll:12,pitch:173};
// Deliberately skewed and asymmetric. "Up" crosses the +/-180° representation boundary.
const axes = {left:{roll:-26,pitch:-11},right:{roll:34,pitch:14},up:{roll:-13,pitch:25},down:{roll:9,pitch:-18}};
function pose(dir,f=1,at=1000) {
  const v=axes[dir]||{roll:0,pitch:0};
  return packet(anchor.roll+v.roll*f,wrap(anchor.pitch+v.pitch*f),at);
}
function fixture(dual=true) {
  const wizard=D.begin(dual);let at=0;
  function feed({roll,pitch},jitter=false,count=20) {
    for(let i=0;i<count;i++){
      at+=40;
      const dr=jitter?(.22*Math.sin(i*2.2)):0,dp=jitter?.27*Math.cos(i*1.84):0;
      wizard.add(packet(roll+dr,dual?wrap(pitch+dp):undefined,at));
    }
    return at;
  }
  return {wizard,feed,time:()=>at};
}
function project(p,d,s,now=1000) {return D.map(p,d,s,now);}
{
  assert.deepEqual(D.settings({steer:4,throttle:.1,deadzone:20}),{steer:1.6,throttle:.6,deadzone:8});
  assert.deepEqual(D.settings({steer:NaN,deadzone:Infinity}),D.defaults);
  const p=D.baseline(true),at=500;
  for(const [roll,pitch,s,g] of [[62,-90,-1,0],[62,90,1,0],[68,0,0,1],[68,180,0,-1]]){
    const grip=D.horizontalPose(roll,pitch);
    const motion=project(p,packet(grip.roll,grip.pitch,at),{},at);
    near(motion.steer,s);near(motion.throttle,g);
  }
  // Firmware holds its previous azimuth inside this cone. Even stale +/−180°
  // or ±90° headings must leave an upright wheel neutral.
  for(const r of [87.43,88.7,89.99,90]) for(const azimuth of [-180,-90,-22,0,48,90,180]){
    const grip=D.horizontalPose(r,azimuth);
    near(grip.roll,0);near(grip.pitch,0);
  }
  assert.equal(D.horizontalPose(0,0),null);assert.equal(D.horizontalPose(91,0),null);
  near(project(D.baseline(false),packet(28,undefined,at),{},at).steer,1);
  near(project(p,packet(.5,-2.5,at),{},at).throttle,0);
  near(project(p,packet(28,0,at),{steer:.60},at).steer,.6);
  near(project(p,packet(55,0,at),{steer:.60},at).steer,1);
  assert.equal(project(p,packet(20,-22,at),{},at+251).valid,false);
  assert.equal(project(p,packet(10,-10,at),{},at-1).valid,false);
  assert.equal(project(p,packet(20,-22,at,false),{},at).valid,false);
  assert.equal(project(p,packet(NaN,-22,at),{},at).valid,false);
  assert.equal(project(p,packet(0,undefined,at),{},at).valid,false);
}
// A new wheel can settle at a slight tilt. Accept hand tremor in a short
// automatic window, while deliberate calibration still requires a quiet pose.
{
  const window=D.restingGrip();
  const jitters=[[1,13],[-1,15],[-2,16],[-3,14],[-1,13],[-.3,13],[-3,15],[-4,16],[-2,14],[-1,15],[-1,14]];
  jitters.forEach(([r,p],i)=>window.add(packet(r,p,i*44)));
  assert.equal(window.read(440),null);
  const auto=window.read(440,true);
  assert.ok(auto && Math.abs(auto.pitch-14)<1.1 && Math.abs(auto.roll+1)<1.1);
  assert.equal(window.read(730,true),null,'a stale window must not set the wheel zero');
  const turning=D.restingGrip();
  for(let i=0;i<12;i++)turning.add(packet(i*.6,14,i*42));
  assert.equal(turning.read(462,true),null,'a slow turn is not the first resting grip');
  turning.add(packet(0,14,980));
  assert.equal(turning.read(980,true),null,'never bridge an interrupted BLE stream');
}
const run=fixture();
for(const dir of ['center','left','right','up','down']) {
  const at=run.feed(pose(dir));
  const view=run.wizard.status(at);assert.equal(view.pose,dir);assert.equal(view.ready,true);
  const captured=run.wizard.capture(at);assert.equal(captured.ok,true);
  if(dir!=='down'){
    assert.equal(run.wizard.capture(at).ok,false);
  } else {
    const p=captured.profile;
    assert.ok(p&&p.dual);assert.equal(captured.done,true);
    const summary=D.summary(p);near(summary.center.roll,anchor.roll);near(summary.center.pitch,anchor.pitch);
    near(summary.range.left,Math.hypot(26,11));
    for(const [k,sign] of [['left',-1],['right',1],['up',1],['down',-1]]){
      const m=project(p,pose(k));const h=k==='left'||k==='right';
      near(h?m.steer:m.throttle,sign);near(h?m.throttle:m.steer,0);
    }
    // Correct a mixed gesture in all four quadrants, keeping lateral input independent of fore/aft.
    for(const h of ['left','right'])for(const v of ['up','down']){
      const mixed=packet(anchor.roll+.61*axes[h].roll+.43*axes[v].roll,wrap(anchor.pitch+.61*axes[h].pitch+.43*axes[v].pitch),1000);
      const m=project(p,mixed),s1=project(p,pose(h,.61)),s2=project(p,pose(v,.43));
      near(m.steer,s1.steer);near(m.throttle,s2.throttle);
    }
    near(project(p,pose('left',.06)).steer,0);
    const restored=D.profile(JSON.stringify(p));assert.deepEqual(D.summary(restored),summary);
    assert.equal(D.profile(p),p);
    const shifted=D.recenter(p,-15,-178);assert.notEqual(shifted,p);
    assert.deepEqual(D.summary(shifted).range,summary.range);
    near(project(shifted,packet(-15,-178,1000)).steer,0);near(project(shifted,packet(-15,-178,1000)).throttle,0);
    near(project(shifted,packet(-15+axes.up.roll,wrap(-178+axes.up.pitch),1000)).throttle,1);
    assert.equal(D.recenter(p,0,NaN),null);
  }
}
{
  // All five raw 1.5 packets, including roll's maximum at rest and pitch's
  // hemisphere change as the top USB-C edge comes back towards the player.
  const a=fixture(); const coords=[[90,138],[63,-90],[59,90],[66,0],[71,-180]];let result;
  for(const [roll,pitch] of coords){a.feed(D.horizontalPose(roll,pitch));result=a.wizard.capture(a.time());assert.ok(result.ok);}
  near(project(result.profile,packet(-27,0,1000)).steer,-1);
  near(project(result.profile,packet(31,0,1000)).steer,1);
  near(project(result.profile,packet(0,24,1000)).throttle,1);
  near(project(result.profile,packet(0,-19,1000)).throttle,-1);
}
{
  // The neutral window straddles +180/-180 while stationary.
  const a=fixture();a.feed({roll:0,pitch:180},true);
  assert.equal(a.wizard.capture(a.time()).ok,true);
  for(const v of [[-22,180],[23,-180],[0,-160],[0,162]]){
    a.feed({roll:v[0],pitch:v[1]});const result=a.wizard.capture(a.time());assert.equal(result.ok,true);
    if(result.done){assert.ok(Math.abs(result.profile.center.pitch)>179);near(project(result.profile,packet(0,-160,1000)).throttle,1,.01);}
  }
}
{
  const s=fixture(false);s.feed({roll:18});s.wizard.capture(s.time());
  s.feed({roll:40});assert.equal(s.wizard.capture(s.time()).next,'right');
  s.feed({roll:2});const res=s.wizard.capture(s.time());
  assert.equal(res.done,true);assert.equal(s.wizard.status(s.time()).total,3);
  const p=D.profile(JSON.stringify(res.profile)),summary=D.summary(p);
  assert.equal(summary.range.up,null);assert.equal(summary.range.down,null);
  near(project(p,packet(2,undefined,1000)).steer,1);near(project(p,packet(2,89,1000)).throttle,0);
  assert.ok(D.recenter(p,11));assert.equal(D.recenter(p,100),null);
}
{
  const s=fixture();
  s.feed(pose('center'));assert.equal(s.wizard.status(s.time()+500).code,'stale');
  s.wizard.add(packet(1,1,s.time()+520,false));assert.equal(s.wizard.status(s.time()+520).code,'invalid');
  s.wizard.add(packet(0,0,s.time()+560));assert.equal(s.wizard.status(s.time()+560).code,'hold');
  for(let i=0;i<80;i++)assert.equal(s.wizard.add(packet(0,0,s.time()+560)),false);
  assert.equal(s.wizard.status(s.time()+560).ready,false);
  const moving=D.begin(true);for(let i=0;i<19;i++)moving.add(packet(i*.37,0,i*40));
  assert.equal(moving.status(720).code,'moving');
}
{
  const q=fixture();q.feed({roll:0,pitch:0});q.wizard.capture(q.time());
  q.feed({roll:-5,pitch:0});assert.equal(q.wizard.capture(q.time()).code,'range');
  q.feed({roll:-24,pitch:0});assert.ok(q.wizard.capture(q.time()).ok);
  q.feed({roll:-20,pitch:-4});assert.equal(q.wizard.capture(q.time()).code,'opposite');
  q.feed({roll:24,pitch:0});assert.ok(q.wizard.capture(q.time()).ok);
  q.feed({roll:-25,pitch:-3});assert.equal(q.wizard.capture(q.time()).code,'parallel');
  q.feed({roll:0,pitch:-24});assert.ok(q.wizard.capture(q.time()).ok);
  q.feed({roll:0,pitch:-25});assert.equal(q.wizard.capture(q.time()).code,'opposite');
}
{
  const p=D.baseline(true),bad=JSON.parse(JSON.stringify(p));
  bad.axes.down={...bad.axes.up};assert.equal(D.profile(bad),null);
  assert.equal(D.profile('garbled'),null);assert.equal(D.profile('{}'),null);
  assert.equal(D.profile({...p,dual:1}),null);assert.equal(D.profile({...p,noiseFloor:{steer:9,throttle:2}}),null);
  assert.equal(project(null,packet(20,20,1000)).valid,false);
}
{
  // A shallow but usable skew can amplify sensor jitter along one fitted axis.
  const a=fixture();
  for(let i=0;i<21;i++)a.wizard.add(packet(.11*Math.cos(i),1.1*Math.sin(i*2.2),40*i));
  assert.ok(a.wizard.capture(800).ok);
  let t=800,profile;
  for(const [r,p] of [[-26,0],[29,0],[20,12],[-22,-13]]){
    for(let i=0;i<20;i++)a.wizard.add(packet(r,p,t+=40));
    const result=a.wizard.capture(t);assert.ok(result.ok);profile=result.profile;
  }
  assert.ok(D.summary(profile).noiseFloor.throttle>2.4);
  const fallback=D.begin(true);
  for(let i=0;i<16;i++)fallback.add(packet(0,0,i*40));
  assert.equal(fallback.status(600).ready,true);
  fallback.add(packet(0,0,820));
  assert.equal(fallback.status(820).code,'hold');
}
if (process.env.BAY_GRIP_FIXTURE) {
  const {execFileSync}=require('node:child_process');
  function readFrame(row){
    const [incline,bank,pedal,ticks,...bytes]=row.split(',').map(Number);
    const data=Buffer.from(bytes);
    assert.equal(data.length,7);assert.equal(data[0],5);assert.equal(data[6],1);
    const pose=D.horizontalPose(data.readInt16LE(1)/100,data.readInt16LE(3)/100);
    assert.ok(pose,`Missing pose at ${row}`);
    return {incline,bank,pedal,ticks,...pose};
  }
  function firmware(flag){
    return execFileSync(process.env.BAY_GRIP_FIXTURE,[flag],{encoding:'utf8'}).trim().split('\n').map(readFrame);
  }
  const rows=firmware('--wire'), groups=new Map();
  for(const frame of rows){
    const group=groups.get(frame.incline)||[];
    group.push(frame);groups.set(frame.incline,group);
  }
  let maxBankError=0,maxPedalError=0,maxFullPedalError=0;
  for(const samples of groups.values()){
    const find=(bank,pedal)=>samples.find(s=>s.bank===bank&&s.pedal===pedal&&s.ticks===1);
    const center=find(0,0), quick=D.baseline(true,center.roll,center.pitch);
    const w=fixture();let result;
    for(const s of [center,find(-24,0),find(24,0),find(0,20),find(0,-20)]){
      w.feed(s,true);
      result=w.wizard.capture(w.time());assert.ok(result.ok);
    }
    for(const s of samples){
      const packetNow=packet(s.roll,s.pitch,1000);
      const movement=project(quick,packetNow);
      maxBankError=Math.max(maxBankError,Math.abs(movement.steerDegrees-s.bank));
      maxPedalError=Math.max(maxPedalError,Math.abs(movement.throttleDegrees-s.pedal));
      if(Math.abs(s.pedal)===20)maxFullPedalError=Math.max(maxFullPedalError,Math.abs(movement.throttleDegrees-s.pedal));
      for(const profile of [quick,result.profile]){
        const m=project(profile,packetNow);
        if(s.ticks>1){
          const sensitive=project(profile,packetNow,{deadzone:2,steer:1.6,throttle:1.6});
          near(sensitive.steer,0);near(sensitive.throttle,0);continue;
        }
        if(s.bank===0)near(m.steer,0);
        if(s.pedal===0)near(m.throttle,0);
        if(Math.abs(s.bank)>=12)assert.equal(Math.sign(m.steer),Math.sign(s.bank));
        if(Math.abs(s.pedal)>=10)assert.equal(Math.sign(m.throttle),Math.sign(s.pedal));
        if(Math.abs(s.bank)>=24)assert.ok(Math.abs(m.steer)>.70);
        if(Math.abs(s.pedal)>=20)assert.ok(Math.abs(m.throttle)>.66);
      }
    }
  }
  // Two nearly upright poses can fall inside opposite sides of the same
  // 2.58-degree firmware cone. Their true change can be up to 5.16 degrees.
  assert(maxBankError<2.8 && maxPedalError<5.2 && maxFullPedalError<2.8);
  const moving=firmware('--moving');
  for(const f of moving){
    // Compare with the physical face orientation itself; removing the baseline
    // would mix the small upright cone with the transducer tracking error.
    assert(Math.abs(f.roll-f.bank)<2.8);
    assert(Math.abs(f.pitch-(90-f.incline+f.pedal))<2.8);
  }
  console.log(`Firmware 1.5 → JS: ${rows.length} upright BLE packets across ${groups.size} neutral inclines; maximum bank error ${maxBankError.toFixed(2)}°, 20° pedal error ${maxFullPedalError.toFixed(2)}°.`);
  console.log(`Continuous IMU trajectory: ${moving.length} frames at 50 Hz passed simultaneous steering and pedal checks.`);
}
console.log('Drive tuning passed: upright and single-axis calibration, mixed steering/pedals, asymmetric ranges, wrapped pitch, jitter/motion/freshness, input gain, recenter and profile validation.');
