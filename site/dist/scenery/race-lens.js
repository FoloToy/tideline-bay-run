/* Crisp Smooth finishing pass for Bay Run: native MSAA, direct wet tarmac & rain, restrained bloom,
   contrast-adaptive sharpening (CAS) and ACES Filmic grade. No temporal smear, no shutter blur, no film grain. */
window.BayLens = (() => {
  'use strict';
  const T = THREE, S = window.BayStorm;
  const VERTEX = 'varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const DOWN = `varying vec2 uv0;uniform sampler2D frame;uniform vec2 texel;uniform float knee;
    vec3 tap(vec2 o){vec3 s=texture2D(frame,uv0+o*texel).rgb;if(knee>0.){s=min(max(s,vec3(0.)),vec3(24.));float k=max(s.r,max(s.g,s.b));s*=smoothstep(knee,knee*2.4,k);s/=1.+k*.055;}return s;}
    void main(){gl_FragColor=vec4((tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.1875+tap(vec2(0.))*.25,1.);}`;
  const UP = `varying vec2 uv0;uniform sampler2D frame;uniform vec2 texel;uniform float gain;
    void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(frame,uv0+vec2(x,y)*texel).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*gain,1.);}`;
  const FINISH = `varying vec2 uv0;uniform sampler2D frame,glow;uniform float clock,exposure,enlarge,crisp,gleam;uniform vec2 texel;
    float luma(vec3 a){return dot(a,vec3(.2126,.7152,.0722));}
    float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    vec3 soft(vec2 p){vec3 c=max(textureLod(frame,p,0.).rgb,vec3(0.));return c/(1.+luma(c));}
    // Firefly-safe Contrast-Adaptive Sharpening (CAS): keeps tire lettering, decals and suspension crisp while damping 1px specular fireflies.
    vec3 keen(vec2 p){
      vec3 m=soft(p);
      if(crisp<=.001)return m/max(1.-luma(m),.02);
      vec3 a=soft(p+vec2(texel.x,0.)),b=soft(p-vec2(texel.x,0.)),c=soft(p+vec2(0.,texel.y)),d=soft(p-vec2(0.,texel.y));
      vec3 lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d)));
      float span=luma(hi)-luma(lo);
      float guard=1.-smoothstep(.38,.78,span);
      vec3 w=-crisp*guard*sqrt(clamp(min(lo,1.-hi)/max(hi,vec3(.001)),0.,1.));
      m=max((m+(a+b+c+d)*w)/(1.+4.*w),vec3(0.));
      return m/max(1.-luma(m),.02);
    }
    void main(){
      vec2 uv=uv0;
      float seed=hash(gl_FragCoord.xy+5.588238*floor(mod(clock*60.,64.)));
      vec3 c=keen(uv);
      vec3 bloom=texture2D(glow,uv).rgb;
      c+=bloom*gleam;
      c*=exposure;
      float lum=luma(c);
      c=mix(vec3(lum),c,1.12);
      c*=mix(vec3(.93,.995,1.08),vec3(1.03,1.,.965),smoothstep(.02,.55,lum));
      vec2 r=(uv0-.5)*vec2(1.06,1.);
      c*=1.-.52*smoothstep(.12,.64,dot(r,r)*1.32);
      c=max(c,vec3(0.));
      vec3 a=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
      gl_FragColor=vec4(a,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(seed-.5)*.004;
    }`;

  const LEVELS = 3;
  /* Single sharp Smooth quality ladder: 1:1 native 2x MSAA (px === cap), no temporal smear, no SSR/haze blur.
     Keeps lettering, vents and suspension razor sharp at speed while cutting GPU cost below the old multi-pass lens. */
  const RUNGS = [
    {px: 26e5, cap: 26e5, spray: .44, cars: 5, toll: 1.32},
    {px: 21e5, cap: 21e5, spray: .40, cars: 4, toll: 1.08},
    {px: 16.5e5, cap: 16.5e5, spray: .35, cars: 4, toll: .88},
    {px: 13e5, cap: 13e5, spray: .30, cars: 3, toll: .72},
    {px: 10e5, cap: 10e5, spray: .24, cars: 3, toll: .58},
    {px: 7.6e5, cap: 7.6e5, spray: .18, cars: 2, toll: .45}
  ], LAST = RUNGS.length - 1, KEY = 'motion.bay.sharp.v3';
  const PARTY = RUNGS.map((r) => ({...r, spray: r.spray * .7, cars: Math.min(r.cars, 3)}));
  const briskest = (gaps) => { let least = Infinity; for (let i = 8, sum = gaps.slice(0, 8).reduce((a, b) => a + b, 0); i <= gaps.length; i++) { least = Math.min(least, sum / 8); sum += gaps[i] - gaps[i - 8]; } return least; };

  class Lens {
    constructor(renderer) {
      this.r = renderer;
      this.coarse = !!window.matchMedia?.('(pointer: coarse)')?.matches;
      const maxS = renderer?.capabilities?.maxSamples || 2;
      this.samples = Math.min(4, maxS);
      this.room = false;
      this.rung = this.coarse ? 2 : 0;
      this.known = false;
      this.cost = 0;
      try {
        const kept = JSON.parse(localStorage.getItem(KEY));
        if (Number.isInteger(kept?.rung)) {
          this.rung = Math.min(LAST, Math.max(this.coarse ? 1 : 0, kept.rung));
          this.known = true;
        }
      } catch (e) {}
      this.pace = {
        frames: 0, sum: 0, gaps: [], work: 0, gpu: [], since: 0, late: 0, wait: 12000,
        trial: -1e9, started: 0, vain: 0, fall: null, test: 0, tested: false,
        tick: 16.7, skip: 1, shown: 0, stuck: 0, barred: false, half: false,
        back: null, cap: Infinity, rest: 0
      };
      this.supported = !!renderer?.capabilities?.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
      this.exposure = 1;
    }
    get clear() { return true; }
    get active() { return this.supported; }
    get top() { return this.coarse ? 1 : 0; }
    toll(k) { return RUNGS[Math.max(0, Math.min(LAST, k))].toll; }
    get spec() { return (this.panels > 2 ? PARTY : RUNGS)[Math.max(0, Math.min(LAST, this.rung))]; }
    get heed() { return this.active ? this.spec.cars : 3; }
    get stage() { return 28e5 * (this.ease ?? 1); }
    ratio(w, h, panels = 1) {
      this.panels = panels;
      const most = this.coarse ? 1.85 : 2.0;
      const cap = this.pace.cap = Math.min(this.pace.cap, this.spec.cap);
      return Math.max(.65, Math.min(window.devicePixelRatio || 1, panels > 1 ? Math.min(most, 1.45) : most, Math.sqrt(cap / Math.max(1, w * h))));
    }
    prepare() {
      const half = {type: T.HalfFloatType, depthBuffer: false, stencilBuffer: false, generateMipmaps: false};
      this.frame = new T.WebGLRenderTarget(2, 2, {...half, depthBuffer: true, samples: this.samples});
      this.chain = Array.from({length: LEVELS}, () => new T.WebGLRenderTarget(2, 2, half));
      this.scene = new T.Scene();
      this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const make = (fragmentShader, uniforms = {}, more = {}) => new T.ShaderMaterial({
        vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms, ...more
      });
      this.grain = {value: new T.Vector2()};
      this.down = make(DOWN, {frame: {value: null}, texel: {value: new T.Vector2()}, knee: {value: 0}});
      this.up = make(UP, {frame: {value: null}, texel: {value: new T.Vector2()}, gain: {value: 1}}, {
        transparent: true, blending: T.AdditiveBlending, premultipliedAlpha: true
      });
      this.finish = make(FINISH, {
        frame: {value: this.frame.texture}, glow: {value: this.chain[0].texture},
        clock: S.air.clock, exposure: {value: 1}, enlarge: {value: 1},
        crisp: {value: .18}, gleam: {value: .042}, texel: this.grain
      });
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.finish);
      this.quad.frustumCulled = false;
      this.scene.add(this.quad);
    }
    size(w, h) {
      if (this.frame.width === w && this.frame.height === h) return;
      this.frame.setSize(w, h);
      const a = Math.max(2, Math.ceil(w / 4)), b = Math.max(2, Math.ceil(h / 4));
      this.chain.forEach((t, i) => t.setSize(Math.max(2, Math.ceil(a / 2 ** i)), Math.max(2, Math.ceil(b / 2 ** i))));
    }
    govern(ms, now) {
      const p = this.pace, gl = this.r.getContext(), rung = this.rung;
      this.weigh(p, gl, ms, now);
      if (this.rung !== rung) p.rest = 8;
    }
    weigh(p, gl, ms, now) {
      if (p.near !== p.close) { p.close = p.near; p.gaps = []; p.gpu = []; p.sum = p.work = p.late = 0; p.since = now; }
      if (p.timer === undefined) p.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') || null;
      if (p.query && !p.open && gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(p.timer.GPU_DISJOINT_EXT)) p.gpu.push(gl.getQueryParameter(p.query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(p.query); p.query = null;
      }
      if (p.timer && !p.query && p.frames++ % 4 === 0) { p.query = gl.createQuery(); gl.beginQuery(p.timer.TIME_ELAPSED_EXT, p.query); p.open = true; }
      if (p.rest > 0) { p.rest--; p.gaps = []; p.gpu = []; p.sum = p.work = 0; return; }
      if (ms > 250) { p.prior = ms; p.gaps = []; p.sum = p.late = p.work = 0; p.gpu = []; p.started = now; if (++p.stuck > 2 && this.rung < LAST) { p.stuck = 0; p.since = now; p.kept = false; this.rung = LAST; } return; }
      const lone = ms > 90 && p.prior < 40 && p.odd < 4; p.prior = ms;
      if (lone) { p.odd++; p.stuck = 0; return; }
      if (ms > 0) { p.gaps.push(ms); p.sum += ms; p.stuck = 0; }
      p.started ||= now;
      if (p.gaps.length < 45 && (p.sum < 620 || p.gaps.length < 10)) return;
      p.tick = Math.min(p.tick, Math.max(4, briskest(p.gaps) / p.skip));
      const gaps = p.gaps.sort((a, b) => a - b), n = gaps.length, mean = p.sum / n;
      const gpu = p.gpu.length > 2 ? p.gpu.sort((a, b) => a - b)[p.gpu.length >> 1] : null, work = p.work / n;
      const wait = now - p.began < 20000 ? Math.min(p.wait, 5000) : p.wait;
      const beat = p.tick * p.skip, missed = gaps.filter((g) => g > beat + p.tick * .5).length / n;
      p.gaps = []; p.sum = p.work = p.odd = 0; p.gpu = [];
      this.load = {mean, gpu, work, missed, beat, worst: gaps[n - 1], rung: this.rung};
      if (p.test) { const plain = p.test; p.test = 0; p.since = now; p.late = 0; if (mean > plain * 1.15) this.rung = LAST; else p.vain = mean; return; }
      const late = missed > .07 && (gpu === null || gpu > beat * .5 || mean > beat * 1.5);
      if (late && p.near && mean < beat * 2.2) return;
      if (late) {
        p.late++;
        if (p.late < 2 && (this.rung === LAST || mean < beat * 1.5 && now - p.started > 4000)) { p.since = now; return; }
        p.since = now; p.late = 0; p.kept = false;
        if (p.back !== null) { this.rung = p.back; p.back = null; p.skip *= 2; p.half = p.barred = true; return; }
        if (now - p.trial < 6000) { p.wait = Math.min(160000, p.wait * 2); p.barred = true; }
        const even = Math.ceil(gaps[Math.floor(n * .85)] / p.tick - .35);
        const most = Math.floor(17.6 / p.tick);
        if (even > p.skip && most > p.skip) { p.skip = Math.min(even, most); return; }
        const halve = () => { if (missed < .22 || p.near || p.skip * p.tick * 2 > 34) return; p.skip *= 2; p.half = true; };
        if (mean < p.vain * 1.3) { halve(); p.barred ||= p.half; return; }
        p.vain = 0; p.fall ??= this.rung;
        if (this.rung === LAST) { if (!p.tested && p.fall < 5 && !(gpu > beat * .7)) { p.tested = true; p.test = mean; this.rung = Math.max(p.fall, 3); } else halve(); return; }
        let to = this.rung + (mean > beat * 2.6 ? 3 : mean > beat * 1.7 ? 2 : 1);
        if (gpu > beat * .5) for (to = this.rung + 1; to < this.rung + 3 && to < LAST && gpu * this.toll(to) / this.toll(this.rung) > beat * .8;) to++;
        this.rung = Math.min(LAST, to);
        return;
      }
      p.late = p.vain = 0; p.fall = null;
      if (!p.kept && now - p.since > 5000) this.keep();
      if (p.half && !p.barred && gpu !== null && now - p.since > wait && gpu * this.toll(LAST) / this.toll(this.rung) < beat * .3) {
        p.skip /= 2; p.half = false; p.back = this.rung; this.rung = LAST; p.since = p.trial = now; return;
      }
      if (now - p.since > 6000) p.back = null;
      if (this.rung <= this.top || p.barred || now - p.since < (gpu === null ? p.wait * 3 : wait)) return;
      let to = this.rung - 1;
      if (gpu !== null) {
        const fits = (k) => gpu * this.toll(k) / this.toll(this.rung) < beat * .72;
        if (!fits(to)) { p.since = now; return; }
        while (to > this.top && fits(to - 1)) to--;
      }
      this.rung = to; p.since = p.trial = now; p.kept = false;
    }
    probe() {
      const at = [], count = (t) => { at.push(t); if (at.length < 40) return requestAnimationFrame(count); this.refresh = Math.min(16.7, Math.max(4, briskest(at.slice(1).map((v, i) => v - at[i])))); };
      requestAnimationFrame(count);
    }
    early(now) {
      const p = this.pace;
      if (p.skip > 1 && this.active && now - p.shown < (p.skip - .5) * p.tick) return true;
      p.shown = now; return false;
    }
    keep() { this.pace.kept = true; this.known = true; try { localStorage.setItem(KEY, JSON.stringify({rung: Math.max(0, this.rung)})); } catch (e) {} }
    begin() {
      this.rung = Math.max(this.top, Math.min(LAST, this.rung));
      const tick = this.refresh || 16.7, half = this.pace.half && !!this.pace.timer;
      Object.assign(this.pace, {
        near: false, close: false, odd: 0, prior: 99, began: performance.now(), sum: 0, gaps: [],
        work: 0, late: 0, stuck: 0, barred: false, started: 0, since: performance.now(), fall: null,
        vain: 0, test: 0, tested: false, gpu: [], tick, skip: half ? Math.floor(34 / tick) : 1,
        shown: 0, half, back: null, cap: Infinity, rest: 10
      });
      this.last = this.stamp = 0;
    }
    gauge(paint) {
      if (this.known || !this.active) return;
      const gl = this.r.getContext(), px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let each = 0;
      this.sizing = true;
      try {
        this.rung = 1; paint(); read();
        const from = performance.now(); paint(); read(); each = performance.now() - from;
        if (each < 60) { const again = performance.now(); paint(); paint(); read(); each = Math.min(each, (performance.now() - again) / 2); }
      } finally { this.sizing = false; }
      this.cost = each;
      this.rung = Math.max(this.top, each < 5.5 ? 0 : each < 9 ? 1 : each < 14 ? 2 : each < 22 ? 3 : 4);
    }
    settle() { const p = this.pace; if (!p.open) return; const gl = this.r.getContext(); gl.endQuery(p.timer.TIME_ELAPSED_EXT); p.open = false; }
    pass(material, target) { this.quad.material = material; this.r.setRenderTarget(target); this.r.render(this.scene, this.eye); }
    render(scene, fx, camera, o = {}) {
      const r = this.r, air = S.air;
      camera.updateMatrixWorld();
      if (!o.plain) S.look(camera);
      if (!this.active) {
        if (this.frame) this.dispose();
        air.mirror.value = air.tagged.value = 0;
        r.render(scene, camera);
        if (fx) { const clear = r.autoClear; r.autoClear = false; fx.uniforms.soft.value = 0; r.render(fx.scene, camera); r.autoClear = clear; }
        this.lastDraw = {...r.info.render};
        return;
      }
      if (!this.frame) this.prepare();
      const began = performance.now();
      if (!o.seat && !o.plain) {
        const now = this.stamp || began, ms = now - (this.last || now);
        this.last = now; this.stamp = 0; this.pace.near = !!o.near;
        this.govern(ms, now);
      }
      const spec = o.plain ? {px: this.stage} : this.spec;
      const view = o.view, w = Math.round(view ? view.w : r.domElement.width), h = Math.round(view ? view.h : r.domElement.height);
      const budget = spec.px / (o.panels || 1);
      const k = Math.min(1, Math.sqrt(budget / Math.max(1, w * h)));
      const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
      this.size(W, H);

      const auto = r.autoClear, scissor = r.getScissorTest();
      r.setScissorTest(false);
      r.autoClear = true;
      air.mirror.value = 0;
      air.tagged.value = 0;
      S.gate.gate.value = null;
      S.gate.gateOn.value = 0;
      // Direct MSAA scene + rain/sparks/tags + light tyre spray into one crisp target.
      for (const m of o.loose || []) m.visible = true;
      r.setRenderTarget(this.frame);
      r.render(scene, camera);
      if (fx && !o.plain) {
        r.autoClear = false;
        fx.uniforms.soft.value = 0;
        r.render(fx.scene, camera);
        r.autoClear = true;
      }
      const calls = r.info.render.calls, triangles = r.info.render.triangles;

      // Subtle crisp bloom only on intense headlights, taillights and track lamps.
      const d = this.down.uniforms, u = this.up.uniforms;
      this.chain.forEach((t, i) => {
        const from = i ? this.chain[i - 1] : this.frame;
        d.frame.value = from.texture;
        d.texel.value.set(1 / from.width, 1 / from.height);
        d.knee.value = i ? 0 : 1.05;
        this.pass(this.down, t);
      });
      r.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) {
        const from = this.chain[i];
        u.frame.value = from.texture;
        u.texel.value.set(1 / from.width, 1 / from.height);
        u.gain.value = i > 1 ? 1.18 : 1;
        this.pass(this.up, this.chain[i - 1]);
      }

      const f = this.finish.uniforms;
      f.frame.value = this.frame.texture;
      f.exposure.value = this.exposure;
      f.enlarge.value = w / W;
      f.crisp.value = o.plain ? .15 : .185;
      f.gleam.value = o.plain ? .075 : .038;
      this.grain.value.set(1 / W, 1 / H);
      r.setRenderTarget(null);
      if (view) {
        const pr = r.getPixelRatio();
        r.setViewport(view.x / pr, view.y / pr, view.w / pr, view.h / pr);
        r.setScissor(view.x / pr, view.y / pr, view.w / pr, view.h / pr);
        r.setScissorTest(true);
      }
      this.quad.material = this.finish;
      r.render(this.scene, this.eye);
      r.autoClear = auto;
      r.setScissorTest(scissor);
      if (o.last !== false) this.settle();
      this.pace.work += performance.now() - began;
      this.lastDraw = {calls: calls + 9, triangles, width: W, height: H, rung: this.rung, load: this.load};
    }
    compile(fx, camera) {
      if (!this.active) return;
      if (!this.frame) this.prepare();
      const r = this.r;
      for (const m of [this.down, this.up]) { this.quad.material = m; r.setRenderTarget(this.chain[0]); r.compile(this.scene, this.eye); }
      if (fx) r.compile(fx, camera);
      this.quad.material = this.finish; r.setRenderTarget(null); r.compile(this.scene, this.eye);
    }
    cut() {}
    dispose() {
      if (!this.frame) return;
      for (const t of [this.frame, ...this.chain, this.down, this.up, this.finish, this.quad.geometry]) t.dispose();
      this.frame = null;
    }
  }
  const able = () => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const yes = !!gl?.getExtension('EXT_color_buffer_float');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return yes;
  };
  return {Lens, able};
})();
