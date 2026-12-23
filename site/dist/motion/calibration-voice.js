/* One short instruction at a time. Never queue a previous pose behind the next. */
(() => {
  "use strict";
  const base = new URL("calibration/", document.currentScript.src || document.baseURI);
  const player = new Audio();
  player.preload = "none";
  let last = "";
  function stop() {
    last = "";
    player.pause();
  }
  function say(cue, enabled = true, seat = "") {
    if (!cue || !enabled || document.hidden || window.MotionLessons?.open ||
        window.MotionRuntime?.running === false) return stop();
    const locale = window.MotionI18n?.isEn ? "en-GB" : "zh";
    const key = [seat, locale, cue].join("/");
    if (key === last) return;
    stop();
    last = key;
    player.src = new URL(locale + "/" + cue + ".mp3", base).href;
    // Keep the visual instructions usable even if media playback is blocked.
    player.play().catch(() => {});
  }
  window.CalibrationVoice = { say, stop };
  window.MotionRuntime?.manage({ pause: stop, exit: stop });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
})();
