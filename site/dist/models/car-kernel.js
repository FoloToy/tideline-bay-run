/* Coachbuilding kernel for the Tideline cars. A body is one lofted B-spline skin; glass, lamps, ducts,
   shut lines and wheel arches are cut out of that skin, so every edge follows the surface.
   Units in metres; front is -Z, tyres rest on y = 0. No third-party model data. */
window.CarKernel = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const smoother = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => {
    const len = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / len, a[1] / len, a[2] / len];
  };
  const along = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];

  // Keyed curve [t, a, b, ...]. The default is curvature-continuous; `steady` never overshoots a key.
  function spline(keys, steady = false) {
    const count = keys.length, columns = keys[0].length - 1;
    const gap = [], slopes = [];
    for (let i = 0; i < count - 1; i++) gap.push(keys[i + 1][0] - keys[i][0]);
    for (let c = 1; c <= columns; c++) {
      const rise = gap.map((h, i) => (keys[i + 1][c] - keys[i][c]) / h), m = new Array(count);
      if (count === 2) m.fill(rise[0]);
      else if (steady) {
        m[0] = rise[0]; m[count - 1] = rise[count - 2];
        for (let i = 1; i < count - 1; i++) {
          const l = rise[i - 1], r = rise[i];
          m[i] = l * r <= 0 ? 0 : 2 * l * r / (l + r);
        }
      } else {
        const diag = new Array(count), rhs = new Array(count), upper = new Array(count);
        diag[0] = 2; upper[0] = 1; rhs[0] = 3 * rise[0];
        for (let i = 1; i < count; i++) {
          const last = i === count - 1, lower = last ? 1 : gap[i];
          const mid = last ? 2 : 2 * (gap[i - 1] + gap[i]);
          const k = lower / diag[i - 1];
          upper[i] = last ? 0 : gap[i - 1];
          diag[i] = mid - k * upper[i - 1];
          rhs[i] = (last ? 3 * rise[i - 1] : 3 * (gap[i] * rise[i - 1] + gap[i - 1] * rise[i])) - k * rhs[i - 1];
        }
        m[count - 1] = rhs[count - 1] / diag[count - 1];
        for (let i = count - 2; i >= 0; i--) m[i] = (rhs[i] - upper[i] * m[i + 1]) / diag[i];
      }
      slopes.push(m);
    }
    return (t) => {
      if (t <= keys[0][0]) return keys[0].slice(1);
      if (t >= keys[count - 1][0]) return keys[count - 1].slice(1);
      let i = 0;
      while (keys[i + 1][0] < t) i++;
      const h = gap[i], s = (t - keys[i][0]) / h, r = 1 - s, out = new Array(columns);
      for (let c = 0; c < columns; c++) {
        out[c] = (1 + 2 * s) * r * r * keys[i][c + 1] + s * r * r * h * slopes[c][i] +
          s * s * (3 - 2 * s) * keys[i + 1][c + 1] - s * s * r * h * slopes[c][i + 1];
      }
      return out;
    };
  }

  /* Rows of the half body, top centre to floor centre. Doubled rows hold an edge; `tight` sets how crisp. */
  const ROW = {top: 0, crown: 1, cant: 2.5, belt: 4.5, shoulder: 6.5, waist: 8, lower: 9.5, rocker: 11.5, under: 13, floor: 14};
  const ROWS = 15;

  function loft(form) {
    const {nose, tail} = form;
    const line = {};
    const steady = new Set(form.steady || ['top', 'cant', 'belt']);
    for (const name of ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker']) line[name] = spline(form[name], steady.has(name));
    const crown = spline(form.crown || [[nose.z, .55, .22], [tail.z, .55, .22]], true);
    const tight = {cant: .22, belt: .22, shoulder: .24, lower: .22, rocker: .16, ...form.tight};
    const tightAt = {};
    for (const key of Object.keys(tight)) {
      if (Array.isArray(tight[key])) {
        const curve = spline(tight[key], true);
        tightAt[key] = (z) => curve(z)[0];
      } else tightAt[key] = () => tight[key];
    }
    const planN = spline(nose.plan), planT = spline(tail.plan), profN = spline(nose.prof), profT = spline(tail.prof);
    const floorLine = Array.isArray(form.floor) ? spline(form.floor, true) : null, inset = form.inset;
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

    function section(z) {
      const top = [0, line.top(z)[0]], cant = line.cant(z), belt = line.belt(z), shoulder = line.shoulder(z);
      const waist = line.waist(z), lower = line.lower(z), rocker = line.rocker(z), arch = crown(z);
      const over = [cant[0] * arch[0], lerp(top[1], cant[1], arch[1])], floorY = floorLine ? floorLine(z)[0] : form.floor ?? .13;
      const under = [inset ? rocker[0] * inset : Math.max(.1, rocker[0] - .14), floorY];
      const pair = (prev, at, next, name) => {
        const t = tightAt[name](z);
        return [mix(at, prev, t), mix(at, next, t)];
      };
      return [top, over, ...pair(over, cant, belt, 'cant'), ...pair(cant, belt, shoulder, 'belt'),
        ...pair(belt, shoulder, waist, 'shoulder'), waist, ...pair(waist, lower, rocker, 'lower'),
        ...pair(lower, rocker, under, 'rocker'), under, [0, floorY]];
    }

    const stations = [];
    const rings = form.rings || [0, .46, .8, .955];
    for (const s of rings) stations.push([nose.z, s, nose.mouth]);
    let z = nose.z + nose.edge;
    const end = tail.z - tail.edge;
    while (z < end - .05) {
      stations.push([z, 1, 0]);
      let near = 9;
      for (const mark of form.dense) near = Math.min(near, Math.abs(mark - z));
      z += lerp(form.near || .062, form.far || .185, smooth(.02, .42, near));
    }
    stations.push([end, 1, 0]);
    for (const s of [...rings].reverse()) stations.push([tail.z, s, tail.mouth]);

    const total = stations.length, wide = ROWS + 2, net = new Float64Array(wide * (total + 2) * 3);
    const put = (r, k, p) => net.set(p, ((k + 1) * wide + r + 1) * 3);
    const get = (r, k) => {
      const o = ((k + 1) * wide + r + 1) * 3;
      return [net[o], net[o + 1], net[o + 2]];
    };
    stations.forEach(([at, s, mouth], k) => {
      const front = 1 - smooth(0, nose.fade || 1, at - nose.z), rear = 1 - smooth(0, tail.fade || .9, tail.z - at);
      const ring = section(clamp(at, nose.z, tail.z));
      if (s < 1) {
        // Relax the edge rows toward an even oval so creases fade out across the end faces.
        const wide = Math.max(...ring.map((q) => q[0])), hi = ring[0][1], lo = ring[ROWS - 1][1], ease = Math.min(1, (1 - s) * 1.9);
        ring.forEach((q, r) => {
          const a = Math.PI * r / (ROWS - 1), sn = Math.sin(a), cs = Math.cos(a), e = Math.sign(cs) * Math.abs(cs) ** .8;
          q[0] = lerp(q[0], wide * sn ** .8, ease);
          q[1] = lerp(q[1], e > 0 ? mouth + (hi - mouth) * e : mouth + (mouth - lo) * e, ease);
        });
      }
      ring.forEach(([x, y], r) => {
        const px = x * s, py = s < 1 ? mouth + (y - mouth) * s : y;
        const dz = front * (planN(px)[0] + profN(py)[0]) - rear * (planT(px)[0] + profT(py)[0]);
        put(r, k, [px, py, at + dz]);
      });
    });
    for (let k = 0; k < total; k++) {
      const a = get(1, k), b = get(ROWS - 2, k);
      put(-1, k, [-a[0], a[1], a[2]]);
      put(ROWS, k, [-b[0], b[1], b[2]]);
    }
    for (let r = -1; r <= ROWS; r++) {
      for (const [k, near] of [[0, 1], [total - 1, total - 2]]) {
        const pole = get(r, k), next = get(r, near);
        put(r, k ? total : -1, [2 * pole[0] - next[0], 2 * pole[1] - next[1], 2 * pole[2] - next[2]]);
      }
    }
    const bu = new Float64Array(4), bv = new Float64Array(4);
    const basis = (t, b) => {
      const r = 1 - t, t2 = t * t, t3 = t2 * t;
      b[0] = r * r * r / 6; b[1] = (3 * t3 - 6 * t2 + 4) / 6; b[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6; b[3] = t3 / 6;
    };
    function at(u, v, out = [0, 0, 0]) {
      const iu = clamp(Math.floor(u), 0, ROWS - 2), iv = clamp(Math.floor(v), 0, total - 2);
      basis(u - iu, bu); basis(v - iv, bv);
      let x = 0, y = 0, w = 0;
      for (let j = 0; j < 4; j++) {
        let o = ((iv + j) * wide + iu) * 3;
        const f = bv[j];
        for (let i = 0; i < 4; i++, o += 3) {
          const g = f * bu[i];
          x += g * net[o]; y += g * net[o + 1]; w += g * net[o + 2];
        }
      }
      out[0] = x; out[1] = y; out[2] = w;
      if (form.sculpt) form.sculpt(out, u, v);
      return out;
    }
    const pa = [0, 0, 0], pb = [0, 0, 0], pc = [0, 0, 0], pd = [0, 0, 0];
    function normal(u, v) {
      const h = .012, vv = clamp(v, .45, total - 1.45);
      at(u - h, vv, pa); at(u + h, vv, pb); at(u, vv - h, pc); at(u, vv + h, pd);
      return unit(cross([pd[0] - pc[0], pd[1] - pc[1], pd[2] - pc[2]], [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]));
    }
    return {at, normal, stations, total, form};
  }

  // Closed outline with rounded corners [a, b, radius], or an open path. Returns a signed distance.
  function outline(points, round = .02, open = false) {
    const xs = [], ys = [], count = points.length;
    points.forEach((p, i) => {
      const r = p[2] ?? round;
      if (r <= 0 || (open && (i === 0 || i === count - 1))) { xs.push(p[0]); ys.push(p[1]); return; }
      const a = points[(i + count - 1) % count], b = points[(i + 1) % count];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const cut = Math.min(r, la * .48, lb * .48), steps = Math.max(4, Math.min(12, Math.round(3 + cut * 60)));
      const s = [p[0] + (a[0] - p[0]) * cut / la, p[1] + (a[1] - p[1]) * cut / la];
      const e = [p[0] + (b[0] - p[0]) * cut / lb, p[1] + (b[1] - p[1]) * cut / lb];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, q = 1 - t;
        xs.push(q * q * s[0] + 2 * q * t * p[0] + t * t * e[0]);
        ys.push(q * q * s[1] + 2 * q * t * p[1] + t * t * e[1]);
      }
    });
    const n = xs.length, last = open ? n - 1 : n;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const seg = new Float64Array(last * 5);
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n, ex = xs[j] - xs[i], ey = ys[j] - ys[i];
      seg.set([xs[i], ys[i], ex, ey, 1 / (ex * ex + ey * ey || 1)], i * 5);
    }
    return (a, b) => {
      const ox = a < x0 ? x0 - a : a > x1 ? a - x1 : 0, oy = b < y0 ? y0 - b : b > y1 ? b - y1 : 0;
      if (ox + oy > .09) return ox + oy;
      let best = 1e9, inside = false, side = 1;
      for (let o = 0; o < seg.length; o += 5) {
        const ex = seg[o + 2], ey = seg[o + 3], wx = a - seg[o], wy = b - seg[o + 1];
        let t = (wx * ex + wy * ey) * seg[o + 4];
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = wx - ex * t, dy = wy - ey * t, d = dx * dx + dy * dy;
        if (d < best) { best = d; side = ex * wy - ey * wx < 0 ? -1 : 1; }
        if ((wy < 0) !== (wy < ey) && wx < ex * wy / ey) inside = !inside;
      }
      const d = Math.sqrt(best);
      return open ? side * d : inside ? -d : d;
    };
  }

  const VIEWS = {
    side: {at: (p) => [p[2], p[1]], u: [2.2, 12.6]},
    top: {at: (p) => [p[0], p[2]], u: [-1, 6.9]},
    front: {at: (p) => [p[0], p[1]], z: [-9, -1.15]},
    rear: {at: (p) => [p[0], p[1]], z: [1.05, 9]}
  };

  class Skin {
    constructor(surface, quality = 1) {
      this.s = surface; this.u = []; this.v = []; this.p = []; this.t = []; this.tag = []; this.nor = [];
      const spans = [2, 2, 2, 2, 2, 2, 2, 4, 4, 3, 2, 1, 1, 1], us = [], vs = [];
      spans.forEach((n, i) => {
        const steps = Math.max(1, Math.round(n * quality));
        for (let k = 0; k < steps; k++) us.push(i + k / steps);
      });
      us.push(ROWS - 1);
      for (let k = 0; k < surface.total - 1; k++) {
        const cap = surface.stations[k][1] < 1 || surface.stations[k + 1][1] < 1;
        const len = cap ? .11 : Math.abs(surface.stations[k + 1][0] - surface.stations[k][0]);
        const mid = (surface.stations[k + 1][0] + surface.stations[k][0]) / 2, fine = (surface.form.fine || []).some(([a, b]) => mid > a && mid < b);
        const steps = Math.max(1, Math.round(len / (fine ? .046 : .085) * quality));
        for (let j = 0; j < steps; j++) vs.push(k + j / steps);
      }
      vs.push(surface.total - 1);
      for (const v of vs) for (const u of us) this.vert(u, v);
      const w = us.length;
      for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < w - 1; i++) {
        const a = j * w + i, b = a + 1, c = a + w + 1, d = a + w;
        if (this.span(a, c) < this.span(b, d)) this.tri(a, d, c), this.tri(a, c, b);
        else this.tri(a, d, b), this.tri(b, d, c);
      }
    }
    vert(u, v) {
      this.u.push(u); this.v.push(v); this.p.push(this.s.at(u, v));
      return this.u.length - 1;
    }
    // Every pole vertex shares one point, so an edge leaving it keeps the other end's u and never cracks.
    blend(a, b, t) {
      const last = this.s.total - 1, pole = (i) => this.v[i] === 0 || this.v[i] === last;
      const ua = pole(a) ? this.u[b] : this.u[a], ub = pole(b) ? this.u[a] : this.u[b];
      return [lerp(ua, ub, t), lerp(this.v[a], this.v[b], t)];
    }
    tri(a, b, c, tag = 'body') {
      const p = this.p, area = cross(sub(p[b], p[a]), sub(p[c], p[a]));
      if (Math.hypot(...area) < 1e-9) return;
      this.t.push([a, b, c]); this.tag.push(tag);
    }
    span(a, b) {
      const p = this.p[a], q = this.p[b];
      return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    }
    normal(i) { return this.nor[i] || (this.nor[i] = this.s.normal(this.u[i], this.v[i])); }
    field(view, points, options = {}) {
      const base = VIEWS[view], sdf = outline(points, options.round, options.open);
      const u = options.u || base.u || [-1, 99], z = options.z || base.z || [-9, 9], x = options.x || [-1, 9], y = options.y || [-1, 9];
      return {d: new Float64Array(this.p.length * 2 + 4096).fill(Infinity), view, at: base.at, sdf, raw: (p) => { const q = base.at(p); return sdf(q[0], q[1]); },
        ok: (p, uu) => uu >= u[0] && uu <= u[1] && p[2] >= z[0] && p[2] <= z[1] && p[0] >= x[0] && p[0] <= x[1] && p[1] >= y[0] && p[1] <= y[1]};
    }
    dist(f, i) {
      if (i >= f.d.length) {
        const more = new Float64Array(i * 2).fill(Infinity);
        more.set(f.d); f.d = more;
      }
      let d = f.d[i];
      if (d === Infinity) d = f.d[i] = f.ok(this.p[i], this.u[i]) ? f.raw(this.p[i]) : NaN;
      return d;
    }
    // Split only where the outline bends away from a straight cut, so long shut lines stay cheap.
    refine(f, size, levels = [0]) {
      const slack = size * .055, reach = size * 9, first = levels[0], second = levels[levels.length - 1];
      const near = (d) => Math.abs(d - first) < reach || Math.abs(d - second) < reach;
      const crosses = (da, db, l, w) => (da - l) * (db - l) < 0 || Math.min(Math.abs(da - l), Math.abs(db - l)) < w;
      // Only the triangles around the outline are ever looked at again.
      let live = [];
      for (let k = 0; k < this.t.length; k++) {
        const t = this.t[k], da = this.dist(f, t[0]), db = this.dist(f, t[1]), dc = this.dist(f, t[2]);
        if (da === da && db === db && dc === dc && (near(da) || near(db) || near(dc))) live.push(k);
      }
      for (let pass = 0; pass < 6 && live.length; pass++) {
        const marks = new Map(), next = [];
        const need = (a, b) => {
          const key = a < b ? a * 2097152 + b : b * 2097152 + a;
          let mid = marks.get(key);
          if (mid !== undefined) return mid;
          mid = -1;
          const da = this.dist(f, a), db = this.dist(f, b), len = this.span(a, b);
          if (len > size * .32 && Math.abs(da - db) < len * 1.3 + 1e-4 && (crosses(da, db, first, len * .6) || crosses(da, db, second, len * .6))) {
            const m = this.vert(...this.blend(a, b, .5)), d = this.dist(f, m);
            if (d === d && Math.abs(d - (da + db) / 2) > slack) mid = m;
            else { this.u.pop(); this.v.pop(); this.p.pop(); f.d[m] = Infinity; }
          }
          marks.set(key, mid);
          return mid;
        };
        for (const k of live) {
          const [a, b, c] = this.t[k], g = this.tag[k], m = [need(a, b), need(b, c), need(c, a)], n = (m[0] >= 0) + (m[1] >= 0) + (m[2] >= 0);
          if (!n) continue;
          const from = this.t.length;
          if (n === 3) {
            this.tri(a, m[0], m[2], g); this.tri(m[0], b, m[1], g); this.tri(m[2], m[1], c, g); this.tri(m[0], m[1], m[2], g);
          } else {
            let [p, q, r] = [a, b, c], [x, y, w] = m;
            while (n === 1 ? x < 0 : w >= 0) { [p, q, r] = [q, r, p]; [x, y, w] = [y, w, x]; }
            if (n === 1) { this.tri(p, x, r, g); this.tri(x, q, r, g); }
            else {
              this.tri(x, q, y, g);
              if (this.span(p, y) < this.span(x, r)) { this.tri(p, x, y, g); this.tri(p, y, r, g); }
              else { this.tri(p, x, r, g); this.tri(x, y, r, g); }
            }
          }
          this.swap(k, from);
          if (this.t[k]) next.push(k);
          for (let j = from; j < this.t.length; j++) next.push(j);
        }
        live = next.filter((k) => this.t[k] && this.t[k].some((i) => { const d = this.dist(f, i); return d === d && near(d); }) && this.t[k].every((i) => { const d = this.dist(f, i); return d === d; }));
      }
      this.sweep();
    }
    // The first piece of a split triangle takes its place; the rest stay at the end of the list.
    swap(k, from) {
      if (this.t.length > from) { this.t[k] = this.t.pop(); this.tag[k] = this.tag.pop(); }
      else { this.t[k] = null; this.holes = true; }
    }
    sweep() {
      if (!this.holes) return;
      this.tag = this.tag.filter((_, k) => this.t[k]); this.t = this.t.filter(Boolean); this.holes = false;
    }
    slice(f, level = 0) {
      const mids = new Map(), eps = .00025;
      const val = (i) => { const x = this.dist(f, i) - level; return Math.abs(x) < eps ? 0 : x; };
      const cut = (a, b) => {
        const [i, j] = a < b ? [a, b] : [b, a], key = i * 2097152 + j;
        if (mids.has(key)) return mids.get(key);
        let lo = 0, hi = 1, fl = val(i), fh = val(j), t = .5;
        const q = [0, 0, 0];
        for (let k = 0; k < 5; k++) {
          t = clamp((lo * fh - hi * fl) / (fh - fl), lo + (hi - lo) * .04, hi - (hi - lo) * .04);
          this.s.at(...this.blend(i, j, t), q);
          const g = f.raw(q) - level;
          if (Math.abs(g) < eps * .4) break;
          if (g * fl > 0) { lo = t; fl = g; } else { hi = t; fh = g; }
        }
        const m = this.vert(...this.blend(i, j, t));
        this.dist(f, m); f.d[m] = level; mids.set(key, m);
        return m;
      };
      for (let k = 0, all = this.t.length; k < all; k++) {
        const tri = this.t[k], g = this.tag[k], d0 = val(tri[0]), d1 = val(tri[1]), d2 = val(tri[2]);
        const lo = d0 < d1 ? (d0 < d2 ? d0 : d2) : d1 < d2 ? d1 : d2, hi = d0 > d1 ? (d0 > d2 ? d0 : d2) : d1 > d2 ? d1 : d2;
        if (d0 !== d0 || d1 !== d1 || d2 !== d2 || lo >= 0 || hi <= 0 || hi - lo > 1.3 * Math.max(this.span(tri[0], tri[1]), this.span(tri[1], tri[2]), this.span(tri[2], tri[0])) + 1e-4) continue;
        const from = this.t.length;
        const d = [d0, d1, d2];
        const pos = [], neg = [];
        for (let e = 0; e < 3; e++) {
          const a = tri[e], b = tri[(e + 1) % 3], da = d[e], db = d[(e + 1) % 3];
          if (da >= 0) pos.push(a);
          if (da <= 0) neg.push(a);
          if (da * db < 0) { const m = cut(a, b); pos.push(m); neg.push(m); }
        }
        for (const loop of [pos, neg]) {
          if (loop.length === 3) this.tri(...loop, g);
          else if (loop.length === 4) {
            const [a, b, c, e] = loop;
            if (this.span(a, c) < this.span(b, e)) { this.tri(a, b, c, g); this.tri(a, c, e, g); }
            else { this.tri(a, b, e, g); this.tri(b, c, e, g); }
          }
        }
        this.swap(k, from);
      }
      this.sweep();
    }
    mark(f, lo, hi, tag, only) {
      const eps = .0007;
      for (let k = 0; k < this.t.length; k++) {
        const tri = this.t[k], a = this.dist(f, tri[0]);
        if (!(a >= lo - eps && a <= hi + eps)) continue;
        const b = this.dist(f, tri[1]), c = this.dist(f, tri[2]);
        if (b >= lo - eps && b <= hi + eps && c >= lo - eps && c <= hi + eps && !(only && !only.includes(this.tag[k]))) this.tag[k] = tag;
      }
    }
    // Surface point under a drawing coordinate, found on the mesh and polished on the spline.
    onto(view, a, b, options = {}) {
      const base = VIEWS[view], u = options.u || base.u || [-1, 99], z = options.z || base.z || [-9, 9];
      const key = view + u + '/' + z, looks = this.looks || (this.looks = new Map());
      let flat = looks.get(key);
      if (!flat) {
        const limit = this.baseCount || (this.baseCount = this.u.length), list = [];
        for (let i = 0; i < limit; i++) {
          const p = this.p[i];
          if (this.u[i] >= u[0] && this.u[i] <= u[1] && p[2] >= z[0] && p[2] <= z[1]) list.push(...base.at(p), i);
        }
        looks.set(key, flat = new Float64Array(list));
      }
      let best = 1e9, id = 0;
      for (let i = 0; i < flat.length; i += 3) {
        const da = flat[i] - a, db = flat[i + 1] - b, d = da * da + db * db;
        if (d < best) { best = d; id = flat[i + 2]; }
      }
      let uu = this.u[id], vv = this.v[id];
      const h = .01, top = this.s.total - 1.02;
      for (let k = 0; k < 7; k++) {
        const q = base.at(this.s.at(uu, vv)), qu = base.at(this.s.at(uu + h, vv)), qv = base.at(this.s.at(uu, vv + h));
        const j0 = (qu[0] - q[0]) / h, j1 = (qv[0] - q[0]) / h, j2 = (qu[1] - q[1]) / h, j3 = (qv[1] - q[1]) / h;
        const det = j0 * j3 - j1 * j2;
        if (Math.abs(det) < 1e-9) break;
        const ea = a - q[0], eb = b - q[1];
        uu = clamp(uu + clamp((ea * j3 - eb * j1) / det, -.5, .5), 0, ROWS - 1);
        vv = clamp(vv + clamp((eb * j0 - ea * j2) / det, -.5, .5), .02, top);
      }
      return {p: this.s.at(uu, vv), n: this.s.normal(uu, vv)};
    }
  }

  const linear = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
    });
  };
  // Finish = [batch, colour, roughness, metalness, opacity].
  const FINISH = {
    paint: ['paint', '#ffffff', 1, 1], second: ['second', '#ffffff', 1, 1], coat: ['coat', '#f1efe9', 1, 1], ink: ['coat', '#0c0e12', 1, 1],
    print: ['decal', '#f4f2ec', .3, 0], printink: ['decal', '#0b0d10', .3, 0], number: ['number', '#ffffff', .3, 0], tread: ['tyre', '#ffffff', 1, 0],
    mag: ['trim', '#868c93', .34, .85], foam: ['trim', '#15181d', .95, 0], titan: ['trim', '#8f8a86', .28, .95], heat: ['trim', '#6a5a58', .25, 1], gold: ['trim', '#b98a3a', .25, 1], red: ['trim', '#c81f1c', .4, .1], plank: ['trim', '#3a2f25', .8, 0], wire: ['trim', '#d8dbde', .25, .9], under: ['trim', '#0b0c0e', .8, 0], seam: ['trim', '#050607', .85, 0],
    gloss: ['trim', '#08090b', .12, .1], black: ['trim', '#111316', .55, .1], mesh: ['trim', '#08090a', .7, .3],
    carbon: ['trim', '#17191c', 2.3, .2], satinblack: ['trim', '#0e1013', .42, .1], tub: ['trim', '#101215', 2.5, .1], liner: ['trim', '#060708', .95, 0], rubber: ['trim', '#131416', .82, 0],
    tyre: ['trim', '#1b1c1f', .72, 0], chrome: ['trim', '#e6eaee', .08, 1], satin: ['trim', '#aeb6bd', .3, .95],
    alloy: ['trim', '#b9c0c7', .24, .92], gun: ['trim', '#3b4046', .3, .85], dark: ['trim', '#1c1f23', .32, .75],
    bronze: ['trim', '#8a6237', .3, .9], disc: ['trim', '#8d9297', .3, .95], exhaust: ['trim', '#c9cdd1', .16, 1], soot: ['trim', '#040404', .95, 0],
    lampbox: ['trim', '#15181c', .22, .6], reflector: ['trim', '#dfe6ec', .1, 1], lens: ['glass', '#1d2328', .03, 0, .16],
    ruby: ['glass', '#5a0408', .05, 0, .62], glass: ['glass', '#0b1114', .03, 0, .62], shade: ['glass', '#07090b', .03, 0, .82], screen: ['glass', '#101a1e', .03, 0, .42],
    cabin: ['trim', '#15171a', .86, 0], cloth: ['trim', '#23262b', .92, 0], leather: ['trim', '#5b2f20', .58, 0], cream: ['trim', '#b7a68c', .62, 0],
    white: ['trim', '#e8e8e4', .3, 0], drl: ['headlight', '#eef6ff', 1, 0], beam: ['headlight', '#fff6e4', 1, 0], amber: ['headlight', '#ff9a35', 1, 0],
    helmet: ['driver', '#eceae4', .22, 0], visor: ['driver', '#0a0c10', .06, .3], suit: ['driver', '#1d232c', .9, 0], accent: ['driver', '#ff7a2f', .4, 0],
    tail: ['taillight', '#ff1a1c', 1, 0], tailsoft: ['taillight', '#8e0d10', 1, 0]
  };
  const palette = new Map();
  function finish(style) {
    if (typeof style !== 'string') return style;
    let f = palette.get(style);
    if (!f) {
      const [name, tint] = style.split('#'), base = FINISH[name || 'black'];
      const [batch, hex, rough, metal, alpha = 1] = base;
      f = {batch, c: linear(tint ? '#' + tint : hex), r: rough, m: metal, a: alpha};
      palette.set(style, f);
    }
    return f;
  }

  const UV = new Set(['decal', 'number', 'tyre']);
  class Assembly {
    constructor(quality = 1) { this.batches = new Map(); this.q = quality; }
    seg(n, least = 5) { return Math.max(least, Math.round(n * (this.q < 1 ? Math.sqrt(this.q) : 1))); }
    batch(name) {
      let b = this.batches.get(name);
      if (!b) this.batches.set(name, b = {p: [], n: [], c: [], f: [], i: [], t: UV.has(name) ? [] : null});
      return b;
    }
    vertex(f, p, n, shade = 1, uv = null) {
      const b = this.batch(f.batch);
      b.p.push(p[0], p[1], p[2]); b.n.push(n[0], n[1], n[2]);
      b.c.push(f.c[0] * shade, f.c[1] * shade, f.c[2] * shade, f.a); b.f.push(f.r, f.m);
      if (b.t) b.t.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
      return b.p.length / 3 - 1;
    }
    // Faces with a crease angle: shallow edges shade smooth, hard edges stay hard.
    solid(verts, faces, style, {crease = 38, both = false, at = null, flip = false} = {}) {
      const f = finish(style), pts = at ? verts.map(at) : verts, limit = Math.cos(crease * Math.PI / 180);
      const normals = faces.map((face) => {
        let n = [0, 0, 0];
        for (let k = 1; k < face.length - 1; k++) {
          const a = cross(sub(pts[face[k]], pts[face[0]]), sub(pts[face[k + 1]], pts[face[0]]));
          n = [n[0] + a[0], n[1] + a[1], n[2] + a[2]];
        }
        return flip ? [-n[0], -n[1], -n[2]] : n;
      });
      const units = normals.map(unit), users = pts.map(() => []);
      faces.forEach((face, k) => face.forEach((i) => users[i].push(k)));
      const weld = new Map();
      for (const s of both ? [1, -1] : [1]) {
        weld.clear();
        const target = this.batch(f.batch);
        faces.forEach((face, k) => {
          const ids = face.map((i) => {
            let n = [0, 0, 0];
            for (const other of users[i]) if (dot(units[other], units[k]) >= limit) {
              const m = normals[other];
              n = [n[0] + m[0], n[1] + m[1], n[2] + m[2]];
            }
            n = unit(n);
            const key = ((i * 128 + Math.round(n[0] * 60) + 64) * 128 + Math.round(n[1] * 60) + 64) * 128 + Math.round(n[2] * 60) + 64;
            let id = weld.get(key);
            if (id === undefined) weld.set(key, id = this.vertex(f, [pts[i][0] * s, pts[i][1], pts[i][2]], [n[0] * s, n[1], n[2]]));
            return id;
          });
          for (let j = 1; j < ids.length - 1; j++) {
            const order = (s < 0) !== flip ? [ids[0], ids[j + 1], ids[j]] : [ids[0], ids[j], ids[j + 1]];
            target.i.push(...order);
          }
        });
      }
    }
    box(c, size, style, options = {}) {
      const [w, h, l] = size.map((v) => v / 2), b = Math.min(options.bevel ?? .006, w * .9, h * .9, l * .9);
      const verts = [], faces = [], id = new Map();
      const push = (x, y, z) => {
        const key = x + ',' + y + ',' + z;
        if (!id.has(key)) { id.set(key, verts.length); verts.push([x, y, z]); }
        return id.get(key);
      };
      const corner = (sx, sy, sz, axis) => push(sx * (axis === 0 ? w : w - b), sy * (axis === 1 ? h : h - b), sz * (axis === 2 ? l : l - b));
      const outward = (face, dir) => {
        const n = cross(sub(verts[face[1]], verts[face[0]]), sub(verts[face[2]], verts[face[0]]));
        faces.push(dot(n, dir) < 0 ? face.reverse() : face);
      };
      for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => {
          const v = [0, 0, 0]; v[axis] = s; v[(axis + 1) % 3] = a; v[(axis + 2) % 3] = d;
          return corner(v[0], v[1], v[2], axis);
        });
        const dir = [0, 0, 0]; dir[axis] = s;
        outward(q, dir);
      }
      for (let axis = 0; axis < 3; axis++) for (const a of [-1, 1]) for (const d of [-1, 1]) {
        const e = (axis + 1) % 3, g = (axis + 2) % 3;
        const v = (t, ax) => { const o = [0, 0, 0]; o[axis] = t; o[e] = a; o[g] = d; return corner(o[0], o[1], o[2], ax); };
        const dir = [0, 0, 0]; dir[e] = a; dir[g] = d;
        outward([v(-1, e), v(1, e), v(1, g), v(-1, g)], dir);
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1])
        outward([corner(x, y, z, 0), corner(x, y, z, 1), corner(x, y, z, 2)], [x, y, z]);
      this.solid(verts, faces, style, {crease: 20, ...options, at: place(c, options.rot, options.at)});
    }
    // Superellipsoid: seats, mirrors, helmets. `power` 2 is round, 5 is a soft box.
    blob(c, size, style, options = {}) {
      const {power = 3, segs = 18, rows = 10, shape} = options, verts = [], faces = [];
      const bend = (t) => Math.sign(t) * Math.abs(t) ** (2 / power);
      for (let j = 0; j <= rows; j++) for (let i = 0; i < segs; i++) {
        const a = TAU * i / segs, e = Math.PI * (j / rows - .5), ce = Math.cos(e);
        const p = [bend(Math.cos(a)) * bend(ce) * size[0] / 2, bend(Math.sin(e)) * size[1] / 2, bend(Math.sin(a)) * bend(ce) * size[2] / 2];
        verts.push(shape ? shape(p) : p);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) {
        const n = (i + 1) % segs, a = j * segs + i, b = j * segs + n;
        faces.push([a, a + segs, b + segs, b]);
      }
      this.solid(verts, faces, style, {crease: 70, ...options, at: place(c, options.rot, options.at)});
    }
    tube(path, radius, style, options = {}) {
      const {n = 7, closed = false, squash = 1} = options, verts = [], faces = [], m = path.length;
      let up = options.up || null;
      const rings = path.map((p, i) => {
        const a = path[closed ? (i + m - 1) % m : Math.max(0, i - 1)], b = path[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
        const t = unit(sub(b, a));
        if (!up) up = Math.abs(t[1]) > .9 ? [0, 0, 1] : [0, 1, 0];
        const x = unit(cross(up, t)), y = unit(cross(t, x)), r = typeof radius === 'function' ? radius(i / (m - 1)) : radius;
        if (!options.up) up = y;
        return Array.from({length: n}, (_, k) => {
          const w = TAU * (k + .5) / n, cx = Math.cos(w) * r, cy = Math.sin(w) * r * squash;
          verts.push([p[0] + x[0] * cx + y[0] * cy, p[1] + x[1] * cx + y[1] * cy, p[2] + x[2] * cx + y[2] * cy]);
          return verts.length - 1;
        });
      });
      const last = closed ? m : m - 1;
      for (let i = 0; i < last; i++) for (let k = 0; k < n; k++) {
        const a = rings[i], b = rings[(i + 1) % m], q = (k + 1) % n;
        faces.push([a[k], a[q], b[q], b[k]]);
      }
      if (!closed) { faces.push([...rings[0]].reverse()); faces.push([...rings[m - 1]]); }
      this.solid(verts, faces, style, {crease: 62, ...options});
    }
    // Profile [axial, radius] revolved about X. Used for tyres, rims, discs and pipes.
    lathe(profile, segs, style, options = {}) {
      const verts = [], faces = [], m = profile.length, arc = options.arc || TAU, full = !options.arc, cols = full ? segs : segs + 1;
      for (let i = 0; i < cols; i++) {
        const a = arc * i / segs + (options.from || 0), c = Math.cos(a), s = Math.sin(a);
        for (const [x, r] of profile) verts.push([x, r * c, r * s]);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * m, b = ((i + 1) % cols) * m;
        for (let k = 0; k < m - 1; k++) {
          if (profile[k][1] === 0) faces.push([a + k, a + k + 1, b + k + 1]);
          else if (profile[k + 1][1] === 0) faces.push([a + k, a + k + 1, b + k]);
          else faces.push([a + k, a + k + 1, b + k + 1, b + k]);
        }
      }
      this.solid(verts, faces, style, {crease: 34, ...options, at: place([0, 0, 0], null, options.at)});
    }
    // Ordered rings of equal length, skinned together and capped.
    rings(rings, style, options = {}) {
      const verts = [], faces = [], n = rings[0].length;
      const ids = rings.map((ring) => ring.map((p) => { verts.push(p); return verts.length - 1; }));
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) {
        if (options.sheet && k === n - 1) continue;
        const q = (k + 1) % n;
        faces.push([ids[i][k], ids[i][q], ids[i + 1][q], ids[i + 1][k]]);
      }
      if (options.strip) for (const [ring, back] of [[ids[0], true], [ids[rings.length - 1], false]]) for (let k = 0; k < n / 2 - 1; k++) {
        const quad = [ring[k], ring[k + 1], ring[n - 2 - k], ring[n - 1 - k]];
        faces.push(back ? quad.reverse() : quad);
      }
      else if (!options.sheet) { faces.push([...ids[0]].reverse()); faces.push([...ids[rings.length - 1]]); }
      let flip = options.flip || false;
      if (!options.sheet) {
        // A closed skin knows its own outside: signed volume settles the winding.
        let volume = 0;
        for (const face of faces) for (let k = 1; k < face.length - 1; k++) volume += dot(sub(verts[face[0]], verts[0]), cross(sub(verts[face[k]], verts[0]), sub(verts[face[k + 1]], verts[0])));
        flip = volume < 0;
      }
      this.solid(verts, faces, style, {...options, flip});
    }
    /* Aerofoil lofted along a bent span. Keys: [t, x, y, z, chord, angle, roll, thickness, camber]; x/y/z is the
       leading edge, angle lifts the trailing edge, roll turns the span. Returns a sampler for lettering. */
    foil(keys, style, options = {}) {
      const curve = spline(keys, options.steady ?? true), t0 = keys[0][0], t1 = keys[keys.length - 1][0], RAD = Math.PI / 180;
      const span = this.seg(options.span || 18, 4), half = this.seg(options.half || 9, 5), list = [];
      const section = (c, side, thick, camber) => {
        const yt = 5 * thick * (.2969 * Math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1015 * c ** 4) + .0012;
        return -4 * camber * c * (1 - c) + side * yt;
      };
      const point = (t, c, side) => {
        const [x, y, z, chord, angle, roll, thick, camber] = curve(t), a = angle * RAD, w = roll * RAD;
        const v = section(c, side, thick, camber) * chord, l = c * chord, ca = Math.cos(a), sa = Math.sin(a);
        const up = v * ca + l * sa, back = l * ca - v * sa;
        return [x - Math.sin(w) * up, y + Math.cos(w) * up, z + back];
      };
      for (let k = 0; k <= half; k++) list.push([.5 + .5 * Math.cos(Math.PI * k / half), 1]);
      for (let k = half; k >= 0; k--) list.push([.5 + .5 * Math.cos(Math.PI * k / half), -1]);
      const cuts = options.cuts || Array.from({length: span + 1}, (_, i) => lerp(t0, t1, i / span));
      this.rings(cuts.map((t) => list.map(([c, side]) => point(t, c, side))), style, {crease: 40, both: true, flip: true, ...options, strip: true});
      const normal = (t, c, side) => {
        const e = .01, a = point(t - e, c, side), b = point(t + e, c, side), p = point(t, Math.max(0, c - e), side), q = point(t, c + e, side);
        const n = unit(cross(sub(q, p), sub(b, a)));
        return side > 0 ? n : n.map((v) => -v);
      };
      return {point, normal, t0, t1, on: (t, c, side = 1) => ({p: point(t, c, side), n: normal(t, c, side)}),
        // Spanwise lookup by x, valid on the flat middle of a wing.
        byX(x, c, side = 1) {
          let lo = t0, hi = t1;
          for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (curve(m)[0] < Math.abs(x)) lo = m; else hi = m; }
          const q = this.on(lo, c, side);
          return x < 0 ? {p: [-q.p[0], q.p[1], q.p[2]], n: [-q.n[0], q.n[1], q.n[2]]} : q;
        }};
    }
    // Curved panel with real thickness from a surface function f(u, v).
    sheet(f, nu, nv, thick, style, options = {}) {
      const rings = [], e = .004;
      nu = this.seg(nu, 2); nv = this.seg(nv, 2);
      for (let i = 0; i <= nu; i++) {
        const near = [], far = [];
        for (let j = 0; j <= nv; j++) {
          const u = i / nu, v = j / nv, p = f(u, v);
          const n = unit(cross(sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)))));
          const t = typeof thick === 'function' ? thick(u, v) : thick;
          near.push(along(p, n, t / 2)); far.push(along(p, n, -t / 2));
        }
        rings.push([...near, ...far.reverse()]);
      }
      this.rings(rings, style, {crease: 40, ...options, strip: true});
      return f;
    }
    // Streamlined link between two points: chord runs with the airflow (Z).
    strut(a, b, chord, thick, style, options = {}) {
      const t = unit(sub(b, a)), flow = unit(sub([0, 0, 1], along([0, 0, 0], t, t[2]))), up = unit(cross(flow, t)), n = this.seg(options.n || 12, 6), rings = [];
      for (const k of options.cuts || [0, 1]) {
        const c = along(a, sub(b, a), k), g = options.taper ? options.taper(k) : 1;
        rings.push(Array.from({length: n}, (_, i) => {
          const w = TAU * i / n, l = Math.cos(w) * chord / 2 * g, h = Math.sin(w) * thick / 2 * (1 - .55 * Math.cos(w)) * g;
          return along(along(c, flow, l), up, h);
        }));
      }
      this.rings(rings, style, {crease: 60, both: true, ...options});
    }
    // Lettering laid on any surface. f(u, v) gives {p, n}; u reads left to right, v top to bottom.
    patch(f, rect, style, options = {}) {
      const g = finish(style), nu = options.nu || 10, nv = options.nv || 4, ids = [], pts = [], lift = options.lift ?? .0016, b = this.batch(g.batch);
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const q = f(i / nu, j / nv), p = along(q.p, q.n, lift);
        pts.push([p, q.n]);
        ids.push(this.vertex(g, p, q.n, 1, [rect[0] + rect[2] * i / nu, 1 - rect[1] - rect[3] * j / nv]));
      }
      const w = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * w + i, c = a + 1, d = a + w, e = d + 1;
        const out = dot(cross(sub(pts[c][0], pts[a][0]), sub(pts[d][0], pts[a][0])), pts[a][1]) > 0;
        if (out) b.i.push(ids[a], ids[c], ids[d], ids[c], ids[e], ids[d]); else b.i.push(ids[a], ids[d], ids[c], ids[c], ids[d], ids[e]);
      }
    }
    // Tyre carcass with texture coordinates: u runs round the tyre, v from outer bead over the tread to inner bead.
    tyre(profile, segs, turns = 2) {
      const f = finish('tread'), b = this.batch(f.batch), m = profile.length, base = b.p.length / 3, nrm = profile.map((_, k) => {
        const a = profile[Math.max(0, k - 1)], c = profile[Math.min(m - 1, k + 1)], dx = c[0] - a[0], dr = c[1] - a[1], l = Math.hypot(dx, dr) || 1;
        return [dr / l, -dx / l];
      });
      for (let i = 0; i <= segs; i++) {
        const a = TAU * i / segs, c = Math.cos(a), s = Math.sin(a);
        profile.forEach(([x, r, v], k) => this.vertex(f, [x, r * c, r * s], [nrm[k][0], nrm[k][1] * c, nrm[k][1] * s], 1, [i / segs * turns, 1 - v]));
      }
      for (let i = 0; i < segs; i++) for (let k = 0; k < m - 1; k++) {
        const a = base + i * m + k, d = a + m;
        b.i.push(a, a + 1, d + 1, a, d + 1, d);
      }
    }
    // Soft occlusion from a blurred voxel grid of everything built so far.
    occlude(extra = [], cell = .045) {
      const solid = [...this.batches].filter(([name]) => name !== 'glass' && name !== 'decal' && name !== 'number'), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      const all = [...solid.map(([, b]) => [b, [0, 0, 0], 1]), ...extra];
      for (const [b, o, s] of all) for (let i = 0; i < b.p.length; i += 3) for (let k = 0; k < 3; k++) {
        const v = (k ? b.p[i + k] : b.p[i] * s) + o[k];
        if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v;
      }
      const pad = 3, dim = lo.map((v, k) => Math.ceil((hi[k] - v) / cell) + pad * 2 + 1), [nx, ny, nz] = dim, org = lo.map((v) => v - pad * cell);
      let grid = new Float32Array(nx * ny * nz);
      for (const [b, o, s] of all) for (let i = 0; i < b.i.length; i += 3) {
        const a = b.i[i] * 3, c = b.i[i + 1] * 3, d = b.i[i + 2] * 3, p = b.p;
        const len = Math.max(Math.abs(p[a] - p[c]), Math.abs(p[a + 1] - p[c + 1]), Math.abs(p[a + 2] - p[c + 2]), Math.abs(p[a] - p[d]), Math.abs(p[a + 1] - p[d + 1]), Math.abs(p[a + 2] - p[d + 2]), Math.abs(p[c] - p[d]), Math.abs(p[c + 2] - p[d + 2]));
        const n = Math.max(1, Math.ceil(len / cell * 1.2));
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
          const e = u / n, g = v / n, h = 1 - e - g;
          const x = (p[a] * h + p[c] * e + p[d] * g) * s + o[0], y = p[a + 1] * h + p[c + 1] * e + p[d + 1] * g + o[1], z = p[a + 2] * h + p[c + 2] * e + p[d + 2] * g + o[2];
          grid[(Math.floor((z - org[2]) / cell) * ny + Math.floor((y - org[1]) / cell)) * nx + Math.floor((x - org[0]) / cell)] = 1;
        }
      }
      const blur = (src, w, h, l) => {
        for (const [step, count] of [[1, w], [w, h], [w * h, l]]) {
          const dst = new Float32Array(src.length);
          for (let row = 0; row < src.length; row += step * count) for (let at = 0; at < count; at++) {
            const from = row + at * step, back = at > 0 ? step : 0, on = at < count - 1 ? step : 0;
            for (let i = from; i < from + step; i++) dst[i] = src[i] * .5 + (back ? src[i - back] * .25 : 0) + (on ? src[i + on] * .25 : 0);
          }
          src = dst;
        }
        return src;
      };
      grid = blur(grid, nx, ny, nz);
      const mx = (nx >> 1) + 1, my = (ny >> 1) + 1, mz = (nz >> 1) + 1;
      let wide = new Float32Array(mx * my * mz);
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) wide[((z >> 1) * my + (y >> 1)) * mx + (x >> 1)] += grid[(z * ny + y) * nx + x] / 5;
      wide = blur(wide, mx, my, mz);
      const ox = org[0], oy = org[1], oz = org[2];
      const look = (g, w, h, l, size, px, py, pz) => {
        const x = (px - ox) / size - .5, y = (py - oy) / size - .5, z = (pz - oz) / size - .5;
        const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
        if (i < 0 || j < 0 || k < 0 || i >= w - 1 || j >= h - 1 || k >= l - 1) return 0;
        const o = (k * h + j) * w + i, r = o + w * h;
        const a = g[o], b = g[o + 1], c = g[o + w], d = g[o + w + 1], e = g[r], f = g[r + 1], m = g[r + w], n = g[r + w + 1];
        if (a + b + c + d + e + f + m + n === 0) return 0;
        const u = x - i, v = y - j, t = z - k, q = 1 - u, s = 1 - v;
        return ((a * q + b * u) * s + (c * q + d * u) * v) * (1 - t) + ((e * q + f * u) * s + (m * q + n * u) * v) * t;
      };
      const RAYS = [[0, 0, 1, 1.3]];
      for (let k = 0; k < 6; k++) RAYS.push([Math.cos(k * TAU / 6) * .82, Math.sin(k * TAU / 6) * .82, .57, 1]);
      const total = RAYS.reduce((s, r) => s + r[3], 0), rays = new Float64Array(RAYS.flat()), size = cell * 2;
      for (const [, b] of this.batches) {
        const p = b.p, m = b.n, shade = b.o = new Float32Array(p.length / 3);
        for (let i = 0; i < shade.length; i++) {
          const o = i * 3, px = p[o], py = p[o + 1], pz = p[o + 2], nx1 = m[o], ny1 = m[o + 1], nz1 = m[o + 2];
          // Tangent frame about the normal.
          let tx, ty, tz;
          if (Math.abs(ny1) > .8) { tx = 0; ty = nz1; tz = -ny1; } else { tx = -nz1; ty = 0; tz = nx1; }
          const len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= len; ty /= len; tz /= len;
          const sx = ny1 * tz - nz1 * ty, sy = nz1 * tx - nx1 * tz, sz = nx1 * ty - ny1 * tx;
          let shut = 0;
          for (let k = 0; k < rays.length; k += 4) {
            const a = rays[k], c = rays[k + 1], d = rays[k + 2];
            const dx = (tx * a + sx * c + nx1 * d) * cell, dy = (ty * a + sy * c + ny1 * d) * cell, dz = (tz * a + sz * c + nz1 * d) * cell;
            let q = look(grid, nx, ny, nz, cell, px + dx * 2.3, py + dy * 2.3, pz + dz * 2.3) * 1.5 - .08;
            let open = q <= 0 ? 1 : q >= 1 ? 0 : 1 - q;
            if (open > 0) {
              q = look(wide, mx, my, mz, size, px + dx * 4.6, py + dy * 4.6, pz + dz * 4.6) * 1.35 - .05;
              if (q > 0) open *= q >= 1 ? 0 : 1 - q;
              q = look(wide, mx, my, mz, size, px + dx * 8, py + dy * 8, pz + dz * 8) * .7 - .03;
              if (q > 0) open *= q >= 1 ? 0 : 1 - q;
              if (dy < 0) { q = (py + dy / cell * .5) / .3 + .55; open *= q <= 0 ? .35 : q >= 1 ? 1 : .35 + .65 * q; }
            }
            shut += rays[k + 3] * open;
          }
          shade[i] = Math.max(.04, Math.min(1, shut / total * 1.12));
        }
      }
    }
    // Plain buffers, so a body can be shaped on another thread and handed over.
    arrays(name, scale = 1) {
      const b = this.batches.get(name), count = b.p.length / 3, p = new Float32Array(b.p), size = name === 'glass' ? 4 : 3, c = new Float32Array(count * size);
      if (scale !== 1) for (let i = 0; i < p.length; i++) p[i] = b.p[i] * scale;
      for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) c[i * size + k] = b.c[i * 4 + k];
      return {p, c, n: new Float32Array(b.n), o: b.o || new Float32Array(count).fill(1), t: b.t && new Float32Array(b.t),
        f: name === 'trim' || name === 'driver' ? new Float32Array(b.f) : null, i: new (count > 65535 ? Uint32Array : Uint16Array)(b.i)};
    }
    geometry(name, scale = 1) { return solidify(this.arrays(name, scale)); }
  }

  function solidify(b) {
    const T = window.THREE, g = new T.BufferGeometry(), set = (name, list, size) => { if (list) g.setAttribute(name, new T.BufferAttribute(list, size)); };
    set('uv', b.t, 2); set('occ', b.o, 1); set('position', b.p, 3); set('normal', b.n, 3); set('color', b.c, b.c.length / b.o.length); set('finish', b.f, 2);
    g.setIndex(new T.BufferAttribute(b.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.shared = true;
    return g;
  }

  function place(c, rot, then) {
    let m = null;
    if (rot) {
      const [cx, cy, cz] = rot.map(Math.cos), [sx, sy, sz] = rot.map(Math.sin);
      m = [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy];
    }
    return (p) => {
      const q = m ? [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]] : p;
      const r = [q[0] + c[0], q[1] + c[1], q[2] + c[2]];
      return then ? then(r) : r;
    };
  }

  /* One body in progress: cut regions first, then `close()` skins them into the assembly. */
  class Body {
    constructor(surface, quality, out = new Assembly(quality)) {
      this.surface = surface; this.skin = new Skin(surface, quality); this.out = out;
      this.quality = quality; this.tags = {body: {style: 'paint', depth: 0}}; this.serial = 0;
    }
    // Cut an opening. depth: how far the panel sits below the skin. wall: finish of the step. band: opaque border.
    region(view, points, o = {}) {
      const skin = this.skin, f = skin.field(view, points, o), name = o.name || 'r' + this.serial++;
      skin.refine(f, (o.size || .026) / Math.min(1, this.quality), o.band ? [0, -o.band] : [0]);
      skin.slice(f, 0);
      if (o.band) skin.slice(f, -o.band);
      this.tags[name] = {style: o.style, depth: o.depth || 0, wall: o.wall, cover: o.cover, coverDepth: o.coverDepth ?? .002, gone: o.gone, dir: o.dir, lips: o.lips, bare: o.bare};
      skin.mark(f, -99, o.band ? -o.band : 0, name, o.only);
      if (o.band) {
        this.tags[name + '-band'] = {style: o.bandStyle || 'gloss', depth: o.bandDepth ?? .002, wall: o.wall || 'seam'};
        skin.mark(f, -o.band, 0, name + '-band', o.only);
      }
      return f;
    }
    // Shut lines and trims painted into the skin itself, so nothing floats or z-fights.
    seam(view, points, o = {}) {
      const skin = this.skin, f = skin.field(view, points, {round: .03, ...o}), w = (o.width || .0045) / 2, name = o.name || 'seam' + this.serial++;
      skin.refine(f, (o.size || .034) / Math.min(1, this.quality), [-w, w]);
      skin.slice(f, -w); skin.slice(f, w);
      this.tags[name] = {style: o.style || 'seam', depth: o.depth || 0, wall: 'seam'};
      skin.mark(f, -w, w, name, o.only || ['body']);
      return f;
    }
    on(view, a, b, lift = 0, o) {
      const s = a < 0 && view !== 'side' ? -1 : 1, q = this.skin.onto(view, view === 'side' ? a : Math.abs(a), b, o);
      const p = along(q.p, q.n, lift);
      return [p[0] * s, p[1], p[2]];
    }
    path(view, points, lift = 0, o = {}) {
      const list = [], step = o.step || .05;
      points.forEach((p, i) => {
        if (!i) { list.push(p); return; }
        const a = points[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / step));
        for (let k = 1; k <= n; k++) list.push([lerp(a[0], p[0], k / n), lerp(a[1], p[1], k / n)]);
      });
      return list.map(([a, b]) => this.on(view, a, b, lift, o));
    }
    line(view, points, radius, style, o = {}) {
      const path = this.path(view, points, o.lift || 0, o);
      this.out.tube(path, radius, style, {both: true, n: 6, ...o});
    }
    // Lettering or a number printed on the skin. `side` 1 or -1 picks the flank; text always reads forwards.
    print(view, centre, size, rect, style, o = {}) {
      const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), side = o.side || 1, slant = o.slant || 0;
      const dir = view === 'side' ? -side : 1;
      this.out.patch((u, v) => {
        const a = (u - .5) * size[0] + (.5 - v) * size[1] * slant, b = (.5 - v) * size[1], x = a * c - b * s, y = a * s + b * c;
        if (view === 'side') {
          const q = this.skin.onto('side', centre[0] + dir * x, centre[1] + y, o);
          return {p: [q.p[0] * side, q.p[1], q.p[2]], n: [q.n[0] * side, q.n[1], q.n[2]]};
        }
        // Top and front views read from behind or ahead of the car.
        const flip = view === 'front' || o.ahead ? -1 : 1, px = centre[0] + flip * x, py = view === 'top' ? centre[1] - flip * y : centre[1] + y, m = px < 0 ? -1 : 1;
        const q = this.skin.onto(view, Math.abs(px), py, o);
        return {p: [q.p[0] * m, q.p[1], q.p[2]], n: [q.n[0] * m, q.n[1], q.n[2]]};
      }, rect, style, o);
    }
    close(cabin) {
      const {skin, out, tags} = this, edges = new Map(), weld = new Map();
      const shadeAt = () => 1;
      const kinds = new Map(), push = (kind, i, f, p, n, shade) => {
        if (!kinds.has(kind)) kinds.set(kind, kinds.size);
        const key = kinds.get(kind) * 2097152 + i;
        let id = weld.get(key);
        if (id === undefined) weld.set(key, id = [out.vertex(f, p, n, shade), out.vertex(f, [-p[0], p[1], p[2]], [-n[0], n[1], n[2]], shade)]);
        return id;
      };
      const sunk = (i, tag) => {
        const t = tags[tag], n = t.dir || skin.normal(i);
        return along(skin.p[i], n, t.dir ? t.depth : -t.depth);
      };
      skin.t.forEach((tri, k) => {
        const name = skin.tag[k], t = tags[name];
        for (let e = 0; e < 3; e++) {
          const a = tri[e], b = tri[(e + 1) % 3], key = a < b ? a * 2097152 + b : b * 2097152 + a;
          if (!edges.has(key)) edges.set(key, []);
          edges.get(key).push([k, a, b]);
        }
        if (t.gone) return;
        const f = finish(t.style), b = out.batch(f.batch);
        const ids = tri.map((i) => push(name, i, f, sunk(i, name), skin.normal(i), f.batch === 'paint' ? shadeAt(skin.p[i], skin.normal(i)) : 1));
        b.i.push(ids[0][0], ids[1][0], ids[2][0], ids[0][1], ids[2][1], ids[1][1]);
        if (t.cover) {
          const g = finish(t.cover), c = out.batch(g.batch);
          const cs = tri.map((i) => push('cover ' + name, i, g, along(skin.p[i], skin.normal(i), -t.coverDepth), skin.normal(i)));
          c.i.push(cs[0][0], cs[1][0], cs[2][0], cs[0][1], cs[2][1], cs[1][1]);
        }
        if (cabin && !t.bare && f.batch !== 'glass') {
          const mid = tri.map((i) => skin.p[i]), zs = (mid[0][2] + mid[1][2] + mid[2][2]) / 3, ys = (mid[0][1] + mid[1][1] + mid[2][1]) / 3;
          if (zs > cabin.z[0] && zs < cabin.z[1] && ys > cabin.y) {
            const g = finish(ys > (cabin.roofY || 9) ? cabin.roof || 'cabin' : cabin.style || 'cabin'), c = out.batch(g.batch);
            const cs = tri.map((i) => push('in ' + (g.batch + g.c), i, g, along(skin.p[i], skin.normal(i), -(cabin.thick || .035)), skin.normal(i).map((x) => -x)));
            c.i.push(cs[0][0], cs[2][0], cs[1][0], cs[0][1], cs[1][1], cs[2][1]);
          }
        }
      });
      // Steps between panels at different depths.
      const walls = new Map();
      for (const pair of edges.values()) {
        if (pair.length !== 2) continue;
        const [ka, kb] = [pair[0][0], pair[1][0]], na = skin.tag[ka], nb = skin.tag[kb];
        if (na === nb) continue;
        const da = tags[na].gone ? 99 : tags[na].depth, db = tags[nb].gone ? 99 : tags[nb].depth;
        if (Math.abs(da - db) < .0004) continue;
        const deep = da > db ? na : nb, high = da > db ? nb : na, k = da > db ? ka : kb, t = tags[deep];
        const [, a, b] = pair[0], tri = skin.t[k], c = tri.reduce((s, i) => [s[0] + skin.p[i][0] / 3, s[1] + skin.p[i][1] / 3, s[2] + skin.p[i][2] / 3], [0, 0, 0]);
        const lips = t.gone ? t.lips : [[t.depth, t.wall || 'black']];
        if (!lips) continue;
        const from = (i) => sunk(i, high), dirOf = (i) => t.dir || skin.normal(i).map((x) => -x);
        let la = from(a), lb = from(b), step = 0;
        const start = tags[high].depth || 0;
        for (const [len, style] of lips) {
          const run = t.gone ? len : len - start, pa = along(la, dirOf(a), run), pb = along(lb, dirOf(b), run);
          let n = unit(cross(sub(lb, la), sub(pa, la)));
          if (dot(n, sub(c, la)) < 0) n = n.map((x) => -x);
          const key = deep + step;
          if (!walls.has(key)) walls.set(key, {style, quads: [], sum: new Map()});
          const w = walls.get(key);
          w.quads.push([a, b, la, lb, pb, pa, n]);
          for (const i of [a, b]) { const s = w.sum.get(i) || [0, 0, 0]; w.sum.set(i, [s[0] + n[0], s[1] + n[1], s[2] + n[2]]); }
          la = pa; lb = pb; step++;
        }
      }
      for (const {style, quads, sum} of walls.values()) {
        const f = finish(style);
        for (const [a, b, la, lb, pb, pa, n] of quads) {
          const pick = (i) => { const s = unit(sum.get(i)); return dot(s, n) > .75 ? s : n; };
          const faces = dot(cross(sub(lb, la), sub(pb, la)), n) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          const pts = [[la, pick(a)], [lb, pick(b)], [pb, pick(b)], [pa, pick(a)]], target = out.batch(f.batch);
          for (const s of [1, -1]) {
            const ids = pts.map(([p, m]) => out.vertex(f, [p[0] * s, p[1], p[2]], [m[0] * s, m[1], m[2]], f.batch === 'paint' ? shadeAt(p, m) * .8 : 1));
            for (let q = 0; q < 6; q += 3) target.i.push(ids[faces[q]], ids[faces[q + (s > 0 ? 1 : 2)]], ids[faces[q + (s > 0 ? 2 : 1)]]);
          }
        }
      }
    }
  }

  return {TAU, clamp, lerp, smooth, smoother, unit, cross, sub, dot, along, spline, loft, outline, Body, Assembly, solidify, place, finish, linear, ROW};
})();
