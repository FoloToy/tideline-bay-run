/* Azure E-9: electric single-seater. Faceted delta body, shrouded front wheels, canted twin fins, light blades. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {TAU, lerp, smooth, smoother, clamp} = K, {rect, BOTH} = P;
  const FRONT = -1.52, REAR = 1.46, RF = .345, RR = .355, GLOW = 'drl#39c9ff';

  function hull(out, q) {
    const S = [ // z, top, cant, belt, shoulder (chine), waist, lower, rocker, floor
      [-2.66, .292, [.05, .29], [.085, .28], [.108, .258], [.1, .238], [.082, .222], [.06, .214], .212], [-2.2, .372, [.075, .368], [.135, .345], [.18, .3], [.16, .262], [.125, .236], [.08, .222], .216],
      [-1.6, .497, [.1, .49], [.195, .445], [.265, .375], [.23, .305], [.165, .25], [.1, .224], .21], [-1.0, .612, [.14, .602], [.265, .535], [.36, .44], [.315, .325], [.24, .22], [.16, .158], .14],
      [-.5, .676, [.2, .664], [.335, .588], [.495, .465], [.44, .305], [.36, .165], [.28, .092], .072], [0, .688, [.255, .676], [.42, .6], [.655, .47], [.6, .29], [.5, .135], [.42, .07], .055],
      [.5, .678, [.28, .666], [.49, .596], [.755, .48], [.7, .29], [.6, .13], [.5, .07], .055], [.92, .63, [.25, .618], [.47, .56], [.755, .485], [.7, .3], [.6, .14], [.5, .07], .055],
      [1.3, .56, [.19, .548], [.345, .5], [.52, .43], [.48, .29], [.42, .16], [.36, .09], .07], [1.8, .48, [.12, .47], [.2, .43], [.29, .375], [.27, .28], [.24, .19], [.2, .14], .12], [2.24, .42, [.09, .412], [.13, .385], [.16, .345], [.15, .29], [.135, .24], [.11, .2], .19]];
    const col = (i) => S.map((s) => [s[0], ...[].concat(s[i])]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: col(1), cant: col(2), belt: col(3), shoulder: col(4), waist: col(5), lower: col(6), rocker: col(7), floor: col(8), inset: .6,
      crown: [[-9, .5, .25], [9, .5, .25]], dense: [-2.6, -.5, .4, .95], near: .06, far: .15, fine: [[-2.66, -2.3], [-.7, 1.1]], tight: {cant: .16, belt: .1, shoulder: .08, lower: .14, rocker: .14},
      nose: {z: -2.66, mouth: .252, edge: .02, fade: .2, plan: [[0, 0], [.06, .012], [.11, .06]], prof: [[.2, .05], [.25, 0], [.3, .03]]}, tail: {z: 2.24, mouth: .3, edge: .02, fade: .1, plan: [[0, 0], [.3, 0]], prof: [[0, 0], [1, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), top = {u: [-1, 5.6]}, upper = {u: [2.6, 7.4]}, under = {u: [6.4, 12.6]};
    b.region('top', [[-.3, -.6], [.09, -.6, .05], [.2, -.46, .1], [.27, -.16, .18], [.278, .2, .2], [.235, .45, .06], [-.3, .46]], {name: 'cockpit', gone: true, size: .018, u: [-1, 6], dir: [0, -1, 0], lips: [[.012, 'paint'], [.03, 'satinblack'], [.36, 'tub']]});
    b.region('top', [[-.2, -1.0], [.06, -1.02, .02], [.12, -.84, .08], [.14, -.655, .04], [-.2, -.66]], {name: 'visor', style: 'satinblack', depth: .002, wall: 'seam', only: ['body'], ...top});
    // Under the chine everything is carbon; above it angular shards of colour.
    b.region('side', [[-2.8, .05], [-2.8, .255], [-2.2, .3], [-1.6, .372], [-1.0, .435], [-.5, .458], [0, .462], [.5, .47], [.92, .474], [1.3, .42], [1.8, .37], [2.4, .34], [2.4, .05]], {name: 'belly', style: 'tub', wall: 'seam', u: [5.6, 15], only: ['body']});
    b.region('top', [[-.2, -2.8], [.07, -2.8], [.082, -1.75], [.02, -1.02], [-.2, -1.0]], {name: 'spear', style: 'second', wall: 'seam', only: ['body'], ...top});
    b.region('top', [[.7, .34], [.36, .74], [.44, .82], [.9, .42]], {name: 'shard', style: 'second', wall: 'seam', only: ['body'], u: [2, 7.2]}); b.region('top', [[.5, .82], [.62, .72], [.9, .9], [.9, 1.06]], {name: 'shard2', style: 'ink', wall: 'seam', only: ['body'], u: [2, 7.2]});
    b.region('top', [[.36, -.5], [.5, -.34], [.56, -.14], [.36, -.36]], {name: 'shard3', style: 'second', wall: 'seam', only: ['body'], u: [2, 7.2]});
    // Battery-cooler inlets sit below the chine; NACA scoops feed the inverter.
    b.region('side', [[-.36, .4, .02], [.06, .418, .02], [.12, .2, .03], [-.12, .16, .04]], {name: 'inlet', style: 'soot', depth: .16, wall: 'carbon', dir: [-1, 0, 0], u: [6, 12], size: .016});
    b.region('top', [[.335, .32, .01], [.43, .52, .03], [.4, .6, .02], [.3, .58, .02]], {name: 'naca', style: 'soot', depth: .03, wall: 'satinblack', size: .013, u: [2, 6.4]});
    b.seam('top', [[-.3, -1.96], [.4, -1.96]], {open: true, width: .005, only: ['body', 'spear'], u: [-1, 7]}); b.seam('side', [[-.98, .7], [-1.02, .43]], {open: true, width: .005, only: ['body'], u: [3, 7]});
    b.seam('top', [[.24, .5], [.42, .22, .04], [.8, .12]], {open: true, width: .005, only: ['body', 'shard'], u: [1.6, 7]}); b.seam('top', [[0, 1.02], [.8, 1.12]], {open: true, width: .005, only: ['body', 'shard2'], u: [1, 7]});
    if (q > .6) { P.bolts(b, 'top', [[.1, -1.92], [.1, -2.0], [.12, -1.1], [.18, -1.06], [.46, .26], [.6, .2], [.4, 1.0], [.56, 1.02], [.3, -.44]], {u: [-1, 7]}); P.bolts(b, 'side', [[.3, .36], [.6, .36], [.9, .36], [.3, .16], [.6, .16]], under); }
    for (const side of [-1, 1]) {
      b.print('side', [.4, .335], [.5, .106], rect('azure'), 'print', {side, ...under, nu: 14, nv: 4});
      b.print('side', [-.72, .325], [.33, .071], rect('volt'), 'print', {side, ...under, nu: 10}); if (q > .6) b.print('side', [.3, .215], [.32, .05], rect('northquay'), 'print', {side, ...under, nu: 10});
    }
    b.print('top', [0, -2.3], [.12, .075], [0, 0, 1, 1], 'number', {ahead: true, u: [-1, 3.2], nu: 6, nv: 5}); b.print('top', [0, -1.4], [.17, .029], rect('folotoy'), 'printink', {ahead: true, u: [-1, 3]});
    b.close();
    // Chine light: a thread of blue that runs into the inlet.
    out.tube(b.path('side', [[-.95, .428], [-.5, .452], [-.05, .458]], .001, {u: [5.4, 8], step: .06}), .004, GLOW, {...BOTH, n: 5});
    return b;
  }

  function spine(out, q) {
    const n = [ // z, top, cant, belt, shoulder, waist, lower, rocker
      [.4, .965, [.05, .958], [.085, .93], [.105, .87], [.125, .78], [.16, .68], [.2, .58]], [.66, .95, [.042, .94], [.075, .9], [.105, .83], [.14, .74], [.2, .64], [.25, .54]], [1.0, .87, [.03, .855], [.06, .81], [.1, .73], [.15, .64], [.21, .55], [.25, .46]],
      [1.5, .73, [.024, .714], [.052, .67], [.09, .6], [.13, .52], [.17, .44], [.19, .36]], [2.0, .58, [.024, .566], [.05, .53], [.08, .48], [.1, .42], [.11, .36], [.12, .3]]];
    const col = (i) => n.map((s) => [s[0], ...[].concat(s[i])]);
    const b = new K.Body(K.loft({
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: col(1), cant: col(2), belt: col(3), shoulder: col(4), waist: col(5), lower: col(6), rocker: col(7), floor: .3, inset: .6, crown: [[-9, .55, .25], [9, .55, .25]], dense: [.45], near: .06, far: .15,
      tight: {cant: .16, belt: .14, shoulder: .14, lower: .18, rocker: .2}, nose: {z: .4, mouth: .85, edge: .02, fade: .3, plan: [[0, 0], [.1, .01], [.25, .1]], prof: [[.5, .1], [.75, .02], [.86, 0], [.97, .04]]}, tail: {z: 2.0, mouth: .44, edge: .02, fade: .1, plan: [[0, 0], [.2, 0]], prof: [[0, 0], [1, 0]]}
    }), q, out), flank = {u: [2, 11.6]};
    b.region('side', [[.3, .3], [.3, .7], [.7, .66], [1.4, .5], [2.2, .4], [2.2, .2]], {name: 'low', style: 'second', wall: 'seam', ...flank, only: ['body']});
    b.region('side', [[.3, .7], [.3, .72], [.7, .68], [1.4, .52], [2.2, .42], [2.2, .4], [1.4, .5], [.7, .66]], {name: 'pin', style: 'ink', wall: 'seam', ...flank, only: ['body']});
    b.seam('side', [[.62, .98], [.6, .5]], {open: true, width: .005, ...flank, only: ['body', 'low', 'pin']});
    if (q > .6) for (let k = 0; k < 5; k++) { const z = 1.14 + k * .07, y = .69 - k * .018; b.region('side', [[z, y - .03, .005], [z + .018, y - .034, .005], [z + .06, y + .04, .005], [z + .04, y + .044, .005]], {name: 'gill' + k, style: 'soot', depth: .012, wall: 'satinblack', size: .012, ...flank}); }
    for (const side of [-1, 1]) b.print('side', [.84, .765], [.2, .13], [0, 0, 1, 1], 'number#0c0e12', {side, ...flank, nu: 9, nv: 7});
    b.close();
    // A-frame hoop with a sensor crown, then a low dorsal keel.
    for (const s of [-1, 1]) out.strut([s * .17, .66, .47], [s * .035, 1.03, .5], .1, .026, 'satinblack', {n: 12});
    out.box([0, 1.03, .5], [.1, .04, .13], 'second', {bevel: .012}); out.blob([0, 1.065, .49], [.21, .03, .1], 'second', {power: 3.4, segs: out.seg(20, 12), rows: 6}); out.box([0, 1.066, .437], [.15, .008, .006], GLOW, {bevel: 0});
    const crest = K.spline([[.6, .93], [1.0, .925], [1.5, .87], [2.06, .78]], true), root = K.spline([[.6, .9], [1, .85], [1.5, .71], [2.06, .54]], true);
    out.sheet((u, v) => { const z = lerp(.6, 2.06, u); return [0, lerp(root(z)[0], Math.max(root(z)[0] + .01, crest(z)[0]), v), z + .06 * v * smooth(.7, 1, u)]; }, 20, 5, .008, 'paint');
  }

  // Wheel shroud: a folded shell over each front tyre, open underneath, slotted on top.
  const lid = K.spline([[-2.42, .3], [-2.26, .42], [-2.02, .6], [-1.75, .73], [-1.5, .775], [-1.22, .75], [-.95, .655], [-.72, .535]], true);
  const outer = K.spline([[-2.42, .86], [-2.1, .925], [-1.5, .945], [-1.0, .92], [-.72, .85]], true), inner = K.spline([[-2.42, .62], [-2.1, .575], [-1.5, .57], [-1.0, .585], [-.72, .66]], true);
  const cowl = (u, v) => {
    const z = lerp(-2.42, -.72, u), y = lid(z)[0], x0 = inner(z)[0], x1 = outer(z)[0], drop = lerp(.1, .06, smooth(0, .8, u));
    const skirt = lerp(y - drop, .1, smooth(-1.86, -1.98, z)) - .06 * smooth(-1.12, -.9, z);
    if (v < .2) return [x0 + .012 * (1 - v / .2), lerp(y - drop * .9, y - .012, v / .2), z];
    if (v < .8) { const t = (v - .2) / .6; return [lerp(x0, x1 - .02, t), y - .012 + .02 * t - .012 * smooth(.7, 1, t) * 0, z]; }
    const t = (v - .8) / .2; return [lerp(x1 - .02, x1 + .012 * (1 - t), Math.min(1, t * 3)) - .02 * t * smooth(-1.86, -1.98, z), lerp(y + .008, skirt, t), z];
  };
  function shrouds(out, q) {
    out.sheet(cowl, 46, 15, .01, 'paint', {...BOTH, crease: 28});
    // Coloured crest and carbon lips following the fold.
    const edge = (v, r, style, u0 = 0, u1 = 1) => { const line = []; for (let k = 0; k <= 34; k++) line.push(cowl(lerp(u0, u1, k / 34), v)); out.tube(line, r, style, {...BOTH, n: 6}); };
    edge(.8, .0085, 'second'); edge(.2, .007, 'satinblack'); edge(1, .0115, 'satinblack'); edge(0, .0095, 'satinblack');
    for (const u of [.42, .62]) { const p = cowl(u, .3), r = cowl(u, 1); out.strut([p[0], p[1] - .02, p[2]], [.56, .46, FRONT + (u - .52) * .5], .05, .014, 'carbon', BOTH); out.strut([p[0] + .02, p[1] - .012, p[2]], [r[0] - .012, r[1] + .05, r[2]], .03, .008, 'satinblack', BOTH); }
    for (let k = 0; k < 5; k++) { const u = .33 + k * .035; out.sheet((a, b) => { const p = cowl(u + .022 * b, lerp(.28, .7, a)); return [p[0], p[1] + .009 + .012 * b, p[2]]; }, 6, 2, .004, k % 2 ? 'second' : 'satinblack', BOTH); }
    // Blade lamps fold round the leading edge.
    const lamp = []; for (let k = 0; k <= 12; k++) { const p = cowl(.028, lerp(.26, .79, k / 12)); lamp.push([p[0], p[1] - .006, p[2] - .012]); }
    lamp.push(...[.86, .92, .97].map((v) => { const p = cowl(.028, v); return [p[0] + .004, p[1], p[2] - .008]; })); out.tube(lamp, .0135, 'gloss', {...BOTH, n: 8}); out.tube(lamp.map(([x, y, z]) => [x, y, z - .0085]), .0072, 'drl', {...BOTH, n: 7});
    out.box([.735, .235, -2.32], [.25, .085, .06], 'gloss', {...BOTH, bevel: .012});
    for (let k = 0; k < 3; k++) { const c = [.655 + k * .08, .236, -2.352]; P.turn(out, c, [0, 0, -1], [[-.02, .031], [.006, .032], [.01, .027]], 22, 'satin', BOTH); P.turn(out, c, [0, 0, -1], [[-.01, .027], [.004, .022], [.01, .011], [.011, 0]], 20, 'beam', BOTH); }
    for (const s of [-1, 1]) {
      out.patch((u, v) => { const p = cowl(lerp(.06, .245, s > 0 ? 1 - u : u), lerp(.955, .875, 1 - v)); return {p: [s * (p[0] + .0065), p[1], p[2]], n: [s, 0, 0]}; }, rect('saltline'), 'printink', {nu: 8, nv: 3});
      out.patch((u, v) => { const p = cowl(lerp(.64, .86, v), lerp(.28, .72, s > 0 ? u : 1 - u)); return {p: [s * p[0], p[1] + .006, p[2]], n: [0, .95, .3]}; }, [0, 0, 1, 1], 'number#0c0e12', {nu: 6, nv: 5});
    }
    // Delta plane joins nose to shrouds; a second element hangs beneath.
    out.sheet((u, v) => { const x = lerp(0, .64, v), z = lerp(-2.62 + .28 * v ** 1.2, -2.06 + .12 * v, u); return [x, .2 + .05 * v ** 2 + .05 * u - .03 * Math.sin(Math.PI * v), z]; }, 8, 14, .012, 'carbon', BOTH);
    const wing = out.foil([[0, .1, .13, -2.6, .3, 4, 0, .08, .05], [.5, .45, .1, -2.5, .27, 6, 0, .08, .05], [1, .86, .105, -2.36, .24, 8, 2, .07, .04]], 'second', {span: 14, half: 8});
    out.foil([[0, .2, .16, -2.32, .16, 18, 0, .09, .05], [1, .62, .16, -2.24, .15, 18, 0, .09, .05]], 'carbon', {span: 8, half: 7});
    for (const s of [-1, 1]) out.patch((u, v) => { const x = s > 0 ? lerp(.76, .34, u) : -lerp(.34, .76, u); return wing.byX(x, lerp(.82, .28, v), 1); }, rect('tideline'), 'print', {nu: 14, nv: 3});
    for (const x of [.045]) out.strut([x, .23, -2.42], [x + .02, .13, -2.46], .16, .012, 'carbon', BOTH);
  }

  function rear(out, q) {
    // Floor and tall venturi with lit strakes.
    const half = K.spline([[-1.0, .3], [-.7, .55], [-.2, .74], [.4, .82], [.95, .8], [1.14, .68], [1.4, .56]], true);
    const zs = [-1.0, -.85, -.7, -.45, -.2, .1, .4, .7, .95, 1.05, 1.14, 1.27, 1.4];
    out.rings(zs.map((z) => { const w = half(z)[0], line = []; for (let k = 0; k <= 12; k++) { const t = k / 12 * 2 - 1; line.push([w * t, .048 + .05 * smooth(-.6, -1, z) + .03 * smoother(.86, 1, Math.abs(t)) * smooth(-.6, 0, z)]); } return [...line.map(([x, y]) => [x, y + .014, z]), ...line.reverse().map(([x, y]) => [x, y, z])]; }), 'carbon', {strip: true, crease: 40});
    out.tube([-.2, .1, .4, .7, .95].map((z) => [half(z)[0], .092, z]), .006, 'second', {...BOTH, n: 6});
    P.diffuser(out, {z0: 1.35, z1: 2.44, y0: .055, y1: .4, half: .53, xs: [.13, .31, .525], drop: .24, clear: .055, power: 1.7, bow: .1, lip: 'second'});
    // Tyre-wake kick panels ahead of the rear wheels.
    const kick = (u, v) => { const z = lerp(.62, 1.1, u); return [lerp(.75, .955, smooth(0, 1, u)) - .06 * v, lerp(.09, lerp(.24, .62, smooth(0, .9, u)), v), z - .05 * v * u]; };
    out.sheet(kick, 10, 6, .011, 'paint', BOTH); out.tube(Array.from({length: 11}, (_, k) => kick(k / 10, 1)), .007, 'second', {...BOTH, n: 6});
    // Canted fins: the car's signature from behind.
    const fin = (u, v) => { const lead = lerp(1.42, 2.02, v ** .85), trail = lerp(2.3, 2.52, v), z = lerp(lead, trail, u); return [lerp(.27, .565, v) + .05 * Math.sin(Math.PI * v) * (1 - u) - .02 * u, lerp(.4, 1.02, v) - .05 * (1 - u) * v ** 6, z]; };
    out.sheet(fin, 16, 14, .016, 'paint', BOTH);
    const lead = [], trail = [], tip = []; for (let k = 0; k <= 14; k++) { lead.push(fin(0, k / 14)); const p = fin(1, lerp(.06, .97, k / 14)); trail.push([p[0], p[1], p[2] + .004]); tip.push(fin(k / 14, 1)); }
    out.tube(lead, .009, 'second', {...BOTH, n: 7}); out.tube(tip, .01, 'second', {...BOTH, n: 7}); out.tube(trail, .0145, 'gloss', {...BOTH, n: 8}); out.tube(trail.map(([x, y, z]) => [x, y, z + .009]), .0088, 'tail', {...BOTH, n: 8});
    const ns = K.unit([.9, -.42, 0]);
    for (const s of [-1, 1]) {
      out.patch((u, v) => { const p = fin(lerp(.3, .93, s > 0 ? 1 - u : u), lerp(.9, .72, v)); return {p: [s * (p[0] + ns[0] * .0095), p[1] + ns[1] * .0095, p[2]], n: [s * ns[0], ns[1], 0]}; }, rect('azure'), 'printink', {nu: 8, nv: 3});
      if (q > .6) out.patch((u, v) => { const p = fin(lerp(.42, .92, s > 0 ? 1 - u : u), lerp(.62, .52, v)); return {p: [s * (p[0] + ns[0] * .0095), p[1] + ns[1] * .0095, p[2]], n: [s * ns[0], ns[1], 0]}; }, rect('kelpworks'), 'printink', {nu: 8, nv: 3});
    }
    // Two planes bridge the fins; the upper one carries the name for whoever is chasing.
    const plane = out.foil([[0, 0, .67, 2.2, .24, 14, 0, .1, .07], [1, .405, .67, 2.22, .24, 14, 0, .1, .07]], 'second', {span: 10, half: 9});
    out.foil([[0, 0, .52, 2.16, .2, 12, 0, .1, .06], [1, .33, .52, 2.18, .2, 12, 0, .1, .06]], 'carbon', {span: 8, half: 8});
    for (const c of [1, -1]) out.patch((u, v) => plane.byX(lerp(-.33, .33, u), c > 0 ? lerp(.3, .9, v) : lerp(.96, .45, v), c), rect('azure'), 'print', {nu: 14, nv: 3});
    out.tube([-1, -.5, 0, .5, 1].map((k) => { const p = plane.byX(k * .39, .99, 1).p; return [p[0], p[1] + .002, p[2] + .004]; }), .0056, 'tail', {n: 6});
    // Motor housing, crash box and rain light.
    const loop = (z, w, y, h) => Array.from({length: 18}, (_, k) => { const a = TAU * k / 18, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .5 * w, y + Math.sign(s) * Math.abs(s) ** .5 * h, z]; });
    out.rings([loop(1.3, .16, .3, .15), loop(1.7, .13, .31, .12), loop(2.0, .085, .32, .08), loop(2.5, .055, .335, .055), loop(2.512, .046, .335, .046)], 'carbon', {crease: 40});
    P.lampGrid(out, [0, .335, 2.518], 4, 5, .018, 'tail');
    for (const s of [-1, 1]) { P.turn(out, [s * .15, .34, REAR], [s, 0, 0], [[-.02, .13], [.07, .13], [.085, .12], [.09, .05], [.1, .045]], 30, 'alloy'); if (q > .6) for (let k = 0; k < 10; k++) { const a = TAU * k / 10; out.box([s * .195, .34 + Math.cos(a) * .132, REAR + Math.sin(a) * .132], [.07, .012, .012], 'gun', {rot: [a, 0, 0], bevel: .002}); } out.tube([[s * .12, .47, 1.3], [s * .17, .53, 1.36], [s * .19, .49, REAR]], .013, 'red#ff7a1e', {n: 8}); }
    P.turn(out, [.0, .43, 2.42], [0, 0, 1], [[0, .02], [.04, .02], [.042, .014], [.03, 0]], 12, 'red');
  }

  // Aero wheel: five broad blades over a dished disc, leaving slim cooling windows.
  const spokes = (out, {face, R, q}) => {
    out.lathe([[face - .042, R * .97], [face - .04, R * .5], [face - .05, .05]].reverse(), out.seg(48), 'dark', {crease: 40, flip: true});
    for (let k = 0; k < 5; k++) {
      const a = TAU * k / 5;
      P.blade(out, a, [[.05, 0, .022, face - .022, .02], [R * .4, .1, .042, face - .014, .02], [R * .75, .24, .066, face - .009, .02], [R * .98, .34, .07, face - .005, .018]], 'gun', {bevel: .005});
      if (q > .6) P.blade(out, a, [[R * .34, .2, .003, face - .0135, .004], [R * .75, .43, .0035, face - .0075, .004], [R * .97, .56, .004, face - .0035, .004]], 'second');
    }
  };

  P.register('azure-ev', {
    name: 'Azure E-9', scale: .9, number: '09', axles: [FRONT, REAR], radii: [RF, RR], width: [.27, .34], track: [.755, .765], rear: {y: .5, z: 2.42, width: .44},
    tyre: {tread: 'rain', ring: '#37b7ff'}, lamp: [[.735, .24, -2.38]], tail: [[.46, .75, 2.46], [0, .335, 2.54]], eye: [0, .79, .08], open: true,
    make(out, q) {
      hull(out, q); spine(out, q); shrouds(out, q); rear(out, q);
      const c = (axle) => ({x: this.track[axle], y: this.radii[axle], z: this.axles[axle], r: this.radii[axle], width: this.width[axle], axle});
      P.wishbones(out, FRONT, {in: .2, upper: .455, spread: .26, out: .6, upperOut: .47, low: .16, lower: .27, lowerOut: .21, push: .47, steer: .4, rackZ: -.14});
      P.wishbones(out, REAR, {in: .13, upper: .47, spread: .26, out: .57, upperOut: .48, low: .13, lower: .24, lowerOut: .2, push: .3, pushZ: -.1, pull: .45, axle: .35}, {shaft: true});
      P.corner(out, c(0), {rim: .7, drum: true}); P.corner(out, c(1), {rim: .7, drum: true});
      const arc = [[.315, .66, .5], [.34, .74, .27], [.34, .83, .02], [.29, .88, -.22], [.16, .897, -.4], [0, .9, -.46]];
      P.halo(out, {path: arc, foot: [0, .668, -.72], fair: [.32], fairing: 'second'});
      const run = K.spline(arc.map((p, i) => [i, ...p])), glow = []; for (let k = 0; k <= 14; k++) { const p = run(lerp(1.7, 4.9, k / 14)); glow.push([p[0], p[1] + .03, p[2]]); } out.tube([...glow, ...glow.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], .0048, GLOW, {n: 6});
      const grip = P.yoke(out, [0, .588, -.31], {rake: -.32});
      P.driver(out, [0, .748, .08], {grip, tint: 'accent', helmet: {shell: 'second', band: 'paint', flash: 'paint', visor: 'visor#0c323a'}});
      out.blob([0, .65, .41], [.52, .24, .17], 'foam', {power: 4.5, segs: out.seg(20, 12), rows: 8, shape: (p) => [p[0], p[1], p[2] - .55 * p[0] * p[0]]}); out.blob([.22, .648, .18], [.05, .13, .42], 'foam', {...BOTH, power: 4, segs: 12, rows: 7});
      out.box([0, .24, -.1], [.5, .05, 1.1], 'tub');
      P.mirror(out, [.47, .75, -.5], [[.32, .6, -.54], [.38, .59, -.4]], {size: [.2, .05, .09]});
      return [0, 1].map((i) => P.formulaWheel({r: this.radii[i], width: this.width[i], rim: .7, spokes, finish: 'gun', barrel: 'dark', lip: 'second', dish: .02, nut: 'accent'}, q));
    }
  });
})();
