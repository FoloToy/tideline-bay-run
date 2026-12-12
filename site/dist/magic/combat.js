(function (root) {
  "use strict";

  // Same-screen clock, in milliseconds. Online rooms always use the server's
  // round model. Neither the animation frame rate nor hit stop gates a cast.
  const E = root.MagicElements;
  const HP = 30, FLIGHT = 280, RECOVERY = 360, CHAIN = 2200, GUARD = 1350;
  const rivals = {
    dummy:     { interval: 3300, warn: 1500 },
    sebastian:{ interval: 2100, warn: 1050 },
    graves:    { interval: 1520, warn: 760 }
  };

  function fighter() {
    return { queue: [], next: 0, shot: null, guardUntil: 0, last: null, castAt: -Infinity,
      combo: 0, best: 0, hits: 0, until: 0, lastHit: null, hurtAt: -Infinity, power: 0 };
  }

  class Combat {
    constructor(houses, rival = null, random = Math.random) {
      this.match = { ...E.initial(houses), hp: [HP, HP] };
      this.time = 0;
      this.events = [];
      this.fighters = [fighter(), fighter()];
      this.rival = rival;
      this.random = random;
      this.aiAt = Infinity;
      this.preview = null;
      this.aiTurns = 0;
    }

    emit(kind, data) {
      this.events.push({ kind, at: this.time, ...data });
    }

    cast(side, move) {
      const f = this.fighters[side];
      if (!f || !E.byId[move] || this.match.status !== "playing" || f.queue.length >= 2) return false;
      if (f.next > this.time) {
        f.queue.push(move);
        this.emit("queue", { side, move });
      } else this.launch(side, move);
      return true;
    }

    launch(side, move) {
      const f = this.fighters[side];
      const fed = f.last && this.time - f.castAt <= CHAIN && E.next(f.last) === move;
      f.castAt = this.time;
      f.last = move;
      f.next = this.time + RECOVERY;
      f.guardUntil = move === E.SHIELD ? this.time + GUARD : 0;
      f.shot = f.guardUntil ? null : { move, fed, due: this.time + FLIGHT };
      this.emit("cast", { side, move });
      if (this.rival && this.aiAt === Infinity) this.aiAt = this.time + 950;
    }

    // Commit to a public tell before the player responds. Never read a held
    // gesture or a queued input to choose the rival's counter.
    stepAI() {
      const { interval, warn } = rivals[this.rival];
      if (this.preview) {
        this.launch(1, this.preview);
        this.preview = null;
        this.aiAt = this.time + interval - warn;
        return;
      }
      const [player, bot] = this.fighters;
      const randomMove = () => E.elements[Math.floor(this.random() * E.elements.length)].id;
      this.preview = this.rival === "dummy" ? E.elements[this.aiTurns % 5].id
        : this.rival === "graves" && this.random() < .68 ? E.next(player.last, 3)
        : bot.last && this.random() < .78 ? E.next(bot.last) : randomMove();
      this.aiTurns++;
      this.aiAt = this.time + warn;
      this.emit("warn", { side: 1, move: this.preview });
    }

    breakChain(f) {
      f.combo = f.until = 0;
      f.lastHit = null;
    }

    hit(side, move, counter, fed, { trade = false, pierce = false } = {}) {
      const f = this.fighters[side], target = this.fighters[1-side];
      // A clean reply to a sustained combo breaks it. No stun ever locks the wand.
      const reversal = !trade && target.combo >= 3 && this.time - f.hurtAt <= 1250;
      if (counter || reversal) this.breakChain(target);
      const repeat = move === f.lastHit;
      const finisher = !repeat && (f.combo + 1) % 3 === 0;
      const damage = (counter || reversal ? 3 : repeat ? 1 : 2) + (fed ? 1 : 0) + (finisher ? 1 : 0);
      f.hits++;
      f.combo++;
      f.best = Math.max(f.best, f.combo);
      f.lastHit = move;
      f.until = this.time + CHAIN;
      target.hurtAt = this.time;
      target.power = damage;
      this.match.hp[1-side] = Math.max(0, this.match.hp[1-side] - damage);
      this.emit("hit", { side, move, damage, combo: f.combo, counter, reversal, finisher, fed, pierce });
    }

    resolve() {
      const [a,b] = this.fighters;
      const x = a.shot, y = b.shot;
      a.shot = b.shot = null;
      if (x && y) {
        if (x.move === y.move) {
          this.fighters.forEach(f => this.breakChain(f));
          this.emit("cancel", { move: x.move });
        } else {
          const relation = E.relation(x.move, y.move);
          if (relation !== "countered") this.hit(0, x.move, relation === "counter", x.fed, {trade:relation === "trade"});
          if (relation !== "counter") this.hit(1, y.move, relation === "countered", y.fed, {trade:relation === "trade"});
        }
      } else {
        const side = x ? 0 : 1, shot = x || y, other = this.fighters[1-side];
        if (other.guardUntil > this.time) {
          other.guardUntil = 0;
          const relation = E.relation(shot.move, E.SHIELD);
          if (relation === "pierce") this.hit(side, shot.move, true, shot.fed, {pierce:true});
          else {
            this.breakChain(this.fighters[side]);
            this.emit("block", { side: 1-side, move: shot.move });
            if (relation === "reflected") this.hit(1-side, E.SHIELD, true, false);
          }
        } else this.hit(side, shot.move, false, shot.fed);
      }
      const hp = this.match.hp;
      if (hp.includes(0)) {
        this.match.status = "finished";
        this.match.winner = hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1;
        this.fighters.forEach(f => { f.queue.length = 0; f.guardUntil = 0; });
        this.preview = null;
        this.emit("ko");
      }
    }

    // Resolve due events chronologically even when several arrive in one frame.
    advance(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return;
      const end = this.time + ms;
      while (this.time < end && this.match.status === "playing") {
        let at = Math.min(end, this.aiAt);
        for (const f of this.fighters) {
          if (f.shot) at = Math.min(at, f.shot.due);
          if (f.queue.length) at = Math.min(at, f.next);
        }
        this.time = at;
        for (const [side,f] of this.fighters.entries()) {
          if (f.guardUntil && at >= f.guardUntil) {
            f.guardUntil = 0;
            this.emit("expire", { side });
          }
          if (f.combo && at > f.until) {
            this.breakChain(f);
            this.emit("expire", { side });
          }
        }
        if (this.fighters.some(f => f.shot?.due === at)) this.resolve();
        if (this.match.status !== "playing") return;
        if (at === this.aiAt) this.stepAI();
        for (const [side,f] of this.fighters.entries()) {
          if (f.queue.length && at >= f.next) this.launch(side, f.queue.shift());
        }
      }
    }
  }

  root.MagicCombat = Object.freeze({ Combat, HP, FLIGHT, RECOVERY, CHAIN, GUARD });
})(typeof window !== "undefined" ? window : globalThis);
