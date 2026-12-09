(function (root) {
  "use strict";

  const uuid = n => "97c1000" + n + "-46f9-4b71-b6df-0c6cde4117a0";
  const encoder = new TextEncoder();
  const getZone = () => {
    try { return window.parent !== window && window.parent.PassportZone || null; } catch (_) { return null; }
  };
  const zoneDevice = () => {
    const d = getZone()?.device;
    return d && d.gatt?.connected ? d : null;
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
      this.message = "未连接魔杖";
      this.name = "";
      this.deviceId = "";
      this.flags = 0;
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
      if (this.slot === 0 && zoneDevice()) {
        setTimeout(() => this.joinZone(), 0);
      }
    }

    joinZone() {
      const dev = zoneDevice();
      if (!dev || this.phase === "connecting" || this.phase === "paired") return false;
      this.attach(dev, ++this.generation, 12000, true).catch(() => {});
      return true;
    }

    leaveZone() {
      if (!this.hosted) return;
      this.close("已返回专区");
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
      this.handlers.onState?.(this);
    }

    async pair() {
      if (this.phase === "connecting" || this.phase === "paired") return;
      if (this.slot === 0 && this.joinZone()) return;

      if (!navigator.bluetooth || !window.isSecureContext) {
        const msg = "当前预览窗口（沙盒/内置视图）未开放网页蓝牙，请用桌面 Chrome 或 Edge 打开 http://127.0.0.1:8788/ 连接实体 AI PASSPORT。";
        this.changed("error", msg);
        this.handlers.onBluetoothBlocked?.({ reason: "sandbox", message: msg });
        return;
      }

      const gen = ++this.generation;
      const startedAt = performance.now();
      this.changed("connecting", "请在系统蓝牙弹窗中选择你的 AI PASSPORT…");
      try {
        const device = await navigator.bluetooth.requestDevice({
          filters: [{ services: [uuid(1)] }]
        });
        if (gen !== this.generation) return;
        await this.attach(device, gen, 25000, false);
      } catch (err) {
        if (gen !== this.generation) return;
        const elapsed = performance.now() - startedAt;
        let msg = err.message || "蓝牙连接失败";
        if (err.name === "SecurityError" || /permissions policy|disallowed|sandbox/i.test(msg)) {
          msg = "当前预览容器拦截了蓝牙权限，请用桌面 Chrome 或 Edge 打开 http://127.0.0.1:8788/。";
          this.close(msg);
          this.handlers.onBluetoothBlocked?.({ reason: "policy", message: msg });
          return;
        }
        if (err.name === "NotFoundError" && elapsed < 350) {
          msg = "当前内置浏览窗未能弹出蓝牙选择框，请用桌面 Chrome / Edge 打开 http://127.0.0.1:8788/ 连接真机。";
          this.close(msg);
          this.handlers.onBluetoothBlocked?.({ reason: "no_chooser", message: msg });
          return;
        }
        if (err.name === "NotFoundError") msg = "未选择手柄。若列表中找不到，请确认设备已进入「体感手柄」页面且未连在其他电脑。";
        this.close(msg);
      }
    }

    async attach(device, gen, timeoutMs, hosted) {
      this.device = device;
      this.hosted = hosted;
      this.name = device.name || "AI PASSPORT";
      this.deviceId = device.id || this.name;
      this.lost = () => {
        if (gen === this.generation) this.close("魔杖蓝牙已断开");
      };
      device.addEventListener("gattserverdisconnected", this.lost);
      this.deadline = setTimeout(() => {
        if (gen === this.generation) this.close("连接超时，请确认设备停留在「体感手柄」模式");
      }, timeoutMs);

      const server = await device.gatt.connect();
      if (gen !== this.generation) return;
      const service = await server.getPrimaryService(uuid(1));
      const input = await service.getCharacteristic(uuid(2));
      const output = await service.getCharacteristic(uuid(3));
      if (gen !== this.generation) return;
      this.input = input;
      this.out = output;
      this.onNotify = e => {
        if (gen === this.generation) this.handlePacket(e.target.value);
      };
      input.addEventListener("characteristicvaluechanged", this.onNotify);
      await input.startNotifications();
      if (gen !== this.generation) return;

      this.queue = Promise.resolve();
      this.lastAck = performance.now();
      this.sendClaim();
      this.timer = setInterval(() => {
        if (performance.now() - this.lastAck > 8500) {
          this.close("魔杖响应超时");
          return;
        }
        this.sendClaim();
      }, 2400);
    }

    write(data) {
      const gen = this.generation;
      const out = this.out;
      if (!out) return Promise.resolve();
      this.queue = this.queue
        .then(async () => {
          if (gen !== this.generation) return;
          await out.writeValueWithResponse(Uint8Array.from(data));
        })
        .catch(() => {});
      return this.queue;
    }

    sendClaim() {
      // Request dual-axis stream (01 01 slot 02) when supported, else probe (01 01 slot)
      const mode = this.flags & 32 ? [1, 1, this.wireSlot, 2] : [1, 1, this.wireSlot, 1];
      return this.write(this.flags ? mode : [1, 1, this.wireSlot]);
    }

    handlePacket(v) {
      if (v.byteLength === 4 && v.getUint8(0) === 1 && v.getUint8(1) === 1 && v.getUint8(2) === this.wireSlot) {
        clearTimeout(this.deadline);
        this.lastAck = performance.now();
        const flags = v.getUint8(3);
        const first = this.phase !== "paired";
        const upgradedDual = !(this.flags & 32) && (flags & 32);
        this.flags = flags;
        this.dual = !!(flags & 32);
        if (upgradedDual) this.sendClaim();
        if (first) {
          this.changed("paired", this.dual ? "魔杖已唤醒 · 双轴体感就绪" : "魔杖已唤醒 · 单轴模式");
          this.displayLines(["FOLO MAGIC", "WAND READY", "HOLD OK TO CAST"]);
        }
        return;
      }

      if (this.phase !== "paired") return;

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

    ingestSample(roll, pitch, keys, valid) {
      const now = performance.now();
      if (this.lastRaw) {
        const dRoll = roll - this.lastRaw.roll;
        const dPitch = ((pitch - this.lastRaw.pitch + 540) % 360) - 180;
        const speed = Math.hypot(dRoll, dPitch);
        this.shakeEnergy = this.shakeEnergy * 0.72 + Math.min(40, speed) * 0.28;
      }
      this.lastRaw = { roll, pitch };
      this.roll = roll;
      this.pitch = pitch;
      this.valid = valid;
      this.sampleAt = now;

      const prev = this.keys;
      this.keys = keys;
      // Keys bitmask: 0=UP, 1=DOWN, 2=OK (or bit 0/1/2)
      // In tideline firmware: bit0=UP(1), bit1=MID/DOWN(2), bit2=OK(4) or bit1=OK depending on layout;
      // Treat ANY primary trigger (middle/OK bit 1 or bit 2, or UP bit 0 as alt) clearly:
      // Let's inspect bits: in README "keys 的低三位依次为实际的上、中、下键，对应 BSP_UP、BSP_DOWN、BSP_OK"
      // i.e. bit0 (1) = top/UP, bit1 (2) = middle/DOWN, bit2 (4) = bottom/OK.
      this.handlers.onSample?.({
        roll,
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

    close(message = "未连接魔杖") {
      ++this.generation;
      clearInterval(this.timer);
      clearTimeout(this.deadline);
      if (this.input && this.onNotify) {
        this.input.removeEventListener("characteristicvaluechanged", this.onNotify);
      }
      if (this.device) {
        if (this.lost) this.device.removeEventListener("gattserverdisconnected", this.lost);
        if (this.hosted) {
          if (this.out && this.device.gatt.connected) {
            this.out.writeValueWithResponse(Uint8Array.of(1, 1, 0)).catch(() => {});
          }
        } else if (this.device.gatt?.connected) {
          this.device.gatt.disconnect();
        }
      }
      this.device = this.input = this.out = null;
      this.flags = 0;
      this.dual = false;
      this.keys = 0;
      this.changed("idle", message);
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
    joinZone: () => zoneLinks.some(l => l.slot === 0 && l.joinZone()),
    leaveZone: () => zoneLinks.forEach(l => l.leaveZone())
  };
  if (getZone()) {
    window.addEventListener("pagehide", () => PassportPad.leaveZone());
  }

  root.MagicWandPad = ZoneAwareWandPad;
  root.PassportPad = PassportPad;
})(typeof window !== "undefined" ? window : globalThis);
