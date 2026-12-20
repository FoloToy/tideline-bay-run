(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const lang = new URLSearchParams(location.search).get("lang") || window.__AP_LANG || navigator.language;
  const en = !/^zh/i.test(lang);
  const t = (zh, english) => en ? english : zh;
  document.documentElement.lang = en ? "en" : "zh-CN";
  const round = new Round();
  const events = new AbortController();
  const clock = MotionRuntime;
  let mode = "idle", paused = false, message = "", stale = false, pairedAt = 0;
  const pad = new TiltPad(0, changed, sample);
  const demo = () => mode === "demo";
  const active = () => demo() || mode === "pad";
  const title = t("倾斜点亮航标", "Beacon Pilot");
  document.title = $("brand").textContent = title;
  $("lights").replaceChildren(...Array.from({length: round.total}, () => document.createElement("i")));
  function changed(link) {
    if (clock.phase === "exited") return;
    round.reset();
    paused = stale = false;
    mode = link.phase === "paired" ? link.unsupported ? "unsupported" : "pad" :
      link.phase === "connecting" ? "connecting" : "idle";
    if (mode === "pad") pairedAt = performance.now();
    message = mode === "idle" ? t(link.message, "Pad unavailable. Check Motion Pad, then reconnect.") : "";
    render();
  }
  function sample(frame) {
    if (mode !== "pad" || !clock.running || document.hidden) return;
    stale = false;
    if (!paused) round.feed(frame);
    if (frame.pressed & 2) {
      if (paused) resume();
      else if (round.step === "play") pause();
      else round.confirm();
    }
    render();
  }
  function pause() {
    if (!active()) return;
    paused = true;
    round.interrupt();
    render();
  }
  function resume() {
    if (!clock.running || document.hidden || stale) return;
    paused = false;
    round.interrupt();
    render();
  }
  function press(direction) {
    if (!demo() || paused || !clock.running || document.hidden || round.step === "level") return;
    const at = performance.now();
    round.feed({pose:{roll:0, pitch:0}, at});
    round.feed({pose:{roll:direction*24, pitch:0}, at:at+.01});
    render();
  }
  function action() {
    if (paused) resume();
    else if (!active()) {
      if (mode === "connecting") return;
      mode = "demo";
      round.reset();
    } else round.confirm();
    render();
  }
  $("pair").onclick = () => {
    if (pad.unsupported) { pad.close(); return; }
    if (!MotionPadAccess.available() && !PassportPad.zone) {
      message = t("请在电脑 Chrome 或 Edge 用 HTTPS 或 localhost 打开。", "Use desktop Chrome or Edge on HTTPS or localhost.");
      render();
      return;
    }
    void pad.pair();
  };
  $("action").onclick = action;
  $("pause").onclick = pause;
  $("retry").onclick = () => { round.reset(); paused = false; render(); };
  $("left").onclick = () => press(-1);
  $("right").onclick = () => press(1);
  $("home").hidden = !PassportPad.zone && !clock.hosted;
  $("home").onclick = () => {
    if (!clock.exit() && PassportPad.zone) {
      PassportPad.leaveZone();
      parent.PassportZone.home();
    }
  };
  window.addEventListener("keydown", e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (demo() && ["ArrowLeft","ArrowRight"].includes(e.key)) {
      e.preventDefault();
      press(e.key === "ArrowLeft" ? -1 : 1);
    }
    if (e.key === "Escape" && active()) paused ? resume() : pause();
  }, {signal:events.signal});
  function render() {
    const step = round.step, target = round.target;
    const playing = step === "play", complete = step === "done", ready = step === "ready";
    const direction = target < 0 ? "left" : target > 0 ? "right" : "grip";
    const count = round.score + " / " + round.total;
    const state = paused ? "paused" : active() ? step : mode;
    document.body.dataset.state = state;
    document.body.dataset.mode = mode;
    document.body.dataset.score = round.score;
    const labels = {
      idle: t("连接手柄，或先试玩", "Connect or try a round"),
      connecting: t("选择 P1 手柄", "Choose the P1 pad"),
      unsupported: t("双轴体感暂不可用", "Dual-axis input unavailable"),
      level: t("① 横握，拿稳半秒", "1 · Hold level for ½ second"),
      ready: t("练习完成", "Ready to sail"),
      done: t("全部点亮！", "All beacons lit!"),
      paused: stale ? t("等待手柄信号", "Waiting for input") : t("已暂停", "Paused")
    };
    const goal = target < 0 ? t("← 压低左侧", "← Tilt left") : target > 0 ?
      t("压低右侧 →", "Tilt right →") : t("回到水平", "Return to level");
    const hint = {
      idle: t("打开 Motion 版默认固件里的「体感手柄」，选择和小屏同名的设备。跟随箭头左右倾斜，点亮六座航标。", "Open Motion Pad in the default firmware on a Motion edition device. Match the name on its screen. Follow the arrows to light six beacons."),
      connecting: t("选择同名设备后松开按键，保持静止。", "Match the device name, release all keys and hold still."),
      unsupported: t("退出挥拍采集，确认使用支持双轴的默认固件。也可以先试玩。", "Exit capture mode and check that your firmware supports two axes. You can still try the demo."),
      level: demo() ? t("试玩会自动回正。按左右方向键或点箭头。", "Demo levels automatically. Use arrow keys or tap the arrows.") :
        t("双手横握，屏幕朝自己，三枚橙键在下。松开按键，别平放在桌上。", "Hold with both hands, screen facing you, three orange keys along the bottom. Keep the pad off the table."),
      ready: t("每次倾斜后都要回正。按中键或点开始。", "Level after each turn. Press the middle key or Start."),
      paused: stale ? t("靠近电脑，检查手柄是否仍在发送。", "Move closer and check the pad connection.") : t("拿稳后按中键或点继续。", "Level the pad and press the middle key or Resume."),
      done: t("航标点亮 ", "Beacons ") + count + t(" · 偏航 ", " · Wrong turns ") + round.misses,
    };
    const feedback = {
      grip: t("屏幕朝自己，三键在下，回到水平。", "Face the screen toward you. Keys down, hold level."),
      release: t("先松开全部按键。", "Release all buttons."),
      steady: t("还在晃动，放松手腕再试。", "Still moving. Relax your wrists and try again."),
      opposite: t("方向反了，先回正再试。", "Other way. Level and retry."),
      hit: t("对了！回正后看下一个箭头。", "Nice! Level for the next arrow.")
    };
    const instruction = demo() ? t("按 ← / → 或点击箭头，松手自动回正。", "Use ← / → or tap an arrow. The boat levels itself.") :
      playing ? t("轻倾约 16°，再回正。中键暂停。", "Tilt about 16°, then level. Middle key pauses.") :
      t("轻倾约 16°，再回正。", "Tilt about 16°, then level.");
    const set = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    set("cue", labels[state] || (playing ? count : step === "left" ? "②" : "③") + " · " + goal);
    set("tip", active() && !paused && !complete && feedback[round.feedback] || hint[state] || instruction);
    set("status", demo() ? t("键盘 / 触屏试玩", "Keyboard / touch demo") :
      mode === "pad" ? t("P1 · 手柄已连接", "P1 · Pad connected") : message || "AI PASSPORT  /  MOTION");
    const guide = $("guide");
    guide.hidden = !active() || playing || ready || complete || paused;
    if (!guide.hidden) {
      guide.dataset.clip = direction;
      guide.setAttribute("aria-label", step === "level" ? labels.level : goal);
    }
    $("sea").dataset.target = active() && !paused ? direction : "";
    $("boat").style.setProperty("--turn", Math.min(32, Math.max(-32, round.angle)));
    [...$("lights").children].forEach((light,i) => light.classList.toggle("lit",i<round.score));
    $("fill").style.width = (step === "level" ? round.still : round.score/round.total)*100 + "%";
    $("needle").style.left = Math.min(98, Math.max(2, 50 + round.angle*1.35)) + "%";
    set("readout", active() ? (step === "level" ? Math.round(round.still*100) + "%  ·  " : "") +
      Math.round(round.angle) + "°" : t("1 人 · 横握 · 约 1 分钟", "Solo · Landscape · 1 min"));
    $("home").hidden = !PassportPad.zone && !clock.hosted;
    $("pair").hidden = mode === "pad" || mode === "connecting";
    $("action").hidden = mode === "connecting" || active() && !paused && !complete && !ready;
    $("action").disabled = stale;
    $("pause").hidden = !playing || paused;
    $("retry").hidden = !active();
    $("touch").hidden = !demo() || !["left","right","return","play"].includes(step) || paused;
    set("pair", pad.unsupported ? t("释放手柄", "Release pad") : t("连接手柄", "Connect pad"));
    set("action", paused ? t("继续", "Resume") : ready ? t("开始", "Start") :
      complete ? t("再来一局", "Play again") : t("无手柄试玩", "Try without pad"));
    set("pause", t("暂停", "Pause"));
    set("retry", t("重新校准", "Recalibrate"));
    set("home", t("返回专区", "Back to games"));
  }
  const loop = clock.setInterval(() => {
    if (paused || document.hidden) return;
    const at = performance.now();
    if (demo()) {
      round.feed({pose:{roll:0,pitch:0},at});
      render();
    } else if (mode === "pad" && at - Math.max(pad.lastSample, pairedAt) > 750) {
      stale = true;
      pause();
    }
  }, 50);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); }, {signal:events.signal});
  function cleanup() {
    clock.clearInterval(loop);
    events.abort();
    PassportPad.leaveZone();
    document.querySelectorAll("button").forEach(button => { button.onclick = null; });
  }
  window.addEventListener("pagehide", e => { if (!e.persisted) cleanup(); }, {signal:events.signal});
  clock.manage({pause, exit:cleanup});
  render();
})();
