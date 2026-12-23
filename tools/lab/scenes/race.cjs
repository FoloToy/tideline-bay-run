// Bay Run: garage, starting grid, then a race driven from the keyboard by somebody with ordinary reactions.
module.exports = {
  entry: 'index.html',
  options: {home: 3, grid: 3, until: 20, after: 0, car: ''},
  hook: page => page.evaluate(() => {
    const step = BayRace.Race.prototype.step;
    BayRace.Race.prototype.step = function (...a) { window.labRace = this; return step.apply(this, a); };
  }),
  async play(lab) {
    const {page, options: o} = lab, held = new Set();
    const key = async (k, on) => { if (on === held.has(k)) return; on ? held.add(k) : held.delete(k); await page.keyboard[on ? 'down' : 'up'](k); };
    const look = () => page.evaluate(() => {
      const r = window.labRace, me = r?.player; if (!r) return null;
      const lap = r.track.length, gap = v => { let d = (v.d - me.d) % lap; if (d > lap / 2) d -= lap; if (d < -lap / 2) d += lap; return d; };
      let want = Math.max(-3.6, Math.min(3.6, -r.curvature(me.d + 16) * 70)), near = null;
      for (const v of r.cars.slice(1)) { const d = gap(v); if (d > -1 && d < 17 && Math.abs(v.lane - me.lane) < 2.3 && (!near || d < near.d)) near = {d, lane: v.lane}; }
      if (near) want = near.lane + (near.lane > 0 ? -2.8 : 2.8);
      return {phase: r.phase, time: +r.time.toFixed(2), d: Math.round(me.d), kmh: Math.round(me.speed * 3.6), impact: +me.impact.toFixed(2), item: me.item, off: want - me.lane - me.lateralSpeed * .16};
    });
    lab.mark('home');
    if (o.car) await lab.click(`.car-card[data-id='${o.car}']`);
    await lab.run(o.home);
    await lab.click('#go'); lab.mark('grid'); await lab.run(1.2);
    await lab.click("[data-slot='1'] [data-action=keyboard]"); await lab.run(o.grid);
    await lab.click("[data-slot='1'] [data-action=ready]"); await lab.run(1.2);
    await lab.click('.grid-launch'); lab.mark('play');
    let turns = 0;
    await lab.run(o.until, async step => {
      if (step % 5) return false;
      const see = await look(); if (!see) return false;
      if (see.phase === 'finished') return true;
      lab.note(see);
      await key('ArrowUp', true);
      if (see.phase === 'countdown') return false;
      await key('ArrowRight', see.off > .55); await key('ArrowLeft', see.off < -.55);
      if (see.item && ++turns % 20 === 0) await page.keyboard.press(' ');
      return false;
    });
    for (const k of [...held]) await key(k, false);
    lab.mark('finish'); await lab.run(o.after);
  }
};
