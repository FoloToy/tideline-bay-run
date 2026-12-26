(function (root) {
  "use strict";
  const T = root.THREE;
  const TAU = Math.PI * 2;

  // All models have the same grip and casting point. Batch the static pieces
  // by material so a complex crown costs only a handful of draws per player.
  function build(wand, glow) {
    const group = new T.Group();
    const id = group.userData.design = wand.design.id;
    const aura = wand.core.aura;
    const wood = new T.MeshStandardMaterial({ color: wand.wood.tone, roughness: .38 });
    const gold = new T.MeshStandardMaterial({ color: 0xf2b65a, metalness: .72, roughness: .26 });
    const silver = new T.MeshStandardMaterial({ color: 0xe0eeff, metalness: .68, roughness: .23 });
    const enamel = new T.MeshStandardMaterial({ color: 0x20294a, metalness: .48, roughness: .26 });
    const jewel = new T.MeshStandardMaterial({ color: aura, emissive: aura, emissiveIntensity: .48,
      metalness: .28, roughness: .16, flatShading: true });
    const light = new T.MeshBasicMaterial({ color: new T.Color(aura).lerp(new T.Color(0xffffff), .68) });
    const batches = new Map();
    function part(geo, mat, x, y = 0, z = 0, angle = 0) {
      geo.rotateZ(angle);
      geo.translate(x, y, z);
      if (!batches.has(mat)) batches.set(mat, []);
      batches.get(mat).push(geo);
    }
    function rod(x, length, base, end, mat, sides = 12) {
      part(new T.CylinderGeometry(end, base, length, sides), mat, x, 0, 0, -Math.PI / 2);
    }
    function facet(x, y, z, length, width, mat, angle = 0, depth = width) {
      part(new T.OctahedronGeometry(1).scale(length, width, depth), mat, x, y, z, angle);
    }
    function ring(x, y, r, width, mat, tilt = 0, roll = 0, z = 0) {
      part(new T.TorusGeometry(r, width, 7, 36).rotateY(tilt).rotateX(roll), mat, x, y, z);
    }
    function curve(points, radius, mat) {
      const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
      part(new T.TubeGeometry(path, Math.min(40, points.length * 4), radius, 7), mat, 0);
    }
    function spiral(a, b, r, turns, phase, width, mat) {
      curve(Array.from({ length: 29 }, (_, i) => {
        const t = i / 28, f = TAU * turns * t + phase;
        return [a + (b - a) * t, r * Math.cos(f), r * Math.sin(f)];
      }), width, mat);
    }
    function ray(x, y, angle, reach, length, width, mat, z = 0) {
      facet(x + reach * Math.cos(angle), y + reach * Math.sin(angle), z, length, width, mat, angle);
    }

    // Turned grip, two rows of chased wire and a cabochon set in the pommel.
    const trim = ["wings", "spire", "moon", "comet"].includes(id) ? silver : gold;
    rod(-.77, .7, .1, .085, wood);
    rod(-.76, .45, .098, .094, enamel);
    spiral(-.99, -.54, .097, 4, 0, .012, trim);
    for (const x of [-1.065, -.48]) {
      rod(x, .105, .117, .117, trim);
      rod(x, .044, .122, .122, enamel);
      rod(x, .017, .124, .124, jewel);
    }
    facet(-1.16, 0, 0, .135, .112, trim);
    facet(-1.22, 0, 0, .114, .079, jewel);
    if (wand.style.id === "thorn") {
      curve([[-.45,0,0],[-.16,.055,0],[.18,-.055,.025],[.44,.05,0],[.75,0,0]], .086, wood);
      curve([[-.5,.04,.06],[-.13,-.03,.06],[.13,.052,.05],[.44,-.02,-.05],[.74,.05,0]], .024, gold);
    } else if (id === "orbit") {
      for (const phase of [0, Math.PI]) spiral(-.46, .86, .115, 1.12, phase, .045, phase ? gold : silver);
      rod(.1, 1.03, .027, .018, jewel);
    } else {
      rod(.12, 1.14, .092, .051, wood, 8);
      for (const d of [-1, 1]) {
        curve([[-.47,0,.084],[-.09,.065*d,.032],[.23,.053*d,-.032],[.62,0,-.046]], .016, trim);
        facet(-.33, d*.08, 0, .18, .045, trim, d*.42);
      }
      rod(.57, .17, .067, .1, trim, 8);
      rod(.48, .03, .08, .08, jewel);
    }

    // A wide, readable silhouette for each of the twelve bonds.
    if (id === "wings") {
      for (const d of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const a = d * (2.53 - .31*i);
          ray(.94, 0, a, .29-i*.026, .36-i*.024, .078, i % 2 ? jewel : silver, -.035*i);
          ray(.94, 0, a, .24-i*.026, .24-i*.02, .016, gold, .072-.035*i);
        }
        curve([[.56,0,.04],[.81,.17*d,.08],[1.09,.15*d,.05],[1.32,.12*d,0]], .027, gold);
      }
      facet(1.18, 0, 0, .35, .122, jewel);
    } else if (id === "compass") {
      ring(1.06, 0, .315, .024, gold);
      ring(1.06, 0, .247, .012, jewel);
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        ray(1.06, 0, a, .215, i % 2 ? .116 : .262, i % 2 ? .046 : .104, i % 2 ? silver : gold);
        if (!(i % 2)) ray(1.06, 0, a, .206, .18, .046, enamel, .082);
      }
      facet(1.06, 0, .104, .19, .19, jewel, Math.PI/4);
    } else if (id === "lotus") {
      for (const d of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const a = d * (.98 - i*.35);
          ray(.64, 0, a, .34, .345, .135, i === 0 ? gold : jewel, i*.052-.09);
          ray(.64, 0, a, .3, .213, .055, i === 0 ? enamel : gold, i*.052+.032);
        }
      }
      facet(1.09, 0, .136, .376, .11, jewel);
    } else if (id === "lyre") {
      for (const d of [-1, 1]) {
        curve([[.54,0,0],[.74,d*.335,0],[1.02,d*.266,0],[1.26,d*.34,0],[1.32,d*.415,0]], .052, gold);
        facet(1.32, d*.415, 0, .122, .074, jewel, d*.98);
      }
      curve([[1.23,-.34,0],[1.18,0,0],[1.23,.34,0]], .039, gold);
      for (let i = -2; i <= 2; i++) curve([[.58+Math.abs(i)*.032,i*.103,0],[1.19,i*.103,0]], .012, light);
      facet(1.27, 0, 0, .164, .112, jewel);
    } else if (id === "comet") {
      for (const d of [-1, 1]) {
        curve([[-.25,d*.18,0],[.12,d*.36,.05],[.64,d*.18,.12],[1.1,0,0]], .041, silver);
        curve([[.01,d*.26,0],[.33,d*.415,0],[.72,d*.315,-.09],[1.1,0,0]], .023, jewel);
        facet(-.26,d*.17,0,.145,.06,jewel,d*.69);
      }
      facet(1.12, 0, 0, .37, .205, jewel);
      ring(1.12, 0, .278, .02, gold, 1.12, .62);
    } else if (id === "spire") {
      for (const d of [-1, 0, 1]) {
        ray(.52, 0, d*.57, d ? .4 : .55, d ? .366 : .52, .135, jewel);
        ray(.52, 0, d*.57, .21, .234, .128, silver, .04);
        ray(.52, 0, d*.57, d ? .425 : .59, d ? .15 : .28, .019, light, .12);
      }
    } else if (id === "stag") {
      for (const d of [-1, 1]) {
        curve([[.44,.05*d,0],[.72,d*.26,0],[1.08,d*.32,0],[1.37,d*.47,0]], .041, gold);
        part(new T.ConeGeometry(.042,.19,14),gold,1.44,d*.527,0,d*.686-Math.PI/2);
        for (let i = 0; i < 3; i++) {
          const x = .69+i*.235, y = d*(.24+.054*i);
          const side = i === 1 ? -d : d;
          curve([[x,y,0],[x+.053,y+side*.111,.036],[x+.16,y+side*.186,0]], .027, gold);
          facet(x+.16, y+side*.186, 0, .073,.037, jewel, side*.52);
        }
      }
      facet(.786, 0, .06, .252, .163, enamel);
      ring(.967,0,.138,.021,gold,Math.PI/2);
      facet(1.11, 0, 0, .219, .141, jewel);
    } else if (id === "rose") {
      // Curled leaves in a staggered whorl, with a filament along each edge.
      const petalMat=jewel.clone();
      petalMat.flatShading=false;petalMat.emissiveIntensity=.21;petalMat.side=T.DoubleSide;
      for (let i=0;i<13;i++) {
        const inner=i>7, a=inner?TAU*i/5+.36:TAU*i/8, len=(inner?.247:.433)*(.96+.057*Math.sin(i*4.9));
        const w=inner?.115:.174;
        const geo=new T.PlaneGeometry(1,1,10,13), pos=geo.attributes.position;
        const at=(u,v)=>{
          const depth=.022+.078*v*v*u+.082*u*u-.034*Math.sin(u*Math.PI)+.046*u*v;
          return [u*len+.039,w*v*Math.sin(Math.PI*(.07+.82*u))+.049*u*u,depth+(inner?.075:0)];
        };
        for(let j=0;j<pos.count;j++)pos.setXYZ(j,...at(pos.getY(j)+.5,pos.getX(j)*2));
        geo.computeVertexNormals();
        part(geo,petalMat,1.042,0,0,a);
        if(!inner){
          const edge=Array.from({length:8},(_,j)=>{
            const [x,y,z]=at(.33+.67*j/7,1);
            return [1.042+x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z];
          });
          curve(edge,.004,gold);
        }
      }
      ring(1.042,0,.121,.016,gold,0,0,.151);
      for (const d of [-1,1]) ray(.6,0,d*2.41,.215,.223,.088, d > 0 ? gold : jewel);
      facet(1.042, 0, .149, .17,.159,jewel);
    } else if (id === "serpent") {
      spiral(-.25,.54,.146,1.14,0,.052,jewel);
      curve([[.52,.08,.12],[.82,-.28,.05],[1.23,-.27,0],[1.41,.18,0],[1.05,.382,0],[.812,.185,0]], .087, gold);
      curve([[.55,.076,.193],[.82,-.28,.144],[1.23,-.27,.087],[1.41,.18,.087],[1.05,.382,.087],[.812,.185,.087]], .024, jewel);
      facet(.814,.171,.06,.21,.124,enamel,-.93);
      facet(.815,.194,.168,.054,.027,light,-.56);
      part(new T.IcosahedronGeometry(.152, 1), jewel, 1.104);
    } else if (id === "moon") {
      for (const d of [-1, 1]) {
        curve([[.57,0,0],[.79,d*.34,0],[1.1,d*.415,0],[1.4,d*.23,0]], .049, silver);
        curve([[.63,0,0],[.896,d*.261,0],[1.17,d*.31,0],[1.4,d*.23,0]], .023, gold);
        facet(1.408,d*.216,0,.092,.034,silver,-d*.87);
      }
      facet(1.126,0,0,.239,.097,jewel);
      facet(1.126,0,0,.246,.091,jewel,TAU/4);
      ring(1.126,0,.183,.014,silver);
    } else if (id === "sun") {
      for (let i = 0; i < 16; i++) {
        const a = TAU*i/16;
        ray(1.043,0,a,.315,i%2 ? .085 : .196,i%2 ? .052 : .077, gold);
        if (!(i%2)) ray(1.043,0,a,.321,.091,.033,jewel,.059);
      }
      ring(1.043, 0, .235,.044,gold);
      part(new T.IcosahedronGeometry(.204, 1), enamel, 1.043);
      ring(1.043, 0, .187,.018,jewel,0,0,.102);
      facet(1.043,0,.172,.129,.129,jewel);
    } else if (id === "orbit") {
      for (const d of [-1,1]) {
        ring(1.061,0,.407,.029,d>0 ? gold : silver,d*.79,.72);
        part(new T.IcosahedronGeometry(.088, 1), jewel, 1.061+d*.278,-.222,d*.1);
      }
      ring(1.061,0,.285,.017,gold);
      facet(1.061,0,0,.221,.175,jewel,.48);
    }
    const center = ["sun","rose","compass","orbit"].includes(id) ? 1.05 : 1.15;
    facet(center,0,.209,.082,.044,light);
    for (const [material, pieces] of batches) {
      const merged = new T.BufferGeometry();
      const count = pieces.reduce((sum, p) => sum + (p.index || p.attributes.position).count, 0);
      for (const key of ["position", "normal"]) {
        const data = new Float32Array(count * 3);
        let offset = 0;
        for (const p of pieces) {
          const source = p.attributes[key].array;
          if (p.index) {
            for (const index of p.index.array) {
              data[offset++] = source[index*3];
              data[offset++] = source[index*3+1];
              data[offset++] = source[index*3+2];
            }
          } else {
            data.set(source, offset);
            offset += source.length;
          }
        }
        merged.setAttribute(key, new T.BufferAttribute(data, 3));
      }
      pieces.forEach(p => p.dispose());
      const mesh = new T.Mesh(merged, material);
      mesh.castShadow = true;
      group.add(mesh);
    }
    if (glow) {
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glow, color: aura, transparent: true,
        opacity: .63, blending: T.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(.69);
      halo.position.set(center, 0, .21);
      group.add(halo);
    }
    return group;
  }
  root.MagicWandModel = { build };
})(typeof window !== "undefined" ? window : globalThis);
