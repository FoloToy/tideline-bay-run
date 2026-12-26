// Run from the repository with NODE_PATH and CHROME_BIN set, no server or real pad required.
// Chrome decodes the actual clips. Observe the controller, captions and scoring through the UI.
const assert = require("node:assert/strict");
const path = require("node:path");
const { launch, open } = require("./stage.cjs");
const gamepad = require("../../tests/race-pad-mock.cjs");
const dist = path.resolve(__dirname, "../../site/dist");
const spells = ["stupefy", "protego", "expelliarmus", "terra", "patronum"];
const cue = (page, file) => page.waitForFunction(file => {
  const a = MagicAudio.voice;
  return a.currentSrc.endsWith("/voices/" + file + ".mp3") && !a.paused && a.currentTime > 0;
}, file);
const phase = page => page.getAttribute("#coach", "data-phase");
const input = page => page.getAttribute("#coach", "data-input");
const keys = (page, mask) => page.evaluate(mask => { rig.mask = mask; rig.drive(); }, mask);

async function check(browser, lang, mode) {
  const locale = lang === "zh" ? "zh/" : "en-GB/";
  const pad = mode === "pad";
  const { page, context, problems } = await open(browser, dist, "magic/index.html", {
    lang, size: mode === "touch" ? "phone" : "desk",
    before: pad ? { run: gamepad } : mode === "mouse" ?
      { run: () => Object.defineProperty(navigator, "maxTouchPoints", { value: 5 }) } : null,
    storage: { "folo_magic_profile_v3/guest": JSON.stringify({version:3, stage:5, seed:"QA", house:"ember", lessons:{}}) }
  });
  try {
    page.setDefaultTimeout(6000);
    if (pad) await page.evaluate(() => { rig.dual = true; rig.pitch = -80; });
    await page.locator(pad ? "#btn-connect-wand" : "#btn-mouse-start")[mode === "touch" ? "tap" : "click"]();
    await page.waitForSelector("#coach:visible");
    assert.equal(await input(page), mode);
    await cue(page, locale + mode + "-stupefy");
    const coach = await page.innerText("#coach");
    if (pad) {
      assert.match(coach, lang === "zh" ? /按住上键[\s\S]*松开施法/ : /Hold top button[\s\S]*Release to cast/);
      assert.equal(await page.evaluate(() => rig.frames.at(-1)), lang === "zh" ? "按住上键画咒" : "HOLD TOP + DRAW");
      await page.waitForFunction(() => MagicAudio.voice.ended, null, {timeout:8000});
      if (lang === "zh") {
        await cue(page, locale + "pad-retry");
        await page.waitForFunction(() => MagicAudio.voice.ended);
      }
      await keys(page, 0);
      await keys(page, 1);
      assert.equal(await phase(page), "draw");
      await keys(page, 0);
      await cue(page, locale + "pad-retry");
      assert.equal(await phase(page), "repeat");
      await page.click("#coach-play");
      await cue(page, locale + "pad-stupefy");
      await keys(page, 1);
      await page.click("#btn-lesson-skip");
      await keys(page, 1);
      assert.equal(await page.evaluate(() => __magic.state.stroke), null);
      await keys(page, 0);
      await cue(page, locale + "pad-protego");
      await page.waitForTimeout(380);
      assert.equal(await phase(page), "hold");
      assert.equal(await page.innerText("#lesson-feedback"), "");
      for (const id of spells.slice(2)) {
        await page.click("#btn-lesson-skip");
        await cue(page, locale + "pad-" + id);
      }
      await page.evaluate(() => rig.disconnect());
      await page.waitForFunction(() => document.getElementById("coach").dataset.input === "mouse");
      assert(await page.evaluate(() => MagicAudio.voice.paused));
      await page.click("#coach-play");
      await cue(page, locale + "teach-patronum");
      await page.click("#btn-lesson-skip");
      await page.click("#room-back");
      await page.click("#link0");
      await page.waitForSelector("#wand-settings:visible");
      await page.click("#btn-view-cert");
      await page.click("#btn-cert-practice");
      await cue(page, locale + "pad-stupefy");
      await page.click("#game-room [data-audio-settings]");
      await page.click("#voice-toggle");
      await page.click("#close");
      assert(await page.isDisabled("#coach-play"));
      await page.locator("#spell-list button").nth(1).click();
      assert(await page.evaluate(() => MagicAudio.voice.paused));
      await page.click("#game-room [data-audio-settings]");
      await page.click("#voice-toggle");
      await page.click("#close");
      await page.click("#coach-play");
      await cue(page, locale + "pad-protego");
    } else {
      assert.doesNotMatch(coach, /上键|top button/);
      assert.match(coach, mode === "touch" ? /抬手施法|Lift to cast/ : /鼠标左键|Hold left click/);
      const box = await page.locator("#trail-canvas").boundingBox();
      const x = box.x + box.width * .33, y = box.y + box.height * .5;
      if (mode === "touch") await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      assert.equal(await phase(page), "repeat");
      assert.match(await page.innerText("#lesson-feedback"), mode === "touch" ? /手指|finger/ : /鼠标|Drag/);
      await page.click("#coach-play");
      await cue(page, locale + mode + "-stupefy");
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x + box.width * .34,y,{steps:16});
      assert.equal(await phase(page), "release");
      assert.equal(await input(page), "mouse");
      assert.equal(await page.evaluate(() => __magic.state.lesson.results.stupefy), undefined);
      await page.mouse.up();
      assert.equal(await phase(page), "success");
      await cue(page, locale + "teach-protego");
    }
    assert.deepEqual(problems, []);
    console.log(lang, mode, "passed");
  } finally { await context.close(); }
}
(async () => {
  const browser = await launch();
  try {
    for (const lang of ["zh", "en"]) for (const mode of ["pad", "touch", "mouse"]) await check(browser, lang, mode);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
