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
        this.handlers = handlers; this.name = ${JSON.stringify(sn)}; this.phase = "idle";
        if (slot === 0) window.wandSample = (keys, pitch) => handlers.onSample({ keys, pitch, roll: 0, shakeEnergy: 0, valid: true });
      }
      pair() { this.connected = true; this.phase = "paired"; this.handlers.onState(this); }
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
  // The bottom OK key never confirms: it would leave Gamepad mode on the real pad.
  await page.evaluate(() => { window.wandSample(4, -90); window.wandSample(0, -90); });
  assert.equal(await page.evaluate(() => window.__magic.state.gripPhase), "hold");
  await holdMiddle(page);
  await page.waitForFunction(() => window.__magic.state.gripPhase === "check");
  assert(await page.evaluate(() => window.__magic.state.calibration.calibrated));
  if (artifacts && !await page.evaluate(() => MotionI18n.isEn)) await page.screenshot({ path: path.join(artifacts, "grip-check.png") });
  await holdMiddle(page);
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(n => window.__magic.state.step === "lesson" && window.__magic.state.lesson.index === n, i);
    await page.locator("#btn-lesson-skip").click();
  }
  for (let i = 0; i < 3; i++) await page.locator("#btn-try-wand").click();
  await page.waitForFunction(() => window.MagicAudio.voice.currentSrc.endsWith("/wand-chose-you.mp3") && window.MagicAudio.voice.currentTime > 0);
  if (await page.locator("html").getAttribute("lang") === "zh-CN" && !await page.evaluate(() => MotionI18n.isEn))
    assert.equal(await page.locator("#choose-line").textContent(), "是魔杖选择巫师，它选中了你");
  if (artifacts && !await page.evaluate(() => MotionI18n.isEn)) await page.screenshot({ path: path.join(artifacts, "wand-chooses.png") });
  await page.locator(".house-banner").nth(house).click();
  await page.locator("#step-wand-cert").waitFor();
  return page.evaluate(() => window.__magic.state.wand);
}

async function cast(page, spell) { await page.locator('.rail-item[data-spell="' + spell + '"]').click(); }
async function round(page, n) { await page.waitForFunction(n => window.__magic.state.duel?.match.last?.round === n, n); }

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
    await host.locator("#room-create").click();
    await host.locator("#room-number").waitFor();
    const code = await host.locator("#room-number").textContent();
    assert.match(code, /^\d{6}$/);
    await guest.locator("#room-code").fill(code);
    await guest.locator("#room-join").click();
    await Promise.all([host.locator("#duel-hud").waitFor(), guest.locator("#duel-hud").waitFor()]);
    const visibleWands = await guest.evaluate(() => window.__magic.state.duel.match.wands);
    assert.deepEqual(visibleWands, [wand, secondWand].map(w => ({ form: w.style.id, wood: w.wood.id, core: w.coreId })));
    // First player locks Metal with an upright pad sweep (middle key held); the other seat sees only a ready bit.
    await host.evaluate(() => {
      for (let i = 0; i <= 18; i++) window.wandSample(2, -105 + i * 1.6);
      window.wandSample(0, -76);
    });
    await guest.waitForFunction(() => window.__magic.state.duel.match.ready[0]);
    assert.equal(await guest.evaluate(() => window.__magic.state.duel.match.last), null);
    await cast(guest, "protego");
    await Promise.all([round(host, 1), round(guest, 1)]);
    assert.deepEqual(await guest.evaluate(() => window.__magic.state.duel.match.hp), [8, 5]);
    // A reload keeps the seat, and the same SN restores its wand in a fresh browser profile.
    await guest.reload();
    await guest.locator("[data-mode=pvp]").click();
    await guest.locator("#btn-connect-wand").click();
    await guest.locator("#room-resume").click();
    await guest.locator("#duel-hud").waitFor();
    await cast(host, "patronum"); await cast(guest, "expelliarmus");
    await Promise.all([round(host, 2), round(guest, 2)]);
    assert.deepEqual(await host.evaluate(() => window.__magic.state.duel.match.hp), [8, 1]);
    await host.waitForFunction(() => !window.__magic.state.duel.anim, null, { timeout: 10000 });
    assert.match(await host.locator("#round-result").textContent(), /水克火.*相生/);
    if (artifacts) await host.screenshot({ path: path.join(artifacts, "elemental-pk.png") });
    // Same spell on both sides: the halo locks and only the guest pushes it.
    await Promise.all([host, guest].map(page => page.waitForFunction(() => !window.__magic.state.duel.anim, null, { timeout: 10000 })));
    await cast(host, "stupefy"); await cast(guest, "stupefy");
    await guest.locator("#clash-meter").waitFor({ state: "visible", timeout: 10000 });
    for (let tap = 0; tap < 18; tap++) {
      await guest.locator("#trail-canvas").click({ position: { x: 120, y: 80 } });
      if (tap === 6 && artifacts) await host.screenshot({ path: path.join(artifacts, "halo-clash.png") });
      await guest.waitForTimeout(70);
    }
    await Promise.all([round(host, 3), round(guest, 3)]);
    assert.equal(await host.evaluate(() => window.__magic.state.duel.match.last.clash), true);
    assert.deepEqual(await host.evaluate(() => window.__magic.state.duel.match.hp), [6, 1]);
    await Promise.all([host, guest].map(page => page.waitForFunction(() => !window.__magic.state.duel.anim, null, { timeout: 10000 })));
    await cast(host, "terra"); await cast(guest, "patronum");
    await Promise.all([host.locator("#sheet[open]").waitFor(), guest.locator("#sheet[open]").waitFor()]);
    assert.equal(await host.locator("#sheet-title").textContent(), "决斗胜利");
    assert.equal(await guest.locator("#sheet-title").textContent(), "Duel lost");
    const clean = await browser.newContext(options);
    const other = await device(clean, hostSN, "zh");
    await other.locator("#btn-connect-wand").click();
    await other.locator("#practice-drawer").waitFor();
    const restored = await other.evaluate(() => ({ wand: window.__magic.state.wand, house: window.__magic.state.house.id }));
    assert.equal(restored.house, "grove"); assert.deepEqual(restored.wand, wand);
    assert.deepEqual(errors, []);
    console.log("Two independent pads/contexts enrolled with the middle-key hold, restored the same wand on a fresh client, played four authoritative rounds (incl. a pushed halo clash) with reconnect and opposite results.");
    console.log("Local fixture SNs:", hostSN, guestSN);
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
