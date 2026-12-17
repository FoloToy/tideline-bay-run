// Verifies per-browser / per-account state & wand persistence, mandatory calibration,
// skippable wand selection, lesson-gated PK unlock, and isolation across fresh browsers.
const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const { chromium } = require("playwright");
const grip = require("./wand-grip.cjs");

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
          if (bytes[0] !== 1) return;
          if (bytes.length === 3 && bytes[2] === 0) { this.slot = 0; this.mode = 0; return; }
          this.slot = bytes[2]; this.mode = bytes[3] || 0;
          setTimeout(() => this.notify([1, 1, this.slot, 3 | 8 | 32 | 64]), 5);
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

test("new browser with already-enrolled pad SN must still calibrate, choose wand (or skip), and learn spells before PK", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await page.goto(base + "magic/?lang=zh");
    // 1. Fresh browser: PK locked!
    assert.equal(await page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await page.click("[data-mode=duel]");
    assert.match(await page.innerText("#bt-status"), /解锁 PK/);

    // 2. Connect pad -> must start grip calibration first (cannot bypass even though server says stage=10)
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#step-grip:visible");
    assert.equal(await page.locator("#btn-skip-wand").isVisible(), false);
    await grip(page, 1);

    // 3. After calibration -> enters wand selection (with skip button visible!)
    await page.waitForSelector("#step-choosing:visible");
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

    // Resume lessons right where we left off (already calibrated, goes straight to lesson 1/5)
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

    // 7. Returning user connects the SAME calibrated pad -> enters Computer Duel directly without re-calibrating!
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#duel-select-overlay:visible");

    // 8. Returning user switches to a DIFFERENT uncalibrated pad (E234) -> MUST calibrate E234 before duel!
    await page.click("#room-back");
    await page.waitForSelector("#step-welcome:visible");
    await page.evaluate(() => { window.wands[0].gatt.disconnect(); window.pickIndex = 1; });
    await page.waitForFunction(() => !document.querySelector("#wand-calibrate").checkVisibility());
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#step-grip:visible");
    // Calibrate pad E234 (at index 1, temporarily expose as wands[0] for grip helper)
    await page.evaluate(() => { window.wands = [window.wands[1]]; });
    await grip(page, 1);
    await page.waitForSelector("#duel-select-overlay:visible");
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("new browser can skip wand selection, still calibrates and learns spells, and a second fresh browser starts fresh", async () => {
  const first = await setupContext("DF90");
  try {
    await first.page.goto(base + "magic/?lang=zh");
    await first.page.click("#btn-connect-wand");
    await first.page.waitForSelector("#step-grip:visible");
    await grip(first.page, 1);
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
    await second.page.goto(base + "magic/?lang=zh");
    assert.equal(await second.page.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await second.page.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await second.page.click("#btn-connect-wand");
    await second.page.waitForSelector("#step-grip:visible");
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
    await page.goto(base + "magic/?lang=zh");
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

test("mouse-onboarded browser still enforces calibration when a physical pad is connected later", async () => {
  const { ctx, page, errors } = await setupContext("DF90");
  try {
    await page.goto(base + "magic/?lang=zh");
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
    // Now user connects physical pad DF90 and picks Computer Duel -> MUST calibrate first!
    await page.click("[data-mode=duel]");
    await page.click("#btn-connect-wand");
    await page.waitForSelector("#step-grip:visible");
    await grip(page, 1);
    await page.waitForSelector("#duel-select-overlay:visible");
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
