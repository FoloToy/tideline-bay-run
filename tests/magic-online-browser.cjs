const grip = require("./wand-grip.cjs");
// Runs against the local game preview with its real, isolated passport-api.
const assert = require("node:assert/strict");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { chromium } = require("playwright");
const url = process.env.MAGIC_URL || "http://127.0.0.1:8788/magic/";
const artifacts = process.env.MAGIC_QA;
const serial = () => "Passport-" + randomBytes(2).toString("hex").toUpperCase();

async function device(context, sn, lang) {
  const page = await context.newPage();
  await page.route("**/pad-wand.js", route => route.fulfill({ contentType: "text/javascript", body: `
    window.MagicWandPad = class {
      constructor(slot, handlers) {
        this.slot=slot;this.dual=true;this.generation=0;
        this.handlers = handlers; this.name = ${JSON.stringify(sn)}; this.phase = "idle";
        window[slot ? "secondSample" : "wandSample"] = (keys, pitch) => handlers.onSample({ keys, pitch, roll: 0, shakeEnergy: 0, valid: true, at: performance.now() });
      }
      close() { this.connected=false;this.phase="idle"; }
      pair() { if(this.slot===1)this.name=window.partnerName;this.connected = true; this.phase = "paired"; this.handlers.onState(this); }
      displayLines() {}
    }` }));
  await page.goto(url + "?lang=" + lang);
  return page;
}

// Thumb on the middle key (bit 1), wand still, until the hold ring fills; then release.
async function holdMiddle(page, ms = 1150) {
  await page.evaluate(async ms => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      window.wandSample(2, -90);
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    window.wandSample(0, -90);
  }, ms);
}

async function enrol(page, house) {
  await page.locator("#btn-connect-wand").click();
  await page.locator("#step-grip").waitFor();
  // A short OK requests capture, but two instantaneous frames cannot prove a steady grip.
  await page.evaluate(() => { window.wandSample(4, -90); window.wandSample(0, -90); });
  assert.equal(await page.evaluate(() => window.__magic.state.gripPhase), "hold");
  await holdMiddle(page);
  await page.waitForFunction(() => window.__magic.state.gripPhase === "flick");
  await page.evaluate(async () => {
    for (const pitch of [-85,-78,-74,-71,-72,-76,-83,-90]) {
      window.wandSample(0, pitch);
      await new Promise(r=>setTimeout(r,40));
    }
  });
  await page.waitForFunction(() => window.__magic.state.gripPhase === "check");
  assert(await page.evaluate(() => window.__magic.state.calibration.calibrated));
  if (artifacts && !await page.evaluate(() => MotionI18n.isEn)) await page.screenshot({ path: path.join(artifacts, "grip-check.png") });
  await holdMiddle(page);
  await page.locator("#step-choosing").waitFor();
  for (let i = 0; i < 3; i++) await page.locator("#btn-try-wand").click();
  await page.waitForFunction(() => window.MagicAudio.voice.currentSrc.endsWith("/wand-chose-you.mp3") && window.MagicAudio.voice.currentTime > 0);
  if (await page.locator("html").getAttribute("lang") === "zh-CN" && !await page.evaluate(() => MotionI18n.isEn))
    assert.equal(await page.locator("#choose-line").textContent(), "是魔杖选择巫师，它选中了你");
  if (artifacts && !await page.evaluate(() => MotionI18n.isEn)) await page.screenshot({ path: path.join(artifacts, "wand-chooses.png") });
  await page.locator(".house-banner").nth(house).click();
  await page.locator("#step-lesson").waitFor();
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(n => window.__magic.state.step === "lesson" && window.__magic.state.lesson.index === n, i);
    await page.locator("#btn-lesson-skip").click();
  }
  await page.locator("#step-wand-cert").waitFor();
  return page.evaluate(() => window.__magic.state.wand);
}

async function run() {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw Error("This test needs a local API database");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"] });
  const errors = [];
  const hostSN = serial(), guestSN = serial();
  try {
    const options = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
    const a = await browser.newContext(options), b = await browser.newContext(options);
    const host = await device(a, hostSN, "zh");
    const guest = await device(b, guestSN, "en");
    for (const page of [host, guest]) page.on("pageerror", err => errors.push(err.message));
    const [wand, secondWand] = await Promise.all([enrol(host, 2), enrol(guest, 0)]);
    for (const page of [host, guest]) await page.locator("#btn-cert-pvp").click();
    // Enrolment persists per browser. Duelling itself uses two local controllers.
    for(const page of [host,guest]){
      await page.locator("#btn-pvp-local").waitFor();
      assert.equal(await page.locator("#room-create,#room-join,#room-code").count(),0);
    }
    const requests=[];
    host.on("request",r=>{if(r.url().includes("/api/motion/duels"))requests.push(r.url());});
    await host.evaluate(sn=>{window.partnerName=sn;},guestSN);
    await host.locator("#btn-pvp-local").click();
    await grip(host,2);
    await host.locator("#duel-hud").waitFor();
    assert.deepEqual(await host.locator(".fighter .wand-name").allTextContents(),[wand.design.name.zh,secondWand.design.name.zh]);
    assert.equal(await host.evaluate(()=>__magic.state.duel.dual),true);
    assert.deepEqual(requests,[]);
    // Same browser context restores saved wand, house and unlocked PK.
    const sameBrowser = await device(a, hostSN, "zh");
    sameBrowser.on("pageerror", err => errors.push(err.message));
    assert.equal(await sameBrowser.getAttribute("[data-mode=duel]", "data-locked"), null);
    await sameBrowser.locator("#btn-connect-wand").click();
    await sameBrowser.locator("#practice-drawer").waitFor();
    const restored = await sameBrowser.evaluate(() => ({ wand: window.__magic.state.wand, house: window.__magic.state.house.id }));
    assert.equal(restored.house, "grove"); assert.deepEqual(restored.wand, wand);
    // A brand-new browser with empty cache MUST still calibrate, select wand (skippable) and learn spells even for hostSN.
    const clean = await browser.newContext(options);
    const fresh = await device(clean, hostSN, "zh");
    fresh.on("pageerror", err => errors.push(err.message));
    assert.equal(await fresh.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await fresh.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await fresh.locator("#btn-connect-wand").click();
    await fresh.locator("#step-grip").waitFor();
    assert.deepEqual(errors, []);
    console.log("Browser-scoped enrolment, same-browser restore, fresh-browser calibration/onboarding gate and local dual wands passed.");
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
