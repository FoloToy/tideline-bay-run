// node tools/lab/boxes.cjs <distA> <distB> <page> [size,size]
// Where every element of a page sits, in two builds. After a rewrite of the layout, only what was meant to move should be listed.
const {launch, open, SIZES} = require('./stage.cjs');

(async () => {
  const [a, b, entry, sizes = Object.keys(SIZES).join(',')] = process.argv.slice(2);
  if (!entry) throw Error('usage: boxes.cjs <distA> <distB> <page> [sizes]');
  const browser = await launch();
  let moved = 0;
  try {
    for (const size of sizes.split(',')) {
      const maps = [];
      for (const dist of [a, b]) {
        const {page, context} = await open(browser, dist, entry, {size});
        await page.waitForTimeout(2500);
        maps.push(new Map(await page.evaluate(() => {
          const name = e => { const up = []; for (; e && e !== document.body; e = e.parentElement) { if (e.id) { up.unshift('#' + e.id); break; } up.unshift(e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '') + ':' + [...e.parentElement.children].indexOf(e)); } return up.join('>'); };
          return [...document.body.querySelectorAll('*')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [name(e), [r.x, r.y, r.width, r.height].map(v => Math.round(v * 2) / 2).join(' ')]; });
        })));
        await context.close();
      }
      const lines = [];
      for (const [k, v] of maps[0]) if (!maps[1].has(k)) lines.push('- ' + k + '  ' + v); else if (maps[1].get(k) !== v) lines.push('~ ' + k + '  ' + v + '  ->  ' + maps[1].get(k));
      for (const [k, v] of maps[1]) if (!maps[0].has(k)) lines.push('+ ' + k + '  ' + v);
      moved += lines.length;
      console.log(size.padEnd(8), maps[0].size + ' elements,', lines.length ? lines.length + ' differ' : 'all in place');
      for (const line of lines.slice(0, 25)) console.log('   ' + line);
    }
  } finally { await browser.close(); }
  process.exitCode = moved ? 1 : 0;
})().catch(e => { console.error(e); process.exit(2); });
