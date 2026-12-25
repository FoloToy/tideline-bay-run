(() => {
  "use strict";
  const gameClock = window.MotionRuntime || window;
  const $ = id => document.getElementById(id);
  const sheet = $("sheet"), content = $("sheet-content");
  const keys = new Set();
  const rawText = new WeakMap();
  function updateText(id, value) {
    const node = $(id), text = String(value);
    if (!node) return;
    if (rawText.get(node) !== text) {
      rawText.set(node, text);
      node.textContent = text;
    }
  }
  let level = "shore", match, arena, active = false, paused = false, sound = true;
  let raf=0,lobbyRaf=0,lobbyLast=0,previous=0,lastPaint=0,accumulator=0,toast="",toastUntil=0;
  let audio,duel=false;
  const feedback=[];
  const relay=window.TidelineRelay;
  const host=relay?.role==="host", remote=relay?.role==="court";
  const slots=[0,1,2,3];
  let count=1,setup=null,menuIndex=0;
  const stats=slots.map(()=>({swings:0,buttons:0,speed:0}));
  const drill=new SwingDrill(),shots=[];let drillFrame=0,practiceAfterPair=-1;
  class RemotePad {
    constructor(slot) { this.slot=slot; this.reset(); }
    reset() { this.phase="idle"; this.message="等待 Mac 配对"; this.ready=false; this.name=""; this.screenKey=""; }
    display(lines) {
      const key=JSON.stringify(lines);
      if(this.phase==="paired" && this.screenKey!==key) {
        this.screenKey=key;relay.send({type:"screen",side:this.slot,lines});
      }
    }
  }
  // Court mode samples the swing on the pad (~100 Hz). Mode 3 replaces
  // those events with ~25 Hz samples. Keep it opt-in for very light swings.
  class CourtPad extends PassportPad {
    resetLink(){
      this.lightSwing=this.rawReady=this.keysOnly=false;
      this.menuKey=null;
      this.rawSince=this.goodAt=this.rest=this.lastStroke=null;
      this.previousKeys=this.burst=this.quietSince=null;
    }
    switchStroke(){
      const light=!this.lightSwing;
      this.resetLink();
      this.lightSwing=light;
      this.screenKey="";
      this.ping();
    }
    // Court mode reports a key when it is let go, never while it is held. Between
    // rallies nobody swings, so the pad streams instead: a long middle press then
    // reaches the arcade's menu exactly as in the other games.
    useKeys(on){
      on=!!on && this.phase==="paired" && (this.flags&133)===129;
      if(on===this.keysOnly)return;
      this.keysOnly=on;
      this.menuKey=null;
      this.screenKey="";
      this.ping();
    }
    menuFrame(v){
      const now=this.lastAck=performance.now(),held=v.getUint8(13)&7;
      // A pad at rest here teaches its gyro zero in passing, ready for light swings.
      if(v.getUint8(14))MotionPadAccess.angularRate(this,v);
      if(!held){
        const press=this.menuKey;
        this.menuKey={mask:0,at:now};
        // A press that began before this mode, or a long one, belongs to somebody else.
        // Menus need the keys only, not a swing detector that has settled.
        if(press?.mask && now-press.at<480 && !(this.flags&4)){
          const key=press.mask&1?0:press.mask&2?1:2;
          this.onStroke(this.slot,key===2?.70:.55,[-.95,.95,0][key],0,true,key);
        }
      }else if(this.menuKey && !this.menuKey.mask)this.menuKey={mask:held,at:now};
    }
    get ready(){
      return super.ready || (this.phase==="paired" && !!this.rawReady && !(this.flags&4));
    }
    ping(){
      if(this.rawSince!=null && performance.now()-(this.goodAt??this.rawSince)>1700){
        this.resetLink();
        this.screenKey="";
        if(setup?.kind==="test" && setup.id===this.slot)showTest(this.slot);
      }
      if(!this.lightSwing && this.keysOnly)return this.write([1,1,this.wireSlot,3]);
      if(!this.lightSwing || (this.flags&129)!==129 || (this.flags&4))return super.ping();
      this.rawSince??=performance.now();
      return this.write([1,1,this.wireSlot,3]);
    }
    packet(v){
      if(this.keysOnly && !this.lightSwing && v.byteLength===15 && v.getUint8(0)===6){this.menuFrame(v);return;}
      if(v.byteLength!==15 || v.getUint8(0)!==6){
        if(!this.lightSwing || v.getUint8(0)===1)super.packet(v);
        return;
      }
      if(this.phase!=="paired" || !this.lightSwing || this.flags&4)return;
      const now=this.lastAck=performance.now(),keys=v.getUint8(13)&7;
      const edge=this.previousKeys===0 && keys;
      this.previousKeys=keys;
      if(edge && this.ready && (keys===1 || keys===2 || keys===4)){
        const key=keys===1?0:keys===2?1:2;
        this.onStroke(this.slot,key===2 ? .70 : .55,[-.95,.95,0][key],0,true,key);
        this.lastStroke=now;
      }
      if(!v.getUint8(14))return;
      const rate=MotionPadAccess.angularRate(this,v);
      const load=Math.hypot(...[1,3,5].map(i=>v.getInt16(i,true)));
      if(this.goodAt==null || now-this.goodAt>260){
        this.burst=this.rest=this.quietSince=null;
      }
      this.goodAt=now;
      const [x,y,z]=rate.map((v,i)=>v-(this.rest?.[i]||0));
      const speed=Math.hypot(x,y,z);
      if(speed<38 && Math.abs(load-1000)<160){
        this.quietSince??=now;
        this.rest=rate.map((v,i)=>this.rest ? this.rest[i]+.12*(v-this.rest[i]) : v);
        if(!this.rawReady && now-this.quietSince>=320){
          const waiting=!this.ready;
          this.rawReady=true;
          if(waiting)this.changed("paired","已配对 · 体感就绪");
        }
      }else this.quietSince=null;
      if(speed<50)this.burst=null;
      if(!this.ready || document.hidden || MotionLessons.open || keys || speed<85 ||
         (this.lastStroke!=null && now-this.lastStroke<290))return;
      if(!this.burst)this.burst={at:now,spent:false};
      const burst=this.burst;
      if(burst.spent || (speed<230 && now-burst.at<32 && Math.abs(load-1000)<180))return;
      burst.spent=true;
      this.lastStroke=now;
      const power=Math.min(1,.20+(speed-95)/690);
      const aim=Math.max(-1,Math.min(1,(z+.35*y)/Math.max(80,speed*.63)));
      this.onStroke(this.slot,power,aim,Math.round(speed),false);
    }
  }
  const pads=slots.map(i=>remote ? new RemotePad(i) : new CourtPad(i,onPadState,onPadStroke,
    id=>pads.some((pad,side)=>side!==i && pad.device?.id===id)));
  let soloTrial=false;
  const padsReady=()=>pads.slice(0,count).every(p=>p.ready);
  const canPlay=()=>padsReady() || (!duel && soloTrial);
  function playerName(side){
    if(count>2)return side===0?"P1 / P3":count===4?"P2 / P4":"P2 / 电脑";
    return duel?"P"+(side+1):side?"电脑":"你";
  }
  function modeName(){return ["人机对战","双人对战","三人双打","四人双打"][count-1];}
  function slotName(id){return id<count?"P"+(id+1):"电脑";}
  const labels = {shore:"入门",tide:"进阶",swell:"挑战"};
  function ring(kind) {
    if (!sound || !audio || audio.state !== "running") return;
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
    if(kind==="swing"){
      osc.type="sine";osc.frequency.setValueAtTime(355,t);osc.frequency.exponentialRampToValueAtTime(170,t+.052);
      gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.024,t+.005);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.06);osc.connect(gain);gain.connect(audio.destination);
      osc.start(t);osc.stop(t+.07);return;
    }
    const f = kind === "point" ? 520 : kind === "扣杀" ? 840 : 650;
    osc.type = kind === "point" ? "sine" : "triangle";
    osc.frequency.setValueAtTime(f,t); osc.frequency.exponentialRampToValueAtTime(kind === "point" ? 780 : 190,t+.10);
    gain.gain.setValueAtTime(.0001,t); gain.gain.exponentialRampToValueAtTime(.09,t+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.15); osc.connect(gain); gain.connect(audio.destination);
    osc.start(t); osc.stop(t+.16);
  }
  function enableAudio() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!audio && Context) audio = new Context({latencyHint:"interactive"});
      if (audio && sound && audio.state !== "running") audio.resume().catch(() => {});
    } catch {}
  }
  function modal(html) {
    content.innerHTML = html;
    if (!sheet.open) sheet.showModal();
  }
  function say(text, seconds = .68) { toast = text; toastUntil = (match?.clock || 0) + seconds; }
  function stroke(power, aim, side=0) {
    if(!active||paused||match.phase==="over")return;
    // A BLE event may land between renders. First bring the court to receipt
    // time, then acknowledge locally without waiting for the next animation frame.
    advance(performance.now());
    match.swing(power,aim,side);
    handleEvents();
    if(duel)drawFeedback(side);else updateText("signal-label",match.clock<toastUntil?toast:"");
  }
  function receiveCue(side){
    if(match.phase==="net")return "羽球触网";
    if(match.phase==="serve")return match.serverId===side?"轻挥发球":match.server===side%2?"队友发球":"等待对手发球";
    return match.flight.side===side%2?"对手接球":match.cue(side)?"现在挥拍":match.receiver===side?"准备接球":"队友接球";
  }
  function screenFor(id){
    const p=pads[id],team=id%2,action=menuButtons()[menuIndex]?.dataset.lcd;
    const show=(state,extra={})=>CourtLCD({id,state,action,...extra});
    if(!active||!match){
      if(setup?.kind==="test"&&setup.id===id)return show("test",{hits:stats[id].swings});
      if(setup?.kind==="drill"&&setup.id===id)return show("drill",{step:drill.lcd(),done:drill.done});
      if(setup?.kind==="pair")return show("pair",{next:setup.id});
      return setup?show("ready"):show("idle",{ready:p.ready});
    }
    if(id>=count)return show("reserve");
    const score=match.score[team]+" : "+match.score[1-team];
    if(match.phase==="over")return show("over",{score,won:match.score[team]>=7});
    if(paused)return show("pause",{score});
    if(match.phase==="point")return show("point",{score,won:match.server===team,reason:match.reason.includes("触网")?"net":match.reason.includes("出界")?"out":"in"});
    if(match.phase==="net")return show("net",{score});
    if(match.phase==="serve")return show("serve",{score,me:match.serverId===id,teammate:match.server===team});
    return show("flight",{score,outgoing:match.flight.side===team,me:match.receiver===id,canHit:match.cue(id)});
  }
  function syncScreens() {
    if (host)return;
    const rally=active && !sheet.open, swings=rally || ["test","drill"].includes(setup?.kind);
    pads.forEach((pad,side)=>{
      if(pad.phase!=="paired")return;
      pad.useKeys?.(!swings);
      pad.display(screenFor(side));
    });
  }
  // The middle key means the menu in every game of the arcade. Where people swing, a pad
  // reports a key only as it comes up, so the end of a long press pauses. A key squeezed
  // by the swing itself does not count. The arcade's own menu answers P1 first.
  const swungAt=[];
  function middlePress(side){if(!(performance.now()-swungAt[side]<350))pause();}
  // Whose pad is it? The arcade points and presses in every menu, the racket is ours.
  // Its main menu offers our own pause sheet too, under "options".
  if(window.MotionRuntime)window.MotionRuntime.options=()=>pause();
  if(window.MotionRuntime)window.MotionRuntime.padState=()=>({
    state:!sheet.open && active || ["test","drill"].includes(setup?.kind) && sheet.open ? "play" : "menu",
    first:"#sheet .primary:enabled,#sheet .dialog-actions button:enabled,#play"
  });
  function postState(pad) {
    relay.send({type:"state",side:pad.slot,phase:pad.phase,name:pad.name,message:pad.message,ready:pad.ready});
  }
  function refreshInputs() {
    const needed=count;
    for(const i of [1,2,3])$("slot"+i).hidden=!host&&i>=needed;
    for(const [side,pad] of pads.entries()) {
      const badge=$("slot"+side),button=$("link"+side), data=stats[side];
      badge.classList.toggle("ready",pad.ready);
      updateText("paddle-"+side,pad.message);
      updateText("detail"+side,pad.name ? pad.name+" · 挥拍 "+data.swings+" 次"+(data.speed?" · "+data.speed+" °/s":"")+(data.buttons?" · 按键 "+data.buttons+" 次":"") : "第 "+(side+1)+" 只手柄");
      button.disabled=remote;
      button.textContent=remote?"在 Mac 配对":pad.phase==="paired"?"断开":pad.phase==="connecting"?"取消":"配对 P"+(side+1);
    }
    for(const [side,pad] of pads.entries()){
      const row=$("court-read"+side);
      if(row){const d=stats[side];row.textContent=pad.phase==="paired"?
        pad.message+" · 挥拍 "+d.swings+" 次 · 最近 "+d.speed+" °/s · 按键 "+d.buttons+" 次":pad.message;}
    }
    $("play").disabled=host;
    const connected=pads.slice(0,needed).filter(p=>p.ready).length;
    updateText("input-status",padsReady()? (needed+" 只手柄已就绪") : "已就绪 "+connected+" / "+needed);
    const linking=pads.slice(0,needed).some(p=>p.phase==="connecting"),jump=$("setup-jump");
    jump.dataset.phase=padsReady()?"paired":linking?"connecting":"idle";
    const jumpText=jump.querySelector("span"),jumpLabel=padsReady()?"手柄已连接":linking?"正在连接":"连接手柄";
    if(jumpText.textContent!==jumpLabel)jumpText.textContent=jumpLabel;
    if($("resume"))$("resume").disabled=!canPlay();
    if($("relink")) {
      const missing=pads.slice(0,needed).find(p=>!p.ready);
      $("relink").hidden=!missing || remote || (!duel && soloTrial);
      if(missing) $("relink").textContent=missing.phase==="connecting"?"正在配对…":"连接 P"+(missing.slot+1);
      if($("relink").classList.contains("pad-choice")){menuIndex=Math.min(menuIndex,menuButtons().length-1);markMenu();}
    }
  }
  function onPadState(pad) {
    if(pad.ready && !duel && soloTrial) soloTrial=false;
    if(!active && !host && !remote && pad.ready && PassportPad.zone){
      let n=0;
      while(n<pads.length && pads[n].ready && MotionPadAccess.device(n))n++;
      if(n>count)setCount(n);
    }
    if(pad.phase!=="paired")stats[pad.slot]={swings:0,buttons:0,speed:0};
    if(host) {
      postState(pad);
      if(pad.phase!=="paired")pad.bridgeActive=false;
      if(pad.phase==="paired" && !pad.bridgeActive){pad.bridgeActive=true;pad.display(CourtLCD({id:pad.slot,state:"bridge"}));}
    }
    if(active && !canPlay() && !paused && match.phase!=="over")pause("手柄未就绪");
    // The pad is back while its sheet is still up: only the match is waiting now.
    const waiting=active && paused && canPlay() && sheet.querySelector("h2[data-pad]");
    if(waiting){waiting.removeAttribute("data-pad");waiting.textContent="比赛暂停";}
    refreshInputs();syncScreens();
    if(!active && !host && setup?.kind==="pair" && setup.id===pad.slot) {
      if(pad.ready && practiceAfterPair===pad.slot)showDrill(pad.slot);
      else if(pad.ready)showReady(pad.slot);
      else showPair(pad.slot);
    }else if(!active && setup && setup.id===pad.slot && ["ready","test","drill"].includes(setup.kind)&&!pad.ready){showPair(pad.slot);
    }
  }
  function onPadStroke(side,power,aim,speed,button,key) {
    const data=stats[side];
    if(button)data.buttons++;else {data.swings++;data.speed=speed;swungAt[side]=performance.now();}
    if(host)relay.send({type:"stroke",side,power,aim,speed,button,key});
    else if(pads[side].ready || (button && sheet.open)){
      if(active&&sheet.open&&(paused||match.phase==="over")){if(button)menuKey(key,side);}
      else if(!active){
        const free=key===1 && setup?.kind==="drill" && pads[side].flags&1;
        if(button && !free && (!setup||setup.kind!=="test"||key===2))menuKey(key,side);
        if(!button && setup?.kind==="drill" && setup.id===side)drillSwing(power,aim,speed);
        if(setup?.kind==="test" && setup.id===side){
          const log=$("test-live");if(log)log.textContent="P"+(side+1)+" · 挥拍 "+data.swings+" 次 · "+data.speed+" °/s · 按键 "+data.buttons+" 次";
        }
        syncScreens();
      }else if(key===1 && pads[side].flags&1)middlePress(side);
      else stroke(power,aim,side);
    }
    if(!active||paused)refreshInputs();
  }
  function selectPad(side) {
    const pad=pads[side];
    if(remote)return;
    if(pad.phase==="paired" || pad.phase==="connecting")pad.close();
    else {if(!host)showPair(side);pad.pair();}
  }
  const modeValues=["solo","duel","trio","four"];
  function setCount(n){
    count=Math.min(n,pads.length);duel=count>1;
    document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===modeValues[count-1])));
    $("difficulty").hidden=duel;updateText("mode-name",modeName());
    updateText("team-list",["P1 对阵电脑","P1 对阵 P2","P1、P3 对阵 P2、电脑","P1、P3 对阵 P2、P4"][count-1]);
    updateText("screen-layout",["单屏","左右分屏","三人分屏，右下留空","四人四分屏"][count-1]+" · "+count+" 只手柄");
    updateText("formation-b",count===1?"AI":"P2");updateText("formation-d",count===3?"AI":"P4");
    $("formation-c").hidden=$("formation-d").hidden=count<3;
    $("formation-a").parentNode.classList.toggle("doubles",count>2);
    refreshInputs();syncScreens();
  }
  function menuButtons(){if(!sheet.open)return [];return Array.from(content.querySelectorAll(".pad-choice:not(:disabled)")).filter(b=>!b.hidden);}
  function markMenu(){menuButtons().forEach((b,i)=>b.setAttribute("aria-current",String(i===menuIndex)));syncScreens();}
  function menuKey(key,side){
    if(MotionLessons.open)return;
    if(key===undefined)return;
    if(!sheet.open){
      // The lobby belongs to P1. Picking up a second racket must not
      // send both players back to solo. Each pad can still open its setup.
      if(key===2)showReady(side);
      else if(side===0)setCount((count-1+(key===0?3:1))%4+1);
      return;
    }
    const buttons=menuButtons();if(!buttons.length)return;
    if(key===2){buttons[menuIndex]?.click();return;}
    menuIndex=(menuIndex+(key===0?-1:1)+buttons.length)%buttons.length;markMenu();buttons[menuIndex].focus();
  }
  function menu(kind,id,title,description,actions){
    if (kind!==setup?.kind || id!==setup.id) window.CalibrationVoice?.stop();
    setup={kind,id};modal("<h2></h2><p></p><div class='dialog-actions'></div><p class='menu-hint' data-pad-skip>上键、中键选择，下键确认。</p>");
    content.querySelector("h2").textContent=title;content.querySelector("p").textContent=description;
    const bar=content.querySelector(".dialog-actions");
    for(const [label,lcd,action] of actions){
      const b=document.createElement("button");b.className="pad-choice";b.textContent=label;b.dataset.lcd=lcd;b.onclick=action;
      b.onfocus=()=>{const i=menuButtons().indexOf(b);if(i!==menuIndex){menuIndex=i;markMenu();}};bar.append(b);
    }
    menuIndex=0;markMenu();
  }
  function showPair(id){
    const p=pads[id];
    if(p.ready){showReady(id);return;}
    const waiting=["paired","connecting","reconnecting"].includes(p.phase);
    const desc=remote?"请在 Mac 蓝牙页选择对应的手柄。":waiting || (p.message && p.message!=="待配对" && p.message!=="已返回专区")?p.message:"给 P"+(id+1)+" 分配一只独立的 AI Passport。手柄首页进入「体感手柄」，再在蓝牙列表里选择手柄屏幕上的 Passport-XXXX。";
    const actions=[];
    if(!remote&&!waiting)actions.push(["连接 P"+(id+1)+" 手柄","connect",()=>p.pair()]);
    if(!duel&&!remote)actions.push(["触屏 / 键鼠试玩","play",()=>{soloTrial=true;start();}]);
    actions.push(["返回球场首页","home",()=>closeSheet()]);
    menu("pair",id,"连接 P"+(id+1)+" 手柄",desc,actions);
    window.CalibrationVoice?.stop();
    if(!remote){
      const guide=PadSetup.link("没有「体感手柄」？恢复默认固件",()=>({game:"潮汐羽球",
        onConnect:!p.ready&&!["paired","connecting","reconnecting"].includes(p.phase)?()=>p.pair():null}));
      guide.classList.add("fw-help");content.querySelector(".dialog-actions").after(guide);
    }
  }
  function nextPad(id){
    let target=pads.slice(0,count).findIndex(p=>!p.ready);
    if(target<0 && count<pads.length){target=count;setCount(count+1);}
    if(target>=0&&pads[target].ready)showReady(target);
    else if(target>=0){showPair(target);if(!remote)pads[target].pair();}
    else showReady(id);
  }
  function showReady(id){
    const missing=pads.slice(0,count).findIndex(p=>!p.ready);
    const actions=pads[id]?.ready?[["测试挥拍","test",()=>showTest(id)]]:[];
    if(missing<0)actions.unshift(["开始比赛","play",start]);
    if(missing>=0||count<pads.length)actions.push([(missing>=0?"跳过测试，连接下一只 P":"连接下一只手柄 P")+((missing>=0?missing:count)+1),"next",()=>nextPad(id)]);
    if(pads[id]?.ready)actions.push(["挥拍练习","drill",()=>showDrill(id)]);
    actions.push(["返回球场首页","home",closeSheet]);
    menu("ready",id,"P"+(id+1)+" 已准备",modeName()+" · "+pads.slice(0,count).filter(p=>p.ready).length+" / "+count+" 只就绪",actions);
  }
  function showTest(id){
    if(!pads[id].ready){showPair(id);return;}
    const pad=pads[id],actions=[["完成测试","finishTest",()=>showReady(id)]];
    const next=pads.findIndex((p,i)=>i>id && i<count && p.ready);
    const other=next>=0?next:pads.findIndex((p,i)=>i<id && p.ready);
    if(other>=0)actions.push(["测试 P"+(other+1)+" 的手柄","switchTest",()=>showTest(other)]);
    if(!remote && (pad.flags&129)===129){
      actions.push([pad.lightSwing?"切回手柄识别":"试用轻挥模式","switchStroke",()=>{
        pad.switchStroke();
        showTest(id);
      }]);
    }
    menu("test",id,"测试 P"+(id+1)+" 的手柄",pad.lightSwing?
      "轻挥模式 · 竖握手柄，停稳后轻挥，观察次数和速度。":
      "手柄识别 · 像握球拍一样竖握，向前挥拍，观察次数和速度。",actions);
    window.CalibrationVoice?.say("racket",sound,id);
    content.querySelector(".menu-hint").textContent="上键、中键切换选项，下键确认。";
    const log=document.createElement("p");log.className="test-reading";log.id="test-live";
    log.textContent="P"+(id+1)+" · 挥拍 "+stats[id].swings+" 次 · "+stats[id].speed+" °/s";content.querySelector(".dialog-actions").before(log);syncScreens();
  }
  /* Swing drill: four short steps with a top-down court that flies each detected
     swing to where the match would land it, at the match's own flight time. */
  function showDrill(id){
    if(!pads[id]?.ready){practiceAfterPair=Math.max(0,id);showPair(practiceAfterPair);return;}
    practiceAfterPair=-1;
    enableAudio();drill.reset();shots.length=0;
    menu("drill",id,"P"+(id+1)+" 挥拍练习","",[["跳过这一步","skipDrill",()=>{drill.skip();renderDrill();}],["完成练习","finishDrill",()=>showReady(id)]]);
    const panel=document.createElement("div");panel.className="drill";
    panel.innerHTML="<ol class='drill-steps'></ol><div class='drill-scenes'><div class='drill-demo'></div><canvas class='drill-court' width='416' height='176' aria-label='挥拍落点'></canvas></div><p class='test-reading' id='drill-live' aria-live='polite'>挥动手柄开始练习</p>";
    content.querySelector(".dialog-actions").before(panel);
    content.querySelector(".menu-hint").textContent="挥拍时像握球拍一样竖握。上键切换，下键确认。";
    for(const step of SwingDrill.STEPS){
      const li=document.createElement("li");li.dataset.step=step.id;
      li.innerHTML="<b></b><span></span><i aria-hidden='true'></i>";
      li.querySelector("b").textContent=step.title;li.querySelector("span").textContent=step.goal;
      panel.querySelector("ol").append(li);
    }
    renderDrill();
  }
  function renderDrill(){
    const panel=content.querySelector(".drill");if(!panel||setup?.kind!=="drill")return;
    const current=drill.current;
    window.CalibrationVoice?.say(current?.id || "ready",sound,setup.id);
    const demo=panel.querySelector(".drill-demo");
    demo.hidden=drill.done;
    if(current)MotionLessons.demo(demo,current.id,current.how);
    content.querySelector("p").textContent=drill.done?"练习完成！最快一拍约 "+drill.best+" km/h。可以开始比赛了。":current.how;
    panel.querySelectorAll(".drill-steps li").forEach((li,i)=>{
      const state=i<drill.step||drill.done?"done":i===drill.step?"now":"next";
      li.dataset.state=state;
      li.querySelector("i").textContent=state==="done"?"✓":state==="now"?drill.count+" / "+SwingDrill.NEED:"";
    });
    const skip=content.querySelector("[data-lcd=skipDrill]"),finish=content.querySelector("[data-lcd=finishDrill]");
    if(skip)skip.hidden=drill.done;
    if(finish)finish.textContent=drill.done?"返回准备":"完成练习";
    if(drill.done&&!content.querySelector("[data-lcd=play]")&&canPlay()){
      const b=document.createElement("button");b.className="pad-choice";b.textContent="开始比赛";b.dataset.lcd="play";b.onclick=start;
      b.onfocus=()=>{const i=menuButtons().indexOf(b);if(i!==menuIndex){menuIndex=i;markMenu();}};
      content.querySelector(".dialog-actions").prepend(b);menuIndex=0;
    }
    markMenu();drawDrill(performance.now());
  }
  function drillSwing(power,aim,speed){
    window.MotionGames?.recordPlay?.();
    const shot=drill.swing(power,aim,speed);
    shots.push({...shot,at:performance.now()});if(shots.length>6)shots.shift();
    ring(shot.ok?(shot.power>=SwingDrill.FAST?"扣杀":"hit"):"swing");
    const live=$("drill-live");
    if(live){live.textContent=shot.note+" · "+Math.round(shot.speed)+" °/s";live.dataset.ok=String(shot.ok);}
    renderDrill();
  }
  function drawDrill(now){
    const canvas=content.querySelector(".drill-court");
    gameClock.cancelAnimationFrame(drillFrame);drillFrame=0;
    if(!canvas||!canvas.isConnected)return;
    const g=canvas.getContext("2d"),W=canvas.width,H=canvas.height;
    const left=58,right=W-58,top=14,net=H-34,half=(right-left)/2,mid=left+half;
    const at=(x,depth)=>[mid+x*half*.9,net-(net-top)*Math.min(1,depth/6.7)];
    g.clearRect(0,0,W,H);
    g.fillStyle="#2f6b55";g.fillRect(left,top,right-left,net-top);
    g.strokeStyle="#f4f1e2";g.lineWidth=2;g.strokeRect(left,top,right-left,net-top);
    g.lineWidth=1;g.beginPath();g.moveTo(mid,top);g.lineTo(mid,net);
    const service=at(0,1.98)[1];g.moveTo(left,service);g.lineTo(right,service);g.stroke();
    g.fillStyle="#f4f1e2";g.fillRect(left-8,net-2,right-left+16,4);
    g.fillStyle="#4c6b60";g.font="600 12px system-ui,sans-serif";g.textAlign="center";
    g.fillText("网",left-22,net+4);g.fillText("左路",left+half*.45,H-8);g.fillText("右路",right-half*.45,H-8);
    const from=[mid,H-6];let busy=false;
    shots.forEach((shot,i)=>{
      const [x,y]=at(shot.x,shot.depth),t=Math.min(1,(now-shot.at)/(shot.time*700)),latest=i===shots.length-1;
      if(t<1)busy=true;
      const cx=from[0]+(x-from[0])*t,cy=from[1]+(y-from[1])*t-Math.sin(Math.PI*t)*(shot.power<SwingDrill.DROP?18:shot.power>=SwingDrill.FAST?8:34);
      g.globalAlpha=latest?1:.35;
      if(t>=1){g.fillStyle=shot.ok?"#ffb27e":"#d9e2d3";g.beginPath();g.arc(x,y,latest?7:5,0,Math.PI*2);g.fill();}
      if(latest){
        g.strokeStyle="#ffd9b8";g.lineWidth=2;g.setLineDash([4,5]);g.beginPath();g.moveTo(from[0],from[1]);
        for(let k=1;k<=12;k++){const u=t*k/12;g.lineTo(from[0]+(x-from[0])*u,from[1]+(y-from[1])*u-Math.sin(Math.PI*u)*(shot.power<SwingDrill.DROP?18:shot.power>=SwingDrill.FAST?8:34));}
        g.stroke();g.setLineDash([]);
        g.fillStyle="#fffdf3";g.beginPath();g.arc(cx,cy,5,0,Math.PI*2);g.fill();
        if(t>=1){g.fillStyle="#fffdf3";g.font="700 13px system-ui,sans-serif";g.textAlign=x>mid?"right":"left";
          g.fillText(shot.kind+" · "+shot.kmh+" km/h",x+(x>mid?-12:12),Math.max(top+14,y+4));}
      }
      g.globalAlpha=1;
    });
    if(busy)drillFrame=gameClock.requestAnimationFrame(drawDrill);
  }
  $("court-drill").onclick=()=>showDrill(Math.max(0,pads.findIndex(p=>p.ready)));
  slots.forEach(i=>$("link"+i).onclick=()=>selectPad(i));
  $("setup-jump").onclick=()=>showPair(Math.max(0,pads.slice(0,count).findIndex(p=>!p.ready)));
  $("court-test").onclick=()=>showTest(Math.max(0,pads.findIndex(p=>p.ready)));
  if(!remote){
    const guide=PadSetup.link("恢复默认固件",()=>({game:"潮汐羽球",onConnect:pads[0].ready||pads[0].phase!=="idle"?null:()=>selectPad(0)}));
    guide.classList.add("textbtn","play-link");$("court-test").after(guide);
  }
  function showInfo(id) { modal($(id).innerHTML); }
  if(host) {
    document.body.classList.add("bridge-host");
    updateText("pair-heading","为 iPad 配对手柄");
    $("platform-help").hidden=false;
    updateText("platform-help","在此依次连接 P1 至 P4，保持本页开启。在 iPad 球场上选择人数。");
  } else if(remote || !MotionPadAccess.available()) {
    $("platform-help").hidden=false;
    updateText("platform-help",remote?"在 Mac 蓝牙配对页连接手柄，此处会自动显示就绪状态。":"电脑请用 Chrome / Edge 打开离线文件。iPad Safari 请在同网 Mac 双击「iPad球场.command」。");
  }
  if(relay)relay.listen(e=>{
    if(host) {
      if(e.type==="open" || e.type==="resync")pads.forEach(postState);
      if(e.type==="screen")pads[e.side]?.display(e.lines);
      if(e.type==="offline")pads.forEach((p,i)=>p.display(CourtLCD({id:i,state:"bridge"})));
    } else {
      if(e.type==="offline" || e.type==="open") {pads.forEach(p=>p.reset());pads.forEach(onPadState);}
      const p=pads[e.side];
      if(e.type==="state" && p) {
        p.phase=e.phase;p.message=e.message;p.name=e.name;p.ready=e.ready;
        if(p.phase!=="paired")p.screenKey="";
        onPadState(p);
      }
      if(e.type==="stroke" && p?.ready)onPadStroke(e.side,e.power,e.aim,e.speed,e.button,e.key);
    }
  });
  refreshInputs();
  document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => {
    setCount(modeValues.indexOf(b.dataset.mode)+1);
  });
  document.querySelectorAll("[data-dialog]").forEach(b => b.onclick = () => showInfo(b.dataset.dialog));
  document.querySelectorAll("[data-level]").forEach(b => b.onclick = () => {
    level = b.dataset.level;
    document.querySelectorAll("[data-level]").forEach(o => o.setAttribute("aria-pressed",String(o===b)));
  });
  function closeSheet() { window.CalibrationVoice?.stop(); practiceAfterPair=-1;setup=null;if(sheet.open)sheet.close();syncScreens(); }
  $("close").onclick = () => {
    if (active && match.phase === "over") { lobby(); return; }
    closeSheet(); if (paused) resume();
  };
  sheet.addEventListener("cancel", e => {
    e.preventDefault();
    if (active && match.phase === "over") lobby();
    else if (paused) resume(); else closeSheet();
  });
  function ensureArena() {
    if (arena || host) return arena;
    try {
      arena = createArena($("world"));
      document.body.classList.add("court-live");
      arena.resize();
    } catch (e) {
      console.error(e);
      arena = null;
    }
    return arena;
  }
  function stopLobbyRender() {
    if (lobbyRaf) { gameClock.cancelAnimationFrame(lobbyRaf); lobbyRaf = 0; }
  }
  function startLobbyRender() {
    if (active || host || document.hidden || lobbyRaf) return;
    if (!ensureArena()) return;
    lobbyLast = performance.now();
    const tick = (now) => {
      lobbyRaf = 0;
      if (active || host || document.hidden) return;
      const dt = Math.max(0.001, Math.min(0.05, (now - lobbyLast) / 1000));
      lobbyLast = now;
      if (!sheet.open && !window.MotionLessons?.open) {
        arena.renderLobby?.({ count, level }, dt);
      }
      lobbyRaf = gameClock.requestAnimationFrame(tick);
    };
    lobbyRaf = gameClock.requestAnimationFrame(tick);
  }
  function lobby() {
    gameClock.cancelAnimationFrame(raf); raf=0; active = false; paused = false; soloTrial = false; keys.clear();
    if (sheet.open) closeSheet(); syncScreens(); $("court").hidden = true; $("lobby").hidden = false; $("play").focus();
    startLobbyRender();
  }
  function start() {
    if(host)return;
    if(!canPlay()){showPair(pads.slice(0,count).findIndex(p=>!p.ready));return;}
    if(padsReady())soloTrial=false;
    stopLobbyRender();
    $("court").classList.toggle("duel",duel); $("split-hud").hidden=!duel;
    const split=$("split-hud");split.classList.toggle("grid",count>2);split.replaceChildren();
    for(let i=0;i<(count===3?4:count);i++){
      const pane=document.createElement("div");if(i<count)pane.innerHTML="<b>P"+(i+1)+"</b><strong class='shot-feedback' id='side"+i+"-feedback'></strong><span id='side"+i+"-cue'></span><small id='side"+i+"-power'></small>";split.append(pane);
    }
    if (sheet.open) closeSheet();
    enableAudio(); keys.clear();
    match = new TidelineMatch(duel ? "shore" : level, Math.random, count);
    window.MotionGames?.recordPlay?.();
    updateText("near-label",playerName(0)); updateText("far-label",playerName(1)); active = true; paused = false; toast = ""; toastUntil = 0;feedback.length=0;
    $("lobby").hidden = true; $("court").hidden = false;
    if (!ensureArena()) {
      lobby();
      modal("<h2>无法启动 3D 球场</h2><p>请使用支持 WebGL 的浏览器，并在浏览器设置中启用图形加速，然后重新打开游戏。</p>");
      return;
    }
    arena.resize();
    accumulator=0; lastPaint=previous=performance.now(); gameClock.cancelAnimationFrame(raf); raf=gameClock.requestAnimationFrame(frame);
    $("pause").focus({preventScroll:true});
  }
  function matchMenu(mapping){
    for(const [id,action] of Object.entries(mapping)){
      const b=$(id);b.classList.add("pad-choice");b.dataset.lcd=action;
      b.onfocus=()=>{const i=menuButtons().indexOf(b);if(i>=0&&i!==menuIndex){menuIndex=i;markMenu();}};
    }
    const hint=document.createElement("p");hint.className="menu-hint";hint.dataset.padSkip="";hint.textContent="上键、中键选择，下键确认。";content.append(hint);
    menuIndex=0;markMenu();
  }
  function pause(title="比赛暂停") {
    if (!active || paused || match.phase === "over") return;
    paused=true;match.buffer=null;match.players.forEach(p=>p.buffer=null);keys.clear(); gameClock.cancelAnimationFrame(raf);
    modal('<h2'+(canPlay()?'':' data-pad')+'>'+title+'</h2><p>比分与来球位置已保留。</p><div class="dialog-actions"><button id="resume">继续比赛</button><button id="restart">重新开局</button><button id="back">返回专区</button></div>');
    const relink=document.createElement("button"); relink.id="relink";
    $("resume").after(relink);
    relink.onclick=()=>{const p=pads.slice(0,count).find(p=>!p.ready);if(p && p.phase!=="connecting")p.pair();};
    refreshInputs();syncScreens();
    $("resume").onclick=resume; $("restart").onclick=start; $("back").onclick=lobby;matchMenu({resume:"resume",relink:"connect",restart:"restart",back:"home"});
  }
  function resume() {
    if (!active) return;
    if(!canPlay()){if(!sheet.open){paused=false;pause("手柄未就绪");}return;}
    closeSheet(); paused=false; lastPaint=previous=performance.now(); accumulator=0; enableAudio();
    gameClock.cancelAnimationFrame(raf); raf=gameClock.requestAnimationFrame(frame);
  }
  function finish() {
    syncScreens();
    const won = match.score[0] === 7;
    modal('<h2>'+(playerName(won?0:1)+"赢下了本场")+'</h2><div class="result-score">'+match.score[0]+' <span>∶</span> '+match.score[1]+'</div><p>'+(duel?modeName():labels[level]+'对手')+' · 最长回合 '+match.best+' 拍 · 成功接球 '+match.hits+' 次</p><p>最后一分 · '+match.reason+'</p><div class="dialog-actions"><button id="again">再来一局</button><button id="exit">返回专区</button></div>');
    $("again").onclick=start; $("exit").onclick=lobby;matchMenu({again:"again",exit:"home"});
  }
  function hud() {
    document.body.classList.toggle("pad-on", pads.some(p => p.ready));
    updateText("you",match.score[0]); updateText("cpu",match.score[1]);
    updateText("rally",match.rally ? "本回合  "+match.rally+" 拍" : (duel?"双人对战":labels[level])+" · 先到 7 分");
    let cue="准备接球", tip="人物会自动移动到来球附近";
    if (match.phase==="serve") {
      cue=(count>2?slotName(match.serverId):playerName(match.server))+"发球";
      tip=duel ? (match.server?"远场":"近场")+"轻挥手柄发球" : match.server ? "留意对面的发球方向" : "挥手柄、点击/滑动球场或按空格挥拍";
    } else if (match.phase==="point" || match.phase==="over") {
      cue=playerName(match.server)+"得分"; tip=match.reason+" · 得分方发下一球";
    } else if(match.phase==="net"){cue="羽球触网";tip=slotName(match.flight.hitter)+"的回球落向本方场地";
    } else if (match.ready || match.cue(match.receiver)) { cue=(duel ? playerName(1-match.flight.side)+" · " : "")+"现在挥拍"; tip="瞄准对方空当"; }
    else if (duel) { cue=playerName(1-match.flight.side)+" 准备接球"; tip=match.flight.side ? "来球飞向近场" : "来球飞向远场"; }
    else if (match.flight?.side===0) { cue="对手接球中"; tip="准备下一拍"; }
    updateText("cue",cue); updateText("tip",tip);
    if(duel)for(const side of slots.slice(0,count)){
      drawFeedback(side);
      const scoring=match.phase==="point" || match.phase==="over";
      const cueId="side"+side+"-cue", prompt=$(cueId);
      const swingNow=match.phase==="flight" && match.cue(side);
      if(swingNow!==(prompt.dataset.swing==="now")){
        if(swingNow)prompt.dataset.swing="now";
        else delete prompt.dataset.swing;
      }
      updateText(cueId,scoring ? (match.server===side%2?"你得分":"对手得分") : receiveCue(side));
      updateText("side"+side+"-power",scoring ? match.reason : stats[side].speed ? "上拍 "+stats[side].speed+" °/s" : "");
    }
    syncScreens();
    updateText("signal-label",match.clock<toastUntil ? toast : match.ready && match.phase==="flight" ? "现在挥拍" : "");
  }
  function drawFeedback(id){
    const el=$("side"+id+"-feedback"),last=feedback[id];
    if(!el)return;
    const text=last&&last.until>match.clock?last.text:"";
    if(el.textContent!==text)el.textContent=text;
  }
  function handleEvents(){
    for(const e of match.events.splice(0)){
      const local=Number.isInteger(e.player)&&match.players[e.player]?.human;
      if(e.type==="stroke"){ring(e.detail);say(slotName(e.player)+" · "+e.detail);}
      if(e.type==="net")say(e.detail,.65);
      if(e.type==="buffer"){ring("swing");say(e.detail,.29);}
      if(e.type==="miss")say(e.detail,.48);
      if(local){
        feedback[e.player]={text:e.type==="stroke"?"击中 · "+e.detail:e.detail,until:match.clock+(e.type==="buffer"?.29:.47)};
        if(duel)drawFeedback(e.player);
      }
      if(e.type==="point"||e.type==="over"){ring("point");say(playerName(e.detail)+"得分",1.2);feedback.length=0;}
    }
  }
  function advance(now){
    if(now<=previous)return;
    accumulator+=Math.min(.10,(now-previous)/1000);previous=now;
    while(accumulator>=1/120){match.step(1/120);accumulator-=1/120;}
  }
  function frame(now){
    if(!active||paused)return;
    const dt=Math.max(0,Math.min(.10,(now-lastPaint)/1000));lastPaint=now;
    advance(now);handleEvents();
    arena.render(match,dt); hud();
    if (match.phase==="over") finish(); else raf=gameClock.requestAnimationFrame(frame);
  }
  $("play").onclick=start; $("pause").onclick=() => pause();
  $("sound").onclick=() => { sound=!sound; if(!sound)window.CalibrationVoice?.stop(); $("sound").textContent="音效 "+(sound?"开":"关"); $("sound").setAttribute("aria-pressed",sound); enableAudio(); };
  const blockCopy = el => {
    if (!el) return;
    el.oncontextmenu = el.onselectstart = el.ondragstart = e => { e.preventDefault(); return false; };
  };
  blockCopy($("court"));
  document.querySelectorAll("[data-shot]").forEach(b => {
    blockCopy(b);
    b.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
    b.onpointerdown = e => {
      e.preventDefault();
      e.stopPropagation();
      enableAudio();
      b.classList.add("pressed");
      stroke(b.dataset.shot==="hit"?.76:.62, b.dataset.shot==="left"?-1:b.dataset.shot==="right"?1:0);
    };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => b.classList.remove("pressed");
  });
  let courtDrag = null;
  let lastWheelSwing = 0;
  $("court").addEventListener("pointerdown", e => {
    if (!active || paused || sheet.open || duel) return;
    if (e.target?.closest?.("button, a, dialog")) return;
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    enableAudio();
    courtDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), button: e.button };
  });
  $("court").addEventListener("pointerup", e => {
    if (!courtDrag || e.pointerId !== courtDrag.id) return;
    const d = courtDrag;
    courtDrag = null;
    if (!active || paused || sheet.open || duel) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dist = Math.hypot(dx, dy);
    const dt = Math.max(16, performance.now() - d.t);
    const rect = $("court").getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const zoneDir = relX < 0.34 ? -1 : relX > 0.66 ? 1 : 0;
    if (d.button === 2 || e.shiftKey) { stroke(0.94, zoneDir); return; }
    if (dist >= 22) {
      const dir = dx < -22 ? -1 : dx > 22 ? 1 : 0;
      if (dy > 26 && Math.abs(dy) > Math.abs(dx) * 0.7) { stroke(0.28, dir); return; }
      const speedPower = Math.max(0.58, Math.min(0.95, 0.54 + (dist / dt) * 0.34));
      stroke(speedPower, dir);
      return;
    }
    stroke(0.68, zoneDir);
  });
  $("court").addEventListener("pointercancel", () => { courtDrag = null; });
  $("court").addEventListener("wheel", e => {
    if (!active || paused || sheet.open || duel) return;
    const mag = Math.hypot(e.deltaX, e.deltaY);
    if (mag < 16) return;
    e.preventDefault();
    const now = performance.now();
    if (now - lastWheelSwing < 260) return;
    lastWheelSwing = now;
    enableAudio();
    const dir = e.deltaX < -14 ? -1 : e.deltaX > 14 ? 1 : 0;
    const power = e.deltaY < -18 ? 0.30 : e.deltaY > 42 ? 0.92 : 0.70;
    stroke(power, dir);
  }, { passive: false });
  window.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.hidden ||
        e.target?.isContentEditable || e.target?.closest?.("input, textarea, select")) return;
    if (e.isComposing && (!e.code || e.code==="Unidentified")) return;
    if(!active&&!sheet.open&&e.target?.matches("[data-mode]")&&["ArrowLeft","ArrowRight"].includes(e.code)){
      e.preventDefault();setCount((count-1+(e.code==="ArrowLeft"?3:1))%4+1);
      document.querySelector('[data-mode][aria-pressed="true"]').focus();return;
    }

    if (!active || sheet.open) return;
    keys.add(e.code);
    if (e.code==="Escape" || e.code==="KeyP") { e.preventDefault(); pause(); return; }
    if (["Space","Enter","ArrowLeft","ArrowRight","ArrowDown","ArrowUp","KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","KeyJ","KeyK"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    const direction=Number(keys.has("ArrowRight")||keys.has("KeyD"))-Number(keys.has("ArrowLeft")||keys.has("KeyA"));
    if (e.code==="KeyQ") { stroke(e.shiftKey?.92:.66, -1); return; }
    if (e.code==="KeyE") { stroke(e.shiftKey?.92:.66, 1); return; }
    if (e.code==="KeyK" || e.code==="KeyJ") { stroke(.94, direction); return; }
    if (["Space","Enter","ArrowUp","KeyW"].includes(e.code)) {
      stroke(e.shiftKey?.94:(keys.has("ArrowDown")||keys.has("KeyS"))?.26:.64, direction);
    }
  });
  window.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",()=>keys.clear());
  window.addEventListener("resize",()=>{if(arena) arena.resize();});
  document.addEventListener("visibilitychange",()=> {
    if(document.hidden) { keys.clear(); stopLobbyRender(); if(active && !paused) pause(); }
    else if (!active) startLobbyRender();
  });

  window.MotionRuntime?.manage({
    pause(){keys.clear(); stopLobbyRender();},
    resume(){previous=lastPaint=performance.now();accumulator=0; if(!active) startLobbyRender();},
    exit(){active=false;paused=true;keys.clear();stopLobbyRender();gameClock.closeAudio(audio);arena?.dispose();arena=null;document.body.classList.remove("court-live");}
  });
  window.addEventListener("pagehide",()=>pads.forEach(p=>{if(p.device)p.close();}));
  if (!host) gameClock.requestAnimationFrame(() => startLobbyRender());
})();
