(function (root) {
  "use strict";

  const N = 32;
  const RAD = Math.PI / 180;

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pathLength(pts) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
    return total;
  }

  function resample(pts, n = N) {
    if (!pts || pts.length < 2) return [];
    const total = pathLength(pts);
    if (total < 1e-6) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
    const step = total / (n - 1);
    const out = [{ x: pts[0].x, y: pts[0].y }];
    let acc = 0;
    let prev = { x: pts[0].x, y: pts[0].y };
    let i = 1;
    while (i < pts.length && out.length < n) {
      const cur = pts[i];
      const d = dist(prev, cur);
      if (d > 0 && acc + d >= step) {
        const t = (step - acc) / d;
        const np = { x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) };
        out.push(np);
        prev = np;
        acc = 0;
      } else {
        acc += d;
        prev = cur;
        i++;
      }
    }
    const last = pts[pts.length - 1];
    while (out.length < n) out.push({ x: last.x, y: last.y });
    return out;
  }

  function bbox(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    return { minX, minY, maxX, maxY, w, h, diag: Math.hypot(w, h) };
  }

  function normalizeUniform(pts) {
    const b = bbox(pts);
    const s = Math.max(b.w, b.h, 1e-6);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    return pts.map(p => ({ x: (p.x - cx) / s, y: (p.y - cy) / s }));
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  // Guide polylines in a [0..1] box, y pointing down like the screen.
  // Each element has one trace that can be distinguished with tilt alone.
  const GUIDES = {
    stupefy: [
      { x: 0.12, y: 0.5 },
      { x: 0.88, y: 0.5 }
    ],
    protego: [
      { x: 0.5, y: 0.88 },
      { x: 0.5, y: 0.12 }
    ],
    terra: [
      { x: 0.5, y: 0.12 },
      { x: 0.5, y: 0.88 }
    ],
    expelliarmus: [
      { x: 0.16, y: 0.2 },
      { x: 0.84, y: 0.2 },
      { x: 0.16, y: 0.8 },
      { x: 0.84, y: 0.8 }
    ],
    patronum: Array.from({ length: 25 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
      return { x: 0.5 + Math.cos(a) * 0.38, y: 0.5 + Math.sin(a) * 0.38 };
    })
  };

  const TEMPLATES = (() => {
    const map = {};
    for (const [id, pts] of Object.entries(GUIDES)) {
      map[id] = [normalizeUniform(resample(pts, N))];
      if (id === "patronum") map[id].push(normalizeUniform(resample([...pts].reverse(), N)));
    }
    return map;
  })();

  function templateScore(id, norm) {
    let best = 0;
    for (const tmpl of TEMPLATES[id]) {
      let sum = 0;
      for (let i = 0; i < N; i++) sum += dist(norm[i], tmpl[i]);
      best = Math.max(best, clamp01(1 - sum / N / 0.42));
    }
    return best;
  }

  function angleScore(angle, target, tolerance) {
    let d = Math.abs(angle - target);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return clamp01(1 - d / tolerance);
  }

  // Splits a path into runs of roughly constant heading, merging small wobbles.
  function segments(pts) {
    const out = [];
    const total = pathLength(pts);
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const ang = Math.atan2(dy, dx);
      const last = out[out.length - 1];
      if (last && angleScore(ang, last.angle, Math.PI) > 0.72) {
        last.dx += dx;
        last.dy += dy;
        last.len += len;
        last.angle = Math.atan2(last.dy, last.dx);
      } else {
        out.push({ dx, dy, len, angle: ang });
      }
    }
    return out.filter(s => s.len >= total * 0.12);
  }

  function analyzeFeatures(rawPts, opts = {}) {
    const minSize = opts.minSize ?? 10;
    if (!rawPts || rawPts.length < 4) return null;
    const totalLen = pathLength(rawPts);
    const b = bbox(rawPts);
    if (totalLen < minSize * 1.2 || b.diag < minSize) return null;

    const pts = resample(rawPts, N);
    const norm = normalizeUniform(pts);
    const start = pts[0];
    const end = pts[N - 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const netDist = Math.hypot(dx, dy);
    const straightness = netDist / Math.max(totalLen, 1e-6);
    const heading = Math.atan2(dy, dx);

    let cx = 0, cy = 0;
    for (const p of norm) { cx += p.x; cy += p.y; }
    cx /= N;
    cy /= N;
    let winding = 0;
    for (let i = 1; i < N; i++) {
      let da = Math.atan2(norm[i].y - cy, norm[i].x - cx) - Math.atan2(norm[i - 1].y - cy, norm[i - 1].x - cx);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      winding += da;
    }
    const radii = norm.map(p => Math.hypot(p.x - cx, p.y - cy));
    const meanR = radii.reduce((a, r) => a + r, 0) / N;
    const radialCV = Math.sqrt(radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / N) / Math.max(meanR, 1e-6);
    const closedness = 1 - Math.min(1, netDist / Math.max(Math.max(b.w, b.h), 1e-6));
    const segs = segments(pts);

    const scores = {};
    const lineness = clamp01((straightness - 0.55) / 0.3);

    // → straight sweep to the right
    scores.stupefy = 0.8 * lineness * angleScore(heading, 0, 0.75) + 0.2 * templateScore("stupefy", norm) * angleScore(heading, 0, 1.2);

    // ↑ straight lift upward (screen y points down)
    scores.protego = 0.8 * lineness * angleScore(heading, -Math.PI / 2, 0.75) + 0.2 * templateScore("protego", norm) * angleScore(heading, -Math.PI / 2, 1.2);
    scores.terra = 0.8 * lineness * angleScore(heading, Math.PI / 2, 0.75) + 0.2 * templateScore("terra", norm) * angleScore(heading, Math.PI / 2, 1.2);

    // Z: right, back down-left, right again
    {
      let zFeat = 0;
      for (let i = 0; i + 2 < segs.length; i++) {
        const a = segs[i], m = segs[i + 1], c = segs[i + 2];
        const f = angleScore(a.angle, 0, 0.9) * angleScore(m.angle, Math.PI * 0.75, 0.95) * angleScore(c.angle, 0, 0.9);
        zFeat = Math.max(zFeat, f);
      }
      const goesDown = clamp01(dy / Math.max(b.h * 0.5, 1e-6));
      const notLine = clamp01((0.85 - straightness) / 0.3);
      scores.expelliarmus = notLine * (0.6 * zFeat * goesDown + 0.4 * templateScore("expelliarmus", norm));
    }

    // ○ closed loop, either direction
    {
      const turn = clamp01((Math.abs(winding) - 3.9) / 1.6);
      const closed = clamp01((closedness - 0.45) / 0.35);
      const round = clamp01(1 - (radialCV - 0.12) / 0.3);
      const aspect = Math.min(b.w, b.h) / Math.max(b.w, b.h, 1e-6);
      const balanced = clamp01((aspect - 0.35) / 0.35);
      scores.patronum = 0.75 * turn * (0.4 * closed + 0.3 * round + 0.3 * balanced) + 0.25 * templateScore("patronum", norm);
    }

    const ranked = Object.entries(scores)
      .map(([id, score]) => ({ id, score }))
      .sort((a, c) => c.score - a.score);

    return { ranked, best: ranked[0], second: ranked[1], totalLen, diag: b.diag, straightness, winding, segments: segs.length };
  }

  function recognize(rawPts, allowedIds = null, opts = {}) {
    const res = analyzeFeatures(rawPts, opts);
    if (!res) return null;
    const pool = allowedIds ? res.ranked.filter(r => allowedIds.includes(r.id)) : res.ranked;
    if (!pool.length) return null;
    const best = pool[0];
    const margin = best.score - (pool[1]?.score || 0);
    if (best.score < 0.42 || margin < 0.08) {
      return { matched: false, candidate: best.id, score: best.score, tier: "miss", ranked: pool };
    }
    const tier = best.score >= 0.8 ? "perfect" : best.score >= 0.62 ? "great" : "good";
    return { matched: true, id: best.id, score: best.score, tier, ranked: pool };
  }

  /* The pad reports the earth-up direction as roll/pitch (firmware drive_pose.h):
   *   roll = asin(-u.x), pitch = atan2(-u.y, u.z)
   * in the screen frame: +x toward the key edge, +y toward the top, +z out of the screen.
   * The wand is held upright like a real wand (top edge up, keys facing the player,
   * so the screen faces left). That grip fixes every axis, so it is the built-in
   * default: tipping right moves "up" toward +z, tipping forward toward +x.
   * Calibration only records the player's own resting lean (hold still + hold the
   * middle key). An optional flick re-learns "right" for an unusual grip. */
  function upVector(roll, pitch) {
    const r = roll * RAD;
    const p = pitch * RAD;
    return [-Math.sin(r), -Math.cos(r) * Math.sin(p), Math.cos(r) * Math.cos(p)];
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm3 = a => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l > 1e-6 ? scale(a, 1 / l) : null;
  };
  const perpendicular = (v, n) => sub(v, scale(n, dot(v, n)));
  // Upright with the tip leaning 10° toward the screen, the natural wand pose.
  const DEFAULT_LEAN = -10;

  class WandCalibration {
    constructor(saved = null) {
      this.neutral = saved?.neutral || upVector(DEFAULT_LEAN, -90);
      this.right = saved?.right || null;
      this.range = saved?.range || 24;
      this.calibrated = Boolean(saved?.calibrated);
      if (!this.right) this.right = this.guessRight();
    }

    // Keys toward the player and tip up leave the screen facing left: right is +z.
    guessRight() {
      const n = this.neutral;
      return norm3(perpendicular([0, 0, 1], n)) || norm3(perpendicular([1, 0, 0], n));
    }

    // Accepts one sample or the samples gathered while the key was held.
    setCenter(samples) {
      const list = Array.isArray(samples) ? samples : [samples];
      const sum = list.reduce((acc, s) => {
        const u = upVector(s.roll, s.pitch);
        return [acc[0] + u[0], acc[1] + u[1], acc[2] + u[2]];
      }, [0, 0, 0]);
      const neutral = norm3(sum);
      if (!neutral) return false;
      const prevRight = this.right;
      this.neutral = neutral;
      this.right = (prevRight && norm3(perpendicular(prevRight, this.neutral))) || this.guessRight();
      this.calibrated = true;
      return true;
    }

    // Degrees between the stored right axis and the built-in one; near 180 means a flipped grip.
    rightOffsetDegrees() {
      const guess = this.guessRight();
      return Math.acos(Math.max(-1, Math.min(1, dot(guess, this.right)))) / RAD;
    }

    // Degrees of tilt away from neutral, used to detect the calibration flick.
    offsetDegrees(sample) {
      const u = upVector(sample.roll, sample.pitch);
      return Math.acos(Math.max(-1, Math.min(1, dot(u, this.neutral)))) / RAD;
    }

    recordRight(sample) {
      const u = upVector(sample.roll, sample.pitch);
      const d = perpendicular(u, this.neutral);
      const len = Math.hypot(d[0], d[1], d[2]);
      if (len < Math.sin(9 * RAD)) return { ok: false };
      this.right = scale(d, 1 / len);
      this.calibrated = true;
      return { ok: true, degrees: Math.asin(Math.min(1, len)) / RAD };
    }

    // Tilt of the tip in degrees: x to the right, y downward (screen space).
    tilt(sample) {
      const u = upVector(sample.roll, sample.pitch);
      const upAxis = cross(this.right, this.neutral);
      const sx = Math.max(-1, Math.min(1, dot(u, this.right)));
      const sy = Math.max(-1, Math.min(1, dot(u, upAxis)));
      return { x: Math.asin(sx) / RAD, y: -Math.asin(sy) / RAD };
    }

    project(sample) {
      const t = this.tilt(sample);
      return { x: clampSigned(t.x / this.range), y: clampSigned(t.y / this.range) };
    }

    toJSON() {
      return { neutral: this.neutral, right: this.right, range: this.range, calibrated: this.calibrated };
    }
  }

  function clampSigned(v) {
    return Math.max(-1, Math.min(1, v));
  }

  root.MagicGesture = Object.freeze({
    GUIDES,
    resample,
    recognize,
    analyzeFeatures,
    upVector,
    WandCalibration
  });
})(typeof window !== "undefined" ? window : globalThis);
