// node tools/lab/pace.cjs <dist> <scene> [size,size] ['{"cpu":4}']
// Frame pacing in real time, stretch by stretch. Look at p95 and the long frames, not only the average.
const {launch, open, scene, option} = require('./stage.cjs');
const {execSync} = require('node:child_process');
// How busy the graphics card already is. Numbers taken on a busy card say little about the game.
const load = () => { try { return +(execSync("ioreg -r -d 1 -w 0 -c AGXAccelerator", {stdio: ['ignore','pipe','ignore']}).toString().match(/"Device Utilization %"=(\d+)/) || [])[1]; } catch (e) { return undefined; } };

(async () => {
  const [dist, name, sizes = 'desk', arg] = process.argv.slice(2);
  if (!name) throw Error('usage: pace.cjs <dist> <scene> [sizes] [options]');
  const play = scene(name), o = {warm: 5, ...play.options, ...option(arg)};
  for (const size of sizes.split(',')) {
    const before = load(), browser = await launch();
    try {
      const {page, context, problems} = await open(browser, dist, play.entry, {...o, size});
      if (o.cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: o.cpu});
      await page.waitForTimeout(o.warm * 1000);
      await play.hook?.(page);
      await page.evaluate(() => {
        let last = 0; window.labGaps = [];
        const beat = now => { if (last) labGaps.push(now - last); last = now; requestAnimationFrame(beat); };
        requestAnimationFrame(beat);
      });
      const rows = new Map();
      let label = 'home', step = 0;
      const lab = {
        page, options: o, note() {}, mark(next) { label = next; },
        click: selector => page.evaluate(s => { const e = document.querySelector(s); if (!e) throw Error('No ' + s); e.click(); }, selector),
        async run(seconds, each) {
          await page.evaluate(() => { labGaps.length = 0; });
          const end = Date.now() + seconds * 1000;
          while (Date.now() < end) { if (each && await each(step) === true) break; step += 5; await page.waitForTimeout(Math.min(83, Math.max(1, end - Date.now()))); }
          rows.set(label, [...(rows.get(label) || []), ...await page.evaluate(() => labGaps.splice(0))]);
        }
      };
      await play.play(lab);
      console.log(`== ${name} ${size}${o.cpu > 1 ? ' cpu/' + o.cpu : ''}  graphics card before: ${before ?? '?'}%, during: ${load() ?? '?'}%`);
      for (const [k, gaps] of rows) {
        if (gaps.length < 20) continue;
        const g = gaps.sort((a, b) => a - b), at = f => g[Math.min(g.length - 1, Math.floor(g.length * f))].toFixed(1), sum = g.reduce((a, b) => a + b, 0);
        console.log(k.padEnd(10), `${(g.length * 1000 / sum).toFixed(1).padStart(5)} fps  p50 ${at(.5)}  p95 ${at(.95)}  p99 ${at(.99)}  worst ${at(1)} ms  over 34 ms: ${g.filter(v => v > 34).length}/${g.length}`);
      }
      if (problems.length) { console.log('Page errors:\n' + [...new Set(problems)].join('\n')); process.exitCode = 1; }
    } finally { await browser.close(); }
  }
})().catch(e => { console.error(e); process.exit(1); });
