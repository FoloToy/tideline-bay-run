/* Race hardware shared by the Tideline grid: tyres, rims, brakes, suspension, halo, drivers, lettering and finishes.
   Everything is drawn in code; team and sponsor names other than FoloToy are invented for the game. */
window.CarParts = (() => {
  'use strict';
  const K = window.CarKernel, {TAU, clamp, lerp, smooth} = K;
  const BOTH = {both: true};

  /* ---------- printed artwork ---------- */

  const SHEET = [2048, 1024];
  // name: [x, y, w, h, text, font weight and style, slant]
  const ART = {
    tideline: [8, 8, 1100, 150, 'TIDELINE', 'italic 900'], bayrun: [1124, 8, 560, 150, 'BAY RUN', 'italic 900'],
    halyard: [8, 174, 720, 120, 'HALYARD', '800'], saltline: [744, 174, 640, 120, 'saltline', 'italic 800'], folotoy: [1400, 174, 640, 120, 'FoloToy', '800'],
    kelpworks: [8, 310, 720, 110, 'KELPWORKS', '700'], northquay: [744, 310, 720, 110, 'NORTH QUAY', '900'], petrel: [1480, 310, 560, 110, 'PETREL OIL', 'italic 800'],
    aurora: [8, 436, 620, 120, 'AURORA', '900'], coral: [644, 436, 520, 120, 'Coral', 'italic 700'], thunder: [1180, 436, 700, 120, 'THUNDER RS', 'italic 900'],
    azure: [8, 572, 520, 120, 'azure\u00b7e', '800'], volt: [544, 572, 420, 120, '900 V', 'italic 900'], rain: [980, 572, 420, 120, 'RAIN', '900'], tow: [1416, 572, 200, 120, 'TOW', '800'],
    small: [8, 708, 760, 130], wave: [784, 708, 300, 150], arrow: [1100, 708, 130, 130], bolt: [1246, 708, 130, 130], checks: [1392, 708, 520, 130], stripes: [8, 872, 760, 130], dots: [784, 872, 300, 130]
  };
  const rect = (name, trim = 0) => {
    const [x, y, w, h] = ART[name];
    return [(x + trim * w) / SHEET[0], y / SHEET[1], w * (1 - trim * 2) / SHEET[0], h / SHEET[1]];
  };
  const aspect = (name) => ART[name][2] / ART[name][3];
  const FACE = '"Avenir Next","Helvetica Neue","Segoe UI",Arial,sans-serif';
  const fit = (g, text, weight, x, y, w, h) => {
    g.save(); g.font = `${weight} ${Math.round(h)}px ${FACE}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const m = g.measureText(text), left = m.actualBoundingBoxLeft, wide = left + m.actualBoundingBoxRight, tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    g.translate(x, y); g.scale(w / wide, h / tall); g.fillText(text, left, m.actualBoundingBoxAscent); g.restore();
  };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  let shared = null;
  function artwork(T) {
    const [c, g] = canvas(...SHEET);
    g.fillStyle = '#fff';
    for (const [x, y, w, h, text, weight] of Object.values(ART)) if (text) fit(g, text, weight, x + 10, y + 12, w - 20, h - 24);
    let [x, y, w, h] = ART.small;
    ['HALYARD MARINE  \u00b7  NORTH QUAY  \u00b7  SALTLINE ELECTRONICS', 'PETREL OIL  \u2014  KELPWORKS COMPOSITES  \u2014  FOLOTOY', 'TOW 6 kN  \u00b7  E-STOP  \u00b7  JACK POINT  \u00b7  NO STEP', 'CHASSIS TF-07 / 03   \u00b7   BAY RUN HARBOUR CIRCUIT'].forEach((t, i) => fit(g, t, '600', x + 8, y + 6 + i * 32, w - 16, 19));
    [x, y, w, h] = ART.wave;
    g.lineWidth = 15; g.strokeStyle = '#fff'; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(x + 20 + t * (w - 40), y + 34 + k * 38 - Math.sin(t * Math.PI * 2) * 17 * (1 - k * .16)); } g.stroke(); }
    [x, y, w, h] = ART.arrow; g.beginPath(); g.moveTo(x + 12, y + 16); g.lineTo(x + w - 12, y + h / 2); g.lineTo(x + 12, y + h - 16); g.fill();
    [x, y, w, h] = ART.bolt; g.beginPath(); [[.56, .05], [.18, .56], [.46, .56], [.38, .95], [.82, .4], [.52, .4]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * w, y + b * h)); g.fill();
    [x, y, w, h] = ART.checks; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) g.fillRect(x + i * w / 8, y + j * h / 2, w / 8, h / 2);
    [x, y, w, h] = ART.stripes; for (let i = 0; i < 9; i++) { g.beginPath(); const a = x + 30 + i * 80, b = 40 - i * 3.6; g.moveTo(a + 60, y + 6); g.lineTo(a + 60 + b, y + 6); g.lineTo(a - 20 + b, y + h - 6); g.lineTo(a - 20, y + h - 6); g.fill(); }
    [x, y, w, h] = ART.dots; for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(x + 16 + i * 24, y + 16 + j * 24, 10 - i * .75, 0, TAU); g.fill(); }
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter;
    return map;
  }
  const numbers = new Map();
  function numberMap(T, text) {
    if (numbers.has(text)) return numbers.get(text);
    const [c, g] = canvas(256, 160);
    g.fillStyle = '#fff'; fit(g, text, 'italic 900', 14, 14, 228, 132);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; numbers.set(text, map);
    return map;
  }

  // One canvas wraps half the tyre: outer wall 0-.3, tread .3-.7, inner wall .7-1.
  const TREADS = {
    rain(g, h, W, y0, y1) {
      const mid = (y0 + y1) / 2, half = (y1 - y0) / 2, n = 22, step = W / n;
      for (const [c, up] of [[g, 0], [h, 1]]) {
        c.strokeStyle = up ? '#000' : '#040506'; c.lineCap = 'round';
        c.lineWidth = half * .085;
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, mid + s * half * .2); c.lineTo(W, mid + s * half * .2); c.stroke(); }
        for (let k = -1; k <= n; k++) for (const s of [-1, 1]) {
          const x = k * step + (s > 0 ? step / 2 : 0);
          c.lineWidth = half * .1; c.beginPath(); c.moveTo(x, mid + s * half * .22); c.bezierCurveTo(x + step * .35, mid + s * half * .45, x + step * .8, mid + s * half * .7, x + step * 1.15, mid + s * half * 1.02); c.stroke();
          c.lineWidth = half * .055; c.beginPath(); c.moveTo(x + step * .55, mid + s * half * .42); c.lineTo(x + step * 1.25, mid + s * half * .66); c.stroke();
        }
      }
    },
    slick(g, h, W, y0, y1) {
      for (const c of [g, h]) { c.fillStyle = c === h ? '#666' : '#101113'; for (const t of [.2, .5, .8]) for (let x = 40; x < W; x += W / 8) { c.beginPath(); c.arc(x, lerp(y0, y1, t), 3.4, 0, TAU); c.fill(); } }
    },
    classic(g, h, W, y0, y1) {
      for (const [c, up] of [[g, 0], [h, 1]]) {
        c.strokeStyle = up ? '#000' : '#060708'; c.lineWidth = 3.4;
        for (let r = 1; r < 9; r++) { const y = lerp(y0, y1, r / 9); c.beginPath(); for (let i = 0; i <= 256; i++) c.lineTo(i * W / 256, y + (i % 4 < 2 ? -3.4 : 3.4)); c.stroke(); }
        c.lineWidth = 2; for (let x = 0; x < W; x += 21) for (const s of [y0, y1 - 16]) { c.beginPath(); c.moveTo(x, s); c.lineTo(x + 6, s + 16); c.stroke(); }
      }
    }
  };
  const tyres = new Map();
  function tyreMaps(T, look) {
    const key = JSON.stringify(look);
    if (tyres.has(key)) return tyres.get(key);
    const W = 2048, H = 512, [c, g] = canvas(W, H), [b, h] = canvas(W, H), y0 = H * .3, y1 = H * .7;
    g.fillStyle = '#17181a'; g.fillRect(0, 0, W, H); h.fillStyle = '#a0a0a0'; h.fillRect(0, 0, W, H);
    g.fillStyle = '#1d1e20'; g.fillRect(0, y0, W, y1 - y0);
    TREADS[look.tread || 'rain'](g, h, W, y0, y1);
    for (const y of [.05, .062, .235, .25]) for (const s of [y, 1 - y]) { h.fillStyle = '#d8d8d8'; h.fillRect(0, s * H - 1.5, W, 3); g.fillStyle = '#202225'; g.fillRect(0, s * H - 1.5, W, 3); }
    if (look.ring) {
      g.fillStyle = look.ring;
      const bar = (a, w) => { g.fillRect(a * W, H * .212, w * W, H * .02); g.fillRect(a * W, H * .075, w * W, H * .008); };
      bar(.36, .26); bar(.9, .1); bar(0, .06);
      for (const ctx of [g, h]) {
        ctx.fillStyle = ctx === h ? '#fff' : look.ring;
        // Canvas top is the bead, so words are drawn upside down to read upright on the outer wall.
        for (const [text, at, w, weight] of [['TIDELINE', .21, .27, 'italic 900'], ['RAIN', .765, .12, '900']]) { ctx.save(); ctx.translate((at + w / 2) * W, H * .148); ctx.scale(1, 1); fit(ctx, text, weight, -w * W / 2, -H * .042, w * W, H * .084); ctx.restore(); }
      }
    }
    if (look.white) { g.fillStyle = look.white; g.fillRect(0, H * .1, W, H * .05); }
    const make = (cv, colour) => { const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; if (colour) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    // The same rubber smeared round the axle, swapped in once the tread moves faster than the shutter.
    const [s, q] = canvas(4, H);
    q.drawImage(c, 0, 0, W, H, 0, 0, 1, H); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, W, H, 0, 0, 4, H);
    const set = {map: make(c, true), bump: make(b, false), smear: make(s, true)};
    tyres.set(key, set);
    return set;
  }

  /* ---------- finishes ---------- */

  const HEAD_V = 'attribute float occ;\nvarying float vOcc;\nvarying vec3 vObj;\nvarying vec3 vObjN;\n';
  const BODY_V = '#include <begin_vertex>\nvOcc=occ;vObj=position;vObjN=normal;';
  const HEAD_F = 'varying float vOcc;\nvarying vec3 vObj;\nvarying vec3 vObjN;\n';
  const AO_F = `
    reflectedLight.indirectDiffuse*=vOcc;reflectedLight.directDiffuse*=mix(.45,1.,vOcc);
    float occSpec=clamp(pow(saturate(dot(normal,normalize(vViewPosition)))+vOcc,exp2(-16.*material.roughness-1.))-1.+vOcc,0.,1.);
    occSpec*=mix(.35,1.,smoothstep(.05,.7,vOcc));
    reflectedLight.indirectSpecular*=occSpec;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=occSpec;
    #endif`;
  // Rain sits on lacquer as beads that catch light; the pattern fades out before it can shimmer.
  const wet = {show: {value: 0}, race: {value: 0}};
  const BEADS = `
    uniform float uBeads;
    float beadHash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
    vec3 beads(vec3 p,vec3 n){
      vec3 a=abs(n);vec2 q=a.y>a.x&&a.y>a.z?p.xz:a.x>a.z?p.zy:p.xy;vec2 g=vec2(0.);float hit=0.;
      for(int k=0;k<2;k++){
        float s=k==0?85.:38.;vec2 w=q*s+float(k)*7.3;float f=1.-smoothstep(.16,.5,max(fwidth(w.x),fwidth(w.y)));
        vec2 c=floor(w),l=fract(w)-.5;float h=beadHash(c);vec2 o=(vec2(beadHash(c+3.7),beadHash(c+9.1))-.5)*.5;float r=(k==0?.24:.33)*(.45+.55*h);
        vec2 d=l-o;float m=(1.-smoothstep(r*.8,r,length(d)))*step(.42,h)*f;g+=d/r*m;hit=max(hit,m);
      }
      return vec3(g,hit);
    }`;
  function lacquer(m, stage) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uBeads = wet[stage];
      shader.vertexShader = HEAD_V + shader.vertexShader.replace('#include <begin_vertex>', BODY_V);
      shader.fragmentShader = HEAD_F + shader.fragmentShader
        .replace('void main() {', BEADS + '\nvoid main() {')
        .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
          if(uBeads>0.){vec3 bead=beads(vObj,vObjN)*uBeads;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 t=normalize(dx),b=normalize(cross(clearcoatNormal,t));clearcoatNormal=normalize(clearcoatNormal+(t*bead.x+b*bead.y)*.75);}`)
        .replace('#include <aomap_fragment>', AO_F);
    };
    m.customProgramCacheKey = () => 'tideline-lacquer';
    return m;
  }
  // One opaque material carries every bare finish. Roughness above 2 marks lacquered carbon twill.
  function trim(T) {
    const m = new T.MeshPhysicalMaterial({vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .12, side: T.DoubleSide});
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute vec2 finish;\nvarying vec2 vFinish;\n' + HEAD_V + shader.vertexShader.replace('#include <begin_vertex>', BODY_V + 'vFinish=finish;');
      shader.fragmentShader = 'varying vec2 vFinish;\n' + HEAD_F + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float twill=step(1.5,vFinish.x),tow=0.;
          if(twill>.5){vec3 an=abs(vObjN);vec2 w=an.y>an.x&&an.y>an.z?vObj.xz:an.x>an.z?vObj.zy:vObj.xy;w*=165.;
          float f=1.-smoothstep(.3,1.1,max(fwidth(w.x),fwidth(w.y)));vec2 c=floor(w);tow=step(2.,mod(c.x+c.y,4.));
          vec2 l=fract(w)-.5;float ridge=1.-.55*pow(abs(tow>.5?l.y:l.x)*2.,2.);tow=(tow-.5)*f;diffuseColor.rgb*=1.+tow*1.1;diffuseColor.rgb*=mix(1.,ridge,f*.6);}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFinish.x-2.*twill+tow*.22;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFinish.y;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=twill;')
        .replace('#include <aomap_fragment>', AO_F);
    };
    m.customProgramCacheKey = () => 'tideline-trim2';
    return m;
  }
  function occluded(m, key) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = HEAD_V + shader.vertexShader.replace('#include <begin_vertex>', BODY_V);
      shader.fragmentShader = HEAD_F + shader.fragmentShader.replace('#include <aomap_fragment>', AO_F);
    };
    m.customProgramCacheKey = () => 'tideline-' + key;
    return m;
  }
  function kit(T, colours, number, look, stage = 'show') {
    shared ||= {art: artwork(T)};
    // Night lighting is patched into race materials, so the showroom keeps a set of its own.
    const bare = shared[stage] ||= trim(T); bare.userData.shared = true;
    const coat = (color, metal = .35, rough = .34) => lacquer(new T.MeshPhysicalMaterial({color, vertexColors: true, metalness: metal, roughness: rough, clearcoat: 1, clearcoatRoughness: .04}), stage);
    const print = (map) => occluded(new T.MeshStandardMaterial({map, vertexColors: true, transparent: true, depthWrite: false, roughness: .32, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}), 'print');
    const set = tyreMaps(T, look);
    const rubber = occluded(new T.MeshStandardMaterial({map: set.map, bumpMap: set.bump, bumpScale: 1.6, vertexColors: true, roughness: .62, metalness: 0}), 'tyre');
    return {
      paint: coat(colours[0]), second: coat(colours[1], .1, .3), coat: coat('#ffffff', .05, .3), trim: bare, driver: bare,
      decal: print(shared.art), number: print(numberMap(T, number)), tyre: rubber,
      smear: occluded(new T.MeshStandardMaterial({map: set.smear, vertexColors: true, roughness: .5, metalness: 0}), 'tyre'),
      glass: new T.MeshPhysicalMaterial({vertexColors: true, transparent: true, depthWrite: false, roughness: .03, metalness: 0, envMapIntensity: 1.25}),
      headlight: new T.MeshBasicMaterial({vertexColors: true, toneMapped: false, color: new T.Color(1, 1, 1).multiplyScalar(stage === 'show' ? 8 : 2.6)}),
      taillight: new T.MeshBasicMaterial({vertexColors: true, toneMapped: false, color: new T.Color(3.4, 3.4, 3.4)})
    };
  }

  /* ---------- wheels: built round the X axle, outer face toward +X ---------- */

  function carcass(out, r, width, R, segs, o = {}) {
    const hw = width / 2, bulge = o.bulge ?? .012, round = o.round ?? .035, crown = o.crown ?? .006, wall = [], tread = [];
    const steps = 7;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, rad = lerp(R + .004, r - round * .75, t);
      wall.push([hw - .022 + (bulge + .022) * Math.sin(Math.PI * Math.min(1, t * .62 + .12)) ** .8, rad, t * .255]);
    }
    for (let k = 1; k <= 4; k++) { const a = k / 5 * Math.PI / 2, x0 = wall[steps][0]; wall.push([x0 - round * (1 - Math.cos(a)) * 1.1, r - round * .75 + round * .75 * Math.sin(a), .255 + .045 * k / 5]); }
    const edge = wall[wall.length - 1][0] - round * .3;
    for (let k = 0; k <= 6; k++) { const t = k / 6 * 2 - 1; tread.push([-t * edge, r + crown * (1 - t * t), .5 + t * .2]); }
    out.tyre([...wall, ...tread, ...[...wall].reverse().map(([x, q, v]) => [-x, q, 1 - v])], segs, o.turns || 2);
  }
  // Blade with a radial run of [radius, twist, half width, face x, depth].
  function blade(out, a, stations, style, o = {}) {
    const pt = (x, tan, rad, w) => [x, Math.cos(w) * rad - Math.sin(w) * tan, Math.sin(w) * rad + Math.cos(w) * tan];
    out.rings(stations.map(([rad, turn, w, x, thick]) => {
      const b = Math.min(o.bevel ?? .004, w * .6, thick * .5), t = a + turn;
      return [pt(x - thick, -w, rad, t), pt(x - b, -w, rad, t), pt(x, -w + b, rad, t), pt(x, w - b, rad, t), pt(x - b, w, rad, t), pt(x - thick, w, rad, t)];
    }), style, {crease: 30});
  }
  const disk = (out, x, radius, style, segs = 24, deep = .03) => out.lathe([[x - deep, radius], [x - .003, radius], [x, radius * .94], [x + .001, radius * .4], [x + .001, 0]].reverse(), segs, style, {crease: 26});
  function centreLock(out, x, size, tint) {
    out.lathe([[x - .02, size * 1.55], [x, size * 1.5], [x + .004, size * 1.2]].reverse(), out.seg(26), 'gun', {crease: 24});
    out.lathe([[x, size * 1.12], [x + .034, size], [x + .038, size * .86], [x + .036, size * .62], [x + .008, size * .55], [x + .008, 0]].reverse(), out.seg(18), tint, {crease: 24});
    for (let k = 0; k < 6; k++) {
      const a = TAU * k / 6, c = Math.cos(a), s = Math.sin(a);
      out.box([x + .018, c * size * 1.08, s * size * 1.08], [.028, .012, .014], tint, {rot: [a, 0, 0], bevel: .002});
    }
  }
  function formulaWheel(o, q) {
    const out = new K.Assembly(q), hw = o.width / 2, R = o.r * (o.rim || .64), segs = q < .7 ? 34 : 64;
    carcass(out, o.r, o.width, R, segs, o.tyre);
    const face = hw - .012, rim = o.finish || 'gun', bar = o.barrel || 'dark';
    out.lathe([[face - .05, R - .03], [face - .022, R - .018], [face - .004, R - .012], [face, R - .002], [face - .006, R + .012], [face - .02, R + .013]], segs, rim, {crease: 24});
    out.lathe([[face - .012, R - .0105], [face - .003, R - .009], [face + .0012, R - .003], [face + .0008, R + .001]], segs, o.lip || 'second', {crease: 40});
    out.lathe([[face - .05, R - .03], [-hw * .1, R - .036], [-hw + .05, R - .024], [-hw + .02, R + .004]], q < .7 ? 24 : 44, bar, {crease: 50, flip: true});
    const n = o.spokes ? 0 : o.blades || 10, deep = o.dish ?? .055;
    if (o.spokes) o.spokes(out, {face, R, hw, deep, rim, q});
    for (let k = 0; k < n; k++) {
      const a = TAU * k / n;
      blade(out, a, [[.052, 0, .013, face - deep, .028], [R * .4, .04, .0098, face - deep * .98, .026], [R * .7, .085, .0092, face - deep * .66, .024], [R * .9, .11, .0125, face - .02, .024], [R * .985, .115, .021, face - .008, .02]], rim);
      if (o.split && q > .6) for (const s of [-1, 1]) blade(out, a, [[R * .62, .075, .005, face - deep * .75, .018], [R * .82, .1 + s * .1, .0058, face - .032, .018], [R * .98, .115 + s * .17, .0085, face - .01, .018]], rim);
    }
    if (!o.bare) { disk(out, face - deep + .004, .058, rim, out.seg(26)); centreLock(out, face - deep + .004, .03, o.nut || 'red'); }
    if (q > .6) {
      const valve = [face - .02, Math.cos(.3) * (R - .034), Math.sin(.3) * (R - .034)];
      out.tube([valve, [valve[0] + .02, valve[1] * .985, valve[2] * .985]], .0035, 'satin', {n: 6});
    }
    out.whirl = {face, R, deep, tint: {mag: '#868c93', bronze: '#8a6237', gun: '#4b5158', gold: '#b98a3a'}[o.blur || rim] || '#868c93'};
    return out;
  }
  // What a shutter sees of turning spokes: one dished ring, brighter where the metal covers more of the circle.
  function whirl(T, {face, R, deep, tint}, scale) {
    const pos = [], col = [], index = [], rings = 26, segs = 48, metal = new T.Color(tint);
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, rad = lerp(.045, R * .972, t), x = lerp(face - deep + .012, face - .006, smooth(.35, 1, t)), grain = .5 + .5 * Math.sin(i * 2.4) * Math.sin(i * 5.1);
      const cover = clamp(.62 - 1.5 * t * (1 - t) - .05 * t + .16 * grain, .1, 1), veil = smooth(0, .06, t) * (.80 - .22 * t + .06 * grain) * (1 - smooth(.965, 1, t) * .5);
      for (let k = 0; k <= segs; k++) { const a = TAU * k / segs; pos.push(x * scale, Math.cos(a) * rad * scale, Math.sin(a) * rad * scale); col.push(metal.r * cover, metal.g * cover, metal.b * cover, veil); }
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) { const a = i * (segs + 1) + k, b = a + segs + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setIndex(index); g.computeVertexNormals(); g.userData.shared = true;
    return g;
  }

  // Everything unsprung that stays still while the wheel spins: disc, calliper, drum and cooling scoop.
  function corner(out, c, o = {}) {
    const {x, y, z, r, width, axle} = c, hw = width / 2, R = r * (o.rim || .64), lead = axle ? 1 : -1, q = out.q;
    const at = (p) => [p[0] + x + hw, p[1] + y, p[2] + z], disc = R * .74, face = -(o.discIn || .105);
    out.lathe([[face, disc * .5], [face, disc], [face - .026, disc], [face - .026, disc * .5]].reverse(), out.seg(44), 'disc', {...BOTH, at, flip: true, crease: 20});
    out.lathe([[face + .016, 0], [face + .016, disc * .36], [face, disc * .52]], out.seg(24), 'gold', {...BOTH, at, crease: 20});
    if (q > .6) for (let k = 0; k < 40; k++) for (let j = 0; j < 2; j++) {
      const a = TAU * (k + j * .5) / 40, rad = disc * (.66 + j * .2);
      out.lathe([[face + .0008, .0052], [face + .0008, 0]], 6, 'soot', {...BOTH, at: (p) => at([p[0], p[1] + Math.cos(a) * rad, p[2] + Math.sin(a) * rad])});
    }
    const rows = [], base = Math.PI / 2 * lead * .82;
    for (let k = 0; k <= 9; k++) {
      const t = k / 9 * 2 - 1, a = base + t * .56, e = Math.abs(t) ** 4, w = .043 - .012 * e, low = disc * .6, top = disc * 1.12 - .012 * e;
      rows.push([[-w, low], [-w, top - .009], [-w + .011, top], [w - .011, top], [w, top - .009], [w, low]].map(([px, rad]) => at([px + face - .013, Math.cos(a) * rad, Math.sin(a) * rad])));
    }
    out.rings(rows, o.caliper || 'gold', {...BOTH, crease: 32});
    if (!o.drum) return;
    const inner = -width + .012, D = R - .05;
    out.lathe([[face - .06, D], [inner - .012, D], [inner - .03, D * .9], [inner - .034, .05]], out.seg(40), 'carbon', {...BOTH, at, crease: 30});
    out.lathe([[inner - .034, .06], [inner - .05, .052], [inner - .052, 0]], out.seg(20), 'dark', {...BOTH, at, crease: 30});
    // Cooling scoop: an open mouth facing the airflow.
    const mouth = [], back = [], sx = x + hw + inner - .062, sy = y + .012, sz = z - D * .62, w = .032, h = .098;
    const loop = (cx, cy, cz, a, b) => Array.from({length: 16}, (_, k) => { const t = TAU * k / 16, cs = Math.cos(t), sn = Math.sin(t); return [cx + Math.sign(cs) * Math.abs(cs) ** .6 * a, cy + Math.sign(sn) * Math.abs(sn) ** .6 * b, cz + sn * .035]; });
    out.rings([loop(sx, sy, sz, w * .82, h * .92), loop(sx - .002, sy, sz - .004, w, h), loop(sx + .006, sy, sz + .06, w * 1.06, h * .98), loop(sx + .03, sy, sz + .2, w * .8, h * .8)], o.scoop || 'carbon', {...BOTH, sheet: false, crease: 40});
    out.rings([loop(sx, sy, sz - .002, w * .84, h * .93), loop(sx + .006, sy, sz + .05, w * .7, h * .8)], 'soot', {...BOTH, crease: 40, flip: true});
  }

  // Double wishbones, pushrod and track rod. Points: chassis pick-ups and upright joints.
  function wishbones(out, z, p, o = {}) {
    const arm = o.style || 'carbon', c = o.chord || .052, t = o.thick || .016, join = [];
    const link = (a, b, chord = c, thick = t) => { out.strut(a, b, chord, thick, arm, {cuts: [0, .08, .92, 1], taper: (k) => (k === 0 || k === 1 ? .62 : 1)}); join.push(a, b); };
    link([p.in, p.upper, z - p.spread], [p.out, p.upperOut, z - .02]); link([p.in + (p.flare || 0), p.upper + .015, z + p.spread * .9], [p.out, p.upperOut, z + .02]);
    link([p.low, p.lower, z - p.spread * 1.05], [p.out + .02, p.lowerOut, z - .015]); link([p.low, p.lower - .02, z + p.spread], [p.out + .02, p.lowerOut, z + .025]);
    link([p.in - .01, p.push, z + (p.pushZ || 0)], [p.out - .04, p.pull ?? p.lowerOut + .03, z + .005], .034, .018);
    if (p.steer !== undefined) link([p.in, p.steer, z + p.rackZ], [p.out + .01, p.steer - .02, z + p.rackZ * .72], .036, .014);
    if (o.shaft) out.tube([[.08, p.axle, z], [p.out, p.axle, z]], .026, 'satin', {...BOTH, n: 10});
    if (out.q > .6) for (const a of join) out.blob(a, [.034, .028, .05], 'satin', {...BOTH, power: 2.2, segs: 8, rows: 5});
  }

  function halo(out, o) {
    const curve = K.spline(o.path.map((p, i) => [i, ...p])), n = out.seg(18, 9), arm = [], last = o.path.length - 1;
    for (let k = 0; k <= n; k++) arm.push(curve(last * k / n));
    const loop = [...arm, ...arm.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], total = loop.length - 1, m = out.seg(16, 8);
    // Flattened tube: wider than tall over the driver, rounder where it meets the tub.
    const ring = (i, grow = 1) => {
      const a = loop[Math.max(0, i - 1)], b = loop[Math.min(total, i + 1)], t = K.unit(K.sub(b, a)), side = K.unit(K.cross([0, 1, 0], t)), up = K.cross(t, side), mid = 1 - Math.abs(i / total * 2 - 1), p = loop[i];
      return Array.from({length: m}, (_, k) => {
        const w = TAU * k / m, cs = Math.cos(w) * lerp(.026, .036, smooth(.2, .9, mid)) * grow, sn = Math.sin(w) * lerp(.03, .023, smooth(.2, .9, mid)) * grow;
        return [p[0] + side[0] * cs + up[0] * sn, p[1] + side[1] * cs + up[1] * sn, p[2] + side[2] * cs + up[2] * sn];
      });
    };
    const from = Math.round(total * (o.fair?.[0] ?? .3)), to = total - from;
    const rows = Array.from({length: total + 1}, (_, i) => i);
    out.rings(rows.map((i) => ring(i)), o.style || 'satinblack', {crease: 60});
    out.rings(rows.filter((i) => i >= from && i <= to).map((i) => ring(i, 1.09 )), o.fairing || 'paint', {crease: 60});
    if (out.q > .6) for (const i of [from, to]) out.rings([ring(i - 1 + (i > from ? 2 : 0), 1.12), ring(i, 1.12)], 'coat', {crease: 40});
    const tip = o.path[last], foot = o.foot;
    out.rings([0, .1, .5, 1].map((k) => {
      const c = [0, lerp(tip[1] - .004, foot[1], k), lerp(tip[2], foot[2], k)], l = lerp(.05, .085, k), w = lerp(.018, .015, k);
      return Array.from({length: 12}, (_, i) => { const a = TAU * i / 12; return [Math.sin(a) * w * (1 - .3 * Math.cos(a)), c[1], c[2] - Math.cos(a) * l]; });
    }), o.style || 'satinblack', {crease: 60});
  }

  /* Crash helmet around [x, y, z]. The shell is one skin over azimuth and height; visor, bands and vents are laid on it,
     so every line follows the same curve. `era: 67` is an open face with goggles. */
  function helmet(out, [x, y, z], o = {}) {
    const q = out.q, k = o.size || .93, W = .121 * k, H = .129 * k, L = .152 * k, bend = (t) => Math.sign(t) * Math.abs(t) ** (2 / 2.25);
    const skin = (a, e, lift = 0) => {
      const ce = Math.cos(e), ahead = Math.max(0, Math.cos(a)) * ce, behind = Math.max(0, -Math.cos(a)) * ce, low = smooth(.05, .8, -Math.sin(e)), old = o.era ? 0 : 1;
      const p = [bend(Math.sin(a)) * bend(ce) * W * (1 - .14 * low), bend(Math.sin(e)) * H * (1 - .1 * low), -bend(Math.cos(a)) * bend(ce) * L - .024 * k * old * ahead * low + .02 * k * behind * low + .012 * k * behind * Math.max(0, Math.sin(e))];
      const r = 1 + lift / Math.hypot(...p);
      return [x + p[0] * r, y + p[1] * r, z + p[2] * r];
    };
    const over = (side, t, lift) => { const d = K.unit([side, Math.sin(t), -Math.cos(t)]); return skin(Math.atan2(d[0], -d[2]), Math.asin(d[1]), lift); };
    const lay = (a0, a1, low, high, lift, style, nu = 24, nv = 6) => out.sheet((u, v) => { const a = lerp(a0, a1, u); return skin(a, lerp(low(a), high(a), v), lift); }, nu, nv, .0026, style);
    const stripe = (from, to, t0, t1, lift, style) => out.sheet((u, v) => over(lerp(from, to, v), lerp(t0, t1, u), lift), 26, 3, .0022, style);
    const n = out.seg(32, 16), m = out.seg(20, 10), floor = -1.02, shell = o.shell || 'paint', band = o.band || 'second', reach = o.era ? 1.12 : 1.3;
    out.rings(Array.from({length: m + 1}, (_, j) => { const e = lerp(1.5, floor, j / m); return Array.from({length: n}, (_, i) => skin(TAU * i / n, e)); }), shell, {crease: 70});
    out.tube(Array.from({length: n}, (_, i) => skin(TAU * i / n, floor + .02, .001)), .0085 * k, 'cloth', {closed: true, n: 6});
    const wide = (a) => Math.abs(a) / reach;
    if (o.era) {
      // Leather-lined opening, knitted mask, goggles on a strap round the shell.
      lay(-1.2, 1.2, () => floor + .03, (a) => .34 - .5 * (Math.abs(a) / 1.2) ** 5, .0022, 'cloth', 26, 8);
      const rim = []; for (let i = 0; i <= 26; i++) { const a = lerp(-1.2, 1.2, i / 26); rim.push(skin(a, .35 - .5 * (Math.abs(a) / 1.2) ** 5, .004)); }
      out.tube([skin(-1.2, floor + .1, .004), ...rim, skin(1.2, floor + .1, .004)], .0052, 'leather', {n: 6});
      lay(-.98, .98, (a) => -.2 + .1 * wide(a) ** 2 + .13 * Math.max(0, 1 - Math.abs(a) * 5), (a) => .24 - .1 * wide(a) ** 3, .011, 'leather#2c1610', 24, 5);
      for (const s of [-1, 1]) out.sheet((u, v) => { const w = TAU * u, r = lerp(.12, 1, v), c = .43, sx = Math.sign(Math.cos(w)) * Math.abs(Math.cos(w)) ** .8, sy = Math.sign(Math.sin(w)) * Math.abs(Math.sin(w)) ** .8; return skin(s * (c + sx * .33 * r), .035 + sy * .155 * r, .0155 + .004 * (1 - r * r)); }, 20, 3, .002, o.visor || 'visor');
      out.tube(Array.from({length: 19}, (_, i) => skin(lerp(.95, TAU - .95, i / 18), .05, .003)), .0075, 'leather', {n: 6, squash: .4});
      stripe(-.13, .13, .5, 2.9, .0022, band);
      return;
    }
    // Eyeport frame, wrap-round visor, sun strip.
    const low = (a) => -.2 + .13 * wide(a) ** 2.4, high = (a) => .47 - .22 * wide(a) ** 2.2;
    lay(-1.36, 1.36, (a) => low(a) - .055, (a) => high(a) + .05, .0016, 'seam', 26, 5);
    lay(-reach, reach, low, high, .0046, o.visor || 'visor', 30, 6);
    lay(-reach * .97, reach * .97, (a) => high(a) - .15, (a) => high(a) - .012, .0064, o.strip || band, 28, 2);
    // Crown stripe, back of the head, chin.
    stripe(-.2, .2, .62, 3.5, .0014, band);
    if (q > .6) for (const s of [-1, 1]) stripe(s * .235, s * .29, .62, 3.5, .0014, o.line || 'white');
    lay(-1.0, 1.0, () => floor + .05, (a) => -.43 + .16 * Math.abs(a) ** 1.6, .0014, o.chin || 'gloss', 18, 4);
    for (const s of [-1, 1]) out.sheet((u, v) => { const a = s * lerp(1.42, 2.75, u); return skin(a, lerp(-.42 + .5 * u, .06 + .34 * u, v) * (1 - .1 * u), .0014); }, 14, 3, .0022, o.flash || 'white');
    if (q > .6) {
      for (const s of [-1, 1]) {
        const c = skin(s * 1.33, .06, .002), d = K.unit(K.sub(c, [x, y, z])); turn(out, c, d, [[0, .0135 * k], [.005, .012 * k], [.0062, .007 * k], [.0062, 0]], 16, 'satin');
        for (const e of [-.62, -.5]) out.tube([skin(s * .16, e, .003), skin(s * .34, e + .03, .003), skin(s * .5, e + .09, .003)], .0042, 'mesh', {n: 6});
        out.tube([skin(s * .34, .94, .004), skin(s * .34, 1.12, .009), skin(s * .4, 1.34, .006)], .0075, shell, {n: 7, squash: .5});
      }
      // Trailing lip and radio lead.
      out.sheet((u, v) => { const p = over(lerp(-.62, .62, u), 2.62, .001 + .016 * v); return [p[0], p[1] + .004 * v, p[2] + .012 * v]; }, 12, 2, .004, o.chin || 'gloss');
      out.tube([skin(-1.9, -.7, .002), [x - .13, y - .15, z + .1], [x - .1, y - .24, z + .14]], .004, 'rubber', {n: 5});
    }
  }
  // Helmet, HANS yoke, belts, gloves on the wheel. `at` is the eye point.
  function driver(out, at, o = {}) {
    const [x, y, z] = at, q = out.q, tint = o.tint || 'accent';
    helmet(out, [x, y + .004, z + .03], o.helmet);
    out.blob([x, y - .27, z + .09], [.46, .34, .26], 'suit', {power: 2.7, segs: out.seg(18, 10), rows: 9});
    out.blob([x, y - .115, z + .085], [.3, .05, .2], 'gloss', {power: 3, segs: 16, rows: 5});
    for (const s of [-1, 1]) {
      out.tube([[x + s * .1, y - .1, z + .1], [x + s * .1, y - .16, z - .055], [x + s * .07, y - .34, z - .09]], .021, tint, {n: 6, squash: .3});
      if (o.grip) {
        const g = [x + s * o.grip[0], o.grip[1], o.grip[2]];
        out.tube([[x + s * .21, y - .2, z + .03], [x + s * .235, y - .32, z - .14], g], (t) => lerp(.056, .034, t), 'suit', {n: out.seg(10, 6)});
        out.blob(g, [.056, .085, .07], tint, {power: 2.4, segs: 12, rows: 7});
        if (q > .6) for (let k = 0; k < 4; k++) out.tube([[g[0] - s * .012, g[1] + .034 - k * .021, g[2] - .03], [g[0] - s * .036, g[1] + .034 - k * .021, g[2] - .012], [g[0] - s * .03, g[1] + .034 - k * .021, g[2] + .018]], .0095, tint, {n: 6});
      }
    }
  }
  function yoke(out, c, o = {}) {
    const at = K.place(c, [o.rake ?? -.3, 0, 0], null), q = out.q, w = o.w || .135, h = .062;
    out.box([0, 0, 0], [w * 1.7, h * 2, .024], 'carbon', {at, bevel: .012});
    out.box([0, h * .3, .0135], [w * .82, h * .82, .004], 'gloss', {at, bevel: .001});
    out.box([0, h * .3, .0162], [w * .7, h * .62, .001], 'drl#1b5f86', {at, bevel: 0});
    if (q > .6) {
      for (let k = 0; k < 9; k++) out.box([(k - 4) * .0125, h * .84, .0145], [.008, .005, .004], k < 4 ? 'drl#1fe07a' : k < 7 ? 'drl#ff3a2a' : 'drl#4a7bff', {at, bevel: 0});
      for (const [px, py, tint] of [[-.09, .02, 'red'], [-.09, -.008, 'accent'], [.09, .02, 'satin'], [.09, -.008, 'gold'], [-.05, -.035, 'satin'], [0, -.035, 'red'], [.05, -.035, 'accent'], [-.09, -.036, 'coat'], [.09, -.036, 'coat']])
        out.lathe([[0, .0085], [.008, .007], [.009, 0]].reverse(), 10, tint, {flip: true, at: (p) => at([px + p[2], py + p[1], .012 + p[0]])});
    }
    for (const s of [-1, 1]) out.tube([[s * w * .82, h * 1.0, .004], [s * w * 1.02, h * .5, .008], [s * w * 1.02, -h * .7, .008], [s * w * .8, -h * 1.05, .002]].map(at), .0175, 'rubber', {n: out.seg(9, 6)});
    out.tube([at([0, 0, -.01]), at([0, -.03, -.3])], .024, 'dark', {n: 8});
    return [w * 1.02, at([w, 0, .01])[1], at([w, 0, .01])[2]];
  }

  function mirror(out, c, stalk, o = {}) {
    const [w, h, l] = o.size || [.2, .066, .085];
    out.blob(c, [w, h, l], o.style || 'paint', {...BOTH, power: 3.4, segs: out.seg(20, 10), rows: out.seg(10, 6), shape: (p) => [p[0], p[1] * (.8 + .4 * (p[2] / l + .5)), Math.min(p[2], l * .34) + Math.abs(p[0]) * .12]});
    out.blob([c[0], c[1], c[2] + l * .35], [w * .88, h * .8, .008], 'chrome', {...BOTH, power: 5, segs: 14, rows: 6, shape: (p) => [p[0], p[1], p[2] + Math.abs(p[0]) * .12]});
    for (const s of stalk) out.strut(s, [c[0] + (s[2] > c[2] ? -.03 : .03), c[1] - h * .4, c[2]], .034, .009, o.stalk || 'carbon', {n: 8});
  }

  // Rows of small lamps in a housing; `style` tail for the rain light, drl for running lights.
  function lampGrid(out, c, cols, rows, pitch, style, o = {}) {
    const at = K.place(c, o.rot, null), w = cols * pitch, h = rows * pitch, mirror = o.both ? BOTH : {}, dir = o.ahead ? -1 : 1;
    out.box([0, 0, 0], [w + .014, h + .014, .03], 'gloss', {at, bevel: .005, ...mirror});
    if (out.q < .6) { out.box([0, 0, .015 * dir], [w, h, .003], style, {at, bevel: 0, ...mirror}); return; }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) out.box([(i - (cols - 1) / 2) * pitch, (j - (rows - 1) / 2) * pitch, .0155 * dir], [pitch * .74, pitch * .74, .004], style, {at, bevel: .001, ...mirror});
  }

  /* ---------- closed-body hardware ---------- */

  // Lathe profile [axial, radius] listed from base to tip, turned about any direction.
  function turn(out, c, dir, profile, segs, style, o = {}) {
    const d = K.unit(dir), u = K.unit(Math.abs(d[1]) > .9 ? K.cross(d, [0, 0, 1]) : K.cross(d, [0, 1, 0])), v = K.cross(d, u);
    out.lathe([...profile].reverse(), out.seg(segs), style, {...o, at: (p) => [0, 1, 2].map((k) => c[k] + d[k] * p[0] + u[k] * p[1] + v[k] * p[2])});
  }

  // Opens a wheel arch in the flank and lines it.
  function arch(b, z, y, r, o = {}) {
    const ring = [], q = o.power || 2;
    for (let k = 0; k <= 30; k++) {
      const a = Math.PI * (k / 30 * 1.12 - .06), c = -Math.cos(a), s = Math.sin(a), f = (Math.abs(c) ** q + Math.abs(s) ** q) ** (-1 / q);
      ring.push([z + c * f * r, y + s * f * r * (o.tall || 1), 0]);
    }
    ring.push([z + r, -.2, 0], [z - r, -.2, 0]);
    b.region('side', ring, {name: 'arch' + z, gone: true, x: o.x || [.45, 2], u: o.u || [4, 13], size: .028, dir: [-1, 0, 0], lips: o.lips || [[.018, 'paint'], [.03, 'satinblack'], [o.deep || .3, 'liner']]});
    if (o.wall) b.out.lathe([[o.wall, 0], [o.wall, r + .04]], 20, 'liner', {...BOTH, at: (p) => [p[0], Math.max(.08, p[1] + y), p[2] + z]});
  }
  // Mounts artwork, bolts and pads at a point on the skin, mirrored.
  function bolts(b, view, points, o, style) {
    for (const [x, y] of points) {
      const c = b.skin.onto(view, x, y, o);
      for (const s of [1, -1]) bolt(b.out, [c.p[0] * s, c.p[1], c.p[2]], [c.n[0] * s, c.n[1], c.n[2]], o.r, style);
    }
  }
  function splitter(out, o) {
    const edge = K.spline(o.edge, true), rows = [], half = o.edge[o.edge.length - 1][0], n = out.seg(26, 14), thick = o.thick || .014;
    for (let k = 0; k <= n; k++) {
      const x = lerp(-half, half, k / n), e = Math.abs(x) / half, z = edge(Math.abs(x))[0], y = o.y + (o.lift || 0) * e ** 4;
      rows.push([[x, y, o.back], [x, y, z + .012], [x, y + thick * .45, z], [x, y + thick, z + .012], [x, y + thick, o.back]]);
    }
    out.rings(rows, o.style || 'carbon', {crease: 30, flip: true});
    if (o.lip) out.tube(rows.map((r) => [r[2][0], r[2][1], r[2][2] - .001]), .0034, o.lip, {n: 5});
  }
  // Venturi under the tail with hanging strakes.
  function diffuser(out, o) {
    const {z0, z1, y0, y1, half} = o, thick = o.thick || .012, ramp = (t) => [lerp(y0, y1, t ** (o.power || 1.5)), lerp(z0, z1, t)], pull = (x) => (o.bow || .03) * (x / half) ** 2;
    out.sheet((u, v) => { const x = lerp(-half, half, v), [y, z] = ramp(u); return [x, y - .02 * (Math.abs(x) / half) ** 8, z - pull(x) * u]; }, 10, 18, thick, o.style || 'carbon');
    for (const x of o.xs) out.sheet((u, v) => {
      const t = lerp(.12, 1, u), [y, z] = ramp(t), low = Math.max(o.clear || .06, y - (o.drop || .12) * smooth(0, .7, t));
      return [x + (o.fan || 0) * u * x, lerp(low, y + .004, v), z - pull(x) * t + (o.rake || .03) * v * u];
    }, 9, 3, o.w || .008, o.fin || o.style || 'carbon', BOTH);
    if (o.lip) { const edge = []; for (let k = 0; k <= 16; k++) { const x = lerp(-half, half, k / 16), [y, z] = ramp(1); edge.push([x, y - .02 * (Math.abs(x) / half) ** 8, z - pull(x)]); } out.tube(edge, .0055, o.lip, {n: 6}); }
  }
  function pipe(out, c, r, len, o = {}) {
    const at = K.place(c, [o.pitch || 0, -Math.PI / 2 + (o.yaw || 0), 0], null), fit = (p) => at([p[0], p[1] * (o.squash || 1), p[2]]), opt = {at: fit, both: o.both ?? true};
    out.lathe([[-len, r * .97], [-.05, r], [-.008, r], [0, r * 1.03], [.004, r], [0, r * .92], [-.03, r * .89]].reverse(), out.seg(26), o.style || 'heat', opt);
    out.lathe([[-.03, r * .89], [-len * .8, r * .86], [-len * .8, 0]], out.seg(18), 'soot', opt);
  }
  // Projector lamp: domed lens in a machined bezel, aimed forward along -Z.
  function projector(out, c, r, o = {}) {
    const at = K.place(c, [0, Math.PI / 2 + (o.yaw || 0), 0], null);
    out.lathe([[-.004, r * 1.24], [.012, r * 1.18], [.012, r], [-.012, r * .94]], out.seg(20), o.bezel || 'satin', {at, ...BOTH});
    out.lathe([[0, r * .95], [.008, r * .7], [.012, r * .35], [.013, 0]], out.seg(18), o.style || 'beam', {at, ...BOTH, flip: true});
  }
  // Racing bucket, belts and cage rails glimpsed through the glass.
  function bucket(out, x, y, z, o = {}) {
    const w = o.w || .44, h = o.h || .56;
    out.blob([x, y + .05, z - .12], [w, .14, .46], 'foam', {power: 4, segs: 16, rows: 6, shape: (p) => [p[0], p[1] + .9 * p[0] * p[0], p[2]]});
    out.blob([x, y + h / 2 + .04, z + .16], [w, h, .12], 'foam', {power: 4, segs: 18, rows: 9, rot: [-.3, 0, 0], shape: (p) => [p[0], p[1], p[2] - 1.4 * p[0] * p[0]]});
    for (const s of [-1, 1]) out.blob([x + s * w * .46, y + h + .1, z + .16], [.05, .2, .2], 'foam', {power: 4, segs: 10, rows: 6});
  }

  const bolt = (out, p, n, r = .0055, style = 'satin') => {
    const t = K.unit(Math.abs(n[1]) > .8 ? K.cross(n, [1, 0, 0]) : K.cross(n, [0, 1, 0])), s = K.cross(n, t), verts = [], faces = [];
    for (let k = 0; k < 8; k++) { const a = TAU * k / 8, c = Math.cos(a) * r, d = Math.sin(a) * r; verts.push([p[0] + t[0] * c + s[0] * d + n[0] * .0012, p[1] + t[1] * c + s[1] * d + n[1] * .0012, p[2] + t[2] * c + s[2] * d + n[2] * .0012]); }
    faces.push([0, 1, 2, 3, 4, 5, 6, 7].reverse());
    const f = K.cross(K.sub(verts[1], verts[0]), K.sub(verts[2], verts[0]));
    out.solid(verts, faces, style, {...BOTH, flip: K.dot(f, n) > 0});
  };

  const cars = {}, register = (id, spec) => { cars[id] = spec; };

  return {cars, register, rect, aspect, kit, wet, formulaWheel, whirl, carcass, blade, disk, centreLock, corner, wishbones, halo, helmet, driver, yoke, mirror, lampGrid, bolt, bolts, turn, arch, splitter, diffuser, pipe, projector, bucket, tyreMaps, BOTH};
})();
