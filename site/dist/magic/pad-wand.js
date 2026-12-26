(function (root) {
  "use strict";

  const access = root.MotionPadAccess;
  const encoder = new TextEncoder();
  const T = (zh, en) => (root.MotionI18n && root.MotionI18n.isEn ? en : zh);
  const getZone = () => {
    if (root.PassportZone) return root.PassportZone;
    try { return window.parent !== window && window.parent.PassportZone || null; } catch (_) { return null; }
  };
  function fieldBytes(text, limit = 18) {
    const bytes = [];
    for (const ch of String(text || "")) {
      const next = encoder.encode(ch);
      if (bytes.length + next.length > limit) break;
      bytes.push(...next);
    }
    return bytes;
  }

  class WandPadLink {
    constructor(slot = 0, handlers = {}) {
      this.slot = slot;
      this.handlers = handlers;
      this.generation = 0;
      this.phase = "idle";
      this.message = T("未连接魔杖", "Wand not connected");
      this.name = "";
      this.deviceId = "";
      this.flags = 0;
      this.motionPose = null;
      this.motionRequested = 0;
      this.motionFallback = false;
      this.resetRate();
      this.dual = false;
      this.keys = 0;
      this.prevKeys = 0;
      this.roll = 25;
      this.pitch = 0;
      this.valid = false;
      this.sampleAt = 0;
      this.revision = 0;
      this.screenKey = "";
      this.pendingLines = null;
      this.drawing = false;
      this.queue = Promise.resolve();
      this.device = null;
      this.input = null;
      this.out = null;
      this.timer = null;
      this.deadline = null;
      this.lastAck = 0;
      this.shakeEnergy = 0;
      this.lastRaw = null;
      if (access.device(this.slot)) {
        setTimeout(() => this.joinZone(), 0);
      }
    }

    joinZone() {
      const dev = access.device(this.slot);
      if (!dev || this.phase === "connecting" || this.phase === "paired") return false;
      const gen = ++this.generation;
      this.changed("connecting", T("正在连接专区手柄…", "Connecting to the arcade pad…"));
      this.attach(dev, gen, 12000, true).catch(() => {
        if (gen === this.generation) this.close(T("连接失败，请重试", "Connection failed. Try again."));
      });
      return true;
    }

    leaveZone() {
      if (!this.hosted) return;
      this.close(T("已返回专区", "Back to arcade"));
    }

    get wireSlot() {
      return (this.slot % 2) + 1;
    }

    get connected() {
      return this.phase === "paired";
    }

    changed(phase, message) {
      this.phase = phase;
      this.message = message;
      this.handlers.onRate?.(this);
      if (phase === "paired") access.remember(this);
      this.handlers.onState?.(this);
    }

    async pair() {
      if (this.phase === "connecting" || this.phase === "paired") return;
      if (this.joinZone()) return;

      if (!access.available()) {
        const msg = T("这个窗口不支持网页蓝牙，请用电脑上的 Chrome 或 Edge 打开本页。", "This window can't use Web Bluetooth. Open this page in desktop Chrome or Edge.");
        this.changed("error", msg);
        this.handlers.onBluetoothBlocked?.({ reason: "sandbox", message: msg });
        return;
      }

      const gen = ++this.generation;
      const startedAt = performance.now();
      this.changed("connecting", T("请在蓝牙弹窗里选择你的 AI PASSPORT…", "Pick your AI PASSPORT in the Bluetooth dialog…"));
      try {
        this.step = "choose";
        const zone=getZone();
        if(this.slot && zone?.connectSeat){
          const ok=await zone.connectSeat(this.slot);
          if(gen!==this.generation)return;
          const selected=access.device(this.slot);
          if(!ok || !selected){
            this.close(zone.seatError?.(this.slot)||T("未选择手柄","No controller selected"));
            return;
          }
          return await this.attach(selected,gen,12000,true);
        }
        const device = await access.choose();
        if (gen !== this.generation) return;
        if (access.taken(this.slot, device.id) || zoneLinks.some(link => link !== this && link.device?.id === device.id && link.device)) {
          this.close(T("这支魔杖已经连接，请选另一支。", "That wand is in use. Pick a different one."));
          return;
        }
        await this.attach(device, gen, 25000, false);
      } catch (err) {
        if (gen !== this.generation) return;
        const elapsed = performance.now() - startedAt;
        let msg = access.failure(this.step, err) || T("蓝牙连接失败", "Bluetooth connection failed");
        if (err.name === "SecurityError" || /permissions policy|disallowed|sandbox/i.test(msg)) {
          msg = T("这个窗口拦截了蓝牙权限，请用电脑上的 Chrome 或 Edge 打开本页。", "Bluetooth is blocked here. Open this page in desktop Chrome or Edge.");
          this.close(msg);
          this.handlers.onBluetoothBlocked?.({ reason: "policy", message: msg });
          return;
        }
        if (this.step === "choose" && err.name === "NotFoundError" && elapsed < 350) {
          msg = T("这个窗口弹不出蓝牙选择框，请用电脑上的 Chrome 或 Edge 打开本页。", "No Bluetooth chooser here. Open this page in desktop Chrome or Edge.");
          this.close(msg);
          this.handlers.onBluetoothBlocked?.({ reason: "no_chooser", message: msg });
          return;
        }
        if (this.step === "choose" && err.name === "NotFoundError") msg = T("没有选择手柄。列表里找不到时，请确认设备停在「体感手柄」页，且没有连着别的电脑。", "No pad selected. If it is missing, open \"Gamepad\" on the device and disconnect it from other computers.");
        this.close(msg);
      }
    }

    async attach(device, gen, timeoutMs, hosted) {
      this.device = device;
      this.hosted = hosted;
      this.name = device.name || "AI PASSPORT";
      this.deviceId = device.id || this.name;
      this.lost = () => {
        if (gen === this.generation) this.close(T("魔杖蓝牙已断开", "Wand disconnected"));
      };
      device.addEventListener("gattserverdisconnected", this.lost);
      this.deadline = setTimeout(() => {
        if (gen === this.generation) this.close(T("连接超时，请确认设备停在「体感手柄」页", "Timed out. Keep the device on \"Gamepad\"."));
      }, timeoutMs);

      const shared = access.channel(this.slot);
      const channels = shared?.device === device ? shared : await access.open(device, () => gen === this.generation, (step, n) => {
        this.step = step;
        this.changed("connecting", access.describe(step) + (n ? " · " + (n+1) + "/3" : "") + "…");
      });
      if (gen !== this.generation || !channels) {
        if (!hosted && device.gatt.connected && device !== getZone()?.device && !zoneLinks.some(l => l.device === device) && root.MotionRuntime?.phase !== "exited") device.gatt.disconnect();
        return;
      }
      this.step = "handshake";
      this.input = channels.input;
      this.out = channels.output;
      access.calibrate(this,channels);
      this.onNotify = e => {
        if (gen === this.generation && root.MotionRuntime?.listening !== false) this.handlePacket(e.target.value);
      };
      this.input.addEventListener("characteristicvaluechanged", this.onNotify);
      if (gen !== this.generation) return;

      this.queue = Promise.resolve();
      this.lastAck = performance.now();
      this.changed("connecting", T("蓝牙已连接，正在等待手柄回应…", "Bluetooth connected. Waiting for the controller…"));
      this.sendClaim();
      this.timer = (globalThis.MotionRuntime || globalThis).setInterval(() => {
        // Even when status acknowledgements keep arriving, recover if a
        // bridge silently filters the longer notification.
        if (this.requestedHz && performance.now()-this.lastTimed > 1650) this.fallbackRate();
        if (performance.now() - this.lastAck > 8500) {
          if (this.hosted) getZone()?.trace?.("no-ack");
          this.close(T("蓝牙已连接，但手柄未回应。请退出并重新进入「体感手柄」后再试。", "No response from the controller. Reopen Motion Pad and try again."));
          return;
        }
        this.sendClaim();
      }, 2400);
    }

    resetRate() {
      this.activeHz=0;
      this.requestedHz=0;
      this.legacy=false;
      this.lastTimed=0;
      this.tick=null;
      this.sensorAt=null;
      this.measuredHz=null;
      this.windowStart=0;
      this.frameCount=0;
      this.lastFresh=null;
    }

    // Probe only after a normal 06 stream. Old firmware ignores the
    // extension and keeps its normal 25 Hz claim alive.
    setRate(hz) {
      if (!this.connected || this.slot!==0 || !(this.flags&128) || this.motionFallback ||
          this.legacy || (hz!==25 && hz!==50)) return false;
      this.requestedHz=hz;
      this.lastTimed=performance.now();
      this.sendClaim();
      this.handlers.onRate?.(this);
      return true;
    }

    fallbackRate() {
      this.resetRate();
      this.legacy=true;
      this.motionPose=this.lastRaw=null;
      this.motionRequested=performance.now();
      this.sendClaim();
      this.handlers.onRate?.(this);
    }

    write(data) {
      const gen = this.generation;
      const out = this.out;
      if (!out) return Promise.resolve();
      this.queue = this.queue
        .then(async () => {
          if (gen !== this.generation) return;
          const send = () => out.writeValueWithResponse(Uint8Array.from(data));
          try { await send(); }
          catch (_) {
            await new Promise(resolve => setTimeout(resolve, 150));
            if (gen === this.generation && this.device?.gatt.connected) await send();
          }
        })
        .catch(error => {
          if (gen !== this.generation) return;
          if (data.length===5 && data[0]===1 && this.requestedHz) {
            this.fallbackRate();
            return;
          }
          if (this.hosted) getZone()?.trace?.("write", error);
          if (data[0] === 1) this.close(T("写入手柄失败，请重新连接", "Could not write to the controller. Reconnect and try again."));
        });
      return this.queue;
    }

    sendClaim() {
      if (this.hosted && !this.connected) getZone()?.trace?.("claim");
      // 06 contains the calibrated accelerometer & gyro. Fall back to 05
      // if an older bridge advertises the mode but cannot deliver frames.
      if (this.motionRequested && performance.now()-this.motionRequested > 1700) this.motionFallback=true;
      const motion = (this.flags & 128) && root.MagicGesture?.MotionPose && !this.motionFallback;
      const mode = motion ? 3 : this.flags & 32 ? 2 : 1;
      if (motion && !this.motionRequested) this.motionRequested=performance.now();
      if (motion && this.requestedHz) return this.write([1,1,this.wireSlot,3,this.requestedHz]);
      return this.write(this.flags ? [1,1,this.wireSlot,mode] : [1,1,this.wireSlot]);
    }

    handlePacket(v) {
      if (v.byteLength === 4 && v.getUint8(0) === 1 && v.getUint8(1) === 1 && v.getUint8(2) === this.wireSlot) {
        clearTimeout(this.deadline);
        this.lastAck = performance.now();
        const flags = v.getUint8(3);
        const first = this.phase !== "paired";
        const upgraded = (flags & ~this.flags & (32|128)) !== 0;
        this.flags = flags;
        this.dual = !!(flags & 32);
        if (upgraded) this.sendClaim();
        if (first) {
          this.changed("paired", this.dual ? T("魔杖已连接", "Wand connected") : T("魔杖已连接 · 固件过旧，只有单轴", "Wand connected · old firmware, single axis"));
          if (!this.screenKey) this.displayLines(T(["魔法学院", "下键 = 确认", "按住上键画咒"], ["FOLO MAGIC", "BOTTOM KEY = OK", "HOLD TOP + DRAW"]));
        }
        return;
      }

      if (this.phase !== "paired") return;

      if ((v.byteLength===15 || v.byteLength===20) && v.getUint8(0)===6 && root.MagicGesture?.MotionPose) {
        const now = performance.now();
        if (this.motionFallback) {
          // A late first IMU stream can arrive while the other wand is
          // calibrating. Do not discard it forever or mix it with a live 05.
          if (now-this.sampleAt < 360 || v.getUint8(14)!==1) return;
          this.motionFallback=false;
          this.motionPose=null;
        }
        const keys=v.getUint8(13)&7,valid=v.getUint8(14)===1;
        let sensorAt, gap=false, delta;
        if (v.byteLength===20) {
          const hz=v.getUint8(15);
          if (!this.requestedHz || (hz!==25 && hz!==50)) return;
          if (hz!==this.requestedHz && this.activeHz===this.requestedHz) return;
          if (hz!==this.activeHz) {
            if (hz!==this.requestedHz) return;
            this.activeHz=hz;
            this.measuredHz=null;
            this.windowStart=now;
            this.frameCount=0;
            this.motionPose=this.lastRaw=null;
            this.tick=null;
            this.lastFresh=null;
            this.handlers.onRate?.(this);
          }
          if(hz===this.requestedHz)this.lastTimed=now;
          const tick=v.getUint32(16,true);
          if (this.tick!==null && valid) {
            delta=(tick-this.tick)>>>0;
            if (delta>=0x80000000 || (!delta && keys===this.keys)) return;
            // A busy browser can deliver a batch late. Consecutive device
            // ticks still belong to the same stroke until the UI goes stale.
            gap=delta>120 || now-this.lastFresh>600;
          }
          if (valid) {
            if (gap) {
              this.motionPose=this.lastRaw=null;
              this.shakeEnergy=0;
              this.windowStart=now;
              this.frameCount=0;
            }
            this.sensorAt=this.tick===null || gap ? now : this.sensorAt+delta;
            sensorAt=this.sensorAt;
            this.tick=tick;
            if (delta!==0) {
              this.lastFresh=now;
              this.frameCount++;
            }
          }
          if (now-this.windowStart>=1000) {
            this.measuredHz=Math.round(this.frameCount*1000/(now-this.windowStart));
            this.frameCount=0;
            this.windowStart=now;
            this.handlers.onRate?.(this);
          }
        } else {
          if (this.activeHz && now-this.lastTimed<1200) return;
          if (this.activeHz) this.fallbackRate();
          else if (!this.requestedHz && !this.legacy && !keys && valid) this.setRate(25);
          else if (this.requestedHz && now-this.lastTimed>1200) this.fallbackRate();
        }
        this.motionRequested=now;
        this.motionPose ||= new root.MagicGesture.MotionPose();
        const accel=[1,3,5].map(i=>v.getInt16(i,true)/1000);
        const gyro=access.angularRate(this,new DataView(v.buffer,v.byteOffset,15));
        const pose=valid && this.motionPose.update(accel,gyro,now,sensorAt);
        this.ingestSample(pose?.roll ?? this.roll,pose?.pitch ?? this.pitch,keys,!!pose,gyro,sensorAt,gap,delta);
        return;
      }

      // Dual-axis packet: 05 roll_lo roll_hi pitch_lo pitch_hi keys valid
      if (v.byteLength === 7 && v.getUint8(0) === 5) {
        const roll = v.getInt16(1, true) / 100;
        const pitch = v.getInt16(3, true) / 100;
        const keys = v.getUint8(5) & 7;
        const valid = v.getUint8(6) === 1;
        this.ingestSample(roll, pitch, keys, valid);
        return;
      }

      // Single-axis fallback: 04 lo hi keys valid
      if (v.byteLength === 5 && v.getUint8(0) === 4) {
        const roll = v.getInt16(1, true) / 100;
        const keys = v.getUint8(3) & 7;
        const valid = v.getUint8(4) === 1;
        this.ingestSample(roll, 0, keys, valid);
      }
    }

    ingestSample(roll, pitch, keys, valid, gyro = null, sensorAt, gap=false, delta) {
      const now = performance.now();
      this.lastAck = now;
      // Compare the same angular speed and integrate clash energy per
      // unit of time, so 50 Hz does not double the score or halve a wave.
      const weight=delta==null || gap ? 1 : Math.min(2,delta/40);
      if (valid && this.lastRaw && weight>0) {
        const dRoll = roll - this.lastRaw.roll;
        const dPitch = ((pitch - this.lastRaw.pitch + 540) % 360) - 180;
        const speed = Math.hypot(dRoll, dPitch)/weight;
        const keep = Math.pow(.72,weight);
        this.shakeEnergy = this.shakeEnergy * keep + Math.min(40, speed) * (1-keep);
      }
      this.lastRaw = valid ? { roll, pitch } : null;
      this.roll = roll;
      this.pitch = pitch;
      this.valid = valid;
      this.sampleAt = now;

      // keys: bit0 top, bit1 middle, bit2 bottom (OK) — BSP_UP, BSP_DOWN, BSP_OK.
      // The middle key belongs to the arcade's menu when held, so here it only counts as a
      // tap, for one sample as it comes up.
      const rawKeys = keys; // The standalone menu needs the duration, too.
      const middle = keys === 2, tapped = !keys && this.middleAt != null && now - this.middleAt < 480;
      this.middleAt = middle ? this.middleAt ?? now : null;
      keys = keys & 5 | (tapped ? 2 : 0);
      const prev = this.keys;
      this.keys = keys;
      this.handlers.onSample?.({
        gyro, roll, sensorAt, gap, weight, rawKeys,
        pitch,
        keys,
        prevKeys: prev,
        valid,
        shakeEnergy: this.shakeEnergy,
        at: now
      });
    }

    displayLines(lines) {
      if (this.phase !== "paired") return;
      const padded = [lines[0] || "", lines[1] || "", lines[2] || ""];
      const key = JSON.stringify(padded);
      if (this.screenKey === key) return;
      this.screenKey = key;
      this.pendingLines = padded;
      if (this.drawing) return;
      this.drawing = true;
      const gen = this.generation;
      const drain = async () => {
        while (this.pendingLines && gen === this.generation) {
          const next = this.pendingLines;
          this.pendingLines = null;
          const rev = (++this.revision) & 255;
          for (let i = 0; i < 3 && gen === this.generation; i++) {
            await this.write([16 + i, rev, ...fieldBytes(next[i])]);
          }
        }
        if (gen === this.generation) this.drawing = false;
      };
      drain();
    }

    close(message = T("未连接魔杖", "Wand not connected")) {
      ++this.generation;
      (globalThis.MotionRuntime || globalThis).clearInterval(this.timer);
      clearTimeout(this.deadline);
      if (this.input && this.onNotify) {
        this.input.removeEventListener("characteristicvaluechanged", this.onNotify);
      }
      if (this.device) {
        if (this.lost) this.device.removeEventListener("gattserverdisconnected", this.lost);
        if (root.MotionRuntime?.phase === "exited") {
          // Native detach owns the slot and keeps the physical link alive.
          this.input?.stopNotifications?.().catch(() => {});
        } else access.release(this, this.returning);
      }
      this.device = this.input = this.out = null;
      this.screenKey = "";
      this.pendingLines = null;
      this.drawing = false;
      this.flags = 0;
      this.motionPose = null;
      this.motionRequested = 0;
      this.motionFallback = false;
      this.resetRate();
      this.dual = false;
      this.keys = 0;
      this.lastRaw = null;
      this.shakeEnergy = 0;
      if (root.MotionRuntime?.phase === "exited") this.phase="idle";
      else this.changed("idle", message);
    }
  }

  const zoneLinks = [];
  const originalCtor = WandPadLink;
  class ZoneAwareWandPad extends originalCtor {
    constructor(slot = 0, handlers = {}) {
      super(slot, handlers);
      zoneLinks.push(this);
    }
  }

  const PassportPad = {
    joinZone: (slot=0) => zoneLinks.some(l => l.slot === slot && l.joinZone()),
    leaveZone: slot => {
      const leaving=zoneLinks.filter(l=>slot==null || l.slot===slot);
      for (const link of leaving) link.returning=true;
      try {
        for (const link of leaving) if (link.device || link.phase==="connecting") link.close();
      } finally {
        for (const link of leaving) link.returning=false;
      }
    }
  };
  window.addEventListener("pagehide", () => PassportPad.leaveZone());

  root.MotionRuntime?.manage({
    // The arcade's menu used this pad and its screen. Take both back.
    wake(){
      for(const link of zoneLinks)if(link.out){
        const lines=link.screenKey && JSON.parse(link.screenKey);
        // Silence while paused is not an old pad: ask for full motion again.
        link.lastAck=link.lastTimed=performance.now();link.motionRequested=0;link.sendClaim();
        link.screenKey="";
        if(lines)link.displayLines(lines);
      }
    },
    resume(){
      for(const link of zoneLinks)if(link.out){
        link.lastAck=link.lastTimed=performance.now();link.motionRequested=0;link.sendClaim();
      }
    },
    exit(){for(const link of zoneLinks)link.close();}
  });
  root.MagicWandPad = ZoneAwareWandPad;
  root.PassportPad = PassportPad;
})(typeof window !== "undefined" ? window : globalThis);
