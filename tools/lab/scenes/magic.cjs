// Magic Academy: lobby, then a duel against the computer. Every spell is one stroke drawn with the mouse.
const {waitFor} = require('../stage.cjs');
const STROKES = [
  [[.36, .36], [.62, .36], [.38, .64], [.64, .64]],
  [[.5, .3], [.5, .7]],
  [[.34, .5], [.66, .5]]
];
module.exports = {
  entry: 'magic/index.html',
  options: {home: 2, until: 24, after: 0, gap: 1.3},
  async play(lab) {
    const {page, options: o} = lab;
    const seen = id => { const e = document.querySelector(id); return !!e && e.getClientRects().length > 0; };
    lab.mark('letter');
    await waitFor(lab, () => !document.body.classList.contains('awaiting-post'));
    if (await page.evaluate(seen, '#invitation[open]')) {
      await waitFor(lab, () => document.querySelector('#invitation').dataset.phase !== 'flight');
      if (await page.evaluate(seen, '#post-break')) await lab.click('#post-break');
      await waitFor(lab, seen, '#post-page:not([inert]) #post-learn');
      await lab.run(.6);
      await lab.click('#post-home');
    }
    lab.mark('home'); await lab.run(o.home);
    // The entry lessons are skipped the way a hurried visitor skips them.
    lab.mark('entry'); await lab.click('#btn-mouse-start');
    await waitFor(lab, seen, '#btn-skip-wand'); await lab.click('#btn-skip-wand');
    for (let i = 0; i < 5; i++) { await waitFor(lab, n => __magic.state.step === 'lesson' && __magic.state.lesson.index === n, i); await lab.click('#btn-lesson-skip'); }
    await waitFor(lab, seen, '#btn-cert-duel'); await lab.click('#btn-cert-duel');
    await waitFor(lab, seen, '#rival-list button'); await lab.click('#rival-list button');
    lab.mark('play');
    let next = 60, drawn = 0, pen = null;
    await lab.run(o.until, async step => {
      const state = step % 6 ? null : await page.evaluate(() => ({over: !!__magic.state.duel?.finished, me: __magic.state.duel?.match?.hp, box: (({left, top, width, height}) => ({left, top, width, height}))(document.querySelector('#trail-canvas').getBoundingClientRect())}));
      if (state?.over) return true;
      if (state && !pen && step >= next) { lab.note({...state, stroke: drawn}); pen = {box: state.box, path: STROKES[drawn++ % STROKES.length], at: 0}; }
      if (!pen) return false;
      const {box, path} = pen, k = Math.min(path.length - 1, pen.at / 5), i = Math.min(path.length - 2, Math.floor(k)), f = k - i;
      const x = box.left + box.width * (path[i][0] + (path[i + 1][0] - path[i][0]) * f), y = box.top + box.height * (path[i][1] + (path[i + 1][1] - path[i][1]) * f);
      await page.mouse.move(x, y);
      if (!pen.at) await page.mouse.down();
      if (k >= path.length - 1) { await page.mouse.up(); pen = null; next = step + o.gap * 60; } else pen.at++;
      return false;
    });
    lab.mark('finish'); await lab.run(o.after);
  }
};
