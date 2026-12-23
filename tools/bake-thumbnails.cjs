// Run after changing a car model or its materials. Use the showroom renderer for every card.
const { chromium } = require('playwright');
const { writeFileSync, mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const dist = resolve(process.argv[2] || 'site/dist');
  const out = join(dist, 'showroom');
  mkdirSync(out, {recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN, args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:960}, deviceScaleFactor:1});
    page.on('pageerror', error => console.error(error.message));
    await page.goto(pathToFileURL(join(dist,'index.html')).href);
    await page.waitForSelector('.car-card[aria-pressed=true]');
    for (const card of await page.locator('.car-card').all()) {
      await card.click();
      const id = await card.getAttribute('data-id');
      // The card is photographed a moment after the car is chosen.
      const photo = card.locator('img');
      await page.waitForFunction(img => img.src.startsWith('data:image/webp;base64,'), await photo.elementHandle(), {timeout:60000}).catch(() => {});
      const data = await photo.getAttribute('src');
      if (!data.startsWith('data:image/webp;base64,')) throw Error('Missing render for '+id);
      writeFileSync(join(out,id+'.webp'), Buffer.from(data.split(',')[1], 'base64'));
      console.log(id);
    }
    if (process.env.BAY_QA_DIR) {
      await page.reload();
      for (const card of await page.locator('.car-card').all()) {
        await card.click();
        const id = await card.getAttribute('data-id');
        await page.screenshot({path:join(process.env.BAY_QA_DIR,id+'.jpg'), quality:90});
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
