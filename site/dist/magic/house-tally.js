/* House roll: one vote per device SN (the pad's "Passport-XXXX" name), on top of a
 * baseline so the pillars never start empty. On the official sites (ai-passport.folotoy.cn
 * and .com) the votes live in the site API, same origin as /motion-games/:
 *   GET  /api/motion/houses → {counts: {ember: n, ...}, total}
 * Completing enrolment writes the regional vote in the same server transaction.
 * Offline the last locally confirmed memberships supplement the baseline.
 * window.FOLO_MAGIC_HOUSE_API overrides the URL ("" = off). */
(function (root) {
  "use strict";

  const BASE = { ember: 132, tide: 118, grove: 109, harvest: 124 };
  const KEY = "folo_magic_houses";
  const DEFAULT_API = "/api/motion/houses";

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; }
  }

  function defaultApi() {
    if (root.FOLO_MAGIC_HOUSE_API !== undefined) return root.FOLO_MAGIC_HOUSE_API || "";
    const loc = root.location || {};
    if (!/^https?:$/.test(loc.protocol || "")) return "";
    return DEFAULT_API;
  }

  class HouseTally {
    constructor() {
      this.votes = readLocal();
      this.remote = null;
      this.api = defaultApi();
      this.listeners = [];
      this.refresh();
    }

    counts() {
      const out = { ...BASE };
      if (this.remote) {
        for (const id of Object.keys(out)) out[id] += Number(this.remote[id]) || 0;
        return out;
      }
      for (const house of Object.values(this.votes)) if (out[house] !== undefined) out[house]++;
      return out;
    }

    houseOf(sn) { return sn ? this.votes[sn] || null : null; }

    remember(sn, house) {
      if (!sn || BASE[house] === undefined) return false;
      const prev = this.votes[sn];
      this.votes[sn] = house;
      try { localStorage.setItem(KEY, JSON.stringify(this.votes)); } catch (_) {}
      if (this.remote && prev !== house) {
        const next = { ...this.remote };
        if (prev && Number(next[prev]) > 0) next[prev] = Number(next[prev]) - 1;
        next[house] = (Number(next[house]) || 0) + 1;
        this.remote = next;
      }
      this.emit();
      return true;
    }


    refresh() {
      if (!this.api) return;
      fetch(this.api, { credentials: "same-origin", cache: "no-store" })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (!data || !data.counts) return;
          this.remote = data.counts;
          this.emit();
        })
        .catch(() => {});
    }

    onChange(fn) { this.listeners.push(fn); }
    emit() { this.listeners.forEach(fn => fn(this.counts())); }
  }

  root.MagicHouseTally = HouseTally;
})(typeof window !== "undefined" ? window : globalThis);
