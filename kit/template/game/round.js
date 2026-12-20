// One independent instance per seat. All actions go through feed(), even in practice.
(function (root) {
  "use strict";
  const route = [-1, 1, 1, -1, -1, 1];
  class Round {
    constructor() { this.reset(); }
    reset() {
      this.step = "level";
      this.score = this.misses = 0;
      this.center = null;
      this.previous = -Infinity;
      this.interrupt();
    }
    interrupt() {
      this.rest = root.DriveTuning.restingGrip();
      this.since = null;
      this.still = 0;
      this.mustLevel = true;
      this.angle = 0;
      this.feedback = "";
    }
    get target() {
      if (this.mustLevel) return 0;
      return this.step === "left" ? -1 : this.step === "right" ? 1 :
        this.step === "play" ? route[this.score] : 0;
    }
    get total() { return route.length; }
    confirm() {
      if (this.step === "ready" || this.step === "done") {
        this.score = this.misses = 0;
        this.step = "play";
        this.mustLevel = true;
        this.feedback = "";
      }
    }
    feed({pose, at, held = 0}) {
      if (!Number.isFinite(at) || at <= this.previous) return;
      if (at - this.previous > 250) this.interrupt();
      this.previous = at;
      if (!pose || !Number.isFinite(pose.roll) || !Number.isFinite(pose.pitch) ||
          Math.abs(pose.roll) > 65 || Math.abs(pose.pitch) > 42) {
        this.interrupt();
        this.feedback = "grip";
        return;
      }
      if (this.step === "level") {
        if (held || Math.abs(pose.roll) > 12 || Math.abs(pose.pitch) > 21) {
          this.interrupt();
          this.feedback = held ? "release" : "grip";
          return;
        }
        this.since ??= at;
        this.angle = pose.roll;
        this.rest.add({...pose, at, valid: true});
        this.center = this.rest.read(at, true);
        this.still = this.center ? 1 : Math.min(.9, (at - this.since) / 450);
        this.feedback = this.still >= .9 && !this.center ? "steady" : "";
        if (this.center) { this.step = "left"; this.mustLevel = false; }
        return;
      }
      this.angle = pose.roll - this.center.roll;
      if (this.mustLevel) {
        if (Math.abs(this.angle) <= 5) {
          this.mustLevel = false;
          this.feedback = "";
          if (this.step === "return") this.step = "ready";
        }
        return;
      }
      const target = this.target;
      if (!target || Math.abs(this.angle) < 16) return;
      this.mustLevel = true;
      if (Math.sign(this.angle) !== target) {
        if (this.step === "play") this.misses++;
        this.feedback = "opposite";
        return;
      }
      this.feedback = "hit";
      if (this.step === "left") this.step = "right";
      else if (this.step === "right") this.step = "return";
      else if (++this.score === route.length) this.step = "done";
    }
  }
  root.Round = Round;
})(globalThis);
