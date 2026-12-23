/* Coral 67: cigar-bodied grand prix car. Riveted tub, open V8, eight trumpets, exposed suspension. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {TAU, lerp, smooth, clamp} = K, {rect, BOTH} = P;
  const FRONT = -1.2, REAR = 1.2, RF = .302, RR = .335;

  function tub(out, q) {
    const S = [ // z, half width, top, bottom
      [-2.02, .165, .445, .245], [-1.85, .215, .48, .198], [-1.55, .27, .522, .162], [-1.2, .315, .565, .138], [-.8, .35, .608, .122], [-.42, .372, .642, .116], [0, .38, .65, .114], [.4, .372, .642, .118], [.66, .35, .628, .13]];
    const oval = (a, b) => S.map(([z, w, top, low]) => [z, w * a, lerp(low, top, b)]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: S.map((s) => [s[0], s[2]]), cant: oval(.6, .95), belt: oval(.93, .8), shoulder: oval(1.03, .56), waist: oval(1.02, .42), lower: oval(.9, .16), rocker: oval(.58, .03),
      floor: S.map((s) => [s[0], s[3]]), inset: .6, crown: [[-9, .5, .2], [9, .5, .2]], dense: [-1.95, -.3, .55], near: .05, far: .13, fine: [[-2.02, -1.6], [-.5, .66]], tight: {cant: .36, belt: .34, shoulder: .34, lower: .36, rocker: .34},
      nose: {z: -2.02, mouth: .345, edge: .03, fade: .3, plan: [[0, 0], [.1, .008], [.165, .05], [.22, .11]], prof: [[.2, .02], [.34, 0], [.46, .02]]}, tail: {z: .66, mouth: .36, edge: .02, fade: .1, plan: [[0, 0], [.4, 0]], prof: [[0, 0], [1, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), top = {u: [-1, 5.6]}, flank = {u: [3.4, 12]}, ahead = {z: [-9, -1.8]};
    b.region('front', [[-.3, .284], [.06, .284, .05], [.118, .318, .05], [.118, .378, .05], [.06, .412, .05], [-.3, .412]], {name: 'mouth', style: 'soot', depth: .24, wall: 'satin', dir: [0, 0, 1], size: .012, ...ahead});
    b.region('top', [[-.3, -.36], [.12, -.35, .08], [.215, -.2, .14], [.25, .1, .2], [.235, .44, .1], [-.3, .47]], {name: 'cockpit', gone: true, u: [-1, 6], size: .016, dir: [0, -1, 0], lips: [[.01, 'paint'], [.012, 'satin'], [.3, 'tub']]});
    // Cream nose band, twin cheat lines and roundels.
    b.region('side', [[-2.2, 0], [-2.2, 1], [-1.8, 1], [-1.74, .35, .4], [-1.8, 0]], {name: 'band', style: 'second', wall: 'seam', u: [-1, 15], only: ['body']});
    b.region('side', [[-1.71, 1], [-1.65, .35, .4], [-1.71, 0], [-1.68, 0], [-1.62, .35, .4], [-1.68, 1]], {name: 'band2', style: 'second', wall: 'seam', u: [-1, 15], only: ['body']});
    b.region('side', [[-1.6, .418], [-.86, .47, .4], [-.86, .485], [-1.6, .432]], {name: 'line', style: 'second', wall: 'seam', ...flank, only: ['body']});
    b.region('side', [[-.36, .49], [.7, .49], [.7, .505], [-.36, .505]], {name: 'line2', style: 'second', wall: 'seam', ...flank, only: ['body']});
    const disc = (cx, cy, r) => Array.from({length: 28}, (_, k) => [cx + Math.cos(TAU * k / 28) * r, cy + Math.sin(TAU * k / 28) * r, 0]);
    b.region('side', disc(-.61, .4, .152), {name: 'roundel', style: 'coat', wall: 'seam', ...flank, only: ['body', 'line'], size: .014});
    b.region('top', disc(0, -1.36, .158), {name: 'roundel2', style: 'coat', wall: 'seam', u: [-1, 5], only: ['body'], size: .014});
    // Panels are riveted: bright heads along every joint.
    b.seam('side', [[-.98, 1], [-.98, 0]], {open: true, u: [-1, 14], width: .004, only: ['body', 'line', 'band', 'band2']});
    b.seam('side', [[.5, 1], [.5, 0]], {open: true, u: [-1, 14], width: .004, only: ['body', 'line2']});
    b.seam('side', [[-.98, .245], [.5, .245]], {open: true, ...flank, width: .004, only: ['body', 'roundel']});
    if (q > .6) {
      const row = (view, list, o) => P.bolts(b, view, list, {...o, r: .0042}, 'satin'), run = (a, z, n) => Array.from({length: n}, (_, k) => lerp(a, z, k / (n - 1)));
      row('side', run(-.95, .47, 40).map((z) => [z, .263]), flank); row('side', run(-.95, .47, 40).map((z) => [z, .228]), flank);
      for (const z of [-1.0, -.96, .48, .52]) row('side', run(.2, .54, 10).map((y) => [z, y]), flank);
      row('top', run(-.32, .46, 18).map((z) => [.272 - .05 * smooth(-.05, -.32, z), z]), {u: [-1, 6]});
    }
    for (const side of [-1, 1]) {
      b.print('side', [-.61, .4], [.2, .125], [0, 0, 1, 1], 'number#101216', {side, ...flank, nu: 8, nv: 6});
      b.print('side', [.08, .415], [.52, .1], rect('coral'), 'print', {side, ...flank, nu: 14, nv: 4});
      b.print('side', [-1.32, .345], [.3, .05], rect('petrel'), 'print', {side, ...flank, nu: 10});
      if (q > .6) b.print('side', [.22, .33], [.26, .044], rect('folotoy'), 'print', {side, ...flank, nu: 10});
    }
    b.print('top', [0, -1.36], [.2, .13], [0, 0, 1, 1], 'number#101216', {ahead: true, u: [-1, 5], nu: 8, nv: 6});
    b.close();
    // Mouth ring, mesh and the oil cooler behind it.
    const ring = []; for (let k = 0; k < 30; k++) { const a = TAU * k / 30, c = Math.cos(a), s = Math.sin(a); ring.push([Math.sign(c) * Math.abs(c) ** .75 * .123, .348 + Math.sign(s) * Math.abs(s) ** .75 * .067, -2.026 + Math.abs(c) ** 2 * .012]); }
    out.tube(ring, .008, 'chrome', {closed: true, n: 8});
    if (q > .6) { for (let k = -6; k <= 6; k++) out.tube([[k * .0175, .285, -1.93], [k * .0175, .411, -1.93]], .0014, 'satin', {n: 4}); for (let k = -3; k <= 3; k++) out.tube([[-.115, .348 + k * .0175, -1.932], [.115, .348 + k * .0175, -1.932]], .0014, 'satin', {n: 4}); }
    // Twist fasteners, tow eye, filler caps and a louvred nose top.
    if (q > .6) {
      for (const [x, z] of [[.1, -1.02], [.2, -1.02], [.1, -1.68], [.24, .56]]) { const c = b.skin.onto('top', x, z, top); for (const s of [-1, 1]) { P.bolt(out, [c.p[0] * s, c.p[1], c.p[2]], [c.n[0] * s, c.n[1], c.n[2]], .013, 'satin'); } }
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const c = b.on('top', s * .16, -.86 + k * .055, .004, top); out.blob(c, [.085, .02, .03], 'paint', {power: 2.4, segs: 12, rows: 6}); out.box([c[0], c[1] - .001, c[2] + .014], [.07, .012, .006], 'soot', {bevel: 0}); }
    }
    for (const z of [.02]) { const c = b.skin.onto('top', .285, z, top); P.turn(out, [c.p[0], c.p[1] - .004, c.p[2]], c.n, [[0, .042], [.012, .042], [.02, .034], [.021, 0]], 24, 'alloy', BOTH); out.box([c.p[0] + c.n[0] * .024, c.p[1] + c.n[1] * .024, z], [.012, .008, .07], 'satin', {...BOTH, bevel: .003}); }
    return b;
  }

  function cockpit(out, q) {
    // Wraparound aero screen: a real sheet of perspex with a rolled edge.
    const angle = (u) => lerp(-1.5, 1.5, u), foot = (a) => [Math.sin(a) * .262, .636 - .03 * Math.abs(Math.sin(a)) ** 2, -.05 - Math.cos(a) * .37];
    const pane = (u, v) => { const a = angle(u), [x, y, z] = foot(a), high = .15 * (.32 + .68 * Math.cos(a * .82) ** .8); return [x * (1 - .1 * v), y + high * v, z + .11 * v * Math.cos(a) + .012 * v * v]; };
    out.sheet(pane, 22, 5, .004, 'screen');
    const edge = [], base = []; for (let k = 0; k <= 26; k++) { edge.push(pane(k / 26, 1)); base.push(pane(k / 26, 0)); }
    out.tube(edge, .0045, 'satin', {n: 6}); out.tube(base, .006, 'satin', {n: 6});
    // Dash, wheel, gear lever, cushions.
    out.blob([0, .585, -.24], [.44, .11, .09], 'satinblack', {power: 3, segs: 16, rows: 7});
    for (const [x, r] of [[0, .034], [-.09, .024], [.09, .024]]) { P.turn(out, [x, .6, -.198], [0, .25, 1], [[0, r * 1.12], [.012, r * 1.1], [.014, r]], 18, 'chrome'); P.turn(out, [x, .601, -.194], [0, .25, 1], [[0, r], [.009, r * .98], [.0095, 0]], 18, 'coat'); }
    const at = K.place([0, .61, -.1], [-.42, 0, 0], null), rim = []; for (let k = 0; k < 30; k++) rim.push(at([Math.cos(TAU * k / 30) * .148, Math.sin(TAU * k / 30) * .148, 0]));
    out.tube(rim, .0135, 'leather', {closed: true, n: 8});
    for (const a of [-Math.PI / 2, .3, Math.PI - .3]) out.tube([at([Math.cos(a) * .02, Math.sin(a) * .02, -.012]), at([Math.cos(a) * .146, Math.sin(a) * .146, 0])], .009, 'alloy', {n: 6, squash: .35});
    P.turn(out, at([0, 0, -.014]), [0, .41, .91], [[0, .028], [.012, .026], [.014, 0]], 18, 'dark');
    P.driver(out, [0, .772, .21], {grip: [.142, .66, -.115], tint: 'leather', helmet: {era: 67, size: .9, visor: 'visor#3a2a14'}});
    out.blob([0, .52, .4], [.42, .34, .16], 'leather', {power: 4, segs: 18, rows: 8, shape: (p) => [p[0], p[1], p[2] - .6 * p[0] * p[0]]});
    out.box([0, .17, .05], [.44, .05, 1], 'tub');
    // Roll hoop and stays.
    out.tube([[-.19, .56, .56], [-.175, .84, .55], [-.11, .935, .55], [.11, .935, .55], [.175, .84, .55], [.19, .56, .56]], .0145, 'chrome', {n: 10});
    out.tube([[.12, .915, .555], [.17, .52, 1.02]], .0095, 'chrome', {...BOTH, n: 8});
    // Bullet mirrors on thin stalks.
    out.blob([.4, .765, -.32], [.1, .1, .15], 'chrome', {...BOTH, power: 2.1, segs: out.seg(18, 10), rows: out.seg(12, 7), shape: (p) => [p[0], p[1], Math.min(p[2], .045)]});
    out.tube([[.3, .555, -.29], [.345, .66, -.305], [.392, .745, -.315]], .0068, 'chrome', {...BOTH, n: 6});
  }

  const HEAD = .62; // bank angle from vertical
  function engine(out, q) {
    const s0 = Math.sin(HEAD), c0 = Math.cos(HEAD);
    out.box([0, .34, .95], [.25, .3, .56], 'gun', {bevel: .03}); out.box([0, .175, .95], [.21, .07, .5], 'alloy', {bevel: .02});
    if (q > .6) for (let k = 0; k < 9; k++) out.box([.128, .3, .72 + k * .058], [.012, .19, .014], 'gun', {...BOTH, bevel: .003});
    const bank = (across, up, z) => [s0 * up + c0 * across + .035, .38 + c0 * up - s0 * across, z], tilt = [0, 0, -HEAD];
    for (const s of [1, -1]) {
      const at = (p) => { const m = bank(p[0], p[1], p[2]); return [m[0] * s, m[1], m[2]]; };
      void tilt;
      const slab = (c, size, style, bevel = .012) => { const o = {bevel}; const local = K.place(c, null, null); out.box([0, 0, 0], size, style, {...o, at: (p) => at(local(p)), flip: s < 0}); };
      slab([0, .13, .95], [.19, .17, .55], 'gun', .014); slab([0, .235, .95], [.21, .07, .56], 'alloy', .01); slab([0, .2, .95], [.224, .012, .572], 'satin', .002);
      // Twin cam covers with cast ribs, nuts and script.
      for (const x of [-.058, .058]) {
        out.blob([0, 0, 0], [.084, .062, .55], 'second', {power: 4.2, segs: out.seg(14, 10), rows: 8, at: (p) => at([p[0] + x, p[1] + .286, p[2] + .95]), flip: s < 0});
        if (q > .6) for (let k = 0; k < 6; k++) for (const e of [-1, 1]) { const c = at([x + e * .045, .275, .72 + k * .092]); P.turn(out, c, [s * s0, c0, 0], [[0, .0085], [.009, .008], [.011, 0]], 6, 'satin'); }
        out.patch((u, v) => { const z = s > 0 ? lerp(1.14, .76, u) : lerp(.76, 1.14, u), p = at([x + lerp(-.014, .014, s > 0 ? v : v), .3175, z]); return {p, n: [s * s0, c0, 0]}; }, rect('tideline'), 'printink', {nu: 8, nv: 2});
      }
      // Trumpets: spun bell mouths over slide throttles, each with its injector and fuel line.
      for (let k = 0; k < 4; k++) {
        const z = .755 + k * .13, root = [s * .066, .6, z], dir = [s * .13, 1, 0], d = K.unit(dir), tip = .195 + (k % 2 ? .012 : 0);
        P.turn(out, root, dir, [[-.09, .028], [0, .028], [.02, .0275], [tip * .55, .029], [tip * .8, .034], [tip * .93, .043], [tip * .985, .054], [tip, .056], [tip + .003, .053], [tip * .97, .043], [tip * .82, .031], [tip * .5, .025], [.03, .024], [.03, 0]], 26, 'alloy', {crease: 50});
        P.turn(out, root, dir, [[-.035, .036], [-.012, .036], [-.01, .029]], 18, 'gun');
        if (q > .6) {
          P.turn(out, K.along(root, d, .05), dir, [[0, .0285], [.004, .0325], [.014, .0325], [.018, .0285]], 20, 'red');
          out.tube([K.along(root, d, .06), [s * .125, .665, z + .012], [s * .15, .7, z + .02], [s * .02, .705, z + .03], [0, .69, .95]], .0038, 'accent', {n: 5});
        }
      }
      // Four into one, tucked under the driveshaft and out to a megaphone.
      const join = [s * .235, .32, 1.42];
      for (let k = 0; k < 4; k++) {
        const z = .755 + k * .13, a = at([.1, .19, z]), drop = .045 * k;
        const path = K.spline([[0, ...a], [.25, a[0] + s * .075, a[1] - .035, z + .03], [.55, s * (.335 - .012 * k), .315 + (k % 2 ? .035 : -.01) + drop * .2, lerp(z + .14, 1.2, .35)], [.82, s * (.27 + (k < 2 ? .025 : -.02)), .32 + (k % 2 ? .026 : -.024), 1.27], [1, join[0] + (k < 2 ? s * .018 : -s * .018), join[1] + (k % 2 ? .018 : -.018), 1.42]]);
        const pts = []; for (let i = 0; i <= 16; i++) pts.push(path(i / 16)); out.tube(pts, .0205, 'exhaust', {n: out.seg(12, 8)});
      }
      P.turn(out, [s * .236, .32, 1.38], [s * .02, .06, 1], [[0, .046], [.05, .047], [.09, .038], [.14, .036], [.5, .057], [.505, .0585], [.51, .057], [.48, .052], [.24, .043], [.24, 0]], 28, 'heat', {crease: 40});
      out.tube([[s * .1, .42, 1.6], [s * .235, .385, 1.62]], .007, 'satin', {n: 6});
    }
    // Valley: distributor, ignition leads, water pipes.
    out.box([0, .53, .95], [.09, .07, .5], 'dark', {bevel: .012});
    P.turn(out, [0, .56, 1.27], [0, 1, .2], [[0, .04], [.05, .042], [.06, .036], [.085, .03], [.088, 0]], 20, 'dark');
    if (q > .6) for (let k = 0; k < 8; k++) { const s = k < 4 ? 1 : -1, z = .8 + (k % 4) * .12, e = [s * (.035 + s0 * .3), .38 + c0 * .3 + .03, z]; out.tube([[s * .015, .645, 1.285], [s * .07, .7, 1.22 - (k % 4) * .03], [e[0] * .62, .7, lerp(z, 1.2, .3)], e], .0045, 'red', {n: 5}); }
    for (const s of [-1, 1]) out.tube([[s * .2, .52, .67], [s * .25, .5, .72], [s * .24, .42, .82]], .019, 'satin', {n: 8});
    // Gearbox, ribbed and finned, with the oil tank saddled over it.
    const loop = (z, w, y, h) => Array.from({length: 20}, (_, k) => { const a = TAU * k / 20, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .6 * w, y + Math.sign(s) * Math.abs(s) ** .6 * h, z]; });
    out.rings([loop(1.2, .13, .33, .15), loop(1.3, .11, .33, .13), loop(1.34, .095, .33, .115), loop(1.62, .085, .325, .1), loop(1.66, .075, .325, .088), loop(1.75, .055, .325, .062)], 'gun', {crease: 34});
    if (q > .6) for (let k = 0; k < 6; k++) out.rings([loop(1.37 + k * .042, .099 - k * .0016, .33, .121 - k * .002), loop(1.382 + k * .042, .099 - k * .0016, .33, .121 - k * .002)], 'alloy', {crease: 30});
    P.turn(out, [0, .325, 1.72], [0, 0, 1], [[0, .062], [.03, .06], [.034, .04], [.05, .036], [.052, 0]], 20, 'alloy');
    out.blob([0, .55, 1.48], [.27, .15, .24], 'alloy', {power: 3.6, segs: out.seg(20, 12), rows: 9});
    for (const z of [1.42, 1.54]) out.blob([0, .55, z], [.278, .157, .018], 'dark', {power: 3.6, segs: out.seg(20, 12), rows: 9});
    P.turn(out, [.06, .615, 1.48], [0, 1, 0], [[0, .03], [.018, .03], [.022, 0]], 16, 'red');
  }

  function coil(out, a, b, r, turns, style) {
    const d = K.sub(b, a), len = Math.hypot(...d), n = K.unit(d), u = K.unit(K.cross(n, [0, 0, 1])), v = K.cross(n, u), pts = [], steps = Math.round(turns * (out.q > .6 ? 12 : 7));
    for (let k = 0; k <= steps; k++) { const t = k / steps, w = TAU * turns * t, c = K.along(a, n, len * lerp(.22, .84, t)); pts.push([0, 1, 2].map((i) => c[i] + (u[i] * Math.cos(w) + v[i] * Math.sin(w)) * r)); }
    out.tube(pts, .0062, style, {...BOTH, n: out.q > .6 ? 6 : 4});
    out.tube([a, K.along(a, n, len * .55)], .0165, 'satin', {...BOTH, n: 10}); out.tube([K.along(a, n, len * .5), b], .008, 'chrome', {...BOTH, n: 8});
    for (const t of [.2, .86]) P.turn(out, K.along(a, n, len * t), n, [[-.005, 0], [-.005, r * 1.2], [.005, r * 1.2], [.005, 0]], 18, 'dark', BOTH);
  }
  function chassis(out, q) {
    const arm = {style: 'chrome', chord: .026, thick: .022};
    P.wishbones(out, FRONT, {in: .25, upper: .47, spread: .15, out: .6, upperOut: .44, low: .2, lower: .2, lowerOut: .165, push: .44, pushZ: .1, pull: .2, steer: .33, rackZ: -.12}, arm);
    coil(out, [.52, .19, FRONT + .02], [.3, .475, FRONT + .03], .034, 7, 'accent');
    P.wishbones(out, REAR, {in: .1, upper: .46, spread: .1, out: .59, upperOut: .47, low: .09, lower: .2, lowerOut: .19, push: .4, pushZ: -.05, pull: .24}, arm);
    coil(out, [.53, .2, REAR + .07], [.2, .55, REAR + .09], .038, 7, 'accent');
    out.tube([[.33, .5, .62], [.59, .47, REAR - .03]], .0105, 'chrome', {...BOTH, n: 8}); out.tube([[.33, .22, .62], [.59, .2, REAR - .03]], .0105, 'chrome', {...BOTH, n: 8});
    out.tube([[.09, .335, 1.33], [.56, .335, REAR + .02]], .017, 'satin', {...BOTH, n: 12});
    for (const [x, z] of [[.15, 1.32], [.5, 1.215]]) P.turn(out, [x, .335, z], [1, 0, -.2], [[-.022, 0], [-.022, .046], [.022, .046], [.022, 0]], 18, 'rubber', BOTH);
    // Uprights and anti-roll bar.
    out.strut([.6, .15, FRONT], [.6, .47, FRONT], .07, .035, 'mag', BOTH); out.strut([.59, .17, REAR], [.59, .49, REAR], .09, .04, 'mag', BOTH);
    out.tube([[.52, .28, 1.5], [.4, .29, 1.6], [0, .285, 1.62], [-.4, .29, 1.6], [-.52, .28, 1.5]], .009, 'satin', {n: 8});
    // Night-race kit: chrome bullet lamps up front, a bar of round lamps on the gearbox.
    for (const s of [-1, 1]) {
      out.blob([s * .285, .5, -1.68], [.13, .13, .2], 'chrome', {power: 2.05, segs: out.seg(22, 12), rows: out.seg(14, 8), shape: (p) => [p[0], p[1], Math.max(p[2], -.05)]});
      P.turn(out, [s * .285, .5, -1.728], [0, 0, -1], [[0, .061], [.012, .062], [.016, .054]], 26, 'chrome'); P.turn(out, [s * .285, .5, -1.73], [0, 0, -1], [[0, .053], [.012, .044], [.018, .022], [.02, 0]], 24, 'beam');
      out.tube([[s * .19, .45, -1.68], [s * .25, .46, -1.68], [s * .28, .47, -1.68]], .009, 'chrome', {n: 8});
      P.turn(out, [s * .2, .47, 1.77], [0, 0, 1], [[-.04, .02], [-.02, .04], [.012, .042], [.016, .037]], 24, 'chrome'); P.turn(out, [s * .2, .47, 1.775], [0, 0, 1], [[0, .037], [.012, .032], [.018, .016], [.019, 0]], 22, 'tail');
      out.tube([[0, .44, 1.72], [s * .2, .45, 1.74]], .008, 'chrome', {n: 8});
    }
    P.lampGrid(out, [0, .43, 1.79], 4, 3, .018, 'tail');
  }

  // Cast magnesium wheel: six broad spokes with lightening slots, polished lip, three-eared spinner.
  const spokes = (out, {face, R, deep, q}) => {
    for (let k = 0; k < 6; k++) {
      const a = TAU * k / 6;
      P.blade(out, a, [[.045, 0, .024, face - deep, .04], [R * .42, 0, .02, face - deep * .9, .036], [R * .68, 0, .021, face - deep * .72, .032], [R * .9, 0, .036, face - deep * .52, .028], [R * .97, 0, .052, face - deep * .46, .024]], 'gold', {bevel: .007});
      if (q > .6) P.blade(out, a, [[R * .4, 0, .0065, face - deep * .9 + .002, .004], [R * .74, 0, .008, face - deep * .66 + .002, .004]], 'dark');
    }
    out.lathe([[face - deep * .4, R - .012], [face - deep * .4 - .004, R * .9], [face - deep * .4 - .02, R * .87]].reverse(), out.seg(48), 'gold', {crease: 30});
    out.lathe([[face - .004, R - .006], [face - deep * .5, R - .016]], out.seg(48), 'chrome', {crease: 40, flip: true});
    P.turn(out, [face - deep - .02, 0, 0], [1, 0, 0], [[0, .058], [.02, .056], [.026, .044], [.05, .034], [.06, .03], [.064, 0]], 24, 'gold');
    for (let k = 0; k < 3; k++) { const a = TAU * k / 3, c = Math.cos(a), s = Math.sin(a); out.box([face - deep + .045, c * .045, s * .045], [.018, .06, .017], 'chrome', {rot: [a, 0, 0], bevel: .005}); }
  };

  P.register('coral-spyder', {
    name: 'Coral 67', scale: 1.1, number: '17', axles: [FRONT, REAR], radii: [RF, RR], width: [.235, .31], track: [.7, .69], rear: {y: .235, z: 1.78, width: .36},
    tyre: {tread: 'classic'}, lamp: [[.285, .5, -1.75]], tail: [[.2, .47, 1.8], [0, .43, 1.8]], eye: [0, .82, .2], open: true,
    make(out, q) {
      tub(out, q); cockpit(out, q); engine(out, q); chassis(out, q);
      for (const axle of [0, 1]) P.corner(out, {x: this.track[axle], y: this.radii[axle], z: this.axles[axle], r: this.radii[axle], width: this.width[axle], axle}, {rim: .62, caliper: 'gun', discIn: .15});
      return [0, 1].map((i) => P.formulaWheel({r: this.radii[i], width: this.width[i], rim: i ? .62 : .66, spokes, bare: true, finish: 'chrome', blur: 'gold', barrel: 'gold', lip: 'chrome', dish: .06 + i * .025, tyre: {bulge: .02, round: .05, crown: .012}}, q));
    }
  });
})();
