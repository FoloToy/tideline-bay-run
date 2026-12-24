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

  // Fingers round corners, particularly at the end of the diagonal. Look
  // for the two ordered turns before averaging can erase a short return.
  function wandBolt(points) {
    const { w, h } = bbox(points);
    if (w < 7 || h < 5 || h < w*.28 || h > w*1.9) return 0;
    const start = points[0], end = points.at(-1);
    if (end.x - start.x < .32*w) return 0;
    let peak = 0, a = 0, b = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].x > points[peak].x) peak = i;
      if (points[peak].x - points[i].x > points[a].x - points[b].x) { a = peak; b = i; }
    }
    const top = points[a], bottom = points[b];
    if (top.x-bottom.x < Math.max(2, .17*w)) return 0;
    let c = b;
    for (let i = b+1; i < points.length; i++) if (points[i].x > points[c].x) c = i;
    // A wide wrist arc can turn the final tip upward. Compare the three
    // passes at shared X locations, independently of endpoint curvature.
    const lo=Math.max(start.x,bottom.x), hi=Math.min(top.x,points[c].x);
    if (hi-lo>.24*w && top.x-bottom.x>.34*w && points[c].x-bottom.x>.33*w && pathLength(points.slice(c)) < .22*pathLength(points)) {
      const atX = (i,j,x) => {
        for (let k=i+1;k<=j;k++) {
          const p=points[k-1], q=points[k];
          if ((p.x-x)*(q.x-x)<=0 && p.x!==q.x) return p.y+(x-p.x)*(q.y-p.y)/(q.x-p.x);
        }
        return NaN;
      };
      let ordered=0;
      for (const f of [.2,.4,.6,.8]) {
        const x=lo+f*(hi-lo), y1=atX(0,a,x), y2=atX(a,b,x), y3=atX(b,c,x);
        if (y3-y1>.30*h && y2>y1+.035*h && y2<y3-.035*h) ordered++;
      }
      if (ordered>=3) return .60 + .05*ordered;
    }
    if (bottom.y-top.y < .36*h) return 0;
    // A player's wrist may put both bars on a slope. Compare their
    // separation perpendicular to the bars, not just the endpoints.
    const slope = ((top.y-start.y)+(points[c].y-bottom.y)) / Math.max(1,(top.x-start.x)+(points[c].x-bottom.x));
    const separation = bottom.y - top.y - slope * (bottom.x - top.x);
    if (separation < .14*w || end.y-start.y-slope*(end.x-start.x)<.10*w) return 0;
    if (top.x-start.x < .34*w || points[c].x-bottom.x < .32*w || points[c].x-end.x > .23*w) return 0;
    const length = pathLength(points);
    if (pathLength(points.slice(c)) > length*.22) return 0;
    const leg = (i,j,angle) => {
      const u = points[i], v = points[j];
      const direct = dist(u,v) / Math.max(1e-6,pathLength(points.slice(i,j+1)));
      const alignment = angleScore(Math.atan2(v.y-u.y,v.x-u.x),angle,1.05);
      return direct < .64 || alignment < .32 ? 0 : direct * alignment;
    };
    const legs = [leg(0,a,0),leg(a,b,Math.PI*.75),leg(b,c,0)];
    if (legs.includes(0)) return 0;
    return .9 * (legs[0]+legs[1]+legs[2]) / 3;
  }

  // Look for one coherent loop after a short approach or before a release
  // tail. Compactness rejects a retraced straight stroke and a crossed path.
  function wandLoop(pts) {
    let best=0;
    for (let i=0;i<=9;i++) for (let j=i+21;j<pts.length;j++) {
      const part=pts.slice(i,j+1), {w,h,diag}=bbox(part);
      if (Math.min(w,h)<4 || Math.min(w,h)<.43*Math.max(w,h)) continue;
      const gap=dist(pts[i],pts[j]);
      if (gap>.26*diag) continue;
      let area=0, length=0;
      for (let k=0;k<part.length;k++) {
        const p=part[k], q=part[(k+1)%part.length];
        area+=p.x*q.y-p.y*q.x;
        length+=dist(p,q);
      }
      const compact=2*Math.PI*Math.abs(area)/(length*length);
      if (compact>.61) best=Math.max(best,compact*(1-.65*gap/diag));
    }
    return best;
  }

  function analyzeFeatures(rawPts, opts = {}) {
    const original = rawPts;
    if (opts.wand) rawPts = wandPath(rawPts);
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

    if (opts.wand) scores.expelliarmus = Math.max(scores.expelliarmus, wandBolt(original));

    // ○ closed loop, either direction
    {
      const turn = clamp01((Math.abs(winding) - 3.9) / 1.6);
      const closed = clamp01((closedness - 0.45) / 0.35);
      const round = clamp01(1 - (radialCV - 0.12) / 0.3);
      const aspect = Math.min(b.w, b.h) / Math.max(b.w, b.h, 1e-6);
      const balanced = clamp01((aspect - 0.35) / 0.35);
      scores.patronum = 0.75 * turn * (0.4 * closed + 0.3 * round + 0.3 * balanced) + 0.25 * templateScore("patronum", norm);
    }

    if (opts.wand) {
      const major=Math.max(Math.abs(dx),Math.abs(dy)), minor=Math.min(Math.abs(dx),Math.abs(dy));
      if (straightness>.75 && minor < .78*major && major>=minSize) {
        // A natural wrist sweep is often an arc. Its dominant displacement
        // remains reliable even if the very end hooks back a little.
        const id = Math.abs(dx)>Math.abs(dy) ? (dx>0 ? "stupefy" : null) : dy>0 ? "terra" : "protego";
        if (id) scores[id]=Math.max(scores[id],straightness*(.95-.42*minor/major));
      }
      if (straightness<.55) scores.patronum=Math.max(scores.patronum,wandLoop(pts));
    }
    const ranked = Object.entries(scores)
      .map(([id, score]) => ({ id, score }))
      .sort((a, c) => c.score - a.score);

    return { ranked, best: ranked[0], second: ranked[1], totalLen, diag: b.diag, straightness, winding, segments: segs.length };
  }

  // Visual assistance only. Level a nearly straight rightward run, then
  // translate (never rotate) the next leg so its slope is preserved.
  // Leave the samples used to recognise the spell untouched.
  function wandInk(points) {
    if (points.length<3) return points;
    let start=0, shift=0;
    const ink=[];
    while (start < points.length) {
      let end=start;
      let peak=start;
      while (end+1<points.length && points[end+1].x>=points[peak].x-2.25) {
        end++;
        if (points[end].x>points[peak].x) peak=end;
      }
      if (end+1<points.length && peak>start) end=peak;
      const a=points[start], b=points[end], dx=b.x-a.x, dy=b.y-a.y;
      let strength=0;
      if (end-start>=2 && dx>5 && Math.abs(dy)<dx*.42) {
        let bend=0;
        for(let i=start+1;i<end;i++){
          const p=points[i];
          bend=Math.max(bend,Math.abs(p.y-a.y-(p.x-a.x)*dy/dx));
        }
        strength=.93 * clamp01((dx-5)/9) * clamp01((.42-Math.abs(dy)/dx)/.15)
          * clamp01((.155-bend/dx)/.065);
      }
      for(let i=start;i<=end;i++){
        const p=points[i];
        ink.push({x:p.x,y:p.y+shift-strength*(p.y-a.y)});
      }
      shift-=strength*dy;
      start=end+1;
    }
    return ink;
  }

  // Keep recognition in degrees. Smoothing screen pixels would flatten large spells
  // against the viewport edge. Trim the stationary tail left by a delayed key-up.
  function wandPath(points) {
    if (!points || points.length < 5) return points;
    const path = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i], a = points[i - 1], b = points[i + 1];
      const q = a && b ? { x: (a.x + 2*p.x + b.x)/4, y: (a.y + 2*p.y + b.y)/4 } : p;
      if (!path.length || dist(path.at(-1), q) >= .65) path.push(q);
    }
    // A fast straight flick may span just a few distinct samples.
    return path.length >= 2 && path.length < 4 ? resample(path, 4) : path;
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
   * Nobody has to calibrate: a stroke starts where the key goes down, the light follows
   * the wand (WandCalibration.follow), and once the tip leans about 19° to the screen
   * gravity shows which way the pad is turned in the hand (WandPen.begin). */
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
  const between = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  // The shortest turn that takes one unit vector to another, applied to v.
  function turn(v, from, to) {
    const w = cross(from, to), c = dot(from, to);
    const a = cross(w, v), b = cross(w, a);
    return v.map((x, i) => x + a[i] + b[i] / (1 + c));
  }
  // Upright with the tip leaning 10° toward the screen, the natural wand pose.
  const DEFAULT_LEAN = -10;

  // Frame 06 already uses screen axes. Rotate a fixed world vector into
  // the new device frame using Rodrigues' formula with the negative angle.
  function rotateBack(v, gyro, dt) {
    const rate = Math.hypot(...gyro);
    if (!rate || !dt) return v;
    const axis = scale(gyro,1/rate), a = dt*rate*RAD;
    const c=Math.cos(a), s=Math.sin(a), along=dot(v,axis)*(1-c);
    const tangent=cross(v,axis);
    return v.map((x,i)=>x*c+tangent[i]*s+axis[i]*along);
  }

  // Frame 06 has no timestamp. The firmware samples it every 40 ms,
  // plus notifications on key edges. For grouped BLE delivery, keep the
  // sample spacing rather than treating the whole batch as one instant.
  // UI deadlines, stale checks and button edges still use wall time.
  class MotionClock {
    next(at) {
      const elapsed=at-this.arrival;
      this.arrival=at;
      if (!Number.isFinite(elapsed) || elapsed<0 || elapsed>250 || at-this.time>225) {
        this.slow=0;
        return this.time=at;
      }
      this.slow=elapsed>=62 ? this.slow+1 : 0;
      const error=at-this.time-40;
      let step=40;
      if (this.slow>=2) step=elapsed;
      else if (elapsed>=22 && elapsed<62 && Math.abs(error)<22) step+=error*.22;
      // Bound the lead for devices with a faster cadence or repeated keys.
      this.time=Math.min(at+175,this.time+step);
      return this.time;
    }
  }

  // Equivalent to drive_pose.h for the pointer, including the singularity
  // when gravity is parallel to the button edge. Reset after packet gaps.
  class MotionPose {
    update(accel, gyro, at, sensorAt) {
      this.clock ||= new MotionClock();
      at=sensorAt ?? this.clock.next(at);
      const gap=at-this.at, g=Math.hypot(...accel);
      this.at=at;
      const steady=g>=.81 && g<=1.2;
      if (!this.up || gap>120 || gap<0) {
        this.up=steady ? scale(accel,1/g) : null;
        this.pitch=0;
        if (!this.up) return null;
      } else {
        const dt=gap/1000;
        this.up=rotateBack(this.up,gyro,dt);
        if (steady) {
          const blend=1-Math.exp(-4*dt);
          this.up=norm3(this.up.map((v,i)=>v+(accel[i]/g-v)*blend));
        }
      }
      const [x,y,z]=this.up, yz=Math.hypot(y,z);
      if (yz>.045) this.pitch=Math.atan2(-y,z)/RAD;
      return {roll:Math.atan2(-x,yz)/RAD,pitch:this.pitch};
    }
  }

  // A stroke has its own coordinate frame, reset on every press. The tip
  // points along device +Y. Track its rotation even for a level yaw sweep
  // where the gravity vector alone contains no horizontal information.
  // Once the tip is about 19° out from vertical the direction of gravity
  // projected onto the cross-section is usable, even with a rolled grip.
  const FORWARD_GRIP = .32;
  // The menu permits 31° sideways and 24° vertically. Keep the calibrated
  // frame throughout that aiming cone, including the diagonal corners.
  const AIM_RANGE = {x:31, y:24}, AIM_DEAD_ZONE = .55;
  const AIM_CONE_COS = Math.sqrt(1 - Math.sin((AIM_RANGE.x+AIM_DEAD_ZONE)*RAD)**2
    - Math.sin((AIM_RANGE.y+AIM_DEAD_ZONE)*RAD)**2);
  class WandPen {
    constructor(calibration) {
      const [x,,z]=calibration.sweepAxis || calibration.right;
      this.right=calibration.hold?.axis || norm3([-x,0,-z]) || [0,0,-1];
      this.clock=new MotionClock();
      // Neither taught nor proven: gravity decides, see begin().
      this.rest=calibration.sweepUp || (calibration.calibrated ? calibration.neutral : calibration.hold?.rest || null);
      this.proven=!!calibration.hold?.proven;
      this.last=calibration.last;
      this.tipSign=calibration.neutral[1]<0 ? -1 : 1;
      this.x=this.y=0;
      this.samples=[];
    }
    // The way right points across the pad if the wand leans toward the screen.
    leaning() {
      const [x,,z]=this.start, r=Math.hypot(x,z);
      return r ? scale([z,0,-x],this.tipSign/r) : this.right;
    }
    begin(sample) {
      this.up=this.start=upVector(sample.roll,sample.pitch);
      // Near upright, moving the tip changes gravity's azimuth even
      // without any wrist twist. Lock the calibrated frame for that
      // stroke. A wand already pointed forward still follows the horizon.
      // Merely aiming at the side of the screen is not a change of
      // grip. Projecting gravity there can turn a right stroke by 90°.
      const lean=Math.hypot(this.up[0],this.up[2]);
      this.extended=lean>=FORWARD_GRIP && (!this.rest || dot(this.up,this.rest)<AIM_CONE_COS) &&
        (!this.proven || lean>Math.sin(FREE_LEAN) || this.up[1]*this.tipSign<0);
      // The lean a stroke leaves behind is not a new hold either. Between the
      // two ends of the last accepted stroke, its axes still apply.
      const last=this.last, age=last ? this.at-last.at : -1;
      if (age>=0 && age<8000 && between(this.up,last.start)+between(this.up,last.up)<between(last.start,last.up)+14*RAD &&
          (!this.extended || dot(this.leaning(),last.axis)<.87)) {
        this.right=last.axis;
        this.extended=false;
        this.inherited=true;
      }
      this.held=this.right;
    }
    // Device-fixed axes this stroke was read with, including a wrist twist on the way.
    get axis() { return this.trackHorizon ? this.held : this.right; }
    // Resolve each tip movement against the local horizon. A fixed tangent
    // plane would bend wide level sweeps up when the tip starts above level.
    // Close to vertical, gravity cannot define left/right, so fade smoothly
    // back to the calibrated key-edge orientation.
    horizon(up) {
      const r = Math.hypot(up[0],up[2]);
      if (r < .18) return this.right;
      let side = [up[2]/r,0,-up[0]/r];
      const align = dot(side,this.right);
      if (align<0) side=scale(side,-1);
      const t = clamp01((r-.18)/.42)*clamp01((Math.abs(align)-.25)/.4);
      return norm3(side.map((v,i)=>this.right[i]*(1-t)+v*t));
    }
    // The straight-line helper revises its estimate as each bend arrives.
    // Never repaint earlier points, or let correction move a stationary tip.
    // Keep the original angular samples for recognition and grip learning.
    ink(points) {
      const target=wandInk(points);
      const path=this.drawn ||= [];
      for (let i=path.length;i<points.length;i++) {
        const p=points[i];
        if (!i) { path.push({x:p.x,y:p.y}); continue; }
        const projected=path[i-1].y+p.y-points[i-1].y;
        const limit=.42*dist(p,points[i-1]);
        const y=projected+Math.max(-limit,Math.min(limit,target[i].y-projected));
        path.push({x:p.x,y});
      }
      return path;
    }
    // Preserve motion while the middle contact briefly opens. Only commit
    // the intervening frames if the key returns within the grace period.
    pause(sample, tilt) {
      if (!sample.gyro) return;
      this.buffer ||= [];
      this.buffer.push(this.point(sample,tilt));
    }
    resume() {
      const b = this.buffer || [];
      this.buffer = null;
      return b;
    }
    // Use the buffered tail only for a complete shape.
    delay(points, combat = false) {
      if (!this.prev) return 90;
      if (points.length < 4) return 125;
      // A stationary corner between two bars can look exactly like a
      // release. Shape completion, not instantaneous speed, decides.
      const first=recognize(points,null,{minSize:5,wand:true});
      // A key-up while the tip is still moving can be a dropped contact,
      // even if the first bar of a Z looks like a full right sweep. When
      // the tip has settled, release after just over two 25 Hz frames.
      const speed = Math.hypot(this.prev[0],this.prev[2]);
      // Leave moving corners and brief contact gaps the full grace period.
      // A settled, complete timed stroke can finish after two 25 Hz periods.
      if (this.timed && first?.matched && speed < 24 && this.settled) return combat ? 80 : 120;
      if (combat && first?.matched && speed < 32) return 96;
      return first?.matched ? 235 : 390;
    }
    complete(points) {
      const tail=this.resume();
      if (tail.length<2 || points.length<5) return;
      const opts={minSize:5,wand:true};
      if (recognize(points,null,opts)?.matched) return;
      const full=recognize(points.concat(tail),null,opts);
      if (full?.matched && (full.id==="patronum" || full.id==="expelliarmus")) points.push(...tail);
    }
    point(sample, tilt) {
      if (!sample.gyro) return tilt;
      this.samples.push(sample);
      this.timed=sample.sensorAt != null;
      const at=sample.sensorAt ?? this.clock.next(sample.at);
      this.settled=!!this.prev && Math.hypot(this.prev[0],this.prev[2])<24;
      const dt=this.at===undefined ? 0 : Math.max(0,Math.min(.080,(at-this.at)/1000));
      this.at=at;
      const omega=sample.gyro.map((v,i)=> {
        const mid=(v+(this.prev?.[i] ?? v))*.5;
        return Math.abs(mid)<1.5 ? 0 : mid;
      });
      this.prev=sample.gyro;
      if (!this.up) this.begin(sample);
      if (!this.trackHorizon && !this.axesLocked) {
        // With a partly extended wand, a yaw around gravity can be
        // identified even closer to upright. Require both the full gyro
        // and its transverse component to agree, so a grip twist alone
        // cannot reorient a stroke. Never switch axes partway through a Z.
        const [gx,,gz]=this.up, r=Math.hypot(gx,gz);
        const speed=Math.hypot(...omega), tipSpeed=Math.hypot(omega[0],omega[2]);
        const yaw=r>.13 && speed>12 && tipSpeed>4 &&
          Math.abs(dot(omega,this.up))>speed*.985 &&
          Math.abs(omega[0]*gx+omega[2]*gz)>tipSpeed*r*.92;
        if (r>0 && (this.extended || yaw)) {
          this.held=this.right=scale([gz,0,-gx],this.tipSign/r);
          this.trackHorizon=true;
        }
      }
      const mid=rotateBack(this.up,omega,dt/2);
      this.up=rotateBack(mid,omega,dt/2);
      const twist=[0,omega[1],0];
      const grip=rotateBack(this.right,twist,dt/2);
      const [rx,,rz]=this.trackHorizon ? this.horizon(mid) : grip;
      if (!this.trackHorizon) this.right=rotateBack(grip,twist,dt/2);
      // omega cross the local tip [0,1,0] gives [-wz,0,wx].
      this.x+=this.tipSign*(omega[0]*rz - omega[2]*rx)*dt;
      this.y-= (omega[0]*rx + omega[2]*rz)*dt;
      // Crossing the origin again (loop or backstroke) is not a new press.
      if (Math.hypot(this.x,this.y)>=1.5) this.axesLocked=true;
      return {x:this.x,y:this.y};
    }
  }

  // Past this lean the wand is no longer held upright: it points at the screen like a
  // remote, or still faces the player like a phone. Come back a little further to return.
  const FREE_LEAN = 44 * RAD, UPRIGHT_LEAN = 34 * RAD, SETTLE_MS = 200;
  class WandCalibration {
    constructor(saved = null) {
      this.neutral = saved?.neutral || upVector(DEFAULT_LEAN, -90);
      this.right = saved?.right || null;
      // Never saved: how this wand turned out to be held, the last accepted stroke, and
      // how the wand was held when a straight lesson passed.
      this.hold = this.last = this.passed = null;
      this.sweepAxis = saved?.sweepAxis || null;
      this.sweepUp = this.sweepAxis && saved?.sweepUp || null;
      this.range = saved?.range || 24;
      this.calibrated = Boolean(saved?.calibrated);
      if (!this.right) this.right = this.guessRight();
    }

    // Keys toward the player and tip up leave the screen facing left: right is +z.
    // Far from upright, gravity shows which way is right however the pad is turned.
    guessRight(n = this.neutral, lean = FREE_LEAN) {
      const r = Math.hypot(n[0], n[2]);
      if (r > Math.sin(lean)) return scale([-n[2], 0, n[0]], (n[1] < 0 ? -1 : 1) / r);
      return norm3(perpendicular([0, 0, 1], n)) || norm3(perpendicular([1, 0, 0], n));
    }

    // Called for every idle sample. The light never needs centring first: at the edge of
    // the screen it drags the middle along, and a completely different hold (lowered,
    // pointed forward, facing the player) becomes the new middle once it settles.
    follow(sample) {
      const u = upVector(sample.roll, sample.pitch), now = sample.sensorAt ?? sample.at;
      // Put down: whatever was known about the hold is gone. Play itself stays more upright.
      const rest = this.hold?.rest || this.passed || this.last?.start;
      if (rest && !this.calibrated && dot(u, rest) < .5 && Math.abs(u[1]) < .34) {
        if (now - (this.away ??= now) > 600) this.release();
      } else this.away = null;
      const lean = Math.acos(Math.max(-1, Math.min(1, dot(u, this.neutral))));
      const free = lean > (this.view?.free ? UPRIGHT_LEAN : FREE_LEAN);
      if (free !== !!this.view?.free) {
        const c = this.settling;
        if (!c || c.free !== free || now < c.at || dot(c.u, u) < Math.cos(5 * RAD)) this.settling = { u, free, at: now };
        else if (now - c.at >= SETTLE_MS) {
          this.settling = null;
          // Leaning further in the same grip changes nothing the player could notice.
          const same = dot(this.frame(u, free).right, this.frame(u, !free).right) > .7;
          this.view = this.frame(same ? (this.view || this).neutral : u, free);
          if (!same) return;
        }
      } else this.settling = null;
      const { neutral, right } = this.view || this;
      if (dot(u, neutral) < .5) { this.view = this.frame(u, !!this.view?.free); return; }
      const up = cross(right, neutral), x = dot(u, right), y = dot(u, up);
      const limit = axis => Math.sin((AIM_RANGE[axis] + AIM_DEAD_ZONE) * RAD);
      const cx = Math.max(-limit("x"), Math.min(limit("x"), x)), cy = Math.max(-limit("y"), Math.min(limit("y"), y));
      if (cx === x && cy === y) return;
      const depth = Math.sqrt(Math.max(0, 1 - cx * cx - cy * cy));
      const edge = [0, 1, 2].map(i => right[i] * cx + up[i] * cy + neutral[i] * depth);
      this.view = this.frame(turn(neutral, edge, u), !!this.view?.free);
    }

    // Right is worked out from the new middle alone, so circling cannot twist it.
    frame(neutral, free) {
      const right = free ? this.guessRight(neutral, 20 * RAD) : norm3(perpendicular(this.right, neutral));
      return { neutral, right: right || (this.view || this).right, free };
    }

    // Accepts one sample or the samples gathered while the key was held.
    setCenter(samples) {
      const list = Array.isArray(samples) ? samples : [samples];
      const sum = list.reduce((acc, s) => {
        const u = upVector(s.roll, s.pitch);
        return [acc[0] + u[0], acc[1] + u[1], acc[2] + u[2]];
      }, [0, 0, 0]);
      // Reject a drifting hold even when each individual sample moved slowly.
      if (!list.length || Math.hypot(...sum) / list.length < Math.cos(3 * RAD)) return false;
      const neutral = norm3(sum);
      if (!neutral) return false;
      const prevRight = this.right;
      this.neutral = neutral;
      this.right = (prevRight && norm3(perpendicular(prevRight, this.neutral))) || this.guessRight();
      this.view = this.settling = this.hold = this.last = null;
      this.calibrated = true;
      return true;
    }

    // Top key: "I am pointing at the screen." A taught wand keeps its right direction. Any
    // other learns it from gravity, or stays undecided while it is too close to upright.
    center(sample) {
      if (this.calibrated) return this.setCenter(sample);
      const u = upVector(sample.roll, sample.pitch), pen = new WandPen(new WandCalibration());
      pen.begin(sample);
      this.neutral = u;
      this.view = this.settling = this.last = null;
      if (pen.extended) this.keep(u, pen.leaning(), true);
      else this.right = norm3(perpendicular(this.right, u)) || this.right;
      return true;
    }

    keep(rest, axis, proven = false) {
      this.hold = { rest, axis, proven };
      this.misses = 0;
      this.away = null;
      this.right = norm3(perpendicular(scale(axis, -1), this.neutral)) || this.right;
      if (this.view) this.view = this.frame(this.view.neutral, this.view.free);
    }

    release() {
      this.hold = this.last = this.passed = this.away = null;
      this.right = new WandCalibration().right;
      if (this.view) this.view = this.frame(this.view.neutral, this.view.free);
    }

    // Read a finished stroke. Between 8° and 19° of lean the built-in grip goes first, but
    // when it makes no sense of the stroke and gravity does, gravity is right. A straight
    // stroke may turn by 50° at most, or a stroke to the left would become up or down.
    // From 19° on gravity goes first. A wand tipped to the side then looks like a pad turned
    // by a quarter. A Z tells the two apart, and so does the stroke a lesson has asked for.
    read(pen, points, opts, asked = "") {
      const res = recognize(points, null, opts), fits = res?.matched && (!asked || res.id === asked);
      if (fits || this.calibrated || !pen.start || (this.hold && pen.extended)) return res;
      const axis = pen.extended ? new WandPen(new WandCalibration()).right : pen.leaning(), turned = dot(axis, pen.axis);
      const lean = Math.hypot(pen.start[0], pen.start[2]);
      if (lean < .14 || turned > .87) return res;
      const other = this.reread(pen, points, axis, opts);
      if (!other?.matched) return res;
      const clear = !res?.matched && (other.id === "expelliarmus" || (!pen.extended && !pen.proven && turned > .64));
      const told = other.id === asked && !pen.proven && lean >= FORWARD_GRIP && Math.abs(turned) < .64;
      if (!clear && !told) return res;
      this.hold = null;
      pen.held = pen.right = axis;
      return other;
    }

    reread(pen, points, axis, opts) {
      const trial = new WandCalibration();
      trial.hold = { rest: pen.start, axis };
      const again = new WandPen(trial);
      return recognize(pen.samples.slice(0, points.length).map(sample => again.point(sample)), null, opts);
    }

    // After a stroke has been judged. Only a Z proves the hold: it cannot be read turned
    // or mirrored. A straight stroke never does, because the player may just be wrong.
    settle(pen, accepted, res) {
      if (this.calibrated || !pen?.start) return;
      // Axes taken over from the stroke before only last where this one ended, or one
      // misread stroke would keep gravity out for the whole duel.
      this.last = accepted ? { start: pen.inherited ? pen.up : pen.start, up: pen.up, at: pen.at, axis: pen.axis } : null;
      this.misses = accepted ? 0 : (this.misses || 0) + 1;
      // Two misses in a row: perhaps somebody else holds it now. Let gravity decide again.
      if (this.misses > 1) this.hold = null;
      if (!this.hold?.proven && res?.matched && res.id === "expelliarmus") this.keep(pen.start, pen.axis, true);
    }

    // A straight lesson stroke that misses by `off` radians, twice alike. A wrong direction
    // is 90° or 180° off, so anything near that is the player's mistake and is refused. Up to
    // 60° the frame turns by half: every spell is read within 30°, so the lesson goes on
    // whether the pad was turned in the hand or the player was only sloppy.
    adjust(pen, points, off, opts, accept) {
      if (this.calibrated || this.hold || this.passed || !pen.start || pen.trackHorizon || Math.abs(off) > 60 * RAD) return null;
      const a = -off / 2 * pen.tipSign;
      const [x,,z] = pen.axis, c = Math.cos(a), s = Math.sin(a), axis = [x * c - z * s, 0, x * s + z * c];
      const res = this.reread(pen, points, axis, opts);
      if (!res?.matched || !accept(res)) return null;
      pen.held = pen.right = axis;
      this.keep(pen.start, axis);
      return res;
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
      const list = Array.isArray(sample) ? sample : [sample];
      const axes = list.map(s => upVector(s.roll, s.pitch));
      const u = norm3([0,1,2].map(i => axes.reduce((sum, v) => sum + v[i], 0)));
      if (!u) return { ok:false };
      const d = perpendicular(u, this.neutral);
      const len = Math.hypot(d[0], d[1], d[2]);
      if (len < Math.sin(9 * RAD)) return { ok: false };
      this.right = scale(d, 1 / len);
      this.view = null;
      this.calibrated = true;
      return { ok: true, degrees: Math.asin(Math.min(1, len)) / RAD };
    }

    // A slow return can veer away from the initial sweep. Use the sustained
    // outer part, and only ask for the other side when the reading is oblique.
    learnHorizontal(right, left = null) {
      const direction = path => {
        if (path.length < 3) return null;
        const outer = path.map(p => ({ p, d:this.offsetDegrees(p) })).sort((a,b)=>b.d-a.d);
        const threshold = .78 * outer[2].d;
        const strong = outer.filter(a=>a.d >= threshold && a.d <= outer[2].d + 16).map(a=>a.p);
        if (strong.length < 3) return null;
        const probe = new WandCalibration(this.toJSON());
        if (!probe.recordRight(strong).ok) return null;
        return probe.right;
      };
      let axis = direction(right);
      if (!axis) return {ok:false};
      if (left) {
        const other = direction(left);
        if (!other || dot(axis,other) > -.78) return {ok:false};
        axis = norm3(sub(axis, other));
      } else if (Math.abs(dot(axis,this.guessRight())) < Math.cos(24 * RAD)) {
        return {ok:false, needsLeft:true};
      }
      this.right = axis;
      this.view = this.sweepAxis = this.sweepUp = null;
      this.calibrated = true;
      return {ok:true};
    }

    // An explicitly labelled rehearsal is the only source of a correction
    // to the spell grip. Never infer player intent from a missed spell.
    learnSweep(samples) {
      if (samples.length<4 || samples.some(s=>!s.gyro)) return false;
      const clock=new MotionClock();
      let dx=0, dz=0, travel=0, prev;
      for (const sample of samples) {
        const at=sample.sensorAt ?? clock.next(sample.at);
        if (prev) {
          if (sample.gap || at<prev.at || sample.at-prev.arrival>250) return false;
          const dt=Math.min(80,at-prev.at)/1000;
          const x=(sample.gyro[0]+prev.gyro[0])*.5*dt;
          const z=(sample.gyro[2]+prev.gyro[2])*.5*dt;
          dx+=x;dz+=z;travel+=Math.hypot(x,z);
        }
        prev={at,arrival:sample.at,gyro:sample.gyro};
      }
      const distance=Math.hypot(dx,dz);
      if (distance<8 || distance<travel*.78) return false;
      const up=upVector(samples[0].roll,samples[0].pitch);
      if (Math.hypot(up[0],up[2])>=.62) {
        // In the extended pose the horizon is observable. Do not apply a
        // flat-hand correction to later upright spells.
        const pen=new WandPen(this);
        let tip;
        for (const sample of samples) tip=pen.point(sample);
        return tip.x>6 && Math.abs(tip.y)<tip.x*.6;
      }
      this.sweepUp=up;
      this.sweepAxis=scale([dz,0,-dx],(this.neutral[1]<0?-1:1)/distance);
      return true;
    }

    // Components are sines of angles in the local tangent plane. Opposite
    // holds cancel an off-centre rest and distinguish a reversed grip.
    static horizontalOffset(right, left) {
      if (!right || !left) return null;
      const unit = p => [Math.sin(p.x * RAD), Math.sin(p.y * RAD)];
      const [rx, ry] = unit(right), [lx, ly] = unit(left);
      const r = Math.hypot(rx, ry), l = Math.hypot(lx, ly);
      if (!(Math.min(r, l) > Math.sin(8 * RAD)) || rx*lx + ry*ly > -.65*r*l) return null;
      return Math.atan2(ry - ly, rx - lx) / RAD;
    }

    rotateAxes(degrees) {
      if (!Number.isFinite(degrees) || Math.abs(degrees) > 180) return false;
      const down = cross(this.neutral, this.right);
      const a = degrees * RAD;
      this.right = norm3(this.right.map((v, i) => v * Math.cos(a) + down[i] * Math.sin(a)));
      this.view = null;
      this.calibrated = true;
      return true;
    }

    // Tilt of the tip in degrees: x to the right, y downward (screen space).
    tilt(sample) {
      const u = upVector(sample.roll, sample.pitch);
      const { neutral, right } = this.view || this;
      const upAxis = cross(right, neutral);
      const sx = Math.max(-1, Math.min(1, dot(u, right)));
      const sy = Math.max(-1, Math.min(1, dot(u, upAxis)));
      return { x: Math.asin(sx) / RAD, y: -Math.asin(sy) / RAD };
    }

    project(sample) {
      const t = this.tilt(sample);
      return { x: clampSigned(t.x / this.range), y: clampSigned(t.y / this.range) };
    }

    toJSON() {
      return { neutral: this.neutral, right: this.right, ...(this.sweepAxis ? { sweepAxis:this.sweepAxis, sweepUp:this.sweepUp } : {}), range: this.range, calibrated: this.calibrated };
    }
  }

  function clampSigned(v) {
    return Math.max(-1, Math.min(1, v));
  }

  // Denoise the ~25 Hz tilt stream, independently of drawing/RAF frequency.
  // A three-point median removes isolated spikes. A small rest zone, distance-
  // dependent damping and a progressive response give fine aim near the centre.
  class WandAim {
    constructor() { this.reset(); }
    reset() {
      this.buffer = [];
      this.last = null;
      this.tilt = { x: 0, y: 0 };
    }
    update(tilt, now = performance.now()) {
      if (this.last !== null && now - this.last > 350) this.buffer.length = 0;
      const dt = this.last === null ? 40 : Math.min(80, Math.max(8, now - this.last));
      this.last = now;
      this.buffer.push(tilt);
      if (this.buffer.length > 3) this.buffer.shift();
      const result = {};
      for (const axis of ["x", "y"]) {
        const samples = this.buffer.map(t => t[axis]).sort((a,b) => a - b);
        const next = samples.length === 3 ? samples[1] : tilt[axis];
        const delta = next - this.tilt[axis];
        const tau = 24 + 120 / (1 + (delta / 2.4) ** 2);
        if (Math.abs(delta) > .32) this.tilt[axis] += delta * (1 - Math.exp(-dt / tau));
        const angle = this.tilt[axis];
        const magnitude = clamp01((Math.abs(angle) - AIM_DEAD_ZONE) / AIM_RANGE[axis]);
        result[axis] = .5 + .5 * Math.sign(angle) * magnitude * (.76 + .24 * magnitude);
      }
      return result;
    }
  }

  root.MagicGesture = Object.freeze({
    WandAim, MotionPose, MotionClock, WandPen, wandInk,
    GUIDES,
    resample,
    recognize,
    analyzeFeatures,
    upVector,
    WandCalibration
  });
})(typeof window !== "undefined" ? window : globalThis);
