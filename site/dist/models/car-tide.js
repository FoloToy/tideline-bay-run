/* Tide F-07: ground-effect single-seater. Drawn at full size (5.5 m) and scaled to the grid when built. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {lerp, smooth, smoother, clamp} = K, {rect, BOTH} = P;
  const FRONT = -1.8, REAR = 1.76;

  // Rounded box section from [z, half width, top, bottom, crown, shoulder drop, chine].
  function hull(keys) {
    const pick = (f) => keys.map((k) => [k[0], ...f(k[1], k[2], k[3], k[4] ?? .012, k[5] ?? .28, k[6] ?? .8)]);
    return {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'],
      top: pick((w, t) => [t]), cant: pick((w, t, b, c) => [w * .66, t - c]), belt: pick((w, t, b, c) => [w * .95, t - c - (t - b) * .07]),
      shoulder: pick((w, t, b, c, s) => [w, t - (t - b) * s]), waist: pick((w, t, b) => [w * .985, lerp(b, t, .45)]),
      lower: pick((w, t, b, c, s, k) => [w * lerp(k, 1, .55), lerp(b, t, .16)]), rocker: pick((w, t, b, c, s, k) => [w * k, b + .004]),
      floor: pick((w, t, b) => [b]), inset: .6, crown: [[-9, .5, .3], [9, .5, .3]]
    };
  }

  function tub(out, q) {
    const form = {
      ...hull([[-2.94, .098, .262, .15, .008, .4, .84], [-2.7, .118, .325, .152, .01, .34, .82], [-2.35, .142, .41, .19, .012, .3, .8], [-1.95, .166, .505, .285, .012, .26, .78], [-1.55, .2, .582, .318, .014, .26, .72],
        [-1.15, .245, .64, .27, .016, .26, .6], [-.8, .295, .675, .2, .016, .26, .55], [-.45, .33, .69, .14, .014, .26, .6], [0, .345, .694, .1, .012, .26, .7], [.5, .335, .69, .1, .012, .28, .7], [.95, .29, .64, .1, .02, .3, .7]]),
      dense: [-2.9, -.6, .4], fine: [[-2.94, -2.5], [-.75, .5]], near: .06, far: .16, tight: {cant: .3, belt: .26, shoulder: .3, lower: .3, rocker: .24},
      nose: {z: -2.94, mouth: .2, edge: .02, fade: .22, plan: [[0, 0], [.05, .006], [.085, .03], [.12, .075]], prof: [[.13, .03], [.18, .004], [.21, 0], [.25, .012], [.29, .035]]},
      tail: {z: .95, mouth: .4, edge: .04, fade: .2, plan: [[0, 0], [.3, 0]], prof: [[0, 0], [.7, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), top = {u: [-1, 5.4]}, flank = {u: [3.4, 11.4]};
    // Cockpit opening: narrow at the wheel, wide at the shoulders.
    b.region('top', [[-.3, -.6], [.1, -.6, .06], [.2, -.5, .12], [.262, -.2, .2], [.272, .2, .2], [.24, .46, .06], [-.3, .47]], {name: 'cockpit', gone: true, size: .02, u: [-1, 6], dir: [0, -1, 0], lips: [[.012, 'paint'], [.03, 'satinblack'], [.36, 'tub']]});
    b.region('top', [[-.2, -1.02], [.06, -1.03, .02], [.115, -.85, .1], [.15, -.665, .04], [-.2, -.668]], {name: 'visor', style: 'satinblack', depth: .002, wall: 'seam', only: ['body'], ...top});
    // Colour breaks: a dark spine down the nose and a tide-line that rolls back along the flank.
    b.region('top', [[-.2, -2.99], [.046, -2.99], [.052, -2.5], [.032, -1.7, .4], [.014, -1.05], [-.2, -1.02]], {name: 'spine', style: 'coat', wall: 'seam', only: ['body'], ...top});
    b.region('side', [[-3, .1], [-3, .212], [-2.5, .268, .5], [-1.8, .392, .5], [-1.2, .452, .5], [-.7, .44, .4], [-.2, .41], [1, .4], [1, .05]], {name: 'keel', style: 'ink', wall: 'seam', only: ['body'], ...flank});
    b.region('side', [[-3, .212], [-3, .232], [-2.5, .29, .5], [-1.8, .413, .5], [-1.2, .474, .5], [-.7, .462, .4], [-.2, .432], [-.2, .41], [-.7, .44, .4], [-1.2, .452, .5], [-1.8, .392, .5], [-2.5, .268, .5]], {name: 'pinline', style: 'second', wall: 'seam', only: ['body'], ...flank});
    b.seam('side', [[-2.12, .1], [-2.1, .7]], {open: true, width: .005, only: ['body', 'keel', 'pinline'], u: [4, 12]});
    b.seam('top', [[-.3, -2.12], [.3, -2.12]], {open: true, width: .005, only: ['body', 'spine'], u: [-1, 5]});
    if (q > .6) {
      b.seam('top', [[-.2, -1.72], [.09, -1.72, .02], [.09, -1.3, .02], [-.2, -1.3]], {only: ['body', 'spine'], width: .004, u: [-1, 5]});
      for (const [x, z] of [[.078, -1.7], [.078, -1.51], [.078, -1.32], [.12, -2.1], [.05, -2.1]]) for (const s of [-1, 1]) { const c = b.skin.onto('top', x, z, top); P.bolt(out, [c.p[0] * s, c.p[1], c.p[2]], [c.n[0] * s, c.n[1], c.n[2]]); }
      for (const z of [-2.09, -1.62, -.98]) { const c = b.skin.onto('side', z, z < -2 ? .34 : .4, flank); P.bolt(out, c.p, c.n); P.bolt(out, [-c.p[0], c.p[1], c.p[2]], [-c.n[0], c.n[1], c.n[2]]); }
    }
    for (const side of [-1, 1]) {
      b.print('side', [-.98, .565], [.46, .052], rect('halyard'), 'print', {side, rot: -.07 * 0, ...flank});
      if (q > .6) b.print('side', [-1.5, .5], [.26, .046], rect('petrel'), 'print', {side, ...flank, rot: -.12});
    }
    b.print('top', [0, -2.52], [.17, .115], [0, 0, 1, 1], 'number#0c0e12', {ahead: true, u: [-1, 5], nu: 8, nv: 6});
    if (q > .6) b.print('top', [0, -1.86], [.2, .034], rect('folotoy'), 'printink', {ahead: true, u: [-1, 5]});
    b.close();
    if (q > .6) {
      // Pitot, nose cameras and the padded cockpit collar.
      out.tube([[0, .53, -1.93], [0, .6, -1.95], [0, .612, -1.99]], .0045, 'satin', {n: 6}); out.tube([[0, .612, -1.97], [0, .614, -2.04]], .003, 'satin', {n: 6});
      for (const [x, z, h] of [[.055, -1.42, .05], [-.055, -1.42, .05]]) out.box([x, .62 + h / 2, z], [.006, h, .03], 'carbon');
    }
  }

  function lamps(out, q) {
    // Rain-running lights: a slim pod either side of the nose, the cue that a car is closing in the mirrors.
    out.strut([.12, .27, -2.6], [.23, .285, -2.56], .06, .014, 'carbon');
    out.blob([.262, .287, -2.57], [.1, .062, .17], 'ink', {...BOTH, power: 3, segs: out.seg(18, 10), rows: out.seg(10, 6), shape: (p) => [p[0], p[1] * (1 - .4 * smooth(0, .09, p[2])), Math.max(p[2], -.062)]});
    out.lathe([[0, .0265], [.004, .025], [.004, .021], [-.006, .02]], out.seg(20), 'satin', {...BOTH, at: (p) => [.262 + p[2] * 1.45, .288 + p[1] * .92, -2.632 - p[0]]});
    out.lathe([[.0005, .021], [.003, .012], [.004, 0]], out.seg(18), 'beam', {...BOTH, at: (p) => [.262 + p[2] * 1.45, .288 + p[1] * .92, -2.632 - p[0]]});
  }

  function cover(out, q) {
    const n = (z, top, a, b, c, d, e, f) => ({z, top, a, b, c, d, e, f});
    const S = [ // z, top, cant, belt, shoulder, waist, lower, rocker
      n(.33, .985, [.062, .981], [.104, .955], [.122, .895], [.118, .8], [.16, .67], [.24, .55]), n(.55, .982, [.06, .976], [.1, .945], [.128, .88], [.15, .76], [.215, .63], [.3, .5]),
      n(.85, .94, [.046, .93], [.084, .885], [.12, .81], [.17, .69], [.26, .57], [.36, .46]), n(1.2, .85, [.032, .835], [.066, .78], [.108, .7], [.17, .59], [.26, .49], [.35, .4]),
      n(1.55, .74, [.024, .722], [.056, .67], [.096, .6], [.15, .51], [.21, .42], [.27, .34]), n(1.9, .632, [.026, .616], [.06, .575], [.09, .512], [.118, .44], [.145, .37], [.165, .3]),
      n(2.18, .565, [.045, .556], [.076, .53], [.09, .48], [.092, .43], [.088, .37], [.082, .315])];
    const pick = (k) => S.map((s) => [s.z, ...(k === 'top' ? [s.top] : s[k])]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: pick('top'), cant: pick('a'), belt: pick('b'), shoulder: pick('c'), waist: pick('d'), lower: pick('e'), rocker: pick('f'),
      floor: .3, inset: .6, crown: [[-9, .55, .25], [9, .55, .25]], dense: [.36, 2.1], near: .07, far: .17, fine: [[.3, .9]], tight: {cant: .34, belt: .32, shoulder: .32, lower: .34, rocker: .3},
      nose: {z: .33, mouth: .86, edge: .025, fade: .3, plan: [[0, .03], [.1, .034], [.13, .05], [.25, .12]], prof: [[.3, .16], [.62, .06], [.78, .012], [.9, 0], [.98, .02]]},
      tail: {z: 2.18, mouth: .42, edge: .02, fade: .1, plan: [[0, 0], [.2, 0]], prof: [[0, 0], [1, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), flank = {u: [2.2, 11.6]}, ahead = {z: [-9, .62]};
    b.region('front', [[-.2, .806], [.052, .806, .03], [.093, .85, .04], [.097, .925, .03], [.058, .966, .03], [-.2, .97]], {name: 'airbox', style: 'soot', depth: .22, wall: 'carbon', dir: [0, 0, 1], size: .014, ...ahead});
    b.region('side', [[.3, .3], [.3, .58], [.75, .56, .3], [1.25, .47, .4], [1.7, .4, .3], [2.3, .37], [2.3, .2]], {name: 'keel', style: 'ink', wall: 'seam', ...flank, only: ['body']});
    b.region('side', [[1.32, 1], [1.12, .74, .1], [1.3, .47], [1.42, .455], [1.27, .74, .1], [1.44, 1]], {name: 'slash', style: 'second', wall: 'seam', ...flank, only: ['body']});
    b.region('side', [[1.5, 1], [1.35, .74, .1], [1.5, .43], [1.56, .42], [1.43, .74, .1], [1.57, 1]], {name: 'slash2', style: 'coat', wall: 'seam', ...flank, only: ['body']});
    b.seam('side', [[.55, .985], [.62, .62, .1], [.72, .3]], {open: true, width: .005, ...flank, only: ['body', 'keel']});
    b.seam('side', [[2.02, .7], [1.98, .3]], {open: true, width: .005, ...flank, only: ['body', 'keel']});
    if (q > .6) {
      // Heat gills punched through the cover.
      for (let k = 0; k < 6; k++) { const z = 1.62 + k * .058, y = .53 - k * .013; b.region('side', [[z, y - .038, .006], [z + .02, y - .042, .006], [z + .04, y + .04, .006], [z + .02, y + .044, .006]], {name: 'gill' + k, style: 'soot', depth: .014, wall: 'satinblack', size: .012, ...flank}); }
      for (const [z, y] of [[.66, .9], [.7, .75], [.75, .62], [1.2, .62], [1.62, .47], [1.95, .5]]) { const c = b.skin.onto('side', z, y, flank); P.bolt(out, c.p, c.n); P.bolt(out, [-c.p[0], c.p[1], c.p[2]], [-c.n[0], c.n[1], c.n[2]]); }
    }
    for (const side of [-1, 1]) b.print('side', [.94, .715], [.27, .165], [0, 0, 1, 1], 'number', {side, ...flank, nu: 12, nv: 8, slant: 0, rot: 0});
    b.close();
    out.box([0, .885, .42], [.008, .16, .1], 'carbon');
    out.box([0, .84, .43], [.19, .006, .1], 'carbon');
    // Shark fin: a thin blade carrying the team colours.
    const crest = K.spline([[.7, .965], [.95, .962], [1.3, .945], [1.7, .925], [2.02, .905]], true), root = K.spline([[.7, .95], [1.2, .83], [1.55, .72], [2.02, .56]], true);
    const fin = (u, v) => { const z = lerp(.7, 2.02, u) + .1 * v * smooth(.6, 1, u) * 0 - .13 * (1 - v) * 0; return [0, lerp(root(z)[0], Math.max(root(z)[0] + .01, crest(z)[0] - .02 * smooth(.9, 1, u)), v), z + .1 * (v - .5) * smooth(.75, 1, u)]; };
    out.sheet(fin, 22, 8, .008, 'paint');
    for (const s of [-1, 1]) out.patch((u, v) => { const a = s > 0 ? 1 - u : u, p = fin(lerp(.5, .93, a), lerp(.24, .8, 1 - v)); return {p: [s * .0045, p[1], p[2]], n: [s, 0, 0]}; }, rect('wave'), 'print', {nu: 6, nv: 4});
    // Onboard camera and antenna.
    out.box([0, 1.012, .5], [.022, .05, .07], 'second', {bevel: .006}); out.blob([0, 1.045, .5], [.23, .034, .085], 'second', {power: 3.2, segs: out.seg(20, 12), rows: 6});
    for (const s of [-1, 1]) out.lathe([[0, .011], [.006, .009], [.007, 0]].reverse(), 12, 'gloss', {flip: true, at: (p) => [s * .078 + p[1], 1.045 + p[2], .459 - p[0]]});
    out.tube([[0, .98, .66], [0, 1.08, .69]], .0028, 'satinblack', {n: 5});
  }

  function pods(out, q) {
    const S = [
      [-.46, .6, [.3, .604], [.56, .602], [.66, .575], [.69, .5], [.63, .395], [.5, .33], .27], [-.2, .61, [.3, .614], [.585, .61], [.695, .575], [.735, .485], [.655, .34], [.47, .225], .17],
      [.15, .618, [.3, .618], [.585, .598], [.706, .552], [.754, .455], [.672, .295], [.45, .13], .08], [.55, .63, [.31, .61], [.555, .552], [.688, .488], [.744, .395], [.67, .24], [.46, .1], .06],
      [.95, .66, [.3, .585], [.49, .472], [.622, .395], [.69, .31], [.628, .19], [.45, .09], .06], [1.3, .66, [.25, .535], [.385, .385], [.49, .3], [.552, .232], [.51, .15], [.4, .08], .06],
      [1.62, .6, [.18, .46], [.27, .32], [.345, .245], [.392, .19], [.375, .13], [.32, .08], .06], [1.9, .5, [.12, .38], [.18, .285], [.225, .225], [.25, .18], [.24, .125], [.21, .08], .06]];
    const col = (i) => S.map((s) => [s[0], ...[].concat(s[i])]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: col(1), cant: col(2), belt: col(3), shoulder: col(4), waist: col(5), lower: col(6), rocker: col(7), floor: col(8), inset: .7,
      crown: [[-9, .5, .1], [9, .5, .1]], dense: [-.42, 1.85], near: .075, far: .17, fine: [[-.46, .3]], tight: {cant: .4, belt: .3, shoulder: .3, lower: .32, rocker: .28},
      nose: {z: -.46, mouth: .5, edge: .03, fade: .34, plan: [[0, 0], [.35, .01], [.5, .03], [.64, .085], [.75, .19]], prof: [[.25, .22], [.38, .1], [.5, .02], [.57, 0], [.62, .02]]},
      tail: {z: 1.9, mouth: .2, edge: .02, fade: .1, plan: [[0, 0], [.4, 0]], prof: [[0, 0], [1, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), flank = {u: [4.6, 11.6]}, top = {u: [1.4, 7]}, ahead = {z: [-9, -.1]};
    b.region('top', [[-.3, -.7], [.29, -.7], [.31, -.2], [.31, .7], [-.3, .7]], {name: 'well', gone: true, u: [-1, 4], y: [.5, 1], size: .06});
    b.region('front', [[.352, .447, .03], [.6, .452, .05], [.652, .5, .04], [.63, .568, .035], [.36, .586, .02]], {name: 'inlet', style: 'soot', depth: .2, wall: 'carbon', dir: [0, 0, 1], size: .016, ...ahead});
    // Undercut stays dark so the body appears to float over the floor.
    b.region('side', [[-.6, .05], [-.6, .37], [-.2, .35, .2], [.3, .29, .5], [.8, .205, .5], [1.4, .15, .3], [2, .14], [2, 0]], {name: 'cut', style: 'tub', wall: 'seam', u: [6, 13], only: ['body']});
    b.region('side', [[-.6, .37], [-.6, .405], [-.2, .386, .2], [.3, .328, .5], [.8, .238, .5], [1.4, .172, .3], [2, .16], [2, .14], [1.4, .15, .3], [.8, .205, .5], [.3, .29, .5], [-.2, .35, .2]], {name: 'pin', style: 'second', wall: 'seam', u: [6, 13], only: ['body']});
    b.region('side', [[.66, .7], [.52, .45, .1], [.68, .1], [.92, .1], [.75, .45, .1], [.92, .7]], {name: 'slash', style: 'second', wall: 'seam', u: [3, 9.4], only: ['body']});
    b.region('side', [[1.0, .7], [.83, .45, .1], [.99, .1], [1.08, .1], [.92, .45, .1], [1.1, .7]], {name: 'slash2', style: 'coat', wall: 'seam', u: [3, 9.4], only: ['body']});
    b.region('side', [[1.18, .7], [1.0, .45, .1], [1.16, .08], [2.1, .05], [2.1, .7]], {name: 'rearwrap', style: 'ink', wall: 'seam', u: [2.4, 9.4], only: ['body']});
    const slats = q > .6 ? 8 : 4;
    b.region('top', [[.36, .36, .03], [.55, .32, .03], [.565, .74, .04], [.4, .84, .04]], {name: 'louvres', style: 'soot', depth: .02, wall: 'satinblack', size: .02, ...top});
    for (let k = 0; k < slats; k++) { const t = (k + .5) / slats, z = lerp(.39, .76, t); b.line('top', [[lerp(.375, .405, t), z + .02], [lerp(.543, .552, t), z - .012]], .011, 'paint', {lift: -.006, squash: .26, u: top.u, step: .05}); }
    b.seam('side', [[-.05, .62], [.02, .44, .1], [-.04, .2]], {open: true, width: .005, ...flank, only: ['body', 'cut', 'pin']});
    if (q > .6) for (const [x, z] of [[.42, -.1], [.6, -.06], [.42, .24], [.61, .22], [.36, .95], [.46, 1.1]]) { const c = b.skin.onto('top', x, z, top); P.bolt(out, c.p, c.n); P.bolt(out, [-c.p[0], c.p[1], c.p[2]], [-c.n[0], c.n[1], c.n[2]]); }
    for (const side of [-1, 1]) {
      b.print('side', [.17, .445], [.66, .102], rect('tideline'), 'print', {side, ...flank, nu: 18, nv: 4, rot: side * .05 * 0 + .0});
      if (q > .6) { b.print('side', [1.38, .245], [.3, .045], rect('northquay'), 'print', {side, u: [4, 11], nu: 10}); b.print('side', [-.27, .505], [.12, .016], rect('small'), 'print', {side, ...flank}); }
    }
    b.close();
    if (q > .6) {
      // Cooler core glimpsed inside each inlet.
      out.box([.5, .515, -.2], [.27, .12, .02], 'mesh', BOTH);
      for (let k = 0; k < 9; k++) out.box([.5, .462 + k * .013, -.212], [.27, .003, .006], 'gun', {...BOTH, bevel: 0});
      out.box([.47, .515, -.33], [.008, .12, .1], 'carbon', BOTH);
    }
  }

  function floorpan(out, q) {
    const half = K.spline([[-1.16, .37], [-1.0, .52], [-.75, .68], [-.4, .77], [.2, .795], [.85, .79], [1.12, .765], [1.3, .66], [1.42, .575], [1.9, .55], [2.42, .53]], true);
    const under = K.spline([[-1.16, .2], [-.95, .17], [-.6, .085], [-.2, .05], [1.3, .048], [1.55, .062], [1.85, .15], [2.15, .27], [2.42, .37]], true);
    const zs = [-1.16, -1.1, -1.0, -.85, -.7, -.5, -.25, .1, .5, .85, 1.0, 1.12, 1.22, 1.3, 1.38, 1.46, 1.6, 1.75, 1.9, 2.05, 2.2, 2.32, 2.42], nx = q > .6 ? 16 : 10;
    out.rings(zs.map((z) => {
      const w = half(z)[0], y = under(z)[0], roll = smooth(-.9, -.3, z) * (1 - smooth(1.05, 1.32, z)), line = [];
      for (let k = 0; k <= nx; k++) { const t = k / nx * 2 - 1, e = Math.abs(t); line.push([w * t, y + .035 * roll * smoother(.88, 1, e) - .035 * smooth(1.5, 2.2, z) * smoother(.9, 1, e)]); }
      const thick = lerp(.016, .012, smooth(1.4, 2.4, z));
      return [...line.map(([x, v]) => [x, v + thick, z]), ...line.reverse().map(([x, v]) => [x, v, z])];
    }), 'carbon', {strip: true, crease: 40});
    out.box([0, .035, .2], [.32, .02, 2.9], 'plank', {bevel: .006});
    out.tube([[-.52, .378, 2.425], [0, .384, 2.43], [.52, .378, 2.425]], .006, 'second', {n: 6});
    // Tunnel-entry fences, floor edge wing and diffuser walls.
    for (const [x, z0, z1, bow] of [[.27, -1.15, -.5, .1], [.4, -1.07, -.42, .13], [.52, -.96, -.32, .14], [.63, -.82, -.2, .13]])
      out.sheet((u, v) => { const z = lerp(z0, z1, u) + .07 * (1 - v) * (1 - u); return [x + bow * u ** 1.6 + .05 * (1 - v) ** 2 * (1 - .5 * u), lerp(Math.min(.052 + .05 * (1 - u) ** 3, under(z)[0] - .004), under(z)[0] + .004, v), z]; }, 10, 5, .006, 'carbon', BOTH);
    out.foil([[0, .8, .07, -.05, .5, 1, 14, .03, .02], [1, .852, .092, .08, .44, 2, 26, .03, .02]], 'carbon', {span: 4});
    if (q > .6) for (const z of [.12, .32, .5]) out.box([.812, .073, z], [.05, .006, .012], 'satin', {...BOTH, bevel: .001});
    for (const x of [.52, .35, .19]) out.sheet((u, v) => {
      const z = lerp(1.52, 2.42, u), y = under(z)[0]; return [x + (x < .5 ? .03 * u : 0), lerp(Math.max(.055, y - (x > .5 ? .21 : .13) * smooth(0, .75, u)), y + .004, v), z + .02 * v];
    }, 10, 3, .007, 'carbon', BOTH);
    if (q > .6) { out.strut([.4, .4, 2.1], [.33, .3, 1.78], .02, .008, 'satin'); out.strut([.72, .085, .86], [.5, .3, .8], .012, .006, 'satin'); }
  }

  function frontWing(out, q) {
    const main = out.foil([[0, 0, .128, -2.93, .27, 3, 0, .085, .035], [.18, .1, .122, -2.925, .28, 3, 2, .085, .035], [.42, .38, .094, -2.875, .285, 5, 4, .08, .04], [.72, .68, .098, -2.755, .26, 5, 5, .075, .035], [.93, .885, .118, -2.63, .235, 3, 16, .07, .03], [1, .94, .15, -2.585, .22, 1, 52, .06, .02]], 'carbon', {span: 24, half: 9});
    const flap = (dz, dy, c0, c1, a0, a1, style, x0 = .118) => out.foil([[0, x0, .15 + dy, -2.92 + dz * 1.0, c0, a0, 0, .09, .05], [.3, .36, .123 + dy * 1.05, -2.878 + dz, c0 * 1.02, a0 * 1.04, 4, .09, .05], [.7, .68, .123 + dy * .85, -2.76 + dz * .96, lerp(c0, c1, .6), lerp(a0, a1, .55), 6, .085, .045], [.93, .89, .14 + dy * .8, -2.64 + dz * .9, c1, a1, 22, .08, .035], [1, .935, .168 + dy * .8, -2.6 + dz * .88, c1 * .92, a1 * .8, 58, .07, .02]], style, {span: 22, half: 8});
    const second = flap(.275, .022, .185, .15, 15, 9, 'ink'), third = flap(.445, .078, .155, .125, 25, 15, 'paint'), top = flap(.575, .152, .125, .1, 35, 21, 'second');
    // Endplate: rolls outwards at the toe and carries a cut-back trailing edge.
    const face = (u, v) => { const z = lerp(-2.7, -2.02, u) + .1 * v * (1 - u) + .05 * v * u, high = lerp(.2, .4, smooth(0, .85, u)); return [.952 + .036 * smooth(.3, 1, u) * (1 - v * .6) + .016 * (1 - v) ** 3, lerp(.058, high, v), z]; };
    out.sheet(face, 14, 8, .009, 'paint', BOTH);
    out.sheet((u, v) => { const p = face(u, 0); return [p[0] - .06 + .1 * v, .056 + .012 * smooth(.4, 1, u), p[2]]; }, 10, 3, .007, 'carbon', BOTH);
    out.foil([[0, .978, .105, -2.5, .3, 9, 8, .05, .04], [1, 1.036, .124, -2.44, .22, 11, 30, .05, .04]], 'carbon', {span: 5});
    out.sheet((u, v) => { const p = face(lerp(.02, .99, u), 1); return [p[0] + .001, p[1] + .004 * (v - .5), p[2]]; }, 12, 1, .012, 'second', BOTH);
    for (const s of [-1, 1]) {
      out.patch((u, v) => { const a = s > 0 ? 1 - u : u, p = face(lerp(.4, .95, a), lerp(.5, .86, 1 - v)); return {p: [s * (p[0] + .0055), p[1], p[2]], n: [s * .99, .1, -.05]}; }, rect('saltline'), 'print', {nu: 8, nv: 4});
      const words = (f, name, x0, x1, c0, c1, style) => out.patch((u, v) => { const x = lerp(x0, x1, s > 0 ? 1 - u : u) * s; return f.byX(x, lerp(c0, c1, 1 - v), 1); }, rect(name), style, {nu: 14, nv: 3});
      // Read from ahead, so letters run right to left in world space.
      const read = (f, name, x0, x1, c0, c1, style) => out.patch((u, v) => { const x = s > 0 ? lerp(x1, x0, u) : -lerp(x0, x1, u); return f.byX(x, lerp(c1, c0, v), 1); }, rect(name), style, {nu: 14, nv: 3});
      read(third, 'tideline', .3, .72, .22, .82, 'print'); if (q > .6) read(main, 'bayrun', .42, .74, .3, .72, 'print');
      void words;
    }
    if (q > .6) for (const [f, g, xs] of [[main, second, [.2, .5, .8]], [second, third, [.24, .52, .8]], [third, top, [.2, .5, .78]]]) for (const x of xs) {
      const a = f.byX(x, .9, 1).p, c = g.byX(x, .12, 1).p;
      out.box([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + .008, (a[2] + c[2]) / 2], [.012, .03, .07], 'titan', {...BOTH, rot: [-.35, 0, 0], bevel: .003});
    }
    out.box([.108, .175, -2.79], [.012, .075, .2], 'carbon', BOTH);
  }

  function rearWing(out, q) {
    const Z = 2.12;
    // The upper flap rolls over the corner and becomes the endplate in one sweep, then tucks into the beam wing.
    const loop = [[0, 0, .858, Z + .215, .205, 45, 0, .075, .075], [.2, .2, .858, Z + .215, .205, 45, 0, .075, .075], [.42, .4, .862, Z + .205, .205, 42, -3, .07, .065], [.5, .462, .866, Z + .16, .235, 30, -22, .055, .04], [.56, .5, .84, Z + .07, .33, 14, -58, .035, .015],
      [.63, .516, .78, Z - .03, .45, 3, -86, .02, .005], [.75, .512, .64, Z + .0, .44, 0, -94, .018, 0], [.87, .494, .5, Z + .07, .36, 0, -101, .02, 0], [.95, .465, .4, Z + .09, .3, 0, -118, .03, .01], [1, .41, .355, Z + .08, .27, 3, -150, .05, .03]];
    const flap = out.foil(loop, 'paint', {span: 46, half: 9});
    const main = out.foil([[0, 0, .752, Z - .045, .275, 13, 0, .09, .07], [.45, .2, .754, Z - .045, .275, 13, 2, .09, .07], [.8, .39, .778, Z - .045, .27, 13, 10, .08, .06], [1, .512, .806, Z - .045, .255, 12, 14, .07, .04]], 'ink', {span: 16, half: 10});
    for (const [dy, dz, c, a] of [[0, 0, .2, 12], [.066, .125, .15, 27]]) out.foil([[0, 0, .385 + dy, Z + .06 + dz, c, a, 0, .09, .05], [.6, .28, .385 + dy, Z + .06 + dz, c, a, 0, .09, .05], [1, .475, .4 + dy, Z + .085 + dz, c * .92, a * .9, 6, .08, .04]], dy ? 'second' : 'carbon', {span: 10, half: 8});
    // Gurney lip, slot-gap brackets, twin swan-neck pylons and the drag-reduction actuator.
    const lip = []; for (let k = -8; k <= 8; k++) lip.push(flap.byX(k / 8 * .41, .995, 1).p); out.tube(lip, .0042, 'coat', {n: 5});
    for (const x of [.06]) {
      out.sheet((u, v) => { const y = lerp(.33, .815, v), z = lerp(1.93, 2.0, v) + lerp(0, lerp(.13, .1, v), u) - .1 * Math.sin(Math.PI * Math.min(1, v * 1.05)) * (1 - .2 * u); return [x, y, z]; }, 5, 14, .011, 'carbon', BOTH);
      out.strut([x, .8, 2.04], [x, .765, 2.12], .06, .01, 'carbon');
    }
    out.blob([0, .878, Z + .14], [.032, .038, .21], 'satinblack', {power: 2.6, segs: 12, rows: 8}); out.strut([0, .89, Z + .2], [0, .955, Z + .3], .022, .014, 'titan');
    if (q > .6) for (const x of [.27, .43]) out.box([x, .842, Z + .215], [.007, .06, .06], 'titan', {...BOTH, bevel: .002});
    for (const s of [-1, 1]) {
      // Letters seen by whoever is chasing: suction side of both elements.
      out.patch((u, v) => flap.byX(s > 0 ? lerp(.06, .375, u) : lerp(-.375, -.06, u), lerp(.93, .26, v), -1), rect('tideline'), 'print', {nu: 12, nv: 3});
      if (q > .6) out.patch((u, v) => main.byX(s > 0 ? lerp(.09, .36, u) : lerp(-.36, -.09, u), lerp(.9, .5, v), -1), rect('folotoy'), 'print', {nu: 10, nv: 3});
      out.patch((u, v) => { const a = s > 0 ? 1 - u : u, q2 = flap.on(lerp(.735, .625, 1 - v), lerp(.12, .92, a), 1); return {p: [s * q2.p[0], q2.p[1], q2.p[2]], n: [s * q2.n[0], q2.n[1], q2.n[2]]}; }, rect('halyard'), 'print', {nu: 6, nv: 4});
      // Rain lights moulded into both endplate trailing edges.
      const run = []; for (let k = 0; k <= 10; k++) run.push(flap.point(lerp(.63, .86, k / 10), .985, 1)); out.tube(run.map(([x, y, z]) => [x * s, y, z + .006]), .0095, 'gloss', {n: 8});
      out.tube(run.slice(1, 10).map(([x, y, z]) => [x * s, y, z + .012]), .0068, 'tail', {n: 6});
    }
  }

  function gearbox(out, q) {
    const loop = (z, w, y, h, p = .5) => Array.from({length: 20}, (_, k) => { const a = K.TAU * k / 20, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** p * w, y + Math.sign(s) * Math.abs(s) ** p * h, z]; });
    out.rings([loop(1.3, .16, .3, .16), loop(1.6, .135, .31, .14), loop(1.95, .095, .315, .1), loop(2.15, .068, .325, .07), loop(2.42, .056, .33, .056), loop(2.6, .05, .332, .05), loop(2.612, .044, .332, .044)], 'carbon', {crease: 50});
    P.lampGrid(out, [0, .333, 2.618], 5, 5, .0165, 'tail');
    out.lathe([[-.14, .053], [-.05, .054], [0, .05], [.004, .047], [0, .044], [-.05, .045]].reverse(), out.seg(30), 'heat', {at: (p) => [p[1], .475 + p[2] - p[0] * .1, 2.3 + p[0]]});
    out.lathe([[-.05, .045], [-.14, .044], [-.14, 0]], out.seg(22), 'soot', {flip: true, at: (p) => [p[1], .475 + p[2] - p[0] * .1, 2.3 + p[0]]});
    for (const s of [-1, 1]) out.lathe([[-.09, .017], [0, .016], [.002, .0135], [-.08, .013], [-.08, 0]].reverse(), out.seg(14), 'titan', {at: (p) => [s * .05 + p[1], .395 + p[2], 2.25 + p[0]]});
    if (q > .6) {
      out.lathe([[0, .024], [.05, .024], [.052, .018], [.03, .016]], 14, 'red', {at: (p) => [p[0] - .026, .262 + p[1], 2.56 + p[2]]});
      for (let k = 0; k < 6; k++) out.box([.14 - k * .006, .3, 1.42 + k * .07], [.012, .19 - k * .012, .012], 'dark', BOTH);
    }
  }

  P.register('tide-gt', {
    name: 'Tide F-07', scale: .88, number: '07', axles: [FRONT, REAR], radii: [.36, .36], width: [.305, .4], track: [.845, .8], rear: {y: .56, z: 2.45, width: .5},
    tyre: {tread: 'rain', ring: '#39b7d8'}, lamp: [[.262, .288, -2.64]], tail: [[0, .333, 2.63], [.51, .66, 2.58]], eye: [0, .795, .08], open: true,
    make(out, q) {
      tub(out, q); cover(out, q); pods(out, q); floorpan(out, q); frontWing(out, q); rearWing(out, q); gearbox(out, q); lamps(out, q);
      const c = (axle) => ({x: this.track[axle], y: this.radii[axle], z: this.axles[axle], r: this.radii[axle], width: this.width[axle], axle});
      P.wishbones(out, FRONT, {in: .165, upper: .485, spread: .3, out: .69, upperOut: .5, low: .15, lower: .325, lowerOut: .215, push: .53, steer: .44, rackZ: -.14, flare: .03});
      P.wishbones(out, REAR, {in: .09, upper: .5, spread: .3, out: .6, upperOut: .49, low: .11, lower: .24, lowerOut: .2, push: .3, pushZ: -.12, pull: .46, axle: .36}, {shaft: true});
      P.corner(out, c(0), {drum: true, scoop: 'ink'}); P.corner(out, c(1), {drum: true, scoop: 'ink'});
      P.halo(out, {path: [[.31, .672, .5], [.335, .745, .27], [.335, .835, .02], [.285, .885, -.22], [.16, .902, -.4], [0, .905, -.46]], foot: [0, .672, -.74], fair: [.27], fairing: 'second'});
      const grip = P.yoke(out, [0, .592, -.31], {rake: -.32});
      P.driver(out, [0, .752, .07], {grip, tint: 'accent', helmet: {visor: 'visor#1a2644'}});
      out.blob([0, .655, .4], [.5, .24, .17], 'foam', {power: 4.5, segs: out.seg(20, 12), rows: 8, shape: (p) => [p[0], p[1], p[2] - .55 * p[0] * p[0]]});
      out.blob([.215, .655, .18], [.05, .13, .42], 'foam', {...BOTH, power: 4, segs: 12, rows: 7});
      out.box([0, .24, -.1], [.5, .05, 1.1], 'tub');
      P.mirror(out, [.5, .735, -.52], [[.31, .6, -.56], [.4, .605, -.4]]);
      return [0, 1].map((i) => P.formulaWheel({r: this.radii[i], width: this.width[i], blades: 9, split: true, finish: 'mag', barrel: 'gun', lip: 'second', dish: .05 + i * .02}, q));
    }
  });
})();
