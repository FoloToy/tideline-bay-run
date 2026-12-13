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
