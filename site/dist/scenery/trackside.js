/* Everything a night race brings to the bay: walls, debris fence, LED boards, foam barriers, stands, crowd,
   start lights and the big screen. Sponsors other than FoloToy are invented. Lateral positions are metres from the centreline. */
window.BayTrackside = (() => {
  'use strict';
  const T = THREE, S = window.BayStorm, TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rng = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const V = (x, y, z) => new T.Vector3(x, y, z), COOL = [1, 1.03, 1.12], WARM = [1.3, .76, .36];
  // Stretches of the lap, [from, to, side]. Side 1 is the sea.
  const PLAN = {
    wall: [[-17, 28, 1], [-17, 28, -1], [236, 392, 1], [266, 342, -1]],
    quay: [[31, 111, -1]],
    armco: [[28, 113, 1], [151, 236, 1], [600, 641, 1], [196, 235, -1], [343, 395, -1], [435, 469, -1], [514, 570, -1]],
    foam: [[114, 150, 1], [236, 265, -1], [396, 434, -1], [488, 524, 1], [601, 634, -1], [642, 677, 1]],
    stone: [[393, 469, 1], [476, 487, 1], [525, 599, 1]],
    posts: [[113, 195, -1], [476, 513, -1], [571, 600, -1], [636, 676, -1]]
  };

  /* ---------- drawing ---------- */

  const FACE = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif';
  function boards() {
    const c = document.createElement('canvas'), w = c.width = 2048, h = 1024, row = 128; c.height = h;
    const g = c.getContext('2d'); g.textBaseline = 'middle';
    const text = (s, x, y, size, style = 'italic 900', align = 'center', wide = 900) => { g.textAlign = align; g.font = `${style} ${size}px ${FACE}`; g.fillText(s, x, y, wide); };
    const ads = [
      (x) => { g.fillStyle = '#0a2fd0'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#ff5a1f'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 60 + k * 44, 104); g.lineTo(x + 104 + k * 44, 24); g.lineTo(x + 130 + k * 44, 24); g.lineTo(x + 86 + k * 44, 104); g.fill(); } g.fillStyle = '#fff'; text('TIDELINE', x + 590, 68, 116); },
      (x) => { g.fillStyle = '#ffc800'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#0c0c0e'; text('HALYARD', x + 430, 68, 112, '900'); g.fillRect(x + 760, 0, 14, row); text('MARINE', x + 890, 46, 46, '800'); text('RIGGING', x + 890, 88, 46, '800'); },
      (x) => { g.fillStyle = '#f2f6f6'; g.fillRect(x, 0, 1024, row); g.strokeStyle = '#00a7a0'; g.lineWidth = 13; g.beginPath(); for (let k = 0; k <= 60; k++) g.lineTo(x + 60 + k * 3.4, 64 + Math.sin(k * .42) * 24); g.stroke(); g.fillStyle = '#06343c'; text('saltline', x + 600, 58, 92, 'italic 800'); },
      (x) => { g.fillStyle = '#05080a'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#4be38b'; text('KELPWORKS', x + 512, 68, 108, '900'); g.fillRect(x + 50, 112, 924, 6); },
      (x) => { g.fillStyle = '#d5130f'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + 70, 98); g.quadraticCurveTo(x + 130, 10, x + 216, 34); g.quadraticCurveTo(x + 152, 48, x + 130, 98); g.fill(); text('PETREL OIL', x + 610, 68, 112); },
      (x) => { g.fillStyle = '#071c44'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#ff7a2f'; g.fillRect(x + 46, 26, 76, 76); g.fillStyle = '#071c44'; text('N', x + 84, 68, 76, '900'); g.fillStyle = '#fff'; text('NORTH QUAY', x + 590, 68, 104, '800'); },
      (x) => { g.fillStyle = '#f4f4f0'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#0c0d10'; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(x + i * 32, j * 32, 32, 32); text('BAY RUN', x + 520, 68, 112); g.fillStyle = '#d5130f'; text('GP', x + 880, 68, 112); },
      (x) => { g.fillStyle = '#0c0d10'; g.fillRect(x, 0, 1024, row); g.fillStyle = '#fff'; text('FoloToy', x + 300, 66, 104, '800', 'center', 420); g.fillStyle = '#ff6a3a'; text('AI PASSPORT', x + 740, 68, 84, '900', 'center', 480); }
    ];
    ads.forEach((draw, k) => { for (const x of [0, 1024]) { g.save(); g.beginPath(); g.rect(x, k * row, 1024, row); g.clip(); g.translate(0, k * row); draw(x); g.restore(); } });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
  }

  // Four hospitality rooms seen through glass: downlights, a bar at the back and guests against the light.
  function rooms() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'), roll = rng(1907);
    for (let r = 0; r < 4; r++) {
      const x = r * 256; g.save(); g.beginPath(); g.rect(x, 0, 256, 128); g.clip();
      let f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, '#8a5a30'); f.addColorStop(.45, '#c98a4c'); f.addColorStop(1, '#3a2415'); g.fillStyle = f; g.fillRect(x, 0, 256, 128);
      for (let k = 0; k < 6; k++) { const px = x + 22 + k * 43; f = g.createRadialGradient(px, 8, 1, px, 8, 46); f.addColorStop(0, '#fff3d8'); f.addColorStop(.12, '#ffdca0cc'); f.addColorStop(1, '#ffc87000'); g.fillStyle = f; g.fillRect(px - 48, 0, 96, 70); }
      g.fillStyle = '#2b1a10'; g.fillRect(x + 20, 70, 216, 6); for (let k = 0; k < 18; k++) { g.fillStyle = ['#e8c27a', '#7fae8a', '#b7583a', '#d9d4c4'][Math.floor(roll() * 4)]; g.fillRect(x + 26 + k * 11.5, 54 + roll() * 5, 4, 15); }
      if (r % 2) { g.fillStyle = '#0c1c33'; g.fillRect(x + 92, 26, 70, 36); g.fillStyle = '#8fc4ff'; g.fillRect(x + 95, 29, 64, 30); g.fillStyle = '#d23a2a'; g.fillRect(x + 112, 42, 22, 8); }
      for (let k = 0; k < 7; k++) { const px = x + 14 + roll() * 228, s = .8 + roll() * .45, y = 128; g.fillStyle = ['#120c0a', '#1b1512', '#0b0d14', '#2a1a16'][Math.floor(roll() * 4)]; g.beginPath(); g.ellipse(px, y - 62 * s, 7 * s, 9 * s, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(px - 17 * s, y); g.quadraticCurveTo(px - 18 * s, y - 50 * s, px, y - 52 * s); g.quadraticCurveTo(px + 18 * s, y - 50 * s, px + 17 * s, y); g.fill(); }
      g.fillStyle = '#0a0b0d'; for (const px of [0, 84, 170, 253]) g.fillRect(x + px, 0, 3, 128); g.restore();
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  /* ---------- geometry ---------- */

  class Kit {
    constructor(track) { this.track = track; this.parts = new Map(); this.tints = new Map(); }
    part(name) { if (!this.parts.has(name)) this.parts.set(name, {p: [], n: [], c: [], uv: [], i: [], slot: []}); return this.parts.get(name); }
    tint(hex) { if (Array.isArray(hex)) return hex; if (!this.tints.has(hex)) { const c = new T.Color(hex); this.tints.set(hex, [c.r, c.g, c.b]); } return this.tints.get(hex); }
    road(d, x, y) { const p = this.track.sample(d, x); return V(p.x, p.y + y, p.z); }
    // A right-handed frame standing at one point of the track: x to the sea, z down the road.
    frame(d, x = 0, turn = 0) {
      const f = this.track.sample(d, x), h = f.heading + turn, c = Math.cos(h), s = Math.sin(h);
      const at = (a, y, b) => V(f.x + c * a - s * b, f.y + y, f.z - s * a - c * b); at.origin = f; at.turn = h; return at;
    }
    quad(name, a, b, c, d, hex, uv = [0, 0, 1, 0, 1, 1, 0, 1], slot = 0) {
      const g = this.part(name), k = this.tint(hex), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), start = g.p.length / 3;
      [a, b, c, d].forEach((p, j) => { g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.c.push(...k); g.uv.push(uv[j * 2], uv[j * 2 + 1]); g.slot.push(slot); });
      g.i.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    // Box in a frame: centre x, base y, centre z.
    box(name, at, x, y, z, w, h, l, hex, chamfer = 0) {
      const q = (a, b, c) => at(x + a * w / 2, y + b * h, z + c * l / 2), k = chamfer;
      const f = [[-1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], [1, 0, -1, -1, 0, -1, -1, 1, -1, 1, 1, -1], [1, 0, 1, 1, 0, -1, 1, 1, -1, 1, 1, 1], [-1, 0, -1, -1, 0, 1, -1, 1, 1, -1, 1, -1], [-1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, -1], [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]];
      if (!k) { for (const [a, b, c, d, e, g, m, n, o, r, s, t] of f) this.quad(name, q(a, b, c), q(d, e, g), q(m, n, o), q(r, s, t), hex); return; }
      // Rounded in plan and at the top, for moulded plastic.
      const ring = (inset, yy) => { const out = [], a = w / 2 - inset, b = l / 2 - inset, r = Math.min(k, a, b); for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let j = 0; j < 4; j++) { const t = (from + j / 3) * Math.PI / 2; out.push(at(x + sx * (a - r) + Math.cos(t) * r, y + yy, z + sz * (b - r) + Math.sin(t) * r)); } return out; };
      const rows = [ring(k * .4, 0), ring(0, k * .5), ring(0, h - k), ring(k * .35, h - k * .25), ring(k, h)], g = this.part(name), tint = this.tint(hex), base = g.p.length / 3, n = rows[0].length, mid = at(x, y + h * .5, z);
      rows.forEach((row, j) => row.forEach((p) => { const v = p.clone().sub(mid); v.y = j < 3 ? 0 : v.y * (j === 4 ? 6 : 1.2); v.normalize(); g.p.push(p.x, p.y, p.z); g.n.push(v.x, v.y, v.z); g.c.push(...tint); g.uv.push(0, 0); g.slot.push(0); }));
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * n + i, b = base + j * n + (i + 1) % n; g.i.push(a, a + n, b + n, a, b + n, b); }
      for (let i = 1; i < n - 1; i++) g.i.push(base + 4 * n, base + 4 * n + i + 1, base + 4 * n + i);
    }
    beam(name, a, b, r, hex, sides = 6, r2 = r) {
      const g = this.part(name), k = this.tint(hex), d = b.clone().sub(a).normalize(), x = V(0, 1, 0).cross(d); if (x.lengthSq() < .003) x.set(1, 0, 0); x.normalize(); const y = d.clone().cross(x), start = g.p.length / 3;
      for (const [p, rr] of [[a, r], [b, r2]]) for (let j = 0; j < sides; j++) { const t = TAU * j / sides, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); g.p.push(p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr); g.n.push(n.x, n.y, n.z); g.c.push(...k); g.uv.push(0, 0); g.slot.push(0); }
      for (let j = 0; j < sides; j++) { const m = (j + 1) % sides; g.i.push(start + j, start + m, start + sides + m, start + j, start + sides + m, start + sides + j); }
    }
    /* Pull a section [[x, y], ...] along the road. `hard` keeps the corners of the section crisp. */
    sweep(name, section, from, to, side, hex, {step = 2, hard = false, tone = null, base = 0} = {}) {
      const n = Math.max(1, Math.ceil((to - from) / step)), g = this.part(name), k = this.tint(hex), pts = hard ? section.slice(1).flatMap((p, j) => [section[j], p]) : section, wide = pts.length, start = g.p.length / 3, normals = [];
      for (let j = 0; j < wide; j++) {
        const a = hard ? pts[j - j % 2] : pts[Math.max(0, j - 1)], b = hard ? pts[j - j % 2 + 1] : pts[Math.min(wide - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; normals.push([-dy / l, dx / l]);
      }
      for (let i = 0; i <= n; i++) {
        const d = from + (to - from) * i / n, f = this.track.sample(d), c = Math.cos(f.heading), s = Math.sin(f.heading), shade = tone ? tone(d) : 1;
        for (let j = 0; j < wide; j++) { const [x, y] = pts[j], p = this.track.sample(d, side * x), [nx, ny] = normals[j]; g.p.push(p.x, p.y + y + base, p.z); g.n.push(c * nx * side, ny, -s * nx * side); g.c.push(k[0] * shade, k[1] * shade, k[2] * shade); g.uv.push(d, y); g.slot.push(0); }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < wide - 1; j += hard ? 2 : 1) { const a = start + i * wide + j, b = a + wide; if (side > 0) g.i.push(a, b, b + 1, a, b + 1, a + 1); else g.i.push(a, b + 1, b, a, a + 1, b + 1); }
    }
    build(name, material, extra = {}) {
      const s = this.parts.get(name); if (!s) return null;
      const g = new T.BufferGeometry();
      for (const [key, list, size] of [['position', s.p, 3], ['normal', s.n, 3], ['color', s.c, 3], ['uv', s.uv, 2], ['slot', s.slot, 1]]) g.setAttribute(key, new T.Float32BufferAttribute(list, size));
      g.setIndex(s.i); g.computeBoundingSphere();
      const m = new T.Mesh(g, material); m.name = '赛道设施 ' + name; Object.assign(m, extra); return m;
    }
  }

  /* ---------- materials ---------- */

  const FOG = 'uniform vec3 fogTint;uniform float fogRate;';
  const screenShader = (uniforms, fragment) => new T.ShaderMaterial({side: T.DoubleSide, uniforms: {...S.air, ...uniforms},
    vertexShader: 'attribute float slot;varying vec2 at;varying float row,deep;void main(){at=uv;row=slot;vec4 q=modelViewMatrix*vec4(position,1.);deep=-q.z;gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec2 at;varying float row,deep;uniform float clock;${FOG}
      // Individual diodes, resolved only from close by.
      float diodes(vec2 p){vec2 w=fwidth(p),d=fract(p)-.5;float near=1.-smoothstep(.25,.6,max(w.x,w.y));return mix(1.,1.55*(1.-smoothstep(.30,.44,length(d))),near*.8);}
      ${fragment}`});
  function ledMaterial() {
    return screenShader({ads: {value: boards()}}, `uniform sampler2D ads;
      vec3 ad(float n,vec2 p){float r=mod(n,8.);return texture2D(ads,vec2(p.x,1.-(r+.03+.94*(1.-p.y))/8.)).rgb;}
      void main(){
        // The whole lap changes sponsor together, wiping along each board.
        float beat=clock/8.+floor(row*.37),turn=floor(beat),go=smoothstep(.90,.99,fract(beat));
        vec2 p=vec2(at.x*.5,at.y);float edge=step(fract(at.x),go);
        vec3 c=mix(ad(row+turn,p),ad(row+turn+1.,p),edge);
        c=c*c*(.6+.5*c)+c*.10;c*=1.45*diodes(vec2(at.x*7.2,at.y*.9)/.022);
        c*=.93+.07*sin(at.y*140.+clock*9.);
        if(dFdx(at.x)*dFdy(at.y)<dFdy(at.x)*dFdx(at.y))c=vec3(.010,.011,.013);
        gl_FragColor=vec4(mix(c,fogTint,(1.-exp(-pow(deep*fogRate,2.)))*.8),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`);
  }
  function meshMaterial() {
    const m = new T.MeshLambertMaterial({color: 0x747b81, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, ...S.KEEP});
    m.userData.weather = {sat: .6, dark: 1, grime: .3, run: .2, wet: 0, glow: 1.0};
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec2 vMesh;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMesh=uv;');
      shader.fragmentShader = 'varying vec2 vMesh;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        // A wire finer than a pixel keeps its share of the light instead of growing to fill the pixel.
        vec2 g=vMesh/.07,w=max(fwidth(g),1e-4),d=abs(fract(g)-.5),thick=max(vec2(.038),w*.5);
        vec2 wire=(1.-smoothstep(thick-w*.5,thick+w*.5,d))*(.038/thick);
        float web=mix(max(wire.x,wire.y),.13,smoothstep(.25,.7,max(w.x,w.y)));
        float c1=vMesh.y/.62,cw=max(fwidth(c1),1e-4);float cable=(1.-smoothstep(.018,.018+cw,abs(fract(c1)-.5)))*min(1.,.05/cw);
        diffuseColor.a=clamp(max(web*.85,cable),0.,1.);`);
    };
    m.customProgramCacheKey = () => 'debris-mesh';
    return m;
  }
  // Beam barrier: the corrugation up close, a plain face beyond, where its ridges would be finer than a pixel.
  function railMaterial(o, weather) {
    const m = solidMaterial(o, weather);
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying float vPlain;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlain=step(5.,uv.y);');
      shader.fragmentShader = 'varying float vPlain;\n' + shader.fragmentShader.replace('void main() {', 'void main() {\nfloat mixing=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));if((vPlain>.5)==(mixing<(32.-1./gl_FragCoord.w)/7.))discard;');
    };
    m.customProgramCacheKey = () => 'beam-barrier';
    return m;
  }
  const glowMaterial = () => new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false, fog: false});
  const solidMaterial = (o, weather) => { const m = new T.MeshStandardMaterial({vertexColors: true, side: T.DoubleSide, ...o}); m.userData.weather = weather; return m; };

  /* ---------- barriers ---------- */

  function* barriers(kit, spots) {
    const roll = rng(771), ledBoard = (from, to, side, x, y0, y1, slot, unit = 7.2) => {
      const n = Math.max(1, Math.ceil((to - from) / 1.8));
      for (let i = 0; i < n; i++) { const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n, u = side < 0 ? [(a - from) / unit, (b - from) / unit] : [(to - a) / unit, (to - b) / unit]; kit.quad('led', kit.road(a, side * x, y0), kit.road(b, side * x, y0), kit.road(b, side * (x + (y1 - y0) * .05), y1), kit.road(a, side * (x + (y1 - y0) * .05), y1), '#ffffff', [u[0], 0, u[1], 0, u[1], 1, u[0], 1], slot); }
    };
    const fence = (from, to, side, x = 9.16, foot = .9, high = 3.5) => {
      const n = Math.max(1, Math.round((to - from) / 4)), bend = [[x, foot], [x, high], [x - .16, high + .34], [x - .52, high + .62]];
      for (let i = 0; i <= n; i++) { const d = from + (to - from) * i / n; for (let j = 1; j < bend.length; j++) kit.beam('steel', kit.road(d, side * bend[j - 1][0], j === 1 ? .1 : bend[j - 1][1]), kit.road(d, side * bend[j][0], bend[j][1]), .052, '#70777c', 5); }
      const steps = Math.ceil((to - from) / 2);
      for (let i = 0; i < steps; i++) { const a = from + (to - from) * i / steps, b = from + (to - from) * (i + 1) / steps; let v = 0; for (let j = 1; j < bend.length; j++) { const [x0, y0] = bend[j - 1], [x1, y1] = bend[j], l = Math.hypot(x1 - x0, y1 - y0); kit.quad('mesh', kit.road(a, side * (x0 - .055), y0), kit.road(b, side * (x0 - .055), y0), kit.road(b, side * (x1 - .055), y1), kit.road(a, side * (x1 - .055), y1), '#ffffff', [a, v, b, v, b, v + l, a, v + l]); v += l; } }
      for (const [xx, y] of [[x - .06, foot + .05], [x - .06, high * .62], [x - .52, high + .62]]) kit.sweep('steel', [[xx - .02, y - .02], [xx - .02, y + .02], [xx + .02, y + .02]], from, to, side, '#8a9196');
    };
    const block = [[8.70, 0], [8.70, .10], [8.80, .30], [8.86, 1.00], [9.04, 1.00], [9.08, .30], [9.16, .10]];
    let slot = 0;
    for (const [from, to, side] of PLAN.wall) {
      yield;
      // Precast units four metres long, each cast from its own mix.
      const n = Math.round((to - from) / 4), l = (to - from) / n;
      for (let i = 0; i < n; i++) { const tone = .78 + .4 * roll(), a = from + i * l; kit.sweep('concrete', block, a + .02, a + l - .02, side, '#8c8d8b', {hard: true, tone: () => tone}); kit.sweep('gloss', [[8.852, .70], [8.866, .985], [9.03, 1.006]], a + .02, a + l - .02, side, i % 2 ? '#e9e9e4' : '#c3171a', {hard: true}); }
      fence(from, to, side);
      // Boards hang on the fence side of the wall, tilted up at the cars.
      for (let a = from + 1, k = 0; a + 14 <= to; a += 15.2, k++) if (side > 0 || from > 200) { ledBoard(a, a + 14.4, side, 8.93, 1.08, 2.00, slot++); kit.sweep('gloss', [[8.94, 1.02], [8.92, 1.05], [8.92, 1.08]], a, a + 14.4, side, '#15171a', {hard: true}); kit.sweep('gloss', [[8.98, 2.0], [8.98, 2.05], [9.10, 2.05]], a, a + 14.4, side, '#15171a', {hard: true}); }
      if (side < 0 && from < 0) ledBoard(from + 1, to - 1, side, 8.93, 1.08, 1.74, slot++, 5.3);
    }
    for (const [from, to, side] of PLAN.quay) {
      yield;
      const n = Math.round((to - from) / 4), l = (to - from) / n;
      for (let i = 0; i < n; i++) { const tone = .8 + .35 * roll(), a = from + i * l; kit.sweep('concrete', [[8.72, 0], [8.72, .12], [8.80, .74], [9.00, .74], [9.06, .12]], a + .02, a + l - .02, side, '#8c8d8b', {hard: true, tone: () => tone}); }
      for (let a = from + 1; a + 9 < to; a += 19.6) ledBoard(a, a + 10.6, side, 8.735, .13, .70, slot++, 5.3);
      kit.sweep('steel', [[8.86, .86], [8.84, .90], [8.90, .94], [8.96, .90], [8.94, .86]], from, to, side, '#8f979c');
      for (let d = from + 1; d < to; d += 2) kit.beam('steel', kit.road(d, side * 8.9, .7), kit.road(d, side * 8.9, .9), .025, '#7d858a', 5);
    }
    const wave = []; for (let k = 0; k <= 12; k++) wave.push([8.60 + .042 * (1 - Math.cos(k / 12 * TAU * 2)) * .9, k / 12 * .29]);
    for (const [from, to, side] of PLAN.armco) {
      yield;
      for (let r = 0; r < 3; r++) kit.sweep('rail', wave, from, to, side, ['#83898c', '#90979a', '#9aa1a4'][r], {base: .27 + r * .305, tone: (d) => .93 + .1 * Math.sin(Math.floor(d / 4) * 7.3 + r * 2)});
      for (let r = 0; r < 3; r++) kit.sweep('rail', [[8.60, 10], [8.65, 10.15], [8.60, 10.3]], from, to, side, '#a9b0b3', {base: r * .305 - 9.73, hard: true, tone: (d) => .93 + .1 * Math.sin(Math.floor(d / 4) * 7.3 + r * 2)});
      for (let d = from + .5; d < to; d += 2) { const at = kit.frame(d); kit.box('steel', at, side * 8.79, -.2, 0, .11, 1.42, .07, '#666c70'); }
      for (let d = from + 2; d < to; d += 8) { const at = kit.frame(d, 0); kit.box('glow', at, side * 8.60, .70, 0, .02, .075, .11, side > 0 ? [.9, .9, .9] : [1.1, .42, .06]); }
      for (const end of [from, to]) kit.box('gloss', kit.frame(end), side * 8.66, .22, 0, .20, 1.0, .34, '#d9c21c', .05);
    }
    for (const [from, to, side] of PLAN.foam) {
      yield;
      const n = Math.round((to - from) / 1.52);
      for (let i = 0; i < n; i++) {
        const span = (to - from) / n, d = from + (i + .5) * span, at = kit.frame(d, side * 9.02), long = kit.road(d - span / 2, side * 9.02, 0).distanceTo(kit.road(d + span / 2, side * 9.02, 0)) - .03, red = Math.floor(i / 2) % 2, out = side * (.03 * roll());
        kit.box('gloss', at, out, 0, 0, .74, 1.20, long, red ? '#b3161a' : '#d9dad7', .13);
        for (const y of [.30, .86]) { kit.quad('dark', at(out - side * .376, y, -long / 2 + .06), at(out - side * .376, y, long / 2 - .06), at(out - side * .376, y + .10, long / 2 - .06), at(out - side * .376, y + .10, -long / 2 + .06), '#111214'); }
      }
      fence(from, to, side, 9.62, .1, 3.5);
      if (to - from > 30) for (let a = from + 3; a + 9 < to; a += 16) ledBoard(a, a + 14.4 < to ? a + 14.4 : to - 1, side, 9.50, 1.30, 2.26, slot++);
    }
    // The old corniche wall: rough blocks under worn coping stones.
    for (const [from, to, side] of PLAN.stone) {
      yield;
      for (let d = from; d < to - .1;) { const l = Math.min(to - d, .9 + roll() * 1.0), tone = .75 + .5 * roll(), lift = (roll() - .5) * .03; kit.sweep('rock', [[8.68, -.2], [8.72, .56], [8.64, .57], [8.64, .70 + lift], [9.16, .70 + lift], [9.16, .57], [9.10, .56], [9.12, -.2]], d + .012, d + l - .012, side, '#9a907f', {hard: true, step: 1, tone: () => tone}); d += l; }
      for (let d = from + 3; d < to; d += 7) { const at = kit.frame(d); kit.box('glow', at, side * 8.63, .40, 0, .02, .09, .09, [.95, .95, .92]); }
    }
    for (const [from, to, side] of PLAN.posts) for (let d = from; d < to; d += 6.5) { const at = kit.frame(d); kit.box('gloss', at, side * 8.86, -.1, 0, .11, .86, .06, '#d6d8d4', .02); kit.box('dark', at, side * 8.86, .56, 0, .112, .15, .064, '#111214'); kit.box('glow', at, side * 8.80, .59, -.035, .055, .09, .01, side > 0 ? [.9, .9, .88] : [1.2, .46, .07]); }
    return {ledBoard, fence};
  }

  /* ---------- stands and crowd ---------- */

  const COATS = [['#101216', 9], ['#161e30', 8], ['#2b3036', 7], ['#4a5056', 5], ['#7f8890', 4], ['#a98a2e', 1], ['#6e1a1b', 2], ['#24406f', 2], ['#8a4522', 1], ['#22352d', 3], ['#3a2a24', 3], ['#5a6b78', 3]], COAT_SUM = COATS.reduce((n, c) => n + c[1], 0);
  const SKINS = ['#6d4733', '#7d5a42', '#563627', '#866650', '#432a1f'];
  function personGeometry(pose, lite) {
    const p = [], n = [], c = [], ix = [], ring = (y, rx, rz, x0 = 0) => [y, rx, rz, x0], sides = lite ? 5 : 8, few = (rows) => (lite ? rows.filter((_, k) => !(k & 1) || k === rows.length - 1) : rows);
    const skin = (rows, shade, cap) => {
      const start = p.length / 3;
      rows.forEach(([y, rx, rz, x0], j) => { const a = rows[Math.max(0, j - 1)], b = rows[Math.min(rows.length - 1, j + 1)], slope = (a[1] - b[1]) / Math.max(.02, b[0] - a[0]); for (let k = 0; k < sides; k++) { const t = TAU * k / sides, v = V(Math.cos(t), slope, Math.sin(t)).normalize(); p.push(x0 + Math.cos(t) * rx, y, Math.sin(t) * rz); n.push(v.x, v.y, v.z); c.push(shade, shade, shade); } });
      for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < sides; k++) { const a = start + j * sides + k, b = start + j * sides + (k + 1) % sides; ix.push(a, a + sides, b + sides, a, b + sides, b); }
      if (cap) for (let k = 1; k < sides - 1; k++) ix.push(start + (rows.length - 1) * sides, start + (rows.length - 1) * sides + k + 1, start + (rows.length - 1) * sides + k);
    };
    const limb = (a, b, r0, r1, shade) => { const start = p.length / 3, d = b.clone().sub(a).normalize(), x = V(0, 1, 0).cross(d); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize(); const y = d.clone().cross(x); for (const [q, r] of [[a, r0], [b, r1]]) for (let k = 0; k < 5; k++) { const t = TAU * k / 5, v = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); p.push(q.x + v.x * r, q.y + v.y * r, q.z + v.z * r); n.push(v.x, v.y, v.z); c.push(shade, shade, shade); } for (let k = 0; k < 5; k++) { const m = (k + 1) % 5; ix.push(start + k, start + 5 + m, start + m, start + k, start + 5 + k, start + 5 + m); } };
    // Poncho over the knees, shoulders, then a hood; x points at the track.
    skin(few([ring(.02, .30, .25, .13), ring(.16, .27, .25, .10), ring(.34, .185, .22, .02), ring(.50, .15, .215, 0), ring(.57, .10, .14, 0), ring(.61, .078, .085, 0)]), 1, false);
    skin(few([ring(.60, .085, .08, .0), ring(.67, .118, .108, -.012), ring(.76, .126, .114, -.014), ring(.84, .098, .092, -.018), ring(.88, .04, .04, -.02)]), 1.12, true);
    for (const s of [-1, 1]) {
      if (lite && pose !== 1) break;
      if (!lite) limb(V(.32, .06, s * .10), V(.35, -.30, s * .11), .07, .055, .16);
      if (pose === 1) { const up = s > 0, elbow = up ? V(.10, .72, .35) : V(.17, .52, -.34), hand = up ? V(.13, 1.0, .42) : V(.30, .74, -.24); limb(V(0, .52, s * .19), elbow, .07, .055, 1); limb(elbow, hand, .05, .036, 1); }
      else { limb(V(.02, .50, s * .19), V(.14, .30, s * .25), .07, .06, .95); limb(V(.14, .30, s * .25), V(.30, .30, s * .10), .055, .04, .95); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
  }
  function faceGeometry(lite) { const g = lite ? new T.OctahedronGeometry(1.1, 0) : new T.SphereGeometry(1, 7, 6); if (lite) g.setIndex([...g.attributes.position.array.keys()].slice(0, g.attributes.position.count)); g.scale(.060, .074, .064); g.translate(.060, .732, 0); return g; }
  function umbrellaGeometry() {
    const p = [], c = [], ix = [], n = 8; p.push(0, 1.42, 0); c.push(1, 1, 1);
    for (let k = 0; k < n; k++) { const a = TAU * k / n; p.push(Math.cos(a) * .32, 1.36, Math.sin(a) * .32, Math.cos(a) * .55, 1.19, Math.sin(a) * .55); const s = k % 2 ? .62 : 1; c.push(s, s, s, s, s, s); }
    for (let k = 0; k < n; k++) { const m = (k + 1) % n, a = 1 + k * 2, b = 1 + m * 2; ix.push(0, b, a, a, b, b + 1, a, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function scrim(sign, wide, tall, low, flip) {
    const c = document.createElement('canvas'), W = c.width = 768, k = W / wide, H = c.height = Math.round(tall * k), g = c.getContext('2d'), up = (m) => H - m * k;
    g.fillStyle = '#0b1526'; g.fillRect(0, 0, W, H);
    // Everything leans with the rake of the seats; `flip` puts the tall side on the right.
    if (flip) { g.translate(W, 0); g.scale(-1, 1); }
    const band = (from, size, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, up(tall - from)); g.lineTo(W, up(low - from)); g.lineTo(W, up(low - from - size)); g.lineTo(0, up(tall - from - size)); g.fill(); };
    band(.22, .34, '#e2571e'); band(.70, .10, '#d9dcd8'); g.fillStyle = '#e2571e'; g.fillRect(0, up(.80), W, .80 * k); g.setTransform(1, 0, 0, 1, 0, 0);
    const x = (m) => flip ? W - m * k : m * k, text = (s, m, y, size, color, align) => { g.font = `italic 900 ${size * k}px ${FACE}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(s, x(m), up(y)); };
    text(sign, wide * .19, 1.42, tall * .60, '#eef0ea', 'center'); text('TRIBUNE', wide * (flip ? .72 : .36), 1.92, .74, '#eef0ea', 'left'); text('BAY RUN GP', wide * (flip ? .72 : .36), 1.30, .54, '#e2571e', 'left'); text('HALYARD   ///   TIDELINE', wide * .5, .20, .56, '#0b1526', 'center');
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let m = 1.5; m < wide; m += 1.5) g.fillRect(m * k - 1, 0, 2, H);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function facade(wide, tall) {
    const c = document.createElement('canvas'), W = c.width = 2048, k = W / wide, H = c.height = Math.round(tall * k), g = c.getContext('2d');
    g.fillStyle = '#0c1729'; g.fillRect(0, 0, W, H);
    // Racing chevrons run under the name from one end to the other.
    for (let j = 0; j < 26; j++) { g.globalAlpha = .10 + .5 * (j / 26) ** 2; g.fillStyle = j % 3 ? '#1f3a63' : '#e2571e'; const x = j * W / 25 - 60; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 38, 0); g.lineTo(x + 78, H / 2); g.lineTo(x + 38, H); g.lineTo(x, H); g.lineTo(x + 40, H / 2); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = '#e2571e'; g.fillRect(0, H - 14, W, 14);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#f0f2ec'; g.font = `italic 900 ${H * .62}px ${FACE}`; g.fillText('BAY RUN', W * .05, H * .5);
    const x = W * .05 + g.measureText('BAY RUN').width + 40; g.fillStyle = '#ff7a3c'; g.fillText('GP', x, H * .5);
    g.fillStyle = '#c9d3da'; g.font = `italic 800 ${H * .19}px ${FACE}`; g.fillText('NIGHT RACE  ///  LIGHTHOUSE COAST', W * .56, H * .36); g.fillText('TIDELINE   HALYARD   KELPWORKS', W * .56, H * .66);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let m = 2.2; m < wide; m += 2.2) g.fillRect(m * k - 1, 0, 2, H);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const FRONT = 10.35;
  function grandstand(kit, crowd, spots, d, side, o) {
    const at0 = kit.frame(d), at = (x, y, z) => at0(side * (FRONT + x), y, z), box = (name, x, y, z, w, h, l, hex) => kit.box(name, at0, side * (FRONT + x), y, z, w, h, l, hex);
    const half = o.length / 2, tread = .92, rise = .46, first = 1.15, deep = 1.1 + o.rows * tread, top = first + o.rows * rise, roll = rng(o.seed);
    box('concrete', .10, -.8, 0, .22, first + .72, o.length, '#7f8182');
    for (let r = 0; r < o.rows; r++) {
      const x = .9 + r * tread, y = first - .1 + r * rise;
      box('concrete', x, y - .30, 0, tread + .02, .30, o.length, '#5e6163'); box('gloss', x + .10, y + .02, 0, .36, .36, o.length - .5, o.seat); box('gloss', x + .30, y + .36, 0, .05, .30, o.length - .5, o.seat);
    }
    // Stairs, rails and the scaffold behind them.
    for (let z = -half; z <= half + .01; z += o.length / Math.max(1, Math.round(o.length / 7.5))) {
      for (let r = 0; r < o.rows; r++) box('concrete', .72 + r * tread, first - .08 + r * rise, z * .97, .46, .24, .95, '#74787a');
      kit.beam('steel', at(.35, first + .75, z * .97), at(deep - .4, top + .75, z * .97), .028, '#a9b0b5', 6);
      for (let r = 0; r <= o.rows; r += 2) kit.beam('steel', at(.35 + r * tread, first - .1 + r * rise, z * .97), at(.35 + r * tread, first + .75 + r * rise, z * .97), .022, '#a9b0b5', 5);
      for (const x of [deep * .5, deep]) kit.beam('steel', at(x, -.8, z), at(x, x === deep ? o.roof + .9 : first + deep * .42, z), .075, '#565c61', 7);
      kit.beam('steel', at(deep, .2, z), at(deep * .5, first + deep * .30, z), .04, '#565c61', 5);
    }
    for (const y of [first + .30, first + .62, first + .92]) kit.beam('steel', at(.12, y - .25, -half), at(.12, y - .25, half), .02, '#a9b0b5', 5);
    // Cantilevered roof: tapering ribs, dark skin, lit from beneath by long tubes.
    const lip = o.roof, back = o.roof + 1.15, roofAt = (x) => mix(back, lip, clamp((deep - x) / (deep + .9), 0, 1)), n = Math.max(2, Math.round(o.length / 5.6));
    for (let k = 0; k <= n; k++) {
      const z = -half + o.length * k / n; kit.beam('steel', at(deep, back - .55, z), at(-.9, lip - .02, z), .10, '#7d858b', 6, .05); kit.beam('steel', at(deep, back + .02, z), at(-.9, lip + .08, z), .055, '#7d858b', 6);
      for (let j = 0; j < 6; j++) { const a = j / 6, b = (j + 1) / 6; kit.beam('steel', at(mix(deep, -.9, a), mix(back - .55, lip, a), z), at(mix(deep, -.9, b), mix(back, lip + .08, b), z), .025, '#7d858b', 5); }
      kit.beam('steel', at(deep, back, z), at(deep + 1.6, -.6, z), .07, '#565c61', 6);
    }
    for (let k = 0; k < n * 2; k++) { const a = -half - .3 + (o.length + .6) * k / (n * 2), b = -half - .3 + (o.length + .6) * (k + 1) / (n * 2); for (let j = 0; j < 4; j++) { const u = mix(-1.0, deep + .35, j / 4), w = mix(-1.0, deep + .35, (j + 1) / 4); kit.quad('roof', at(u, roofAt(u) + .14, a), at(w, roofAt(w) + .14, a), at(w, roofAt(w) + .14, b), at(u, roofAt(u) + .14, b), (j + k) % 2 ? '#3b4147' : '#434a50'); } }
    for (const x of o.rows > 6 ? [.6, 3.2, 5.8] : [.6, 3.0]) for (let k = 0; k < n; k++) {
      const z = -half + o.length * (k + .5) / n, l = o.length / n * .66, y = roofAt(x) - .12;
      kit.box('glow', at0, side * (FRONT + x), y, z, .10, .05, l, [5.4, 5.6, 6.1]); if (x < 5) spots.push([...at(x, y - .3, z).toArray(), 34, 13, COOL]);
    }
    kit.ledStrip(at, -1.02, lip - .10, lip + .62, -half - .3, half + .3, o.slot, side);
    if (o.suites) {
      // Hospitality boxes behind the top row.
      box('dark', deep + .06, top + .1, 0, .10, back - top - .7, o.length, '#0b0d10');
      for (let k = 0; k < n * 2; k++) {
        const w = o.length / (n * 2), z0 = -half + k * w + .11, z1 = z0 + w - .22, y = top + .45, x = deep - .03, u = Math.floor(roll() * 4) / 4, tone = .55 + .6 * roll(), [a, b] = side > 0 ? [z1, z0] : [z0, z1];
        kit.quad('suite', at(x, y, a), at(x, y, b), at(x, y + 1.25, b), at(x, y + 1.25, a), [tone, tone, tone], [u + .004, 0, u + .246, 0, u + .246, 1, u + .004, 1]);
      }
      // The street side: a printed scrim lit from its foot, over a concourse with its lamps on.
      const g = new T.PlaneGeometry(1, 1, 26, 6), p = g.attributes.position, uv = g.attributes.uv, low = 2.5, high = back - .1;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) + .5, q = at(deep + .72 + .06 * Math.sin(u * 47), mix(low, high, v), (u - .5) * o.length * side); p.setXYZ(i, q.x, q.y, q.z); uv.setXY(i, u, v); }
      g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(new Array(p.count * 3).fill(1), 3));
      const m = new T.Mesh(g, solidMaterial({map: facade(o.length, high - low), roughness: .7, side: T.DoubleSide}, {sat: .95, dark: 1, grime: .25, run: .4, wet: .4})); m.name = '看台背幕'; (kit.wraps ||= []).push(m);
      box('concrete', deep + .4, low - .34, 0, 1.0, .26, o.length + .3, '#6d7274'); box('dark', deep + .2, -.8, 0, .08, low + .5, o.length, '#1b1512');
      for (let k = 0; k < n; k++) { const z = -half + o.length * (k + .5) / n; kit.box('glow', at0, side * (FRONT + deep + .55), low - .42, z, .5, .04, 1.5, [3.4, 2.2, 1.05]); if (k % 2) spots.push([...at(deep + 1.5, low - .2, z).toArray(), 30, 9, WARM], [...at(deep + 3.4, low + .8, z).toArray(), 40, 11, COOL]); }
    } else box('dark', deep + .05, first - .4, 0, .05, top - first + .9, o.length, '#15181b');
    // Printed scrim over each open end of the stand.
    const tall = top + 1.3, low = first + .7, wrap = kit.wraps ||= [];
    for (const s of [-1, 1]) {
      const g = new T.PlaneGeometry(1, 1, 14, 9), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) + .5, y = v * mix(tall, low, u), q = at(mix(deep, .1, u), y - .6, s * (half + .02)); p.setXYZ(i, q.x, q.y, q.z); uv.setXY(i, s * side > 0 ? u : 1 - u, y / tall); }
      g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(new Array(p.count * 3).fill(1), 3));
      const m = new T.Mesh(g, solidMaterial({map: scrim(o.sign, deep - .1, tall, low, s * side < 0), roughness: .7}, {sat: .95, dark: .95, grime: .3, run: .5, wet: .4})); m.name = '看台侧幕'; wrap.push(m);
      spots.push([...at(deep * .62, top + 1.3, s * (half + 2.2)).toArray(), 46, 12, COOL]);
    }
    for (let r = 0; r < o.rows; r++) for (let z = -half + .5; z < half - .4; z += .56) {
      const aisle = o.length / Math.max(1, Math.round(o.length / 7.5)); if (Math.abs(((z / .97 + half) % aisle + aisle) % aisle) < .62 || roll() < o.empty) continue;
      const at1 = at(.98 + r * tread, first + .28 + r * rise, z + (roll() - .5) * .12), turn = at0.turn + (side > 0 ? Math.PI : 0) + (roll() - .5) * .7; crowd.push({at: at1, turn, size: .92 + roll() * .22, pose: roll() < .16 ? 1 : 0, roll});
    }
  }
  function people(root, crowd) {
    const pick = (roll) => { let n = roll() * COAT_SUM; for (const [hex, w] of COATS) if ((n -= w) <= 0) return hex; return COATS[0][0]; };
    const cheer = (m) => { m.onBeforeCompile = (shader) => { shader.uniforms.beat = S.air.clock; shader.vertexShader = 'uniform float beat;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat who=instanceMatrix[3].x*3.7+instanceMatrix[3].z*2.3;transformed.y+=max(0.,sin(beat*(5.+fract(who)*2.)+who))*.045*step(.55,fract(who*.71));transformed.xz+=vec2(sin(beat*1.1+who),cos(beat*.9+who))*.022*position.y;'); }; m.customProgramCacheKey = () => 'cheer'; return m; };
    const add = (name, geometry, list, weather, tint, lite) => {
      if (!list.length) return; const m = cheer(new T.MeshLambertMaterial({vertexColors: !!geometry.attributes.color, side: name === '雨伞' ? T.DoubleSide : T.FrontSide})), mesh = new T.InstancedMesh(geometry, m, list.length), o = new T.Object3D(), c = new T.Color(); m.userData.weather = weather;
      list.forEach((q, k) => { o.position.copy(q.at); o.rotation.y = q.turn; o.scale.setScalar(q.size); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); mesh.setColorAt(k, c.set(tint(q))); });
      mesh.name = '观众 ' + name; mesh.userData.tall = .6; mesh.lite = lite; mesh.computeBoundingSphere(); root.add(mesh);
    };
    const coat = {sat: .9, dark: .62, grime: .3, run: 0, wet: .12, glow: .8};
    for (const pose of [0, 1]) add(pose ? '欢呼' : '坐着', personGeometry(pose), crowd.filter((q) => q.pose === pose), coat, (q) => pick(q.roll), personGeometry(pose, true));
    add('脸', faceGeometry(), crowd, {sat: .9, dark: 1, grime: 0, run: 0, wet: 0}, (q) => SKINS[Math.floor(q.roll() * SKINS.length)], faceGeometry(true));
    add('雨伞', umbrellaGeometry(), crowd.filter((q) => !q.pose && q.roll() < .17), {...coat, wet: .5}, (q) => ['#0c0d10', '#101216', '#141c33', '#5c1416', '#7d8489', '#17305c', '#15181c', '#8a6a18'][Math.floor(q.roll() * 8)]);
    // Phones and flashguns going off along the rows.
    const flash = crowd.filter((_, k) => k % 7 === 3), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(flash.flatMap((q) => [q.at.x, q.at.y + .85, q.at.z]), 3)); g.setAttribute('seed', new T.Float32BufferAttribute(flash.map((_, k) => (k * .6180339) % 1), 1));
    const dots = new T.Points(g, new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: S.air,
      vertexShader: 'attribute float seed;uniform float clock;varying float on;void main(){vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;float beat=clock*(.35+.3*seed)+seed*19.,n=fract(sin(floor(beat)*12.9+seed*78.2)*43758.5);on=step(.72,n)*exp(-pow((fract(beat)-.5)*26.,2.));gl_PointSize=clamp(260./-q.z,2.,26.)*(on>.01?1.:0.);}',
      fragmentShader: 'varying float on;void main(){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.||on<.01)discard;gl_FragColor=vec4(vec3(9.,9.6,11.)*on*exp(-r*5.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));
    dots.name = '闪光灯'; dots.frustumCulled = false; root.add(dots);
  }

  /* ---------- landmarks of the lap ---------- */

  const LIGHTS = 5;
  function startGantry(kit, spots) {
    const at = kit.frame(24.5), top = 6.7, wide = 9.9, bar = (a, b, r = .055, hex = '#5d6469') => kit.beam('steel', a, b, r, hex, 6);
    for (const s of [-1, 1]) {
      kit.box('concrete', at, s * wide, -.3, 0, 1.3, .75, 1.5, '#7f8182');
      for (const x of [-.32, .32]) for (const z of [-.36, .36]) bar(at(s * wide + x, .4, z), at(s * wide + x, top + 1.7, z));
      for (let k = 0; k < 8; k++) { const y = .5 + k * .98, flip = k % 2 ? 1 : -1; for (const z of [-.36, .36]) bar(at(s * wide - .32 * flip, y, z), at(s * wide + .32 * flip, y + .98, z), .028); for (const x of [-.32, .32]) bar(at(s * wide + x, y, -.36 * flip), at(s * wide + x, y + .98, .36 * flip), .028); }
      for (let k = 0; k < 6; k++) kit.box('glow', at, s * (wide - .36), 1.2 + k * .95, -.38, .05, .55, .03, [3.4, .85, .12]);
    }
    for (const y of [top, top + 1.7]) for (const z of [-.36, .36]) bar(at(-wide, y, z), at(wide, y, z));
    for (let k = 0; k < 22; k++) { const a = -wide + k * .9, b = a + .9; bar(at(a, k % 2 ? top : top + 1.7, .36), at(b, k % 2 ? top + 1.7 : top, .36), .028); bar(at(a, top + 1.7, -.36), at(b, top + 1.7, .36), .024); }
    // Checkered LED band below the title board; both faces, so the field sees it again after a lap.
    for (const [z, flip] of [[-.42, 1], [.42, -1]]) {
      const w = 9.2, q = (u, y) => at(flip * u, y, z);
      kit.quad('led', q(-w, top + .42), q(w, top + .42), q(w, top + 1.66), q(-w, top + 1.66), '#ffffff', [.0, 0, 1.0, 0, 1.0, 1, .0, 1], flip > 0 ? 100 : 101);
      for (let j = 0; j < 2; j++) for (let k = 0; k < 46; k++) { const a = -w + k * w * 2 / 46, b = a + w * 2 / 46, on = (j + k) % 2; kit.quad('glow', q(a, top + .02 + j * .2), q(b, top + .02 + j * .2), q(b, top + .22 + j * .2), q(a, top + .22 + j * .2), on ? [2.1, 2.15, 2.25] : [.012, .012, .014]); }
    }
    kit.box('dark', at, 0, top - .02, 0, 18.6, 1.72, .78, '#0c0e11');
    // Five pairs of red lamps on a hanging bar.
    const lamps = new T.Group(); lamps.name = '发车灯';
    const lens = new T.CircleGeometry(.155, 20), off = new T.Color(.05, .004, .003);
    kit.box('dark', at, 0, top - .98, -.30, 5.9, .86, .26, '#08090a'); for (const x of [-2.6, 2.6]) bar(at(x, top - .15, -.30), at(x, top + .05, -.30), .04);
    for (let k = 0; k < LIGHTS; k++) {
      const m = new T.MeshBasicMaterial({color: off.clone(), toneMapped: false, fog: false, side: T.DoubleSide});
      for (const y of [.22, .60]) { const disc = new T.Mesh(lens, m); disc.position.copy(at((k - 2) * 1.12, top - .98 + y, -.445)); disc.rotation.y = at.turn + 0; disc.userData.noGlow = true; lamps.add(disc); }
      lamps.userData[k] = m;
    }
    for (const x of [-6, -2, 2, 6]) spots.push([...at(x, top + .3, -1.4).toArray(), 60, 15, COOL]);
    return lamps;
  }
  function bigScreen(kit, root) {
    const at = kit.frame(136, 17.5, .62), w = 5.4, low = 3.1, high = 9.2, canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 362;
    const image = new T.CanvasTexture(canvas); image.colorSpace = T.SRGBColorSpace; image.anisotropy = 4;
    for (const s of [-1, 1]) for (const z of [0, 1.6]) kit.beam('steel', at(s * (w - .7), -4.5, z), at(s * (w - .7), z ? low + 2 : high + .5, z), .13, '#4b5156', 7);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) kit.beam('steel', at(s * (w - .7), -2 + k * 2, k % 2 ? 0 : 1.6), at(s * (w - .7), k * 2, k % 2 ? 1.6 : 0), .05, '#4b5156', 5);
    kit.box('matte', at, 0, low - .25, .22, w * 2 + .5, high - low + .5, .36, '#1b1e21');
    // Seen from behind: cabinet seams, a service walkway and its rail.
    for (let k = 0; k <= 9; k++) kit.box('matte', at, (k / 9 - .5) * (w * 2 + .3), low - .2, .43, k % 3 ? .04 : .12, high - low + .4, k % 3 ? .03 : .10, '#2b3034');
    for (const y of [low + 1.85, low + 3.95]) kit.box('matte', at, 0, y, .43, w * 2 + .4, .06, .05, '#2b3034');
    kit.box('matte', at, 0, low - .34, .95, w * 2 + .5, .07, 1.1, '#33383c'); for (const y of [.50, .98]) kit.beam('steel', at(-w - .2, low - .3 + y, 1.46), at(w + .2, low - .3 + y, 1.46), .025, '#4b5156', 5);
    for (let k = 0; k <= 8; k++) kit.beam('steel', at((k / 8 - .5) * (w * 2 + .4), low - .3, 1.46), at((k / 8 - .5) * (w * 2 + .4), low + .68, 1.46), .022, '#4b5156', 5);
    const g = new T.BufferGeometry(), pts = [at(-w, low, 0), at(w, low, 0), at(w, high, 0), at(-w, high, 0)];
    g.setAttribute('position', new T.Float32BufferAttribute(pts.flatMap((p) => p.toArray()), 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setAttribute('slot', new T.Float32BufferAttribute([0, 0, 0, 0], 1)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new T.Mesh(g, screenShader({image: {value: image}}, `uniform sampler2D image;
      void main(){vec3 c=texture2D(image,at).rgb;c=c*c*(.7+.5*c)*1.5+c*.05;c*=diodes(at*vec2(270.,152.));gl_FragColor=vec4(mix(c,fogTint,(1.-exp(-pow(deep*fogRate,2.)))*.8),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`));
    mesh.name = '大屏'; mesh.userData.noGlow = true; root.add(mesh);
    return {canvas, image, at: 0};
  }
  function tower(race, course, o) {
    // Live order on the big screen.
    const g = o.canvas.getContext('2d'), w = o.canvas.width, h = o.canvas.height, lap = race.lapOf?.(0) || 1;
    g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h); g.fillStyle = '#d5130f'; g.fillRect(0, 0, w, 54); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left'; g.font = `italic 900 38px ${FACE}`; g.fillText('BAY RUN GP', 20, 29); g.textAlign = 'right'; g.font = `800 32px ${FACE}`; g.fillText(race.phase === 'countdown' ? 'GRID' : 'LAP ' + lap + '/3', w - 20, 29);
    const order = race.cars.map((car, i) => ({i, rank: race.rankOf(i), car})).sort((a, b) => a.rank - b.rank), lead = order[0].car;
    order.slice(0, 6).forEach(({i, car}, k) => {
      const y = 62 + k * 50; g.fillStyle = k % 2 ? '#0d1119' : '#121823'; g.fillRect(0, y, w, 46); g.fillStyle = course.paints?.[i] || '#fff'; g.fillRect(62, y + 6, 10, 34);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 32px ${FACE}`; g.fillText(String(k + 1), 32, y + 25); g.textAlign = 'left'; g.font = `${i < (course.count || 1) ? 900 : 600} 31px ${FACE}`; g.fillText(String(course.makes?.[i] || 'CAR').toUpperCase(), 90, y + 25, 330);
      g.textAlign = 'right'; g.fillStyle = k ? '#c9d2de' : '#ffd23c'; g.font = `600 28px ${FACE}`; g.fillText(k ? '+' + ((lead.d - car.d) / Math.max(12, car.speed || 0)).toFixed(1) : 'LEADER', w - 22, y + 25);
    });
    o.image.needsUpdate = true;
  }
  // Festoon lights from the house fronts to slim poles on the quay.
  function festoons(kit, spots) {
    const roll = rng(77);
    for (const d of [41, 55, 69, 83, 97]) {
      const a = kit.road(d, -10.95, 6.4), b = kit.road(d + 3, 9.95, 6.9), n = 24, at = (t) => { const p = a.clone().lerp(b, t); p.y -= 1.15 * 4 * t * (1 - t); return p; };
      kit.beam('steel', kit.road(d + 3, 9.95, -.6), b.clone().add(V(0, .1, 0)), .06, '#3c4145', 6, .035);
      for (let k = 0; k < n; k++) kit.beam('dark', at(k / n), at((k + 1) / n), .011, '#0b0b0c', 3);
      for (let k = 1; k < n; k++) { const p = at(k / n), r = .052, k0 = 2.6 + 1.6 * roll(), c = [k0 * 1.25, k0 * .66, k0 * .26]; p.y -= .10; const v = [V(p.x, p.y + r * 1.3, p.z), V(p.x + r, p.y, p.z), V(p.x, p.y, p.z + r), V(p.x - r, p.y, p.z), V(p.x, p.y, p.z - r), V(p.x, p.y - r * 1.4, p.z)]; for (const [i, j, m] of [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]]) kit.quad('glow', v[i], v[j], v[m], v[m], c); }
      for (const t of [.12, .5, .88]) spots.push([...at(t).toArray(), 11, 10]);
    }
  }
  function marshalPost(kit, spots, d, side, x = 11.2) {
    const at = kit.frame(d, side * x), leg = '#575d62';
    for (const a of [-.9, .9]) for (const b of [-.7, .7]) kit.beam('steel', at(a, -1.2, b), at(a, 3.5, b), .045, leg, 6);
    kit.box('steel', at, 0, 1.2, 0, 2.0, .08, 1.6, '#5d6469'); kit.box('roof', at, 0, 3.5, 0, 2.3, .07, 1.9, '#3b4147');
    // Slatted skirt with a pale rail, so it reads as a post and not a crate.
    for (let k = 0; k < 5; k++) { const y = 1.30 + k * .165, tone = k === 4 ? '#c9ccc6' : k % 2 ? '#9c4217' : '#b54d1b'; kit.box('gloss', at, 0, y, -.74, 1.9, .135, .04, tone); kit.box('gloss', at, -side * .95, y, 0, .04, .135, 1.5, tone); }
    for (const a of [-.62, 0, .62]) kit.box('steel', at, a, 1.24, -.70, .05, .95, .05, '#5d6469');
    kit.box('rock', at, .28, 1.28, .1, .5, .82, .34, '#e2782c'); kit.box('rock', at, .28, 2.12, .1, .22, .26, .24, '#d9b596'); kit.box('rock', at, .28, 2.32, .1, .30, .10, .32, '#e8e4d8');
    kit.box('glow', at, 0, 3.42, 0, .9, .04, .10, [3.6, 3.7, 4.0]); spots.push([...at(0, 3.2, 0).toArray(), 16, 7, COOL]);
    // Flag panel: green through the race.
    kit.box('dark', at, -side * .2, 3.7, -.6, 1.15, 1.15, .12, '#0a0b0d');
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const u = (i - 4) * .115, y = 4.275 + (j - 4) * .115, q = (a, b) => at(-side * .2 + u + a * .034, y + b * .034, -.668); kit.quad('glow', q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [.02, .86, .22]); }
    return at;
  }
  function props(kit, spots) {
    for (const [d, side] of [[118, -1], [206, -1], [240, 1], [352, -1], [440, -1], [512, 1], [607, 1], [660, -1]]) marshalPost(kit, spots, d, side, side > 0 ? 10.9 : 11.4);
    // Hidden floods wash the pines and the cut rock from below.
    for (const [d, x, power, col] of [[122, -15, 60, WARM], [134, -20, 70, COOL], [150, -15, 70, WARM], [163, -21, 80, COOL], [176, -14, 60, WARM], [188, -19, 80, WARM], [208, -16, 70, COOL], [226, -20, 70, WARM], [350, -15, 60, WARM], [372, -18, 70, COOL], [388, -14, 50, WARM], [404, -16, 70, WARM], [424, -18, 70, COOL], [446, -15, 60, WARM], [492, -16, 70, WARM], [508, -20, 70, COOL], [530, -15, 60, WARM], [552, -19, 70, WARM], [578, -16, 70, COOL], [622, -16, 60, WARM]]) {
      const p = kit.road(d, x, 0), ground = window.BayTerrain?.groundHeight?.(p.x, p.z) ?? p.y; spots.push([p.x, ground + .7, p.z, power, 17, col]);
      const at = (a, y, b) => V(p.x + a, ground + y, p.z + b); kit.box('dark', at, 0, -.05, 0, .34, .26, .26, '#0c0d0f'); kit.box('glow', at, 0, .215, 0, .26, .012, .18, col.map((v) => v * 4));
    }
    // Distance boards before the two hardest corners.
    for (const [d, side, n] of [[590, 1, 100], [606, 1, 50], [74, 1, 150], [90, 1, 100]]) { const at = kit.frame(d, side * 9.7); kit.beam('steel', at(0, -.4, 0), at(0, 1.4, 0), .035, '#7d858a', 5); kit.box('gloss', at, 0, 1.3, 0, .62, .9, .04, '#e9e9e4'); for (let k = 0; k < n / 50; k++) kit.quad('dark', at(-.22, 1.42 + k * .24, -.025), at(.22, 1.52 + k * .24, -.025), at(.22, 1.64 + k * .24, -.025), at(-.22, 1.54 + k * .24, -.025), '#121315'); }
  }

  // A race poster painted on the blind end of the top terrace, with ivy eating into one corner.
  function* poster() {
    const canvas = document.createElement('canvas'), W = canvas.width = 1280, H = canvas.height = 768, g = canvas.getContext('2d', {willReadFrequently: true}), roll = rng(1967);
    const fill = (color, ...pts) => { g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); }, disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    g.fillStyle = '#d8cdb0'; g.fillRect(0, 0, W, H); g.fillStyle = '#23405a'; g.fillRect(38, 38, W - 76, H - 76);
    g.save(); g.beginPath(); g.rect(38, 38, W - 76, H - 76); g.clip();
    disc(930, 300, 196, '#d98a3c'); g.fillStyle = '#23405a'; for (let i = 0; i < 6; i++) g.fillRect(700, 262 + i * 34, 460, 4 + i * 4);
    fill('#1a3147', [38, 438], [210, 372], [420, 420], [640, 350], [850, 424], [1080, 380], [1242, 430], [1242, 730], [38, 730]);
    for (let j = 0; j < 4; j++) { g.strokeStyle = '#7d9a9c'; g.lineWidth = 5; g.beginPath(); for (let x = 20; x < W; x += 8) g.lineTo(x, 470 + j * 19 + Math.sin(x / 34 + j * 1.7) * 5); g.stroke(); }
    fill('#b5452f', [38, 560], [1242, 520], [1242, 586], [38, 626]);
    // Cigar-bodied single seater under a strutted wing.
    g.translate(560, 446); g.rotate(-.032); g.scale(1.32, 1.32);
    g.fillStyle = '#e8dfc6'; g.beginPath(); g.moveTo(10, 62); g.quadraticCurveTo(26, 34, 120, 28); g.lineTo(300, 22); g.quadraticCurveTo(420, 26, 462, 50); g.quadraticCurveTo(440, 74, 300, 76); g.lineTo(40, 78); g.closePath(); g.fill();
    fill('#b5452f', [60, 50], [440, 42], [452, 54], [60, 62]); disc(236, 14, 17, '#e8dfc6'); fill('#14222e', [238, 8], [254, 8], [254, 17], [240, 18]);
    g.strokeStyle = '#14222e'; g.lineWidth = 5; for (const x of [66, 104]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x - 4, -44); g.stroke(); } fill('#e8dfc6', [34, -56], [126, -50], [126, -40], [34, -42]);
    for (const [x, r] of [[82, 46], [372, 40]]) { disc(x, 66, r, '#10181f'); disc(x, 66, r * .52, '#c9bfa4'); disc(x, 66, r * .16, '#10181f'); }
    g.restore();
    const text = (words, x, y, size, color, align = 'left') => { g.font = `italic 900 ${size}px ${FACE}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(words, x, y); };
    text('BAY RUN', 82, 238, 206, '#eee5cc'); text('NIGHT GRAND PRIX', 88, 306, 62, '#d98a3c'); text('SIX CARS · THREE LAPS · ONE WET ROAD', 84, 692, 40, '#d8cdb0');
    yield;
    // Sun, salt and forty winters: the paint has chalked, run and let go in flakes.
    const image = g.getImageData(0, 0, W, H), d = image.data, grid = 97, field = Float32Array.from({length: grid * grid}, roll), smooth = (t) => t * t * (3 - 2 * t);
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), at = (a, b) => field[(((j + b) % grid + grid) % grid) * grid + ((i + a) % grid + grid) % grid]; return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!x && y % 32 === 31) yield;
      const o = (y * W + x) * 4, n = .5 * noise(x / 74, y / 74) + .28 * noise(x / 23 + 9, y / 23) + .22 * noise(x / 6, y / 6 + 31), run = noise(x / 5, y / 190 + 60), edge = Math.min(x, W - x, y, (H - y) * .7) / 70, low = clamp((y - H * .62) / (H * .5), 0, 1);
      const chalk = .16 + .20 * n, k = (.80 + .30 * run) * (.86 + .22 * n); for (let c = 0; c < 3; c++) d[o + c] = clamp(mix(d[o + c], [176, 166, 146][c], chalk) * k, 0, 255);
      d[o + 3] = n > .335 + .30 * clamp(1 - edge, 0, 1) + .075 * low ? 255 : 0;
    }
    g.putImageData(image, 0, 0); const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return map;
  }
  function* mural(kit, root, spots) {
    const d = 107.06, near = -35.5, far = -46.9, foot = kit.road(d, near, 0), y1 = foot.y + 9.7, y0 = y1 - 6.85, g = new T.PlaneGeometry(1, 1, 22, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const q = kit.road(d, mix(near, far, p.getX(i) + .5), 0); p.setXYZ(i, q.x, mix(y0, y1, p.getY(i) + .5), q.z); }
    g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(new Array(p.count * 3).fill(1), 3));
    const m = new T.Mesh(g, solidMaterial({map: yield* poster(), roughness: .86, alphaTest: .5}, {sat: .95, dark: .9, grime: .25, run: .4, wet: .35})); m.name = '老海报墙'; root.add(m);
    for (const u of [.18, .5, .82]) { const q = kit.road(d + 1.9, mix(near, far, u), 0); spots.push([q.x, y1 + .5, q.z, 170, 13, WARM]); const a = kit.road(d, mix(near, far, u), 0); kit.beam('dark', V(a.x, y1 + .35, a.z), V(q.x, y1 + .75, q.z), .035, '#17191b', 5); kit.beam('dark', V(q.x, y1 + .75, q.z), V(q.x, y1 + .48, q.z), .11, '#17191b', 7); }
  }

  function* adding(scene, track) {
    const root = new T.Group(), kit = new Kit(track), spots = [], crowd = []; root.name = '赛事设施'; scene.add(root);
    kit.ledStrip = (at, x, y0, y1, z0, z1, slot, side) => { const l = z1 - z0, n = Math.max(1, Math.round(l / 11)); for (let k = 0; k < n; k++) { const a = z0 + l * k / n, b = z0 + l * (k + 1) / n, u = side < 0 ? [0, 1.45] : [1.45, 0]; kit.quad('led', at(x, y0, a), at(x, y0, b), at(x, y1, b), at(x, y1, a), '#ffffff', [u[0], 0, u[1], 0, u[1], 1, u[0], 1], slot + k); } };
    yield* barriers(kit, spots); yield;
    grandstand(kit, crowd, spots, 5, -1, {length: 43, rows: 9, roof: 8.1, seat: '#16233b', empty: .10, suites: true, seed: 311, slot: 20, sign: 'A'}); yield;
    [[276, 1], [303.4, 2], [331, 3]].forEach(([d, k]) => grandstand(kit, crowd, spots, d, -1, {length: 18.5, rows: 6, roof: 6.3, seat: ['', '#3a1416', '#16233b', '#3a2f12'][k], empty: .16, suites: false, seed: 90 + k * 17, slot: 30 + k * 3, sign: ' BCD'[k]}));
    yield; festoons(kit, spots); yield; props(kit, spots); yield; yield* mural(kit, root, spots); root.add(...kit.wraps); yield;
    const lamps = startGantry(kit, spots), screen = bigScreen(kit, root); root.add(lamps); yield; people(root, crowd); yield;
    const metal = [{metalness: .72, roughness: .40}, {sat: .5, dark: .92, grime: .6, run: .35, wet: .7}], steel = solidMaterial(...metal);
    for (const make of [
      () => kit.build('concrete', solidMaterial({roughness: .9}, {sat: .4, dark: .72, grime: 1, run: .95, wet: .6})), () => kit.build('steel', steel), () => kit.build('rail', railMaterial(...metal)),
      () => kit.build('gloss', solidMaterial({roughness: .38}, {sat: .92, dark: .80, grime: .5, run: .5, wet: .7})), () => kit.build('dark', solidMaterial({roughness: .5, metalness: .2}, {sat: .8, dark: .9, grime: .4, wet: .7})),
      () => kit.build('matte', solidMaterial({roughness: .9}, {sat: .5, dark: .7, grime: .8, run: .5, wet: 0})), () => kit.build('roof', solidMaterial({roughness: .5, metalness: .4}, {sat: .5, dark: .9, grime: .7, run: .3, wet: .8})), () => kit.build('rock', solidMaterial({roughness: .92}, {sat: .5, dark: .72, grime: 1, run: .5, wet: .5})),
      () => kit.build('led', ledMaterial(), {userData: {noGlow: true}}), () => kit.build('glow', glowMaterial(), {userData: {noGlow: true}}), () => kit.build('mesh', meshMaterial(), {renderOrder: 3}),
      () => kit.build('suite', new T.MeshBasicMaterial({map: rooms(), vertexColors: true, side: T.DoubleSide, toneMapped: false}), {userData: {noGlow: true}})
    ]) { yield; const m = make(); if (m) root.add(m); }
    for (const m of root.children) if (m.isMesh && /steel|rail|roof|concrete|rock/.test(m.name)) m.receiveShadow = true;
    return {
      root, spots,
      // Start lights come on one pair at a time and go out together; the board follows the race order.
      update(race, course) {
        const left = race.countdown, on = race.phase === 'countdown' ? clamp(Math.floor((3 - left) / 3 * (LIGHTS + 1)) , 0, LIGHTS) : 0;
        for (let k = 0; k < LIGHTS; k++) { const c = lamps.userData[k].color; if (k < on) c.setRGB(9, .34, .16); else c.setRGB(.05, .004, .003); }
        const stamp = Math.floor(race.time * 2) + (race.phase === 'countdown' ? 0 : 1); if (stamp !== screen.at) { screen.at = stamp; tower(race, course, screen); }
      }
    };
  }
  const add = (scene, track) => { const work = adding(scene, track); let step; while (!(step = work.next()).done); return step.value; };
  return {add, adding, PLAN};
})();
