/* Aurora LP-8: closed endurance prototype. Free-standing wings, teardrop canopy, tall fin. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {TAU, lerp, smooth, smoother} = K, {rect, BOTH} = P;
  const FRONT = -1.56, REAR = 1.54, R = .352;

  function shell(out, q) {
    const S = [ // z, top, cant (valley), belt and shoulder (wing crest), waist, lower, rocker, floor
      [-2.52, .385, [.36, .38], [.6, .4], [.82, .372], [.9, .31], [.915, .22], [.9, .135], .13], [-2.25, .438, [.37, .415], [.63, .535], [.855, .515], [.945, .4], [.965, .25], [.945, .125], .12],
      [-1.95, .492, [.41, .438], [.618, .735], [.9, .715], [.985, .5], [.99, .29], [.97, .12], .12], [-1.56, .56, [.455, .46], [.612, .872], [.925, .845], [1.0, .57], [1.0, .31], [.985, .12], .12],
      [-1.2, .62, [.475, .5], [.63, .82], [.92, .79], [.992, .53], [.99, .29], [.965, .11], .1], [-.88, .655, [.5, .545], [.69, .69], [.905, .655], [.968, .48], [.955, .26], [.91, .1], .08],
      [-.45, .665, [.56, .585], [.73, .612], [.89, .578], [.95, .455], [.865, .25], [.81, .09], .07], [.1, .665, [.57, .572], [.735, .59], [.885, .555], [.955, .445], [.845, .255], [.8, .09], .07],
      [.55, .66, [.545, .558], [.715, .635], [.905, .605], [.972, .47], [.93, .28], [.87, .1], .07], [.95, .645, [.505, .55], [.68, .755], [.925, .725], [.99, .53], [.965, .31], [.92, .11], .08],
      [1.25, .625, [.475, .54], [.612, .868], [.94, .835], [1.0, .58], [.99, .32], [.95, .12], .1], [1.56, .59, [.46, .52], [.602, .92], [.945, .885], [1.0, .6], [1.0, .33], [.97, .14], .13],
      [1.95, .53, [.45, .475], [.628, .885], [.94, .855], [1.0, .6], [.995, .35], [.97, .19], .18], [2.25, .48, [.45, .43], [.685, .825], [.925, .8], [.985, .58], [.98, .37], [.955, .24], .23], [2.46, .45, [.45, .405], [.695, .79], [.91, .77], [.968, .57], [.965, .38], [.94, .27], .26]];
    const col = (i) => S.map((s) => [s[0], ...[].concat(s[i])]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: col(1), cant: col(2), belt: col(3), shoulder: col(4), waist: col(5), lower: col(6), rocker: col(7), floor: col(8), inset: .8,
      crown: [[-9, .5, .22], [9, .5, .22]], dense: [-2.45, -1.56, 1.56, 2.4], near: .07, far: .15, fine: [[-2.52, -1.1], [1.1, 2.46]],
      tight: {cant: [[-2.52, .4], [-1.9, .26], [2.4, .24]], belt: [[-2.52, .4], [-1.9, .2], [2.4, .15]], shoulder: [[-2.52, .4], [-1.9, .15], [2.4, .12]], lower: .3, rocker: .2},
      nose: {z: -2.52, mouth: .335, edge: .03, fade: .8, plan: [[0, 0], [.35, .022], [.6, .085], [.78, .18], [.95, .36]], prof: [[.12, .1], [.22, .04], [.32, .004], [.39, .012], [.46, .07], [.6, .2]]},
      tail: {z: 2.46, mouth: .5, edge: .03, fade: .3, plan: [[0, 0], [.6, 0], [.97, .05]], prof: [[.2, .09], [.4, .02], [.6, 0], [.85, .01]]}
    };
    const b = new K.Body(K.loft(form), q, out), wing = {u: [2.6, 8.4]}, flank = {u: [6.4, 13]}, ahead = {z: [-9, -1.7]};
    P.arch(b, FRONT, R + .004, R + .034, {u: [6.6, 13.4], x: [.72, 2], deep: .33, wall: .62});
    P.arch(b, REAR, R + .004, R + .034, {u: [6.6, 13.4], x: [.72, 2], deep: .34, wall: .6});
    b.region('top', [[-.4, -.96], [.33, -.96, .05], [.4, -.7, .1], [.43, .1, .2], [.36, .75, .1], [-.4, .78]], {name: 'well', gone: true, u: [-1, 4], size: .06});
    // Nose: a full-width duct under the leading edge feeds air over the splitter and out behind the wheels.
    b.region('front', [[-.3, .02], [.66, .02], [.665, .232, .02], [.62, .262, .03], [-.3, .272]], {name: 'mouth', style: 'soot', depth: .42, wall: 'carbon', dir: [0, 0, 1], size: .02, z: [-9, -2.32]});
    // Blade lamps: three stacked bars behind one lens, stepping back with the wing.
    b.region('front', [[.6, .318, .02], [.7, .292, .02], [.915, .3, .02], [.935, .385, .03], [.84, .474, .05], [.72, .452, .05]], {name: 'lamp', style: 'lampbox', depth: .07, wall: 'gloss', cover: 'lens', band: .009, size: .014, ...ahead, u: [3, 11]});
    for (const [x0, x1, y, n] of [[.725, .845, .428, 3], [.69, .885, .378, 4], [.68, .895, .328, 4]]) {
      const path = b.path('front', [[x0, y], [x1, y + .006]], -.034, {...ahead, u: [3, 11], step: .03});
      out.tube(path, .0135, 'gloss', {...BOTH, n: 6});
      out.tube(path.map((p) => [p[0], p[1] - .0105, p[2] - .013]), .0062, 'drl', {...BOTH, n: 6});
      for (let k = 0; k < n; k++) { const c = b.on('front', lerp(x0 + .018, x1 - .018, k / (n - 1)), y + .003, -.028, {...ahead, u: [3, 11]}); P.projector(out, c, .0165, {yaw: .3, bezel: 'chrome'}); }
    }
    b.line('front', [[.612, .322], [.708, .299], [.905, .306]], .0085, 'drl', {lift: -.012, step: .03, ...ahead, u: [3, 11]});
    b.line('front', [[.722, .458], [.838, .474], [.922, .392]], .0066, 'drl', {lift: -.012, step: .03, ...ahead, u: [3, 11]});
    // Vented wing tops: open window over the tyre with a gurney and three louvres ahead of it.
    b.region('top', [[.725, -1.78, .03], [.865, -1.76, .05], [.885, -1.46, .06], [.845, -1.27, .06], [.735, -1.3, .04]], {name: 'window', gone: true, u: [4.8, 7.4], size: .018, dir: [0, -1, 0], lips: [[.012, 'paint'], [.05, 'satinblack']]});
    for (let k = 0; k < (q > .6 ? 4 : 2); k++) b.region('top', [[.735 + k * .004, -1.98 + k * .047, .006], [.835 + k * .006, -1.965 + k * .047, .006], [.838 + k * .006, -1.945 + k * .047, .006], [.739 + k * .004, -1.958 + k * .047, .006]], {name: 'slot' + k, style: 'soot', depth: .018, wall: 'satinblack', size: .012, u: [4.6, 7.4]});
    b.region('top', [[.7, 1.36, .03], [.88, 1.4, .05], [.89, 1.74, .06], [.7, 1.76, .05]], {name: 'deck', style: 'soot', depth: .05, wall: 'gloss', u: [3.8, 7.4], size: .02});
    for (let k = 0; k < (q > .6 ? 7 : 4); k++) { const z = lerp(1.41, 1.72, k / (q > .6 ? 6 : 3)); b.line('top', [[.712, z - .012], [.875, z + .012]], .012, 'paint', {lift: -.004, squash: .3, u: [3.8, 7.4], step: .05}); }
    // Side: exit behind the front wheel, sculpted channel into the cooler, dark sill.
    b.region('side', [[-1.2, .14], [-1.2, .6, .02], [-1.0, .585, .05], [-.875, .4, .05], [-.86, .14, .02]], {name: 'exit', style: 'soot', depth: .2, wall: 'carbon', dir: [-1, 0, 0], ...flank, size: .018});
    b.region('side', [[-.46, .43, .04], [-.1, .462, .1], [.2, .492, .03], [.215, .355, .03], [-.05, .375, .1]], {name: 'intake', style: 'soot', depth: .09, wall: 'carbon', dir: [-1, 0, 0], ...flank, size: .018});
    b.region('side', [[-.9, .02], [-.9, .19, .02], [-.4, .185], [.3, .19, .2], [.9, .245, .2], [1.2, .26], [1.2, .02]], {name: 'sill', style: 'ink', wall: 'seam', ...flank, only: ['body']});
    b.region('side', [[-.9, .19], [-.9, .215], [-.4, .21], [.3, .215, .2], [.9, .27, .2], [1.2, .285], [1.2, .26], [.9, .245, .2], [.3, .19, .2], [-.4, .185]], {name: 'pin', style: 'coat', wall: 'seam', ...flank, only: ['body']});
    // Livery: aurora curtains rising through the rear flank and dark wing lips.
    [['second', .37, .13], ['coat', .55, .03], ['second', .62, .06], ['second', .73, .035]].forEach(([style, z, w], k) => b.region('side', [[z - .1, .05], [z + .06, .5, .12], [z + .2, 1.1], [z + .2 + w, 1.1], [z + .06 + w, .5, .12], [z - .1 + w, .05]], {name: 'curtain' + k, style, wall: 'seam', u: [4.4, 12.5], only: ['body']}));
    b.region('top', [[-.3, -2.7], [.25, -2.7], [.155, -2.2, .4], [.115, -1.0], [-.3, -1.0]], {name: 'stripe', style: 'second', wall: 'seam', u: [-1, 3], only: ['body']});
    b.region('top', [[.27, -2.7], [.31, -2.7], [.2, -2.2, .4], [.155, -1.0], [.13, -1.0], [.175, -2.2, .4]], {name: 'stripe2', style: 'second', wall: 'seam', u: [-1, 3], only: ['body']});
    b.region('side', [[-2.7, .02], [-2.7, .2], [-2.3, .245, .1], [-1.98, .265], [-1.96, .02]], {name: 'cheek', style: 'second', wall: 'seam', ...flank, only: ['body']});
    // Shut lines: nose clip, wing panels, rear deck.
    b.seam('side', [[-1.02, .95], [-1.02, .585]], {open: true, u: [3, 9], width: .005, only: ['body']});
    b.seam('side', [[.98, .95], [.94, .55, .06], [.98, .3]], {open: true, u: [4, 11], width: .005, only: ['body', 'curtain0', 'curtain1', 'curtain2', 'curtain3']});
    b.seam('top', [[-.3, -1.06], [.6, -1.06]], {open: true, u: [-1, 4], width: .005, only: ['body', 'stripe', 'stripe2']});
    if (q > .6) {
      b.seam('side', [[-.42, .575], [-.42, .47, .02], [-.14, .5, .02], [-.12, .57]], {open: true, ...flank, width: .004});
      P.bolts(b, 'top', [[.06, -1.12], [.3, -1.12], [.4, -1.2], [.42, -1.62], [.62, -1.08]], {u: [-1, 5]});
      P.bolts(b, 'side', [[-.8, .53], [-.8, .27], [.5, .52], [1.02, .56], [1.02, .34], [-2.03, .34], [-2.03, .46]], flank);
      for (const [x, z] of [[.2, -2.33], [.2, -1.18]]) { const c = b.skin.onto('top', x, z, {u: [-1, 4]}); for (const s of [-1, 1]) { P.bolt(out, [c.p[0] * s, c.p[1], c.p[2]], [c.n[0] * s, c.n[1], c.n[2]], .02, 'gloss'); P.bolt(out, [c.p[0] * s, c.p[1] + .001, c.p[2]], [c.n[0] * s, c.n[1], c.n[2]], .009, 'satin'); } }
    }
    for (const side of [-1, 1]) {

      b.print('side', [-.62, .36], [.23, .145], [0, 0, 1, 1], 'number#0c0e12', {side, ...flank, nu: 8, nv: 6});
      b.print('side', [-2.14, .165], [.22, .036], rect('petrel'), 'print', {side, ...flank});
      b.print('side', [.17, .3], [.4, .06], rect('northquay'), 'printink', {side, ...flank, nu: 14});
      b.print('side', [2.17, .62], [.36, .052], rect('halyard'), 'printink', {side, u: [6, 11], nu: 10});
      if (q > .6) { b.print('side', [-2.14, .215], [.16, .028], rect('kelpworks'), 'print', {side, ...flank}); b.print('side', [-.12, .235], [.22, .034], rect('small'), 'printink', {side, ...flank, nu: 12}); }
      // Read from ahead: sponsor along each wing.
      b.print('top', [side * .56, -2.0], [.24, .062], rect('folotoy'), 'printink', {ahead: true, u: [2.6, 6], nu: 14, nv: 6});
    }
    b.print('top', [0, -1.92], [.22, .17], [0, 0, 1, 1], 'number', {ahead: true, u: [-1, 3], nu: 8, nv: 6});
    b.print('top', [0, -1.36], [.21, .045], rect('aurora'), 'print', {ahead: true, u: [-1, 3], nu: 10});
    // Tail: the whole transom is open mesh framed by body colour.
    b.region('rear', [[-.4, .3], [.6, .3], [.62, .5, .03], [-.4, .53]], {name: 'transom', style: 'mesh', depth: .1, wall: 'gloss', dir: [0, 0, -1], size: .024, z: [2.2, 9]});
    b.close();
    return b;
  }

  function canopy(out, q) {
    const S = [
      [-1.2, .6, [.22, .59], [.36, .56], [.42, .52], [.45, .48], [.45, .44], .4], [-.98, .685, [.29, .67], [.44, .62], [.5, .565], [.53, .52], [.53, .46], .4], [-.65, .862, [.345, .835], [.485, .735], [.555, .635], [.59, .55], [.59, .48], .4],
      [-.3, 1.01, [.345, .978], [.49, .85], [.575, .69], [.61, .57], [.61, .48], .4], [.02, 1.065, [.33, 1.03], [.475, .888], [.57, .71], [.61, .58], [.61, .48], .4], [.4, 1.05, [.285, 1.012], [.43, .866], [.54, .695], [.59, .57], [.6, .47], .4],
      [.8, .98, [.215, .94], [.345, .79], [.46, .64], [.53, .53], [.55, .44], .38], [1.25, .86, [.15, .82], [.255, .69], [.35, .57], [.42, .47], [.45, .4], .34], [1.75, .745, [.11, .71], [.19, .6], [.26, .5], [.32, .42], [.35, .36], .3], [2.3, .655, [.09, .625], [.15, .54], [.2, .46], [.24, .39], [.26, .34], .28]];
    const col = (i) => S.map((s) => [s[0], ...[].concat(s[i])]);
    const form = {
      steady: ['top', 'cant', 'belt', 'shoulder', 'waist', 'lower', 'rocker'], top: col(1), cant: col(2), belt: col(3), shoulder: col(4), waist: col(5), lower: col(6), rocker: S.map((s) => [s[0], s[6][0] * .96, s[7]]), floor: col(7), inset: .8,
      crown: [[-9, .54, .2], [9, .54, .2]], dense: [-1.1, -.4, .3], near: .07, far: .16, fine: [[-1.2, .6]], tight: {cant: .34, belt: .3, shoulder: .32, lower: .3, rocker: .3},
      nose: {z: -1.2, mouth: .5, edge: .03, fade: .5, plan: [[0, 0], [.25, .03], [.42, .12], [.6, .28]], prof: [[0, 0], [1.2, 0]]}, tail: {z: 2.3, mouth: .45, edge: .02, fade: .1, plan: [[0, 0], [.4, 0]], prof: [[0, 0], [1, 0]]}
    };
    const b = new K.Body(K.loft(form), q, out), glassy = {u: [-1, 5.6]}, side = {u: [2, 7.2]};
    // One wrap-round visor split by slim pillars.
    b.region('top', [[-.3, -1.075], [.2, -1.055, .1], [.385, -.93, .08], [.425, -.7, .1], [.352, -.33, .06], [.3, -.215, .06], [-.3, -.17]], {name: 'screen', style: 'screen', depth: .004, wall: 'seam', band: .026, bandStyle: 'gloss', ...glassy, size: .018});
    b.region('side', [[-.56, .7, .02], [-.27, .9, .12], [.02, .968, .1], [.13, .962, .03], [.17, .735, .04], [-.1, .7, .1]], {name: 'pane', style: 'glass', depth: .004, wall: 'seam', band: .018, ...side, size: .016});
    b.region('side', [[.235, .752, .03], [.215, .945, .03], [.44, .915, .08], [.71, .792, .06], [.62, .748, .05]], {name: 'quarter', style: 'gloss', depth: .003, wall: 'seam', ...side, size: .016});
    b.region('side', [[-1.0, .63], [-.6, .665, .1], [.2, .685, .2], [.62, .705, .08], [.86, .775, .05], [.52, .945, .12], [.2, .99, .1], [-.05, 1.02, .1], [-.36, .955, .1], [-.8, .74, .1], [-1.05, .64]], {name: 'house', style: 'gloss', wall: 'seam', u: [1.6, 9], only: ['body'], size: .018});
    b.region('side', [[1.3, 1], [1.13, .75, .1], [1.0, .4], [1.13, .4], [1.25, .75, .1], [1.42, 1]], {name: 'curtain', style: 'second', wall: 'seam', u: [1, 9], only: ['body']});
    b.region('side', [[1.48, 1], [1.33, .72, .1], [1.2, .4], [1.24, .4], [1.37, .72, .1], [1.52, 1]], {name: 'curtain2', style: 'coat', wall: 'seam', u: [1, 9], only: ['body']});
    b.region('top', [[-.3, -.2], [.115, -.2], [.1, .5], [.05, 1.4], [-.3, 1.4]], {name: 'spine', style: 'second', wall: 'seam', u: [-1, 2.4], only: ['body']});
    b.region('top', [[.14, -.2], [.165, -.2], [.15, .5], [.1, 1.2], [.085, 1.2], [.13, .5]], {name: 'spine2', style: 'second', wall: 'seam', u: [-1, 3], only: ['body']});
    b.seam('side', [[-.68, .54], [-.66, .7, .05], [-.3, .925, .12], [.03, 1.0, .06], [.2, .975, .06], [.24, .6, .06], [.2, .54]], {...side, u: [1.6, 9], width: .005, open: true, only: ['body', 'house']});
    b.seam('side', [[.86, 1.1], [.86, .5]], {open: true, u: [0, 9], width: .005, only: ['body', 'spine', 'spine2']});
    if (q > .6) {
      b.seam('side', [[-.24, .716, .006], [.02, .74, .006], [.02, .925, .012], [-.2, .875, .012]], {...side, only: ['pane'], style: 'gloss', width: .008});
      for (let k = 0; k < 5; k++) { const z = 1.5 + k * .075, y = .655 - k * .015; b.region('side', [[z, y - .05, .006], [z + .022, y - .054, .006], [z + .05, y + .03, .006], [z + .028, y + .034, .006]], {name: 'gill' + k, style: 'soot', depth: .014, wall: 'satinblack', size: .012, u: [2, 8]}); }
      P.bolts(b, 'side', [[.92, .85], [.92, .66], [.8, .85], [1.42, .73], [.29, .62], [-.6, .6]], {u: [1.5, 8]});
      // Three leader lights glow on the door.
      for (let k = 0; k < 3; k++) { const c = b.on('side', -.58 + k * .034, .642, .002, side); for (const s of [-1, 1]) out.blob([c[0] * s, c[1], c[2]], [.008, .018, .018], 'drl#1fe07a', {power: 2.4, segs: 10, rows: 6}); }
      const cap = b.on('side', .62, .655, 0, {u: [2, 9]});
      out.lathe([[0, .046], [.006, .044], [.008, .03], [.006, 0]].reverse(), 22, 'satin', {...BOTH, flip: true, at: (p) => { const c = cap; return [c[0] + p[0], c[1] + p[1], c[2] + p[2]]; }});
    }
    const words = {u: [-1, 4], nu: 14, nv: 4};
    b.print('top', [0, -.285], [.44, .068], rect('tideline'), 'print', {ahead: true, ...words});
    b.close({z: [-1.02, .82], y: .56, thick: .03, style: 'cabin'});
    // Wiper parked upright, base grille, tow points and aerials.
    const wipe = b.path('top', [[.03, -1.04], [.05, -.75], [.07, -.46]], .02, {u: [-1, 4], step: .08});
    out.tube(wipe, (t) => lerp(.01, .006, t), 'satinblack', {n: 6});
    out.tube(b.path('top', [[.035, -.86], [.09, -.42]], .009, {u: [-1, 4], step: .06}), .0055, 'rubber', {n: 5, squash: 2});
    // Roof snorkel feeding the engine.
    const loop = (z, w, y, h, p = .55) => Array.from({length: 24}, (_, k) => { const a = TAU * k / 24, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** p * w, y + Math.sign(s) * Math.abs(s) ** p * h, z + s * .025]; });
    out.rings([loop(.1, .108, 1.112, .037), loop(.094, .115, 1.112, .042), loop(.13, .119, 1.11, .047), loop(.35, .112, 1.092, .058), loop(.6, .085, 1.04, .072), loop(.85, .05, .985, .06), loop(1.0, .02, .95, .03)], 'second', {crease: 40, flip: true, sheet: false});
    out.rings([loop(.098, .1085, 1.112, .0375), loop(.17, .095, 1.108, .031)], 'soot', {crease: 40});
    out.box([0, 1.112, .125], [.007, .07, .05], 'carbon');
    // Fin with a cut-out window; it carries number and lettering.
    const crest = K.spline([[.62, 1.05], [.95, 1.06], [1.3, 1.092], [1.7, 1.1], [2.46, 1.095]], true), root = K.spline([[.62, 1.0], [.95, .92], [1.35, .82], [1.8, .72], [2.3, .64], [2.46, .62]], true);
    const fin = (u, v) => { const z = lerp(.62, 2.46, u); return [0, lerp(root(z)[0], crest(z)[0], v), z + .05 * (v - .5) * smooth(.8, 1, u)]; };
    out.sheet(fin, 26, 6, .011, 'paint');
    const lip = []; for (let k = 0; k <= 20; k++) lip.push(fin(k / 20, 1)); out.tube(lip, .0075, 'second', {n: 6});
    for (const s of [-1, 1]) {
      const at = (u0, u1, v0, v1) => (u, v) => { const p = fin(lerp(u0, u1, s > 0 ? 1 - u : u), lerp(v0, v1, 1 - v)); return {p: [s * .006, p[1], p[2]], n: [s, 0, 0]}; };
      out.patch(at(.24, .44, .3, .86), [0, 0, 1, 1], 'number#0c0e12', {nu: 4, nv: 3});
      out.patch(at(.47, .76, .5, .84), rect('aurora'), 'printink', {nu: 8, nv: 3});
    }
    if (q > .6) { out.tube([[-.13, 1.03, .3], [-.13, 1.19, .35]], .0025, 'satinblack', {n: 5}); out.blob([.13, 1.045, .28], [.05, .03, .07], 'satinblack', {power: 2.6, segs: 12, rows: 6}); }
    return b;
  }

  function aero(out, q) {
    P.splitter(out, {y: .052, back: -1.95, lift: .012, thick: .016, lip: 'second', edge: [[0, -2.66], [.35, -2.638], [.65, -2.565], [.85, -2.43], [.97, -2.24], [.985, -2.1]]});
    for (const x of [.2, .47]) out.sheet((u, v) => [x + .02 * u, lerp(.066, .3, v), lerp(-2.5, -2.12, u) + .05 * v], 5, 3, .009, 'carbon', BOTH);
    out.foil([[0, 0, .15, -2.52, .17, 6, 0, .1, .05], [.7, .5, .15, -2.47, .17, 6, 0, .1, .05], [1, .655, .152, -2.42, .16, 6, 0, .1, .05]], 'second', {span: 12, half: 7});
    out.sheet((u, v) => [.965 + .02 * v, lerp(.066, lerp(.135, .19, u), v), lerp(-2.24, -1.96, u)], 6, 2, .008, 'second', BOTH);
    for (const [y, dz] of [[.3, 0], [.24, .03]]) out.foil([[0, .88, y, -2.29 + dz, .2, 16, 6, .08, .05], [1, 1.005, y + .012, -2.25 + dz, .16, 18, 12, .08, .04]], 'carbon', {span: 3, half: 6});
    // Floor, sill blades and wheel-wake vanes.
    out.box([0, .055, .1], [1.62, .022, 2.6], 'carbon', {bevel: .008}); out.box([0, .035, .1], [.3, .02, 3.2], 'plank', {bevel: .005});
    out.sheet((u, v) => { const z = lerp(-.98, 1.1, u); return [lerp(.8, .955 - .05 * smooth(0, .12, 1 - u) - .05 * smooth(0, .1, u) * 0, v), .062 + .03 * v ** 4, z]; }, 14, 6, .012, 'carbon', BOTH);
    for (let k = 0; k < 3; k++) out.sheet((u, v) => [.76 + .19 * u, lerp(.16, .55 - k * .06, v), -1.12 + k * .075 + .12 * u + .03 * v], 5, 4, .007, 'carbon', BOTH);
    P.diffuser(out, {z0: 1.45, z1: 2.62, y0: .06, y1: .285, half: .66, xs: [.09, .25, .42, .655], drop: .16, clear: .055, lip: 'second', bow: .02});
    // Rear wheel tunnels and side fences.
    out.sheet((u, v) => [.965 - .012 * v, lerp(.09 + .1 * u, .3, v), lerp(1.95, 2.52, u)], 6, 3, .01, 'carbon', BOTH);
    out.box([0, .4, 2.36], [1.18, .12, .06], 'dark', {bevel: .02}); out.box([0, .3, 2.2], [.5, .2, .5], 'carbon', {bevel: .04});
  }

  function rearWing(out, q) {
    const main = out.foil([[0, 0, .955, 2.2, .3, 9, 0, .1, .07], [.6, .55, .955, 2.2, .3, 9, 0, .1, .07], [1, .93, .95, 2.2, .3, 7, 0, .09, .05]], 'second', {span: 14, half: 10});
    const flap = out.foil([[0, 0, 1.012, 2.45, .15, 26, 0, .1, .06], [.6, .55, 1.012, 2.45, .15, 26, 0, .1, .06], [1, .93, 1.0, 2.45, .15, 22, 0, .09, .05]], 'paint', {span: 14, half: 9});
    const edge = []; for (let k = -10; k <= 10; k++) edge.push(flap.byX(k / 10 * .925, .995, 1).p); out.tube(edge, .0048, 'coat', {n: 5});
    // Endplates grow out of the wings and lean in, trailing edges carry the lamp signature.
    const plate = (u, v) => { const front = lerp(1.98, 2.24, smoother(0, 1, v)), back = lerp(2.56, 2.66, v); return [lerp(.957, .925, v) - .02 * Math.sin(Math.PI * v), lerp(.42, 1.1, v), lerp(front, back, u)]; };
    out.sheet(plate, 12, 12, .014, 'paint', BOTH);
    const top = []; for (let k = 0; k <= 10; k++) top.push(plate(k / 10, 1)); out.tube(top, .0085, 'second', {...BOTH, n: 6});
    for (const s of [-1, 1]) {
      const spot = (u0, u1, v0, v1) => (u, v) => { const p = plate(lerp(u0, u1, s > 0 ? 1 - u : u), lerp(v0, v1, 1 - v)); return {p: [s * (p[0] + .0085), p[1], p[2]], n: [s, 0, 0]}; };
      out.patch(spot(.18, .92, .78, .93), rect('halyard'), 'printink', {nu: 6, nv: 3});
      if (q > .6) out.patch(spot(.35, .92, .56, .68), rect('kelpworks'), 'printink', {nu: 6, nv: 3});
      out.patch((u, v) => flap.byX(s > 0 ? lerp(.16, .78, u) : lerp(-.78, -.16, u), lerp(.92, .2, v), -1), rect('aurora'), 'printink', {nu: 14, nv: 3});
      out.patch((u, v) => main.byX(s > 0 ? lerp(.2, .8, u) : lerp(-.8, -.2, u), lerp(.94, .55, v), -1), rect('tideline'), 'print', {nu: 14, nv: 3});
    }
    // Lamps: three staggered curtains per side, then a full-width thread of light.
    for (const [x, y0, y1] of [[.932, .5, 1.06], [.89, .56, .92], [.852, .6, .82]]) {
      out.tube([[x, y0 - .012, 2.612], [x, y1 + .012, 2.612 + (y1 - y0) * .1]], .0135, 'gloss', {...BOTH, n: 8});
      out.tube([[x, y0, 2.622], [x, y1, 2.622 + (y1 - y0) * .1]], .0085, 'tail', {...BOTH, n: 8});
      if (x < .93) out.box([x, (y0 + y1) / 2, 2.55], [.012, (y1 - y0) * .8, .12], 'gloss', {...BOTH, bevel: .004});
    }
    out.box([0, .56, 2.52], [1.72, .05, .06], 'gloss', {bevel: .014}); out.box([0, .56, 2.553], [1.66, .011, .008], 'tail', {bevel: .003});
    out.sheet((u, v) => [lerp(-.86, .86, v), .575 + .035 * u, 2.3 + .24 * u], 4, 12, .012, 'carbon');
    P.lampGrid(out, [0, .43, 2.55], 5, 4, .018, 'tail');
    // Twin swan necks bolt to the top skin.
    out.sheet((u, v) => { const y = lerp(.55, 1.03, v), z = lerp(2.08, 2.2, v) + lerp(0, lerp(.16, .13, v), u) - .11 * Math.sin(Math.PI * v) * (1 - .25 * u) + .06 * smooth(.85, 1, v); return [.19 - .03 * v, y, z]; }, 5, 14, .011, 'carbon', BOTH);
    out.strut([.16, 1.02, 2.31], [.16, .97, 2.31], .1, .012, 'carbon', BOTH);
    if (q > .6) for (const x of [.4, .7]) out.box([x, .99, 2.47], [.008, .06, .08], 'titan', {...BOTH, bevel: .002});
    P.pipe(out, [.27, .455, 2.545], .045, .2, {yaw: 0});
    if (q > .6) { out.lathe([[0, .026], [.05, .026], [.052, .019], [.03, .017]], 14, 'red', {at: (p) => [.42 + p[0] - .026, .34 + p[1], 2.6 + p[2]]}); for (let k = -6; k <= 6; k++) out.box([k * .09, .34, 2.475], [.004, .1, .012], 'gun', {bevel: 0}); }
  }

  function inside(out, q) {
    const grip = P.yoke(out, [.2, .69, -.5], {rake: -.35, w: .115});
    P.bucket(out, .2, .3, .02); P.driver(out, [.2, .825, 0], {grip, tint: 'accent', helmet: {visor: 'visor#262a33'}});
    out.blob([0, .6, -.72], [.92, .16, .3], 'satinblack', {power: 4, segs: 20, rows: 8});
    out.blob([-.26, .52, -.02], [.3, .34, .5], 'dark', {power: 5, segs: 12, rows: 6});
    out.tube([[-.42, .6, .3], [-.27, .945, .26], [0, .985, .25], [.27, .945, .26], [.42, .6, .3]], .017, 'accent', {n: 7});
    for (const s of [-1, 1]) out.tube([[s * .42, .6, .3], [s * .27, .925, -.16], [s * .4, .72, -.66]], .015, 'satinblack', {n: 6});
  }

  const spokes = (out, {face, R: rim, deep, rim: style, q}) => {
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
      const a = TAU * k / 7;
      P.blade(out, a, [[.05, s * .12, .012, face - deep, .03], [rim * .42, s * .07, .0105, face - deep * .95, .028], [rim * .66, s * .1, .0092, face - deep * .66, .026], [rim * .86, s * .2, .0105, face - deep * .28, .024], [rim * .985, s * .255, .019, face - .008, .02]], style);
      if (q > .6) P.blade(out, a, [[rim * .8, s * .11, .005, face - deep * .5, .014], [rim * .9, s * .02, .006, face - deep * .4, .012]], style);
    }
  };

  P.register('aurora-v8', {
    name: 'Aurora LP-8', scale: .915, number: '28', axles: [FRONT, REAR], radii: [R, R], width: [.3, .33], track: [.822, .812], rear: {y: .33, z: 2.63, width: .5},
    tyre: {tread: 'rain', ring: '#e9edf0'}, lamp: [[.79, .37, -2.36]], tail: [[.9, .78, 2.64], [0, .43, 2.58]], eye: [.2, .88, -.1],
    make(out, q) {
      shell(out, q); canopy(out, q); aero(out, q); rearWing(out, q); inside(out, q);
      for (const axle of [0, 1]) P.corner(out, {x: this.track[axle], y: R, z: this.axles[axle], r: R, width: this.width[axle], axle}, {rim: .68, caliper: 'red', discIn: .11});
      P.mirror(out, [.8, .885, -1.0], [[.79, .735, -1.06], [.79, .72, -.95]], {size: [.2, .075, .1], style: 'second'});
      return [0, 1].map((i) => P.formulaWheel({r: R, width: this.width[i], rim: .68, spokes, finish: 'mag', barrel: 'dark', lip: 'second', dish: .05, nut: i ? 'red' : 'red'}, q));
    }
  });
})();
