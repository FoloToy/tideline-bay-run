const { visitAcademy } = require("./magic-entry.cjs");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const url = pathToFileURL(path.resolve(__dirname, "../site/dist/magic/index.html")).href;
const shots = process.env.MAGIC_QA;

async function capture(page, name) {
  if (shots) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: path.join(shots, name + ".png") });
  }
}

async function checkAudio(page, locale) {
  await page.locator(".academy-lobby [data-audio-settings]").click();
  await page.locator("#commentary-demo").click();
  await page.waitForFunction(path => {
    const v=MagicDuelAudio.voice;
    return v.currentSrc.endsWith(path) && !v.paused && v.currentTime > 0;
  }, "/voices/" + locale + "/arena-you-stupefy.mp3");
  await page.locator("#commentary-toggle").click();
  assert(await page.evaluate(()=>MagicDuelAudio.voice.paused && !MagicDuelAudio.commentaryEnabled));
  await page.locator("#commentary-toggle").click();
  await page.locator("#music-toggle").click();
  assert(await page.locator("#music-level").isDisabled());
  await page.locator("#music-toggle").click();
  for (const role of ["mentor", "keeper"]) {
    await page.locator('[data-audition="' + role + '"]').click();
    await page.waitForFunction(path => {
      const voice = window.MagicAudio.voice;
      return voice.currentSrc.endsWith(path) && !voice.paused && voice.currentTime > 0;
    }, "/voices/" + locale + "/sample-" + role + ".mp3");
  }
  await page.locator("#voice-toggle").click();
  assert(await page.evaluate(() => window.MagicAudio.voice.paused));
  assert(await page.locator("[data-audition=mentor]").isDisabled());
  await page.locator("#voice-toggle").click();
  await page.locator("#close").click();
}

async function assertLayout(page) {
  const bounds = await page.evaluate(() => {
    const canvas = document.getElementById("trail-canvas");
    const rect = canvas.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth,
      height: rect.height, width: rect.width,
      hit: document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === canvas
    };
  });
  assert(bounds.scrollWidth <= bounds.viewport + 1, JSON.stringify(bounds));
  assert(bounds.width >= 150 && bounds.height >= 100 && bounds.hit, JSON.stringify(bounds));
}

async function drawTouch(page, cancelled = false) {
  const canvas = await page.locator("#trail-canvas").boundingBox();
  const session = await page.context().newCDPSession(page);
  const point = progress => [{ x: canvas.x + canvas.width * progress, y: canvas.y + canvas.height / 2 }];
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(.2) });
  for (let step = 1; step <= 12; step++) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(.2 + step / 20) });
  }
  await session.send("Input.dispatchTouchEvent", { type: cancelled ? "touchCancel" : "touchEnd", touchPoints: [] });
  await session.detach();
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--enable-unsafe-swiftshader"]
  });
  const errors = [];
  try {
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    desktop.on("pageerror", error => errors.push(error.message));
    await visitAcademy(desktop, url + "?lang=zh");
    const newest = await desktop.evaluate(() => [...MotionGames.list].sort((a,b) => b.updatedAt-a.updatedAt).map(g => g.short));
    assert.equal(newest.length, 4);
    assert.deepEqual(await desktop.locator(".play-tabs a").allTextContents(), newest);
    assert.equal(await desktop.locator(".tally-count").count(), 4);
    await checkAudio(desktop, "zh");
    await capture(desktop, "academy-desktop");
    await desktop.locator("#btn-wand-atlas").click();
    await desktop.locator("#wand-atlas-list button").last().waitFor();
    assert.equal(await desktop.locator("#wand-atlas-list button").count(),12);
    assert.equal(await desktop.textContent("#atlas-title"),"霜羽");
    await desktop.setViewportSize({width:780,height:724});
    await assertLayout(desktop);
    await desktop.waitForFunction(()=>[...document.querySelectorAll("#wand-atlas-list img")].every(im=>im.naturalWidth>0));
    await capture(desktop, "frostwing-small");
    await desktop.setViewportSize({width:1440,height:900});
    await desktop.mouse.move(15,38);
    await capture(desktop, "frostwing-book");
    await desktop.locator("#btn-atlas-done").click();
    await desktop.locator("#step-welcome").waitFor();
    await desktop.setViewportSize({ width: 2858, height: 1428 });
    const grid = await desktop.locator(".lobby-grid").boundingBox();
    assert(grid.width > 2858 * .9 && grid.height > 1428 * .7, JSON.stringify(grid));
    assert(Math.abs((await desktop.locator("#house-tally").boundingBox()).height - grid.height) < 2);
    assert(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await desktop.getAttribute("[data-mode=duel]", "data-locked"), "true");
    assert.equal(await desktop.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await desktop.locator("[data-mode=duel]").click();
    assert.match(await desktop.locator("#bt-status").textContent(), /解锁 PK/);
    await desktop.locator("#btn-mouse-start").click();
    await desktop.locator("#step-choosing").waitFor();
    await desktop.locator("#btn-skip-wand").click();
    for (let i = 0; i < 5; i++) {
      await desktop.waitForFunction(n => window.__magic.state.step === "lesson" && window.__magic.state.lesson.index === n, i);
      await desktop.locator("#btn-lesson-skip").click();
    }
    await desktop.locator("#step-wand-cert").waitFor();
    await desktop.locator("#btn-cert-practice").click();
    await assertLayout(desktop);
    assert((await desktop.locator("#world-canvas").boundingBox()).width > .65 * 2858);
    await desktop.setViewportSize({ width: 1280, height: 800 });
    await assertLayout(desktop);
    await desktop.locator("#game-room [data-spellbook]").click();
    await desktop.locator("#close").click();
    assert(await desktop.locator("#practice-drawer").isVisible());
    await desktop.goBack();
    await desktop.locator("#step-welcome").waitFor();
    assert.equal(await desktop.getAttribute("[data-mode=duel]", "data-locked"), null);
    assert.equal(await desktop.getAttribute("[data-mode=pvp]", "data-locked"), null);
    await desktop.close();

    const phone = await browser.newPage({ viewport: { width: 390, height: 694 }, hasTouch: true, isMobile: true });
    phone.on("pageerror", error => errors.push(error.message));
    await visitAcademy(phone, url + "?lang=zh");
    assert.deepEqual(await phone.locator("[data-mode]").allTextContents(), ["魔咒学习", "电脑决斗", "双人 PK"]);
    assert.equal(await phone.getAttribute("[data-mode=pvp]", "data-locked"), "true");
    await phone.locator("#btn-mouse-start").tap();
    await phone.locator("#step-choosing").waitFor();
    await phone.locator("#btn-skip-wand").tap();
    await phone.locator("#step-lesson").waitFor();
    await assertLayout(phone);
    await drawTouch(phone, true);
    assert.equal(await phone.evaluate(() => window.__magic.strokeLog.length), 0);
    await drawTouch(phone);
    await phone.waitForFunction(() => window.__magic.state.lesson.index === 1, null, { timeout: 6000 });
    for (let i = 1; i < 5; i++) {
      await phone.waitForFunction(n => window.__magic.state.step === "lesson" && window.__magic.state.lesson.index === n, i);
      await phone.locator("#btn-lesson-skip").tap();
    }
    await phone.locator("#step-wand-cert").waitFor();
    await phone.locator("#btn-cert-practice").tap();
    await phone.locator("#practice-drawer").waitFor();
    await phone.waitForFunction(() => window.__magic.state.mastered.has("stupefy"));
    await phone.locator("#room-back").tap();
    assert(await phone.locator("#btn-view-cert").isVisible());
    await phone.locator("[data-mode=pvp]").tap();
    await phone.locator("#btn-mouse-start").tap();
    assert.equal(await phone.getAttribute("#combat-live","aria-pressed"), "true");
    await phone.locator("#combat-classic").tap();
    await phone.locator("#btn-pvp-local").tap();
    await assertLayout(phone);
    await phone.locator(".rail-item").nth(1).tap();
    await phone.locator(".quick-spell").nth(2).tap();
    assert.deepEqual(await phone.evaluate(() => window.__magic.state.duel.match.last.damage), [0, 0]);
    assert(await phone.locator("#duel-banner").isVisible());
    await phone.locator("#room-back").tap();
    const round = await phone.evaluate(() => window.__magic.state.duel.match.round);
    await phone.waitForTimeout(300);
    assert.equal(await phone.evaluate(() => window.__magic.state.duel.match.round), round);
    await phone.locator("#btn-resume").tap();
    await phone.waitForFunction(() => !window.__magic.state.duel.anim, null, { timeout: 8000 });
    await phone.locator(".rail-item").nth(0).tap();
    await phone.locator(".quick-spell").nth(0).tap();
    assert(await phone.evaluate(() => !!window.__magic.state.duel.match.clash));
    await phone.locator("#clash-meter").waitFor({ state: "visible" });
    assert(await phone.locator("#clash-p2").isVisible());
    for (let tap = 0; tap < 24 && await phone.locator("#clash-p2").isVisible(); tap++) {
      await phone.locator("#clash-p2").tap({ timeout: 1000 }).catch(() => {});
      if (tap === 5) await capture(phone, "academy-clash");
      await phone.waitForTimeout(60);
    }
    await phone.waitForFunction(() => window.__magic.state.duel.match.last?.clash, null, { timeout: 8000 });
    assert.deepEqual(await phone.evaluate(() => window.__magic.state.duel.match.last.damage), [0, 2]);
    await phone.waitForFunction(() => !window.__magic.state.duel.anim, null, { timeout: 8000 });
    assert.match(await phone.locator("#round-result").textContent(), /2 号赢下对拼|2 号推得更猛/);
    await phone.setViewportSize({ width: 740, height: 320 });
    await assertLayout(phone);
    await phone.locator("#room-back").tap();
    await phone.locator("#btn-duel-exit").tap();
    await phone.locator("#room-back").tap();
    await phone.locator("[data-mode=duel]").tap();
    await phone.locator("#btn-mouse-start").tap();
    await phone.locator(".box-pick").first().tap();
    await capture(phone, "academy-landscape");
    await phone.setViewportSize({ width: 390, height: 694 });
    await capture(phone, "academy-portrait");
    await phone.locator("#room-back").tap();
    await phone.locator("#btn-exit-room").tap();
    assert(await phone.locator("#btn-view-cert").isVisible());
    await visitAcademy(phone, url + "?lang=en");
    assert.equal(await phone.locator("#btn-mouse-start").textContent(), "Play by touch");
    await checkAudio(phone, "en-GB");
    await phone.locator("#ap-motion-lang-btn").tap();
    await phone.waitForFunction(() => window.MotionI18n?.lang === "zh");
    await phone.locator("#ap-motion-lang-btn").tap();
    await phone.waitForFunction(() => window.MotionI18n?.lang === "en");
    await phone.locator("[data-mode=duel]").tap();
    await phone.locator("#btn-mouse-start").tap();
    await phone.locator(".box-pick").first().tap();
    await assertLayout(phone);
    assert.equal(await phone.innerText("#duel-round"), "Live combos");
    assert(await phone.locator(".fighter .wand-name").evaluateAll(tags => tags.length === 2 &&
      tags.every(el => el.clientWidth >= el.scrollWidth && el.clientHeight > 0)));
    await phone.waitForFunction(()=>MagicDuelAudio.music.currentTime > 0 && !MagicDuelAudio.music.paused);
    await phone.evaluate(()=>{
      window.heard=[];
      MagicDuelAudio.voice.addEventListener("playing",()=>heard.push(MagicDuelAudio.voice.currentSrc.split("/").pop()));
    });
    await phone.locator(".rail-item").nth(2).tap();
    await phone.locator(".rail-item").nth(3).tap();
    await phone.locator(".rail-item").nth(0).tap();
    await phone.waitForFunction(() => window.__magic.state.duel.combat.fighters[0].best === 3);
    await capture(phone, "academy-combo");
    await phone.waitForFunction(()=>heard.length>=3);
    const calls = await phone.evaluate(()=>heard.slice(0,3));
    assert.equal(calls[0], "arena-you-expelliarmus.mp3");
    assert.match(calls[1], /^(cast|arena-you)-terra[.]mp3$/);
    assert.match(calls[2], /^(cast|arena-you)-stupefy[.]mp3$/);
    await phone.waitForFunction(()=>heard.some(n=>n.startsWith("arena-foe-")));
    assert(await phone.evaluate(()=>MagicDuelAudio.music.volume < MagicDuelAudio.level));
    await phone.locator("#room-back").tap();
    assert(await phone.evaluate(()=>MagicDuelAudio.music.paused && MagicDuelAudio.voice.paused));
    await phone.locator("#btn-resume").tap();
    await phone.waitForFunction(()=>!MagicDuelAudio.music.paused);
    await phone.locator("#room-back").tap();
    await phone.locator("#btn-exit-room").tap();
    assert(await phone.evaluate(()=>MagicDuelAudio.music.paused && MagicDuelAudio.voice.paused));
    assert.deepEqual(errors, []);
    console.log("Magic Academy: three modes, touch practice, local duel, pause, rotation and both voice locales passed.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
