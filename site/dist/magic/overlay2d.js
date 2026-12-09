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
      this.sparks = [];
      this.guideSpellId = null;
      this.showGuide = true;
      this.guideOffset = 0; // normalized X offset so guide sits nicely beside 3D prop
      this.demoT = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect?.width || window.innerWidth));
      const h = Math.max(240, Math.floor(rect?.height || window.innerHeight));
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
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

      // Glowing wand cursor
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

    drawGuide(ctx, w, h, spellId) {
      const pts = root.MagicGesture.GUIDES[spellId];
      const spell = root.MagicCatalog.byId(spellId);
      if (!pts || !spell) return;

      const size = Math.min(w * 0.28, h * 0.42, 260);
      const cx = w * (0.43 + this.guideOffset);
      const cy = h * 0.50;
      const bx = cx - size / 2;
      const by = cy - size / 2;

      ctx.save();
      // Faint astrolabe guide circle
      ctx.strokeStyle = "rgba(226, 190, 120, 0.22)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.56, 0, Math.PI * 2);
      ctx.stroke();

      // Dashed luminous guide polyline
      ctx.strokeStyle = spell.color;
      ctx.globalAlpha = 0.55;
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
