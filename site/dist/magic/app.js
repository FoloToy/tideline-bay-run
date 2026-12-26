Promise.all([window.AcademyMeshes.ready(), window.MagicEnrolment.restoreHost()]).then(() => {
  "use strict";
  const gameClock = window.MotionRuntime || window;

  const { SPELLS, AI_RIVALS, HOUSES, DESIGNS, byId, houseById, chooseWand, trialPlan, wandLook, readWand, specimen } = window.MagicCatalog;
  const { recognize, WandCalibration, GUIDES } = window.MagicGesture;
  const AudioFX = window.MagicAudio;
  const DuelAudio = window.MagicDuelAudio;
  const isEn = !!(window.MotionI18n && window.MotionI18n.isEn);
  const T = (zh, en) => (isEn ? en : zh);
  const L = text => (text ? (isEn ? text.en : text.zh) : "");
  const $ = id => document.getElementById(id);
  const hex = color => Number(String(color).replace("#", "0x"));
  const LOCAL_TEST = ["localhost","127.0.0.1"].includes(location.hostname);
  const DEBUG = !window.__AP_OFFLINE_PACKAGE && (LOCAL_TEST || new URLSearchParams(location.search).has("debug"));
  const E = window.MagicElements;
  const ORDER = SPELLS.map(spell => spell.id);
  const MAX_STROKE_MS = 4200;
  // The top key casts, a tap on the middle key centres the light. Held, the middle key is the
  // arcade's menu in every game. The bottom key is OK; holding it for 3 s leaves Gamepad mode.
  const KEY_CAST = 1, KEY_CENTER = 2, KEY_OK = 4;
  const HOLD_MS = 900;
  // Seconds until the clash beams lock (world3d CAST + LOCK).
  const CLASH_LOCK = 0.6;
  const GRIP_KEY = "folo_wand_grip_v2/";

  if (isEn) document.querySelectorAll("[data-en]").forEach(el => { el.textContent = el.dataset.en; });
  if (isEn) document.querySelectorAll("[data-en-label]").forEach(el => el.setAttribute("aria-label", el.dataset.enLabel));
  document.title = T("Folo 魔法学院 · AI PASSPORT 体感游戏", "Folo Academy of Magic · AI PASSPORT Motion");

  // The shared video dialog reads this frame's catalog after the title is composed.
  const listing = window.MotionGames?.byId("magic");
  if (isEn && listing) listing.title = "Folo Academy of Magic";

  let world;
  const overlay = new window.WandOverlay2D($("trail-canvas"));
  function syncViewport() {
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    document.documentElement.style.setProperty("--academy-height", height + "px");
  }
  syncViewport();
  window.addEventListener("resize", syncViewport);
  window.visualViewport?.addEventListener("resize", syncViewport);
  const sizeWatcher = new ResizeObserver(() => {
    world?.resize();
    if (!$("game-room").hidden) overlay.resize();
  });
  sizeWatcher.observe($("trail-canvas").parentElement);
  sizeWatcher.observe($("gallery-stage"));
  sizeWatcher.observe($("hall-stage"));
  // A touch-capable laptop may still use a mouse as its primary pointer.
  const touch = matchMedia("(pointer: coarse)").matches ||
    (!matchMedia("(pointer: fine)").matches && navigator.maxTouchPoints > 0);
  const screenPlay = touch ? T("触屏试玩", "Play by touch") : T("鼠标试玩", "Play with mouse");
  let usePad = false;
  const screenInput = touch ? "touch" : "mouse";
  // Keep the pad available when a player switches to drawing on the screen.
  let teachingInput = screenInput;
  function setInputMode(withPad) {
    usePad = withPad;
    teachingInput = usePad ? "pad" : screenInput;
  }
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

  function castHint(input = usePad ? "pad" : screenInput) {
    if (input === "pad") return T("杖尖朝屏幕倾一点，按住上键画一笔，松开施法", "Lean the tip toward the screen, hold the top key, draw one stroke and release");
    return input === "touch" ? T("用手指在场景中画出手势，抬手施法", "Draw on the scene with one finger. Lift to cast.")
      : T("按住鼠标在场景中画出手势，松开施法", "Drag on the scene to trace the gesture. Release to cast.");
  }

  const state = {
    view: "ceremony",
    step: "welcome",
    gripPhase: "hold",
    flickPeak: null,
    rightHold: null,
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
  let profile = window.MagicEnrolment.load();
  let mode = profile.stage >= 10 && window.MotionPadAccess?.device(1) ? "pvp" : "practice";
  let launchOnPair = false;
  let pairing = false;
  // A reply grants access to the arena independently of the five lessons.
  // A letter is sealed once per browser and account, never once per controller.
  const POST_KEY = "folo_magic_invitation_v1/";
  const replies = new Map();
  let invitation = null;
  function reply() {
    if (replies.has(profile.scope)) return replies.get(profile.scope);
    try { return localStorage.getItem(POST_KEY + profile.scope); } catch (_) { return null; }
  }
  function rememberReply(value) {
    replies.set(profile.scope, value);
    try { localStorage.setItem(POST_KEY + profile.scope, value); } catch (_) {}
  }
  function mayDuel() { return isOnboarded() || reply() === "duel"; }
  function needsLesson() { return !isOnboarded() && mode === "practice"; }

  function isOnboarded() {
    return profile.stage >= 10;
  }

  function isModeLocked(next) {
    return !mayDuel() && (next === "duel" || next === "pvp");
  }

  function persist() {
    if (pad1.connected) saveGrip(pad1, state.calibration);
  }

  function adoptProfile(next, render = true) {
    profile = next;
    state.lesson.results = { ...profile.lessons };
    state.mastered = new Set(Object.keys(profile.lessons));
    state.profile = buildProfile();
    const wand = profile.seed ? chooseWand({}, profile.seed, profile.legacySeed) : null;
    state.pendingWand = wand;
    state.wand = profile.stage >= 4 ? wand : null;
    state.houseChosen = profile.stage >= 5 && !!profile.house;
    setHouse(profile.house ? houseById(profile.house) : HOUSES[0]);
    if (isModeLocked(mode)) mode = "practice";
    if (render) refreshLauncher();
  }

  function saveProfile(patch = {}) {
    const next = window.MagicEnrolment.save({ ...profile, ...patch });
    adoptProfile(next);
    return next;
  }

  function ensureWandSeed() {
    if (!profile.seed) {
      // The wand belongs to this wizard, even on a shared controller.
      saveProfile({ seed: window.MagicEnrolment.makeBrowserSeed() });
    }
    if (!state.pendingWand) {
      state.pendingWand = chooseWand({}, profile.seed, profile.legacySeed);
    }
    return state.pendingWand;
  }

  function playerWand() {
    // Direct entry and the later choosing ceremony share one draw.
    // Drawing a wand alone never marks a lesson as completed.
    return state.wand || ensureWandSeed();
  }

  function loadPadGrip() {
    const id = gripId(pad1);
    if (!id) {
      state.calibration = new WandCalibration();
      return;
    }
    let grip;
    // A grip taught in the wand settings belongs to that pad, never to the enrolment.
    try { grip = JSON.parse(localStorage.getItem(GRIP_KEY + id)); } catch (_) {}
    // Nothing taught: keep what this connection has shown about the hold so far.
    if (!grip?.calibrated && state.calibration.pad === id && !state.calibration.calibrated) return;
    state.calibration = new WandCalibration(grip?.calibrated ? grip : null);
    state.calibration.pad = id;
  }

  function syncPadContext() {
    if (!pad1.connected) return;
    loadPadGrip();
    const sn = padSN();
    if (sn && !profile.stage) {
      const migrated = window.MagicEnrolment.tryMigrateLegacy(sn);
      if (migrated) adoptProfile(migrated);
    }
  }

  const scopeReady = window.MagicEnrolment.resolveScope().then(scope => {
    if (scope !== profile.scope && $("game-room").hidden) {
      adoptProfile(window.MagicEnrolment.load(scope));
      if (pad1.connected) syncPadContext();
      if (!$("house-register").classList.contains("hidden")) renderTally(tally.counts());
    }
    return scope;
  });

  function resumeOnboarding() {
    if (profile.stage === 0) {
      saveProfile({ stage: 1 });
    }
    if (profile.stage <= 3) startChoosing();
    else if (profile.stage === 4) startHouse();
    else if (profile.stage <= 9) startLessons();
    else showCert(false);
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
  const aim = new window.MagicGesture.WandAim();
  const wandDot = $("wand-dot");
  let hovered = null, lockedHouse = null, menuPress = false;
  // The optional grip check belongs to one physical wand. Only its frames may progress it.
  let gripSession = null, secondGrip = null;
  function gripId(link) { return padSN(link) || link.deviceId; }
  function saveGrip(link, calibration) {
    const id = gripId(link);
    if (!id || !calibration.calibrated) return;
    const json = JSON.stringify(calibration.toJSON());
    // Retain a confirmed P2 grip only for the lifetime of this Bluetooth seat.
    if (link === partner) {
      const shared = window.MotionPadAccess?.channel(link.slot);
      if (shared && shared.device === link.device) shared.wandGrip = json;
    }
    try { localStorage.setItem(GRIP_KEY + id, json); } catch (_) {}
  }
  let stalePointer = 0;

  function highlight(target) {
    if (hovered === target) return;
    hovered?.classList.remove("wand-hover");
    hovered = target;
    hovered?.classList.add("wand-hover");
    if (target?.matches(".house-banner")) hoverHouse(Number(target.dataset.idx));
  }

  function hideWand() {
    highlight(null);
    lockedHouse = null;
    wandDot.hidden = true;
    aim.reset();
    if (hold.start) resetHold(true);
    if (state.stroke?.source === "pad") cancelStroke();
  }

  // Whose pad is it? On the big screen the arcade points and presses in every menu, with one
  // cursor for all games. It asks here many times a second. A duel is the wand's alone;
  // elsewhere the academy still reads the movement and the top key, for drawing.
  let asked = { state: "", at: -Infinity };
  const arcadePoints = () => asked.state !== "play" && performance.now() - asked.at < 700;
  // Its main menu offers our own pause sheet too, under "options".
  if (window.MotionRuntime) window.MotionRuntime.options = showAcademyMenu;
  if (window.MotionRuntime) window.MotionRuntime.padState = () => {
    const duel = state.duel && !state.duel.finished, sheet = document.querySelector("dialog[open]");
    const drawing = sheet ? sheet.matches("#lab-sheet, #wand-test-sheet") : !$("game-room").hidden && state.view !== "duel";
    asked = { state: !sheet && duel ? "play" : drawing ? "cast" : "menu", at: performance.now() };
    const controls = !sheet && !window.MotionLessons?.open && !gripSession;
    return { state: asked.state,
      learn: controls && $("game-room").hidden ? learnMagic : undefined,
      draw: !!(controls && !$("game-room").hidden && drawingNow()),
      first: invitation ? invitation.first() : sheetKind === "result" ? resultFirst() : $("assembly").open ? "#assembly-go" : ".house-banner.active,.play-primary:enabled,#btn-resume,#btn-rematch,.box-pick,#btn-connect-wand" };
  };

  function pointWand(s, trigger, calibration = state.calibration) {
    const pos = aim.update(calibration.tilt(s), s.sensorAt ?? s.at);
    if (arcadePoints() && state.stroke?.source !== "pad") {
      highlight(null);
      wandDot.hidden = overlay.hidePointer = true;
      if (!$("game-room").hidden) {
        world.syncWandTilt(aim.tilt.x, aim.tilt.y);
        $("tilt-dot").style.transform = "translate(" + (pos.x-.5)*92 + "px," + (pos.y-.5)*92 + "px)";
      }
      return null;
    }
    const x = Math.max(2, Math.min(innerWidth - 2, pos.x * innerWidth));
    const y = Math.max(2, Math.min(innerHeight - 2, pos.y * innerHeight));
    const host = document.querySelector("dialog[open]") || document.body;
    if (wandDot.parentNode !== host) host.append(wandDot);
    const drawing = state.stroke?.source === "pad";
    wandDot.hidden = drawing;
    wandDot.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    wandDot.style.setProperty("--wand-tint", overlay.pointer.color);
    wandDot.classList.toggle("pressed", trigger);
    overlay.hidePointer = !drawing;
    gameClock.clearTimeout(stalePointer);
    stalePointer = gameClock.setTimeout(hideWand, 600);
    // The visible dot can trail a packet during a fast swipe. Click where it is.
    let hitX = x, hitY = y;
    if (trigger && !menuPress && !state.stroke && !lockedHouse) {
      const dot = wandDot.getBoundingClientRect();
      hitX = dot.left + dot.width / 2;
      hitY = dot.top + dot.height / 2;
    }
    const hit = drawing ? null : document.elementFromPoint(hitX, hitY);
    const target = hit?.closest("button:enabled, a[href], input:enabled, summary");
    highlight(lockedHouse || (state.stroke ? null : target));
    if (!trigger && !target && !state.stroke) {
      const scroller = hit?.closest(".room-desk, dialog") || ($("game-room").hidden && document.scrollingElement);
      if (scroller) {
        const r = scroller === document.scrollingElement ? {top:0,bottom:innerHeight} : scroller.getBoundingClientRect();
        if (y < r.top + 14) scroller.scrollTop -= 12;
        else if (y > r.bottom - 14) scroller.scrollTop += 12;
      }
    }
    if (!$("game-room").hidden) {
      world.syncWandTilt(aim.tilt.x, aim.tilt.y);
      $("tilt-dot").style.transform = "translate(" + (pos.x-.5)*92 + "px," + (pos.y-.5)*92 + "px)";
    }
    return target;
  }
  // The console draws its own strip and owns menu keys. On a standalone page,
  // interpret the same presses only from fresh, uninterrupted controller frames.
  const SHORTCUT_MS = 800, TAP_MS = 480;
  const inConsole = () => document.documentElement.classList.contains("in-console");
  const drawingNow = () => !state.duel?.clashLive && (canCast() || !!state.stroke);
  function learnMagic() {
    if (!$("game-room").hidden || document.querySelector("dialog[open]") || window.MotionLessons?.open) return;
    mode = "practice";
    refreshLauncher();
    AudioFX.unlock();
    void launchMode(pad1.connected);
  }
  function showAcademyMenu() {
    if (!document.querySelector("dialog[open]") && !window.MotionLessons?.open)
      openSheet(state.duel && !state.duel.finished ? "pause" : "academy");
  }

  const hints = {
    learn: [1, T("长按", "Hold"), T("学魔法", "Learn spells"), T("上键", "Top")],
    draw: [1, T("按住", "Hold"), T("画咒 · 松开施法", "Draw · release to cast"), T("上键", "Top")],
    confirm: [5, "", T("确认", "Confirm"), T("上键或下键", "Top or bottom")],
    ok: [4, "", T("确认", "Confirm"), T("下键", "Bottom")],
    center: [2, "", T("回中", "Center"), T("中键", "Middle")],
    menu: [2, T("长按", "Hold"), T("菜单", "Menu"), T("中键", "Middle")]
  };
  function renderKeys(bar, actions) {
    if (bar.dataset.actions === actions) return;
    bar.dataset.actions = actions;
    bar.setAttribute("aria-label", T("手柄操作", "Controller shortcuts"));
    bar.innerHTML = actions.split(" ").map(action => {
      const [mask, before, label, key] = hints[action];
      const keys = [1,2,4].map((bit,i) => '<rect x="27" y="'+(3+21*i)+'" width="19" height="18" rx="5" class="'+(mask&bit ? "lit" : "")+'"/>').join("");
      return '<span data-action="'+action+'" data-mask="'+mask+'" aria-label="'+[before,key,label].join(" ")+'">'+
        '<svg viewBox="0 0 48 66" aria-hidden="true"><path d="M8 3h9a7 7 0 0 1 7 7v46a7 7 0 0 1-7 7H8Z"/>'+keys+'</svg>'+
        (before ? '<b>'+before+'</b>' : '')+label+'</span>';
    }).join("");
  }
  renderKeys($("lobby-keys"), "learn confirm menu");
  function roomKeys() {
    const bar = $("room-keys");
    const hide = !usePad || !!gripSession || inConsole();
    if (bar.hidden !== hide) bar.hidden = hide;
    if (!hide) renderKeys(bar, drawingNow() ? (state.duel ? "draw center menu" : "draw ok menu") : "ok menu");
  }
  let shortcut = null, consumed = false;
  function lightKeys(keys, progress = 0) {
    const bar = $($("game-room").hidden ? "lobby-keys" : "room-keys");
    if (bar.dataset.keys === String(keys) && !keys) return;
    bar.dataset.keys = keys;
    for (const hint of bar.children) {
      const active = !!(Number(hint.dataset.mask) & keys);
      hint.toggleAttribute("data-held", active && (progress ? hint.dataset.action === shortcut?.action : !["menu","learn"].includes(hint.dataset.action)));
    }
    bar.style.setProperty("--fill", (100 * progress) + "%");
  }
  function resetShortcut(block = false) {
    shortcut = null;
    consumed = block;
    lightKeys(0);
  }
  document.addEventListener("visibilitychange", () => resetShortcut(true));
  function readShortcut(keys, now) {
    if (inConsole() || arcadePoints()) return false;
    // The lab, grip test and dual input each own their release latch after a gap.
    if ($("lab-sheet").open || $("wand-test-sheet").open) {
      if (shortcut || consumed) resetShortcut();
      return false;
    }
    if (consumed) { consumed = !!keys; return true; }
    const lobby = $("game-room").hidden;
    if (shortcut) {
      const {bit, start, action, target, home} = shortcut;
      const elapsed = now - start;
      const gap = now - shortcut.last > 300;
      shortcut.last = now;
      if (gap || home !== lobby || (keys && keys !== bit) || document.querySelector("dialog[open]") || window.MotionLessons?.open) {
        resetShortcut(!!keys);
        return true;
      }
      if (!keys) {
        resetShortcut();
        if (action === "menu") return false; // Let the driver's short center tap through.
        if (elapsed <= TAP_MS && action === "learn" && target?.getClientRects().length) target.click();
        return true;
      }
      lightKeys(keys, Math.max(0, (elapsed - 240) / (SHORTCUT_MS - 240)));
      if (elapsed >= SHORTCUT_MS) {
        resetShortcut(true);
        if (action === "learn") learnMagic(); else showAcademyMenu();
      }
      return true;
    }
    lightKeys(keys);
    if (!keys || prevKeys || document.querySelector("dialog[open]") || window.MotionLessons?.open || state.stroke) return false;
    if (lobby && (keys & (keys-1))) { resetShortcut(true); return true; }
    if (keys === KEY_CENTER || (lobby && keys === KEY_CAST)) {
      const target = lobby && keys === KEY_CAST ? pointWand(lastSample, true) || mainButton() : null;
      shortcut = { bit: keys, action: keys === KEY_CAST ? "learn" : "menu", start: now, last: now, home: lobby, target };
      return true;
    }
    return false;
  }

  let prevKeys = 0;
  let releaseTimer = null;
  let lastSample = null;
  const strokeLog = [];
  window.__magic = { state, strokeLog, get world() { return world; }, get profile() { return profile; } };

  const rateControls = Array.from(document.querySelectorAll(".wand-rate"));
  function renderRate(link) {
    const { activeHz, requestedHz, measuredHz, legacy } = link;
    const pending=requestedHz && requestedHz!==activeHz;
    const label=legacy ? T("旧版 · 25 Hz","Legacy · 25 Hz") :
      pending ? T("切换中","Switching") : measuredHz==null ? T("测速中","Measuring") :
      T("实收 "+measuredHz+" 帧/秒",measuredHz+" fps received");
    for (const control of rateControls) {
      control.hidden=!link.connected || !(requestedHz || legacy) || link.motionFallback;
      control.title=legacy ? T("请恢复最新 Motion 默认固件后重连","Restore the latest Motion firmware and reconnect") :
        T("P1 · 松开按键后切换，读数按有效样本计算","P1 · Release all keys to switch. Counts fresh samples.");
      control.querySelector(".rate-readout").textContent=label;
      for (const b of control.querySelectorAll("button[data-hz]")) {
        b.disabled=!!(legacy || pending);
        b.setAttribute("aria-pressed",String(Number(b.dataset.hz)===(legacy ? 25 : activeHz)));
      }
    }
  }
  for (const control of rateControls) {
    control.addEventListener("click",e=>{
      const hz=Number(e.target.closest("button[data-hz]")?.dataset.hz);
      if (!hz || hz===pad1.activeHz) return;
      if (pad1.keys || state.stroke || gripSession || state.duel?.inputs?.[0]?.points.length) {
        control.querySelector(".rate-readout").textContent=T("请先松手","Release keys");
        return;
      }
      pad1.setRate(hz);
    });
  }
  const pad1 = new window.MagicWandPad(0, {
    onRate: renderRate,
    onState(link) {
      if (link.connected) syncPadContext();
      else if (link.phase === "error" || link.phase === "idle") state.calibration = new WandCalibration();
      refreshLauncher(link);
      $("bt-status").textContent = link.connected ? "" : link.message;
      if (link.connected) {
        if (launchOnPair && $("game-room").hidden) void launchMode(true);
        else if (state.view === "ceremony" && state.step === "grip" && !$("game-room").hidden) { state.gripPhase = "hold"; renderGrip(); }
        else if (!$("game-room").hidden) refreshLcd();
      } else if (link.phase === "error" || link.phase === "idle") {
        if ($("lab-sheet").open) $("lab-sheet").close();
        if ($("wand-test-sheet").open) {
          stopCheck();
          $("test-controls").hidden = true;
          $("test-action").textContent = T("手柄已断开","Pad disconnected");
          $("test-guide").textContent = T("关闭后重新连接手柄。","Close and reconnect your controller.");
        }
        resetShortcut();
        hideWand();
        prevKeys = 0;
        if (!state.duel?.finished && (state.duel?.dual || partner.connected || partner.phase === "connecting")) toLobby();
        launchOnPair = false;
        if (usePad) {
          setInputMode(false);
          cancelStroke();
          if (state.step === "grip" && state.view === "ceremony") renderGrip();
          if (inClass()) {
            gameClock.clearTimeout(reminder);
            AudioFX.stopVoice();
            refreshLcd();
          }
          if (state.duel && !state.duel.finished) openSheet("pause");
          setHud(link.message);
        }
      }
    },
    onBluetoothBlocked(info) {
      if (sheetKind === "result") { finishError = info.message; refreshFinish(); return; }
      $("bt-guide-reason").textContent = info.message;
      openSheet("bluetooth");
    },
    onSample: onPadSample
  });

  function onPadSample(s) {
    lastSample = s;
    if (s.gap) {
      resetShortcut(!!(s.rawKeys ?? s.keys) && (!!shortcut || $("game-room").hidden && !$("lab-sheet").open));
      prevKeys=s.keys & 7;
      hideWand();
      if (lab && $("lab-sheet").open) lab.interrupt();
      if (gripSession?.link===pad1) gripSession.samples=[];
      const input=state.duel?.inputs?.[0];
      if (input) {
        gameClock.clearTimeout(input.release);
        input.release=input.pen=null;
        input.points=[];
        input.blocked=!!(s.keys & KEY_CAST);
        overlay.dualTrails[0]=[];
      }
      state.blockUntilRelease=!!(s.keys & KEY_CAST);
      return;
    }
    if (gripSession && !$("sheet").open) {
      prevKeys = s.keys & 7;
      if (gripSession.link === pad1) receiveGrip(s);
      return;
    }
    if (!s.valid || !Number.isFinite(s.roll) || !Number.isFinite(s.pitch) || document.hidden) {
      if (shortcut) resetShortcut(true);
      return;
    }
    if (($("game-room").hidden || usePad) && readShortcut((s.rawKeys ?? s.keys) & 7, performance.now())) {
      prevKeys = s.keys & 7;
      if (!(prevKeys & KEY_CAST)) state.blockUntilRelease = false;
      return;
    }
    // Pause and result sheets belong to P1's light, also after a duel with two wands.
    if (state.duel?.dual && !$("sheet").open) {
      prevKeys = s.keys & 7;
      if (!wandDot.hidden) hideWand();
      return dualSample(1, s);
    }
    const keys = s.keys & 7;
    const pressed = mask => (keys & mask) && !(prevKeys & mask);
    const trigger = !!(keys & KEY_CAST);
    const recenter = pressed(KEY_CENTER), click = pressed(KEY_CAST), okDown = pressed(KEY_OK);
    prevKeys = keys;
    if (!trigger) {
      state.blockUntilRelease = false;
      if (hold.start || hold.needRelease) resetHold(false);
      menuPress = false;
      lockedHouse = null;
    }
    if (window.MotionLessons?.open) return;
    const lobby = $("game-room").hidden;
    if (!lobby && !usePad && sheetKind !== "result") return;
    const house = !lobby && state.view === "ceremony" && state.step === "house";
    if ($("lab-sheet").open) {
      lab.sample(trigger, state.calibration.tilt(s), s);
      return;
    }
    if ($("wand-test-sheet").open) {
      pointWand(s, trigger, checkGrip || state.calibration);
      if (click && checkIndex === -1 && checkTimer !== null) {
        checkIndex = 0;
        $("test-controls").hidden = true;
        checkHolds = [];
        checkRest = [];
        $("test-guide").textContent = T("松开上键，跟着提示轻轻倾斜，保持到下一步。","Release the key. Tilt gently and hold each pose until the next prompt.");
        showCheckStep();
      }
      sampleDirection(s);
      return;
    }
    if (recenter && !trigger && !state.stroke) {
      if (state.calibration.center(s)) persist();
      aim.reset();
      if (!lobby) setHud(T("已重新居中（中键）", "Centered with the middle key"));
    }
    if (!trigger) state.calibration.follow(s);
    const target = pointWand(s, trigger);
    const tilt = state.calibration.tilt(s);
    if (DEBUG) renderDebug(s, tilt);
    // While casting is possible, wait for release to distinguish a stationary
    // tap from a spell that happens to start over a control.
    let tapTarget = null;
    const ending = state.duel?.match.status === "finished" && !state.duel.finished;
    if (!ending && click && target && !state.stroke && !target.matches(".house-banner")) {
      if (canCast()) tapTarget = target;
      else {
        menuPress = true;
        target.click();
      }
    }
    // A fresh bottom-key edge confirms as soon as the LCD says "Again".
    // The reveal still blocks pointer carry-over from the last cast.
    if (!ending && okDown && target && !state.stroke && !trigger) {
      target.click();
      return;
    }
    // With the light on nothing, the bottom key takes the main button of this screen.
    const main = !ending && okDown && !target && !state.stroke && !trigger && mainButton();
    if (main) {
      main.click();
      return;
    }
    if (menuPress || lobby || $("sheet").open) return;
    if (okDown) setHud(T("对准按钮再按下键确认，施法用上键", "Aim at a button and tap the bottom key to confirm. Cast with the top key."));
    if (house) {
      if (click && target?.matches(".house-banner")) lockedHouse = target;
      if (lockedHouse && !state.houseBusy && holdKey(trigger, s)) {
        confirmHouse(Number(lockedHouse.dataset.idx));
      }
      return;
    }
    const live = state.view === "duel" ? state.duel?.clashLive : null;
    if (live) {
      // In a clash every wave of the wand pushes the halo; nothing is drawn.
      live.acc += Math.max(0, s.shakeEnergy - 5) * 0.022 * (s.weight ?? 1);
      if (live.acc >= 1) {
        const n = Math.floor(live.acc);
        live.acc -= n;
        clashPush(1, n);
      }
      return;
    }
    if (state.view === "ceremony" && state.step === "choosing" && !trigger) {
      if (s.shakeEnergy < 5) state.trial.ready = true;
      if (s.shakeEnergy > 9 && state.trial.ready && !state.stroke) trialWave();
    }
    if (canCast()) padStroke(trigger, tilt, s, tapTarget);
  }

  function mainButton() {
    const ready = button => button && !button.disabled && button.getClientRects().length ? button : null;
    const first = (scope, selector) => [...scope.querySelectorAll(selector)].find(ready) || null;
    const sheet = document.querySelector("dialog[open]");
    if (invitation) return ready(document.querySelector(invitation.first()));
    if (sheetKind === "result") return ready(document.querySelector(resultFirst()));
    if (sheet) return first(sheet, ".play-primary") || first(sheet, "#btn-rematch") || first(sheet, "#btn-exit-room") || ready($("close"));
    if ($("game-room").hidden) return ready($(pad1.connected ? "btn-connect-wand" : "academy-start"));
    if (canCast() && state.step !== "choosing") return null;
    return first($("room-desk"), ".house-banner.active") || first($("room-desk"), ".play-primary") || first($("room-desk"), ".box-pick");
  }

  // ---------- Top-key hold (pick a house) ----------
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
  // Returns the samples once the top key has been held for HOLD_MS. A shaky sample restarts the hold.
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
    if (state.view === "duel") return canDraw(state.duel, 1);
    if (state.view !== "ceremony") return false;
    if (state.step === "lesson") return !state.lesson.results[ORDER[state.lesson.index]];
    return state.step === "choosing" && !state.trial.busy;
  }

  // Keep one continuous stroke through short top-key contact gaps.
  function padStroke(trigger, tilt, sample, tapTarget) {
    if (trigger) {
      gameClock.clearTimeout(releaseTimer);
      releaseTimer = null;
      if (state.blockUntilRelease) return;
      if (!state.stroke) {
        beginStroke("pad");
        state.stroke.tapTarget=tapTarget;
      }
      const st = state.stroke;
      if (st.source !== "pad") return;
      st.upAt = null;
      st.pen ||= new window.MagicGesture.WandPen(state.calibration);
      st.pts.push(...st.pen.resume());
      const point = st.pen.point(sample, tilt);
      const path = st.pen.ink(st.pts.concat(point));
      const last=st.screen.at(-1);
      st.screen=overlay.penPath(path);
      const {x,y}=st.screen.at(-1);
      wandDot.hidden=true;
      overlay.hidePointer=false;
      Object.assign(overlay.pointer,{x,y,active:true});
      // The 4.2 s stroke timeout bounds this path. A 128-frame tail used
      // to erase the beginning of large gestures after 2.56 s at 50 Hz.
      overlay.trail=st.screen;
      if(!last || Math.hypot(last.x-x,last.y-y)>.004) overlay.emitTrailSpark(x,y,overlay.pointer.color);
      addPoint(x, y, point);
      if (performance.now() - state.stroke.startAt > MAX_STROKE_MS) {
        state.blockUntilRelease = true;
        if (inClass()) {
          cancelStroke();
          $("coach").dataset.phase = "repeat";
        } else endStroke();
        setHud(T("一笔画太久了：先松开上键，再画下一笔", "That stroke ran long — release the top key, then draw again"));
      }
    } else {
      state.blockUntilRelease = false;
      if (state.stroke?.source === "pad") state.stroke.pen.pause(sample,tilt);
      if (state.stroke?.source === "pad" && !releaseTimer) {
        state.stroke.upAt=performance.now();
        releaseTimer = gameClock.setTimeout(() => {
          releaseTimer = null;
          endStroke();
        }, state.stroke.pen.delay(state.stroke.pts, !!state.duel?.combat));
      }
    }
  }

  function beginStroke(source, input = source) {
    if (inClass()) {
      gameClock.clearTimeout(reminder);
      if (input !== teachingInput) {
        teachingInput = input;
        AudioFX.stopVoice();
        teach(lessonId(), false);
      }
      $("coach").dataset.phase = "draw";
      $(state.view === "practice" ? "spot-result" : "lesson-feedback").textContent = "";
      setHud(input === "pad" ? T("上键别松，画完再松开", "Keep holding. Release when done.") : castHint(input), true);
    }
    if (state.view==="duel" && world) world.wiz1.drawing=true;
    state.stroke = { source, screen: [], pts: [], startAt: performance.now() };
    overlay.trail = [];
  }

  function addPoint(x, y, rec) {
    const st = state.stroke;
    if (!st) return;
    st.pts.push({ x: rec.x, y: rec.y });
    const last = st.screen[st.screen.length - 1];
    if (st.source === "mouse" && (!last || Math.hypot(x - last.x, y - last.y) > 0.004)) {
      st.screen.push({ x, y });
      overlay.trail = st.screen.slice(-128);
      overlay.emitTrailSpark(x, y, overlay.pointer.color);
    }
    if (st.pts.length % 4 === 0 && st.pts.length >= 8) {
      const live = recognize(st.pts, null, { minSize: minSize(st.source), wand: st.source === "pad" });
      if (inClass()) {
        const target = lessonId(), ready = live?.matched && target === live.id;
        $("coach").dataset.phase = ready ? "release" : "draw";
        // A sweep is also the first leg of a Z. Don't encourage a release mid-stroke.
        if (!ready) {
          const prompt = st.source === "pad" ? T("上键别松", "Keep holding the top button")
            : teachingInput === "touch" ? T("手指别抬", "Keep your finger down") : T("按住左键", "Keep holding the left button");
          const move = target === "expelliarmus" ? T("右 → 左下 → 右", "Right → down-left → right")
            : target === "patronum" ? T("画完整圈，回到起点", "Close the circle") : L(byId(target).gesture);
          overlay.pointer.color = byId(target).color;
          setHud(prompt + " · " + move, true);
          return;
        }
      }
      if (live?.matched) {
        overlay.pointer.color = byId(live.id).color;
        if (inClass() && lessonId() === live.id) {
          setHud(spellName(live.id) + " · " + (st.source === "pad" ? T("松开上键施法", "Release the top button to cast") : T("松开施法", "Release to cast")), true);
        } else setHud(T("正在画… 像", "Drawing… looks like ") + byId(live.id).icon + " " + spellName(live.id), true);
      } else {
        overlay.pointer.color = state.house.color;
        setHud(st.source === "pad" ? T("正在画……松开上键施放", "Drawing… release the top key to cast") : T("正在画……松开施放", "Drawing… release to cast"), true);
      }
    }
  }

  const minSize = source => (source === "pad" ? 5 : 30);

  function endStroke() {
    const st = state.stroke;
    state.stroke = null;
    if (world) world.wiz1.drawing=false;
    if (inClass() && ["draw","release"].includes($("coach").dataset.phase)) $("coach").dataset.phase = "hold";
    overlay.trail = [];
    overlay.pointer.color = state.house.color;
    if (st?.source === "pad") {
      st.pen?.complete(st.pts);
      overlay.pointer.active = false;
      overlay.hidePointer = true;
      wandDot.hidden = !pad1.connected;
      if (st.tapTarget?.isConnected && !st.tapTarget.disabled && st.upAt && st.upAt-st.startAt<340 &&
          st.pts.every(p=>Math.hypot(p.x-st.pts[0].x,p.y-st.pts[0].y)<4.5)) {
        st.tapTarget.click();
        return;
      }
    }
    if (!st || st.pts.length < (st.source === "pad" ? 4 : 5)) {
      if (st && inClass()) shortStroke();
      if (st?.source === "pad" && state.duel?.combatView) state.duel.combatView.gesture(0, null);
      return;
    }
    const opts = { minSize: minSize(st.source), wand: st.source === "pad" };
    const lesson = state.view === "ceremony" && state.step === "lesson" ? ORDER[state.lesson.index] : "";
    let res = st.source === "pad" ? state.calibration.read(st.pen, st.pts, opts, lesson) : recognize(st.pts, null, opts);
    if (st.source === "pad") {
      if (lesson in HEADINGS) res = correctHold(st, res, lesson, opts);
      state.calibration.settle(st.pen, res?.matched && (!lesson || res.id === lesson), res);
    }
    let w = 0, h = 0;
    if (st.pts.length) {
      const xs = st.pts.map(p => p.x), ys = st.pts.map(p => p.y);
      w = Math.max(...xs) - Math.min(...xs);
      h = Math.max(...ys) - Math.min(...ys);
    }
    const size = st.source === "pad" ? Math.hypot(w, h) : (Math.hypot(w, h) / Math.max(overlay.h, 1)) * 40;
    const meta = { duration: (st.upAt || performance.now()) - st.startAt, size, source: st.source };
    strokeLog.push({ at: Date.now(), view: state.view, step: state.step, meta, pts: st.pts, res });
    if (strokeLog.length > 30) strokeLog.shift();
    if (DEBUG) renderDebug(lastSample, null, res);
    if (inClass() && !res) shortStroke();
    onCast(res, meta);
  }

  // A straight lesson says which way the stroke should go. One that leans the same wrong
  // way twice comes from the grip, as long as it is nowhere near another direction.
  const HEADINGS = { stupefy: 0, protego: -Math.PI / 2, terra: Math.PI / 2 };
  function correctHold(st, res, id, opts) {
    const lesson = state.lesson, before = lesson.astray, hold = state.calibration;
    lesson.astray = null;
    if (res?.matched && res.id === id) { hold.passed = st.pen.start || null; return res; }
    const a = st.pts[0], b = st.pts.at(-1), span = Math.hypot(b.x - a.x, b.y - a.y);
    let length = 0;
    for (let i = 1; i < st.pts.length; i++) length += Math.hypot(st.pts[i].x - st.pts[i-1].x, st.pts[i].y - st.pts[i-1].y);
    if (span < 10 || span < length * .8) return res;
    const turn = Math.atan2(b.y - a.y, b.x - a.x) - HEADINGS[id], off = Math.atan2(Math.sin(turn), Math.cos(turn));
    lesson.astray = off;
    if (before == null || Math.abs(off - before) > .35) return res;
    const better = hold.adjust(st.pen, st.pts, off, opts, again => again.id === id);
    if (!better) return res;
    lesson.astray = null;
    hold.passed = st.pen.start;
    return better;
  }

  function onCast(res, meta) {
    if (state.view === "ceremony" && state.step === "lesson") return lessonCast(res, meta);
    if (state.view === "ceremony" && state.step === "choosing") return trialWave();
    if (state.duel?.combatView) {
      state.duel.combatView.gesture(0, res);
      if (res?.matched) castDuelSpell(1, res.id);
      return;
    }
    if (!res || !res.matched) {
      AudioFX.playMiss();
      if (state.view === "practice") {
        $("coach").dataset.phase = "repeat";
        if (!res) return; // shortStroke has already given input-specific guidance.
      }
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
    $("music-toggle").textContent = DuelAudio.musicEnabled ? T("背景音乐已开启","Music on") : T("背景音乐已关闭","Music off");
    $("music-toggle").setAttribute("aria-checked", String(DuelAudio.musicEnabled));
    $("music-level").value = Math.round(DuelAudio.level * 100);
    $("music-level").disabled = !DuelAudio.musicEnabled;
    $("level-label").textContent = $("music-level").value + "%";
    $("commentary-toggle").textContent = DuelAudio.commentaryEnabled ? T("决斗解说已开启","Commentary on") : T("决斗解说已关闭","Commentary off");
    $("commentary-toggle").setAttribute("aria-checked", String(DuelAudio.commentaryEnabled));
    $("commentary-demo").disabled = !DuelAudio.commentaryEnabled;
    $("voice-toggle").textContent = AudioFX.voiceEnabled ? T("游戏配音已开启", "Game voices on") : T("游戏配音已关闭", "Game voices off");
    $("voice-toggle").setAttribute("aria-checked", String(AudioFX.voiceEnabled));
    document.querySelectorAll("[data-audition]").forEach(button => { button.disabled = !AudioFX.voiceEnabled; });
  }
  $("music-toggle").onclick = () => {
    DuelAudio.setMusic(!DuelAudio.musicEnabled);
    updateVoiceSettings();
  };
  $("music-level").oninput = event => {
    DuelAudio.setLevel(Number(event.target.value)/100);
    $("level-label").textContent = event.target.value + "%";
  };
  $("commentary-toggle").onclick = () => {
    DuelAudio.setCommentary(!DuelAudio.commentaryEnabled);
    updateVoiceSettings();
  };
  $("commentary-demo").onclick = () => {
    AudioFX.unlock();
    AudioFX.stopVoice();
    DuelAudio.preview();
  };
  $("voice-toggle").addEventListener("click", () => {
    AudioFX.unlock();
    AudioFX.setVoiceEnabled(!AudioFX.voiceEnabled);
    $("coach-play").disabled = !AudioFX.voiceEnabled;
    updateVoiceSettings();
  });
  document.querySelectorAll("[data-audition]").forEach(button => {
    button.onclick = () => { AudioFX.unlock(); DuelAudio.pause(); AudioFX.speak("sample-" + button.dataset.audition); };
  });

  const modes = {
    ceremony: [T("入学仪式", "Enrolment"), T("选魔杖（可跳过）→ 学习 5 招魔法，完成后解锁 PK", "Meet your wand (skippable) → learn five spells to unlock duels"), T("开始入学", "Start enrolment")],
    practice: [T("魔咒学习", "Spell lessons"), T("选五行中的一招，跟着光点练习手势。", "Pick an element and follow its trail to learn the gesture."), T("开始学习", "Start lessons")],
    duel: [T("电脑决斗", "Computer duel"), T("挑战三位出招习惯不同的学院对手。", "Challenge three academy rivals with different casting habits."), T("选择对手", "Choose opponent")],
    pvp: [T("双人 PK", "Two-player duel"), T("两支魔杖，同一台电脑。连接 1 号，再连接 2 号，同屏对决。", "Two wands, one screen. Connect player 1, then player 2 on this computer."), T("准备同屏对决", "Set up local duel")]
  };

  function pairStatus() {
    return partner.connected ? T("两支魔杖都连好了，可以直接对决。", "Both wands are ready to duel.")
      : T("连接 P2 就能对决。", "Connect wand 2 to start.");
  }

  function onboardingDetail() {
    if (mayDuel()) return profile.stage < 4 ?
      T("让魔杖选择你，再跟随导师学习五招魔法。也可以随时切换到决斗。", "Meet your wand, learn five spells, or switch to a duel at any time.") :
      T("按上次进度继续入学，你仍可随时参加决斗。", "Pick up where you left off. You can still duel at any time.");
    if (profile.stage === 0) {
      return T("先选魔杖，学习五招魔法。也可以打开入学信，直接开始决斗。",
        "Meet your wand and learn five spells. Or open the letter to go straight into a duel.");
    }
    if (profile.stage <= 4) {
      return T("继续新手入学：完成选魔杖（可跳过）与 5 招魔法学习后，即可解锁电脑决斗与双人 PK。",
        "Continue enrolment: finish wand selection (skippable) and 5 spell lessons to unlock duels.");
    }
    const done = Math.max(0, profile.stage - 5);
    return T(`继续学习五行魔法（已完成 ${done} / ${ORDER.length} 招），学完即可解锁电脑决斗与双人 PK。`,
      `Continue spell lessons (${done} / ${ORDER.length} done) to unlock Computer Duel and Two-player Duel.`);
  }

  const refreshGallery = window.AcademyGallery.mount({ $, T, L, state, getWorld: () => world, guidePath });
  // The academy uses its own ready room so the same seat choices work in the
  // console, in the standalone edition and when a keyboard is the only input.
  let useMotion = false;
  const palette = [
    [T("原色","Original"),"#34777c",0,0,0],
    [T("绯红","Claret"),"#b73842",1,.053,.087],
    [T("靛蓝","Indigo"),"#4846ac",.15,.16,.96],
    [T("松石","Turquoise"),"#08b4b1",.04,.92,.85],
    [T("紫藤","Wisteria"),"#9959bf",.63,.19,.73],
    [T("月白","Moonstone"),"#dee6ed",1.46,1.57,1.72],
    [T("墨黑","Ink"),"#131722",.048,.067,.108]
  ];
  function dye(index,save) {
    const chosen=palette[index] || palette[0];
    window.AcademyDye?.value.set(...chosen.slice(2));
    [...$("dyestuffs").children].forEach((b,i)=>b.setAttribute("aria-pressed",String(palette[i]===chosen)));
    if (save) {
      try {localStorage.setItem("folo_magic_uniform",String(index));} catch {}
      photograph();
    }
  }
  palette.forEach(([name,color],i)=>{
    const button=document.createElement("button");
    button.style.setProperty("--sample",color);
    button.title=name;
    button.setAttribute("aria-label",name);
    button.onclick=()=>dye(i,true);
    button.onkeydown=e=>{
      if(!["ArrowRight","ArrowLeft"].includes(e.key)) return;
      e.preventDefault();
      const next=(i+(e.key==="ArrowRight"?1:-1)+palette.length)%palette.length;
      $("dyestuffs").children[next].focus();
      dye(next,true);
    };
    $("dyestuffs").append(button);
  });
  let dyeIndex=0;
  try { dyeIndex=Number(localStorage.getItem("folo_magic_uniform")); } catch {}
  dye(dyeIndex,false);
  function photograph(){
    if (!$("assembly").open || !world?.renderer || !world.focusPoint) return;
    const out=$("assembly-model"), src=world.renderer.domElement;
    if (!out.clientWidth || !out.clientHeight || !src.height) return;
    out.width=Math.round(out.clientWidth*Math.min(2,devicePixelRatio));
    out.height=Math.round(out.clientHeight*Math.min(2,devicePixelRatio));
    // Frame the portrait independently of screen shape, view rotation and close-up.
    const {width,height}=out, T=window.THREE;
    const camera=world.camera.clone(), prev=world.renderer.getRenderTarget();
    const target=new T.WebGLRenderTarget(width,height,{samples:2});
    target.texture.colorSpace=T.SRGBColorSpace;
    const bytes=new Uint8Array(width*height*4);
    const sky=world.court, aspect=sky.aspect.value, offset=sky.shift.value.x;
    const hero=world.wiz1.group, bearing=hero.rotation.y;
    try {
      camera.clearViewOffset();
      hero.rotation.y=.23;
      const distance=hero.scale.y*(world.wiz1.human ? Math.max(1.976,1.92*height/width) : 3.06);
      camera.aspect=width/height;
      camera.zoom=1;
      camera.position.copy(hero.position);
      camera.position.y+=hero.scale.y*(world.wiz1.human?2.35:2.12);
      camera.position.z=distance/(2*Math.tan(camera.fov*Math.PI/360));
      camera.lookAt(hero.position.x,hero.position.y+hero.scale.y*(world.wiz1.human?2.079:1.87),0);
      camera.updateProjectionMatrix();
      sky.aspect.value=camera.aspect;
      sky.shift.value.x=-.034;
      world.renderer.setRenderTarget(target);
      world.renderer.render(world.scene,camera);
      world.renderer.readRenderTargetPixels(target,0,0,width,height,bytes);
    } finally {
      world.renderer.setRenderTarget(prev);
      target.dispose();
      sky.aspect.value=aspect;
      sky.shift.value.x=offset;
      hero.rotation.y=bearing;
    }
    const ctx=out.getContext("2d"), image=ctx.createImageData(width,height), row=width*4;
    for(let i=0;i<height;i++) image.data.set(bytes.subarray(i*row,(i+1)*row),(height-1-i)*row);
    ctx.putImageData(image,0,0);
  }
  const theatre=new ResizeObserver(photograph);
  theatre.observe($("assembly-model"));
  function refreshAssembly(){
    const ready=pad1.connected, course=needsLesson()?"ceremony":mode, duo=course==="pvp";
    if(!ready) useMotion=false;
    const charmed=byId(state.activeSpellId), local=useMotion && ready;
    const name=$("model-swap").textContent;
    $("assembly-mode").textContent=modes[course][0];
    $("assembly-source").textContent=local ? pad1.name||T("已连接","Connected") : T("鼠标 / 触屏","Mouse / touch");
    $("assembly-name").textContent=name;
    $("assembly-spell").textContent=charmed.latin.replace("!","");
    $("assembly-badge").textContent=duo?T("第二席","Second seat"):course==="duel"?T("学院对手","Opponent"):T("手势预览","Preview lesson");
    $("assembly-trail").innerHTML=guidePath(charmed.id,120,12);
    const trail=$("assembly-trail"), line=trail.querySelector("path");
    line.setAttribute("pathLength",1);
    const tip=line.cloneNode();
    tip.setAttribute("class","guide-comet");
    line.after(tip);
    const l=line.getTotalLength(), end=line.getPointAtLength(l), last=line.getPointAtLength(Math.max(0,l-5));
    const angle=Math.atan2(end.y-last.y,end.x-last.x)*180/Math.PI;
    const arrow=document.createElementNS("http://www.w3.org/2000/svg","path");
    arrow.setAttribute("transform","translate("+end.x+" "+end.y+") rotate("+angle+")");
    arrow.setAttribute("d","M-9,-6 L0,0 -9,6");
    line.parentNode.append(arrow);
    trail.style.color=charmed.color;
    $("assembly-charm").textContent=L(charmed.name);
    $("assembly-motion").textContent=L(charmed.gesture);
    $("assembly-count").textContent=Math.min(5,Math.max(0,profile.stage-5))+" / 5";
    $("assembly-seat").textContent=duo?"2P":course==="duel"?"CPU":T("第 "+(SPELLS.indexOf(charmed)+1)+" 课","Lesson "+(SPELLS.indexOf(charmed)+1));
    $("assembly-tip").textContent=duo ? local ? pairStatus() : T("两人可在同一块屏幕上点选咒语，也可以各连一只手柄。","Share one screen to tap spells, or connect a pad for each player.") :
      local ? T("竖握魔杖，按住上键画咒，松开施法。","Hold upright. Hold the top key, draw and release.") :
      T("按住鼠标或手指画出手势，松开施法。","Hold and trace the gesture with a mouse or finger. Release to cast.");
    $("assembly-keys").hidden=!local;
    if(local)renderKeys($("assembly-keys"),"confirm center");
    $("admit-pad").disabled=pairing||pad1.phase==="connecting";
    $("admit-pad").textContent=local?T("✓ 手柄已加入","✓ Pad joined"):ready?T("使用手柄","Use pad"):T("添加手柄","Add pad");
    $("admit-pad").setAttribute("aria-pressed",String(local));
    $("admit-screen").textContent=local?T("鼠标 / 触屏加入","Mouse / touch"):T("✓ 鼠标 / 触屏已加入","✓ Mouse / touch joined");
    $("admit-screen").setAttribute("aria-pressed",String(!local));
    $("assembly-status").textContent=local?T("手柄已就绪","Pad ready"):T("鼠标 / 触屏已就绪","Mouse / touch ready");
    $("assembly-go").textContent=$("academy-start").textContent;
  }
  $("academy-start").onclick=()=>{
    AudioFX.unlock();
    useMotion=!!pad1.connected;
    refreshAssembly();
    $("assembly").showModal();
    $("assembly-go").focus({preventScroll:true});
    photograph();
  };
  $("assembly-back").onclick=()=>$("assembly").close();
  $("admit-screen").onclick=()=>{useMotion=false;refreshAssembly();};
  $("admit-pad").onclick=async()=>{
    AudioFX.unlock();
    if(!pad1.connected) await pair(false);
    if(!$("assembly").open) return;
    useMotion=!!pad1.connected;
    refreshAssembly();
    if(!useMotion) $("assembly-status").textContent=$("bt-status").textContent || T("未连接手柄","Pad unavailable");
  };
  $("assembly-go").onclick=()=>{
    $("assembly").close();
    AudioFX.unlock();
    void launchMode(useMotion);
  };

  $("seat-connect").onclick = () => { AudioFX.unlock(); if (pad1.connected) openSheet("device"); else pair(false); };
  function refreshLauncher(link = pad1) {
    if (state.duel?.finished) refreshFinish();
    const busy = pairing || link.phase === "connecting";
    if (isModeLocked(mode)) mode = "practice";
    const onboarded = !needsLesson();
    const connect = T("连接手柄", "Connect pad");
    const connecting = T("连接中…", "Connecting…");
    $("link0").dataset.phase = link.phase;
    $("link0").disabled = busy && !link.connected;
    $("pad-label").textContent = link.connected ? link.name || T("手柄已连接", "Pad connected") : busy ? connecting : connect;
    $("btn-connect-wand").disabled = busy && !link.connected;
    $("academy-start").textContent = !onboarded ? profile.stage ? T("继续入学","Continue") : modes.ceremony[2] : modes[mode][2];
    $("btn-connect-wand").textContent = busy ? connecting : link.connected ? T("手柄开局","Play with pad") : T("手柄直连","Quick pair");
    $("btn-connect-wand").title = link.connected
      ? !onboarded
        ? (profile.stage ? T("继续入学", "Continue enrolment") : modes.ceremony[2])
        : mode === "pvp"
          ? partner.connected ? T("开始双人 PK", "Start local duel") : T("准备双人 PK", "Set up local duel")
          : modes[mode][2]
      : busy ? connecting : !onboarded ? T("连接魔杖入学", "Connect & enrol") : connect;
    $("btn-mouse-start").textContent = screenPlay;
    if ($("assembly").open) refreshAssembly();
    $("wand-help").hidden = $("wand-settings").hidden = !link.connected;
    $("wand-lab").hidden = $("wand-test").hidden = !DEBUG || !link.connected;
    $("btn-view-cert").hidden = !(isOnboarded() && state.wand);
    $("mode-detail").textContent = !onboarded
      ? onboardingDetail()
      : mode === "pvp" && link.connected
        ? "P1 · " + link.name + "   /   P2 · " + (partner.connected ? partner.name : T("待连接", "Not connected"))
          + "　" + pairStatus()
        : modes[mode][1];
    const done = Math.max(0,Math.min(5,profile.stage-5));
    $("enrol-caption").textContent = !onboarded ? T("入学进度", "Enrolment") : T("观星台", "Observatory");
    $("enrol-name").textContent = !onboarded
      ? profile.stage < 5 ? T("魔杖选择你", "Meet your wand") : L(SPELLS[done].name)
      : modes[mode][0];
    $("enrol-status").textContent = !onboarded
      ? T("已学魔咒", "Spells learnt") + "   " + done + " / 5"
      : state.wand ? L(state.house.name)+"  /  "+L(state.wand.design.name) : T("借用魔杖 · 随机分配","Random loan wand");
    $("constellation").querySelectorAll("i").forEach((node,i)=>node.classList.toggle("lit",i<done));
    $("crew-count").textContent = (Number(!!link.connected)+Number(!!partner.connected))+" / 2";
    for(const [i,p] of [link,partner].entries()){
      $("seat-"+(i+1)).textContent = p.connected ? p.name || T("已连接","Ready") : T("空位","Open");
    }
    $("seat-connect").disabled=busy;
    $("seat-connect").textContent = link.connected ? T("手柄设置","Pad settings") : T("连接第 1 只手柄","Connect pad 1");
    const lockTag = T("需先入学", "Enrol first");
    const lockHint = T("新用户请先选魔杖、学完魔咒，即可解锁 PK。", "Meet your wand and finish the spell lessons to unlock duels.");
    document.querySelectorAll("[data-mode]").forEach(button => {
      const locked = isModeLocked(button.dataset.mode);
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
      if (locked) {
        button.dataset.locked = "true";
        button.dataset.lockTag = lockTag;
        button.title = lockHint;
      } else {
        delete button.dataset.locked;
        delete button.dataset.lockTag;
        button.removeAttribute("title");
      }
    });
  }

  function openMode(next) {
    if (isModeLocked(next) || (!isOnboarded() && next === "practice")) {
      resumeOnboarding();
      return;
    }
    mode = next;
    switchView(next === "pvp" ? "duel" : next);
    if (next === "pvp" && usePad && partner.connected) void startPair();
  }

  async function launchMode(withPad) {
    await Promise.race([scopeReady, new Promise(resolve => setTimeout(resolve, 700))]);
    launchOnPair = false;
    setInputMode(withPad && pad1.connected);
    if (usePad) {
      syncPadContext();
      if (!pad1.dual) {
        $("bt-status").textContent = T("1 号手柄需要支持双轴体感，请更新默认固件。", "Update the default firmware on pad 1 for dual-axis motion.");
        return;
      }
    }
    if (!invitation && enterRoom()) openMode(mode);
  }

  async function pair(thenPlay) {
    if (pad1.connected || pairing || pad1.phase === "connecting") return;
    launchOnPair = thenPlay;
    $("bt-status").textContent = T("请选择手柄，连接后会自动进入。", "Choose your controller. The game will open when it connects.");
    pairing = true;
    refreshLauncher();
    try {
      let zone;
      try { zone = window.PassportZone || (parent !== window && parent.PassportZone); } catch (_) {}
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
    button.onclick = () => {
      if (isModeLocked(button.dataset.mode)) {
        $("bt-status").textContent = T("新用户请先选魔杖、学完魔咒，即可解锁 PK。", "Meet your wand and finish the spell lessons to unlock duels.");
        return;
      }
      mode = button.dataset.mode;
      launchOnPair = false;
      $("bt-status").textContent = "";
      refreshLauncher();
    };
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
    AudioFX.unlock();
    setInputMode(pad1.connected);
    if (enterRoom()) { switchView("ceremony", true); showCert(); }
  };
  $("btn-disconnect").onclick = () => { closeSheet(); pad1.close(); };

  const STEPS = ["step-welcome", "step-grip", "step-lesson", "step-choosing", "step-house", "step-wand-cert", "step-wand-atlas"];
  const TALLY_STEPS = ["step-welcome", "step-house", "step-wand-cert"];
  const stepTitles = {
    "step-grip": T("重新校准", "Recalibrate"), "step-lesson": T("手势训练", "Gesture lessons"),
    "step-choosing": T("魔杖选择你", "Meet your wand"), "step-house": T("选择学院", "Choose a house"),
    "step-wand-cert": T("我的魔杖", "My wand"), "step-wand-atlas": T("十二魔杖图鉴", "The twelve wands")
  };

  function showStep(id) {
    gameClock.clearTimeout(reminder);
    document.body.dataset.room = id ? id.slice(5) : (state.view === "duel" && !state.duel ? "ready" : state.view);
    cancelStep();
    $("wand-plaque").hidden = true;
    STEPS.forEach(step => $(step).classList.toggle("hidden", step !== id));
    const lobby = id === "step-welcome";
    $("game-room").hidden = lobby;
    const parent = lobby ? $("gallery-stage") : $("hall-stage");
    if ($("world-canvas").parentElement !== parent) parent.prepend($("world-canvas"));
    if (world) {
      world.resize();
      if (lobby) { world.setCameraMode("gallery", true); refreshGallery(); }
      else overlay.resize();
    }
    document.body.classList.toggle("in-room", !lobby);
    $("room-title").textContent = stepTitles[id] || modes[state.view === "duel" ? mode : state.view][0];
    $("room-back").textContent = state.duel && !state.duel.finished ? T("暂停", "Pause") : T("← 大厅", "← Lobby");
    $("room-desk").scrollTop = 0;
    if (!inClass()) {
      overlay.guideSpellId=null;
      overlay.hidePointer = usePad || state.view==="duel" || state.step!=="choosing";
      overlay.trail=[];
      overlay.sparks.length=0;
    }
    const tallyVisible = TALLY_STEPS.includes(id);
    $("room-roll").hidden=!tallyVisible || lobby;
    $("house-register").classList.toggle("hidden", !tallyVisible);
    if (tallyVisible) {
      $(lobby ? "lobby-roll" : "room-roll").appendChild($("house-register"));
      renderTally(tally.counts());
    }
  }

  // ---------- Optional grip check, only from the wand settings ----------
  $("wand-settings").onclick = () => openSheet("device");
  $("wand-center").onclick = () => {
    if (!pad1.connected || !lastSample?.valid || !state.calibration.center(lastSample)) return;
    persist();
    aim.reset();
    $("device-note").textContent = T("已把现在的姿势设为中心。", "This is the center now.");
  };
  $("wand-calibrate").onclick = () => startGrip(pad1);
  $("wand-calibrate-p2").onclick = () => startGrip(partner);
  function startGrip(link) {
    if (!link.connected) return;
    closeSheet();
    if (!enterRoom()) return;
    setInputMode(true);
    switchView("ceremony", true);
    const side = link === partner ? "P2" : "P1";
    gripSession = {link, side, lastKeys: link.keys || 0,
      calibration: new WandCalibration(), samples: [], capturing:false};
    aim.reset();
    $("grip-heading").textContent = side + " · " + T("竖握魔杖", "Hold upright");
    $("room-title").textContent = side;
    $("btn-grip-next").textContent = T("返回大厅", "Back to lobby");
    state.step = "grip";
    state.gripPhase = "hold";
    state.flickPeak = state.rightHold = null;
    state.gripSeen = new Set();
    resetHold(false);
    overlay.guideSpellId = null;
    showStep("step-grip");
    world.setCameraMode("calibrate");
    renderGrip();
    setHud($("grip-text").textContent);
  }

  function renderGrip() {
    const link = gripSession?.link;
    const phase = link?.connected ? state.gripPhase : "mouse";
    if (gripSession && gripSession.spokenPhase !== phase) {
      gripSession.spokenPhase = phase;
      const cue = { hold: "grip", flick: "grip-right", left: "grip-left", sweep: "grip-sweep", check: "grip-ready" }[phase];
      // A quick confirmation should never be talked over. Offer help on a stalled step.
      gameClock.clearTimeout(gripSession.prompt);
      AudioFX.stopVoice();
      if (phase === "hold" || phase === "check") {
        const active = gripSession;
        active.prompt = gameClock.setTimeout(() => {
          if (gripSession === active && active.link.connected && state.gripPhase === phase &&
              !document.hidden && !$("sheet").open && (phase === "check" || !active.capturing)) AudioFX.speak(cue);
        }, 4800);
      } else if (cue && !document.hidden) AudioFX.speak(cue);
    }
    $("btn-grip-center").classList.toggle("hidden",phase !== "hold");
    $("room-title").textContent = (gripSession?.side || "P1") + " · " + (link?.name || stepTitles["step-grip"]);
    const lcd = (zh,en) => link?.displayLines(isEn ? en : zh);
    const steps = [
      T("① 竖握拿稳", "① Hold upright"),
      T("② 记录中心", "② Center"),
      phase === "sweep" ? T("③ 实战右扫","③ Sweep right") : phase === "left" ? T("③ 向左倾，再回正", "③ Tilt left and return") : T("③ 向右倾，再回正", "③ Tilt right and return")
    ];
    const current = { hold: [0, 1], flick: [2], left: [2], check: [2], sweep: [2], mouse: [] }[phase];
    const doneBefore = current.length ? Math.min(...current) : 0;
    $("grip-steps").innerHTML = steps.map((t, i) => `<span class="cal-pill${current.includes(i) ? " active" : i < doneBefore ? " done" : ""}">${t}</span>`).join("");
    const text = {
      hold: T("三个键朝自己。按上键或短按 OK，拿稳约 1 秒。也可以点下方「记录中心」。","Face the keys toward you. Press the top key, tap OK or click Record center. Hold still for a second."),
      flick: T("松开上键。杖尖慢慢向右倾斜一点，再回到刚才的位置。手腕不用拧。", "Release the top key. Lean the tip to your right, then return to center without twisting."),
      left: T("刚才的方向有些斜。现在向左轻倾，停一下再回正，不用按键。", "That tilt was diagonal. Without pressing a key, lean left, pause and return."),
      sweep: T("换成对战时的握法。按住上键向右画一横，画完松手。", "Use your duel grip. Hold the top key and sweep right, then release."),
      check: T("试试左右倾斜。收向自己，光点上移。压向屏幕，光点下移。按上键或短按 OK 继续。","Try leaning left and right. Pull back to move up, push away to move down. Press the top key or tap OK to continue."),
      mouse: T("手柄已断开。可以返回大厅重新连接，或继续在屏幕上练习。", "Pad disconnected. Reconnect from the lobby or practise on screen.")
    }[phase];
    $("grip-text").textContent = text;
    $("grip-feedback").textContent = "";
    $("btn-grip-next").classList.toggle("hidden", phase !== "check");
    $("btn-grip-redo").classList.toggle("hidden", phase !== "flick" && phase !== "left" && phase !== "check" && phase !== "sweep");
    $("btn-grip-flip").classList.toggle("hidden", phase !== "check" && phase !== "sweep");
    $("btn-grip-flip").textContent = phase === "sweep" ? T("返回方向测试","Back to test") :
      link?.motionPose && !link.motionFallback ? T("实战右扫校正","Calibrate right sweep") : T("方向不对？","Arrows reversed?");
    $("btn-grip-mouse").classList.toggle("hidden", phase !== "mouse");
    document.querySelector(".grip-figure").classList.toggle("pulse-ok", phase === "hold" || phase === "check");
    document.querySelectorAll("#tilt-pad [data-dir]").forEach(el => el.classList.remove("seen", "on"));
    world.updatePassportLCD(
      { hold: T("按上键或点OK", "TAP TOP OR OK"), flick: T("向右倾再回正", "TILT RIGHT"), left: T("向左倾再回正","TILT LEFT"), check: T("校准完成", "CALIBRATED"), sweep: T("上键右扫","SWEEP RIGHT"), mouse: T("等待连接", "CONNECT") }[phase],
      T("竖握 · 按上键或短按 OK", "Upright · tap top or OK")
    );
    if (phase === "hold") lcd([gripSession.side + " 校准", "竖握拿稳", "按上键或点OK"], ["CALIBRATE", "HOLD UPRIGHT", "TAP TOP OR OK"]);
    else if (phase === "flick") lcd(["方向校正", "杖尖向右倾", "再回正"], ["CALIBRATE", "TILT RIGHT", "THEN RETURN"]);
    else if (phase === "left") lcd(["方向校正","杖尖向左倾","再回正"],["CALIBRATE","TILT LEFT","THEN RETURN"]);
    else if (phase === "sweep") lcd([gripSession.side+" 右扫", "按住上键", "向右画一横"],["SWEEP RIGHT","HOLD TOP KEY","THEN RELEASE"]);
    else if (phase === "check") lcd(["校准完成", "晃晃看箭头", "按上键继续"], ["CALIBRATED", "WAVE TO TEST", "TOP: NEXT"]);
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
        if (state.gripSeen.size === 4) $("grip-feedback").textContent = T("四个方向都对！按上键继续。", "All four directions work! Press the top key to continue.");
      }
    });
  }

  function requestCenter() {
    if (!gripSession || state.gripPhase !== "hold") return;
    gripSession.capturing = true;
    gripSession.lastValidAt = performance.now();
    gripSession.waiting = false;
    $("grip-feedback").textContent = T("拿稳，正在记录中心…","Hold still while we record your center…");
  }
  $("btn-grip-center").onclick = requestCenter;

  function receiveGrip(s) {
    const g = gripSession;
    if (!g || document.hidden || window.MotionLessons?.open || $("sheet").open) return;
    const keys = s.keys & (KEY_CAST | KEY_OK);
    const pressed = keys && !(g.lastKeys & (KEY_CAST | KEY_OK));
    g.lastKeys = s.keys;
    if (state.gripPhase === "hold" && pressed) requestCenter();
    // A confirmation only consumes a button edge. Its pose may be invalid.
    if (state.gripPhase === "check" && pressed) { completeGrip(); return; }
    if (!s.valid || !Number.isFinite(s.roll) || !Number.isFinite(s.pitch)) return;
    g.lastValidAt = performance.now();
    if (g.waiting) {
      g.waiting = false;
      $("grip-feedback").textContent = state.gripPhase === "hold" ?
        T("姿态已恢复，竖握拿稳。","Signal restored. Hold upright and still.") : "";
    }
    if (state.gripPhase === "sweep") {
      const samples=g.sweep;
      if (keys & KEY_CAST) {
        if (samples.length<90) samples.push(s);
        $("grip-feedback").textContent = T("向右画一横，画完松手。","Sweep right, then release.");
      } else if (samples.length) {
        const learned=g.calibration.learnSweep(samples);
        samples.length=0;
        if (learned) {
          state.gripPhase="check";
          renderGrip();
          $("grip-feedback").textContent=g.side+T(" 右扫已校正，按 OK 继续。"," right sweep calibrated. Press OK to continue.");
          AudioFX.playChime(784,.24);
          setHud($("grip-feedback").textContent);
        } else {
          $("grip-feedback").textContent=T("这笔太短或转弯了。请再按住上键，向右画一横。","Try a longer, straight sweep right while holding the top key.");
        }
      }
      return;
    }
    pointWand(s, !!keys, g.calibration);
    showTiltArrows(aim.tilt);
    if (state.gripPhase === "hold") {
      if (!g.capturing) return;
      // A tap arms the capture. Only fresh, genuinely stable poses earn time.
      const samples = g.samples, at = s.at;
      if (Math.abs(Math.sin(s.pitch*Math.PI/180)*Math.cos(s.roll*Math.PI/180)) < .45) {
        samples.length = 0;
        setHold(0);
        $("grip-feedback").textContent = T("请竖起魔杖，三个键朝自己。","Hold upright with all three keys facing you.");
        return;
      }
      if (at - samples.at(-1)?.at > 240) samples.length = 0;
      samples.push(s);
      while (samples.length > 1 && (at-samples[0].at > 1200 || samples.length>80)) samples.shift();
      const k = Math.min(1,(at-samples[0].at)/750,samples.length/4);
      setHold(k);
      if (k < 1) return;
      if (!g.calibration.setCenter(samples)) {
        samples.splice(0, Math.ceil(samples.length/2));
        $("grip-feedback").textContent = T("握姿还在变。拿稳就会自动记录。","Steady the wand. Recording continues automatically.");
        return;
      }
      aim.reset();
      state.gripPhase = "flick";
      state.flickPeak = null;
      AudioFX.playChime(660, .18);
      AudioFX.stopVoice();
      resetHold(false);
      renderGrip();
      setHud($("grip-text").textContent);
      return;
    }
    const trigger = !!keys;
    if ((state.gripPhase === "flick" || state.gripPhase === "left") && !trigger) {
      // Learn a sustained direction, not the farthest noisy frame.
      const off = g.calibration.offsetDegrees(s);
      if (off >= 10 && off <= 94) {
        const path = state.flickPeak ||= [];
        path.push(s);
        if (path.length > 72) path.shift();
        if (path.length >= 3) $("grip-feedback").textContent = T("很好，慢慢回正。", "Now return to center.");
      } else if (off < 9 && state.flickPeak) {
        const path = state.flickPeak;
        state.flickPeak = null;
        const left = state.gripPhase === "left";
        const result = left ? g.calibration.learnHorizontal(state.rightHold,path) : g.calibration.learnHorizontal(path);
        if (!result.ok) {
          state.rightHold = result.needsLeft ? path : null;
          state.gripPhase = result.needsLeft ? "left" : "flick";
          renderGrip();
          setHud($("grip-text").textContent);
          if (!result.needsLeft) $("grip-feedback").textContent = T("再向右倾斜，停一下再回正。", "Pause on the right, then return.");
          return;
        }
        state.rightHold = null;
        aim.reset();
        if (g.link === pad1) state.calibration = g.calibration;
        state.gripPhase = "check";
        state.gripSeen = new Set();
        AudioFX.playChime(784, 0.35);
        renderGrip();
        setHud($("grip-text").textContent);
      }
      return;
    }
  }

  function completeGrip() {
    const g = gripSession;
    if (!g || state.gripPhase !== "check" || !g.link.connected) return;
    AudioFX.stopVoice();
    saveGrip(g.link, g.calibration);
    if (g.link === partner) secondGrip = g.calibration;
    else state.calibration = g.calibration;
    toLobby();
  }
  $("btn-grip-next").addEventListener("click", completeGrip);
  $("btn-grip-redo").addEventListener("click", () => {
    if (!gripSession) return;
    Object.assign(gripSession,{spokenPhase:null, calibration:new WandCalibration(), samples:[], capturing:false});
    state.flickPeak = state.rightHold = null;
    state.gripPhase = "hold";
    resetHold(false);
    aim.reset();
    renderGrip();
    setHud($("grip-text").textContent);
  });
  $("btn-grip-flip").addEventListener("click", () => {
    const g=gripSession;
    if (!g) return;
    if (state.gripPhase==="sweep") state.gripPhase="check";
    else if (g.link.motionPose && !g.link.motionFallback) {
      g.sweep=[];
      state.gripPhase="sweep";
      hideWand();
    } else state.gripPhase="flick";
    state.flickPeak = state.rightHold = null;
    renderGrip();
    setHud($("grip-text").textContent);
  });
  $("btn-grip-mouse").addEventListener("click", () => { toLobby(); launchMode(false); });

  // ---------- Lesson 2: gestures ----------
  // The mentor follows the actual input device, including a switch back to touch after disconnect.
  let reminder = 0;
  function inClass() { return state.view === "practice" || (state.view === "ceremony" && state.step === "lesson"); }
  const lessonId = () => state.view === "practice" ? state.activeSpellId : ORDER[state.lesson.index];
  function mentorCue(id) {
    if (teachingInput === "pad" || id === "stupefy") return teachingInput + "-" + id;
    return "teach-" + id;
  }
  function teach(id, speak) {
    const coach = $("coach");
    const s = byId(id);
    $("scene-caption").classList.toggle("long",id==="patronum");
    $("scene-caption").querySelector("small").textContent=L(s.spot.title);
    $("scene-caption").querySelector("b").textContent=s.latin.replace("!","");
    overlay.demoT=0;
    overlay.guidePause=0;
    const slot = state.view === "practice" ? "#practice-drawer" : "#step-lesson";
    document.querySelector(slot + " .coach-slot").appendChild(coach);
    coach.hidden = false;
    const pad = teachingInput === "pad", finger = teachingInput === "touch";
    coach.dataset.input = teachingInput;
    coach.dataset.phase = "hold";
    const steps = [pad ? T("按住上键", "Hold top button") : finger ? T("按住画面", "Touch the scene") : T("按住鼠标左键", "Hold left click"),
      L(s.gesture), finger ? T("抬手施法", "Lift to cast") : T("松开施法", "Release to cast")];
    coach.querySelectorAll("li").forEach((li, i) => { li.textContent = steps[i]; });
    $("coach-play").disabled = !AudioFX.voiceEnabled;
    if (!speak) return;
    gameClock.clearTimeout(reminder);
    if (!document.hidden) AudioFX.speak(mentorCue(id));
    if (pad) reminder = gameClock.setTimeout(() => {
      if (!inClass() || teachingInput !== "pad" || lessonId() !== id || document.hidden || $("sheet").open ||
          state.stroke || coach.dataset.phase !== "hold" || !pad1.connected) return;
      coach.dataset.phase = "repeat";
      AudioFX.speak("pad-retry");
    }, 10700);
  }
  $("coach-play").onclick = () => {
    if (!inClass() || state.stroke || !canCast()) return;
    AudioFX.unlock();
    teach(lessonId(), true);
    setHud(castHint(teachingInput));
  };
  function shortStroke() {
    const pad = teachingInput === "pad";
    const coach = $("coach");
    coach.dataset.phase = "repeat";
    const message = pad ? T("按住上键别松，画完这一笔再松开。", "Keep holding the top button until you finish the stroke.") : castHint(teachingInput);
    setHud(message);
    $(state.view === "practice" ? "spot-result" : "lesson-feedback").textContent = message;
    if (pad && !AudioFX.finishClip) AudioFX.speak("pad-retry");
  }

  function startLessons() {
    switchView("ceremony", true);
    state.step = "lesson";
    const index = Math.max(0, Math.min(ORDER.length - 1, profile.stage - 5));
    state.lesson = { index, attempts: 0, results: { ...profile.lessons } };
    showStep("step-lesson");
    world.setCameraMode("practice");
    overlay.guideOffset = -.077;
    renderLesson(true);
  }

  function renderLesson(announce) {
    const id = ORDER[state.lesson.index];
    const s = byId(id);
    $("step-lesson").style.setProperty("--ink",s.color);
    $("chapter-number").textContent="0"+(state.lesson.index+1)+" / 05";
    $("lesson-steps").innerHTML = ORDER.map((sid, i) => {
      const cls = i === state.lesson.index ? " active" : (i < state.lesson.index || state.lesson.results[sid]) ? " done" : "";
      return `<span class="cal-pill${cls}">${byId(sid).icon} ${spellName(sid)}</span>`;
    }).join("");
    $("lesson-icon").innerHTML='<img alt="" src="'+window.AcademyGallery.gem(id)+'">';
    $("lesson-icon").style.color = s.color;
    $("lesson-name").textContent = L(s.name);
    $("lesson-latin").textContent = L(s.gesture);
    $("lesson-hint").textContent = L(s.hint);
    $("lesson-effect").textContent = `${T("决斗中：", "In a duel: ")}${L(s.effect)}`;
    $("lesson-feedback").textContent = "";
    $("btn-lesson-skip").textContent=T("跳过这个手势","Skip this gesture");
    overlay.demoT = 0;
    overlay.hidePointer = usePad;
    overlay.guideSpellId = id;
    world.setPracticeProp(id);
    setHud(castHint(teachingInput));
    lcd([s.lcd.zh, s.gesture.zh, "按住上键画咒"], [s.lcd.en, s.gesture.en.toUpperCase(), "HOLD TOP + DRAW"]);
    teach(id, announce);
  }

  function lessonCast(res, meta) {
    window.MotionGames?.recordPlay?.();
    const id = ORDER[state.lesson.index];
    const s = byId(id);
    if (state.lesson.results[id]) return;
    if (res?.matched && res.id === id) {
      $("coach").dataset.phase = "success";
      $("btn-lesson-skip").textContent=state.lesson.index===ORDER.length-1
        ? T("已掌握 · 查看证书","View certificate") : T("已掌握 · 下一招","Learned · Next");
      gameClock.clearTimeout(reminder);
      AudioFX.stopVoice();
      overlay.guideSpellId = null;
      state.lesson.results[id] = { score: res.score, duration: meta.duration, size: meta.size };
      world.triggerPractice3D(id);
      AudioFX.playSpell(id, res.tier);
      AudioFX.callSpell(id);
      $("lesson-feedback").textContent = `${tierLabel(res.tier)} ${Math.round(res.score * 100)}%`;
      setHud(s.icon + " " + L(s.name) + " · " + $("lesson-feedback").textContent);
      lcd([s.lcd.zh, "成功!", `${Math.round(res.score * 100)}%`], [s.lcd.en, "NICE!", `${Math.round(res.score * 100)}%`], 1200);
      afterStep(nextLesson, 1400);
      return;
    }
    $("coach").dataset.phase = "repeat";
    state.lesson.attempts++;
    AudioFX.playMiss();
    const pad = meta.source === "pad";
    let msg = res?.matched
      ? T(`这是「${spellName(res.id)}」，再试试「${L(s.name)}」`, `That was ${spellName(res.id)} — try ${L(s.name)}`)
      : T("没认出来：动作再大一点、干脆一点", "Not recognised — make it bigger and crisper");
    if (!res) msg = pad ? T("按住上键，杖尖再摆远一点，画完再松手。", "Hold the top button, move further, then release.") : T("轨迹太短了，试着画大一点", "That stroke was too short. Try a larger gesture.");
    if (pad && id === "expelliarmus" && res && !res.matched) {
      msg = T("上键别松。先向右，往左下折回，再向右收尾。", "Keep holding the top key. Right, down-left, then right again.");
    }
    // Close to upright nothing tells how the pad is turned in the hand. A lean does.
    if (pad && state.lesson.attempts === 2) msg += " · " + T("杖尖再朝屏幕倾一点", "Lean the tip further toward the screen");
    if (state.lesson.attempts >= 3) msg += " · " + castHint(teachingInput);
    if (pad && state.lesson.attempts === 2 && !AudioFX.finishClip) AudioFX.speak(mentorCue(id));
    $("lesson-feedback").textContent = msg;
    setHud(castHint(teachingInput));
  }

  function nextLesson() {
    if (state.view !== "ceremony" || state.step !== "lesson") return;
    cancelStep();
    // A skipped or completed lesson must never grade its last stroke against the next spell.
    cancelStroke();
    const id = ORDER[state.lesson.index];
    const result = state.lesson.results[id];
    const lessons = { ...profile.lessons };
    if (result) {
      lessons[id] = {
        score: result.score,
        duration: Math.min(10000, Math.round(result.duration)),
        size: Math.min(360, Math.round(result.size))
      };
    }
    const nextStage = Math.max(profile.stage, 5 + state.lesson.index + 1);
    saveProfile({ stage: Math.min(10, nextStage), lessons });
    if (profile.stage >= 10) {
      showCert(true);
      return;
    }
    state.lesson.index = Math.max(0, Math.min(ORDER.length - 1, profile.stage - 5));
    state.lesson.attempts = 0;
    state.lesson.astray = null;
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
  // Eight stars encode the bond on a certificate and the local versus cards.
  // The public room contract deliberately carries no personal seal or pad ID.
  function bondStars(seal) {
    const stars = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    stars.setAttribute("viewBox", "0 0 180 40");
    stars.setAttribute("class", "bond-stars");
    stars.setAttribute("aria-hidden", "true");
    const points = Array.from(seal, (c, i) => [13 + 22*i, 8 + parseInt(c, 16)*1.6]);
    stars.innerHTML = `<polyline points="${points.join(" ")}" fill="none" stroke="currentColor" stroke-width="1" opacity=".7"/>`
      + points.map(([x,y], i) => i % 3 === 1
        ? `<path transform="translate(${x} ${y})" d="M0 -7L1.6 -1.6L6 0L1.6 1.6L0 7L-1.6 1.6L-6 0L-1.6 -1.6Z" fill="#fff2c6"/>`
        : `<circle cx="${x}" cy="${y}" r="2.3" fill="currentColor"/>`).join("");
    return stars;
  }

  function showPlaque(wand) {
    const plaque = $("wand-plaque");
    plaque.hidden = false;
    plaque.style.setProperty("--aura", wand.core.aura);
    const title = document.createElement("strong");
    title.textContent = L(wand.design.name);
    const inscription = document.createElement("span");
    inscription.textContent = isEn ? L(wand.style.name) : wand.design.name.en;
    plaque.replaceChildren(title, inscription);
    if (wand.seal) plaque.prepend(bondStars(wand.seal));
  }

  function wandTile(wand, tag, label) {
    const tile = document.createElement(tag);
    tile.style.setProperty("--aura", wand.core.aura);
    const photo = document.createElement("img");
    photo.src = world.wandPortrait(wand);
    photo.alt = "";
    const name = document.createElement("b");
    name.textContent = L(wand.design.name);
    const index = document.createElement("small");
    index.textContent = label;
    tile.append(index, photo, name);
    return tile;
  }

  function startChoosing(replay = false) {
    const wand = replay ? state.wand : ensureWandSeed();
    if (!wand || (replay && !isOnboarded())) return;
    switchView("ceremony", true);
    state.step = "choosing";
    const trial = state.trial = { ...trialPlan(wand), replay,
      index: replay ? 0 : Math.max(0, Math.min(2, profile.stage - 1)), busy: true, ready: false };
    showStep("step-choosing");
    world.setCameraMode("draw");
    world.resetTrials();
    $("btn-stop-replay").hidden = !replay;
    $("btn-skip-wand").hidden = replay;
    $("btn-try-wand").hidden = false;
    AudioFX.speak("choose");
    presentTrial();
  }

  function lightCases(bonded = false) {
    const { wands, index, winner } = state.trial;
    $("choose-trials").replaceChildren(...wands.map((wand, i) => {
      const label = T("第 " + (i + 1) + " 支", "No. " + (i + 1));
      const sealed = !bonded && (i > index || i === winner);
      const tile = sealed ? document.createElement("div") : wandTile(wand, "div", label);
      if (sealed) {
        tile.classList.add("sealed");
        tile.innerHTML = `<small>${label}</small><span aria-hidden="true">✧</span><b>${T("未开启", "Sealed")}</b>`;
      }
      tile.classList.toggle("active", !bonded && i === index);
      tile.classList.toggle("done", bonded || i < index);
      tile.classList.toggle("bonded", bonded && i === winner);
      return tile;
    }));
  }

  function presentTrial() {
    const trial = state.trial, i = trial.index;
    const wand = trial.wands[i], last = i === trial.winner;
    trial.busy = true;
    $("btn-try-wand").disabled = true;
    lightCases();
    if (last) world.waitForLastCase();
    else world.presentTrialWand(i, wand);
    $("choose-line").textContent = last ? T("最后一只杖盒", "The last case") : L(wand.design.name);
    $("choose-sub").textContent = last
      ? T("等等……你听见了吗？还没碰它，盒子就自己在响。", "Listen… the case is humming before you even touch it.")
      : [L(wand.wood.name), L(wand.core.name)].join(" · ") + "　" + (i
        ? T("来，换这一支。", "Here, try this one.") : T("挥一下，看看它的脾气。", "Give it a wave and see what happens."));
    setHud(usePad ? T("轻挥魔杖，或按住上键画一笔", "Wave or hold the top key and draw")
      : T("在场景中画一笔，或点「挥杖试试」", "Draw on the scene or tap “Give it a wave”"));
    lcd(["魔杖铺", last ? "最后一只杖盒" : "第" + (i + 1) + "支 " + wand.design.name.zh, "轻挥或上键画"],
      ["WAND SHOP", last ? "THE LAST CASE" : (i + 1) + " " + wand.design.name.en.toUpperCase(), "WAVE OR HOLD TOP"]);
    afterStep(() => {
      trial.busy = false;
      $("btn-try-wand").disabled = false;
    }, 520);
  }

  async function trialWave() {
    const trial = state.trial;
    if (state.view !== "ceremony" || state.step !== "choosing" || trial.busy) return;
    trial.busy = true;
    trial.ready = false;
    $("btn-try-wand").disabled = true;
    const i = trial.index;
    if (!trial.replay) {
      saveProfile({ stage: Math.max(profile.stage, i + 2) });
    }
    if (i === trial.winner) {
      // Keep the last case shut until the player's third wave. Give the
      // wand a moment to fly forward before the keeper announces the bond.
      $("btn-try-wand").hidden = true;
      $("btn-skip-wand").hidden = true;
      $("choose-line").textContent = T("它在回应你……", "It hears you…");
      $("choose-sub").textContent = T("一道光从盒缝里透了出来。", "A ray of light slips through the lid.");
      setHud(T("魔杖醒了", "The wand awakens"));
      const wand = trial.wands[i];
      world.presentTrialWand(i, wand);
      world.trialChosen(hex(wand.core.aura));
      AudioFX.playWandDraw();
      afterStep(() => revealBond(trial), 1190);
      return;
    }
    if (i === 0) {
      world.trialMisfire();
      AudioFX.playImpact(true);
      $("choose-line").textContent = T("当心，火星！", "Mind the sparks!");
      $("choose-sub").textContent = T("它差点把整排蜡烛都掀翻了。快把它放回去！", "It nearly knocked down every candle. Quick, put it back!");
      setHud(T("这支脾气太大了！", "Quite a temper!"));
      lcd(["火星四溅！","快放回去",""], ["SPARKS!", "PUT IT BACK", ""]);
    } else {
      world.trialFizzle();
      AudioFX.playMiss();
      $("choose-line").textContent = T("噗……熄了？", "Pfft… it's out?");
      $("choose-sub").textContent = T("杖尖耷拉下来，冒出一缕青烟。它睡着了。", "The tip droops. A wisp of smoke, and it's fast asleep.");
      setHud(T("这支也不太合拍。", "Still not quite right."));
      lcd(["冒青烟了","换下一支",""], ["JUST SMOKE", "TRY THE NEXT", ""]);
    }
    afterStep(() => {
      trial.index++;
      presentTrial();
    }, i === 0 ? 2200 : 2000, AudioFX.speak(i === 0 ? "misfire" : "fizzle"));
  }

  function revealBond(trial) {
    const i = trial.winner, wand = trial.wands[i];
    lightCases(true);
    showPlaque(wand);
    AudioFX.playChime(784, 1.4, "sine", .045);
    $("choose-line").textContent = T("是魔杖选择巫师，它选中了你", "It is the wand that chooses the wizard. And it has chosen you.");
    $("choose-sub").textContent = T(`「${L(wand.design.name)}」认出了你。`,
      `${L(wand.design.name)} has chosen you.`) + " " + L(wand.design.story);
    setHud(state.lesson.results[wand.coreId] ? L(wand.core.reason) : L(wand.title));
    lcd(["魔杖选中了你", wand.design.name.zh, wand.core.name.zh],
      ["THE WAND CHOSE YOU", wand.design.name.en.toUpperCase(), wand.core.name.en.toUpperCase()], 4000);
    afterStep(() => {
      if (trial.replay) return showCert(false);
      applyWand(state.pendingWand, false);
      persist();
      startHouse();
    }, 3700, AudioFX.speak("wand-chose-you"), 9000);
  }

  function skipWandSelection() {
    const trial = state.trial;
    if (state.view !== "ceremony" || state.step !== "choosing" || trial.replay) return;
    cancelStep();
    AudioFX.stopVoice();
    world.resetTrials();
    const wand = ensureWandSeed();
    const house = wand.house || HOUSES[0];
    saveProfile({ stage: Math.max(profile.stage, 5), wandSkipped: true, house: house.id });
    applyWand(wand, false);
    const sn = padSN();
    if (sn) {
      tally.remember(sn, house.id);
      void window.MagicEnrolment.syncHouseVote(sn, house.id).then(res => { if (res) tally.refresh(); });
    }
    persist();
    startLessons();
  }

  $("btn-try-wand").onclick = () => { AudioFX.unlock(); trialWave(); };
  $("btn-skip-wand").onclick = () => { AudioFX.unlock(); skipWandSelection(); };
  $("btn-replay-wand").onclick = () => { AudioFX.unlock(); startChoosing(true); };
  $("btn-stop-replay").onclick = () => showCert(false);

  function applyWand(wand, announce) {
    state.wand = wand;
    if (!announce) return;
    $("step-wand-cert").style.setProperty("--aura", wand.core.aura);
    $("wand-family").textContent = L(wand.style.name);
    $("wand-seal").textContent = T("契印 ", "Bond ") + wand.seal.slice(0,4) + " · " + wand.seal.slice(4);
    $("wand-title").textContent = L(wand.design.name);
    $("wand-spec").textContent = L(wand.title) + " · " + L(wand.spec);
    $("wand-persona").textContent = L(wand.design.story) + (state.lesson.results[wand.coreId] ? " " + L(wand.core.reason) + T("。", ".") : "");
    [["power", "stat-power"], ["precision", "stat-prec"], ["affinity", "stat-aff"]].forEach(([k, id]) => {
      $(id).style.width = `${wand.stats[k]}%`;
      $(`${id}-v`).textContent = wand.stats[k];
    });
  }

  function showCert(announce = true) {
    if (!isOnboarded() || !(state.wand || state.pendingWand)) return;
    cancelStroke();
    AudioFX.stopVoice();
    applyWand(state.wand || state.pendingWand, true);
    const h = state.house;
    $("cert-house").innerHTML = `<span class="house-swatch" style="--house:${h.color}"></span><b style="color:${h.color}">${L(h.name)}</b><span class="muted">${L(h.colorName)}</span>`;
    state.step = "cert";
    showStep("step-wand-cert");
    showPlaque(state.wand);
    setHud(T("这支魔杖已保存在当前浏览器中，电脑决斗与双人 PK 已解锁。", "Your wand is saved in this browser. Computer and two-player duels are unlocked."));
    lcd(["我的魔杖", state.wand.design.name.zh, "下键 = 练咒语"], ["MY WAND", state.wand.design.name.en.toUpperCase(), "BOTTOM: PRACTICE"]);
    world.setCameraMode("wand_reveal");
    world.showRevealedWand(state.wand);
    world.setHouseGlow(hex(state.wand.core.aura));
    if (announce) AudioFX.speak("wood-" + state.wand.wood.id, "core-" + state.wand.coreId);
  }

  function showAtlas(fromCert) {
    if (!enterRoom()) return;
    setInputMode(pad1.connected);
    switchView("ceremony", true);
    state.step = "atlas";
    showStep("step-wand-atlas");
    const mine = state.houseChosen ? state.wand : null;
    const items = DESIGNS.map(model => model === mine?.design ? mine : specimen(model));
    const list = $("wand-atlas-list");
    function inspect(wand, i) {
      for (const tile of list.children) tile.setAttribute("aria-pressed", String(tile === list.children[i]));
      $("step-wand-atlas").style.setProperty("--aura", wand.core.aura);
      $("atlas-title").textContent = L(wand.design.name);
      $("atlas-family").textContent = L(wand.style.name);
      $("atlas-number").textContent = String(i + 1).padStart(2, "0") + " / " + items.length;
      $("atlas-story").textContent = L(wand.design.story);
      setHud([wand === mine ? T("我的魔杖", "My wand") : T("图鉴预览", "Preview"),
        L(wand.wood.name), L(wand.core.name)].join(" · "));
      showPlaque(wand);
      world.showRevealedWand(wand);
      world.setHouseGlow(hex(wand.core.aura));
    }
    world.setCameraMode("wand_reveal");
    list.replaceChildren(...items.map((wand, i) => {
      const tile = wandTile(wand, "button", wand === mine ? T("我的", "Mine") : String(i + 1).padStart(2, "0"));
      tile.classList.toggle("mine", wand === mine);
      tile.onclick = () => inspect(wand, i);
      return tile;
    }));
    const index = mine ? items.indexOf(mine) : 0;
    inspect(items[index], index);
    $("btn-atlas-done").textContent = fromCert ? T("返回我的魔杖", "Back to my wand") : T("返回大厅", "Back to lobby");
    $("btn-atlas-done").onclick = () => fromCert ? showCert(false) : toLobby();
  }
  $("btn-wand-atlas").onclick = () => showAtlas(false);
  $("btn-cert-atlas").onclick = () => showAtlas(true);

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
    if (profile.stage !== 4) return;
    ensureWandSeed();
    applyWand(state.wand || state.pendingWand, false);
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
    world.showRevealedWand(state.wand);
    setHud(usePad ? T("对准喜欢的学院徽章，按下键确认", "Aim at a crest and tap the bottom key") : T("点选一种学院颜色", "Tap a house colour"));
    $("house-sub").textContent = usePad
      ? T(`你的魔杖有点偏向${L(lean.name)}，但选择权在你。对准喜欢的徽章按下键，之后开始学习魔咒。`, `Your wand leans toward ${L(lean.name)}, but the choice is yours. Aim at any crest and tap the bottom key. Then learn the spells.`)
      : padSN() ? T("点选你喜欢的学院颜色，随后开始学习魔咒。手柄已连接，这次选择会计入学院人数。", "Tap your house colour, then start spell lessons. Your connected pad counts towards its house.")
        : T("选一种喜欢的颜色，随后开始学习魔咒。你的魔杖与学院会保存在当前浏览器。", "Choose a colour, then start spell lessons. Your wand and house are saved in this browser.");
    $("house-banners").innerHTML = HOUSES.map((h, i) => `
      <button class="house-banner" data-idx="${i}" style="--house:${h.color}">
        <span class="house-crest">${h.crest}</span>
        <b>${L(h.name)}</b>
        <span class="house-color">${L(h.colorName)}</span>
        <span class="house-motto">${L(h.motto)}</span>
      </button>`).join("");
    document.querySelectorAll(".house-banner").forEach(btn => {
      for (const type of ["mouseenter", "focus"]) btn.addEventListener(type, () => hoverHouse(Number(btn.dataset.idx)));
      btn.addEventListener("click", () => {
        AudioFX.unlock();
        confirmHouse(Number(btn.dataset.idx));
      });
    });
    hoverHouse(state.houseHover, true);
    if (usePad) AudioFX.stopVoice(); else AudioFX.speak("house-touch");
  }

  function hoverHouse(idx, force = false) {
    if (!force && idx === state.houseHover) return;
    state.houseHover = idx;
    const h = HOUSES[idx];
    document.querySelectorAll(".house-banner").forEach((b, i) => b.classList.toggle("active", i === idx));
    world.setHouseGlow(h.hex);
    overlay.pointer.color = h.color;
    if (!force) AudioFX.playChime(440 + idx * 110, 0.18, "sine", 0.06);
    lcd(["下键确认学院", `< ${h.name.zh} >`, "选你喜欢的"], ["BOTTOM KEY: OK", `< ${h.name.en.toUpperCase()} >`, "YOUR CHOICE"]);
  }

  function confirmHouse(idx, immediate = false) {
    if (state.houseBusy) return;
    state.houseBusy = true;
    const h = HOUSES[idx] || HOUSES[0];
    saveProfile({ stage: Math.max(profile.stage, 5), house: h.id });
    const sn = padSN();
    if (sn) {
      tally.remember(sn, h.id);
      void window.MagicEnrolment.syncHouseVote(sn, h.id).then(res => { if (res) tally.refresh(); });
    }
    persist();
    if (immediate) {
      AudioFX.stopVoice();
      startLessons();
      return;
    }
    world.houseChosen(h.hex);
    [392, 523, 659, 784].forEach((f, n) => gameClock.setTimeout(() => AudioFX.playChime(f, 0.9, "sine", 0.09), n * 120));
    $("house-sub").textContent = sn
      ? T(`欢迎加入${L(h.name)}！接下来学习 5 招五行魔咒。`, `Welcome to ${L(h.name)}! Next, let's learn the five elemental spells.`)
      : T(`欢迎加入${L(h.name)}！接下来学习 5 招五行魔咒。`, `Welcome to ${L(h.name)}! Next, let's learn the five elemental spells.`);
    lcd(["欢迎加入", h.name.zh, h.colorName.zh], ["WELCOME TO", h.name.en.toUpperCase(), h.colorName.en.toUpperCase()], 2500);
    renderTally(tally.counts(), h.id);
    afterStep(startLessons, 2200, AudioFX.speak("join-" + h.id));
  }

  $("btn-skip-house").addEventListener("click", () => {
    AudioFX.unlock();
    const lean = state.wand?.house || HOUSES[0];
    const idx = Math.max(0, HOUSES.findIndex(h => h.id === lean.id));
    confirmHouse(idx, true);
  });

  function renderTally(counts, pulseId) {
    const max = Math.max(...Object.values(counts));
    const mine = state.houseChosen ? state.house.id : null;
    $("tally-cols").innerHTML = HOUSES.map(h => {
      const n = counts[h.id] || 0;
      const fill = Math.max(8, Math.round((n / max) * 92));
      const cls = (h.id === mine ? " mine" : "") + (h.id === pulseId ? " pulse" : "");
      return `<div class="tally-col${cls}" style="--house:${h.color}">
        <div class="tally-count">${n}</div>
        <div class="tally-tube"><div class="tally-fill" style="height:${fill}%;--roll:${fill}%"></div></div>
        <div class="tally-name">${L(h.name)}</div>
      </div>`;
    }).join("");
    const sn = padSN();
    $("tally-note").textContent = sn
      ? T(`本机：${sn}${tally.houseOf(sn) ? " · 已入学" : ""}`, `This pad: ${sn}${tally.houseOf(sn) ? " · enrolled" : ""}`)
      : T("每台设备（SN）计一票", "One vote per device (SN)");
  }
  tally.onChange(counts => {
    if (!$("house-register").classList.contains("hidden")) renderTally(counts);
  });

  $("btn-cert-duel").addEventListener("click", () => openMode("duel"));
  $("btn-cert-practice").addEventListener("click", () => openMode("practice"));
  $("btn-cert-pvp").addEventListener("click", () => openMode("pvp"));

  // ---------- Navigation ----------
  const webHistory = () => parent === window && !window.AndroidMotionPad;
  let sheetKind = "";
  let sheetOpener = null;

  function createScene() {
    if (!world) {
      try { world = new window.MagicWorld3D($("world-canvas")); }
      catch (err) {
        console.error("Academy scene", err);
        $("bt-status").textContent = T("3D 场景未能启动，请开启硬件加速或更新系统 WebView 后重试。", "The 3D scene could not start. Enable hardware acceleration or update Android System WebView and try again.");
        return false;
      }
    }
    return true;
  }

  function enterRoom() {
    if (!createScene()) return false;
    if ($("game-room").hidden && webHistory() && !history.state?.magicRoom) {
      history.pushState({ ...history.state, magicRoom: true }, "");
    }
    requestFrame();
    return true;
  }

  function switchView(next, keepStep = false) {
    if (gripSession) {
      gripSession = null;
      aim.reset();
      resetHold(false);
    }
    if (state.view === "ceremony" && state.step === "choosing") world?.resetTrials();
    cancelStep();
    AudioFX.stopVoice();
    DuelAudio.stop();
    cancelStroke();
    state.view = next;
    if (!usePad && next !== "ceremony") hideWand();
    overlay.hidePointer = usePad || next === "duel";
    if (next !== "duel") hideDuelOverlay();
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
      overlay.guideOffset = -.077;
      selectPracticeSpell(state.activeSpellId, true);
    } else if (next === "duel") {
      world.setCameraMode("duel");
      world.wiz1.sash.material.color.setHex(state.house.hex);
      world.wiz2.sash.material.color.setHex(houseById(AI_RIVALS[0].houseId).hex);
      world.clearExchange();
      hideDuelOverlay();
      renderRivals();
      setHud(mode === "pvp" ? T("双人同屏 · 按住上键画咒，松开施法", "Same screen · hold the top key, draw and release") : T("选择一位对手", "Pick an opponent"));
      // Only a click on the page may open the Bluetooth picker, so the pad cannot connect wand 2.
      if (mode === "pvp") lcd(["双人 PK", "点屏幕连2号", "按住上键画咒"], ["TWO-PLAYER DUEL", "CLICK: ADD WAND 2", "HOLD TOP + DRAW"]);
      else lcd(["决斗俱乐部", "下键选对手", "按住上键画咒"], ["DUELING CLUB", "BOTTOM KEY: PICK", "HOLD TOP + DRAW"]);
    }
  }

  function toLobby(fromHistory = false) {
    closeSheet();
    launchOnPair = false;
    setInputMode(false);
    cancelDual();
    state.duel = null;
    if (partner.phase === "connecting") partner.close();
    switchView("ceremony");
    for (const link of [pad1, partner]) link.displayLines(T(["魔法学院", "下键 = 确认", "按住上键画咒"], ["FOLO MAGIC", "BOTTOM KEY = OK", "HOLD TOP + DRAW"]));
    refreshLauncher();
    $("academy-start").focus({ preventScroll: true });
    if (!fromHistory && webHistory() && history.state?.magicRoom) history.back();
  }

  // The scorecard owns the finished duel until an explicit choice. This
  // leaves both the winning pose and the two original wands available.
  let finishPage = 0;
  let finishError = "";
  function resultFirst() {
    if (!$("result-pair").hidden) {
      if ($("finish-link").hidden) return "#finish-screen";
      return $("finish-link").disabled ? "#finish-back" : "#finish-link";
    }
    return $("btn-rematch").hidden ? "#btn-result-pk" : "#btn-rematch";
  }

  function presentScore(d) {
    const { match, combat, seat } = d;
    const winner = match.winner, ended = match.status === "left", draw = winner < 0;
    const move = ended || draw ? null : combat ? combat.fighters[winner].lastHit : match.last?.moves?.[winner];
    const tone = ended || draw ? "even" : winner === seat || d.kind === "local" ? "gold" : "blue";
    $("sheet").dataset.tone = tone;
    $("sheet").classList.toggle("turn-score", !combat);
    $("finish-mode").textContent = (d.kind === "local" ? T("同屏双人", "Local duel") : T("决斗俱乐部", "Duelling club")) +
        (combat ? T("   /   即时决斗", "   /   Live") : T("   /   第 " + (match.last?.round || 1) + " 回合", "   /   Round " + (match.last?.round || 1)));
    $("finish-note").textContent = ended ? T("有玩家已离开对决。", "A player left the duel.") :
      move && E.byId[move] ? T("制胜咒语　", "Winning spell   ") + spellOf(move) :
      draw ? T("势均力敌，握手言和。", "Evenly matched.") : "";
    $("result-detail").textContent = ended ? $("finish-note").textContent : $("round-result").textContent;
    const gestures = d.gestures?.some(s => s.attempts > 0);
    const heading = document.createElement("tr");
    for (const title of [T("巫师", "Wizard"), T("生命", "HP"), ...(combat ?
        [T("命中", "Hits"), T("最高连击", "Best chain"), ...(gestures ? [T("识别出招", "Gestures")] : [])] : [T("最后一招", "Last spell")])]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = title;
      heading.append(th);
    }
    $("finish-columns").replaceChildren(heading);
    $("finish-record").replaceChildren(...[seat, 1 - seat].map((side, i) => {
      const tr = document.createElement("tr");
      const wand = d.wands[i], f = combat?.fighters[side], last = match.last?.moves?.[side];
      if (!ended && side === winner) tr.className = "laureate";
      const name = document.createElement("th");
      name.scope = "row";
      const owner = document.createElement("b"), wandName = document.createElement("small");
      owner.textContent = $("p" + (i + 1) + "-name").textContent;
      wandName.textContent = $("p" + (i + 1) + "-wand").textContent;
      wandName.style.setProperty("--spark", wand.core.aura);
      name.append(owner, wandName);
      tr.append(name);
      for (const value of [match.hp[side], ...(f ? [f.hits, f.best] : [last && E.byId[last] ? spellOf(last) : "—"])]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      if (gestures) {
        const { accepted, attempts } = d.gestures[side];
        const td = document.createElement("td");
        td.className = "gesture-total";
        td.textContent = attempts ? accepted + "/" + attempts : "—";
        tr.append(td);
      }
      return tr;
    }));
    showPairing(false);
    document.body.classList.add("show-result");
    window.AcademyFinale.start(world, d);
  }

  function showPairing(join) {
    ++finishPage;
    finishError = "";
    $("sheet").classList.toggle("pairing", join);
    $("sheet").classList.toggle("long-title", !join && state.duel.kind === "local");
    $("sheet-title").textContent = join ? T("双人 PK", "Two-player") : state.duel.resultTitle;
    $("result-summary").hidden = $("pause-actions").hidden = join;
    $("result-pair").hidden = !join;
    refreshFinish();
    $("sheet").scrollTop = 0;
    if ($("sheet").open) (join ? document.querySelector(resultFirst()) : $("btn-result-pk")).focus({preventScroll:true});
  }

  function duplicatePads() {
    return pad1.connected && partner.connected && !!((padSN() && padSN() === padSN(partner)) ||
      (pad1.device && pad1.device === partner.device));
  }

  function refreshFinish() {
    if (sheetKind !== "result" || !state.duel?.finished) return;
    const pads = [pad1, partner];
    const conflict = duplicatePads();
    const available = pads.map((link, i) => !!(link.connected && link.dual && (!i || !conflict)));
    const n = available.filter(Boolean).length;
    const busy = pairLoading || pairing || pads.some(link => link.phase === "connecting");
    const local = state.duel.kind === "local";
    $("finish-pk-caption").textContent = local ? (state.duel.dual ? T("手柄设置", "Pad setup") : T("连接手柄", "Add pads")) : T("双人 PK", "Two-player duel");
    $("finish-pads").textContent = local ? T("手柄 ", "Pads ") + n + " / 2" : T("同屏或手柄", "Touch or pads");
    // A reconnected pad can have a different owner. Never give a new
    // player the last player's wand, or apply the previous calibration.
    const stale = state.duel.dual && (n < 2 || state.duel.generations.some((g, i) => g !== pads[i].generation));
    $("btn-rematch").hidden = !!stale;
    if ($("result-pair").hidden) return;
    $("finish-seats").replaceChildren(...pads.map((link, i) => {
      const row = document.createElement("div"), label = document.createElement("strong");
      label.textContent = "P" + (i + 1);
      const status = document.createElement("span");
      if (available[i]) row.className = "connected";
      status.textContent = available[i] ? link.name || T("已连接", "Connected") :
        link.connected ? (conflict && i ? T("请选择另一只手柄", "Choose another pad") : T("需要双轴手柄", "Dual-axis pad required")) :
        link.phase === "connecting" ? T("连接中…", "Connecting…") : T("等待连接", "Not connected");
      row.append(label, status);
      // A hosted primary belongs to the arcade shell, which keeps it
      // connected when a game detaches. Only offer real disconnections.
      if (link.connected && (i || !link.hosted)) {
        const release = document.createElement("button");
        release.type = "button";
        release.id = "finish-release-" + (i + 1);
        release.disabled = busy;
        release.textContent = T("断开", "Disconnect");
        release.setAttribute("aria-label", T("断开 " + (i + 1) + " 号手柄", "Disconnect pad " + (i + 1)));
        release.onclick = () => {
          finishError = "";
          link.close();
          refreshFinish();
          $("finish-link").focus({preventScroll:true});
        };
        row.append(release);
      }
      return row;
    }));
    const link = $("finish-link");
    const canPair = n === 2 || window.MotionPadAccess.available() || busy;
    link.hidden = !canPair;
    link.disabled = !canPair || busy;
    $("finish-seats").hidden = !canPair && !n;
    if (!canPair) {
      $("finish-pair-tip").textContent = T(
        "当前窗口不支持网页蓝牙。两人可以直接同屏玩，或用电脑上的 Chrome、Edge 连接手柄。",
        "Web Bluetooth is unavailable here. Play on one screen, or open the game in desktop Chrome or Edge to use pads.");
      return;
    }
    const who = available[0] ? 2 : 1;
    link.textContent = pairLoading ? T("正在准备魔杖…", "Preparing wands…") : busy ? T("正在连接…", "Connecting…") :
      n === 2 ? T("开始双人 PK", "Start duel") :
      T("连接 " + who + " 号手柄", "Connect pad " + who);
    $("finish-pair-tip").textContent = finishError || (n === 2 ?
      T("各持一支魔杖，杖尖朝向屏幕。", "Point both wands at the screen.") :
      T("两台 AI PASSPORT 都打开「体感手柄」，再点下方按钮依次连接。", "Open Motion Pad on both AI PASSPORTs, then connect them one at a time."));
  }

  $("btn-result-pk").onclick = () => showPairing(true);
  $("finish-back").onclick = () => showPairing(false);
  $("finish-link").onclick = async () => {
    AudioFX.unlock();
    const page = finishPage;
    finishError = "";
    if (duplicatePads()) partner.close();
    const link = !pad1.connected || !pad1.dual ? pad1 : !partner.connected || !partner.dual ? partner : null;
    if (!link) return startPair(state.duel);
    if (link.connected) link.close();
    // Keep the picker within the initiating click for Web Bluetooth.
    if (link === pad1) await pair(false);
    else await partner.pair();
    if (page !== finishPage || sheetKind !== "result") return;
    if (!link.connected && link.phase !== "connecting")
      finishError ||= link === pad1 ? $("bt-status").textContent || link.message : link.message;
    refreshFinish();
    if (!$("finish-link").disabled) $("finish-link").focus({preventScroll:true});
  };
  $("finish-screen").onclick = () => {
    closeSheet();
    mode = "pvp";
    setInputMode(false);
    $("btn-pvp-local").onclick();
  };

  function resultKeys(e) {
    if (sheetKind !== "result") return false;
    if (e.repeat && (e.key === " " || e.key === "Enter")) { e.preventDefault(); return true; }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return false;
    const list = [...$("sheet").querySelectorAll("#pause-actions button:enabled, #result-pair button:enabled")]
      .filter(button => button.getClientRects().length);
    const step = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
    const i = list.indexOf(document.activeElement);
    list[(i + list.length + step) % list.length]?.focus();
    e.preventDefault();
    return true;
  }


  function openSheet(kind) {
    if ($("sheet").open) return;
    cancelDual();
    cancelStroke();
    AudioFX.stopVoice();
    if (kind !== "result") DuelAudio.pause();
    sheetOpener = document.activeElement;
    sheetKind = kind;
    $("sheet").dataset.kind=kind;
    const duel = state.duel;
    if (duel && !duel.finished) {
      duel.pausedAt = performance.now();
      duel.buffered = [null, null];
    }
    $("academy-actions").hidden = kind !== "academy";
    $("academy-exit").hidden = $("game-room").hidden;
    const titles = {
      academy: T("学院菜单", "Academy menu"),
      guide: T("决斗咒语与手势", "Duel spells and gestures"), bluetooth: T("连接手柄", "Connect pad"),
      device: T("魔杖设置", "Wand settings"), pause: T("决斗暂停", "Duel paused"), audio: T("声音设置", "Audio settings"),
      result: duel?.resultTitle
    };
    $("sheet-title").textContent = titles[kind];
    $("grimoire-grid").hidden = kind !== "guide";
    $("bt-guide-modal").hidden = kind !== "bluetooth";
    $("device-actions").hidden = kind !== "device";
    $("voice-settings").hidden = kind !== "audio";
    if (kind === "audio") updateVoiceSettings();
    if (kind === "device") {
      $("device-name").textContent = pad1.name + (partner.connected ? " · P2 " + partner.name : "");
      $("device-note").textContent = T("不用校准就能玩。光点偏了，把杖尖朝向屏幕轻按中键，或者点「回中」。只有左右总是反着，才需要重新校准。",
        "No calibration needed. If the light is off, point the tip at the screen and tap the middle key, or press Center. Recalibrate only if left and right stay swapped.");
      $("wand-calibrate-p2").hidden = !partner.connected;
    }
    $("pause-actions").hidden = kind !== "pause" && kind !== "result";
    $("duel-wands").hidden = !duel || kind !== "pause";
    if (!$("duel-wands").hidden) showDuelWands(duel);
    $("btn-resume").hidden = kind !== "pause";
    $("btn-rematch").hidden = !!(duel?.dual && !partner.connected);
    $("finish-band").hidden = $("result-summary").hidden = $("btn-result-pk").hidden = kind !== "result";
    $("result-pair").hidden = true;
    $("close").hidden = kind === "result";
    if (kind === "result") presentScore(duel);
    if (kind === "guide") renderGrimoire();
    $("sheet").showModal();
    $("sheet").scrollTop = 0;
    (kind === "result" ? document.querySelector(resultFirst()) : kind === "academy" ? $("academy-resume") : kind === "pause" ? $("btn-resume") : $("close")).focus({ preventScroll: true });
  }

  function finishSheet() {
    if (!sheetKind) return;
    if (sheetKind === "result") {
      ++finishPage;
      document.body.classList.remove("show-result");
      $("sheet").classList.remove("pairing", "turn-score", "long-title");
      window.AcademyFinale.reset(world);
      sheetOpener = null;
      hideWand();
    }
    if (sheetKind === "audio") {
      AudioFX.stopVoice();
      DuelAudio.pause();
    }
    sheetKind = "";
    const duel = state.duel;
    if (duel?.pausedAt != null) {
      delete duel.pausedAt;
      duel.combatView?.resume();
      refreshCastButtons(duel);
      prevTime = performance.now();
    }
    if (duel && !duel.finished && !document.hidden) DuelAudio.resume();
    sheetOpener?.focus?.({ preventScroll: true });
  }

  function closeSheet() {
    if ($("sheet").open) $("sheet").close();
    finishSheet();
  }

  function back() {
    if (invitation) { invitation.back(); return true; }
    if ($("assembly").open) { $("assembly").close(); return true; }
    if (sheetKind === "result") {
      if (!$("result-pair").hidden) showPairing(false);
      else toLobby();
      return true;
    }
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
  $("sheet").addEventListener("cancel", e => {
    if (sheetKind === "result") { e.preventDefault(); back(); }
  });
  $("sheet").addEventListener("close", () => { if (!$("sheet").open) finishSheet(); });
  $("sheet").addEventListener("click", event => {
    if (sheetKind === "result" || event.target !== $("sheet")) return;
    const rect = $("sheet").getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeSheet();
  });
  document.addEventListener("click", event => {
    if (event.target.id === "ap-modal-backdrop" && $("sheet").open && sheetKind !== "result") closeSheet();
  });
  $("academy-resume").onclick = closeSheet;
  $("academy-exit").onclick = () => toLobby();
  for (const [button, kind] of [["book","guide"], ["audio","audio"], ["device","device"]]) {
    $("academy-" + button).onclick = () => { closeSheet(); openSheet(kind); };
  }
  $("btn-resume").onclick = closeSheet;
  $("btn-exit-room").onclick = () => toLobby();
  $("btn-rematch").onclick = () => {
    closeSheet();
    const { rival, kind, wands, loan } = state.duel;
    startDuel({ ...rival, first: wands[0], wand: wands[1], loan }, kind);
  };

  function refreshLcd() {
    if (state.view === "practice") selectPracticeSpell(state.activeSpellId);
    else if (state.view === "ceremony" && state.step === "lesson") renderLesson(false);
    else if (state.view === "ceremony" && state.step === "choosing" && !state.trial.busy) presentTrial();
    else if (state.view === "ceremony" && state.step === "house") hoverHouse(state.houseHover, true);
    if (!$("house-register").classList.contains("hidden")) renderTally(tally.counts());
  }

  // ---------- Practice ----------
  function renderSpellList() {
    $("spell-list").innerHTML = "";
    for (const s of SPELLS) {
      const btn = document.createElement("button");
      btn.className = "spell-item" + (state.activeSpellId === s.id ? " active" : "");
      btn.setAttribute("aria-pressed", String(state.activeSpellId === s.id));
      const sealed = state.mastered.has(s.id) ? `<span class="seal-tag">✓</span>` : "";
      btn.style.setProperty("--spell",s.color);
      btn.innerHTML = guidePath(s.id,40) + '<span class="sname">'+L(s.name)+sealed+'</span><span class="smeta">'+L(s.gesture)+'</span>';
      btn.onclick = () => {
        AudioFX.unlock();
        selectPracticeSpell(s.id, true);
      };
      $("spell-list").appendChild(btn);
    }
  }

  function selectPracticeSpell(id, announce = false) {
    if (announce) {
      cancelStroke();
      setHud(castHint(teachingInput));
    }
    teach(id, announce);
    state.activeSpellId = id;
    const s = byId(id);
    overlay.demoT = 0;
    overlay.hidePointer = usePad;
    overlay.guideSpellId = id;
    world.setPracticeProp(id);
    $("spot-title").textContent = L(s.spot.title);
    $("spot-prop").textContent = L(s.spot.prop);
    $("spot-hint").textContent = `${L(s.gesture)}${T("：", ": ")}${L(s.hint)} ${T("决斗中：", "In a duel: ")}${L(s.duel)}`;
    $("spot-result").textContent = "";
    $("toggle-guide").textContent = overlay.showGuide ? T("引导：开", "Guide: on") : T("引导：关", "Guide: off");
    $("toggle-guide").setAttribute("aria-pressed", String(overlay.showGuide));
    renderSpellList();
    lcd([s.lcd.zh, s.gesture.zh, "按住上键画咒"], [s.lcd.en, s.gesture.en.toUpperCase(), "HOLD TOP + DRAW"]);
  }

  function practiceCast(res) {
    window.MotionGames?.recordPlay?.();
    const s = byId(res.id);
    if (state.activeSpellId !== s.id) selectPracticeSpell(s.id);
    $("coach").dataset.phase = "success";
    gameClock.clearTimeout(reminder);
    AudioFX.stopVoice();
    overlay.guidePause = 1.45;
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
  const elementName = id => L(E.byId[id].name);
  const rivalHints = {
    dummy: T("按固定顺序出招，还会提前亮出下一招。", "Casts in a fixed order and shows its next spell."),
    sebastian: T("喜欢接相生连招，留意他的上一招。", "Likes to chain spells. Watch his last one."),
    graves: T("常会预判你的连招，对拼时推得很猛。", "Often reads your chains and pushes hard in a clash.")
  };

  let liveDuel = true;
  function chooseRules(live) {
    liveDuel = live;
    $("combat-live").setAttribute("aria-pressed", String(live));
    $("combat-classic").setAttribute("aria-pressed", String(!live));
    $("combat-title").textContent = mode === "pvp" ? T("双人同屏", "On this screen") : T("决斗方式", "Duel style");
    $("combat-explain").textContent = live
      ? T("随时出招，连续命中叠加连击。", "Cast at any time. Chain hits together.")
      : T("双方选好后亮招，同招对拼。", "Reveal together. Matching spells start a clash.");
    const styles = {
      dummy: T("你先出招。阿木会提前亮招，适合练习连击。", "You start. Slow, predictable casts for combo practice."),
      sebastian: T("擅长相生连招，留意他的下一招。", "Watch for follow-ups that feed each other."),
      graves: T("节奏快，擅长克制你的上一招。", "Fast attacks that often counter your last spell.")
    };
    [...$("rival-list").children].forEach((btn,i) => {
      btn.querySelector(".rival-meta").textContent = (live ? styles : rivalHints)[AI_RIVALS[i].id];
    });
  }
  $("combat-live").onclick = () => chooseRules(true);
  $("combat-classic").onclick = () => chooseRules(false);

  function renderRivals() {
    $("rival-list").replaceChildren();
    for (const r of AI_RIVALS) {
      const btn = document.createElement("button");
      btn.className = "box-pick";
      btn.style.setProperty("--house", houseById(r.houseId).color);
      btn.onpointerenter = btn.onfocus = () => {
        if (!state.duel) world.wiz2.sash.material.color.setHex(houseById(r.houseId).hex);
      };
      btn.innerHTML = '<i aria-hidden="true">0'+(AI_RIVALS.indexOf(r)+1)+'</i><b>' + L(r.name) + '</b><span class="rival-meta">' + rivalHints[r.id] + "</span>";
      btn.onclick = () => { AudioFX.unlock(); startDuel(r, "ai"); };
      $("rival-list").appendChild(btn);
    }
    renderEntry();
  }

  function renderEntry(message = "") {
    const multiplayer = mode === "pvp";
    chooseRules(liveDuel);
    $("duel-alternatives").hidden = multiplayer;
    $("btn-pvp-local").hidden = !multiplayer;
    $("btn-pvp-local").disabled = usePad && (pairLoading || partner.phase === "connecting");
    $("btn-pvp-local").textContent = usePad ? partner.connected ? T("开始同屏对决", "Start local duel") : T("连接 2 号魔杖 · 同屏决斗", "Connect wand 2 · Same screen")
      : T("同屏试玩 · 双人点选", "Same screen · Tap to play");
    $("local-hint").hidden = !multiplayer;
    $("local-hint").textContent = usePad ? partner.connected
      ? pairStatus()
      : T("1 号已连接。在同一台电脑上连接第 2 支魔杖，马上开战。", "Player 1 is ready. Connect a second wand on this computer to begin.")
      : T("想用两支魔杖？回到大厅，先连接 1 号魔杖。", "For two wands, connect wand 1 in the lobby first.");
    $("room-message").textContent = message;
  }

  let pairLoading = false;
  const partner = new window.MagicWandPad(1, {
    onState(link) {
      if (link.connected) {
        const shared = window.MotionPadAccess?.channel(link.slot);
        if (shared && shared.device === link.device && shared.wandGrip) {
          try {
            const grip = JSON.parse(shared.wandGrip);
            if (grip?.calibrated) secondGrip = new WandCalibration(grip);
          } catch (_) { delete shared.wandGrip; }
        }
        refreshLauncher();
        if (mode === "pvp" && usePad && state.view === "duel" && !state.duel) void startPair();
        return;
      }
      secondGrip = null;
      refreshLauncher();
      if (gripSession?.link === partner) {
        toLobby();
        $("bt-status").textContent = T("P2 已断开，请重新连接。","P2 disconnected. Reconnect to continue.");
      } else if (state.duel?.dual && state.duel.finished) {
        refreshFinish();
      } else if (state.duel?.dual) {
        toLobby();
        $("bt-status").textContent = T("2 号魔杖断开，请重新连接后开始双人 PK。", "Wand 2 disconnected. Reconnect it to play again.");
      } else if (state.view === "duel" && !state.duel) {
        $("room-message").textContent = link.message;
        $("btn-pvp-local").disabled = link.phase === "connecting";
      }
    },
    onSample(sample) {
      if (gripSession?.link === partner) receiveGrip(sample);
      else dualSample(2, sample);
    }
  });

  function cancelDual() {
    overlay.dualTrails = [[],[]];
    for (const [i,input] of (state.duel?.inputs || []).entries()) {
      input.blocked = !!((i ? partner : pad1).keys & KEY_CAST);
      input.pen = null;
      gameClock.clearTimeout(input.release);
      input.points = [];
      input.release = null;
      input.held = false;
      if(world) (i ? world.wiz2 : world.wiz1).drawing=false;
    }
  }

  function dualSample(side, sample) {
    const duel = state.duel;
    if (!duel?.dual || document.hidden || duel.finished || duel.pausedAt != null || $("sheet").open) return;
    const input = duel.inputs[side - 1];
    const link = side === 1 ? pad1 : partner;
    const held = Boolean(sample.keys & KEY_CAST);
    if (!sample.valid) return;
    if (!held) input.blocked = false;
    if (input.blocked) return;
    const fresh = held && !input.held;
    input.held = held;
    (side===1?world.wiz1:world.wiz2).drawing = held && !duel.clashLive;
    if (!held && !input.points.length) input.calibration.follow(sample);
    if (duel.clashLive) {
      input.energy += Math.max(0, sample.shakeEnergy - 5) * .022 * (sample.weight ?? 1);
      const pushes = Math.floor(input.energy);
      if (pushes) {
        input.energy -= pushes;
        clashPush(side, pushes);
      }
      return;
    }
    input.energy = 0;
    if (!canDraw(duel, side)) return;
    if ((sample.keys & KEY_CENTER) && !(sample.prevKeys & KEY_CENTER) && !held) {
      input.calibration.center(sample);
      saveGrip(link,input.calibration);
      link.displayLines(T(["已居中", "按住上键画咒", ""], ["CENTERED", "HOLD TOP + CAST", ""]));
    }
    const status = $("p" + side + "-status");
    if (!held && input.points.length) input.pen?.pause(sample,input.calibration.tilt(sample));
    if (held) {
      if (!input.release && (fresh || !input.pen)) {
        input.start = performance.now();
        input.pen = new window.MagicGesture.WandPen(input.calibration);
        input.points = [];
      }
      gameClock.clearTimeout(input.release);
      input.release = null;
      if (performance.now() - input.start > MAX_STROKE_MS) {
        input.points = [];
        input.blocked = true;
        overlay.dualTrails[side-1] = [];
        status.textContent = T("松开再画", "Release and retry");
        return;
      }
      input.pen ||= new window.MagicGesture.WandPen(input.calibration);
      input.points.push(...input.pen.resume(),input.pen.point(sample,input.calibration.tilt(sample)));
      if (duel.combat) overlay.dualTrails[side-1] = input.pen.ink(input.points);
      status.textContent = T("正在施法…", "Casting…");
    } else if (input.points.length && !input.release) {
      const duration = performance.now() - input.start;
      input.release = gameClock.setTimeout(() => {
        input.release = null;
        if (state.duel !== duel || !canDraw(duel, side)) return;
        overlay.dualTrails[side-1] = [];
        input.pen.complete(input.points);
        const result = input.calibration.read(input.pen, input.points, { minSize: minSize("pad"), wand: true });
        input.calibration.settle(input.pen, result?.matched, result);
        if (DEBUG) {
          strokeLog.push({ at:Date.now(), view:"duel", side, meta:{duration, source:"pad"}, pts:input.points, res:result });
          if (strokeLog.length > 30) strokeLog.shift();
          renderDebug(sample, null, result);
        }
        input.points = [];
        input.pen = null;
        duel.combatView?.gesture(side-1, result);
        if (result?.matched) castDuelSpell(side, result.id);
        else if (!duel.combat) {
          status.textContent = T("再挥一次", "Try again");
          link.displayLines(T(["没认出来", "杖尖朝屏幕倾", "按住上键再画"], ["TRY AGAIN", "TIP TO THE SCREEN", "HOLD TOP + CAST"]));
        }
      }, input.pen.delay(input.points, !!duel.combat));
    }
  }

  const localFriend = { houseId: "grove", name: { zh: "2 号巫师", en: "Wizard 2" } };
  $("btn-pvp-local").onclick = async () => {
    AudioFX.unlock();
    if (!usePad) {
      const first = playerWand();
      return startDuel({ ...localFriend, first, wand: guestWand(first.design) }, "local");
    }
    if (!pad1.connected || !pad1.dual) {
      $("room-message").textContent = T("请先连接支持双轴的 1 号手柄。", "Connect a dual-axis pad for Wizard 1 first.");
      return;
    }
    const button = $("btn-pvp-local");
    button.disabled = true;
    if (partner.connected) await startPair();
    else await partner.pair();
  };

  async function startPair(ending = null) {
    const page = finishPage;
    const valid = () => state.view === "duel" && state.duel === ending &&
      (ending ? ending.finished && page === finishPage && sheetKind === "result" && !$("result-pair").hidden : mode === "pvp");
    if (pairLoading || !partner.connected || !pad1.connected || !valid()) return;
    const sn = padSN(partner), firstSN = padSN();
    if (!partner.dual || !pad1.dual || (sn && sn === firstSN)) {
      partner.close(T("请选择另一支支持双轴的魔杖。", "Select a different dual-axis wand."));
      return;
    }
    pairLoading = true;
    const generation = partner.generation, firstGen = pad1.generation, view = stepRevision;
    if (ending) refreshFinish();
    else renderEntry(T("正在准备两支魔杖…", "Getting both wands ready…"));
    try {
      // A slow or unreachable school service must not block local play.
      syncPadContext();
      const lookup = sn ? window.MagicEnrolment.lookupPad(sn).catch(() => null) : Promise.resolve(null);
      const data = await Promise.race([lookup, new Promise(resolve => setTimeout(() => resolve(null), 1500))]);
      if (view !== stepRevision || !partner.connected || generation !== partner.generation || !pad1.connected ||
          firstGen !== pad1.generation || !valid()) return;
      // New bonds are independent of the pad ID. Older records used
      // the serial number and their owner's lesson results instead.
      const bonded = data?.stage >= 9;
      const first = playerWand();
      // Keep a guest's draw if the same second pad reconnects on this
      // scorecard. A different pad or a new series gets a new draw.
      const returning = ending?.dual && partner.deviceId && ending.rival.borrower === partner.deviceId;
      const wand = !bonded ? (returning ? ending.wands[1] : guestWand(first.design)) :
        /^R2-[0-9A-F]{12}$/.test(data.seed) ? chooseWand({}, data.seed) :
        chooseWand(buildProfile(data.lessons), sn, data.legacySeed);
      // A guest wand starts from the same upright grip. It never advances school records.
      secondGrip ||= new WandCalibration();
      if (ending) {
        mode = "pvp";
        setInputMode(true);
        closeSheet();
      }
      startDuel({ ...localFriend, houseId: data?.stage === 10 ? data.house : localFriend.houseId,
        calibration: secondGrip, first, wand, loan: !bonded, borrower: bonded ? null : partner.deviceId }, "local");
    } finally {
      pairLoading = false;
      refreshFinish();
      $("btn-pvp-local").disabled = false;
    }
  }

  $("btn-duel-exit").onclick = () => {
    if (sheetKind === "result") mode = "duel";
    closeSheet();
    cancelDual();
    state.duel = null;
    switchView("duel");
  };

  // Loaners have the full palette of cores and woods. A rematch carries
  // the exact pair forward, without writing anything to either profile.
  function guestWand(exclude) {
    let wand;
    for (let i = 0; i < 8; i++) {
      wand = chooseWand({}, window.MagicEnrolment.makeBrowserSeed());
      if (wand.design !== exclude) return wand;
    }
    // Even a broken random source must not stall the match.
    return trialPlan(wand).wands[0];
  }

  function alternateWand(first, other) {
    // The same two returning players get the same loaner after reconnecting.
    // Nothing about this match alters either player's permanent bond.
    if (first.seal && other.seal) {
      const pair = first.seal.slice(0, 6) + other.seal.slice(0, 5);
      for (let i = 0; i < 16; i++) {
        const alt = chooseWand({}, "R2-" + pair + i.toString(16).toUpperCase());
        if (alt.design !== first.design) return alt;
      }
    }
    return guestWand(first.design);
  }

  function equipDuelWands(d) {
    const { match, seat, rival } = d;
    if (match.wands) {
      d.wands = [seat, 1 - seat].map(i => readWand(match.wands[i]));
    } else {
      const tutor = { dummy: "stag", sebastian: "rose", graves: "orbit" }[rival.id];
      const other = rival.wand || specimen(DESIGNS.find(m => m.id === tutor) || DESIGNS[1]);
      const first = rival.first || playerWand();
      // Two existing bonds can share a silhouette. Lend the second seat a
      // different wand for this series only, without changing its saved bond.
      d.loan = rival.loan || (d.kind === "local" && first.design === other.design);
      d.wands = [first, first.design === other.design ? alternateWand(first, other) : other];
    }
    d.wands.forEach((wand, i) => {
      world.equipWand(i ? world.wiz2 : world.wiz1, wandLook(wand));
      const label = $("p" + (i + 1) + "-wand");
      label.textContent = L(wand.design.name) + (i && d.loan ? T("（借用）", " (loan)") : "");
      label.style.setProperty("--aura", wand.core.aura);
      label.title = [L(wand.design.name), L(wand.wood.name), L(wand.core.name)].join(" · ");
    });
  }

  function showDuelWands(d) {
    $("duel-wands").replaceChildren(...d.wands.map((wand, i) => {
      const card = document.createElement("article");
      card.style.setProperty("--aura", wand.core.aura);
      const owner = document.createElement("small");
      owner.textContent = $("p" + (i + 1) + "-name").textContent;
      const image = document.createElement("img");
      image.src = world.wandPortrait(wand);
      image.alt = "";
      const name = document.createElement("h3");
      name.textContent = L(wand.design.name);
      const specs = document.createElement("p");
      specs.textContent = [L(wand.wood.name), L(wand.core.name)].join(" · ");
      card.append(owner, image, name, specs);
      if (wand.seal) {
        const seal = document.createElement("small");
        seal.textContent = T("契印 ", "Bond ") + wand.seal.slice(0,4) + " · " + wand.seal.slice(4);
        card.append(bondStars(wand.seal), seal);
      }
      return card;
    }));
  }

  function startDuel(rival, kind, match = E.initial([state.house.id, rival.houseId]), seat = 0) {
    cancelDual();
    cancelStroke();
    const combat = liveDuel
      ? new window.MagicCombat.Combat(match.houses, kind === "ai" ? rival.id : null) : null;
    if (combat) match = combat.match;
    const seen = match.last?.round || 0;
    const dual = kind === "local" && !!rival.calibration;
    const inputs = dual ? [state.calibration, rival.calibration].map((calibration, i) =>
      ({ calibration, blocked: !!((i ? partner : pad1).keys & KEY_CAST), points: [], held: false, start: 0, release: null, energy: 0 })) : [];
    const d = { kind, rival, seat, match, dual, inputs, combat, buffered: [null, null], finished: false, choices: [null, null], sending: false,
      revealedRound: seen, resolvedRound: seen, anim: null, clashLive: null, hpShown: [...match.hp] };
    if (dual) d.generations = [pad1.generation, partner.generation];
    state.duel = d;
    document.body.dataset.room = "duel";
    document.body.classList.toggle("local-keys", kind==="local" && !dual);
    document.body.classList.toggle("is-live", !!combat);
    for (const id of ["combat-rules","classic-rules"]) $(id).open=false;
    if (!combat && kind === "ai") d.choices[1] = E.aiMove(rival.id, match);
    $("combat-rules").hidden = !combat;
    $("classic-rules").hidden = !!combat;
    $("duel-scores").classList.toggle("live", !!combat);
    world.wiz1.sash.material.color.setHex(houseById(match.houses[seat]).hex);
    world.wiz2.sash.material.color.setHex(houseById(match.houses[1-seat]).hex);
    equipDuelWands(d);
    world.clearExchange();
    hideDuelOverlay();
    $("clash-meter").style.setProperty("--me", houseById(match.houses[seat]).color);
    $("clash-meter").style.setProperty("--them", houseById(match.houses[1 - seat]).color);
    $("duel-select-overlay").classList.add("hidden");
    $("duel-hud").classList.remove("hidden");
    $("duel-scores").hidden = false;
    $("room-desk").scrollTop = 0;
    $("room-back").textContent = T("暂停", "Pause");
    $("p1-name").textContent = kind === "local" ? T("1 号巫师", "Wizard 1") : T("你", "You");
    $("p2-name").textContent = L(rival.name);
    $("round-result").textContent = "";
    $("p2-controls").hidden = kind !== "local" || dual;
    world.resize();
    overlay.resize();
    $("p2-hint").textContent = T("2 号巫师 · 点选试玩", "Wizard 2 · Tap a spell");
    $("duel-bottom").replaceChildren();
    if (kind === "local" && !dual) SPELLS.forEach(s => {
      const btn = document.createElement("button");
      btn.className = "quick-spell";
      btn.dataset.spell = s.id;
      btn.textContent = L(s.name);
      btn.style.setProperty("--spell",s.color);
      btn.onclick = () => { AudioFX.unlock(); castDuelSpell(2, s.id); };
      $("duel-bottom").appendChild(btn);
    });
    // Spell name first: the same names as in the lessons, then the gesture and what it beats.
    $("gesture-rail-list").innerHTML = SPELLS.map(s =>
      '<button class="rail-item" data-spell="' + s.id + '" style="--spell:' + s.color + '">' + '<img alt="" src="'+window.AcademyGallery.gem(s.id)+'">' + guidePath(s.id, 46) +
      '<span class="rail-text"><span class="rail-name">' + L(s.name) +
      '</span><span class="rail-gesture">' + L(s.gesture) + ' · ' + elementName(s.element) + '</span><span class="rail-effect">' + L(s.matchup) + '</span></span></button>').join("");
    AudioFX.stopVoice();
    DuelAudio.start(kind);
    if (combat) {
      const hint = usePad
        ? T("杖尖朝屏幕，按住上键画咒，松开接下一招 · 上挑防御", "Tip toward the screen. Hold the top key to draw, release, cast again. Lift to guard.")
        : T("画咒或点招，可连续出招 · 上挑防御", "Draw or tap spells to chain hits. Lift to guard.");
      d.combatView = window.createCombatView({ duel:d, world, T, spellOf, setHud, popDamage, hint, pads: usePad,
        refresh: () => refreshCastButtons(d),
        finish: () => finishDuel(d),
        cancel: () => { cancelStroke(); cancelDual(); }
      });
      [pad1, ...(dual ? [partner] : [])].forEach((link,i) => {
        if (usePad) link.displayLines(T([i+1+"号连击", "按住上键画咒", "杖尖朝屏幕倾"],
          ["P"+(i+1)+" COMBOS", "HOLD TOP + CAST", "TIP TO THE SCREEN"]));
      });
      return;
    }
    showMatch(d, match);
  }

  $("gesture-rail-list").onclick = event => {
    const btn = event.target.closest("button[data-spell]");
    if (btn && !state.duel?.dual) { AudioFX.unlock(); castDuelSpell(1, btn.dataset.spell); }
  };

  function canPlay(d, side) {
    if (!d || d.finished || d.pausedAt != null || d.anim || d.match.clash || d.match.status !== "playing") return false;
    if (d.combat) return side === 1 || d.kind === "local";
    if (side === 2) return d.kind === "local" && !d.choices[1];
    return !d.choices[0] && !d.sending && !d.match.ready[d.seat] && !d.connectionError;
  }

  // Classic play accepts one next gesture during a reveal.
  // Do not transmit it until the server round and both controls are ready.
  function canDraw(d, side) {
    if (canPlay(d, side)) return true;
    return !!(d?.anim && !d.finished && d.pausedAt == null && !d.clashLive && !d.connectionError &&
      d.match.status === "playing" && !d.buffered[side-1] && (side === 1 || d.kind === "local"));
  }

  function castDuelSpell(side, spellId) {
    const d = state.duel;
    if (!canDraw(d, side) || !E.bySpell[spellId]) return;
    if (d.anim) {
      d.buffered[side-1] = spellId;
      $("p" + side + "-status").textContent = T("已接下一招", "Next spell queued");
      setHud(T("已接下一招 · ", "Queued · ") + spellName(spellId));
      return;
    }
    window.MotionGames?.recordPlay?.();
    const move = E.bySpell[spellId].id;
    if (d.combat) return d.combatView.cast(side - 1, move);
    AudioFX.playChime(side === 2 ? 494 : 587, 0.22, "triangle", 0.07);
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
    $("combat-overlay").hidden = true;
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
    const rect=$("dmg-layer").getBoundingClientRect();
    const x=p.x*rect.width;
    el.style.left=Math.max(26,Math.min(rect.width-26,x))+"px";
    el.style.top=Math.max(Math.min(44,rect.height*.16),p.y*rect.height)+"px";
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
    // Announce only revealed moves.
    moves.forEach((id, side) => DuelAudio.cast(side, id));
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
      DuelAudio.clash();
      AudioFX.playImpact(true);
      lcd(["光环对拼!", "快挥魔杖!", ""], ["CLASH!", "WAVE THE WAND!", ""]);
      if (d.dual) partner.displayLines(T(["光环对拼!", "快挥魔杖!", ""], ["CLASH!", "WAVE THE WAND!", ""]));
      renderDuelPanel(d);
      return;
    }
    if (e.kind === "done") return finishReveal(d);
    if (e.kind === "block") DuelAudio.block(e.side, e.reflect);
    if (e.kind === "break" && e.spell === "protego") DuelAudio.accent("pierce");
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
    const queued = d.buffered;
    d.buffered = [null, null];
    queued.forEach((spell,i) => {
      if (spell && canPlay(d, i+1)) castDuelSpell(i+1, spell);
    });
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
      $(key + "-status").textContent = busy && d.buffered[i === me ? 0 : 1] ? T("已接下一招", "Next spell queued")
        : locked && !busy ? T("已锁招", "Locked in")
        : busy ? spellName(d.anim.spec.moves[i === me ? 0 : 1])
          : match.last ? T("上一招 · ", "Last · ") + spellOf(match.last.moves[i]) : T("待出招", "Choosing");
    }
    if (!busy) {
      world.setCharge(0, d.sending || match.ready[me]);
      world.setCharge(1, match.ready[them]);
    }
    refreshCastButtons(d);
    if (ended) {
      if (busy) setHud(d.anim.outcomeShown ? describe(d, match.last).report : T("亮招！", "Spells revealed!"), true);
      else finishDuel(d);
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
        link.displayLines(T([index + 1 + "号巫师", ready ? "已锁招" : "按住上键画咒", next ? "接" + next.zh + "+1" : "中键居中"],
          ["WIZARD " + (index + 1), ready ? "LOCKED" : "HOLD TOP + CAST", next ? "+1 " + next.en : "MID: CENTER"]));
      });
      setHud(T("各自按住上键画咒，松开锁招 · 轻按中键重新居中", "Both wizards: hold the top key to draw, release to lock. Tap the middle key to center."));
      return;
    }
    const locked = d.sending || match.ready[me];
    setHud(locked ? T("招式已锁定，等待对方亮招…", "Spell locked. Waiting for your opponent…") :
      usePad ? castHint() : T("画手势或点选招式，双方选好后同时亮招", "Draw a gesture or tap a spell. Both reveal together."));
    const chainLcd = chainEl ? byId(E.byId[chainEl].spell).lcd : null;
    lcd(["第" + match.round + "回合", locked ? "已锁招" : "按住上键出招", chainLcd ? "接" + chainLcd.zh + "+1" : "五行决斗"],
      ["ROUND " + match.round, locked ? "SPELL LOCKED" : "HOLD TOP + CAST", chainLcd ? "+1 " + chainLcd.en : "ELEMENTAL DUEL"]);
  }

  function finishDuel(d) {
    if (d.finished) return;
    const match = d.match, me = d.seat;
    d.finished = true;
    world.finishMatch(d.match.winner, d.seat);
    world.setCharge(0, false);
    world.setCharge(1, false);
    const win = match.winner === me, draw = match.winner < 0;
    d.resultTitle = draw ? T("平局", "Draw") : win ? T("决斗胜利", "Duel won") : T("决斗惜败", "Duel lost");
    if (d.kind === "local" && !draw) d.resultTitle = T((match.winner + 1) + " 号巫师获胜", "Wizard " + (match.winner + 1) + " wins");
    if (d.dual) partner.displayLines([d.resultTitle, "", ""]);
    if (match.status === "left") d.resultTitle = T("对局结束", "Match ended");
    const summary = d.resultTitle;
    setHud(summary);
    const again = !(d.dual && !partner.connected);
    lcd([summary, "五行决斗", again ? "下键 = 再来" : ""], [match.status === "left" ? "DUEL ENDED" : draw ? "DRAW" : win ? "VICTORY" : "DEFEATED", "ELEMENTAL DUEL", again ? "BOTTOM KEY: AGAIN" : ""]);
    $("room-back").textContent = T("← 大厅", "← Lobby");
    if ($("sheet").open) closeSheet();
    openSheet("result");
    DuelAudio.finish(!draw && match.status === "finished" ? (d.kind === "local" ? "arena-finish" : win ? "victory" : "defeat") : null);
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
    const left = Math.max(0, E.CLASH_MS - live.t * 1000);
    $("clash-time").textContent = (left / 1000).toFixed(1) + "s";
    $("clash-score").textContent = live.power[0] + " : " + live.power[1];
    $("clash-p2").hidden = d.kind !== "local" || d.dual;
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
    if (d?.combatView) return d.combatView.tick();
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
    beginStroke("mouse", e.pointerType === "touch" || e.pointerType === "pen" ? "touch" : "mouse");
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
    if (world) world.wiz1.drawing=false;
    if (inClass() && ["draw","release"].includes($("coach").dataset.phase)) $("coach").dataset.phase = "hold";
    state.blockUntilRelease = !!(prevKeys & KEY_CAST);
    overlay.trail = [];
    overlay.pointer.active = false;
    overlay.hidePointer = usePad || state.view === "duel";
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

  trail.addEventListener("contextmenu", e => e.preventDefault());
  trail.addEventListener("selectstart", e => e.preventDefault());
  window.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.defaultPrevented || e.target?.closest?.("input, textarea, select")) return;
    if ($("assembly").open) return;
    if (e.key === "Escape") {
      if (back()) e.preventDefault();
      return;
    }
    if (resultKeys(e)) return;
    if (e.code === "KeyP" && !e.repeat && !$("game-room").hidden) {
      if ($("sheet").open && sheetKind === "pause") { e.preventDefault(); closeSheet(); return; }
      if (!$("sheet").open && state.duel && !state.duel.finished) { e.preventDefault(); openSheet("pause"); return; }
    }
    if ($("sheet").open || $("game-room").hidden) return;
    if (state.duel?.clashLive && !state.duel.dual && !e.repeat && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      AudioFX.unlock();
      clashPush(1);
      return;
    }
    // Keyboard quick-cast shortcuts (1–5) for mouse/keyboard playtesting in duel & spell practice.
    if (!e.repeat && /^Digit[1-5]$/.test(e.code)) {
      const idx = Number(e.code[5]) - 1;
      const spell = SPELLS[idx];
      if (!spell) return;
      if (state.view === "duel" && state.duel && !state.duel.dual && canPlay(state.duel, 1)) {
        e.preventDefault();
        AudioFX.unlock();
        castDuelSpell(1, spell.id);
      } else if (state.view === "practice") {
        e.preventDefault();
        AudioFX.unlock();
        practiceCast({ id: spell.id, matched: true, tier: "great", score: 0.92 });
      }
      return;
    }
    if (!e.repeat && (e.key === " " || e.key === "Enter") && state.view === "ceremony" && state.step === "choosing") {
      const tryBtn = $("btn-try-wand");
      if (tryBtn && !tryBtn.hidden && !tryBtn.disabled) {
        e.preventDefault();
        AudioFX.unlock();
        tryBtn.click();
      }
    }
  });
  $("clash-p2").addEventListener("click", () => clashPush(2));

  const lab = DEBUG && window.createWandLab({ $, T, L, SPELLS, GUIDES, gameClock,
    makePen: () => new window.MagicGesture.WandPen(state.calibration),
    flags: () => pad1.flags, maxDuration: MAX_STROKE_MS, isHeld: () => !!(prevKeys & KEY_CAST),
    classify: pts => recognize(pts,null,{minSize:minSize("pad"),wand:true})
  });
  $("wand-lab").onclick = () => {
    if (!lab || !pad1.connected || !padSN()) return;
    hideWand();
    lab.open(padSN());
  };

  // Local playtests use the actual input path. This check never rewrites a grip or enrolment.
  const checkVoices = ["check-upright", "check-right", "check-left", "check-in", "check-out", "check-center"];
  const checkSteps = [
    T("竖握，保持不动","Hold upright and still"), T("向右倾斜，停住","Lean right and hold"),
    T("向左倾斜，停住","Lean left and hold"), T("杖尖向自己收，停住","Pull the tip toward you"),
    T("杖尖朝屏幕压，停住","Push the tip away"), T("回到起点，保持不动","Return to neutral and hold")
  ];
  let checkTimer = null, checkIndex = 0, checkStart = 0, checkSamples = [];
  const checkSheet = $("wand-test-sheet");
  let checkGrip = null, checkRest = [], checkHolds = [], checkAngle = 0;
  function sampleDirection(s) {
    if (checkTimer === null) return;
    if (checkIndex === -1) {
      if (performance.now() - lastDebugAt > 100) {
        const {x,y} = (checkGrip || state.calibration).tilt(s);
        $("test-report").textContent = T("手柄实时角度  ","Live tilt  ") + "X " + x.toFixed(1) + "°   Y " + y.toFixed(1) + "°";
        lastDebugAt = performance.now();
      }
      return;
    }
    const elapsed = performance.now() - checkStart;
    if (checkGrip && checkIndex === 0 && elapsed > 350 && elapsed < 1120 && !(s.keys & KEY_CAST)) {
      checkRest.push(s);
    }
    if (elapsed < 1200) return;
    if (checkIndex === 0 && checkGrip && checkRest) {
      if (checkRest.length >= 6 && checkGrip.setCenter(checkRest)) {
        aim.reset();
        $("test-status").textContent = T("试用中 · 已按起始握姿居中，尚未保存","Preview · centered on starting pose, not saved");
      } else {
        $("test-status").textContent = T("起始握姿变化较大，保留原中心","Grip moved. Using the original center.");
      }
      checkRest = null;
    }
    const { x, y } = (checkGrip || state.calibration).tilt(s);
    const box = wandDot.getBoundingClientRect();
    checkSamples.push([x, y, 100 * (box.x + box.width / 2) / innerWidth, 100 * (box.y + box.height / 2) / innerHeight]);
  }
  function stopCheck() {
    if (checkTimer !== null && checkIndex >= 0) AudioFX.stopVoice();
    gameClock.clearInterval(checkTimer);
    checkTimer = null;
  }
  function tickCheck() {
    if (!pad1.connected || document.hidden) {
      stopCheck();
      $("test-controls").hidden = true;
      $("test-action").textContent = !pad1.connected ? T("手柄已断开","Pad disconnected") : T("测试暂停","Test interrupted");
      $("test-guide").textContent = T("关掉此窗口后可以重新测。","Close this window and retry.");
      return;
    }
    if (checkIndex < 0) return;
    const elapsed = performance.now() - checkStart;
    $("test-time").value = elapsed / 2700;
    if (elapsed < 2700) return;
    const n = checkSamples.length;
    const series = i => checkSamples.map(row => row[i]);
    const avg = i => (series(i).reduce((a,b)=>a+b,0)/n).toFixed(1);
    const range = i => (Math.max(...series(i))-Math.min(...series(i))).toFixed(1);
    const info = n < 5 ? T("有效数据不足","Insufficient data")
      : T("角度 ","Tilt ") + avg(0) + "°, " + avg(1) + "°  " + T("光点 ","Dot ") + avg(2) + "%, " + avg(3) + "%";
    const steady = n >= 7 && range(0) < 12 && range(1) < 12;
    checkHolds.push(steady ? {x:Number(avg(0)),y:Number(avg(1))} : null);
    const span = n >= 5 ? "  Δ " + range(2) + "% × " + range(3) + "%" : "";
    $("test-report").textContent += (checkIndex+1) + "  " + info + span + "  (" + n + ")" + "\n";
    checkIndex++;
    if (checkIndex === checkSteps.length) {
      stopCheck();
      $("test-action").textContent = T("方向测试结束","Check complete");
      $("test-guide").textContent = T("依次为静止、右、左、收、压、回正。","Still, right, left, pull, push, neutral.");
      const residual = WandCalibration.horizontalOffset(checkHolds[1],checkHolds[2]);
      $("test-controls").hidden = false;
      $("test-save").hidden = !checkGrip;
      if (residual !== null) {
        $("test-angle").value = (((checkAngle + residual + 540) % 360) - 180).toFixed(1);
        $("test-status").textContent = T("左右轴偏差 ","Horizontal offset ") + residual.toFixed(1) + "°" +
          (checkGrip ? T(" · 目前试用 "," · Previewing ") + checkAngle + "°" : T(" · 可以先试用修正"," · Preview the correction"));
      } else {
        $("test-status").textContent = T("左右停留时间不足，未自动估算偏角。","Hold each side steady for an offset estimate.");
      }
      return;
    }
    showCheckStep();
  }
  function showCheckStep() {
    if (checkIndex === 0) $("test-report").textContent = "";
    checkStart = performance.now();
    checkSamples = [];
    $("test-time").value = 0;
    $("test-progress").textContent = T("方向测试 ","Direction check ") + (checkIndex+1) + " / " + checkSteps.length;
    $("test-action").textContent = checkSteps[checkIndex];
    if (!document.hidden) AudioFX.speak(checkVoices[checkIndex]);
  }
  function readyCheck() {
    stopCheck();
    $("test-controls").hidden = false;
    $("test-save").hidden = true;
    checkIndex = -1;
    $("test-time").value = 0;
    $("test-progress").textContent = T("魔杖调试 · 方向测试","Wand debug · Direction check");
    $("test-action").textContent = T("按一下上键开始","Press the top key to start");
    $("test-report").textContent = T("等待手柄数据…","Waiting for pad input…");
    $("test-guide").textContent = T("竖握手柄，三个键朝自己，杖尖稍向电脑倾。按键后跟着提示做 6 个动作，约 16 秒。不会改变校准。","Hold upright, keys facing you, tip slightly forward. Follow six prompts in about 16 seconds. Calibration stays unchanged.");
    checkTimer = gameClock.setInterval(tickCheck, 70);
  }
  $("wand-test").onclick = () => {
    if (!DEBUG || !pad1.connected || checkSheet.open) return;
    AudioFX.unlock();
    checkGrip = null;
    checkAngle = 0;
    $("test-angle").value = "0";
    $("test-status").textContent = "";
    readyCheck();
    checkSheet.showModal();
  };
  $("test-apply").onclick = () => {
    if (!pad1.connected || !checkSheet.open || !$("test-angle").reportValidity()) return;
    const degrees = $("test-angle").valueAsNumber;
    const trial = new WandCalibration(state.calibration.toJSON());
    if (!trial.rotateAxes(degrees)) return;
    checkGrip = trial;
    checkAngle = degrees;
    aim.reset();
    readyCheck();
    $("test-status").textContent = T("已试用方向修正 ","Previewing ") + degrees + T("° · 开始时自动居中，关闭可撤销","° · Auto-center on start. Close to discard.");
  };
  $("test-save").onclick = () => {
    if (!checkGrip || !checkSheet.open || !pad1.connected || checkIndex !== checkSteps.length) return;
    state.calibration = checkGrip;
    persist();
    checkSheet.close();
  };
  $("test-close").onclick = () => checkSheet.close();
  checkSheet.addEventListener("close", () => {
    stopCheck();
    checkGrip = null;
    aim.reset();
  });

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
      ...strokeLog.slice(-5).map(({pts,meta,res,side}) => {
        const d = Math.max(1, Math.ceil(pts.length/13));
        const trace = pts.filter((_,i) => i%d===0 || i===pts.length-1).map(p => Math.round(p.x)+","+Math.round(p.y)).join(" ");
        return (side ? "P"+side+" " : "") + (res?.matched ? "✓ " : "× ") + (res?.id || res?.candidate || "—") + " " + Math.round(meta.duration) + " ms · " + trace;
      }),
      r ? `last: ${r.matched ? "✓ " + r.id : "✗ " + (r.candidate || "")}  ${(r.ranked || []).map(x => `${x.id} ${x.score.toFixed(2)}`).join(" · ")}` : "last: (too small / none)"
    ].join("\n");
  }
  if (DEBUG) {
    $("debug-panel").classList.remove("hidden");
    renderDebug(null, null, null);
  }

  // ---------- A letter from the observatory ----------
  function deliverLetter(replay = false) {
    if (!world || invitation || !$("game-room").hidden || document.querySelector("dialog[open]")) return;
    launchOnPair = false;
    resetShortcut();
    const interrupted = !replay && reply() === "sent";
    invitation = window.AcademyPost.show({
      world, T, replay, interrupted, stage: profile.stage, sound: AudioFX,
      onReply(choice) {
        invitation = null;
        hideWand();
        resetShortcut();
        prevTime = performance.now();
        world.resize();
        if (choice === "home") {
          if (reply() === "sent") rememberReply("home");
          refreshLauncher();
          $("post-replay").focus({ preventScroll: true });
          return;
        }
        if (pad1.connected) syncPadContext();
        if (choice === "duel" || reply() !== "duel") rememberReply(choice);
        mode = choice === "duel" ? "duel" : "practice";
        setInputMode(!!(pad1.connected && pad1.dual));
        refreshLauncher();
        if (!enterRoom()) return;
        if (choice === "duel") {
          liveDuel = true;
          switchView("duel");
          startDuel(AI_RIVALS.find(r => r.id === "dummy"), "ai");
        } else openMode("practice");
      }
    });
    if (!replay) rememberReply("sent");
    lcd(["学院来信", "下键确认", "指向选项"], ["ACADEMY POST", "BOTTOM KEY: OK", "POINT TO CHOOSE"]);
  }
  $("post-replay").onclick = () => { AudioFX.unlock(); deliverLetter(true); };

  // ---------- Loop ----------
  adoptProfile(profile, false);
  refreshLauncher();
  showStep("step-welcome");
  let prevTime = performance.now();
  let frame = 0;
  gameClock.requestAnimationFrame(async () => {
    try {
      if (!$("game-room").hidden || !createScene()) return;
      world.setCameraMode("gallery", true);
      refreshGallery();
      await scopeReady;
      if (pad1.connected) syncPadContext();
      if (!profile.saved && !profile.stage && (!reply() || reply() === "sent")) {
        // Compile both students, shadows and the lens behind the first crest.
        // Nothing is simulated or painted to the visible screen during this pass.
        world.setCameraMode("duel", true);
        world.renderer.setDrawingBufferSize(96, 54, 1);
        world.step(0);
        world.setCameraMode("gallery", true);
        deliverLetter();
      } else if (reply() === "duel" && !profile.stage) {
        mode = "duel";
        refreshLauncher();
      }
      requestFrame();
    } finally { document.body.classList.remove("awaiting-post"); }
  });
  function requestFrame() {
    if (!frame) {
      prevTime = performance.now();
      frame = gameClock.requestAnimationFrame(loop);
    }
  }
  function loop(now) {
    frame = 0;
    if (!world || document.hidden) return;
    roomKeys();
    const dt = Math.max(0, Math.min(0.05, (now - prevTime) / 1000));
    prevTime = now;
    if (invitation) {
      invitation.step(dt);
      frame = gameClock.requestAnimationFrame(loop);
      return;
    }
    const g = gripSession;
    if (g?.capturing && !g.waiting && state.gripPhase !== "check" && performance.now()-g.lastValidAt > 1300) {
      g.waiting = true;
      g.samples.length = 0;
      state.flickPeak = null;
      setHold(0);
      $("grip-feedback").textContent = T("没有收到有效姿态。请平放一秒，信号恢复后再竖握。","No motion signal. Rest the pad flat for a second, then hold it upright when the signal returns.");
    }
    if (state.view === "duel" && state.duel) stepDuel(dt);
    if (DEBUG) renderDebug(null, null);
    const holdFrame = state.duel?.pausedAt != null || state.duel?.combatView?.frozen();
    world.step(holdFrame ? 0 : dt);
    if (!$("game-room").hidden) overlay.step(holdFrame ? 0 : dt);
    frame = gameClock.requestAnimationFrame(loop);
  }
  // A physical wand does not always grant browser media activation.
  // Retry a blocked soundtrack on the next genuine pointer/key action.
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => {
    if (state.duel && !state.duel.finished && !$("sheet").open && DuelAudio.music.paused) DuelAudio.retryMusic();
  }, {capture:true});
  window.MotionRuntime?.manage({
    enter(){
      // Host media suspension only sees DOM audio elements.
      for (const media of [AudioFX.voice, DuelAudio.music, DuelAudio.voice]) {
        if (!media.isConnected) { media.hidden = true; document.body.append(media); }
      }
    },
    pause(){DuelAudio.pause();hideWand();cancelStroke();cancelDual();resetHold(true);},
    resume(){
      prevTime=performance.now();
      if (state.duel?.pausedAt == null) state.duel?.combatView?.resume();
      if (state.duel && !state.duel.finished && !$("sheet").open) DuelAudio.resume();
      if (world) requestFrame();
    },
    exit(){
      gameClock.clearTimeout(reminder);cancelStep();cancelStroke();cancelDual();AudioFX.stopVoice();DuelAudio.stop();
      gameClock.closeAudio(AudioFX.ctx);
      invitation?.dispose();
      invitation = null;
      frame=0;world?.lens?.dispose();world?.renderer?.dispose();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      AudioFX.stopVoice();
      DuelAudio.pause();
      hideWand();
      cancelStroke();
      if (state.duel && !state.duel.finished && !$("sheet").open) openSheet("pause");
    } else if (world) {
      if (state.duel && !state.duel.finished && !$("sheet").open) DuelAudio.resume();
      requestFrame();
    }
  });
}, err => {
  console.error("Academy assets", err);
  document.body.classList.remove("awaiting-post");
  document.getElementById("bt-status").textContent = window.MotionI18n?.isEn
    ? "Could not open the Academy. Reload or update your browser."
    : "学院资源未能载入，请重新加载或更新浏览器。";
});
