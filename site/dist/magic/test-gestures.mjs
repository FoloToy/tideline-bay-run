import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

vm.runInThisContext(fs.readFileSync(new URL("./elements.js", import.meta.url), "utf8"));
vm.runInThisContext(fs.readFileSync(new URL("./spells.js", import.meta.url), "utf8"));
vm.runInThisContext(fs.readFileSync(new URL("./gesture.js", import.meta.url), "utf8"));

const { GUIDES, recognize, WandCalibration } = globalThis.MagicGesture;
const { SPELLS } = globalThis.MagicCatalog;
const RAD = Math.PI / 180;

assert.deepEqual(SPELLS.map(s => s.id).sort(), Object.keys(GUIDES).sort(), "every duel spell has a guide");

function densify(pts, steps = 8) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function jitter(pts, amp, sx, sy, skew = 0) {
  return pts.map((p, i) => ({
    x: (p.x + Math.sin(i * 2.1) * amp + (p.y - 0.5) * skew) * sx + 160,
    y: (p.y + Math.cos(i * 1.7) * amp) * sy + 110
  }));
}

// 1. Mouse / touch input in pixels
for (const id of Object.keys(GUIDES)) {
  const dense = densify(GUIDES[id], 6);
  assert.equal(recognize(jitter(dense, 0, 260, 240))?.id, id, `${id} exact`);
  const noisy = recognize(jitter(dense, 0.03, 240, 200, 0.1));
  assert.equal(noisy?.matched, true, `${id} noisy should match: ${JSON.stringify(noisy)}`);
  assert.equal(noisy.id, id, `${id} noisy matched ${noisy.id}`);
}

const sloppyRight = Array.from({ length: 16 }, (_, i) => ({ x: 160 + i * 18, y: 260 + i * 4 + Math.sin(i) * 5 }));
assert.equal(recognize(sloppyRight)?.id, "stupefy");
const curvedUp = Array.from({ length: 16 }, (_, i) => ({ x: 300 + Math.sin(i * 0.25) * 22, y: 420 - i * 14 }));
assert.equal(recognize(curvedUp)?.id, "protego");
const roughZ = densify([{ x: 170, y: 160 }, { x: 340, y: 175 }, { x: 200, y: 310 }, { x: 360, y: 330 }], 5);
assert.equal(recognize(roughZ)?.id, "expelliarmus");
const ovalCCW = Array.from({ length: 26 }, (_, i) => {
  const a = -Math.PI / 2 - (i / 25) * Math.PI * 1.9;
  return { x: 280 + Math.cos(a) * 120, y: 260 + Math.sin(a) * 85 };
});
assert.equal(recognize(ovalCCW)?.id, "patronum");

const leftSweep = Array.from({ length: 12 }, (_, i) => ({ x: 400 - i * 20, y: 240 }));
assert.notEqual(recognize(leftSweep)?.matched && recognize(leftSweep).id, "stupefy", "a left sweep is not Starbolt");
assert.equal(recognize([{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 2 }]), null, "tiny jitter is ignored");

// 2. Real wand chain: tip tilt -> firmware roll/pitch -> calibration -> recognizer.
// World axes: R right, U up, B back toward the player. The wand tip is device +Y.
function grip(screenSide) {
  // Device X is the key edge. Keys toward the player (screen left) or away (screen right).
  return screenSide === "left" ? [0, 0, 1] : [0, 0, -1];
}

function normalize(v) {
  const l = Math.hypot(...v);
  return v.map(c => c / l);
}

function crossV(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// right/back are tip tilt angles in degrees; lean is a constant forward lean.
function padSample(right, back, screenSide = "left", lean = 0) {
  const b = back - lean;
  const tip = normalize([Math.tan(right * RAD), 1, Math.tan(b * RAD)]);
  const keyHint = grip(screenSide);
  const dotKT = keyHint[0] * tip[0] + keyHint[1] * tip[1] + keyHint[2] * tip[2];
  const X = normalize(keyHint.map((c, i) => c - dotKT * tip[i]));
  const Z = crossV(X, tip);
  const u = [X[1], tip[1], Z[1]];
  const roll = Math.asin(-u[0]) / RAD;
  const pitch = Math.atan2(-u[1], u[2]) / RAD;
  return { roll: Math.round(roll * 100) / 100, pitch: Math.round(pitch * 100) / 100 };
}

function wandStroke(guide, cal, opts) {
  const { side, lean, size = 26, noise = 0 } = opts;
  return densify(guide, 7).map((p, i) => {
    const right = (p.x - 0.5) * size + Math.sin(i * 1.3) * noise;
    const back = -(p.y - 0.5) * size + Math.cos(i * 0.9) * noise;
    return cal.tilt(padSample(right, back, side, lean));
  });
}

for (const side of ["left", "right"]) {
  for (const lean of [0, 25]) {
    const cal = new WandCalibration();
    cal.setCenter(padSample(0, 0, side, lean));
    assert.equal(cal.recordRight(padSample(3, 0, side, lean)).ok, false, "a small wobble is not the calibration flick");
    assert.equal(cal.recordRight(padSample(16, 2, side, lean)).ok, true);

    const r = cal.tilt(padSample(12, 0, side, lean));
    assert.ok(r.x > 10 && Math.abs(r.y) < 3, `${side}/${lean}: tip right maps right ${JSON.stringify(r)}`);
    const up = cal.tilt(padSample(0, 12, side, lean));
    assert.ok(up.y < -10 && Math.abs(up.x) < 3, `${side}/${lean}: tip back maps up ${JSON.stringify(up)}`);

    for (const id of Object.keys(GUIDES)) {
      for (const [size, noise] of [[26, 0], [16, 1.2], [34, 2]]) {
        const pts = wandStroke(GUIDES[id], cal, { side, lean, size, noise });
        const res = recognize(pts, null, { minSize: 5, wand: true });
        assert.equal(res?.matched, true, `${side}/${lean}/${size}: ${id} should match ${JSON.stringify(res)}`);
        assert.equal(res.id, id, `${side}/${lean}/${size}: ${id} matched ${res.id}`);
      }
    }
  }
}

// The default guess works for the photographed grip even before the flick.
{
  const cal = new WandCalibration();
  assert.equal(cal.calibrated, false);
  assert.equal(cal.setCenter([padSample(0, 0, "left", 15), padSample(0.4, -0.3, "left", 15)]), true);
  assert.equal(cal.calibrated, true);
  const r = cal.tilt(padSample(12, 0, "left", 15));
  assert.ok(r.x > 10, `default right guess ${JSON.stringify(r)}`);
  assert.ok(cal.rightOffsetDegrees() < 5, `centring keeps the built-in right axis ${cal.rightOffsetDegrees()}`);
}

// Built-in grip with no calibration at all: upright, keys toward the player, tip leaning ~10° to the screen.
for (const lean of [5, 10, 18]) {
  const cal = new WandCalibration();
  const rest = cal.tilt(padSample(0, 0, "left", lean));
  const moved = (right, back) => {
    const t = cal.tilt(padSample(right, back, "left", lean));
    return { x: t.x - rest.x, y: t.y - rest.y };
  };
  const r = moved(12, 0);
  assert.ok(r.x > 10 && Math.abs(r.y) < 2, `uncalibrated ${lean}°: tip right maps right ${JSON.stringify(r)}`);
  const up = moved(0, 12);
  assert.ok(up.y < -10 && Math.abs(up.x) < 2, `uncalibrated ${lean}°: tip back maps up ${JSON.stringify(up)}`);
  for (const id of Object.keys(GUIDES)) {
    const res = recognize(wandStroke(GUIDES[id], cal, { side: "left", lean, size: 26, noise: 0.8 }), null, { minSize: 5, wand: true });
    assert.equal(res?.id, id, `uncalibrated ${lean}°: ${id} matched ${JSON.stringify(res)}`);
  }
}

const E = globalThis.MagicElements;
const counters = { metal: "wood", wood: "earth", earth: "water", water: "fire", fire: "metal" };
const feeds = { metal: "water", water: "wood", wood: "fire", fire: "earth", earth: "metal" };
const shown = { counter: 3, reflect: 3, pierce: 3, trade: 1, countered: 0, reflected: 0, pierced: 0, block: 0, blocked: 0 };
for (const a of Object.keys(counters)) {
  for (const b of Object.keys(counters)) {
    const initial = E.initial(["grove", "tide"]);
    if (a === b) {
      const locked = E.resolve(initial, [a, b]);
      assert.equal(locked.last, null, `${a} vs ${a} has no result until the clash settles`);
      assert.deepEqual(locked.clash.moves, [a, a]);
      assert.equal(E.relation(a, b), "clash");
      continue;
    }
    const damage = counters[a] === b ? 3 : counters[b] === a || a === E.SHIELD || b === E.SHIELD ? 0 : 1;
    assert.equal(E.strike(a, b), damage, `${a} vs ${b}`);
    assert.equal(shown[E.relation(a, b)], damage, `${a} vs ${b} shown as ${E.relation(a, b)}`);
    const previous = Object.keys(feeds).find(id => feeds[id] === a);
    assert.equal(E.resolve(initial, [a, b]).last.damage[0], damage);
    const chained = E.resolve({ ...initial, last: { moves: [previous, b] } }, [a, b]);
    assert.equal(chained.last.damage[0], damage ? damage + 1 : 0);
    assert.equal(chained.last.boosted[0], damage > 0);
  }
}
{
  const locked = E.resolve(E.initial(["grove", "tide"]), ["fire", "fire"]);
  const won = E.settleClash(locked, [5, 3]);
  assert.deepEqual(won.last.damage, [E.CLASH_DAMAGE, 0]);
  assert.deepEqual(won.hp, [E.HP, E.HP - E.CLASH_DAMAGE]);
  assert.equal(won.last.clash, true);
  assert.deepEqual(won.last.power, [5, 3]);
  assert.equal(won.clash, null);
  assert.deepEqual(E.settleClash(locked, [4, 4]).last.damage, [0, 0]);
  assert.deepEqual(E.settleClash(locked, [1, 9]).hp, [E.HP - E.CLASH_DAMAGE, E.HP]);
}
const tied = E.resolve({ ...E.initial(["grove", "tide"]), hp: [1, 1] }, ["metal", "water"]);
assert.equal(tied.winner, -1);
assert.equal(tied.status, "finished");
console.log("Five gestures passed with mouse, calibrated and uncalibrated upright wand. All 25 element pairs, halo clashes and generating chains passed.");
