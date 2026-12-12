(function (root) {
  "use strict";

  class MagicAudioPlayer {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.voiceEnabled = true;
      try { this.voiceEnabled = localStorage.getItem("folo_magic_voice") !== "off"; } catch (_) {}
      this.voice = new Audio();
      this.voice.preload = "none";
      this.voiceRevision = 0;
      this.finishClip = null;
      this.hasUserGesture = false;
    }

    unlock() {
      this.hasUserGesture = true;
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
    }

    setVoiceEnabled(enabled) {
      this.voiceEnabled = enabled;
      if (!enabled) this.stopVoice();
      try { localStorage.setItem("folo_magic_voice", enabled ? "on" : "off"); } catch (_) {}
    }

    stopVoice() {
      this.voiceRevision++;
      this.voice.pause();
      this.finishClip?.();
    }

    async speak(...cues) {
      this.stopVoice();
      if (!this.voiceEnabled || !this.hasUserGesture || this.muted) return;
      const revision = this.voiceRevision;
      const locale = root.MotionI18n?.isEn ? "en-GB" : "zh";
      for (const cue of cues) {
        if (revision !== this.voiceRevision) break;
        await new Promise(resolve => {
          const finish = () => {
            if (this.finishClip === finish) {
              this.voice.onended = this.voice.onerror = this.finishClip = null;
            }
            resolve();
          };
          this.voice.src = "voices/" + locale + "/" + cue + ".mp3";
          this.voice.onended = this.voice.onerror = this.finishClip = finish;
          this.voice.play().catch(finish);
        });
      }
    }

    callSpell(id) {
      if (!this.finishClip) this.speak("cast-" + id);
    }

    playChime(freq = 660, duration = 0.45, type = "sine", vol = 0.14) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + duration);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    playWandDraw() {
      this.unlock();
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
        (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(f, 0.7, i % 2 ? "triangle" : "sine", 0.11), i * 85);
      });
    }

    playSpell(spellId, tier = "good") {
      this.unlock();
      const boost = tier === "perfect" ? 1.15 : 1.0;
      const map = {
        lumos: () => {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(f * boost, 0.65, "sine", 0.12), i * 55)
          );
        },
        leviosa: () => {
          [440, 554.37, 659.25, 880].forEach((f, i) =>
            (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(f, 0.75, "triangle", 0.1), i * 70)
          );
        },
        alohomora: () => {
          this.playChime(980, 0.12, "square", 0.08);
          (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(1320, 0.18, "triangle", 0.12), 110);
          (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(784, 0.4, "sine", 0.12), 210);
        },
        verto: () => {
          [587, 740, 622, 880].forEach((f, i) =>
            (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(f, 0.3, "triangle", 0.11), i * 65)
          );
        },
        protego: () => {
          this.playChime(293.66, 0.7, "sine", 0.15);
          this.playChime(440, 0.7, "triangle", 0.11);
          (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(880, 0.45, "sine", 0.09), 90);
        },
        stupefy: () => {
          this.playSweep(880, 180, 0.32, "sawtooth", 0.12);
          this.playChime(220, 0.25, "triangle", 0.14);
        },
        expelliarmus: () => {
          this.playSweep(1240, 140, 0.42, "sawtooth", 0.15);
          (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(1480, 0.35, "triangle", 0.13), 70);
        },
        patronum: () => {
          [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            (globalThis.MotionRuntime || globalThis).setTimeout(() => this.playChime(f, 1.2, "sine", 0.11), i * 60)
          );
        }
      };
      (map[spellId] || map.lumos)();
    }

    playSweep(f0, f1, dur, type = "sawtooth", vol = 0.12) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playMiss() {
      this.unlock();
      this.playSweep(240, 130, 0.25, "triangle", 0.08);
    }

    playImpact(heavy = false) {
      this.unlock();
      this.playSweep(heavy ? 180 : 280, 52, heavy ? 0.45 : 0.25, "sawtooth", heavy ? 0.18 : 0.12);
    }
  }

  root.MagicAudio = new MagicAudioPlayer();
})(typeof window !== "undefined" ? window : globalThis);
