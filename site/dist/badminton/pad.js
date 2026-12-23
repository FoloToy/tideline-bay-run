/* AI Passport gamepad v1. All writes fit an ATT MTU of 23 bytes. */
(() => {
  "use strict";
  const encoder = new TextEncoder();
  function fieldBytes(text, limit=18) {
    const bytes=[];
    for (const letter of String(text)) {
      const next=encoder.encode(letter);
      if (bytes.length+next.length>limit) break;
      bytes.push(...next);
    }
    return bytes;
  }
  const powerFromSpeed = dps => Math.max(.12, Math.min(1,.20+(dps-95)/690));
  // The arcade keeps each seat alive between games. Only P1 drives the lobby.
  const zone=(()=>{try{return window.parent!==window && window.parent.PassportZone || null;}catch(e){return null;}})();
  const links=[];
  const access=window.MotionPadAccess;
  const zoneDevice=()=>{const d=zone&&zone.device;return d&&d.gatt.connected?d:null;};
  class PadLink {
    constructor(slot, onState, onStroke, isUsed) {
      Object.assign(this,{slot,onState,onStroke,isUsed});
      this.generation=0; this.phase="idle"; this.name=""; this.flags=0;
      this.message="待配对"; this.revision=0;
      links.push(this);
      if(zone)setTimeout(()=>this.joinZone(),0);
    }
    // Borrow the zone's link when it is free; true if this link is now connecting to it.
    joinZone() {
      const device=access.device(this.slot);
      if(!device || this.phase==="connecting" || this.phase==="paired" || this.isUsed(device.id) ||
         links.some(other=>other!==this && other.device===device))return false;
      this.resume(device);
      return true;
    }
    get wireSlot() { return (this.slot % 2) + 1; }
    get ready() { return this.phase==="paired" && !(this.flags&4) && (!(this.flags&1)||!!(this.flags&2)); }
    changed(phase,message) {
      this.phase=phase; this.message=message;
      if(phase==="paired")access.remember(this);
      this.onState(this);
    }
    async pair() {
      if (this.phase==="connecting" || this.phase==="paired") return;
      if (this.joinZone()) return;
      // Every seat uses the same picker and subscription as the zone toolbar. Hold
      // the connecting state so the parent's joinZone callback won't race us.
      if (zone && (this.slot ? zone.connectSeat : zone.connect) && !access.device(this.slot)) {
        this.stopRetry();
        const gen=++this.generation;
        this.step="choose";
        this.changed("connecting","请在蓝牙列表中选择手柄");
        try {
          const ok=await (this.slot ? zone.connectSeat(this.slot) : zone.connect());
          if(gen!==this.generation)return;
          const device=access.device(this.slot);
          if(!ok || !device) { this.close((this.slot ? zone.seatError?.(this.slot) : zone.lastError) || "手柄已断开，请重新连接"); return; }
          await this.attach(device,gen,12000);
        } catch(e) {
          if(gen===this.generation)this.close(e.message || "手柄已断开，请重新连接");
        }
        return;
      }
      if (!access.available()) {
        this.changed("error","请在电脑 Chrome / Edge 打开此文件；iPad 请用随包的球场启动器。"); return;
      }
      this.stopRetry();
      const gen=++this.generation;
      this.step="choose";
      this.changed("connecting","请在蓝牙列表中选择手柄");
      try {
        const device=await access.choose();
        if (gen!==this.generation) return;
        await this.attach(device,gen,30000);
      } catch(e) {
        if(gen!==this.generation)return;
        let message=(this.step==="link" && this.name ? this.name+" · " : "")+access.failure(this.step,e);
        if(this.step==="choose" && e.name==="NotFoundError")message="尚未选择手柄。若列表里找不到它，请先断开与其他网页或电脑的连接。";
        if(e.name==="SecurityError"&&!navigator.userActivation?.isActive)message="请在电脑上点配对按钮，打开系统蓝牙列表。";
        this.close(message);
      }
    }
    // Devices this browser already has permission for (Chrome with the Web Bluetooth
    // permissions backend). Reconnecting to one skips the device chooser entirely.
    static async known() {
      let list=[];
      try { list=await access.known(); }
      catch(e) {}
      const device=zoneDevice();
      return device ? [device,...list.filter(d=>d.id!==device.id)] : list;
    }
    async resume(device) {
      if (this.phase==="connecting" || this.phase==="paired") return;
      this.stopRetry();
      const gen=++this.generation;
      this.step="link";
      this.changed("connecting","正在连接 "+(device.name||"手柄")+"…");
      try { await this.attach(device,gen,9000,"未找到上次的手柄，请确认手柄停在「体感手柄」页，或点「配对手柄」重新选择"); }
      catch(e) { if(gen===this.generation)this.close("未找到上次的手柄，请确认手柄停在「体感手柄」页，或点「配对手柄」重新选择"); }
    }
    // Open GATT on a chosen device. Shared by first pairing, quick resume and auto-reconnect.
    async attach(device,gen,timeout,timeoutMessage="连接超时，请确认手柄停在「体感手柄」页并重试") {
      if (this.isUsed(device.id) || access.taken(this.slot,device.id) ||
          links.some(p=>p!==this && p.retryDevice?.id===device.id)) {
        this.step="duplicate";
        throw Error("这只手柄已分配给另一位玩家，请选择另一只。");
      }
      this.device=device; this.name=device.name || "AI Passport";
      this.hosted=!!zone && device===zone.device;
      this.lost=()=>{if(gen===this.generation){this.onDiagnostic?.("GATT disconnected");this.dropped("手柄已断开，请重新连接");}};
      device.addEventListener("gattserverdisconnected",this.lost);
      this.step="link";
      if(this.phase!=="reconnecting")this.changed("connecting","正在连接手柄…");
      this.deadline=setTimeout(()=>{if(gen===this.generation)this.attemptFailed(access.describe(this.step)+"超时。"+timeoutMessage);},timeout);
      const existing=access.channel(this.slot);
      const shared=existing?.device===device ? existing : null;
      const channels=shared || await access.open(device,()=>gen===this.generation,(step,n)=>{
        this.step=step;
        if(this.phase==="connecting")this.changed("connecting",access.describe(step)+(n?" · "+(n+1)+"/3":"")+"…");
      }, this.phase!=="reconnecting");
      if(gen!==this.generation || !channels) {
        if(!shared && device.gatt.connected && device!==zone?.device &&
          !links.some(p=>p.device===device) && window.MotionRuntime?.phase!=="exited")device.gatt.disconnect();
        return;
      }
      this.out=channels.output; this.input=channels.input;
      await access.calibrate(this,channels,gen);
      if(gen!==this.generation)return;
      this.received=e=>{if(gen===this.generation && window.MotionRuntime?.listening!==false)this.packet(e.target.value);};
      this.input.addEventListener("characteristicvaluechanged",this.received);
      this.step="handshake";
      if(this.phase==="connecting")this.changed("connecting","已连上，正在确认手柄模式…");
      this.queue=Promise.resolve(); this.lastAck=performance.now(); this.lastPing=0;
      this.ping();
      this.timer=(globalThis.MotionRuntime || globalThis).setInterval(()=>{
        if(performance.now()-this.lastAck>8500) {if(this.hosted)zone.trace?.("no-ack");this.onDiagnostic?.("heartbeat timeout");this.dropped("手柄响应超时，请重新连接");return;}
        this.ping();
      },2500);
    }
    // An established link went away. Racing opts into silent retries with the same
    // device object, which needs no chooser; others fall back to a manual re-pair.
    dropped(message) {
      if(this.phase==="reconnecting") { this.attemptFailed(); return; }
      const device=this.device;
      if(this.hosted || !this.autoReconnect || !device || this.phase!=="paired") { this.close(message); return; }
      this.teardown(false);
      this.retryDevice=device; this.retryCount=0; this.retryMessage=message;
      this.retryLater();
    }
    retryLater() {
      // Kept short (~9 s): the pad accepts only one host, and a long retry window would
      // grab it back while the player is moving it to another computer.
      const waits=[700,1500,2500,4000];
      if(this.retryCount>=waits.length) { const m=this.retryMessage; this.stopRetry(); this.close(m+"（自动重连未成功）"); return; }
      const n=++this.retryCount;
      this.changed("reconnecting","手柄连接中断，正在自动重连（第 "+n+" 次）…");
      this.retryTimer=setTimeout(async()=>{
        const device=this.retryDevice; if(!device || this.phase!=="reconnecting")return;
        const gen=++this.generation;
        try { await this.attach(device,gen,6000); }
        catch(e) { if(gen===this.generation)this.attemptFailed(); }
      },waits[n-1]);
    }
    attemptFailed(message) {
      if(this.phase==="reconnecting") { this.teardown(false); this.retryLater(); }
      else this.close(message);
    }
    stopRetry() { clearTimeout(this.retryTimer); this.retryTimer=null; this.retryDevice=null; this.retryCount=0; }
    write(data) {
      const gen=this.generation, output=this.out;
      if(!output)return Promise.resolve();
      const send=()=>output.writeValueWithResponse(Uint8Array.from(data));
      if(this.hosted && data[0]===1 && this.phase!=="paired")zone.trace?.("claim");
      this.queue=this.queue.then(async()=>{
        if(gen!==this.generation)return;
        // One busy-radio failure should not drop a race; retry once before giving up.
        try { await send(); }
        catch(e) {
          await new Promise(r=>setTimeout(r,150));
          if(gen!==this.generation || !this.device?.gatt?.connected)return;
          await send();
        }
      }).catch(error=>{
        if(gen!==this.generation)return;
        if(this.hosted)zone.trace?.("write",error);
        // A failed LCD refresh must not tear down a live motion stream.
        if(data[0]>=16 && data[0]<=18 && this.phase==="paired" && this.device?.gatt?.connected) {
          this.screenKey="";
          this.onDiagnostic?.("LCD write failed");
          return false;
        }
        this.onDiagnostic?.("control write failed");
        this.dropped("写入手柄失败，请重新连接");
      });
      return this.queue;
    }
    ping() { return this.write([1,1,this.wireSlot]); }
    // After a pause the silence was ours, not the pad's.
    rejoin() { this.lastAck=performance.now(); return this.ping(); }
    packet(v) {
      if(v.byteLength===4 && v.getUint8(0)===1 && v.getUint8(1)===1 && v.getUint8(2)===this.wireSlot) {
        clearTimeout(this.deadline); this.lastAck=performance.now();
        const flags=v.getUint8(3), first=this.phase!=="paired";
        if(first || this.flags!==flags) {
          this.flags=flags;
          this.changed("paired",flags&4?"采集中，请长按确认退出":!(flags&1)?"已配对 · 按键模式":flags&2?"已配对 · 体感就绪":"已配对 · 请平放手柄");
        }
      } else if(this.ready && v.byteLength===4 && v.getUint8(0)===2) {
        const speed=v.getUint16(1,true);
        this.onStroke(this.slot,powerFromSpeed(speed),Math.max(-1,Math.min(1,(v.getUint8(3)-127)/127)),speed,false);
      } else if(this.ready && v.byteLength===2 && v.getUint8(0)===3 && v.getUint8(1)<3) {
        const key=v.getUint8(1); this.onStroke(this.slot,key===2?.70:.55,[-.95,.95,0][key],0,true,key);
      }
    }
    // The arcade's menu drew over this pad's screen. Put the game's own back.
    redraw() {
      const lines=this.lines, layout=this.layoutKey && JSON.parse(this.layoutKey);
      this.screenKey=this.layoutKey=this.valuesKey="";
      if(lines)this.display(lines);
      if(layout)this.widgets(...layout);
    }
    display(lines) {
      if(this.phase!=="paired")return;
      this.lines=lines;
      if(window.MotionI18n?.lcd)lines=window.MotionI18n.lcd(lines);
      const key=JSON.stringify(lines);
      if(this.screenKey===key)return;
      this.screenKey=key; this.pending=lines;
      if(this.drawing)return;
      this.drawing=true;
      const gen=this.generation;
      const drain=async()=>{
        while(this.pending && gen===this.generation) {
          const lines=this.pending; this.pending=null;
          const revision=(++this.revision)&255;
          for(let i=0;i<3 && gen===this.generation;i++) {
            if(await this.write([16+i,revision,...fieldBytes(lines[i])])===false)break;
          }
        }
        if(gen===this.generation)this.drawing=false;
      };
      drain();
    }
    // Release the GATT link and per-connection state. forget=false keeps the device label during retries.
    teardown(forget=true) {
      ++this.generation; (globalThis.MotionRuntime || globalThis).clearInterval(this.timer); clearTimeout(this.deadline);
      if(this.input)this.input.removeEventListener("characteristicvaluechanged",this.received);
      if(this.device) {
        this.device.removeEventListener("gattserverdisconnected",this.lost);
        // The native bridge releases its own slot when detaching the WebView.
        if(window.MotionRuntime?.phase==="exited")this.input?.stopNotifications?.().catch(()=>{});
        else access.release(this,this.returning);
      }
      this.hosted=false;
      this.input=this.out=this.device=this.pending=this.lines=null; this.screenKey=""; this.drawing=false;
      this.layoutKey=this.valuesKey=""; this.valuesBusy=false; this.valuesNext=null;
      this.flags=0; this.step="";
      if(forget)this.name="";
      this.resetLink?.();
    }
    // Widget screen (flag bit 6). The page describes widgets; the pad draws them.
    // widgets: [{type, src, range, label}] with type from PadLink.W, src 0-7 for
    // values() slots or PadLink.SRC_* for the pad's own sensors. Labels: ASCII.
    get canWidgets() { return this.phase==="paired" && !!(this.flags&64); }
    widgets(list, rotation=0) {
      if(!this.canWidgets) return false;
      list=list.slice(0,6);
      const key=JSON.stringify([list,rotation]);
      if(this.layoutKey===key) return true;
      this.layoutKey=key;
      const rev=this.layoutRev=((this.layoutRev||0)+1)&255;
      list.forEach((w,i)=>{
        const text=window.MotionI18n?.lcdLabel?window.MotionI18n.lcdLabel(w.label||""):(w.label||"");
        const label=fieldBytes(text,14);
        if(label.length<encoder.encode(text).length)console.warn("Pad widget label truncated to 14 bytes:",text);
        this.write([0x20,rev,i,w.type,w.src||0,Math.max(0,Math.min(255,Math.round(w.range||0))),...label]);
      });
      this.write([0x21,rev,list.length,rotation&3]);
      return true;
    }
    // Live values for src 0-7. Only the latest set is sent; a busy link drops stale ones.
    values(list) {
      if(!this.canWidgets) return;
      const v=list.slice(0,8).map(n=>Math.max(-32768,Math.min(32767,Math.round(Number(n)||0))));
      const key=v.join();
      if(this.valuesKey===key) return;
      this.valuesKey=key; this.valuesNext=v;
      if(this.valuesBusy) return;
      this.valuesBusy=true;
      const gen=this.generation;
      const pump=()=>{
        if(gen!==this.generation) return;
        const next=this.valuesNext; this.valuesNext=null;
        if(!next) { this.valuesBusy=false; return; }
        const bytes=[0x22]; for(const n of next) bytes.push(n&255,(n>>8)&255);
        this.write(bytes).then(pump);
      };
      pump();
    }
    close(message="待配对") {
      this.stopRetry(); this.teardown(true);
      this.changed("idle",message);
    }
  }
  window.MotionRuntime?.manage({
    wake(){for(const link of links)if(link.out){link.rejoin();link.redraw();}},
    resume(){
      for(const link of links)if(link.out){
        link.rejoin();
      }
    },
    exit(){
      for(const link of links){link.stopRetry();link.teardown();link.phase="idle";}
    }
  });
  PadLink.W=Object.freeze({TEXT:1,NUMBER:2,BAR:3,METER:4,KEYS:5,GUARD:6});
  PadLink.SRC_ROLL=0x10; PadLink.SRC_PITCH=0x11;
  // The zone calls these when it switches games (pagehide also leaves) or reconnects.
  PadLink.zone=!!zone;
  PadLink.leaveZone=(slot)=>{
    for(const link of links)if((slot==null || link.slot===slot) && (link.device || link.retryDevice || link.phase==="connecting")){
      link.returning=true;
      try {link.close("已返回专区");} finally {link.returning=false;}
    }
  };
  PadLink.joinZone=(slot=0)=>links.some(link=>link.slot===slot && link.joinZone());
  if(zone)window.addEventListener("pagehide",()=>PadLink.leaveZone());
  window.PassportPad=PadLink;
})();
