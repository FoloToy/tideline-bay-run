/* Planting for the bay: stone pine, cypress, olive, palm, scrub and verge grass.
   Leaves are drawn once into an atlas and hung on real branch structures; everything sways in the storm. */
window.BayFoliage = (() => {
  'use strict';
  const T = THREE, TAU = Math.PI * 2, SIZE = 1024, CELL = 256;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rng = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  // Atlas cells, counted left to right from the top.
  const PINE = 0, PINE_B = 1, CYPRESS = 2, OLIVE = 3, SCRUB = 4, GRASS = 5, SEDGE = 6, BARK = 7, FROND = 8, FERN = 12, BLADE = 13;

  /* ---------- leaf atlas ---------- */

  let sheet, sketch;
  function atlas() { for (const _ of growing()); return sheet; }
  // The drawing one plant at a time, for a page that has other things to do.
  function* growing() { sketch ||= drawing(); while (!sheet && !sketch.next().done) yield; }
  function* drawing() {
    const make = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c.getContext('2d', {willReadFrequently: true}); };
    const tone = make(), mask = make(), roll = rng(5021);
    tone.fillStyle = '#6a6a6a'; tone.fillRect(0, 0, SIZE, SIZE); mask.clearRect(0, 0, SIZE, SIZE);
    const both = (cell, draw, wide = 1) => {
      for (const g of [tone, mask]) {
        g.save(); g.beginPath(); g.rect((cell % 4) * CELL + 2, Math.floor(cell / 4) * CELL + 2, CELL * wide - 4, CELL - 4); g.clip(); g.translate((cell % 4) * CELL, Math.floor(cell / 4) * CELL);
      }
      draw((path, light, width, fill) => {
        for (const g of [tone, mask]) {
          const v = g === mask ? 255 : Math.round(clamp(light, 0, 1) * 255);
          g.strokeStyle = g.fillStyle = `rgb(${v},${v},${v})`; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); path(g); if (fill) g.fill(); else g.stroke();
        }
      });
      tone.restore(); mask.restore();
    };
    const leaf = (ink, x, y, a, l, w, light) => ink((g) => {
      const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + c * u * l - s * v * w, y + s * u * l + c * v * w];
      g.moveTo(...at(0, 0)); g.quadraticCurveTo(...at(.42, 1), ...at(1, 0)); g.quadraticCurveTo(...at(.42, -1), ...at(0, 0));
    }, light, 1, true);
    for (const cell of [PINE, PINE_B]) { yield; both(cell, (ink) => {
      // Long needles in pairs burst from the tip of every twig.
      for (let k = 0; k < 30; k++) {
        const a = roll() * TAU, r = Math.pow(roll(), .6) * 98, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * .84, base = .10 + .55 * roll() * (1.15 - y / 256);
        ink((g) => { g.moveTo(128, 150); g.quadraticCurveTo(mix(128, x, .5) + 8, mix(150, y, .5) + 8, x, y); }, .14, 1.8);
        for (let n = 0; n < 26; n++) {
          const b = roll() * TAU, l = 11 + roll() * 16;
          ink((g) => { g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * .6, y + Math.sin(b) * l * .6 - 3, x + Math.cos(b) * l, y + Math.sin(b) * l + 3); }, base + .34 * roll(), 1.5);
        }
      }
    }); }
    yield;
    both(CYPRESS, (ink) => {
      for (let k = 0; k < 9; k++) {
        let x = 128 + (k - 4) * 15, y = 250; const lean = (k - 4) * .10, len = 240 - Math.abs(k - 4) * 26;
        for (let i = 0; i < len / 5; i++) {
          const t = i / (len / 5), nx = x + lean * 5 + (roll() - .5) * 2.4, ny = y - 5;
          ink((g) => { g.moveTo(x, y); g.lineTo(nx, ny); }, .26, 5.5 * (1 - t) + 2);
          for (const s of [-1, 1]) { const l = (22 * (1 - t) + 7) * (.6 + .7 * roll()); ink((g) => { g.moveTo(nx, ny); g.quadraticCurveTo(nx + s * l * .55, ny - l * .25, nx + s * l * .72, ny - l); }, .28 + .5 * roll(), 3.1); }
          x = nx; y = ny;
        }
      }
    });
    const spray = (cell, count, long, wide, spread) => both(cell, (ink) => {
      for (let k = 0; k < count; k++) {
        const a = -Math.PI / 2 + (roll() - .5) * spread, r = 44 + roll() * 52, x0 = 128 + (roll() - .5) * 130, y0 = 200 - roll() * 130, x1 = x0 + Math.cos(a) * r, y1 = y0 + Math.sin(a) * r;
        ink((g) => { g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 6, (y0 + y1) / 2, x1, y1); }, .20, 1.8);
        for (let j = 0; j < 11; j++) for (const s of [-1, 1]) {
          const t = .12 + .88 * j / 10, x = mix(x0, x1, t), y = mix(y0, y1, t), b = a + s * (.55 + .5 * roll());
          leaf(ink, x, y, b, long * (.65 + .6 * roll()), wide * (.7 + .5 * roll()), .26 + .60 * roll());
        }
      }
    });
    yield; spray(OLIVE, 26, 30, 5.2, 5.2); yield; spray(SCRUB, 34, 17, 7, 5.6); yield; spray(FERN, 17, 23, 8, 2.6); yield;
    const tuft = (cell, count, high, heads) => both(cell, (ink) => {
      for (let k = 0; k < count; k++) {
        const x = 128 + (roll() - .5) * 190 * (.5 + .5 * roll()), h = high * (.4 + .6 * roll()) * (1 - Math.abs(x - 128) / 330), bend = (roll() - .5) * 90 + (x - 128) * .28, w = 2.2 + roll() * 2.6, light = .24 + .55 * roll();
        ink((g) => { g.moveTo(x - w, 256); g.quadraticCurveTo(x + bend * .22, 256 - h * .72, x + bend, 256 - h); g.quadraticCurveTo(x + bend * .22 + w, 256 - h * .68, x + w, 256); }, light, 1, true);
        if (heads && roll() < .34) for (let j = 0; j < 8; j++) leaf(ink, x + bend * (1 - j * .025), 256 - h + j * 4, -1.57 + (j % 2 ? .6 : -.6), 9, 2.3, .72 + .2 * roll());
      }
    });
    tuft(GRASS, 120, 225, false); tuft(SEDGE, 84, 246, true); tuft(BLADE, 60, 190, false); yield;
    both(BARK, (ink) => {
      // Long plates between deep fissures.
      ink((g) => g.rect(0, 0, 256, 256), .30, 1, true);
      for (let k = 0; k < 70; k++) { const x = roll() * 256, y = roll() * 256, l = 30 + roll() * 44, w = 7 + roll() * 9; ink((g) => { g.moveTo(x, y); g.lineTo(x + w, y + 5); g.lineTo(x + w - 2, y + l); g.lineTo(x + 1, y + l - 6); g.closePath(); }, .34 + .3 * roll(), 1, true); ink((g) => { g.moveTo(x, y); g.lineTo(x + 1, y + l - 6); g.lineTo(x + w - 2, y + l); }, .03, 3); }
      for (let k = 0; k < 160; k++) { const x = roll() * 256, y = roll() * 256, l = 12 + roll() * 46; ink((g) => { g.moveTo(x, y); g.quadraticCurveTo(x + (roll() - .5) * 12, y + l / 2, x + (roll() - .5) * 8, y + l); }, .14 + .5 * roll(), .8 + roll() * 3.6); }
    });
    yield;
    // One date-palm frond, stem at the left.
    both(FROND, (ink) => {
      const rib = (t) => 128 + Math.sin(t * 2.6) * 5;
      for (let j = 0; j < 118; j++) {
        const t = .05 + .94 * j / 117, x = 14 + t * 992, reach = 118 * Math.pow(Math.sin(Math.PI * Math.min(.985, .10 + .86 * t)), .62);
        for (const s of [-1, 1]) { const l = reach * (.82 + .3 * roll()), sweep = 34 + 58 * t + roll() * 14; ink((g) => { const y = rib(t); g.moveTo(x - 3, y); g.quadraticCurveTo(x + sweep * .35, y + s * l * .62, x + sweep, y + s * l); g.quadraticCurveTo(x + sweep * .35 + 6, y + s * l * .55, x + 4, y); }, .24 + .55 * roll(), 1.1, true); }
      }
      ink((g) => { g.moveTo(0, 128); for (let i = 1; i <= 20; i++) g.lineTo(i / 20 * 1006, rib(i / 20)); }, .78, 4.5);
    }, 4);
    yield;
    const shade = tone.getImageData(0, 0, SIZE, SIZE).data, cover = mask.getImageData(0, 0, SIZE, SIZE).data, base = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const i = (y * SIZE + x) * 4, o = ((SIZE - 1 - y) * SIZE + x) * 4; base[o] = base[o + 1] = base[o + 2] = shade[i]; base[o + 3] = cover[i + 3]; }
    yield;
    // Each smaller level keeps the leaf cover of the full drawing, so trees do not thin out with distance.
    const levels = [{data: base, width: SIZE, height: SIZE}], hold = coverage(base, SIZE);
    for (let n = SIZE / 2; n >= 1; n /= 2) {
      const from = levels[levels.length - 1].data, w = n * 2, to = new Uint8Array(n * n * 4);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const o = (y * 2 * w + x * 2) * 4 + c; to[(y * n + x) * 4 + c] = (from[o] + from[o + 4] + from[o + w * 4] + from[o + w * 4 + 4] + 2) >> 2; }
      levels.push({data: to, width: n, height: n}); yield;
    }
    for (const level of levels.slice(1)) if (level.width >= 8) {
      const n = level.width, step = n / 4, data = level.data;
      for (let cell = 0; cell < 16; cell++) {
        if (n > 128 && cell % 4 === 0) yield;
        const cx = (cell % 4) * step, cy = (3 - Math.floor(cell / 4)) * step; let lo = .4, hi = 6;
        for (let k = 0; k < 9; k++) { const gain = (lo + hi) / 2; let on = 0; for (let y = 0; y < step; y++) for (let x = 0; x < step; x++) if (data[((cy + y) * n + cx + x) * 4 + 3] * gain > 127) on++; if (on / (step * step) < hold[cell]) lo = gain; else hi = gain; }
        for (let y = 0; y < step; y++) for (let x = 0; x < step; x++) { const o = ((cy + y) * n + cx + x) * 4 + 3; data[o] = Math.min(255, data[o] * hi); }
      }
    }
    sheet = new T.DataTexture(base, SIZE, SIZE, T.RGBAFormat); sheet.mipmaps = levels; sheet.minFilter = T.LinearMipmapLinearFilter; sheet.magFilter = T.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true;
  }
  function coverage(data, n) {
    const step = n / 4;
    return Array.from({length: 16}, (_, cell) => { const cx = (cell % 4) * step, cy = (3 - Math.floor(cell / 4)) * step; let on = 0; for (let y = 0; y < step; y += 2) for (let x = 0; x < step; x += 2) if (data[((cy + y) * n + cx + x) * 4 + 3] > 127) on++; return on / (step * step / 4); });
  }

  /* ---------- geometry ---------- */

  const tints = new Map(), tintOf = (hex) => { if (!tints.has(hex)) tints.set(hex, new T.Color(hex)); return tints.get(hex); };
  class Plant {
    constructor(seed) { this.roll = rng(seed); this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
    vertex(p, n, u, v, cell, color, k, wide = 1) {
      const pad = .012; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(color.r * k, color.g * k, color.b * k);
      this.uv.push(((cell % 4) + mix(pad, wide - pad, u)) / 4, 1 - (Math.floor(cell / 4) + mix(pad, 1 - pad, 1 - v)) / 4);
      return this.p.length / 3 - 1;
    }
    // A leafy card centred at p; `a` and `b` are its half axes and `n` the direction light sees it from.
    card(p, a, b, n, cell, hex, low = 1, high = 1) {
      const c = tintOf(hex), at = (u, v) => p.clone().addScaledVector(a, u * 2 - 1).addScaledVector(b, v * 2 - 1), flip = this.roll() < .5;
      const id = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => this.vertex(at(u, v), n, flip ? 1 - u : u, v, cell, c, v ? high : low));
      this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
    }
    limb(points, radii, hex, sides = 7) {
      const c = tintOf(hex); let row = null;
      points.forEach((p, j) => {
        const t = (points[Math.min(points.length - 1, j + 1)].clone().sub(points[Math.max(0, j - 1)])).normalize(), x = V(0, 0, 1).cross(t); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize(); const y = t.clone().cross(x), now = [];
        for (let k = 0; k <= sides; k++) { const a = TAU * k / sides, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); now.push(this.vertex(p.clone().addScaledVector(n, radii[j]), n, k / sides, (j * .37) % 1, BARK, c, .85 + .3 * this.roll())); }
        if (row) for (let k = 0; k < sides; k++) this.i.push(row[k], row[k + 1], now[k + 1], row[k], now[k + 1], now[k]);
        row = now;
      });
    }
    // Leaves spread through a flattened dome; the light normal points away from its heart.
    crown(at, rx, ry, count, size, cells, dark, light, floor = -.25) {
      const heart = at.clone().add(V(0, -ry * .55, 0));
      for (let k = 0; k < count; k++) {
        const y = mix(floor, 1, Math.pow((k + .5) / count, .72)), a = k * 2.39996 + this.roll() * .5, r = Math.sqrt(Math.max(0, 1 - y * y)) * (.62 + .38 * Math.sqrt(this.roll()));
        const p = at.clone().add(V(Math.cos(a) * r * rx, y * ry * (.86 + .2 * this.roll()), Math.sin(a) * r * rx)), n = p.clone().sub(heart); n.y *= 1.35; n.normalize();
        const s = size * (.72 + .5 * this.roll()), side = V(-Math.sin(a), (this.roll() - .5) * .5, Math.cos(a)).normalize(), up = n.clone().cross(side).normalize().lerp(V(Math.cos(a) * .3, .75, Math.sin(a) * .3), .45).normalize(), h = clamp((y - floor) / (1 - floor), 0, 1);
        this.card(p, side.multiplyScalar(s), up.multiplyScalar(s * .92), n, cells[k % cells.length], this.roll() < h * .75 ? light : dark, mix(.34, .80, h), mix(.55, 1.12, h));
      }
    }
    build() {
      const g = new T.BufferGeometry();
      for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) g.setAttribute(name, new T.Float32BufferAttribute(list, size));
      g.setIndex(this.i); g.computeBoundingSphere(); return g;
    }
  }
  const wood = '#5f4d3f', forms = {
    // Pinus pinea: long bare trunk, limbs like umbrella ribs and one wide, flat-bottomed crown.
    pine(seed) {
      const b = new Plant(seed), r = b.roll, h = 5.0 + r() * .7, lean = (r() - .5) * .9, top = V(lean, h * .78, (r() - .5) * .6);
      b.limb([V(0, -.3, 0), V(lean * .1, .5, 0), V(lean * .45, h * .36, .06), top.clone()], [.34, .23, .18, .14], wood, 8);
      const ribs = 8;
      for (let k = 0; k < ribs; k++) { const a = k * TAU / ribs + r() * .5, d = 1.35 + r() * .8, tip = V(top.x + Math.cos(a) * d, h + .15 + r() * .3, top.z + Math.sin(a) * d); b.limb([top.clone().add(V(0, -.4 * r(), 0)), top.clone().lerp(tip, .5).add(V(0, -.08, 0)), tip], [.09, .055, .02], wood, 5); }
      // Clumps of needles crowd into one billowing canopy with a shaded, ragged underside.
      b.crown(V(top.x, h + .28, top.z), 2.2, .92, 110, .40, [PINE, PINE_B], '#1c261b', '#334028', -.18);
      for (let k = 0; k < 15; k++) { const a = k * 2.39996 + r() * .5, d = 2.25 * Math.sqrt((k + .5) / 15), c = V(top.x + Math.cos(a) * d, h + .50 + .66 * (1 - d * d / 5.4) + r() * .18, top.z + Math.sin(a) * d); b.crown(c, .84 + r() * .26, .56, 46, .25, [PINE_B, PINE], '#27341f', '#56663c', -.42); }
      return b.build();
    },
    cypress(seed) {
      const b = new Plant(seed), r = b.roll, h = 7.6 + r() * 1.2;
      b.limb([V(0, -.2, 0), V(0, 1.2, 0), V(.03, 3, 0)], [.16, .12, .06], wood, 6);
      const rows = 21;
      for (let j = 0; j < rows; j++) for (let k = 0; k < 7; k++) {
        const t = j / (rows - 1), a = k * TAU / 7 + j * .83 + r() * .4, wide = .60 * Math.pow(Math.sin(Math.PI * Math.min(.97, .16 + .80 * t)), .55) * (1 - .55 * t * t), y = .45 + t * (h - .9), n = V(Math.cos(a), .22, Math.sin(a)).normalize(), s = mix(.52, .26, t) * (.85 + .35 * r());
        b.card(V(Math.cos(a) * wide * .82 + .04 * Math.sin(j), y, Math.sin(a) * wide * .82), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s), V(Math.cos(a) * .13, 1, Math.sin(a) * .13).normalize().multiplyScalar(s * 1.55), n, CYPRESS, r() < .4 ? '#4c5b3a' : '#34432f', .55, 1.02);
      }
      return b.build();
    },
    olive(seed) {
      const b = new Plant(seed), r = b.roll, fork = V(.14, 1.25, .08);
      b.limb([V(-.1, -.2, .05), V(.05, .55, -.12), fork.clone()], [.30, .21, .17], wood, 8);
      for (let k = 0; k < 6; k++) { const a = k * 2.399 + .2, d = .75 + r() * .55, tip = V(fork.x + Math.cos(a) * d, 2.05 + r() * .75, fork.z + Math.sin(a) * d); b.limb([fork.clone(), fork.clone().lerp(tip, .5).add(V(0, .12, 0)), tip], [.12, .07, .025], wood, 5); b.crown(tip.clone().add(V(0, .12, 0)), .84, .70, 58, .25, [OLIVE], '#39422f', '#5d6650', -.7); }
      b.crown(V(.05, 2.85, .1), .9, .65, 58, .25, [OLIVE], '#39422f', '#646c57', -.6);
      return b.build();
    },
    scrub(seed) {
      const b = new Plant(seed), r = b.roll;
      for (let k = 0; k < 4; k++) { const a = k * 1.9 + r(), d = k ? .34 + r() * .25 : 0; b.crown(V(Math.cos(a) * d, .16, Math.sin(a) * d), .46, .50, 24, .17, [SCRUB, OLIVE, SCRUB, FERN], '#2a3421', '#566141', -.1); }
      return b.build();
    },
    sage(seed) {
      const b = new Plant(seed), r = b.roll;
      for (let k = 0; k < 7; k++) { const a = k * 2.4, d = .10 + r() * .28, s = .24 + r() * .16; b.card(V(Math.cos(a) * d, s * .82, Math.sin(a) * d), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s * 1.2), V(Math.cos(a) * .32, 1, Math.sin(a) * .32).multiplyScalar(s), V(Math.cos(a) * .4, .9, Math.sin(a) * .4).normalize(), k % 3 ? SEDGE : FERN, k % 2 ? '#7d7a55' : '#5f6a48', .42, 1.05); }
      return b.build();
    },
    grass(seed) {
      const b = new Plant(seed), r = b.roll;
      for (let k = 0; k < 4; k++) { const a = k * TAU / 8 + r() * .3, s = .34 + r() * .12, h = .19 + r() * .10; b.card(V((r() - .5) * .3, h * .92, (r() - .5) * .3), V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s), V((r() - .5) * .3, 1, (r() - .5) * .3).multiplyScalar(h), V(0, 1, 0), k % 2 ? GRASS : BLADE, k % 2 ? '#5d6a3c' : '#76774a', .34, 1.05); }
      return b.build();
    },
    palm(seed) {
      const b = new Plant(seed), r = b.roll, h = 6.4 + r() * 1.3, bend = .3 + r() * .6, head = r() * TAU, trunk = (t) => V(Math.cos(head) * bend * t * t, h * t, Math.sin(head) * bend * t * t), rings = 26;
      const pts = [], rad = []; for (let k = 0; k <= rings; k++) for (const [e, w] of [[0, 0], [.55, .022]]) { const t = Math.min(1, (k + e) / rings); pts.push(trunk(t)); rad.push(.16 + .08 * (1 - t) + .15 * Math.max(0, 1 - t * 9) + .05 * Math.max(0, t * 5 - 4) + w); }
      pts[0].y = -.3; b.limb(pts, rad, '#6d604f', 9);
      const eye = trunk(1);
      for (let f = 0; f < 24; f++) {
        const old = f > 18, a = f * 2.39996 + head, up = old ? -.35 - r() * .35 : mix(1.25, .12, f / 18) + r() * .12, len = (old ? 1.7 : 2.7) + r() * .7, seg = 7, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), c = tintOf(old ? '#473d2f' : f < 6 ? '#4d5a35' : '#36442e');
        let p = eye.clone().addScaledVector(dir, .12), tilt = up, last = null;
        for (let k = 0; k <= seg; k++) {
          const t = k / seg, w = .46 * (old ? .7 : 1), n = V(-Math.sin(tilt) * dir.x, Math.cos(tilt), -Math.sin(tilt) * dir.z), droop = side.clone().multiplyScalar(w).addScaledVector(n, -w * (.30 + .45 * t)), ids = [];
          ids.push(b.vertex(p.clone().add(droop), n.clone().add(side).normalize(), t, 1, FROND, c, .82, 4), b.vertex(p.clone(), n, t, .5, FROND, c, 1, 4), b.vertex(p.clone().add(side.clone().multiplyScalar(-w).addScaledVector(n, -w * (.30 + .45 * t))), n.clone().sub(side).normalize(), t, 0, FROND, c, .82, 4));
          if (last) for (const j of [0, 1]) b.i.push(last[j], ids[j], ids[j + 1], last[j], ids[j + 1], last[j + 1]);
          last = ids; tilt -= (old ? .10 : .19) + .05 * t; p = p.clone().addScaledVector(dir, Math.cos(tilt) * len / seg).add(V(0, Math.sin(tilt) * len / seg, 0));
        }
      }
      return b.build();
    }
  };
  // Metres of sway at five metres up, and how much single leaves flutter.
  const SWAY = {pine: [.10, .030], cypress: [.16, .016], olive: [.09, .035], scrub: [.10, .03], sage: [.5, .02], grass: [.9, .012], palm: [.17, .06]};
  function material(kind) {
    const m = new T.MeshLambertMaterial({map: atlas(), vertexColors: true, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendEquationAlpha: T.MaxEquation, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor});
    m.alphaToCoverage = true;
    const [sway, flutter] = SWAY[kind];
    m.onBeforeCompile = (shader) => {
      shader.uniforms.gust = window.BayStorm.air.clock;
      shader.vertexShader = 'uniform float gust;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 spot=vec2(instanceMatrix[3].x,instanceMatrix[3].z);
        #else
          vec2 spot=vec2(0.);
        #endif
        float blow=sin(gust*1.3+spot.x*.13+spot.y*.09)*.6+sin(gust*2.9+spot.x*.4)*.3+.5,lift=transformed.y*.2;
        transformed.xz+=vec2(-.85,.5)*blow*lift*lift*${sway.toFixed(3)};
        transformed+=vec3(sin(gust*7.+position.x*9.+spot.x),sin(gust*8.3+position.z*8.+spot.y)*.6,sin(gust*6.1+position.y*7.))*${flutter.toFixed(3)}*step(.3,position.y);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', `vec4 leafy=texture2D(map,vMapUv);float cover=clamp((leafy.a-.5)/max(fwidth(leafy.a),.0001)+.5,0.,1.);if(cover<.04)discard;diffuseColor.rgb*=.30+1.75*leafy.r;diffuseColor.a=cover;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    };
    m.customProgramCacheKey = () => 'foliage-' + kind;
    m.userData.weather = {leaf: 1, sat: .85, dark: 1, grime: .12, run: 0, wet: 0, glow: 1.15};
    return m;
  }
  const TALL = {pine: 5.2, cypress: 3.6, olive: 2.6, scrub: .5, sage: .4, grass: .3, palm: 6};
  // items: [{x, y, z, sx, sy, sz, yaw, tint}]
  function plant(scene, kind, items, seed = 3) {
    if (!items.length) return null;
    const mesh = new T.InstancedMesh(forms[kind](seed), material(kind), items.length), at = new T.Object3D(), tint = new T.Color();
    items.forEach((o, k) => { at.position.set(o.x, o.y, o.z); at.rotation.y = o.yaw; at.scale.set(o.sx, o.sy, o.sz); at.updateMatrix(); mesh.setMatrixAt(k, at.matrix); mesh.setColorAt(k, tint.setRGB(o.tint, o.tint, o.tint * .97)); });
    mesh.computeBoundingSphere(); mesh.name = '植被 ' + kind; mesh.userData.tall = TALL[kind];
    if (TALL[kind] > 2) { mesh.castShadow = true; mesh.customDepthMaterial = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, map: atlas(), alphaTest: .5}); }
    scene.add(mesh); return mesh;
  }
  return {plant, forms, atlas, growing};
})();
