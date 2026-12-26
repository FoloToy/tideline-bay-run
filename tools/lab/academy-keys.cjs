// Direct game, no site shell. Use the same BLE double as the academy browser suite.
const { launch, open } = require("./stage.cjs");
const pad = require("../../tests/race-pad-mock.cjs");
const assert = require("node:assert/strict");
const dist = require("node:path").resolve(__dirname, "../../site/dist");

async function run(browser, lang) {
  const { page, context, problems } = await open(browser, dist, "magic/", {
    lang, size: lang === "zh" ? "desk" : "phone", before: { run: pad },
    storage: { "folo_magic_profile_v3/guest": JSON.stringify({ version: 3, stage: 5, seed: "QA", house: "ember", lessons: {} }) }
  });
  try {
    page.setDefaultTimeout(5000);
    await page.evaluate(() => { rig.dual = true; rig.pitch = -80; document.querySelector("#seat-connect").click(); });
    await page.waitForFunction(() => rig.mode === 2);
    const key = (mask, ms) => page.evaluate(async ([bit, duration]) => {
      rig.mask = bit;
      const start = performance.now();
      do {
        rig.drive();
        await new Promise(resolve => setTimeout(resolve, 32));
      } while (performance.now() - start < duration);
    }, [mask, ms]);
    await key(0, 350);
    await key(1, 565);
    const meter = await page.locator("#lobby-keys").evaluate(node => parseFloat(node.style.getPropertyValue("--fill")));
    assert.ok(meter > 0 && meter < 100);
    await key(0, 120);
    assert.equal(await page.locator("#game-room").isVisible(), false, "cancelled hold");
    await key(1, 1250);
    await page.waitForSelector("#coach:visible");
    assert.equal(await page.evaluate(() => !!__magic.state.stroke), false, "no automatic first stroke");
    await key(0, 250);
    assert.match(await page.innerText("#room-keys"), /松开施法|release to cast/);
    await key(1, 180);
    assert.equal(await page.evaluate(() => !!__magic.state.stroke), true);
    await key(0, 420);
    await key(2, 1060);
    await key(0, 150);
    assert.ok(await page.locator("#academy-actions").isVisible());
    await page.locator("#academy-resume").click();
    assert.equal(await page.locator("#sheet").isVisible(), false);
    assert.deepEqual(problems, []);
    console.log(lang, "lesson hold, cancellation, release, stroke and menu passed");
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  try {
    for (const lang of ["zh", "en"]) await run(browser, lang);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
