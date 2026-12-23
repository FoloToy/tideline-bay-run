// node tools/lab/compare.cjs <distA> <distB> <scene> [size] ['{"at":"play","after":4}']
// What a frame costs in two builds. Both are played to the same moment, then timed turn by turn,
// so whatever else the machine is doing is unfair to both alike.
const {launch, open, scene, option} = require('./stage.cjs');
const THERE = Symbol('there');

(async () => {
  const [a, b, name, size = 'desk', arg] = process.argv.slice(2);
  if (!name) throw Error('usage: compare.cjs <distA> <distB> <scene> [size] [options]');
  const play = scene(name), o = {warm: 6, at: 'play', after: 4, rounds: 12, frames: 10, ...play.options, ...option(arg)}, browser = await launch();
  try {
    const sides = [];
    for (const dist of [a, b]) {
      const {page, problems} = await open(browser, dist, play.entry, {...o, size, byHand: true});
      await page.waitForTimeout(o.warm * 1000);
      await play.hook?.(page);
      await page.evaluate(() => labClock.start());
      let label = 'home', since = 0, step = 0;
      await play.play({
        page, options: o, note() {}, mark(next) { label = next; since = 0; },
        click: selector => page.evaluate(s => { const e = document.querySelector(s); if (!e) throw Error('No ' + s); e.click(); }, selector),
        async run(seconds, each) {
          for (let left = Math.round(seconds * 60); left > 0; left--) {
            if (label === o.at && since++ >= o.after * 60) throw THERE;
            if (each && await each(step) === true) return true;
            await page.evaluate(() => labClock.tick(1000 / 60)); step++;
          }
        }
      }).then(() => { throw Error('The scene ended before "' + o.at + '" had lasted ' + o.after + ' s'); }, e => { if (e !== THERE) throw e; });
      sides.push({page, problems, costs: []});
    }
    for (let round = 0; round < o.rounds; round++) for (const {page, costs} of round % 2 ? [...sides].reverse() : sides) {
      await page.bringToFront();
      // Several frames in one go, then wait for the card: a single frame is too short to time.
      costs.push(await page.evaluate(n => { labClock.settle(); const t = labClock.real(); for (let i = 0; i < n; i++) labClock.tick(1000 / 60); labClock.settle(); return (labClock.real() - t) / n; }, o.frames));
    }
    const [x, y] = sides.map(s => s.costs.sort((p, q) => p - q)[s.costs.length >> 1]);
    console.log(`${name} ${size} "${o.at}"  A ${x.toFixed(2)} ms  B ${y.toFixed(2)} ms  B/A ${(y / x).toFixed(2)}`);
    for (const [i, s] of sides.entries()) if (s.problems.length) { console.log('Page errors in ' + 'AB'[i] + ':\n' + [...new Set(s.problems)].join('\n')); process.exitCode = 1; }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
