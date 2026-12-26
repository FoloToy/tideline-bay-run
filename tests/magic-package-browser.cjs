// Smoke-test the built ZIP, including an opaque game frame and late profile delivery.
// The API stub exposes no permissions and the browser never contacts a real service.
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {resolve} = require("node:path");
const {launch} = require("../tools/lab/stage.cjs");

if (!process.argv[2]) throw Error("Usage: node tests/magic-package-browser.cjs /path/to/magic.zip");
const pkg = resolve(process.argv[2]);
const read = name => execFileSync("unzip", ["-p", pkg, name], {maxBuffer: 16 * 1024 * 1024});
const manifest = JSON.parse(read("manifest.json"));
assert.equal(manifest.id, "magic");
assert.equal(manifest.entry, "index.html");
assert.deepEqual(manifest.locales, ["zh-CN", "en"]);
const html = read(manifest.entry);
assert(!html.includes('<script src='));
assert(!html.includes('type="file"'));

const origin = "https://academy.test";
const policy = [
  "sandbox allow-scripts allow-pointer-lock", "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self' data: blob:"
].join("; ");

function install({lang, profile}) {
  if (window === top) return;
  const env = {phase: "boot", lang, bigScreen: false};
  const calls = new Set(), exits = new Set();
  let snapshot = {}, requests = 0;
  // The v2 host synchronously notifies listeners before it sends an exit
  // request to the parent. Bound recursion here so regressions fail cleanly.
  window.hostExit = () => {
    env.phase = "exited";
    for (const fn of exits) fn();
    window.dispatchEvent(new CustomEvent("passport:exit"));
  };
  window.exitCount = () => requests;
  window.PassportGame = {
    version: "2.0", __bridgeV2: true, ready() {}, getEnv: () => ({...env}),
    onExit(fn) { exits.add(fn); return () => exits.delete(fn); },
    exit() { if (++requests === 1) window.hostExit(); },
    store: {load: () => ({...snapshot}), save(data) { snapshot = {...data}; }},
    pads: {list: () => []},
    onEnter(fn) { calls.add(fn); return () => calls.delete(fn); }
  };
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => {
    env.phase = "active";
    snapshot = {...profile};
    for (const callback of calls) callback({env});
  }, 220));
}

async function check(browser, lang, width, height, touch) {
  const ctx = await browser.newContext({viewport: {width,height}, isMobile: touch, hasTouch: touch});
  const issues = [];
  const open = async (profile = {}) => {
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => issues.push(error.message));
    page.on("console", msg => { if (msg.type() === "error") issues.push(msg.text().slice(0, 180)); });
    await page.route("**/*", r => {
      const url = r.request().url();
      const opts = {status: 200, contentType: "text/html;charset=utf-8"};
      if (url === origin + "/") return r.fulfill({...opts, body:
        '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">' +
        '<iframe sandbox="allow-scripts allow-pointer-lock" style="display:block;border:0;width:100vw;height:100dvh" src="/index.html?lang=' + lang + '"></iframe>'});
      if (url === origin + "/index.html?lang=" + lang) return r.fulfill({...opts, body: html, headers: {
        "Content-Security-Policy": policy, "Cross-Origin-Resource-Policy": "same-origin"
      }});
      issues.push("Unexpected request " + url.slice(0, 140));
      return r.abort();
    });
    await page.addInitScript(install, {lang, profile});
    await page.goto(origin);
    const frame = page.frames().find(f => f !== page.mainFrame());
    await frame.waitForFunction(() => window.__magic?.world?.court?.mere.value.image?.width);
    assert.equal(await frame.evaluate(() => window.origin), "null");
    assert.equal(await frame.evaluate(() => MotionI18n.isEn), lang === "en");
    const press = selector => touch ? frame.tap(selector) : frame.click(selector);
    return {page, frame, press};
  };
  try {
    const {page, frame, press} = await open();
    await frame.waitForSelector("#invitation[open]");
    if (!await frame.isVisible("#post-page")) await press("#post-skip");
    await press("#post-play");
    await frame.waitForFunction(() => __magic.state.duel?.match.status === "playing");
    const wands = await frame.evaluate(() => __magic.state.duel.wands.map(w => w.design.id));
    assert.equal(new Set(wands).size, 2);
    await press("#room-back");
    await press("#btn-exit-room");
    await press("#academy-start");
    await frame.waitForSelector("#assembly[open]");
    await press("#assembly-back");
    const seed = await frame.evaluate(() => __magic.profile.seed);
    assert(seed);
    await frame.waitForFunction(seed => JSON.stringify(PassportGame.store.load()).includes(seed), seed);
    const store = await frame.evaluate(() => PassportGame.store.load());
    const shutdown = (frame, fromGame) => frame.evaluate(fromGame => {
      let cleanups = 0;
      MotionRuntime.manage({exit() { cleanups++; }});
      if (fromGame) window.PassportZone.home();
      else window.hostExit();
      window.hostExit(); // Repeated host notifications must also be harmless.
      return [window.exitCount(), cleanups, MotionRuntime.phase, MotionRuntime.pending];
    }, fromGame);
    assert.deepEqual(await shutdown(frame, false), [0, 1, "exited", 0], "host exit is one-way");
    await page.close();
    const next = await open(store);
    await next.frame.waitForSelector("#step-welcome");
    assert.equal(await next.frame.isVisible("#invitation"), false);
    assert.equal(await next.frame.evaluate(() => __magic.profile.seed), seed);
    assert.deepEqual(await shutdown(next.frame, true), [1, 1, "exited", 0], "single game exit request");
    assert.deepEqual(issues, []);
    console.log("PASS", manifest.version, lang, width, height, "opaque frame, duel, ready room, restore, host and game exit");
  } catch (err) {
    if (issues.length) console.error(issues.slice(0, 4));
    throw err;
  } finally {
    await ctx.close();
  }
}

(async () => {
  const browser = await launch();
  try {
    await check(browser, "zh-CN", 1280, 656, false);
    await check(browser, "en", 390, 844, true);
  } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
