(function (root) {
  "use strict";

  const key = sn => "folo_academy_enrolment_v1/" + sn;
  let csrf = "";

  async function getJSON(url, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw Object.assign(new Error("Enrolment unavailable"), { status: response.status });
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  async function update(sn, action, changes = {}, retry = true) {
    try {
      if (!csrf) csrf = (await getJSON("/api/session")).csrfToken;
      const record = await getJSON("/api/motion/enrolments", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ sn, action, ...changes }) });
      if (record.sn !== sn || !Number.isInteger(record.stage) || record.stage < 0 || record.stage > 10) throw new Error("Invalid enrolment");
      try { localStorage.setItem(key(sn), JSON.stringify(record)); } catch (_) {}
      return record;
    } catch (err) {
      if (err.status === 403 && retry) { csrf = ""; return update(sn, action, changes, false); }
      // Completed profiles are immutable. Pending stages always consult the server.
      if (action === "open" && (!err.status || err.status >= 500)) {
        let cached;
        try { cached = JSON.parse(localStorage.getItem(key(sn))); } catch (_) {}
        if (cached?.sn === sn && cached.stage === 10) return cached;
      }
      throw err;
    }
  }

  root.MagicEnrolment = { update };
})(window);
