(() => {
  "use strict";
  const gameClock = window.MotionRuntime || window;

  const { SPELLS, AI_RIVALS, HOUSES, WOODS, CORES, byId, houseById, chooseWand } = window.MagicCatalog;
  const { recognize, WandCalibration, GUIDES } = window.MagicGesture;
  const AudioFX = window.MagicAudio;
  const isEn = !!(window.MotionI18n && window.MotionI18n.isEn);
  const T = (zh, en) => (isEn ? en : zh);
  const L = text => (text ? (isEn ? text.en : text.zh) : "");
  const $ = id => document.getElementById(id);
  const hex = color => Number(String(color).replace("#", "0x"));
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const E = window.MagicElements;
  const ORDER = SPELLS.map(spell => spell.id);
  const MAX_STROKE_MS = 2400;
  // The middle key casts and confirms. The bottom key is OK: holding it for 3 s leaves Gamepad mode.
  const KEY_TOP = 1, KEY_MIDDLE = 2, KEY_OK = 4;
  const HOLD_MS = 900;
  // Seconds until the clash beams lock (world3d CAST + LOCK).
  const CLASH_LOCK = 0.6;
  const GRIP_KEY = "folo_wand_grip_v2/";

  if (isEn) document.querySelectorAll("[data-en]").forEach(el => { el.textContent = el.dataset.en; });
  if (isEn) document.querySelectorAll("[data-en-label]").forEach(el => el.setAttribute("aria-label", el.dataset.enLabel));
  document.title = T("Folo 魔法学院 · AI PASSPORT 体感游戏", "Folo Academy of Magic · AI PASSPORT Motion");

  let world;
  const overlay = new window.WandOverlay2D($("trail-canvas"));
  function syncViewport() {
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    document.documentElement.style.setProperty("--academy-height", height + "px");
  }
  syncViewport();
  window.addEventListener("resize", syncViewport);
  window.visualViewport?.addEventListener("resize", syncViewport);
  new ResizeObserver(() => {
    if ($("game-room").hidden) return;
    world?.resize();
    overlay.resize();
  }).observe($("trail-canvas").parentElement);
  const touch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  const screenPlay = touch ? T("触屏试玩", "Play by touch") : T("鼠标试玩", "Play with mouse");
  let usePad = false;
  let stepTimer = 0;
  let stepRevision = 0;

  function cancelStep() {
    gameClock.clearTimeout(stepTimer);
    stepRevision++;
  }

  function afterStep(callback, delay, speech, voiceGrace = 2200) {
    cancelStep();
    const revision = stepRevision;
    const advance = () => {
      if (revision !== stepRevision) return;
      cancelStep();
      callback();
    };
    stepTimer = gameClock.setTimeout(() => {
      if (!speech) return advance();
      stepTimer = gameClock.setTimeout(advance, voiceGrace);
      speech.then(advance);
    }, delay);
  }

  function castHint() {
    if (usePad) return T("按住中间键画出手势，松开施法", "Hold the middle key to trace the gesture, then release to cast");
    return touch ? T("用手指在场景中画出手势，抬手施法", "Draw on the scene with one finger. Lift to cast.")
      : T("按住鼠标在场景中画出手势，松开施法", "Drag on the scene to trace the gesture. Release to cast.");
  }

  const state = {
    view: "ceremony",
    step: "welcome",
    gripPhase: "hold",
    flickPeak: null,
    house: HOUSES[0],
    houseChosen: false,
    houseHover: 0,
    wand: null,
    pendingWand: null,
    profile: null,
    calibration: new WandCalibration(),
    lesson: { index: 0, attempts: 0, results: {} },
    trial: { index: 0, busy: false },
    mastered: new Set(),
    activeSpellId: "stupefy",
    duel: null,
    stroke: null,
    blockUntilRelease: false,
    lcdHoldUntil: 0
  };
  const tally = new window.MagicHouseTally();
  let mode = "practice";
  let launchOnPair = false;
  let pairing = false;
  let record = null;
  let loadingPad = null;
  let stageWrite = null;
  let identityRevision = 0;

  function persist() {
    if (record && record.sn === padSN()) {
      try { localStorage.setItem(GRIP_KEY + record.sn, JSON.stringify(state.calibration.toJSON())); } catch (_) {}
    }
  }

  function clearPadProfile() {
    identityRevision++;
    record = loadingPad = stageWrite = null;
    state.houseChosen = false;
    state.wand = state.pendingWand = state.profile = null;
    state.house = HOUSES[0];
    state.calibration = new WandCalibration();
    overlay.pointer.color = state.house.color;
    state.mastered.clear();
  }

  function adopt(data) {
    record = data;
    state.lesson.results = { ...data.lessons };
    state.profile = buildProfile();
    state.pendingWand = data.stage >= 6 ? chooseWand(state.profile, data.sn, data.legacySeed) : null;
    state.wand = data.stage >= 9 ? state.pendingWand : null;
    state.houseChosen = data.stage === 10;
    if (state.houseChosen) setHouse(houseById(data.house));
    refreshLauncher();
  }

  function loadPad() {
    const sn = padSN();
    if (!sn) return Promise.resolve(null);
    if (record?.sn === sn) return Promise.resolve(record);
    if (loadingPad?.sn === sn) return loadingPad.promise;
    clearPadProfile();
    const rev = identityRevision;
    let grip;
    // Grips saved by the old flick-to-calibrate flow could hold a reversed axis, so they are not reused.
    try { grip = JSON.parse(localStorage.getItem(GRIP_KEY + sn)); } catch (_) {}
    state.calibration = new WandCalibration(grip?.calibrated ? grip : null);
    let legacy = {};
    try {
      const old = JSON.parse(localStorage.getItem("folo_magic_v2"));
      if (old?.profile && old.house && tally.houseOf(sn) === old.house && (old.seed === sn || old.seed === pad1.deviceId)) {
        const profile = old.profile;
        legacy = { legacyHouse: old.house, legacySeed: chooseWand(profile, old.seed).seed };
        if (byId(profile.best)) Object.assign(legacy, { legacySpell: profile.best, score: Math.round((profile.accuracy ?? 0.6)*100),
          duration: Math.min(10000,Math.round(profile.duration || 900)), size: Math.min(360,Math.round(profile.size || 20)) });
      }
    } catch (_) {}
    const promise = window.MagicEnrolment.update(sn, "open", legacy).then(data => {
      if (rev !== identityRevision || padSN() !== sn) return null;
      adopt(data);
      return data;
    }).finally(() => { if (rev === identityRevision) loadingPad = null; });
    loadingPad = { sn, promise };
    return promise;
  }

  async function advance(stage, fields = {}) {
    if (!record || record.sn !== padSN() || stageWrite) return null;
    const operation = {}, rev = identityRevision, sn = record.sn;
    stageWrite = operation;
    const revision = stepRevision;
    try {
      const data = await window.MagicEnrolment.update(sn, "advance", { stage, ...fields });
      if (rev !== identityRevision || sn !== padSN()) return null;
      adopt(data);
      if (revision !== stepRevision || $("game-room").hidden) return null;
      if (!data.advanced) { resumeEnrolment(); return null; }
      return data;
    } catch (_) {
      if (rev === identityRevision) setHud(T("入学进度还没确认。检查网络后，再按一次继续。", "Progress is awaiting confirmation. Check your connection and try again."));
      return null;
    } finally { if (stageWrite === operation) stageWrite = null; }
  }

  function resumeEnrolment() {
    if (record.stage === 0) { usePad = true; startGrip(); }
    else if (record.stage <= 5) startLessons();
    else if (record.stage <= 8) startChoosing();
    else if (record.stage === 9) startHouse();
    else openMode(mode);
  }

  // Pad LCD: Chinese on the .cn site, English on .com (≤ 6 CJK or 18 ASCII per line).
  function lcd(zh, en, holdMs = 0) {
    if (holdMs) state.lcdHoldUntil = performance.now() + holdMs;
    if (pad1.connected) pad1.displayLines(isEn ? en : zh);
  }

  function setHud(msg, casting = false) {
    $("hud-text").textContent = msg;
    $("live-hud").classList.toggle("casting", casting);
  }

  const spellName = id => L(byId(id)?.name);

  function guidePath(id, size = 44, pad = 6) {
    const pts = GUIDES[id];
    const s = size - pad * 2;
    const d = pts.map((p, i) => `${i ? "L" : "M"}${(pad + p.x * s).toFixed(1)} ${(pad + p.y * s).toFixed(1)}`).join(" ");
    const start = pts[0];
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="mini-guide"><path d="${d}" /><circle cx="${pad + start.x * s}" cy="${pad + start.y * s}" r="3" /></svg>`;
  }

  // ---------- Pad ----------
  let cursor = { x: 0.5, y: 0.5 };
  let prevKeys = 0;
  let releaseTimer = null;
  let lastSample = null;
  const strokeLog = [];
  window.__magic = { state, strokeLog };

  const pad1 = new window.MagicWandPad(0, {
    onState(link) {
      refreshLauncher(link);
      $("bt-status").textContent = link.connected ? "" : link.message;
      if (link.connected) {
        if (launchOnPair && $("game-room").hidden) launchMode(true);
        else if ($("game-room").hidden) loadPad().catch(() => { $("bt-status").textContent = enrolUnavailable(); });
        else if (state.view === "ceremony" && state.step === "grip") { state.gripPhase = "hold"; renderGrip(); }
        else if (!$("game-room").hidden) refreshLcd();
      } else if (link.phase === "error" || link.phase === "idle") {
        if (state.duel?.dual || partner.connected || partner.phase === "connecting") toLobby();
        launchOnPair = false;
        if (usePad) {
          usePad = false;
          cancelStroke();
          if (state.step === "grip" && state.view === "ceremony") renderGrip();
          if (state.duel && !state.duel.finished) openSheet("pause");
          setHud(link.message);
        }
        if (record || loadingPad) {
          if (state.view === "ceremony" && !$("game-room").hidden) toLobby();
          clearPadProfile();
          refreshLauncher(link);
        }
      }
    },
    onBluetoothBlocked(info) {
      $("bt-guide-reason").textContent = info.message;
      openSheet("bluetooth");
    },
    onSample: onPadSample
  });

  function onPadSample(s) {
    lastSample = s;
    if (state.duel?.dual) return dualSample(1, s);
    const keys = s.keys & 7;
    const pressed = mask => (keys & mask) && !(prevKeys & mask);
    const trigger = !!(keys & KEY_MIDDLE);
    const recenter = pressed(KEY_TOP);
    const okDown = pressed(KEY_OK);
    prevKeys = keys;
    if (!trigger && (hold.start || hold.needRelease)) resetHold(false);
    if (!s.valid || !usePad || $("game-room").hidden || $("sheet").open) {
      if (hold.start) resetHold(true);
      return;
    }
    if (okDown) setHud(T("施法和确认都用中间键 · 最下面的 OK 键按住 3 秒会退出手柄模式", "Use the middle key to cast and confirm · holding the bottom OK key for 3 s leaves Gamepad mode"));

    if (recenter && !(state.view === "ceremony" && state.step === "grip")) {
      if (state.calibration.setCenter(s)) persist();
      setHud(T("已重新居中（上键）", "Re-centred (top key)"));
    }

    const tilt = state.calibration.tilt(s);
    const p = state.calibration.project(s);
    cursor.x += (0.5 + p.x * 0.42 - cursor.x) * 0.6;
    cursor.y += (0.5 + p.y * 0.42 - cursor.y) * 0.6;
    overlay.pointer.x = cursor.x;
    overlay.pointer.y = cursor.y;
    overlay.pointer.active = trigger;
    world.syncWandTilt(tilt.x, tilt.y);
    const dot = $("tilt-dot");
    if (dot) dot.style.transform = `translate(${p.x * 46}px, ${p.y * 46}px)`;
    if (DEBUG) renderDebug(s, tilt);

    if (state.view === "ceremony" && state.step === "grip") {
      gripSample(s, trigger, tilt);
      return;
    }
    if (state.view === "ceremony" && state.step === "house") {
      houseSample(trigger, s);
      return;
    }
    const live = state.view === "duel" ? state.duel?.clashLive : null;
    if (live) {
      // In a clash every wave of the wand pushes the halo; nothing is drawn.
      live.acc += Math.max(0, s.shakeEnergy - 5) * 0.022;
      if (live.acc >= 1) {
        const n = Math.floor(live.acc);
        live.acc -= n;
        clashPush(1, n);
      }
      return;
    }
    if (state.view === "ceremony" && state.step === "choosing" && !trigger && s.shakeEnergy > 9) trialWave();
    if (canCast()) padStroke(trigger, tilt);
  }

  // ---------- Middle-key hold (calibrate, continue, pick a house) ----------
  const hold = { start: 0, samples: [], needRelease: false };
  function setHold(k) {
    document.documentElement.style.setProperty("--hold", k.toFixed(3));
    world?.setHoldProgress(k);
  }
  function resetHold(needRelease) {
    hold.start = 0;
    hold.samples = [];
    hold.needRelease = needRelease;
    setHold(0);
  }
  // Returns the samples once the middle key has been held for HOLD_MS. A shaky sample restarts the hold.
  function holdKey(trigger, s, still = true) {
    if (!trigger || hold.needRelease) return null;
    const now = performance.now();
    if (!hold.start || !still) {
      hold.start = now;
      hold.samples = [];
    }
    hold.samples.push(s);
    const k = Math.min(1, (now - hold.start) / HOLD_MS);
    setHold(k);
    if (k < 1) return null;
    const samples = hold.samples;
    resetHold(true);
    return samples;
  }

  function canCast() {
    if ($("sheet").open || $("game-room").hidden) return false;
    if (state.view === "practice") return true;
    if (state.view === "duel") return canPlay(state.duel, 1);
    return state.view === "ceremony" && (state.step === "lesson" || state.step === "choosing");
  }

  // Hold the middle key to draw. A release shorter than 90 ms is a key bounce, not the end of the stroke.
  function padStroke(trigger, tilt) {
    if (trigger) {
      gameClock.clearTimeout(releaseTimer);
      releaseTimer = null;
      if (state.blockUntilRelease) return;
      if (!state.stroke) beginStroke("pad");
      addPoint(cursor.x, cursor.y, tilt);
      if (performance.now() - state.stroke.startAt > MAX_STROKE_MS) {
        state.blockUntilRelease = true;
        endStroke();
        setHud(T("一笔画太久了：先松开中间键，再画下一笔", "That stroke ran long — release the middle key, then draw again"));
      }
    } else {
      state.blockUntilRelease = false;
      if (state.stroke?.source === "pad" && !releaseTimer) {
        releaseTimer = gameClock.setTimeout(() => {
          releaseTimer = null;
          endStroke();
        }, 90);
      }
    }
  }

  function beginStroke(source) {
    state.stroke = { source, screen: [], pts: [], startAt: performance.now() };
    overlay.trail = [];
  }

  function addPoint(x, y, rec) {
    const st = state.stroke;
    if (!st) return;
    st.pts.push({ x: rec.x, y: rec.y });
    const last = st.screen[st.screen.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.004) {
      st.screen.push({ x, y });
      overlay.trail = st.screen.slice(-80);
      overlay.emitTrailSpark(x, y, overlay.pointer.color);
    }
    if (st.pts.length % 4 === 0 && st.pts.length >= 8) {
      const live = recognize(st.pts, null, { minSize: minSize(st.source) });
      if (live?.matched) {
        overlay.pointer.color = byId(live.id).color;
        setHud(`${byId(live.id).icon} ${spellName(live.id)} · ${Math.round(live.score * 100)}%`, true);
      } else {
        overlay.pointer.color = state.house.color;
        setHud(st.source === "pad" ? T("正在画……松开中间键施放", "Drawing… release the middle key to cast") : T("正在画……松开施放", "Drawing… release to cast"), true);
      }
    }
  }

  const minSize = source => (source === "pad" ? 5 : 30);

  function endStroke() {
    const st = state.stroke;
    state.stroke = null;
    overlay.trail = [];
    overlay.pointer.color = state.house.color;
    if (!st || st.pts.length < 5) return;
    const res = recognize(st.pts, null, { minSize: minSize(st.source) });
    let w = 0, h = 0;
    if (st.pts.length) {
      const xs = st.pts.map(p => p.x), ys = st.pts.map(p => p.y);
      w = Math.max(...xs) - Math.min(...xs);
      h = Math.max(...ys) - Math.min(...ys);
    }
    const size = st.source === "pad" ? Math.hypot(w, h) : (Math.hypot(w, h) / Math.max(overlay.h, 1)) * 40;
    const meta = { duration: performance.now() - st.startAt, size, source: st.source };
    strokeLog.push({ at: Date.now(), view: state.view, step: state.step, meta, pts: st.pts, res });
    if (strokeLog.length > 30) strokeLog.shift();
    if (DEBUG) renderDebug(lastSample, null, res);
    onCast(res, meta);
  }

  function onCast(res, meta) {
    if (state.view === "ceremony" && state.step === "lesson") return lessonCast(res, meta);
    if (state.view === "ceremony" && state.step === "choosing") return trialWave();
    if (!res || !res.matched) {
      AudioFX.playMiss();
      setHud(res ? T(`没认出来，像「${spellName(res.candidate)}」——动作再干脆一点`, `Not quite — looked like ${spellName(res.candidate)}. Be crisper.`) : T("动作太小了，杖尖幅度再大一点", "Too small — swing the tip further"));
      return;
    }
    if (state.view === "practice") return practiceCast(res);
    if (state.view === "duel" && state.duel) {
      castDuelSpell(1, res.id);
    }
  }

  const tierLabel = tier => (tier === "perfect" ? T("完美施法！", "Perfect!") : tier === "great" ? T("漂亮！", "Great!") : T("施法成功", "Cast!"));

  // ---------- Top bar ----------
  function updateVoiceSettings() {
    $("voice-toggle").textContent = AudioFX.voiceEnabled ? T("游戏配音已开启", "Game voices on") : T("游戏配音已关闭", "Game voices off");
    $("voice-toggle").setAttribute("aria-checked", String(AudioFX.voiceEnabled));
    document.querySelectorAll("[data-audition]").forEach(button => { button.disabled = !AudioFX.voiceEnabled; });
  }
  $("voice-toggle").addEventListener("click", () => {
    AudioFX.unlock();
    AudioFX.setVoiceEnabled(!AudioFX.voiceEnabled);
    updateVoiceSettings();
  });
  document.querySelectorAll("[data-audition]").forEach(button => {
    button.onclick = () => { AudioFX.unlock(); AudioFX.speak("sample-" + button.dataset.audition); };
  });

  const modes = {
    ceremony: [T("入学仪式", "Enrolment"), T("竖握校准 → 学五行手势 → 等魔杖选中你 → 选学院", "Calibrate your grip → learn the five gestures → meet your wand → choose a house"), T("开始入学", "Start enrolment")],
    practice: [T("魔咒学习", "Spell lessons"), T("选五行中的一招，跟着光点练习手势。", "Pick an element and follow its trail to learn the gesture."), T("开始学习", "Start lessons")],
    duel: [T("电脑决斗", "Computer duel"), T("挑战三位出招习惯不同的学院对手。", "Challenge three academy rivals with different casting habits."), T("选择对手", "Choose opponent")],
    pvp: [T("双人 PK", "Two-player duel"), T("和朋友用六位房间码联机，或在同一屏幕上出招。", "Play a friend with a six-digit room code or share one screen."), T("进入双人 PK", "Play a friend")]
  };
  const enrolUnavailable = () => T("暂时无法读取这台设备的入学记录。请联网后重试。", "Couldn't load this pad's enrolment. Check the connection and try again.");

  function refreshLauncher(link = pad1) {
    const busy = pairing || link.phase === "connecting";
    const connect = T("连接手柄", "Connect pad");
    const connecting = T("连接中…", "Connecting…");
    $("link0").dataset.phase = link.phase;
    $("link0").disabled = busy && !link.connected;
    $("pad-label").textContent = link.connected ? link.name || T("手柄已连接", "Pad connected") : busy ? connecting : connect;
    $("btn-connect-wand").disabled = busy && !link.connected;
    $("btn-connect-wand").textContent = link.connected ? record && record.stage < 10 ? T("继续首次入学", "Continue enrolment") : modes[mode][2] : busy ? connecting : connect;
    $("btn-mouse-start").textContent = screenPlay;
    $("btn-view-cert").hidden = !(state.wand && state.houseChosen);
    $("mode-detail").textContent = modes[mode][1];
    document.querySelectorAll("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  }

  function openMode(next) {
    mode = next;
    switchView(next === "pvp" ? "duel" : next);
  }

  async function launchMode(withPad) {
    launchOnPair = false;
    usePad = withPad;
    if (pad1.connected) {
      if (!padSN()) { $("bt-status").textContent = T("未读到手柄 SN，请重新连接。", "No pad serial found. Please reconnect."); return; }
      try { if (!await loadPad()) return; }
      catch (_) { $("bt-status").textContent = enrolUnavailable(); return; }
    }
    if (!enterRoom()) return;
    if (record && record.stage < 10) resumeEnrolment();
    else openMode(mode);
  }

  async function pair(thenPlay) {
    if (pad1.connected || pairing || pad1.phase === "connecting") return;
    launchOnPair = thenPlay;
    $("bt-status").textContent = T("请选择手柄，连接后会自动进入。", "Choose your controller. The game will open when it connects.");
    pairing = true;
    refreshLauncher();
    try {
      let zone;
      try { if (parent !== window) zone = parent.PassportZone; } catch (_) {}
      if (zone?.connect && !zone.device) {
        const connected = await zone.connect();
        if (connected && !pad1.connected && pad1.phase !== "connecting") pad1.joinZone();
        if (!connected && !pad1.connected) {
          launchOnPair = false;
          $("bt-status").textContent = zone.lastError || T("未能连接手柄，请查看顶部连接提示。", "Check the connection message at the top.");
        }
      } else await pad1.pair();
    } finally {
      pairing = false;
      refreshLauncher();
    }
  }

  document.querySelectorAll("[data-mode]").forEach(button => {
    button.onclick = () => { mode = button.dataset.mode; launchOnPair = false; refreshLauncher(); };
  });
  $("link0").onclick = event => {
    AudioFX.unlock();
    if (!pad1.connected) pair(false);
    else if (event.isTrusted) openSheet("device");
  };
  $("btn-connect-wand").onclick = () => {
    AudioFX.unlock();
    if (pad1.connected) launchMode(true);
    else pair(true);
  };
  $("btn-mouse-start").onclick = () => { AudioFX.unlock(); launchMode(false); };
  $("bt-use-mouse").textContent = screenPlay;
  $("bt-use-mouse").onclick = () => { closeSheet(); launchMode(false); };
  $("btn-grip-mouse").textContent = screenPlay;
  $("btn-view-cert").onclick = () => {
    usePad = pad1.connected;
    if (enterRoom()) { switchView("ceremony", true); showCert(); }
  };
  $("btn-disconnect").onclick = () => { closeSheet(); pad1.close(); };

  const STEPS = ["step-welcome", "step-grip", "step-lesson", "step-choosing", "step-house", "step-wand-cert"];
  const TALLY_STEPS = ["step-welcome", "step-house", "step-wand-cert"];
  const stepTitles = {
    "step-grip": T("握杖校准", "Grip calibration"), "step-lesson": T("手势训练", "Gesture lessons"),
    "step-choosing": T("魔杖选择你", "Meet your wand"), "step-house": T("选择学院", "Choose a house"),
    "step-wand-cert": T("我的魔杖", "My wand")
  };

  function showStep(id) {
    cancelStep();
    STEPS.forEach(step => $(step).classList.toggle("hidden", step !== id));
    const lobby = id === "step-welcome";
    $("game-room").hidden = lobby;
    document.body.classList.toggle("in-room", !lobby);
    $("room-title").textContent = stepTitles[id] || modes[state.view === "duel" ? mode : state.view][0];
    $("room-back").textContent = state.duel && !state.duel.finished ? T("暂停", "Pause") : T("← 大厅", "← Lobby");
    $("room-desk").scrollTop = 0;
    const tallyVisible = TALLY_STEPS.includes(id);
    $("house-tally").classList.toggle("hidden", !tallyVisible);
    if (tallyVisible) {
      $(lobby ? "lobby-roll" : "room-roll").appendChild($("house-tally"));
      renderTally(tally.counts());
    }
  }

  // ---------- Lesson 1: grip ----------
  function startGrip() {
    switchView("ceremony", true);
    state.step = "grip";
    state.gripPhase = "hold";
    state.flickPeak = null;
    state.gripSeen = new Set();
    resetHold(false);
    overlay.guideSpellId = null;
    showStep("step-grip");
    world.setCameraMode("calibrate");
    renderGrip();
    setHud(T("竖握魔杖，大拇指按住中间键 1 秒完成校准", "Hold it upright and keep your thumb on the middle key for 1 second"));
    AudioFX.speak("grip");
  }

  function renderGrip() {
    const phase = pad1.connected ? state.gripPhase : "mouse";
    const steps = [
      T("① 竖握拿稳", "① Hold upright"),
      T("② 按住中间键 1 秒", "② Hold the middle key 1 s"),
      T("③ 晃一晃试试", "③ Give it a wave")
    ];
    const current = { hold: [0, 1], flick: [2], check: [2], mouse: [] }[phase];
    const doneBefore = current.length ? Math.min(...current) : 0;
    $("grip-steps").innerHTML = steps.map((t, i) => `<span class="cal-pill${current.includes(i) ? " active" : i < doneBefore ? " done" : ""}">${t}</span>`).join("");
    const text = {
      hold: T("照图竖着拿：杖尖朝上、稍微朝屏幕倾斜，三个键朝着自己。大拇指放在中间那颗键上，拿稳后按住 1 秒，等圆环走满。不用按最下面的 OK 键。", "Hold it as shown: tip up and leaning slightly toward the screen, keys facing you. Rest your thumb on the middle key, keep still and hold it for 1 second until the ring fills. You don't need the bottom OK key."),
      flick: T("只有方向反了才需要这一步：把杖尖往右边轻轻点一下，再回到中间。", "Only needed if the arrows were reversed: flick the tip to the right once and come back."),
      check: T("校准好了！杖尖往上、下、左、右各点一下，对应的箭头会亮，屏幕上的光标也会跟着走。没问题就按住中间键 1 秒，开始学手势。", "Calibrated! Tip the wand up, down, left and right — the matching arrow lights up and the cursor follows. Then hold the middle key for 1 second to start the lessons."),
      mouse: T("手柄已断开。可以返回大厅重新连接，或继续在屏幕上练习。", "Pad disconnected. Reconnect from the lobby or practise on screen.")
    }[phase];
    $("grip-text").textContent = text;
    $("grip-feedback").textContent = "";
    $("btn-grip-next").classList.toggle("hidden", phase !== "check");
    $("btn-grip-redo").classList.toggle("hidden", phase !== "flick" && phase !== "check");
    $("btn-grip-flip").classList.toggle("hidden", phase !== "check");
    $("btn-grip-mouse").classList.toggle("hidden", phase !== "mouse");
    document.querySelector(".grip-figure").classList.toggle("pulse-ok", phase === "hold" || phase === "check");
    document.querySelectorAll("#tilt-pad [data-dir]").forEach(el => el.classList.remove("seen", "on"));
    world.updatePassportLCD(
      { hold: T("按住中间键", "HOLD MIDDLE KEY"), flick: T("往右点一下", "FLICK RIGHT"), check: T("校准完成", "CALIBRATED"), mouse: T("等待连接", "CONNECT") }[phase],
      T("竖握 · 拇指按住中间键", "Upright · thumb on middle key")
    );
    if (phase === "hold") lcd(["握杖校准", "竖握拿稳", "按住中键1秒"], ["CALIBRATE", "HOLD UPRIGHT", "HOLD MIDDLE KEY"]);
    else if (phase === "flick") lcd(["方向校正", "杖尖往右点", "一下就好"], ["FIX DIRECTION", "FLICK TIP RIGHT", "ONCE"]);
    else if (phase === "check") lcd(["校准完成", "晃晃看箭头", "按住中键继续"], ["CALIBRATED", "WAVE TO TEST", "HOLD MID: NEXT"]);
  }

  function showTiltArrows(tilt) {
    const lit = { up: tilt.y < -12, down: tilt.y > 12, left: tilt.x < -12, right: tilt.x > 12 };
    document.querySelectorAll("#tilt-pad [data-dir]").forEach(el => {
      const on = lit[el.dataset.dir];
      el.classList.toggle("on", on);
      if (on && state.gripPhase === "check" && !state.gripSeen.has(el.dataset.dir)) {
        state.gripSeen.add(el.dataset.dir);
        el.classList.add("seen");
        AudioFX.playChime(520 + state.gripSeen.size * 90, 0.16, "sine", 0.05);
        if (state.gripSeen.size === 4) $("grip-feedback").textContent = T("四个方向都对！按住中间键 1 秒继续。", "All four directions work! Hold the middle key for 1 second to continue.");
      }
    });
  }

  function gripSample(s, trigger, tilt) {
    showTiltArrows(tilt);
    if (state.gripPhase === "hold") {
      // Only the resting lean is recorded; the axes come from the built-in upright grip.
      const still = s.shakeEnergy <= 7;
      if (trigger && !still) $("grip-feedback").textContent = T("先拿稳别晃，再按住中间键", "Keep still, then hold the middle key");
      const samples = holdKey(trigger, s, still);
      if (!samples || !state.calibration.setCenter(samples)) return;
      persist();
      state.gripPhase = "check";
      state.gripSeen = new Set();
      AudioFX.playChime(784, 0.35);
      renderGrip();
      return;
    }
    if (state.gripPhase === "flick") {
      const off = state.calibration.offsetDegrees(s);
      if (off > 12 && (!state.flickPeak || off > state.flickPeak.off)) {
        state.flickPeak = { off, roll: s.roll, pitch: s.pitch };
      } else if (state.flickPeak && off < state.flickPeak.off * 0.6) {
        const res = state.calibration.recordRight(state.flickPeak);
        state.flickPeak = null;
        if (res.ok) {
          persist();
          state.gripPhase = "check";
          state.gripSeen = new Set();
          AudioFX.playChime(784, 0.35);
          renderGrip();
        }
      }
      return;
    }
    if (state.gripPhase === "check" && holdKey(trigger, s)) completeGrip();
  }

  async function completeGrip() {
    if (await advance(0)) startLessons();
  }
  $("btn-grip-next").addEventListener("click", completeGrip);
  $("btn-grip-redo").addEventListener("click", () => {
    state.calibration = new WandCalibration();
    state.gripPhase = "hold";
    resetHold(false);
    renderGrip();
  });
  $("btn-grip-flip").addEventListener("click", () => {
    state.gripPhase = "flick";
    state.flickPeak = null;
    renderGrip();
  });
  $("btn-grip-mouse").addEventListener("click", () => { toLobby(); launchMode(false); });

  // ---------- Lesson 2: gestures ----------
  function startLessons() {
    switchView("ceremony", true);
    state.step = "lesson";
    state.lesson = { index: record.stage - 1, attempts: 0, results: { ...record.lessons } };
    showStep("step-lesson");
    world.setCameraMode("practice");
    overlay.guideOffset = 0.08;
    renderLesson(true);
  }

  function renderLesson(announce) {
    const id = ORDER[state.lesson.index];
    const s = byId(id);
    $("lesson-steps").innerHTML = ORDER.map((sid, i) => {
      const cls = i === state.lesson.index ? " active" : state.lesson.results[sid] ? " done" : "";
      return `<span class="cal-pill${cls}">${byId(sid).icon} ${spellName(sid)}</span>`;
    }).join("");
    $("lesson-icon").textContent = s.icon;
    $("lesson-icon").style.color = s.color;
    $("lesson-name").textContent = L(s.name);
    $("lesson-latin").textContent = s.latin;
    $("lesson-hint").textContent = `${L(s.gesture)}${T("：", ": ")}${L(s.hint)}`;
    $("lesson-effect").textContent = `${T("决斗中：", "In a duel: ")}${L(s.effect)}`;
    $("lesson-feedback").textContent = "";
    overlay.guideSpellId = id;
    world.setPracticeProp(id);
    setHud(castHint());
    lcd([s.lcd.zh, s.gesture.zh, "按住中键画咒"], [s.lcd.en, s.gesture.en.toUpperCase(), "HOLD MID + DRAW"]);
    if (announce) AudioFX.speak("teach-" + id);
  }

  function lessonCast(res, meta) {
    window.MotionGames?.recordPlay?.();
    const id = ORDER[state.lesson.index];
    const s = byId(id);
    if (state.lesson.results[id]) return;
    if (res?.matched && res.id === id) {
      state.lesson.results[id] = { score: res.score, duration: meta.duration, size: meta.size };
      world.triggerPractice3D(id);
      AudioFX.playSpell(id, res.tier);
      AudioFX.callSpell(id);
      $("lesson-feedback").textContent = `${tierLabel(res.tier)} ${Math.round(res.score * 100)}%`;
      lcd([s.lcd.zh, "成功!", `${Math.round(res.score * 100)}%`], [s.lcd.en, "NICE!", `${Math.round(res.score * 100)}%`], 1200);
      afterStep(nextLesson, 1400);
      return;
    }
    state.lesson.attempts++;
    AudioFX.playMiss();
    let msg = res?.matched
      ? T(`这是「${spellName(res.id)}」，再试试「${L(s.name)}」`, `That was ${spellName(res.id)} — try ${L(s.name)}`)
      : T("没认出来：动作再大一点、干脆一点", "Not recognised — make it bigger and crisper");
    if (!res) msg = usePad ? T("动作太小了，杖尖再摆远一点", "Too small — swing the tip a little further") : T("轨迹太短了，试着画大一点", "That stroke was too short. Try a larger gesture.");
    if (state.lesson.attempts >= 3) msg += " · " + castHint();
    $("lesson-feedback").textContent = msg;
  }

  async function nextLesson() {
    if (stageWrite) return;
    cancelStep();
    const result = state.lesson.results[ORDER[state.lesson.index]];
    const fields = result ? { score: Math.round(result.score * 100), duration: Math.min(10000, Math.round(result.duration)), size: Math.min(360, Math.round(result.size)) } : {};
    const data = await advance(state.lesson.index + 1, fields);
    if (!data) return;
    state.lesson.index = data.stage - 1;
    state.lesson.attempts = 0;
    if (state.lesson.index >= ORDER.length) {
      startChoosing();
      return;
    }
    renderLesson(true);
  }

  $("btn-lesson-skip").addEventListener("click", () => {
    AudioFX.unlock();
    nextLesson();
  });

  function buildProfile(lessons = state.lesson.results) {
    const r = Object.entries(lessons || {});
    if (!r.length) return {};
    const avg = key => r.reduce((a, [, v]) => a + v[key], 0) / r.length;
    const best = r.slice().sort((a, b) => b[1].score - a[1].score)[0][0];
    return { best, accuracy: avg("score"), duration: avg("duration"), size: avg("size") };
  }

  // ---------- Lesson 3: the wand chooses the wizard ----------
  function startChoosing() {
    switchView("ceremony", true);
    state.step = "choosing";
    state.trial = { index: record.stage - 6, busy: false };
    overlay.guideSpellId = null;
    showStep("step-choosing");
    world.setCameraMode("draw");
    world.resetTrials();
    setHud(usePad ? T("握稳魔杖，轻挥一下", "Grip the wand and give it a wave") : T("在场景中画一笔，或点「挥杖试试」", "Draw on the scene or tap “Give it a wave”"));
    AudioFX.speak("choose");
    presentTrial();
  }

  function trialWandLook(i) {
    const wand = state.pendingWand;
    if (i === 2) return wand;
    const woods = WOODS.filter(w => w.id !== wand.wood.id);
    const cores = Object.values(CORES).filter(c => c !== wand.core);
    const styles = window.MagicCatalog.WAND_STYLES.filter(s => s !== wand.style);
    return { wood: woods[(wand.seed + i * 3) % woods.length], core: cores[((wand.seed >>> 3) + i) % cores.length], style: styles[(wand.seed + i) % styles.length] };
  }

  function presentTrial() {
    const i = state.trial.index;
    const look = trialWandLook(i);
    world.presentTrialWand(i, hex(look.wood.tone), hex(look.core.aura), look.style.id);
    $("choose-trials").innerHTML = [0, 1, 2].map(n => `<span class="cal-pill${n === i ? " active" : n < i ? " done" : ""}">${T(`第 ${n + 1} 支`, `Wand ${n + 1}`)}</span>`).join("");
    $("choose-line").textContent = i === 0
      ? T(`试试这一支：${L(look.wood.name)}，${L(look.core.name)}。`, `Try this one: ${L(look.wood.name)}, ${L(look.core.name)}.`)
      : T(`那……这一支呢？${L(look.wood.name)}，${L(look.core.name)}。`, `Then… this one? ${L(look.wood.name)}, ${L(look.core.name)}.`);
    $("choose-sub").textContent = usePad ? T("握紧魔杖挥一下，或按住中间键画一笔。", "Wave the wand, or hold the middle key and draw a stroke.") : T("挥一下，看看这支魔杖怎样回应你。", "Give it a wave to see how this wand responds.");
    $("btn-try-wand").disabled = false;
    lcd(["魔杖铺", `试第 ${i + 1} 支`, "挥一下魔杖"], ["WAND SHOP", `WAND ${i + 1} OF 3`, "GIVE IT A WAVE"]);
  }

  async function trialWave() {
    if (state.view !== "ceremony" || state.step !== "choosing" || state.trial.busy) return;
    state.trial.busy = true;
    $("btn-try-wand").disabled = true;
    const i = state.trial.index;
    if (!await advance(6 + i)) {
      if (state.step === "choosing") { state.trial.busy = false; $("btn-try-wand").disabled = false; }
      return;
    }
    if (i === 0) {
      world.trialMisfire(i);
      AudioFX.playImpact(true);
      $("choose-line").textContent = T("不不不——绝对不是这一支！", "No, no, no — definitely not that one!");
      $("choose-sub").textContent = T("它一碰到你就乱喷火星。换下一支。", "It spat sparks the moment you touched it. Next one.");
      lcd(["不是这支!", "乱喷火星", ""], ["NOT THIS ONE!", "IT MISFIRED", ""]);
      afterStep(() => { state.trial = { index: 1, busy: false }; presentTrial(); }, 2300, AudioFX.speak("misfire"));
    } else if (i === 1) {
      world.trialFizzle(i);
      AudioFX.playMiss();
      $("choose-line").textContent = T("嗯……也不太对。", "Hmm… not quite either.");
      $("choose-sub").textContent = T("只冒了一缕青烟，它对你没什么反应。", "Just a wisp of smoke — it barely noticed you.");
      lcd(["也不对…", "只冒了青烟", ""], ["HMM... NO", "JUST SMOKE", ""]);
      afterStep(() => { state.trial = { index: 2, busy: false }; presentTrial(); }, 2100, AudioFX.speak("fizzle"));
    } else {
      const wand = state.pendingWand;
      world.trialChosen(hex(wand.core.aura));
      AudioFX.playChime(523, 1.4, "sine", 0.045);
      $("choose-line").textContent = T("是魔杖选择巫师，它选中了你", "It is the wand that chooses the wizard. And it has chosen you.");
      $("choose-sub").textContent = L(wand.style.tier) + " · " + L(wand.style.name) + " · " + L(wand.style.detail);
      setHud(L(wand.core.reason));
      lcd(["魔杖选中了你", wand.wood.name.zh, wand.core.name.zh], ["THE WAND CHOSE YOU", wand.wood.name.en.toUpperCase(), wand.core.name.en.toUpperCase()], 4000);
      afterStep(() => {
        applyWand(state.pendingWand, false);
        persist();
        startHouse();
      }, 4100, AudioFX.speak("wand-chose-you"), 9000);
    }
  }

  $("btn-try-wand").addEventListener("click", () => {
    AudioFX.unlock();
    trialWave();
  });

  function applyWand(wand, announce) {
    state.wand = wand;
    if (!announce) return;
    $("wand-title").textContent = L(wand.style.name) + " · " + L(wand.style.tier);
    $("wand-spec").textContent = L(wand.title) + " · " + L(wand.spec);
    $("wand-persona").textContent = L(wand.style.detail) + " " + L(wand.summary);
    [["power", "stat-power"], ["precision", "stat-prec"], ["affinity", "stat-aff"]].forEach(([k, id]) => {
      $(id).style.width = `${wand.stats[k]}%`;
      $(`${id}-v`).textContent = wand.stats[k];
    });
  }

  function showCert() {
    if (!record || record.stage !== 10) return;
    applyWand(state.wand || state.pendingWand, true);
    const h = state.house;
    $("cert-house").innerHTML = `<span class="house-swatch" style="--house:${h.color}"></span><b style="color:${h.color}">${L(h.name)}</b><span class="muted">${L(h.colorName)}</span>`;
    persist();
    state.step = "cert";
    showStep("step-wand-cert");
    setHud(T("入学完成！去决斗俱乐部试试身手", "Enrolled! Try the Duel Club next"));
    world.setCameraMode("wand_reveal");
    world.showRevealedWand(hex(state.wand.wood.tone), hex(state.wand.core.aura), state.wand.style.id);
    world.setHouseGlow(h.hex);
    AudioFX.speak("wood-" + state.wand.wood.id, "core-" + state.wand.coreId);
  }

  // ---------- Lesson 4: the wizard picks a house with the wand ----------
  function setHouse(house) {
    state.house = house;
    overlay.pointer.color = house.color;
    if (world?.wiz1) world.wiz1.sash.material.color.setHex(house.hex);
  }

  function padSN(link = pad1) {
    const match = link.connected && /^Passport-([a-f0-9]{4})$/i.exec(link.name);
    return match ? "Passport-" + match[1].toUpperCase() : null;
  }

  function startHouse() {
    if (record?.stage !== 9) return;
    switchView("ceremony", true);
    state.step = "house";
    state.houseBusy = false;
    resetHold(false);
    const mine = tally.houseOf(padSN());
    const lean = state.wand?.house || HOUSES[0];
    state.houseHover = Math.max(0, HOUSES.findIndex(h => h.id === (mine || lean.id)));
    overlay.guideSpellId = null;
    showStep("step-house");
    world.setCameraMode("wand_reveal");
    world.showRevealedWand(hex(state.wand.wood.tone), hex(state.wand.core.aura), state.wand.style.id);
    setHud(usePad ? T("杖尖往左 / 往右指，按住中间键 1 秒确认学院", "Point the tip left or right, then hold the middle key for 1 second") : T("点选一种学院颜色", "Tap a house colour"));
    $("house-sub").textContent = usePad
      ? T(`你的魔杖有点偏向${L(lean.name)}，但选择权在你。杖尖往左、往右指，再按住中间键 1 秒确认。`, `Your wand leans toward ${L(lean.name)}, but the choice is yours. Point left or right, then hold the middle key for 1 second.`)
      : padSN() ? T("点选你喜欢的学院颜色。手柄已连接，这次选择会计入学院人数。", "Tap your house colour. Your connected pad counts towards its house.")
        : T("选一种喜欢的颜色。连接手柄后选择，才会计入学院人数。", "Choose a colour. To add your vote to the house roll, choose with a connected pad.");
    $("house-banners").innerHTML = HOUSES.map((h, i) => `
      <button class="house-banner" data-idx="${i}" style="--house:${h.color}">
        <span class="house-crest">${h.crest}</span>
        <b>${L(h.name)}</b>
        <span class="house-color">${L(h.colorName)}</span>
        <span class="house-motto">${L(h.motto)}</span>
      </button>`).join("");
    document.querySelectorAll(".house-banner").forEach(btn => {
      btn.addEventListener("mouseenter", () => hoverHouse(Number(btn.dataset.idx)));
      btn.addEventListener("click", () => {
        AudioFX.unlock();
        confirmHouse(Number(btn.dataset.idx));
      });
    });
    hoverHouse(state.houseHover, true);
    AudioFX.speak(usePad ? "house-wand" : "house-touch");
  }

  function hoverHouse(idx, force = false) {
    if (!force && idx === state.houseHover) return;
    state.houseHover = idx;
    const h = HOUSES[idx];
    document.querySelectorAll(".house-banner").forEach((b, i) => b.classList.toggle("active", i === idx));
    world.setHouseGlow(h.hex);
    overlay.pointer.color = h.color;
    if (!force) AudioFX.playChime(440 + idx * 110, 0.18, "sine", 0.06);
    lcd(["选择学院", `< ${h.name.zh} >`, "按住中键确认"], ["CHOOSE HOUSE", `< ${h.name.en.toUpperCase()} >`, "HOLD MID TO PICK"]);
  }

  function houseSample(trigger, s) {
    if (state.houseBusy) return;
    // The highlighted house stays put while the middle key is held down.
    if (!trigger) {
      const x = Math.max(0, Math.min(0.999, cursor.x));
      const cand = Math.floor(x * 4);
      if (cand !== state.houseHover) {
        const edge = Math.max(cand, state.houseHover) / 4;
        if (Math.abs(x - edge) > 0.03) hoverHouse(cand);
      }
    }
    if (holdKey(trigger, s)) confirmHouse(state.houseHover);
  }

  async function confirmHouse(idx) {
    if (state.houseBusy) return;
    state.houseBusy = true;
    const h = HOUSES[idx];
    if (!await advance(9, { house: h.id })) { state.houseBusy = false; return; }
    const sn = padSN();
    tally.remember(sn, h.id);
    tally.refresh();
    persist();
    world.houseChosen(h.hex);
    [392, 523, 659, 784].forEach((f, n) => gameClock.setTimeout(() => AudioFX.playChime(f, 0.9, "sine", 0.09), n * 120));
    $("house-sub").textContent = sn
      ? T(`欢迎加入${L(h.name)}！你的设备 ${sn} 已计入学院人数。`, `Welcome to ${L(h.name)}! Device ${sn} now counts for your house.`)
      : T(`欢迎加入${L(h.name)}！（未连接设备，不计入人数）`, `Welcome to ${L(h.name)}! (No device, not counted)`);
    lcd(["欢迎加入", h.name.zh, h.colorName.zh], ["WELCOME TO", h.name.en.toUpperCase(), h.colorName.en.toUpperCase()], 2500);
    renderTally(tally.counts(), h.id);
    afterStep(showCert, 2200, AudioFX.speak("join-" + h.id));
  }

  function renderTally(counts, pulseId) {
    const max = Math.max(...Object.values(counts));
    const mine = state.houseChosen ? state.house.id : null;
    $("tally-cols").innerHTML = HOUSES.map(h => {
      const n = counts[h.id] || 0;
      const fill = Math.max(8, Math.round((n / max) * 92));
      const cls = (h.id === mine ? " mine" : "") + (h.id === pulseId ? " pulse" : "");
      return `<div class="tally-col${cls}" style="--house:${h.color}">
        <div class="tally-count">${n}</div>
        <div class="tally-tube"><div class="tally-fill" style="height:${fill}%"></div></div>
        <div class="tally-name">${L(h.name)}</div>
      </div>`;
    }).join("");
    const sn = padSN();
    $("tally-note").textContent = sn
      ? T(`本机：${sn}${tally.houseOf(sn) ? " · 已入学" : ""}`, `This pad: ${sn}${tally.houseOf(sn) ? " · enrolled" : ""}`)
      : T("每台设备（SN）计一票", "One vote per device (SN)");
  }
  tally.onChange(counts => {
    if (!$("house-tally").classList.contains("hidden")) renderTally(counts);
  });

  $("btn-cert-duel").addEventListener("click", () => openMode("duel"));
  $("btn-cert-practice").addEventListener("click", () => openMode("practice"));
  $("btn-cert-pvp").addEventListener("click", () => openMode("pvp"));

  // ---------- Navigation ----------
  const webHistory = () => parent === window && !window.AndroidMotionPad;
  let sheetKind = "";
  let sheetOpener = null;

  function enterRoom() {
    if (!world) {
      try { world = new window.MagicWorld3D($("world-canvas")); }
      catch (_) {
        $("bt-status").textContent = T("3D 场景未能启动，请开启硬件加速或更新系统 WebView 后重试。", "The 3D scene could not start. Enable hardware acceleration or update Android System WebView and try again.");
        return false;
      }
    }
    if ($("game-room").hidden && webHistory() && !history.state?.magicRoom) {
      history.pushState({ ...history.state, magicRoom: true }, "");
    }
    requestFrame();
    return true;
  }

  function switchView(next, keepStep = false) {
    cancelStep();
    AudioFX.stopVoice();
    cancelStroke();
    state.view = next;
    overlay.hidePointer = next === "duel";
    $("practice-drawer").classList.toggle("hidden", next !== "practice");
    $("duel-select-overlay").classList.toggle("hidden", next !== "duel" || !!state.duel);
    $("duel-hud").classList.toggle("hidden", next !== "duel" || !state.duel);
    $("duel-scores").hidden = next !== "duel" || !state.duel;
    overlay.guideSpellId = null;
    if (next === "ceremony") {
      if (!keepStep) { state.step = "welcome"; showStep("step-welcome"); }
      return;
    }
    showStep(null);
    if (next === "practice") {
      world.setCameraMode("practice");
      overlay.guideOffset = 0.07;
      selectPracticeSpell(state.activeSpellId);
      setHud(castHint());
    } else if (next === "duel") {
      world.setCameraMode("duel");
      world.clearExchange();
      hideDuelOverlay();
      renderRivals();
      setHud(T("选择一位对手", "Pick an opponent"));
      lcd(["决斗俱乐部", "在网页选对手", ""], ["DUELING CLUB", "PICK ON SCREEN", ""]);
    }
  }

  function toLobby(fromHistory = false) {
    closeSheet();
    abandonRoom();
    launchOnPair = false;
    usePad = false;
    cancelDual();
    state.duel = null;
    if (partner.connected || partner.phase === "connecting") partner.close();
    switchView("ceremony");
    refreshLauncher();
    $("btn-connect-wand").focus({ preventScroll: true });
    if (!fromHistory && webHistory() && history.state?.magicRoom) history.back();
  }

  function openSheet(kind) {
    if ($("sheet").open) return;
    cancelDual();
    cancelStroke();
    AudioFX.stopVoice();
    sheetOpener = document.activeElement;
    sheetKind = kind;
    const duel = state.duel;
    if (duel && !duel.finished && duel.kind !== "online") duel.pausedAt = performance.now();
    const titles = {
      guide: T("决斗咒语与手势", "Duel spells and gestures"), bluetooth: T("连接手柄", "Connect pad"),
      device: T("已连接的手柄", "Connected pad"), pause: duel?.kind === "online" ? T("联机对局菜单", "Match menu") : T("决斗暂停", "Duel paused"), audio: T("声音设置", "Audio settings"),
      result: duel?.resultTitle
    };
    $("sheet-title").textContent = titles[kind];
    $("grimoire-grid").hidden = kind !== "guide";
    $("bt-guide-modal").hidden = kind !== "bluetooth";
    $("device-actions").hidden = kind !== "device";
    $("voice-settings").hidden = kind !== "audio";
    if (kind === "audio") updateVoiceSettings();
    $("device-name").textContent = pad1.name;
    $("pause-actions").hidden = kind !== "pause" && kind !== "result";
    $("btn-resume").hidden = kind !== "pause";
    $("btn-rematch").hidden = duel?.kind === "online" || !!(duel?.dual && !partner.connected);
    $("result-detail").hidden = kind !== "result";
    if (kind === "result") $("result-detail").textContent = duel.match.status === "left" ? T("有玩家已离开房间。", "A player left the room.") : $("round-result").textContent;
    if (kind === "guide") renderGrimoire();
    $("sheet").showModal();
    (kind === "pause" ? $("btn-resume") : $("close")).focus();
  }

  function finishSheet() {
    if (!sheetKind) return;
    if (sheetKind === "audio") AudioFX.stopVoice();
    sheetKind = "";
    const duel = state.duel;
    if (duel?.pausedAt != null) {
      delete duel.pausedAt;
      refreshCastButtons(duel);
      prevTime = performance.now();
    }
    sheetOpener?.focus?.({ preventScroll: true });
  }

  function closeSheet() {
    if ($("sheet").open) $("sheet").close();
    finishSheet();
  }

  function back() {
    if ($("sheet").open) { closeSheet(); return true; }
    if ($("game-room").hidden) return false;
    if (state.duel && !state.duel.finished) openSheet("pause");
    else toLobby();
    return true;
  }

  $("room-back").onclick = back;
  window.MagicAcademyBack = back;
  window.addEventListener("popstate", () => { if (!history.state?.magicRoom && !$("game-room").hidden) toLobby(true); });
  document.querySelectorAll("[data-spellbook]").forEach(button => { button.onclick = () => openSheet("guide"); });
  document.querySelectorAll("[data-audio-settings]").forEach(button => {
    button.onclick = () => { AudioFX.unlock(); openSheet("audio"); };
  });
  $("close").onclick = closeSheet;
  $("sheet").addEventListener("close", () => { if (!$("sheet").open) finishSheet(); });
  $("sheet").addEventListener("click", event => {
    if (event.target !== $("sheet")) return;
    const rect = $("sheet").getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeSheet();
  });
  document.addEventListener("click", event => {
    if (event.target.id === "ap-modal-backdrop" && $("sheet").open) closeSheet();
  });
  $("btn-resume").onclick = closeSheet;
  $("btn-exit-room").onclick = () => toLobby();
  $("btn-rematch").onclick = () => { closeSheet(); startDuel(state.duel.rival, state.duel.kind); };

  function refreshLcd() {
    if (state.view === "practice") selectPracticeSpell(state.activeSpellId);
    else if (state.view === "ceremony" && state.step === "lesson") renderLesson(false);
    else if (state.view === "ceremony" && state.step === "choosing" && !state.trial.busy) presentTrial();
    else if (state.view === "ceremony" && state.step === "house") hoverHouse(state.houseHover, true);
    if (!$("house-tally").classList.contains("hidden")) renderTally(tally.counts());
  }

  // ---------- Practice ----------
  function renderSpellList() {
    $("spell-list").innerHTML = "";
    for (const s of SPELLS) {
      const btn = document.createElement("button");
      btn.className = "spell-item" + (state.activeSpellId === s.id ? " active" : "");
      btn.setAttribute("aria-pressed", String(state.activeSpellId === s.id));
      const sealed = state.mastered.has(s.id) ? `<span class="seal-tag">✓</span>` : "";
      btn.innerHTML = `<div class="sname"><span>${s.icon} ${L(s.name)}</span>${sealed}</div><div class="smeta">${L(s.gesture)} · ${L(s.matchup)}</div>`;
      btn.onclick = () => {
        AudioFX.unlock();
        selectPracticeSpell(s.id);
      };
      $("spell-list").appendChild(btn);
    }
  }

  function selectPracticeSpell(id) {
    state.activeSpellId = id;
    const s = byId(id);
    overlay.guideSpellId = id;
    world.setPracticeProp(id);
    $("spot-title").textContent = L(s.spot.title);
    $("spot-prop").textContent = L(s.spot.prop);
    $("spot-hint").textContent = `${L(s.gesture)}${T("：", ": ")}${L(s.hint)} ${T("决斗中：", "In a duel: ")}${L(s.duel)}`;
    $("spot-result").textContent = "";
    $("toggle-guide").textContent = overlay.showGuide ? T("引导：开", "Guide: on") : T("引导：关", "Guide: off");
    $("toggle-guide").setAttribute("aria-pressed", String(overlay.showGuide));
    renderSpellList();
    lcd([s.lcd.zh, s.gesture.zh, "按住中键画咒"], [s.lcd.en, s.gesture.en.toUpperCase(), "HOLD MID + DRAW"]);
  }

  function practiceCast(res) {
    window.MotionGames?.recordPlay?.();
    const s = byId(res.id);
    if (state.activeSpellId !== s.id) selectPracticeSpell(s.id);
    state.mastered.add(s.id);
    renderSpellList();
    world.triggerPractice3D(s.id);
    AudioFX.playSpell(s.id, res.tier);
    AudioFX.callSpell(s.id);
    $("spot-result").textContent = `${tierLabel(res.tier)} ${L(s.spot.success)}`;
    setHud(`${L(s.name)} · ${tierLabel(res.tier)}`);
    lcd([s.lcd.zh, "成功!", `${Math.round(res.score * 100)}%`], [s.lcd.en, "NICE!", `${Math.round(res.score * 100)}%`]);
  }

  $("toggle-guide").addEventListener("click", () => {
    overlay.showGuide = !overlay.showGuide;
    $("toggle-guide").textContent = overlay.showGuide ? T("引导：开", "Guide: on") : T("引导：关", "Guide: off");
    $("toggle-guide").setAttribute("aria-pressed", String(overlay.showGuide));
  });
  $("btn-go-duel").addEventListener("click", () => openMode("duel"));

  // ---------- Spellbook ----------
  function renderGrimoire() {
    $("grimoire-grid").innerHTML = SPELLS.map(s => `
      <article class="grim-entry" style="--spell:${s.color}">
        <div class="grim-head">${guidePath(s.id)}<div><b>${L(s.name)}</b><small>${elementName(s.element)} · ${s.latin}</small></div></div>
        <p>${L(s.gesture)} · ${L(s.hint)}</p><p>${T("决斗中：", "In a duel: ")}${L(s.duel)}</p><p class="grim-matchup">${L(s.matchup)}</p>
      </article>`).join("");
  }

  // ---------- Elemental duels ----------
  let roomLink = null;
  const friend = { name: { zh: "好友", en: "Friend" }, houseId: "grove" };
  const elementName = id => L(E.byId[id].name);
  const rivalHints = {
    dummy: T("按固定顺序出招，还会提前亮出下一招。", "Casts in a fixed order and shows its next spell."),
    sebastian: T("喜欢接相生连招，留意他的上一招。", "Likes to chain spells. Watch his last one."),
    graves: T("常会预判你的连招，对拼时推得很猛。", "Often reads your chains and pushes hard in a clash.")
  };

  function renderRivals() {
    $("rival-list").replaceChildren();
    for (const r of AI_RIVALS) {
      const btn = document.createElement("button");
      btn.className = "box-pick";
      btn.style.setProperty("--house", houseById(r.houseId).color);
      btn.innerHTML = "<b>" + L(r.name) + '</b><span class="rival-meta">' + rivalHints[r.id] + "</span>";
      btn.onclick = () => { AudioFX.unlock(); startDuel(r, "ai"); };
      $("rival-list").appendChild(btn);
    }
    renderEntry();
  }

  function renderEntry(message = "") {
    const multiplayer = mode === "pvp";
    const waiting = roomLink?.data?.status === "waiting";
    $("friends-heading").hidden = !multiplayer;
    $("room-entry").hidden = !multiplayer || waiting;
    $("room-wait").hidden = !waiting;
    $("duel-alternatives").hidden = multiplayer;
    $("btn-pvp-local").hidden = !multiplayer || !!roomLink;
    $("btn-pvp-local").disabled = partner.connected || partner.phase === "connecting";
    $("btn-pvp-local").textContent = usePad ? T("连接 2 号魔杖 · 同屏决斗", "Connect wand 2 · Same screen")
      : T("同屏试玩 · 双人点选", "Same screen · Tap to play");
    $("local-hint").hidden = !multiplayer || !!roomLink;
    $("local-hint").textContent = usePad ? T("同屏时各握一支已入学的魔杖，按住中间键画咒，松开施法。", "Use two enrolled wands. Each wizard holds the middle key, draws a spell and releases.")
      : T("想用两支魔杖？回到大厅，先连接 1 号魔杖。", "For two wands, connect wand 1 in the lobby first.");
    const previous = window.MagicDuelRoom.saved();
    $("room-resume").hidden = !previous || !!roomLink;
    if (previous) $("room-resume").textContent = T("回到房间 ", "Rejoin room ") + previous.code;
    $("room-create").disabled = $("room-join").disabled = !!roomLink;
    if (waiting) $("room-number").textContent = roomLink.code;
    $("room-message").textContent = message;
  }

  function roomError(err, entering) {
    if (err.status === 403) return T("请确认这个账号能进入当前区服的体感专区，然后重新开房或加入。", "Check your access to this region’s Motion zone, then create or join a room again.");
    if (err.status === 409) return T("这个房间已经有两人了，或已经结束。请换一个房间码。", "That room is full or has ended. Try another code.");
    if (err.status === 410 || (err.status === 404 && !entering)) return T("房间已关闭，请重新开房。", "The room has closed. Please create a new one.");
    if (err.status === 404 && entering === "join") return T("没有找到这个房间，请核对六位数字和区服。", "Room not found. Check the six digits and your region.");
    return entering ? T("连接不上联机服务。请检查网络后重试，也可以先挑战学院对手。", "Couldn't reach the room server. Check your connection and try again, or play an academy rival.")
      : T("正在重新连接，已提交的招式会保留。", "Reconnecting. Your committed spell will be kept.");
  }

  function abandonRoom() {
    const link = roomLink;
    roomLink = null;
    link?.leave();
  }

  async function enterDuelRoom(action) {
    if (roomLink || partner.connected || partner.phase === "connecting") return;
    AudioFX.unlock();
    const old = action === "resume" ? window.MagicDuelRoom.saved() : null;
    if (action === "resume" && !old) { renderEntry(); return; }
    const link = new window.MagicDuelRoom(data => {
      if (roomLink !== link) return;
      if (data.status === "waiting") {
        if ($("room-wait").hidden) {
          renderEntry(T("等朋友输入房间码…", "Waiting for your friend…"));
          lcd(["好友房间", data.code, "等待加入"], ["ROOM CODE", data.code, "WAITING"]);
        } else if ($("room-message").dataset.retry) renderEntry(T("等朋友输入房间码…", "Waiting for your friend…"));
        delete $("room-message").dataset.retry;
      } else if (!state.duel) {
        startDuel(friend, "online", data, data.seat);
      } else {
        const d = state.duel;
        if (data.version !== d.match.version || d.connectionError || d.sending) {
          d.connectionError = false;
          d.sending = !!link.pending;
          showMatch(d, data);
        }
      }
    }, (err, terminal) => {
      if (roomLink !== link) return;
      const msg = roomError(err, false);
      if (terminal) {
        roomLink = null;
        closeSheet();
        state.duel = null;
        switchView("duel");
        renderEntry(msg);
      } else if (state.duel) {
        state.duel.connectionError = true;
        setHud(msg);
      } else {
        $("room-message").dataset.retry = "1";
        renderEntry(msg);
      }
    }, old);
    roomLink = link;
    renderEntry(T("连接房间中…", "Connecting to the room…"));
    try {
      const entry = { house: state.house.id };
      if (record?.stage === 10) Object.assign(entry, { sn: record.sn, wood: state.wand.wood.id, core: state.wand.coreId });
      await link.enter(action, entry, $("room-code").value);
    } catch (err) {
      if (roomLink !== link) return;
      if (old && [403, 404, 410].includes(err.status)) link.forget();
      roomLink = null;
      renderEntry(roomError(err, action));
    }
  }

  $("room-create").onclick = () => enterDuelRoom("create");
  $("room-join-form").onsubmit = event => { event.preventDefault(); enterDuelRoom("join"); };
  $("room-resume").onclick = () => enterDuelRoom("resume");
  $("room-cancel").onclick = () => { abandonRoom(); renderEntry(); };
  const partner = new window.MagicWandPad(1, {
    onState(link) {
      if (link.connected) {
        void startPair();
        return;
      }
      if (state.duel?.dual && state.duel.finished) {
        $("btn-rematch").hidden = true;
      } else if (state.duel?.dual) {
        toLobby();
        $("bt-status").textContent = T("2 号魔杖断开，请重新连接后开始双人 PK。", "Wand 2 disconnected. Reconnect it to play again.");
      } else if (state.view === "duel" && !state.duel && !roomLink) {
        $("room-message").textContent = link.message;
        $("btn-pvp-local").disabled = link.phase === "connecting";
      }
    },
    onSample(sample) { dualSample(2, sample); }
  });

  function cancelDual() {
    for (const input of state.duel?.inputs || []) {
      gameClock.clearTimeout(input.release);
      input.points = [];
      input.release = null;
      input.held = false;
    }
  }

  function dualSample(side, sample) {
    const duel = state.duel;
    if (!duel?.dual || duel.finished || duel.pausedAt != null || $("sheet").open) return;
    const input = duel.inputs[side - 1];
    const link = side === 1 ? pad1 : partner;
    const held = Boolean(sample.keys & KEY_MIDDLE);
    const fresh = held && !input.held;
    input.held = held;
    if (!sample.valid) {
      input.points = [];
      return;
    }
    if (duel.clashLive) {
      input.energy += Math.max(0, sample.shakeEnergy - 5) * .022;
      const pushes = Math.floor(input.energy);
      if (pushes) {
        input.energy -= pushes;
        clashPush(side, pushes);
      }
      return;
    }
    input.energy = 0;
    if (!canPlay(duel, side)) return;
    if ((sample.keys & KEY_TOP) && !(sample.prevKeys & KEY_TOP) && !held) {
      input.calibration.setCenter(sample);
      try { localStorage.setItem(GRIP_KEY + padSN(link), JSON.stringify(input.calibration.toJSON())); } catch (_) {}
      link.displayLines(T(["已居中", "中键画咒", ""], ["CENTERED", "HOLD MID + CAST", ""]));
    }
    const status = $("p" + side + "-status");
    if (held) {
      if (fresh && !input.release) {
        input.start = performance.now();
        input.points = [];
      }
      gameClock.clearTimeout(input.release);
      input.release = null;
      if (performance.now() - input.start > MAX_STROKE_MS) {
        input.points = [];
        status.textContent = T("松开再画", "Release and retry");
        return;
      }
      input.points.push(input.calibration.tilt(sample));
      status.textContent = T("正在施法…", "Casting…");
    } else if (input.points.length && !input.release) {
      input.release = gameClock.setTimeout(() => {
        input.release = null;
        if (state.duel !== duel || !canPlay(duel, side)) return;
        const result = recognize(input.points, null, { minSize: minSize("pad") });
        input.points = [];
        if (result?.matched) castDuelSpell(side, result.id);
        else {
          status.textContent = T("再挥一次", "Try again");
          link.displayLines(T(["没认出来", "再挥一次", ""], ["TRY AGAIN", "HOLD MID + CAST", ""]));
        }
      }, 90);
    }
  }

  const localFriend = { ...friend, name: { zh: "2 号巫师", en: "Wizard 2" } };
  $("btn-pvp-local").onclick = async () => {
    AudioFX.unlock();
    if (!usePad) return startDuel(localFriend, "local");
    if (!pad1.connected || !pad1.dual) {
      $("room-message").textContent = T("请先连接支持双轴的 1 号手柄。", "Connect a dual-axis pad for Wizard 1 first.");
      return;
    }
    const button = $("btn-pvp-local");
    button.disabled = true;
    await partner.pair();
  };

  async function startPair() {
    const button = $("btn-pvp-local");
    try {
      if (!partner.connected || roomLink || state.view !== "duel") return;
      const sn = padSN(partner);
      if (!sn || sn === padSN() || !partner.dual) {
        return partner.close(T("请选择另一支支持双轴的魔杖。", "Select a different dual-axis wand."));
      }
      const generation = partner.generation;
      $("room-message").textContent = T("正在读取 2 号魔杖…", "Loading wand 2…");
      const data = await window.MagicEnrolment.update(sn, "open");
      if (!partner.connected || generation !== partner.generation || !pad1.connected || roomLink || state.view !== "duel") return;
      if (data.stage !== 10) {
        return partner.close(T("2 号魔杖还没入学，请先在大厅单独连接它完成入学。", "Connect wand 2 on its own in the lobby to complete enrolment first."));
      }
      const wand = chooseWand(buildProfile(data.lessons), sn, data.legacySeed);
      let grip;
      try { grip = JSON.parse(localStorage.getItem(GRIP_KEY + sn)); } catch (_) {}
      startDuel({ ...localFriend, houseId: data.house, calibration: new WandCalibration(grip?.calibrated ? grip : null),
        wand: { form: wand.style.id, wood: wand.wood.id, core: wand.coreId } }, "local");
    } catch {
      if (partner.connected) partner.close(enrolUnavailable());
    } finally {
      button.disabled = false;
    }
  }

  $("btn-duel-exit").onclick = () => {
    closeSheet();
    abandonRoom();
    cancelDual();
    state.duel = null;
    if (partner.connected) partner.close();
    switchView("duel");
  };

  function startDuel(rival, kind, match = E.initial([state.house.id, rival.houseId]), seat = 0) {
    cancelStroke();
    const seen = match.last?.round || 0;
    const dual = kind === "local" && !!rival.calibration;
    const inputs = dual ? [state.calibration, rival.calibration].map(calibration =>
      ({ calibration, points: [], held: false, start: 0, release: null, energy: 0 })) : [];
    const d = { kind, rival, seat, match, dual, inputs, finished: false, choices: [null, null], sending: false,
      revealedRound: seen, resolvedRound: seen, anim: null, clashLive: null, hpShown: [...match.hp] };
    state.duel = d;
    if (kind === "ai") d.choices[1] = E.aiMove(rival.id, match);
    world.wiz1.sash.material.color.setHex(houseById(match.houses[seat]).hex);
    world.wiz2.sash.material.color.setHex(houseById(match.houses[1-seat]).hex);
    const own = state.wand;
    world.equipWand(world.wiz1, match.wands?.[seat] || { form: own?.style.id || "reed", wood: own?.wood.id || "walnut", core: own?.coreId || "stupefy" });
    const rivalForm = kind === "ai" ? ({ dummy: "reed", sebastian: "thorn", graves: "crescent" })[rival.id] : "reed";
    world.equipWand(world.wiz2, match.wands?.[1-seat] || rival.wand || { form: rivalForm, wood: "oak", core: "protego" });
    world.clearExchange();
    hideDuelOverlay();
    $("clash-meter").style.setProperty("--me", houseById(match.houses[seat]).color);
    $("clash-meter").style.setProperty("--them", houseById(match.houses[1 - seat]).color);
    $("duel-select-overlay").classList.add("hidden");
    $("duel-hud").classList.remove("hidden");
    $("duel-scores").hidden = false;
    $("room-desk").scrollTop = 0;
    $("room-back").textContent = kind === "online" ? T("对局菜单", "Match menu") : T("暂停", "Pause");
    $("p1-name").textContent = kind === "local" ? T("1 号巫师", "Wizard 1") : T("你", "You");
    $("p2-name").textContent = L(rival.name);
    $("round-result").textContent = "";
    $("p2-controls").hidden = kind !== "local" || dual;
    $("p2-hint").textContent = T("2 号巫师 · 点选试玩", "Wizard 2 · Tap a spell");
    $("duel-bottom").replaceChildren();
    if (kind === "local" && !dual) SPELLS.forEach(s => {
      const btn = document.createElement("button");
      btn.className = "quick-spell";
      btn.dataset.spell = s.id;
      btn.textContent = L(s.name);
      btn.onclick = () => { AudioFX.unlock(); castDuelSpell(2, s.id); };
      $("duel-bottom").appendChild(btn);
    });
    // Spell name first: the same names as in the lessons, then the gesture and what it beats.
    $("gesture-rail-list").innerHTML = SPELLS.map(s =>
      '<button class="rail-item" data-spell="' + s.id + '" style="--spell:' + s.color + '">' + guidePath(s.id, 46) +
      '<span class="rail-text"><span class="rail-name">' + L(s.name) +
      '</span><span class="rail-gesture">' + L(s.gesture) + ' · ' + elementName(s.element) + '</span><span class="rail-effect">' + L(s.matchup) + '</span></span></button>').join("");
    AudioFX.speak("duel");
    showMatch(d, match);
  }

  $("gesture-rail-list").onclick = event => {
    const btn = event.target.closest("button[data-spell]");
    if (btn && !state.duel?.dual) { AudioFX.unlock(); castDuelSpell(1, btn.dataset.spell); }
  };

  function canPlay(d, side) {
    if (!d || d.finished || d.pausedAt != null || d.anim || d.match.clash || d.match.status !== "playing") return false;
    if (side === 2) return d.kind === "local" && !d.choices[1];
    return !d.choices[0] && !d.sending && !d.match.ready[d.seat] && !d.connectionError;
  }

  function castDuelSpell(side, spellId) {
    const d = state.duel;
    if (!canPlay(d, side) || !E.bySpell[spellId]) return;
    window.MotionGames?.recordPlay?.();
    const move = E.bySpell[spellId].id;
    AudioFX.playChime(side === 2 ? 494 : 587, 0.22, "triangle", 0.07);
    if (d.kind === "online") {
      d.sending = true;
      roomLink.cast(move, d.match.round);
      showMatch(d, d.match);
      return;
    }
    d.choices[side - 1] = move;
    if (d.choices.every(Boolean)) {
      const next = E.resolve(d.match, d.choices);
      d.choices = [null, null];
      showMatch(d, next);
    } else {
      d.match = { ...d.match, ready: d.match.ready.map((ready, i) => ready || i === side - 1) };
      showMatch(d, d.match);
    }
  }

  const spellOf = element => spellName(E.byId[element].spell);
  const VERBS = { metal: ["击穿了", "pierces"], fire: ["熔断了", "melts"], earth: ["压碎了", "crushes"], water: ["浇灭了", "douses"], wood: ["反弹了", "throws back"] };
  // Where the clash halo sits: 0 = against my wizard, 1 = against the opponent.
  const clashPos = power => 0.5 + 0.42 * Math.max(-1, Math.min(1, (power[0] - power[1]) / E.CLASH_DECISIVE));

  // Everything is told in spell names, the same ones the lessons teach.
  function describe(d, last) {
    const me = d.seat, them = 1 - me;
    const mine = last.moves[me], foe = last.moves[them];
    const local = d.kind === "local";
    const who = local ? [T("1 号", "Wizard 1"), T("2 号", "Wizard 2")] : [T("你", "You"), T("对手", "Your rival")];
    const whoMid = local ? [T("1 号", "wizard 1"), T("2 号", "wizard 2")] : [T("你", "you"), T("对手", "your rival")];
    const own = local ? [T("1 号的", "Wizard 1's "), T("2 号的", "Wizard 2's ")] : [T("你的", "Your "), T("对手的", "Your rival's ")];
    const ownMid = local ? [T("1 号的", "wizard 1's "), T("2 号的", "wizard 2's ")] : [T("你的", "your "), T("对手的", "your rival's ")];
    const q = el => T("「" + spellOf(el) + "」", spellOf(el));
    const dealt = [last.damage[me], last.damage[them]];
    const boosted = [last.boosted[me], last.boosted[them]];
    const chain = i => (boosted[i] ? T("（含相生 +1）", " (chain +1)") : "");
    const losses = [];
    if (dealt[1]) losses.push(who[0] + " −" + dealt[1] + chain(1));
    if (dealt[0]) losses.push(who[1] + " −" + dealt[0] + chain(0));
    const loss = losses.join(T("，", ", ")) || T("双方无伤", "No damage");
    const rel = last.clash ? "clash" : E.relation(mine, foe);
    let banner, story, beat = "";
    if (rel === "clash") {
      const w = dealt[0] > dealt[1] ? 0 : dealt[1] > dealt[0] ? 1 : -1;
      banner = w < 0 ? T("势均力敌，光环散了", "Dead even — the halo fades") : T(who[w] + "赢下对拼！", who[w] + " won the clash!");
      story = T("同招对拼" + q(mine) + "，", spellOf(mine) + " clash: ") + (w < 0 ? T("势均力敌", "dead even") : T(who[w] + "推得更猛", whoMid[w] + " pushed harder"));
      beat = T("同招对拼", "Same spell");
    } else if (rel === "block" || rel === "blocked") {
      const sh = rel === "block" ? 0 : 1, attack = sh ? mine : foe;
      banner = T("「星盾术」挡住了" + q(attack), "Starshield blocks " + spellOf(attack));
      story = T(own[sh] + "「星盾术」挡住了" + ownMid[1 - sh] + q(attack), own[sh] + "Starshield blocks " + ownMid[1 - sh] + spellOf(attack));
    } else if (rel === "trade") {
      banner = T("互相命中", "Both spells hit");
      story = T(q(mine) + "和" + q(foe) + "互相命中", spellOf(mine) + " and " + spellOf(foe) + " both hit");
    } else {
      const w = ["counter", "pierce", "reflect"].includes(rel) ? 0 : 1;
      const win = w ? foe : mine, lose = w ? mine : foe;
      const [zh, en] = VERBS[win];
      banner = T(q(win) + zh + q(lose), spellOf(win) + " " + en + " " + spellOf(lose));
      story = T(own[w] + q(win) + zh + ownMid[1 - w] + q(lose), own[w] + spellOf(win) + " " + en + " " + ownMid[1 - w] + spellOf(lose));
      beat = T(elementName(win) + "克" + elementName(lose), elementName(win) + " beats " + elementName(lose));
    }
    return {
      banner, good: Math.sign(dealt[0] - dealt[1]),
      sub: [beat, loss].filter(Boolean).join(" · "),
      report: T("第 " + last.round + " 回合 · ", "Round " + last.round + " · ") + story + (beat ? T("（" + beat + "）", " (" + beat + ")") : "") + T("。", ". ") + loss + T("。", ".")
    };
  }

  function hideDuelOverlay() {
    $("duel-banner").hidden = true;
    $("clash-meter").hidden = true;
    $("dmg-layer").replaceChildren();
  }

  function showBanner(moves) {
    const banner = $("duel-banner");
    banner.hidden = false;
    banner.classList.remove("fade", "good", "bad");
    moves.forEach((id, i) => {
      const el = $(i ? "banner-them" : "banner-me");
      el.textContent = L(byId(id).name);
      el.style.color = byId(id).color;
    });
    $("banner-main").textContent = moves[0] === moves[1] ? T("同招相撞！", "Same spell!") : "";
    $("banner-sub").textContent = "";
  }

  function showOutcome(d, last) {
    const o = describe(d, last);
    $("banner-main").textContent = o.banner;
    $("banner-sub").textContent = o.sub;
    $("duel-banner").classList.toggle("good", o.good > 0);
    $("duel-banner").classList.toggle("bad", o.good < 0);
  }

  function popDamage(side, n) {
    if (!n) return;
    const p = world.project(side);
    const el = document.createElement("span");
    el.className = "dmg-pop" + (side ? "" : " mine");
    el.textContent = "−" + n;
    el.style.left = (p.x * 100).toFixed(1) + "%";
    el.style.top = (p.y * 100).toFixed(1) + "%";
    $("dmg-layer").appendChild(el);
    gameClock.setTimeout(() => el.remove(), 1300);
  }

  // Both spells fly at once. A clash reveal waits for the pushes; anything else plays straight through.
  function startReveal(d, seatMoves, round, clash) {
    const me = d.seat, them = 1 - me;
    const last = d.match.last;
    d.hpShown = d.match.hp.map((hp, seat) => (last?.round === round ? Math.min(E.HP, hp + last.damage[1 - seat]) : hp));
    const moves = [seatMoves[me], seatMoves[them]].map(el => E.byId[el].spell);
    const spec = {
      moves, colors: [me, them].map(seat => houseById(d.match.houses[seat]).hex),
      clash: clash ? { pos: 0.5, winner: null, endT: null } : null,
      onEvent: e => onExchangeEvent(d, e)
    };
    d.anim = { spec, t: 0, round, clash, outcomeShown: false };
    cancelDual();
    d.clashLive = clash ? {
      round, power: [0, 0], t: 0, acc: 0, aiAcc: 0, remainingMs: E.CLASH_MS, syncedAt: performance.now(),
      ai: d.kind === "ai" ? E.AI_PUSH[d.rival.id] * (0.85 + Math.random() * 0.3) : 0
    } : null;
    world.setCharge(0, false);
    world.setCharge(1, false);
    cancelStroke();
    showBanner(moves);
    AudioFX.playSpell(moves[0]);
    AudioFX.callSpell(moves[0]);
  }

  function endClash(d, last) {
    const anim = d.anim;
    d.clashLive = null;
    $("clash-meter").hidden = true;
    if (!anim?.clash || anim.round !== last.round) return;
    const me = d.seat;
    const winner = last.damage[me] > last.damage[1 - me] ? 0 : last.damage[1 - me] > last.damage[me] ? 1 : -1;
    Object.assign(anim.spec.clash, {
      pos: clashPos([last.power[me], last.power[1 - me]]), winner,
      endT: anim.t < CLASH_LOCK ? CLASH_LOCK + 0.8 : anim.t
    });
  }

  function onExchangeEvent(d, e) {
    if (state.duel !== d || !d.anim) return;
    if (e.kind === "lock") {
      $("banner-main").textContent = usePad ? T("同招相撞！快挥魔杖！", "Same spell! Wave your wand!")
        : T("同招相撞！连点推光环！", "Same spell! Tap to push!");
      $("banner-sub").textContent = usePad ? T("挥得越快，光环推得越远", "The faster you wave, the further it goes")
        : T("连点画面，把光环推向对手", "Tap the arena fast to push the halo");
      AudioFX.speak("clash");
      AudioFX.playImpact(true);
      lcd(["光环对拼!", "快挥魔杖!", ""], ["CLASH!", "WAVE THE WAND!", ""]);
      if (d.dual) partner.displayLines(T(["光环对拼!", "快挥魔杖!", ""], ["CLASH!", "WAVE THE WAND!", ""]));
      renderDuelPanel(d);
      return;
    }
    if (e.kind === "done") return finishReveal(d);
    const last = d.match.last;
    if (!last || last.round !== d.anim.round) return;
    if (!d.anim.outcomeShown) {
      d.anim.outcomeShown = true;
      showOutcome(d, last);
    }
    if (e.kind === "hit") {
      const seat = e.side === 0 ? d.seat : 1 - d.seat;
      const dealt = last.damage[1 - seat];
      d.hpShown[seat] = Math.max(0, d.hpShown[seat] - dealt);
      popDamage(e.side, dealt);
      AudioFX.playImpact(true);
      renderDuelPanel(d);
      const fighter = $(e.side ? "p2-hp-bar" : "p1-hp-bar").closest(".fighter");
      fighter.classList.remove("hit");
      void fighter.offsetWidth;
      fighter.classList.add("hit");
    } else AudioFX.playImpact(false);
  }

  function finishReveal(d) {
    const anim = d.anim;
    d.anim = null;
    world.clearExchange();
    d.hpShown = [...d.match.hp];
    const last = d.match.last;
    if (last?.round === anim.round) {
      if (!anim.outcomeShown) showOutcome(d, last);
      $("round-result").textContent = describe(d, last).report;
    }
    $("duel-banner").classList.add("fade");
    if (d.kind === "ai" && d.match.status === "playing") d.choices[1] = E.aiMove(d.rival.id, d.match);
    renderDuelPanel(d);
  }

  function showMatch(d, match) {
    const me = d.seat, them = 1 - me;
    d.match = match;
    if (match.status === "left") {
      d.anim = d.clashLive = null;
      world.clearExchange();
      hideDuelOverlay();
    }
    if (match.clash && match.clash.round > d.revealedRound) {
      d.revealedRound = match.clash.round;
      startReveal(d, match.clash.moves, match.clash.round, true);
    }
    const live = d.clashLive;
    if (d.kind === "online" && match.clash && live?.round === match.clash.round) {
      live.power[0] = Math.max(live.power[0], match.clash.power[me]);
      live.power[1] = Math.max(live.power[1], match.clash.power[them]);
      live.remainingMs = match.clash.remainingMs;
      live.syncedAt = performance.now();
    }
    const last = match.last;
    if (last && last.round > d.resolvedRound) {
      d.resolvedRound = last.round;
      if (last.round > d.revealedRound) {
        d.revealedRound = last.round;
        startReveal(d, last.moves, last.round, last.clash);
      }
      if (last.clash) endClash(d, last);
    }
    renderDuelPanel(d);
  }

  function renderDuelPanel(d) {
    const match = d.match, me = d.seat, them = 1 - me;
    const ended = match.status === "left" || match.status === "finished";
    const busy = !!d.anim;
    const round = d.anim?.round ?? match.round;
    $("duel-round").textContent = T("第 " + round + " 回合", "Round " + round);
    const chainEl = !d.dual && match.last ? E.next(match.last.moves[me]) : null;
    const preview = d.kind === "ai" && d.rival.id === "dummy" && d.choices[1] && !ended
      ? T("阿木准备出「" + spellOf(d.choices[1]) + "」。", "Timber is preparing " + spellOf(d.choices[1]) + ". ") : "";
    document.querySelectorAll(".rail-item").forEach(button => {
      const chained = !busy && !ended && E.bySpell[button.dataset.spell].id === chainEl;
      button.classList.toggle("chained", chained);
    });
    $("duel-hint").textContent = busy || ended ? "" : preview + (chainEl
      ? T("这招接「" + spellOf(chainEl) + "」，命中多伤 1 点。", "Follow up with " + spellOf(chainEl) + " for 1 extra damage.")
      : T("克制对方伤 3 点；同招相撞要对拼。", "A counter deals 3. The same spell starts a clash."));
    for (const [key, i] of [["p1", me], ["p2", them]]) {
      $(key + "-hp-text").textContent = d.hpShown[i] + " / " + E.HP;
      $(key + "-hp-bar").style.width = (d.hpShown[i] / E.HP) * 100 + "%";
      const locked = match.ready[i] || (i === me && d.sending);
      $(key + "-status").textContent = locked && !busy ? T("已锁招", "Locked in")
        : busy ? spellName(d.anim.spec.moves[i === me ? 0 : 1])
          : match.last ? T("上一招 · ", "Last · ") + spellOf(match.last.moves[i]) : T("待出招", "Choosing");
    }
    if (!busy) {
      world.setCharge(0, d.sending || match.ready[me]);
      world.setCharge(1, match.ready[them]);
    }
    refreshCastButtons(d);
    if (ended) {
      if (!busy) finishDuel(d);
      return;
    }
    if (d.clashLive) {
      setHud(usePad ? T("同招对拼！快速挥动魔杖，把光环推过去", "Clash! Wave the wand fast to push the halo")
        : touch ? T("同招对拼！连点画面，把光环推过去", "Clash! Tap the arena fast to push the halo")
          : T("同招对拼！连点画面或狂按空格键", "Clash! Click the arena or tap Space fast"), true);
      return;
    }
    if (busy) {
      setHud(d.anim.outcomeShown ? describe(d, match.last).report : T("亮招！", "Spells revealed!"), true);
      return;
    }
    if (d.dual) {
      [pad1, partner].forEach((link, index) => {
        const ready = match.ready[index];
        const next = match.last && byId(E.byId[E.next(match.last.moves[index])].spell).lcd;
        link.displayLines(T([index + 1 + "号巫师", ready ? "已锁招" : "中键画咒", next ? "接" + next.zh + "+1" : "上键居中"],
          ["WIZARD " + (index + 1), ready ? "LOCKED" : "HOLD MID + CAST", next ? "+1 " + next.en : "TOP: CENTER"]));
      });
      setHud(T("各自按住中间键画咒，松开锁招 · 按上键重新居中", "Both wizards: hold the middle key to draw, release to lock. Tap the top key to center."));
      return;
    }
    const locked = d.sending || match.ready[me];
    setHud(locked ? T("招式已锁定，等待对方亮招…", "Spell locked. Waiting for your opponent…") :
      usePad ? castHint() : T("画手势或点选招式，双方选好后同时亮招", "Draw a gesture or tap a spell. Both reveal together."));
    const chainLcd = chainEl ? byId(E.byId[chainEl].spell).lcd : null;
    lcd(["第" + match.round + "回合", locked ? "已锁招" : "按住中键出招", chainLcd ? "接" + chainLcd.zh + "+1" : "五行决斗"],
      ["ROUND " + match.round, locked ? "SPELL LOCKED" : "HOLD MID + CAST", chainLcd ? "+1 " + chainLcd.en : "ELEMENTAL DUEL"]);
  }

  function finishDuel(d) {
    if (d.finished) return;
    const match = d.match, me = d.seat;
    d.finished = true;
    world.setCharge(0, false);
    world.setCharge(1, false);
    const win = match.winner === me, draw = match.winner < 0;
    d.resultTitle = draw ? T("平局", "Draw") : win ? T("决斗胜利", "Duel won") : T("决斗惜败", "Duel lost");
    if (d.kind === "local" && !draw) d.resultTitle = T((match.winner + 1) + " 号巫师获胜", "Wizard " + (match.winner + 1) + " wins");
    if (d.dual) partner.displayLines([d.resultTitle, "", ""]);
    if (match.status === "left") d.resultTitle = T("对局结束", "Match ended");
    const summary = match.status === "left" ? T("有玩家已离开房间", "A player left the room") : d.resultTitle;
    setHud(summary);
    lcd([summary, "五行决斗", ""], [match.status === "left" ? "ROOM CLOSED" : draw ? "DRAW" : win ? "VICTORY" : "DEFEATED", "ELEMENTAL DUEL", ""]);
    $("room-back").textContent = T("← 大厅", "← Lobby");
    if ($("sheet").open) closeSheet();
    openSheet("result");
    if (!draw && match.status === "finished" && d.kind !== "local") AudioFX.speak(win ? "victory" : "defeat");
  }

  // Every push source is capped at the same rate the server allows.
  function clashPush(side, n = 1) {
    const d = state.duel, live = d?.clashLive;
    if (!live || d.pausedAt != null || !d.anim || d.anim.t < CLASH_LOCK || d.anim.spec.clash?.endT != null) return false;
    const i = side === 2 ? 1 : 0;
    if (i === 1 && d.kind !== "local") return false;
    live.power[i] = Math.min(Math.floor(live.t * E.CLASH_RATE) + 3, live.power[i] + n);
    return true;
  }

  function stepClash(d, live, dt) {
    if (d.anim.t < CLASH_LOCK) return;
    live.t += dt;
    if (d.kind === "ai") {
      live.aiAcc += live.ai * dt;
      live.power[1] = Math.min(Math.floor(live.t * E.CLASH_RATE) + 3, Math.floor(live.aiAcc));
    }
    const cl = d.anim.spec.clash;
    cl.pos += (clashPos(live.power) - cl.pos) * Math.min(1, dt * 8);
    const meter = $("clash-meter");
    meter.hidden = false;
    meter.style.setProperty("--pos", (cl.pos * 100).toFixed(1) + "%");
    const left = d.kind === "online" ? Math.max(0, live.remainingMs - (performance.now() - live.syncedAt)) : Math.max(0, E.CLASH_MS - live.t * 1000);
    $("clash-time").textContent = (left / 1000).toFixed(1) + "s";
    $("clash-score").textContent = live.power[0] + " : " + live.power[1];
    $("clash-p2").hidden = d.kind !== "local" || d.dual;
    if (d.kind === "online") {
      roomLink?.push(live.power[0]);
      return;
    }
    if (live.t * 1000 >= E.CLASH_MS || Math.abs(live.power[0] - live.power[1]) >= E.CLASH_DECISIVE) {
      showMatch(d, E.settleClash(d.match, [...live.power]));
    }
  }

  function refreshCastButtons(d) {
    document.querySelectorAll("#duel-hud [data-spell]").forEach(btn => {
      btn.disabled = d.dual || !canPlay(d, btn.classList.contains("quick-spell") ? 2 : 1);
    });
  }

  function stepDuel(dt) {
    const d = state.duel;
    if (!d?.anim || d.pausedAt != null) return;
    const anim = d.anim;
    anim.t += dt;
    if (d.clashLive && anim.spec.clash?.endT == null) stepClash(d, d.clashLive, dt);
    if (d.anim === anim) world.renderExchange(anim.spec, anim.t);
  }

  // ---------- Mouse / touch ----------
  const trail = $("trail-canvas");
  let pointerId = null;
  function canvasNorm(e) {
    const r = trail.getBoundingClientRect();
    return { x: Math.max(0.02, Math.min(0.98, (e.clientX - r.left) / r.width)), y: Math.max(0.02, Math.min(0.98, (e.clientY - r.top) / r.height)) };
  }

  trail.addEventListener("pointerdown", e => {
    if (state.duel?.dual) return;
    if (state.view === "duel" && state.duel?.clashLive) {
      if (e.button === 0) { AudioFX.unlock(); clashPush(1); }
      return;
    }
    if (pointerId !== null || e.button !== 0 || !canCast() || state.stroke?.source === "pad") return;
    AudioFX.unlock();
    pointerId = e.pointerId;
    trail.setPointerCapture(pointerId);
    const p = canvasNorm(e);
    beginStroke("mouse");
    overlay.pointer = { ...overlay.pointer, x: p.x, y: p.y, active: true };
    addPoint(p.x, p.y, { x: p.x * overlay.w, y: p.y * overlay.h });
  });

  trail.addEventListener("pointermove", e => {
    if ($("sheet").open || (pointerId !== null && pointerId !== e.pointerId)) return;
    const p = canvasNorm(e);
    if (usePad && pointerId === null) return;
    overlay.pointer.x = p.x;
    overlay.pointer.y = p.y;
    if (pointerId === e.pointerId && state.stroke?.source === "mouse") addPoint(p.x, p.y, { x: p.x * overlay.w, y: p.y * overlay.h });
  });

  function cancelStroke() {
    gameClock.clearTimeout(releaseTimer);
    releaseTimer = null;
    state.stroke = null;
    state.blockUntilRelease = !!(prevKeys & KEY_MIDDLE);
    overlay.trail = [];
    overlay.pointer.active = false;
    if (pointerId !== null && trail.hasPointerCapture(pointerId)) trail.releasePointerCapture(pointerId);
    pointerId = null;
  }
  trail.addEventListener("pointerup", e => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    overlay.pointer.active = false;
    if (state.stroke?.source === "mouse") endStroke();
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    trail.addEventListener(event, e => { if (e.pointerId === pointerId) cancelStroke(); });
  }

  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (back()) e.preventDefault();
      return;
    }
    if ($("sheet").open) return;
    if (state.duel?.clashLive && !state.duel.dual && !e.repeat && e.key === " ") {
      e.preventDefault();
      clashPush(1);
    }
  });
  $("clash-p2").addEventListener("click", () => clashPush(2));

  // ---------- Debug (?debug=1) ----------
  let lastDebugAt = 0;
  let lastDebugResult = null;
  let lastDebugSample = null;
  function renderDebug(s, tilt, res) {
    if (res !== undefined) lastDebugResult = res;
    if (s) lastDebugSample = s;
    else s = lastDebugSample;
    const now = performance.now();
    if (res === undefined && now - lastDebugAt < 100) return;
    lastDebugAt = now;
    const t = tilt || (s ? state.calibration.tilt(s) : { x: 0, y: 0 });
    const r = lastDebugResult;
    $("debug-data").textContent = [
      `roll ${s ? s.roll.toFixed(1) : "-"}  pitch ${s ? s.pitch.toFixed(1) : "-"}  valid ${s ? s.valid : "-"}  keys ${s ? s.keys : "-"}`,
      `tilt x ${t.x.toFixed(1)}°  y ${t.y.toFixed(1)}°  shake ${s ? s.shakeEnergy.toFixed(1) : "-"}`,
      `step ${state.view}/${state.step}/${state.gripPhase}  calibrated ${state.calibration.calibrated}`,
      `right [${state.calibration.right.map(v => v.toFixed(2)).join(", ")}]`,
      `stroke ${state.stroke ? state.stroke.pts.length : 0} pts`,
      r ? `last: ${r.matched ? "✓ " + r.id : "✗ " + (r.candidate || "")}  ${(r.ranked || []).map(x => `${x.id} ${x.score.toFixed(2)}`).join(" · ")}` : "last: (too small / none)"
    ].join("\n");
  }
  if (DEBUG) {
    $("debug-panel").classList.remove("hidden");
    renderDebug(null, null, null);
  }

  // ---------- Loop ----------
  refreshLauncher();
  showStep("step-welcome");
  let prevTime = performance.now();
  let frame = 0;
  function requestFrame() {
    if (!frame) {
      prevTime = performance.now();
      frame = gameClock.requestAnimationFrame(loop);
    }
  }
  function loop(now) {
    frame = 0;
    if (!world || $("game-room").hidden || document.hidden) return;
    const dt = Math.max(0, Math.min(0.05, (now - prevTime) / 1000));
    prevTime = now;
    if (state.view === "duel" && state.duel) stepDuel(dt);
    if (DEBUG) renderDebug(null, null);
    world.step(dt);
    overlay.step(dt);
    frame = gameClock.requestAnimationFrame(loop);
  }
  window.MotionRuntime?.manage({
    enter(){
      // Host media suspension only sees DOM audio elements.
      if(!AudioFX.voice.isConnected){AudioFX.voice.hidden=true;document.body.append(AudioFX.voice);}
    },
    pause(){cancelStroke();resetHold(true);},
    resume(){
      prevTime=performance.now();
      if (!$("game-room").hidden) requestFrame();
      if (roomLink?.code) roomLink.sync();
    },
    exit(){
      cancelStep();cancelStroke();AudioFX.stopVoice();
      gameClock.closeAudio(AudioFX.ctx);
      abandonRoom();frame=0;world?.lens?.dispose();world?.renderer?.dispose();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      AudioFX.stopVoice();
      cancelStroke();
      if (state.duel && state.duel.kind !== "online" && !state.duel.finished && !$("sheet").open) openSheet("pause");
    } else if (!$("game-room").hidden) requestFrame();
  });
})();
