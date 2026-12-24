/* 鱼竿和转轮优先用 06 六轴流。旧手柄回退到 05 双轴姿态流，
   把每条 05 roll pitch keys valid 还原成鱼竿 / 转轮算法要的六轴帧：
   accel = 重力方向单位向量（drive_pose.h 的精确逆变换），gyro = 相邻两帧重力方向的转速，
   seq / time 由收包时间合成；蓝牙成批到达时按估计包间隔摊开，避免 dt=0 打断摇轮。
   按键：上键 → 抛竿位 4；中键轻按 → 位 1（摆正、调拖力），中键长按是专区菜单；下键确认，长按留给固件退出。 */
(function (root) {
  "use strict";
  const RAD = Math.PI / 180;

  function upFromPose(rollDeg, pitchDeg) {
    const r = rollDeg * RAD, p = pitchDeg * RAD;
    return [-Math.sin(r), -Math.cos(r) * Math.sin(p), Math.cos(r) * Math.cos(p)];
  }

  // The middle key means the same in every game of the arcade: held it opens the menu, and
  // a tap takes the present hold as the middle.
  class MiddleKey {
    tapped(keys, now) {
      const at = this.at, down = (keys & 7) === 2;
      if (down) this.at ??= now; else this.at = null;
      return !keys && at != null && now - at < 480;
    }
  }
  class FrameSynth {
    constructor() { this.reset(); }
    reset() { this.middle = new MiddleKey(); this.seq = 0; this.clock = null; this.arrived = null; this.period = 40; this.up = null; this.at = null; }
    push(roll, pitch, keys, valid, now) {
      const gap = this.arrived === null ? Infinity : now - this.arrived;
      this.arrived = now;
      if (gap < 250) this.period += (Math.min(120, gap) - this.period) * .08;
      if (gap >= 250 || this.clock === null) { this.clock = now; this.up = null; }
      else this.clock = Math.min(now + 3 * this.period, Math.max(now, this.clock + .5 * this.period));
      const up = upFromPose(roll, pitch);
      let gyro = [0, 0, 0];
      if (this.up && valid) {
        const dt = (this.clock - this.at) / 1000, a = this.up;
        if (dt > 0) gyro = [a[1] * up[2] - a[2] * up[1], a[2] * up[0] - a[0] * up[2], a[0] * up[1] - a[1] * up[0]].map(x => x / dt / RAD);
      }
      this.up = valid ? up : null; this.at = this.clock;
      this.seq = (this.seq + 1) & 0xffff;
      const buttons = (keys & 1 ? 4 : 0) | (this.middle.tapped(keys, now) ? 1 : 0);
      return { valid: !!valid, calibrated: !!valid, buttons, keys, seq: this.seq, time: Math.round(this.clock) & 0xffff, accel: up, gyro, roll, pitch };
    }
  }

  const Base = root.PassportPad;
  const RigPad = Base && class RigPad extends Base {
    constructor(slot, onState, onFrame, isUsed) {
      super(slot, onState, () => {}, isUsed);
      this.onFrame = onFrame;
      this.synth = new FrameSynth();
    }
    resetLink() { this.synth?.reset(); this.axes = false; this.pose = null; this.requested = 0; this.fallback = false; }
    get dual() { return !!(this.flags & 32); }
    get ready() { return this.phase === "paired" && this.dual && !(this.flags & 4) && !!this.axes; }
    rejoin() { this.requested = 0; return super.rejoin(); }
    ping() {
      if (this.requested && performance.now() - this.requested > 1700) this.fallback = true;
      if ((this.flags & 128) && root.MagicGesture?.MotionPose && !this.fallback) {
        this.requested ||= performance.now();
        return this.write([1,1,this.wireSlot,3]);
      }
      return this.write(this.flags & 32 ? [1, 1, this.wireSlot, 2] : [1, 1, this.wireSlot]);
    }
    packet(v) {
      if (v.byteLength === 4 && v.getUint8(0) === 1 && v.getUint8(1) === 1 && v.getUint8(2) === this.wireSlot) {
        const before = this.flags, flags = v.getUint8(3);
        // The firmware only sets IN_RACE for 04/05, never for the
        // six-axis 06 stream. Its periodic ACK must not undo readiness.
        this.axes = !!(flags & 16) || (!!this.pose && !this.fallback && !!(flags & 128));
        Base.prototype.packet.call(this, v);
        if ((flags & 32) && !(flags & 16) && !(before & 32)) this.ping();
        if (before !== flags) this.message = !(flags & 32) ? "固件过旧：请升级 AI PASSPORT 默认固件" : flags & 4 ? "采集中，请长按确认退出" : !this.axes ? "已连接 · 正在切到双轴模式…" : "已连接 · 体感就绪";
        this.onState(this);
        return;
      }
      if (this.phase === "paired" && !this.fallback && v.byteLength === 15 && v.getUint8(0) === 6) {
        const now = performance.now();
        this.requested = this.lastAck = now;
        const accel = [1,3,5].map(i => v.getInt16(i,true)/1000);
        const gyro = MotionPadAccess.angularRate(this,v);
        this.pose ||= new root.MagicGesture.MotionPose();
        const sensorValid = v.getUint8(14)===1;
        const p = sensorValid && this.pose.update(accel,gyro,now);
        this.axes=true;
        const frame=this.synth.push(p?.roll||0,p?.pitch||0,v.getUint8(13)&7,!!p,now);
        // P2 needs real angular velocity (including spin around gravity)
        // and the raw acceleration of a hand cranking at a fixed tilt.
        // A wrist circle can exceed 1 g for several consecutive packets.
        // A missing gravity estimate invalidates the rod angle, not a
        // hardware-valid measurement of the reel's angular velocity.
        if (this.slot===1 && sensorValid) {
          frame.time=Math.round(this.pose.at)&0xffff;
          frame.valid=frame.calibrated=true;
        }
        this.onFrame(this.slot,{...frame,gyro,rawAccel:accel});
        return;
      }
      if (this.phase === "paired" && v.byteLength === 7 && v.getUint8(0) === 5) {
        // A pose proves the link is alive even if a status reply was lost.
        this.lastAck = performance.now();
        this.axes = true;
        this.onFrame(this.slot, this.synth.push(v.getInt16(1, true) / 100, v.getInt16(3, true) / 100, v.getUint8(5) & 7, v.getUint8(6) === 1, performance.now()));
      }
    }
  };

  root.FishingPad = { RigPad, FrameSynth, upFromPose };
  if (typeof module !== "undefined" && module.exports) module.exports = { FrameSynth, upFromPose };
})(typeof window !== "undefined" ? window : globalThis);
