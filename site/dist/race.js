(async () => {
  'use strict';
  const $=id=>document.getElementById(id), catalog=GarageCars;
  const lists={model:catalog.models,paint:catalog.paints,kit:catalog.accessories};
  let saved={};
  try{saved=JSON.parse(localStorage.getItem('tideline.garage.v1'))||{};}catch(e){}
  const config={};
  for(const [key,list] of Object.entries(lists))
    config[key]=(list.find(v=>v.id===saved[key])||list[0]).id;
  config.reverse=saved.reverse===true;
  config.music=saved.music!==false;
  config.effects=saved.effects!==false;
  config.engineLevel=Number.isFinite(saved.engineLevel)?Math.max(0,Math.min(100,Math.round(saved.engineLevel))):75;
  const audio=new BayRaceAudio();
  let previewTimer=null;
  audio.setMix(config);
  const meshVersion=3;
  function save(){try{localStorage.setItem('tideline.garage.v1',JSON.stringify({...config,builds,meshVersion}));}catch(e){}}
  await catalog.ready;
  const stand=new BayView.Stand($('display-car')),course=new BayView.Course($('world'));
  let race=null, paused=false, lastTime=0, accumulator=0, frame=0, lastHud=0, screenTime=0, prevCars=null, goUntil=0;
  // Build the race scene while the player browses the garage, so 开始比赛 responds instantly.
  const idle=window.requestIdleCallback||(f=>setTimeout(f,1200));
  idle(()=>{if(!race)course.prepare();},{timeout:4000});
  // Opening an AudioContext costs ~100 ms; do it after the first garage gesture, not on 开始比赛.
  const warmAudio=()=>{removeEventListener('pointerdown',warmAudio,true);removeEventListener('keydown',warmAudio,true);idle(()=>audio.unlock(),{timeout:1500});};
  addEventListener('pointerdown',warmAudio,true);addEventListener('keydown',warmAudio,true);
  let sheetKind='', resumeReason='', padState='', ignoreHeld=false;
  const keys=new Set(), fingers=new Map(), pedals=new Map();
  let practice=false,practiceComplete=false,stats=null;
  // tutorial: guided first drive. tips: one-shot coaching lines for a driver's first races.
  let tutorialMode=false,tutorialDone=false,tips=null,lastInput='';
  const coach=new BayTutorial($('coach'));
  coach.onSkip=()=>tutorialEnd(false);
  coach.onStep=()=>audio.tone(880,.09);
  const TIPS_KEY='tideline.tips.v1';
  const sheet=$('sheet'), body=$('sheet-body');
  const timeText=t=>{
    const hundredths=Math.round(t*100);
    return Math.floor(hundredths/6000)+':'+(Math.floor(hundredths/100)%60).toString().padStart(2,'0')+
      '.'+(hundredths%100).toString().padStart(2,'0');
  };
  const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  // Keep a separate finish and kit per model. Migrate valid selections saved by v1.
  const builds={};
  for(const model of catalog.models){
    const old=saved.builds?.[model.id] || (saved.model===model.id?saved:{});
    builds[model.id]={
      paint:catalog.paints.find(p=>p.id===old.paint)?.id || model.paint,
      kit:catalog.accessories.find(k=>k.id===old.kit)?.id || 'stock',
      thumb:saved.meshVersion===meshVersion && typeof old.thumb==='string' && old.thumb.startsWith('data:image/webp;base64,') ? old.thumb:null
    };
  }
  config.paint=builds[config.model].paint;config.kit=builds[config.model].kit;
  const snapshots=window.BayThumbnails||{};
  const cards=new Map();
  const angleButtons=[...document.querySelectorAll('[data-angle]')];
  function markView(side){
    angleButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.angle===side)));
  }
  let garagePad=null;
  function syncCard(){
    if(garagePad?.draft)return;
    const img=cards.get(config.model);
    img.src=stand.thumbnail();
    builds[config.model].thumb=img.src;
  }
  function setAngle(side){stand.face(side);markView(side);}
  stand.onRotate=()=>markView(null);
  stand.onRest=()=>{syncCard();save();};
  function showBuild(build,side){
    const model=catalog.models.find(o=>o.id===build.model);
    setText('car-name',model.name);setText('class-tag',model.type);setText('model-en',model.line);
    setText('maker',model.make);setText('paint-name',catalog.paints.find(p=>p.id===build.paint).name);
    for(const [id,value] of [['paints',build.paint],['kits',build.kit],['model-cards',build.model]])
      for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset.id===value));
    stand.set(build);
    if(side)setAngle(side);
  }
  function renderConfig(side){
    if(garagePad){garagePad.draft=null;garagePad.notice='';garagePad.draw();}
    builds[config.model]={paint:config.paint,kit:config.kit};
    showBuild(config,side);
    // The card always shows this exact build, including its newly installed parts.
    syncCard();
    save();
  }
  for(const entry of catalog.models){
    const b=document.createElement('button');b.type='button';b.className='car-card';b.dataset.id=entry.id;
    const image=document.createElement('img');image.alt='';
    image.src=builds[entry.id].thumb||snapshots[entry.id]||'thumbnails/'+entry.id+'.webp';b.append(image);cards.set(entry.id,image);
    const name=document.createElement('span');name.textContent=entry.name;b.append(name);
    b.onclick=()=>{config.model=entry.id;config.paint=builds[entry.id].paint;config.kit=builds[entry.id].kit;renderConfig('front');};
    $('model-cards').append(b);
  }
  setText('count-cars',String(catalog.models.length)+' 款车型');
  for(const entry of catalog.paints){
    const b=document.createElement('button');b.type='button';b.title=entry.name;
    b.setAttribute('aria-label',entry.name);b.style.setProperty('--paint',entry.color);b.dataset.id=entry.id;
    b.onclick=()=>{if(garagePad?.draft)Object.assign(config,garagePad.draft);config.paint=entry.id;renderConfig();};$('paints').append(b);
  }
  for(const entry of catalog.accessories){
    const b=document.createElement('button');b.type='button';b.textContent=entry.name;b.dataset.id=entry.id;
    b.onclick=()=>{if(garagePad?.draft)Object.assign(config,garagePad.draft);config.kit=entry.id;renderConfig(entry.id==='wing'?'rear':'front');};$('kits').append(b);
  }
  angleButtons.forEach(b=>b.onclick=()=>{setAngle(b.dataset.angle);syncCard();save();});
  garagePad=new GaragePad({root:$('garage-pad'),config,lists,builds,show:showBuild,commit:renderConfig,start:askStart,sync:syncPad});
  renderConfig('front');BayView.map($('route'),course.track);
  new ResizeObserver(()=>stand.draw()).observe($('display-car'));
  function dialog(kind,title){
    if(garagePad.draft)garagePad.cancel();
    if(sheetKind==='sound')stopPreview();
    if(sheetKind==='test'&&kind!=='test')tester.stop();
    if(sheetKind==='school'&&kind!=='school')school.stop();
    sheetKind=kind;body.replaceChildren();const h=document.createElement('h2');h.textContent=title;body.append(h);
    padAction=null;
    $('close').hidden=['pause','finish','practice-end'].includes(kind);
    if(!sheet.open)sheet.showModal();
    // The caller appends its buttons after opening the dialog.
    queueMicrotask(()=>{if(h.isConnected&&sheet.open)selectPadAction();syncWidgets();});
  }
  const para=text=>{const p=document.createElement('p');p.textContent=text;body.append(p);return p;};
  const actions=()=>{const wrap=document.createElement('div');wrap.className='dialog-actions';body.append(wrap);return wrap;};
  function button(parent,label,action,primary=false,lcd=''){
    const b=document.createElement('button');b.textContent=label;b.className=primary?'primary':'neutral';b.onclick=action;
    if(lcd)b.dataset.padLcd=lcd;
    parent.append(b);return b;
  }
  function closeDialog(){if(sheetKind==='sound')stopPreview();if(sheetKind==='test')tester.stop();if(sheetKind==='school')school.stop();sheetKind='';padAction=null;if(sheet.open)sheet.close();syncPad();}
  function dismiss(){if(paused&&practiceComplete)practiceEnd();else if(paused)pauseSheet();else if(race&&race.phase==='finished')done();else closeDialog();}
  $('close').onclick=dismiss;
  sheet.addEventListener('cancel',e=>{e.preventDefault();if(!['pause','finish','practice-end'].includes(sheetKind))dismiss();});
  function help(){
    dialog('help','怎么开');
    para('1.5 手柄像方向盘一样竖起，屏幕朝自己，三键底边朝地面。压低左手或右手即可向那侧转弯。USB-C 上边往赛道前压加速，往自己回拉刹车，回到直立中位自动巡航。车库用左右键选择、中键确认。比赛时三键从左到右是道具、右转、左转。');
    para('电脑用 ← → 或 A / D 转向，↑ ↓ 或 W / S 控速，空格放道具，Esc 暂停。触屏可按赛道两侧的转向和道具按钮。');
    para('穿过金色问号补给箱补充道具。飞盘追击前车，浮标留给后车，涡轮让你冲刺。压上路肩会减速。');
    para('怎么赢：跑完 3 圈，第一个冲线。贴着路中开，入弯前减速、出弯加速，拿到道具就用。');
    const row=actions();button(row,'新手教学（约 1 分钟）',()=>start('tutorial'),true,'TUTORIAL');button(row,'回到车库',closeDialog);
  }
  $('help').onclick=help;$('tutorial-link').onclick=()=>start('tutorial');$('controls').onclick=help;
  class RacePad extends PassportPad {
    constructor(){super(0,()=>padChanged(),()=>{},()=>false);this.clearDrive();this.claim=0;this.autoReconnect=true;}
    resetLink(){this.clearDrive();this.claim=0;}
    clearDrive(){this.angle=0;this.pitch=0;this.center=null;this.held=0;this.menuArmed=false;this.valid=false;this.sampleAt=-Infinity;this.dual=false;this.savedProfile=null;this.baseProfile=null;}
    get ready(){return this.phase==='paired'&&!!(this.flags&16)&&!(this.flags&4);}
    get sample(){return {roll:this.angle,pitch:this.dual?this.pitch:null,valid:this.valid,at:this.sampleAt};}
    ping(){return this.write(this.claim?[1,1,1,this.claim]:[1,1,1]);}
    recall(){
      this.savedProfile=this.ready?DriveTuning.profile(BayDrivers.control(this).profile):null;
      this.baseProfile=this.savedProfile||null;this.center=null;
    }
    recenter(){
      if(!this.valid||performance.now()-this.sampleAt>320)return false;
      const moved=this.savedProfile?DriveTuning.recenter(this.savedProfile,this.angle,this.pitch):DriveTuning.baseline(this.dual,this.angle,this.pitch);
      if(!moved)return false;
      this.baseProfile=moved;this.center=this.angle;
      if(this.savedProfile){this.savedProfile=moved;BayDrivers.control(this).profile=moved;BayDrivers.save();}
      return true;
    }
    packet(v){
      if(v.byteLength===4&&v.getUint8(0)===1&&v.getUint8(1)===1&&v.getUint8(2)===1){
        this.lastAck=performance.now();
        const flags=v.getUint8(3);
        if(!(flags&8)){this.close('这只手柄使用羽球旧固件，请安装随包 1.5 赛车共用固件。');return;}
        const mode=flags&32?2:1;
        if(!(flags&16)||this.claim!==mode){this.claim=mode;this.ping();return;}
        clearTimeout(this.deadline);this.dual=mode===2;
        if(this.phase!=='paired'||this.flags!==flags){
          this.flags=flags;
          this.changed('paired',flags&4?'请长按最下方确认键退出挥拍采集':flags&1?(this.dual?'已连接 · 双轴体感':'已连接 · 单轴转向'):'已连接 · 按键可用');
        }
        return;
      }
      if(!this.ready)return;
      const dual=this.dual;
      if(v.byteLength!==(dual?7:5)||v.getUint8(0)!==(dual?5:4))return;
      const old=this.held;this.held=v.getUint8(dual?5:3)&7;
      const wireRoll=v.getInt16(1,true)/100;
      const pose=dual?DriveTuning.horizontalPose(wireRoll,v.getInt16(3,true)/100):{roll:wireRoll,pitch:0};
      this.sampleAt=performance.now();this.valid=v.getUint8(dual?6:4)===1&&!!pose&&Math.abs(pose.roll)<=90;
      if(this.valid){this.angle=pose.roll;this.pitch=pose.pitch;}
      if(this.valid&&this.center===null){
        // Pairing can finish while the driver is lifting the controller off the desk.
        // Only a deliberate recenter or calibration changes the upright wheel neutral.
        this.baseProfile=this.savedProfile||(dual?DriveTuning.baseline(true):DriveTuning.baseline(false,this.angle));
        this.center=this.baseProfile.center.roll;
      }
      if(sheetKind==='pad'&&$('pad-reading')){
        const s=this.signals();$('pad-reading').textContent=this.held&1?(dual?'右键 · 左转':'上键 · 左转'):this.held&2?'中键 · 右转':this.held&4?(dual?'左键 · 使用道具':'下键 · 使用道具'):s.valid?describe(s.steer,s.throttle,dual):'等待有效体感数据';
      }
      if(!this.held)this.menuArmed=true;
      const edge=this.menuArmed&&old===0?this.held:0;
      if(!race)syncValues();
      if(document.hidden)return;
      if(sheetKind==='test'){tester.sample(this,old);return;}
      if(sheetKind==='school'&&school.mode==='capture'){school.captureFrame(this.sample,edge===(dual?2:4));return;}
      if(sheetKind){
        if(sheetKind==='pad'&&edge===2)dismiss();
        else if(edge&&hasPadMenu())navigatePadMenu(edge);
        return;
      }
      if(!race){
        if(edge===2)garagePad.confirm();
        if(edge===4||edge===1)garagePad.turn(edge===4?-1:1);
        return;
      }
      if(ignoreHeld){if(!this.held)ignoreHeld=false;return;}
      if((this.held&4)&&!(old&4))useItem();
    }
    signals(){
      const neutral={valid:false,steer:0,throttle:0,steerDegrees:0,throttleDegrees:0};
      if(!this.ready||!this.baseProfile||!this.valid||performance.now()-this.sampleAt>320)return neutral;
      const s=DriveTuning.map(this.baseProfile,this.sample,BayDrivers.current().settings,performance.now());
      if(!this.dual&&config.reverse&&!this.savedProfile){s.steer=-s.steer;s.steerDegrees=-s.steerDegrees;}
      return s;
    }
  }
  let padAction=null;
  function hasPadMenu(){
    return ['pause','finish','practice-end','sound','help'].includes(sheetKind)||
      (sheetKind==='school'&&school.mode!=='capture');
  }
  function padButtons(){return Array.from(body.querySelectorAll('.dialog-actions button:enabled'));}
  function selectPadAction(target){
    let hint=body.querySelector('.pad-menu-hint');
    if(!pad.ready||!hasPadMenu()){
      padAction?.removeAttribute('data-pad-selected');padAction=null;hint?.remove();return;
    }
    const buttons=padButtons();
    target=target||buttons.find(b=>b.classList.contains('primary'))||buttons[0];
    if(!target)return;
    padAction?.removeAttribute('data-pad-selected');
    padAction=target;target.dataset.padSelected='true';
    if(!hint){hint=document.createElement('p');hint.className='pad-menu-hint';body.querySelector('h2').after(hint);}
    hint.textContent='左右键选择，按中键「'+target.textContent+'」';
    syncPad();
  }
  function navigatePadMenu(edge){
    const buttons=padButtons();
    if(!buttons.length)return;
    if(!buttons.includes(padAction))selectPadAction();
    if(edge===2){padAction?.click();return;}
    if(edge!==1&&edge!==4)return;
    const next=buttons[(buttons.indexOf(padAction)+(edge===1?1:-1)+buttons.length)%buttons.length];
    selectPadAction(next);next.focus();
  }
  body.addEventListener('focusin',e=>{
    if(pad.ready&&hasPadMenu()&&e.target.matches('.dialog-actions button:enabled')&&padAction!==e.target)selectPadAction(e.target);
  });
  function describe(steer,gas,dual){
    const turn=Math.abs(steer)<.02?'直行':(steer<0?'左转 ':'右转 ')+Math.round(Math.abs(steer)*100)+'%';
    return turn+'　·　'+(!dual||Math.abs(gas)<.02?'自动巡航':(gas>0?'加速 ':'刹车 ')+Math.round(Math.abs(gas)*100)+'%');
  }
  const pad=new RacePad();
  const tester=new PadCheck();
  const school=new DrivingSchool({pad,body,title:dialog,text:para,buttons:actions,btn:button,describe,pair:pairNow,sync:syncPad,
    practice:()=>start('practice'),tutorial:()=>start('tutorial'),start:()=>start('race'),pauseSheet,isPaused:()=>paused,
    onAssist:()=>{if(race)race.assist=BayDrivers.current().assist;},
    back:()=>{if(paused&&practiceComplete)practiceEnd();else if(paused)pauseSheet();else if(race&&race.phase==='finished')done();else closeDialog();},
    setProfile:profile=>{
      const valid=DriveTuning.profile(profile);if(!valid)return;
      BayDrivers.control(pad).profile=valid;BayDrivers.save();pad.savedProfile=pad.baseProfile=valid;pad.center=pad.angle;
    }
  });
  function driverList(){
    $('race-pace').value=BayDrivers.current().pace;
    const list=$('driver-list');list.replaceChildren();
    BayDrivers.list.forEach((driver,i)=>list.add(new Option(driver.name,String(i))));
    list.add(new Option('＋ 新车手','new'));list.value=String(BayDrivers.index);
  }
  function newDriver(){
    dialog('driver','新车手');para('每位车手在这台电脑上单独保存校准和灵敏度。');
    const input=document.createElement('input');input.className='driver-name-input';input.maxLength=24;
    input.placeholder='车手 '+(BayDrivers.list.length+1);input.setAttribute('aria-label','车手名称');body.append(input);
    const create=()=>{BayDrivers.add(input.value);driverList();pad.recall();closeDialog();};
    button(actions(),'保存车手',create,true);input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)create();};input.focus();
  }
  driverList();
  $('driver-list').onchange=e=>{
    if(e.target.value==='new'){driverList();newDriver();return;}
    BayDrivers.select(Number(e.target.value));driverList();pad.recall();
  };
  $('race-pace').onchange=e=>{BayDrivers.current().pace=e.target.value;BayDrivers.current().paceChosen=true;BayDrivers.save();};
  $('driving-school').onclick=()=>school.intro(false);
  function padChanged(){
    const wasReady=padState==='paired';padState=pad.phase;
    if(paused&&pad.ready&&resumeReason.includes('中断'))resumeReason='手柄已重新连接，按中键「继续比赛」回到赛道。';
    if(!wasReady&&pad.ready)pad.recall();
    $('garage-pad').hidden=!pad.ready;
    if(wasReady&&!pad.ready){garagePad.cancel();garagePad.index=0;garagePad.draw();}
    $('dot').classList.toggle('on',pad.ready);
    $('dot').classList.toggle('wait',pad.phase==='connecting'||pad.phase==='reconnecting');
    $('connect').dataset.phase=pad.phase;
    setText('controller-status',pad.message==='待配对'?'键盘 / 触屏可直接出发':pad.message);
    $('connect').querySelector('span').textContent=pad.phase==='paired'?'手柄已连接':pad.phase==='connecting'?'正在连接':pad.phase==='reconnecting'?'正在重连':'连接手柄';
    if(wasReady&&!pad.ready&&race&&race.phase!=='finished'&&!paused)
      pause(pad.phase==='reconnecting'?'手柄连接中断，正在自动重连。连上后按中键继续，也可以直接用键盘继续。':'手柄连接中断，可重新配对或用键盘继续。');
    else if(sheetKind==='school')school.connectionChanged();
    else if(sheetKind==='test'){if(!pad.ready)tester.reset();testSheet();}
    else if(sheetKind==='pad')pairSheet();
    else if(paused&&sheetKind==='pause')pauseSheet();
    if(sheet.open&&wasReady!==pad.ready)selectPadAction();
    syncPad();
  }
  function syncPad(){
    if(pad.phase!=='paired')return;
    let lines=['BAY RUN / GARAGE','READY','START ON WEB'];
    if(pad.flags&4) return;
    if(!race&&!sheet.open)lines=garagePad.lcd();
    if(!race&&sheetKind==='pad')lines=['BAY RUN / PAD','CONNECTED','MID: GARAGE'];
    if(race) {
      if(race.phase==='finished')lines=['BAY RUN / FINISH','P'+race.rank+' / 6',timeText(race.time)];
      else if(paused)lines=['BAY RUN / PAUSE','PAUSED','RESUME ON WEB'];
      else if(race.phase==='countdown')lines=['BAY RUN / GRID',String(Math.ceil(race.countdown)),'KEYS DOWN USB-C UP'];
      else if(pad.canWidgets&&pad.dual)lines=['BAY RUN  LAP '+race.lap+'/3',race.rank+'/6',race.item?'ITEM: '+race.item.toUpperCase():'FIND ITEM BOX'];
      else lines=['LAP '+race.lap+'/3  POS '+race.rank+'/6',Math.round(race.player.speed*3.6)+' KM/H',race.item?'USE: '+race.item.toUpperCase():'FIND ITEM BOX'];
    }
    if(tutorialMode&&race&&!paused&&!practiceComplete)lines=coach.lcd();
    else if(practice&&race&&!paused)lines=['PRACTICE',Math.max(0,20-Math.floor(race.time))+' SEC','TILT TO DRIVE'];
    if(practiceComplete)lines=['PRACTICE DONE','CHECK ON WEB','READY'];
    if(sheetKind==='school'&&school.mode==='capture')lines=['CALIBRATION',school.lcd||'HOLD CENTER','HOLD STILL'];
    if(sheet.open&&hasPadMenu()&&padAction?.isConnected){
      // Keep finish/paused telemetry and dedicate the last line to the selected action.
      lines[2]='MID: '+(padAction.dataset.padLcd||'SELECT');
    }
    if(sheetKind==='test'&&tester.code)lines=['PAD / LCD TEST',tester.code,'MATCH ON WEB'];
    pad.display(lines);
    syncWidgets();
  }
  // Pad widget screen (firmware with flag bit 6). The page only describes the scene;
  // the pad draws it landscape for the wheel grip and checks the grip locally.
  const W=PassportPad.W;
  let padRotation=1,valuesAt=0;
  try{if(localStorage.getItem('tideline.pad.rotation')==='3')padRotation=3;}catch(e){}
  function widgetScene(){
    if(!pad.dual)return [];
    const bars=[{type:W.BAR,src:0,range:100,label:'STEER'},{type:W.BAR,src:1,range:100,label:'GAS'}];
    const guard={type:W.GUARD,src:PassportPad.SRC_ROLL,range:70,label:'KEYS DOWN!'};
    const menu={type:W.KEYS,label:'PREV|OK|NEXT'};
    if(sheetKind==='school'&&school.mode==='capture')return [{type:W.KEYS,label:'-|SAVE|-'}];
    if(sheetKind==='test')return [...bars,{type:W.KEYS,label:'1|2|3'}];
    if(race&&!paused&&!sheet.open)return [...bars,{type:W.NUMBER,src:2,label:'KM/H'},{type:W.KEYS,label:'ITEM|R >|< L'},guard];
    if(sheet.open)return [menu];
    return [...bars,menu,guard];
  }
  function syncWidgets(){if(pad.canWidgets)pad.widgets(widgetScene(),padRotation);}
  function syncValues(now=performance.now()){
    if(!pad.canWidgets||!pad.dual||now-valuesAt<90)return;
    valuesAt=now;
    let steer,gas,speed=0;
    if(race&&!paused){const c=race.player;steer=c.steer;gas=c.throttle;speed=c.speed*3.6;}
    else{const s=pad.signals();steer=s.steer;gas=s.throttle;}
    pad.values([steer*100,gas*100,speed]);
  }
  function firmwareLinks(){
    const links=document.createElement('div');links.className='firmware-links';
    for(const [title,path] of [['下载共用固件 1.5','Tideline-QMI8658A-1.5.0-drive.1-partitions.zip'],['刷机说明','上手与刷机.txt']]){
      const link=document.createElement('a');link.className='fw-link';link.textContent=title;
      link.href=path;link.download=path;links.append(link);
    }
    body.append(links);
  }
  function pairSheet(){
    dialog('pad','赛车手柄');
    para('打开电脑蓝牙，在桌面 Chrome 或 Edge 点「配对手柄」，选择与小屏同名的 Tideline 设备。1.5 手柄请竖起，屏幕正对自己，三键朝地面，USB-C 在上。');
    if(pad.phase==='connecting'||pad.phase==='paired'){
      // Show where the link is so a slow system pairing prompt does not look like a hang.
      const stage=pad.phase==='paired'?4:pad.step==='choose'?0:pad.step==='handshake'?2:1;
      const steps=document.createElement('ol');steps.className='pair-steps';
      ['在列表中选择 Tideline 手柄','建立蓝牙连接，系统询问时点「配对」','确认固件与体感模式','连接完成'].forEach((label,i)=>{
        const li=document.createElement('li');li.textContent=label;
        li.dataset.state=i<stage||stage===4?'done':i===stage?'active':'todo';steps.append(li);
      });
      body.append(steps);
    }
    const status=para(pad.phase==='idle'&&pad.message==='待配对'?'等待配对 · 1.5 共用固件支持双轴':pad.message);
    status.setAttribute('role','status');
    // The firmware serves one host and stops advertising while connected.
    para(pad.phase==='paired'?'一只手柄同一时间只连一台设备。换到别的电脑或网页前，先在这里点「断开手柄」。':
      '列表里找不到手柄时：它可能还连着另一台电脑或另一个网页，请先在那边断开或关掉页面，也可以重启手柄。').className='pair-note';
    const wrap=actions();
    if(pad.phase==='paired'){
      para('等待手柄输入').id='pad-reading';
      if(!race)para(pad.dual?'按手柄中键回车库，底边左右两键选择，中键确认。':'按中键回车库，原下键选上一项，原上键选下一项，中键确认。');
      button(wrap,'方向回正',()=>{status.textContent=pad.recenter()?'已将当前握姿设为直行与巡航':'等待有效体感数据';},true);
      button(wrap,'驾驶调校',()=>school.tune());
      button(wrap,'测试手柄',openTest);
      button(wrap,'断开手柄',()=>pad.close('手柄已断开'));
    }else if(pad.phase==='connecting')button(wrap,'取消连接',()=>pad.close('已取消配对'));
    else{
      const pick=button(wrap,'配对手柄',pairNow,true);
      if(pad.phase==='reconnecting')button(wrap,'停止重连',()=>pad.close('已停止自动重连'));
      else PassportPad.known().then(list=>{
        // Chrome remembers permitted devices; offer a one-click reconnect without the chooser.
        if(!list.length||sheetKind!=='pad'||!wrap.isConnected||pad.phase==='paired'||pad.phase==='connecting')return;
        const d=list[0];
        const quick=button(wrap,'重连 '+(d.name||'上次的手柄'),()=>{audio.unlock();pad.resume(d);},true);
        wrap.prepend(quick);pick.className='neutral';
      });
    }
    firmwareLinks();
    const label=document.createElement('label');label.className='settings-line';
    const check=document.createElement('input');check.type='checkbox';check.checked=config.reverse;
    check.onchange=()=>{config.reverse=check.checked;save();};label.append(check,'反转未校准的转向');if(pad.ready&&!pad.dual&&!pad.savedProfile)body.append(label);
    if(paused)button(actions(),'返回暂停菜单',pauseSheet);
  }
  function pairNow(){
    if(!navigator.bluetooth||!window.isSecureContext){
      pad.changed('error','请用桌面 Chrome 或 Edge 打开本地游戏或 HTTPS 网页，再连接手柄。');return;
    }
    audio.unlock();pad.pair();
  }
  function openTest(){tester.reset();testSheet();}
  function testSheet(){
    dialog('test','测试手柄');
    if(!pad.ready){
      para(pad.phase==='idle'&&pad.message==='待配对'?'连接手柄后，在这里检查倾斜、按键和小屏。':pad.message);
      const row=actions();
      if(pad.phase==='connecting')button(row,'取消连接',()=>pad.close('已取消配对'));
      else if(pad.phase!=='paired')button(row,'配对手柄',pairNow,true);
      else button(row,'断开手柄',()=>pad.close('手柄已断开'));
    }else{
      para(pad.dual?'屏幕竖起朝自己，三键朝地面。压低左手或右手核对转向，再把 USB-C 上边前压、回拉，核对加速和刹车。':'1.4 单轴手柄请竖握，挂绳孔朝赛道，三键在右。');
      tester.mount(body,pad,config,()=>{
        tester.code=String(1000+crypto.getRandomValues(new Uint16Array(1))[0]%9000);
        syncPad();
      });
    }
    if(pad.ready&&(pad.flags&1))button(actions(),'校准手柄方向',()=>school.calibrate());
    if(pad.canWidgets&&pad.dual)button(actions(),'小屏画面倒了？翻转方向',()=>{
      padRotation=padRotation===1?3:1;try{localStorage.setItem('tideline.pad.rotation',String(padRotation));}catch(e){}
      syncWidgets();
    });
    firmwareLinks();
    if(paused)button(actions(),'返回暂停菜单',()=>{pauseSheet();syncPad();});
  }
  $('test-pad').onclick=openTest;
  $('credits').onclick=()=>{
    dialog('credits','模型与光照署名');
    for(const entry of catalog.credits){
      const p=document.createElement('p'),link=document.createElement('a');link.href=entry.url;
      link.target='_blank';link.rel='noopener';link.textContent=entry.name;link.className='fw-link';p.append(link);
      p.append(document.createElement('br'),entry.by);
      if(entry.terms){
        const terms=document.createElement('a');terms.href=entry.terms;terms.target='_blank';terms.rel='noopener';
        terms.textContent=entry.license;p.append(' · ',terms);
      }
      body.append(p);
    }
    para('车辆已适配游戏坐标、车漆和配件。车型卡直接渲染自游戏模型。');
  };
  $('track-preview').onclick=()=>{
    dialog('course','灯塔海岸');
    const shots=[['harbour','港湾起跑'],['terrace','海角看台'],['arc','山城石拱']];
    const figure=document.createElement('figure'),img=document.createElement('img'),nav=document.createElement('div');
    figure.className='venue-preview';nav.className='venue-tabs';nav.setAttribute('role','group');nav.setAttribute('aria-label','赛段');
    figure.append(img,nav);body.append(figure);
    const show=(id,name)=>{
      img.src=window.BayVenueImages?.[id]||'scenery/views/'+id+'.jpg';img.alt=name+'赛段实景';
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.id===id));
    };
    for(const [id,name] of shots){
      const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.id=id;
      b.onclick=()=>show(id,name);nav.append(b);
    }
    show(...shots[0]);
  };
  $('connect').onclick=pairSheet;
  function stopPreview(){
    if(previewTimer===null)return;
    clearInterval(previewTimer);previewTimer=null;
    audio.stop();audio.setMix(config);
    const play=$('engine-preview');
    if(play)play.textContent='试听引擎';
  }
  function soundSettings(){
    dialog('sound','声音设置');
    const slider=document.createElement('input'),play=document.createElement('button');
    slider.type='range';slider.min='0';slider.max='100';slider.step='1';slider.value=config.engineLevel;
    slider.setAttribute('aria-label','引擎音量');play.type='button';play.className='neutral';play.id='engine-preview';
    function syncControls(){slider.disabled=play.disabled=!config.effects;play.textContent='试听引擎';}
    syncControls();
    for(const [key,name,detail] of [
      ['music','比赛音乐','原创海湾赛道配乐'],
      ['effects','驾驶音效','引擎、轮胎、涡轮和比赛提示']
    ]){
      const label=document.createElement('label'),input=document.createElement('input');
      const copy=document.createElement('span'),title=document.createElement('strong'),note=document.createElement('small');
      label.className='sound-switch';input.type='checkbox';input.checked=config[key];input.setAttribute('aria-label',name);
      title.textContent=name;note.textContent=detail;copy.append(title,note);label.append(input,copy);body.append(label);
      input.onchange=()=>{stopPreview();config[key]=input.checked;audio.setMix(config);syncControls();save();};
    }
    const wrap=document.createElement('label'),caption=document.createElement('span'),value=document.createElement('output');
    wrap.className='engine-volume';caption.textContent='引擎音量';value.textContent=slider.value+'%';
    slider.oninput=()=>{config.engineLevel=Number(slider.value);audio.setMix({engineLevel:config.engineLevel});value.textContent=slider.value+'%';save();};
    wrap.append(caption,value,slider);body.append(wrap);
    const row=actions();row.append(play);
    play.onclick=async()=>{
      stopPreview();
      if(!await audio.unlock()){if(play.isConnected)play.textContent='声音设备未就绪';return;}
      if(!play.isConnected||sheetKind!=='sound'||!config.effects)return;
      stopPreview();audio.setMix({...config,music:false});audio.start();
      const began=performance.now();play.textContent='正在试听…';
      previewTimer=setInterval(()=>{
        const elapsed=(performance.now()-began)/1000;
        if(elapsed>=2.8){stopPreview();syncControls();return;}
        audio.update({speed:12+elapsed*8,steer:0,throttle:elapsed<2?.7:.1,boost:false,running:true});
      },45);
    };
    button(row,paused?'返回暂停菜单':'返回车库',dismiss,true);
  }
  $('sound-settings').onclick=soundSettings;
  function clearInput(){keys.clear();fingers.clear();pedals.clear();ignoreHeld=!!pad.held;}
  function useItem(){if(race&&!paused&&race.use()){if(stats)stats.tried.item=true;audio.tone(525,.08);hud();syncPad();}}
  function hud(){
    setText('laps',tutorialMode?'教学':practice?Math.max(0,20-Math.floor(race.time))+' 秒':race.lap+' / 3');setText('timer',timeText(race.time));setText('place',String(race.rank));
    if(!practice){
      const opponents=race.cars.slice(1),lead=Math.max(...opponents.map(car=>car.d));
      const gap=Math.round(Math.abs(lead-race.player.d));
      const caption=race.rank===1?'领先 '+gap+' 米':opponents.some(car=>car.finishTime!==null)?'头车已冲线':'距头车 '+gap+' 米';
      setText('race-gap',caption);
    }
    setText('speed', String(Math.round(race.player.speed*3.6)));setText('item',race.item?BayRace.items[race.item]+' · 使用':'道具空槽');
    $('item').classList.toggle('loaded',!!race.item);$('item').disabled=!race.item||race.phase!=='running';
    const count=race.phase==='countdown'?String(Math.max(1,Math.ceil(race.countdown))):performance.now()<goUntil?'GO!':'';
    if($('signal').textContent!==count){
      // Restart the pop animation on every new number.
      const s=$('signal');s.textContent=count;s.classList.remove('pop');void s.offsetWidth;if(count)s.classList.add('pop');
      s.classList.toggle('is-go',count==='GO!');
    }
    setText('announce',race.phase==='running'&&performance.now()>=goUntil?race.message:'');
    if(practice&&!tutorialMode&&stats){
      const t=stats.tried;
      const guide=!t.left||!t.right?'先左转，再右转，回到路中。':(!pad.ready||pad.dual)&&(!t.up||!t.down)?'试加速、减速，回正后巡航。':!t.item?'试着使用一次道具。':'自由试驾，留意过弯时的手感。';
      setText('practice-prompt',guide);
    }
    BayView.map($('map'),course.track,race,course.rivalColors);
  }
  function lobbyInert(value){
    for(const el of document.querySelectorAll('.mast,#garage,#lobby-footer'))el.inert=value;
  }
  function askStart(){
    if(garagePad.draft){Object.assign(config,garagePad.draft);renderConfig();}
    if(BayDrivers.control(pad).seen)start('race');
    else school.intro(true);
  }
  function start(kind='race'){
    if(typeof kind!=='string')kind='race';
    if(kind==='race'){BayDrivers.control(pad).seen=true;BayDrivers.save();}
    closeDialog();clearInput();audio.unlock();audio.start();cancelAnimationFrame(frame);
    tutorialMode=kind==='tutorial';practice=kind==='practice'||tutorialMode;tutorialDone=false;practiceComplete=false;paused=false;lobbyInert(true);prevCars=null;goUntil=0;
    if(kind==='race'||kind==='tutorial'){BayDrivers.control(pad).seen=true;BayDrivers.save();}
    $('race').classList.remove('boosting','pad-stale');
    race=new BayRace.Race(course.track,{assist:BayDrivers.current().assist,pace:BayDrivers.current().pace});stats=new DriveRun();
    if(practice){race.cars.splice(1);race.countdown=1;}
    if(tutorialMode){race.item=null;coach.begin(race,inputSource());}
    tips=null;
    if(kind==='race'){
      // Coach the first three races with short, one-time lines.
      let n=0;try{n=Number(localStorage.getItem(TIPS_KEY))||0;localStorage.setItem(TIPS_KEY,String(n+1));}catch(e){}
      if(n<3)tips={};
    }
    $('race').hidden=false;document.body.style.overflow='hidden';$('practice-tools').hidden=!practice||tutorialMode;$('coach').hidden=!tutorialMode;
    document.querySelector('.place').hidden=practice;setText('lap-label',tutorialMode?'新手':practice?'单车练习':'圈数');
    $('pause').focus();course.start(race,config);hud();syncPad();
    accumulator=0;lastTime=performance.now();lastHud=screenTime=0;frame=requestAnimationFrame(loop);audio.tone(360,.08);
  }
  function saveReport(){
    if(!stats||stats.seconds<.25)return null;
    if(stats.report)return stats.report;
    const driver=BayDrivers.current();
    const value=stats.summary(practice?'练习':'比赛',driver,pad,race);
    if(!practice)driver.results=[...driver.results,value].slice(-3);
    stats.report=driver.report=value;BayDrivers.save();return value;
  }
  function inputSource(){
    if(pad.ready&&performance.now()-pad.sampleAt<1000)return pad.dual?'dual':'single';
    if(lastInput)return lastInput;
    return matchMedia('(pointer:coarse)').matches?'touch':'keyboard';
  }
  function useHint(){
    return {keyboard:'按空格使用',touch:'点右下角道具按钮',dual:'按底边最左边的键使用',single:'按下键使用'}[inputSource()];
  }
  function tutorialEnd(completed){
    if(!race)return;
    if(completed!==undefined)tutorialDone=completed;
    audio.stop();practiceComplete=true;paused=true;cancelAnimationFrame(frame);clearInput();$('coach').hidden=true;
    dialog('practice-end',tutorialDone?'教学完成 🏁':'新手教学');syncPad();
    if(tutorialDone)para('转向、控速、道具你都试过了。');
    para('怎么赢：跑完 3 圈，第一个冲线。');
    const dl=document.createElement('dl');dl.className='drive-gestures';
    for(const [k,v] of [['走线','贴着路中开。压上红白路肩会明显减速。'],['控速','入弯前轻刹，出弯加速；不操作时自动巡航。'],
      ['道具','穿过金色「?」箱子拿道具，拿到就用：涡轮冲刺，飞盘追前车，浮标挡后车。'],['对手','贴身竞速模式下对手会咬得很紧，最后一圈也有机会反超。']]){
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd);
    }
    body.append(dl);
    const row=actions();button(row,'开始正式比赛',()=>start('race'),true,'START RACE');
    button(row,'再学一遍',()=>start('tutorial'),false,'TUTORIAL');button(row,'自由练习 20 秒',()=>start('practice'),false,'PRACTICE');
    button(row,'返回车库',leave,false,'GARAGE');
  }
  function practiceEnd(){
    if(!practice||!race)return;
    if(tutorialMode){tutorialEnd();return;}
    audio.stop();practiceComplete=true;paused=true;cancelAnimationFrame(frame);clearInput();BayDrivers.control(pad).seen=true;BayDrivers.save();dialog('practice-end','练习小结');syncPad();
    const report=saveReport();
    const t=stats.tried;
    para('转向　'+(t.left?'✓ 左转':'左转待试')+'　'+(t.right?'✓ 右转':'右转待试'));
    if(pad.dual||!pad.ready)para('控速　'+(t.up?'✓ 加速':'加速待试')+'　'+(t.down?'✓ 减速':'减速待试'));
    if(stats.seconds>0){
      const edge=Math.round(stats.edge/stats.seconds*100),sat=Math.round(stats.saturated/stats.seconds*100);
      para('练习 '+Math.round(stats.seconds)+' 秒，路肩时间 '+edge+'%，转向打满 '+sat+'%。');
      para(sat>30?'转向经常打满。如果觉得车身太窜，把转向灵敏度调低一档再试。':edge>25?'过弯前轻轻回拉刹车，出弯后向前压上边加速。':'如果还要倾得很深才转弯，可以把转向灵敏度调高一档。');
    }
    const row=actions();button(row,'开始正式比赛',()=>start('race'),true,'START RACE');button(row,'调整灵敏度',()=>school.tune(),false,'TUNING');
    button(row,'再练 20 秒',()=>start('practice'),false,'PRACTICE');if(report)button(row,'查看调试摘要',()=>school.report(report),false,'REPORT');button(row,'返回车库',leave,false,'GARAGE');
  }
  $('finish-practice').onclick=practiceEnd;
  function done(){
    audio.stop();audio.tone(800,.32);syncPad();dialog('finish','第 '+race.rank+' 名冲线');
    const time=para(timeText(race.time));time.className='result-time';
    const splits=[0,...race.splitTimes,race.time];
    const best=Math.min(...splits.slice(1).map((v,i)=>v-splits[i]));
    para('灯塔海岸 · 三圈完赛　最快单圈 '+timeText(best));
    if(race.rank>1)para('距冠军 '+stats.finishGap(race).toFixed(2)+' 秒');
    para(stats.pedalSummary()).className='race-result-data';
    if(stats.maxGas<.025)para(stats.withPad===0?'本场主要以自动巡航行驶。用手柄时先在车库连接，看到「双轴手柄」再将 USB-C 上边向前压。键盘按 ↑ 加速。':'本场油门峰值不足 3%。可以在「测试手柄」中将 USB-C 上边向前压，核对加速读数。');
    else if(stats.roadDragTime>stats.seconds*.18)para('超过六分之一的比赛时间受到路肩减速，出弯回到路中再加油更容易追近。');
    const report=saveReport();const row=actions();button(row,'再跑一场',()=>start('race'),true,'RACE AGAIN');button(row,'返回车库',leave,false,'GARAGE');if(report)button(row,'查看调试摘要',()=>school.report(report),false,'REPORT');
  }
  function loop(now){
    if(!race||paused)return;
    accumulator+=Math.min(.20,Math.max(0,(now-lastTime)/1000));lastTime=now;
    const keyboard=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
    const finger=[...fingers.values()].reduce((a,b)=>a+b,0);
    const sig=pad.signals(),fresh=pad.ready&&!ignoreHeld&&performance.now()-pad.sampleAt<320;
    const keySteer=fresh?(pad.held&1?-1:pad.held&2?1:0):0;
    const input=keyboard||finger||keySteer||(fresh?sig.steer:0);
    const keySpeed=Number(keys.has('arrowup')||keys.has('w'))-Number(keys.has('arrowdown')||keys.has('s'));
    const fingerSpeed=[...pedals.values()].reduce((a,b)=>a+b,0);
    const gas=keySpeed||fingerSpeed||(fresh?sig.throttle:0);
    const oldCount=Math.ceil(race.countdown),oldItem=race.item,oldPhase=race.phase;
    let simulated=0;
    while(accumulator>=1/60){
      const running=race.phase==='running';
      prevCars=race.cars.map(c=>({d:c.d,lane:c.lane,steer:c.steer}));
      race.step(1/60,input,gas);accumulator-=1/60;simulated+=1/60;
      if(running)stats.sample(1/60,race,input,gas,sig,pad.ready);
    }
    if(oldCount!==Math.ceil(race.countdown))audio.tone(race.countdown?430:740,.1);
    if(oldPhase==='countdown'&&race.phase==='running')goUntil=now+750;
    if(!oldItem&&race.item)audio.tone(900,.1);
    if(tutorialMode&&race.phase==='running'&&simulated&&coach.update(simulated,race,{steer:input,gas,source:inputSource()})==='finished'){tutorialEnd(true);return;}
    if(tips&&race.phase==='running'){
      const p=race.player;
      if(!tips.start&&race.time>1.4&&race.item){tips.start=true;race.say('你有「'+BayRace.items[race.item]+'」：'+useHint(),3.4);}
      else if(!tips.item&&!oldItem&&race.item&&race.time>2){tips.item=true;race.say('拿到「'+BayRace.items[race.item]+'」，'+useHint(),3);}
      if(tips.kerb!==-1){
        tips.kerb=p.edgeLoad>.35?(tips.kerb||0)+simulated:0;
        if(tips.kerb>.5){tips.kerb=-1;race.say('压到路肩会减速，回到灰色路面',2.6);}
      }
      if(!tips.last&&race.lap===3){tips.last=true;race.say('最后一圈！',1.8);}
    }
    const car=race.player;
    audio.update({speed:car.speed,steer:car.steer,throttle:car.throttle,boost:car.boost>0,running:race.phase==='running'});
    $('race').classList.toggle('boosting',car.boost>0);
    course.draw(race,Math.min(1,accumulator*60),prevCars);
    if(now-lastHud>=70||race.phase==='finished'){
      hud();
      // A connected pad that stops streaming for >1 s is called out loudly; the car is coasting straight.
      const stale=pad.ready&&race.phase==='running'&&performance.now()-pad.sampleAt>1000;
      $('race').classList.toggle('pad-stale',stale);
      $('race').classList.toggle('pad-off',!pad.ready&&!practice);
      setText('input-source',stale?'手柄信号中断 · 靠近电脑或检查电量':pad.ready?(pad.dual?'双轴手柄':'单轴手柄')+(sig.valid?'':' · 等待体感'):'手柄未连接 · 键盘 / 触屏');
      setText('drive-feedback',describe(car.steer,car.throttle,true)+(car.edgeLoad>.2?' · 路肩减速':''));lastHud=now;}
    if(now-screenTime>=650){syncPad();screenTime=now;}
    syncValues(now);
    if(practice&&!tutorialMode&&race.time>=20){practiceEnd();return;}
    if(race.phase==='finished'){done();return;}
    frame=requestAnimationFrame(loop);
  }
  function pause(reason=''){
    if(!race||race.phase==='finished'||paused)return;
    audio.stop();paused=true;resumeReason=reason;cancelAnimationFrame(frame);clearInput();syncPad();pauseSheet();
  }
  function pauseSheet(){
    dialog('pause','比赛暂停');syncPad();para(resumeReason||'回到赛道后从当前位置继续。');
    if(pad.phase==='reconnecting')para(pad.message).setAttribute('role','status');
    const row=actions();button(row,'继续比赛',resume,true,'RESUME');button(row,'声音设置',soundSettings,false,'SOUND');button(row,'驾驶调校',()=>school.tune(),false,'TUNING');button(row,'手柄设置',pairSheet,false,'CONTROLLER');if(practice)button(row,tutorialMode?'结束教学':'结束练习',practiceEnd,false,'END PRACTICE');button(row,'返回车库',leave,false,'GARAGE');
  }
  function resume(){
    audio.unlock();audio.start();closeDialog();clearInput();paused=false;lastTime=performance.now();accumulator=0;
    frame=requestAnimationFrame(loop);syncPad();$('pause').focus();
  }
  function leave(){
    audio.stop();cancelAnimationFrame(frame);closeDialog();clearInput();race=null;paused=false;practice=false;practiceComplete=false;tutorialMode=false;tips=null;$('coach').hidden=true;lobbyInert(false);$('race').hidden=true;
    document.body.style.overflow='';syncPad();stand.draw();$('go').focus();
  }
  $('go').onclick=askStart;$('pause').onclick=()=>pause();$('item').onclick=useItem;
  document.querySelectorAll('[data-steer]').forEach(b=>{
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);lastInput='touch';fingers.set(e.pointerId,Number(b.dataset.steer));e.preventDefault();};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>fingers.delete(e.pointerId);
  });
  document.querySelectorAll('[data-speed]').forEach(b=>{
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);lastInput='touch';pedals.set(e.pointerId,Number(b.dataset.speed));e.preventDefault();};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>pedals.delete(e.pointerId);
  });
  document.addEventListener('keydown',e=>{
    if(!race||race.phase==='finished'||sheet.open)return;
    const key=e.key.toLowerCase();
    if(!['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s',' ','escape','p'].includes(key))return;
    e.preventDefault();lastInput='keyboard';
    if(key==='escape'||key==='p'){if(!e.repeat)pause();return;}
    if(key===' '){if(!e.repeat)useItem();}else keys.add(key);
  });
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>{stopPreview();clearInput();if(!sheet.open)pause('窗口已切换，比赛进度已暂停。');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPreview();pause('离开页面时已暂停。');}});
  window.addEventListener('pagehide',()=>{stopPreview();audio.stop();if(pad.device)pad.close();});
})();
