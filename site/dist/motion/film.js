/* Shared real-time finishing pass: single crisp Smooth mode across all Motion games.
 * Native MSAA + contrast-adaptive sharpening (CAS) + subtle bloom + ACES Filmic tone mapping,
 * with a missed-beat adaptive governor that keeps frame pacing steady without blurring fast motion. */
(() => {
  "use strict";
  const T = window.THREE;
  if (!T) return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)") || { matches: false };
  const coarse = !!window.matchMedia?.("(pointer: coarse)")?.matches;
  const vertex = `
    varying vec2 uv0;
    void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
  `;
  // Extract highlights in linear space for clean, restrained bloom.
  const scatter = `
    varying vec2 uv0;
    uniform sampler2D frame;
    uniform vec2 texel;
    uniform float knee;
    vec3 tap(vec2 offset) {
      vec3 s=texture2D(frame,uv0+offset*texel).rgb;
      float peak=max(s.r,max(s.g,s.b));
      return min(s,vec3(6.))*smoothstep(knee,knee+.72,peak);
    }
    void main(){
      gl_FragColor=vec4(.25*(tap(vec2(-1,-1))+tap(vec2(1,-1))+tap(vec2(-1,1))+tap(vec2(1,1))),1.);
    }
  `;
  const blur = `
    varying vec2 uv0;
    uniform sampler2D frame;
    uniform vec2 axis;
    void main(){
      vec3 a=texture2D(frame,uv0).rgb*.227027;
      a+=(texture2D(frame,uv0+axis*1.384615).rgb+texture2D(frame,uv0-axis*1.384615).rgb)*.316216;
      a+=(texture2D(frame,uv0+axis*3.230769).rgb+texture2D(frame,uv0-axis*3.230769).rgb)*.070270;
      gl_FragColor=vec4(a,1.);
    }
  `;
  // Crisp CAS sharpening + restrained bloom + subtle sun/moon haze + ACES Filmic grade.
  const finish = `
    varying vec2 uv0;
    uniform vec2 texel,source;
    uniform float haze,bloom,exposure,crisp,vig;
    uniform sampler2D frame,small,wide;
    uniform vec3 warmth;
    float hash(vec2 p) {return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float luma(vec3 a){return dot(a,vec3(.2126,.7152,.0722));}
    vec3 soft(vec2 p){vec3 c=max(texture2D(frame,p).rgb,vec3(0.));return c/(1.+luma(c));}
    // Contrast-adaptive sharpening (CAS): restores micro-detail without ringing hard edges.
    vec3 keen(vec2 p){
      vec3 m=soft(p);
      if(crisp<=.001)return m/max(1.-luma(m),.02);
      vec3 a=soft(p+vec2(texel.x,0.)),b=soft(p-vec2(texel.x,0.)),c=soft(p+vec2(0.,texel.y)),d=soft(p-vec2(0.,texel.y));
      vec3 lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d)));
      vec3 w=-crisp*sqrt(clamp(min(lo,1.-hi)/max(hi,vec3(.001)),0.,1.));
      m=max((m+(a+b+c+d)*w)/(1.+4.*w),vec3(0.));
      return m/max(1.-luma(m),.02);
    }
    void main(){
      vec2 uv=uv0;
      float seed=hash(gl_FragCoord.xy);
      vec2 radial=uv-.5;
      vec3 c=keen(uv);
      vec3 glow=texture2D(small,uv).rgb*.52+texture2D(wide,uv).rgb*.72;
      c+=glow*bloom;
      if(haze>.001){
        vec3 light=vec3(0.);
        vec2 towards=source-uv;
        for(int i=0;i<8;i++){
          float u=(float(i)+seed)*.115;
          light+=texture2D(wide,uv+towards*u).rgb*(1.-u*.55);
        }
        c+=light*.075*haze*exp(-length(towards)*3.1);
      }
      c=max(c,vec3(0.))*exposure;
      float lum=luma(c);
      c=mix(vec3(lum),c,1.06);
      c*=mix(vec3(.88,.95,1.06),warmth,smoothstep(.02,.55,lum));
      c*=1.-vig*smoothstep(.08,.56,dot(radial,radial));
      c=max(vec3(0.),c);
      vec3 film=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
      gl_FragColor=vec4(film,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(seed-.5)*.004;
    }
  `;
  // [exposure, bloom, haze, knee, warmthRGB, crisp, vignette]
  const presets = {
    ROAD:  [.90, .24, .10, .88, [1.10, 1.00, .92], .17, .22],
    HALL:  [1.04, .28, .12, .82, [1.03, 1.01, 1.06], .048, .20],
    COURT: [.96, .18, .18, .92, [1.13, 1.01, .90], .17, .16],
    OCEAN: [.94, .16, .08, .90, [1.05, 1.01, .99], .15, .14]
  };
  // Adaptive pixel budgets (all crisp, stepping down smoothly only when GPU misses refresh beats).
  const BUDGETS = coarse ? [24e5, 19e5, 14e5, 10e5] : [36e5, 27e5, 20e5, 14e5];

  class Lens {
    constructor(renderer, type) {
      this.r = renderer;
      this.type = presets[type] ? type : "COURT";
      this.supported = !!renderer?.capabilities?.isWebGL2 && renderer.extensions.has("EXT_color_buffer_float");
      this.rung = 0;
      this.gaps = [];
      this.sum = 0;
      this.prior = 16.7;
      this.odd = 0;
      this.since = 0;
      this.wait = 10000;
      this.last = 0;
      this.samples = coarse ? 2 : 4;
    }
    prepare() {
      const rt = (depth = false, samples = 0) => new T.WebGLRenderTarget(2, 2, {
        type: T.HalfFloatType, depthBuffer: depth, stencilBuffer: false,
        generateMipmaps: false, samples
      });
      this.frame = rt(true, this.samples);
      this.small = rt();
      this.temp = rt();
      this.wide = rt();
      this.blurTemp = rt();
      this.scene = new T.Scene();
      this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const material = (fs, values) => new T.ShaderMaterial({
        vertexShader: vertex, fragmentShader: fs, depthTest: false, depthWrite: false,
        uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
        toneMapped: false
      });
      const [exposure, bloom, haze, knee, balance, crisp, vig] = presets[this.type];
      const texel = new T.Vector2();
      this.bright = material(scatter, { frame: this.frame.texture, knee, texel });
      this.blur = material(blur, { frame: null, axis: new T.Vector2() });
      this.final = material(finish, {
        frame: this.frame.texture, small: this.small.texture, wide: this.wide.texture,
        texel, source: new T.Vector2(this.type === "ROAD" ? .74 : .34, .88),
        haze, exposure, bloom, crisp, vig, warmth: new T.Vector3(...balance)
      });
      this.screen = new T.Mesh(new T.PlaneGeometry(2, 2), this.final);
      this.screen.frustumCulled = false;
      this.scene.add(this.screen);
    }
    pass(material, target) {
      this.screen.material = material;
      this.r.setRenderTarget(target);
      this.r.render(this.scene, this.eye);
    }
    soften(input, tmp, target, spread) {
      const u = this.blur.uniforms;
      u.frame.value = input.texture;
      u.axis.value.set(spread / target.width, 0);
      this.pass(this.blur, tmp);
      u.frame.value = tmp.texture;
      u.axis.value.set(0, spread / target.height);
      this.pass(this.blur, target);
    }
    govern(now) {
      const ms = this.last ? now - this.last : 0;
      this.last = now;
      if (ms <= 0 || ms > 250) { this.gaps.length = 0; this.sum = 0; this.prior = 16.7; return; }
      // Ignore single external OS/GC spikes while neighbouring frames are smooth.
      if (ms > 90 && this.prior < 40 && this.odd < 4) { this.odd++; this.prior = ms; return; }
      this.prior = ms;
      this.gaps.push(ms);
      this.sum += ms;
      if (this.gaps.length < 48 && this.sum < 800) return;
      const n = this.gaps.length;
      const late = this.gaps.filter((g) => g > 25).length / n;
      this.gaps.length = 0;
      this.sum = 0;
      this.odd = 0;
      if (late > 0.14 && this.rung < BUDGETS.length - 1) {
        this.rung++;
        this.since = now;
      } else if (late < 0.03 && this.rung > 0 && now - this.since > this.wait) {
        this.rung--;
        this.since = now;
        this.wait = Math.min(45000, this.wait * 1.5);
      }
    }
    render(scene, cam) {
      const r = this.r;
      if (!this.supported || r.getScissorTest() || r.getRenderTarget()) {
        // Keep split-screen tone mapping consistent with single-player.
        const prevTm = r.toneMapping;
        if (prevTm === T.NoToneMapping) r.toneMapping = T.ACESFilmicToneMapping;
        this.lastDraw = null;
        r.render(scene, cam);
        r.toneMapping = prevTm;
        return;
      }
      this.govern(performance.now());
      if (!this.frame) this.prepare();
      const w = r.domElement.width, h = r.domElement.height;
      const budget = BUDGETS[this.rung];
      const factor = Math.min(1, Math.sqrt(budget / Math.max(1, w * h)));
      const width = Math.max(2, Math.floor(w * factor)), height = Math.max(2, Math.floor(h * factor));
      if (this.frame.width !== width || this.frame.height !== height) {
        this.frame.setSize(width, height);
        for (const t of [this.small, this.temp]) t.setSize(Math.max(2, Math.ceil(width / 4)), Math.max(2, Math.ceil(height / 4)));
        for (const t of [this.wide, this.blurTemp]) t.setSize(Math.max(2, Math.ceil(width / 12)), Math.max(2, Math.ceil(height / 12)));
      }
      const u = this.final.uniforms;
      u.texel.value.set(1 / width, 1 / height);
      u.haze.value = (reduced.matches || this.rung > 1) ? 0 : presets[this.type][2];
      u.crisp.value = presets[this.type][5];
      r.setRenderTarget(this.frame);
      r.render(scene, cam);
      const calls = r.info.render.calls, triangles = r.info.render.triangles;
      this.pass(this.bright, this.small);
      this.soften(this.small, this.temp, this.small, 1.07);
      this.soften(this.small, this.blurTemp, this.wide, 1.25);
      this.pass(this.final, null);
      this.lastDraw = { calls: calls + 6, triangles: triangles + 12, width, height, rung: this.rung };
    }
    dispose() {
      if (!this.frame) return;
      for (const resource of [this.frame, this.small, this.temp, this.wide, this.blurTemp, this.bright, this.blur, this.final, this.screen.geometry]) resource.dispose();
      this.frame = this.small = this.temp = this.wide = this.blurTemp = this.screen = this.scene = this.bright = this.blur = this.final = null;
    }
  }

  window.MotionFilm = {
    Lens,
    get quality() { return "light"; },
    get reduced() { return reduced.matches; }
  };
})();
