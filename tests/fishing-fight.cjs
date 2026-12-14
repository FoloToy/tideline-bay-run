// 听潮 · 深蓝之约: synthesized spinning-reel drag audio, 5 fish fighting archetypes,
// live drag gears, counter-lean, pump-and-wind, and reef-dive protection.
//   node tests/fishing-fight.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '../site/dist/fishing');
const { FishingGame, FISH, DRAG_GEARS, MotionInput } = require(path.join(dir, 'model.js'));

function seeded(seed = 42) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

function hookFish(id, seed = 42) {
  const g = new FishingGame(seeded(seed));
  g.nextFishId = id;
  g.cast(0.5);
  for (let i = 0; i < 1500 && g.phase !== 'bite'; i++) g.step(0.025, { lift: 0, reelRate: 0 });
  assert.equal(g.phase, 'bite', `${id} reaches bite`);
  g.step(0.025, { lift: 0.7, strike: true });
  assert.equal(g.phase, 'fight', `${id} hooks into fight`);
  return g;
}

test('every species has a valid archetype and 1-5 difficulty rating across all 5 styles', () => {
  const seen = new Set();
  for (const f of FISH) {
    assert.ok(['light', 'acrobat', 'reef', 'bottom', 'runner'].includes(f.archetype), `${f.id} archetype`);
    assert.ok(Number.isInteger(f.difficulty) && f.difficulty >= 1 && f.difficulty <= 5, `${f.id} difficulty`);
    assert.ok(f.archetypeLabel, `${f.id} archetypeLabel`);
    seen.add(f.archetype);
  }
  assert.equal(seen.size, 5, 'all 5 archetypes are populated');
});

test('live drag gears clamp cleanly and synchronize with dragN', () => {
  const g = new FishingGame(seeded(1));
  assert.equal(g.dragGear, 2);
  assert.equal(g.dragN, DRAG_GEARS[2].n);
  g.adjustDrag(-1);
  assert.equal(g.dragGear, 1);
  assert.equal(g.dragN, DRAG_GEARS[1].n);
  g.setDragGear(99);
  assert.equal(g.dragGear, 4);
  assert.equal(g.dragN, DRAG_GEARS[4].n);
  g.setDragN(14);
  assert.equal(g.dragGear, 0);
});

test('reef divers snag and snap if rod stays low, and land safely when lifted high', () => {
  const gBad = hookFish('epinephelus_lanceolatus', 42);
  let maxReefBad = 0;
  for (let i = 0; i < 1200 && gBad.phase === 'fight'; i++) {
    gBad.step(0.025, { lift: 0.08, reelRate: 0.8 });
    maxReefBad = Math.max(maxReefBad, gBad.reefDepth);
  }
  assert.equal(gBad.phase, 'lost', 'ignoring reef dive loses the fish');
  assert.match(gBad.reason, /礁/);
  assert.ok(maxReefBad >= 0.99);

  const gGood = hookFish('epinephelus_lanceolatus', 42);
  let maxReefGood = 0;
  for (let i = 0; i < 2000 && gGood.phase === 'fight'; i++) {
    const lift = gGood.fightCue === 'reef' ? 0.9 : 0.6;
    const rate = gGood.tension > 0.84 ? 0 : gGood.autoReel();
    gGood.step(0.025, { lift, reelRate: rate });
    maxReefGood = Math.max(maxReefGood, gGood.reefDepth);
  }
  assert.equal(gGood.phase, 'caught', gGood.reason);
  assert.ok(maxReefGood < 0.35, `lifting locks the fish out of reef (${maxReefGood})`);
});

test('bottom huggers respond to pump-and-wind and runners respond to counter-lean', () => {
  const ray = hookFish('raja_clavata', 42);
  assert.equal(ray.fish.archetype, 'bottom');
  for (let i = 0; i < 600 && ray.phase === 'fight'; i++) {
    const lift = i % 50 < 18 ? 0.18 : 0.84;
    ray.step(0.025, { lift, reelRate: ray.autoReel() });
  }
  assert.ok(ray.pumpSerial >= 1, 'pumping triggers pumpSerial');

  const tuna = hookFish('thunnus_albacares', 42);
  assert.equal(tuna.fish.archetype, 'runner');
  let maxOut = 0, maxT = 0, maxCounter = 0;
  for (let i = 0; i < 2400 && tuna.phase === 'fight'; i++) {
    const lean = tuna.fishLane < -0.28 ? 0.85 : tuna.fishLane > 0.28 ? -0.85 : 0;
    const rate = tuna.tension > 0.84 ? 0 : tuna.autoReel();
    tuna.step(0.025, { lift: 0.55, lean, reelRate: rate });
    maxOut = Math.max(maxOut, tuna.lineOutRate);
    maxT = Math.max(maxT, tuna.tension);
    maxCounter = Math.max(maxCounter, tuna.counterAlign);
  }
  assert.equal(tuna.phase, 'caught', tuna.reason);
  assert.ok(maxOut > 3, `tuna produces screaming drag payout (${maxOut.toFixed(1)} m/s)`);
  assert.ok(maxT >= 0.7, `tuna drives meaningful tension (${Math.round(maxT * 100)}%)`);
  assert.ok(maxCounter > 0.7, `counter-lean aligns against lateral run (${maxCounter.toFixed(2)})`);
});

test('light species land briskly without an artificial 4.5s wait', () => {
  const sardine = hookFish('sardina_pilchardus', 42);
  let fightTime = 0;
  for (let i = 0; i < 600 && sardine.phase === 'fight'; i++) {
    fightTime += 0.025;
    sardine.step(0.025, { lift: 0.5, reelRate: 2.2 });
  }
  assert.equal(sardine.phase, 'caught');
  assert.ok(fightTime < 4.5, `light fish lands quickly (${fightTime.toFixed(2)}s)`);
});

test('MotionInput senses lateral lean on a calibrated side grip without disturbing lift', () => {
  const m = new MotionInput();
  m.setRodPose(false, [1, 0, 0]);
  m.setRodPose(true, [Math.SQRT1_2, Math.SQRT1_2, 0]);
  let t = 0, seq = 0;
  for (let i = 0; i < 12; i++) {
    t += 40; seq++;
    const a = 32 * Math.PI / 180;
    m.ingest({ time: t, seq, valid: true, calibrated: true, buttons: 0, accel: [Math.cos(a), 0, Math.sin(a)], gyro: [0, 0, 0] }, t);
  }
  assert.ok(m.lean > 0.6, `positive roll produces right lean (${m.lean.toFixed(2)})`);
  assert.ok(m.lift < 0.08, `pure side lean keeps lift near zero (${m.lift.toFixed(2)})`);
});

test('FishingAudio synthesizes spinning-reel drag on official domains without requesting drag.mp3', async () => {
  const fetched = [];
  let scheduledClicks = 0;
  function param(v = 0) {
    return {
      value: v,
      setValueAtTime(x) { this.value = x; },
      linearRampToValueAtTime(x) { this.value = x; },
      exponentialRampToValueAtTime(x) { this.value = x; },
      setTargetAtTime(x) { this.value = x; }
    };
  }
  class FakeAudioContext {
    constructor() { this.sampleRate = 44100; this.currentTime = 1; this.state = 'running'; this.destination = {}; }
    async resume() { this.state = 'running'; }
    createGain() { return { gain: param(1), connect() {}, disconnect() {} }; }
    createDynamicsCompressor() { return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {}, disconnect() {} }; }
    createWaveShaper() { return { curve: null, oversample: '', connect() {}, disconnect() {} }; }
    createBiquadFilter() { return { type: '', frequency: param(), Q: param(), gain: param(), connect() {}, disconnect() {} }; }
    createStereoPanner() { return { pan: param(), connect() {}, disconnect() {} }; }
    createOscillator() { return { type: '', frequency: param(), connect() {}, disconnect() {}, start() {}, stop() {} }; }
    createBuffer(ch, len, sr) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => data[i] };
    }
    createBufferSource() {
      const node = {
        buffer: null, loop: false, playbackRate: param(1),
        connect() {}, disconnect() {},
        start() { if (node.buffer && node.buffer.length < 2000) scheduledClicks++; },
        stop() {}
      };
      return node;
    }
    async decodeAudioData() { return this.createBuffer(1, 44100, 44100); }
  }
  const ctx = vm.createContext({
    window: {},
    document: { hidden: false },
    location: { hostname: 'ai-passport.folotoy.cn' },
    AudioContext: FakeAudioContext,
    Float32Array, Math, Promise, Error, Object, Array, Number,
    fetch: async url => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(dir, 'audio.js'), 'utf8'), ctx);
  const mixer = new ctx.FishingAudio();
  assert.equal(await mixer.start(), true);
  assert.ok(!fetched.some(u => u.includes('drag.mp3')), 'never fetches NC drag.mp3 on official host');
  assert.equal(mixer.dragOmitted, false, 'synthesized drag is always available');
  assert.equal(mixer.previewDrag(), true, 'previewDrag works on ai-passport.folotoy.cn');

  // Verify active drag schedules metallic clicks and keeps waves audible
  scheduledClicks = 0;
  mixer.stopDragPreview();
  mixer.update({ phase: 'fight', paused: false, dragActive: true, lineOutRate: 4.0, tension: 0.86, surge: 0.9, reelRate: 0, lift: 0.5, clock: 5, jump: 0, jumpSerial: 0, popSerial: 0, dragGear: 2, fightCue: 'reef', pumpSerial: 1 }, 0.025);
  assert.ok(scheduledClicks >= 4, `fast drag schedules multiple lookahead clicks (${scheduledClicks})`);
  assert.ok(mixer.waterBed.gain.value > 0.3, `ocean bed stays alive during drag (${mixer.waterBed.gain.value})`);
  assert.ok(mixer.singGain.gain.value > 0.01, `high tension activates line sing (${mixer.singGain.gain.value})`);
  assert.ok(mixer.events.some(e => e.name === 'reef-alert'), 'reef cue emits reef-alert');
  assert.ok(mixer.events.some(e => e.name === 'pump-win'), 'pump emits pump-win');

  // Verify drag gear click
  mixer.update({ phase: 'fight', paused: false, dragActive: false, lineOutRate: 0, tension: 0.4, surge: 0, reelRate: 0, lift: 0.5, clock: 5.1, jump: 0, jumpSerial: 0, popSerial: 0, dragGear: 1, fightCue: 'reel', pumpSerial: 1 }, 0.025);
  assert.ok(mixer.events.some(e => e.name === 'drag-gear'), 'gear switch emits drag-gear click');
});
