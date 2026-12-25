(function () {
  'use strict';
  const gameClock = window.MotionRuntime || window;
  const { FishingGame, MotionInput, clamp } = Tide;
  const { RigPad } = window.FishingPad;
  const $ = id => document.getElementById(id);
  const en = !!window.MotionI18n?.isEn, T = (zh, english) => en ? english : zh;
  const game = new FishingGame(), scene = new LakeScene($('lake')), mixer = new FishingAudio();
  const readKey='fishing-float-mode-v1';
  let savedRead;
  try{savedRead=localStorage.getItem(readKey);}catch{}
  let readUnlocked=['guided','manual'].includes(savedRead), offerManual=false;
  game.biteAssist=savedRead!=='manual';
  // The simulation always gets the same strike window. Only the visible
  // phase, controller text and sound depend on the angler's preference.
  function cuePhase(){
    return !game.biteAssist && game.phase==='bite'?'nibbling':game.phase;
  }
  const lureHints={
    metal_jig:T('铁板 · 短抽、收余线、停一下','Jig · Twitch, reel slack, pause'),
    sinking_minnow:T('沉水米诺 · 匀收，穿插短抽','Minnow · Reel steadily, twitch'),
    sinking_pencil:T('沉水铅笔 · 轻抽、停顿、慢收','Sinking pencil · Twitch, pause, reel slowly'),
    surface_pencil:T('水面铅笔 · 连续小抽，收余线','Surface pencil · Twitch and take up slack'),
    popper:T('波爬 · 短拉打水花，稍停','Popper · Pop, then pause')
  };
  const motion = { rod: new MotionInput(), reel: new MotionInput({eitherDirection:true}) };
  const keys = new Set(), REEL_GESTURE = 'cone';
  let mode = 'keyboard', wheel = 0, lastTime = performance.now(), lastPhase = '', sound = true, uiTime = 0;
  let lastButton = 0, lastTap = 0, lastOkButton = true, visualTurns=0, reelOrigin=null, lastStrikeSerial=0;
  let menuAt = 0, padLed = false, centredAt = -Infinity;
  let castHold=null,lastPointerCast=-Infinity,lcdTime=0;
  const swing = new Tide.CastSwing(), practiceSwing = new Tide.CastSwing();
  let practice = null, preferSingle = false;
  let renderReelPose=null, previewStart=0, previewStop=-Infinity, previewBase=0;
  let demoSince=0, drawRodPose=null, drawRodSide=null;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchScreen=window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  function demoTurns(now) { return reducedMotion?0:(now-demoSince)/1200; }
  function drawReelPreview(now) {
    if (!$('setup').open || $('rod-demo').dataset.clip!=='wind' || !renderReelPose) return;
    // Show the grip while waiting. As soon as the wrist turns, the player
    // drives the exact same model. Never autoplay while the count is live.
    const demo=previewStop===-Infinity;
    const position=demo ? demoTurns(now) : visualTurns-previewBase;
    renderReelPose((position%1+1)%1);
  }
  function stopPractice() {
    practice = null;
    practiceSwing.reset();
    const demo=$('rod-demo');
    demo.replaceChildren(); delete demo.dataset.clip;
    $('rod-class').hidden = true;
  }
  $('fish-drill').onclick=()=>{
    const restart=!practice || practice.stage==='done';
    stopPractice();
    if(restart && canPlay())practice={stage:'cast',since:performance.now(),held:0};
    renderSetup(performance.now());
  };
  function practise(slot,frame,now,gap){
    const p=practice, rod=motion.rod, reel=motion.reel;
    if (!p || p.stage==='done')return;
    if (gap>=350 || !canPlay() || document.hidden || MotionLessons.open || !$('setup').open) {
      practiceSwing.reset(); p.held=0; return;
    }
    function next(stage){p.stage=stage;p.since=now;p.held=0;renderSetup(now);}
    if(p.stage==='reel' && slot===(needsReel()?1:0)){
      const valid=needsReel()?reel.rate>.12:rod.rawLift>.18;
      p.held=valid?p.held+Math.min(gap,100):0;
      if(p.held>=600)next('done');
      return;
    }
    if(slot!==0)return;
    if(p.stage==='cast' && practiceSwing.push(rod.rawLift,now,frame))next('wait');
    else if(p.stage==='wait'){
      p.held=rod.rawLift<.25 ? p.held+Math.min(gap,100) : 0;
      if(p.held>=700){p.serial=rod.strikeSerial;next('strike');}
    } else if(p.stage==='strike' && rod.strikeSerial!==p.serial && rod.rawLift>.24)next('reel');
  }
  // The picture holds the pad the way the lesson does and follows the player's own hand,
  // so lifting it once is all the proof anyone needs that the rod is alive.
  function gripDemo(host,label) {
    if (host.dataset.clip==='grip') return;
    host.dataset.clip='grip';
    drawRodPose=MotionLessons.mount(host,'rod',label);
    const mark=document.createElement('i');
    mark.className='rod-key';
    mark.setAttribute('aria-hidden','true');
    mark.textContent=T('上键','TOP');
    const side=document.createElement('div');
    side.className='rod-side';
    side.dataset.label=T('侧面看','SIDE VIEW');
    drawRodSide=MotionLessons.mount(side,'rod-side',side.dataset.label);
    host.firstChild.append(mark,side);
    drawGrip(performance.now());
  }
  function drawGrip(now) {
    const host=$('rod-demo');
    if (!$('setup').open || host.dataset.clip!=='grip' || !drawRodPose) return;
    const pose=motion.rod.fresh(now) ? motion.rod.displayLift : 0;
    drawRodPose(pose);
    drawRodSide(pose);
    host.classList.toggle('raising',pose>.12);
  }
  function showClass(now,ready) {
    const box=$('rod-class'), button=$('fish-drill'), rod=motion.rod, reel=motion.reel;
    const visible=motionMode() && linked('rod') && $('tuning').hidden;
    const p=practice;
    button.hidden=!visible || !canPlay(now);
    button.textContent=p ? p.stage==='done'?T('再练一次','Practise again'):T('结束跟练','End practice'):T('跟练抛竿','Practise casting');
    box.hidden=!visible || !ready;
    if(box.hidden)return;
    const display=(stage,key,step,action,hint,value)=>{
      box.dataset.stage=stage;
      for(const [id,text] of [['class-step',step],['class-action',action],['class-hint',hint]]){
        if($(id).textContent!==text)$(id).textContent=text;
      }
      $('class-progress').hidden=stage==='grip';
      $('class-progress').value=clamp(value,0,1);
      const demo=$('rod-demo');
      if(stage==='grip')return gripDemo(demo,action);
      if(stage==='wind'){
        if(demo.dataset.clip!=='wind'){
          demo.dataset.clip='wind';
          renderReelPose=MotionLessons.mount(demo,'reel',T('左手转轮实时预览','Live left-hand reel'));
          previewBase=visualTurns;
          demoSince=now;
        }
        drawReelPreview(now);
        return;
      }
      MotionLessons.demo(demo,key,action);
    };
    if(p){
      const steps={
        cast:['cast','01',T('把饵甩出去','Cast out'),T('握紧 P1，放低竿尖，再向前或侧方甩出。无需按键。','Keep hold of P1. Lower the tip, then cast ahead or sideways. No buttons.'),0],
        wait:['neutral','02',T('抛到了，等鱼咬钩','Cast landed'),T('竿尖放低，等咬钩提示再扬竿。','Keep the rod low until the bite cue.'),p.held/700],
        strike:['strike','03',T('咬钩！现在扬竿','Bite! Lift now'),T('迅速向上抬起 P1，钩住鱼。','Lift P1 briskly to set the hook.'),0],
        reel:[needsReel()?'reel':'lift','04',needsReel()?T('转动 P2 收线','Reel with P2'):T('自动收线中','Auto reeling'),needsReel()?T('左手侧握 P2，在鱼竿旁连续画圈。','Circle P2 beside the rod.'):T('保持竿尖抬起片刻，单柄自动收线。','Hold the tip up for a moment. P1 reels automatically.'),p.held/600],
        done:[needsReel()?'reel':'neutral','✓',T('跟练完成','Ready to fish'),needsReel()?T('P1 抛竿、扬竿，P2 画圈收线。','Cast and lift with P1, reel with P2.'):T('单柄自动收线，张力太高时会暂停。','Auto reel pauses when the line gets too tight.'),1]
      };
      const [key,n,title,hint,progress]=steps[p.stage];
      return display(p.stage,key,T('跟练 ','Practice ')+n+' / 04',title,canPlay()?hint:T('等待手柄数据…','Waiting for motion…'),progress);
    }
    if(needsReel()){
      const turns=Math.max(0,reel.reelTurns-previewStart);
      const title=turns>.02 ? turns.toFixed(1)+T(' 圈',' turns') : T('试试左手绕轮','Try the left reel');
      return display('wind','reel',previewStop===-Infinity ? T('P2 · 动作示范','P2 · DEMO') :
        T('P2 · 实时预览','P2 · LIVE'),title,
        linked('reel') ? T('右手稳住，左手侧握 P2，在鱼竿旁画圈。','Hold P1 still and circle P2 beside it.') :
          T('连接第二台手柄，或选「只用 P1」。','Connect another pad or choose P1 only.'),turns%1);
    }
    display('grip','rod',T('P1 · 实时画面','P1 · LIVE'),T('抬一抬手柄，竿就跟着动','Lift the pad. The rod follows.'),
      T('橙色按键朝上，拇指搭在最前面的上键，前端朝前。','Orange keys on top, thumb on the front one, front end forward.'),0);
  }
  function setupHandSkins(){
    const hands=scene.hands, key='passport-fishing-hand-skin-v1';
    const panel=$('hand-skins'), radios=Array.from(panel.querySelectorAll('input'));
    const poster=document.querySelector('.tide-poster > img'), gloveCover=poster.src;
    const manicureCover=window.LAKESIDE_ASSETS?.manicureCover || 'assets/hands/manicure-cover.jpg';
    panel.querySelector('legend').textContent=T('手部皮肤','Hand style');
    async function choose(skin){
      $('skin-status').textContent='';
      try{
        if(!await hands.setSkin(skin))return;
        poster.src=skin==='manicure'?manicureCover:gloveCover;
        try{localStorage.setItem(key,skin);}catch{}
      }catch{
        if(!hands.loaded && skin!=='gloves'){
          await hands.setSkin('gloves').catch(()=>false);
          if(hands.requestedSkin!=='gloves')return;
        }
        const previous=hands.skin || 'gloves';
        radios.forEach(r=>{r.checked=r.value===previous;});
        $('skin-status').textContent=T('皮肤加载失败，请重新选择。','Could not load that style. Please try again.');
      }
    }
    poster.addEventListener('error',()=>{if(poster.src!==gloveCover)poster.src=gloveCover;});
    for(const radio of radios){
      const label=radio.closest('label');
      label.querySelector('img').src=hands.skins[radio.value][1];
      label.querySelector('span + span').textContent=radio.value==='gloves'?T('钓鱼手套','Gloves'):T('果冻美甲','Jelly nails');
      radio.addEventListener('change',()=>{if(radio.checked)choose(radio.value);});
    }
    let saved;
    try{saved=localStorage.getItem(key);}catch{}
    const initial=radios.find(r=>r.value===saved) || radios[0];
    initial.checked=true;
    if(initial.value==='manicure')choose(initial.value);
  }
  setupHandSkins();
  const log = [];
  function trace(role, event) {
    const line = Math.round(performance.now()) + ' ms · ' + (role === 'rod' ? 'P1' : 'P2') + ' · ' + event;
    log.push(line);
    if (log.length > 40) log.shift();
    $('signal-log').textContent = log.join('\n');
  }
  const BINDINGS='passport-fishing-bindings-v1';
  let savedBindings={};try{savedBindings=JSON.parse(localStorage.getItem(BINDINGS)||"{}");}catch{}
  function sameController(stored,device){return !!stored&&(stored.id===device.id||/^Passport-[0-9a-f]{4}$/i.test(device.name||'')&&stored.name===device.name);}
  const motionMode = () => mode !== 'keyboard', needsReel = () => mode === 'dual';
  const pads = {}, isUsed = slot => id => Object.values(pads).some(p => p.slot !== slot && p.device?.id === id);
  const linked = role => pads[role]?.phase === 'paired';
  function reelRate(now) {
    if (mode === 'single') return motion.rod.fresh(now) && !$('setup').open ? game.autoReel() : 0;
    return motion.reel.fresh(now) ? motion.reel.rate : 0;
  }
  function message(text) { $('setup-message').textContent = text; }
  function paused(reason) {
    castHold=null;
    swing.reset();
    $('restore-pad').hidden = !motionMode();
    game.paused = true; keys.clear(); wheel = 0;
    $('pause-reason').textContent = reason; $('paused').hidden = false;
  }
  function padStatus(role,now){
    const link=pads[role],m=motion[role];
    if(!linked(role))return ['connecting','reconnecting'].includes(link?.phase)?link.phase:'offline';
    // Keep the setup steady across a single invalid packet. No stale sample
    // can confirm, cast or move the rod.
    const betweenSamples = $('setup').open && !m.ready && now-m.lastGood < 150;
    return betweenSamples || m.fresh(now) && m.ready ? 'ready' : 'waiting';
  }
  function canPlay(now=performance.now()) {
    return !motionMode() || (padStatus('rod',now)==='ready' && (!needsReel() || padStatus('reel',now)==='ready'));
  }
  function resume() {
    if (!canPlay()) { $('pause-reason').textContent = needsReel() ? T('请先恢复两台手柄的连接。','Reconnect both controllers first.') : T('请先恢复手柄连接。','Reconnect the controller first.'); return; }
    syncInputPose();
    game.paused = false; $('paused').hidden = true; lastTime = performance.now();
  }
  function syncInputPose(){swing.reset();lastStrikeSerial=motion.rod.strikeSerial;game.lastInputLift=motionMode()?motion.rod.rawLift:keys.has('Space')?.76:.02;}
  const MODE_LABEL = { keyboard: T('触屏 / 键鼠', 'Touch / Keyboard'), single: T('单卡体感', 'One Pad'), dual: T('双卡体感', 'Two Pads') };
  function setMode(next, keepRod = false) {
    if(!MODE_LABEL[next])return;
    castHold=null;
    stopPractice();
    swing.reset();
    // A reel joining the shared toolbar must not re-arm a held rod key.
    if (!keepRod) lastButton = 0;
    mode = next; keys.clear(); wheel = 0;
    document.querySelectorAll('.mode-tabs [data-mode]').forEach(b => {
      const selected = b.dataset.mode === (motionMode() ? 'single' : 'keyboard');
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    $('keyboard-setup').hidden = motionMode();
    $('motion-setup').hidden = !motionMode();
    $('reel-card').hidden = !needsReel();
    $('mode-label').textContent = MODE_LABEL[mode];
    $('cast-guide').textContent = motionMode() ? T('向后带，向前甩', 'Draw back and cast') : T('按住回车，松开抛竿','Hold Enter, then release');
    updateLiftGuide();
    $('reel-guide').textContent = needsReel() ? T('转动 P2 画圈','Circle P2') : motionMode() ? T('单柄自动收线','Auto reel with P1') : T('按住 R 键','Hold R');
    message('');
    lastPhase = '';
    if (!needsReel() && pads.reel.phase !== 'idle' && !RigPad.zone) pads.reel.close();
    renderSetup(performance.now());
    renderPad();
  }
  async function armAudio() { const ready=await mixer.start();if(sound&&!ready)message('声音启动失败：'+mixer.lastError+'。请点击「试听音效」重试。'); }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#sound,#watch-lesson,#motion-lesson')&&sound&&mixer.context?.state!=='running')armAudio();},{capture:true});
  document.addEventListener('keydown',e=>{if(!e.target.closest?.('#watch-lesson,#motion-lesson')&&sound&&mixer.context?.state!=='running')armAudio();},{capture:true});
  // Both hands use the AI Passport gamepad (default firmware「体感手柄」, Passport-XXXX). The rod is P1 and
  // uses P1 and the reel uses P2, whether paired in this game or the arcade.
  // Keep only validated geometry from a circle learned in play, keyed by
  // exact Bluetooth device ID. A name alone may match a different pad.
  function rememberReel() {
    const device=pads.reel.device,m=motion.reel,source=m.reelSource;
    if(!device?.id || !m.reelCalibrated || !source)return;
    const o=source==='crank'?m.crank:source==='tilt'?m.orbitFallback:m.orbit;
    const fit=source==='spin'?{spinAxis:m.spinAxis}:{center:o.center,axes:o.axes,scale:o.scale,sign:o.sign};
    const record={source,sensor:m.reelSensor,fit};
    if(!MotionInput.validFit(record))return;
    const channel=MotionPadAccess.channel(1);
    if(channel?.device===device)channel.reelGrip=JSON.stringify(record);
    const previous=Array.isArray(savedBindings.reelFits)?savedBindings.reelFits:[];
    savedBindings.reelFits=[{id:device.id,...record},...previous.filter(r=>r?.id!==device.id)].slice(0,8);
    saveBindings();
  }
  function savedReel(device){
    if(!device?.id)return;
    const channel=MotionPadAccess.channel(1);
    if(channel?.device===device && channel.reelGrip){
      try{
        const record=JSON.parse(channel.reelGrip);
        if(MotionInput.validFit(record))return record;
      }catch{}
    }
    if(Array.isArray(savedBindings.reelFits))
      return savedBindings.reelFits.find(r=>r?.id===device.id && MotionInput.validFit(r));
  }
  function bindMotion(role, device) {
    const m = motion[role];
    m.reset();
    if (role === 'reel') { previewStart=0;previewStop=-Infinity;reelOrigin=null; m.reelGesture = REEL_GESTURE; m.orbit.kind = 'cone'; m.queueReelFit(savedReel(device)); }
    const stored = savedBindings[role];
    // Without a remembered grip the first frames of this link set the zero by themselves.
    if (role==='rod' && sameController(stored,device)) m.restoreRod(stored);
    if (role !== 'rod') savedBindings[role] = { ...savedBindings[role], id: device.id, name: device.name };
    saveBindings();
    message('');
  }
  function padState(link) {
    const role = link.slot === 0 ? 'rod' : 'reel';
    if (link.loggedPhase !== link.phase) {
      trace(role, link.phase);
      link.loggedPhase = link.phase;
    }
    if (link.phase === 'paired' && link.device) {
      if (link.boundId !== link.device.id) {
        link.boundId = link.device.id;
        link.boundDevice = link.device;
        bindMotion(role, link.device);
        // A reel added from the shared toolbar should join an open setup.
        // Do not interrupt an active cast, a drill or an explicit solo choice.
        if (role === 'reel' && mode === 'single' && !preferSingle && !practice &&
            $('setup').open && !game.paused && RigPad.zone) setMode('dual', true);
      }
    } else if (link.boundId) {
      // A new link starts its sequence at zero even on a silent retry.
      link.boundId = null; stopPractice();
      if (role === 'rod') saveBindings();
      motion[role].reset();
      if (role === 'rod') { swing.reset(); lastButton = 0; castHold = null; }
      if (motionMode() && (role === 'rod' || needsReel()) && !['ready', 'caught', 'lost'].includes(game.phase)) {
        paused(T('手柄连接已中断。恢复后可继续这一竿。','Controller disconnected. Reconnect to continue this cast.'));
      }
    }
    if (link.phase === 'error' || link.phase === 'idle' && link.message && link.message !== '待配对') message(link.message);
    renderPad();
  }
  function padFrame(slot, frame) {
    const role = slot === 0 ? 'rod' : 'reel', m = motion[role], now = performance.now();
    const gap = now - m.received, previousGood=m.lastGood, wasReady = m.ready, reelWasCalibrated = m.reelCalibrated;
    if (slot===0) m.slack = !['bite','fight','retrieving'].includes(game.phase);
    const previousTurns=m.reelTurns;
    if (!m.ingest(frame, now)) return;
    if (slot===0 && m.rebased && motionMode() && !$('setup').open) {
      game.syncRod(m.rawLift);
      swing.reset();
      lastStrikeSerial=m.strikeSerial;
    }
    if (slot===1 && $('setup').open && m.reelTurns>previousTurns) {
      if (now-previewStop>1350) previewStart=previousTurns;
      // Hand control starts at the current demo angle, never frame zero.
      if (previewStop===-Infinity) previewBase=visualTurns-demoTurns(now);
      previewStop=now;
    }
    if (gap >= 350 || wasReady !== m.ready) {
      trace(role, (m.ready ? 'motion' : 'invalid') + (Number.isFinite(gap) ? ' · gap ' + Math.round(gap) + ' ms' : ''));
    }
    // The circle was learned while playing. Remember it for this controller.
    if (role === 'reel' && m.reelCalibrated && !reelWasCalibrated) {
      m.finishReelCalibration();
      rememberReel();
    }
    if (!m.ready && m.recent(now)) return;
    if (practice && $('setup').open) practise(slot,frame,now,gap);
    if (slot !== 0 || !motionMode()) return;
    // Read the actual top key (bit 2 after FrameSynth), including
    // press/release pairs delivered within one animation frame. A packet
    // with no usable pose is not a release.
    if (!m.ready) { swing.reset();castHold=null;return; }
    const down=m.buttons & 4, pressed=down && !lastButton, released=!down && lastButton;
    lastButton=down;
    // The bottom key confirms menus and resumes. It never casts.
    const okDown=!!((frame?.keys ?? 0) & 4), okPressed=okDown && !lastOkButton;
    lastOkButton=okDown;
    const tapped=m.buttons & 1, middleTap=tapped && !lastTap;
    lastTap=tapped;
    // A key already down when the link or the page comes back is not a new press. Nor is
    // one made while the arcade's menu is closing: the pad is back before the picture.
    if (document.hidden || MotionLessons.open || now-previousGood>=350 || window.MotionRuntime?.running===false) {
      swing.reset();castHold=null;
      // It does say where the rod is. A throw begun right after a stall needs that start.
      swing.push(m.rawLift, now, frame);
      return;
    }
    if ($('fish-catalog').open || $('locations').open || !canPlay(now)) {
      swing.reset();
      return;
    }
    if ($('setup').open) {
      // Starting and casting need separate presses.
      if ($('tuning').hidden) padMenu(okPressed, pressed ? -1 : middleTap ? 1 : 0);
      return;
    }
    if (game.paused) {
      swing.reset();
      if (okPressed) resume();
      return;
    }
    if (game.phase === 'fight') {
      swing.reset();
      if (!middleTap) return;
      stepDrag(game.tension > .76 || game.dragActive ? -1 : (game.dragGear >= 4 ? -4 : 1));
      lcdTime = -Infinity;
      return;
    }
    if (middleTap && game.phase !== 'bite') { recentre(); return; }
    if (!['ready','caught','lost'].includes(game.phase)) { swing.reset(); return; }
    if (pressed) beginCast('motion', now);
    if (released) releaseCast('motion', now);
    if (!down && !released && !castHold) {
      const power = swing.push(m.rawLift, now, frame);
      if (power) performCast(power, true);
    } else swing.reset();
  }
  // Whose pad is it? The arcade points and presses in every sheet. Practising a cast in the
  // setup needs both: the rod moves, and a button ends it.
  // Its main menu offers the spots, the catalogue and the tackle too, under "options".
  if (window.MotionRuntime) window.MotionRuntime.options = () => paused(T('钓点、图鉴和装备都在右上角。','Spots, catalogue and tackle are at the top right.'));
  if (window.MotionRuntime) window.MotionRuntime.padState = () => ({
    state: document.querySelector('dialog[open]') || game.paused ? practice && practice.stage !== 'done' && $('setup').open && $('tuning').hidden ? 'cast' : 'menu' : 'play',
    first: '#start:enabled,#resume'
  });
  // Setup from the pad: top and middle choose, bottom confirms.
  const menuItems = () => ['start','fish-drill'].map($).filter(b => !b.hidden);
  function markMenu() {
    const items=menuItems();
    menuAt=clamp(menuAt,0,Math.max(0,items.length-1));
    for (const id of ['start','fish-drill']) $(id).classList.toggle('pad-choice',padLed && items.length>1 && items[menuAt]===$(id));
    return items[menuAt];
  }
  function padMenu(ok, step) {
    if (!ok && !step) return;
    // The buttons are redrawn a few times a second. A key may come first.
    renderSetup(performance.now());
    const items=menuItems();
    if (step) { padLed=true; menuAt=(menuAt+step+items.length)%items.length; }
    const chosen=markMenu();
    lcdTime=-Infinity;
    if (ok) chosen?.click();
  }
  // Optional: the zero also finds itself between casts. This is the same thing, right now.
  function recentre() {
    if (!motion.rod.recentre()) return false;
    swing.reset();
    syncInputPose();
    saveBindings();
    centredAt=performance.now();
    lcdTime=-Infinity;
    return true;
  }
  pads.rod = new RigPad(0, padState, padFrame, isUsed(0));
  pads.reel = new RigPad(1, padState, padFrame, isUsed(1));
  for (const role of ['rod', 'reel']) {
    pads[role].autoReconnect = true;
    pads[role].onDiagnostic = event => trace(role, event);
  }
  function connect(role) {
    const link = pads[role];
    if (link.phase === 'connecting' || link.phase === 'reconnecting') { message('正在连接，请稍候…'); return; }
    if (link.phase === 'paired') link.close();
    link.pair();
  }
  $('connect-rod').onclick = () => connect('rod'); $('connect-reel').onclick = () => connect('reel');
  const statusText={
    offline:T('未连接','Offline'),connecting:T('连接中','Pairing'),reconnecting:T('重连中','Reconnecting'),
    waiting:T('等数据','Waiting'),ready:T('就绪','Ready')
  };
  function renderPad(now=performance.now()) {
    const chip=$('pad-chip');
    if(!chip)return;
    const roles=needsReel()?['rod','reel']:['rod'];
    const states=roles.map(role=>padStatus(role,now));
    chip.dataset.phase=!motionMode()?'idle':canPlay(now)?'paired':
      states.includes('reconnecting')?'reconnecting':states.includes('connecting')?'connecting':'idle';
    const label=!motionMode() || (states.length===1 && states[0]==='offline')?T('连接手柄','Connect pad'):
      states.map((s,i)=>'P'+(i+1)+' '+statusText[s]).join(' · ');
    const text=chip.querySelector('span');
    if(text.textContent!==label)text.textContent=label;
    if(chip.getAttribute('aria-label')!==label)chip.setAttribute('aria-label',label);
  }
  $('pad-chip').onclick = () => { if (mode === 'keyboard') setMode('single'); openSetup(); };
  // Pad screen: three lines of at most 18 UTF-8 bytes (six Chinese characters).
  function padLines(role, now) {
    const fight = game.phase === 'fight', g = game;
    if (role === 'reel') {
      if (!motion.reel.recent(now)) return [T('转轮', 'REEL'), T('等待数据', 'WAITING'), ''];
      const bucketed = (Math.round(motion.reel.rate * 2) / 2).toFixed(1);
      return [T('转轮', 'REEL'), bucketed + T(' 圈/秒', ' TURN/S'), fight ? T('张力 ', 'TENSION ') + Math.round(g.tension * 10) * 10 + '%' : T('摇轮就绪', 'READY')];
    }
    if (!motion.rod.recent(now)) return [T('鱼竿','ROD'),T('等待数据','WAITING'),''];
    if ($('setup').open) return $('tuning').hidden ?
      [T('听潮 · 钓鱼','TIDE FISHING'), !canPlay(now) ? T('等待 P2','WAITING FOR P2') : markMenu()?.id==='fish-drill' ? practice && practice.stage!=='done' ? T('结束跟练','END PRACTICE') : T('跟练抛竿','PRACTISE') :
        midFish() ? T('继续钓鱼','RESUME') : T('开始钓鱼','START'), canPlay(now) ? T('下键确认','BOTTOM: OK') : ''] :
      [T('听潮 · 钓鱼','TIDE FISHING'), T('更多设置','SETTINGS'), T('看屏幕操作','SEE SCREEN')];
    if (game.paused) return [T('暂停', 'PAUSED'), T('下键继续', 'BOTTOM: RESUME'), ''];
    if (now-centredAt<900) return [T('鱼竿','ROD'), T('已回中','CENTRED'), T('就从这里抬竿','LIFT FROM HERE')];
    if (castHold) return [T('蓄力', 'CHARGE'), Math.round(castCharge(now) * 10) * 10 + '%', T('松开抛竿', 'RELEASE')];
    switch (cuePhase()) {
      case 'ready': return [T('听潮 · 钓鱼', 'TIDE FISHING'), T('后带再前甩', 'SWING & CAST'), mode === 'single' ? T('自动收线', 'AUTO REEL') : ''];
      case 'casting': return [T('抛竿', 'CAST'), T('饵入深蓝', 'LINE OUT'), ''];
      case 'retrieving': return [T('路亚', 'LURE'), T('收、抽、停', 'REEL TWITCH'), T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm'];
      case 'bite': return [T('鱼咬钩了！','FISH ON!'), T('现在扬竿','LIFT NOW'), T('向上抬！','LIFT THE TIP')];
      case 'waiting': case 'nibbling': return [T('观漂', 'WATCH FLOAT'), T('等待鱼讯', 'WAIT FOR BITE'), T('有口就扬竿', 'LIFT TO STRIKE')];
      case 'fight': {
        const cue = g.fightCue;
        const tip = cue === 'reef' ? T('钻礁! 抬竿', 'REEF! LIFT')
          : cue === 'jump' ? T('洗鳃! 压竿', 'JUMP! LOW')
          : cue === 'pump' ? T('贴底! 泵竿', 'PUMP UP')
          : cue === 'lean-left' ? T('← 向左顶竿', '< LEAN LEFT')
          : cue === 'lean-right' ? T('向右顶竿 →', 'LEAN RIGHT >')
          : g.tension > .88 ? T('张力爆红!', 'EASE OFF!')
          : g.dragActive ? T('出线 稳住', 'DRAG: HOLD')
          : mode === 'single' ? T('自动收线', 'AUTO REEL') : T('摇轮收线', 'REEL IN');
        return [T('张力 ', 'TENS ') + Math.round(g.tension * 20) * 5 + '% ' + (g.dragGear + 1) + '档', T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm', tip];
      }
      case 'caught': return [T('鱼获', 'CAUGHT'), en ? 'NICE CATCH' : g.fish?.name || '', (g.fish?.kg || 0).toFixed(1) + ' kg'];
      default: return [T('跑鱼', 'LOST'), T('再来一竿', 'TRY AGAIN'), T('上键抛竿', 'TOP KEY: CAST')];
    }
  }
  function updatePads(now) {
    // Throttle routine numeric LCD refreshes during active dual-pad fights so GATT
    // writeValueWithResponse traffic never stalls 25 Hz Windows BLE notifications.
    const interval = ['fight', 'retrieving'].includes(game.phase) && needsReel() ? 1100 : 650;
    if (now - lcdTime < interval) return;
    lcdTime = now;
    for (const role of ['rod', 'reel']) if (linked(role) && (role === 'rod' || needsReel())) pads[role].display(padLines(role, now));
  }
  function saveBindings() {
    // A dropped link has already let go of its device when its last zero is saved.
    const device=pads.rod.device || pads.rod.boundDevice, m=motion.rod, previous=savedBindings.rod;
    if (device) {
      const {id,name}=device, {rodCalibrated,neutral,rodTangent,rodSpan}=m;
      // The last known zero carries a fight across a reconnect. Until this link
      // has one of its own, keep what the same controller had before.
      savedBindings.rod=!rodCalibrated && sameController(previous,device) ? {...previous,id,name} :
        {id,name,rodCalibrated,neutral,rodTangent,rodSpan};
    }
    savedBindings.mode=mode;
    try { localStorage.setItem(BINDINGS,JSON.stringify(savedBindings)); } catch {}
  }
  $('rod-neutral').onclick=()=>message(recentre() ?
    T('✓ 已回中，就从现在的位置抬竿','✓ Centred. Lift from here.') : T('等待手柄数据…','Waiting for motion…'));
  $('reel-start').onclick = () => {
    stopPractice();
    reelOrigin=null;
    previewStart=motion.reel.reelTurns;previewStop=-Infinity;
    motion.reel.beginReelCalibration(REEL_GESTURE);
    message(T('✓ 转一两圈，P2 会重新适应','✓ Wind a turn or two and P2 adapts again.'));
  };
  $('add-reel').onclick = () => { preferSingle = false; setMode('dual'); if(!linked('reel'))connect('reel'); };
  $('skip-reel').onclick = () => { preferSingle = true; setMode('single'); saveBindings(); };
  document.querySelectorAll('.mode-tabs [data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); saveBindings(); });
  function toggleTuning(open) {
    $('tuning').hidden = !open;
    $('quick-setup').hidden = open;
    $('more-settings').setAttribute('aria-expanded',String(open));
    $('more-settings').textContent = open ? T('返回手柄','Controllers') : T('更多设置','Settings');
    $('setup').scrollTop = 0;
  }
  $('more-settings').onclick = () => {
    stopPractice();
    toggleTuning($('tuning').hidden);
    renderSetup(performance.now());
  };
  $('restore-pad').onclick = () => { toggleTuning(false); openSetup(); };
  function recallRig(){game.phase='ready';game.phaseTime=0;game.paused=false;game.turns=0;game.spool=0;game.dragTurns=0;game.dragActive=false;game.reelRate=0;game.jump=0;game.floatDepth=0;game.floatSide=0;game.tension=.22;keys.clear();wheel=0;$('paused').hidden=true;lastPhase='';}
  $('lure-choice').innerHTML=FishingLures.LURES.map(l=>`<option value="${l.id}">${l.name}</option>`).join('');
  const methodControl=$('fishing-method');
  const floatChoice=$('float-choice');
  $('float-title').textContent=T('读漂方式','Bite cues');
  floatChoice.options[0].textContent=T('辅助读漂','Guided');
  floatChoice.options[1].textContent=T('自主读漂','Manual');
  floatChoice.value=game.biteAssist?'guided':'manual';
  function updateLiftGuide(){
    const guided=game.biteAssist;
    $('lift-guide').textContent=methodControl.value==='lure'?T('短抽控饵','Twitch the lure'):
      motionMode()?(guided?T('等提示亮起，向上抬竿','Lift on the strike cue'):T('看漂相，向上抬竿','Watch the float and lift')):
      (guided?T('等提示亮起，按空格','Press Space on the cue'):T('看漂相，按空格','Watch the float and press Space'));
  }
  function showMethod(){
    const lure=methodControl.value==='lure';
    $('lure-field').hidden=!lure;
    $('float-field').hidden=lure;
    floatChoice.options[1].disabled=!readUnlocked;
    updateLiftGuide();
    $('lure-guide').textContent=lure?FishingLures.LURES.find(l=>l.id===$('lure-choice').value).guide:
      floatChoice.value==='manual'?T('自己看漂，屏幕和手柄不报口，也不响铃。横移回浮先等，持续走线、下沉或明显顿口就扬竿。','No strike alerts or chime. Wait out a sideways bob. Lift on a steady run, sinking float or sharp dip.'):
      readUnlocked?T('真咬钩时会响铃，画面和 P1 提醒扬竿。选「自主读漂」可关闭。','The screen, chime and P1 signal a take. Select Manual to turn them off.'):
      T('有咬钩提示和铃声。钓上第一尾鱼后，可选择自主读漂。','Strike alerts and chime are on. Land your first fish to unlock Manual.');
  }
  function setReadMode(value){
    if(!readUnlocked)return;
    game.biteAssist=value!=='manual';
    floatChoice.value=game.biteAssist?'guided':'manual';
    try{localStorage.setItem(readKey,floatChoice.value);}catch{}
    showMethod();lastPhase='';lcdTime=-Infinity;
  }
  floatChoice.onchange=()=>{offerManual=false;setReadMode(floatChoice.value);};
  $('first-manual').textContent=T('下一竿试试自主读漂 →','Try manual bite reading →');
  $('first-manual').onclick=()=>{
    offerManual=false;setReadMode('manual');
    $('first-manual').hidden=true;
    $('cast').focus({preventScroll:true});
  };
  $('fishing-method').onchange=showMethod;$('lure-choice').onchange=showMethod;showMethod();
  $('scenes').onclick=()=>{if(!['ready','caught','lost'].includes(game.phase))paused('切换钓点会收回当前钓组。');$('locations').showModal();};
  $('close-locations').onclick=()=>$('locations').close();
  document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=async()=>{try{
    $('scene-message').textContent='正在准备钓点…';const location=await scene.scenery.select(b.dataset.scene);
    recallRig();game.sceneDepth=location.depth;game.location=location.id;mixer.location=location.id;
    $('tide-spot').textContent=$('location-name').textContent=location.name;$('location-weather').textContent=location.subtitle;
    $('scene-message').textContent='';$('locations').close();document.querySelectorAll('[data-scene]').forEach(x=>x.classList.toggle('selected',x===b));
  }catch(e){$('scene-message').textContent='钓点加载失败：'+e.message;}});
  function openSetup() {
    if (!['ready', 'caught', 'lost'].includes(game.phase)) paused('调整装备后，点击继续。');
    renderSetup(performance.now());
    if (!$('setup').open) { $('setup').showModal(); document.activeElement?.blur?.(); }
  }
  $('settings').onclick = openSetup;
  $('setup').addEventListener('close',()=>{stopPractice();toggleTuning(false);mixer.stopDragPreview();});
  $('hud-toggle').onclick=()=>{const visible=document.body.classList.toggle('show-instruments');$('hud-toggle').setAttribute('aria-pressed',String(visible));$('hud-toggle').textContent=visible?'收起参数':'参数';};
  $('close-setup').onclick = () => $('setup').close();
  const midFish = () => !['ready','caught','lost'].includes(game.phase);
  function startFishing() {
    if (!canPlay()) { message(needsReel() ? T('请先连接 P1 和 P2。','Connect both controllers first.') : T('请先连接 P1。','Connect P1 first.')); return; }
    if(game.method!==$('fishing-method').value||game.lureId!==$('lure-choice').value){recallRig();game.method=$('fishing-method').value;game.lureId=$('lure-choice').value;}
    // However the pad is held right now is where every lift starts. Straight after the
    // practice the rod is often still up, and that practice has just proven its zero.
    if (motionMode() && !midFish() && practice?.stage!=='done') recentre();
    centredAt=-Infinity;
    game.cooperative=$('retrieve-style').value==='cooperative';syncInputPose();game.paused=false;$('paused').hidden=true;
    armAudio(); $('setup').close();
  }
  $('start').onclick = startFishing;
  if ($('touch-start')) $('touch-start').onclick = () => { setMode('keyboard'); saveBindings(); startFishing(); };
  function performCast(power=null, thrown=false) {
    if (!canPlay()) { openSetup(); message(needsReel() ? T('先连接两台手柄。','Connect both controllers first.') : T('先连接手柄。','Connect the controller first.')); return; }
    if (game.cast(power)) { game.thrown = thrown; syncInputPose(); window.MotionGames?.recordPlay?.(); armAudio(); }
  }
  // On the pad a full charge takes under a second, well before the arcade's long press.
  const castCharge = now => castHold ? clamp((now-castHold.start)/(castHold.source==='motion'?900:1800),0,1) : 0;
  function beginCast(source,now=performance.now()){
    if(castHold||game.paused||!canPlay()||!['ready','caught','lost'].includes(game.phase)||$('setup').open||$('fish-catalog').open||$('locations').open)return;
    castHold={source,start:now};armAudio();
  }
  function releaseCast(source,now=performance.now()){
    if(castHold?.source!==source)return;
    let power=castCharge(now);castHold=null;
    if(source==='pointer'&&power<0.22)power=Math.max(0.55,power);
    if(!game.paused&&canPlay()&&!$('setup').open&&!$('fish-catalog').open&&!$('locations').open)performCast(power);
  }
  let pointerLift = false, pointerReel = false, pointerLean = 0, tapStrikeUntil = 0, lakeDrag = null, rightReel = false, screenStrikeSeq = 0, lastScreenStrikeSeq = 0;
  function clearPointerInput() {
    pointerLift = false; pointerReel = false; pointerLean = 0; tapStrikeUntil = 0; lakeDrag = null; rightReel = false;
    for (const id of ['touch-left', 'touch-lift', 'touch-reel', 'touch-right']) $(id)?.classList.remove('pressed');
  }
  const blockCopy = el => {
    if (!el) return;
    el.oncontextmenu = el.onselectstart = el.ondragstart = e => { e.preventDefault(); return false; };
  };
  for (const id of ['lake', 'cast', 'pause', 'drag-down', 'drag-up', 'touch-left', 'touch-lift', 'touch-reel', 'touch-right']) blockCopy($(id));
  for (const id of ['cast', 'touch-left', 'touch-lift', 'touch-reel', 'touch-right']) {
    $(id)?.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  }
  const bindHold = (id, onDown, onUp) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add('pressed');
      armAudio();
      onDown();
    });
    const end = () => { el.classList.remove('pressed'); onUp(); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  };
  bindHold('touch-lift', () => { pointerLift = true; screenStrikeSeq++; }, () => { pointerLift = false; });
  bindHold('touch-reel', () => { pointerReel = true; }, () => { pointerReel = false; });
  bindHold('touch-left', () => { pointerLean = -0.88; }, () => { if (pointerLean < 0) pointerLean = 0; });
  bindHold('touch-right', () => { pointerLean = 0.88; }, () => { if (pointerLean > 0) pointerLean = 0; });
  const canWaterPointer = () => !game.paused && !$('setup').open && !$('fish-catalog').open && !$('locations').open;
  $('lake').addEventListener('pointerdown', e => {
    if (!canWaterPointer()) return;
    if (e.button === 2) { e.preventDefault(); rightReel = true; armAudio(); return; }
    if (e.button !== 0) return;
    e.preventDefault();
    try { $('lake').setPointerCapture(e.pointerId); } catch {}
    armAudio();
    if (['ready', 'caught', 'lost'].includes(game.phase)) {
      beginCast('pointer');
      return;
    }
    lakeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lift: 0, lean: 0, moved: false };
  });
  $('lake').addEventListener('pointermove', e => {
    if (!lakeDrag || e.pointerId !== lakeDrag.id) return;
    const dx = e.clientX - lakeDrag.x, dy = lakeDrag.y - e.clientY;
    if (Math.hypot(dx, dy) > 12) lakeDrag.moved = true;
    lakeDrag.lift = clamp((dy - 14) / 110, 0, 0.92);
    lakeDrag.lean = Math.abs(dx) > 16 ? clamp(dx / 110, -0.95, 0.95) : 0;
  });
  const endLakeDrag = e => {
    if (e.button === 2) rightReel = false;
    if (castHold?.source === 'pointer') { lastPointerCast = performance.now(); releaseCast('pointer'); }
    if (!lakeDrag || e.pointerId !== lakeDrag.id) return;
    const d = lakeDrag;
    lakeDrag = null;
    if (!canWaterPointer()) return;
    if (!d.moved && performance.now() - d.t < 300) {
      tapStrikeUntil = performance.now() + 480;
      screenStrikeSeq++;
    }
  };
  $('lake').addEventListener('pointerup', endLakeDrag);
  $('lake').addEventListener('pointercancel', () => { rightReel = false; lakeDrag = null; castHold = null; });
  $('cast').onclick = () => {if(performance.now()-lastPointerCast>500)performCast();};
  $('cast').addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();$('cast').setPointerCapture(event.pointerId);beginCast('pointer');});
  $('cast').addEventListener('pointerup',event=>{event.preventDefault();lastPointerCast=performance.now();releaseCast('pointer');});
  $('cast').addEventListener('pointercancel',()=>{castHold=null;});
  $('pause').onclick = () => paused('准备好后继续。'); $('resume').onclick = resume;
  $('sound').onclick = () => { if(!sound||!mixer.context||mixer.context.state!=='running'){sound=true;mixer.setEnabled(true);armAudio();}else{sound=false;mixer.setEnabled(false);} };
  function syncDragUI() {
    $('drag-setting').value = String(game.dragN);
    $('drag-value').textContent = game.dragN + ' N';
    if ($('drag-gear-label')) $('drag-gear-label').textContent = T(`${game.dragGear + 1}档 · ${game.dragN}N`, `G${game.dragGear + 1} · ${game.dragN}N`);
    if ($('drag-down')) $('drag-down').disabled = game.dragGear <= 0;
    if ($('drag-up')) $('drag-up').disabled = game.dragGear >= Tide.DRAG_GEARS.length - 1;
  }
  function stepDrag(delta) {
    game.setDragGear((game.dragGear ?? 2) + delta);
    armAudio();
    syncDragUI();
  }
  $('drag-setting').oninput = e => { game.setDragN(Number(e.target.value)); syncDragUI(); };
  $('drag-down').onclick = () => stepDrag(-1);
  $('drag-up').onclick = () => stepDrag(1);
  syncDragUI();
  $('volume-setting').oninput = e => mixer.setVolume(Number(e.target.value) / 100);
  $('sound-test').onclick=async()=>{sound=true;$('sound').textContent='声音 · 开';mixer.setEnabled(true);const ok=await mixer.start();if(!ok){$('audio-status').textContent='声音未启动：'+mixer.lastError;return;}mixer.previewWater();$('audio-status').textContent=mixer.loadErrors.length?'部分录音加载失败，请重新打开游戏。':'正在试听近岸浪水声；若听不到，请检查电脑的声音输出设备。';};
  $('drag-test').onclick=async()=>{sound=true;mixer.setEnabled(true);if(!await mixer.start()){$('audio-status').textContent='声音未启动：'+mixer.lastError;return;}$('audio-status').textContent=mixer.previewDrag()?T('正在试听四秒纺车轮卸力声；从轻慢出线到爆发尖啸随实战速度联动。','Previewing 4 s dynamic spinning-reel drag; pitch and rate track line-out speed.'):T('卸力音效尚未准备好，请稍后重试。','Drag audio is not ready yet.');};
  $('catalog').onclick = () => {
    if (!['ready','caught','lost'].includes(game.phase)) paused('图鉴关闭后点击继续。');
    $('catalog-grid').innerHTML=Tide.FISH.map(f=>`<button data-fish="${f.id}"${game.nextFishId===f.id?' class="selected"':''}><span class="species-color" style="background:${f.back}"></span><strong>${f.name}</strong><div class="fish-meta"><span class="fish-stars">${'★'.repeat(f.difficulty)}${'☆'.repeat(5-f.difficulty)}</span><span class="fish-tag">${f.archetypeLabel}</span></div><small>${f.kg} kg 级</small><span>${f.style}</span></button>`).join('');
    $('fish-catalog').showModal();
  };
  $('close-catalog').onclick = () => $('fish-catalog').close();
  $('catalog-grid').onclick = e => {
    const button = e.target.closest('[data-fish]'); if (!button) return;
    game.nextFishId = button.dataset.fish; $('target-fish').textContent = '目标：' + Tide.FISH.find(f => f.id === game.nextFishId).name;
    document.querySelectorAll('[data-fish]').forEach(b => b.classList.toggle('selected', b === button));
  };
  $('random-fish').onclick = () => { game.nextFishId = null; $('target-fish').textContent = '当前：随机'; document.querySelectorAll('[data-fish]').forEach(b => b.classList.remove('selected')); };
  $('fullscreen').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* optional */ } };
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || $('setup').open || $('fish-catalog').open || $('locations').open || document.hidden || ['INPUT','SELECT'].includes(event.target.tagName)) return;
    const code = event.code || (/^[a-z]$/i.test(event.key) ? 'Key' + event.key.toUpperCase() : event.key === ' ' ? 'Space' : event.key);
    if ((event.target.tagName === 'SUMMARY' || event.target.id==='first-manual') && ['Space','Enter'].includes(code)) return;
    if (code === 'KeyP' || code === 'Escape') { if (!event.repeat) game.paused ? resume() : paused('准备好后继续。'); return; }
    if ((code === 'BracketLeft' || code === 'Minus') && !event.repeat && !game.paused) { event.preventDefault(); stepDrag(-1); return; }
    if ((code === 'BracketRight' || code === 'Equal') && !event.repeat && !game.paused) { event.preventDefault(); stepDrag(1); return; }
    if (['Space', 'KeyR', 'Enter', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyW', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(code)) {
      event.preventDefault(); keys.add(code);
      if (['Space', 'ArrowUp', 'KeyW'].includes(code) && !event.repeat) screenStrikeSeq++;
      if (code === 'Enter' && !event.repeat) beginCast('keyboard');
    }
  });
  window.addEventListener('keyup', event => {keys.delete(event.code);if(event.code==='Enter')releaseCast('keyboard');});
  $('lake').addEventListener('wheel', event => {
    if (!$('setup').open && !$('fish-catalog').open && !$('locations').open && !game.paused) {
      event.preventDefault();
      const mag = Math.hypot(event.deltaX, event.deltaY);
      wheel = Math.min(3, wheel + Math.min(.55, mag / 260));
    }
  }, { passive: false });
  window.addEventListener('blur', () => {
    if (window.MotionRuntime?.running === false) return;
    castHold=null;
    clearPointerInput();
    keys.clear(); wheel = 0;
    if (!['ready', 'caught', 'lost'].includes(game.phase) && !$('setup').open) paused('窗口已失去焦点，点击继续。');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !['ready', 'caught', 'lost'].includes(game.phase)) paused('切换窗口后已暂停，回来可继续。'); });
  const phases = {
    ready: ['01 / 抛竿', '风正好，出发吧。', '抛竿后观察漂相，选择时机打口。', '风正好，出发吧。'],
    casting: ['01 / 抛竿', '饵入深蓝', '鱼线正在舒展开来。', '饵入深蓝'],
    retrieving: ['02 / 控饵', '收、抽、停，赋予假饵生命', '按所选饵的节奏操作，空竿也很正常。', '路亚搜索'],
    waiting: ['02 / 观漂', '静候鱼讯', '点漂、送漂、走漂、黑漂，试饵未必入口。', '静候鱼讯'],
    nibbling: ['02 / 观漂', '静候鱼讯', '点漂、送漂、走漂、黑漂，试饵未必入口。', '静候鱼讯'],
    bite: ['03 / 扬竿', '鱼咬钩了！', '现在抬起竿尖。', '立即扬竿'],
    fight: ['04 / 收线', '稳住鱼竿，摇轮收线', '保持节奏；鱼儿冲刺、张力过高时松一松。', '遛鱼中 · 稳住节奏'],
    caught: ['05 / 鱼获', '这一尾，值得记住。', '继续抛竿，去遇见下一尾鱼。', '深蓝赠礼'],
    lost: ['再来一竿', '再赴下一程', '', '与它暂别']
  };
  function renderSetup(now) {
    const reel = motion.reel;
    const ready=padStatus('rod',now)==='ready';
    for (const role of ['rod','reel']) {
      const p = pads[role], m = motion[role], online = linked(role);
      const busy = ['connecting','reconnecting'].includes(p.phase);
      const button = $('connect-'+role);
      button.disabled = busy;
      button.hidden = online && !m.interrupted(now) && !!m.last;
      button.textContent = busy ? T('连接中…','Connecting…') : (online ? T('重新连接','Reconnect') :
        role === 'rod' ? T('连接 P1 鱼竿','Connect P1 rod') : T('连接 P2 转轮','Connect P2 reel'));
      $(role+'-device').textContent = online ? p.name + (!p.dual ? T(' · 请升级固件',' · Update firmware') :
        ' · '+statusText[padStatus(role,now)]) : busy ? p.message : '';
    }
    $('rod-card').hidden = needsReel() && ready;
    $('reel-card').hidden = !needsReel() || !ready;
    $('add-reel').hidden = !ready || needsReel();
    $('add-reel').textContent=linked('reel')?T('使用已连接的 P2 转轮','Use connected P2 reel'):T('＋ 连接 P2 转轮','＋ Connect P2 reel');
    const status=!linked('rod') ? T('手柄首页打开「体感手柄」，选择对应的 Passport 设备。','Open Gamepad on your device, then choose its Passport name.')
      : ready ? T('按手柄下键就能开始。单柄会自动收线，也可以连接 P2 手动摇轮。','Press the bottom key to start. Auto reel is on, or add P2 to reel by hand.')
      : T('等待手柄数据…','Waiting for motion…');
    if($('rod-cal-status').textContent!==status)$('rod-cal-status').textContent=status;
    $('reel-cal-status').textContent = !reel.recent(now) ? T('鱼竿已就绪。用另一只手柄当转轮。','Rod ready. Use a second controller for the reel.')
      : reel.fresh(now) && reel.rate>.04 ? T('收线中 · ','Reeling · ')+reel.rate.toFixed(1)+T(' 圈/秒',' turns/s')
      : T('左手或右手都行，直接画圈就收线，停手即停。','Use either hand. Circle to reel, stop to pause.');
    $('pad-tools').hidden=!motionMode() || !linked('rod');
    $('rod-neutral').textContent=T('鱼竿回中','Re-centre rod');
    $('reel-start').textContent=T('重新适应转轮','Relearn reel');
    $('reel-start').hidden=!needsReel() || !reel.recent(now);
    $('pad-tools-note').textContent=T('平时不用点。竿尖总是偏高或偏低时，摆好握姿再点一下。','You rarely need this. If the rod sits too high or low, hold the pad naturally and tap once.');
    showClass(now,ready);
    renderPad(now);
    $('start').hidden = !canPlay(now);
    $('start').textContent = midFish() ? T('继续钓鱼','Resume') : T('开始钓鱼','Start fishing');
    if ($('touch-start')) {
      $('touch-start').hidden = canPlay(now);
      $('touch-start').textContent = midFish() ? T('触屏 / 键鼠继续','Continue by touch') : T('触屏 / 键鼠开钓','Play by touch / mouse');
    }
    markMenu();
  }
  function renderUI(now) {
    const fighting = game.phase === 'fight';
    document.body.classList.toggle('line-danger',fighting&&game.tension>.88);
    document.body.classList.toggle('drag-scream',fighting&&game.dragActive&&game.lineOutRate>1.4);
    document.body.classList.toggle('tension-sweet',fighting&&game.sweetSpot);
    document.body.classList.toggle('fight-reef',fighting&&game.fightCue==='reef');
    document.body.classList.toggle('fight-jump',fighting&&game.fightCue==='jump');
    document.body.classList.toggle('fight-counter',fighting&&(game.fightCue==='lean-left'||game.fightCue==='lean-right'));
    document.body.classList.toggle('fight-pump',fighting&&game.fightCue==='pump');
    $('sound').textContent=!sound?'声音 · 关':mixer.context?.state==='running'?'声音 · 开':'声音 · 点击开启';
    if ($('setup').open) {
      renderSetup(now);
    }
    const shown=cuePhase();
    if (lastPhase !== shown) {
      lastPhase=shown;
      document.body.dataset.phase=shown;
      if(shown==='caught' && !readUnlocked){
        readUnlocked=true;offerManual=game.method==='float';
        setReadMode('guided');lastPhase=shown;
      }
      if(shown!=='caught')offerManual=false;
      $('first-manual').hidden=!offerManual;
      $('status-badge').hidden=offerManual;
      document.body.classList.toggle('fishing-active', !['ready','caught','lost'].includes(game.phase));
      const [label,hint,sub,badge]=phases[shown];
      $('phase-label').textContent = label; $('hint').textContent = hint;
      $('subhint').textContent = game.phase === 'lost' ? game.reason : sub; $('status-badge').textContent = badge;
      $('cast').hidden = !['ready', 'caught', 'lost'].includes(game.phase);
      $('cast').innerHTML = game.phase === 'ready' ? '抛竿 <span>↗</span>' : '再赴一程 <span>↗</span>';
      $('pause').hidden = ['ready', 'caught', 'lost'].includes(game.phase);
      $('fight-hud').hidden = game.phase !== 'fight';
      $('bite').hidden = shown !== 'bite';
      if (shown === 'bite') {
        lcdTime = -Infinity;
        $('bite-title').textContent = T('咬钩了！立即扬竿','Fish on! Strike now');
        $('hint').textContent = T('现在扬竿！','Strike now!');
        $('subhint').textContent = motionMode() ? T('快速向上抬起 P1','Lift P1 quickly') : T('点「扬竿」/ 轻点水面或按空格','Tap Strike, click water, or press Space');
      }
      if (game.phase === 'ready') {
        $('hint').textContent = motionMode() ? T('向后带，再向前甩出鱼饵','Draw back and flick the bait forward') : T('点击 / 长按抛竿或海面蓄力抛竿','Tap or hold Cast / water to cast');
        $('subhint').textContent = motionMode() ? T('也可以按住 P1 上键蓄力，松开抛竿','Or hold the top key and release to cast') : game.method==='lure'?T('点「扬竿」抽饵，「收线」摇轮（键盘 空格 / R）','Tap Strike to twitch, hold Reel (or Space / R)'):game.biteAssist?T('咬钩时点「扬竿」、点海面或按空格','Tap Strike, tap water, or press Space on a bite'):T('观察浮漂，判断时机点「扬竿」或按空格','Read the float and tap Strike or Space');
      }
      $('fish-telemetry').hidden = game.phase !== 'fight';
      $('result').hidden = !['caught', 'lost'].includes(game.phase);
      if (game.phase === 'caught') {
        const stars = '★'.repeat(game.fish.difficulty || 1) + '☆'.repeat(5 - (game.fish.difficulty || 1));
        $('result').innerHTML = `<h2>${game.fish.name}</h2><strong>${game.fish.kg.toFixed(1)} <span>kg</span></strong><div class="catch-meta">${stars} · ${game.fish.archetypeLabel || ''}</div>`;
      } else if (game.phase === 'lost') { $('result').innerHTML = `<small>再来一竿</small><h2>${game.reason}</h2><p>${game.advice}</p>`; }
      if (game.caught.length > $('fish-log').childElementCount) {
        const fish = game.caught.at(-1);
        const weight = `${fish.kg.toFixed(1)} kg`;
        const row = document.createElement('li');
        const name = document.createElement('span');
        const mass = document.createElement('b');
        name.textContent = fish.name;
        mass.textContent = weight;
        row.append(name, mass);
        $('fish-log').prepend(row);
        $('catch-count').textContent = `${game.caught.length} 尾`;
        $('latest-catch').textContent = `${fish.name} · ${weight}`;
        $('latest-catch').classList.add('has-catch');
      }
    }
    if ($('touch-rig')) {
      const showRig = (mode === 'keyboard' || isTouchScreen) && !['ready', 'caught', 'lost'].includes(game.phase);
      $('touch-rig').hidden = !showRig;
      $('touch-left').hidden = $('touch-right').hidden = game.phase !== 'fight';
      $('touch-lift').classList.toggle('pulse-strike', shown === 'bite');
    }
    if (shown === 'bite') {
      const remaining = Math.max(0, game.biteWindow - game.phaseTime);
      $('bite-action').textContent = (motionMode() ? T('抬起 P1','Lift P1') : T('点扬竿 / 空格','Tap Strike / Space')) + '  ·  ' + remaining.toFixed(1) + ' s';
      $('bite-time').style.transform = 'scaleX(' + remaining/game.biteWindow + ')';
    }
    $('lift-bar').style.width = game.lift * 100 + '%'; $('lift-value').textContent = Math.round(4+game.lift * 76) + '°';
    const displayedRate=mode==='dual'&&motion.reel.fresh(now)?motion.reel.rate:mode==='single'?reelRate(now):game.reelRate;
    $('reel-bar').style.width = Math.min(100,displayedRate / 6 * 100) + '%'; $('reel-value').textContent = displayedRate.toFixed(1) + ' 圈/s';
    const efficiency = game.phase==='retrieving'||!game.cooperative?1:.125 + .875 * clamp((game.lift - .25) / .35, 0, 1);
    $('ratio').textContent = (efficiency*game.retrieveAssist).toFixed(efficiency>.98?0:2)+' ×';
    $('ratio-note').textContent = mode === 'keyboard' ? T('按住 R 收线，松开暂停。','Hold R to reel. Release to pause.') :
      mode === 'single' ? T('自动收线中，鱼冲刺时会放慢。','Auto reel slows when the fish runs.') :
      !game.cooperative ? T('左手摇动 P2 收线，停手即停。','Circle P2 to reel. Stop to pause.') :
      game.lift > .42 ? T('竿尖已抬高，收线更省力。','Rod raised for a faster retrieve.') : T('抬高竿尖，配合摇轮收线。','Raise the rod as you reel.');
    $('tension-bar').style.left = clamp(game.tension, 0, 1) * 100 + '%';
    $('tension-text').textContent = Math.round(game.tension * 100) + '%';
    $('distance').textContent = game.distance.toFixed(1); $('stamina-bar').style.width = game.stamina * 100 + '%';
    $('tension-text').classList.toggle('danger', game.tension > .84);
    $('species-name').textContent = game.fish.name; $('fish-action').textContent = game.fishAction;
    $('fish-pull').textContent = game.fishPull.toFixed(1) + ' N';
    $('drag-state').textContent = game.dragActive ? '泄力出线 ' + game.lineOutRate.toFixed(1) + ' m/s' : '线轮受控';
    $('drag-state').classList.toggle('danger', game.dragActive);
    $('payout').textContent = '累计出线 ' + game.lineOut.toFixed(1) + ' m / 冲刺 ' + game.dashCount + ' 次';
    $('performance').textContent = `${Math.round(scene.stats.fps)} FPS`;
    if(game.phase==='retrieving'){$('hint').textContent=game.lureProfile.name+' · '+game.lureAction;$('subhint').textContent=game.lureProfile.guide;$('status-badge').textContent=document.body.classList.contains('show-instruments')?'回收 '+game.distance.toFixed(0)+' m · 水深 '+game.lureDepth.toFixed(1)+' m':lureHints[game.lureProfile.id];$('ratio-note').textContent='随饵的节奏收回余线。中鱼后配合扬竿遛鱼。';}
    if (game.phase === 'fight') {
      const cue = game.fightCue;
      const hintMap = {
        jump: T('洗鳃！压低竿尖缓冲甩头', 'Head shake! Drop the rod tip'),
        reef: T('钻礁危险！立刻高扬竿锁头', 'Reef dive! Lift the rod high now'),
        pump: T('鱼已贴底！先抬竿泵起，再趁势收线', 'Hugging bottom! Pump the rod up, then reel'),
        'lean-left': T('鱼向右横切！向左压竿把鱼头掰回来', 'Running right! Lean the rod left to turn it'),
        'lean-right': T('鱼向左横切！向右压竿把鱼头掰回来', 'Running left! Lean the rod right to turn it'),
        danger: T('张力爆红！缓一缓或松一档泄力', 'Line critical! Ease off or lower drag'),
        run: T('泄力正在出线！稳住竿身，等它回气', 'Drag screaming! Hold steady until it tires'),
        reel: mode === 'single' ? T('稳住鱼竿，趁回气自动抢线', 'Hold steady, auto-reeling on recovery') : T('控竿摇轮，趁回气抢收余线', 'Reel steadily while it rests')
      };
      const badgeMap = {
        jump: T('洗鳃！压低竿尖 ↓', 'Head shake! Tip down ↓'),
        reef: T('钻礁！高扬竿锁头 ↑', 'Reef dive! Lift high ↑'),
        pump: T('贴底！抬竿泵起 ↑', 'Bottom lock! Pump up ↑'),
        'lean-left': T('← 向左压竿顶住', '← Lean rod left'),
        'lean-right': T('向右压竿顶住 →', 'Lean rod right →'),
        danger: T('张力爆红 · 松泄力！', 'Critical tension · Lower drag!'),
        run: T('泄力出线 ' + game.lineOutRate.toFixed(1) + ' m/s · 稳住', 'Drag ' + game.lineOutRate.toFixed(1) + ' m/s · Hold'),
        reel: game.pumpWindow > 0 ? T('泵竿成功！快收线', 'Good pump! Wind fast') : game.sweetSpot ? T('甜蜜张力 · 高效耗体', 'Sweet spot · Draining fast') : T('稳住节奏收线', 'Steady retrieve')
      };
      $('hint').textContent = hintMap[cue] || hintMap.reel;
      $('status-badge').textContent = badgeMap[cue] || badgeMap.reel;
      if ($('tension-note')) {
        $('tension-note').textContent = game.tension > .88 ? T('危险！松一档泄力或停手', 'Danger! Lower drag or pause')
          : game.sweetSpot ? T('甜蜜张力区 · 体力消耗加快', 'Sweet spot · Draining stamina fast')
          : T('点击 − / + 或按 [ ] 实时调泄力', 'Tap − / + or [ ] to adjust drag');
      }
      if (mode === 'single') {
        $('subhint').textContent = cue === 'reef' ? T('立刻抬高 P1，防止大鱼钻进礁缝磨断线。', 'Lift P1 high to keep it out of the reef.')
          : cue === 'jump' ? T('立刻放低 P1 竿尖，缓冲空中甩头。', 'Lower P1 tip to cushion the jump.')
          : cue === 'lean-left' || cue === 'lean-right' ? T('向反方向侧倾 P1 顶住鱼头，可更快消耗体力。', 'Tilt P1 opposite the run to turn the fish.')
          : game.tension >= .86 ? T('张力太高，已暂停收线；可轻按 P1 中键或点 − 松泄力。', 'Line tight — auto reel paused. Loosen drag or ease off.')
          : T('单柄自动收线，但需手动抬/压/左右顶竿应对鱼种习性。', 'Auto reel is on — lift, bow and lean P1 to counter the fish.');
      }
      syncDragUI();
    }
    $('rod-state').textContent = motionMode() ? 'P1 · '+statusText[padStatus('rod',now)] : '按住空格扬竿';
    $('reel-state').textContent = mode === 'dual' ? 'P2 · '+statusText[padStatus('reel',now)] : mode === 'single' ? T('单柄 · 自动收线','Single pad · Auto reel') : '按住 R 模拟摇轮';
    $('connection-note').textContent = mode === 'dual' ? '双卡模式需两台手柄持续在线；屏幕角度为归一化的扬竿幅度。' : mode === 'single' ? T('单柄自动收线。抬起后前甩，咬钩时扬竿。','Single pad auto reel. Lift and flick forward, then raise on a bite.') : '键鼠正在模拟双手动作；连接体感手柄可切换体感模式。';
    if(!$('setup').open)renderPad(now);
  }
  window.MotionRuntime?.manage({
    pause(){keys.clear();clearPointerInput();wheel=0;castHold=null;},
    resume(){lastTime=performance.now();},
    exit(){
      game.paused=true;keys.clear();clearPointerInput();castHold=null;
      gameClock.closeAudio(mixer.context);
      scene.lens?.dispose();scene.renderer?.dispose();
    }
  });
  function loop(now) {
    const frameMs = Math.max(0, now - lastTime), dt = Math.min(.05, frameMs / 1000); lastTime = now;
    let input = { lift: 0, reelRate: 0 };
    let waitingForFrames = false;
    if (!$('setup').open && !$('fish-catalog').open && !$('locations').open) {
      const liftOn = keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW') || pointerLift || now < tapStrikeUntil;
      const dragLift = lakeDrag ? lakeDrag.lift : 0;
      const keyLean = (keys.has('KeyD') || keys.has('ArrowRight') ? .85 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? .85 : 0);
      const screenLean = keyLean || pointerLean || (lakeDrag ? lakeDrag.lean : 0);
      const reelOn = keys.has('KeyR') || keys.has('KeyE') || keys.has('ShiftLeft') || keys.has('ShiftRight') || pointerReel || rightReel;
      const screenLift = Math.max(liftOn ? .80 : 0, dragLift);
      const screenReel = reelOn ? 1.48 : wheel;
      const screenStrike = screenStrikeSeq !== lastScreenStrikeSeq;
      lastScreenStrikeSeq = screenStrikeSeq;
      const hasScreenInput = screenLift > 0.02 || Math.abs(screenLean) > 0.02 || screenReel > 0.02 || screenStrike;
      if (mode === 'keyboard') {
        input = { lift: Math.max(.02, screenLift), lean: screenLean, reelRate: screenReel, strikeLift: screenLift, strike: screenStrike };
      } else {
        const fresh = motion.rod.fresh(now) && (!needsReel() || motion.reel.fresh(now));
        waitingForFrames = !fresh && !hasScreenInput;
        if (!fresh && !game.paused && !['ready','caught','lost'].includes(game.phase)) {
          const role = motion.rod.fresh(now) ? 'reel' : 'rod';
          if (motion[role].interrupted(now)) {
            trace(role, 'motion timeout');
            paused((role === 'rod' ? 'P1' : 'P2') + T(' 姿态数据暂停，请检查手柄。',' motion stopped. Check the controller.'));
          }
        }
        const padLift = fresh ? motion.rod.lift : 0;
        const padStrikeLift = fresh ? motion.rod.rawLift : 0;
        const padLean = fresh ? motion.rod.lean : 0;
        const padReel = fresh ? reelRate(now) : 0;
        const padStrike = fresh && (motion.rod.strikeSerial||0)!==lastStrikeSerial;
        input = {
          lift: Math.max(padLift, screenLift),
          lean: screenLean || padLean,
          reelRate: Math.max(padReel, screenReel),
          strikeLift: Math.max(padStrikeLift, screenLift),
          liftSpeed: fresh ? motion.rod.liftVelocity : (screenStrike ? 3.2 : 0),
          strike: padStrike || screenStrike
        };
        lastStrikeSerial=motion.rod.strikeSerial||0;
      }
      // Do not advance the bite clock or synthesize a downward movement on a brief gap.
      if (!waitingForFrames) game.step(dt, input);
    }
    wheel *= Math.exp(-dt * 6);
    const rodLive=motionMode() && motion.rod.fresh(now);
    const reelSteady=mode==='dual' && motion.reel.ready && now-motion.reel.lastGood<550;
    const livePreview=mode==='dual' ? (motion.reel.fresh(now) || reelSteady) : rodLive;
    const handRate=livePreview?(mode==='single'?reelRate(now):motion.reel.rate):input.reelRate||0;
    // Follow measured rotation, not the frame rate times a delayed speed
    // estimate. A dropped render must not permanently lose crank travel.
    if(mode==='dual' && livePreview && (!game.paused || $('setup').open)){
      reelOrigin??=visualTurns-motion.reel.reelTurns;
      const target=reelOrigin+motion.reel.reelTurns;
      visualTurns+=(target-visualTurns)*(1-Math.exp(-dt*55));
    }else{
      reelOrigin=null;
      if(!game.paused||$('setup').open)visualTurns+=handRate*dt;
    }
    drawReelPreview(now);
    drawGrip(now);
    const rendered={...game,castCharge:castHold?castCharge(now):null,handTurns:visualTurns,reelRate:handRate,lift:rodLive && !game.paused ? motion.rod.displayLift : game.lift};
    // The opaque setup poster covers the water. Keep BLE and audio live without drawing the sea underneath.
    if (!$('setup').open) scene.render(rendered, game.paused ? 0 : dt, frameMs);
    mixer.update(rendered, dt);
    if(castHold&&(!canPlay()||game.paused||$('setup').open||$('fish-catalog').open||$('locations').open))castHold=null;
    if (now - uiTime > 65) { renderUI(now);$('cast').textContent=castHold?'蓄力 '+Math.round(castCharge(now)*100)+'% · 松开抛竿':game.phase==='ready'?'长按抛竿 ↗':'再赴一程 ↗'; uiTime = now; }
    updatePads(now);
    gameClock.requestAnimationFrame(loop);
  }
  // Expose read-only diagnostics and protocol ingestion for repeatable integration tests.
  window.Lakeside = { game, motion, scene, mixer, pads, setMode, padLines, get mode() { return mode; } };
  // The setup dialog stays responsive when the rendering RAF is throttled/occluded.
  gameClock.setInterval(()=>{const now=performance.now();if($('setup').open)renderUI(now);updatePads(now);},500);
  addEventListener('sea-render-lost', () => paused('图形设备连接中断，请重新加载游戏。'));
  addEventListener('fish-asset-error', e => paused('海鱼模型加载失败：' + e.detail));
  setMode(MotionPadAccess.device(1) ? 'dual' : 'single'); $('setup').showModal(); document.activeElement?.blur?.(); gameClock.requestAnimationFrame(loop);
  // Reconnect pads this browser already trusts, without the chooser. Inside the zone the rod takes the arcade's pad.
  (async()=>{try{const known=await RigPad.known();for(const role of ['rod','reel']){if(RigPad.zone || role==='reel'&&!needsReel())continue;const device=known.find(d=>d.id===savedBindings[role]?.id);if(device&&pads[role].phase==='idle')pads[role].resume(device);}}catch(error){message('请点击连接手柄：'+error.message);}})();
})();
