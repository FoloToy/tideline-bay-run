// Tideline Badminton: lobby, pairing, then a match against the computer. The pad is the one the court tests use, and
// the swing comes a moment after the cue, as a player's would.
const {mockBluetooth} = require('../../../court-tests/browser-duel.cjs');
const {waitFor} = require('../stage.cjs');
// Degrees per second and side, where 127 means straight ahead.
const SWINGS = [[520, 127], [760, 20], [420, 127], [980, 110], [640, 235], [300, 127]];

module.exports = {
  entry: 'badminton/index.html',
  options: {home: 2, until: 30, after: 0, level: 'shore', before: {run: mockBluetooth}},
  async play(lab) {
    const {page, options: o} = lab;
    let since = 0, swings = 0;
    lab.mark('home'); await lab.run(o.home);
    await lab.click(`[data-level=${o.level}]`); await lab.click('#play');
    lab.mark('pairing');
    for (const action of ['connect', 'play']) {
      const button = `#sheet-content [data-lcd=${action}]`;
      await waitFor(lab, s => !!document.querySelector(s), button); await lab.run(.5); await lab.click(button);
    }
    lab.mark('play');
    await lab.run(o.until, async step => {
      if (step % 5) return false;
      const see = await page.evaluate(() => { const text = id => document.getElementById(id).textContent; return {over: document.getElementById('sheet').open, cue: text('cue'), score: text('you') + ':' + text('cpu')}; });
      if (see.over) return true;
      since = /你发球|现在挥拍|your serve|swing now/i.test(see.cue) ? since + 1 : 0;
      if (since === 2) { lab.note(see); await page.evaluate(([speed, side]) => rig.devices.A001.swing(speed, side), SWINGS[swings++ % SWINGS.length]); }
      if (since > 14) since = 0;
      return false;
    });
    lab.mark('finish'); await lab.run(o.after);
  }
};
