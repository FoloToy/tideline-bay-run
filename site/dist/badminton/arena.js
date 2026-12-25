/* Original court, characters, scenery and animation for Tideline Club. Three.js r160. */
(function () {
  'use strict';
  window.createArena = function createArena(canvas) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    const lens = new window.MotionFilm.Lens(renderer, "COURT");
    renderer.outputColorSpace = T.SRGBColorSpace;
    // Sunlight on the immobile grandstand is rendered once. Animated subjects use
    // soft contact shadows, so their motion never schedules another shadow pass.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const scene = new T.Scene();
    scene.background = new T.Color(0xf6be90);
    scene.fog = new T.FogExp2(0xd8876d, 0.0118);
    const camera = new T.PerspectiveCamera(44, 1, 0.12, 200);
    const ambient = new T.HemisphereLight(0xfff0e4, 0x6f7b9b, 1.24);
    const sun = new T.DirectionalLight(0xffbe82, 2.72);
    sun.position.set(-10, 10.5, -18);
    const rim = new T.DirectionalLight(0x9fb8ff, 0.88);
    rim.position.set(11, 6.5, 5);
    const fill = new T.DirectionalLight(0xffd7b0, 0.42);
    fill.position.set(4, 7, 13);
    scene.add(ambient, sun, rim, fill);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 14, bottom: -14, near: 0.5, far: 44 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.024;
    sun.shadow.bias = -0.00025;

    const solids = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const charMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: T.DoubleSide });
    const unlit = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
    const box = new T.BoxGeometry(1, 1, 1);
    const ball = new T.SphereGeometry(1, 14, 10);
    const fineBall = new T.SphereGeometry(1, 18, 13);
    const round = new T.CylinderGeometry(1, 1, 1, 12);
    const cone = new T.ConeGeometry(1, 1, 10);
    const objectsToDispose = new Set([solids, charMat, unlit, box, ball, fineBall, round, cone]);
    const vec = (x, y, z) => new T.Vector3(x, y, z);
    const axisY = vec(0, 1, 0);
    const color = new T.Color(), orientation = new T.Quaternion(), mat4 = new T.Matrix4(), mat3 = new T.Matrix3();
    const point = vec(0, 0, 0), normal = vec(0, 0, 0), position = vec(0, 0, 0), scale = vec(1, 1, 1);
    const euler = new T.Euler();
    let seed = 194106;
    function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    const range = (a, b) => a + (b - a) * random();
    function group(parent) { const g = new T.Group(); parent.add(g); return g; }

    function track(value) { objectsToDispose.add(value); return value; }

    // Bake each articulated part or static scenery layer into a single draw.
    class Batch {
      constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
      add(geo, tint, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, quaternion) {
        color.set(tint);
        if (quaternion) orientation.copy(quaternion); else orientation.setFromEuler(euler.set(rx, ry, rz));
        mat4.compose(position.set(x, y, z), orientation, scale.set(sx, sy, sz));
        mat3.getNormalMatrix(mat4);
        const p = geo.attributes.position, n = geo.attributes.normal;
        const first = this.p.length / 3;
        for (let j = 0; j < p.count; j++) {
          point.fromBufferAttribute(p, j).applyMatrix4(mat4);
          normal.fromBufferAttribute(n, j).applyMatrix3(mat3).normalize();
          this.p.push(point.x, point.y, point.z);
          this.n.push(normal.x, normal.y, normal.z);
          this.c.push(color.r, color.g, color.b);
        }
        if (geo.index) { for (const idx of geo.index.array) this.i.push(first + idx); }
        else { for (let j = 0; j < p.count; j++) this.i.push(first + j); }
      }
      cube(c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { this.add(box, c, x, y, z, w, h, d, rx, ry, rz); }
      orb(c, x, y, z, w, h, d, g = ball) { this.add(g, c, x, y, z, w, h, d); }
      rod(c, a, b, r, g = round) {
        const d = vec(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const len = d.length(); if (len < 1e-5) return;
        const q = new T.Quaternion().setFromUnitVectors(axisY, d.normalize());
        this.add(g, c, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5, r, len, r, 0, 0, 0, q);
      }
      taper(c, a, b, r0, r1, segs = 10) {
        const d = vec(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const len = d.length(); if (len < 1e-5) return;
        const q = new T.Quaternion().setFromUnitVectors(axisY, d.normalize());
        const upX = vec(1, 0, 0).applyQuaternion(q);
        const upZ = vec(0, 0, 1).applyQuaternion(q);
        color.set(c);
        const first = this.p.length / 3;
        for (let k = 0; k <= 1; k++) {
          const rad = k === 0 ? r0 : r1;
          const cx = k === 0 ? a[0] : b[0], cy = k === 0 ? a[1] : b[1], cz = k === 0 ? a[2] : b[2];
          for (let s = 0; s < segs; s++) {
            const ang = (s / segs) * Math.PI * 2;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const nx = upX.x * ca + upZ.x * sa, ny = upX.y * ca + upZ.y * sa, nz = upX.z * ca + upZ.z * sa;
            this.p.push(cx + nx * rad, cy + ny * rad, cz + nz * rad);
            this.n.push(nx, ny, nz);
            this.c.push(color.r, color.g, color.b);
          }
        }
        for (let s = 0; s < segs; s++) {
          const s2 = (s + 1) % segs;
          const b0 = first + s, b1 = first + s2, t0 = first + segs + s, t1 = first + segs + s2;
          this.i.push(b0, t0, b1, b1, t0, t1);
        }
      }
      tri(c, a, b, d) {
        const n = vec(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(vec(d[0] - a[0], d[1] - a[1], d[2] - a[2]));
        if (n.lengthSq() < 1e-10) return;
        n.normalize();
        const first = this.p.length / 3; color.set(c);
        for (const v of [a, b, d]) { this.p.push(v[0], v[1], v[2]); this.c.push(color.r, color.g, color.b); this.n.push(n.x, n.y, n.z); }
        this.i.push(first, first + 1, first + 2);
      }
      quad(c, a, b, d, e) { this.tri(c, a, b, d); this.tri(c, a, d, e); }
      mesh(parent, material = solids) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
        geo.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
        geo.setIndex(this.i);
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, material); parent.add(mesh); objectsToDispose.add(geo); return mesh;
      }
    }

    function shader(source, uniforms = {}) {
      return track(new T.ShaderMaterial({
        side: T.DoubleSide, uniforms,
        vertexShader: 'varying vec3 vWorld; void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: source + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
      }));
    }

    const dome = track(new T.SphereGeometry(140, 36, 24));
    const clockUniform = { value: 0 };
    const windNoise = `
      float hashCell(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float field(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hashCell(i),hashCell(i+vec2(1,0)),f.x),mix(hashCell(i+vec2(0,1)),hashCell(i+vec2(1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float v=0.,a=.52;
        mat2 m=mat2(.80,-.60,.60,.80);
        for(int i=0;i<4;i++){v+=a*field(p);p=m*p*2.07;a*=.48;}
        return v;
      }
    `;

    // Golden-hour coastal sky: crisp solar disc, layered Mie glow, warm-rimmed twilight clouds, dithered against banding.
    const skyMat = shader(`
      varying vec3 vWorld;
      uniform float uTime;
      ${windNoise}
      void main(){
        vec3 d=normalize(vWorld-cameraPosition);
        vec3 s=normalize(vec3(-.38,.075,-1.));
        float mu=max(0.,dot(d,s));
        float r=length(d-s);
        vec3 sky=mix(vec3(1.24,.46,.19),vec3(.48,.19,.25),smoothstep(-.02,.16,d.y));
        sky=mix(sky,vec3(.062,.145,.29),smoothstep(.10,.42,d.y));
        sky+=vec3(.32,.14,.05)*pow(1.-clamp(d.y*2.8,0.,1.),3.)*pow(mu,2.);
        vec2 wind=d.xz/max(.042,d.y+.085)*vec2(.72,1.18)+uTime*vec2(.011,.0025);
        float c1=fbm(wind);
        float c2=fbm(wind*1.9+vec2(3.1,-1.7));
        float density=smoothstep(.41,.70,c1*.68+c2*.32)*smoothstep(-.015,.085,d.y)*(1.-smoothstep(.34,.62,d.y));
        float rimLit=pow(mu,3.2)*.85+.25;
        vec3 cloudBase=mix(vec3(.22,.11,.18),vec3(1.48,.58,.29),clamp(smoothstep(.32,.64,1.-c2)*rimLit,0.,1.));
        sky=mix(sky,cloudBase,density*.82);
        sky+=vec3(1.25,.46,.12)*exp(-r*3.8)+vec3(2.2,1.18,.48)*exp(-r*15.5);
        sky+=vec3(4.6,3.55,1.85)*(1.-smoothstep(.037,.041,r));
        float dither=(hashCell(gl_FragCoord.xy)-.5)/220.;
        gl_FragColor=vec4(sky+dither,1.);
    `, { uTime: clockUniform });
    skyMat.depthWrite = false;
    const sky = new T.Mesh(dome, skyMat); sky.renderOrder = -3; scene.add(sky);

    // Authentic golden-hour ocean: deep luminous coastal teal with Fresnel twilight sky reflection and a focused specular glitter path under the sun.
    const oceanGeo = track(new T.PlaneGeometry(240, 180));
    const waterMat = shader(`
      varying vec3 vWorld; uniform float uTime;
      ${windNoise}
      void main(){
        vec3 V=normalize(cameraPosition-vWorld);
        vec3 L=normalize(vec3(-.38,.082,-1.));
        float dist=length(vWorld.xz-cameraPosition.xz);
        float detailFade=1.-smoothstep(22.,115.,dist);
        vec2 p=vWorld.xz;
        float w1=sin(p.x*.52+p.y*1.45+uTime*1.35)*.45+cos(p.x*.31-p.y*1.92+uTime*1.05)*.35;
        float w2=field(p*vec2(.55,1.65)+vec2(uTime*.22,uTime*.62))-.5;
        float w3=field(p*vec2(1.45,3.8)-vec2(uTime*.35,uTime*.85))-.5;
        float eps=.22;
        float hx=(sin((p.x+eps)*.52+p.y*1.45+uTime*1.35)*.45-sin((p.x-eps)*.52+p.y*1.45+uTime*1.35)*.45)/(2.*eps);
        float hz=(cos(p.x*.31-(p.y+eps)*1.92+uTime*1.05)*.35-cos(p.x*.31-(p.y-eps)*1.92+uTime*1.05)*.35)/(2.*eps);
        vec3 N=normalize(vec3(
          -(hx*.07+w2*.095+w3*.065*detailFade),
          1.,
          -(hz*.12+w2*.18+w3*.11*detailFade)
        ));
        float ndv=max(.02,dot(N,V));
        float fresnel=pow(1.-ndv,3.6);
        vec3 deepWater=vec3(.016,.098,.138);
        vec3 shallowGlow=vec3(.028,.168,.195);
        vec3 skyRefl=mix(vec3(.12,.22,.34),vec3(.68,.30,.21),pow(1.-ndv,1.6));
        vec3 sea=mix(mix(deepWater,shallowGlow,smoothstep(75.,16.,dist)*.38),skyRefl,clamp(fresnel*.82+.08,0.,1.));
        sea+=vec3(.018,.042,.052)*(w1*.18+w2*.32)*detailFade;
        // Focused sun glitter column strictly beneath the sun direction (no random dashes across the sea).
        vec3 viewHoriz=normalize(vec3(-V.x,0.,-V.z));
        vec3 sunHoriz=normalize(vec3(L.x,0.,L.z));
        float sunAz=dot(viewHoriz,sunHoriz);
        float corridor=smoothstep(.925,.996,sunAz);
        vec3 H=normalize(L+V);
        float ndh=max(0.,dot(N,H));
        float broadSpec=pow(ndh,42.)*corridor;
        float tightGlint=pow(ndh,340.)*corridor*smoothstep(-.05,.24,w2+w3*.8);
        sea+=vec3(1.18,.48,.14)*broadSpec*1.05;
        sea+=vec3(3.8,2.1,.85)*tightGlint*(1.15+.65*detailFade);
        // Subtle horizon aerial haze blend.
        float fog=smoothstep(48.,145.,dist);
        sea=mix(sea,vec3(.78,.42,.28),fog*.55);
        gl_FragColor=vec4(sea,1.);
    `, { uTime: clockUniform });
    const sea = new T.Mesh(oceanGeo, waterMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -1.65, -30);
    scene.add(sea);

    const terrain = new Batch(), scenery = new Batch(), sports = new Batch();

    // Sculpted layered coastal headlands & coves (smooth sunlit sandstone + cypress ridges, zero intersecting flat triangles).
    function headland(cx, cz, len, depth, height, palette) {
      const cols = 18, rows = 6;
      const grid = [];
      for (let r = 0; r <= rows; r++) {
        const v = r / rows; // 0 = front shore, 1 = rear slope
        const row = [];
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const envX = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.72);
          const envZ = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.65);
          const ridge = 0.68 + 0.24 * Math.sin(u * 9.4 + cx * 0.2) + 0.14 * Math.cos(u * 17.2 + v * 3.1);
          const x = cx + (u - 0.5) * len;
          const z = cz + (0.5 - v) * depth + Math.sin(u * Math.PI * 2 + cz * 0.1) * depth * 0.12;
          const y = r === 0 || r === rows || i === 0 || i === cols ? -1.68 : -1.62 + height * envX * envZ * ridge;
          row.push([x, y, z]);
        }
        grid.push(row);
      }
      for (let r = 0; r < rows; r++) {
        const cBand = r === 0 ? palette[0] : r < 3 ? palette[1] : palette[2];
        for (let i = 0; i < cols; i++) {
          const a = grid[r][i], b = grid[r][i + 1], c = grid[r + 1][i + 1], d = grid[r + 1][i];
          terrain.tri(cBand, a, b, c);
          terrain.tri(cBand, a, c, d);
        }
      }
    }
    headland(-36, -64, 78, 18, 7.8, [0xb4a498, 0x9aa49e, 0x899996]);
    headland(40, -60, 68, 17, 9.2, [0xb4a99d, 0x92a49c, 0x849995]);
    headland(-33, -38, 38, 12, 5.2, [0xd4b391, 0x6f9484, 0x577e76]);
    headland(30, -36, 36, 12, 5.8, [0xcfad8d, 0x769984, 0x5b8278]);
    // Sculpted rocky promontory supporting the lighthouse (weathered coastal cliffstone + rounded boulders, zero pale flat apron).
    headland(16.2, -22.2, 8.6, 6.8, 2.3, [0x8b8172, 0x708774, 0x56776b]);
    for (let k = 0; k < 8; k++) {
      const ang = k * 0.78 + 0.3;
      const rx = 15.8 + Math.cos(ang) * range(1.6, 3.1);
      const rz = -21.8 + Math.sin(ang) * range(1.1, 2.2);
      terrain.orb(k % 2 ? 0x7e776c : 0x968571, rx, -1.38 + range(0, 0.32), rz, range(0.7, 1.25), range(0.42, 0.80), range(0.62, 1.08));
    }

    // Coastal lighthouse with gallery rail and glowing lantern room.
    const tower = track(new T.CylinderGeometry(0.40, 0.54, 1, 14));
    for (let k = 0; k < 4; k++) scenery.add(tower, k % 2 ? 0xde6f56 : 0xfff0cf, 14.8, 0.65 + k * 0.68, -21.2, 0.90, 0.69, 0.90);
    scenery.add(round, 0x3b5755, 14.8, 3.16, -21.2, 0.54, 0.14, 0.54);
    scenery.add(round, 0x2f4748, 14.8, 3.30, -21.2, 0.50, 0.05, 0.50);
    scenery.add(cone, 0xcf5947, 14.8, 3.92, -21.2, 0.52, 0.54, 0.52);
    const lanternMesh = new T.Mesh(
      track(new T.CylinderGeometry(0.28, 0.28, 0.42, 12)),
      track(new T.MeshBasicMaterial({ color: new T.Color(4.2, 3.1, 1.6) }))
    );
    lanternMesh.position.set(14.8, 3.46, -21.2);
    scene.add(lanternMesh);

    // Moored coastal sailboats with slender masts and taut sunset sails.
    function boat(x, z, size, accent) {
      const y = -1.60;
      scenery.orb(0xf4e4c9, x, y, z, 1.08 * size, 0.17 * size, 0.27 * size);
      scenery.cube(0xc96b52, x, y + 0.06 * size, z, 1.85 * size, 0.04 * size, 0.40 * size);
      scenery.rod(0x8c735e, [x, y, z], [x, y + 2.75 * size, z], 0.024 * size);
      scenery.tri(accent, [x - 0.05 * size, y + 2.58 * size, z], [x - 0.05 * size, y + 0.36 * size, z], [x - 1.12 * size, y + 0.34 * size, z + 0.08 * size]);
      scenery.tri(0xfff5dc, [x + 0.05 * size, y + 2.04 * size, z], [x + 0.78 * size, y + 0.40 * size, z - 0.06 * size], [x + 0.05 * size, y + 0.35 * size, z]);
    }
    boat(-11.2, -23.0, 0.90, 0xe28365);
    boat(4.6, -30.5, 0.66, 0xf2ce94);
    boat(-3.2, -44.0, 0.58, 0xbec7b4);

    // Wind-shaped coastal cypress groves along the far headlands + distant wheeling gulls.
    for (const s of [-1, 1]) {
      for (let t = 0; t < 26; t++) {
        const x = s * range(18.5, 37), z = range(-39, -33.5);
        const h = range(0.75, 2.2), y = 0.65 + 0.38 * Math.sin(x * 0.41);
        scenery.add(cone, t % 3 ? 0x5c8c78 : 0x749980, x, y + h * 0.5, z, h * 0.18, h, h * 0.20, 0, 0, s * range(0.01, 0.11));
      }
    }
    for (let b = 0; b < 6; b++) {
      const x = range(-15, -4), y = range(3.8, 5.7), z = range(-35, -24);
      scenery.tri(0x637d79, [x - 0.28, y + 0.07, z], [x - 0.06, y + 0.02, z], [x, y - 0.05, z]);
      scenery.tri(0x637d79, [x, y - 0.05, z], [x + 0.10, y + 0.07, z], [x + 0.28, y + 0.10, z]);
    }

    // Sun-warmed teak deck on coastal piers under a regulation-marked tournament court.
    terrain.cube(0xb68d6a, 0, -0.50, 0, 21.8, 0.76, 19.6);
    terrain.cube(0xe2b98a, 0, -0.13, 0, 21.9, 0.17, 19.7);
    for (let x = -10.2; x < 10.6; x += 1.08) terrain.cube(0xd1a578, x, -0.040, 0, 0.018, 0.008, 19.65);
    terrain.cube(0x1c7576, 0, -0.042, 0, 8.75, 0.09, 15.95);
    const courtColors = [0x155661, 0x165963];
    for (let n = 0; n < 10; n++) sports.cube(courtColors[n % 2], 0, 0.009, -6.7 + 0.67 + n * 1.34, 6.1, 0.014, 1.34);
    // Official service, singles and doubles markings.
    const white = 0xfaf2d8;
    for (const x of [-3.05, -2.59, 2.59, 3.05]) sports.cube(white, x, 0.024, 0, 0.044, 0.012, 13.45);
    for (const z of [-6.70, -5.94, -1.98, 1.98, 5.94, 6.70]) sports.cube(white, 0, 0.024, z, 6.13, 0.012, 0.044);
    for (const z of [-4.34, 4.34]) sports.cube(white, 0, 0.024, z, 0.044, 0.012, 4.72);
    for (const x of [-3.68, 3.68]) {
      for (const z of [-7.24, 7.24]) {
        sports.cube(0xf3c98c, x, 0.026, z, 0.55, 0.02, 0.05);
        sports.cube(0xf3c98c, x + Math.sign(x) * 0.25, 0.026, z - Math.sign(z) * 0.22, 0.05, 0.02, 0.48);
      }
    }

    // Perimeter boards and timber bleachers.
    const backdrop = 0x266c69;
    for (const side of [-1, 1]) {
      const x = side * 5.28;
      for (const z of [-4.8, 0, 4.8]) {
        scenery.cube(backdrop, x, 0.35, z, 0.075, 0.69, 4.66);
        scenery.cube(0xf6d299, x, 0.71, z, 0.10, 0.045, 4.68);
        scenery.cube(0xe3af71, x - side * 0.041, 0.15, z, 0.015, 0.036, 4.50);
      }
      for (let step = 0; step < 3; step++) {
        const benchX = side * (6.18 + step * 0.84), level = 0.30 + step * 0.36;
        scenery.cube(0x917352, benchX, level / 2 - 0.02, -0.95, 0.79, level, 8.75);
        scenery.cube(0xe3b982, benchX, level, -0.95, 0.89, 0.095, 8.88);
        scenery.cube(0xc9946d, benchX - side * 0.43, level - 0.03, -0.95, 0.04, 0.072, 8.88);
      }
    }
    // Low coastal balustrades.
    for (const zEdge of [-9.40, 9.40]) {
      for (const s of [-1, 1]) {
        scenery.cube(0x9c795d, s * 6.52, 0.40, zEdge, 7.5, 0.095, 0.12);
        scenery.cube(0x757b63, s * 6.52, 0.18, zEdge, 7.5, 0.04, 0.09);
        for (let j = 0; j < 5; j++) scenery.cube(0x927053, s * (2.88 + j * 1.77), 0.22, zEdge, 0.095, 0.54, 0.11);
      }
    }

    // Lively, varied coastal spectators: static seated legs + individually animated cheering upper bodies.
    const clothes = [0xd45f4f, 0x2d7c7e, 0xf3d295, 0xe38d58, 0x4b7488, 0xd8a372, 0xe7c8a6, 0x3f8f82, 0x7c5a74, 0xf0ece0];
    const pants = [0x3c5258, 0x4d5b54, 0x6c5e50, 0x2d4152, 0x7c6f60];
    const skins = [0xb98361, 0xe4af82, 0xd19a75, 0xf0be93, 0x986a52];
    const hairs = [0x47362c, 0x2f3532, 0x6f513b, 0x8f6b47, 0x282322];
    const crowdActors = [];
    for (const s of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        for (let j = 0; j < 7; j++) {
          if (random() < 0.30) continue;
          const x = s * (6.12 + row * 0.84) + range(-0.04, 0.04);
          const z = -4.85 + j * 1.27 + range(-0.15, 0.15);
          const level = 0.34 + row * 0.36;
          const skin = skins[Math.floor(random() * skins.length)];
          const shirt = clothes[Math.floor(random() * clothes.length)];
          const trouser = pants[Math.floor(random() * pants.length)];
          const hairCol = hairs[Math.floor(random() * hairs.length)];
          const build = range(0.88, 1.12);
          const poseType = Math.floor(random() * 4);
          const headYaw = range(-0.28, 0.28) + (z > 0 ? 0.18 : -0.18) * s;
          const hatStyle = (row * 7 + j) % 5; // 0: visor, 1: straw sunhat, 2: bun, 3: cap, 4: natural hair
          // Seated thighs & shoes in static scenery.
          for (const k of [-1, 1]) {
            const spread = poseType === 2 ? 0.085 : 0.11;
            scenery.taper(trouser, [x, level + 0.07, z + k * spread], [x - s * 0.31, level + 0.04, z + k * spread], 0.078 * build, 0.064 * build, 8);
            scenery.taper(skin, [x - s * 0.31, level + 0.03, z + k * spread], [x - s * 0.45, level - 0.18, z + k * spread], 0.050 * build, 0.039 * build, 8);
            scenery.orb(0xf5e3be, x - s * 0.48, level - 0.19, z + k * spread, 0.094, 0.046, 0.056);
          }
          // Animated upper body anchored directly to seated hips (clean swap between resting & cheering arms).
          const fan = group(scene);
          fan.position.set(x, level + 0.06, z);
          const baseYaw = s > 0 ? -Math.PI / 2 : Math.PI / 2;
          fan.rotation.y = baseYaw;
          const fb = new Batch();
          // Seated pelvis blend + tapered torso.
          fb.orb(trouser, 0, 0.01, 0.01, 0.148 * build, 0.095 * build, 0.135 * build);
          fb.taper(shirt, [0, 0.02, 0], [0, 0.41 * build, 0], 0.142 * build, 0.168 * build, 10);
          fb.orb(shirt, 0, 0.40 * build, 0, 0.172 * build, 0.072 * build, 0.122 * build);
          if (poseType === 1) fb.cube(0xfff1d6, 0, 0.22 * build, 0, 0.33 * build, 0.044, 0.24 * build); // striped tee accent
          // Neck & expressive head with eyes + hair/hat.
          fb.taper(skin, [0, 0.42 * build, 0], [0, 0.52 * build, 0], 0.054 * build, 0.047 * build, 8);
          const hy = 0.62 * build;
          fb.orb(skin, 0, hy, 0.012, 0.132 * build, 0.148 * build, 0.130 * build);
          for (const ek of [-1, 1]) {
            fb.orb(0x2a2422, ek * 0.044 * build, hy + 0.012 * build, 0.132 * build, 0.013 * build, 0.016 * build, 0.008 * build);
          }
          fb.orb(hairCol, 0, hy + 0.046 * build, -0.015, 0.138 * build, 0.118 * build, 0.136 * build);
          if (hatStyle === 0) {
            fb.add(round, 0xf2d9a8, 0, hy + 0.065 * build, 0.01, 0.140 * build, 0.042 * build, 0.136 * build);
            fb.orb(0xf7e4bd, 0, hy + 0.048 * build, 0.115 * build, 0.125 * build, 0.018 * build, 0.082 * build);
          } else if (hatStyle === 1) {
            fb.add(round, 0xecd098, 0, hy + 0.062 * build, 0, 0.235 * build, 0.022 * build, 0.235 * build);
            fb.orb(0xe2c184, 0, hy + 0.105 * build, 0, 0.132 * build, 0.072 * build, 0.132 * build);
          } else if (hatStyle === 2) {
            fb.orb(hairCol, 0, hy + 0.085 * build, -0.115 * build, 0.065 * build, 0.065 * build, 0.065 * build);
          } else if (hatStyle === 3) {
            fb.orb(shirt, 0, hy + 0.075 * build, 0, 0.138 * build, 0.085 * build, 0.138 * build);
            fb.orb(shirt, 0, hy + 0.048 * build, 0.11 * build, 0.108 * build, 0.016 * build, 0.080 * build);
          }
          fb.mesh(fan);
          // Resting arms sub-group (hidden while cheering so fans never show 4 arms!).
          const restArms = group(fan);
          const rb = new Batch();
          for (const k of [-1, 1]) {
            const sx = k * 0.172 * build, sy = 0.37 * build;
            const elbow = poseType === 0 ? [sx * 1.12, 0.20 * build, 0.10] : [sx * 1.08, 0.19 * build, 0.05];
            const hand = poseType === 0 ? [k * 0.12 * build, 0.12 * build, 0.24]
              : poseType === 2 ? [k * 0.05 * build, 0.19 * build, 0.18]
              : [k * 0.15 * build, 0.07 * build, 0.20];
            rb.taper(shirt, [sx, sy, 0], [sx * 1.05, sy - 0.10 * build, 0.03], 0.060 * build, 0.052 * build, 8);
            rb.taper(skin, [sx * 1.05, sy - 0.09 * build, 0.03], elbow, 0.045 * build, 0.039 * build, 8);
            rb.taper(skin, elbow, hand, 0.039 * build, 0.033 * build, 8);
          }
          rb.mesh(restArms);
          // Cheering raised arms sub-group.
          const cheerArms = group(fan);
          const cb = new Batch();
          for (const k of [-1, 1]) {
            const sx = k * 0.172 * build, sy = 0.37 * build;
            cb.taper(shirt, [sx, sy, 0], [k * 0.21 * build, sy + 0.08 * build, 0.03], 0.060 * build, 0.050 * build, 8);
            cb.taper(skin, [k * 0.21 * build, sy + 0.07 * build, 0.03], [k * 0.26 * build, 0.74 * build, 0.08], 0.044 * build, 0.036 * build, 7);
            cb.orb(skin, k * 0.26 * build, 0.76 * build, 0.08, 0.042 * build, 0.046 * build, 0.042 * build);
          }
          cb.mesh(cheerArms);
          cheerArms.visible = false;
          crowdActors.push({
            group: fan, restArms, cheerArms, baseY: level + 0.06,
            baseYaw: baseYaw + headYaw * 0.22, side: s, phase: random() * Math.PI * 2, lean: poseType === 0 ? 0.12 : 0.04
          });
        }
      }
    }

    // Coastal beach parasols with scalloped valance.
    function parasol(x, z, y, r, palette) {
      scenery.rod(0xa57c52, [x, -0.04, z], [x, y + 0.13, z], 0.050);
      const top = [x, y + 0.48, z], sectors = 12;
      const rim = (rad, k, height) => [x + Math.cos(k * 2 * Math.PI / sectors) * rad, height, z + Math.sin(k * 2 * Math.PI / sectors) * rad];
      for (let j = 0; j < sectors; j++) {
        const tint = palette[j % 2], a = rim(r * 0.63, j, y + 0.29), b = rim(r * 0.63, j + 1, y + 0.29);
        const c = rim(r, j, y), d = rim(r, j + 1, y);
        scenery.tri(tint, top, b, a); scenery.tri(tint, a, b, c); scenery.tri(tint, c, b, d);
        scenery.tri(tint, c, d, rim(r * 0.97, j + 0.5, y - 0.13));
      }
      scenery.orb(0xfbe0aa, x, y + 0.49, z, 0.075, 0.075, 0.075);
    }
    parasol(-8.25, -4.55, 2.84, 2.05, [0xe3765b, 0xffe2b3]);
    parasol(8.25, -2.75, 2.84, 1.98, [0x4c948b, 0xffe1ae]);
    parasol(-8.65, 1.55, 2.86, 1.62, [0xf5ce8b, 0xe38a5e]);
    parasol(8.05, -7.45, 2.22, 1.52, [0xe78667, 0xf6dab0]);

    // Natural curved multi-ring coastal palms with feathered individual leaflets (no flat wood-strip triangles).
    function palm(x, z, h, lean, batch = scenery) {
      const segs = 7;
      let prev = [x, -0.10, z];
      let prevR = 0.185;
      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        const bend = Math.pow(u, 1.55);
        const cur = [x + lean * bend, -0.10 + (h + 0.10) * u, z + 0.16 * bend];
        const curR = 0.185 * (1 - 0.42 * u);
        batch.taper(s % 2 ? 0x997959 : 0x8a6c4e, prev, cur, prevR, curR, 9);
        prev = cur;
        prevR = curR;
      }
      const tip = prev;
      // Green crownshaft + coconuts.
      batch.orb(0x4b7757, tip[0], tip[1] - 0.04, tip[2], 0.15, 0.18, 0.15);
      for (let c = 0; c < 4; c++) {
        const ca = c * 1.57 + 0.4;
        batch.orb(0x6d5034, tip[0] + Math.cos(ca) * 0.13, tip[1] - 0.14, tip[2] + Math.sin(ca) * 0.13, 0.082, 0.095, 0.082);
      }
      const fronds = 11;
      for (let j = 0; j < fronds; j++) {
        const tier = j < 4 ? 0 : j < 8 ? 1 : 2;
        const a = (j / fronds) * Math.PI * 2 + range(-0.18, 0.18);
        const length = h * (tier === 0 ? range(0.50, 0.62) : tier === 1 ? range(0.45, 0.56) : range(0.32, 0.44));
        const rise = tier === 0 ? 0.52 : tier === 1 ? 0.85 : 1.18;
        const droop = tier === 0 ? 0.92 : tier === 1 ? 1.02 : 0.88;
        const dx = Math.cos(a), dz = Math.sin(a);
        const sx = -dz, sz = dx;
        const spineAt = f => [
          tip[0] + dx * f * length,
          tip[1] + length * (rise * f - droop * f * f),
          tip[2] + dz * f * length
        ];
        // Slender arched central rachis.
        let pPrev = spineAt(0);
        for (let k = 1; k <= 6; k++) {
          const pCur = spineAt(k / 6);
          batch.rod(0x558457, pPrev, pCur, 0.022 * (1 - 0.65 * (k / 6)));
          pPrev = pCur;
        }
        // Individual tapered feathered leaflets along both sides of the rachis.
        const pairs = 11;
        for (let k = 1; k <= pairs; k++) {
          const f = 0.10 + (k / pairs) * 0.86;
          const p0 = spineAt(f);
          const p1 = spineAt(Math.min(1, f + 0.065));
          const env = Math.sin(Math.pow(f, 0.78) * Math.PI);
          const leafLen = length * (0.20 + 0.06 * (tier === 0 ? 1 : 0)) * env;
          const leafDrop = leafLen * (0.48 + 0.25 * f);
          const leafCol = f > 0.62 ? (j % 2 ? 0x5c9466 : 0x4f8a62) : (j % 3 === 0 ? 0x2c6454 : 0x3b785f);
          for (const side of [-1, 1]) {
            const midPt = [
              p0[0] + (sx * side * 0.55 + dx * 0.22) * leafLen,
              p0[1] - leafDrop * 0.34,
              p0[2] + (sz * side * 0.55 + dz * 0.22) * leafLen
            ];
            const tipPt = [
              p0[0] + (sx * side * 0.96 + dx * 0.36) * leafLen,
              p0[1] - leafDrop,
              p0[2] + (sz * side * 0.96 + dz * 0.36) * leafLen
            ];
            batch.tri(leafCol, p0, p1, midPt);
            batch.tri(leafCol, p1, tipPt, midPt);
          }
        }
      }
    }
    palm(-8.4, -8.35, 5.5, 1.05);
    palm(-10.8, -6.8, 4.9, -0.68);
    palm(8.4, -8.65, 5.5, -0.72);
    palm(10.6, -5.8, 4.7, 0.55);
    // Keep foreground side palms gracefully wider so they frame without jutting across the lens.
    palm(-11.4, 3.3, 5.6, 0.52);
    palm(11.4, 3.5, 5.7, -0.48);

    // Coastal planters with sculpted agave / tropical foliage.
    function planter(x, z, wide) {
      scenery.cube(0xb27053, x, 0.21, z, 0.70, 0.48, wide);
      scenery.cube(0xeaad82, x, 0.43, z, 0.76, 0.09, wide + 0.09);
      scenery.cube(0x6d664a, x, 0.48, z, 0.61, 0.025, wide - 0.07);
      for (let i = 0; i < Math.ceil(wide * 4); i++) {
        const baseX = x + range(-0.14, 0.14), baseZ = z + range(-wide * 0.41, wide * 0.41);
        const height = range(0.38, 0.66);
        for (let k = 0; k < 7; k++) {
          const a = k * 0.90 + random() * 0.35, size = range(0.26, 0.48), dx = Math.cos(a), dz = Math.sin(a);
          const base = [baseX, 0.46, baseZ], apex = [baseX + dx * size, 0.49 + height, baseZ + dz * size];
          const middle = [baseX + dx * size * 0.58, 0.49 + height * 0.75, baseZ + dz * size * 0.58];
          const left = [middle[0] - dz * 0.062, middle[1] - 0.022, middle[2] + dx * 0.062];
          const right = [middle[0] + dz * 0.062, middle[1] - 0.022, middle[2] - dx * 0.062];
          const tint = k % 2 ? 0x417d68 : 0x6f9b7b;
          scenery.tri(tint, base, middle, left); scenery.tri(tint, left, middle, apex);
          scenery.tri(0x4b8070, base, right, middle); scenery.tri(0x4b8070, right, apex, middle);
        }
      }
    }
    for (const s of [-1, 1]) {
      planter(5.98 * s, 4.6, 1.16);
      planter(5.87 * s, -6.40, 1.13);
      planter(8.82 * s, -7.77, 1.62);
    }

    // Venue pennants.
    for (const s of [-1, 1]) {
      const x = s * 4.24, z = -8.55;
      scenery.rod(0x957b60, [x, 0, z], [x, 3.52, z], 0.038);
      const u = s * 0.87;
      scenery.tri(0xeb7858, [x, 3.45, z], [x + u, 3.36, z + 0.05], [x, 2.94, z]);
      scenery.tri(0xffdfad, [x + u * 0.31, 3.42, z + 0.022], [x + u * 0.44, 3.41, z + 0.029], [x + u * 0.22, 3.06, z + 0.015]);
    }

    // Opposite-side sheltered bay vista (isolated on layer 9 ONLY for reverse split-screen eyes, never clipping portrait phone camera!).
    headland(20, 42, 40, 12, 5.4, [0xa5b8a3, 0x8aa38f, 0x729482]);
    headland(-26, 37, 34, 11, 4.6, [0xb9bba6, 0x95a995, 0x829d90]);
    boat(-5.4, 22, 0.93, 0xe48d70);
    boat(4.8, 31, 0.71, 0x7aa49b);
    const marina = new Batch();
    palm(-6.35, 9.45, 4.6, 0.66, marina);
    palm(6.55, 9.25, 4.9, -0.75, marina);
    marina.cube(0xb69471, 3.7, -0.30, 11.8, 4.8, 0.50, 3.5);
    marina.cube(0xf2cfa3, 3.7, 0.66, 12.35, 3.66, 1.42, 1.46);
    for (let j = 0; j < 4; j++) marina.cube(0x538d84, 2.50 + j * 0.80, 0.80, 11.60, 0.54, 0.62, 0.055);
    for (const x of [1.75, 5.65]) marina.cube(0xe8bd8c, x, 0.70, 10.55, 0.11, 1.50, 0.12);
    marina.cube(0xd2785b, 3.7, 1.55, 11.84, 4.21, 0.13, 2.96, -0.15);
    for (let i = 0; i < 9; i++) marina.cube(i % 2 ? 0xf7dab1 : 0xde9272, 1.87 + i * 0.457, 1.29, 10.40, 0.457, 0.16, 0.10);
    const reverseVista = marina.mesh(scene);
    reverseVista.layers.set(9);

    // Mipmapped anisotropic woven tournament net (eliminates 1px black-line moire completely!).
    const netTex = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 128);
      ctx.strokeStyle = 'rgba(20, 48, 56, 0.78)';
      ctx.lineWidth = 2.6;
      for (let x = 0; x <= 512; x += 16) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
      }
      for (let y = 0; y <= 128; y += 16) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(246, 240, 222, 0.88)';
      ctx.fillRect(0, 0, 10, 128);
      ctx.fillRect(502, 0, 10, 128);
      const tex = track(new T.CanvasTexture(c));
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.minFilter = T.LinearMipmapLinearFilter;
      return tex;
    })();
    const netPlane = new T.Mesh(
      track(new T.PlaneGeometry(6.14, 0.74)),
      track(new T.MeshBasicMaterial({ map: netTex, transparent: true, side: T.DoubleSide, depthWrite: false, alphaTest: 0.03 }))
    );
    netPlane.position.set(0, 1.165, 0);
    scene.add(netPlane);
    for (const s of [-1, 1]) {
      sports.add(round, 0x205453, s * 3.10, 0.79, 0, 0.042, 1.58, 0.042);
      sports.add(round, 0xfcdfaa, s * 3.10, 1.57, 0, 0.056, 0.085, 0.056);
      sports.rod(white, [0, 1.528, 0], [s * 3.10, 1.554, 0], 0.026);
      sports.cube(0xeb8257, s * 3.10, 0.055, 0, 0.34, 0.09, 0.42);
    }

    const paint = track(solids.clone());
    paint.onBeforeCompile = program => {
      program.vertexShader = 'varying vec3 courtLocal;\n' + program.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncourtLocal=position;');
      program.fragmentShader = 'varying vec3 courtLocal;\n' + program.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 grainCell=floor(courtLocal.xz*95.);
        float grain=fract(sin(dot(grainCell,vec2(41.53,26.79)))*1453.45)-.5;
        float distanceFade=1.-smoothstep(5.,18.,distance(cameraPosition,courtLocal));
        diffuseColor.rgb*=1.+grain*.095*distanceFade;
      `);
    };
    const floorMesh = terrain.mesh(scene), setMesh = scenery.mesh(scene), sportsMesh = sports.mesh(scene, paint);
    floorMesh.receiveShadow = setMesh.receiveShadow = sportsMesh.receiveShadow = true;
    setMesh.castShadow = sportsMesh.castShadow = true;

    // Warm string lights along the side walkways.
    const lamps = new Batch(), cables = new Batch();
    for (const side of [-1, 1]) {
      for (const z of [-8.3, -2.5, 3.3]) cables.rod(0x18363b, [side * 5.66, 0, z], [side * 5.66, 3.34, z], 0.026);
      for (let span = 0; span < 2; span++) {
        const pt = i => [side * 5.66, 3.34 - 0.42 * Math.sin(i * Math.PI / 12), -8.3 + 5.8 * (span + i / 12)];
        for (let j = 1; j <= 12; j++) {
          const p = pt(j);
          cables.rod(0x1f2c35, pt(j - 1), p, 0.011);
          const bulb = [p[0], p[1] - 0.105, p[2]];
          cables.rod(0x37313a, p, bulb, 0.017);
          lamps.orb(j % 3 ? 0xffd792 : 0xff9256, bulb[0], bulb[1], bulb[2], 0.048, 0.064, 0.048);
        }
      }
    }
    cables.mesh(scene);
    lamps.mesh(scene, track(new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(5.4, 3.7, 2.55) })));

    // Subtle warm golden-hour sheen skimming the rich tournament-teal court (never washing out court saturation).
    const floorLight = `
      if(courtLocal.y<.035){
        vec3 V=normalize(cameraPosition-courtLocal);
        float spec=pow(max(0.,dot(reflect(-V,vec3(0.,1.,0.)),normalize(vec3(-.38,.34,-1.)))),52.);
        float stripe=sin(1.7*courtLocal.z+.4*sin(4.*courtLocal.x))*.5+.5;
        float corner=1.-smoothstep(2.4,4.85,abs(courtLocal.x));
        outgoingLight*=mix(.76,1.,corner);
        outgoingLight+=vec3(.19,.085,.032)*spec*(.75+.16*stripe+.22*grain);
      }
    `;
    paint.onBeforeCompile = ((base) => program => {
      base(program);
      program.fragmentShader = program.fragmentShader.replace("#include <opaque_fragment>", floorLight + "\n#include <opaque_fragment>");
    })(paint.onBeforeCompile);

    // Subtle calm coastal breeze sways only the upper palm fronds (zero peripheral flicker).
    const breeze = track(solids.clone());
    breeze.onBeforeCompile = program => {
      program.uniforms.breezeTime = clockUniform;
      program.vertexShader = "uniform float breezeTime;\n" + program.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float leaf=smoothstep(3.8,6.6,position.y)*(1.-smoothstep(9.5,13.,abs(position.z)));
        transformed.x+=leaf*(.028*sin(breezeTime*.85+position.z*.45)+.010*sin(position.x*1.6+breezeTime*1.3));
        transformed.y+=leaf*.014*cos(position.z*1.4+breezeTime*1.0);
      `);
    };
    setMesh.material = breeze;

    function canvasTexture(w, h, draw) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'));
      const texture = track(new T.CanvasTexture(c));
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return texture;
    }
    const placard = canvasTexture(768, 128, ctx => {
      ctx.fillStyle = '#1b5f5d'; ctx.fillRect(0, 0, 768, 128);
      ctx.fillStyle = '#fff1d0';
      ctx.font = '800 65px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TIDELINE CLUB', 402, 65);
      for (let j = 0; j < 3; j++) {
        const x = 45 + j * 16; ctx.beginPath(); ctx.moveTo(x, 88); ctx.lineTo(x + 17, 42); ctx.lineTo(x + 25, 42); ctx.lineTo(x + 8, 88); ctx.fill();
      }
    });
    const signGeo = track(new T.PlaneGeometry(2.90, 0.485)), signMat = track(new T.MeshBasicMaterial({ map: placard }));
    for (const side of [-1, 1]) {
      for (const z of [-4.8, 3.1]) {
        const sign = new T.Mesh(signGeo, signMat);
        sign.position.set(side * 5.23, 0.40, z);
        sign.rotation.y = -side * Math.PI / 2;
        scene.add(sign);
      }
    }

    const shadowTexture = canvasTexture(96, 96, ctx => {
      const grad = ctx.createRadialGradient(48, 48, 1, 48, 48, 47);
      grad.addColorStop(0, 'rgba(12,38,44,.72)'); grad.addColorStop(0.45, 'rgba(15,46,48,.36)'); grad.addColorStop(1, 'rgba(15,46,48,0)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 96, 96);
    });
    const shadowGeometry = track(new T.PlaneGeometry(1, 1));
    function shadow(opacity) {
      const m = track(new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -1 }));
      const blob = new T.Mesh(shadowGeometry, m); blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; scene.add(blob); return blob;
    }

    // Pro isometric carbon badminton racket with Y-throat, slim shaft, overgrip, and fine stringbed.
    const stringMat = track(new T.LineBasicMaterial({ color: 0xf4f0dd, transparent: true, opacity: 0.72 }));
    function racket(parent, frameColor, mat = charMat) {
      const g = group(parent);
      const b = new Batch();
      // Wrapped athletic grip + end cap + wooden cone.
      b.taper(0x233339, [0, -0.055, 0], [0, -0.032, 0], 0.027, 0.024, 10);
      b.taper(0x2d4347, [0, -0.032, 0], [0, 0.125, 0], 0.023, 0.020, 10);
      // Grip wrap rings.
      for (let w = 0; w < 5; w++) {
        const wy = -0.01 + w * 0.028;
        b.taper(0x3f5b60, [0, wy, 0], [0, wy + 0.010, 0], 0.0235 - w * 0.0005, 0.0225 - w * 0.0005, 10);
      }
      b.taper(0x1f292e, [0, 0.125, 0], [0, 0.175, 0], 0.020, 0.010, 10);
      // Ultra-slim carbon shaft.
      b.taper(0x2b333a, [0, 0.172, 0], [0, 0.395, 0], 0.0095, 0.0085, 8);
      // Sculpted Y-throat / T-joint into isometric oval carbon frame.
      b.taper(0x1c252b, [0, 0.375, 0], [0, 0.415, 0], 0.012, 0.016, 8);
      const segs = 22;
      const rx = 0.156, ry = 0.192, cy = 0.592;
      const rimPt = k => {
        const a = (k / segs) * Math.PI * 2;
        // Subtle isometric squaring at the top corners.
        const sx = Math.cos(a), sy = Math.sin(a);
        const iso = 1 + 0.045 * Math.pow(Math.sin(2 * a), 2);
        return [sx * rx * iso, cy + sy * ry * iso, 0];
      };
      for (let k = 0; k < segs; k++) {
        const p0 = rimPt(k), p1 = rimPt(k + 1);
        const ang = (k / segs) * Math.PI * 2;
        const accentZone = (ang > 0.35 && ang < 1.15) || (ang > 2.0 && ang < 2.8);
        const col = accentZone ? frameColor : (ang > 4.2 && ang < 5.2 ? 0x202b32 : 0x2f3b44);
        b.rod(col, p0, p1, 0.0105, round);
      }
      const frameMesh = b.mesh(g, mat);
      // Fine high-tension stringbed using crisp LineSegments.
      const sPts = [];
      for (let j = -5; j <= 5; j++) {
        const u = j * 0.0265;
        const spanY = Math.sqrt(Math.max(0, 1 - (u / rx) ** 2)) * (ry - 0.008);
        if (spanY > 0.02) sPts.push(u, cy - spanY, 0, u, cy + spanY, 0);
      }
      for (let j = -6; j <= 6; j++) {
        const v = j * 0.027;
        const spanX = Math.sqrt(Math.max(0, 1 - (v / ry) ** 2)) * (rx - 0.008);
        if (spanX > 0.02) sPts.push(-spanX, cy + v, 0, spanX, cy + v, 0);
      }
      const sGeo = track(new T.BufferGeometry());
      sGeo.setAttribute('position', new T.Float32BufferAttribute(sPts, 3));
      const strings = new T.LineSegments(sGeo, stringMat);
      g.add(strings);
      return { group: g, frameMesh, strings };
    }

    // Tailored athletic jersey with contoured shoulders, waist taper, V-collar, and clean chevron stripes (no blocky back bars).
    function jersey(b, shirt, accent, trim) {
      const rings = [
        [-0.08, 0.168, 0.122],
        [0.02, 0.172, 0.126],
        [0.14, 0.198, 0.138],
        [0.26, 0.236, 0.145],
        [0.34, 0.205, 0.128],
        [0.38, 0.118, 0.098]
      ];
      const segs = 16;
      for (let j = 0; j < rings.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const rp = (r, k) => {
            const a = (k / segs) * Math.PI * 2;
            return [Math.cos(a) * r[1], r[0], Math.sin(a) * r[2]];
          };
          const a = rp(rings[j], i), c = rp(rings[j], i + 1);
          const d = rp(rings[j + 1], i), e = rp(rings[j + 1], i + 1);
          // Breathable side panels + crisp front chest accent (keep upper back clean for the chevron emblem).
          const sidePanel = (i === 0 || i === 15 || i === 7 || i === 8) && j < 3;
          const chestBand = j === 3 && (i >= 11 && i <= 13);
          const col = sidePanel ? trim : chestBand ? accent : shirt;
          b.tri(col, a, d, c);
          b.tri(col, c, d, e);
        }
      }
    }

    const collarTorus = track(new T.TorusGeometry(0.105, 0.018, 7, 22));
    // Athletic badminton player: sleek proportions, tapered limbs, court sneakers, sculpted hair/ponytail/visor.
    function athlete(near, partner = false) {
      const actor = group(scene), pelvis = group(actor), spine = group(pelvis), neck = group(spine);
      const shirt = near ? (partner ? 0xe69f3e : 0xde5c44) : (partner ? 0x2f877f : 0x2b5775);
      const accent = near ? 0xffe4a3 : 0x8be6d5;
      const trim = near ? (partner ? 0x243b52 : 0xfff0d4) : 0x1b374a;
      const shorts = near ? 0x1f4954 : 0x203b4f;
      const skin = near ? 0xc98f69 : 0xe3b286;
      const hairCol = near ? (partner ? 0x3b2c22 : 0x3a2a23) : (partner ? 0x2b2824 : 0x4b3d30);
      const seatBand = near ? (partner ? 0xffdc77 : 0xff9b74) : (partner ? 0x86e1ae : 0x78d4ff);
      const shadowBlob = shadow(0.82);

      pelvis.position.y = 0.88;
      spine.position.y = 0.09;

      // Tailored athletic shorts pelvis.
      let b = new Batch();
      b.taper(shorts, [0, -0.08, 0], [0, 0.075, 0], 0.175, 0.168, 14);
      b.taper(trim, [0, 0.055, 0], [0, 0.085, 0], 0.171, 0.170, 14); // waistband
      b.mesh(pelvis, charMat);

      // Athletic torso & V-neck collar.
      b = new Batch();
      jersey(b, shirt, accent, trim);
      b.add(collarTorus, accent, 0, 0.372, 0, 1, 1, 1, Math.PI / 2);
      b.taper(skin, [0, 0.36, 0], [0, 0.475, 0], 0.076, 0.068, 10);
      // Clean athletic angled chevron emblem on upper back (sleek, never two ugly vertical blocks).
      b.tri(accent, [-0.08, 0.25, 0.146], [0, 0.20, 0.149], [-0.08, 0.215, 0.147]);
      b.tri(accent, [0.08, 0.25, 0.146], [0.08, 0.215, 0.147], [0, 0.20, 0.149]);
      b.tri(accent, [0, 0.20, 0.149], [0, 0.165, 0.148], [-0.08, 0.215, 0.147]);
      b.tri(accent, [0, 0.20, 0.149], [0.08, 0.215, 0.147], [0, 0.165, 0.148]);
      b.mesh(spine, charMat);

      // Proportioned head, expressive face, sculpted hair + dynamic ponytail (near) or athletic visor (far).
      neck.position.y = 0.485;
      b = new Batch();
      b.orb(skin, 0, 0.105, -0.01, 0.176, 0.194, 0.170, fineBall);
      // Subtle jaw taper & ears.
      b.orb(skin, 0, 0.032, -0.025, 0.115, 0.078, 0.118);
      for (const k of [-1, 1]) {
        b.orb(skin, k * 0.174, 0.102, -0.005, 0.032, 0.048, 0.032);
        // Eyes with subtle crisp gaze & athletic brows.
        b.orb(0x282422, k * 0.062, 0.118, -0.165, 0.018, 0.022, 0.012);
        b.orb(0xffffff, k * 0.056, 0.124, -0.173, 0.006, 0.006, 0.006);
        b.cube(hairCol, k * 0.064, 0.156, -0.160, 0.048, 0.011, 0.012, 0, 0, k * 0.08);
      }
      b.orb(skin, 0, 0.085, -0.176, 0.024, 0.028, 0.020); // nose
      // Sculpted layered hair crown & back sweep.
      b.orb(hairCol, 0, 0.188, 0.015, 0.186, 0.132, 0.182, fineBall);
      b.orb(hairCol, 0, 0.125, 0.112, 0.166, 0.142, 0.085, fineBall);
      for (let i = 0; i < 5; i++) {
        b.orb(hairCol, -0.108 + i * 0.054, 0.196, -0.108 + Math.abs(i - 2) * 0.012, 0.054, 0.046, 0.046);
      }
      // Headband or athletic visor.
      const bandCol = near ? accent : 0xf4efe0;
      b.taper(bandCol, [0, 0.165, -0.002], [0, 0.205, -0.002], 0.183, 0.178, 16);
      if (!near) {
        // Curved athletic visor brim + crown strap.
        b.orb(0xf7f2e3, 0, 0.174, -0.168, 0.162, 0.018, 0.115);
        b.orb(shirt, 0, 0.167, -0.162, 0.154, 0.012, 0.102);
      }
      b.mesh(neck, charMat);

      // Articulated dynamic ponytail for near players (bounces with split-step and swings!).
      let ponytail = null;
      if (near) {
        ponytail = group(neck);
        ponytail.position.set(0, 0.135, 0.172);
        const pb = new Batch();
        pb.orb(seatBand, 0, 0, -0.01, 0.052, 0.046, 0.042);
        pb.taper(hairCol, [0, 0, 0.01], [0, -0.085, 0.095], 0.044, 0.068, 10);
        pb.taper(hairCol, [0, -0.085, 0.095], [0, -0.22, 0.135], 0.066, 0.022, 10);
        pb.mesh(ponytail, charMat);
      }

      // Tapered athletic legs, ribbed socks, and sculpted badminton court shoes.
      const legs = [], arms = [];
      for (const side of [-1, 1]) {
        const hip = group(pelvis), knee = group(hip);
        hip.position.set(side * 0.108, -0.075, 0);
        knee.position.set(0, -0.34, -0.018);

        b = new Batch();
        b.taper(shorts, [0, 0.02, 0], [0, -0.165, -0.008], 0.098, 0.086, 10);
        b.taper(accent, [side * 0.086, 0.0, 0], [side * 0.082, -0.155, -0.008], 0.014, 0.012, 6);
        b.taper(skin, [0, -0.15, -0.008], [0, -0.34, -0.018], 0.076, 0.060, 10);
        b.orb(skin, 0, -0.34, -0.018, 0.058, 0.058, 0.058);
        b.mesh(hip, charMat);

        b = new Batch();
        // Tapered calf + ribbed crew sock with twin stripes + sculpted court sneaker.
        b.taper(skin, [0, 0, 0], [0, -0.21, 0.018], 0.058, 0.044, 10);
        b.taper(0xf7f1e0, [0, -0.185, 0.016], [0, -0.345, 0.020], 0.048, 0.043, 10);
        b.taper(shirt, [0, -0.205, 0.016], [0, -0.222, 0.017], 0.050, 0.049, 10);
        b.taper(accent, [0, -0.232, 0.017], [0, -0.244, 0.018], 0.049, 0.048, 10);
        // Sculpted athletic sneaker (heel, curved toe box, midsole, gum rubber sole).
        b.orb(0xf7f2e4, 0, -0.378, -0.032, 0.066, 0.052, 0.135);
        b.orb(shirt, 0, -0.370, 0.032, 0.058, 0.048, 0.055); // heel counter
        b.cube(accent, side * 0.062, -0.375, -0.038, 0.010, 0.016, 0.088, 0, 0, 0.15);
        b.cube(0xffffff, 0, -0.408, -0.036, 0.132, 0.026, 0.252); // cushioned midsole
        b.cube(0xc98a4a, 0, -0.425, -0.036, 0.134, 0.014, 0.254); // non-marking gum outsole
        b.mesh(knee, charMat);
        legs.push({ hip, knee, side });

        // Smooth tapered athletic arm (no bulbous shoulder ball!).
        const shoulder = group(spine), elbow = group(shoulder), hand = group(elbow);
        shoulder.position.set(side * 0.222, 0.305, -0.004);
        const prox = [side * 0.062, -0.255, -0.014];
        const dist = [side * 0.025, -0.132, -0.178];
        elbow.position.set(prox[0], prox[1], prox[2]);
        hand.position.set(dist[0], dist[1], dist[2]);

        b = new Batch();
        // Smooth athletic sleeve blended into torso + tapered upper arm.
        b.taper(shirt, [0, 0.025, 0], [side * 0.034, -0.115, -0.006], 0.078, 0.068, 10);
        b.orb(shirt, 0, 0.010, 0, 0.075, 0.070, 0.072);
        b.taper(accent, [side * 0.030, -0.105, -0.006], [side * 0.036, -0.122, -0.007], 0.069, 0.067, 10);
        b.taper(skin, [side * 0.032, -0.112, -0.006], prox, 0.056, 0.048, 10);
        b.orb(skin, prox[0], prox[1], prox[2], 0.047, 0.047, 0.047);
        b.mesh(shoulder, charMat);

        b = new Batch();
        b.taper(skin, [0, 0, 0], dist, 0.047, 0.038, 10);
        // Seat-colored athletic wristband.
        b.taper(seatBand, [dist[0] * 0.66, dist[1] * 0.66, dist[2] * 0.66], [dist[0] * 0.84, dist[1] * 0.84, dist[2] * 0.84], 0.045, 0.044, 10);
        b.orb(skin, dist[0], dist[1], dist[2], 0.046, 0.050, 0.046);
        b.mesh(elbow, charMat);

        if (side === 1) {
          hand.rotation.z = -0.62;
          hand.rotation.x = -0.22;
          racket(hand, near ? 0xffb859 : 0x7be0d0, charMat);
        }
        arms.push({ shoulder, elbow, hand, side });
      }
      return { actor, pelvis, spine, neck, ponytail, legs, arms, shadow: shadowBlob, near, lastX: null, lastZ: undefined, step: 0, motion: 0, react: 0 };
    }

    const athletes = [athlete(true, false), athlete(false, false), athlete(true, true), athlete(false, true)];
    const longShadow = canvasTexture(128, 256, ctx => {
      ctx.fillStyle = "#081424";
      ctx.filter = "blur(3px)";
      for (const [x, y, a, b, r] of [[64, 42, 20, 26, 0], [64, 98, 24, 52, 0], [51, 174, 9, 68, 0.07], [77, 174, 9, 68, -0.07],
        [36, 96, 8, 30, 0.38], [92, 96, 8, 30, -0.38]]) {
        ctx.beginPath(); ctx.ellipse(x, y, a, b, r, 0, 2 * Math.PI); ctx.fill();
      }
    });
    const shadowMaterial = track(new T.MeshBasicMaterial({ map: longShadow, transparent: true, opacity: 0.42, depthWrite: false }));
    for (const a of athletes) {
      a.cast = new T.Mesh(shadowGeometry, shadowMaterial);
      a.cast.rotation.order = "YXZ";
      a.cast.rotation.set(-Math.PI / 2, Math.atan2(10, 18) + Math.PI, 0);
      a.cast.renderOrder = 1;
      scene.add(a.cast);
    }

    const clamp = T.MathUtils.clamp;
    const viewMaterial = track(charMat.clone());
    viewMaterial.onBeforeCompile = program => {
      program.vertexShader = program.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\ngl_Position.z=mix(-gl_Position.w,gl_Position.z,.08);');
    };
    const forearmGeo = track(new T.CylinderGeometry(0.068, 0.044, 1, 12));
    function courtView(ath, id) {
      const bodyLayer = 1 + id, viewLayer = 5 + id;
      ath.actor.traverse(part => part.layers.set(bodyLayer));
      ath.shadow.layers.set(bodyLayer);
      camera.layers.enable(bodyLayer);
      const eye = new T.PerspectiveCamera(74, 1, 0.045, 200);
      for (let i = 0; i < 4; i++) if (i !== id) eye.layers.enable(i + 1);
      eye.layers.enable(viewLayer);
      // Reverse vista (sailing pavilion) ONLY visible to far-side first-person eyes looking toward +z!
      if (!ath.near) eye.layers.enable(9);
      eye.rotation.order = 'YXZ';
      scene.add(eye);
      const grip = group(eye);
      const near = ath.near, frame = near ? 0xffb859 : 0x7be0d0;
      racket(grip, frame, viewMaterial);
      const hand = new Batch(), skin = near ? 0xc98f69 : 0xe3b286;
      hand.orb(skin, 0.016, 0.005, 0.012, 0.042, 0.056, 0.042);
      hand.orb(skin, -0.018, 0.032, 0.028, 0.018, 0.029, 0.022);
      hand.mesh(grip, viewMaterial);
      grip.traverse(part => part.layers.set(viewLayer));
      const armBatch = new Batch();
      armBatch.add(forearmGeo, skin, 0, 0.5, 0);
      armBatch.add(round, frame, 0, 0.09, 0, 0.054, 0.068, 0.054);
      const arm = armBatch.mesh(eye, viewMaterial);
      arm.layers.set(viewLayer);
      return { id, athlete: ath, eye, grip, arm, sign: near ? 1 : -1, yaw: 0, pitch: 0, initialized: false, rect: new T.Vector4() };
    }
    const views = athletes.map(courtView);
    scene.matrixWorldAutoUpdate = false;
    let viewsUsed = 1;

    function sizeCourtViews() {
      const ratio = renderer.getPixelRatio(), w = canvas.width, h = canvas.height;
      const splitX = Math.floor(w / 2), splitY = Math.floor(h / 2), grid = viewsUsed > 2;
      for (const [i, v] of views.entries()) {
        const left = i % 2 === 0, top = i < 2, px = left ? 0 : splitX, py = grid && top ? splitY : 0;
        const width = left ? splitX : w - splitX, height = grid ? (top ? h - splitY : splitY) : h;
        v.eye.aspect = Math.max(1, width) / Math.max(1, height);
        v.eye.fov = clamp(T.MathUtils.radToDeg(2 * Math.atan(Math.tan(0.51) / v.eye.aspect)), 70, 98);
        v.eye.updateProjectionMatrix();
        const css = n => (n + 0.001) / ratio;
        v.rect.set(css(px), css(py), css(width), css(height));
      }
    }

    function followShuttle(v, state, dt) {
      const { eye, athlete: ath, sign } = v;
      const body = ath.actor.position;
      eye.position.set(body.x, 1.56 + body.y * 0.23, body.z + sign * 0.41);
      const restYaw = Math.atan2(-sign * body.x, 9), restPitch = -0.066;
      const halfY = T.MathUtils.degToRad(eye.fov) * 0.5;
      const halfX = Math.atan(Math.tan(halfY) * eye.aspect);
      const p = state.ball;
      let targetYaw = restYaw, targetPitch = restPitch;
      const tracking = Boolean(p);
      if (tracking) {
        const dx = sign * (p.x - eye.position.x), forward = sign * (eye.position.z - p.z);
        targetYaw = clamp(Math.atan2(dx, Math.max(0.015, forward)), -1.36, 1.36);
        targetPitch = Math.atan2(p.y - eye.position.y, Math.hypot(dx, forward));
      }
      const turn = 1 - Math.exp(-dt * 9.5);
      function gaze(current, rest, tgt, halfFov) {
        const bias = tgt - rest;
        const desired = tgt - clamp(bias * 0.55, -0.33 * halfFov, 0.33 * halfFov);
        const eased = v.initialized ? T.MathUtils.lerp(current, desired, turn) : desired;
        return tracking ? clamp(eased, tgt - halfFov * 0.62, tgt + halfFov * 0.62) : eased;
      }
      v.yaw = gaze(v.yaw, restYaw, targetYaw, halfX);
      v.pitch = gaze(v.pitch, restPitch, targetPitch, halfY);
      eye.rotation.set(v.pitch, (sign < 0 ? Math.PI : 0) - v.yaw, 0, 'YXZ');
      v.initialized = true;
      const swing = clamp(state.players[v.id].swing, 0, 1);
      const cross = Math.sin(swing * Math.PI), reach = Math.sin(swing * 2.07);
      const depth = 0.93, height = depth * Math.tan(halfY), width = depth * Math.tan(halfX);
      const gripScale = Math.min(0.94, 1.04 * height, 1.25 * width);
      v.grip.position.set(width * (0.57 - 0.62 * cross), height * (-0.77 + 0.46 * reach), -depth);
      v.grip.rotation.set(-0.43 - 0.47 * reach, -0.31 - 0.31 * cross, 0.19 + 0.92 * cross - 0.34 * swing);
      v.grip.scale.setScalar(gripScale);
      const athleteState = state.players[v.id], impact = athleteState.impact;
      const age = impact ? state.clock - impact.at : 1;
      const reaching = age < 0.25 ? 1 - T.MathUtils.smoothstep(age, 0.055, 0.25) :
        state.phase === "flight" && state.receiver === v.id ? 0.64 * T.MathUtils.smoothstep(state.flight.t, 0.48, 0.75) : 0;
      if (reaching > 0) {
        const contact = age < 0.25 ? impact : state.ball;
        const at = target.set(contact.x, contact.y, contact.z);
        eye.worldToLocal(at);
        shift.set(0, 0.59 * gripScale, 0).applyQuaternion(v.grip.quaternion);
        at.sub(shift); v.grip.position.lerp(at, reaching);
      }
      const wrist = v.arm.position.set(0.025, -0.022, 0.018).multiplyScalar(gripScale)
        .applyQuaternion(v.grip.quaternion).add(v.grip.position);
      const bone = direction.set(width * 0.78, -height * 0.93, -depth * 0.30).sub(wrist);
      const length = bone.length();
      v.arm.scale.set(gripScale, length, gripScale);
      v.arm.quaternion.setFromUnitVectors(axisY, bone.normalize());
    }

    function animatePerson(a, x, z, swing, clock, dt, ready, mood = 0) {
      const near = a.near;
      const speed = a.lastX === null ? 0 : clamp((x - a.lastX) / Math.max(dt, 0.001), -5, 5);
      const forward = a.lastZ === undefined ? 0 : (z - a.lastZ) / Math.max(dt, 0.001);
      a.lastX = x; a.lastZ = z;
      a.motion += (Math.min(1, Math.hypot(speed, forward) / 4.8) - a.motion) * (1 - Math.exp(-dt * 12));
      a.step += dt * (3.2 + a.motion * 13.5);
      const celeb = mood > 0 ? Math.abs(Math.sin(clock * 7.5)) * mood : 0;
      const bob = 0.008 * Math.sin(clock * 4.2) + Math.abs(Math.sin(a.step)) * 0.036 * a.motion + celeb * 0.14;
      const amount = clamp(swing || 0, 0, 1);
      const drive = Math.sin(amount * Math.PI);
      const reach = amount * (0.78 + 0.22 * Math.sin(amount * Math.PI));

      a.actor.position.set(x, bob, z);
      a.actor.rotation.y = (near ? 0 : Math.PI) + (near ? -1 : 1) * (0.10 + 0.06 * speed) + 0.68 * drive;
      a.pelvis.position.set(0, 0.86 - 0.032 * (ready ? 1 : 0) + 0.045 * drive, 0);
      a.spine.rotation.x = 0.095 + 0.09 * a.motion - 0.16 * reach + (mood < 0 ? 0.16 * (-mood) : 0);
      a.spine.rotation.z = (near ? 1 : -1) * speed * 0.028 + 0.18 * drive;
      a.neck.rotation.y = -0.30 * drive;
      a.neck.rotation.x = -0.10 + 0.06 * Math.sin(clock * 2.5) + (mood < 0 ? 0.18 * (-mood) : -0.06 * celeb);
      if (a.ponytail) {
        a.ponytail.rotation.x = 0.12 + 0.28 * a.motion + 0.35 * drive + 0.16 * celeb;
        a.ponytail.rotation.z = -(near ? 1 : -1) * speed * 0.09 - 0.24 * drive + 0.08 * Math.sin(clock * 4.8);
      }
      for (const limb of a.legs) {
        const walk = Math.sin(a.step) * limb.side * a.motion;
        limb.hip.rotation.x = 0.08 + 0.45 * walk + 0.15 * drive * limb.side + (ready ? 0.08 : 0);
        limb.hip.rotation.z = limb.side * (0.11 + (ready ? 0.04 : 0)) - 0.035 * speed;
        limb.knee.rotation.x = -0.12 - 0.38 * Math.max(0, walk) - 0.14 * (ready ? 1 : 0);
      }
      const left = a.arms[0], right = a.arms[1];
      left.shoulder.rotation.x = 0.18 - 0.38 * Math.sin(a.step) * a.motion + 0.78 * drive + (mood > 0 ? 1.8 * mood : 0);
      left.shoulder.rotation.z = -0.22 - 0.40 * drive - (mood > 0 ? 0.35 * mood : 0);
      right.shoulder.rotation.y = 0; right.elbow.rotation.y = right.elbow.rotation.z = 0; right.hand.rotation.x = -0.22;
      right.shoulder.rotation.x = 0.46 + 0.10 * Math.sin(clock * 3.3) + 1.72 * reach + 0.46 * drive + (mood > 0 ? 1.65 * mood : 0);
      right.shoulder.rotation.z = 0.22 + 0.94 * reach - 0.82 * drive;
      right.elbow.rotation.x = 0.34 + 0.48 * reach - 0.32 * drive + (mood > 0 ? 0.65 * mood : 0);
      right.hand.rotation.z = -0.62 + 0.88 * drive - 0.40 * reach;
      right.hand.rotation.y = -0.34 + 0.96 * drive;
      a.shadow.position.set(x + 0.055, 0.042, z + 0.035);
      a.shadow.scale.set(1.12, 0.70, 1);
      a.cast.position.set(x + 0.56, 0.038, z + 1.06);
      a.cast.scale.set(1.10, 2.86 + 0.12 * drive, 1);
    }

    const origin = new T.Vector3(), target = new T.Vector3(), wristTarget = new T.Vector3(), elbowTarget = new T.Vector3();
    const reachDir = new T.Vector3(), flex = new T.Vector3(), shift = new T.Vector3(), jointPos = new T.Vector3();
    const localDir = new T.Vector3(), desired = new T.Vector3(), q = new T.Quaternion(), parentQ = new T.Quaternion(), worldQ = new T.Quaternion();
    const racketAxis = new T.Vector3(0, 1, 0);
    function aimJoint(joint, axis, pt, amount) {
      joint.getWorldPosition(jointPos); joint.getWorldQuaternion(worldQ);
      desired.subVectors(pt, jointPos).normalize();
      localDir.copy(axis).normalize().applyQuaternion(worldQ);
      q.setFromUnitVectors(localDir, desired).multiply(worldQ);
      joint.parent.getWorldQuaternion(parentQ); q.premultiply(parentQ.invert());
      joint.quaternion.slerp(q, amount);
    }
    function reachShuttle(a, p, state) {
      const impact = p.impact, age = impact ? state.clock - impact.at : 1;
      const receiving = state.phase === "flight" && state.receiver === p.id && state.flight.t > 0.48;
      const weight = age < 0.25 ? 1 - T.MathUtils.smoothstep(age, 0.055, 0.25) :
        receiving ? 0.74 * T.MathUtils.smoothstep(state.flight.t, 0.48, 0.75) : 0;
      if (weight <= 0) return;
      const pt = age < 0.25 ? impact : state.ball;
      const arm = a.arms[1]; arm.shoulder.getWorldPosition(origin);
      target.set(pt.x, pt.y, pt.z);
      reachDir.subVectors(target, origin);
      const distance = reachDir.length(); reachDir.normalize();
      const lunge = Math.min(0.40, Math.max(0, distance - 1.03)) * weight;
      a.actor.getWorldQuaternion(parentQ);
      shift.copy(reachDir).multiplyScalar(lunge).applyQuaternion(parentQ.invert());
      a.pelvis.position.add(shift); arm.shoulder.getWorldPosition(origin);
      wristTarget.copy(target).addScaledVector(reachDir, -0.59);
      reachDir.subVectors(wristTarget, origin);
      const upper = arm.elbow.position.length(), lower = arm.hand.position.length();
      const span = clamp(reachDir.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
      reachDir.normalize(); wristTarget.copy(origin).addScaledVector(reachDir, span);
      flex.set(a.near ? 1 : -1, -0.45, 0.2).addScaledVector(reachDir, -flex.dot(reachDir)).normalize();
      const along = (upper * upper - lower * lower + span * span) / (2 * span);
      elbowTarget.copy(origin).addScaledVector(reachDir, along).addScaledVector(flex, Math.sqrt(Math.max(0, upper * upper - along * along)));
      aimJoint(arm.shoulder, arm.elbow.position, elbowTarget, weight);
      aimJoint(arm.elbow, arm.hand.position, wristTarget, weight);
      aimJoint(arm.hand, racketAxis, target, weight);
    }

    // Authentic 16-feather goose-feather shuttlecock with stitched bands, teal cork tape, and clean cork tip (no blinding orb!).
    const shuttle = group(scene);
    const shuttleSpin = group(shuttle);
    const shuttleMat = track(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    const shuttleBatch = new Batch();
    // Rounded cork nose + leather dome + teal/gold tape collar.
    shuttleBatch.orb(0xf7ead0, 0, -0.074, 0, 0.056, 0.068, 0.056, fineBall);
    shuttleBatch.taper(0x1f766f, [0, -0.048, 0], [0, -0.022, 0], 0.058, 0.059, 14);
    shuttleBatch.taper(0xffc96b, [0, -0.022, 0], [0, -0.012, 0], 0.059, 0.060, 14);
    // 16 overlapping feathered blades + fine rachis stems + twin cotton stitch rings.
    const feathers = 16;
    for (let i = 0; i < feathers; i++) {
      const a = (i / feathers) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const v = (r, h, l) => [r * ca - l * sa, h, r * sa + l * ca];
      const base = v(0.048, -0.016, 0);
      const mid = v(0.088, 0.082, -0.006);
      const tip = v(0.130, 0.172, 0.005);
      const lf = v(0.128, 0.156, -0.026);
      const rt = v(0.126, 0.150, 0.030);
      const fCol = i % 2 === 0 ? 0xffffff : 0xf7f1e0;
      const spineCol = 0xe8dec6;
      shuttleBatch.rod(spineCol, base, tip, 0.0042, round);
      shuttleBatch.tri(fCol, base, lf, mid);
      shuttleBatch.tri(fCol, base, mid, rt);
      shuttleBatch.tri(fCol, mid, lf, tip);
      shuttleBatch.tri(fCol, mid, tip, rt);
      // Twin woven thread rings tying the feathers.
      const aNext = ((i + 1) / feathers) * Math.PI * 2;
      const vN = (r, h) => [r * Math.cos(aNext), h, r * Math.sin(aNext)];
      shuttleBatch.rod(0xd6ccb6, v(0.068, 0.036, 0), vN(0.068, 0.036), 0.0032, round);
      shuttleBatch.rod(0xd6ccb6, v(0.088, 0.082, 0), vN(0.088, 0.082), 0.0030, round);
    }
    shuttleBatch.mesh(shuttleSpin, shuttleMat);
    shuttleSpin.scale.setScalar(0.80);

    // Subtle crisp readability halo (tiny compared to old blinding orb so the real 16-feather shuttle is always star!).
    const glowTexture = canvasTexture(96, 96, ctx => {
      const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
      g.addColorStop(0, 'rgba(255,248,214,.42)');
      g.addColorStop(0.32, 'rgba(255,222,148,.22)');
      g.addColorStop(0.68, 'rgba(255,196,112,.06)');
      g.addColorStop(1, 'rgba(255,196,112,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 96);
    });
    const glowMaterial = track(new T.SpriteMaterial({ map: glowTexture, transparent: true, opacity: 0.45, depthWrite: false }));
    const glow = new T.Sprite(glowMaterial);
    glow.scale.set(0.32, 0.32, 1);
    scene.add(glow);

    const ballShadow = shadow(0.76);
    const landRing = new T.Mesh(
      track(new T.RingGeometry(0.24, 0.285, 48)),
      track(new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }))
    );
    landRing.rotation.x = -Math.PI / 2;
    scene.add(landRing);

    // Crisp tapered aerodynamic arc ribbon (subtler on clears, fiery gold-coral on smashes).
    const trailLength = 16, trailPositions = new Float32Array(trailLength * 2 * 3);
    const path = [], trailGeo = track(new T.BufferGeometry()), indices = [], trailColors = [];
    for (let i = 0; i < trailLength; i++) {
      const c = new T.Color(0xfff5d4).lerp(new T.Color(0xea985c), i / (trailLength - 1));
      trailColors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i < trailLength - 1) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const trailAttr = new T.BufferAttribute(trailPositions, 3).setUsage(T.DynamicDrawUsage);
    trailGeo.setAttribute('position', trailAttr);
    trailGeo.setAttribute('color', new T.Float32BufferAttribute(trailColors, 3));
    trailGeo.setIndex(indices);
    const trailMat = track(new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.35, 0.95), vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false }));
    const ribbon = new T.Mesh(trailGeo, trailMat);
    ribbon.frustumCulled = false;
    scene.add(ribbon);

    // Clean shockwave ring + crisp glint sparks on racket contact (never covering the player).
    const pulseGroup = group(scene);
    const pulseRing = new T.Mesh(
      track(new T.RingGeometry(0.18, 0.24, 32)),
      track(new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.2, 1.25), side: T.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }))
    );
    pulseGroup.add(pulseRing);
    const glints = new Batch();
    for (let i = 0; i < 24; i++) {
      const a = i * 2.39996, r = 0.14 + 0.65 * Math.sqrt((i * 11 % 24) / 24);
      const gx = r * Math.cos(a), gy = r * Math.sin(a), gz = 0.34 * Math.sin(i * 9.1);
      const sz = 0.010 + 0.012 * (i % 3) / 2;
      glints.tri(i % 2 ? 0xaafbff : 0xffd17a, [gx - sz, gy, gz], [gx, gy + sz * 1.5, gz], [gx * 1.12 + sz, gy * 1.12, gz]);
    }
    const burstMat = track(new T.MeshBasicMaterial({
      color: new T.Color(2.6, 1.9, 1.1), vertexColors: true,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    }));
    const burst = glints.mesh(scene, burstMat);

    const up = vec(0, 1, 0), velocity = vec(0, 0, 0), prevBall = vec(0, 0, 0), targetRot = new T.Quaternion();
    const fromCamera = vec(0, 0, 0), sideVector = vec(0, 0, 0), direction = vec(0, 0, 0);
    let prevValid = false, lastHit = 0, pulseAge = 1, lastPhase = '', time = 0, viewW = 0, viewH = 0, cheerEnergy = 0, lastSmash = false;

    function applyMatchCamera(w, h) {
      const aspect = w / h, narrow = Math.max(0, 1.25 - aspect);
      camera.aspect = aspect;
      // Closer, cleaner court framing so the far opponent is ~40% larger and crystal-clear for shot anticipation!
      camera.fov = 43.5 + narrow * 8.5;
      camera.position.set(
        0.38 * (1 - 0.72 * narrow),
        4.55 + narrow * 1.72,
        11.45 + narrow * 5.85 + Math.max(0, 0.62 - aspect) * 7.6
      );
      camera.lookAt(0, 1.18 + narrow * 0.14, -1.10);
      camera.updateProjectionMatrix();
    }

    function resize() {
      const w = Math.max(1, canvas.clientWidth || canvas.width);
      const h = Math.max(1, canvas.clientHeight || canvas.height);
      if (w === viewW && h === viewH) return;
      viewW = w; viewH = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.85, Math.sqrt(2600000 / (w * h))));
      renderer.setSize(w, h, false);
      applyMatchCamera(w, h);
      sizeCourtViews();
    }

    function updateCrowd(dt, clock, ballPos, cheering) {
      const targetCheer = cheering ? 1 : 0;
      cheerEnergy += (targetCheer - cheerEnergy) * (1 - Math.exp(-dt * (cheering ? 5 : 2.8)));
      for (const fan of crowdActors) {
        const bounce = cheerEnergy > 0.05 ? Math.abs(Math.sin(clock * 4.2 + fan.phase)) * 0.055 * cheerEnergy : 0;
        const sway = Math.sin(clock * 0.65 + fan.phase) * 0.009;
        fan.group.position.y = fan.baseY + bounce;
        fan.group.rotation.x = fan.lean + sway - cheerEnergy * 0.03;
        let trackYaw = 0;
        if (ballPos) trackYaw = clamp(ballPos.z * 0.022 * fan.side, -0.14, 0.14);
        fan.group.rotation.y = fan.baseYaw + trackYaw;
        const cheerUp = cheerEnergy > 0.28;
        fan.cheerArms.visible = cheerUp;
        if (fan.restArms) fan.restArms.visible = !cheerUp;
        if (cheerUp) {
          fan.cheerArms.rotation.z = Math.sin(clock * 5.2 + fan.phase) * 0.065;
        }
      }
    }

    function updateShuttle(state, dt, clock) {
      const active = Boolean(state.ball);
      shuttle.visible = glow.visible = ballShadow.visible = active;
      const landing = state.phase === "point" || state.phase === "over";
      landRing.visible = active && (landing || state.phase === "flight" && state.ready);
      if (!active) { ribbon.visible = false; path.length = 0; prevValid = false; return; }
      const p = state.ball;
      shuttle.position.set(p.x, p.y, p.z);
      glow.position.copy(shuttle.position);
      const flight = state.phase === 'flight';
      if (prevValid) velocity.subVectors(shuttle.position, prevBall);
      if (!flight || !prevValid || lastPhase !== state.phase || velocity.lengthSq() > 5.5) path.length = 0;
      if (flight && prevValid && velocity.lengthSq() > 0.000002) {
        // Real aerodynamic orientation: cork leads velocity, feathers trail behind and tip steeply downward on plunge!
        targetRot.setFromUnitVectors(up, direction.copy(velocity).normalize().negate());
        shuttle.quaternion.slerp(targetRot, 1 - Math.exp(-dt * 42));
        shuttleSpin.rotation.y += dt * (11 + velocity.length() * 65);
      } else if (!flight) {
        shuttle.rotation.set(-0.34, 0, -0.18);
      }
      ballShadow.position.set(p.x + 0.025 * p.y, 0.040, p.z + 0.023 * p.y);
      ballShadow.scale.setScalar(0.32 + 0.042 * p.y);
      ballShadow.material.opacity = 0.78 / (1 + 0.13 * Math.max(0, p.y));
      if (landRing.visible) {
        const spot = landing ? state.outcome.at : p;
        landRing.position.set(spot.x, 0.046, spot.z);
        landRing.scale.setScalar(landing ? 1.24 + 0.12 * Math.sin(clock * 6) : 0.96 + 0.09 * Math.sin(clock * 16));
      }
      if (flight) {
        if (!path.length || clock - path[0].at >= 0.0085) path.unshift({ x: p.x, y: p.y, z: p.z, at: clock });
        const maxAge = lastSmash ? 0.19 : 0.135;
        while (path.length > trailLength || path.length > 1 && clock - path[path.length - 1].at > maxAge) path.pop();
      }
      ribbon.visible = flight && path.length >= 2;
      trailMat.opacity = lastSmash ? 0.78 : 0.48;
      trailMat.color.setRGB(lastSmash ? 2.8 : 1.75, lastSmash ? 1.35 : 1.35, lastSmash ? 0.72 : 0.96);
      prevBall.copy(shuttle.position); prevValid = true;
    }

    function drawView(eye, firstPerson) {
      if (ribbon.visible) {
        const halfW = lastSmash ? 0.048 : 0.032;
        for (let i = 0; i < path.length; i++) {
          const a = i === 0 ? shuttle.position : path[i], b = path[i + 1] || path[i - 1];
          direction.set(a.x - b.x, a.y - b.y, a.z - b.z); if (i === path.length - 1) direction.negate();
          fromCamera.set(eye.position.x - a.x, eye.position.y - a.y, eye.position.z - a.z);
          sideVector.crossVectors(direction, fromCamera).normalize().multiplyScalar(halfW * (1 - i / (path.length - 1)));
          trailAttr.setXYZ(i * 2, a.x + sideVector.x, a.y + sideVector.y, a.z + sideVector.z);
          trailAttr.setXYZ(i * 2 + 1, a.x - sideVector.x, a.y - sideVector.y, a.z - sideVector.z);
        }
        trailAttr.needsUpdate = true; trailGeo.setDrawRange(0, (path.length - 1) * 6);
      }
      if (pulseGroup.visible) {
        pulseGroup.quaternion.copy(eye.quaternion);
        pulseGroup.updateMatrixWorld();
      }
      if (shuttle.visible) {
        const distance = eye.position.distanceTo(shuttle.position);
        const s = firstPerson ? 0.38 + 0.85 * T.MathUtils.smoothstep(distance, 1, 5.8) : 1.36;
        shuttle.scale.setScalar(s);
        glow.scale.set(0.24 * s, 0.24 * s, 1);
        shuttle.updateMatrixWorld();
        glow.updateMatrixWorld();
      }
      lens.render(scene, eye);
    }

    // Live 3D lobby showcase: smooth golden-hour hero framing that reacts to 1P-4P mode & AI level and pre-warms all shaders!
    let lobbyTime = 0;
    function renderLobby(opts, delta) {
      const dt = Number.isFinite(delta) ? Math.max(0.001, Math.min(0.05, delta)) : 0.0167;
      time += dt;
      lobbyTime += dt;
      resize();
      waterMat.uniforms.uTime.value = time;
      const playersCount = (opts && opts.count) || 1;
      const level = (opts && opts.level) || 'shore';
      const doubles = playersCount > 2;
      const energy = level === 'swell' ? 1.35 : level === 'tide' ? 1.12 : 0.92;

      // Showcase hero athletes positioned dynamically for singles vs doubles.
      const spots = doubles
        ? [[-1.18, 3.85], [1.18, -3.85], [1.22, 2.70], [-1.22, -2.70]]
        : [[-0.55, 3.55], [0.55, -3.55], [0, 0], [0, 0]];
      for (const [i, a] of athletes.entries()) {
        const show = i < (doubles ? 4 : 2);
        a.actor.visible = a.cast.visible = a.shadow.visible = show;
        if (show) {
          const [sx, sz] = spots[i];
          const idleSway = Math.sin(lobbyTime * (1.25 * energy) + i * 1.4) * 0.26;
          const practiceSwing = i === 0 ? Math.max(0, Math.sin(lobbyTime * 0.95) - 0.72) * 3.2 : 0;
          animatePerson(a, sx + idleSway, sz, practiceSwing, time + i * 0.6, dt, true, 0);
        }
      }
      // Subtle suspended rally arc in the showcase so the golden-hour court feels immediately alive.
      const arcU = (lobbyTime * 0.42) % 1;
      const arcDir = Math.floor(lobbyTime * 0.42) % 2 === 0 ? 1 : -1;
      const bx = Math.sin(arcU * Math.PI) * 0.6 * arcDir + (arcDir > 0 ? -0.55 + 1.1 * arcU : 0.55 - 1.1 * arcU);
      const bz = arcDir > 0 ? 3.1 - 6.2 * arcU : -3.1 + 6.2 * arcU;
      const by = 1.45 + Math.sin(arcU * Math.PI) * 2.15;
      lastSmash = false;
      updateShuttle({ phase: 'flight', ready: false, ball: { x: bx, y: by, z: bz }, outcome: null }, dt, time);
      pulseGroup.visible = burst.visible = landRing.visible = false;
      updateCrowd(dt, time, { x: bx, y: by, z: bz }, false);

      // Gentle cinematic camera sway; on portrait phones tilt lower so court & athletes frame inside the top hero window!
      const aspect = viewW / Math.max(1, viewH);
      const sway = Math.sin(lobbyTime * 0.24);
      camera.aspect = aspect;
      if (aspect < 0.9) {
        camera.fov = 48;
        camera.position.set(0.35 + sway * 0.65, 5.25 + Math.cos(lobbyTime * 0.19) * 0.15, 11.4);
        camera.lookAt(0, -2.6, -2.5);
      } else {
        camera.fov = 42;
        camera.position.set(
          (aspect > 1.25 ? 2.45 : 0.6) + sway * 1.05,
          (aspect > 1.25 ? 3.85 : 4.6) + Math.cos(lobbyTime * 0.19) * 0.22,
          (aspect > 1.25 ? 10.6 : 13.2) + Math.cos(lobbyTime * 0.21) * 0.45
        );
        camera.lookAt(aspect > 1.25 ? 1.15 : 0, 1.38, -1.65);
      }
      camera.updateProjectionMatrix();
      scene.updateMatrixWorld();
      drawView(camera, false);
    }

    function render(state, delta) {
      const dt = Number.isFinite(delta) ? Math.max(0.001, Math.min(0.06, delta)) : 0.0167;
      time += dt;
      resize();
      applyMatchCamera(viewW, viewH);
      waterMat.uniforms.uTime.value = time;
      if (viewsUsed !== state.count) { viewsUsed = state.count; sizeCourtViews(); for (const v of views) v.initialized = false; }
      const scoring = state.phase === "point" || state.phase === "over";
      const winnerSide = scoring ? state.outcome?.winner : -1;
      for (const [i, a] of athletes.entries()) {
        const p = state.players[i];
        a.actor.visible = a.cast.visible = a.shadow.visible = !!p;
        if (p) {
          const mood = scoring ? (p.side === winnerSide ? 1 : -0.8) : 0;
          animatePerson(a, p.x, p.z, p.swing, time + i * 0.56, dt, state.phase === "serve" ? i === state.serverId : state.canHit(i), mood);
          if (!scoring) reachShuttle(a, p, state);
        }
      }
      lastSmash = state.flight?.style === "扣杀";
      updateShuttle(state, dt, time);
      updateCrowd(dt, time, state.ball, scoring);

      const hit = Number(state.hit) || 0;
      if (hit > lastHit + 0.08 && state.ball) {
        pulseAge = 0;
        const at = state.players[state.flight?.hitter]?.impact || state.ball;
        pulseGroup.position.set(at.x, at.y, at.z);
      }
      pulseAge += dt;
      pulseGroup.visible = pulseAge < 0.20;
      if (pulseGroup.visible) {
        const sc = (lastSmash ? 0.72 : 0.48) + pulseAge * (lastSmash ? 4.2 : 2.9);
        pulseGroup.scale.setScalar(sc);
        pulseRing.material.opacity = Math.max(0, (1 - pulseAge / 0.20) * (lastSmash ? 0.92 : 0.68));
      }
      burst.visible = pulseAge < 0.34 && !window.MotionFilm?.reduced;
      if (burst.visible) {
        const u = pulseAge / 0.34;
        burst.position.copy(pulseGroup.position);
        burst.position.y -= u * u * 0.34;
        burst.scale.setScalar((lastSmash ? 0.22 : 0.14) + (lastSmash ? 0.85 : 0.52) * (1 - (1 - u) ** 2));
        burstMat.opacity = (1 - u) ** 1.6;
        burst.rotation.y = pulseAge * 1.15;
      }
      lastHit = hit; lastPhase = state.phase;

      if (state.duel) {
        const activeViews = views.slice(0, state.count);
        for (const v of activeViews) followShuttle(v, state, dt);
        scene.updateMatrixWorld();
        renderer.setScissorTest(true);
        if (state.count === 3) {
          const empty = views[3].rect; renderer.setScissor(empty);
          renderer.setClearColor(0x000000, 1); renderer.clear(true, true, false);
        }
        for (const v of activeViews) {
          renderer.setViewport(v.rect);
          renderer.setScissor(v.rect);
          drawView(v.eye, true);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, viewW, viewH);
        renderer.setScissor(0, 0, viewW, viewH);
      } else {
        for (const v of views) v.initialized = false;
        scene.updateMatrixWorld();
        drawView(camera, false);
      }
    }

    function dispose() {
      for (const item of objectsToDispose) item.dispose();
      sun.shadow.dispose();
      lens.dispose();
      renderer.dispose();
    }
    resize();
    return { render, renderLobby, resize, dispose };
  };
})();
