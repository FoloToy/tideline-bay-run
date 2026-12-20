/* A landscape controller for games using the same wheel grip as Bay Run.
   Leave the chooser, channel, handshake deadlines and gyro zero to PassportPad. */
(() => {
  "use strict";
  class TiltPad extends PassportPad {
    constructor(slot, state, frame) {
      if (!Number.isInteger(slot) || slot < 0 || slot > 3) throw new RangeError("Use slots 0–3");
      super(slot, state, () => {}, () => false);
      this.frame = frame;
      this.resetLink();
    }
    resetLink() {
      this.mode = 0;
      this.held = null;
      this.lastSample = -Infinity;
      this.unsupported = false;
    }
    ping() {
      return this.write(this.mode ? [1, 1, this.wireSlot, this.mode] : [1, 1, this.wireSlot]);
    }
    packet(v) {
      if (!v.byteLength) return;
      const type = v.getUint8(0);
      if (type === 1 && v.byteLength === 4 && v.getUint8(1) === 1 && v.getUint8(2) === this.wireSlot) {
        this.lastAck = performance.now();
        const flags = v.getUint8(3);
        // Do not claim incompatible hardware or release another seat.
        if ((flags & 41) !== 41 || (flags & 4)) {
          clearTimeout(this.deadline);
          this.unsupported = true;
          this.flags = flags;
          this.changed("paired", "unavailable");
          return;
        }
        if (!this.mode) { this.mode = 2; this.ping(); return; }
        if (!(flags & 16)) {
          if (this.phase === "paired") this.close("手柄模式已改变，请重新连接");
          return; // During setup let the handshake deadline expire.
        }
        clearTimeout(this.deadline);
        if (this.phase !== "paired" || this.unsupported) {
          this.flags = flags;
          this.unsupported = false;
          this.changed("paired", "ready");
        }
        return;
      }
      if (this.phase !== "paired" || this.unsupported || type !== 5 || v.byteLength !== 7) return;
      const roll = v.getInt16(1, true) / 100;
      const pitch = v.getInt16(3, true) / 100;
      const pose = v.getUint8(6) === 1 && DriveTuning.horizontalPose(roll, pitch);
      const at = performance.now();
      const held = v.getUint8(5) & 7;
      const pressed = this.held === null || at - this.lastSample > 300 ? 0 : held & ~this.held;
      this.lastSample = at;
      this.held = held;
      this.frame({ slot: this.slot, at, pose: pose || null, held, pressed });
    }
  }
  window.TiltPad = TiltPad;
})();
