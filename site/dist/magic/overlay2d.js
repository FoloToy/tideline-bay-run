(function (root) {
  "use strict";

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
      this.guideOffset = 0; // normalized X offset so guide sits nicely beside 3D prop
      this.demoT = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      this.dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4500000 / (w * h)));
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
        vy: (Math.random() - 0.5) * 65 - 20,
        life: 0.38 + Math.random() * 0.25,
        maxLife: 0.63,
        r: 1.5 + Math.random() * 2.3,
        color
      });
    }

    step(dt) {
      this.demoT = (this.demoT + dt * 0.52) % 1;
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

      if (this.guideSpellId && this.showGuide) {
        this.drawGuide(ctx, w, h, this.guideSpellId);
      }

      // Sparks
      ctx.save();
      for (const s of this.sparks) {
        const a = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = a * 0.85;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Keep each wand on its own side without clipping the recognition data.
      for (const [side,path] of this.dualTrails.entries()) {
        if (!path.length) continue;
        const color = side ? "#ffab86" : "#75fadd";
        // Scale the whole stroke uniformly. Per-axis saturation bends long
        // diagonals and turns a round spell into a squashed oval.
        const room=Math.min(w*.214,h*.31);
        let extent=34;
        for (const p of path) extent=Math.max(extent,Math.abs(p.x-path[0].x),Math.abs(p.y-path[0].y));
        const unit=room/extent;
        ctx.save();
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.shadowColor = ctx.strokeStyle = color;
        ctx.shadowBlur = 10;
        ctx.lineWidth = Math.min(6, w / 96);
        ctx.beginPath();
        let x, y;
        for (const point of path) {
          x = (.25 + .5 * side) * w + unit * (point.x-path[0].x);
          y = .52 * h + unit * (point.y-path[0].y);
          ctx.lineTo(x,y);
        }
        ctx.stroke();
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI*2);
        ctx.fill();
        ctx.restore();
      }

      // Wand ribbon trail
      if (this.trail.length >= 2) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.shadowColor = this.pointer.color;
        ctx.shadowBlur = 16;
        for (let i = 1; i < this.trail.length; i++) {
          const a = this.trail[i - 1];
          const b = this.trail[i];
          const t = i / this.trail.length;
          ctx.strokeStyle = this.pointer.color;
          ctx.globalAlpha = 0.2 + t * 0.8;
          ctx.lineWidth = 2.5 + t * 7;
          ctx.beginPath();
          ctx.moveTo(a.x * w, a.y * h);
          ctx.lineTo(b.x * w, b.y * h);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (this.hidePointer) return;
      const px = this.pointer.x * w;
      const py = this.pointer.y * h;
      ctx.save();
      const rad = this.pointer.active ? 28 : 16;
      const g = ctx.createRadialGradient(px, py, 1, px, py, rad);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.35, this.pointer.color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    guideBox() {
      return WandOverlay2D.guideBox(this.w,this.h,this.guideOffset);
    }

    static guideBox(w,h,offset) {
      // Match a typical 24° sweep between the guide's 12% and 88% dots.
      const size = Math.min(w,h) * .75;
      const cx = w * (.43 + offset), cy = h * .5;
      return { size, bx: cx - size/2, by: cy - size/2 };
    }

    // The guide picks the starting dot only. Use the same CSS pixels per
    // degree on both axes. Do not refit earlier points to the stroke bounds.
    static penProjector(w,h,spellId,offset,start) {
      const {size,bx,by} = WandOverlay2D.guideBox(w,h,offset);
      const anchor = root.MagicGesture.GUIDES[spellId]?.[0] || {x:.5,y:.5};
      const pixelsPerDegree = Math.min(w,h)/42;
      const axis = (origin,total) => {
        const inset = Math.min(12,total*.04);
        return delta => {
          const room = (delta < 0 ? origin : total-origin) - inset;
          if (room<=0) return origin/total;
          const d = Math.abs(delta)*pixelsPerDegree, linear = room*.78;
          const travel = d <= linear ? d : linear + (room-linear)*Math.tanh((d-linear)/(room-linear));
          return (origin + Math.sign(delta)*travel)/total;
        };
      };
      const x=axis(bx+anchor.x*size,w), y=axis(by+anchor.y*size,h);
      return p=>({x:x(p.x-start.x), y:y(p.y-start.y)});
    }

    penPath(path) {
      const project=WandOverlay2D.penProjector(this.w,this.h,this.guideSpellId,this.guideOffset,path[0]);
      return path.map(project);
    }

    drawGuide(ctx, w, h, spellId) {
      const pts = root.MagicGesture.GUIDES[spellId];
      const spell = root.MagicCatalog.byId(spellId);
      if (!pts || !spell) return;

      const {size,bx,by} = this.guideBox();

      ctx.save();
      // Dashed luminous guide polyline
      ctx.strokeStyle = spell.color;
      ctx.globalAlpha = this.pointer.active ? .34 : .62;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 8]);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = bx + p.x * size;
        const y = by + p.y * size;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Start indicator node
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#fff5d6";
      ctx.beginPath();
      ctx.arc(bx + pts[0].x * size, by + pts[0].y * size, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Let the player's own tip replace the animated bead during a stroke.
      if (this.pointer.active) { ctx.restore(); return; }
      // Animated tracer bead
      const resampled = root.MagicGesture.resample(pts, 32);
      const pt = resampled[Math.min(31, Math.floor(this.demoT * 31))];
      ctx.fillStyle = spell.color;
      ctx.shadowColor = spell.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(bx + pt.x * size, by + pt.y * size, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  root.WandOverlay2D = WandOverlay2D;
})(typeof window !== "undefined" ? window : globalThis);
