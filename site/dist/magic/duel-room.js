(function (root) {
  "use strict";

  const api = "/api/motion/duels";
  const storage = "folo_magic_duel_seat_v1";
  function saved() {
    try {
      const seat = JSON.parse(sessionStorage.getItem(storage));
      if (/^\d{6}$/.test(seat?.code) && /^[a-f0-9]{32}$/.test(seat.key)) return seat;
    } catch (_) {}
    return null;
  }

  async function json(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(path, { credentials: "same-origin", cache: "no-store", ...options, signal: controller.signal });
      if (!res.ok) throw Object.assign(new Error("Room request failed"), { status: res.status });
      return await res.json();
    } finally { clearTimeout(timeout); }
  }

  class DuelRoom {
    static saved = saved;

    constructor(onState, onNetwork, existing) {
      this.onState = onState;
      this.onNetwork = onNetwork;
      this.code = existing?.code || "";
      this.key = existing?.key || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
      this.csrf = "";
      this.version = 0;
      this.delay = 1200;
      this.closed = false;
      this.pending = null;
      this.clashRound = 0;
      this.pushPower = 0;
      this.sentPower = 0;
    }

    async request(path, body, refresh = true) {
      const headers = { "X-Duel-Key": this.key };
      if (!body) return json(path, { headers });
      if (!this.csrf) this.csrf = (await json("/api/session")).csrfToken;
      headers["X-CSRF-Token"] = this.csrf;
      headers["Content-Type"] = "application/json";
      try {
        return await json(path, { method: "POST", headers, body: JSON.stringify(body) });
      } catch (err) {
        if (refresh && err.status === 403) {
          this.csrf = "";
          return this.request(path, body, false);
        }
        throw err;
      }
    }

    async enter(action, entry, code) {
      if (action === "resume") this.accept(await this.request(api + "/" + this.code));
      else {
        const path = action === "create" ? api : api + "/" + code + "/join";
        let result;
        try { result = await this.request(path, entry); }
        catch (err) {
          if (err.status || this.closed) throw err;
          result = await this.request(path, entry); // the same key claims the same seat
        }
        this.code = result.code;
        if (this.closed) { await this.leave(); return; }
        this.accept(result);
      }
      this.schedule();
    }

    accept(data) {
      if (this.closed || data.version < this.version) return;
      this.version = data.version;
      this.data = data;
      // A clash also means this round's moves were taken: the server clears both ready flags when it opens.
      if (this.pending && (data.round !== this.pending.round || data.ready[data.seat] || data.clash || data.status !== "playing")) this.pending = null;
      if ((data.clash?.round || 0) !== this.clashRound) {
        this.clashRound = data.clash?.round || 0;
        this.pushPower = this.sentPower = 0;
      }
      if (data.status === "waiting" || data.status === "playing") {
        try { sessionStorage.setItem(storage, JSON.stringify({ code: this.code, key: this.key })); } catch (_) {}
      } else this.forget();
      this.onState(data);
    }

    schedule() {
      (root.MotionRuntime || root).clearTimeout(this.timer);
      const d = this.data;
      if (this.closed || !["playing", "waiting"].includes(d?.status)) return;
      // Poll quickly while a reveal or a clash is about to happen, so both screens stay in step.
      const urgent = d.clash || (d.status === "playing" && d.ready[0] !== d.ready[1]);
      this.timer = (root.MotionRuntime || root).setTimeout(() => this.sync(), urgent && this.delay === 1200 ? 300 : this.delay);
    }

    async sync() {
      if (this.closed || this.syncing) return;
      (root.MotionRuntime || root).clearTimeout(this.timer);
      this.syncing = true;
      const move = this.pending;
      const clash = this.data?.clash;
      const push = !move && clash && this.pushPower > this.sentPower ? { round: clash.round, power: this.pushPower } : null;
      try {
        const path = api + "/" + this.code;
        const data = move ? await this.request(path + "/cast", move) : push ? await this.request(path + "/push", push) : await this.request(path);
        if (push && this.clashRound === push.round) this.sentPower = Math.max(this.sentPower, push.power);
        this.delay = 1200;
        this.accept(data);
      } catch (err) {
        if (!this.closed) {
          if ([403, 404, 410].includes(err.status)) { this.closed = true; this.forget(); }
          if (err.status === 409) this.pending = null;
          this.delay = Math.min(5000, this.delay * 1.6);
          this.onNetwork(err, this.closed);
        }
      } finally {
        this.syncing = false;
        if (this.pending && this.pending !== move && !this.closed) this.sync();
        else this.schedule();
      }
    }

    cast(element, round) {
      if (this.pending || this.closed || this.data?.status !== "playing" || this.data.ready[this.data.seat]) return;
      this.pending = { element, round };
      this.sync();
    }

    // Total pushes this seat has made in the open clash; only increases.
    push(power) {
      if (this.closed || !this.data?.clash) return;
      this.pushPower = Math.max(this.pushPower, Math.min(200, Math.floor(power)));
    }

    forget() {
      try { if (saved()?.key === this.key) sessionStorage.removeItem(storage); } catch (_) {}
    }

    leave() {
      this.closed = true;
      this.pending = null;
      (root.MotionRuntime || root).clearTimeout(this.timer);
      this.forget();
      if (this.code && !["finished", "left"].includes(this.data?.status)) {
        return this.request(api + "/" + this.code + "/leave", {}).catch(() => {});
      }
    }
  }

  root.MagicDuelRoom = DuelRoom;
})(window);
