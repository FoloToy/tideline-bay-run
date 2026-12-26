(function (root) {
  "use strict";

  // Onboarding progress, chosen wand and house belong to the current browser
  // (scoped by signed-in account when present), so a fresh browser always
  // receives the invitation even if a connected pad was enrolled elsewhere.
  // Starting a duel does not mark a single lesson as complete.
  const PROFILE_PREFIX = "folo_magic_profile_v3/";
  const SCOPE_KEY = "folo_magic_profile_scope_v3";
  const LEGACY_ENROL_PREFIX = "folo_academy_enrolment_v1/";
  const LEGACY_GRIP_PREFIX = "folo_wand_grip_v2/";
  const HOUSES = new Set(["ember", "tide", "grove", "harvest"]);

  let csrf = "";
  let activeScope = readLastScope();
  let scopePromise = null;

  function readLastScope() {
    try {
      const saved = localStorage.getItem(SCOPE_KEY);
      if (saved && (saved === "guest" || /^u:[A-Za-z0-9_-]{1,64}$/.test(saved))) return saved;
    } catch (_) {}
    return "guest";
  }

  function writeLastScope(scope) {
    try { localStorage.setItem(SCOPE_KEY, scope); } catch (_) {}
  }

  function makeBrowserSeed() {
    try {
      if (root.crypto?.getRandomValues) {
        const bytes = new Uint8Array(6);
        root.crypto.getRandomValues(bytes);
        return "R2-" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      }
    } catch (_) {}
    return "R2-" + Math.random().toString(16).slice(2, 14).toUpperCase().padEnd(12, "0");
  }

  function emptyProfile(scope = activeScope) {
    return {
      version: 3,
      scope,
      stage: 0,
      seed: "",
      legacySeed: null,
      wandSkipped: false,
      house: "",
      lessons: {},
      saved: false
    };
  }

  function sanitizeLessons(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [id, item] of Object.entries(raw)) {
      if (!item || typeof item !== "object") continue;
      const score = Number(item.score);
      const duration = Number(item.duration);
      const size = Number(item.size);
      if (Number.isFinite(score) && score >= 0 && score <= 1) {
        out[id] = {
          score,
          duration: Number.isFinite(duration) ? Math.max(0, Math.min(10000, Math.round(duration))) : 900,
          size: Number.isFinite(size) ? Math.max(0, Math.min(360, Math.round(size))) : 20
        };
      }
    }
    return out;
  }

  function normalizeProfile(raw, scope = activeScope) {
    const base = emptyProfile(scope);
    if (!raw || typeof raw !== "object") return base;
    const stage = Number.isInteger(raw.stage) && raw.stage >= 0 && raw.stage <= 10 ? raw.stage : 0;
    const legacySeed = Number.isInteger(raw.legacySeed) && raw.legacySeed >= 0 && raw.legacySeed <= 4294967295
      ? raw.legacySeed : null;
    return {
      version: 3,
      scope,
      stage,
      seed: typeof raw.seed === "string" ? raw.seed.slice(0, 64) : "",
      legacySeed,
      wandSkipped: !!raw.wandSkipped,
      house: typeof raw.house === "string" && HOUSES.has(raw.house) ? raw.house : "",
      lessons: sanitizeLessons(raw.lessons),
      saved: true
    };
  }

  function load(scope = activeScope) {
    try {
      const raw = localStorage.getItem(PROFILE_PREFIX + scope);
      if (raw) return normalizeProfile(JSON.parse(raw), scope);
    } catch (_) {}
    return emptyProfile(scope);
  }

  function save(profile, scope = activeScope) {
    const next = normalizeProfile(profile, scope);
    const stored = {
      version: 3,
      stage: next.stage,
      seed: next.seed,
      legacySeed: next.legacySeed,
      wandSkipped: next.wandSkipped,
      house: next.house,
      lessons: next.lessons
    };
    try {
      localStorage.setItem(PROFILE_PREFIX + scope, JSON.stringify(stored));
      writeLastScope(scope);
    } catch (_) {}
    return next;
  }

  // Only migrate an old browser-cached enrolment if THIS SAME browser also
  // holds a calibrated grip for that pad. A fresh browser (or one that
  // previously received server stage=10 without calibrating) starts at stage 0.
  function tryMigrateLegacy(sn, scope = activeScope) {
    if (!sn) return null;
    const current = load(scope);
    // A stage-zero quick duel only drew a wand. A returning student's
    // completed enrolment still takes precedence on connecting their pad.
    if (current.saved && (current.stage || !/^R2-[0-9A-F]{12}$/.test(current.seed))) return null;
    try {
      const grip = JSON.parse(localStorage.getItem(LEGACY_GRIP_PREFIX + sn) || "null");
      if (!grip?.calibrated) return null;
      const old = JSON.parse(localStorage.getItem(LEGACY_ENROL_PREFIX + sn) || "null");
      if (old?.sn !== sn || old.stage !== 10 || !HOUSES.has(old.house)) return null;
      return save({
        stage: 10,
        seed: sn,
        legacySeed: Number.isInteger(old.legacySeed) ? old.legacySeed : null,
        wandSkipped: false,
        house: old.house,
        lessons: sanitizeLessons(old.lessons)
      }, scope);
    } catch (_) {
      return null;
    }
  }

  async function getJSON(url, options, timeoutMs = 6500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw Object.assign(new Error("Request failed"), { status: response.status });
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  function resolveScope() {
    if (scopePromise) return scopePromise;
    const protocol = root.location?.protocol || "";
    if (root.__AP_OFFLINE_PACKAGE || !/^https?:$/.test(protocol)) {
      activeScope = "guest";
      scopePromise = Promise.resolve(activeScope);
      return scopePromise;
    }
    scopePromise = getJSON("/api/me", { method: "GET" }, 1400)
      .then(data => {
        const id = data?.ok && data?.user && data.user.id != null ? String(data.user.id).trim() : "";
        const next = id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? "u:" + id : "guest";
        activeScope = next;
        writeLastScope(next);
        return next;
      })
      .catch(() => {
        activeScope = "guest";
        return activeScope;
      });
    return scopePromise;
  }

  async function syncHouseVote(sn, house, retry = true) {
    if (!sn || !HOUSES.has(house) || root.__AP_OFFLINE_PACKAGE || !/^https?:$/.test(root.location?.protocol || "")) return null;
    try {
      if (!csrf) csrf = (await getJSON("/api/session", { method: "GET" }, 3000)).csrfToken || "";
      if (!csrf) return null;
      return await getJSON("/api/motion/houses", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ sn, house })
      }, 4000);
    } catch (err) {
      if (err.status === 403 && retry) { csrf = ""; return syncHouseVote(sn, house, false); }
      return null;
    }
  }

  // Read-only lookup used solely for P2 wand/house display in local 2-player PK.
  async function lookupPad(sn, retry = true) {
    if (!sn || root.__AP_OFFLINE_PACKAGE || !/^https?:$/.test(root.location?.protocol || "")) return null;
    try {
      if (!csrf) csrf = (await getJSON("/api/session", { method: "GET" }, 1500)).csrfToken || "";
      if (!csrf) return null;
      const record = await getJSON("/api/motion/enrolments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ sn, action: "open" })
      }, 2500);
      if (record.sn !== sn || !Number.isInteger(record.stage)) return null;
      return record;
    } catch (err) {
      if (err.status === 403 && retry) { csrf = ""; return lookupPad(sn, false); }
      return null;
    }
  }

  // In an opaque game frame, the host owns the profile. Its first snapshot
  // may arrive after the storage adapter is installed, even on a warm cache.
  async function restoreHost() {
    const api = root.PassportGame;
    if (!root.__AP_OFFLINE_PACKAGE || !api?.store?.load) return;
    try {
      if (api.getEnv?.().phase === "boot" && api.onEnter) {
        await new Promise(resolve => {
          const timer = root.setTimeout(done, 1800);
          let off;
          function done() {
            root.clearTimeout(timer);
            if (typeof off === "function") off();
            resolve();
          }
          off = api.onEnter(done);
        });
      }
      for (const [key, value] of Object.entries(api.store.load())) {
        if (typeof value === "string" && localStorage.getItem(key) === null)
          localStorage.setItem(key, value);
      }
      activeScope = readLastScope();
    } catch (_) { /* A fresh guest can also play without storage. */ }
  }

  root.MagicEnrolment = {
    restoreHost,
    get scope() { return activeScope; },
    makeBrowserSeed,
    load,
    save,
    tryMigrateLegacy,
    resolveScope,
    syncHouseVote,
    lookupPad
  };
})(window);
