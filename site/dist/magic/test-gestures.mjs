import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = { window: globalThis };
vm.runInThisContext(fs.readFileSync(new URL("./spells.js", import.meta.url), "utf8"));
vm.runInThisContext(fs.readFileSync(new URL("./gesture.js", import.meta.url), "utf8"));

const { GUIDES, recognize, WandCalibration } = globalThis.MagicGesture;

function jitter(pts, amp = 0.025, scaleX = 280, scaleY = 240, skewX = 0) {
  return pts.map((p, idx) => ({
    x: (p.x + Math.sin(idx * 2.1) * amp + (p.y - 0.5) * skewX) * scaleX + 160,
    y: (p.y + Math.cos(idx * 1.7) * amp) * scaleY + 110,
    t: idx * 25
  }));
}

function densify(pts, stepsPerSeg = 8) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// 1. Canonical + noisy variations of all 8 spells
for (const id of Object.keys(GUIDES)) {
  const dense = densify(GUIDES[id], 6);
  const resExact = recognize(jitter(dense, 0.0, 260, 240));
  assert.equal(resExact?.matched, true, `${id} exact should match`);
  assert.equal(resExact?.id, id, `${id} exact matched wrong: ${resExact?.id}`);

  const resNoisy = recognize(jitter(dense, 0.03, 240, 210, 0.08));
  assert.equal(resNoisy?.matched, true, `${id} noisy should match (got ${JSON.stringify(resNoisy)})`);
  assert.equal(resNoisy?.id, id, `${id} noisy matched wrong: ${resNoisy?.id} (score=${resNoisy?.score?.toFixed(3)})`);
}

// 2. Real human curved variations:
// - Lumos slightly curved up
const lumosHuman = Array.from({ length: 16 }, (_, i) => ({ x: 300 + Math.sin(i * 0.25) * 14, y: 420 - i * 16 }));
assert.equal(recognize(lumosHuman)?.id, "lumos");

// - Stupefy slightly tilted down-right
const stupefyHuman = Array.from({ length: 16 }, (_, i) => ({ x: 160 + i * 18, y: 260 + i * 2.2 }));
assert.equal(recognize(stupefyHuman)?.id, "stupefy");

// - Wingardium Leviosa curved check-flick
const leviosaHuman = densify([
  { x: 160, y: 250 }, { x: 215, y: 315 }, { x: 255, y: 330 }, { x: 310, y: 245 }, { x: 365, y: 150 }
], 4);
assert.equal(recognize(leviosaHuman)?.id, "leviosa");

// - Alohomora up then right
const alohoHuman = densify([
  { x: 200, y: 360 }, { x: 205, y: 240 }, { x: 212, y: 190 }, { x: 320, y: 195 }, { x: 380, y: 198 }
], 4);
assert.equal(recognize(alohoHuman)?.id, "alohomora");

// - Protego wide rounded arch
const protegoHuman = Array.from({ length: 20 }, (_, i) => {
  const t = i / 19;
  return { x: 160 + t * 240, y: 350 - Math.sin(t * Math.PI) * 160 };
});
assert.equal(recognize(protegoHuman)?.id, "protego");

// - Expelliarmus Z-bolt
const zHuman = densify([
  { x: 170, y: 160 }, { x: 350, y: 168 }, { x: 185, y: 330 }, { x: 365, y: 325 }
], 5);
assert.equal(recognize(zHuman)?.id, "expelliarmus");

// - Vera Verto closed triangle starting from top
const triHuman = densify([
  { x: 280, y: 150 }, { x: 180, y: 340 }, { x: 380, y: 340 }, { x: 284, y: 158 }
], 5);
assert.equal(recognize(triHuman)?.id, "verto");

// - Patronum counter-clockwise slightly oval circle
const circleCCW = Array.from({ length: 26 }, (_, i) => {
  const a = -Math.PI / 2 - (i / 25) * Math.PI * 1.95;
  return { x: 280 + Math.cos(a) * 110, y: 260 + Math.sin(a) * 95 };
});
assert.equal(recognize(circleCCW)?.id, "patronum");

// 3. WandCalibration 4-quadrant projection test
const cal = new WandCalibration();
cal.setCenter({ roll: 32, pitch: 10 });
assert.equal(cal.recordDirection("up", { roll: 54, pitch: 12 }).ok, true);
assert.equal(cal.recordDirection("down", { roll: 12, pitch: 8 }).ok, true);
assert.equal(cal.recordDirection("left", { roll: 30, pitch: -16 }).ok, true);
assert.equal(cal.recordDirection("right", { roll: 34, pitch: 36 }).ok, true);
cal.finish();

const upProj = cal.project({ roll: 52, pitch: 11 });
assert.ok(upProj.y < -0.7, `Expected up projection y < -0.7, got ${upProj.y}`);
const rightProj = cal.project({ roll: 33, pitch: 34 });
assert.ok(rightProj.x > 0.7, `Expected right projection x > 0.7, got ${rightProj.x}`);

console.log("ALL GESTURE & CALIBRATION TESTS PASSED (8/8 spells + human variants + 4-quadrant calibration)");
