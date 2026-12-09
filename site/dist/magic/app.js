(() => {
  "use strict";

  const { HOUSES, SPELLS, AI_RIVALS, byId, houseById, generateWand } = window.MagicCatalog;
  const { recognize, WandCalibration } = window.MagicGesture;
  const AudioFX = window.MagicAudio;

  const $ = id => document.getElementById(id);

  const worldCanvas = $("world-canvas");
  const trailCanvas = $("trail-canvas");
  const world = new window.MagicWorld3D(worldCanvas);
  const overlay = new window.WandOverlay2D(trailCanvas);

  window.addEventListener("resize", () => {
    world.resize();
    overlay.resize();
  });

  const state = {
    view: "ceremony", // ceremony | practice | duel | grimoire
    prevView: "practice",
    house: HOUSES[0],
    wand: null,
    mastered: new Set(),
    activeSpellId: "lumos",
    casting: false,
    stroke: [],
    calStep: 0,
    calibration: new WandCalibration(),
    duel: null,
    pvp: false
  };

  const CAL_STEPS = [
    { key: "center", label: "① 稳住中心", desc: "单手舒适斜握 AI PASSPORT 指向屏幕正中，保持稳定后按一下设备确认键（或点下方按钮）。" },
    { key: "up", label: "② 向上挑", desc: "保持握姿，将顶部（杖尖）向上仰起约 15°–25° 并稳住，再按确认。" },
    { key: "down", label: "③ 向下压", desc: "将顶部（杖尖）向下轻压约 15°–25° 并稳住，再按确认。" },
    { key: "left", label: "④ 向左摆", desc: "手腕向左轻摆到舒适角度并稳住，再按确认。" },
    { key: "right", label: "⑤ 向右摆", desc: "手腕向右轻摆到舒适角度并稳住，再按确认。" }
  ];

  let lastPadTrigger = false;
  let lastRecenterKey = false;
  let lastClashShakeAt = 0;

  const pad1 = new window.MagicWandPad(0, {
    onState(link) {
      const btn = $("pad-btn");
      btn.classList.toggle("connected", link.connected);
      $("pad-label").textContent = link.connected ? `${link.name || "魔杖"} · 已连接` : "连接 AI PASSPORT";
      $("bt-status").textContent = link.message;
      if (link.phase === "error" || link.phase === "idle") {
        if (link.message && link.message !== "未连接魔杖") setHud(link.message);
      }
      if (link.connected) {
        $("btn-connect-wand").textContent = "魔杖已连接 · 立即抽取专属魔杖 →";
      } else {
        $("btn-connect-wand").textContent = "连接 AI PASSPORT 唤醒魔杖";
      }
    },
    onBluetoothBlocked(info) {
      $("bt-guide-reason").textContent = info.message;
      $("bt-guide-modal").classList.remove("hidden");
    },
    onSample(s) {
      if (!s.valid && !(s.keys & 7)) return;

      const recenterKey = !!(s.keys & 1);
      if (recenterKey && !lastRecenterKey) {
        state.calibration.setCenter(s);
        setHud("魔杖已重新居中归零");
      }
      lastRecenterKey = recenterKey;

      const norm = state.calibration.project(s);
      const sx = Math.max(0.06, Math.min(0.94, 0.5 + norm.x * 0.44));
      const sy = Math.max(0.08, Math.min(0.92, 0.5 + norm.y * 0.44));
      const trigger = !!(s.keys & 6);

      if (state.view === "ceremony" && !$("step-calibrate").classList.contains("hidden")) {
        world.syncPassportOrientation(s.roll, s.pitch);
        overlay.pointer = { x: sx, y: sy, active: trigger, color: state.house.color };
        if (trigger && !lastPadTrigger) {
          handleCalibrationConfirm(s);
        }
        lastPadTrigger = trigger;
        return;
      }

      if (state.duel?.clash && s.shakeEnergy > 6) {
        const now = performance.now();
        if (now - lastClashShakeAt > 75) {
          lastClashShakeAt = now;
          pushClash(1, Math.min(0.06, s.shakeEnergy * 0.0028));
        }
      }

      updatePointerInput(sx, sy, trigger);
      lastPadTrigger = trigger;
    }
  });

  AudioFX.onTTSReady = () => updateTTSToggle();
  function updateTTSToggle() {
    $("tts-toggle").textContent = AudioFX.ttsEnabled
      ? `语音念咒：开 (${AudioFX.magpieReady ? "Magpie" : "系统"})`
      : "语音念咒：关";
  }
  updateTTSToggle();

  $("tts-toggle").addEventListener("click", () => {
    AudioFX.unlock();
    AudioFX.ttsEnabled = !AudioFX.ttsEnabled;
    updateTTSToggle();
    if (AudioFX.ttsEnabled) {
      AudioFX.speak("Lumos!", { role: "spell", lang: "en-GB" });
    }
  });

  $("pad-btn").addEventListener("click", () => {
    AudioFX.unlock();
    if (pad1.connected) pad1.close();
    else pad1.pair();
  });

  // House Selector
  function renderHouses() {
    const grid = $("house-grid");
    grid.innerHTML = "";
    for (const h of HOUSES) {
      const btn = document.createElement("button");
      btn.className = "house-chip" + (state.house.id === h.id ? " selected" : "");
      btn.style.borderLeft = `3px solid ${h.color}`;
      btn.innerHTML = `<div class="htag">${h.short}</div><div class="hname">${h.name.split(" · ")[0]}</div><div class="hmotto">${h.motto}</div>`;
      btn.onclick = () => {
        AudioFX.unlock();
        state.house = h;
        overlay.pointer.color = h.color;
        if (world.wiz1) {
          world.wiz1.sash.material.color.setHex(h.hex);
        }
        renderHouses();
      };
      grid.appendChild(btn);
    }
  }
  renderHouses();

  function showCeremonyStep(stepId) {
    ["step-welcome", "step-draw", "step-wand-cert", "step-calibrate"].forEach(id => {
      $(id).classList.toggle("hidden", id !== stepId);
    });
    if (stepId === "step-welcome") world.setCameraMode("hall");
    else if (stepId === "step-draw") world.setCameraMode("draw");
    else if (stepId === "step-wand-cert") world.setCameraMode("wand_reveal");
    else if (stepId === "step-calibrate") world.setCameraMode("calibrate");
  }

  $("btn-connect-wand").addEventListener("click", () => {
    AudioFX.unlock();
    if (pad1.connected) openWandDraw();
    else pad1.pair();
  });

  $("btn-mouse-start").addEventListener("click", () => {
    AudioFX.unlock();
    openWandDraw();
  });

  $("bt-copy-url").addEventListener("click", async () => {
    const url = "http://127.0.0.1:8788/";
    try {
      await navigator.clipboard.writeText(url);
      $("bt-copy-url").textContent = "已复制 http://127.0.0.1:8788/（请粘贴到 Chrome / Edge）";
    } catch (_) {
      $("bt-copy-url").textContent = "请手动复制上方网址：http://127.0.0.1:8788/";
    }
  });

  $("bt-use-mouse").addEventListener("click", () => {
    AudioFX.unlock();
    $("bt-guide-modal").classList.add("hidden");
    if (state.view === "ceremony" && !$("step-welcome").classList.contains("hidden")) {
      openWandDraw();
    }
  });

  function openWandDraw() {
    world.wandCases.forEach(c => { c.open = 0; c.hovered = false; });
    if (world.revealedWand) world.revealedWand.visible = false;
    showCeremonyStep("step-draw");
    AudioFX.speak("三只魔杖盒正在大礼堂台面共鸣，凭直觉开启其中一盒。", {
      role: "narrator",
      lang: "zh-CN",
      rate: 1.0
    });
  }

  document.querySelectorAll(".box-pick").forEach(box => {
    const idx = Number(box.dataset.box);
    box.addEventListener("mouseenter", () => {
      if (world.wandCases[idx]) world.wandCases[idx].hovered = true;
    });
    box.addEventListener("mouseleave", () => {
      if (world.wandCases[idx]) world.wandCases[idx].hovered = false;
    });
    box.addEventListener("click", () => {
      AudioFX.unlock();
      world.wandCases.forEach((c, i) => { c.open = i === idx ? 1 : 0; c.hovered = false; });
      const seed = pad1.deviceId ? `${pad1.deviceId}-${idx}` : `${Date.now()}-${idx}`;
      const wand = generateWand(seed);
      state.wand = wand;

      const woodHex = Number(wand.wood.tone.replace("#", "0x"));
      const coreHex = Number(wand.core.aura.replace("#", "0x"));
      world.showRevealedWand(woodHex, coreHex);
      world.spawn3DBurst(new THREE.Vector3(0, 2.0, 0.3), coreHex, 42);
      world.ambientBoost = 0.65;
      AudioFX.playWandDraw();

      $("wand-title").textContent = `${wand.title}`;
      $("wand-wood-core").textContent = `${wand.wood.name} · ${wand.core.name}`;
      $("wand-length").textContent = `SPEC // ${wand.length}`;
      $("wand-persona").textContent = wand.summary;
      $("stat-power").style.width = `${wand.stats.power}%`;
      $("stat-power-v").textContent = wand.stats.power;
      $("stat-prec").style.width = `${wand.stats.precision}%`;
      $("stat-prec-v").textContent = wand.stats.precision;
      $("stat-aff").style.width = `${wand.stats.affinity}%`;
      $("stat-aff-v").textContent = wand.stats.affinity;

      if (pad1.connected) {
        pad1.displayLines([wand.wood.name.split(" ")[0], wand.core.name.split(" ")[0], "WAND BONDED!"]);
      }

      showCeremonyStep("step-wand-cert");
      AudioFX.speak(wand.summary, { role: "wand", lang: "zh-CN", rate: 1.02 });
    });
  });

  $("btn-redraw-wand").addEventListener("click", () => openWandDraw());

  $("btn-to-calibrate").addEventListener("click", () => {
    AudioFX.unlock();
    state.calStep = 0;
    renderCalibrationUI();
    showCeremonyStep("step-calibrate");
  });

  function renderCalibrationUI() {
    const step = CAL_STEPS[Math.min(state.calStep, CAL_STEPS.length - 1)];
    $("cal-heading").textContent = `单手执杖校准 (${state.calStep + 1}/5)：${step.label}`;
    $("cal-desc").textContent = step.desc;
    world.updatePassportLCD(step.label, pad1.connected ? "请摆好姿势按确认键" : "3D 持握示意");
    const pills = $("cal-steps-ui");
    pills.innerHTML = "";
    CAL_STEPS.forEach((s, i) => {
      const span = document.createElement("span");
      span.className = "cal-pill" + (i === state.calStep ? " active" : i < state.calStep ? " done" : "");
      span.textContent = s.label;
      pills.appendChild(span);
    });
    $("cal-live-feedback").textContent = pad1.connected
      ? "实体 AI PASSPORT 已同步：摆好角度后按确认键。"
      : "未连手柄时可移动鼠标预览 3D 握持倾斜，或点跳过直接进入。";
  }

  function handleCalibrationConfirm(sample) {
    const cur = CAL_STEPS[state.calStep];
    if (!cur) return;
    if (cur.key === "center") {
      state.calibration.setCenter(sample);
      AudioFX.playChime(587, 0.35);
      state.calStep++;
      renderCalibrationUI();
      return;
    }
    const res = state.calibration.recordDirection(cur.key, sample);
    if (!res.ok) {
      $("cal-live-feedback").textContent = res.reason;
      AudioFX.playMiss();
      return;
    }
    AudioFX.playChime(660 + state.calStep * 70, 0.35);
    state.calStep++;
    if (state.calStep >= CAL_STEPS.length) {
      state.calibration.finish();
      $("cal-live-feedback").textContent = "校准完成，正在步入 3D 魔咒实践广场…";
      setTimeout(() => switchView("practice"), 650);
    } else {
      renderCalibrationUI();
    }
  }

  $("btn-cal-action").addEventListener("click", () => {
    AudioFX.unlock();
    if (!pad1.connected) {
      switchView("practice");
      return;
    }
    handleCalibrationConfirm({ roll: pad1.roll, pitch: pad1.pitch });
  });

  $("btn-cal-skip").addEventListener("click", () => {
    AudioFX.unlock();
    switchView("practice");
  });

  // Navigation
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      AudioFX.unlock();
      switchView(btn.dataset.nav);
    });
  });

  function switchView(next) {
    if (next === "grimoire") {
      if (state.view !== "grimoire") state.prevView = state.view;
      renderGrimoire();
      $("grimoire-overlay").classList.remove("hidden");
      return;
    }
    $("grimoire-overlay").classList.add("hidden");
    state.view = next;
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.nav === next));

    const inCeremony = next === "ceremony";
    ["step-welcome", "step-draw", "step-wand-cert", "step-calibrate"].forEach(id => $(id).classList.add("hidden"));
    $("practice-drawer").classList.toggle("hidden", next !== "practice");
    $("spot-banner").classList.toggle("hidden", next !== "practice");

    const inDuel = next === "duel";
    $("duel-select-overlay").classList.toggle("hidden", !inDuel || !!state.duel);
    $("duel-hud").classList.toggle("hidden", !inDuel || !state.duel);

    if (inCeremony) {
      overlay.guideSpellId = null;
      if (!state.wand) showCeremonyStep("step-welcome");
      else showCeremonyStep("step-wand-cert");
    } else if (next === "practice") {
      world.setCameraMode("practice");
      overlay.guideOffset = 0.02;
      selectPracticeSpell(state.activeSpellId);
      setHud("按住鼠标左键或魔杖 OK 键描出咒语轨迹，松开即触发 3D 魔咒");
    } else if (next === "duel") {
      world.setCameraMode("duel");
      overlay.guideSpellId = null;
      renderRivals();
      if (!state.duel) setHud("选择一位对手进入 3D 决斗长廊");
    }
  }

  // Practice Mode
  function renderSpellList() {
    const list = $("spell-list");
    list.innerHTML = "";
    for (const s of SPELLS) {
      const btn = document.createElement("button");
      btn.className = "spell-item" + (state.activeSpellId === s.id ? " active" : "");
      const sealed = state.mastered.has(s.id) ? `<span class="seal-tag">SEALED</span>` : "";
      btn.innerHTML = `<div class="sname"><span>${s.name}</span>${sealed}</div><div class="smeta">${s.gestureName} · ${s.category}</div>`;
      btn.onclick = () => {
        AudioFX.unlock();
        selectPracticeSpell(s.id);
      };
      list.appendChild(btn);
    }
  }

  function selectPracticeSpell(id) {
    state.activeSpellId = id;
    const s = byId(id);
    overlay.guideSpellId = id;
    world.setPracticeProp(id);
    $("spot-title").textContent = `UNIVERSAL SPOT // ${s.universalSpot.title}`;
    $("spot-prop").textContent = s.universalSpot.prop;
    $("spot-hint").textContent = `手势：${s.gestureHint} · (${s.latin})`;
    $("spot-result").textContent = "";
    renderSpellList();
    if (pad1.connected) pad1.displayLines([s.name.slice(0, 6), s.latin, s.gestureName]);
  }

  $("toggle-guide").addEventListener("click", () => {
    overlay.showGuide = !overlay.showGuide;
    $("toggle-guide").textContent = overlay.showGuide ? "星轨引导：开" : "星轨引导：关";
  });

  $("btn-go-duel").addEventListener("click", () => switchView("duel"));

  // Grimoire
  function renderGrimoire() {
    const grid = $("grimoire-grid");
    grid.innerHTML = "";
    for (const s of SPELLS) {
      const card = document.createElement("div");
      card.className = "grim-entry";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <b style="font-size:14px;color:var(--gold-bright);">${s.name} · <i>${s.latin}</i></b>
          <span style="font-family:var(--font-mono);font-size:11px;">${s.gestureName}</span>
        </div>
        <div style="color:#cbd5e1;margin-bottom:4px;">手势：${s.gestureHint}</div>
        <div style="color:var(--ice);">实战：${s.duelDesc}</div>
      `;
      grid.appendChild(card);
    }
  }
  $("btn-close-grimoire").addEventListener("click", () => switchView(state.prevView || "practice"));

  // Duel Mode
  function renderRivals() {
    const wrap = $("rival-list");
    wrap.innerHTML = "";
    for (const r of AI_RIVALS) {
      const h = houseById(r.houseId);
      const btn = document.createElement("button");
      btn.className = "box-pick";
      btn.style.borderLeft = `3px solid ${h.color}`;
      btn.innerHTML = `
        <div class="kicker">${h.short} · HP ${r.hp}</div>
        <div style="font-size:15px;font-weight:700;">${r.name}</div>
        <div class="sub" style="font-size:12px;margin-top:3px;">${r.title}</div>
      `;
      btn.onclick = () => {
        AudioFX.unlock();
        startDuel(r, false);
      };
      wrap.appendChild(btn);
    }
  }

  $("btn-pvp-local").addEventListener("click", () => {
    AudioFX.unlock();
    startDuel({ id: "p2", name: "2号巫师 (键盘 1-8)", houseId: "serpens", hp: 110 }, true);
  });

  $("btn-duel-exit").addEventListener("click", () => {
    state.duel = null;
    $("duel-hud").classList.add("hidden");
    $("duel-select-overlay").classList.remove("hidden");
    $("clash-banner").classList.add("hidden");
    world.syncDuel({
      now: performance.now(),
      p1: { shieldUntil: 0, polymorphUntil: 0, disarmedUntil: 0 },
      p2: { shieldUntil: 0, polymorphUntil: 0, disarmedUntil: 0 },
      projectiles: [],
      clash: null
    });
  });

  function startDuel(rival, pvp) {
    state.pvp = pvp;
    const now = performance.now();
    const rivalHouse = houseById(rival.houseId);
    world.wiz1.sash.material.color.setHex(state.house.hex);
    world.wiz2.sash.material.color.setHex(rivalHouse.hex);

    const d = {
      now,
      pvp,
      rival,
      finished: false,
      p1: {
        name: "你",
        house: state.house,
        hp: 110,
        maxHp: 110,
        mana: 50,
        maxMana: 100,
        shieldUntil: 0,
        shieldStart: 0,
        disarmedUntil: 0,
        polymorphUntil: 0,
        blindUntil: 0
      },
      p2: {
        name: rival.name,
        house: rivalHouse,
        hp: rival.hp,
        maxHp: rival.hp,
        mana: 50,
        maxMana: 100,
        shieldUntil: 0,
        shieldStart: 0,
        disarmedUntil: 0,
        polymorphUntil: 0,
        blindUntil: 0
      },
      projectiles: [],
      clash: null,
      nextAiAt: now + 1450
    };
    state.duel = d;
    $("duel-select-overlay").classList.add("hidden");
    $("duel-hud").classList.remove("hidden");
    $("clash-banner").classList.add("hidden");
    $("p1-name").textContent = `${state.house.crest} 你`;
    $("p2-name").textContent = `${d.p2.house.crest} ${d.p2.name}`;

    const bar = $("duel-bottom");
    bar.innerHTML = "";
    SPELLS.forEach(s => {
      const btn = document.createElement("button");
      btn.className = "quick-spell";
      btn.textContent = `${s.gestureName.split(" ")[0]} ${s.name} (${s.manaCost})`;
      btn.title = s.duelDesc;
      btn.onclick = () => {
        AudioFX.unlock();
        castDuelSpell(1, s.id, "good");
      };
      bar.appendChild(btn);
    });

    updateDuelHUD();
    setHud("决斗开始！按住魔杖 OK 键或鼠标画咒语反击");
    AudioFX.speak("Duel begin! Wands at the ready!", { role: "narrator", lang: "en-GB", rate: 1.05 });
    if (pad1.connected) pad1.displayLines(["DUEL START!", `VS ${rival.name.slice(0, 8)}`, "HP 110"]);
  }

  function castDuelSpell(side, spellId, tier = "good") {
    const d = state.duel;
    if (!d || d.finished || d.clash) return;
    const now = performance.now();
    const caster = side === 1 ? d.p1 : d.p2;
    const spell = byId(spellId);
    if (!spell) return;

    if (caster.disarmedUntil > now) {
      if (side === 1) setHud("你已被缴械，魔杖暂时失灵！");
      return;
    }
    if (caster.polymorphUntil > now) {
      if (side === 1) setHud("你的魔杖被变形为金鸭，暂时无法施法！");
      return;
    }
    if (caster.mana < spell.manaCost) {
      if (side === 1) setHud(`魔力不足（需 ${spell.manaCost}），划出 ↑ 荧光闪烁 回魔`);
      return;
    }

    caster.mana = Math.min(caster.maxMana, caster.mana - spell.manaCost + spell.manaGain);
    AudioFX.playSpell(spell.id, tier);
    if (side === 1) AudioFX.speak(spell.tts, { role: "spell", lang: "en-GB", rate: 1.06 });

    const wizPos = new THREE.Vector3(side === 1 ? -3.8 : 3.8, 1.5, 0);
    world.spawn3DBurst(wizPos, Number(spell.color.replace("#", "0x")), 18);

    if (spell.id === "protego") {
      caster.shieldStart = now;
      caster.shieldUntil = now + 1450;
      setHud(`${caster.name} 展开了「盔甲护身」`);
      return;
    }

    if (spell.id === "lumos") {
      caster.blindUntil = 0;
      world.ambientBoost = 0.85;
      if (side === 1) setHud("荧光闪烁照亮礼堂，魔力 +22");
    }

    if (spell.id === "patronum") {
      caster.hp = Math.min(caster.maxHp, caster.hp + 22);
    }

    const mult = tier === "perfect" ? 1.25 : tier === "great" ? 1.1 : 1.0;
    d.projectiles.push({
      owner: side,
      spell,
      house: caster.house,
      progress: side === 1 ? 0.04 : 0.96,
      dir: side === 1 ? 1 : -1,
      damage: Math.round(spell.damage * mult)
    });
    updateDuelHUD();
  }

  function pushClash(side, amount) {
    const clash = state.duel?.clash;
    if (!clash) return;
    clash.pos = Math.max(0.08, Math.min(0.92, clash.pos + (side === 1 ? amount : -amount)));
  }

  function stepDuel(dt) {
    const d = state.duel;
    if (!d || d.finished) return;
    const now = performance.now();
    d.now = now;

    d.p1.mana = Math.min(d.p1.maxMana, d.p1.mana + dt * 5.5);
    d.p2.mana = Math.min(d.p2.maxMana, d.p2.mana + dt * 5.5);

    if (!d.pvp && !d.clash && now >= d.nextAiAt) {
      const incoming = d.projectiles.some(p => p.owner === 1 && p.progress > 0.45);
      let pick = null;
      if (incoming && Math.random() < d.rival.shieldChance && d.p2.mana >= 10) {
        pick = "protego";
      } else {
        const usable = d.rival.spells.filter(id => byId(id).manaCost <= d.p2.mana);
        pick = usable[Math.floor(Math.random() * usable.length)] || "stupefy";
      }
      castDuelSpell(2, pick, "good");
      d.nextAiAt = now + d.rival.thinkMin + Math.random() * (d.rival.thinkMax - d.rival.thinkMin);
    }

    if (d.clash) {
      if (!d.pvp) pushClash(2, dt * 0.21);
      if (now >= d.clash.endAt || d.clash.pos <= 0.14 || d.clash.pos >= 0.86) {
        const winner = d.clash.pos >= 0.5 ? 1 : 2;
        const loser = winner === 1 ? d.p2 : d.p1;
        loser.hp = Math.max(0, loser.hp - 28);
        AudioFX.playImpact(true);
        world.shake = 0.28;
        world.spawn3DBurst(new THREE.Vector3(winner === 1 ? 3.8 : -3.8, 1.5, 0), 0xffe89e, 55);
        setHud(winner === 1 ? "对波压制成功！重创对手 28 HP！" : "对波失利！被余波震退！");
        d.clash = null;
        $("clash-banner").classList.add("hidden");
        checkDuelEnd();
      }
      world.syncDuel(d);
      updateDuelHUD();
      return;
    }

    for (let i = d.projectiles.length - 1; i >= 0; i--) {
      const p = d.projectiles[i];
      p.progress += p.dir * p.spell.speed * 0.72 * dt;

      if (p.owner === 1) {
        const hitIdx = d.projectiles.findIndex(o => o.owner === 2 && Math.abs(o.progress - p.progress) < 0.08);
        if (hitIdx >= 0) {
          const other = d.projectiles[hitIdx];
          d.projectiles = [];
          d.clash = { pos: 0.5, endAt: now + 3400, p1Color: p.spell.color, p2Color: other.spell.color };
          $("clash-banner").classList.remove("hidden");
          setHud("双咒相撞！触发闪回咒对波，狂摇魔杖或狂按空格！");
          if (pad1.connected) pad1.displayLines(["CLASH!!", "SHAKE WAND!!", "PUSH BACK!"]);
          AudioFX.playImpact(true);
          world.syncDuel(d);
          return;
        }
      }

      if ((p.owner === 1 && p.progress >= 0.96) || (p.owner === 2 && p.progress <= 0.04)) {
        const target = p.owner === 1 ? d.p2 : d.p1;
        const hitX = p.owner === 1 ? 3.8 : -3.8;
        d.projectiles.splice(i, 1);

        if (target.shieldUntil > now && p.spell.id !== "patronum") {
          if (p.spell.id === "expelliarmus" || p.spell.id === "alohomora") {
            target.shieldUntil = 0;
            target.hp = Math.max(0, target.hp - Math.round(p.damage * 0.75));
            AudioFX.playImpact(true);
            world.spawn3DBurst(new THREE.Vector3(hitX, 1.5, 0), 0xff8243, 35);
            setHud(`${p.spell.name} 击碎了护盾！`);
          } else if (now - target.shieldStart <= 460) {
            AudioFX.playChime(1046, 0.35);
            world.spawn3DBurst(new THREE.Vector3(hitX, 1.5, 0), 0x69d2ff, 28);
            d.projectiles.push({
              owner: p.owner === 1 ? 2 : 1,
              spell: p.spell,
              house: target.house,
              progress: p.owner === 1 ? 0.92 : 0.08,
              dir: -p.dir,
              damage: p.damage + 4
            });
            setHud("完美弹反！咒语被护盾反震回去了！");
            continue;
          } else {
            AudioFX.playChime(520, 0.2);
            world.spawn3DBurst(new THREE.Vector3(hitX, 1.5, 0), 0x69d2ff, 16);
            setHud("盔甲护身成功格挡");
            continue;
          }
        } else {
          target.hp = Math.max(0, target.hp - p.damage);
          AudioFX.playImpact(p.damage >= 24);
          world.shake = 0.14;
          world.spawn3DBurst(new THREE.Vector3(hitX, 1.5, 0), Number(p.spell.color.replace("#", "0x")), 36);

          if (p.spell.id === "expelliarmus") {
            target.disarmedUntil = now + 1600;
            setHud(`${target.name} 被除你武器缴械 1.6 秒！`);
            if (p.owner === 2 && pad1.connected) pad1.displayLines(["DISARMED!", "WAIT 1.6s", "CANNOT CAST"]);
          } else if (p.spell.id === "verto") {
            target.polymorphUntil = now + 1300;
            setHud(`变形咒命中！${target.name} 的魔杖变成了金鸭！`);
          } else if (p.spell.id === "alohomora") {
            const steal = Math.min(target.mana, 16);
            target.mana -= steal;
            (p.owner === 1 ? d.p1 : d.p2).mana = Math.min(100, (p.owner === 1 ? d.p1 : d.p2).mana + steal);
          }
        }
        checkDuelEnd();
      }
    }
    world.syncDuel(d);
    updateDuelHUD();
  }

  function checkDuelEnd() {
    const d = state.duel;
    if (!d || d.finished) return;
    if (d.p1.hp <= 0 || d.p2.hp <= 0) {
      d.finished = true;
      const win = d.p2.hp <= 0;
      setHud(win ? `决斗胜利！你击败了 ${d.p2.name}` : `惜败于 ${d.p2.name}，点「更换对手」再来一局`);
      AudioFX.speak(win ? "Victory! Well cast, young wizard!" : "Defeated. Raise your wand and try again.", {
        role: "narrator",
        lang: "en-GB",
        rate: 1.0
      });
      if (pad1.connected) pad1.displayLines([win ? "VICTORY!" : "DEFEATED", "FOLO MAGIC", "RETRY?"]);
    }
  }

  function updateDuelHUD() {
    const d = state.duel;
    if (!d) return;
    const now = performance.now();
    $("p1-hp-text").textContent = `${d.p1.hp}/${d.p1.maxHp}`;
    $("p1-hp-bar").style.width = `${(d.p1.hp / d.p1.maxHp) * 100}%`;
    $("p1-mana-bar").style.width = `${(d.p1.mana / d.p1.maxMana) * 100}%`;
    $("p1-status").textContent = d.p1.disarmedUntil > now ? "已缴械" : d.p1.polymorphUntil > now ? "变形中" : d.p1.shieldUntil > now ? "护盾展开" : `魔力 ${Math.floor(d.p1.mana)}`;

    $("p2-hp-text").textContent = `${d.p2.hp}/${d.p2.maxHp}`;
    $("p2-hp-bar").style.width = `${(d.p2.hp / d.p2.maxHp) * 100}%`;
    $("p2-mana-bar").style.width = `${(d.p2.mana / d.p2.maxMana) * 100}%`;
    $("p2-status").textContent = d.p2.disarmedUntil > now ? "已缴械" : d.p2.polymorphUntil > now ? "变形中" : d.p2.shieldUntil > now ? "护盾展开" : `魔力 ${Math.floor(d.p2.mana)}`;
  }

  function setHud(msg, casting = false) {
    $("hud-text").textContent = msg;
    $("live-hud").classList.toggle("casting", casting);
  }

  function updatePointerInput(nx, ny, down) {
    overlay.pointer.x = nx;
    overlay.pointer.y = ny;
    overlay.pointer.active = down;

    if (down) {
      if (!state.casting) {
        state.casting = true;
        state.stroke = [];
      }
      const last = state.stroke[state.stroke.length - 1];
      if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.006) {
        state.stroke.push({ x: nx, y: ny, t: performance.now() });
        overlay.trail = state.stroke.slice(-64);
        overlay.emitTrailSpark(nx, ny, overlay.pointer.color);
      }
      if (state.stroke.length >= 6) {
        const pxPts = state.stroke.map(p => ({ x: p.x * overlay.w, y: p.y * overlay.h }));
        const live = recognize(pxPts);
        if (live?.matched) {
          const sp = byId(live.id);
          overlay.pointer.color = sp.color;
          setHud(`感应咒语：${sp.name} (${sp.gestureName}) · 匹配 ${Math.round(live.score * 100)}%`, true);
        } else {
          overlay.pointer.color = state.house.color;
          setHud("正在描轨…… 松开即可施放", true);
        }
      }
    } else if (state.casting) {
      state.casting = false;
      const captured = state.stroke;
      state.stroke = [];
      overlay.trail = [];
      overlay.pointer.color = state.house.color;
      finalizeStroke(captured);
    }
  }

  function finalizeStroke(pts) {
    if (pts.length < 5) return;
    const pxPts = pts.map(p => ({ x: p.x * overlay.w, y: p.y * overlay.h }));
    const res = recognize(pxPts);
    if (!res || !res.matched) {
      AudioFX.playMiss();
      setHud("魔杖轨迹未能凝聚成咒，请干脆完整地画一遍");
      return;
    }

    const spell = byId(res.id);
    const tierLabel = res.tier === "perfect" ? "完美施法！" : res.tier === "great" ? "精妙施法！" : "施法成功";

    if (state.view === "practice") {
      if (state.activeSpellId !== spell.id) selectPracticeSpell(spell.id);
      state.mastered.add(spell.id);
      renderSpellList();
      world.triggerPractice3D(spell.id);
      AudioFX.playSpell(spell.id, res.tier);
      AudioFX.speak(spell.tts, { role: "spell", lang: "en-GB", rate: 1.04 });
      $("spot-result").textContent = `[${tierLabel}] ${spell.universalSpot.successText}`;
      setHud(`${spell.name} (${spell.latin}) · ${tierLabel}`);
      if (pad1.connected) pad1.displayLines([spell.name.slice(0, 6), tierLabel, `SCORE ${Math.round(res.score * 100)}%`]);
    } else if (state.view === "duel" && state.duel) {
      castDuelSpell(1, spell.id, res.tier);
      setHud(`释放 ${spell.name} (${spell.latin}) · ${tierLabel}`);
    }
  }

  // Pointer & Mouse events on trail canvas
  let mouseDown = false;
  let lastMouseX = 0.5;
  function canvasNorm(clientX, clientY) {
    const r = trailCanvas.getBoundingClientRect();
    return {
      x: Math.max(0.02, Math.min(0.98, (clientX - r.left) / r.width)),
      y: Math.max(0.02, Math.min(0.98, (clientY - r.top) / r.height))
    };
  }

  trailCanvas.addEventListener("pointerdown", e => {
    AudioFX.unlock();
    if (state.view !== "practice" && state.view !== "duel") return;
    if (state.view === "duel" && !state.duel) return;
    mouseDown = true;
    trailCanvas.setPointerCapture(e.pointerId);
    const p = canvasNorm(e.clientX, e.clientY);
    lastMouseX = p.x;
    updatePointerInput(p.x, p.y, true);
  });

  trailCanvas.addEventListener("pointermove", e => {
    const p = canvasNorm(e.clientX, e.clientY);
    if (state.view === "ceremony" && !$("step-calibrate").classList.contains("hidden") && !pad1.connected) {
      world.syncPassportOrientation(25 + (0.5 - p.y) * 50, (p.x - 0.5) * 60);
    }
    if (pad1.connected && state.casting) return;
    if (state.duel?.clash && Math.abs(p.x - lastMouseX) > 0.02) {
      pushClash(1, 0.025);
      lastMouseX = p.x;
    }
    if (mouseDown) {
      updatePointerInput(p.x, p.y, true);
    } else {
      overlay.pointer.x = p.x;
      overlay.pointer.y = p.y;
    }
  });

  const endMouse = () => {
    if (!mouseDown) return;
    mouseDown = false;
    updatePointerInput(overlay.pointer.x, overlay.pointer.y, false);
  };
  trailCanvas.addEventListener("pointerup", endMouse);
  trailCanvas.addEventListener("pointercancel", endMouse);

  window.addEventListener("keydown", e => {
    if (e.code === "Space" && state.duel?.clash) {
      e.preventDefault();
      pushClash(1, 0.042);
    }
    if (state.duel?.pvp && e.key >= "1" && e.key <= "8") {
      const idx = Number(e.key) - 1;
      if (SPELLS[idx]) castDuelSpell(2, SPELLS[idx].id, "good");
    }
  });

  // Main render loop
  let prevTime = performance.now();
  function loop(now) {
    const dt = Math.max(0, Math.min(0.05, (now - prevTime) / 1000));
    prevTime = now;
    if (state.view === "duel" && state.duel) {
      stepDuel(dt);
    }
    world.step(dt);
    overlay.step(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
