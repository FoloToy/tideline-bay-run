// 听潮 · 深蓝之约 on the AI Passport gamepad: the 05 roll/pitch stream at ~25 Hz,
// rebuilt by fishing/pad-rig.js into the six-axis frames the rod and reel use.
//   node tests/fishing-pad.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const dir = path.join(__dirname, '../site/dist/fishing');
const {FrameSynth, upFromPose} = require(path.join(dir, 'pad-rig.js'));
const {MotionInput} = require(path.join(dir, 'model.js'));

const deg = 180 / Math.PI;
// Firmware drive_pose.h: roll = atan2(-up0, hypot(up1, up2)), pitch = atan2(-up1, up2), in centidegrees.
const pose = up => [Math.atan2(-up[0], Math.hypot(up[1], up[2])) * deg, Math.atan2(-up[1], up[2]) * deg].map(a => Math.round(a * 100) / 100);
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };

for (const [roll, pitch] of [[0, 0], [30, -20], [-60, 75], [10, 150]]) {
  const back = pose(upFromPose(roll, pitch));
  assert.ok(Math.abs(back[0] - roll) < .01 && Math.abs(back[1] - pitch) < .01, `pose round trip ${roll},${pitch} -> ${back}`);
}

// Bluetooth delivers notifications in bursts: two packets ~1 ms apart every 80 ms, plus jitter.
function arrivals(seconds) {
  const out = [];
  for (let t = 0; t < seconds * 1000; t += 80) {
    const jitter = (random() - .5) * 20;
    out.push(t + jitter, t + jitter + 1 + random() * 2);
  }
  return out;
}

function wristCone(turns, {seconds = 8, radius = 18, keys = () => 0} = {}) {
  const synth = new FrameSynth(), reel = new MotionInput();
  reel.reelGesture = 'cone'; reel.orbit.kind = 'cone';
  const axis = unit([.2, -.35, 1]), e1 = unit([1, 0, -axis[0] / axis[2]]);
  const e2 = [axis[1] * e1[2] - axis[2] * e1[1], axis[2] * e1[0] - axis[0] * e1[2], axis[0] * e1[1] - axis[1] * e1[0]];
  const rates = [], tilt = Math.tan(radius / deg);
  let last = -Infinity;
  for (const ms of arrivals(seconds)) {
    const sensorMs = Math.round(ms / 40) * 40, angle = 2 * Math.PI * turns * sensorMs / 1000;
    const up = unit(axis.map((a, i) => a + tilt * (Math.cos(angle) * e1[i] + Math.sin(angle) * e2[i]) + (random() - .5) * .004));
    const [r, p] = pose(up);
    const now = 1000 + Math.max(ms, last + .01); last = now - 1000;
    reel.ingest(synth.push(r, p, keys(ms), true, now), now);
    if (ms > 3000) rates.push(reel.rate);
  }
  return {reel, mean: rates.reduce((s, x) => s + x, 0) / rates.length, stalls: rates.filter(x => x < turns * .35).length / rates.length};
}

for (const turns of [.8, 1.5, 2.5]) {
  const {reel, mean, stalls} = wristCone(turns);
  assert.ok(reel.reelCalibrated, `reel learns the cone at ${turns} turns/s`);
  assert.ok(Math.abs(mean - turns) / turns < .2, `reel rate ${mean.toFixed(2)} vs ${turns} turns/s`);
  assert.ok(stalls < .1, `reel stalls ${(stalls * 100).toFixed(0)}% at ${turns} turns/s`);
  console.log(`cone ${turns} turns/s -> ${mean.toFixed(2)} (stalls ${(stalls * 100).toFixed(1)}%)`);
}

// Burst timing: every synthetic sensor step is positive and below MotionInput's 100 ms gate.
{
  const synth = new FrameSynth();
  let previous = null, steps = [];
  for (const ms of arrivals(4)) {
    const frame = synth.push(0, 0, 0, true, 1000 + ms);
    if (previous) steps.push((frame.time - previous.time + 65536) % 65536);
    previous = frame;
  }
  assert.ok(steps.every(s => s > 0 && s < 100), 'sensor steps stay within (0, 100) ms');
  const mean = steps.reduce((s, x) => s + x, 0) / steps.length;
  assert.ok(Math.abs(mean - 40) < 3, `mean sensor step ${mean.toFixed(1)} ms`);
}

// Rod: no setup. The first rest is the zero; the front raised 24 degrees is half a lift.
{
  const synth = new FrameSynth(), rod = new MotionInput();
  let now = 1000;
  const hold = (pitch, ms, keys = 0) => { for (let t = 0; t < ms; t += 40) { now += 40; rod.ingest(synth.push(0, pitch, keys, true, now), now); } };
  hold(0, 40);
  assert.ok(rod.rodCalibrated, 'playable from the first frame');
  hold(0, 600);
  hold(-24, 600);
  assert.ok(Math.abs(rod.lift - .5) < .03, `half lift ${rod.lift.toFixed(3)}`);
  hold(0, 600);
  assert.ok(rod.lift < .03, `rod back down ${rod.lift.toFixed(3)}`);
  hold(0, 80, 1);
  assert.equal(rod.buttons, 4, 'top key is the cast button');
  const tap = ms => { hold(0, ms, 2); assert.equal(rod.buttons, 0, 'nothing happens while the middle key is down'); hold(0, 40, 0); return rod.buttons; };
  assert.equal(tap(160), 1, 'a tap of the middle key centres the rod as it comes up');
  hold(0, 40, 0);
  assert.equal(rod.buttons, 0, 'once');
  assert.equal(tap(1000), 0, 'a long one belongs to the arcade menu');
  hold(0, 80, 4);
  assert.equal(rod.buttons, 0, 'bottom key stays with the firmware (hold to exit)');
  now += 40; rod.ingest(synth.push(0, 0, 1, false, now), now);
  assert.equal(rod.ready, false, 'invalid pose sample is not ready');
}
console.log('fishing pad ok');

// A single rod must be playable without holding a reel key or borrowing P2.
{
  const {FishingGame}=require(path.join(dir,"model.js"));
  const g=new FishingGame(()=>.27);
  assert.equal(g.autoReel(),0);
  g.cast(.33);
  for(let n=0;n<1000 && g.phase!=="bite";n++)g.step(.025,{lift:0,reelRate:g.autoReel()});
  assert.equal(g.phase,"bite");
  assert.equal(g.autoReel(),0);
  g.step(.025,{lift:.6,strike:true});
  assert.equal(g.phase,"fight");
  assert.ok(g.autoReel()>0);
  for(let n=0;n<4000 && g.phase==="fight";n++)g.step(.025,{lift:.55,reelRate:g.autoReel()});
  assert.equal(g.phase,"caught",g.reason);
  assert.equal(g.autoReel(),0);
  Object.assign(g,{phase:"fight",tension:.96});
  assert.equal(g.autoReel(),0);
  Object.assign(g,{phase:"retrieving",phaseTime:.7});
  assert.ok(g.autoReel()>0);
  g.paused=true;
  assert.equal(g.autoReel(),0);
}
