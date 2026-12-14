const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MotionInput, FishingGame } = require('../site/dist/fishing/model.js');

function rod() {
  const m = new MotionInput();
  m.rodSpan = 54 * Math.PI / 180;
  m.rodCalibrated = true;
  let seq = 0, prev = 0;
  function tick(deg) {
    const a = deg * Math.PI / 180, t = 42 * seq++;
    const frame = { time:t, seq, valid:true, calibrated:true, buttons:0,
      accel:[Math.sin(a), 0, Math.cos(a)], gyro:[0, (deg - prev)/.042, 0] };
    assert(m.ingest(frame, t));
    prev = deg;
    return m.displayLift;
  }
  tick(0);
  return { m, tick };
}
test('a continuous slow lift counts once, then lowering rearms the rod', () => {
  const {m,tick} = rod();
  for (let i = 0; i <= 37; i++) tick(i);
  for (let i = 0; i < 23; i++) tick(37 + .35 * Math.sin(i));
  assert.equal(m.strikeSerial, 1);
  assert(m.displayLift > .81 && m.displayLift < .94);
  assert(Math.abs(m.lift - 37 / 54) < .015, 'line tension still uses the calibrated span');
  for (const deg of [27, 18, 14, 14, 21, 32]) tick(deg);
  assert.equal(m.strikeSerial, 2);
});
test('a brisk lift reaches the screen on the peak frame and follows a quick drop', () => {
  const {m,tick} = rod();
  for (const peak of [45,32]) {
    for (let i = 0; i < 10; i++) tick(.18);
    assert(m.displayLift < .012);
    tick(7); tick(18);
    assert(tick(peak) > (peak === 45 ? .90 : .72));
    assert(Math.abs(m.rawLift - peak / 54) < .001);
    assert(m.lift < m.rawLift);
    tick(12);
    assert(tick(0) < .025);
  }
  assert.equal(m.strikeSerial, 2);
  assert.equal(tick(68), 1);
  m.reset();
  assert.equal(m.displayLift, 0);
});

test('a resumed rod shows the new pose but does not strike across a radio gap', () => {
  const {m,tick} = rod();
  tick(3); tick(4);
  const update = (time, degrees) => {
    const a = degrees * Math.PI / 180;
    assert(m.ingest({time,seq:m.seq + 1,valid:true,calibrated:true,buttons:0,
      accel:[Math.sin(a),0,Math.cos(a)],gyro:[0,0,0]},time));
  };
  update(900,30);
  assert.equal(m.strikeSerial,0);
  assert(m.displayLift>.7);
  update(950,0); update(990,25);
  assert.equal(m.strikeSerial,1,'a fresh lift after a gap must still register');
  m.reset();
  assert.deepEqual(m.rawHistory,[]);
});
test('recalibrating after a strike does not carry a cooldown or an old lift across poses', () => {
  const {m,tick} = rod();
  tick(24);
  tick(0); m.captureRod(false);
  tick(50); m.captureRod(true);
  const base=m.strikeSerial;
  tick(0); tick(21);
  assert.equal(m.strikeSerial,base+1);
});

test('a high pose restored during a bite cannot hook until another lift', () => {
  const game=new FishingGame(()=>.27);
  game.cast(.33);
  for(let i=0;i<1000 && game.phase!=='bite';i++)game.step(.025,{lift:0});
  assert.equal(game.phase,'bite');
  const {m}=rod();
  m.ingest({time:720,seq:2,valid:true,calibrated:true,buttons:0,
    accel:[.7,0,Math.sqrt(1-.7**2)],gyro:[0,0,0]},720);
  assert(m.displayLift>.8);
  if(m.rebased)game.syncRod(m.rawLift);
  for(let i=0;i<25;i++)game.step(.025,{lift:m.lift,strikeLift:m.rawLift,strike:false});
  assert.equal(game.phase,'bite');
  for(let i=0;i<12;i++)game.step(.025,{lift:0,strikeLift:0,strike:false});
  game.step(.025,{lift:.6,strikeLift:.65,strike:true});
  assert.equal(game.phase,'fight');
});

test('two lifts still register on a slow shared BLE connection', () => {
  const {m}=rod();
  let t=0;
  for(const deg of [0,12,28,14,0,0,14,31,0,...Array(18).fill(0)]) {
    const a=deg*Math.PI/180;
    t+=120;
    m.ingest({time:t,seq:m.seq+1,valid:true,calibrated:true,buttons:0,
      accel:[Math.sin(a),0,Math.cos(a)],gyro:[0,0,0]},t);
  }
  assert.equal(m.strikeSerial,2);
  assert(m.rawHistory.length<=3);
});

function gripSession() {
  const {RodCalibration}=require('../site/dist/fishing/model.js');
  const rod=new MotionInput(), grip=new RodCalibration();
  let seq=0,now=0;
  function pose(up,count=1,options={}){
    let result;
    for(let i=0;i<count;i++){
      now+=options.ms||40;
      const valid=options.valid!==false;
      rod.ingest({time:now&65535,seq:++seq,valid,calibrated:valid,buttons:0,
        accel:up,gyro:options.gyro||[0,0,0]},now);
      result=grip.update(rod,now);
    }
    return result;
  }
  return {rod,grip,pose,confirm:()=>grip.confirm(rod,now)};
}

test('P1 learns a side grip only on two separate confirmations, with no idle deadline',()=>{
  const {rod,grip,pose,confirm}=gripSession();
  const level=[.99,.07,.11],raised=[.75,.66,0];
  pose(level,450);
  assert.equal(rod.pendingRodNeutral,null);
  assert.equal(grip.cue(rod),'confirm');
  assert.equal(confirm(),'level');
  assert.ok(rod.pendingRodNeutral);
  pose(raised,450);
  assert.equal(rod.rodCalibrated,false);
  assert.equal(confirm(),'done');
  assert.ok(rod.rodCalibrated);
  assert.ok(Math.abs(rod.rodSpan*180/Math.PI-38)<2);
  pose(level,6);assert.ok(rod.rawLift<.02);
  pose(raised,6);assert.ok(rod.rawLift>.98);
});

test('P1 shows how to correct a face-up, inverted, already raised, twisted or lowered grip',()=>{
  const {rod,grip,pose,confirm}=gripSession();
  for(const [v,cue] of [[[0,0,1],'edge'],[[-1,0,0],'edge'],[[.65,.76,0],'level']]){
    pose(v,15);assert.equal(grip.cue(rod),cue);confirm();assert.equal(rod.pendingRodNeutral,null);
  }
  pose([1,0,0],15);confirm();
  const start=rod.pendingRodNeutral;
  for(const v of [[1,0,0],[.85,-.53,0],[.7,.03,.71],[0,.62,.78]]){
    pose(v,15);confirm();assert.equal(rod.rodCalibrated,false);
    assert.equal(rod.pendingRodNeutral,start);
  }
  pose([.81,.58,.08],20);
  assert.equal(rod.rodCalibrated,false,'an early second tap cannot arm a future lift');
  assert.equal(confirm(),'done');
});

test('a brief button bump can settle, but a stale or interrupted tap cannot confirm later',()=>{
  const {rod,grip,pose,confirm}=gripSession();
  const level=[1,0,0],raised=[.7,.71,0];
  pose(level,6);
  pose(level,1,{gyro:[0,0,53]});confirm();
  assert.equal(grip.cue(rod),'record');
  pose(level,12);
  assert.ok(rod.pendingRodNeutral);
  pose(raised,1);confirm();
  pose(raised,1,{ms:500});
  pose(raised,20);assert.equal(rod.rodCalibrated,false);
  pose(raised,1,{valid:false});confirm();
  pose(raised,20);assert.equal(rod.rodCalibrated,false);
  assert.equal(confirm(),'done');
});

test('pressing P1 can wait for low-rate 06 data, without losing a confirmed level to a dropout',()=>{
  const {rod,grip,pose,confirm}=gripSession();
  const level=[.96,-.1,.21], raised=[.74,.64,.2];
  pose(level);confirm();
  for(let i=0;i<5;i++){
    pose(level,1,{valid:false,ms:65});pose(level,1,{ms:65});
  }
  assert.ok(grip.raised);
  pose(level,12,{valid:false,ms:90});
  assert.equal(rod.rodCalibrated,false);
  pose(raised,5,{ms:120});assert.equal(confirm(),'done');
});

test('P1 restores a matching side grip and rejects old face-up or backwards recordings',()=>{
  const {RodCalibration}=require('../site/dist/fishing/model.js');
  const old={rodCalibrated:true,neutral:[.988,.076,.137],rodTangent:[-.065,.995,-.08],rodSpan:.94};
  assert.equal(RodCalibration.reusable(old),true);
  for(const entry of [null,{}, {...old,rodSpan:Infinity}, {...old,rodTangent:[0,-1,0]},
    {...old,neutral:[0,0,1],rodTangent:[1,0,0]}, {...old,neutral:[1,0,0],rodTangent:[0,0,1]},
    {...old,rodSpan:2.15}, {...old,rodTangent:[1,1,1]}, {...old,rodCalibrated:false}]){
    assert.equal(RodCalibration.reusable(entry),false);
  }
  const {rod,pose,confirm}=gripSession();
  pose([.99,.07,.11],14);confirm();
  pose([.75,.66,0],14);confirm();
  assert.equal(RodCalibration.reusable(rod),true);
});
