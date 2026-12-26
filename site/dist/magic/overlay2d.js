(function (root) {
  "use strict";

  // Smooth Catmull-Rom subdivision + continuous tapered starlight calligraphy ribbon (zero beads, zero pinched corners!).
  function subdivideCatmullRom(pts, steps = 4) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.push({ x, y });
      }
    }
    return out;
  }

  function drawTaperedRibbon(ctx, pts, color, maxWidth, glowBlur) {
    if (pts.length < 2) return;
    // Deduplicate near-identical points then apply Catmull-Rom smoothing so sharp turns stay silk-smooth.
    const raw = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = raw[raw.length - 1];
      if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= 3.2 || i === pts.length - 1) {
        raw.push(pts[i]);
      }
    }
    if (raw.length < 2) return;
    const clean = subdivideCatmullRom(raw, 4);

    const n = clean.length;
    const left = new Array(n);
    const right = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = clean[Math.max(0, i - 1)];
      const next = clean[Math.min(n - 1, i + 1)];
      let dx = next.x - prev.x;
      let dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const t = i / (n - 1);
      // Graceful calligraphic swell peaking near the wand tip and tapering cleanly to a feather point.
      const env = Math.sin(Math.min(1, t) * Math.PI * 0.72) * 0.35 + Math.pow(t, 0.9) * 0.75;
      const halfW = (0.8 + env * maxWidth) * 0.5;
      left[i] = { x: clean[i].x - dy * halfW, y: clean[i].y + dx * halfW };
      right[i] = { x: clean[i].x + dy * halfW, y: clean[i].y - dx * halfW };
    }

    const tail = clean[0], head = clean[n - 1];
    const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.28, color);
    grad.addColorStop(1, color);

    // Pass 1: Continuous filled outer aura ribbon (single fill call = zero overlapping beads!).
    ctx.save();
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.76;
    ctx.shadowColor = color;
    ctx.shadowBlur = glowBlur;
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) {
      const prev = left[i - 1], cur = left[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5);
    }
    ctx.lineTo(head.x, head.y);
    for (let i = n - 1; i >= 1; i--) {
      const cur = right[i], prev = right[i - 1];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + prev.x) * 0.5, (cur.y + prev.y) * 0.5);
    }
    ctx.closePath();
    ctx.fill();

    // Pass 2: Crisp incandescent white-gold inner core spline in one unbroken stroke.
    const coreGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    coreGrad.addColorStop(0, "rgba(255,255,255,0)");
    coreGrad.addColorStop(0.35, "rgba(255,250,232,0.55)");
    coreGrad.addColorStop(1, "#ffffff");
    ctx.strokeStyle = coreGrad;
    ctx.globalAlpha = 0.94;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = glowBlur * 0.45;
    ctx.lineWidth = Math.max(1.8, maxWidth * 0.28);
    ctx.beginPath();
    ctx.moveTo(clean[0].x, clean[0].y);
    for (let i = 1; i < n - 1; i++) {
      ctx.quadraticCurveTo(clean[i].x, clean[i].y, (clean[i].x + clean[i + 1].x) * 0.5, (clean[i].y + clean[i + 1].y) * 0.5);
    }
    ctx.lineTo(head.x, head.y);
    ctx.stroke();

    // Tip starlight flare.
    const flareR = Math.max(5.5, maxWidth * 0.82);
    const flare = ctx.createRadialGradient(head.x, head.y, 0.5, head.x, head.y, flareR);
    flare.addColorStop(0, "#ffffff");
    flare.addColorStop(0.45, color);
    flare.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = flare;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(head.x, head.y, flareR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  class WandOverlay2D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.w = 1280;
      this.h = 720;
      this.dpr = 1;
      this.pointer = { x: 0.5, y: 0.5, active: false, color: "#e8c47a" };
      this.trail = [];
      this.dualTrails = [[], []];
      this.sparks = [];
      this.guideSpellId = null;
      this.showGuide = true;
      this.reduceMotion = root.matchMedia?.("(prefers-reduced-motion: reduce)");
      this.hovering = false;
      canvas.addEventListener?.("pointermove", e => { this.hovering = e.pointerType === "mouse"; });
      canvas.addEventListener?.("pointerleave", () => { this.hovering = false; });
      this.guideOffset = 0;
      this.demoT = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      this.dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(3600000 / (w * h)));
      this.w = w;
      this.h = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    emitTrailSpark(nx, ny, color) {
      if (this.sparks.length > 140) return;
      this.sparks.push({
        x: nx * this.w,
        y: ny * this.h,
        vx: (Math.random() - 0.5) * 65,
        vy: (Math.random() - 0.5) * 65 - 22,
        life: 0.36 + Math.random() * 0.24,
        maxLife: 0.60,
        r: 1.5 + Math.random() * 2.2,
        color
      });
    }

    step(dt) {
      if (this.guidePause > 0) {
        this.guidePause = Math.max(0,this.guidePause-dt);
        this.demoT = 0;
      }
      this.demoT = (this.demoT + dt / (this.guideSpellId === "expelliarmus" ? 3.15 : this.guideSpellId === "patronum" ? 2.9 : 2.26)) % 1;
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) this.sparks.splice(i, 1);
      }
      this.render();
    }

    render() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      ctx.clearRect(0, 0, w, h);

      if (this.guideSpellId && this.showGuide && (!this.guidePause || this.pointer.active)) {
        this.drawGuide(ctx, w, h, this.guideSpellId);
      }

      // Crisp 4-point star sparks
      ctx.save();
      for (const s of this.sparks) {
        const a = Math.max(0, s.life / s.maxLife);
        const r = s.r * (0.4 + 0.6 * a);
        ctx.fillStyle = a > 0.65 ? "#fff9e6" : s.color;
        ctx.globalAlpha = a * 0.9;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - r * 1.5);
        ctx.lineTo(s.x + r * 0.45, s.y - r * 0.45);
        ctx.lineTo(s.x + r * 1.5, s.y);
        ctx.lineTo(s.x + r * 0.45, s.y + r * 0.45);
        ctx.lineTo(s.x, s.y + r * 1.5);
        ctx.lineTo(s.x - r * 0.45, s.y + r * 0.45);
        ctx.lineTo(s.x - r * 1.5, s.y);
        ctx.lineTo(s.x - r * 0.45, s.y - r * 0.45);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Dual-player tapered starlight ribbons (uniform scaling, zero clipping).
      for (const [side, path] of this.dualTrails.entries()) {
        if (path.length < 2) continue;
        const color = side ? "#ffab86" : "#75fadd";
        const room = Math.min(w * 0.214, h * 0.31);
        let extent = 34;
        for (const p of path) extent = Math.max(extent, Math.abs(p.x - path[0].x), Math.abs(p.y - path[0].y));
        const unit = room / extent;
        const pts = path.map(point => ({
          x: (0.25 + 0.5 * side) * w + unit * (point.x - path[0].x),
          y: 0.52 * h + unit * (point.y - path[0].y)
        }));
        drawTaperedRibbon(ctx, pts, color, Math.min(8.5, w / 86), 12);
      }

      // Single-player continuous tapered wand ribbon trail (zero vertex beads!).
      if (this.trail.length >= 2) {
        const pts = this.trail.map(p => ({ x: p.x * w, y: p.y * h }));
        drawTaperedRibbon(ctx, pts, this.pointer.color, Math.min(10.5, Math.max(6.5, w / 115)), 16);
      }

      if (this.hidePointer || (!this.pointer.active && !this.hovering)) return;
      const px = this.pointer.x * w;
      const py = this.pointer.y * h;
      ctx.save();
      const rad = this.pointer.active ? 26 : 15;
      const g = ctx.createRadialGradient(px, py, 1, px, py, rad);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.32, this.pointer.color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      // Subtle 4-point star glint at the wand cursor.
      const star = this.pointer.active ? 9 : 5.5;
      ctx.fillStyle = "rgba(255,252,240,0.92)";
      ctx.beginPath();
      ctx.moveTo(px, py - star); ctx.lineTo(px + 1.6, py - 1.6);
      ctx.lineTo(px + star, py); ctx.lineTo(px + 1.6, py + 1.6);
      ctx.lineTo(px, py + star); ctx.lineTo(px - 1.6, py + 1.6);
      ctx.lineTo(px - star, py); ctx.lineTo(px - 1.6, py - 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    guideBox() {
      return WandOverlay2D.guideBox(this.w, this.h, this.guideOffset);
    }

    static guideBox(w, h, offset) {
      const size = Math.min(w, h) * 0.75;
      const cx = w * (0.43 + offset), cy = h * 0.5;
      return { size, bx: cx - size / 2, by: cy - size / 2 };
    }

    static penProjector(w, h, spellId, offset, start) {
      const { size, bx, by } = WandOverlay2D.guideBox(w, h, offset);
      const anchor = root.MagicGesture.GUIDES[spellId]?.[0] || { x: 0.5, y: 0.5 };
      const pixelsPerDegree = Math.min(w, h) / 42;
      const axis = (origin, total) => {
        const inset = Math.min(12, total * 0.04);
        return delta => {
          const room = (delta < 0 ? origin : total - origin) - inset;
          if (room <= 0) return origin / total;
          const d = Math.abs(delta) * pixelsPerDegree, linear = room * 0.78;
          const travel = d <= linear ? d : linear + (room - linear) * Math.tanh((d - linear) / (room - linear));
          return (origin + Math.sign(delta) * travel) / total;
        };
      };
      const x = axis(bx + anchor.x * size, w), y = axis(by + anchor.y * size, h);
      return p => ({ x: x(p.x - start.x), y: y(p.y - start.y) });
    }

    penPath(path) {
      const project = WandOverlay2D.penProjector(this.w, this.h, this.guideSpellId, this.guideOffset, path[0]);
      return path.map(project);
    }

    drawGuide(ctx, w, h, spellId) {
      const pts = root.MagicGesture.GUIDES[spellId];
      const spell = root.MagicCatalog.byId(spellId);
      if (!pts || !spell) return;

      const { size, bx, by } = this.guideBox();

      // Constant speed along the actual path. Include every corner and the
      // closing segment of a circle, regardless of frame rate or pixel density.
      const scale = Math.max(.72,Math.min(1.25,size/475));
      const path = new Path2D(), at = v => [bx+v.x*size,by+v.y*size];
      let length = 0;
      const segments = [];
      path.moveTo(...at(pts[0]));
      for (let i=1;i<pts.length;i++) {
        const [x,y] = at(pts[i-1]), [u,v] = at(pts[i]);
        const dx=u-x, dy=v-y, len=Math.hypot(dx,dy);
        if (len>0) segments.push({x,y,dx,dy,len,start:length});
        length+=len;
        path.lineTo(u,v);
      }
      if (!length) return;
      const sample = t => {
        const d=t*length;
        const seg=segments.find(s=>s.start+s.len>=d)||segments.at(-1);
        const f=(d-seg.start)/seg.len;
        return [seg.x+f*seg.dx,seg.y+f*seg.dy,Math.atan2(seg.dy,seg.dx)];
      };
      const active=this.pointer.active;
      ctx.save();
      ctx.lineCap="round";
      ctx.lineJoin="round";
      ctx.globalAlpha=active?.30:.86;
      ctx.lineWidth=5.5*scale;
      ctx.strokeStyle="rgba(2,9,23,.61)";
      ctx.stroke(path);
      ctx.setLineDash([6*scale,8*scale]);
      ctx.lineWidth=3*scale;
      ctx.strokeStyle=spell.color;
      ctx.stroke(path);
      ctx.setLineDash([]);
      // A hollow brass eye marks the start. Chevrons remain visible even
      // with motion disabled, including both turns of the lightning stroke.
      function arrow(t) {
        const [x,y,a]=sample(t);
        ctx.save();
        ctx.translate(x,y); ctx.rotate(a); ctx.scale(scale,scale);
        ctx.beginPath(); ctx.moveTo(-8,-8); ctx.lineTo(3,0); ctx.lineTo(-8,8);
        ctx.lineWidth=7; ctx.strokeStyle="#101936"; ctx.stroke();
        ctx.lineWidth=3; ctx.strokeStyle="#fff6dc"; ctx.stroke();
        ctx.restore();
      }
      if (spellId==="expelliarmus") { arrow(.23); arrow(.61); }
      if (spellId==="patronum") { arrow(.23); arrow(.73); }
      else arrow(.99);
      const [ax,ay]=sample(0);
      ctx.fillStyle="#08142b";
      ctx.strokeStyle="#ffce7b";
      ctx.lineWidth=2*scale;
      ctx.beginPath(); ctx.arc(ax,ay,10*scale,0,Math.PI*2); ctx.fill();ctx.stroke();
      ctx.fillStyle="#fff1c8";
      ctx.beginPath(); ctx.arc(ax,ay,4*scale,0,Math.PI*2); ctx.fill();
      if (!active && !this.reduceMotion?.matches) {
        const phase=this.demoT, t=Math.min(1, Math.max(0,(phase-.09)/.74));
        const [x,y]=sample(t);
        ctx.globalAlpha=Math.min(1,phase*16,(1-phase)*9);
        ctx.shadowColor=spell.color; ctx.shadowBlur=11*scale;
        ctx.strokeStyle="#fffcf3"; ctx.lineWidth=2.7*scale;
        if(t>0) {
          ctx.setLineDash([length*t,length+1]);
          ctx.stroke(path);
        }
        ctx.fillStyle="#fffcf6";
        ctx.beginPath();
        for(let i=0;i<8;i++) {
          const a=i*Math.PI*.25, r=scale*(i%2?3.55:13);
          ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
        }
        ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
  }

  root.WandOverlay2D = WandOverlay2D;
})(typeof window !== "undefined" ? window : globalThis);
