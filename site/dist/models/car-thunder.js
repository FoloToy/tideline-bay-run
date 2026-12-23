/* Thunder RS: front-engined GT3. Boxed arches, vented bonnet, side pipes, swan-neck wing, ring lamps. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {TAU, lerp, smooth, smoother, clamp} = K, {rect, BOTH} = P;
  const FRONT = -1.44, REAR = 1.32, RF = .35, RR = .358;

  // Boxed arch blister: swells out of the flank with a flat top and a crisp shoulder.
  function blister(p, z, y, r, amount, spread, square = 3.4) {
    const dz = Math.abs(p[2] - z), dy = Math.max(0, p[1] - y), d = (dz ** square + (dy * 1.08) ** square) ** (1 / square);
    if (d < r + spread) p[0] += amount * (1 - smoother(r, r + spread, d)) * smooth(.1, .24, p[1]);
  }

  function shell(out, q) {
    const form = {
      dense: [-2.2, -.46, -.02, 1.9, 2.2], fine: [[-2.28, -.8], [.72, 2.26]], floor: .12, near: .06, far: .15,
      nose: {z: -2.28, mouth: .4, edge: .04, fade: .8, plan: [[0, 0], [.35, .018], [.6, .07], [.8, .19], [.98, .4]], prof: [[.1, .02], [.3, 0], [.5, .015], [.62, .06], [.74, .18]]},
      tail: {z: 2.26, mouth: .55, edge: .035, fade: .6, plan: [[0, 0], [.5, .016], [.75, .05], [.95, .16]], prof: [[.12, .14], [.3, .06], [.5, .01], [.72, .03], [.85, .01], [.95, 0]]},
      top: [[-2.28, .62], [-2.05, .715], [-1.7, .79], [-1.2, .85], [-.78, .885], [-.5, .9], [-.24, 1.01], [.06, 1.128], [.34, 1.19], [.62, 1.208], [.95, 1.182], [1.35, 1.09], [1.75, .985], [2.05, .935], [2.26, .945]],
      cant: [[-2.28, .4, .61], [-1.7, .47, .79], [-1.2, .52, .85], [-.78, .575, .882], [-.45, .64, .895], [-.14, .655, .985], [.12, .63, 1.075], [.4, .592, 1.14], [.7, .57, 1.158], [1.0, .56, 1.122], [1.4, .56, 1.02], [1.8, .6, .935], [2.08, .64, .912], [2.26, .64, .925]],
      belt: [[-2.28, .68, .575], [-1.9, .75, .745], [-1.44, .785, .84], [-.95, .785, .862], [-.42, .8, .872], [.1, .805, .884], [.6, .8, .906], [1.0, .795, .93], [1.34, .8, .945], [1.8, .785, .925], [2.26, .77, .91]],
      shoulder: [[-2.28, .8, .52], [-1.9, .895, .69], [-1.44, .94, .79], [-.9, .925, .79], [-.3, .9, .785], [.3, .9, .795], [.85, .93, .835], [1.32, .965, .87], [1.8, .945, .855], [2.26, .88, .84]],
      waist: [[-2.28, .87, .43], [-1.9, .945, .52], [-1.44, .97, .61], [-.9, .925, .58], [-.3, .89, .57], [.3, .895, .58], [.85, .94, .63], [1.32, .985, .69], [1.8, .97, .67], [2.26, .915, .64]],
      lower: [[-2.28, .885, .29], [-1.44, .97, .34], [-.9, .9, .31], [.2, .875, .31], [.85, .925, .34], [1.32, .98, .4], [2.26, .92, .42]],
      rocker: [[-2.28, .87, .15], [-1.44, .95, .16], [-.9, .895, .15], [.5, .89, .15], [1.32, .955, .18], [1.8, .935, .23], [2.26, .87, .3]],
      crown: [[-9, .58, .16], [9, .58, .16]], tight: {cant: .2, belt: [[-2.28, .3], [-1.8, .13], [2.26, .14]], shoulder: [[-2.28, .3], [-1.7, .14], [2.26, .12]], lower: .2, rocker: .14},
      sculpt(p, u) {
        if (u > 4.8 && u < 13.4) {
          blister(p, FRONT, .3, RF + .075, .062, .1); blister(p, REAR, .32, RR + .085, .07, .13);
          p[0] -= .022 * Math.exp(-(((p[1] - .5) / .12) ** 2)) * smooth(-.95, -.5, p[2]) * (1 - smooth(.4, .9, p[2]));
        } else if (u < 4.6 && p[2] < -.38) {
          const w = smooth(-2.2, -1.8, p[2]) * (1 - smooth(-.62, -.42, p[2]));
          p[1] += .024 * w * (1 - smooth(.17, .23, p[0] + .05 * (p[2] + 1.4)));
        } else if (u < 3 && p[2] > -.1 && p[2] < 1.7) p[1] -= .014 * smooth(-.1, .2, p[2]) * (1 - smooth(1.2, 1.7, p[2])) * (1 - smooth(.12, .3, p[0]));
      }
    };
    const b = new K.Body(K.loft(form), q, out), bonnet = {u: [-1, 6]}, flank = {u: [5.6, 12.6]}, ahead = {z: [-9, -1.8]}, astern = {z: [1.85, 9]};
    P.arch(b, FRONT, RF + .004, RF + .042, {power: 2.35, deep: .34, wall: .6}); P.arch(b, REAR, RR + .004, RR + .042, {power: 2.35, deep: .36, wall: .58});
    // Glass, with a sun strip and dark pillars so the roof appears to float.
    b.region('top', [[-.3, -.43], [.3, -.412], [.585, -.28, .04], [.64, -.19, .03], [.562, .23, .04], [.5, .275, .05], [.25, .25], [-.3, .24]], {name: 'screen', style: 'screen', depth: .005, wall: 'seam', band: .03, u: [-1, 3.2]});
    b.region('top', [[-.3, .09], [.3, .1], [.6, .12], [.555, .262], [.3, .25], [-.3, .24]], {name: 'strip', style: 'second', depth: .003, wall: 'seam', u: [-1, 3.2], only: ['screen']});
    b.region('side', [[-.2, .905, .012], [.1, 1.035, .1], [.36, 1.105, .1], [.68, 1.128, .2], [.98, 1.1, .2], [1.27, 1.022, .08], [1.42, .975, .014], [1.2, .962, .1], [.7, .925, .2], [.1, .9, .1]], {name: 'dlo', style: 'glass', depth: .005, wall: 'seam', band: .014, u: [2.2, 5.9]});
    b.seam('side', [[.82, .8], [.74, 1.3]], {open: true, width: .06, style: 'gloss', only: ['dlo'], u: [2.2, 5.9]});
    b.region('top', [[-.3, .93], [.3, .935], [.455, .985, .06], [.465, 1.38, .3], [.44, 1.66, .08], [.24, 1.75, .1], [-.3, 1.765]], {name: 'backlight', style: 'shade', depth: .005, wall: 'seam', band: .03, u: [-1, 3.4]});
    // Slit lamps: a hooded slot with a hooked running light.
    b.region('front', [[.52, .535, .012], [.8, .5, .012], [.93, .55, .03], [.94, .655, .03], [.84, .668, .04], [.62, .612, .04]], {name: 'lamp', style: 'lampbox', depth: .085, wall: 'satinblack', cover: 'lens', band: .008, size: .014, ...ahead, u: [3.4, 9.4]});
    b.line('front', [[.55, .548], [.8, .515], [.915, .56], [.925, .645]], .0098, 'drl', {lift: -.014, step: .03, ...ahead, u: [3.4, 9.4]});
    for (const [x, y, r] of [[.69, .572, .027], [.782, .59, .032], [.872, .61, .027]]) {
      const c = b.on('front', x, y, -.03, {...ahead, u: [3.4, 9.4]}), bowl = K.place(c, [0, Math.PI / 2 + .2, 0], null);
      out.lathe([[.016, r * 1.34], [.02, r * 1.26], [-.004, r * 1.02], [-.022, r * .7]], out.seg(24), 'chrome', {at: bowl, ...BOTH}); P.projector(out, c, r * .78, {yaw: .2, bezel: 'gun'});
    }
    // Grille: a deep six-sided mouth with cast vertical vanes; brake ducts at the corners.
    b.region('front', [[-.4, .2], [.36, .2, .03], [.5, .28, .03], [.44, .49, .03], [.34, .535, .03], [-.4, .55]], {name: 'mouth', style: 'mesh', depth: .15, wall: 'gloss', dir: [0, 0, 1], band: .012, size: .018, ...ahead});
    b.region('front', [[.58, .2, .02], [.83, .23, .03], [.87, .4, .03], [.72, .43, .03], [.6, .33, .03]], {name: 'duct', style: 'mesh', depth: .12, wall: 'gloss', dir: [0, 0, 1], size: .018, ...ahead});
    b.region('front', [[-.4, -.02], [1.2, -.02], [1.2, .165], [-.4, .165]], {name: 'chin', style: 'ink', wall: 'seam', ...ahead, only: ['body']});
    // Bonnet: two extractors you could lose an arm in, a centre blister, pins and hinge lines.
    b.region('top', [[.215, -1.62, .02], [.5, -1.54, .04], [.535, -1.2, .06], [.45, -1.06, .04], [.25, -1.14, .05]], {name: 'extractor', style: 'soot', depth: .085, wall: 'carbon', dir: [0, -1, 0], size: .018, ...bonnet, u: [-1, 5.4]});
    b.region('top', [[.36, -.96, .02], [.5, -.93, .02], [.54, -.74, .03], [.4, -.76, .03]], {name: 'vent', style: 'soot', depth: .03, wall: 'gloss', size: .018, ...bonnet, u: [-1, 5.4]});
    if (q > .6) for (const z of [-.915, -.865, -.815]) b.line('top', [[.385 + (z + .915) * .2, z], [.515 + (z + .915) * .2, z + .015]], .008, 'gloss', {lift: -.006, squash: .4, u: [-1, 5.4]});
    // Louvres over the front arches.
    for (let k = 0; k < (q > .6 ? 5 : 3); k++) { const z = -1.6 + k * .07; b.region('top', [[.805, z, .006], [.915, z + .012, .006], [.917, z + .036, .006], [.807, z + .024, .006]], {name: 'slot' + k, style: 'soot', depth: .02, wall: 'satinblack', size: .013, u: [4.6, 8]}); }
    // Exit behind the front wheel, sill, rear brake scoop.
    b.region('side', [[-1.02, .17], [-1.02, .66, .02], [-.9, .7, .05], [-.7, .67, .02], [-.8, .4, .1], [-.77, .17, .02]], {name: 'exit', style: 'soot', depth: .12, wall: 'carbon', dir: [-1, 0, 0], ...flank, size: .018});
    b.region('side', [[.66, .5, .02], [.78, .72, .03], [.88, .7, .03], [.87, .44, .02]], {name: 'scoop', style: 'soot', depth: .1, wall: 'gloss', dir: [-1, 0, 0], ...flank, size: .016});
    b.region('side', [[-1.02, .02], [-1.02, .2], [.9, .2], [.9, .02]], {name: 'sill', style: 'ink', wall: 'seam', u: [8.6, 14], only: ['body']});
    // Livery: one lightning stroke from bonnet to tail, the lower body in the second colour.
    b.region('side', [[-2.4, .1], [-2.4, .33], [-1.9, .36], [-.98, .4], [-.42, .47, .02], [-.5, .35, .02], [.36, .6, .01], [.28, .47, .01], [1.1, .77, .01], [2.4, .98], [2.4, .1]], {name: 'stroke', style: 'second', wall: 'seam', u: [5, 13], only: ['body']});
    b.region('side', [[-2.4, .33], [-2.4, .355], [-1.9, .385], [-.98, .425], [-.36, .505, .02], [-.44, .39, .02], [.44, .645, .01], [.36, .51, .01], [1.1, .8, .01], [2.4, 1.02], [2.4, .98], [1.1, .77, .01], [.28, .47, .01], [.36, .6, .01], [-.5, .35, .02], [-.42, .47, .02], [-.98, .4], [-1.9, .36]], {name: 'edge', style: 'coat', wall: 'seam', u: [5, 13], only: ['body']});
    b.region('top', [[.05, -2.5], [.175, -2.5], [.16, -.4], [.05, -.4]], {name: 'stripe', style: 'second', wall: 'seam', ...bonnet, u: [-1, 3.6], only: ['body']});
    b.region('rear', [[-.4, .05], [1.3, .05], [1.3, .7], [-.4, .7]], {name: 'apron', style: 'second', wall: 'seam', ...astern, z: [2.12, 9], only: ['body', 'edge']});
    b.region('top', [[.05, .2], [.16, .2], [.16, 2.5], [.05, 2.5]], {name: 'stripe2', style: 'second', wall: 'seam', u: [-1, 3.6], only: ['body']});
    const all = ['body', 'stroke', 'edge', 'stripe', 'stripe2', 'sill'];
    b.seam('side', [[-.44, .21], [-.52, .6, .12], [-.42, .868, .05], [.2, .886, .2], [.7, .91, .05], [.8, .76, .1], [.64, .46, .1], [.6, .21]], {u: [3.6, 12.4], name: 'door', only: all});
    b.seam('top', [[-.3, -2.02], [.4, -2.0], [.56, -1.9], [.655, -1.6, .2], [.68, -1.2, .4], [.68, -.64, .1], [.62, -.47, .05], [-.3, -.5]], {name: 'hood', u: [-1, 5.8], only: all});
    b.seam('side', [[-1.9, .78], [-1.88, .2]], {open: true, u: [5.4, 12], only: all}); b.seam('side', [[1.78, .92], [1.76, .24]], {open: true, u: [5.4, 12], only: all});
    b.seam('top', [[-.3, 1.83], [.3, 1.825], [.55, 1.77, .06], [.65, 1.92, .06], [.68, 2.27]], {name: 'boot', open: true, u: [-1, 5], only: all});
    b.region('side', [[.5, .78, .008], [.64, .792, .008], [.637, .812, .008], [.5, .802, .008]], {name: 'handle', style: 'gloss', depth: .008, wall: 'seam', size: .012, only: ['body'], u: [4, 9]});
    if (q > .6) {
      // Riveted arch flares, bonnet pins, jacking points and fuel coupling.
      for (const [z, y, r] of [[FRONT, .3, RF + .13], [REAR, .32, RR + .145]]) for (let k = 1; k < 13; k++) { const a = Math.PI * k / 13, c = -Math.cos(a), s = Math.sin(a), f = (Math.abs(c) ** 3 + s ** 3) ** (-1 / 3); P.bolts(b, 'side', [[z + c * f * r, y + s * f * r * .93]], {u: [5.2, 12], r: .0062}, 'satin'); }
      for (const [x, z] of [[.34, -1.94], [.52, -.58]]) { const c = b.skin.onto('top', x, z, bonnet); for (const s of [-1, 1]) { const p = [c.p[0] * s, c.p[1], c.p[2]], n = [c.n[0] * s, c.n[1], c.n[2]]; P.turn(out, p, n, [[0, .026], [.003, .025], [.004, 0]], 20, 'gloss'); P.turn(out, p, n, [[.003, .009], [.009, .008], [.011, 0]], 12, 'satin'); } }
      const cap = b.on('side', 1.02, .845, 0, {u: [4.4, 9]}); for (const dz of [-.05, .05]) P.turn(out, [cap[0], cap[1], cap[2] + dz], [1, .35, 0], [[0, .034], [.006, .034], [.008, .022], [.009, 0]], 20, 'satin', BOTH);
      out.box([.9, .19, -.1], [.03, .05, .05], 'red', {...BOTH, bevel: .008});
    }
    for (const side of [-1, 1]) {
      b.print('side', [-.02, .7], [.3, .19], [0, 0, 1, 1], 'number#0c0e12', {side, ...flank, nu: 8, nv: 6});
      b.print('side', [.23, .255], [.6, .06], rect('thunder'), 'print', {side, ...flank, nu: 16});
      b.print('side', [1.965, .68], [.27, .045], rect('petrel'), 'print', {side, u: [5, 11], nu: 10}); b.print('side', [1.965, .605], [.27, .041], rect('folotoy'), 'print', {side, u: [5, 11], nu: 10});
      b.print('side', [-2.02, .27], [.2, .033], rect('kelpworks'), 'print', {side, u: [6, 13], nu: 10});
      if (q > .6) { b.print('side', [-.62, .73], [.09, .09], rect('bolt'), 'printink', {side, ...flank, nu: 6}); b.print('side', [.47, .72], [.16, .024], rect('small'), 'printink', {side, ...flank}); }
    }
    b.print('top', [0, .168], [.84, .1], rect('thunder'), 'print', {ahead: true, u: [-1, 3.2], nu: 24, nv: 3, lift: .003});
    b.print('top', [0, -1.72], [.27, .052], rect('halyard'), 'printink', {ahead: true, u: [-1, 4], nu: 14});
    b.print('top', [0, .72], [.36, .24], [0, 0, 1, 1], 'number#0c0e12', {u: [-1, 3], nu: 10, nv: 8});
    // Tail: black full-width recess, four ring lamps, meshed lower panel.
    b.region('rear', [[-.4, .66], [.6, .665], [.86, .69, .03], [.875, .815, .03], [.6, .84], [-.4, .845]], {name: 'panel', style: 'gloss', depth: .03, wall: 'gloss', size: .02, ...astern});
    b.region('rear', [[-.4, .1], [.72, .1], [.84, .26, .04], [.8, .5, .05], [.64, .54, .04], [-.4, .54]], {name: 'valance', style: 'mesh', depth: .06, wall: 'gloss', dir: [0, 0, -1], ...astern, size: .024});
    b.close({z: [-.52, 1.85], y: .3, roofY: .9, thick: .035, style: 'cabin'});
    for (const [x, r] of [[.735, .058], [.585, .058]]) {
      const c = b.on('rear', x, .755, -.02, astern), n = K.unit([.12, .04, 1]);
      P.turn(out, c, n, [[-.02, r * 1.14], [.018, r * 1.16], [.024, r * 1.08], [.024, r]], 34, 'satinblack', BOTH);
      P.turn(out, c, n, [[.01, r], [.026, r * .99], [.034, r * .92], [.034, r * .76], [.022, r * .68], [.008, r * .68]], 34, 'tail', BOTH);
      P.turn(out, c, n, [[.004, r * .68], [.012, r * .45], [.014, r * .3]], 26, 'dark', BOTH);
    }
    for (const x of [.735, .585]) { const c = b.on('rear', x, .755, -.004, astern); P.turn(out, c, [.12, .04, 1], [[0, .0165], [.008, .013], [.01, 0]], 18, 'tail', BOTH); }
    P.lampGrid(out, [0, .6, 2.262], 6, 2, .02, 'tail');
    out.box([0, .755, 2.245], [.46, .07, .012], 'gloss', {bevel: .01}); out.patch((u, v) => ({p: [lerp(-.2, .2, u), lerp(.785, .725, v), 2.2515], n: [0, 0, 1]}), rect('thunder'), 'print', {nu: 2, nv: 1});
    return b;
  }

  function aero(out, q) {
    // Grille vanes, radiator core and tow strap.
    for (let k = -6; k <= 6; k++) out.strut([k * .068, .215, -2.2 + Math.abs(k) * .006], [k * .06, .53, -2.17 + Math.abs(k) * .006], .055, .009, 'satinblack', {n: 8});
    out.strut([-.46, .375, -2.19], [.46, .375, -2.19], .05, .012, 'satinblack'); out.box([0, .37, -2.06], [.86, .32, .03], 'mesh');
    out.box([.3, .2, -2.33], [.035, .075, .008], 'red', {bevel: .003}); out.tube([[.3, .235, -2.24], [.3, .235, -2.33]], .011, 'red', {n: 8});
    P.splitter(out, {y: .056, back: -1.7, thick: .016, lift: .01, lip: 'second', edge: [[0, -2.43], [.4, -2.41], [.7, -2.35], [.9, -2.24], [1.0, -2.08], [1.035, -1.9]]});
    for (const x of [.32, .66]) out.tube([[x, .066, -2.36], [x * .98, .2, -2.24]], .0055, 'satin', {...BOTH, n: 6});
    for (const [y, z, w] of [[.46, -2.0, .07], [.33, -2.04, .1]]) out.sheet((u, v) => { const zz = lerp(z, z + .34, u); return [lerp(.84 + .11 * smooth(0, .8, u), .95 + w * smooth(0, .7, u), v), y + .12 * u ** 1.4 + .018 * v ** 6, zz]; }, 10, 5, .007, 'carbon', BOTH);
    out.sheet((u, v) => [1.03 + .012 * v, lerp(.066, lerp(.15, .23, u), v), lerp(-2.1, -1.86, u)], 6, 2, .008, 'carbon', BOTH);
    // Side blade, turning vanes and twin pipes ahead of the rear wheel.
    out.sheet((u, v) => { const z = lerp(-1.0, .9, u); return [lerp(.86, 1.02 - .05 * smooth(.92, 1, u), v), .07 + .045 * v ** 5, z]; }, 14, 6, .013, 'carbon', BOTH);
    out.box([0, .08, 0], [1.72, .03, 2], 'carbon', {bevel: .01});
    for (let k = 0; k < 3; k++) out.sheet((u, v) => [.83 + .12 * u, lerp(.18, .6 - k * .05, v), -.98 + k * .075 + .07 * u + .04 * v], 4, 4, .008, 'carbon', BOTH);
    for (const z of [.42, .54]) { P.turn(out, [.84, .165, z - .06], [1, -.02, .34], [[-.1, .034], [.13, .036], [.134, .034], [.12, .031], [0, .029], [0, 0]], 24, 'heat', BOTH); }
    out.box([.88, .165, .47], [.05, .1, .28], 'titan', {...BOTH, bevel: .012});
    P.diffuser(out, {z0: 1.5, z1: 2.4, y0: .07, y1: .3, half: .74, xs: [.1, .28, .46, .735], drop: .18, clear: .06, lip: 'second', bow: .06});
    P.turn(out, [.32, .23, 2.32], [0, 0, 1], [[0, .022], [.05, .022], [.052, .016], [.04, .012], [.04, 0]], 16, 'red');
    if (q > .6) for (let k = -7; k <= 7; k++) out.box([k * .095, .41, 2.2], [.005, .2, .012], 'gun', {bevel: 0});
    // Bonnet extractor blades and exit gurney.
    for (let k = 0; k < 3; k++) out.sheet((u, v) => [lerp(.25 + k * .015, .5, u), .755 + .045 * v + k * .008, -1.46 + k * .1 + .07 * v], 4, 2, .006, 'carbon', BOTH);
  }

  function rearWing(out, q) {
    const Y = 1.215, Z = 2.0;
    const main = out.foil([[0, 0, Y, Z, .33, 8, 0, .11, .08], [.5, .45, Y, Z, .33, 8, 0, .11, .08], [.78, .74, Y + .006, Z + .012, .31, 7, 1, .1, .07], [1, .97, Y + .01, Z + .03, .28, 6, 1, .09, .05]], 'second', {span: 20, half: 11});
    const edge = []; for (let k = -12; k <= 12; k++) { const p = main.byX(k / 12 * .965, .99, 1).p; edge.push([p[0], p[1] + .008, p[2]]); } out.tube(edge, .0062, 'coat', {n: 5, squash: 2});
    const plate = (u, v) => [.978 - .012 * v, lerp(Y - .15 + .05 * smooth(.3, 1, u), Y + .11 - .05 * (1 - smooth(0, .4, u)), v), lerp(Z - .05, Z + .4, u) + .03 * v];
    out.sheet(plate, 8, 6, .011, 'paint', BOTH);
    for (const s of [-1, 1]) {
      out.patch((u, v) => { const p = plate(lerp(.12, .9, s > 0 ? 1 - u : u), lerp(.82, .56, v)); return {p: [s * (p[0] + .007), p[1], p[2]], n: [s, 0, 0]}; }, rect('saltline'), 'printink', {nu: 5, nv: 2});
      out.patch((u, v) => main.byX(s > 0 ? lerp(.3, .9, u) : lerp(-.9, -.3, u), lerp(.95, .45, v), -1), rect('thunder'), 'print', {nu: 14, nv: 3});
      out.patch((u, v) => main.byX(s > 0 ? lerp(.3, .9, u) : lerp(-.9, -.3, u), lerp(.28, .86, v), 1), rect('tideline'), 'print', {nu: 14, nv: 3});
    }
    // Swan necks rise from the boot, arch forward and hang the wing from above.
    const neck = (u, v) => { const y = lerp(.88, Y + .055, v), lean = lerp(1.72, 1.98, smooth(0, .75, v)), wide = lerp(.2, .15, v); return [.23, y - (v > .86 ? .03 * u * (v - .86) / .14 : 0), lean + wide * u + .12 * smooth(.8, 1, v) * u]; };
    out.sheet(neck, 7, 16, .013, 'carbon', BOTH);
    out.box([.23, Y + .03, Z + .15], [.03, .02, .2], 'titan', {...BOTH, bevel: .005});
    if (q > .6) for (const t of [.2, .45, .7]) { const p = neck(.5, t); P.turn(out, [p[0], p[1], p[2]], [1, 0, 0], [[-.0075, .012], [.0075, .012], [.0076, 0]], 14, 'satin', BOTH); }
    out.sheet((u, v) => { const x = lerp(-.72, .72, v); return [x, .925 + .06 * u ** 1.4, 2.1 + .17 * u - .05 * (x / .72) ** 2 * u]; }, 6, 14, .01, 'carbon');
  }

  function inside(out, q) {
    const grip = P.yoke(out, [-.32, .84, -.06], {rake: -.34, w: .125});
    P.bucket(out, -.32, .32, .42, {w: .46, h: .6}); P.driver(out, [-.32, .91, .42], {grip, tint: 'accent', helmet: {shell: 'second', band: 'white', flash: 'white', visor: 'visor#1c2c4a'}});
    out.blob([0, .78, -.3], [1.32, .22, .36], 'satinblack', {power: 4, segs: 22, rows: 8}); out.blob([0, .48, .3], [.24, .28, 1.1], 'dark', {power: 5, segs: 12, rows: 6});
    out.blob([.34, .5, .2], [.4, .3, .5], 'carbon', {power: 5, segs: 12, rows: 6});
    const cage = 'red', r = .019;
    out.tube([[-.64, .4, .72], [-.61, .9, .7], [-.47, 1.095, .68], [.47, 1.095, .68], [.61, .9, .7], [.64, .4, .72]], r, cage, {n: 8});
    for (const s of [-1, 1]) {
      out.tube([[s * .64, .45, -.4], [s * .63, .86, -.3], [s * .53, 1.06, .1], [s * .49, 1.09, .67]], r, cage, {n: 8});
      out.tube([[s * .48, 1.08, .7], [s * .5, .72, 1.5]], r, cage, {n: 8}); out.tube([[s * .63, .42, .7], [s * .64, .72, -.32]], r * .9, cage, {n: 8}); out.tube([[s * .63, .7, .7], [s * .64, .45, -.36]], r * .9, cage, {n: 8});
    }
    out.tube([[-.6, .5, .74], [.46, 1.08, .7]], r * .9, cage, {n: 8}); out.tube([[-.46, 1.08, .72], [.5, .76, 1.45]], r * .9, cage, {n: 8});
    out.blob([0, .62, 1.3], [1.1, .3, .7], 'cabin', {power: 4, segs: 12, rows: 6});
  }

  function trim(out, b, q) {
    P.mirror(out, [.98, .995, -.24], [[.8, .885, -.25], [.8, .89, -.16]], {size: [.2, .11, .11], style: 'second'});
    const wipe = b.path('top', [[.02, -.4], [.12, -.12], [.2, .12]], .018, {u: [-1, 3.4], step: .06}); out.tube(wipe, (t) => lerp(.0115, .006, t), 'satinblack', {n: 6});
    out.tube(b.path('top', [[.08, -.3], [.21, .06]], .009, {u: [-1, 3.4], step: .05}), .0055, 'rubber', {n: 5, squash: 2});
    if (q < .6) return;
    for (const x of [-.18, .26]) { const c = b.on('top', x, .95, 0, {u: [-1, 3]}); out.tube([c, [c[0], c[1] + .13, c[2] + .06]], .003, 'satinblack', {n: 5}); P.turn(out, c, [0, 1, 0], [[0, .012], [.012, .009], [.014, 0]], 12, 'satinblack'); }
    const s = b.on('top', 0, .42, 0, {u: [-1, 3]});
    const loop = (z, w, y, h) => Array.from({length: 18}, (_, k) => { const a = TAU * k / 18, c = Math.cos(a), n = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .55 * w, s[1] + y + Math.sign(n) * Math.abs(n) ** .55 * h, z + n * .02]; });
    out.rings([loop(.36, .1, .02, .022), loop(.38, .105, .022, .026), loop(.5, .1, .012, .026), loop(.66, .07, -.012, .02)], 'second', {crease: 40}); out.rings([loop(.355, .092, .02, .017), loop(.42, .08, .02, .014)], 'soot', {crease: 40});
    // Blue-white leader lights in the quarter glass.
    for (let k = 0; k < 3; k++) { const c = b.on('side', .56 + k * .04, .955, .004, {u: [2.2, 6]}); out.blob(c, [.006, .02, .02], 'drl', {...BOTH, power: 2.6, segs: 10, rows: 5}); }
  }

  const spokes = (out, {face, R, deep, q}) => {
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
      const a = TAU * k / 5;
      P.blade(out, a, [[.055, s * .2, .015, face - deep, .034], [R * .45, s * .13, .0125, face - deep * .96, .032], [R * .7, s * .17, .0115, face - deep * .7, .03], [R * .88, s * .24, .0135, face - deep * .26, .027], [R * .985, s * .27, .022, face - .006, .022]], 'bronze', {bevel: .006});
      if (q > .6) P.blade(out, a, [[R * .5, s * .13, .0045, face - deep * .93 + .001, .004], [R * .8, s * .2, .0052, face - deep * .49 + .001, .004]], 'dark');
    }
  };

  P.register('thunder-rs', {
    name: 'Thunder RS', scale: .94, number: '63', axles: [FRONT, REAR], radii: [RF, RR], width: [.31, .33], track: [.852, .858], rear: {y: .44, z: 2.3, width: .5},
    tyre: {tread: 'rain', ring: '#f2c53c'}, lamp: [[.785, .585, -2.16]], tail: [[.66, .755, 2.3], [0, .6, 2.29]], eye: [-.32, .97, .3],
    make(out, q) {
      const b = shell(out, q); aero(out, q); rearWing(out, q); inside(out, q); trim(out, b, q);
      for (const axle of [0, 1]) P.corner(out, {x: this.track[axle], y: this.radii[axle], z: this.axles[axle], r: this.radii[axle], width: this.width[axle], axle}, {rim: .69, caliper: 'red', discIn: .115});
      return [0, 1].map((i) => P.formulaWheel({r: this.radii[i], width: this.width[i], rim: .69, spokes, finish: 'bronze', barrel: 'dark', lip: 'satin', dish: .062 + i * .02, nut: 'red'}, q));
    }
  });
})();
