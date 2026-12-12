(function () {
  'use strict';
  const gameClock = window.MotionRuntime || window;
  const { FishingGame, MotionInput, clamp } = Tide;
  const { RigPad } = window.FishingPad;
  const $ = id => document.getElementById(id);
  const en = !!window.MotionI18n?.isEn, T = (zh, english) => en ? english : zh;
  const game = new FishingGame(), scene = new LakeScene($('lake')), mixer = new FishingAudio();
  const motion = { rod: new MotionInput(), reel: new MotionInput() };
  const keys = new Set(), REEL_GESTURE = 'cone', KEY_REEL_RATE = 1.4;
  let mode = 'keyboard', wheel = 0, lastTime = performance.now(), lastPhase = '', sound = true, uiTime = 0;
  let lastButton = 0, reelCapture = false, visualTurns=0, lastStrikeSerial=0,rodCaptureTask=null;
  let castHold=null,lastPointerCast=-Infinity,lcdTime=0;
  const BINDINGS='passport-fishing-bindings-v1';
  let savedBindings={};try{savedBindings=JSON.parse(localStorage.getItem(BINDINGS)||"{}");}catch{}
  function sameController(stored,device){return !!stored&&(stored.id===device.id||/^Passport-[0-9a-f]{4}$/i.test(device.name||'')&&stored.name===device.name);}
  const motionMode = () => mode !== 'keyboard', needsReel = () => mode === 'dual';
  const ROLE_NAME = { rod: '鱼竿', reel: '转轮' };
  const pads = {}, isUsed = slot => id => Object.values(pads).some(p => p.slot !== slot && p.device?.id === id);
  const linked = role => pads[role]?.phase === 'paired';
  function reelRate(now) {
    if (mode === 'single') return motion.rod.fresh(now) && motion.rod.buttons & 1 ? KEY_REEL_RATE : 0;
    return motion.reel.fresh(now) ? motion.reel.rate : 0;
  }
  function message(text) { $('setup-message').textContent = text; }
  function paused(reason) {
    castHold=null;
    game.paused = true; keys.clear(); wheel = 0;
    $('pause-reason').textContent = reason; $('paused').hidden = false;
  }
  function canPlay() {
    const now = performance.now();
    return !rodCaptureTask&&(!motionMode() || (motion.rod.fresh(now) && (!needsReel() || motion.reel.fresh(now)) && motion.rod.rodCalibrated));
  }
  function resume() {
    if (!canPlay()) { $('pause-reason').textContent = needsReel() ? '请先恢复两台手柄连接并完成动作校准。' : '请先恢复手柄连接并完成鱼竿校准。'; return; }
    syncInputPose();
    game.paused = false; $('paused').hidden = true; lastTime = performance.now();
  }
  function syncInputPose(){game.lastInputLift=motionMode()?motion.rod.rawLift:keys.has('Space')?.76:.02;}
  const MODE_LABEL = { keyboard: '键鼠试玩', single: '单卡体感', dual: '双卡体感' };
  function setMode(next) {
    if(!MODE_LABEL[next])return;
    castHold=null;
    mode = next; keys.clear(); wheel = 0;rodCaptureTask=null;
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('selected', b.dataset.mode === mode));
    $('keyboard-setup').hidden = mode !== 'keyboard';
    $('motion-setup').hidden = !motionMode();
    $('reel-card').hidden = mode !== 'dual';
    $('single-guide').hidden = mode !== 'single';
    $('motion-setup').classList.toggle('single', mode === 'single');
    $('mode-label').textContent = MODE_LABEL[mode];
    message(mode === 'dual' ? '连接两台手柄：鱼竿记录两个姿势，转轮自然画锥形圈会自动适应。' : mode === 'single' ? '一台手柄当鱼竿：记录两个姿势，按住上键收线，中键蓄力抛竿。' : '先用键鼠感受扬竿和收线的配合。');
    if (mode === 'single' && linked('reel')) pads.reel.close('单卡模式不需要转轮');
    renderPad();
  }
  async function armAudio() { const ready=await mixer.start();if(sound&&!ready)message('声音启动失败：'+mixer.lastError+'。请点击「试听音效」重试。'); }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#sound')&&sound&&mixer.context?.state!=='running')armAudio();},{capture:true});
  document.addEventListener('keydown',()=>{if(sound&&mixer.context?.state!=='running')armAudio();},{capture:true});
  // Both hands use the AI Passport gamepad (default firmware「体感手柄」, Passport-XXXX). The rod is P1 and
  // borrows the arcade's link when the page runs inside the zone; the reel is a second pad from the chooser.
  function bindMotion(role, device) {
    const m = motion[role];
    m.reset();
    if (role === 'reel') { reelCapture = false; m.reelGesture = REEL_GESTURE; m.orbit.kind = 'cone'; }
    const stored = savedBindings[role];
    if(role==='rod'&&sameController(stored,device)&&stored.rodCalibrated&&[stored.neutral,stored.rodTangent].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)&&Math.hypot(...v)>.9&&Math.hypot(...v)<1.1)&&Math.abs(stored.neutral.reduce((sum,x,i)=>sum+x*stored.rodTangent[i],0))<.15&&stored.rodSpan>.3&&stored.rodSpan<2.8){Object.assign(motion.rod,{neutral:stored.neutral,rodTangent:stored.rodTangent,rodSpan:stored.rodSpan,rodCalibrated:true,rodNeutralCaptured:true});}
    if (role !== 'rod') savedBindings[role] = { ...savedBindings[role], id: device.id, name: device.name };
    saveBindings();
    message(pads[role].name + ' 已连接为' + ROLE_NAME[role] + '。' + (role === 'rod' && motion.rod.rodCalibrated ? '已沿用上次的握姿。' : '请平放手柄一秒，然后完成' + ROLE_NAME[role] + '校准。'));
  }
  function padState(link) {
    const role = link.slot === 0 ? 'rod' : 'reel';
    if (link.phase === 'paired' && link.device) {
      if (link.boundId !== link.device.id) { link.boundId = link.device.id; bindMotion(role, link.device); }
    } else if (link.phase !== 'reconnecting' && link.phase !== 'connecting' && link.boundId) {
      link.boundId = null; motion[role].reset();
      if (role === 'reel') reelCapture = false;
      if (motionMode() && (role === 'rod' || needsReel()) && !['ready', 'caught', 'lost'].includes(game.phase)) paused('手柄已断开，恢复连接后继续。');
    }
    if (link.phase === 'error' || link.phase === 'idle' && link.message && link.message !== '待配对') message(link.message);
    renderPad();
  }
  function padFrame(slot, frame) { motion[slot === 0 ? 'rod' : 'reel'].ingest(frame, performance.now()); }
  pads.rod = new RigPad(0, padState, padFrame, isUsed(0));
  pads.reel = new RigPad(1, padState, padFrame, isUsed(1));
  pads.rod.autoReconnect = pads.reel.autoReconnect = true;
  function connect(role) {
    const link = pads[role];
    if (link.phase === 'connecting' || link.phase === 'reconnecting') { message('正在连接，请稍候…'); return; }
    if (link.phase === 'paired') link.close('重新连接' + ROLE_NAME[role]);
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
      if (!motion.reel.fresh(now)) return [T('转轮', 'REEL'), T('请平放一秒', 'LAY FLAT 1S'), ''];
      if (!motion.reel.reelCalibrated) return [T('转轮', 'REEL'), T('手腕画圈', 'CIRCLE WRIST'), T('自动学习', 'AUTO LEARN')];
      return [T('转轮', 'REEL'), motion.reel.rate.toFixed(1) + T(' 圈/秒', ' TURN/S'), fight ? T('张力 ', 'TENSION ') + Math.round(g.tension * 20) * 5 + '%' : T('摇轮就绪', 'READY')];
    }
    if (!motion.rod.fresh(now)) return [T('鱼竿', 'ROD'), T('请平放一秒', 'LAY FLAT 1S'), ''];
    if (!motion.rod.rodCalibrated || $('setup').open) return [T('鱼竿', 'ROD'), motion.rod.rodCalibrated ? T('握姿已记录', 'GRIP SAVED') : T('电脑上校准', 'CALIBRATE ON PC'), T('中键 抛竿', 'MID KEY: CAST')];
    if (game.paused) return [T('暂停', 'PAUSED'), T('电脑上继续', 'RESUME ON PC'), ''];
    if (castHold) return [T('蓄力', 'CHARGE'), Math.round(clamp((now - castHold.start) / 1800, 0, 1) * 10) * 10 + '%', T('松开抛竿', 'RELEASE')];
    switch (g.phase) {
      case 'ready': return [T('听潮 · 钓鱼', 'TIDE FISHING'), T('中键蓄力抛竿', 'HOLD MID: CAST'), mode === 'single' ? T('上键收线', 'TOP KEY: REEL') : ''];
      case 'casting': return [T('抛竿', 'CAST'), T('饵入深蓝', 'LINE OUT'), ''];
      case 'retrieving': return [T('路亚', 'LURE'), T('收、抽、停', 'REEL TWITCH'), T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm'];
      case 'waiting': case 'nibbling': case 'bite': return [T('观漂', 'WATCH FLOAT'), T('等待鱼讯', 'WAIT FOR BITE'), T('有口就扬竿', 'LIFT TO STRIKE')];
      case 'fight': return [T('张力 ', 'TENSION ') + Math.round(g.tension * 20) * 5 + '%', T('余线 ', 'LINE ') + g.distance.toFixed(0) + 'm', g.jump > .1 ? T('放低竿尖', 'ROD DOWN') : g.dragActive ? T('出线 稳住', 'DRAG: HOLD') : g.tension > .9 ? T('缓一缓', 'EASE OFF') : T('摇轮收线', 'REEL IN')];
      case 'caught': return [T('鱼获', 'CAUGHT'), en ? 'NICE CATCH' : g.fish?.name || '', (g.fish?.kg || 0).toFixed(1) + ' kg'];
      default: return [T('跑鱼', 'LOST'), T('再来一竿', 'TRY AGAIN'), T('中键抛竿', 'MID KEY: CAST')];
    }
  }
  function updatePads(now) {
    if (now - lcdTime < 250) return;
    lcdTime = now;
    for (const role of ['rod', 'reel']) if (linked(role) && (role === 'rod' || needsReel())) pads[role].display(padLines(role, now));
  }
  function action(callback) { try { callback(); } catch (error) { message(error.message); } }
  function saveBindings(){if(pads.rod.device){const m=motion.rod,device=pads.rod.device,previous=savedBindings.rod;if(m.rodCalibrated||!previous?.rodCalibrated||!sameController(previous,device))savedBindings.rod={id:device.id,name:device.name,rodCalibrated:m.rodCalibrated,neutral:m.neutral,rodTangent:m.rodTangent,rodSpan:m.rodSpan};else savedBindings.rod={...previous,id:device.id,name:device.name};}savedBindings.mode=mode;try{localStorage.setItem(BINDINGS,JSON.stringify(savedBindings));}catch{}}
  function captureRod(raised){
    if(!linked('rod'))throw Error('鱼竿手柄未连接，请先点击「连接鱼竿手柄」。');
    if(!motion.rod.last||performance.now()-motion.rod.received>=350)throw Error('鱼竿已连接，但没有收到实时数据，请重新连接鱼竿。');
    motion.rod.captureRod(raised,true);saveBindings();message(raised?'鱼竿校准完成，可以开始钓鱼。':'起点已记录。点击②后把手柄前端扬高，倒计时结束时拿稳。');
  }
  function requestRodCapture(raised){
    if(!motion.rod.fresh(performance.now()))throw Error('请先连接鱼竿手柄，平放一秒等它就绪');
    if(raised&&!motion.rod.rodNeutralCaptured)throw Error('先点击①记录平握起点，再点击②');
    const task={raised,deadline:performance.now()+2000};rodCaptureTask=task;
    task.timer=gameClock.setTimeout(()=>completeRodCapture(task),2000);
    message('两秒后自动记录'+(raised?'扬竿终点':'平握起点')+'。现在离开鼠标，按舒服的握竿姿势拿稳手柄。');
  }
  function completeRodCapture(task){
    if(rodCaptureTask!==task)return;
    gameClock.clearTimeout(task.timer);rodCaptureTask=null;
    if($('setup').open)action(()=>captureRod(task.raised));
    renderUI(performance.now());
  }
  $('rod-neutral').onclick = () => action(() => requestRodCapture(false));
  $('rod-raised').onclick = () => action(() => requestRodCapture(true));
  $('reel-start').onclick = () => action(() => {
    if (!motion.reel.fresh(performance.now())) throw new Error(motion.reel.last?'已收到数据，请先将手柄平放一秒，就绪后再画圆。':'请先连接转轮手柄。');
    motion.reel.beginReelCalibration(REEL_GESTURE); reelCapture = true; message('现在只转手腕，让手柄前端连续画圆两三圈，快慢可自然变化。');
  });
  $('reel-finish').onclick = () => action(() => {
    if (!reelCapture || !motion.reel.fresh(performance.now())) throw new Error('请连接手柄并先点击开始旋转校准。');
    motion.reel.finishReelCalibration(); reelCapture = false;
    message('摇轮校准完成，已识别收线方向。反向或停止时不会收线。');
  });
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); saveBindings(); });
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
    $('location-name').textContent=location.name;$('location-weather').textContent=location.subtitle;
    $('scene-message').textContent='';$('locations').close();document.querySelectorAll('[data-scene]').forEach(x=>x.classList.toggle('selected',x===b));
  }catch(e){$('scene-message').textContent='钓点加载失败：'+e.message;}});
  function openSetup() {
    if (!['ready', 'caught', 'lost'].includes(game.phase)) paused('调整装备后，点击继续。');
    if (!$('setup').open) $('setup').showModal();
  }
  $('settings').onclick = openSetup;
  $('setup').addEventListener('close',()=>mixer.stopDragPreview());
  $('hud-toggle').onclick=()=>{const visible=document.body.classList.toggle('show-instruments');$('hud-toggle').setAttribute('aria-pressed',String(visible));$('hud-toggle').textContent=visible?'收起参数':'参数';};
  $('close-setup').onclick = () => $('setup').close();
  $('start').onclick = () => {
    if (!canPlay()) { message(needsReel() ? '需要两台手柄在线且鱼竿握姿已记录；转轮会自动适应手腕动作。' : '需要鱼竿手柄在线并记录两个握姿。'); return; }
    if(game.method!==$('fishing-method').value||game.lureId!==$('lure-choice').value){recallRig();game.method=$('fishing-method').value;game.lureId=$('lure-choice').value;}
    game.cooperative=$('retrieve-style').value==='cooperative';syncInputPose();game.paused=false;$('paused').hidden=true;
    armAudio(); $('setup').close();
  };
  function performCast(power=null) {
    if (!canPlay()) { openSetup(); message(needsReel() ? '先连接两台手柄并完成校准。' : '先连接手柄并完成鱼竿校准。'); return; }
    if (game.cast(power)) { window.MotionGames?.recordPlay?.(); armAudio(); }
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
    bite: ['02 / 观漂', '静候鱼讯', '点漂、送漂、走漂、黑漂，试饵未必入口。', '静候鱼讯'],
    fight: ['04 / 收线', '稳住鱼竿，摇轮收线', '保持节奏；鱼儿冲刺、张力过高时松一松。', '遛鱼中 · 稳住节奏'],
    caught: ['05 / 鱼获', '这一尾，值得记住。', '继续抛竿，去遇见下一尾鱼。', '深蓝赠礼'],
    lost: ['再来一竿', '再赴下一程', '', '与它暂别']
  };
  function renderUI(now) {
    document.body.classList.toggle('line-danger',game.phase==='fight'&&game.tension>.9);
    $('sound').textContent=!sound?'声音 · 关':mixer.context?.state==='running'?'声音 · 开':'声音 · 点击开启';
    for(const role of ['rod','reel']){const p=pads[role],m=motion[role],live=now-m.received<350;
      $(role+'-device').textContent=linked(role)?p.name+(!p.dual?' · 固件过旧，请升级默认固件':live?(m.ready?' · 体感就绪':' · 已连接，请平放一秒'):' · 已连接，等待数据'):p.phase==='connecting'||p.phase==='reconnecting'?p.message:'未连接';
      $('connect-'+role).disabled=p.phase==='connecting'||p.phase==='reconnecting';$('connect-'+role).textContent=linked(role)?'重新连接'+ROLE_NAME[role]:'连接'+ROLE_NAME[role]+'手柄';}
    const rod=motion.rod,reel=motion.reel,rodLive=rod.fresh(now),reelLive=reel.fresh(now);
    $('rod-neutral').disabled=!rodLive||!!rodCaptureTask;$('rod-raised').disabled=!rodLive||!!rodCaptureTask||!rod.rodNeutralCaptured;
    if(rodCaptureTask)$('rod-cal-status').textContent='还有'+Math.max(1,Math.ceil((rodCaptureTask.deadline-now)/1000))+'秒：'+(rodCaptureTask.raised?'抬高手柄前端，保持扬竿姿势':'正常平握，保持起点姿势');
    else if(!rodLive)$('rod-cal-status').textContent='等待手柄实时数据及静止校准。';
    else if(rod.pendingRodNeutral){const a=rod.last.accel,n=Math.hypot(...a),dot=a.reduce((sum,x,i)=>sum+x/n*rod.pendingRodNeutral[i],0),degrees=Math.round(Math.acos(clamp(dot,-1,1))*180/Math.PI);$('rod-cal-status').textContent='起点已记录 · 当前相差'+degrees+'°。点击②后扬起，需至少20°。';}
    else $('rod-cal-status').textContent=rod.rodCalibrated?'鱼竿已就绪 · 行程'+Math.round(rod.rodSpan*180/Math.PI)+'°。重校失败时保留原握姿。':'点击①，然后正常平握，倒计时两秒后自动记录。';
    $('reel-start').disabled=!reelLive;$('reel-finish').disabled=!reelLive||!reelCapture;
    $('reel-cal-status').textContent=!reelLive?(reel.last&&now-reel.received<350?'手柄在线，正在校零：请平放一秒且不要按键。':linked('reel')?'已连接，尚未收到实时数据；可点「重新连接转轮」。':'等待连接转轮手柄。'):reel.reelCalibrated?(reelCapture?'已识别摇轮，可停下后点②确认。':'转轮已就绪 · '+reel.rate.toFixed(1)+'圈/秒，停手或反向不收线。'):reelCapture?'正在采集：只转手腕，让手柄前端同向画圆两三圈；过早确认可继续画圈再试。':'自然画圆两三圈会自动学习；也可点①手动采集。';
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
      $('fight-hud').hidden = game.phase !== 'fight'; $('bite').hidden = true;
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
    $('lift-bar').style.width = game.lift * 100 + '%'; $('lift-value').textContent = Math.round(4+game.lift * 76) + '°';
    const displayedRate=mode==='dual'&&motion.reel.fresh(now)?motion.reel.reelCalibrated?motion.reel.rate:motion.reel.previewRate||0:mode==='single'?reelRate(now):game.reelRate;
    $('reel-bar').style.width = Math.min(100,displayedRate / 6 * 100) + '%'; $('reel-value').textContent = displayedRate.toFixed(1) + ' 圈/s';
    const efficiency = game.phase==='retrieving'||!game.cooperative?1:.125 + .875 * clamp((game.lift - .25) / .35, 0, 1);
    $('ratio').textContent = (efficiency*game.retrieveAssist).toFixed(efficiency>.98?0:2)+' ×';
    $('ratio-note').textContent = !game.cooperative?'每圈收线为旧版两倍 · 6.2:1纺车轮；冲刺时稍缓。':game.lift > .42 ? '扬竿配合中 · 两倍收线，轻松遛鱼。' : '旧方案：放低八圈抵扬起一圈，扬竿可省力。';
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
    $('rod-state').textContent = motionMode() ? (motion.rod.fresh(now) ? (motion.rod.rodCalibrated ? '体感在线 · 已校准' : '体感在线 · 待动作校准') : '等待体感数据') : '按住空格扬竿';
    $('reel-state').textContent = mode === 'dual' ? (motion.reel.fresh(now) ? (motion.reel.reelCalibrated ? '体感在线 · 已适应握姿' : '体感在线 · 摇轮自动适应') : '等待体感数据') : mode === 'single' ? '按住手柄上键收线' : '按住 R 模拟摇轮';
    $('connection-note').textContent = mode === 'dual' ? '双卡模式需两台手柄持续在线；屏幕角度为校准后的归一化扬竿值。' : mode === 'single' ? '单卡：手柄当鱼竿，上键收线、中键抛竿。再加一台手柄可切到双卡体感。' : '键鼠正在模拟双手动作；连接体感手柄可切换体感模式。';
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
    if(rodCaptureTask&&now>=rodCaptureTask.deadline)completeRodCapture(rodCaptureTask);
    let input = { lift: 0, reelRate: 0 };
    if(motionMode()){
      const down=motion.rod.fresh(now)?motion.rod.buttons&4:0;
      if(down&&!lastButton&&canPlay()&&['ready','caught','lost'].includes(game.phase)&&!$('fish-catalog').open&&!$('locations').open){
        if($('setup').open){game.cooperative=$('retrieve-style').value==='cooperative';$('setup').close();game.paused=false;$('paused').hidden=true;}
        if(!game.paused)beginCast('motion',now);
      }
      if(!down&&lastButton){if(motion.rod.fresh(now))releaseCast('motion',now);else castHold=null;}
      lastButton=down;
    }
    if (!$('setup').open && !$('fish-catalog').open && !$('locations').open) {
      if (mode === 'keyboard') input = { lift: keys.has('Space') ? .76 : .02, reelRate: keys.has('KeyR') ? 1.4 : wheel };
      else {
        const fresh = motion.rod.fresh(now) && (!needsReel() || motion.reel.fresh(now));
        if (!fresh && !game.paused && !['ready', 'caught', 'lost'].includes(game.phase)) paused(needsReel() ? '手柄数据中断，检查两台手柄连接后继续。' : '手柄数据中断，检查连接后继续。');
        input = { lift: fresh ? motion.rod.lift : 0, reelRate: fresh ? reelRate(now) : 0,strikeLift:fresh?motion.rod.rawLift:0,liftSpeed:fresh?motion.rod.liftVelocity:0,strike:fresh&&(motion.rod.strikeSerial||0)!==lastStrikeSerial };
        lastStrikeSerial=motion.rod.strikeSerial||0;
      }
      game.step(dt, input);
    }
    wheel *= Math.exp(-dt * 6);
    const livePreview=motionMode()&&motion.rod.fresh(now)&&(!needsReel()||motion.reel.fresh(now));
    const handRate=livePreview?(mode==='single'?reelRate(now):motion.reel.reelCalibrated?motion.reel.rate:motion.reel.previewRate||0):input.reelRate||0;
    if(!game.paused||$('setup').open)visualTurns+=handRate*dt;
    const rendered={...game,castCharge:castHold?clamp((now-castHold.start)/1800,0,1):null,handTurns:visualTurns,reelRate:handRate,lift:$('setup').open&&livePreview?motion.rod.lift:game.lift};
    scene.render(rendered, game.paused&&!$('setup').open ? 0 : dt, frameMs); mixer.update(rendered, dt);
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
  setMode(MODE_LABEL[savedBindings.mode]?savedBindings.mode:RigPad.zone||savedBindings.rod?'single':'keyboard'); $('setup').showModal(); gameClock.requestAnimationFrame(loop);
  // Reconnect pads this browser already trusts, without the chooser. Inside the zone the rod takes the arcade's pad.
  (async()=>{try{const known=await RigPad.known();for(const role of ['rod','reel']){if(role==='reel'&&!needsReel()||role==='rod'&&RigPad.zone)continue;const device=known.find(d=>d.id===savedBindings[role]?.id);if(device&&pads[role].phase==='idle')pads[role].resume(device);}}catch(error){message('请点击连接手柄：'+error.message);}})();
})();
