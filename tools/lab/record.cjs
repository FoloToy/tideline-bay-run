// node tools/lab/record.cjs <dist> <scene> <out> ['{"size":"film","fps":10,"until":30}']
// Plays the real page 1/60 s at a time, however long each picture takes to draw. Two runs give the same pictures.
const {launch, open, scene, option} = require('./stage.cjs');
const fs = require('node:fs'), path = require('node:path'), {spawn} = require('node:child_process');

(async () => {
  const [dist, name, out, arg] = process.argv.slice(2);
  if (!out) throw Error('usage: record.cjs <dist> <scene> <out> [options]');
  const play = scene(name), o = {size: 'film', fps: 10, jpeg: 90, warm: 6, ...play.options, ...option(arg)};
  fs.mkdirSync(out, {recursive: true});
  const browser = await launch();
  try {
    const {page, problems} = await open(browser, dist, play.entry, {...o, byHand: true});
    await page.waitForTimeout(o.warm * 1000);
    await play.hook?.(page);
    await page.evaluate(() => labClock.start());
    const film = o.video && spawn(process.env.FFMPEG || 'ffmpeg', ['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r',String(o.fps),'-i','-','-c:v','libx264','-preset','slow','-crf',String(o.crf || 17),'-pix_fmt','yuv420p','-movflags','+faststart',o.video], {stdio: ['pipe','inherit','inherit']});
    const every = Math.round(60 / o.fps), marks = {}, notes = [];
    let step = 0, shots = 0;
    const lab = {
      page, options: o,
      mark(label) { marks[label] = shots; },
      note(text) { notes.push(shots + ' ' + (typeof text === 'string' ? text : JSON.stringify(text))); },
      click: selector => page.evaluate(s => { const e = document.querySelector(s); if (!e) throw Error('No ' + s); e.click(); }, selector),
      // each(step) runs before every frame. Returning true ends the stretch early.
      async run(seconds, each) {
        for (let left = Math.round(seconds * 60); left > 0; left--) {
          if (each && await each(step) === true) return true;
          await page.evaluate(() => labClock.tick(1000 / 60)); step++;
          if (step % every) continue;
          const file = path.join(out, 'f' + String(shots).padStart(5, '0') + '.jpg');
          const shot = await page.screenshot({type: 'jpeg', quality: o.jpeg, ...(film ? {} : {path: file})});
          if (film && !film.stdin.write(shot)) await new Promise(done => film.stdin.once('drain', done));
          shots++;
        }
      }
    };
    await play.play(lab);
    if (film) { film.stdin.end(); await new Promise(done => film.on('close', done)); }
    fs.writeFileSync(path.join(out, 'log.txt'), JSON.stringify(marks) + '\n' + notes.join('\n') + '\n');
    console.log(shots + ' pictures', JSON.stringify(marks));
    if (problems.length) { console.log('Page errors:\n' + [...new Set(problems)].join('\n')); process.exitCode = 1; }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
