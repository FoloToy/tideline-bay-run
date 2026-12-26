(function (root) {
  "use strict";

  const E = root.MagicElements;
  const { HP, CHAIN } = root.MagicCombat;
  const $ = id => document.getElementById(id);
  const audio = root.MagicAudio;
  const commentary = root.MagicDuelAudio;

  root.createCombatView = function ({ duel, world, T, spellOf, setHud, popDamage, refresh, finish, cancel, hint, pads }) {
    const g = duel.combat;
    const sides = [0, 1].map(i => {
      const key = "p" + (i + 1);
      const chain = $("chain-" + (i + 1));
      return { chain, digits: chain.querySelector("strong"), timer: chain.querySelector("i"),
        hp: $(key + "-hp-text"), bar: $(key + "-hp-bar"), label: $(key + "-status"),
        name: $(key + "-name").textContent, miss: "", attempts: 0, accepted: 0 };
    });
    let stamp = performance.now(), callUntil = 0, stopUntil = 0, koAt = null;
    const call = $("combat-call");
    const rail = [...document.querySelectorAll(".rail-item")];
    let nextBonus = null;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    function flash(el, effect) {
      if (reduced) return;
      el.classList.remove(effect);
      void el.offsetWidth;
      el.classList.add(effect);
    }

    function announce(text, side, ms = 630) {
      call.textContent = text;
      call.dataset.side = String(side);
      call.hidden = false;
      callUntil = g.time + ms;
      flash(call, "burst");
    }

    function report(e) {
      const i = e.side, spell = E.byId[e.move]?.spell;
      if (e.kind === "ko") {
        koAt = stamp;
        world.finishMatch(g.match.winner);
        cancel();
        announce(g.match.winner < 0 ? T("平局", "DRAW") : "K.O.", g.match.winner, 900);
        duel.gestures = sides.map(({ attempts, accepted }) => ({ attempts, accepted }));
        $("round-result").textContent = sides.map((s, i) => {
          const f = g.fighters[i];
          return s.name + " · " + T("最高 " + f.best + " 连击", "Best chain " + f.best)
            + (s.attempts ? T(" · 识别出招 " + s.accepted + "/" + s.attempts, " · Gestures cast " + s.accepted + "/" + s.attempts) : "");
        }).join("  /  ");
        return;
      }
      if (e.kind === "warn") {
        audio.playChime(370, .16, "triangle", .055);
      } else if (e.kind === "cast") {
        sides[i].miss = "";
        commentary.cast(i,spell);
        audio.playSweep([450,810,320,1050,640][E.elements.indexOf(E.byId[e.move])], 195, .19, "triangle", .1);
      } else if (e.kind === "cancel" || e.kind === "block") {
        const block = e.kind === "block";
        if (block) commentary.block(i, e.move === "earth");
        else commentary.accent("cancel");
        world.fireEvent({ kind: block ? "block" : "break", x: block ? i ? 2.42 : -2.42 : 0, spell });
        audio.playChime(block ? 740 : 554, .24, "triangle", .14);
        const text = block ? T("格挡", "Guard") : T("同招抵消", "Clash");
        announce(block ? sides[i].name+" · "+text : text, block ? i : -1);
        $("round-result").textContent = (block ? sides[i].name + " · " : "") + spellOf(e.move) + " · " + text;
      } else if (e.kind === "hit") {
        const heavy = e.damage >= 3;
        if (e.pierce) commentary.accent("pierce");
        else if (e.reversal || (e.counter && e.move !== "wood")) commentary.accent("break");
        else if (e.combo === 3 || e.combo === 6) commentary.accent(e.combo === 3 ? "chain" : "rush");
        world.fireEvent({ kind: "hit", side: 1-i, spell, quick: true, heavy });
        stopUntil = stamp + (reduced ? 0 : heavy ? 74 : 42);
        popDamage(1-i, e.damage);
        flash(sides[1-i].bar.closest(".fighter"), "hit");
        flash(sides[i].chain, "burst");
        audio.playSweep(heavy ? 165 : 235, 46, heavy ? .27 : .16, "sawtooth", heavy ? .13 : .09);
        audio.playChime(390 * Math.pow(2, Math.min(e.combo,8)/12), .2, "triangle", .095);
        const label = e.reversal ? T("断连反击", "Reversal")
          : e.counter ? e.move === "wood" ? T("反弹", "Reflect") : T("克制", "Counter")
          : e.finisher ? T("重击", "Smash") : e.fed ? T("相生", "Link") : "";
        if (label) announce(label, i);
        $("round-result").textContent = [sides[i].name, spellOf(e.move), label, "−" + e.damage].filter(Boolean).join(" · ");
      }
    }

    function status(i) {
      const f = g.fighters[i], s = sides[i];
      if (koAt !== null) return T("最高 ", "Best ") + f.best + T(" 连击", " hits");
      if (s.miss) return s.miss;
      if (i === 1 && g.preview) return T("准备 · ", "Preparing · ") + spellOf(g.preview);
      if (f.queue.length) return T("已接 · ", "Queued · ") + spellOf(f.queue.at(-1));
      if (f.guardUntil) return T("星盾术 · 防御中", "Starshield · Guarding");
      if (f.last) return spellOf(f.last) + (f.combo ? "  × " + f.combo : "");
      return T("待出招", "Ready");
    }

    function drawPanel() {
      for (const [i,s] of sides.entries()) {
        const f = g.fighters[i];
        s.hp.textContent = g.match.hp[i] + " / " + HP;
        s.bar.style.width = (100 * g.match.hp[i] / HP) + "%";
        s.label.textContent = status(i);
        s.chain.hidden = !f.combo;
        s.digits.textContent = f.combo;
        s.chain.classList.toggle("strong", f.combo >= 3);
        world.setCharge(i, i === 1 && !!g.preview);
      }
      refresh();
    }

    function tick(now = performance.now()) {
      if (duel.finished || duel.pausedAt != null) return;
      if (koAt !== null) {
        if (now - koAt >= 820) { $("combat-overlay").hidden = true; finish(); }
        return;
      }
      g.advance(Math.max(0, now - stamp));
      stamp = now;
      if (g.events.length) {
        for (const e of g.events.splice(0)) report(e);
        drawPanel();
      }
      if (reduced) world.shake = 0;
      const own = g.fighters[0];
      const bonus = !duel.dual && own.last && g.time-own.castAt <= CHAIN ? E.next(own.last) : null;
      if (bonus !== nextBonus) {
        nextBonus = bonus;
        for (const b of rail) b.classList.toggle("chained", E.bySpell[b.dataset.spell].id === bonus && bonus !== E.SHIELD);
      }
      for (const [i, s] of sides.entries()) {
        if (!s.chain.hidden) s.timer.style.transform = "scaleX(" + Math.max(0,(g.fighters[i].until-g.time)/CHAIN) + ")";
      }
      if (!call.hidden && g.time >= callUntil) call.hidden = true;
      if (now >= stopUntil || koAt !== null) world.renderCombat(g, reduced);
    }

    $("combat-overlay").hidden = false;
    call.hidden = true;
    $("duel-round").textContent = T("连击对决", "Live combos");
    $("duel-hint").textContent = T("2.2 秒内再命中就能续连。换招更强，试试 Z → 下压 → 右扫。", "Hit again within 2.2 s. Try Z → down → right for bonus damage.");
    setHud(hint);
    drawPanel();

    return {
      tick,
      cast(side, move) {
        tick();
        if (!g.cast(side, move)) {
          if (koAt === null) sides[side].label.textContent = T("已接两招，稍等", "Two spells queued");
          return false;
        }
        tick();
        if (koAt === null) setHud(hint);
        return true;
      },
      gesture(side, result) {
        const s = sides[side];
        s.attempts++;
        if (result?.matched) {
          s.accepted++;
          s.miss = "";
        } else {
          const near = result?.candidate && root.MagicCatalog.byId(result.candidate);
          s.miss = near ? T("未出招 · 像", "Miss · near ") + spellOf(near.element) : T("幅度太小", "Too small");
          s.label.textContent = s.miss;
          audio.playMiss();
          setHud(s.name + " · " + s.miss + (near && pads ? T("，杖尖朝屏幕倾一点再画", ". Lean the tip toward the screen and cast again.") : T("，可以直接接下一笔", ". Cast again now.")));
        }
      },
      resume() {
        const now = performance.now();
        if (koAt !== null) koAt += now - stamp;
        stamp = now;
        setHud(hint);
        drawPanel();
      },
      frozen: () => duel.pausedAt != null || performance.now() < stopUntil
    };
  };
})(window);
