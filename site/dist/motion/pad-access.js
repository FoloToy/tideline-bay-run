/* Device selection belongs to the outer page. Keep the Bluetooth objects
 * and serialized grip per live seat, never callbacks into a retired game. */
(() => {
  "use strict";
  if (typeof window==="undefined") return;
  const uuid = n => "97c1000" + n + "-46f9-4b71-b6df-0c6cde4117a0";
  const T = (zh,en) => (window.MotionI18n?.isEn ?? document.documentElement.lang.startsWith("en")) ? en : zh;
  let zone = null;
  try { if (parent !== window) zone = parent.PassportZone; } catch (_) {}
  const seats = zone ? (zone.seats ||= new parent.Array(4)) : [];
  function channel(slot) {
    const host=zone || window.PassportZone;
    const saved=host?.seats || seats;
    const c = slot ? saved[slot] : host?.channels;
    if (c?.device?.gatt.connected) return c;
    if (slot && c) { delete saved[slot]; host?.seatChanged?.(); }
    return null;
  }
  const device = slot => {
    const primary=(zone || window.PassportZone)?.device;
    return slot ? channel(slot)?.device : primary?.gatt.connected ? primary : null;
  };
  const taken = (slot, id) => [0,1,2,3].some(i => i !== slot && device(i)?.id === id);
  function remember(link) {
    if (!zone || !link.slot || !link.device?.gatt.connected || !link.input || !link.out) return;
    const entry = seats[link.slot] ||= new parent.Object();
    if (entry.device !== link.device) {
      delete entry.wandGrip;
      delete entry.reelGrip;
      delete entry.motionZero;
    }
    if (link.gyroZero) entry.motionZero = JSON.stringify(link.gyroZero);
    entry.device = link.device;
    entry.input = link.input;
    entry.output = link.out;
    zone.seatChanged?.();
  }
  // Pairing never asks anyone to hold still. A zero learned earlier on this very
  // connection is reused, otherwise the first quiet moment of play supplies it.
  function calibrate(link,channels) {
    link.gyroZero=channels.motionZero ? JSON.parse(channels.motionZero) : null;
    link.pendingZero=link.gyroZero ? null : new window.MotionZero.Stillness();
  }
  // Finish at the first quiet 06 window. A long swing must never be
  // interpreted as a new offset.
  function angularRate(link,v) {
    if (link.pendingZero) {
      const zero=link.pendingZero.add(v,performance.now());
      if (zero) {
        link.pendingZero=null;
        link.gyroZero=zero;
        const shared=channel(link.slot);
        if (shared && shared.device===link.device) shared.motionZero=JSON.stringify(zero);
      }
    }
    return window.MotionZero.correct(v,link.gyroZero);
  }
  function release(link, keep) {
    const {slot, device:d, out} = link;
    if (!d) return;
    const shared = d === device(slot);
    if (slot && shared && !keep) { delete seats[slot]; zone?.seatChanged?.(); }
    if (!d.gatt.connected || taken(slot,d.id)) return;
    if (shared && (!slot || keep)) {
      out?.writeValueWithResponse(Uint8Array.of(1,1,0)).catch(()=>{});
    } else d.gatt.disconnect();
  }
  function radio() {
    try {
      if (parent !== window && parent.PassportZone && parent.navigator.bluetooth) return parent.navigator.bluetooth;
    } catch (_) { /* standalone or different origin */ }
    return navigator.bluetooth;
  }
  const available = () => !!radio() && window.isSecureContext;
  // A press made with the pad is no click, and browsers open their list only for a real one.
  const choose = () => (zone || window.PassportZone)?.needsClick?.()
    ? Promise.reject(new DOMException("A real click is needed", "NotFoundError"))
    : radio().requestDevice({filters:[{services:[uuid(1)]}]});
  const known = () => radio()?.getDevices?.() || Promise.resolve([]);
  const steps = {
    link:["建立蓝牙连接","Connecting"],
    service:["读取手柄服务","Finding the gamepad service"],
    notify:["订阅体感数据","Subscribing to motion"],
    handshake:["等待手柄回应","Waiting for the controller"]
  };
  function describe(step) { return T(...(steps[step] || steps.link)); }
  function failure(step, error) {
    if(!steps[step] || error?.name==="SecurityError") return error?.message;
    if(step==="link") return T("建立蓝牙连接失败。若设备重刷过固件，请在系统蓝牙里忽略这台手柄，再重新连接。","Could not connect. If the pad was reflashed, forget just this controller in Bluetooth settings and pair again.");
    return describe(step) + T("失败。请确认这台设备停在「体感手柄」，并断开它在其他窗口的连接后重试。"," failed. Keep Gamepad open on this device and disconnect it from other windows before retrying.");
  }
  async function open(device, active, progress, retry = true) {
    // A busy radio can take a moment to accept the next connection. Never
    // re-open a chooser, disconnect another seat or retry a permission denial.
    const waits = [600, 1450];
    for(let i=0; active(); i++){
      try {
        progress("link", i);
        const server = await device.gatt.connect();
        if (!active()) return;
        progress("service", i);
        const service = await server.getPrimaryService(uuid(1));
        const input = await service.getCharacteristic(uuid(2));
        const output = await service.getCharacteristic(uuid(3));
        if (!active()) return;
        progress("notify", i);
        await input.startNotifications();
        return {device, input, output};
      } catch (e) {
        if (!active()) return;
        if (!retry || i >= waits.length || /SecurityError|NotAllowedError|NotSupportedError/.test(e.name) ||
            /auth|encrypt|access denied|insufficient/i.test(e.message)) throw e;
        await new Promise(resolve => setTimeout(resolve,waits[i]));
      }
    }
  }
  globalThis.MotionPadAccess = {available,choose,known,open,describe,failure,channel,device,taken,remember,calibrate,angularRate,release};
})();
