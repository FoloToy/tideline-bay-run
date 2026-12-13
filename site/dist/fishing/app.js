(function () {
  'use strict';
  const gameClock = window.MotionRuntime || window;
  const { FishingGame, MotionInput, clamp } = Tide;
  const { RigPad } = window.FishingPad;
  const $ = id => document.getElementById(id);
  const en = !!window.MotionI18n?.isEn, T = (zh, english) => en ? english : zh;
  const game = new FishingGame(), scene = new LakeScene($('lake')), mixer = new FishingAudio();
  const motion = { rod: new MotionInput(), reel: new MotionInput({eitherDirection:true}) };
  const keys = new Set(), REEL_GESTURE = 'cone';
  let mode = 'keyboard', wheel = 0, lastTime = performance.now(), lastPhase = '', sound = true, uiTime = 0;
  let lastButton = 0, visualTurns=0, reelOrigin=null, lastStrikeSerial=0,rodCaptureTask=null;
  let castHold=null,lastPointerCast=-Infinity,lcdTime=0;
  const swing = new Tide.CastSwing(), practiceSwing = new Tide.CastSwing();
  let practice = null, preferSingle = false;
  let renderReelPose=null, previewStart=0, previewStop=-Infinity, previewBase=0;
  let demoSince=0;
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
      $('class-progress').value=clamp(value,0,1);
      const demo=$('rod-demo');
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
      const learning = reel.orbit.capturing;
      const progress = reel.reelProgress();
      return display('circle','reel',T('P2 · 转轮','P2 · Reel'),T('右手稳住，左手绕圈','Hold P1 still and circle P2'),
        !linked('reel')?T('连接第二台手柄，或选「只用 P1」。','Connect another pad or choose P1 only.'):
        progress>0 ? T('正在学习，保持同一方向画圈。','Keep circling in the same direction.') :
        learning ? T('现在拿 P2 朝收线方向画两三圈，不用按键。','Now circle P2 two or three times. No buttons needed.') :
        T('点校准 P2，朝同一方向画两三圈。','Calibrate P2, then circle twice in the same direction.'),
        progress);
    }
    if(task && !rod.recent(now)){
      return display(task.raised?'lift':'level',task.raised?'lift':'neutral',task.raised?'P1 · 02 / 02':'P1 · 01 / 02',
        T('等待手柄数据','Waiting for motion'), T('请保持连接，恢复后继续校准。','Keep the pad connected. Calibration resumes automatically.'),0);
    }
    if(task?.raised && rod.last){
      const dot=(rod.lastVector || rod.pendingRodNeutral).reduce((v,x,i)=>v+x*rod.pendingRodNeutral[i],0);
      const degrees=Math.round(Math.acos(clamp(dot,-1,1))*180/Math.PI);
      const hint=degrees<25?T('再抬高一点','Lift a little more'):degrees>95?T('稍微放低','Lower it a little'):T('保持这个角度，停一下','Hold that angle still');
      return display('lift','lift','P1 · 02 / 02',T('抬高竿尖约 45°','Raise the tip about 45°'),degrees+'°  ·  '+hint,degrees>=25 && degrees<=95 ? Math.min(rod.steadyProgress(),1-(task.after-now)/450) : 0);
    }
    const still=rod.recent(now) && rod.poseSamples.length>0;
    display('level','neutral','P1 · 01 / 02',T('挂绳孔朝前，平握','Lanyard end forwards'),
      !task?T('手柄当鱼竿，平握后点「校准 P1」。','Hold the pad level like a rod. Choose Calibrate P1.'):
      still?T('保持不动，等提示再抬竿。','Hold still until the cue.'):T('手还在动，稳住半秒。','Hold steady for a moment.'),
      task && still?Math.min(rod.steadyProgress(),1-(task.after-now)/700):0);
  }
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
  function canPlay() {
    const now = performance.now();
    const live = m => $('setup').open ? m.recent(now) : m.fresh(now);
    return !motionMode() || (!rodCaptureTask && linked('rod') && live(motion.rod)
      && motion.rod.rodCalibrated && (!needsReel() || (linked('reel') && live(motion.reel) && motion.reel.reelCalibrated)));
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
    lastButton = 0;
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
    $('lift-guide').textContent = motionMode() ? T('等提示亮起，向上抬竿', 'Lift on the strike cue') : T('等提示亮起，按空格','Press Space on the cue');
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
  // The reel fit belongs to the live P2 connection. Keep the circle geometry
  // only, never accumulated motion, phase, speed or a callback into this page.
  function rememberReel() {
    const channel = MotionPadAccess.channel(1);
    if (!channel || channel.device !== pads.reel.device) return;
    const m=motion.reel, source=m.reelSource;
    if (!source) return;
    const o=source==='crank' ? m.crank : source==='tilt' ? m.orbitFallback : m.orbit;
    const fit=source==='spin' ? {spinAxis:m.spinAxis} : {center:o.center,axes:o.axes,scale:o.scale,sign:o.sign};
    channel.reelGrip=JSON.stringify({source,sensor:m.reelSensor,fit});
  }
  function restoreReel(m, device) {
    const channel = MotionPadAccess.channel(1);
    if (!channel?.reelGrip || channel.device !== device) return;
    try {
      const {source,sensor,fit}=JSON.parse(channel.reelGrip);
      if (!['tip','tilt','crank','spin'].includes(source) || !fit || (sensor==='motion' && source==='tilt')) return;
      if (source==='spin') m.spinAxis=fit.spinAxis;
      else Object.assign(source==='crank' ? m.crank : source==='tilt' ? m.orbitFallback : m.orbit,fit,{calibrated:true});
      Object.assign(m,{reelSensor:sensor,reelSource:source,reelCalibrated:true});
    } catch (_) { delete channel.reelGrip; }
  }
  function bindMotion(role, device) {
    const m = motion[role];
    m.reset();
    if (role === 'reel') { previewStart=0;previewStop=-Infinity;reelOrigin=null; m.reelGesture = REEL_GESTURE; m.orbit.kind = 'cone'; restoreReel(m,device); }
    const stored = savedBindings[role];
    if(role==='rod'&&sameController(stored,device)&&stored.rodCalibrated&&[stored.neutral,stored.rodTangent].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)&&Math.hypot(...v)>.9&&Math.hypot(...v)<1.1)&&Math.abs(stored.neutral.reduce((sum,x,i)=>sum+x*stored.rodTangent[i],0))<.15&&stored.rodSpan>.3&&stored.rodSpan<2.8){Object.assign(motion.rod,{neutral:stored.neutral,rodTangent:stored.rodTangent,rodSpan:stored.rodSpan,rodCalibrated:true,rodNeutralCaptured:true});}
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
      motion[role].reset();
      if (role === 'rod') { cancelCalibration(); swing.reset(); lastButton = 0; castHold = null; }
      if (motionMode() && (role === 'rod' || needsReel()) && !['ready', 'caught', 'lost'].includes(game.phase)) {
        paused(T('手柄连接已中断。恢复后可继续这一竿。','Controller disconnected. Reconnect to continue this cast.'));
      }
    }
    if (link.phase === 'error' || link.phase === 'idle' && link.message && link.message !== '待配对') message(link.message);
    renderPad();
  }
  function padFrame(slot, frame) {
    const role = slot === 0 ? 'rod' : 'reel', m = motion[role], now = performance.now();
    const gap = now - m.received, wasReady = m.ready, reelWasCalibrated = m.reelCalibrated;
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
    if (role === 'reel' && m.reelCalibrated && !reelWasCalibrated) {
      rememberReel();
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
    if (document.hidden || MotionLessons.open){swing.reset();lastButton=m.buttons&4;return;}
    if (rodCaptureTask) { checkCalibration(now); swing.reset(); lastButton = m.buttons & 4; return; }
    if (!m.ready || gap >= 350) {
      swing.reset(); castHold = null;
      lastButton = m.buttons & 4;
      return;
    }
    // Consume edges per notification. A press and release may share one RAF.
    const down = m.buttons & 4, pressed = down && !lastButton, released = !down && lastButton;
    lastButton = down;
    if (document.hidden || $('fish-catalog').open || $('locations').open || !canPlay()) {
      swing.reset();
      return;
    }
    if ($('setup').open) {
      if (!pressed || !$('tuning').hidden) return;
      startFishing();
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
  function renderPad() {
    const chip = $('pad-chip'); if (!chip) return;
    const roles = needsReel() ? ['rod', 'reel'] : ['rod'], ready = roles.filter(linked).length;
    const busy = roles.some(r => ['connecting', 'reconnecting'].includes(pads[r].phase));
    const phase = ready === roles.length ? 'paired' : roles.some(r => pads[r].phase === 'reconnecting') ? 'reconnecting' : busy ? 'connecting' : 'idle';
    chip.dataset.phase = mode === 'keyboard' ? 'idle' : phase;
    chip.querySelector('span').textContent = mode === 'keyboard' ? '连接手柄' : phase === 'paired' ? (roles.length > 1 ? '2 只手柄已就绪' : '手柄已连接') : phase === 'reconnecting' ? '正在重连…' : busy ? '正在连接…' : roles.length > 1 ? ready + ' / 2 手柄' : '连接手柄';
  }
  $('pad-chip').onclick = () => { if (mode === 'keyboard') setMode('single'); openSetup(); };
  // Pad screen: three lines of at most 18 UTF-8 bytes (six Chinese characters).
  function padLines(role, now) {
    const fight = game.phase === 'fight', g = game;
    if (role === 'reel') {
      if (!motion.reel.recent(now)) return [T('转轮', 'REEL'), T('请平放一秒', 'LAY FLAT 1S'), ''];
      if (!motion.reel.reelCalibrated) return [T('转轮', 'REEL'), T('手腕画圈', 'CIRCLE WRIST'), T('自动学习', 'AUTO LEARN')];
      return [T('转轮', 'REEL'), motion.reel.rate.toFixed(1) + T(' 圈/秒', ' TURN/S'), fight ? T('张力 ', 'TENSION ') + Math.round(g.tension * 20) * 5 + '%' : T('摇轮就绪', 'READY')];
    }
    if (!motion.rod.recent(now)) return [T('鱼竿', 'ROD'), T('请平放一秒', 'LAY FLAT 1S'), ''];
    if (rodCaptureTask) return [T('校准鱼竿','CALIBRATE P1'), rodCaptureTask.raised ? T('抬高竿尖','LIFT TIP') : T('向前平握','HOLD LEVEL'),T('保持不动','HOLD STILL')];
    if (!motion.rod.rodCalibrated || $('setup').open) return [T('鱼竿', 'ROD'), motion.rod.rodCalibrated ? T('握姿已记录', 'GRIP SAVED') : T('电脑上校准', 'CALIBRATE ON PC'), T('中键 抛竿', 'MID KEY: CAST')];
    if (game.paused) return [T('暂停', 'PAUSED'), T('电脑上继续', 'RESUME ON PC'), ''];
    if (castHold) return [T('蓄力', 'CHARGE'), Math.round(clamp((now - castHold.start) / 1800, 0, 1) * 10) * 10 + '%', T('松开抛竿', 'RELEASE')];
    switch (g.phase) {
      case 'ready': return [T('听潮 · 钓鱼', 'TIDE FISHING'), T('后带再前甩', 'SWING & CAST'), mode === 'single' ? T('自动收线', 'AUTO REEL') : ''];
      case 'casting': return [T('抛竿', 'CAST'), T('饵入深蓝', 'LINE OUT'), ''];
      case 'retrieving': return [T('路亚', 'LURE'), T('收、抽、停', 'REEL TWITCH'), T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm'];
      case 'bite': return [T('鱼咬钩了！','FISH ON!'), T('现在扬竿','LIFT NOW'), T('向上抬！','LIFT THE TIP')];
      case 'waiting': case 'nibbling': return [T('观漂', 'WATCH FLOAT'), T('等待鱼讯', 'WAIT FOR BITE'), T('有口就扬竿', 'LIFT TO STRIKE')];
      case 'fight': return [T('张力 ', 'TENSION ') + Math.round(g.tension * 20) * 5 + '%', T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm', g.jump > .1 ? T('放低竿尖', 'ROD DOWN') : g.dragActive ? T('出线 稳住', 'DRAG: HOLD') : g.tension > .9 ? T('缓一缓', 'EASE OFF') : mode === 'single' ? T('自动收线', 'AUTO REEL') : T('摇轮收线', 'REEL IN')];
      case 'caught': return [T('鱼获', 'CAUGHT'), en ? 'NICE CATCH' : g.fish?.name || '', (g.fish?.kg || 0).toFixed(1) + ' kg'];
      default: return [T('跑鱼', 'LOST'), T('再来一竿', 'TRY AGAIN'), T('中键抛竿', 'MID KEY: CAST')];
    }
  }
  function updatePads(now) {
    if (now - lcdTime < 500) return;
    lcdTime = now;
    for (const role of ['rod', 'reel']) if (linked(role) && (role === 'rod' || needsReel())) pads[role].display(padLines(role, now));
  }
  function saveBindings(){if(pads.rod.device){const m=motion.rod,device=pads.rod.device,previous=savedBindings.rod;if(m.rodCalibrated||!previous?.rodCalibrated||!sameController(previous,device))savedBindings.rod={id:device.id,name:device.name,rodCalibrated:m.rodCalibrated,neutral:m.neutral,rodTangent:m.rodTangent,rodSpan:m.rodSpan};else savedBindings.rod={...previous,id:device.id,name:device.name};}savedBindings.mode=mode;try{localStorage.setItem(BINDINGS,JSON.stringify(savedBindings));}catch{}}
  function cancelCalibration() {
    rodCaptureTask = null;
    motion.rod.pendingRodNeutral = null;
    motion.rod.rodNeutralCaptured = motion.rod.rodCalibrated;
    message('');
  }
  function checkCalibration(now) {
    const task = rodCaptureTask, rod = motion.rod;
    if (!task || !$('setup').open || document.hidden || MotionLessons.open) return;
    if (now > task.deadline) {
      cancelCalibration();
      message(T('没能记住握姿。平握后重新校准。','Hold still and try calibrating again.'));
      return;
    }
    if (!rod.fresh(now) || now < task.after) return;
    // Require a stable span of real samples, not a burst of queued packets.
    if (rod.steadyProgress() < 1) return;
    if (task.raised) {
      const dot = rod.last.accel.reduce((v,x,i)=>v+x*rod.pendingRodNeutral[i],0);
      if (dot > Math.cos(25*Math.PI/180) || dot < -.1) return;
    }
    try { rod.captureRod(task.raised, true); }
    catch { return; } // still moving, keep sampling until the deadline
    if (!task.raised) {
      rod.poseSamples = [];
      rodCaptureTask = { raised:true, after:now+450, deadline:now+16000 };
    } else {
      rodCaptureTask = null;
      saveBindings();
      message(T('P1 已校准','P1 calibrated'));
    }
    renderSetup(now);
  }
  $('rod-neutral').onclick = () => {
    if (!motion.rod.recent(performance.now()) || rodCaptureTask) return;
    stopPractice();
    cancelCalibration();
    const now = performance.now();
    motion.rod.poseSamples = [];
    rodCaptureTask = { raised:false, after:now+700, deadline:now+16000 };
    renderSetup(now);
  };
  $('cancel-cal').onclick = cancelCalibration;
  $('reel-start').onclick = () => {
    stopPractice();
    const channel=MotionPadAccess.channel(1);
    if(channel && channel.device===pads.reel.device)delete channel.reelGrip;
    reelOrigin=null;
    previewStart=motion.reel.reelTurns;previewStop=-Infinity;
    motion.reel.beginReelCalibration(REEL_GESTURE);
    message(T('沿收线方向连续画圈，校准完成后就能开始。','Keep circling the reel until the start button appears.'));
    renderSetup(performance.now());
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
    if (rodCaptureTask) cancelCalibration();
    toggleTuning($('tuning').hidden);
  };
  $('restore-pad').onclick = () => { toggleTuning(false); openSetup(); };
  function recallRig(){game.phase='ready';game.phaseTime=0;game.paused=false;game.turns=0;game.spool=0;game.dragTurns=0;game.dragActive=false;game.reelRate=0;game.jump=0;game.floatDepth=0;game.floatSide=0;game.tension=.22;keys.clear();wheel=0;$('paused').hidden=true;lastPhase='';}
  $('lure-choice').innerHTML=FishingLures.LURES.map(l=>`<option value="${l.id}">${l.name}</option>`).join('');
  const methodControl=$('fishing-method');
  function showMethod(){const method=methodControl.value,lure=method==='lure';$('lure-field').hidden=!lure;
    $('lure-guide').textContent=lure?FishingLures.LURES.find(l=>l.id===$('lure-choice').value).guide:'观察漂相，等有效吃口再扬竿打口；试饵、停顿和离开也会出现。';}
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
  $('sound').onclick = () => { if(!sound||!mixer.context||mixer.context.state!=='running'){sound=true;mixer.setEnabled(true);armAudio();}else{sound=false;mixer.setEnabled(false);} };
  $('drag-setting').oninput = e => { game.dragN = Number(e.target.value); $('drag-value').textContent = game.dragN + ' N'; };
  $('volume-setting').oninput = e => mixer.setVolume(Number(e.target.value) / 100);
  $('sound-test').onclick=async()=>{sound=true;$('sound').textContent='声音 · 开';mixer.setEnabled(true);const ok=await mixer.start();if(!ok){$('audio-status').textContent='声音未启动：'+mixer.lastError;return;}mixer.previewWater();$('audio-status').textContent=mixer.loadErrors.length?'部分录音加载失败，请重新打开游戏。':'正在试听近岸浪水声；若听不到，请检查电脑的声音输出设备。';};
  $('drag-test').onclick=async()=>{sound=true;mixer.setEnabled(true);if(!await mixer.start()){$('audio-status').textContent='声音未启动：'+mixer.lastError;return;}$('audio-status').textContent=mixer.previewDrag()?'正在试听四秒连续卸力；强弱与实战的出线速度联动。':mixer.dragOmitted?'官网版不含卸力录音：该录音授权仅限非商业用途。':'卸力录音尚未准备好，请稍后重试。';};
  $('catalog').onclick = () => {
    if (!['ready','caught','lost'].includes(game.phase)) paused('图鉴关闭后点击继续。');
    $('catalog-grid').innerHTML=Tide.FISH.map(f=>`<button data-fish="${f.id}"${game.nextFishId===f.id?' class="selected"':''}><span class="species-color" style="background:${f.back}"></span><strong>${f.name}</strong><small>${f.kg} kg 级</small><span>${f.style}</span></button>`).join('');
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
    if (event.target.tagName === 'SUMMARY' && ['Space','Enter'].includes(code)) return;
    if (code === 'KeyP' || code === 'Escape') { if (!event.repeat) game.paused ? resume() : paused('准备好后继续。'); return; }
    if (mode !== 'keyboard') return;
    if (['Space', 'KeyR', 'Enter'].includes(code)) {
      event.preventDefault(); keys.add(code);
      if (code === 'Enter' && !event.repeat) beginCast('keyboard');
    }
  });
  window.addEventListener('keyup', event => {keys.delete(event.code);if(event.code==='Enter')releaseCast('keyboard');});
  $('lake').addEventListener('wheel', event => {
    if (mode === 'keyboard' && !$('setup').open && !$('fish-catalog').open && !$('locations').open && !game.paused) { event.preventDefault(); wheel = Math.min(3, wheel + Math.min(.5, Math.abs(event.deltaY) / 300)); }
  }, { passive: false });
  window.addEventListener('blur', () => {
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
    const ready = rod.recent(now) && rod.rodCalibrated && !rodCaptureTask;
    for (const role of ['rod','reel']) {
      const p = pads[role], m = motion[role], online = linked(role);
      const busy = ['connecting','reconnecting'].includes(p.phase);
      const button = $('connect-'+role);
      button.disabled = busy;
      button.hidden = online && !m.interrupted(now) && !!m.last;
      button.textContent = busy ? T('连接中…','Connecting…') : (online ? T('重新连接','Reconnect') :
        role === 'rod' ? T('连接 P1 鱼竿','Connect P1 rod') : T('连接 P2 转轮','Connect P2 reel'));
      $(role+'-device').textContent = online ? p.name + (!p.dual ? T(' · 请升级固件',' · Update firmware') :
        m.recent(now) ? T(' · 已连接',' · Connected') : T(' · 等待姿态数据',' · Waiting for motion')) : busy ? p.message : '';
    }
    $('rod-card').hidden = needsReel() && ready;
    $('reel-card').hidden = !needsReel() || !ready;
    $('rod-neutral').hidden = !linked('rod') || !rod.recent(now) || !!rodCaptureTask;
    $('rod-neutral').textContent = ready ? T('重新校准','Recalibrate') : T('校准 P1','Calibrate P1');
    $('rod-neutral').classList.toggle('play-primary',!ready);
    $('cancel-cal').hidden = !rodCaptureTask;
    $('add-reel').hidden = !ready || needsReel();
    $('add-reel').textContent=linked('reel')?T('使用已连接的 P2 转轮','Use connected P2 reel'):T('＋ 连接 P2 转轮','＋ Connect P2 reel');
    $('rod-cal-status').textContent = !linked('rod') ? T('手柄首页打开「体感手柄」，选择对应的 Passport 设备。','Open Gamepad on your device, then choose its Passport name.')
      : !rod.recent(now) ? T('请把手柄平放一秒，等体感就绪。','Lay the controller flat for a second.')
      : rodCaptureTask ? (rodCaptureTask.raised ? T('② 抬高竿尖约 45°，停一下。','② Raise the tip about 45° and hold.') : T('① 向前平握，保持不动。','① Hold the rod level and still.'))
      : ready ? T('单柄会自动收线。可直接开始，或连接 P2 手动摇轮。','Auto reel is on. Start now or add P2 to reel by hand.')
      : T('点击校准，向前平握，再跟提示抬起竿尖。','Start calibration. Hold level, then lift when prompted.');
    $('reel-start').hidden = !reel.recent(now);
    $('reel-start').classList.toggle('play-primary', !reel.reelCalibrated);
    $('reel-start').textContent = reel.reelCalibrated ? T('重新校准','Recalibrate') :
      reel.orbit.capturing ? T('重新开始校准','Restart calibration') : T('校准 P2','Calibrate P2');
    $('reel-cal-status').textContent = !reel.recent(now) ? T('鱼竿已就绪。用另一只手柄当转轮。','Rod ready. Use a second controller for the reel.')
      : reel.reelCalibrated ? (reel.fresh(now) && reel.rate>.04 ?
        T('收线中 · ','Reeling · ')+reel.rate.toFixed(1)+T(' 圈/秒',' turns/s') : T('转轮已校准 · 顺逆都能收线，停手即停。','Ready · Circle either way. Stop to pause.'))
        : T('左手或右手都可以。按习惯朝同一方向画两三圈。','Use either hand. Circle two or three times in your preferred direction.');
    showClass(now,ready);
    $('start').hidden = !canPlay();
    $('start').textContent = game.paused ? T('继续钓鱼','Resume') : T('开始钓鱼','Start fishing');
  }
  function renderUI(now) {
    document.body.classList.toggle('line-danger',game.phase==='fight'&&game.tension>.9);
    $('sound').textContent=!sound?'声音 · 关':mixer.context?.state==='running'?'声音 · 开':'声音 · 点击开启';
    if ($('setup').open) {
      checkCalibration(now);
      renderSetup(now);
    }
    if (lastPhase !== game.phase) {
      lastPhase = game.phase;
      document.body.dataset.phase=game.phase;
      document.body.classList.toggle('fishing-active', !['ready','caught','lost'].includes(game.phase));
      const [label,hint,sub,badge]=phases[game.phase];
      $('phase-label').textContent = label; $('hint').textContent = hint;
      $('subhint').textContent = game.phase === 'lost' ? game.reason : sub; $('status-badge').textContent = badge;
      $('cast').hidden = !['ready', 'caught', 'lost'].includes(game.phase);
      $('cast').innerHTML = game.phase === 'ready' ? '抛竿 <span>↗</span>' : '再赴一程 <span>↗</span>';
      $('pause').hidden = ['ready', 'caught', 'lost'].includes(game.phase);
      $('fight-hud').hidden = game.phase !== 'fight';
      $('bite').hidden = game.phase !== 'bite';
      if (game.phase === 'bite') {
        lcdTime = -Infinity;
        $('bite-title').textContent = T('咬钩了！立即扬竿','Fish on! Strike now');
        $('hint').textContent = T('现在扬竿！','Strike now!');
        $('subhint').textContent = motionMode() ? T('快速向上抬起 P1','Lift P1 quickly') : T('按空格扬竿','Press Space');
      }
      if (game.phase === 'ready') {
        $('hint').textContent = motionMode() ? T('向后带，再向前甩出鱼饵','Draw back and flick the bait forward') : T('按住回车蓄力，松开抛竿','Hold Enter, release to cast');
        $('subhint').textContent = motionMode() ? T('也可以按住 P1 中键蓄力，松开抛竿','Or hold the middle key and release to cast') : T('看到咬钩提示后按空格','Press Space on the strike cue');
      }
      $('fish-telemetry').hidden = game.phase !== 'fight';
      $('result').hidden = !['caught', 'lost'].includes(game.phase);
      if (game.phase === 'caught') {
        $('result').innerHTML = `<h2>${game.fish.name}</h2><strong>${game.fish.kg.toFixed(1)} <span>kg</span></strong>`;
      } else if (game.phase === 'lost') { $('result').innerHTML = `<small>潮来潮往</small><h2>与它暂别</h2><p>${game.reason}</p>`; }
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
    if (game.phase === 'bite') {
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
    if(game.phase==='retrieving'){$('hint').textContent=game.lureProfile.name+' · '+game.lureAction;$('subhint').textContent=game.lureProfile.guide;$('status-badge').textContent=document.body.classList.contains('show-instruments')?'回收 '+game.distance.toFixed(0)+' m · 水深 '+game.lureDepth.toFixed(1)+' m':'随潮寻鱼';$('ratio-note').textContent='随饵的节奏收回余线。中鱼后配合扬竿遛鱼。';}
    if (game.phase === 'fight') {
      $('hint').textContent = game.jump > .1 ? '洗鳃！稍降竿尖，缓冲甩头' : game.dragActive ? '正在冲刺出线，稳住别硬拔' : '控竿摇轮，趁回气收线';
      $('status-badge').textContent = game.jump>.1?'放低竿尖':game.tension>.9?'缓一缓，线已绷紧':game.dragActive?'顺势放线':'慢收，稳住';
    }
    if (game.phase === 'fight' && mode === 'single' && game.jump <= .1 && !game.dragActive && game.tension < .9) {
      $('hint').textContent = T('已上钩 · 稳住鱼竿，自动收线','Fish on · Hold steady, auto reeling');
    }
    if (mode === 'single' && game.phase === 'fight') {
      $('subhint').textContent = game.tension >= .86 ? T('线绷紧了，暂停收线，稍降竿尖。','Line tight. Lower the tip to resume reeling.') : T('不用按键，鱼冲刺时会自动放慢。','Hands-free reeling slows down during a run.');
    }
    $('rod-state').textContent = motionMode() ? (motion.rod.fresh(now) ? (motion.rod.rodCalibrated ? '体感在线 · 已校准' : '体感在线 · 待动作校准') : '等待体感数据') : '按住空格扬竿';
    $('reel-state').textContent = mode === 'dual' ? (motion.reel.fresh(now) ? (motion.reel.reelCalibrated ? '体感在线 · 已适应握姿' : '体感在线 · 摇轮自动适应') : '等待体感数据') : mode === 'single' ? T('单柄 · 自动收线','Single pad · Auto reel') : '按住 R 模拟摇轮';
    $('connection-note').textContent = mode === 'dual' ? '双卡模式需两台手柄持续在线；屏幕角度为校准后的归一化扬竿值。' : mode === 'single' ? T('单柄自动收线。抬起后前甩，咬钩时扬竿。','Single pad auto reel. Lift and flick forward, then raise on the bite cue.') : '键鼠正在模拟双手动作；连接体感手柄可切换体感模式。';
    renderPad();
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
      if (mode === 'keyboard') input = { lift: keys.has('Space') ? .76 : .02, reelRate: keys.has('KeyR') ? 1.4 : wheel };
      else {
        const fresh = motion.rod.fresh(now) && (!needsReel() || motion.reel.fresh(now));
        waitingForFrames = !fresh;
        if (!fresh && !game.paused && !['ready','caught','lost'].includes(game.phase)) {
          const role = motion.rod.fresh(now) ? 'reel' : 'rod';
          if (motion[role].interrupted(now)) {
            trace(role, 'motion timeout');
            paused((role === 'rod' ? 'P1' : 'P2') + T(' 姿态数据暂停，请检查手柄。',' motion stopped. Check the controller.'));
          }
        }
        input = { lift: fresh ? motion.rod.lift : 0, reelRate: fresh ? reelRate(now) : 0,strikeLift:fresh?motion.rod.rawLift:0,liftSpeed:fresh?motion.rod.liftVelocity:0,strike:fresh&&(motion.rod.strikeSerial||0)!==lastStrikeSerial };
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
