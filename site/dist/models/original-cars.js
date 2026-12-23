/* Tideline originals: builds each drawn car once, bakes its occlusion and dresses it in team colours. */
window.OriginalCars = (() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, CARS = P.cars;
  const ids = Object.keys(CARS), known = (id) => (CARS[id] ? id : ids[0]);
  const SOLID = new Set(['paint', 'second', 'coat', 'trim', 'driver']), cache = new Map();

  const token = (id, quality, kit) => id + '@' + quality + '+' + kit;
  const fitted = (id, kit) => (P.kits?.[id]?.[kit] ? kit : 'stock');

  function shape(id, quality, kit) {
    const spec = CARS[id], out = new K.Assembly(quality), wheels = spec.make(out, quality), extra = [], pack = (assembly) => {
      const sets = {};
      for (const name of assembly.batches.keys()) sets[name] = assembly.arrays(name, spec.scale);
      return sets;
    };
    P.kits?.[id]?.[kit]?.(out, quality, wheels);
    wheels.forEach((wheel, axle) => { for (const [, b] of wheel.batches) for (const s of [-1, 1]) extra.push([b, [s * spec.track[axle], spec.radii[axle], spec.axles[axle]], s]); });
    out.occlude(extra);
    wheels.forEach((wheel) => wheel.occlude([], .035));
    return {body: pack(out), wheels: wheels.map(pack), whirls: wheels.map((w) => w.whirl)};
  }
  /* The same car from across the track: wheels sunk into the body, and every vertex drawn to the middle of its CELL-sized
     neighbourhood. Neighbourhoods are shared by all finishes, so nothing opens up between panels. */
  const CELL = .055;
  function silhouette(raw, id) {
    const spec = CARS[id], k = spec.scale, sources = new Map(), cells = new Map(), mid = [], far = {};
    const gather = (sets, side, at) => { for (const [name, s] of Object.entries(sets)) { if (!sources.has(name)) sources.set(name, []); sources.get(name).push({s, side, at}); } };
    gather(raw.body, 1, [0, 0, 0]);
    raw.wheels.forEach((sets, axle) => { for (const side of [-1, 1]) gather(sets, side, [side * spec.track[axle] * k, spec.radii[axle] * k, spec.axles[axle] * k]); });
    const flat = (name) => name === 'decal' || name === 'number', cellOf = (x, y, z) => Math.floor((x + 8) / CELL) + 1024 * (Math.floor((y + 2) / CELL) + 1024 * Math.floor((z + 8) / CELL));
    for (const [name, list] of sources) if (!flat(name)) for (const {s, side, at} of list) for (let v = 0; v < s.p.length; v += 3) {
      const x = s.p[v] * side + at[0], y = s.p[v + 1] + at[1], z = s.p[v + 2] * side + at[2], key = cellOf(x, y, z);
      let c = cells.get(key); if (c === undefined) { cells.set(key, c = mid.length / 4); mid.push(0, 0, 0, 0); }
      c *= 4; mid[c] += x; mid[c + 1] += y; mid[c + 2] += z; mid[c + 3]++;
    }
    for (const [name, list] of sources) {
      const wide = list[0].s.c.length / list[0].s.o.length, corners = new Map(), t = [], o = [], p = [], n = [], c = [], f = [], index = [];
      for (const {s, side, at} of list) {
        if (s.c.length / s.o.length !== wide) continue;
        const map = new Int32Array(s.o.length), home = new Int32Array(s.o.length);
        for (let v = 0; v < s.o.length; v++) {
          const nx = s.n[v * 3] * side, ny = s.n[v * 3 + 1], nz = s.n[v * 3 + 2] * side;
          let x = s.p[v * 3] * side + at[0], y = s.p[v * 3 + 1] + at[1], z = s.p[v * 3 + 2] * side + at[2], id = -1, key = -1;
          if (flat(name)) { x += nx * .012; y += ny * .012; z += nz * .012; home[v] = -1 - v; }
          else {
            const cell = home[v] = cells.get(cellOf(x, y, z)), m = mid[cell * 4 + 3];
            x = mid[cell * 4] / m; y = mid[cell * 4 + 1] / m; z = mid[cell * 4 + 2] / m;
            let tint = 0; for (let i = 0; i < 3; i++) tint = tint * 16 + Math.min(15, Math.round(s.c[v * wide + i] * 15));
            key = (cell * 27 + (Math.round(nx * 1.3) + 1) * 9 + (Math.round(ny * 1.3) + 1) * 3 + Math.round(nz * 1.3) + 1) * 4096 + tint; id = corners.get(key) ?? -1;
          }
          if (id < 0) {
            id = o.length; if (key >= 0) corners.set(key, id);
            p.push(x, y, z); n.push(0, 0, 0); o.push(s.o[v]);
            if (s.t) t.push(s.t[v * 2], s.t[v * 2 + 1]); if (s.f) f.push(s.f[v * 2], s.f[v * 2 + 1]);
            for (let i = 0; i < wide; i++) c.push(s.c[v * wide + i]);
          }
          n[id * 3] += nx; n[id * 3 + 1] += ny; n[id * 3 + 2] += nz; map[v] = id;
        }
        for (let i = 0; i < s.i.length; i += 3) {
          const a = s.i[i], b = s.i[i + 1], d = s.i[i + 2];
          if (home[a] !== home[b] && home[b] !== home[d] && home[a] !== home[d]) index.push(map[a], map[b], map[d]);
        }
      }
      if (!index.length) continue;
      for (let v = 0; v < n.length; v += 3) { const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1; n[v] /= l; n[v + 1] /= l; n[v + 2] /= l; }
      far[name] = {t: t.length ? new Float32Array(t) : null, o: new Float32Array(o), p: new Float32Array(p), n: new Float32Array(n), c: new Float32Array(c), f: f.length ? new Float32Array(f) : null, i: o.length > 65535 ? new Uint32Array(index) : new Uint16Array(index)};
    }
    return far;
  }
  // Parts of a car at a distance, wearing the same coats as the near one.
  function distant(id, quality, kit, mats) {
    const T = window.THREE, name = known(id), made = parts(name, quality, fitted(name, kit)), group = new T.Group();
    if (!made.far) {
      const raw = (g) => { const a = g.attributes, list = (key) => a[key]?.array || null; return {t: list('uv'), o: list('occ'), p: list('position'), n: list('normal'), c: list('color'), f: list('finish'), i: g.index.array}; };
      const open = (sets) => Object.fromEntries(Object.entries(sets).map(([key, g]) => [key, raw(g)])), sets = made.hint || silhouette({body: open(made.geos), wheels: made.wheels.map(open)}, name);
      made.far = Object.fromEntries(Object.entries(sets).map(([key, set]) => [key, K.solidify(set)])); made.hint = null;
    }
    for (const [key, g] of Object.entries(made.far)) { const m = new T.Mesh(g, mats[key]); m.name = key; m.renderOrder = key === 'glass' ? 2 : key === 'decal' || key === 'number' ? 1 : 0; group.add(m); }
    group.name = 'distant';
    return group;
  }
  function parts(id, quality, kit) {
    const key = token(id, quality, kit), held = cache.get(key);
    if (held?.geos) return held;
    const raw = held || shape(id, quality, kit), solid = (sets) => Object.fromEntries(Object.entries(sets).map(([name, set]) => [name, K.solidify(set)]));
    const made = {geos: solid(raw.body), wheels: raw.wheels.map(solid), whirls: raw.whirls.map((w) => P.whirl(window.THREE, w, CARS[id].scale)), tint: raw.whirls[0].tint, hint: raw.far};
    cache.set(key, made);
    return made;
  }

  /* A second thread shapes the cars nobody has asked for yet, so picking one never stops the picture.
     It only fills the cache: without it every car is still shaped on demand. */
  let forge = null, awaited = null;
  const asked = new Set(), sources = typeof document === 'undefined' ? [] : [...document.scripts].filter((s) => (s.src ? /\/models\/(car-\w+|original-cars)\.js/.test(s.src) : /window\.(CarKernel|CarParts|OriginalCars)\b/.test(s.text)));
  function prepare(list) {
    if (forge === null) {
      try {
        const lines = ['self.window=self;', ...sources.map((s) => (s.src ? 'importScripts(' + JSON.stringify(s.src) + ');' : s.text)), 'OriginalCars.serve();'];
        const url = URL.createObjectURL(new Blob([lines.join('\n')], {type: 'text/javascript'}));
        forge = new Worker(url);
        forge.onmessage = ({data}) => { if (!cache.has(data.key)) cache.set(data.key, data.raw); if (awaited?.key === data.key) awaited.done(); };
        forge.onerror = (e) => { e.preventDefault?.(); forge.terminate(); forge = false; awaited?.done(); };
      } catch (e) { forge = false; }
    }
    if (!forge) return false;
    for (const [id, quality, wish] of list) {
      const name = known(id), kit = fitted(name, wish), key = token(name, quality, kit);
      if (cache.has(key) || asked.has(key)) continue;
      asked.add(key); forge.postMessage([name, quality, kit]);
    }
    return true;
  }
  function serve() {
    self.onmessage = ({data: [id, quality, kit]}) => {
      const raw = shape(id, quality, kit), list = [];
      if (quality < 1) raw.far = silhouette(raw, id);
      for (const sets of [raw.body, ...raw.wheels, raw.far || {}]) for (const set of Object.values(sets)) for (const a of Object.values(set)) if (a) list.push(a.buffer);
      self.postMessage({key: token(id, quality, kit), raw}, list);
    };
  }
  function rearMount(id) {
    const {rear, scale} = CARS[known(id)];
    return {y: rear.y * scale, z: rear.z * scale, width: rear.width * scale};
  }

  function create(id, colours, kit = 'stock', quality = 1, number, stage = 'show') {
    const T = window.THREE, key = known(id), spec = CARS[key], made = parts(key, quality, fitted(key, kit)), root = new T.Group(), k = spec.scale;
    const mats = P.kit(T, Array.isArray(colours) ? colours : [colours, '#ff5a36'], number || spec.number, spec.tyre, stage);
    mats.whirl = new T.MeshStandardMaterial({vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, roughness: .42, metalness: .55, opacity: 0});
    const add = (parent, geos) => {
      for (const name of Object.keys(geos)) {
        const m = new T.Mesh(geos[name], mats[name]), solid = SOLID.has(name) || name === 'tyre';
        m.name = name; m.castShadow = solid; m.receiveShadow = solid;
        if (name === 'glass') m.renderOrder = 2;
        if (name === 'decal' || name === 'number') m.renderOrder = 1;
        parent.add(m);
      }
    };
    root.name = 'Tideline ' + spec.name;
    add(root, made.geos);
    root.userData.wheels = [];
    for (let axle = 0; axle < 2; axle++) for (const side of [-1, 1]) {
      const hub = new T.Group();
      hub.name = 'wheel'; add(hub, made.wheels[axle]);
      const blur = new T.Mesh(made.whirls[axle], mats.whirl); blur.name = 'whirl'; blur.visible = false; blur.renderOrder = 1; hub.add(blur);
      hub.position.set(side * spec.track[axle] * k, spec.radii[axle] * k, spec.axles[axle] * k);
      hub.rotation.order = 'YXZ'; hub.rotation.y = side < 0 ? Math.PI : 0;
      root.add(hub);
      root.userData.wheels.push({mesh: hub, side, axle, radius: spec.radii[axle] * k, base: hub.rotation.y});
    }
    root.userData.spec = {lamps: (spec.lamp || []).map((p) => p.map((v) => v * k)), tails: (spec.tail || []).map((p) => p.map((v) => v * k)), open: !!spec.open, materials: mats};
    return root;
  }
  // The car the garage opens with. Shaping it here would freeze the page before it had shown anything.
  function first() {
    if (typeof document === 'undefined') return Promise.resolve();
    let kept = {}; try { kept = JSON.parse(localStorage.getItem('tideline.garage.v1')) || {}; } catch (e) {}
    const id = known(kept.model), kit = kept.kit || 'stock';
    return new Promise((resolve) => {
      const late = setTimeout(resolve, 2500);
      awaited = {key: token(id, 1, fitted(id, kit)), done() { clearTimeout(late); awaited = null; resolve(); }};
      if (!prepare([[id, 1, kit]])) awaited.done();
    });
  }
  let settled = false;
  const ready = first().then(() => { settled = true; });
  return {ids, ready, get settled() { return settled; }, create, distant, prepare, serve, rearMount};
})();
