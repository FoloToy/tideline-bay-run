const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = path.resolve(process.argv[2] || path.join(__dirname, '../site/dist/race-audio.js'));
const rate = 24000;
const bar = 4 * 60 / 116;

// Chrome renders the same Web Audio graph as the game. Only the destination clock
// and autoplay state use an offline context; suspend() advances to real sample frames.
async function record(page, mode, engineLevel) {
  const data = await page.evaluate(async ({ rate, mode, engineLevel }) => {
    const duration = { music: 34.8, drive: 16, engine: 10, stress: 34.8, finish: 14 }[mode];
    const offline = new OfflineAudioContext(2, duration * rate, rate);
    const RealContext = window.AudioContext;
    window.AudioContext = function () {
      return new Proxy(offline, { get(ctx, key) {
        if (key === 'state') return 'running';
        const value = Reflect.get(ctx, key, ctx);
        return typeof value === 'function' ? value.bind(ctx) : value;
      } });
    };
    const audio = new BayRaceAudio();
    const unlocked = await audio.unlock();
    window.AudioContext = RealContext;
    if (!unlocked) throw Error('Audio context failed to unlock');
    audio.setMix({ music: mode !== 'engine', effects: mode === 'engine' || mode === 'stress' || mode === 'finish', engineLevel });
    audio.start();
    const drive = (speed, steer, throttle, boost = false) => audio.update({ speed, steer, throttle, boost, running: true });
    const events = [];
    function at(t, play) {
      events.push(offline.suspend(t).then(async () => { play(); await offline.resume(); }));
    }
    if (mode === 'drive') {
      // Compare this music with an unperturbed render while firing muted cues and tires.
      drive(42, 1, 1);
      audio.tone(1230, 1);
      at(4.04, () => audio.tone(710, 1));
      at(8.44, () => audio.setMix({ music: false }));
      at(8.80, () => { audio.setMix({ effects: true }); drive(22, 0, 0); });
      for (let i = 0; i <= 7; i++) at(9.55 + i * .07, () => drive(22 + i, 0, 1));
      at(10.55, () => drive(29, 0, 0));
      at(11.20, () => drive(29, 1, 0));
      at(11.88, () => drive(29, -1, 0));
      at(12.55, () => { audio.setMix({ effects: false }); audio.tone(1500, 1); });
      at(13.04, () => audio.setMix({ effects: true, music: true }));
      at(13.30, () => audio.tone(900, 1));
      at(13.40, () => audio.stop()); // Pause uses stop() even when a cue is sounding.
      at(13.90, () => { audio.setMix({ effects: false }); audio.start(); });
      at(14.57, () => audio.stop());
      // The finish cue uses the effects bus after the driving session has ended.
      at(15.00, () => { audio.setMix({ effects: true }); audio.tone(740, .32); });
      at(15.45, () => { audio.setMix({ effects: false }); audio.tone(740, .32); });
    } else if (mode === 'engine') {
      // Identical input on every pass makes gain comparisons independent of tire and wind noise.
      drive(0, 0, .2);
      at(.8, () => drive(29, 0, .25));
      at(2, () => drive(29, 0, 1));
      at(3, () => drive(29, 1, .25));
      at(3.8, () => drive(51, .9, 1, true));
      at(4.55, () => audio.setMix({ effects: false, music: true }));
      at(5.8, () => { audio.stop(); audio.setMix({ effects: true, music: false }); audio.tone(740, .4); });
      at(6.35, () => { audio.setMix({ music: true }); audio.start(); });
      at(6.4, () => drive(54, 1, 1, true));
      at(6.65, () => audio.tone(900, .45));
      at(8.2, () => { audio.setMix({ music: false }); drive(0, 0, .2); });
      at(8.75, () => audio.setMix({ engineLevel: 0 }));
      at(9.22, () => audio.setMix({ engineLevel: 100 }));
    } else if (mode === 'finish') {
      // Over the line at two seconds, a rerun at six, back to the garage at ten.
      drive(44, .3, 1);
      at(2, () => { audio.settle(); audio.flourish(true); });
      at(4, () => drive(50, 1, 1));
      at(6, () => { audio.start(); drive(30, 0, 1); });
      at(8, () => audio.settle());
      at(10, () => audio.stop(1.3));
    } else if (mode === 'stress') {
      // Cover every beat with a loaded engine, tires, and boost at full slider gain.
      drive(54, 1, 1, true);
      for (let i = 1; i <= 34; i++) {
        at(i, () => drive(51 + i % 6, i % 2 ? -1 : 1, 1, true));
        at(i + .13, () => audio.tone(i % 2 ? 525 : 900, .1));
      }
    }
    const [rendered] = await Promise.all([offline.startRendering(), Promise.all(events)]);
    const packed = new Int16Array(rendered.length * 2);
    for (let ch = 0; ch < 2; ch++) {
      const wave = rendered.getChannelData(ch);
      for (let i = 0; i < wave.length; i++) {
        if (!Number.isFinite(wave[i]) || Math.abs(wave[i]) >= .9999) throw Error(mode + ': non-finite or clipped output at ' + i / rate + ' seconds');
        packed[2 * i + ch] = Math.round(wave[i] * 32767);
      }
    }
    const reader = new FileReader();
    return await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(new Blob([packed]));
    });
  }, { rate, mode, engineLevel });
  const bytes = Buffer.from(data, 'base64');
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
}

function rms(wave, start, end, channel = 0, difference = false) {
  const lo = Math.round(start * rate), hi = Math.round(end * rate);
  let energy = 0;
  for (let i = lo; i < hi; i++) {
    const pos = 2 * i + channel;
    const sample = wave[pos] - (difference && i > 0 ? wave[pos - 2] : 0);
    energy += sample * sample;
  }
  return Math.sqrt(energy / (hi - lo)) / 32767;
}

// A Hann window isolates the bass fundamental from exhaust harmonics and road noise.
function strongest(wave, start, duration, low, high) {
  const count = Math.floor(duration * rate), from = Math.round(start * rate);
  const window = Array.from({ length: count }, (_, i) =>
    wave[2 * (from + i)] * (.5 - .5 * Math.cos(2 * Math.PI * i / (count - 1))));
  let best = -1, peak;
  for (let hz = low; hz <= high; hz++) {
    const k = 2 * Math.cos(2 * Math.PI * hz / rate);
    let a = 0, b = 0;
    for (const s of window) { const next = s + k * a - b; b = a; a = next; }
    const power = a * a + b * b - k * a * b;
    if (power > best) { best = power; peak = hz; }
  }
  return peak;
}

const db = factor => 20 * Math.log10(factor);
function differenceRms(a, b, start, end) {
  const lo = Math.round(start * rate) * 2, hi = Math.round(end * rate) * 2;
  let sum = 0;
  for (let i = lo; i < hi; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / (hi - lo)) / 32767;
}

function peakDb(wave, start, end) {
  const samples = wave.subarray(2 * Math.round(start * rate), 2 * Math.round(end * rate));
  return db(samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0) / 32767);
}

async function checkEngineVolume(browser, page) {
  const muted = await record(page, 'engine', 0);
  const normal = await record(page, 'engine');
  const explicit75 = await record(page, 'engine', 75);
  const loud = await record(page, 'engine', 100);
  const fullMix = await record(page, 'stress', 100);
  const cruise = wave => differenceRms(wave, muted, 1.3, 1.95);
  // The two captures have the same tire, wind and transmission timing.
  // Subtracting the zero-engine render isolates only the audible engine change.
  assert(differenceRms(normal, explicit75, .2, 8.7) < .00004, 'Default engine setting must sound like 75%');
  const addedDb = db(cruise(loud) / cruise(normal));
  assert(addedDb > 2.4 && addedDb < 3.8, 'Max engine level must be audibly above default: ' + addedDb);
  assert(rms(muted, .35, .72) < .00004 && rms(normal, .35, .72) > .008, 'Engine-only mute must silence idle');
  assert(rms(muted, 3.4, 3.76, 1, true) > 1.5 * rms(muted, 1.4, 1.76, 1, true), 'Tires must survive the engine mute');
  assert(rms(muted, 4.9, 5.6) > .025 && differenceRms(muted, loud, 4.9, 5.6) < .00004,
    'Engine slider must leave effects-muted music unchanged');
  assert(rms(muted, 5.84, 5.91) > .01 && differenceRms(muted, loud, 5.84, 5.91) < .00004,
    'Engine slider must leave the isolated finish cue unchanged');
  assert(rms(loud, 9.07, 9.2) < .00004 && rms(loud, 9.62, 9.95) > .01, 'Live mute and restore must take effect');
  const peak = peakDb(fullMix, 0, fullMix.length / (2 * rate));
  assert(peak < -.05, 'Full mix needs peak headroom at maximum volume: ' + peak);
  const metrics = { engineDefaultDbFS: db(cruise(normal)), engineMaxDbFS: db(cruise(loud)),
    maxAboveDefaultDb: addedDb, loudestMixPeakDbFS: peak };
  if (process.env.BAY_PREVIOUS_AUDIO) {
    const previous = await browser.newPage(); await previous.addInitScript(()=>{window.__AP_LANG="zh";});
    try {
      await previous.addScriptTag({ path: path.resolve(process.env.BAY_PREVIOUS_AUDIO) });
      const old = await record(previous, 'engine');
      metrics.previousEngineDbFS = db(cruise(old));
      metrics.defaultAbovePreviousDb = db(cruise(normal) / cruise(old));
      metrics.cruiseMixAbovePreviousDb = db(rms(normal, 1.3, 1.95) / rms(old, 1.3, 1.95));
      assert(metrics.defaultAbovePreviousDb > 5 && metrics.defaultAbovePreviousDb < 7, 'Default engine should gain about 6 dB');
      if (process.env.BAY_QA_DIR) saveWav('engine-previous.wav', old);
    } finally { await previous.close(); }
  }
  if (process.env.BAY_QA_DIR) {
    saveWav('engine-default.wav', normal);
    saveWav('engine-maximum.wav', loud);
    fs.writeFileSync(path.join(process.env.BAY_QA_DIR, 'engine-volume.json'), JSON.stringify(metrics, null, 2) + '\n');
  }
  return metrics;
}

function saveWav(name, pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(pcm.byteLength + 36, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 4, 28);
  header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.byteLength, 40);
  fs.writeFileSync(path.join(process.env.BAY_QA_DIR, name), Buffer.concat([
    header, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  ]));
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
  try {
    const page = await browser.newPage(); await page.addInitScript(()=>{window.__AP_LANG="zh";});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addScriptTag({ path: script });
    if (process.env.BAY_QA_DIR) fs.mkdirSync(process.env.BAY_QA_DIR, { recursive: true });
    const reference = await record(page, 'music');
    const driving = await record(page, 'drive');
    assert(driving.subarray(0, rate * 8 * 2).every((sample, i) => sample === reference[i]),
      'Muted engine and cue must leave the music unchanged');

    // The downbeat, bass roots, and rhythmic envelope are measured after the output compressor.
    const roots = [], contrasts = [];
    for (let i = 0; i < 16; i++) {
      assert(rms(reference, i * bar, (i + 1) * bar) > .025, 'Empty bar ' + (i + 1));
      roots.push(strongest(reference, i * bar + .13, .14, 50, 120));
      const levels = Array.from({ length: 32 }, (_, j) =>
        rms(reference, i * bar + j * bar / 32, i * bar + (j + 1) * bar / 32));
      contrasts.push(Math.max(...levels) / Math.min(...levels));
    }
    assert(new Set(roots.map(hz => Math.round(hz / 3))).size >= 4, 'Bass must change between bars');
    assert(Math.min(...contrasts) > 2, 'Music must have a measurable pulse in every bar');
    assert(rms(reference, 16 * bar, 16 * bar + .4) > .03, 'Loop failed to continue');

    const straight = strongest(driving, 9.17, .32, 55, 135);
    const accelerating = strongest(driving, 10.18, .34, 55, 135);
    const coasting = strongest(driving, 10.82, .32, 55, 135);
    assert(accelerating - straight > 12 && accelerating - coasting > 4, 'Engine pitch must track acceleration and throttle');
    const high = (t, ch) => rms(driving, t, t + .31, ch, true);
    const road = high(10.82, 0), right = [high(11.51, 0), high(11.51, 1)];
    const left = [high(12.15, 0), high(12.15, 1)];
    assert(right[1] > 1.5 * road && left[0] > 1.5 * road, 'Tire noise must be distinct from straight-line road noise');
    assert(right[1] > right[0] * 1.1 && left[0] > left[1] * 1.1, 'Tire noise must follow steering direction');
    const quiet = [[8.66, 8.79], [12.78, 13.02], [13.50, 13.89], [14.68, 14.99], [15.45, 15.95]];
    for (const [a, b] of quiet) {
      for (const ch of [0, 1]) assert(rms(driving, a, b, ch) < .00004, 'Residual sound at ' + a);
    }
    assert(rms(driving, 14.13, 14.48) > .03, 'Restart after pause must restore music');
    assert(rms(driving, 15.015, 15.09) > .008, 'Finish cue must play with effects enabled');

    const finish = await record(page, 'finish', 75);
    const sheet = rms(finish, 4.2, 5.8), garage = rms(finish, 11.6, 13.9);
    assert(sheet > .02, 'Music must carry on behind the results: ' + sheet);
    const parked = await record(page, 'finish', 0);
    const motor = (from, to) => differenceRms(finish, parked, from, to);
    assert(motor(1, 1.9) > .008 && motor(4.2, 5.8) < .0004, 'The engine must die away after the flag: ' + motor(4.2, 5.8));
    assert(rms(finish, 6.1, 7.9) > sheet, 'A rerun must bring the engine back');
    assert(rms(finish, 10.2, 10.6) < rms(finish, 9, 9.9) && garage < .00004, 'Music must fade out on the way to the garage: ' + garage);

    const engineVolume = await checkEngineVolume(browser, page);
    await page.evaluate(async () => {
      window.AudioContext = window.webkitAudioContext = undefined;
      const sound = new BayRaceAudio();
      sound.start();
      if (await sound.unlock() !== false) throw Error('Missing context must report unavailable');
      sound.setMix({ music: true, effects: true });
      sound.update({ running: true, speed: 30, steer: .7, throttle: .6 });
      sound.tone(660); sound.stop(); sound.start(); sound.stop();
    });
    assert.deepEqual(errors, []);
    if (process.env.BAY_QA_DIR) {
      saveWav('music-loop.wav', reference);
      saveWav('driving-mix.wav', driving);
      saveWav('finish.wav', finish);
    }
    console.log(JSON.stringify({ bassHzByBar: roots, minimumPulseContrast: Math.min(...contrasts),
      motorHz: { straight, accelerating, coasting }, engineVolume, road, right, left,
      silentWindows: quiet.length, restart: true, finish: { music: sheet, engineBefore: motor(1, 1.9), engineAfter: motor(4.2, 5.8), garage }, noContext: 'ok' }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
