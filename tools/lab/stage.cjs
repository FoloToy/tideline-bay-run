// Opens a built game straight from disk, with fixed dice and, when asked, a clock that only moves by hand.
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path');

const MIME = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.mp3':'audio/mpeg','.mp4':'video/mp4'};
const SIZES = {
  desk:{width:1440,height:900}, mac:{width:1512,height:860,dpr:2}, laptop:{width:1366,height:657}, wide:{width:1920,height:1000}, film:{width:1280,height:720},
  tablet:{width:1180,height:820,dpr:2,touch:true}, phone:{width:390,height:844,dpr:3,touch:true}, land:{width:844,height:390,dpr:3,touch:true}
};

function dice(seed) {
  let a = seed;
  Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Real time until labClock.start(). After that frames, timers and CSS animations advance only through labClock.tick().
function handClock() {
  const now0 = performance.now.bind(performance), date0 = Date.now.bind(Date), raf0 = requestAnimationFrame.bind(window), caf0 = cancelAnimationFrame.bind(window);
  const set0 = setTimeout.bind(window), clear0 = clearTimeout.bind(window), every0 = setInterval.bind(window), stop0 = clearInterval.bind(window);
  let on = false, clock = 0, drift = 0, next = 1e6;
  const frames = new Map(), timers = new Map(), seen = new WeakMap(), glasses = new Set();
  performance.now = () => on ? clock : now0();
  Date.now = () => on ? Math.round(clock + drift) : date0();
  window.requestAnimationFrame = f => { if (!on) return raf0(t => on ? frames.set(++next, f) : f(t)); frames.set(++next, f); return next; };
  window.cancelAnimationFrame = id => { frames.delete(id); caf0(id); };
  window.setTimeout = (f, ms = 0, ...rest) => { if (!on || typeof f !== 'function') return set0(f, ms, ...rest); timers.set(++next, {at: clock + ms, f, rest}); return next; };
  window.setInterval = (f, ms = 0, ...rest) => { if (!on || typeof f !== 'function') return every0(f, ms, ...rest); timers.set(++next, {at: clock + ms, f, rest, every: Math.max(1, ms)}); return next; };
  window.clearTimeout = id => { timers.delete(id); clear0(id); };
  window.clearInterval = id => { timers.delete(id); stop0(id); };
  const open = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { const c = open.call(this, kind, ...rest); if (c && /webgl/.test(kind)) glasses.add(c); return c; };
  window.labClock = {
    start() { clock = now0(); drift = date0() - clock; on = true; },
    tick(ms) {
      clock += ms;
      for (const [id, t] of [...timers]) if (t.at <= clock && timers.has(id)) { if (t.every) t.at += t.every; else timers.delete(id); try { t.f(...t.rest); } catch (e) { console.error(e); } }
      const due = [...frames]; frames.clear();
      for (const [, f] of due) f(clock);
      for (const a of document.getAnimations()) {
        let s = seen.get(a);
        if (!s) { a.pause(); seen.set(a, s = {t: Number(a.currentTime) || 0}); }
        s.t += ms;
        const end = a.effect?.getComputedTiming?.().endTime;
        if (end !== undefined && end !== Infinity && s.t >= end) a.finish(); else a.currentTime = s.t;
      }
    },
    // Reading one pixel back makes the graphics card finish everything it was given.
    settle() { const px = new Uint8Array(4); for (const gl of glasses) if (!gl.isContextLost()) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); },
    real: now0
  };
}

async function launch() {
  return chromium.launch({headless: true, executablePath: process.env.CHROME_BIN,
    args: ['--enable-gpu','--ignore-gpu-blocklist','--disable-gpu-watchdog','--autoplay-policy=no-user-gesture-required','--disable-backgrounding-occluded-windows',...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]});
}
// o: {size, lang, seed, byHand, storage, before}. before runs in the page ahead of its own scripts.
async function open(browser, dist, entry, o = {}) {
  const root = path.resolve(dist), size = typeof o.size === 'object' ? o.size : SIZES[o.size || 'desk'];
  if (!size) throw Error('Unknown size ' + o.size + '. Try ' + Object.keys(SIZES).join(', '));
  const context = await browser.newContext({viewport: {width: size.width, height: size.height}, deviceScaleFactor: size.dpr || 1, hasTouch: !!size.touch, isMobile: !!size.touch});
  const page = await context.newPage(), problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text().slice(0, 300)); });
  await page.route('https://lab.test/**', route => {
    let file = path.join(root, decodeURIComponent(new URL(route.request().url()).pathname));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(root) || !fs.existsSync(file)) return route.fulfill({status: 404, body: ''});
    route.fulfill({status: 200, contentType: MIME[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file)});
  });
  await page.addInitScript(dice, o.seed ?? 20261222);
  if (o.byHand) await page.addInitScript(handClock);
  if (o.storage) await page.addInitScript(kept => { try { for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v); } catch (e) {} }, o.storage);
  if (o.before) await page.addInitScript(o.before.run, o.before.arg);
  await page.goto('https://lab.test/' + entry + '?lang=' + (o.lang || 'zh'), {waitUntil: 'load'});
  return {page, context, problems};
}
// Lets the page run on until ready(arg) is true inside it.
async function waitFor(lab, ready, arg) {
  for (let i = 0; i < 40; i++) { if (await lab.page.evaluate(ready, arg)) return; await lab.run(.25); }
  throw Error('The page never got there: ' + ready);
}
const scene = name => require(fs.existsSync(name) ? path.resolve(name) : path.join(__dirname, 'scenes', name + '.cjs'));
const option = arg => arg ? JSON.parse(arg[0] === '@' ? fs.readFileSync(arg.slice(1), 'utf8') : arg) : {};
module.exports = {SIZES, launch, open, waitFor, scene, option};
