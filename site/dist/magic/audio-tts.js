(function (root) {
  "use strict";

  class MagicAudioTTS {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.ttsEnabled = true;
      this.magpieTTS = null;
      this.magpieReady = false;
      this.hasUserGesture = false;
      this.initMagpieTTS();
    }

    async initMagpieTTS() {
      try {
        if (typeof root.claude?.use === "function") {
          const t = await root.claude.use("tts");
          if (t) {
            this.magpieTTS = t;
            this.magpieReady = true;
            this.onTTSReady?.("magpie");
          }
        }
      } catch (_) {}
    }

    unlock() {
      this.hasUserGesture = true;
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    get engineLabel() {
      if (this.magpieReady) return "Magpie 神经语音 TTS";
      if ("speechSynthesis" in root) return "浏览器英伦语音 TTS";
      return "魔法合成音效";
    }

    async speak(text, { role = "spell", lang = "en-GB", rate = 1.02 } = {}) {
      if (this.muted || !this.ttsEnabled || !text || !this.hasUserGesture) return;

      // Prefer Magpie Artifact neural TTS when available
      if (this.magpieReady && this.magpieTTS) {
        const voice = role === "narrator" ? "rounded" : role === "wand" ? "buttery" : "airy";
        try {
          await this.magpieTTS.speak(String(text).slice(0, 1800), { voice, rate });
          return;
        } catch (err) {
          // Silently swallow interrupted / rate-limited calls and fall back if unavailable
          if (err?.code === "stopped" || err?.code === "no_gesture") return;
          if (err?.code === "unavailable" || err?.code === "not_granted") {
            this.magpieReady = false;
          } else {
            return;
          }
        }
      }

      // Fallback to Web Speech API (en-GB for spell incantations, zh-CN for narration)
      if ("speechSynthesis" in root) {
        try {
          root.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = lang;
          u.rate = rate;
          u.pitch = role === "spell" ? 1.08 : 0.96;
          const voices = root.speechSynthesis.getVoices() || [];
          const preferred =
            voices.find(v => v.lang.toLowerCase().startsWith(lang.toLowerCase())) ||
            voices.find(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
          if (preferred) u.voice = preferred;
          root.speechSynthesis.speak(u);
        } catch (_) {}
      }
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
        setTimeout(() => this.playChime(f, 0.7, i % 2 ? "triangle" : "sine", 0.11), i * 85);
      });
    }

    playSpell(spellId, tier = "good") {
      this.unlock();
      const boost = tier === "perfect" ? 1.15 : 1.0;
      const map = {
        lumos: () => {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            setTimeout(() => this.playChime(f * boost, 0.65, "sine", 0.12), i * 55)
          );
        },
        leviosa: () => {
          [440, 554.37, 659.25, 880].forEach((f, i) =>
            setTimeout(() => this.playChime(f, 0.75, "triangle", 0.1), i * 70)
          );
        },
        alohomora: () => {
          this.playChime(980, 0.12, "square", 0.08);
          setTimeout(() => this.playChime(1320, 0.18, "triangle", 0.12), 110);
          setTimeout(() => this.playChime(784, 0.4, "sine", 0.12), 210);
        },
        verto: () => {
          [587, 740, 622, 880].forEach((f, i) =>
            setTimeout(() => this.playChime(f, 0.3, "triangle", 0.11), i * 65)
          );
        },
        protego: () => {
          this.playChime(293.66, 0.7, "sine", 0.15);
          this.playChime(440, 0.7, "triangle", 0.11);
          setTimeout(() => this.playChime(880, 0.45, "sine", 0.09), 90);
        },
        stupefy: () => {
          this.playSweep(880, 180, 0.32, "sawtooth", 0.12);
          this.playChime(220, 0.25, "triangle", 0.14);
        },
        expelliarmus: () => {
          this.playSweep(1240, 140, 0.42, "sawtooth", 0.15);
          setTimeout(() => this.playChime(1480, 0.35, "triangle", 0.13), 70);
        },
        patronum: () => {
          [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            setTimeout(() => this.playChime(f, 1.2, "sine", 0.11), i * 60)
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

  root.MagicAudio = new MagicAudioTTS();
})(typeof window !== "undefined" ? window : globalThis);
