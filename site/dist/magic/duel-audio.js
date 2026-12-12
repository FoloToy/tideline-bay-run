(function (root) {
  "use strict";
  const clock = root.MotionRuntime || root;
  const now = () => root.performance.now();
  const read = (key, fallback) => {
    try { return root.localStorage.getItem("folo_magic_"+key) ?? fallback; }
    catch (_) { return fallback; }
  };
  function save(key, value) {
    try { root.localStorage.setItem("folo_magic_"+key, value); } catch (_) {}
  }

  // One commentary channel for both sides. Consecutive casts take precedence
  // over flavour lines. An old play must never be reported in a new exchange.
  const music = new root.Audio(), voice = new root.Audio();
  music.loop = true;
  music.preload = voice.preload = "none";
  const queue = [];
  let kind = "", paused = false, pending = null, timer = null, speaking = false;
  let release = null, generation = 0, lastCaller = -1, lastCallAt = -Infinity;
  const language = root.MotionI18n?.isEn ? "en-GB" : "zh";
  const person = i => (kind === "local" ? ["one","two"] : ["you","foe"])[i];
  const canPlay = () => kind && !paused && !root.document.hidden && !root.MagicAudio.muted;
  const canSpeak = () => canPlay() && sound.commentaryEnabled;

  function volume() {
    music.volume = sound.level * (speaking ? .34 : 1);
  }
  function sync() {
    if (!canPlay() || !sound.musicEnabled || !sound.level) { music.pause(); return; }
    if (!music.src) music.src = "moonlit-dais.mp3";
    volume();
    if (music.paused) music.play().catch(() => {});
  }
  function clearSpeech() {
    ++generation;
    clock.clearTimeout(timer);
    clock.clearTimeout(release);
    pending = null;
    queue.length = 0;
    lastCaller = -1;
    voice.onended = voice.onerror = null;
    voice.pause();
    speaking = false;
    volume();
  }
  function playNext() {
    if (speaking) return;
    const at = now();
    while (queue.length && queue[0].until < at) queue.shift();
    if (!queue.length) {
      release = clock.setTimeout(volume, 180);
      return;
    }
    clock.clearTimeout(release);
    speaking = true;
    volume();
    const line = queue.shift();
    const rev = ++generation;
    const done = () => {
      if (rev !== generation || !speaking) return;
      voice.onended = voice.onerror = null;
      speaking = false;
      playNext();
    };
    voice.src = "voices/" + language + "/" + line.name + ".mp3";
    voice.defaultPlaybackRate = voice.playbackRate = line.quick || queue.length ? 1.3 : 1.09;
    voice.onended = voice.onerror = done;
    voice.play().catch(done);
  }
  function enqueue(name, type, quick = false) {
    if (type === "accent" && (queue.length || pending)) return;
    if (type !== "cast") lastCaller = -1;
    if (type !== "accent") {
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].type === "accent") queue.splice(i, 1);
      }
    }
    // A rapid flurry gets faster delivery, never a second overlapping voice.
    if (speaking) voice.defaultPlaybackRate = voice.playbackRate = 1.32;
    if (queue.length >= 3) queue.shift();
    queue.push({ name, type, quick, until:now() + (type === "accent" ? 1050 : 2450) });
    playNext();
  }
  function flush(pair = false) {
    clock.clearTimeout(timer);
    if (!pending) return;
    const {side,spell} = pending;
    pending = null;
    if (canSpeak()) announce(side, spell, pair);
  }
  function announce(side, spell, pair) {
    // Within a fast chain the same mentor can call just the spell name.
    // Always identify a new caster, even when both attacks arrive together.
    const short = !pair && speaking && side === lastCaller && now()-lastCallAt < 900;
    lastCaller = side;
    lastCallAt = now();
    enqueue(short ? "cast-" + spell : "arena-" + person(side) + "-" + spell, "cast", pair || short);
  }

  const sound = root.MagicDuelAudio = {
    music, voice,
    musicEnabled: read("music","on") !== "off",
    commentaryEnabled: read("commentary",root.MagicAudio.voiceEnabled ? "on" : "off") !== "off",
    level: Math.max(0,Math.min(1,Number(read("music_level","0.29")) || 0)),
    start(mode) {
      this.stop();
      kind = mode;
      paused = false;
      sync();
    },
    pause() {
      paused = true;
      music.pause();
      clearSpeech();
    },
    resume() {
      paused = false;
      sync();
    },
    stop() {
      this.pause();
      kind = "";
      if (music.src) music.currentTime = 0;
    },
    setMusic(enabled) {
      this.musicEnabled = enabled;
      save("music", enabled ? "on" : "off");
      sync();
    },
    setLevel(value) {
      this.level = Math.max(0, Math.min(1, Number(value) || 0));
      save("music_level", String(this.level));
      sync();
    },
    setCommentary(enabled) {
      this.commentaryEnabled = enabled;
      save("commentary", enabled ? "on" : "off");
      if (!enabled) clearSpeech();
    },
    preview() {
      clearSpeech();
      if (this.commentaryEnabled) enqueue("arena-you-stupefy", "cast");
    },
    cast(side, spell) {
      if (!canSpeak()) return;
      if (pending && pending.side !== side) {
        if (pending.spell === spell) {
          clock.clearTimeout(timer);
          pending = null;
          lastCaller = -1;
          enqueue("arena-both-" + spell, "cast");
        } else {
          flush(true);
          announce(side, spell, true);
        }
        return;
      }
      flush();
      pending = { side, spell };
      timer = clock.setTimeout(() => flush(), 78);
    },
    block(side, reflect) {
      if (!canSpeak()) return;
      flush(true);
      enqueue("arena-" + person(side) + (reflect ? "-reflect" : "-block"), "defence");
    },
    accent(id) {
      if (canSpeak()) enqueue("arena-" + id, "accent");
    },
    clash() {
      if (!canSpeak()) return;
      clearSpeech();
      enqueue("clash", "defence");
    },
    finish(outcome) {
      const speak = canSpeak();
      music.pause();
      flush();
      kind = "";
      if (!speak) { clearSpeech(); return; }
      // Keep the finishing cast, discard lower-priority commentary.
      const lastCast = queue.filter(e => e.type === "cast").at(-1);
      queue.length = 0;
      if (lastCast) queue.push(lastCast);
      if (outcome) enqueue(outcome, "result");
    },
    retryMusic: sync
  };
})(window);
