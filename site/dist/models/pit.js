/* Night pit box for the garage page: rows of light tubes over the car, a mirror-wet floor and the storm outside the door.
   The camera never leaves its spot; the car turns on it, so highlights travel along the bodywork. */
window.BayPit = (() => {
  'use strict';
  const T = THREE, K = window.CarKernel, P = window.CarParts, {lerp} = K;
  const WALL = 4.7, LANE = 11.6, DOOR = [-6.6, -1.15], HEAD = 2.72;
  const canvas = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const FACE = '"Avenir Next","Helvetica Neue","Segoe UI",Arial,sans-serif';

  // Timing screens: sector tables, a throttle trace and the harbour map.
  const screens = () => canvas(1536, 288, (g, w, h) => {
    g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h);
    let seed = 5; const roll = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let k = 0; k < 3; k++) {
      const x = k * 512 + 18; g.fillStyle = '#0a1118'; g.fillRect(x - 6, 12, 488, h - 24);
      g.font = '700 20px ' + FACE; g.fillStyle = '#7f95a3'; g.fillText(['LAP  2 / 3   SECTOR', 'THROTTLE / BRAKE', 'BAY RUN  HARBOUR'][k], x + 6, 40);
      if (k === 0) for (let i = 0; i < 7; i++) {
        const y = 72 + i * 29; g.fillStyle = ['#ff5a2c', '#e8eef2', '#f4c424', '#cf262a', '#39b7d8', '#e8eef2', '#8457ab'][i]; g.fillRect(x + 6, y - 15, 5, 19);
        g.fillStyle = '#d9e2e7'; g.font = '700 19px ' + FACE; g.fillText(['07', '28', '17', '63', '09', '24', '36'][i], x + 22, y);
        for (let s = 0; s < 3; s++) { g.fillStyle = roll() > .72 ? '#b267ff' : roll() > .4 ? '#4be08a' : '#f0cf4a'; g.fillText((9 + roll() * 3).toFixed(3), x + 90 + s * 120, y); }
      }
      if (k === 1) for (const [tint, y0, a] of [['#4be08a', 110, 34], ['#ff5a4a', 176, 26], ['#5bb8ff', 236, 22]]) {
        g.strokeStyle = tint; g.lineWidth = 3; g.beginPath(); let v = 0; for (let i = 0; i <= 230; i++) { v = v * .9 + (roll() - .5) * .75; g.lineTo(x + 6 + i * 2, y0 - Math.max(-1, Math.min(1, v + Math.sin(i * .09))) * a); } g.stroke();
      }
      if (k === 2) {
        g.lineJoin = 'round'; for (const [tint, width] of [['#1d3440', 18], ['#dce8ee', 6]]) { g.strokeStyle = tint; g.lineWidth = width; g.beginPath(); [[90, 60], [210, 52], [300, 90], [380, 78], [420, 130], [390, 190], [300, 178], [250, 214], [150, 220], [70, 170], [110, 120]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a, b + 12)); g.closePath(); g.stroke(); }
        for (const [a, b, tint] of [[300, 102, '#ff5a2c'], [250, 226, '#f4c424'], [110, 132, '#39b7d8']]) { g.fillStyle = tint; g.beginPath(); g.arc(x + a, b, 11, 0, 7); g.fill(); }
      }
    }
  });
  const banner = () => canvas(1024, 128, (g, w, h) => {
    g.fillStyle = '#04070b'; g.fillRect(0, 0, w, h); g.fillStyle = '#dff3ff'; g.font = 'italic 900 72px ' + FACE; g.textBaseline = 'middle'; g.fillText('BAY RUN', 30, h / 2 + 15);
    g.fillStyle = '#ff7a3c'; for (let k = 0; k < 5; k++) { const x = 425 + k * 52; g.globalAlpha = 1 - k * .17; g.beginPath(); g.moveTo(x, 50); g.lineTo(x + 21, 50); g.lineTo(x + 42, 76); g.lineTo(x + 21, 102); g.lineTo(x, 102); g.lineTo(x + 21, 76); g.fill(); } g.globalAlpha = 1;
  });

  function furnish() {
    const root = new T.Group(), out = new K.Assembly(.8), far = new K.Assembly(.7), wheels = new T.Group();
    const wall = (x0, x1, y0, y1, z = WALL) => {
      for (let y = y0; y < y1 - .02; y += .22) out.box([(x0 + x1) / 2, y + .106, z], [Math.abs(x1 - x0), .204, .05], 'satinblack#1c2127', {bevel: .012});
    };
    // Slatted walls round the open shutter door.
    wall(DOOR[1], 7.6, 0, HEAD); wall(-7.6, DOOR[0], 0, HEAD); wall(-7.6, 7.6, HEAD + .3, 4.2);
    out.box([0, HEAD + .15, WALL - .05], [15.2, .3, .16], 'gun', {bevel: .02});
    for (let k = 0; k < 6; k++) out.tube([[DOOR[0], HEAD + .02 - k * .035, WALL + .06], [DOOR[1], HEAD + .02 - k * .035, WALL + .06]], .026, 'satin', {n: 8});
    for (const x of DOOR) { out.box([x, HEAD / 2, WALL - .02], [.16, HEAD, .22], 'gun', {bevel: .02}); out.box([x, .5, WALL - .135], [.1, .9, .01], 'red#d8621f', {bevel: 0}); }
    for (const x of [-3, -1, 1, 3]) { out.box([x, 3.72, .4], [.2, .09, 8.4], 'satinblack', {bevel: .02}); }
    for (const z of [-3.2, -.4, 2.4]) out.box([0, 3.86, z], [13, .12, .12], 'gun', {bevel: .02});
    // Work wall: drawers, bench, trays and a rail of guns.
    for (let c = 0; c < 3; c++) {
      const x = 5.95 - c * .98; out.box([x, .5, 4.32], [.94, .92, .56], c === 1 ? 'red#c7461c' : 'satinblack#20262d', {bevel: .02});
      for (let k = 0; k < 5; k++) { out.box([x, .17 + k * .172, 4.03], [.88, .158, .03], c === 1 ? 'red#c7461c' : 'satinblack#262d35', {bevel: .01}); out.box([x, .215 + k * .172, 4.008], [.62, .018, .022], 'satin', {bevel: .005}); }
      for (const s of [-1, 1]) P.turn(out, [x + s * .36, .05, 4.12], [1, 0, 0], [[-.02, 0], [-.02, .05], [.02, .05], [.02, 0]], 14, 'rubber');
    }
    out.box([4.97, .985, 4.32], [2.96, .04, .6], 'satin#8d949b', {bevel: .008});
    out.box([5.8, 1.08, 4.3], [.34, .16, .2], 'gun', {bevel: .02}); out.blob([5.2, 1.07, 4.24], [.2, .13, .13], 'red', {power: 3}); out.tube([[5.2, 1.06, 4.2], [5.18, 1.02, 4.05], [5.12, .99, 3.98]], .022, 'satinblack', {n: 8});
    for (const x of [4.6, 4.42]) P.turn(out, [x, 1.0, 4.28], [0, 1, 0], [[0, .055], [.2, .055], [.24, .02], [.27, .018], [.27, 0]], 16, x > 4.5 ? 'red' : 'accent');
    // Screens on an arm.
    out.box([4.97, 1.62, 4.56], [2.36, .5, .05], 'gloss', {bevel: .012}); out.tube([[4.97, 1.62, 4.62], [4.97, 2.3, 4.62]], .03, 'gun', {n: 8});
    // Tyre rack, two tiers, facing the car.
    for (const x of [-.86, 1.02, 2.9]) { out.tube([[x, 0, 4.1], [x, 1.76, 4.1]], .024, 'satin', {n: 8}); out.tube([[x, 0, 4.56], [x, 1.76, 4.56]], .024, 'satin', {n: 8}); }
    for (const y of [.1, .95]) for (const z of [4.14, 4.52]) out.tube([[-.86, y, z], [2.9, y, z]], .018, 'satin', {n: 8});
    const sets = [P.formulaWheel({r: .36, width: .34, blades: 9, split: true, finish: 'mag', barrel: 'gun', lip: 'second'}, .72)];
    const mats = P.kit(T, ['#2352af', '#ff5a2c'], '07', {tread: 'rain', ring: '#39b7d8'}, 'show');
    // The room stays a stop under the car.
    for (const m of Object.values(mats)) if (m.isMeshStandardMaterial) { m.color.multiplyScalar(.52); m.envMapIntensity *= .6; }
    const parts = sets.map((w) => { w.occlude([], .035); return [...w.batches.keys()].map((n) => [w.geometry(n), n]); });
    for (let row = 0; row < 2; row++) for (let k = 0; k < 5; k++) {
      const hub = new T.Group(); for (const [g, n] of parts[0]) hub.add(new T.Mesh(g, mats[n]));
      hub.position.set(-.5 + k * .76, .47 + row * .85, 4.32); hub.rotation.set(0, Math.PI / 2, 0); hub.rotateX((k * 1.7 + row * .9) % 6.28); wheels.add(hub);
    }
    // Air hoses and a jack by the door.
    for (const x of [1.9, -.2]) { out.tube([[x, 3.7, .9], [x, 3.2, .92], [x + .03, 2.95, .95]], .012, 'red#d8621f', {n: 6}); }
    out.box([-1.75, .12, 3.7], [.3, .1, 1.0], 'red#c7461c', {bevel: .03}); out.tube([[-1.75, .16, 3.24], [-1.62, .78, 2.86], [-1.62, .92, 2.8]], .018, 'satin', {n: 8}); out.tube([[-1.82, .92, 2.79], [-1.42, .92, 2.79]], .02, 'rubber', {n: 8});
    for (const s of [-1, 1]) P.turn(out, [-1.75 + s * .17, .07, 4.05], [1, 0, 0], [[-.025, 0], [-.025, .07], [.025, .07], [.025, 0]], 18, 'rubber');
    out.occlude([], .1);
    // Pit wall, barrier and masts across the lane.
    for (let k = 0; k < 9; k++) { far.box([-16 + k * 3.2, .5, LANE], [3.1, 1, .4], 'satinblack#30363d', {bevel: .05}); far.box([-16 + k * 3.2, .93, LANE - .22], [3.1, .1, .03], 'red#c7461c', {bevel: .01}); }
    for (let k = 0; k < 12; k++) far.tube([[-17 + k * 2.4, 1, LANE], [-17 + k * 2.4, 3.1, LANE]], .04, 'gun', {n: 6});
    for (const y of [1.5, 2.2, 3.05]) far.tube([[-18, y, LANE], [10, y, LANE]], .02, 'gun', {n: 5});
    for (const [x, z, y] of MASTS) far.tube([[x, 0, z], [x, y, z]], .14, 'gun', {n: 8});
    for (const a of [out, far]) for (const n of a.batches.keys()) { const m = new T.Mesh(a.geometry(n), mats[n]); m.receiveShadow = false; root.add(m); }
    root.add(wheels);
    return root;
  }
  const MASTS = [[-3.6, 23, 8.2], [-11.5, 27, 9], [-19, 33, 9], [6, 24, 8]];

  // Everything that shines. The probe scene reuses the tubes to light the paint.
  function lights() {
    const root = new T.Group(), lit = (c, size, colour, k, rot) => {
      const m = new T.Mesh(new T.BoxGeometry(...size), new T.MeshBasicMaterial({color: new T.Color(...colour).multiplyScalar(k), toneMapped: false, fog: false}));
      m.position.set(...c); if (rot) m.rotation.set(...rot); root.add(m); return m;
    };
    const cool = [.92, 1, 1.12];
    for (const x of [-3, -1, 1, 3]) lit([x, 3.66, .4], [.075, .03, 8.2], cool, 9);
    lit([0, HEAD + .15, WALL - .14], [15.2, .024, .012], [1, .42, .16], 2.6).userData.wet = .12;
    lit([4.97, 1.94, 4.54], [2.3, .012, .012], cool, 1.6);
    const art = screens(), show = new T.Mesh(new T.PlaneGeometry(2.3, .432), new T.MeshBasicMaterial({map: art, color: new T.Color(1.15, 1.15, 1.15), toneMapped: false}));
    show.position.set(4.97, 1.62, 4.53); show.rotation.y = Math.PI; root.add(show);
    const sign = new T.Mesh(new T.PlaneGeometry(7, .875), new T.MeshBasicMaterial({map: banner(), color: new T.Color(1.7, 1.7, 1.7), toneMapped: false}));
    sign.position.set(-5.5, .52, LANE - .24); sign.rotation.y = Math.PI; root.add(sign);
    for (const [x, z, y] of MASTS) for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) lit([x + (k - 1.5) * .5, y - r * .42, z - .1], [.4, .28, .03], [1, 1.02, 1.1], 14).userData.wet = .03;
    return root;
  }
  const BACK = `varying vec2 at;
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+3.1;a*=.5;}return s;}
    void main(){
      vec2 p=at;float up=max(p.y,0.);
      vec3 c=mix(vec3(.040,.054,.084),vec3(.010,.015,.028),smoothstep(0.,14.,up));
      float ember=exp(-pow((p.x+9.)/13.,2.));
      c+=vec3(.95,.30,.09)*ember*exp(-pow((up-1.9)/1.15,2.))*.42+vec3(.30,.12,.10)*ember*exp(-up*.35)*.35;
      float cloud=fbm(vec2(p.x*.16,p.y*.55)+4.);c=mix(c,vec3(.014,.019,.032),smoothstep(.42,.66,cloud)*smoothstep(.6,3.4,up)*.85);
      float ridge=1.1+1.5*fbm(vec2(p.x*.14+2.,1.))+.5*fbm(vec2(p.x*.6,7.));c=mix(c,vec3(.010,.014,.022),smoothstep(.12,-.05,p.y-ridge));
      vec2 lot=vec2(p.x*7.,p.y*12.),cell=floor(lot);float lamp=h21(cell),spot=length((fract(lot)-.5-(h21(cell+7.)-.5)*.5)*vec2(1.,1.1));
      float town=step(.90,lamp)*smoothstep(ridge,ridge-.5,p.y)*step(.12,p.y)*smoothstep(.34,.08,spot);
      c+=mix(vec3(1.,.55,.2),vec3(.8,.92,1.),step(.985,lamp))*town*1.5*h21(cell+3.);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const clock = {value: 0};
  // The soft shadow filter reads the map 17 times. Where the corners and the middle agree there is no edge to soften.
  T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(/(#if defined\( SHADOWMAP_TYPE_PCF \)[\s\S]*?float dy1 = [^\n]*\n)/, `$1
    float five=texture2DCompare(shadowMap,shadowCoord.xy,shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy+vec2(dx0,dy0),shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy+vec2(dx1,dy0),shadowCoord.z)
      +texture2DCompare(shadowMap,shadowCoord.xy+vec2(dx0,dy1),shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy+vec2(dx1,dy1),shadowCoord.z);
    if(five<.5||five>4.5)return five*.2;
`);
  function outside() {
    const root = new T.Group();
    const sky = new T.Mesh(new T.PlaneGeometry(90, 34), new T.ShaderMaterial({side: T.DoubleSide, depthWrite: false, vertexShader: 'varying vec2 at;void main(){at=position.xy+vec2(0.,14.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: BACK}));
    sky.position.set(0, 14, 44); root.add(sky);
    // Glow in the rain around each mast.
    const haze = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(.16, 'rgba(220,232,255,.2)'); r.addColorStop(.45, 'rgba(180,205,255,.05)'); r.addColorStop(1, 'rgba(150,180,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    for (const [x, z, y] of MASTS) { const s = new T.Sprite(new T.SpriteMaterial({map: haze, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: new T.Color(1.1, 1.15, 1.3)})); s.position.set(x, y - .2, z - .4); s.scale.setScalar(13); root.add(s); }
    // Falling rain, frozen by the shutter.
    const pos = [], col = [], drop = []; let seed = 11; const roll = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 900; i++) {
      const z = 5.1 + roll() * 11, x = lerp(DOOR[0] - 4, DOOR[1] + 2, roll()), y = roll() * 6, l = .22 + roll() * .2, w = .0026 + z * .00022, k = .05 + .2 * roll() ** 3;
      for (const [a, b] of [[-w, 0], [w, 0], [w, 1], [-w, 0], [w, 1], [-w, 1]]) { pos.push(x + a + b * l * .12, y + b * l, z); col.push(k * .8, k * .92, k * 1.15); drop.push(y); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('drop', new T.Float32BufferAttribute(drop, 1));
    const wet = new T.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending});
    wet.onBeforeCompile = (shader) => {
      shader.uniforms.clock = clock;
      shader.vertexShader = 'uniform float clock;attribute float drop;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fell=mod(drop-clock*8.,6.)-drop;transformed.y+=fell;transformed.x+=fell*.12;');
    };
    const veil = new T.Mesh(g, wet); veil.frustumCulled = false; root.add(veil);
    return root;
  }

  const FLOOR = `
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
    float edge(float d,float w){float e=fwidth(d);return 1.-smoothstep(w-e,w+e,abs(d));}`;
  function ground(mirror, matrix) {
    const m = new T.MeshStandardMaterial({color: 0xffffff, roughness: .6, metalness: 0, envMapIntensity: 0});
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {mirror: {value: mirror}, matrix: {value: matrix}});
      shader.vertexShader = 'uniform mat4 matrix;varying vec4 seen;varying vec3 spot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nspot=(modelMatrix*vec4(position,1.)).xyz;seen=matrix*vec4(spot,1.);');
      shader.fragmentShader = 'uniform sampler2D mirror;varying vec4 seen;varying vec3 spot;\n' + FLOOR + '\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `
          vec2 q=spot.xz;float out1=smoothstep(${(WALL - .05).toFixed(2)},${(WALL + .05).toFixed(2)},q.y),broad=fbm(q*.6+3.),fine=fbm(q*3.1);
          float puddle=max(out1,smoothstep(.50,.62,broad+.35*exp(-pow((q.x+3.6)/2.2,2.))*smoothstep(-1.5,4.6,q.y)));
          vec3 base=mix(vec3(.060,.064,.070),vec3(.026,.029,.034),out1)*(.72+.55*fine);
          // Box markings, scuffed where tyres cross them.
          float worn=.55+.45*smoothstep(.36,.52,fine);
          float side=edge(abs(q.x)-1.55,.05)*step(abs(q.y),3.35),ends=edge(abs(q.y)-3.35,.05)*step(abs(q.x),1.6);
          base=mix(base,vec3(.50,.52,.53),max(side,ends)*worn*(1.-out1));
          base=mix(base,vec3(.62,.25,.05),edge(q.y-4.2,.06)*step(${DOOR[0].toFixed(2)},q.x)*step(q.x,${DOOR[1].toFixed(2)})*worn);
          float joint=max(edge(fract(q.x/3.1+.5)*3.1-1.55,.006),edge(fract(q.y/2.8+.1)*2.8-1.4,.006))*(1.-out1);base*=1.-.55*joint;
          float along=q.x+3.4*smoothstep(-2.,5.,q.y),track=(edge(along-.72,.12)+edge(along+.72,.12))*smoothstep(-.5,1.5,q.y)*(1.-out1);base*=1.-.42*track*fine*1.6;
          base*=mix(1.,.62,puddle);diffuseColor.rgb*=base;`)
        .replace('#include <opaque_fragment>', `
          vec3 eye=normalize(vViewPosition);float nv=clamp(dot(normal,eye),0.,1.),fres=.035+.965*pow(1.-nv,5.);
          vec2 uv=seen.xy/seen.w;float lod=mix(3.1,.6,puddle);
          vec2 ripple=(vec2(vn(q*vec2(3.2,5.4)),vn(q*vec2(3.2,5.4)+31.))-.5)*mix(.009,.0058,puddle)*mix(1.,.45,out1);
          vec3 r=vec3(0.);float w=0.;
          for(int i=-3;i<=3;i++){float k=float(i)/3.;float g=exp(-k*k*2.);r+=min(textureLod(mirror,uv+ripple+vec2(0.,k*mix(mix(.030,.010,puddle),.034,out1)),lod).rgb,vec3(6.))*g;w+=g;}
          outgoingLight+=r/w*mix(.10+.62*fres,.10+.95*fres,puddle)*(.82+.3*fine);
          #include <opaque_fragment>`);
    };
    const floor = new T.Mesh(new T.PlaneGeometry(90, 70), m);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 22); floor.receiveShadow = true;
    return floor;
  }

  class Pit {
    constructor(renderer) {
      this.r = renderer; this.scene = new T.Scene(); this.scene.background = new T.Color(0x06090d);
      const type = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
      this.mirror = new T.WebGLRenderTarget(1024, 512, {type, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, samples: 4});
      this.matrix = new T.Matrix4(); this.twin = new T.PerspectiveCamera();
      this.glow = lights(); this.room = furnish(); this.yard = outside(); this.floor = ground(this.mirror.texture, this.matrix);
      this.scene.add(this.glow, this.room, this.yard, this.floor);
      const probe = new T.Scene(), gen = new T.PMREMGenerator(renderer), wash = (w, h, p, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(...c), side: T.DoubleSide, toneMapped: false})); m.position.set(...p); m.lookAt(0, 1, 0); probe.add(m); return m; };
      const tubes = lights(); tubes.children.slice(0, 4).forEach((m) => { m.scale.x = 2.6; }); probe.add(tubes);
      wash(16, 5, [0, 1.6, 6], [.035, .042, .055]); wash(5.4, 2.5, [-3.9, 1.5, 5.9], [.16, .13, .15]); wash(16, 5, [0, 1.6, -9], [.05, .056, .066]); wash(10, 5, [8, 1.6, 0], [.05, .055, .064]); wash(10, 5, [-8, 1.6, 0], [.05, .055, .064]);
      wash(16, 16, [0, 4.4, 0], [.030, .034, .042]); wash(18, 18, [0, -1.4, .01], [.020, .022, .026]); wash(5.5, 1.1, [-4.5, 3.2, -8], [2.6, 2.75, 3.1]); wash(1.1, 2.6, [7.2, 1.7, -3], [1.6, 1.7, 1.95]);
      // Softboxes at the nose: a tall one low on the left, a long strip at sill height behind the camera.
      wash(1.7, 2.9, [-7, 1.55, -2.7], [3.3, 3.15, 2.95]); wash(9.5, .5, [-.6, .62, -8.6], [1.9, 2, 2.2]);
      this.scene.environment = gen.fromScene(probe, .012, .1, 60).texture; gen.dispose();
      probe.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); });
      this.scene.add(new T.HemisphereLight(0xcfe0f5, 0x23262b, .42));
      for (const [x, y, z, k] of [[1.1, 6, -.8, 1.3], [-1.3, 6, 1.1, .85]]) {
        const l = new T.DirectionalLight(0xe9f1ff, k); l.position.set(x, y, z); l.castShadow = true; l.shadow.mapSize.setScalar(1024); l.shadow.radius = 5; l.shadow.bias = -.0006; l.shadow.normalBias = .02;
        Object.assign(l.shadow.camera, {left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 9}); this.scene.add(l, l.target);
      }
      const front = new T.DirectionalLight(0xffe9d2, .95); front.position.set(-4.6, 1.9, -4.4); this.scene.add(front);
      // Lamps far across the lane would burn holes in the floor: their reflections are held back.
      this.held = []; this.glow.traverse((m) => { if (m.userData.wet) this.held.push([m.material.color, m.material.color.clone(), m.userData.wet]); });
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
      this.lens = window.BayLens ? new window.BayLens.Lens(renderer) : null; if (this.lens) {this.lens.exposure = 1.12; this.lens.room = true;}
    }
    advance(dt) { clock.value = (clock.value + dt) % 600; }
    render(camera, power = 1) {
      const r = this.r, t = this.twin, up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), look = camera.getWorldDirection(new T.Vector3());
      // The floor sees the same picture from a camera sunk below it.
      t.position.set(camera.position.x, -camera.position.y, camera.position.z); t.up.set(up.x, -up.y, up.z);
      t.lookAt(t.position.x + look.x, t.position.y - look.y, t.position.z + look.z); t.projectionMatrix.copy(camera.projectionMatrix); t.projectionMatrixInverse.copy(camera.projectionMatrixInverse); t.updateMatrixWorld();
      this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(t.projectionMatrix).multiply(t.matrixWorldInverse);
      r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
      for (const [now, full, wet] of this.held) now.copy(full).multiplyScalar(wet);
      this.floor.visible = false; r.setRenderTarget(this.mirror); r.render(this.scene, t); r.setRenderTarget(null); this.floor.visible = true;
      for (const [now, full] of this.held) now.copy(full);
      if (this.lens) { this.lens.exposure = 1.12 * power; this.lens.render(this.scene, null, camera, {plain: true}); } else r.render(this.scene, camera);
    }
    dispose() { this.lens?.dispose(); this.mirror.dispose(); }
  }
  return {Pit};
})();
