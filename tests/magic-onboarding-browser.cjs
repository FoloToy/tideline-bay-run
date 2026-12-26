const { visitAcademy } = require("./magic-entry.cjs");
// Verifies per-browser / per-account state & wand persistence, casting with no calibration,
// old profiles, the optional check in the wand settings, skippable wand selection, lesson-gated PK unlock, and isolation across fresh browsers.
const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const { chromium } = require("playwright");
const grip = require("./wand-grip.cjs");
const motion = require("./wand-motion.cjs");

const base = process.env.ARCADE_URL || "http://127.0.0.1:8788/";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--enable-unsafe-swiftshader"]
  });
});
after(async () => browser.close());

function mockPadScript(sn = "DF90") {
  return `(() => {
    const uuid = n => "97c1000" + n + "-46f9-4b71-b6df-0c6cde4117a0";
    class Pad extends EventTarget {
      constructor(hex) {
        super();
        Object.assign(this, { id: hex, name: "Passport-" + hex, slot: 0, mode: 0, subscribed: false });
        this.input = new EventTarget();
        this.input.startNotifications = async () => { this.subscribed = true; return this.input; };
        this.out = { writeValueWithResponse: async b => {
          const bytes = [...b];
          if (bytes[0] >= 16 && bytes[0] < 19) { (this.lcd ||= ["", "", ""])[bytes[0] - 16] = new TextDecoder().decode(Uint8Array.from(bytes.slice(2))); return; }
          if (bytes[0] !== 1) return;
          if (bytes.length === 3 && bytes[2] === 0) { this.slot = 0; this.mode = 0; return; }
          this.slot = bytes[2]; this.mode = bytes[3] || 0;
          setTimeout(() => this.notify([1, 1, this.slot, 3 | 8 | 32 | 64 | (this.raw ? 128 : 0)]), 5);
        } };
        this.gatt = {
          connected: false,
          connect: async () => {
            this.gatt.connected = true;
            return { getPrimaryService: async () => ({ getCharacteristic: async id => id === uuid(2) ? this.input : this.out }) };
          },
          disconnect: () => {
            if (!this.gatt.connected) return;
            this.gatt.connected = false; this.subscribed = false; this.slot = 0;
            setTimeout(() => this.dispatchEvent(new Event("gattserverdisconnected")), 0);
          }
        };
      }
      notify(bytes) {
        this.input.value = new DataView(Uint8Array.from(bytes).buffer);
        this.input.dispatchEvent(new Event("characteristicvaluechanged"));
      }
    }
    window.wands = [new Pad(${JSON.stringify(sn)}), new Pad("E234")];
    window.pickIndex = 0;
    Object.defineProperty(navigator, "bluetooth", {
      value: { requestDevice: async () => window.wands[window.pickIndex] }
    });
  })();`;
}

async function setupContext(sn = "DF90", mePayload = { ok: true, user: null }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript({ content: mockPadScript(sn) });
  await page.route("**/api/me", r => r.fulfill({ json: mePayload }));
  await page.route("**/api/session", r => r.fulfill({ json: { ok: true, csrfToken: "tok" } }));
  // Server claims this physical pad SN was ALREADY enrolled (stage 10) on another computer!
  await page.route("**/api/motion/enrolments", r => r.fulfill({
    json: { sn: "Passport-" + sn, stage: 10, house: "ember", lessons: {} }
  }));
  await page.route("**/api/motion/houses", r => r.fulfill({
    json: { counts: { ember: 1, tide: 2, grove: 3, harvest: 4 }, total: 10 }
  }));
  return { ctx, page, errors };
}

const CALIBRATE = /校准|calibrat/i;
async function neverCalibrated(page) {
  assert.equal(await page.locator("#step-grip").isVisible(), false);
  assert.equal(await page.evaluate(() => __magic.state.calibration.calibrated), false);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("folo_wand_grip_v2/"))), false);
  assert.doesNotMatch(await page.innerText("body"), CALIBRATE);
}
// Six-axis frames as the pad sends them: the wand rests, then draws one spell with the top key.
// lean tips the wand to the player's right, forward tips it to the screen, bank twists the pad in the
// hand, and turned makes the player draw in another direction than asked (180: left instead of right).
async function draw(page, id, { bank = 0, lean = 0, forward = 0, turned = 0, width = 30, pad = 0 } = {}) {
  const rad = Math.PI / 180, spin = (a, b, deg) => [a * Math.cos(deg * rad) - b * Math.sin(deg * rad), a * Math.sin(deg * rad) + b * Math.cos(deg * rad)];
  const twist = ([x, y, z]) => { [z, x] = spin(z, x, bank); return [x, y, z].map(Math.round); };
  let g = [0, 1000, 0];
  [g[1], g[2]] = spin(g[1], g[2], lean);
  [g[1], g[0]] = spin(g[1], g[0], forward);
  const frames = motion(id, 0, width).map(f => {
    const w = [...f.gyro];
    [w[0], w[2]] = spin(w[0], w[2], turned);
    const frame = { a: twist(g), gyro: twist(w), keys: f.keys };
    // Gravity turns the other way round in the pad while the wand swings.
    const speed = Math.hypot(...w), angle = -speed * .04 * rad, k = w.map(v => v / (speed || 1));
    const along = k[0] * g[0] + k[1] * g[1] + k[2] * g[2], c = Math.cos(angle), n = Math.sin(angle);
    const cross = [k[1] * g[2] - k[2] * g[1], k[2] * g[0] - k[0] * g[2], k[0] * g[1] - k[1] * g[0]];
    if (speed) { g = g.map((v, i) => v * c + cross[i] * n + k[i] * along * (1 - c)); frame.a = twist(g); }
    return frame;
  });
  await page.evaluate(async ({ frames, pad }) => {
    const send = f => { const b = [6]; for (const v of [...f.a, ...f.gyro]) b.push(v & 255, v >> 8 & 255); wands[pad].notify([...b, f.keys, 1]); };
    const wait = () => new Promise(r => setTimeout(r, 40));
    for (let i = 0; i < 10; i++) { send({ ...frames[0], gyro: [0, 0, 0], keys: 0 }); await wait(); }
    for (const f of frames) { send(f); await wait(); }
    for (let i = 0; i < 12; i++) { send(frames.at(-1)); await wait(); }
  }, { frames, pad });
}
const lessonPassed = (page, id) => page.evaluate(id => !!__magic.state.lesson.results[id], id);
const lessonAt = (page, n) => page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, n);
const savedGrips = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("folo_wand_grip_v2/")));
// A fresh browser per case, three at a time: every stroke is that wand's very first.
async function eachFresh(cases, run) {
  const queue = [...cases];
  await Promise.all([0, 1, 2].map(async () => {
    for (let c; (c = queue.shift()) !== undefined;) {
      const { ctx, page, errors } = await setupContext("DF90");
      try { await run(page, c); assert.deepEqual(errors, []); }
      catch (e) { e.message = "case " + JSON.stringify(c) + ": " + e.message; throw e; }
      finally { await ctx.close(); }
    }
  }));
}
async function toFirstLesson(page) {
  await page.evaluate(() => { for (const pad of wands) pad.raw = true; });
  await page.click("#btn-connect-wand");
  await page.waitForSelector("#step-choosing:visible");
  await page.click("#btn-skip-wand");
  await page.waitForFunction(() => __magic.state.step === "lesson" && __magic.state.lesson.index === 0);
  await page.waitForFunction(() => wands[0].mode === 3);
}

test("new browser with already-enrolled pad SN goes straight to the wand shop and must learn spells before PK", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await visitAcademy(page, base + "magic/?lang=zh");
    // 1. Fresh browser: PK locked!
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await page.click("[data-mode=duel]");
    assert.match(await page.innerText("#bt-status"), /解锁 PK/);

    // 2. Connect pad -> straight to the wand shop, even though server says stage=10. No calibration on the way.
    assert.doesNotMatch(await page.innerText("body"), CALIBRATE);
    await page.click("#btn-connect-wand");

    // 3. Wand selection (with skip button visible!)
    await page.waitForSelector("#step-choosing:visible");
    await neverCalibrated(page);
    assert.equal(await page.locator("#btn-skip-wand").isVisible(), true);
    // Complete full 3-box wand selection + house pick
    for (let i = 0; i < 3; i++) {
      await page.waitForSelector("#btn-try-wand:enabled");
      await page.click("#btn-try-wand");
    }
    await page.waitForSelector("#step-house:visible");
    await page.locator(".house-banner").nth(1).click(); // 沧澜院 (tide)

    // 4. After house pick -> enters 5 spell lessons (PK still locked if returning to lobby mid-lessons!)
    await page.waitForSelector("#step-lesson:visible");
    await page.click("#room-back");
    await page.waitForSelector("#step-welcome:visible");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    assert.match(await page.innerText("#mode-detail"), /已完成 0 \/ 5/);

    // Resume lessons right where we left off (goes straight to lesson 1/5)
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#step-lesson:visible");
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, i);
      await page.click("#btn-lesson-skip");
    }

    // 5. After 5th lesson -> wand cert shown, PK unlocked, wand & house saved in browser cache!
    await page.waitForSelector("#step-wand-cert:visible");
    const savedWand = await page.evaluate(() => ({
      design: __magic.state.wand.design.id,
      seal: __magic.state.wand.seal,
      house: __magic.state.house.id
    }));
    assert.equal(savedWand.house, "tide");

    // 6. Reload SAME browser -> returning user! PK unlocked, wand & house restored immediately!
    await page.reload();
    await page.waitForSelector("#step-welcome:visible");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), null);
    assert.equal(await page.getAttribute("[data-mode=pvp]", "data-locked"), null);
    assert.equal(await page.locator("#btn-view-cert").isVisible(), true);
    const reloaded = await page.evaluate(() => ({
      design: __magic.state.wand.design.id,
      seal: __magic.state.wand.seal,
      house: __magic.state.house.id
    }));
    assert.deepEqual(reloaded, savedWand);

    // 7. Returning user connects the SAME pad -> enters Computer Duel directly.
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#duel-select-overlay:visible");

    // 8. Returning user switches to a DIFFERENT pad (E234) this browser has never seen -> the duel just opens.
    await page.click("#room-back");
    await page.waitForSelector("#step-welcome:visible");
    await page.evaluate(() => { window.wands[0].gatt.disconnect(); window.pickIndex = 1; });
    await page.waitForFunction(() => !document.querySelector("#wand-settings").checkVisibility());
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#duel-select-overlay:visible");
    assert.equal(await page.evaluate(() => wands[1].gatt.connected), true);
    await neverCalibrated(page);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("new browser can skip wand selection, still learns spells, and a second fresh browser starts fresh", async () => {
  const first = await setupContext("DF90");
  try {
    await visitAcademy(first.page, base + "magic/?lang=zh");
    await first.page.click("#btn-connect-wand");
    await first.page.waitForSelector("#step-choosing:visible");
    // Skip wand selection!
    await first.page.click("#btn-skip-wand");
    // Immediately lands in spell lesson 1/5 with a valid wand assigned
    await first.page.waitForSelector("#step-lesson:visible");
    const skippedState = await first.page.evaluate(() => ({
      wand: __magic.state.wand?.design?.id,
      wandSkipped: __magic.profile.wandSkipped,
      stage: __magic.profile.stage
    }));
    assert(skippedState.wand);
    assert.equal(skippedState.wandSkipped, true);
    assert.equal(skippedState.stage, 5);
    for (let i = 0; i < 5; i++) {
      await first.page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, i);
      await first.page.click("#btn-lesson-skip");
    }
    await first.page.waitForSelector("#step-wand-cert:visible");
    assert.deepEqual(first.errors, []);
  } finally {
    await first.ctx.close();
  }

  // Second completely fresh browser context with the SAME physical pad DF90 -> STILL a new user!
  const second = await setupContext("DF90");
  try {
    await visitAcademy(second.page, base + "magic/?lang=zh");
    assert.equal(await second.page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await second.page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await second.page.click("#btn-connect-wand");
    await second.page.waitForSelector("#step-choosing:visible");
    assert.deepEqual(second.errors, []);
  } finally {
    await second.ctx.close();
  }
});

test("switching website accounts in the same browser isolates saved state and wand", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  let activeUser = { id: 101 };
  try {
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/api/me", r => r.fulfill({ json: { ok: true, user: activeUser } }));
    await page.route("**/api/motion/houses", r => r.fulfill({ json: { counts: { ember: 0, tide: 0, grove: 0, harvest: 0 }, total: 0 } }));

    // Account 101 completes onboarding with mouse
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.waitForFunction(() => __magic.profile.scope === "u:101");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    await page.click("#btn-mouse-start");
    await page.waitForSelector("#step-choosing:visible");
    await page.click("#btn-skip-wand");
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, i);
      await page.click("#btn-lesson-skip");
    }
    await page.waitForSelector("#step-wand-cert:visible");
    const wand101 = await page.evaluate(() => __magic.state.wand.seal);

    // Switch to Account 202 in the SAME browser -> treated as new user for Account 202!
    activeUser = { id: 202 };
    await page.reload();
    await page.waitForFunction(() => __magic.profile.scope === "u:202");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await page.locator("#btn-view-cert").isVisible(), false);

    // Switch back to Account 101 -> Account 101's wand and unlocked PK are restored!
    activeUser = { id: 101 };
    await page.reload();
    await page.waitForFunction(() => __magic.profile.scope === "u:101");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), null);
    assert.equal(await page.evaluate(() => __magic.state.wand.seal), wand101);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("mouse-onboarded browser goes straight into a duel when a physical pad is connected later", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.click("#btn-mouse-start");
    await page.waitForSelector("#step-choosing:visible");
    await page.click("#btn-skip-wand");
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, i);
      await page.click("#btn-lesson-skip");
    }
    await page.waitForSelector("#step-wand-cert:visible");
    await page.click("#room-back");
    await page.waitForSelector("#step-welcome:visible");
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), null);
    // Now user connects physical pad DF90 and picks Computer Duel -> straight to the opponents.
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#duel-select-overlay:visible");
    await neverCalibrated(page);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("the first five casts of a new player work with the pad simply held upright, also when it leans to a side or to the screen", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    const lcd = await page.evaluate(() => wands[0].lcd);
    assert.deepEqual(lcd, ["流星击", "向右一扫", "按住上键画咒"]);
    const holds = [{ lean: 28 }, { lean: -25 }, { lean: 25 }, { forward: 25 }, { lean: -15 }], order = await page.evaluate(() => MagicCatalog.SPELLS.map(s => s.id));
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => __magic.state.step === "lesson" && __magic.state.lesson.index === n, i);
      await draw(page, order[i], holds[i]);
      await page.waitForFunction(id => __magic.state.lesson.results[id], order[i]);
    }
    await page.waitForSelector("#step-wand-cert:visible");
    await neverCalibrated(page);
    // The Z has settled how this wand is held. That lasts into the duels, but is not saved.
    await page.click("#room-back");
    await page.waitForSelector("#step-welcome:visible");
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#duel-select-overlay:visible");
    assert.equal(await page.evaluate(() => __magic.state.calibration.hold?.proven), true);
    assert.deepEqual(await savedGrips(page), []);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

const TWISTS = [0, 25, 45, 60, 90, 180];
test("P1 passes every lesson with the first stroke, however the pad is turned in the hand", async () => {
  await eachFresh(TWISTS, async (page, bank) => {
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    for (const [i, id] of (await page.evaluate(() => MagicCatalog.SPELLS.map(s => s.id))).entries()) {
      await lessonAt(page, i);
      await draw(page, id, { bank, forward: 25 });
      await page.waitForFunction(id => __magic.state.lesson.results[id], id, { timeout: 3000 });
      assert.equal(await page.evaluate(() => __magic.strokeLog.length), i + 1, "one stroke per lesson");
    }
    await neverCalibrated(page);
  });
});

test("P2 casts the right spell in a duel with the first stroke, however the pad is turned in the hand", async () => {
  await eachFresh(TWISTS, async (page, bank) => {
    await page.addInitScript(() => localStorage.setItem("folo_magic_profile_v3/guest", JSON.stringify({ version: 3, stage: 10,
      seed: "Passport-DF90", legacySeed: null, wandSkipped: false, house: "tide", lessons: {} })));
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.evaluate(() => { for (const pad of wands) pad.raw = true; });
    await page.click("[data-mode=pvp]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#btn-pvp-local:visible");
    await page.evaluate(() => { window.pickIndex = 1; });
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => __magic.state.duel?.dual && wands[1].mode === 3);
    for (const [i, id] of ["stupefy", "terra", "protego"].entries()) {
      await draw(page, id, { bank, forward: 25, pad: 1 });
      await page.waitForFunction(n => __magic.strokeLog.length === n, i + 1, { timeout: 3000 });
    }
    // P1 holds the other pad another way at the same table.
    await draw(page, "stupefy", { bank: 180 - bank, forward: 25 });
    await page.waitForFunction(() => __magic.strokeLog.length === 4, null, { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => __magic.strokeLog.map(s => [s.side, s.res?.matched && s.res.id])), [[2, "stupefy"], [2, "terra"], [2, "protego"], [1, "stupefy"]]);
    assert.deepEqual(await page.evaluate(() => __magic.state.duel.inputs.map(i => i.calibration.calibrated)), [false, false]);
    assert.deepEqual(await savedGrips(page), []);
    if (bank !== 45) return;
    // Upright, a pad turned this far cannot be read. The miss says what helps, and that works.
    await page.evaluate(() => { for (const side of [0, 1]) __magic.state.duel.inputs[side].calibration.release(); });
    await draw(page, "stupefy", { bank, pad: 1 });
    await page.waitForFunction(() => /朝屏幕倾/.test(document.body.innerText) && __magic.strokeLog.length === 5, null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => !!__magic.strokeLog[4].res?.matched), false);
    await draw(page, "stupefy", { bank, forward: 25, pad: 1 });
    await page.waitForFunction(() => __magic.strokeLog[5]?.res?.id === "stupefy", null, { timeout: 3000 });
  });
});

test("an upright pad turned up to 60 degrees passes with the second stroke, and nothing is saved", async () => {
  await eachFresh([39, 45, 49, -55], async (page, bank) => {
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    await draw(page, "stupefy", { bank });
    assert.equal(await lessonPassed(page, "stupefy"), false);
    await draw(page, "stupefy", { bank });
    await page.waitForFunction(() => __magic.state.lesson.results.stupefy, null, { timeout: 3000 });
    await lessonAt(page, 1);
    await draw(page, "protego", { bank });
    await page.waitForFunction(() => __magic.state.lesson.results.protego, null, { timeout: 3000 });
    await neverCalibrated(page);
  });
});

test("a wrong direction never passes and is never learned, and a lean to the screen helps a turned pad", async () => {
  await eachFresh(["left", "up", "turned"], async (page, mistake) => {
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    if (mistake === "left") {
      for (let i = 0; i < 4; i++) await draw(page, "stupefy", { turned: 180 });
      assert.equal(await page.evaluate(() => __magic.strokeLog.length), 4);
      assert.equal(await lessonPassed(page, "stupefy"), false, "left is not right");
    } else if (mistake === "up") {
      const down = await page.evaluate(() => MagicCatalog.SPELLS.findIndex(s => s.id === "terra"));
      for (let i = 0; i < down; i++) { await page.click("#btn-lesson-skip"); await lessonAt(page, i + 1); }
      for (let i = 0; i < 3; i++) await draw(page, "protego");
      assert.equal(await lessonPassed(page, "terra"), false, "up is not down");
      await draw(page, "terra");
      await page.waitForFunction(() => __magic.state.lesson.results.terra, null, { timeout: 3000 });
      assert.equal(await lessonPassed(page, "protego"), false);
      await neverCalibrated(page);
      return;
    } else {
      // Upright, a quarter turn looks exactly like a wrong direction. The page says what helps.
      for (let i = 0; i < 2; i++) await draw(page, "stupefy", { bank: 90 });
      assert.equal(await lessonPassed(page, "stupefy"), false);
      assert.match(await page.innerText("#lesson-feedback"), /朝屏幕倾/);
      await draw(page, "stupefy", { bank: 90, forward: 25 });
    }
    if (mistake === "left") await draw(page, "stupefy");
    await page.waitForFunction(() => __magic.state.lesson.results.stupefy, null, { timeout: 3000 });
    await neverCalibrated(page);
    await page.reload();
    await page.waitForFunction(() => window.__magic);
    assert.deepEqual(await savedGrips(page), []);
  });
});

test("a tap of the middle key does not guess near upright and learns from gravity once the wand leans", async () => {
  await eachFresh([0, 90, 180], async (page, bank) => {
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    const top = forward => page.evaluate(async ([bank, forward]) => {
      const r = Math.PI / 180, s = Math.sin(forward * r) * 1000, a = [s * Math.cos(bank * r), Math.cos(forward * r) * 1000, -s * Math.sin(bank * r)].map(Math.round);
      for (const keys of [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0]) {
        const b = [6]; for (const v of [...a, 0, 0, 0]) b.push(v & 255, v >> 8 & 255);
        wands[0].notify([...b, keys, 1]);
        await new Promise(r => setTimeout(r, 40));
      }
    }, [bank, forward]);
    await top(4);
    assert.equal(await page.evaluate(() => __magic.state.calibration.hold), null, "no guess near upright");
    await top(25);
    assert.equal(await page.evaluate(() => !!__magic.state.calibration.hold), true);
    // From now on also an upright stroke is read correctly.
    await draw(page, "stupefy", { bank });
    await page.waitForFunction(() => __magic.state.lesson.results.stupefy, null, { timeout: 3000 });
    await neverCalibrated(page);
  });
});

test("old profiles continue where they stopped, with or without a calibration record", async () => {
  for (const [stage, gripCalibrated, step] of [[0, false, "#step-choosing"], [1, true, "#step-choosing"], [1, false, "#step-choosing"], [3, true, "#step-choosing"],
    [4, false, "#step-house"], [5, false, "#step-lesson"], [7, true, "#step-lesson"], [10, false, "#duel-select-overlay"]]) {
    const { ctx, page, errors } = await setupContext("DF90");
    try {
      await page.addInitScript(({ stage, gripCalibrated }) => localStorage.setItem("folo_magic_profile_v3/guest", JSON.stringify({ version: 3, stage,
        seed: "Passport-DF90", legacySeed: null, wandSkipped: false, house: stage >= 5 ? "tide" : "", lessons: {}, gripCalibrated })), { stage, gripCalibrated });
      await visitAcademy(page, base + "magic/?lang=zh");
      if (stage === 10) await page.click("[data-mode=duel]");
      await page.click("#btn-connect-wand");
      await page.waitForSelector(step + ":visible");
      if (stage >= 5 && stage < 10) assert.equal(await page.evaluate(() => __magic.state.lesson.index), stage - 5);
      await neverCalibrated(page);
      assert.deepEqual(errors, [], "stage " + stage);
    } finally {
      await ctx.close();
    }
  }
});

test("a grip saved by an older version still counts, and a cached enrolment from before profiles still migrates", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    // Exactly what the previous version stored. This player holds the pad the other way round.
    await page.addInitScript(() => {
      if (localStorage.length) return;
      localStorage.setItem("folo_wand_grip_v2/Passport-DF90", JSON.stringify({ calibrated: true, neutral: [0, 1, 0], right: [0, 0, -1] }));
    });
    await visitAcademy(page, base + "magic/?lang=zh");
    await toFirstLesson(page);
    assert.deepEqual(await page.evaluate(() => __magic.state.calibration.right.map(Math.round)), [0, 0, -1].map(n => n || 0));
    await draw(page, "stupefy", { bank: 180 });
    await page.waitForFunction(() => __magic.state.lesson.results.stupefy);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }

  const legacy = await setupContext("DF90");
  try {
    await legacy.page.addInitScript(() => {
      if (localStorage.length) return;
      localStorage.setItem("folo_wand_grip_v2/Passport-DF90", JSON.stringify({ calibrated: true, neutral: [0, 1, 0], right: [0, 0, 1] }));
      localStorage.setItem("folo_academy_enrolment_v1/Passport-DF90", JSON.stringify({ sn: "Passport-DF90", stage: 10, house: "grove", lessons: {} }));
    });
    await visitAcademy(legacy.page, base + "magic/?lang=zh");
    await legacy.page.click("#link0");
    await legacy.page.waitForFunction(() => __magic.profile.stage === 10);
    assert.equal(await legacy.page.evaluate(() => __magic.state.house.id), "grove");
    assert.equal(await legacy.page.getAttribute("[data-mode=duel]", "data-locked"), null);
    assert.deepEqual(legacy.errors, []);
  } finally {
    await legacy.ctx.close();
  }
});

test("wand settings keep an optional center and recalibration, and lead back to the lobby", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await visitAcademy(page, base + "magic/?lang=zh");
    assert.equal(await page.locator("#wand-settings").isVisible(), false);
    await page.click("#link0");
    await page.waitForSelector("#wand-settings:visible");
    assert.doesNotMatch(await page.innerText("body"), CALIBRATE);
    await page.evaluate(() => wands[0].notify([5, 0, 0, -8000 & 255, -8000 >> 8 & 255, 0, 1]));
    await page.click("#wand-settings");
    await page.click("#wand-center");
    assert.match(await page.innerText("#device-note"), /设为中心/);
    assert.equal(await page.evaluate(() => __magic.state.calibration.calibrated), false, "centering is not a calibration");
    assert.equal(await page.locator("#wand-calibrate-p2").isVisible(), false);
    await page.click("#wand-calibrate");
    await page.waitForSelector("#step-grip:visible");
    await grip(page, 1, -1);
    await page.waitForSelector("#step-welcome:visible");
    assert.equal(await page.evaluate(() => Math.round(__magic.state.calibration.right[2])), -1);
    assert.equal(await page.evaluate(() => __magic.profile.stage), 0, "the check never counts as enrolment");
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("the wand shop and the house need only the pad: a stroke over Skip draws, a tap clicks, no hold is long", async () => {
  // The light rests on the Skip button, where a sweep to the right leaves it.
  const rest = async (page, selector) => {
    await page.evaluate(() => {
      window.lean = [0, 1000, 0]; window.keys = 0;
      window.frame = (gyro = [0, 0, 0]) => { const b = [6]; const g = lean.map(v => Math.round(v * 1000 / Math.hypot(...lean))); for (const v of [...g, ...gyro]) b.push(v & 255, v >> 8 & 255); wands[0].notify([...b, keys, 1]); };
      window.stream ||= setInterval(() => { if (!window.paused) frame(); }, 40);
    });
    // Search the two tilt angles until the light is on the target, as a player does by eye.
    for (let i = 0; i < 60; i++) {
      const off = await page.evaluate(selector => {
        const a = document.querySelector(selector).getBoundingClientRect(), b = document.querySelector("#wand-dot").getBoundingClientRect();
        return [a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2];
      }, selector);
      if (Math.abs(off[0]) < 25 && Math.abs(off[1]) < 12) break;
      await page.evaluate(([x, y]) => { lean[2] += Math.max(-60, Math.min(60, x * .35)); lean[0] += Math.max(-60, Math.min(60, y * .35)); lean = lean.map(Math.round); }, off);
      await page.waitForTimeout(130);
    }
    await page.waitForSelector(selector + ".wand-hover");
  };
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.evaluate(() => { for (const pad of wands) pad.raw = true; });
    await page.click("#btn-connect-wand");
    await page.waitForFunction(() => __magic.state.step === "choosing" && !__magic.state.trial.busy && wands[0].mode === 3);
    await rest(page, "#btn-skip-wand");
    await page.evaluate(async () => {
      keys = 1; paused = true;
      for (let i = 0; i < 14; i++) { frame([-90, 0, 0]); await new Promise(r => setTimeout(r, 40)); }
      keys = 0; paused = false;
    });
    await page.waitForFunction(() => __magic.state.trial.busy);
    assert.equal(await page.evaluate(() => __magic.profile.wandSkipped), false, "drawing over Skip must not skip");
    for (let i = 1; i < 3; i++) {
      await page.waitForFunction(i => __magic.state.trial.index === i && !__magic.state.trial.busy, i);
      await page.click("#btn-try-wand");
    }
    await page.waitForSelector("#step-house:visible", { timeout: 20000 });
    await page.waitForTimeout(400);
    await rest(page, ".house-banner[data-idx='0']");
    const held = await page.evaluate(async () => {
      const start = performance.now();
      keys = 1;
      while (!__magic.state.houseChosen && performance.now() - start < 3000) await new Promise(r => setTimeout(r, 20));
      keys = 0;
      return performance.now() - start;
    });
    console.log("house hold " + Math.round(held) + " ms");
    assert(held > 700 && held < 1500, "held " + held);
    assert.equal(await page.evaluate(() => __magic.state.house.id), "ember");
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }

  const tap = await setupContext("DF90");
  try {
    await visitAcademy(tap.page, base + "magic/?lang=zh");
    await tap.page.evaluate(() => { for (const pad of wands) pad.raw = true; });
    await tap.page.click("#btn-connect-wand");
    await tap.page.waitForFunction(() => __magic.state.step === "choosing" && !__magic.state.trial.busy && wands[0].mode === 3);
    await rest(tap.page, "#btn-skip-wand");
    await tap.page.evaluate(async () => { keys = 1; await new Promise(r => setTimeout(r, 130)); keys = 0; });
    await tap.page.waitForSelector("#step-lesson:visible");
    assert.equal(await tap.page.evaluate(() => __magic.profile.wandSkipped), true);
    assert.deepEqual(tap.errors, []);
  } finally {
    await tap.ctx.close();
  }
});

test("the bottom key plays again from the result sheet, and the pad says so", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await page.addInitScript(() => localStorage.setItem("folo_magic_profile_v3/guest", JSON.stringify({ version: 3, stage: 10,
      seed: "Passport-DF90", legacySeed: null, wandSkipped: false, house: "tide", lessons: {} })));
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.evaluate(() => { for (const pad of wands) pad.raw = true; });
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForFunction(() => wands[0].mode === 3);
    // A real pad never goes silent, also while the duel is played on the page.
    await page.evaluate(() => { window.keys = 0; setInterval(() =>
      wands[0].notify([6, 174, 0, 985 & 255, 985 >> 8, 0, 0, 0, 0, 0, 0, 0, 0, keys, 1]), 40); });
    await page.click("#rival-list button");
    await page.waitForFunction(() => __magic.state.duel?.combat);
    // Tap spells until the duel really ends, then use nothing but the pad.
    for (let i = 0; i < 20 && !await page.isVisible("#sheet"); i++) {
      await page.evaluate(() => { if (__magic.state.duel.match.status === "playing")
        for (const id of ["expelliarmus", "terra", "stupefy"]) document.querySelector('.rail-item[data-spell="' + id + '"]').click(); });
      await page.waitForTimeout(1140);
    }
    await page.waitForSelector("#sheet[open]");
    assert.equal(await page.isVisible("#btn-resume"), false);
    await page.waitForFunction(() => wands[0].lcd?.[2] === "下键 = 再来");
    const finished = await page.evaluate(() => { window.finished = __magic.state.duel; return finished.finished; });
    assert.equal(finished, true);
    await page.evaluate(async () => { keys = 4; await new Promise(r => setTimeout(r, 120)); keys = 0; });
    await page.waitForFunction(() => !document.querySelector("#sheet").open && __magic.state.duel && __magic.state.duel !== finished);
    assert.deepEqual(await page.evaluate(() => __magic.state.duel.match.hp), [30, 30]);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("P2 can recalibrate from the wand settings without touching P1, and duels with that grip", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await page.addInitScript(() => localStorage.setItem("folo_magic_profile_v3/guest", JSON.stringify({ version: 3, stage: 10,
      seed: "Passport-DF90", legacySeed: null, wandSkipped: false, house: "tide", lessons: {} })));
    await visitAcademy(page, base + "magic/?lang=zh");
    await page.click("[data-mode=pvp]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#btn-pvp-local:visible");
    await page.evaluate(() => { window.pickIndex = 1; });
    await page.click("#btn-pvp-local");
    await page.waitForFunction(() => __magic.state.duel?.dual);
    await page.click("#room-back");
    await page.click("#btn-exit-room");
    await page.click("#wand-settings");
    assert.match(await page.innerText("#device-name"), /DF90.*P2.*E234/);
    await page.click("#wand-calibrate-p2");
    await page.waitForSelector("#step-grip:visible");
    await grip(page, 2, -1);
    await page.waitForSelector("#step-welcome:visible");
    assert.equal(await page.evaluate(() => __magic.state.calibration.calibrated), false, "P1 keeps the built-in grip");
    await page.click("#btn-connect-wand");
    await page.waitForFunction(() => __magic.state.duel?.dual);
    assert.deepEqual(await page.evaluate(() => __magic.state.duel.inputs.map(i => [Math.round(i.calibration.right[2]), i.calibration.calibrated])), [[1, false], [-1, true]]);
    // P2 sweeps right with the pad turned round, P1 with the built-in grip.
    await page.evaluate(() => { for (const pad of wands) pad.raw = true; });
    await draw(page, "stupefy", { bank: 180, pad: 1 });
    await draw(page, "stupefy", { pad: 0 });
    await page.waitForFunction(() => __magic.strokeLog.length === 2);
    assert.deepEqual(await page.evaluate(() => __magic.strokeLog.map(s => [s.side, s.res?.id])), [[2, "stupefy"], [1, "stupefy"]]);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
