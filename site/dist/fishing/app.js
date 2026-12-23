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
  let lastButton = 0, lastTopButton = 0, lastOkButton = true, visualTurns=0, reelOrigin=null, lastStrikeSerial=0,rodCaptureTask=null;
  let castHold=null,lastPointerCast=-Infinity,lcdTime=0;
  const swing = new Tide.CastSwing(), practiceSwing = new Tide.CastSwing();
  let practice = null, preferSingle = false;
  let renderReelPose=null, previewStart=0, previewStop=-Infinity, previewBase=0;
  let demoSince=0, drawRodPose=null, drawRodSide=null, liftDemoAt=0;
  let deferredClick=0;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  // The two poses are endpoints of the same side-on grip. Lift once
  // and stay up until the player confirms, instead of looping a cast.
  function gripDemo(host,raised,label,now) {
    const clip=raised?'grip-lift':'grip-level';
    if (host.dataset.clip!==clip) {
      host.dataset.clip=clip;
      drawRodPose=MotionLessons.mount(host,'rod',label);
      liftDemoAt=now;
      const mark=document.createElement('i');
      mark.className='rod-key';
      mark.setAttribute('aria-hidden','true');
      mark.textContent=T('中键','MID');
      const side=document.createElement('div');
      side.className='rod-side';
      side.dataset.label=T('侧面看','SIDE VIEW');
      drawRodSide=MotionLessons.mount(side,'rod-side',side.dataset.label);
      host.firstChild.append(mark,side);
    }
    const t=raised?(reducedMotion?1:clamp((now-liftDemoAt)/780,0,1)):0;
    const pose=t*t*(3-2*t);
    drawRodPose(pose);
    drawRodSide(pose);
    host.classList.toggle('raising',t>0 && t<1);
  }
  function showClass(now,ready) {
    const box=$('rod-class'), button=$('fish-drill'), rod=motion.rod, reel=motion.reel;
    const visible=motionMode() && linked('rod') && $('tuning').hidden;
    const p=practice, task=rodCaptureTask;
    button.hidden=!visible || !canPlay();
    button.textContent=p ? p.stage==='done'?T('再练一次','Practise again'):T('结束跟练','End practice'):T('跟练抛竿','Practise casting');
    const teachReel=ready && needsReel() && !task;
    const checkReel=teachReel && reel.reelCalibrated;
    box.hidden=!visible || (ready && !teachReel && !p);
    if(box.hidden)return;
    const display=(stage,key,step,action,hint,value)=>{
      box.dataset.stage=stage;
      for(const [id,text] of [['class-step',step],['class-action',action],['class-hint',hint]]){
        if($(id).textContent!==text)$(id).textContent=text;
      }
      const grip=stage==='level'||stage==='lift';
      $('class-progress').hidden=grip;
      $('class-progress').value=clamp(value,0,1);
      const demo=$('rod-demo');
      if(grip)return gripDemo(demo,stage==='lift',action,now);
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
    if(checkReel){
      const turns=Math.max(0,reel.reelTurns-previewStart);
      const title=turns>.02 ? turns.toFixed(1)+T(' 圈',' turns') : T('试试左手绕轮','Try the left reel');
      return display('wind','reel',previewStop===-Infinity ? T('P2 · 动作示范','P2 · DEMO') :
        T('P2 · 实时预览','P2 · LIVE'),title,
        T('右手稳住，左手侧握 P2，在鱼竿旁画圈。','Hold P1 still and circle P2 beside it.'),turns%1);
    }
    if(teachReel){
      if(reel.pendingFit)return display('settle','neutral',T('P2 · 转轮','P2 · Reel'),
        T('握稳 P2，恢复上次校准','Hold P2 still'),T('静止片刻即可，暂时不用画圈。','Stay still briefly to restore your previous grip.'),0);
      const learning = reel.orbit.capturing;
      const progress = reel.reelProgress();
      return display('circle','reel',T('P2 · 转轮','P2 · Reel'),T('右手稳住，左手绕圈','Hold P1 still and circle P2'),
        !linked('reel')?T('连接第二台手柄，或选「只用 P1」。','Connect another pad or choose P1 only.'):
        progress>0 ? T('正在学习，保持同一方向画圈。','Keep circling in the same direction.') :
        learning ? T('现在拿 P2 朝收线方向画两三圈，不用按键。','Now circle P2 two or three times. No buttons needed.') :
        T('点校准 P2，朝同一方向画两三圈。','Calibrate P2, then circle twice in the same direction.'),
        progress);
    }
    if(task?.raised) {
      return display('lift','rod',T('P1  ·  2 / 2   平握 ✓','P1  ·  2 / 2   LEVEL ✓'),
        T('抬起手柄前端','Lift the tip'),
        T('保持侧握，用手腕向上抬。','Keep the same grip and lift with your wrist.'),0);
    }
    display('level','rod','P1  ·  1 / 2',T('侧握，水平向前','Hold level on edge'),
      T('橙色按键朝自己，拇指搭在中键上。','Face the orange buttons toward you. Rest your thumb on the middle one.'),0);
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
    // Keep a completed setup visible across a single invalid packet. No stale
    // sample can confirm a pose, cast or move the rod.
    const betweenSamples = role==='rod' && $('setup').open && m.rodCalibrated &&
      !rodCaptureTask && !m.ready && now-m.lastGood < 150;
    if(!betweenSamples && (!m.fresh(now) || !m.ready))return 'waiting';
    if(role==='reel' && m.pendingFit)return 'settling';
    return (role==='rod'?m.rodCalibrated && !rodCaptureTask:m.reelCalibrated)?'ready':'calibrate';
  }
  function canPlay(now=performance.now()) {
    return !motionMode() || (padStatus('rod',now)==='ready' && (!needsReel() || padStatus('reel',now)==='ready'));
  }
  function resume() {
    if (!canPlay()) { $('pause-reason').textContent = needsReel() ? '请先恢复两台手柄连接并完成动作校准。' : '请先恢复手柄连接并完成鱼竿校准。'; return; }
    syncInputPose();
    game.paused = false; $('paused').hidden = true; lastTime = performance.now();
  }
  function syncInputPose(){swing.reset();lastStrikeSerial=motion.rod.strikeSerial;game.lastInputLift=motionMode()?motion.rod.rawLift:keys.has('Space')?.76:.02;}
  const MODE_LABEL = { keyboard: '键鼠试玩', single: '单卡体感', dual: '双卡体感' };
  function setMode(next, keepRod = false) {
    if(!MODE_LABEL[next])return;
    castHold=null;
    if (!keepRod) cancelCalibration();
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
  // Keep only validated geometry from a completed calibration, keyed by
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
    if (role==='rod' && sameController(stored,device) && Tide.RodCalibration.reusable(stored)) {
      const {neutral,rodTangent,rodSpan}=stored;
      Object.assign(m,{neutral,rodTangent,rodSpan,rodCalibrated:true,rodNeutralCaptured:true});
    }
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
        bindMotion(role, link.device);
        // A reel added from the shared toolbar should join an open setup.
        // Do not interrupt an active cast, a drill or an explicit solo choice.
        if (role === 'reel' && mode === 'single' && !preferSingle && !practice &&
            $('setup').open && !game.paused && RigPad.zone) setMode('dual', true);
      }
    } else if (link.boundId) {
      // A new link starts its sequence at zero even on a silent retry.
      link.boundId = null; stopPractice();
      if (role==='reel' && !rodCaptureTask) window.CalibrationVoice?.stop();
      motion[role].reset();
      if (role === 'rod') { link.returning=true; cancelCalibration(); swing.reset(); lastButton = 0; castHold = null; }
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
    const previousTurns=m.reelTurns;
    if (!m.ingest(frame, now)) return;
    if (slot===0 && m.rebased && motionMode() && !$('setup').open) {
      game.syncRod(m.rawLift);
      swing.reset();
      lastStrikeSerial=m.strikeSerial;
    }
    if (slot===1 && $('setup').open && m.reelCalibrated && m.reelTurns>previousTurns) {
      if (now-previewStop>1350) previewStart=previousTurns;
      // Hand control starts at the current demo angle, never frame zero.
      if (previewStop===-Infinity) previewBase=visualTurns-demoTurns(now);
      previewStop=now;
    }
    if (gap >= 350 || wasReady !== m.ready) {
      trace(role, (m.ready ? 'motion' : 'invalid') + (Number.isFinite(gap) ? ' · gap ' + Math.round(gap) + ' ms' : ''));
    }
    if(role==='reel' && reelWasCalibrated && !m.reelCalibrated && needsReel() && !$('setup').open){
      paused(T('P2 传感模式已变化，请打开装备重新校准。','P2 sensor mode changed. Open settings to recalibrate.'));
    }
    if (role === 'reel' && m.reelCalibrated && !reelWasCalibrated) {
      m.finishReelCalibration();
      rememberReel();
      if ($('setup').open && !rodCaptureTask) window.CalibrationVoice?.say('ready',sound);
      if ($('setup').open) message(T('P2 已校准','P2 calibrated'));
      renderSetup(now);
    }
    if (!m.ready && m.recent(now)) return;
    if (practice && $('setup').open) {
      practise(slot,frame,now,gap);
      if(slot===0)lastButton=m.buttons&4;
      return;
    }
    if (slot !== 0 || !motionMode()) return;
    // Read the actual middle key (bit 2 after FrameSynth), including
    // press/release pairs delivered within one animation frame. A packet
    // with no usable pose is not a release.
    if (!m.ready) { swing.reset();castHold=null;return; }
    const down=m.buttons & 4, pressed=down && !lastButton, released=!down && lastButton;
    lastButton=down;
    // The bottom key confirms menus and grip steps; it never casts.
    const okDown=!!((frame?.keys ?? 0) & 4), okPressed=okDown && !lastOkButton;
    lastOkButton=okDown;
    const topDown=m.buttons & 1, topPressed=topDown && !lastTopButton;
    lastTopButton=topDown;
    // A short tap can arrive together with the very first pose, before
    // the first paint. Accept it on release, never from a held key on
    // reconnect or after a gap in an existing stream.
    ensureCalibration();
    if (document.hidden || MotionLessons.open || now-previousGood>=350) {
      if (rodCaptureTask) {
        rodCaptureTask.pending=null;
        deferredClick=0;
        rodCaptureTask.openingTap=previousGood===-Infinity && down && !document.hidden &&
          !MotionLessons.open && !pads.rod.returning ? now : null;
      }
      swing.reset();castHold=null;
      return;
    }
    if (rodCaptureTask) {
      const opening=rodCaptureTask.openingTap;
      const tapped=released && opening!=null && now-opening<650;
      if (!down) rodCaptureTask.openingTap=null;
      checkCalibration(now,pressed || okPressed || tapped || deferredClick>now);
      deferredClick=0;
      swing.reset();
      return;
    }
    if (document.hidden || $('fish-catalog').open || $('locations').open || !canPlay()) {
      swing.reset();
      return;
    }
    if ($('setup').open) {
      if (!(pressed || okPressed) || !$('tuning').hidden) return;
      startFishing();
      return; // starting and casting need separate presses
    }
    if (game.phase === 'fight' && !game.paused && topPressed) {
      stepDrag(game.tension > .76 || game.dragActive ? -1 : (game.dragGear >= 4 ? -4 : 1));
      lcdTime = -Infinity;
      return;
    }
    if (game.paused || !['ready','caught','lost'].includes(game.phase)) { swing.reset(); return; }
    if (pressed) beginCast('motion', now);
    if (released) releaseCast('motion', now);
    if (!down && !released && !castHold) {
      const power = swing.push(m.rawLift, now, frame);
      if (power) performCast(power, true);
    } else swing.reset();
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
    waiting:T('等数据','Waiting'),settling:T('请静止','Hold still'),calibrate:T('待校准','Calibrate'),ready:T('就绪','Ready')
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
      if (motion.reel.pendingFit) return [T('转轮','REEL'),T('握稳手柄','HOLD STILL'),T('恢复握姿','RESTORE GRIP')];
      if (!motion.reel.reelCalibrated) return [T('转轮', 'REEL'), T('手腕画圈', 'CIRCLE WRIST'), T('自动学习', 'AUTO LEARN')];
      return [T('转轮', 'REEL'), motion.reel.rate.toFixed(1) + T(' 圈/秒', ' TURN/S'), fight ? T('张力 ', 'TENSION ') + Math.round(g.tension * 20) * 5 + '%' : T('摇轮就绪', 'READY')];
    }
    if (!motion.rod.recent(now)) return [T('鱼竿','ROD'),T('等待数据','WAITING'),T('握稳手柄','HOLD STILL')];
    if (rodCaptureTask && $('setup').open && $('tuning').hidden) {
      const cue=rodCaptureTask.cue(motion.rod);
      const heading=rodCaptureTask.raised?T('2/2 抬竿','2/2 LIFT TIP'):T('1/2 平握','1/2 LEVEL');
      if (cue==='record') return [heading,T('正在记录','RECORDING'),T('握稳一下','HOLD STILL')];
      if (cue==='edge') return [heading,T('屏幕朝侧面','SCREEN SIDEWAYS'),T('按键朝自己','KEYS TOWARD YOU')];
      if (cue==='level') return [heading,T('长边放平','KEEP LEVEL'),T('前端向前','POINT AHEAD')];
      if (cue==='high') return [heading,T('稍微放低','LOWER A BIT'),T('保持侧握','KEEP ON EDGE')];
      if (cue==='lift') return [heading,T('抬起前端','LIFT THE TIP'),T('保持侧握','KEEP ON EDGE')];
      if (cue==='wait') return [heading,T('等待数据','WAITING'),T('握稳手柄','HOLD STILL')];
      return [heading,cue==='retry'?T('握稳后重试','HOLD STILL'):T('姿势合适','GOOD POSITION'),
        T('按中键确认','TAP MIDDLE')];
    }
    if (!motion.rod.rodCalibrated || $('setup').open) return [T('鱼竿','ROD'), motion.rod.rodCalibrated ? T('握姿已记录','GRIP SAVED') : T('等待校准','CALIBRATE'), canPlay()?T('下键开始','BOTTOM: START'):T('看屏幕提示','SEE SCREEN')];
    if (game.paused) return [T('暂停', 'PAUSED'), T('电脑上继续', 'RESUME ON PC'), ''];
    if (castHold) return [T('蓄力', 'CHARGE'), Math.round(clamp((now - castHold.start) / 1800, 0, 1) * 10) * 10 + '%', T('松开抛竿', 'RELEASE')];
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
      default: return [T('跑鱼', 'LOST'), T('再来一竿', 'TRY AGAIN'), T('中键抛竿', 'MID KEY: CAST')];
    }
  }
  function updatePads(now) {
    if (now - lcdTime < 500) return;
    lcdTime = now;
    for (const role of ['rod', 'reel']) if (linked(role) && (role === 'rod' || needsReel())) pads[role].display(padLines(role, now));
  }
  function saveBindings() {
    const {device}=pads.rod, m=motion.rod, previous=savedBindings.rod;
    if (device) {
      const {id,name}=device;
      // Leave the last complete grip intact until both new poses succeed.
      if (m.rodCalibrated || !previous?.rodCalibrated || !sameController(previous,device)) {
        savedBindings.rod={id,name,rodCalibrated:m.rodCalibrated,neutral:m.neutral,rodTangent:m.rodTangent,rodSpan:m.rodSpan};
      } else savedBindings.rod={...previous,id,name};
    }
    savedBindings.mode=mode;
    try { localStorage.setItem(BINDINGS,JSON.stringify(savedBindings)); } catch {}
  }
  function cancelCalibration() {
    window.CalibrationVoice?.stop();
    rodCaptureTask=null;
    deferredClick=0;
    motion.rod.pendingRodNeutral=null;
    motion.rod.rodNeutralCaptured=motion.rod.rodCalibrated;
    message('');
  }
  function ensureCalibration() {
    if (!rodCaptureTask && !motion.rod.rodCalibrated && motionMode() && linked('rod') &&
        $('setup').open && $('tuning').hidden) beginCalibration();
  }
  function beginCalibration() {
    stopPractice();
    cancelCalibration();
    swing.reset(); castHold=null;
    rodCaptureTask=new Tide.RodCalibration();
    lastButton=motion.rod.buttons&4;
    lcdTime=-Infinity;
  }
  function checkCalibration(now,pressed) {
    const task=rodCaptureTask,rod=motion.rod;
    if (!task || !$('setup').open || !$('tuning').hidden || document.hidden || MotionLessons.open) return;
    const step=pressed?task.confirm(rod,now):task.update(rod,now);
    if (step==='done') {
      window.CalibrationVoice?.say('ready',sound);
      rodCaptureTask=null;
      saveBindings();
      message(T('✓ P1 鱼竿已校准','✓ P1 rod calibrated'));
    }
    if (step || pressed) {
      lcdTime=-Infinity;
      renderSetup(now);
    }
  }
  function restartRod() {
    beginCalibration();
    renderSetup(performance.now());
  }
  $('rod-neutral').onclick=()=>{
    const now=performance.now();
    if (!motion.rod.recent(now)) return;
    if (!rodCaptureTask) return restartRod();
    // An occasional invalid notification must not eat a click on OK.
    if (!motion.rod.fresh(now)) deferredClick=now+230;
    else checkCalibration(now,true);
  };
  $('cancel-cal').onclick=()=>{cancelCalibration();renderSetup(performance.now());};
  $('recalibrate-rod').onclick=restartRod;
  $('reel-start').onclick = () => {
    stopPractice();
    // Retry with a clean estimator. Keep the last good fit until success.
    reelOrigin=null;
    previewStart=motion.reel.reelTurns;previewStop=-Infinity;
    motion.reel.beginReelCalibration(REEL_GESTURE);
    window.CalibrationVoice?.say('reel',sound);
    message(T('沿收线方向连续画圈，校准完成后就能开始。','Keep circling the reel until the start button appears.'));
    renderSetup(performance.now());
  };
  $('restore-reel').onclick=()=>{
    const m=motion.reel,saved=savedReel(pads.reel.device);
    if(!saved || saved.sensor!==m.reelSensor || !m.queueReelFit(saved))return;
    stopPractice();previewStart=m.reelTurns;previewStop=-Infinity;reelOrigin=null;
    message('');renderSetup(performance.now());
  };
  $('add-reel').onclick = () => { preferSingle = false; setMode('dual'); if(!linked('reel'))connect('reel'); };
  $('skip-reel').onclick = () => { preferSingle = true; setMode('single'); saveBindings(); };
  document.querySelectorAll('.mode-tabs [data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); saveBindings(); });
  function toggleTuning(open) {
    if(open) window.CalibrationVoice?.stop();
    $('tuning').hidden = !open;
    $('quick-setup').hidden = open;
    $('more-settings').setAttribute('aria-expanded',String(open));
    $('more-settings').textContent = open ? T('返回手柄','Controllers') : T('更多设置','Settings');
    $('setup').scrollTop = 0;
  }
  $('more-settings').onclick = () => {
    stopPractice();
    // Inspecting tackle settings should not discard the confirmed level.
    if (rodCaptureTask) {
      rodCaptureTask.pending=null;
      rodCaptureTask.openingTap=null;
      deferredClick=0;
    }
    toggleTuning($('tuning').hidden);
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
    if (!$('setup').open) $('setup').showModal();
  }
  $('settings').onclick = openSetup;
  $('setup').addEventListener('close',()=>{stopPractice();cancelCalibration();toggleTuning(false);mixer.stopDragPreview();});
  $('hud-toggle').onclick=()=>{const visible=document.body.classList.toggle('show-instruments');$('hud-toggle').setAttribute('aria-pressed',String(visible));$('hud-toggle').textContent=visible?'收起参数':'参数';};
  $('close-setup').onclick = () => $('setup').close();
  function startFishing() {
    if (!canPlay()) { message(needsReel() ? T('请先连接并校准 P1 和 P2。','Connect and calibrate both controllers.') : T('请先连接并校准 P1。','Connect and calibrate P1.')); return; }
    if(game.method!==$('fishing-method').value||game.lureId!==$('lure-choice').value){recallRig();game.method=$('fishing-method').value;game.lureId=$('lure-choice').value;}
    game.cooperative=$('retrieve-style').value==='cooperative';syncInputPose();game.paused=false;$('paused').hidden=true;
    armAudio(); $('setup').close();
  }
  $('start').onclick = startFishing;
  function performCast(power=null, thrown=false) {
    if (!canPlay()) { openSetup(); message(needsReel() ? '先连接两台手柄并完成校准。' : '先连接手柄并完成鱼竿校准。'); return; }
    if (game.cast(power)) { game.thrown = thrown; syncInputPose(); window.MotionGames?.recordPlay?.(); armAudio(); }
  }
  function beginCast(source,now=performance.now()){
    if(castHold||game.paused||!canPlay()||!['ready','caught','lost'].includes(game.phase)||$('setup').open||$('fish-catalog').open||$('locations').open)return;
    castHold={source,start:now};armAudio();
  }
  function releaseCast(source,now=performance.now()){
    if(castHold?.source!==source)return;
    const power=clamp((now-castHold.start)/1800,0,1);castHold=null;
    if(!game.paused&&canPlay()&&!$('setup').open&&!$('fish-catalog').open&&!$('locations').open)performCast(power);
  }
  $('cast').onclick = () => {if(performance.now()-lastPointerCast>500)performCast();};
  $('cast').addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();$('cast').setPointerCapture(event.pointerId);beginCast('pointer');});
  $('cast').addEventListener('pointerup',event=>{event.preventDefault();lastPointerCast=performance.now();releaseCast('pointer');});
  $('cast').addEventListener('pointercancel',()=>{castHold=null;});
  $('pause').onclick = () => paused('准备好后继续。'); $('resume').onclick = resume;
  $('sound').onclick = () => { if(!sound||!mixer.context||mixer.context.state!=='running'){sound=true;mixer.setEnabled(true);armAudio();}else{sound=false;window.CalibrationVoice?.stop();mixer.setEnabled(false);} };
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
    if (mode !== 'keyboard') return;
    if (['Space', 'KeyR', 'Enter', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault(); keys.add(code);
      if (code === 'Enter' && !event.repeat) beginCast('keyboard');
    }
  });
  window.addEventListener('keyup', event => {keys.delete(event.code);if(event.code==='Enter')releaseCast('keyboard');});
  $('lake').addEventListener('wheel', event => {
    if (mode === 'keyboard' && !$('setup').open && !$('fish-catalog').open && !$('locations').open && !game.paused) { event.preventDefault(); wheel = Math.min(3, wheel + Math.min(.5, Math.abs(event.deltaY) / 300)); }
  }, { passive: false });
  window.addEventListener('blur', () => {
    if (window.MotionRuntime?.running === false) return;
    castHold=null;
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
    const rod = motion.rod, reel = motion.reel;
    ensureCalibration();
    const task=rodCaptureTask, lifted=task?.raised;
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
    const cue=task && rod.recent(now) ? task.cue(rod) : 'wait';
    if (task && $('setup').open && $('tuning').hidden) {
      // A brief wobble during the press must not interrupt a spoken instruction.
      const pose = cue==='wait' || cue==='record' ? null :
        ({edge:'rod-edge', high:'rod-lower', retry:'rod-retry'})[cue] || (lifted?'rod-lift':'rod-level');
      if (task.prompt!==pose) { task.prompt=pose; task.promptSince=now; }
      if (cue==='wait') window.CalibrationVoice?.stop();
      if (pose && now-task.promptSince>=220) window.CalibrationVoice?.say(pose,sound);
    }
    $('rod-steps').hidden=!task || !$('tuning').hidden;
    if (task && $('step-lift').getAttribute('aria-current')!==(lifted?'step':'false')) {
      $('step-level').textContent=(lifted?'✓  ':'1  ')+T('平握','Level');
      $('step-lift').textContent='2  '+T('抬竿','Lift');
      $('step-level').setAttribute('aria-current',lifted?'false':'step');
      $('step-lift').setAttribute('aria-current',lifted?'step':'false');
    }
    $('rod-neutral').hidden=!linked('rod') || (!ready && (!task || cue==='wait'));
    const confirmLabel=ready ? T('重新校准 P1','Recalibrate P1')
      : cue==='record' ? T('正在记录…','Recording…')
      : cue==='edge' ? T('侧握后按中键','Turn onto edge, then tap middle')
      : cue==='level' ? T('平握后按中键','Hold level, then tap middle')
      : cue==='high' ? T('放低后按中键','Lower slightly, then tap middle')
      : cue==='lift' ? T('抬起后按中键','Lift, then tap middle')
      : lifted ? T('再按中键确认抬竿','Tap middle again to confirm')
      : T('按中键确认平握','Tap middle to confirm level');
    if ($('rod-neutral').textContent!==confirmLabel) $('rod-neutral').textContent=confirmLabel;
    $('rod-neutral').classList.toggle('play-primary',!ready);
    $('rod-neutral').disabled=cue==='record';
    $('recalibrate-rod').hidden=!needsReel() || !ready;
    $('recalibrate-rod').textContent=T('重新校准 P1','Recalibrate P1');
    $('cancel-cal').hidden=!task || (!rod.rodCalibrated && !lifted);
    $('cancel-cal').textContent=rod.rodCalibrated?T('取消校准','Cancel'):T('重新平握','Redo level');
    $('add-reel').hidden = !ready || needsReel();
    $('add-reel').textContent=linked('reel')?T('使用已连接的 P2 转轮','Use connected P2 reel'):T('＋ 连接 P2 转轮','＋ Connect P2 reel');
    const status=!linked('rod') ? T('手柄首页打开「体感手柄」，选择对应的 Passport 设备。','Open Gamepad on your device, then choose its Passport name.')
      : ready ? T('单柄会自动收线。可直接开始，或连接 P2 手动摇轮。','Auto reel is on. Start now or add P2 to reel by hand.')
      : cue==='wait' ? T('等待手柄数据，握稳 P1 片刻。','Waiting for motion. Hold P1 steady.')
      : cue==='edge' ? T('把手柄侧过来，屏幕朝侧面，橙色按键朝自己。','Turn P1 onto its edge. The screen faces sideways and the orange buttons face you.')
      : cue==='level' ? T('让前端和手腕一样高，手柄长边与地面平行。','Hold the long edge parallel to the floor.')
      : cue==='high' ? T('稍微放低前端，再按一下中键。','Lower the tip slightly and tap the middle button.')
      : cue==='lift' ? T('从平握的位置抬起前端，不要左右翻转。','Lift the front end without rolling your wrist sideways.')
      : cue==='record' ? T('握稳一下，正在记录这个姿势。','Hold still while we record your grip.')
      : cue==='retry' ? T('刚才手柄动了，握稳后再按一下中键。','Hold still and tap the middle button again.')
      : lifted ? T('高度合适，保持这个握姿。','Good height. Keep this grip.')
      : T('手柄长边保持水平，屏幕朝侧面。','Keep the long edge level and the screen facing sideways.');
    if($('rod-cal-status').textContent!==status)$('rod-cal-status').textContent=status;
    const saved=!reel.reelCalibrated && !reel.pendingFit && reel.recent(now) && savedReel(pads.reel.device);
    $('restore-reel').hidden=!saved || saved.sensor!==reel.reelSensor;
    $('restore-reel').textContent=T('沿用上次校准','Restore previous grip');
    $('reel-start').hidden = !reel.recent(now);
    $('reel-start').classList.toggle('play-primary', !reel.reelCalibrated);
    $('reel-start').textContent = reel.reelCalibrated ? T('重新校准','Recalibrate') :
      reel.orbit.capturing ? T('重新开始校准','Restart calibration') : T('校准 P2','Calibrate P2');
    $('reel-cal-status').textContent = !reel.recent(now) ? T('鱼竿已就绪。用另一只手柄当转轮。','Rod ready. Use a second controller for the reel.')
      : reel.pendingFit ? T('握稳 P2，静止片刻恢复上次校准。','Hold P2 still to restore the last calibration.')
      : reel.reelCalibrated ? (reel.fresh(now) && reel.rate>.04 ?
        T('收线中 · ','Reeling · ')+reel.rate.toFixed(1)+T(' 圈/秒',' turns/s') : T('转轮已校准 · 顺逆都能收线，停手即停。','Ready · Circle either way. Stop to pause.'))
        : T('左手或右手都可以。按习惯朝同一方向画两三圈。','Use either hand. Circle two or three times in your preferred direction.');
    showClass(now,ready);
    renderPad(now);
    $('start').hidden = !canPlay(now);
    $('start').textContent = game.paused ? T('继续钓鱼','Resume') : T('开始钓鱼','Start fishing');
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
        $('subhint').textContent = motionMode() ? T('快速向上抬起 P1','Lift P1 quickly') : T('按空格扬竿','Press Space');
      }
      if (game.phase === 'ready') {
        $('hint').textContent = motionMode() ? T('向后带，再向前甩出鱼饵','Draw back and flick the bait forward') : T('按住回车蓄力，松开抛竿','Hold Enter, release to cast');
        $('subhint').textContent = motionMode() ? T('也可以按住 P1 中键蓄力，松开抛竿','Or hold the middle key and release to cast') : game.method==='lure'?T('轻按空格短抽，按 R 收线','Tap Space to twitch and hold R to reel'):game.biteAssist?T('看到咬钩提示后按空格','Press Space on the strike cue'):T('观察浮漂，判断时机按空格','Read the float and press Space to strike');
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
    if (shown === 'bite') {
      const remaining = Math.max(0, game.biteWindow - game.phaseTime);
      $('bite-action').textContent = (motionMode() ? T('抬起 P1','Lift P1') : T('按空格','Press Space')) + '  ·  ' + remaining.toFixed(1) + ' s';
      $('bite-time').style.transform = 'scaleX(' + remaining/game.biteWindow + ')';
    }
    $('lift-bar').style.width = game.lift * 100 + '%'; $('lift-value').textContent = Math.round(4+game.lift * 76) + '°';
    const displayedRate=mode==='dual'&&motion.reel.fresh(now)?motion.reel.reelCalibrated?motion.reel.rate:motion.reel.previewRate||0:mode==='single'?reelRate(now):game.reelRate;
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
          : game.tension >= .86 ? T('张力太高，已暂停收线；可按 P1 上键或点 − 松泄力。', 'Line tight — auto reel paused. Loosen drag or ease off.')
          : T('单柄自动收线，但需手动抬/压/左右顶竿应对鱼种习性。', 'Auto reel is on — lift, bow and lean P1 to counter the fish.');
      }
      syncDragUI();
    }
    $('rod-state').textContent = motionMode() ? 'P1 · '+statusText[padStatus('rod',now)] : '按住空格扬竿';
    $('reel-state').textContent = mode === 'dual' ? 'P2 · '+statusText[padStatus('reel',now)] : mode === 'single' ? T('单柄 · 自动收线','Single pad · Auto reel') : '按住 R 模拟摇轮';
    $('connection-note').textContent = mode === 'dual' ? '双卡模式需两台手柄持续在线；屏幕角度为校准后的归一化扬竿值。' : mode === 'single' ? T('单柄自动收线。抬起后前甩，咬钩时扬竿。','Single pad auto reel. Lift and flick forward, then raise on a bite.') : '键鼠正在模拟双手动作；连接体感手柄可切换体感模式。';
    if(!$('setup').open)renderPad(now);
  }
  window.MotionRuntime?.manage({
    pause(){keys.clear();wheel=0;castHold=null;},
    resume(){lastTime=performance.now();},
    exit(){
      game.paused=true;keys.clear();castHold=null;
      gameClock.closeAudio(mixer.context);
      scene.lens?.dispose();scene.renderer?.dispose();
    }
  });
  function loop(now) {
    const frameMs = Math.max(0, now - lastTime), dt = Math.min(.05, frameMs / 1000); lastTime = now;
    let input = { lift: 0, reelRate: 0 };
    let waitingForFrames = false;
    if (!$('setup').open && !$('fish-catalog').open && !$('locations').open) {
      if (mode === 'keyboard') {
        const lean = (keys.has('KeyD') || keys.has('ArrowRight') ? .85 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? .85 : 0);
        input = { lift: keys.has('Space') ? .76 : .02, lean, reelRate: keys.has('KeyR') ? 1.4 : wheel };
      } else {
        const fresh = motion.rod.fresh(now) && (!needsReel() || motion.reel.fresh(now));
        waitingForFrames = !fresh;
        if (!fresh && !game.paused && !['ready','caught','lost'].includes(game.phase)) {
          const role = motion.rod.fresh(now) ? 'reel' : 'rod';
          if (motion[role].interrupted(now)) {
            trace(role, 'motion timeout');
            paused((role === 'rod' ? 'P1' : 'P2') + T(' 姿态数据暂停，请检查手柄。',' motion stopped. Check the controller.'));
          }
        }
        input = { lift: fresh ? motion.rod.lift : 0, lean: fresh ? motion.rod.lean : 0, reelRate: fresh ? reelRate(now) : 0,strikeLift:fresh?motion.rod.rawLift:0,liftSpeed:fresh?motion.rod.liftVelocity:0,strike:fresh&&(motion.rod.strikeSerial||0)!==lastStrikeSerial };
        lastStrikeSerial=motion.rod.strikeSerial||0;
      }
      // Do not advance the bite clock or synthesize a downward movement on a brief gap.
      if (!waitingForFrames) game.step(dt, input);
    }
    wheel *= Math.exp(-dt * 6);
    const rodLive=motionMode() && motion.rod.fresh(now);
    const livePreview=mode==='dual' ? motion.reel.fresh(now) : rodLive;
    const handRate=livePreview?(mode==='single'?reelRate(now):motion.reel.reelCalibrated?motion.reel.rate:motion.reel.previewRate||0):input.reelRate||0;
    // Follow measured rotation, not the frame rate times a delayed speed
    // estimate. A dropped render must not permanently lose crank travel.
    if(mode==='dual' && livePreview && motion.reel.reelCalibrated && (!game.paused || $('setup').open)){
      reelOrigin??=visualTurns-motion.reel.reelTurns;
      const target=reelOrigin+motion.reel.reelTurns;
      visualTurns+=(target-visualTurns)*(1-Math.exp(-dt*55));
    }else{
      reelOrigin=null;
      if(!game.paused||$('setup').open)visualTurns+=handRate*dt;
    }
    drawReelPreview(now);
    const rendered={...game,castCharge:castHold?clamp((now-castHold.start)/1800,0,1):null,handTurns:visualTurns,reelRate:handRate,lift:rodLive && motion.rod.rodCalibrated && !game.paused ? motion.rod.displayLift : game.lift};
    // The opaque setup poster covers the water. Keep BLE and audio live without drawing the sea underneath.
    if (!$('setup').open) scene.render(rendered, game.paused ? 0 : dt, frameMs);
    mixer.update(rendered, dt);
    if(castHold&&(!canPlay()||game.paused||$('setup').open||$('fish-catalog').open||$('locations').open))castHold=null;
    if (now - uiTime > 65) { renderUI(now);$('cast').textContent=castHold?'蓄力 '+Math.round(clamp((now-castHold.start)/1800,0,1)*100)+'% · 松开抛竿':game.phase==='ready'?'长按抛竿 ↗':'再赴一程 ↗'; uiTime = now; }
    updatePads(now);
    gameClock.requestAnimationFrame(loop);
  }
  // Expose read-only diagnostics and protocol ingestion for repeatable integration tests.
  window.Lakeside = { game, motion, scene, mixer, pads, setMode, padLines, get mode() { return mode; } };
  // Calibration remains responsive when the rendering RAF is throttled/occluded.
  gameClock.setInterval(()=>{const now=performance.now();if($('setup').open)renderUI(now);updatePads(now);},500);
  addEventListener('sea-render-lost', () => paused('图形设备连接中断，请重新加载游戏。'));
  addEventListener('fish-asset-error', e => paused('海鱼模型加载失败：' + e.detail));
  setMode(MotionPadAccess.device(1) ? 'dual' : 'single'); $('setup').showModal(); gameClock.requestAnimationFrame(loop);
  // Reconnect pads this browser already trusts, without the chooser. Inside the zone the rod takes the arcade's pad.
  (async()=>{try{const known=await RigPad.known();for(const role of ['rod','reel']){if(RigPad.zone || role==='reel'&&!needsReel())continue;const device=known.find(d=>d.id===savedBindings[role]?.id);if(device&&pads[role].phase==='idle')pads[role].resume(device);}}catch(error){message('请点击连接手柄：'+error.message);}})();
})();
