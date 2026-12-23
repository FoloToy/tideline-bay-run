/* Blue-hour storm over the bay: sky, floodlights, wet tarmac, rain, tyre spray and sparks.
   Fixed lamps are baked into the scenery's vertices; cars, spray and wet highlights read the nearest eight live. */
window.BayStorm = (() => {
  'use strict';
  const T = THREE, LAMPS = 8, CARS = 6, TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const vec4s = (n) => Array.from({length: n}, () => new T.Vector4()), vec3s = (n) => Array.from({length: n}, () => new T.Vector3());
  // One set of uniforms is shared by every material that is lit at night.
  const air = {
    lampPos: {value: vec4s(LAMPS)}, lampCol: {value: vec3s(LAMPS)}, tailPos: {value: vec4s(CARS)}, beamPos: {value: vec4s(CARS)}, beamDir: {value: vec3s(CARS)},
    carPos: {value: vec4s(CARS)}, seatGlow: {value: vec3s(CARS)}, clock: {value: 0}, mirror: {value: 0}, tagged: {value: 0}, night: {value: 0}, skyMap: {value: null}, own: {value: -1},
    fogTint: {value: new T.Color(.021, .026, .033)}, fogRate: {value: .0064}, zero: {value: 0}, most: {value: CARS},
    // The same lights as the camera sees them. Car paint is worked out in that space, pixel by pixel.
    lampEye: {value: vec4s(LAMPS)}, tailEye: {value: vec4s(CARS)}, beamEye: {value: vec4s(CARS)}, beamRun: {value: vec3s(CARS)}
  };
  // What is drawn over the finished picture instead of into it has no depth buffer of its own: it asks the scene's whether it is hidden.
  // gateBox: size of the picture, and how far off its middle the scene was drawn.
  const gate = {gate: {value: null}, gateOn: {value: 0}, gateBox: {value: new T.Vector4(1, 1, 0, 0)}, gateRange: {value: new T.Vector2(.18, 1600)}};
  const GATE = `uniform highp sampler2D gate;uniform float gateOn;uniform vec4 gateBox;uniform vec2 gateRange;
    bool hidden(float deep){if(gateOn<.5)return false;float z=textureLod(gate,gl_FragCoord.xy/gateBox.xy-gateBox.zw,0.).r;return deep>gateRange.x*gateRange.y/(gateRange.y-z*(gateRange.y-gateRange.x))+.01;}`;
  // A label that is drawn that way, too, so its lettering has every pixel of the canvas.
  function label(material) {
    Object.assign(material, {blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, gate);
      shader.vertexShader = 'varying float deep;\n' + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\ndeep=-mvPosition.z;');
      shader.fragmentShader = `varying float deep;${GATE}\n` + shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(hidden(deep))discard;');
    };
    return material;
  }
  // Loops over the lamps start from "zero", which is always 0. The compiler behind Chrome on Windows cannot tell, so it keeps the loop
  // instead of writing out every lamp in full, and that is the difference between a short wait and a very long one.
  const LIGHT = `
    uniform vec4 lampPos[${LAMPS}];uniform vec3 lampCol[${LAMPS}];uniform vec4 tailPos[${CARS}];uniform vec4 beamPos[${CARS}];uniform vec3 beamDir[${CARS}];
    uniform float clock,night,most;uniform int zero;
    float sq(float x){return x*x;}`;
  const SQ = 'float sq(float x){return x*x;}';
  const NOISE = `
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;

  /* ---------- sky ---------- */

  const EMBER = Math.atan2(-148, 72);
  function sky(renderer) {
    const target = new T.WebGLRenderTarget(1024, 512, {type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping});
    const paint = new T.ShaderMaterial({depthTest: false, depthWrite: false, toneMapped: false, uniforms: {},
      vertexShader: 'varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 uv0;${SQ}${NOISE}
        void main(){
          float az=(uv0.x-.5)*${TAU.toFixed(6)},el=(uv0.y-.5)*3.14159265;
          vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
          float up=max(d.y,0.),turn=az-(${EMBER.toFixed(5)});turn=atan(sin(turn),cos(turn));
          vec3 c=mix(vec3(.046,.058,.074),vec3(.010,.014,.021),smoothstep(0.,.62,up));
          // The last of the sunset under the cloud shelf.
          float side=exp(-turn*turn*1.15),wide=exp(-turn*turn*.35);
          float slot=exp(-sq((up-.045)/.042));
          c+=vec3(1.30,.50,.17)*side*slot*.46+vec3(.30,.17,.12)*wide*exp(-up*13.)*.20+vec3(.040,.052,.078)*wide*exp(-up*4.);
          // Two sheets of storm cloud; the lower one carries the glow of the town.
          vec2 p=d.xz/(up+.16);
          float high=fbm(p*.75+3.1),low=fbm(p*1.5+vec2(9.,2.)+high*1.3),scud=fbm(vec2(az*7.,up*34.)+low);
          float shelf=smoothstep(.36,.72,low);
          c=mix(c,vec3(.016,.021,.034)+vec3(.030,.036,.052)*high,shelf*smoothstep(.02,.2,up)*.85);
          c+=vec3(.052,.063,.080)*pow(high,3.)*smoothstep(.06,.4,up);
          c+=vec3(.34,.16,.08)*side*smoothstep(.45,.8,low)*exp(-sq((up-.13)/.085))*.28;
          c*=1.-.8*smoothstep(.5,.66,scud)*exp(-sq((up-.06)/.05));
          c+=vec3(.075,.046,.024)*exp(-sq(abs(turn-2.4)/.8))*exp(-up*9.);
          vec3 sea=vec3(.012,.018,.026);
          c=mix(c,sea,smoothstep(.0,-.05,d.y));
          gl_FragColor=vec4(c*.62,1.);
        }`});
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), paint), scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false; scene.add(quad);
    const held = renderer.getRenderTarget();
    renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(held);
    paint.dispose(); quad.geometry.dispose();
    return target;
  }
  const SKY_UV = 'vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);}';
  function dome(map) {
    const mesh = new T.Mesh(new T.SphereGeometry(900, 48, 24), new T.ShaderMaterial({side: T.BackSide, depthWrite: false, uniforms: {map: {value: map}},
      vertexShader: 'varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform sampler2D map;varying vec3 dir;${SKY_UV}
        void main(){vec3 d=normalize(dir);gl_FragColor=vec4(texture2DLodEXT(map,skyUV(d),0.).rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`.replace('texture2DLodEXT', 'textureLod')}));
    mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = '风暴天空';
    return mesh;
  }
  // Cars see the same sky plus rows of flood banks, so bodywork carries long hard highlights.
  function environment(renderer, map) {
    const probe = new T.Scene(), made = [], gen = new T.PMREMGenerator(renderer);
    const shell = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.MeshBasicMaterial({map, side: T.BackSide, toneMapped: false}));
    shell.scale.x = -1; made.push(shell);
    const glow = (x, y, z, w, h, k, tint) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(...tint).multiplyScalar(k), side: T.DoubleSide, toneMapped: false})); m.position.set(x, y, z); m.lookAt(0, 0, 0); made.push(m); };
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) glow(s * 46, 34 + k * 3, -90 + k * 62, 22, 2.6, 15, [1, 1.02, 1.08]);
    glow(0, 70, 0, 5, 120, 1.1, [.8, .92, 1.15]);
    glow(-70, 9, 40, 90, 3, 1.3, [1.2, .74, .38]); glow(80, 5, -70, 70, 5, 2.2, [1.5, .56, .2]);
    const ground = new T.Mesh(new T.CircleGeometry(380, 40), new T.MeshBasicMaterial({color: new T.Color(.018, .021, .027), toneMapped: false}));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -3; made.push(ground);
    probe.add(...made);
    const out = gen.fromScene(probe, .006, .1, 1000).texture;
    gen.dispose(); for (const m of made) { m.geometry.dispose(); m.material.dispose(); }
    return out;
  }

  /* ---------- lamps ---------- */

  const LED = [1, 1.03, 1.1], SODIUM = [1.25, .74, .34];
  // [distance, side, height, power, warm]
  function lampPlan(len) {
    return [[-24, 1, 12.5, 1], [6, 1, 12.5, 1.05], [36, 1, 12.5, 1], [66, 1, 12.5, .95], [96, 1, 12, .95], [122, -1, 8.5, .55, 1], [146, 1, 12, .85], [170, -1, 8.5, .55, 1], [194, 1, 12, .85], [221, 1, 9, .55, 1], [250, 1, 12.5, .95],
      [279, 1, 12.5, 1.05], [306, 1, 12.5, 1.05], [333, 1, 12.5, 1], [362, 1, 9, .6, 1], [388, -1, 12, .85], [416, -1, 8.5, .5, 1], [444, 1, 12, .85], [466, 1, 8.5, .42, 1], [496, -1, 12, .85], [522, 1, 8.5, .5, 1], [547, -1, 12, .85], [574, 1, 8.5, .5, 1], [604, 1, 12, .85], [636, 1, 12.5, .95]]
      .map(([d, side, h, power, warm]) => ({d: (d + len) % len, side, h, power: power * 1000, warm: !!warm}));
  }
  function lampSpots(track) {
    return lampPlan(track.length).map((l) => {
      const base = track.sample(l.d, l.side * 10.35), arm = track.sample(l.d, l.side * (l.warm ? 7.6 : 9.1));
      const at = new T.Vector3(arm.x, base.y + l.h, arm.z), aim = track.sample(l.d, l.side * (l.warm ? 2.5 : 0));
      return {...l, base, heading: base.heading, at, dir: new T.Vector3(aim.x - at.x, aim.y - at.y, aim.z - at.z).normalize(), col: new T.Vector3(...(l.warm ? SODIUM : LED))};
    });
  }
  // The eight lamps nearest a point stay live; each one fades out before it loses its place to the ninth.
  function aim(lamps, x, y, z) {
    const order = lamps.map((l) => [Math.hypot(l.at.x - x, l.at.z - z), l]).sort((a, b) => a[0] - b[0]), edge = order[LAMPS] ? order[LAMPS][0] : 1e9;
    for (let i = 0; i < LAMPS; i++) {
      const [d, l] = order[i], fade = clamp((edge - d) / (edge * .16), 0, 1);
      air.lampPos.value[i].set(l.at.x, l.at.y, l.at.z, l.power * fade * fade * (3 - 2 * fade)); air.lampCol.value[i].copy(l.col);
    }
  }
  const reachOf = (lamp) => lamp.reach || (lamp.warm ? 34 : 52);
  // Headlights and brake lights of every car, as the race last left them.
  const traffic = Array.from({length: CARS}, () => ({tail: new T.Vector4(0, -99, 0, 0), beam: new T.Vector4(0, -99, 0, 0), dir: new T.Vector3()}));
  // Hands them to the shaders nearest first. A machine that adds up fewer of them leaves out the farthest, and the last one kept fades before it gives way.
  function queue(x, z) {
    const order = traffic.map((c) => [c.beam.w ? Math.hypot(c.beam.x - x, c.beam.z - z) : 1e6, c]).sort((a, b) => a[0] - b[0]), edge = order[air.most.value] ? order[air.most.value][0] : 1e9;
    for (let i = 0; i < CARS; i++) {
      const [d, c] = order[i], fade = i ? clamp((edge - d) / (edge * .16), 0, 1) : 1;
      air.tailPos.value[i].copy(c.tail).w *= fade; air.beamPos.value[i].copy(c.beam).w *= fade; air.beamDir.value[i].copy(c.dir);
    }
  }
  const seen = new T.Vector3();
  function look(camera) {
    const m = camera.matrixWorldInverse;
    for (const [from, to] of [[air.lampPos, air.lampEye], [air.tailPos, air.tailEye], [air.beamPos, air.beamEye]])
      from.value.forEach((p, i) => { seen.set(p.x, p.y, p.z).applyMatrix4(m); to.value[i].set(seen.x, seen.y, seen.z, p.w); });
    air.beamDir.value.forEach((d, i) => air.beamRun.value[i].copy(d).transformDirection(m));
  }
  const lantern = (at, power, reach = 11, col = [1.3, .72, .33], dir = null) => ({at: new T.Vector3(...at), power, reach, col: new T.Vector3(...col), dir: dir && new T.Vector3(...dir).normalize()});
  // Direction to the lamp and what arrives from it, left in `ray`: this runs for every lamp at every corner of the coast.
  const ray = [0, 0, 0, 0];
  function flux(lamp, x, y, z) {
    const dx = lamp.at.x - x, dy = lamp.at.y - y, dz = lamp.at.z - z, d2 = dx * dx + dy * dy + dz * dz, reach = reachOf(lamp);
    if (d2 > reach * reach) return false;
    const d = Math.sqrt(d2), fade = 1 - d / reach, spot = lamp.dir ? clamp(-(dx * lamp.dir.x + dy * lamp.dir.y + dz * lamp.dir.z) / d * 1.5 - .22, .03, 1) : 1;
    ray[0] = dx / d; ray[1] = dy / d; ray[2] = dz / d; ray[3] = lamp.power * spot * fade * fade / (d2 + (lamp.reach ? 1.5 : 14));
    return true;
  }
  function* raising(lamps) {
    const K = window.CarKernel, body = new K.Assembly(), glow = [];
    for (const l of lamps) {
      yield;
      const c = Math.cos(l.heading), s = Math.sin(l.heading), inward = -l.side, at = (p) => [l.base.x + c * p[0] + s * p[2], l.base.y + p[1], l.base.z - s * p[0] + c * p[2]];
      const reach = inward * (l.warm ? 2.75 : 1.25), top = l.h;
      body.tube([[0, -.4, 0], [0, top * .5, 0], [0, top + .1, 0]].map(at), (t) => (l.warm ? .1 : .19) - t * (l.warm ? .05 : .09), 'gun', {n: 8});
      body.box([0, .25, 0], [.62, .5, .62], 'satin#7c8088', {at, bevel: .03});
      if (l.warm) {
        body.tube([[0, top - .7, 0], [reach * .4, top - .05, 0], [reach, top + .06, 0]].map(at), .045, 'gun', {n: 6});
        body.box([reach, top + .02, 0], [.62, .12, .26], 'gun', {at, bevel: .03});
        glow.push([[reach - .24, top - .05, -.1], [reach + .24, top - .05, -.1], [reach + .24, top - .05, .1], [reach - .24, top - .05, .1]].map(at), l);
      } else {
        body.box([reach * .7, top - .02, 0], [.12, .12, 3.3], 'gun', {at}); body.box([reach * .7, top - .72, 0], [.1, .1, 3.3], 'gun', {at});
        for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) {
          const z = (k - 1.5) * .84, y = top - .02 - row * .7, tilt = inward * .62, ca = Math.cos(tilt), sa = Math.sin(tilt);
          const face = (px, py, pz) => at([reach * .7 + inward * .14 + px * ca - py * sa, y + px * sa + py * ca, z + pz]);
          body.solid([[-.07, -.29, -.37], [.07, -.29, -.37], [.07, .29, -.37], [-.07, .29, -.37], [-.07, -.29, .37], [.07, -.29, .37], [.07, .29, .37], [-.07, .29, .37]].map((p) => face(...p)),
            [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]], 'gun', {crease: 10});
          const f = inward * .074;
          glow.push([[f, -.25, -.33], [f, .25, -.33], [f, .25, .33], [f, -.25, .33]].map((p) => face(...p)), l);
        }
        for (let y = 1.2; y < top - 1.4; y += .5) body.box([.24, y, 0], [.02, .02, .3], 'satin', {at, bevel: 0});
      }
    }
    const pos = [], col = [];
    for (let i = 0; i < glow.length; i += 2) {
      const [a, b, c, d] = glow[i], l = glow[i + 1], k = l.warm ? 9 : 15;
      for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(l.col.x * k, l.col.y * k, l.col.z * k); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const lit = new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false, fog: false}));
    lit.name = '泛光灯'; lit.userData.noGlow = true;
    const b = body.batches.get('trim'), poles = new T.BufferGeometry();
    poles.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); poles.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); poles.setIndex(b.i);
    const mast = new T.Mesh(poles, new T.MeshStandardMaterial({color: 0x4a4f55, roughness: .45, metalness: .6}));
    mast.name = '灯柱';
    return [mast, lit];
  }

  /* ---------- light baked into the scenery ---------- */

  // R broad stains, G fine grain, B rain runs down a wall, A blotches. Tiles in both directions.
  let grit;
  function gritMap() {
    if (grit) return grit;
    const n = 256, data = new Uint8Array(n * n * 4);
    let s = 23; const roll = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const table = Array.from({length: 4096}, roll), cell = (x, y, w, h, salt) => table[(((x % w + w) % w) * 131 + ((y % h + h) % h) * 977 + salt * 613) & 4095];
    const ease = (t) => t * t * (3 - 2 * t);
    const noise = (x, y, w, h, salt) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return (cell(i, j, w, h, salt) * (1 - u) + cell(i + 1, j, w, h, salt) * u) * (1 - v) + (cell(i, j + 1, w, h, salt) * (1 - u) + cell(i + 1, j + 1, w, h, salt) * u) * v; };
    const fbm = (i, j, w, h, octaves, salt) => { let sum = 0, a = .5, total = 0; for (let k = 0; k < octaves; k++) { sum += a * noise(i / n * w, j / n * h, w, h, salt + k); total += a; w *= 2; h *= 2; a *= .55; } return sum / total; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 4;
      data[o] = 255 * clamp((fbm(i, j, 4, 4, 6, 1) - .5) * 1.7 + .5, 0, 1);
      data[o + 1] = 255 * clamp((fbm(i, j, 48, 48, 3, 9) - .5) * 1.5 + .5, 0, 1);
      data[o + 2] = 255 * clamp((fbm(i, j, 32, 2, 3, 17) - .46) * 2.6, 0, 1);
      data[o + 3] = 255 * clamp((Math.abs(fbm(i, j, 6, 6, 5, 27) - .5)) * 7, 0, 1);
    }
    grit = new T.DataTexture(data, n, n, T.RGBAFormat); grit.wrapS = grit.wrapT = T.RepeatWrapping; grit.generateMipmaps = true; grit.minFilter = T.LinearMipmapLinearFilter; grit.magFilter = T.LinearFilter; grit.anisotropy = 4; grit.needsUpdate = true;
    return grit;
  }
  // Light from the cars on whatever stands beside the road.
  const TRAFFIC = `vec3 traffic(vec3 wp,vec3 n){
      vec3 e=vec3(0.);
      for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;
        vec3 l=tailPos[i].xyz-wp;float d2=dot(l,l);if(d2<220.)e+=vec3(1.,.035,.02)*tailPos[i].w*(.25+max(dot(n,l),0.)/sqrt(d2))*.9*(1.-d2/220.)/(d2+1.2);
        vec3 r=wp-beamPos[i].xyz;float run=dot(r,beamDir[i]);if(run<.5||run>90.)continue;float off=length(r-beamDir[i]*run);if(off>(.8+run*.30)*2.4)continue;
        e+=vec3(1.,.95,.86)*beamPos[i].w*smoothstep(.5,5.,run)*exp(-sq(off/(.8+run*.30)))/(1.+run*run*.010)*(.18+max(dot(n,-normalize(r)),0.))*.55;
      }
      return e;
    }`;
  /* Every surface that stands in the storm: colour drains out of it, water runs down it and lamps glint on it.
     userData.weather = {sat, dark, grime, run, wet, glow, leaf} tunes one material. */
  const baked = new WeakSet();
  function glowing(material, instanced) {
    if (baked.has(material)) return;
    baked.add(material);
    const before = material.onBeforeCompile, key = material.customProgramCacheKey?.bind(material);
    const o = {sat: .74, dark: .86, grime: .7, run: .55, wet: .45, glow: 1, leaf: 0, ...material.userData.weather};
    material.onBeforeCompile = (shader, r) => {
      before?.call(material, shader, r);
      for (const name of ['night', 'clock', 'zero', 'most', 'lampPos', 'lampCol', 'tailPos', 'beamPos', 'beamDir', 'skyMap']) shader.uniforms[name] = air[name];
      shader.uniforms.toneOf = {value: new T.Vector3(o.sat, o.dark, o.grime)}; shader.uniforms.rainOn = {value: new T.Vector3(o.run, o.wet, o.glow)};
      shader.uniforms.stormGrit = {value: gritMap()};
      shader.vertexShader = `attribute vec3 glow;${instanced ? 'attribute vec3 beam;varying vec3 vBeam;' : ''}varying vec3 vGlow,vPlace,vFace;\n` + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow=glow;${instanced ? 'vBeam=beam;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 place=vec4(transformed,1.);vec3 face=normal;
          #ifdef USE_INSTANCING
            place=instanceMatrix*place;face=mat3(instanceMatrix)*face;
          #endif
          vPlace=(modelMatrix*place).xyz;vFace=mat3(modelMatrix)*face;`);
      shader.fragmentShader = `${LIGHT}${TRAFFIC}${SKY_UV}varying vec3 vGlow,vPlace,vFace;${instanced ? 'varying vec3 vBeam;' : ''}uniform sampler2D stormGrit,skyMap;uniform vec3 toneOf,rainOn;\n` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 wn=normalize(vFace)${o.leaf ? '' : '*(gl_FrontFacing?1.:-1.)'},eye=cameraPosition-vPlace;float dist=length(eye);eye/=dist;
          float flat0=step(.72,abs(wn.y)),up=max(wn.y,0.);vec2 side=normalize(vec2(wn.z,-wn.x)+1e-4);
          vec2 q=mix(vec2(dot(vPlace.xz,side),vPlace.y),vPlace.xz,flat0);
          vec3 stain=texture2D(stormGrit,q*.093).rga,small=texture2D(stormGrit,q*.61).rga;
          float runs=texture2D(stormGrit,vec2(q.x*.37,q.y*.055)).b*(1.-flat0);
          vec3 c=diffuseColor.rgb;c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,toneOf.x)*toneOf.y;
          c*=1.+toneOf.z*((stain.r-.5)*1.05+(small.r-.5)*.42+(small.g-.5)*.20*(1.-smoothstep(12.,45.,dist)));
          c*=1.-toneOf.z*.28*(1.-smoothstep(.0,.35,stain.b));
          c*=1.-rainOn.x*.62*smoothstep(.30,.95,runs);
          float damp=rainOn.y*mix(.45+.55*runs,1.,flat0)*(.55+.45*stain.r);
          c*=mix(1.,.62,damp);
          diffuseColor.rgb=c;
          #ifdef STANDARD
            roughnessFactor=mix(roughnessFactor,.22,damp*.85);
          #endif
          vec3 fall=vGlow*rainOn.z;
          ${instanced ? `float facing=dot(wn,normalize(vBeam+vec3(0.,1e-4,0.)));fall*=${o.leaf ? '.22+1.05*max(facing*.8+.2,0.)+.30*pow(max(dot(-eye,normalize(vBeam+vec3(0.,1e-4,0.))),0.),3.)' : '.25+1.15*max(facing,0.)'};` : ''}
          vec3 glint=vec3(0.);
          ${o.wet > 0 ? `
            vec3 wet=normalize(wn+vec3(small.r-.5,(small.g-.5)*.4,stain.r-.5)*.16);
            float nv=max(dot(wet,eye),.04);
            for(int i=zero;i<${LAMPS};i++){
              vec3 l=lampPos[i].xyz-vPlace;float d2=dot(l,l),k=lampPos[i].w/(d2+70.)-.14;if(k<=0.)continue;l/=sqrt(d2);
              float nh=max(dot(wet,normalize(l+eye)),0.);
              glint+=lampCol[i]*k*max(dot(wet,l),0.)*(pow(nh,120.)*1.6+pow(nh,22.)*.10);
            }
            vec3 ray=reflect(-eye,wet);ray.y=abs(ray.y);
            glint=glint*damp+textureLod(skyMap,skyUV(ray),4.).rgb*(.03+.97*pow(1.-nv,5.))*damp;` : ''}
          totalEmissiveRadiance+=c*(fall+traffic(vPlace,wn))+glint;
        }`);
    };
    // The numbers travel as uniforms, so materials that differ only in weather share one program.
    material.customProgramCacheKey = () => (key ? key() : '') + (instanced ? 'glow-i' : 'glow') + (o.leaf ? 1 : 0) + (o.wet > 0 ? 1 : 0);
    material.needsUpdate = true;
  }
  // Lamps are floods aimed at the road; lanterns are small bulbs that only reach what is beside them.
  function bake(...all) { for (const _ of baking(...all)); }
  // The same work one mesh at a time, for a page that has other things to do.
  function* baking(root, lamps, lanterns = []) {
    const v = new T.Vector3(), n = new T.Vector3(), m = new T.Matrix4(), normalMatrix = new T.Matrix3(), all = [...lamps, ...lanterns];
    root.updateMatrixWorld(true);
    const list = []; root.traverse((o) => list.push(o)); let spent = 0;
    for (const o of list) {
      const wet = o.isMesh && o.material.defines?.KIND !== undefined;
      if (!o.isMesh || o.userData.noGlow || !(wet || o.material.isMeshStandardMaterial || o.material.isMeshLambertMaterial)) continue;
      const g = o.geometry, p = g.attributes.position;
      if (o.isInstancedMesh) {
        const glow = new Float32Array(o.count * 3), beam = new Float32Array(o.count * 3), tall = o.userData.tall || 1.2;
        for (let i = 0; i < o.count; i++) {
          if ((spent += all.length) > 3e4) { spent = 0; yield; }
          o.getMatrixAt(i, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); v.y += tall;
          for (const l of all) {
            if (!flux(l, v.x, v.y, v.z)) continue;
            const e = ray[3] * .42; glow[i * 3] += e * l.col.x; glow[i * 3 + 1] += e * l.col.y; glow[i * 3 + 2] += e * l.col.z;
            for (let k = 0; k < 3; k++) beam[i * 3 + k] += ray[k] * e;
          }
        }
        if (g.attributes.glow) o.geometry = g.clone();
        o.geometry.setAttribute('glow', new T.InstancedBufferAttribute(glow, 3)); o.geometry.setAttribute('beam', new T.InstancedBufferAttribute(beam, 3)); glowing(o.material, true);
        continue;
      }
      const nor = g.attributes.normal, glow = new Float32Array(p.count * 3);
      normalMatrix.getNormalMatrix(o.matrixWorld);
      g.computeBoundingSphere();
      const centre = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), near = all.filter((l) => centre.distanceTo(l.at) < g.boundingSphere.radius + reachOf(l)), both = o.material.side === T.DoubleSide;
      for (let i = 0; i < p.count; i++) {
        if ((spent += 4 + near.length) > 3e4) { spent = 0; yield; }
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize();
        for (const l of near) {
          if (!flux(l, v.x, v.y, v.z)) continue;
          const dot = n.x * ray[0] + n.y * ray[1] + n.z * ray[2], e = ray[3] * (both ? Math.abs(dot) * (dot < 0 ? .35 : 1) : Math.max(0, dot)) * .32;
          glow[i * 3] += e * l.col.x; glow[i * 3 + 1] += e * l.col.y; glow[i * 3 + 2] += e * l.col.z;
        }
      }
      g.setAttribute('glow', new T.BufferAttribute(glow, 3));
      if (!wet) glowing(o.material, false);
    }
  }

  /* ---------- wet surfaces ---------- */

  /* KIND 0 is tarmac (vertex colour red holds the offset from the racing line), 1 kerbs and paint, 2 the gravelly verge.
     Alpha below .5 tells the lens how much standing water a pixel holds. */
  function wetMaterial(maps, kind, offset) {
    return new T.ShaderMaterial({
      side: T.DoubleSide, polygonOffset: !!offset, polygonOffsetFactor: -1, polygonOffsetUnits: -1, defines: {KIND: kind},
      uniforms: {...air, map: {value: maps.map}, relief: {value: maps.normal}},
      vertexShader: `attribute vec3 color,glow;varying vec3 wp,tint,vGlow;varying vec2 at;varying float deep;
        void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;tint=color;vGlow=glow;at=uv;vec4 q=viewMatrix*w;deep=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: `${LIGHT}${NOISE}${SKY_UV}
        uniform sampler2D map,relief,skyMap;uniform vec3 fogTint;uniform float fogRate,mirror;uniform vec4 carPos[${CARS}];uniform vec3 seatGlow[${CARS}];
        varying vec3 wp,tint,vGlow;varying vec2 at;varying float deep;
        // Expanding rings where drops land, only drawn while a pixel can still tell crest from trough: beyond that they are just specks.
        vec2 rings(vec2 p,float t,float foot){
          vec2 g=vec2(0.);
          for(int k=0;k<2;k++){
            float told=1.-smoothstep(.22,.55,foot*(k==0?21.5:35.6));if(told<=0.)continue;
            vec2 q=p*(k==0?2.6:4.3)+float(k)*17.3,c=floor(q);float ph=h21(c+float(k)),beat=t*(1.25+.5*ph)+ph*9.,life=fract(beat);
            vec2 o=vec2(h21(c+floor(beat)),h21(c+31.7))*.5+.25,d=fract(q)-o;float l=length(d);
            g+=d/max(l,.001)*sin((l-life*.42)*52.)*exp(-sq((l-life*.42)*17.))*(1.-life)*told;
          }
          return g;
        }
        void main(){
          vec3 eye=cameraPosition-wp;float dist=length(eye);eye/=dist;
          float near=1.-smoothstep(9.,34.,dist),foot=length(fwidth(wp.xz))*.7;
          vec3 a=texture2D(map,at).rgb,b=texture2D(map,at*.37+vec2(.31,.17)).rgb;
          vec3 grain=texture2D(relief,at).rgb*2.-1.;
          float speck=dot(mix(a,b,.45),vec3(.333));
          float broad=fbm(wp.xz*.11),fine=fbm(wp.xz*.55+7.);
          vec3 base;float water;
          #if KIND==0
            float lane=abs(at.x*3.8),rut=exp(-sq((abs(tint.r)-.88)/.34));
            float patches=broad*.72+fine*.34+smoothstep(4.6,7.1,lane)*.15-rut*.07;
            water=.18+.82*smoothstep(.50,.70,patches);
            float seam=smoothstep(.03,.0,abs(fract(at.y*3.8/42.)-.5)*42.)*(1.-smoothstep(20.,60.,dist));
            float repair=step(.86,h21(floor(vec2(at.x*1.05+.5,at.y*3.8/11.))))*.16;
            base=vec3(.052,.054,.059)*(.30+1.55*speck)*(1.-.34*rut)*(1.-repair)*(1.-.5*seam);
          #elif KIND==1
            water=.34+.4*smoothstep(.45,.75,fine);base=tint*tint*(.26+.30*speck);
          #else
            water=.7*smoothstep(.46,.72,broad*.6+fine*.45);base=tint*(.07+.26*speck);
          #endif
          base*=mix(1.,.55,water);
          vec2 slope=grain.xy*mix(.15,.010,water)*near;
          if(near>.01)slope+=rings(wp.xz,clock,foot)*.15*near*(.3+.7*water);
          slope+=(vec2(vnoise(wp.xz*3.1+clock*.9),vnoise(wp.zx*3.3-clock*.8))-.5)*.022*(1.-smoothstep(20.,90.,dist));
          vec3 n=normalize(vec3(slope.x,1.,slope.y));
          float rough=mix(.36,.11,water),a2=rough*rough;a2*=a2;
          float nv=max(dot(n,eye),.02);
          vec3 light=vec3(.050,.066,.098)*night+vGlow,shine=vec3(0.);
          for(int i=zero;i<${LAMPS};i++){
            vec3 l=lampPos[i].xyz-wp;float d2=dot(l,l),w=lampPos[i].w;if(w<=0.)continue;
            l/=sqrt(d2);vec3 h=normalize(l+eye);float nh=max(dot(n,h),0.),nl=max(dot(n,l),0.),q=nh*nh*(a2-1.)+1.;
            shine+=lampCol[i]*w/(d2+60.)*nl*min(a2/(3.1416*q*q),160.)*(.04+.96*pow(1.-max(dot(l,h),0.),5.))/max(4.*nv*max(nl,.05),.08)*2.;
          }
          for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;
            vec3 l=tailPos[i].xyz-wp;float d2=dot(l,l);if(d2<90.)light+=vec3(1.,.035,.02)*tailPos[i].w*1.6*max(l.y,0.)/sqrt(d2)/(d2*1.2+.6);
            vec3 r=wp-beamPos[i].xyz;float run=dot(r,beamDir[i]);if(run<.4||run>110.)continue;float off=length(r-beamDir[i]*run);if(off>(.5+run*.24)*2.4)continue;
            light+=vec3(1.,.95,.86)*beamPos[i].w*smoothstep(.4,4.,run)*exp(-sq(off/(.5+run*.24)))/(1.+run*run*.012)*mix(.40,.10,water);
          }
          float shade=1.;vec3 halo=vec3(0.);
          for(int i=zero;i<${CARS};i++){
            vec2 q=wp.xz-carPos[i].xy,dir=carPos[i].zw,k=vec2(dot(q,vec2(dir.y,-dir.x)),dot(q,dir));
            float there=step(.5,dot(dir,dir)),under=length(max(abs(k)-vec2(.56,1.80),0.)),tread=length(max(abs(abs(k)-vec2(.78,1.46))-vec2(.12,.10),0.));
            shade*=(1.-.90*exp(-under*under*5.)*there)*(1.-.82*exp(-tread*tread*42.)*there);
            // A driver's own car stands in a pool of its seat colour.
            if(seatGlow[i].x+seatGlow[i].y>0.){float rim=length(max(abs(k)-vec2(.66,1.9),0.));halo+=seatGlow[i]*exp(-rim*1.5)*.5;}
          }
          vec3 c=(base*light+halo*(.10+.34*speck)*mix(.8,1.25,water))*shade;
          float f=.02+.98*pow(1.-nv,5.);
          vec3 ray=reflect(-eye,n);ray.y=abs(ray.y);
          vec3 sky=textureLod(skyMap,skyUV(ray),mix(4.5,1.5,water)).rgb;
          c+=shine/(1.+max(shine.r,max(shine.g,shine.b))*.55)*mix(.16,.55,water)*mix(.3,1.,shade);
          c+=sky*f*mix(.55,1.,water)*(1.-mirror)*shade;
          float fog=1.-exp(-sq(deep*fogRate));
          c=mix(c,fogTint,fog);
          gl_FragColor=vec4(c,mix(.46,.04,water));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
  }

  // Cars take the nearest lamps, the headlights behind them and the brake lights ahead as real light sources.
  const LAMPLIT = `uniform vec4 lampEye[${LAMPS}];uniform vec3 lampCol[${LAMPS}];uniform vec4 tailEye[${CARS}];uniform vec4 beamEye[${CARS}];uniform vec3 beamRun[${CARS}];
    uniform float clock,night,most,tagged;uniform int zero;
    float sq(float x){return x*x;}\n`;
  const LIVE = `#include <lights_fragment_begin>
    if(night>0.){
      for(int i=zero;i<${LAMPS};i++){
        vec3 l=lampEye[i].xyz-geometryPosition;float d2=dot(l,l),e=lampEye[i].w/(d2+14.)-.26;if(e<=0.)continue;
        directLight.direction=l/sqrt(d2);directLight.color=lampCol[i]*e;directLight.visible=true;
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      }
      for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;
        vec3 r=geometryPosition-beamEye[i].xyz;float run=dot(r,beamRun[i]),off=length(r-beamRun[i]*run);
        float e=run>.6?beamEye[i].w*smoothstep(.6,3.,run)*exp(-sq(off/(.5+run*.24)))/(1.+run*run*.016)*2.2-.01:0.;
        if(e>0.){e/=1.+e*.55;directLight.direction=normalize(-r);directLight.color=vec3(1.,.95,.86)*e;
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
        vec3 t=tailEye[i].xyz-geometryPosition;float d2=dot(t,t);
        e=tailEye[i].w*smoothstep(.02,.4,d2)/(d2*1.4+.35)*.7-.006;
        if(e>0.){directLight.direction=t/sqrt(d2);directLight.color=vec3(1.,.04,.025)*e;
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
      }
    }`;
  const KEEP = {blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor};
  const relit = new WeakSet();
  function relight(material) {
    if (relit.has(material)) return material;
    relit.add(material);
    if (material.transparent) Object.assign(material, KEEP);
    const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material), solid = !material.transparent;
    material.onBeforeCompile = (shader, r) => {
      before.call(material, shader, r);
      for (const name of ['lampEye', 'lampCol', 'tailEye', 'beamEye', 'beamRun', 'clock', 'night', 'zero', 'most', 'tagged']) shader.uniforms[name] = air[name];
      let f = shader.fragmentShader;
      if (material.isMeshStandardMaterial) f = f.replace('#include <lights_fragment_begin>', LIVE);
      // Alpha .75 marks bodywork: it moves with the lens, so camera blur leaves it alone.
      if (solid) f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=mix(1.,.75,tagged);');
      shader.fragmentShader = LAMPLIT + f;
    };
    material.customProgramCacheKey = () => key() + '|night' + (solid ? 1 : 0);
    material.needsUpdate = true;
    return material;
  }

  /* ---------- rain ---------- */

  function rain() {
    const count = 1500, seeds = new Float32Array(count * 4), g = new T.InstancedBufferGeometry();
    let s = 91; const roll = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < seeds.length; i++) seeds[i] = roll();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4)); g.instanceCount = count;
    const uniforms = {...air, ...gate, drift: {value: new T.Vector3()}, travel: {value: new T.Vector3()}, strength: {value: 1}};
    const mesh = new T.Mesh(g, new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms,
      vertexShader: `${LIGHT}attribute vec4 seed;uniform vec3 drift,travel;varying vec3 lit;varying vec2 at;varying float deep;
        void main(){
          vec3 box=vec3(26.,13.,26.);vec3 fall=vec3(-1.6,-11.5,.9)*(.85+.3*seed.w);
          vec3 p=mod(seed.xyz*box+fall*clock-cameraPosition,box)-box*.5;p.y+=2.;
          vec3 w=cameraPosition+p;
          // Streak follows the drop's motion relative to the lens during one shutter.
          vec3 v=(fall-travel)*.017;
          vec3 side=normalize(cross(v,p));float d=length(p);
          w+=side*position.x*(.0022+.00075*d)+v*(position.y-.5)*(1.+.2*seed.w);
          vec3 e=vec3(.09,.115,.16)*night;
          for(int i=zero;i<${LAMPS};i++){vec3 l=lampPos[i].xyz-w;float d2=dot(l,l);float back=max(dot(normalize(w-cameraPosition),l/sqrt(d2)),0.);e+=lampCol[i]*lampPos[i].w/(d2+30.)*(.14+1.5*pow(back,5.));}
          for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;vec3 r=w-beamPos[i].xyz;float run=dot(r,beamDir[i]),off=length(r-beamDir[i]*run);e+=vec3(1.,.95,.86)*beamPos[i].w*smoothstep(.2,2.,run)*exp(-sq(off/(.35+run*.2)))/(1.+run*run*.02)*.35;vec3 q=tailPos[i].xyz-w;e+=vec3(1.,.05,.03)*tailPos[i].w*.35/(dot(q,q)+.4);}
          float fade=smoothstep(.6,2.4,d)*(1.-smoothstep(9.,13.,d));lit=min(e,vec3(3.))*fade;at=position.xy;
          vec4 v0=viewMatrix*vec4(w,1.);deep=-v0.z;gl_Position=projectionMatrix*v0;
        }`,
      fragmentShader: `${GATE}uniform float strength;varying vec3 lit;varying vec2 at;varying float deep;
        void main(){if(hidden(deep))discard;float a=(1.-at.x*at.x)*smoothstep(0.,.35,at.y)*(1.-smoothstep(.6,1.,at.y))*.34*strength;gl_FragColor=vec4(lit*a,a*.25);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`}));
    mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = '雨丝';
    return mesh;
  }

  /* ---------- spray ---------- */

  let puff;
  function puffMap() { for (const _ of puffing()); return puff; }
  function* puffing() {
    if (puff) return;
    const n = 256, data = new Uint8Array(n * n * 4), size = 64, grid = [];
    let s = 7; const roll = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < size * size; i++) grid.push(roll());
    const at = (x, y) => grid[((y % size + size) % size) * size + (x % size + size) % size];
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
    const fbm = (x, y) => { let sum = 0, a = .5; for (let k = 0; k < 5; k++) { sum += a * noise(x, y); x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; a *= .5; } return sum; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (!i && j % 24 === 23) yield;
      const x = i / n * 2 - 1, y = j / n * 2 - 1, r = Math.hypot(x, y), warp = fbm(i / 40 + 9, j / 40) - .47;
      const body = clamp(1 - r - warp * .75, 0, 1), o = (j * n + i) * 4, d = fbm(i / 26, j / 26 + 40);
      const a = Math.pow(clamp(body * 1.7, 0, 1), 1.35) * clamp(.3 + 1.35 * (d - .22), 0, 1) * clamp((1 - r) * 6, 0, 1);
      const strand = clamp((fbm(i / 7 + warp * 5, j / 46 + 11) - .34) * 2.9, 0, 1), across = clamp(1 - (x * (1.05 + .35 * y)) ** 2 * 1.25, 0, 1), along = clamp((1 - y) * 1.6, 0, 1) * clamp((1 + y) * 3.2, 0, 1);
      data[o] = 255 * clamp(.42 + d * .95, 0, 1); data[o + 1] = 255 * strand; data[o + 2] = 255 * clamp(strand * strand * across * across * along, 0, 1); data[o + 3] = 255 * a;
    }
    // Beads of water, drawn out along the flow.
    for (let k = 0; k < 520; k++) {
      const cx = 14 + roll() * 228, cy = 14 + roll() * 228, wide = .5 + roll() * .8, tall = wide * (1.5 + roll() * 2.4), bright = 120 + roll() * 135, edge = Math.max(0, 1 - Math.hypot(cx - 128, cy - 128) / 126);
      for (let j = Math.floor(cy - tall * 2); j <= cy + tall * 2; j++) for (let i = Math.floor(cx - wide * 2 - 1); i <= cx + wide * 2 + 1; i++) {
        const f = Math.exp(-(((i - cx) / wide) ** 2) - ((j - cy) / tall) ** 2) * bright * Math.min(1, edge * 2.2), o = (((j + n) % n) * n + (i + n) % n) * 4;
        data[o + 2] = Math.min(255, data[o + 2] + f); data[o + 1] = Math.min(255, data[o + 1] + f * .8);
      }
    }
    puff = new T.DataTexture(data, n, n, T.RGBAFormat); puff.wrapS = puff.wrapT = T.RepeatWrapping; puff.generateMipmaps = true; puff.minFilter = T.LinearMipmapLinearFilter; puff.magFilter = T.LinearFilter; puff.needsUpdate = true;
  }
  /* Three ring buffers, so that short-lived drops never push out mist that is still hanging.
     Kinds: 0 mist, 1 droplet, 2 spark, 3 smoke or grit, 4 sheet of white water. */
  function pool(limit) {
    const g = new T.InstancedBufferGeometry(), values = {};
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, n] of [['born', 4], ['push', 4], ['look', 4]]) { const a = new T.InstancedBufferAttribute(new Float32Array(limit * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, values[name] = a); }
    for (let i = 0; i < limit; i++) values.born.array[i * 4 + 3] = -100;
    g.instanceCount = limit;
    let head = 0, dirty = 0, whole = true;
    return {g,
      emit(time, x, y, z, vx, vy, vz, life, kind, size, car) {
        const at = head * 4, {born, push, look} = values;
        born.array[at] = x; born.array[at + 1] = y; born.array[at + 2] = z; born.array[at + 3] = time;
        push.array[at] = vx; push.array[at + 1] = vy; push.array[at + 2] = vz; push.array[at + 3] = life;
        look.array[at] = kind; look.array[at + 1] = size; look.array[at + 2] = Math.random(); look.array[at + 3] = car / 8;
        head = (head + 1) % limit; dirty++;
      },
      // Only what was written since the last picture goes to the graphics card.
      flush() {
        if (!dirty && !whole) return;
        const from = (head - dirty % limit + limit) % limit, all = whole || dirty >= limit;
        for (const a of Object.values(values)) {
          if (all || a.updateRanges.length > 12) a.clearUpdateRanges();
          else { if (from < head) a.addUpdateRange(from * 4, dirty * 4); else { a.addUpdateRange(from * 4, (limit - from) * 4); if (head) a.addUpdateRange(0, head * 4); } }
          a.needsUpdate = true;
        }
        dirty = 0; whole = false;
      },
      reset() { for (let i = 0; i < limit; i++) values.born.array[i * 4 + 3] = -100; whole = true; }
    };
  }
  function spray(hanging, flying, burning) {
    const pools = [pool(hanging), pool(flying), pool(burning)];
    const uniforms = {...air, ...gate, puff: {value: puffMap()}, depth: {value: null}, soft: {value: 0}, screen: {value: new T.Vector2(1, 1)}, range: {value: new T.Vector2(.18, 1600)}, thin: {value: 1}, travel: {value: new T.Vector3()}};
    // Sparks already carry their own streak: they are tagged like bodywork, which the shutter leaves alone.
    const layer = (crisp) => new T.Mesh(pools[crisp].g, new T.ShaderMaterial({transparent: true, depthWrite: false, side: T.DoubleSide, defines: {CRISP: crisp}, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: crisp > 1 ? T.OneFactor : T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: crisp > 1 ? T.ConstantAlphaFactor : crisp ? T.ZeroFactor : T.OneFactor, blendDstAlpha: crisp === 1 ? T.OneFactor : T.OneMinusSrcAlphaFactor, blendAlpha: .75, uniforms,
      vertexShader: `${LIGHT}attribute vec4 born,push,look;uniform vec4 carPos[${CARS}];uniform vec3 seatGlow[${CARS}];uniform float own,thin;uniform vec3 travel;varying vec4 lit;varying vec2 at;varying float haze;varying float deep,kind,seed;
        void main(){
          float t=clock-born.w,life=push.w,u=t/life;kind=floor(look.x+.5);seed=look.z;at=position.xy;haze=0.;
          gl_Position=vec4(2.,2.,2.,1.);lit=vec4(0.);deep=0.;
          if(u<0.||u>1.)return;
          if((kind>1.5&&kind<2.5?2:kind>.5&&kind<1.5?1:0)!=CRISP)return;
          float mist=step(kind,.5),sheet=step(3.5,kind),drag=kind<.5?2.3:kind<1.5?1.5:kind<2.5?.9:kind<3.5?2.6:1.9;
          vec3 p=born.xyz+push.xyz*(1.-exp(-drag*t))/drag;
          float drop=kind<.5?-.10:kind<1.5?5.6:kind<2.5?6.5:kind<3.5?-.25:7.2;p.y-=drop*t*t*(kind<.5?1.:.5)*1.;
          p+=vec3(-1.1,.0,.6)*mist*(t-(1.-exp(-2.*t))*.5);
          vec3 swirl=vec3(sin(seed*31.+t*2.1),cos(seed*17.+t*1.7)*.6,sin(seed*47.-t*1.9));p+=swirl*mist*t*.32;
          p.y=max(p.y,born.y-.12);
          // Strands belong to the water leaving the tyre; what climbs or lingers is plain vapour.
          haze=mist*max(smoothstep(.35,1.7,p.y-born.y),smoothstep(.10,.36,u));
          float size=look.y*(kind<.5?.50+2.0*(1.-exp(-1.5*t)):kind<2.5?1.:kind<3.5?.6+2.6*u:.55+1.5*u);
          vec3 view=p-cameraPosition;float d=length(view);view/=d;
          vec3 right=normalize(cross(view,vec3(0.,1.,0.))),up=cross(right,view);
          vec2 q=position.xy;float thinned=1.;
          if(kind<.5||sheet>.5){
            // Mist rises off the tyres in strands; sheets fan out along their own throw.
            vec3 flow=sheet>.5?push.xyz*exp(-drag*t)+vec3(0.,-drop*t,0.)-travel*.35:vec3(push.x,0.,push.z)*.22+vec3(0.,3.4,0.);
            vec2 lean=vec2(dot(flow,right),dot(flow,up));float l=length(lean),reach=clamp(l/max(length(flow),.01),0.,1.);lean=l>.001?lean/l:vec2(0.,1.);
            float tip=(seed-.5)*(sheet>.5?.25:1.5);lean=mat2(cos(tip),-sin(tip),sin(tip),cos(tip))*lean;
            vec3 ax=right*lean.x+up*lean.y,ay=right*lean.y-up*lean.x;float flip=fract(seed*37.)>.5?1.:-1.;
            p+=ax*q.y*size*mix(1.,sheet>.5?1.9:1.16,reach)+ay*q.x*flip*size*(sheet>.5?.62:.92);
          }else if(kind>2.5){float a=seed*6.283+t*(seed-.5)*.9;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;p+=(right*q.x+up*q.y)*size;}
          else{
            vec3 v=push.xyz*exp(-drag*t);v.y-=drop*t;v-=travel*.86;vec3 axis=v*(kind<1.5?.0065:.013);float l=length(axis);axis=l<size?normalize(v)*size:axis;
            vec3 side=normalize(cross(axis,view));float wide=size*(kind<1.5?.42:.34),least=kind<1.5?wide:max(wide,d*.0019);thinned=sqrt(wide/least);p+=side*q.x*least+axis*q.y;
          }
          vec3 e=(sheet>.5?vec3(.16,.175,.20):vec3(.052,.060,.074))*night;
          for(int i=zero;i<${LAMPS};i++){vec3 l=lampPos[i].xyz-p;float d2=dot(l,l),c=dot(view,l/sqrt(d2));e+=lampCol[i]*lampPos[i].w/(d2+60.)*(.040+(kind<.5?.15:.27)*pow(max(c,0.),4.)+.03*max(-c,0.));}
          for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;
            vec3 r=p-beamPos[i].xyz;float run=dot(r,beamDir[i]),off=length(r-beamDir[i]*run);
            e+=vec3(1.,.96,.88)*beamPos[i].w*smoothstep(-.2,2.2,run)*exp(-sq(off/(.55+run*.26)))/(1.+run*run*.018)*.045;
            vec3 k=tailPos[i].xyz-p;e+=vec3(1.,.055,.03)*tailPos[i].w*.46/(dot(k,k)*.62+.42);
          }
          float fade=kind<.5?smoothstep(0.,.06,u)*pow(1.-u,1.7):kind<1.5?1.-smoothstep(.55,1.,u):kind<2.5?1.-u*u:kind<3.5?(1.-u)*smoothstep(0.,.08,u):smoothstep(0.,.12,u)*pow(1.-u,1.2);
          float mine=1.-step(.5,abs(own-look.w*8.));
          fade*=smoothstep(kind>.5&&kind<2.5?1.4:.9,kind<.5?mix(4.6,3.4,mine):kind<1.5?6.:kind<2.5?3.6:1.6,d);
          float a=(kind<.5?.060*(1.-.55*smoothstep(14.,48.,d)):kind<1.5?.42:kind<2.5?1.:kind<3.5?.42:.34)*fade*thin*thinned;
          if(mine>.5)a*=kind<.5?.72:sheet>.5?.8:1.;
          else if(kind<.5||sheet>.5){
            // Other cars' spray thins along the driver's own line of sight, so neither car nor corner is ever lost in it.
            vec2 c=carPos[int(own+.5)].xy-cameraPosition.xz,s=p.xz-cameraPosition.xz;float l=max(length(c),.1);
            a*=1.-.52*(1.-smoothstep(l+4.,l+26.,dot(s,c)/l))*(1.-smoothstep(1.7,5.2,abs(s.x*c.y-s.y*c.x)/l));
          }
          // Water that hangs between the lens and a car, on the line to its bodywork, opens up: every car can be read through the spray of the one ahead.
          if(kind<.5||sheet>.5){
            float veil=0.;vec2 s=p.xz-cameraPosition.xz;
            for(int i=zero;i<${CARS};i++){
              if(dot(carPos[i].zw,carPos[i].zw)<.5)continue;
              vec2 c=carPos[i].xy-cameraPosition.xz;float l=max(length(c),.1),run=dot(s,c)/l;if(run<.3)continue;
              float throwTo=l/run,off=abs(s.x*c.y-s.y*c.x)/l*throwTo,high=(p.y-cameraPosition.y)*throwTo;
              veil=max(veil,(1.-smoothstep(l-1.2,l+2.6,run))*(1.-smoothstep(1.1,3.,off))*smoothstep(-3.1,-1.9,high));
            }
            a*=1.-(sheet>.5?.62:.84)*veil;
          }
          if(kind<1.5||sheet>.5){float g=dot(e,vec3(.3,.5,.2));e=mix(e,vec3(g)*vec3(.97,1.,1.05),.62);
            int id=int(look.w*8.+.5);if(id<${CARS}&&seatGlow[id].x+seatGlow[id].y>0.){float far=max(length(p.xz-carPos[id].xy)-1.7,0.);e+=seatGlow[id]*.085/(1.+far*far*.8);}}
          lit=vec4(kind>1.5&&kind<2.5?vec3(9.,3.6,1.)*(1.-u*.8):e,a);
          vec4 w=viewMatrix*vec4(p,1.);deep=-w.z;gl_Position=projectionMatrix*w;
        }`,
      fragmentShader: `uniform sampler2D puff;uniform float soft;uniform vec2 screen,range;varying vec4 lit;varying vec2 at;varying float haze;varying float deep,kind,seed;
        #if CRISP==0
        uniform highp sampler2D depth;
        #else
        ${GATE}
        #endif
        void main(){
          #if CRISP>0
          if(hidden(deep))discard;
          #endif
          float a=lit.a;vec3 c=lit.rgb;
          if(kind<.5||kind>2.5){vec4 q=texture2D(puff,at*.5+.5);if(kind>3.5){a*=q.b;c*=1.25;}else{float fine=texture2D(puff,at*vec2(1.15,.75)+vec2(seed*7.3,seed*3.1)).g;fine=mix(fine,.42,haze);a*=q.a*(kind<.5?(.62+.62*fine)*(1.-.12*haze):1.);c*=.66+.42*q.r+(kind<.5?.34*fine:0.);if(kind>2.5)c*=vec3(.75,.72,.70);}}
          else{float r=dot(at*vec2(1.,.86),at*vec2(1.,.86));a*=pow(max(0.,1.-r),1.4);}
          // Without the lens each puff is toned on its own, and a stack of them would burn out to white.
          if(soft<.5){a*=CRISP==2?1.:.62;c*=CRISP==2?1.:.36;}
          if(a<.003)discard;
          #if CRISP==0
          if(soft>.5){float z=texture2D(depth,gl_FragCoord.xy/screen).r;float s=range.x*range.y/(range.y-z*(range.y-range.x));a*=clamp((s-deep)/.85,0.,1.);}
          #endif
          gl_FragColor=vec4(c*a,CRISP==2?min(1.,a*24.):a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    const mesh = layer(0), sharp = layer(1), embers = layer(2);
    sharp.add(embers);
    // Over the finished picture bodywork is marked with 0, in the scene itself with .75.
    embers.onBeforeRender = () => { embers.material.blendAlpha = gate.gateOn.value ? 0 : .75; };
    for (const [m, name] of [[mesh, '水雾'], [sharp, '水花'], [embers, '火星']]) { m.frustumCulled = false; m.renderOrder = 5; m.name = name; }
    return {mesh, sharp, uniforms,
      emit(...of) { pools[of[8] === 1 ? 1 : of[8] === 2 ? 2 : 0].emit(...of); },
      flush() { for (const p of pools) p.flush(); }, reset() { for (const p of pools) p.reset(); }};
  }

  return {air, gate, label, LIGHT, NOISE, SKY_UV, TRAFFIC, LAMPS, CARS, gritMap, lantern, sky, dome, environment, lampSpots, raising, puffing, bake, baking, aim, traffic, queue, look, flux, reachOf, wetMaterial, relight, KEEP, rain, spray, EMBER};
})();
