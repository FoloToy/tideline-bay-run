/* Bolt-on packages. Each car gets hardware of its own era: "wing" adds downforce, "rally" adds night lamps. */
(() => {
  'use strict';
  const K = window.CarKernel, P = window.CarParts, {TAU, lerp, smooth} = K, {rect, BOTH} = P;

  // Slim end fence on a winglet: x is its plane, the rest is its outline box.
  const fence = (out, x, y0, y1, z0, z1, style = 'paint') => out.sheet((u, v) => [x, lerp(y0, y1, v), lerp(z0, z1, u) + .04 * v], 5, 3, .007, style, BOTH);
  // Closes a rim with a shallow spun cover: cooling slots, a coloured sweep and a polished edge.
  function cover(wheel, o, i) {
    const hw = o.width / 2, R = o.r * o.rim, face = hw - .004, q = wheel.q, tint = i ? 'second' : 'paint';
    wheel.lathe([[face - .012, R * .985], [face + .004, R * .97], [face + .012, R * .8], [face + .014, R * .42], [face + .008, R * .2], [face - .004, R * .19]].reverse(), wheel.seg(60), 'carbon', {crease: 40});
    wheel.lathe([[face + .0052, R * .965], [face + .0132, R * .8], [face + .0142, R * .7]].reverse(), wheel.seg(60), tint, {crease: 40});
    const slots = o.fan || 6;
    for (let k = 0; k < slots; k++) {
      const a = TAU * k / slots;
      if (o.fan) P.blade(wheel, a, [[R * .24, 0, .008, face + .024, .02], [R * .55, .1, .017, face + .03, .024], [R * .82, .24, .025, face + .027, .02], [R * .95, .32, .02, face + .012, .012]], k % 2 ? 'gun' : tint, {bevel: .003});
      else P.blade(wheel, a, [[R * .3, 0, .006, face + .0156, .006], [R * .62, .05, .012, face + .0156, .006], [R * .66, .052, .004, face + .0156, .006]], 'soot', {bevel: .001});
    }
    if (q > .6) for (let k = 0; k < 8; k++) { const a = TAU * (k + .5) / 8; wheel.box([face + .012, Math.cos(a) * R * .88, Math.sin(a) * R * .88], [.006, .012, .012], 'satin', {rot: [a, 0, 0], bevel: .002}); }
  }
  // Round driving lamp in a streamlined shell, taped lens and all.
  function lamp(out, c, r, o = {}) {
    const [x, y, z] = c, tape = o.tape, shell = o.shell || 'satinblack', mirror = o.one ? {} : BOTH;
    out.blob([x, y, z + r * 1.1], [r * 2.36, r * 2.36, r * 3.9], shell, {...mirror, power: 2.1, segs: out.seg(26, 12), rows: out.seg(14, 8), shape: (p) => [p[0], p[1], Math.max(p[2], -r * 1.1)]});
    P.turn(out, [x, y, z], [0, 0, -1], [[-.01, r * 1.17], [.008, r * 1.17], [.013, r * 1.1], [.012, r]], 30, o.bezel || 'satin', mirror);
    P.turn(out, [x, y, z], [0, 0, -1], [[0, r], [.008, r * .9], [.016, r * .5], [.018, 0]], 26, o.beam || 'beam', mirror);
    if (tape && out.q > .6) for (const a of [Math.PI / 4, -Math.PI / 4]) out.box([x, y, z - .0165], [r * 1.98, .011, .003], 'ink', {...mirror, rot: [0, 0, a], bevel: 0});
  }
  const amber = (out, path, r = .006) => out.tube(path, r, 'amber', {...BOTH, n: 6});

  P.kits = {
    'tide-gt': {
      wing(out, q, wheels) {
        // T-wing on the fin, cascade winglets on the front wing and a third rear element.
        for (const [y, z, c, a] of [[.935, 1.68, .13, 9], [.992, 1.77, .1, 20]]) { out.foil([[0, 0, y, z, c, a, 0, .09, .05], [.8, .27, y, z + .02, c * .9, a, 0, .09, .05], [1, .325, y - .03, z + .03, c * .8, a, -40, .08, .04]], y > .96 ? 'second' : 'carbon', {span: 10, half: 7}); }
        out.box([0, .955, 1.77], [.016, .1, .17], 'carbon', {bevel: .005});
        const top = out.foil([[0, 0, .945, 2.425, .135, 54, 0, .08, .07], [1, .47, .945, 2.425, .135, 54, 0, .08, .07]], 'second', {span: 12, half: 8});
        for (const s of [-1, 1]) out.patch((u, v) => top.byX(s > 0 ? lerp(.07, .4, u) : lerp(-.4, -.07, u), lerp(.9, .3, v), -1), rect('bayrun'), 'print', {nu: 10, nv: 2});
        fence(out, .478, .86, 1.06, 2.3, 2.5);
        for (const [y, z, c, a] of [[.3, -2.52, .14, 16], [.35, -2.42, .11, 30]]) out.foil([[0, .6, y, z, c, a, 0, .09, .05], [1, .885, y, z + .06, c, a, 0, .09, .05]], y > .32 ? 'second' : 'carbon', {span: 5, half: 6});
        fence(out, .6, .2, .39, -2.55, -2.34, 'carbon');
        wheels.forEach((w, i) => cover(w, {r: .36, width: [.305, .4][i], rim: .64}, i));
      },
      rally(out, q) {
        lamp(out, [.215, .455, -2.24], .062, {shell: 'second'}); out.strut([.12, .4, -2.12], [.2, .44, -2.12], .1, .016, 'carbon', BOTH);
        lamp(out, [.36, .43, -2.17], .05, {shell: 'carbon'}); out.strut([.26, .45, -2.08], [.33, .435, -2.08], .09, .014, 'carbon', BOTH);
        out.lathe([[0, .03], [.026, .029], [.034, .02], [.036, 0]].reverse(), out.seg(20), 'amber', {at: (p) => [p[1], 1.075 + p[0], .5 + p[2]]});
        amber(out, [[.41, .642, -.36], [.55, .642, -.2], [.62, .636, .02]]);
      }
    },
    'aurora-v8': {
      wing(out, q, wheels) {
        for (const [y, z, w] of [[.42, -2.2, .1], [.34, -2.25, .12], [.26, -2.3, .13]]) out.sheet((u, v) => [lerp(.86, .985 + w * smooth(0, .8, u) * .5, v), y + .11 * u ** 1.5 + .02 * v ** 6, lerp(z, z + .33, u)], 8, 5, .008, y > .4 ? 'second' : 'carbon', BOTH);
        const top = out.foil([[0, 0, 1.085, 2.565, .13, 44, 0, .09, .07], [1, .91, 1.075, 2.565, .13, 40, 0, .09, .07]], 'second', {span: 14, half: 8});
        for (const s of [-1, 1]) out.patch((u, v) => top.byX(s > 0 ? lerp(.2, .78, u) : lerp(-.78, -.2, u), lerp(.9, .25, v), -1), rect('bayrun'), 'print', {nu: 12, nv: 2});
        fence(out, .918, 1.02, 1.21, 2.36, 2.66);
        wheels.forEach((w, i) => cover(w, {r: .355, width: [.3, .33][i], rim: .68}, i));
      },
      rally(out, q) {
        for (const [x, y, z] of [[.115, .57, -2.02], [.34, .565, -2.0]]) { lamp(out, [x, y, z], .078, {shell: 'carbon'}); out.strut([x, .4, z + .13], [x, .53, z + .12], .11, .02, 'carbon', BOTH); }
        out.box([0, .575, -1.93], [.86, .03, .05], 'carbon', {bevel: .01});
        out.lathe([[0, .03], [.026, .029], [.034, .02], [.036, 0]].reverse(), out.seg(20), 'amber', {at: (p) => [p[1], 1.17 + p[0], .42 + p[2]]});
        amber(out, [[.978, .3, -.7], [.985, .3, .1], [.975, .3, .9]]);
      }
    },
    'coral-spyder': {
      wing(out, q, wheels) {
        // 1968: a slab wing on tall struts, loading the uprights directly.
        const wing = out.foil([[0, 0, 1.36, .98, .4, 11, 0, .12, .07], [1, .72, 1.36, .98, .4, 11, 0, .12, .07]], 'coat', {span: 12, half: 10});
        for (const s of [-1, 1]) {
          out.patch((u, v) => wing.byX(s > 0 ? lerp(.16, .64, u) : lerp(-.64, -.16, u), lerp(.88, .3, v), -1), rect('coral'), 'print#cf262a', {nu: 12, nv: 3});
          out.tube([[s * .36, 1.35, 1.12], [s * .5, .5, 1.16]], .0115, 'chrome', {n: 8}); out.tube([[s * .36, 1.4, 1.28], [s * .5, .5, 1.24]], .0115, 'chrome', {n: 8});
          out.tube([[s * .36, 1.35, 1.12], [s * .1, .92, .56]], .006, 'chrome', {n: 6}); out.tube([[s * .5, .5, 1.24], [-s * .36, 1.37, 1.24]], .004, 'chrome', {n: 5});
        }
        fence(out, .728, 1.25, 1.49, .93, 1.36, 'second');
        out.foil([[0, .17, .4, -1.72, .26, 9, 0, .11, .06], [1, .56, .39, -1.68, .22, 9, 0, .11, .06]], 'coat', {span: 7, half: 8}); fence(out, .565, .35, .47, -1.7, -1.46, 'second');
      },
      rally(out, q) {
        const warm = {beam: 'beam#ffd98c', shell: 'chrome', bezel: 'chrome', tape: true};
        lamp(out, [.112, .665, -1.42], .083, warm); out.tube([[.112, .5, -1.32], [.112, .6, -1.33]], .013, 'chrome', {...BOTH, n: 8});
        out.tube([[-.3, .565, -1.33], [0, .575, -1.36], [.3, .565, -1.33]], .011, 'chrome', {n: 8});
        for (const s of [-1, 1]) out.tube([[s * .112, .745, -1.35], [s * .112, .76, -1.2], [s * .1, .62, -1.05]], .005, 'chrome', {n: 5});
        P.turn(out, [.32, .585, -1.36], [0, 0, -1], [[-.02, 0], [-.02, .03], [.01, .036], [.014, .03]], 18, 'chrome', BOTH); P.turn(out, [.32, .585, -1.37], [0, 0, -1], [[0, .032], [.01, .022], [.014, 0]], 16, 'amber', BOTH);
      }
    },
    'thunder-rs': {
      wing(out, q, wheels) {
        const top = out.foil([[0, 0, 1.31, 2.29, .16, 34, 0, .09, .07], [1, .955, 1.31, 2.3, .15, 30, 0, .09, .07]], 'paint', {span: 16, half: 8});
        for (const s of [-1, 1]) out.patch((u, v) => top.byX(s > 0 ? lerp(.3, .86, u) : lerp(-.86, -.3, u), lerp(.9, .25, v), -1), rect('northquay'), 'printink', {nu: 12, nv: 2});
        fence(out, .985, 1.12, 1.43, 2.02, 2.42, 'second');
        for (const [y, z, w] of [[.6, -1.98, .07], [.53, -2.0, .09]]) out.sheet((u, v) => [lerp(.86 + .09 * smooth(0, .8, u), .97 + w * smooth(0, .7, u), v), y + .1 * u ** 1.4 + .016 * v ** 6, lerp(z, z + .3, u)], 8, 4, .007, 'carbon', BOTH);
        wheels.forEach((w, i) => cover(w, {r: [.345, .355][i], width: [.31, .33][i], rim: .69, fan: 12}, i));
      },
      rally(out, q) {
        const warm = {beam: 'beam#ffe0a0', shell: 'ink'};
        out.blob([0, .8, -1.92], [1.12, .2, .3], 'ink', {power: 4.5, segs: out.seg(40, 20), rows: 9, shape: (p) => [p[0], p[1], p[2] + .5 * p[0] * p[0]]});
        for (const [x, z] of [[.14, -2.06], [.42, -1.99]]) lamp(out, [x, .8, z], .088, warm);
        out.patch((u, v) => ({p: [lerp(.1, -.1, u), lerp(.892, .857, v), -2.03], n: [0, .35, -.94]}), rect('bayrun'), 'print', {nu: 4, nv: 1});
        amber(out, [[1.035, .15, -.7], [1.03, .15, 0], [1.02, .15, .3]]);
      }
    },
    'azure-ev': {
      wing(out, q, wheels) {
        const top = out.foil([[0, 0, .955, 2.36, .17, 24, 0, .09, .07], [1, .53, .955, 2.38, .16, 24, 0, .09, .07]], 'second', {span: 12, half: 8});
        for (const s of [-1, 1]) out.patch((u, v) => top.byX(s > 0 ? lerp(.07, .43, u) : lerp(-.43, -.07, u), lerp(.92, .25, v), -1), rect('volt'), 'print', {nu: 10, nv: 2});
        out.foil([[0, .12, .235, -2.36, .15, 26, 0, .09, .05], [1, .56, .24, -2.26, .14, 28, 0, .09, .05]], 'paint', {span: 7, half: 7});
        wheels.forEach((w, i) => cover(w, {r: [.34, .36][i], width: [.27, .34][i], rim: .7}, i));
      },
      rally(out, q) {
        lamp(out, [.13, .425, -2.12], .05, {shell: 'carbon'}); out.strut([.1, .34, -2.02], [.13, .4, -2.02], .1, .014, 'carbon', BOTH);
        out.box([0, .43, -2.115], [.18, .02, .03], 'gloss', {bevel: .006}); out.box([0, .43, -2.132], [.16, .009, .005], 'drl', {bevel: .001});
        out.lathe([[0, .03], [.026, .029], [.034, .02], [.036, 0]].reverse(), out.seg(20), 'amber', {at: (p) => [p[1], 1.06 + p[0], .5 + p[2]]});
        amber(out, [[.8, .12, -.2], [.832, .12, .4], [.812, .12, .9]]);
      }
    }
  };
})();
