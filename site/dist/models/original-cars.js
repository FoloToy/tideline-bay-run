/* Tideline original sports cars. Parametric meshes designed for this game; no third-party model data.
   Units in metres; front is -Z, tyres rest on y = 0, centred on x = 0 and z = 0. */
window.OriginalCars = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const smooth = (t) => {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  };
  const arc = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

  // Shape-preserving cubic interpolation keeps the body lines smooth between design stations.
  function sample(stations, z) {
    if (z <= stations[0][0]) return stations[0].slice(1);
    if (z >= stations[stations.length - 1][0]) return stations[stations.length - 1].slice(1);
    let idx = 0;
    while (stations[idx + 1][0] < z) idx++;
    const a = stations[idx], b = stations[idx + 1];
    const prev = stations[Math.max(idx - 1, 0)], next = stations[Math.min(idx + 2, stations.length - 1)];
    const dz = b[0] - a[0], t = (z - a[0]) / dz;
    const slope = (l, r) => (l * r <= 0 ? 0 : (2 * l * r) / (l + r));
    return a.slice(1).map((value, k) => {
      const column = k + 1, mid = (b[column] - a[column]) / dz;
      const ma = idx === 0 ? mid : slope((a[column] - prev[column]) / (a[0] - prev[0]), mid);
      const mb = idx + 2 === stations.length ? mid : slope(mid, (next[column] - b[column]) / (next[0] - b[0]));
      return lerp(value, b[column], smooth(t)) + dz * t * (1 - t) * (ma * (1 - t) - mb * t);
    });
  }

  // body: [z, half width, crown, shoulder]; cab: [z, half width, belt, roof].
  const SPECS = {
    'tide-gt': {
      name: 'Tide GT',
      body: [[-2.28, .79, .45, .54], [-2.12, .88, .55, .64], [-1.82, .95, .64, .75], [-1.36, 1.00, .71, .84],
        [-.92, .97, .74, .81], [-.32, .95, .74, .80], [.35, .97, .77, .85], [.95, 1.01, .84, .91],
        [1.36, 1.02, .87, .93], [1.86, .98, .86, .91], [2.14, .92, .83, .87], [2.28, .85, .79, .82]],
      cab: [[-1.02, .63, .75, .78], [-.82, .72, .76, .92], [-.48, .77, .77, 1.11], [-.10, .79, .78, 1.18],
        [.34, .78, .80, 1.17], [.80, .75, .84, 1.11], [1.24, .71, .87, 1.01], [1.68, .66, .87, .91], [1.98, .60, .84, .84]],
      axles: [-1.36, 1.36], radii: [.345, .355], track: [.86, .88], sill: .155,
      noseCurve: .24, tailCurve: .14, waistDepth: .055, fenderRidge: .058, mirrorZ: -.64,
      screen: [-.96, -.22], rearGlass: [.86, 1.82], sideGlass: [-.78, 1.06, -.24, .68],
      hoodVents: true, wheelStyle: 'splitY', caliper: '#e0ad2b', headStyle: 'wave', tailStyle: 'tideBar',
      exhaust: 'dualOval', intake: 'cBlade',
      wing: {z: 1.94, base: .87, lift: .26, span: .90}, rally: {z: .02, roof: 1.18}
    },
    'aurora-v8': {
      name: 'Aurora V8',
      body: [[-2.33, .75, .41, .49], [-2.14, .87, .51, .60], [-1.80, .96, .60, .71], [-1.36, 1.01, .67, .79],
        [-.86, .98, .69, .78], [-.22, .97, .70, .79], [.46, 1.01, .76, .85], [1.04, 1.04, .83, .90],
        [1.38, 1.05, .85, .92], [1.90, 1.00, .85, .90], [2.16, .94, .83, .87], [2.29, .88, .80, .83]],
      cab: [[-1.12, .62, .70, .73], [-.88, .72, .71, .87], [-.46, .78, .72, 1.06], [-.06, .79, .74, 1.12],
        [.36, .77, .78, 1.11], [.78, .74, .82, 1.05], [1.28, .70, .86, .97], [1.76, .66, .87, .89], [2.04, .60, .84, .84]],
      axles: [-1.36, 1.38], radii: [.342, .360], track: [.86, .90], sill: .145,
      noseCurve: .30, tailCurve: .12, waistDepth: .062, fenderRidge: .064, mirrorZ: -.66,
      screen: [-1.05, -.20], rearGlass: [.84, 1.88], sideGlass: [-.84, .96, -.22, .64],
      louvers: true, hoodVents: true, wheelStyle: 'star10', caliper: '#d92626', headStyle: 'yBlade', tailStyle: 'yTriple',
      exhaust: 'quadCenter', intake: 'wedgeScoop',
      wing: {z: 1.98, base: .87, lift: .29, span: .94}, rally: {z: .00, roof: 1.12}
    },
    'coral-spyder': {
      name: 'Coral Spyder',
      body: [[-2.24, .77, .43, .53], [-2.06, .87, .53, .63], [-1.74, .94, .62, .74], [-1.32, .98, .69, .82],
        [-.86, .95, .71, .79], [-.26, .93, .71, .78], [.42, .96, .75, .84], [.98, 1.00, .82, .90],
        [1.33, 1.01, .84, .91], [1.82, .97, .83, .89], [2.10, .91, .80, .85], [2.24, .84, .76, .80]],
      cab: [[-.98, .62, .72, .76], [-.74, .71, .73, .92], [-.42, .75, .74, 1.08], [-.20, .75, .74, 1.10]],
      axles: [-1.32, 1.33], radii: [.340, .350], track: [.84, .86], sill: .150,
      noseCurve: .24, tailCurve: .14, waistDepth: .050, fenderRidge: .056, mirrorZ: -.64,
      screen: [-.92, -.24], openTop: true,
      wheelStyle: 'spider5', caliper: '#f0be2c', headStyle: 'boomerang', tailStyle: 'twinHalo',
      exhaust: 'tripleCenter', intake: 'sculptedSlot',
      wing: {z: 1.92, base: .86, lift: .25, span: .88}, rally: {z: .42, roof: 1.05}
    },
    'thunder-rs': {
      name: 'Thunder RS',
      body: [[-2.27, .80, .48, .58], [-2.08, .90, .58, .68], [-1.76, .97, .67, .79], [-1.34, 1.02, .74, .86],
        [-.88, .99, .76, .84], [-.24, .97, .76, .83], [.44, .99, .79, .87], [.98, 1.03, .85, .93],
        [1.34, 1.04, .88, .95], [1.84, 1.00, .87, .93], [2.12, .94, .85, .89], [2.27, .88, .82, .85]],
      cab: [[-.94, .65, .78, .81], [-.72, .75, .79, .97], [-.38, .80, .80, 1.16], [.00, .81, .81, 1.22],
        [.46, .80, .82, 1.20], [.90, .77, .85, 1.13], [1.34, .73, .88, 1.03], [1.76, .68, .89, .93], [2.02, .62, .86, .86]],
      axles: [-1.34, 1.34], radii: [.348, .358], track: [.87, .89], sill: .150,
      noseCurve: .22, tailCurve: .13, waistDepth: .042, fenderRidge: .062, mirrorZ: -.58,
      screen: [-.88, -.16], rearGlass: [.96, 1.84], sideGlass: [-.70, 1.12, -.18, .78],
      racingStripes: true, canards: true, hoodVents: true,
      wheelStyle: 'meshGT', caliper: '#8fd42c', headStyle: 'quadMatrix', tailStyle: 'doubleBlade',
      exhaust: 'dualWide', intake: 'trackVent',
      wing: {z: 1.94, base: .90, lift: .28, span: .93}, rally: {z: .06, roof: 1.22}
    },
    'azure-ev': {
      name: 'Azure EV',
      body: [[-2.33, .83, .66, .74], [-2.14, .90, .76, .83], [-1.82, .95, .85, .91], [-1.42, .99, .91, .97],
        [-.92, .97, .93, .95], [-.24, .96, .93, .95], [.46, .97, .94, .97], [1.04, .99, .98, 1.02],
        [1.42, 1.00, 1.01, 1.04], [1.92, .97, 1.02, 1.03], [2.18, .92, 1.00, 1.01], [2.33, .86, .96, .97]],
      cab: [[-1.08, .68, .93, .96], [-.86, .79, .93, 1.11], [-.52, .84, .94, 1.31], [-.12, .86, .95, 1.43],
        [.38, .86, .96, 1.44], [.86, .84, .98, 1.40], [1.30, .81, 1.01, 1.32], [1.72, .77, 1.02, 1.20],
        [2.08, .72, 1.00, 1.04], [2.22, .67, .97, .98]],
      axles: [-1.42, 1.42], radii: [.370, .370], track: [.86, .86], sill: .215,
      noseCurve: .24, tailCurve: .15, waistDepth: .028, fenderRidge: .042, mirrorZ: -.66,
      screen: [-1.02, -.24], rearGlass: [1.34, 2.12], sideGlass: [-.84, 1.62, -.28, 1.10],
      panoramicRoof: true, roofSpoiler: true,
      wheelStyle: 'aeroEV', caliper: '#28c7d8', headStyle: 'evBar', tailStyle: 'evHorizon',
      exhaust: 'none', intake: 'cleanEV',
      wing: {z: 1.98, base: 1.05, lift: .26, span: .90}, rally: {z: .04, roof: 1.44}
    }
  };
  const ids = Object.keys(SPECS);
  const known = (id) => (SPECS[id] ? id : ids[0]);

  // Pure surface functions, shared by the mesh builder and the rear plate placement.
  function shapeOf(spec) {
    const first = spec.body[0][0], last = spec.body[spec.body.length - 1][0];
    function arch(z) {
      let best = spec.sill;
      for (let i = 0; i < 2; i++) {
        const dz = Math.abs(spec.axles[i] - z), r = spec.radii[i] + .046;
        if (dz < r + .032) {
          const top = spec.radii[i] + Math.sqrt(Math.max(0, r * r - dz * dz));
          best = Math.max(best, lerp(spec.sill, top, 1 - smooth((dz - r + .016) / .048)));
        }
      }
      return best;
    }
    function bend(z, x) {
      const ahead = 1 - smooth((z - first) / .72), aft = smooth((z - last + .66) / .66);
      return z + (spec.noseCurve * ahead - spec.tailCurve * aft) * (x * x);
    }
    function hood(z, q) {
      const [w, crown, shoulder] = sample(spec.body, z);
      const f = Math.sin(q * Math.PI / 2), c = Math.max(0, Math.cos(q * Math.PI / 2)), af = Math.abs(f);
      const outer = Math.max(shoulder - .04, arch(z) + .042);
      const shape = crown + (outer - crown) * Math.pow(af, 2.35);
      const round = .065 * (Math.pow(c, .72) - 1 + Math.pow(af, 3));
      const nearAxle = Math.min(Math.abs(z - spec.axles[0]), Math.abs(z - spec.axles[1]));
      const fender = spec.fenderRidge * Math.exp(-((af - .82) ** 2) / .022) * Math.exp(-(nearAxle * nearAxle) / .38);
      let dip = 0;
      if (spec.openTop && z > -.34 && z < .46 && af < .78) {
        dip = -.22 * Math.sin(Math.PI * clamp((z + .34) / .80, 0, 1)) * Math.cos(Math.PI * .5 * clamp(af / .78, 0, 1));
      }
      return [w * f, shape + round + fender + dip, bend(z, f)];
    }
    function side(z, q, s) {
      const top = hood(z, s), bottom = arch(z), w = Math.abs(top[0]);
      const swell = Math.max(0, Math.sin(Math.PI * q));
      const waist = Math.exp(-((z - .08) ** 2) / .78) * spec.waistDepth * Math.pow(swell, 2.4);
      const hip = Math.exp(-((z - spec.axles[1] + .18) ** 2) / .45) * .028 * swell;
      const shoulder = .018 * Math.exp(-((q - .22) ** 2) / .015);
      const x = w + shoulder + hip - .032 * q * q - .038 * Math.pow(q, 5) - waist;
      return [s * x, lerp(top[1], bottom, q), bend(z, s) * (1 - q * .014) + z * q * .014];
    }
    function face(end, x, v, offset = 0) {
      const z = end ? last : first;
      const q = Math.asin(clamp(x, -1, 1)) * 2 / Math.PI;
      const cap = hood(z, q), edge = side(z, 1 - v, 1);
      const curve = (end ? 1 : -1) * (.038 * Math.sin(v * Math.PI) - .072 * (1 - v) ** 2) * (1 - x ** 4);
      const depth = cap[2] + x * x * (edge[2] - bend(z, 1)) + curve;
      return [x * edge[0], lerp(spec.sill, cap[1], v), depth + (end ? 1 : -1) * (.025 * arc(v) * (1 - x ** 4) + offset)];
    }
    function canopy(z, t, offset = 0) {
      const [w, belt, top] = sample(spec.cab, z);
      const section = sample([[0, 0, 1], [.36, .56, .985], [.55, .76, .925], [.68, .85, .79],
        [.79, .92, .58], [.90, .97, .33], [1, 1, 0]], Math.abs(t));
      return [Math.sign(t) * (w + offset) * section[0], belt + (top - belt) * section[1] + offset, z];
    }
    return {first, last, arch, bend, hood, side, face, canopy};
  }
  const shapes = new Map();
  function shape(id) {
    if (!shapes.has(id)) shapes.set(id, shapeOf(SPECS[id]));
    return shapes.get(id);
  }

  // The race entry plate sits on the rear bumper, between the lamps and the diffuser.
  function rearMount(id) {
    const point = shape(known(id)).face(true, 0, .46, .025);
    return {y: point[1], z: point[2], width: .86};
  }

  function create(id, paint, kit = 'stock') {
    const key = known(id), spec = SPECS[key];
    const {first, last, arch, hood, side, face, canopy} = shape(key);
    const T = window.THREE;
    const root = new T.Group();
    root.name = 'Tideline ' + spec.name;
    const batches = new Map(), colors = new Map();
    const cabStart = spec.cab[0][0], cabEnd = spec.cab[spec.cab.length - 1][0];
    const color = (hex) => {
      if (!colors.has(hex)) colors.set(hex, new T.Color(hex));
      return colors.get(hex);
    };
    function emit(kind, hex, pts, normals) {
      if (!batches.has(kind)) batches.set(kind, {p: [], n: [], c: []});
      const batch = batches.get(kind), rgb = color(hex);
      for (let i = 0; i < pts.length; i++) {
        batch.p.push(pts[i][0], pts[i][1], pts[i][2]);
        batch.n.push(normals[i][0], normals[i][1], normals[i][2]);
        batch.c.push(rgb.r, rgb.g, rgb.b);
      }
    }
    function triNormal(a, b, c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      return [nx / len, ny / len, nz / len];
    }
    // Smooth vertex normals are accumulated per patch before splitting into material batches.
    function grid(nx, ny, pointAt, style, reverse = false) {
      const pts = [], ns = [], tris = [], stride = nx + 1;
      for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) {
        pts.push(pointAt(x / nx, y / ny));
        ns.push([0, 0, 0]);
      }
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * stride + x;
        const quads = reverse ? [[i, i + stride, i + 1], [i + 1, i + stride, i + stride + 1]]
          : [[i, i + 1, i + stride], [i + 1, i + stride + 1, i + stride]];
        for (const tri of quads) {
          const n = triNormal(pts[tri[0]], pts[tri[1]], pts[tri[2]]);
          for (const k of tri) for (let axis = 0; axis < 3; axis++) ns[k][axis] += n[axis];
          tris.push([tri, (x + .5) / nx, (y + .5) / ny]);
        }
      }
      for (const n of ns) {
        const len = Math.hypot(n[0], n[1], n[2]) || 1;
        n[0] /= len; n[1] /= len; n[2] /= len;
      }
      for (const [tri, u, v] of tris) {
        const [kind, hex] = typeof style === 'function' ? style(u, v) : style;
        emit(kind, hex, tri.map((k) => pts[k]), tri.map((k) => ns[k]));
      }
    }
    function poly(pts, kind, hex, flip = false) {
      const list = flip ? [...pts].reverse() : pts;
      const n = triNormal(list[0], list[1], list[2]);
      for (let i = 1; i < list.length - 1; i++) emit(kind, hex, [list[0], list[i], list[i + 1]], [n, n, n]);
    }
    function absorb(geo, kind, hex) {
      const pos = geo.attributes.position, norm = geo.attributes.normal, idx = geo.index.array;
      const at = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const nAt = (i) => [norm.getX(i), norm.getY(i), norm.getZ(i)];
      for (let k = 0; k < idx.length; k += 3) {
        const tri = [idx[k], idx[k + 1], idx[k + 2]];
        emit(kind, hex, tri.map(at), tri.map(nAt));
      }
      geo.dispose();
    }
    function tube(coords, r, kind, hex, closed = false) {
      const curve = new T.CatmullRomCurve3(coords.map((p) => new T.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
      absorb(new T.TubeGeometry(curve, Math.max(8, coords.length * 3), r, 6, closed), kind, hex);
    }
    function placed(geo, center, rx, ry, rz) {
      geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...center),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)));
      return geo;
    }
    const block = (center, size, kind, hex, rx = 0, ry = 0, rz = 0) =>
      absorb(placed(new T.BoxGeometry(...size), center, rx, ry, rz), kind, hex);
    const cylinder = (center, rTop, rBottom, height, kind, hex, rx = 0, ry = 0, rz = 0, segments = 16) =>
      absorb(placed(new T.CylinderGeometry(rTop, rBottom, height, segments), center, rx, ry, rz), kind, hex);
    function oval(center, radii, kind, hex) {
      grid(18, 8, (u, v) => {
        const a = TAU * u, b = (v - .5) * Math.PI;
        return [center[0] + radii[0] * Math.cos(b) * Math.cos(a), center[1] + radii[1] * Math.sin(b),
          center[2] + radii[2] * Math.cos(b) * Math.sin(a)];
      }, [kind, hex], true);
    }
    function fascia(end, coords, kind, hex, offset = .008) {
      const mid = coords.reduce((acc, p) => [acc[0] + p[0] / coords.length, acc[1] + p[1] / coords.length], [0, 0]);
      const divisions = 4;
      for (let k = 0; k < coords.length; k++) {
        const a = coords[k], b = coords[(k + 1) % coords.length];
        for (let row = 0; row < divisions; row++) for (let column = 0; column <= row; column++) {
          const at = (r, c) => {
            const uv = r ? mix2(mid, mix2(a, b, c / r), r / divisions) : mid;
            return face(end, uv[0], uv[1], offset);
          };
          poly([at(row, column), at(row + 1, column), at(row + 1, column + 1)], kind, hex, !end);
          if (column < row) poly([at(row, column), at(row + 1, column + 1), at(row, column + 1)], kind, hex, !end);
        }
      }
    }
    const signed = (pts, s) => pts.map(([x, y]) => [s * x, y]);
    const lineOnFace = (end, pts, kind, hex, r, offset = .012, closed = false) =>
      tube(pts.map(([x, v]) => face(end, x, v, offset)), r, kind, hex, closed);
    const onFlank = (z, q, s, extra) => {
      const p = side(z, q, s);
      return [p[0] + s * extra, p[1], p[2]];
    };

    const carbon = '#1b2026', trim = '#151a20', graphite = '#262d35', chrome = '#cfd7de';
    const alloy = '#b0bac4', rubber = '#1c1f24', stripe = '#20262e', tint = '#223444';

    // 1. Upper shell, flanks and rocker panels.
    for (const s of [-1, 1]) {
      grid(16, 76, (u, v) => hood(lerp(first, last, v), s * u),
        (u) => (spec.racingStripes && u > .06 && u < .19 ? ['carbon', stripe] : ['paint', paint]), s === 1);
      grid(10, 76, (u, v) => side(lerp(first, last, v), u, s), (u, v) => {
        const z = lerp(first, last, v);
        return u > .86 && arch(z) < spec.radii[0] + .05 ? ['carbon', carbon] : ['paint', paint];
      }, s === 1);
      grid(3, 64, (u, v) => {
        const z = lerp(first + .18, last - .18, v), edge = side(z, 1, s);
        const flare = arch(z) <= spec.sill + .015 ? .025 : 0;
        return [edge[0] + s * flare * (1 - u) - s * u * .16, edge[1] - .018 * (1 - u * .4), edge[2]];
      }, ['carbon', carbon], s === 1);
    }
    grid(6, 20, (u, v) => {
      const z = lerp(first + .14, last - .14, v);
      return [(u * 2 - 1) * sample(spec.body, z)[0] * .76, spec.sill - .012, z];
    }, ['satin', '#101419']);
    for (const end of [false, true]) {
      grid(34, 9, (u, v) => face(end, u * 2 - 1, v), (u, v) => {
        if (v < .17) return ['carbon', carbon];
        if (end && v < .34 && Math.abs(u * 2 - 1) < .68) return ['carbon', carbon];
        return ['paint', paint];
      }, !end);
    }

    // 2. Splitter, diffuser and exhausts.
    tube(Array.from({length: 19}, (_, i) => {
      const p = face(false, i / 9 - 1, .02, .055);
      return [p[0], spec.sill - .012, p[2]];
    }), .018, 'carbon', carbon);
    if (spec.canards) {
      for (const s of [-1, 1]) {
        const a = face(false, s * .88, .18, .03), b = face(false, s * .98, .26, .01);
        block([(a[0] + b[0]) / 2 + s * .025, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [.08, .014, .18], 'carbon', carbon, 0, s * .25, s * -.22);
      }
    }
    for (const fx of [-.56, -.34, -.12, .12, .34, .56]) {
      const p = face(true, fx, .12, .015);
      block([p[0], spec.sill + .045, p[2] - .03], [.020, .12, .15], 'carbon', '#181e24', .18);
    }
    lineOnFace(true, [[-.68, .12], [-.35, .10], [0, .095], [.35, .10], [.68, .12]], 'carbon', trim, .014, .022);
    const pipes = {
      dualOval: [[-.34, .16, .058], [.34, .16, .058]],
      quadCenter: [[-.20, .15, .040], [-.07, .15, .040], [.07, .15, .040], [.20, .15, .040]],
      tripleCenter: [[-.13, .15, .042], [0, .15, .042], [.13, .15, .042]],
      dualWide: [[-.56, .20, .060], [.56, .20, .060]],
      none: []
    }[spec.exhaust];
    for (const [x, v, r] of pipes) {
      const p = face(true, x, v, .022);
      cylinder(p, r, r * 1.08, .12, 'metal', spec.exhaust === 'dualWide' ? '#99a4ad' : chrome, Math.PI / 2);
      cylinder([p[0], p[1], p[2] + .02], r * .74, r * .74, .09, 'satin', '#0a0d11', Math.PI / 2);
    }
    if (spec.exhaust === 'dualOval' || spec.exhaust === 'dualWide' || spec.exhaust === 'none') {
      const p = face(true, 0, .14, .024);
      block(p, [.055, .042, .018], 'taillight', '#ff2d38');
    }

    // 3. Front intakes and headlamp signatures.
    if (spec.headStyle === 'evBar') {
      const shutter = [[-.68, .16], [.68, .16], [.58, .34], [-.58, .34]];
      fascia(false, shutter, 'satin', '#11161c', .010);
      lineOnFace(false, shutter, 'metal', '#708291', .007, .016, true);
      fascia(false, [[-.90, .70], [-.52, .73], [0, .74], [.52, .73], [.90, .70], [.88, .79], [.50, .81], [0, .815], [-.50, .81], [-.88, .79]], 'glass', '#223544', .012);
      lineOnFace(false, [[-.89, .75], [-.50, .775], [0, .78], [.50, .775], [.89, .75]], 'headlight', '#ddf6ff', .014, .024);
      for (const s of [-1, 1]) {
        fascia(false, signed([[.72, .22], [.90, .24], [.86, .58], [.74, .52]], s), 'satin', '#121820', .011);
        lineOnFace(false, signed([[.84, .69], [.82, .42]], s), 'headlight', '#9ae8ff', .009, .022);
      }
    } else {
      fascia(false, [[-.44, .16], [.44, .16], [.38, .44], [-.38, .44]], 'satin', '#10151b', .010);
      for (const s of [-1, 1]) {
        fascia(false, signed([[.48, .17], [.88, .20], [.84, .47], [.46, .43]], s), 'satin', '#11171e', .010);
        lineOnFace(false, signed([[.50, .31], [.85, .33]], s), 'carbon', graphite, .010, .018);
        if (spec.headStyle === 'wave') {
          fascia(false, signed([[.52, .64], [.88, .72], [.92, .85], [.58, .78]], s), 'glass', '#1a2733', .014);
          lineOnFace(false, signed([[.54, .68], [.72, .74], [.89, .81]], s), 'headlight', '#eef9ff', .013, .024);
          lineOnFace(false, signed([[.58, .74], [.78, .79]], s), 'headlight', '#9ad9ff', .009, .025);
        } else if (spec.headStyle === 'yBlade') {
          fascia(false, signed([[.46, .60], [.88, .70], [.93, .87], [.52, .76]], s), 'glass', '#16202a', .014);
          lineOnFace(false, signed([[.49, .65], [.74, .75], [.90, .82]], s), 'headlight', '#f2fbff', .013, .024);
          lineOnFace(false, signed([[.74, .75], [.86, .72]], s), 'headlight', '#f2fbff', .011, .024);
          lineOnFace(false, signed([[.74, .75], [.84, .85]], s), 'headlight', '#f2fbff', .011, .024);
        } else if (spec.headStyle === 'boomerang') {
          fascia(false, signed([[.52, .66], [.88, .74], [.93, .92], [.62, .82]], s), 'glass', '#1b2630', .014);
          lineOnFace(false, signed([[.55, .71], [.84, .78], [.90, .89]], s), 'headlight', '#fffbe8', .013, .024);
        } else {
          fascia(false, signed([[.54, .64], [.90, .70], [.92, .86], [.58, .82]], s), 'glass', '#18242e', .014);
          for (const [dx, dy] of [[.65, .71], [.78, .74], [.68, .79], [.81, .81]]) {
            oval(face(false, s * dx, dy, .024), [.024, .018, .016], 'headlight', '#eef9ff');
          }
          lineOnFace(false, signed([[.56, .66], [.89, .72]], s), 'headlight', '#d6f0ff', .009, .024);
        }
      }
    }
    const badge = hood(first + .18, 0);
    oval([0, badge[1] + .007, badge[2]], [.034, .009, .048], 'metal', chrome);
    if (spec.hoodVents) {
      for (const s of [-1, 1]) {
        const a = hood(-1.58, s * .34), b = hood(-1.26, s * .38);
        block([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .003, (a[2] + b[2]) / 2], [.14, .014, .30], 'carbon', trim, .14, s * -.08);
      }
    }

    // 4. Rear lamp signatures.
    if (spec.tailStyle === 'tideBar') {
      fascia(true, [[-.92, .70], [.92, .70], [.90, .86], [-.90, .86]], 'glass', '#2c0f15', .013);
      lineOnFace(true, [[-.90, .79], [-.55, .81], [0, .78], [.55, .81], [.90, .79]], 'taillight', '#ff3442', .016, .025);
      lineOnFace(true, [[-.86, .74], [-.52, .76], [.52, .76], [.86, .74]], 'taillight', '#ff786b', .008, .026);
    } else if (spec.tailStyle === 'yTriple') {
      fascia(true, [[-.92, .70], [.92, .70], [.90, .88], [-.90, .88]], 'satin', '#14181e', .013);
      for (const s of [-1, 1]) for (const ox of [.54, .68, .82]) {
        lineOnFace(true, signed([[ox - .05, .75], [ox, .80], [ox + .05, .75]], s), 'taillight', '#ff2d38', .013, .025);
        lineOnFace(true, signed([[ox, .80], [ox, .86]], s), 'taillight', '#ff2d38', .012, .025);
      }
      lineOnFace(true, [[-.44, .80], [0, .80], [.44, .80]], 'taillight', '#ff474f', .008, .023);
    } else if (spec.tailStyle === 'twinHalo') {
      fascia(true, [[-.90, .70], [.90, .70], [.88, .87], [-.88, .87]], 'satin', '#161b22', .012);
      for (const s of [-1, 1]) for (const cx of [.62, .81]) {
        const ring = Array.from({length: 12}, (_, i) => [s * (cx + Math.cos(i / 12 * TAU) * .065), .785 + Math.sin(i / 12 * TAU) * .075]);
        lineOnFace(true, ring, 'taillight', '#ff2936', .014, .025, true);
      }
    } else if (spec.tailStyle === 'doubleBlade') {
      fascia(true, [[-.92, .69], [.92, .69], [.90, .87], [-.90, .87]], 'glass', '#280d14', .013);
      lineOnFace(true, [[-.90, .82], [-.35, .82], [0, .81], [.35, .82], [.90, .82]], 'taillight', '#ff2f3d', .014, .025);
      lineOnFace(true, [[-.86, .74], [-.48, .74]], 'taillight', '#ff5447', .011, .025);
      lineOnFace(true, [[.48, .74], [.86, .74]], 'taillight', '#ff5447', .011, .025);
    } else {
      fascia(true, [[-.94, .74], [.94, .74], [.92, .89], [-.92, .89]], 'glass', '#34111a', .013);
      lineOnFace(true, [[-.92, .82], [-.48, .83], [0, .835], [.48, .83], [.92, .82]], 'taillight', '#ff3b48', .015, .026);
      lineOnFace(true, [[-.90, .77], [.90, .77]], 'taillight', '#ff7b73', .008, .026);
    }

    // 5. Side intakes, character blades and flush handles.
    for (const s of [-1, 1]) {
      const flank = (pts, extra) => pts.map(([z, q]) => onFlank(z, q, s, extra));
      if (spec.intake === 'cBlade') {
        tube(flank([[.22, .62], [.48, .32], [.76, .28], [.86, .58], [.60, .78]], .014), .022, 'carbon', carbon);
        poly(flank([[.46, .42], [.74, .40], [.78, .68], [.48, .66]], .006), 'satin', '#0d1116', s === -1);
      } else if (spec.intake === 'wedgeScoop') {
        poly(flank([[.36, .26], [.88, .20], [.92, .72], [.44, .68]], .010), 'satin', '#0c1015', s === -1);
        tube(flank([[.34, .25], [.90, .19], [.94, .72]], .022), .020, 'carbon', carbon);
      } else if (spec.intake === 'sculptedSlot' || spec.intake === 'trackVent') {
        poly(flank([[.40, .30], [.82, .26], [.84, .60], [.44, .58]], .008), 'satin', '#0e1318', s === -1);
        tube(flank([[.42, .44], [.83, .42]], .018), .014, 'paint', paint);
      } else {
        tube(flank([[-.70, .58], [.10, .60], [.90, .56]], .008), .008, 'metal', '#9fb0bb');
      }
      tube(flank([[.22, .24], [.36, .23]], .012), .010, 'satin', trim);
    }

    // 6. Greenhouse, or the open roadster cockpit.
    if (!spec.openTop) {
      grid(30, 44, (u, v) => canopy(lerp(cabStart, cabEnd, v), u * 2 - 1), (u) => {
        const ax = Math.abs(u * 2 - 1);
        return spec.racingStripes && ax > .07 && ax < .22 ? ['carbon', stripe] : ['paint', paint];
      }, true);
      const screenAt = (u, v, offset) => {
        const s = u * 2 - 1;
        return canopy(lerp(spec.screen[0] + .06 * s * s, spec.screen[1] + .04 * s * s, v), s * lerp(.80, .62, v), offset);
      };
      grid(18, 10, (u, v) => screenAt(u, v, .009), ['glass', tint], true);
      for (const v of [0, 1]) tube(Array.from({length: 12}, (_, i) => screenAt(i / 11, v, .012)), .010, 'satin', trim);
      const rearAt = (u, v, offset) => {
        const s = u * 2 - 1;
        return canopy(lerp(spec.rearGlass[0] + .03 * s * s, spec.rearGlass[1] - .05 * s * s, v), s * lerp(.58, .76, v), offset);
      };
      if (spec.louvers) {
        grid(16, 10, (u, v) => rearAt(u, v, .006), ['satin', '#15191f'], true);
        for (let k = 0; k < 5; k++) tube(Array.from({length: 10}, (_, i) => rearAt(i / 9, .14 + k * .18, .022)), .018, 'carbon', carbon);
      } else {
        grid(16, 10, (u, v) => rearAt(u, v, .009), ['glass', tint], true);
        for (const v of [0, 1]) tube(Array.from({length: 10}, (_, i) => rearAt(i / 9, v, .012)), .009, 'satin', trim);
      }
      if (spec.panoramicRoof) grid(14, 18, (u, v) => canopy(lerp(-.14, 1.22, v), (u * 2 - 1) * .50, .009), ['glass', '#1d2d3a'], true);
      if (spec.roofSpoiler) {
        const roofY = sample(spec.cab, 1.22)[2];
        grid(16, 6, (u, v) => {
          const x = (u * 2 - 1) * .70;
          return [x, roofY + .012 - .05 * x * x - .025 * v, 1.22 + .30 * v - .06 * x * x];
        }, ['paint', paint], true);
        tube([[-.24, roofY - .016, 1.515], [0, roofY - .01, 1.522], [.24, roofY - .016, 1.515]], .008, 'taillight', '#ff3440');
      }
      const [floor0, floor1, top0, top1] = spec.sideGlass;
      for (const s of [-1, 1]) {
        const windowAt = (u, v, offset) => {
          const lo = .96 - .08 * smooth((u - .65) / .35), hi = .60 + .12 * Math.pow(2 * u - 1, 4);
          return canopy(lerp(lerp(floor0, floor1, u), lerp(top0, top1, u), v), s * lerp(lo, hi, v), offset);
        };
        grid(20, 8, (u, v) => windowAt(u, v, .012), ['glass', '#203242'], s === -1);
        for (const v of [0, 1]) tube(Array.from({length: 14}, (_, i) => windowAt(i / 13, v, .016)), .010, 'satin', trim);
        grid(2, 8, (a, v) => windowAt(.54 + a * .045, v, .018), ['satin', trim], s === -1);
      }
    } else {
      const screenAt = (u, v, offset) => {
        const s = u * 2 - 1;
        return canopy(lerp(spec.screen[0] + .07 * s * s, spec.screen[1] + .06 * s * s, v), s * lerp(.84, .70, v), offset);
      };
      grid(20, 10, (u, v) => screenAt(u, v, .008), ['glass', '#2a4254'], true);
      for (const u of [0, 1]) tube(Array.from({length: 10}, (_, i) => screenAt(u, i / 9, .014)), .022, 'paint', paint);
      tube(Array.from({length: 16}, (_, i) => screenAt(i / 15, 1, .014)), .020, 'paint', paint);
      block([0, .54, .06], [1.26, .12, 1.05], 'satin', '#1b1f25');
      oval([0, .77, -.42], [.64, .11, .22], 'satin', '#22272e');
      block([0, .66, .08], [.22, .18, .92], 'carbon', '#242a32');
      const hub = [-.34, .81, -.26];
      tube(Array.from({length: 16}, (_, i) => {
        const a = i / 16 * TAU;
        return [hub[0] + Math.cos(a) * .14, hub[1] + Math.sin(a) * .14, hub[2] + Math.sin(a) * .04];
      }), .016, 'satin', '#181c22', true);
      block([hub[0], hub[1], hub[2] - .04], [.05, .05, .14], 'satin', '#20262e', -.28);
      for (const s of [-1, 1]) {
        const sx = s * .34;
        block([sx, .62, .06], [.38, .10, .44], 'satin', '#292e36');
        block([sx, .80, .28], [.36, .34, .10], 'satin', '#292e36', -.24);
        for (const bs of [-1, 1]) block([sx + bs * .18, .78, .24], [.07, .30, .14], 'satin', '#7a3b2e', -.24);
        oval([sx, .98, .33], [.11, .09, .07], 'satin', '#232830');
        tube(Array.from({length: 13}, (_, i) => [sx + Math.cos(i / 12 * Math.PI) * .17, .82 + Math.sin(i / 12 * Math.PI) * .23, .42]), .022, 'metal', chrome);
        // Speedster nacelles rise behind each headrest and fade into the rear deck.
        grid(14, 16, (u, v) => {
          const a = u * Math.PI, z = lerp(.40, 1.56, v);
          const rise = Math.sin(Math.PI / 2 * Math.min(1, v / .12)) * Math.pow(1 - v, .85);
          return [sx + Math.cos(a) * .22 * (1 - .42 * v), hood(z, s * .42)[1] + Math.sin(a) * .20 * rise, z];
        }, ['paint', paint]);
      }
    }

    // 7. Mirrors.
    for (const s of [-1, 1]) {
      const base = hood(spec.mirrorZ, s * .94);
      const out = [s * (Math.abs(base[0]) + .15), base[1] + .10, spec.mirrorZ + .08];
      tube([[base[0], base[1] + .01, base[2]], out], .018, 'carbon', carbon);
      oval([out[0] + s * .03, out[1] + .02, out[2] + .02], [.085, .048, .075], 'paint', paint);
      oval([out[0] + s * .025, out[1] + .018, out[2] + .078], [.065, .036, .016], 'glass', tint);
    }

    // 8. Wheel wells, tyres, rims, rotors and calipers.
    function wheel(s, axle) {
      const z = spec.axles[axle], r = spec.radii[axle], cx = s * spec.track[axle], halfW = axle ? .128 : .114;
      const well = r + .042;
      grid(18, 2, (u, v) => {
        const a = u * Math.PI;
        return [cx - s * (halfW + .08) + s * v * (halfW * 2 + .06), Math.max(spec.sill, r + Math.sin(a) * well), z - Math.cos(a) * well];
      }, ['satin', '#0d1014'], s === 1);
      grid(18, 1, (u, v) => [cx - s * (halfW + .05), r + Math.cos(u * TAU) * well * v, z + Math.sin(u * TAU) * well * v], ['satin', '#0b0e12'], s === 1);
      const pt = (dx, radius, a) => [cx + s * dx, r + Math.cos(a) * radius, z + Math.sin(a) * radius];
      const profile = [[-halfW, .68], [-halfW - .005, .86], [-halfW + .016, .96], [-halfW + .042, .995], [halfW - .042, 1],
        [halfW - .014, .982], [halfW + .004, .925], [halfW + .005, .79], [halfW + .006, .72], [halfW - .004, .685], [halfW - .030, .665]];
      for (let i = 0; i < profile.length - 1; i++) {
        const [x1, r1] = profile[i], [x2, r2] = profile[i + 1], rim = i >= 8;
        grid(32, 1, (u, v) => pt(lerp(x1, x2, v), r * lerp(r1, r2, v), u * TAU), [rim ? 'alloy' : 'rubber', rim ? alloy : rubber], s === -1);
      }
      grid(28, 2, (u, v) => pt(halfW - .042, r * lerp(.14, .58, v), u * TAU), ['metal', '#7e8891'], s === 1);
      grid(28, 1, (u, v) => pt(halfW - .055, r * lerp(.05, .66, v), u * TAU), ['satin', '#1b2026'], s === 1);
      block([cx + s * (halfW - .030), r + .02, z + (axle ? -1 : 1) * r * .36], [.045, r * .36, r * .22], 'caliper', spec.caliper);
      const face0 = halfW - .002;
      if (spec.wheelStyle === 'splitY') {
        for (let k = 0; k < 5; k++) for (const d of [-.18, .18]) {
          const a = k * TAU / 5;
          tube([pt(face0 - .008, r * .16, a), pt(face0 - .004, r * .40, a + d * .45), pt(face0, r * .68, a + d)], .016, 'alloy', '#cfd7df');
        }
      } else if (spec.wheelStyle === 'star10') {
        for (let k = 0; k < 10; k++) {
          const a = k * TAU / 10;
          tube([pt(face0 - .010, r * .16, a), pt(face0, r * .68, a + .08)], .014, 'metal', '#6e7782');
        }
      } else if (spec.wheelStyle === 'spider5') {
        for (let k = 0; k < 5; k++) for (const d of [-.09, .09]) {
          const a = k * TAU / 5;
          tube([pt(face0 - .008, r * .16, a + d * .6), pt(face0 + .002, r * .68, a + d)], .015, 'alloy', '#d8dfe6');
        }
      } else if (spec.wheelStyle === 'meshGT') {
        for (let k = 0; k < 7; k++) for (const d of [-.17, .17]) {
          const a = k * TAU / 7;
          tube([pt(face0 - .012, r * .16, a), pt(face0 - .006, r * .44, a + d * .5), pt(face0, r * .68, a + d)], .013, 'metal', '#5d6670');
        }
      } else {
        for (let k = 0; k < 5; k++) {
          const a = k * TAU / 5;
          const blade = [[.15, -.16], [.42, -.02], [.67, .02], [.68, .32], [.62, .42], [.40, .24], [.16, .12]];
          poly(blade.map(([radius, da]) => pt(face0 - .003, r * radius, a + da)), 'carbon', '#242b33', s === -1);
          const bright = [[.16, -.15], [.40, -.06], [.66, .02], [.67, .14], [.44, .08], [.19, -.02]];
          poly(bright.map(([radius, da]) => pt(face0 + .004, r * radius, a + da)), 'alloy', '#d6dde4', s === -1);
        }
      }
      grid(18, 1, (u, v) => pt(face0 + .006, r * .15 * v, u * TAU), ['alloy', chrome], s === 1);
      grid(14, 1, (u, v) => pt(face0 + .010, r * .07 * v, u * TAU), ['satin', trim], s === 1);
      tube(Array.from({length: 15}, (_, i) => {
        const p = side(z + (r + .046) * Math.sin(-Math.PI / 2 + i / 14 * Math.PI), 1, s);
        return [p[0] + s * .005, p[1] + .004, p[2]];
      }), .012, 'carbon', carbon);
    }
    for (const s of [-1, 1]) {
      wheel(s, 0);
      wheel(s, 1);
    }

    // 9. One merged mesh per finish; reflections come from the scene environment.
    const finishes = {
      paint: {physical: true, roughness: .18, metalness: .58, clearcoat: 1, clearcoatRoughness: .075},
      glass: {physical: true, roughness: .09, metalness: .38, clearcoat: 1, clearcoatRoughness: .06},
      carbon: {physical: true, roughness: .34, metalness: .32, clearcoat: .55, clearcoatRoughness: .22},
      alloy: {roughness: .22, metalness: .84},
      metal: {roughness: .28, metalness: .76},
      caliper: {roughness: .30, metalness: .28},
      satin: {roughness: .62, metalness: .16},
      rubber: {roughness: .86, metalness: .02}
    };
    for (const [kind, batch] of batches) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(batch.p, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(batch.n, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(batch.c, 3));
      geo.computeBoundingSphere();
      const lit = kind === 'headlight' || kind === 'taillight';
      let mat;
      if (lit) {
        mat = new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false});
        mat.color.setScalar(kind==='taillight'?4.3:2.);
      } else {
        const {physical, ...finish} = finishes[kind];
        mat = new (physical ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({vertexColors: true, side: T.DoubleSide, ...finish});
      }
      const mesh = new T.Mesh(geo, mat);
      mesh.name = kind;
      mesh.castShadow = !lit;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    // 10. Accessories: a swan-neck rear wing or a four-lamp rally bar.
    if (kit === 'wing' || kit === 'rally') {
      const carbonMat = new T.MeshStandardMaterial({color: 0x20262c, metalness: .38, roughness: .34});
      const alloyMat = new T.MeshStandardMaterial({color: 0x8d97a0, metalness: .74, roughness: .26});
      const paintMat = new T.MeshPhysicalMaterial({color: paint, metalness: .50, roughness: .22, clearcoat: 1, clearcoatRoughness: .12});
      const lampMat = new T.MeshBasicMaterial({color: 0xfff0c2, toneMapped: false});
      const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
        const mesh = new T.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.rotation.set(rx, ry, rz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        root.add(mesh);
        return mesh;
      };
      if (kit === 'wing') {
        const {z, base, lift, span} = spec.wing, top = base + lift;
        for (const s of [-1, 1]) {
          part(new T.BoxGeometry(.046, lift + .04, .11), carbonMat, s * .46, base + lift / 2, z, .16, 0, s * .06);
          part(new T.BoxGeometry(.034, .145, .32), paintMat, s * span, top + .035, z + .02, -.08);
        }
        part(new T.SphereGeometry(1, 24, 8), carbonMat, 0, top, z + .01, .09).scale.set(span + .015, .032, .155);
        part(new T.BoxGeometry(span * 1.94, .016, .022), alloyMat, 0, top + .014, z + .142, .09);
      } else {
        const {z, roof} = spec.rally;
        for (const s of [-1, 1]) part(new T.BoxGeometry(.056, .10, .11), carbonMat, s * .38, roof + .02, z);
        part(new T.BoxGeometry(1.04, .042, .072), alloyMat, 0, roof + .075, z);
        for (const x of [-.38, -.13, .13, .38]) {
          part(new T.CylinderGeometry(.092, .088, .105, 18), carbonMat, x, roof + .155, z, Math.PI / 2);
          part(new T.CylinderGeometry(.075, .075, .016, 18), lampMat, x, roof + .155, z - .056, Math.PI / 2);
        }
      }
    }
    return root;
  }

  return {ids, ready: Promise.resolve(), create, rearMount};
})();
