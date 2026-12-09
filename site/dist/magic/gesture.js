(function (root) {
  "use strict";

  const N = 32;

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
      if (acc + d >= step) {
        const t = (step - acc) / d;
        const nx = prev.x + t * (cur.x - prev.x);
        const ny = prev.y + t * (cur.y - prev.y);
        const np = { x: nx, y: ny };
        out.push(np);
        prev = np;
        acc = 0;
      } else {
        acc += d;
        prev = cur;
        i++;
      }
    }
    while (out.length < n) {
      const last = pts[pts.length - 1];
      out.push({ x: last.x, y: last.y });
    }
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
    const scale = Math.max(b.diag, 1e-6);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    return pts.map(p => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale }));
  }

  function templateSimilarity(normA, normB) {
    let sum = 0;
    for (let i = 0; i < N; i++) {
      sum += dist(normA[i], normB[i]);
    }
    const avg = sum / N;
    return Math.max(0, 1 - avg / 0.65);
  }

  // Canonical guide polylines in normalized [0..1] display box (y-down screen coordinates)
  const GUIDES = {
    lumos: [
      { x: 0.5, y: 0.88 },
      { x: 0.5, y: 0.12 }
    ],
    stupefy: [
      { x: 0.12, y: 0.5 },
      { x: 0.88, y: 0.5 }
    ],
    leviosa: [
      { x: 0.12, y: 0.48 },
      { x: 0.38, y: 0.78 },
      { x: 0.88, y: 0.16 }
    ],
    alohomora: [
      { x: 0.24, y: 0.84 },
      { x: 0.24, y: 0.22 },
      { x: 0.84, y: 0.22 }
    ],
    protego: [
      { x: 0.12, y: 0.78 },
      { x: 0.22, y: 0.36 },
      { x: 0.50, y: 0.18 },
      { x: 0.78, y: 0.36 },
      { x: 0.88, y: 0.78 }
    ],
    expelliarmus: [
      { x: 0.16, y: 0.18 },
      { x: 0.84, y: 0.18 },
      { x: 0.18, y: 0.82 },
      { x: 0.84, y: 0.82 }
    ],
    verto: [
      { x: 0.18, y: 0.80 },
      { x: 0.50, y: 0.16 },
      { x: 0.82, y: 0.80 },
      { x: 0.18, y: 0.80 }
    ],
    patronum: Array.from({ length: 25 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
      return { x: 0.5 + Math.cos(a) * 0.36, y: 0.5 + Math.sin(a) * 0.36 };
    })
  };

  function buildTemplates() {
    const map = {};
    for (const [id, pts] of Object.entries(GUIDES)) {
      const variants = [normalizeUniform(resample(pts, N))];
      if (id === "patronum" || id === "verto") {
        // Also allow reverse winding (counter-clockwise / right-then-top)
        variants.push(normalizeUniform(resample([...pts].reverse(), N)));
      }
      if (id === "verto") {
        // Allow starting from top vertex
        const topStart = [
          { x: 0.50, y: 0.16 },
          { x: 0.18, y: 0.80 },
          { x: 0.82, y: 0.80 },
          { x: 0.50, y: 0.16 }
        ];
        variants.push(normalizeUniform(resample(topStart, N)));
        variants.push(normalizeUniform(resample([...topStart].reverse(), N)));
      }
      map[id] = variants;
    }
    return map;
  }

  const TEMPLATES = buildTemplates();

  function bestTemplateScore(id, normPts) {
    let best = 0;
    for (const tmpl of TEMPLATES[id]) {
      const s = templateSimilarity(normPts, tmpl);
      if (s > best) best = s;
    }
    return best;
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function analyzeFeatures(rawPts) {
    if (!rawPts || rawPts.length < 4) return null;
    const totalLen = pathLength(rawPts);
    const b = bbox(rawPts);
    if (totalLen < 12 || b.diag < 10) return null;

    const pts = resample(rawPts, N);
    const norm = normalizeUniform(pts);
    const start = pts[0];
    const end = pts[N - 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const netDist = Math.hypot(dx, dy);
    const straightness = netDist / Math.max(totalLen, 1e-6);
    const closedness = 1 - Math.min(1, netDist / Math.max(b.diag * 0.9, 1e-6));

    // Extrema indices
    let idxMinY = 0, idxMaxY = 0, idxMinX = 0, idxMaxX = 0;
    for (let i = 1; i < N; i++) {
      if (pts[i].y < pts[idxMinY].y) idxMinY = i;
      if (pts[i].y > pts[idxMaxY].y) idxMaxY = i;
      if (pts[i].x < pts[idxMinX].x) idxMinX = i;
      if (pts[i].x > pts[idxMaxX].x) idxMaxX = i;
    }

    // Centroid & radial uniformity (for circle vs triangle)
    let cx = 0, cy = 0;
    for (const p of norm) { cx += p.x; cy += p.y; }
    cx /= N; cy /= N;
    const radii = norm.map(p => Math.hypot(p.x - cx, p.y - cy));
    const meanR = radii.reduce((a, c) => a + c, 0) / N;
    const stdR = Math.sqrt(radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / N);
    const radialCV = stdR / Math.max(meanR, 1e-6);

    // Total winding angle around centroid
    let winding = 0;
    for (let i = 1; i < N; i++) {
      const a0 = Math.atan2(norm[i - 1].y - cy, norm[i - 1].x - cx);
      const a1 = Math.atan2(norm[i].y - cy, norm[i].x - cx);
      let da = a1 - a0;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      winding += da;
    }

    // X-direction reversals for Z-bolt detection
    const segXs = [];
    for (let i = 3; i < N; i += 3) {
      segXs.push(pts[i].x - pts[i - 3].x);
    }
    const maxRight = Math.max(...segXs, 0);
    const maxLeft = Math.min(...segXs, 0);

    // Thirds vectors
    const p1 = pts[Math.floor(N * 0.35)];
    const pMid = pts[Math.floor(N * 0.5)];
    const p2 = pts[Math.floor(N * 0.68)];

    const scores = {};

    // 1. lumos: straight UP
    {
      const upDir = dy < 0 ? clamp01((-dy / Math.max(netDist, 1e-6) - 0.55) / 0.4) : 0;
      const thin = clamp01(1 - (b.w / Math.max(b.h, 1e-6) - 0.15) / 0.65);
      const straight = clamp01((straightness - 0.62) / 0.32);
      const feat = upDir * (0.55 * straight + 0.45 * thin);
      scores.lumos = 0.72 * feat + 0.28 * bestTemplateScore("lumos", norm);
    }

    // 2. stupefy: straight RIGHT
    {
      const rightDir = dx > 0 ? clamp01((dx / Math.max(netDist, 1e-6) - 0.55) / 0.4) : 0;
      const flat = clamp01(1 - (b.h / Math.max(b.w, 1e-6) - 0.15) / 0.65);
      const straight = clamp01((straightness - 0.62) / 0.32);
      const feat = rightDir * (0.55 * straight + 0.45 * flat);
      scores.stupefy = 0.72 * feat + 0.28 * bestTemplateScore("stupefy", norm);
    }

    // 3. leviosa: swish down-right, then sharp flick UP (bottom valley in middle)
    {
      const dip = pts[idxMaxY].y - start.y;
      const rise = pts[idxMaxY].y - end.y;
      const valleyMid = idxMaxY >= 4 && idxMaxY <= N - 5 ? 1 : 0.2;
      const goesRight = clamp01(dx / Math.max(b.w * 0.45, 1e-6));
      const hasDip = clamp01(dip / Math.max(b.h * 0.35, 1e-6));
      const hasRise = clamp01(rise / Math.max(b.h * 0.55, 1e-6));
      const feat = valleyMid * goesRight * (0.45 * hasDip + 0.55 * hasRise);
      scores.leviosa = 0.55 * feat + 0.45 * bestTemplateScore("leviosa", norm);
    }

    // 4. alohomora: up then sharp right (L-flipped / ┌ key hook)
    {
      const goesUp = clamp01((start.y - end.y) / Math.max(b.h * 0.55, 1e-6));
      const goesRight = clamp01((end.x - start.x) / Math.max(b.w * 0.55, 1e-6));
      const topLeftCorner = clamp01(1 - Math.hypot(pMid.x - b.minX, pMid.y - b.minY) / Math.max(b.diag * 0.55, 1e-6));
      const nonStraight = clamp01((0.92 - straightness) / 0.22);
      const feat = goesUp * goesRight * (0.6 * topLeftCorner + 0.4 * nonStraight);
      scores.alohomora = 0.52 * feat + 0.48 * bestTemplateScore("alohomora", norm);
    }

    // 5. protego: smooth arch ∩ (open bottom, peak in middle, start & end near bottom)
    {
      const openBottom = clamp01(Math.abs(dx) / Math.max(b.w * 0.55, 1e-6));
      const goesRight = dx > 0 ? 1 : 0.65;
      const peakInMid = idxMinY >= 5 && idxMinY <= N - 6 ? 1 : 0.15;
      const leftDrop = clamp01((start.y - pts[idxMinY].y) / Math.max(b.h * 0.5, 1e-6));
      const rightDrop = clamp01((end.y - pts[idxMinY].y) / Math.max(b.h * 0.5, 1e-6));
      const notClosed = clamp01((0.75 - closedness) / 0.4);
      const feat = goesRight * openBottom * peakInMid * leftDrop * rightDrop * notClosed;
      scores.protego = 0.54 * feat + 0.46 * bestTemplateScore("protego", norm);
    }

    // 6. expelliarmus: Z-bolt (Right -> Back-Left -> Right, overall top-to-bottom)
    {
      const goesDown = clamp01((end.y - start.y) / Math.max(b.h * 0.45, 1e-6));
      const hasBacktrack = maxLeft < -b.w * 0.12 && maxRight > b.w * 0.12 ? 1 : 0.2;
      const tmpl = bestTemplateScore("expelliarmus", norm);
      const feat = goesDown * hasBacktrack;
      scores.expelliarmus = 0.45 * feat + 0.55 * tmpl;
    }

    // 7. verto: closed Triangle △ (closed loop, non-circular radial variance, 3-point spread)
    {
      const isClosed = clamp01((closedness - 0.35) / 0.45);
      const nonCircle = clamp01((radialCV - 0.14) / 0.14);
      const wideBase = clamp01(b.w / Math.max(b.diag * 0.45, 1e-6));
      const tmpl = bestTemplateScore("verto", norm);
      const feat = isClosed * (0.55 * nonCircle + 0.45 * wideBase);
      scores.verto = 0.45 * feat + 0.55 * tmpl;
    }

    // 8. patronum: closed Circle ○ (high winding, uniform radius, closed loop)
    {
      const isClosed = clamp01((closedness - 0.38) / 0.45);
      const fullTurn = clamp01((Math.abs(winding) - 3.6) / 2.2);
      const roundness = clamp01(1 - (radialCV - 0.08) / 0.16);
      const aspect = Math.min(b.w, b.h) / Math.max(b.w, b.h, 1e-6);
      const balanced = clamp01((aspect - 0.45) / 0.35);
      const feat = isClosed * fullTurn * (0.55 * roundness + 0.45 * balanced);
      scores.patronum = 0.58 * feat + 0.42 * bestTemplateScore("patronum", norm);
    }

    const ranked = Object.entries(scores)
      .map(([id, score]) => ({ id, score }))
      .sort((a, b) => b.score - a.score);

    return { ranked, best: ranked[0], second: ranked[1], totalLen, diag: b.diag };
  }

  function recognize(rawPts, allowedIds = null) {
    const res = analyzeFeatures(rawPts);
    if (!res) return null;
    const pool = allowedIds ? res.ranked.filter(r => allowedIds.includes(r.id)) : res.ranked;
    if (!pool.length) return null;
    const best = pool[0];
    const threshold = 0.48;
    if (best.score < threshold) {
      return { matched: false, candidate: best.id, score: best.score, tier: "miss" };
    }
    const tier = best.score >= 0.78 ? "perfect" : best.score >= 0.62 ? "great" : "good";
    return { matched: true, id: best.id, score: best.score, tier, ranked: pool };
  }

  // Adaptive 4-quadrant vector basis calibration for AI PASSPORT wand grip
  class WandCalibration {
    constructor(saved = null) {
      this.center = saved?.center || { roll: 25, pitch: 0 };
      this.axes = saved?.axes || {
        left: { roll: 0, pitch: -24 },
        right: { roll: 0, pitch: 24 },
        up: { roll: 20, pitch: 0 },
        down: { roll: -20, pitch: 0 }
      };
      this.calibrated = Boolean(saved?.calibrated);
    }

    static angleDiff(a, b) {
      return ((a - b + 540) % 360) - 180;
    }

    delta(sample) {
      return {
        roll: sample.roll - this.center.roll,
        pitch: WandCalibration.angleDiff(sample.pitch, this.center.pitch)
      };
    }

    setCenter(sample) {
      this.center = { roll: sample.roll, pitch: sample.pitch };
    }

    recordDirection(dir, sample) {
      const d = this.delta(sample);
      const len = Math.hypot(d.roll, d.pitch);
      if (len < 7) {
        return { ok: false, reason: "幅度还不够大，请自然向该方向摆动手腕约 10° 以上。" };
      }
      if (dir === "up" || dir === "down") {
        // Store raw delta vector
        this.axes[dir] = d;
        return { ok: true, len };
      }
      if (dir === "left" || dir === "right") {
        // Ensure horizontal sweep isn't nearly parallel to up/down
        const ref = this.axes.up;
        const cross = Math.abs(d.roll * ref.pitch - d.pitch * ref.roll);
        const refLen = Math.hypot(ref.roll, ref.pitch);
        if (refLen > 1 && cross < 0.32 * len * refLen) {
          return { ok: false, reason: "这个方向和上下抬压太接近了，请左右轻摆手腕。" };
        }
        this.axes[dir] = d;
        return { ok: true, len };
      }
      return { ok: false, reason: "未知方向" };
    }

    finish() {
      this.calibrated = true;
    }

    // Map current (roll, pitch) to normalized wand screen coordinates [-1, 1] x [-1, 1]
    // x: +right, -left; y: +down, -up (matching canvas screen space!)
    project(sample) {
      const d = this.delta(sample);
      const quadrants = [
        { h: -1, v: -1, a: this.axes.left, b: this.axes.up },
        { h: 1, v: -1, a: this.axes.right, b: this.axes.up },
        { h: -1, v: 1, a: this.axes.left, b: this.axes.down },
        { h: 1, v: 1, a: this.axes.right, b: this.axes.down }
      ];
      for (const q of quadrants) {
        const det = q.a.roll * q.b.pitch - q.a.pitch * q.b.roll;
        if (Math.abs(det) < 1e-4) continue;
        const i = (d.roll * q.b.pitch - d.pitch * q.b.roll) / det;
        const j = (q.a.roll * d.pitch - q.a.pitch * d.roll) / det;
        if (i >= -0.05 && j >= -0.05) {
          const x = clampSigned(Math.max(0, i) * q.h * 1.15);
          const y = clampSigned(Math.max(0, j) * q.v * 1.15);
          return { x, y };
        }
      }
      // Fallback linear projection
      const rx = (this.axes.right.pitch - this.axes.left.pitch) / 2 || 24;
      const ry = (this.axes.up.roll - this.axes.down.roll) / 2 || 20;
      return {
        x: clampSigned(d.pitch / rx),
        y: clampSigned(-d.roll / ry)
      };
    }

    toJSON() {
      return { center: this.center, axes: this.axes, calibrated: this.calibrated };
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
    WandCalibration
  });
})(typeof window !== "undefined" ? window : globalThis);
