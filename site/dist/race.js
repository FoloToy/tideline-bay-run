(() => {
  'use strict';
  const gameClock = window.MotionRuntime || window;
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
  const meshVersion=6;
  function save(){try{localStorage.setItem('tideline.garage.v1',JSON.stringify({...config,builds,meshVersion}));}catch(e){}}
  const stand=new BayView.Stand($('display-car')),course=new BayView.Course($('world'));
  // The panels lie over the scene, so the car is framed in what they leave free.
  const opening=document.querySelector('.stage-window');
  stand.window=()=>{
    const a=opening.getBoundingClientRect(),b=stand.canvas.getBoundingClientRect();
    return a.width>40&&a.height>40?{x:(a.left-b.left)/b.width,y:(a.top-b.top)/b.height,w:a.width/b.width,h:a.height/b.height}:null;
  };
  stand.asleep=()=>!!race||$('sheet').open||document.hidden;
  let race=null, paused=false, lastTime=0, accumulator=0, frame=0, lastHud=0, screenTime=0, prevCars=null, goUntil=0, note={text:'',until:0}, struck=0, stunned=false, entrants=[];
  // Build the race scene while the player browses the garage, so 开始比赛 responds instantly.
  const idle=window.requestIdleCallback||(f=>setTimeout(f,1200));
  catalog.ready.then(()=>course.ahead(window.requestIdleCallback||(f=>setTimeout(f,16)),()=>!!race||document.hidden,()=>$('sheet').open));stand.busy=()=>!course.built;window.BayGauge?.watch(course);
  // Then the cars the player is likely to look at next: this one's other kits, and the rest of the line-up.
  const forge=build=>{
    if(navigator.deviceMemory<4)return;
    catalog.prepare?.([...catalog.accessories.map(k=>[build.model,1,k.id]),...catalog.models.map(m=>[m.id,1,builds[m.id]?.kit||'stock']),...catalog.models.map(m=>[m.id,1,'stock'])]);
  };
  // Opening an AudioContext costs ~100 ms; do it after the first garage gesture, not on 开始比赛.
  const warmAudio=()=>{removeEventListener('pointerdown',warmAudio,true);removeEventListener('keydown',warmAudio,true);idle(()=>audio.unlock(),{timeout:1500});};
  addEventListener('pointerdown',warmAudio,true);addEventListener('keydown',warmAudio,true);
  let sheetKind='', resumeReason='';
  let startingGrid;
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
  const tintCard=(id,paint)=>cards.get(id).parentNode.style.setProperty('--paint',catalog.paints.find(p=>p.id===paint).color);
  // The picture on the card takes a few frames' worth of work, so it follows once the click has been answered.
  let cardDue=0,cardOwed=false;
  function syncCard(){
    if(!cardDue)cardDue=setTimeout(async()=>{await stand.ready();cardDue=0;cardOwed=!!race;if(!race){printCard();save();}},180);
  }
  function printCard(){
    if(garagePad?.draft)return;
    const img=cards.get(config.model);
    img.src=stand.thumbnail();tintCard(config.model,config.paint);
    Object.assign(builds[config.model],{thumb:img.src,stale:false});
  }
  function setAngle(side,glide=false){stand.face(side,glide);markView(side);}
  stand.onRotate=()=>markView(null);
  let shownView=null;
  stand.onTurn=view=>{if(view!==shownView){shownView=view;markView(view);}};
  const heavy=catalog.models.map(m=>m.mass),lightest=Math.min(...heavy),span=Math.max(...heavy)-lightest;
  function facts(model){
    const list=$('car-facts');list.replaceChildren();
    const line=(name,value)=>{
      const row=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');
      term.textContent=name;detail.append(value);row.append(term,detail);list.append(row);
    };
    line('动力',model.power);line('车身',model.body);
    const pips=document.createElement('span'),level=1+Math.round((model.mass-lightest)/span*4);
    pips.className='mass-pips';pips.setAttribute('role','img');pips.setAttribute('aria-label',level+' / 5');
    for(let i=0;i<5;i++){const pip=document.createElement('i');if(i<level)pip.className='on';pips.append(pip);}
    line('抗撞',pips);
  }
  function showBuild(build,side){
    const model=catalog.models.find(o=>o.id===build.model),plate=document.querySelector('.studio-name');
    if($('model-en').textContent!==model.line){
      facts(model);plate.classList.remove('swap');void plate.offsetWidth;plate.classList.add('swap');
    }
    setText('car-name',model.name);setText('class-tag',model.type);setText('model-en',model.line);
    setText('maker',model.make);setText('paint-name',catalog.paints.find(p=>p.id===build.paint).name);
    for(const [id,value] of [['paints',build.paint],['kits',build.kit],['model-cards',build.model]])
      for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset.id===value));
    stand.set(build);idle(()=>forge(build),{timeout:2500});
    if(side)setAngle(side);
  }
  function renderConfig(side){
    if(garagePad){garagePad.draft=null;garagePad.notice='';garagePad.draw();}
    const was=builds[config.model],stock=config.paint===catalog.models.find(m=>m.id===config.model).paint&&config.kit==='stock';
    const stale=was.stale||was.paint!==config.paint||was.kit!==config.kit||!was.thumb&&!stock;
    builds[config.model]={paint:config.paint,kit:config.kit,thumb:stale?null:was.thumb,stale};
    showBuild(config,side);
    // The card always shows this exact build, including its newly installed parts.
    if(stale)syncCard();
    save();
  }
  for(const entry of catalog.models){
    const b=document.createElement('button');b.type='button';b.className='car-card';b.dataset.id=entry.id;b.dataset.no=entry.no;
    const image=document.createElement('img');image.alt='';
    image.src=builds[entry.id].thumb||snapshots[entry.id]||'showroom/'+entry.id+'.webp';b.append(image);cards.set(entry.id,image);tintCard(entry.id,builds[entry.id].paint);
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
  angleButtons.forEach(b=>b.onclick=()=>setAngle(b.dataset.angle,true));
  garagePad=new GaragePad({root:$('garage-pad'),config,lists,builds,show:showBuild,commit:renderConfig,start:askStart,sync:syncPad});
  renderConfig('front');BayView.map($('route'),course.track);stand.wake();
  new ResizeObserver(()=>stand.draw()).observe($('display-car'));
  function dialog(kind,title){
    if(garagePad.draft)garagePad.cancel();
    if(sheetKind==='sound')stopPreview();
    if(sheetKind==='test'&&kind!=='test')tester.stop();
    if(sheetKind==='school'&&kind!=='school')school.stop();
    if(sheetKind==='grid'&&kind!=='grid')startingGrid.close();
    sheetKind=kind;sheet.dataset.screen=kind;body.replaceChildren();const h=document.createElement('h2');h.textContent=title;body.append(h);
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
  function closeDialog(){if(sheetKind==='grid')startingGrid.close();delete sheet.dataset.screen;if(sheetKind==='sound')stopPreview();if(sheetKind==='test')tester.stop();if(sheetKind==='school')school.stop();sheetKind='';padAction=null;if(sheet.open)sheet.close();syncPad();if(!race)stand.wake();}
  function dismiss(){if(paused&&practiceComplete)practiceEnd();else if(paused)pauseSheet();else if(race&&race.phase==='finished')done();else closeDialog();}
  $('close').onclick=dismiss;
  sheet.addEventListener('cancel',e=>{e.preventDefault();if(!['pause','finish','practice-end'].includes(sheetKind))dismiss();});
  function help(){
    dialog('help','怎么开');
    para('屏幕朝你，三键在下。哪只手压低，车就往哪边转。');
    para('USB-C 上边往前压加速，往自己回拉刹车。穿过金色问号箱，按最左键放道具。');
    para('长按中键打开菜单。方向感觉偏了，轻按一下中键，当前握姿就是直行。');
    para('键盘用方向键驾驶，空格放道具。三圈后按冲线顺序排名。');
    const row=actions();button(row,'新手教学（约 1 分钟）',()=>start('tutorial'),true,'教学');button(row,'回到车库',closeDialog);
  }
  $('help').onclick=help;$('tutorial-link').onclick=()=>start('tutorial');$('controls').onclick=help;
  class RacePad extends PassportPad {
    constructor(slot){
      super(slot,link=>padChanged(link),()=>{},id=>pads.some(other=>other!==this&&(other.device?.id===id||other.retryDevice?.id===id)));
      this.clearDrive();this.claim=0;this.autoReconnect=true;this.tested=false;this.lastReady=false;
      const model=catalog.models[slot];
      this.build={model:model.id,paint:model.paint,kit:'stock'};
    }
    resetLink(){this.clearDrive();this.claim=0;}
    clearDrive(){this.badGripAt=this.flatAt=this.uprightAt=null;this.gripCentered=false;this.gridPitch=null;this.rest=DriveTuning.restingGrip();this.lastPose=null;this.angle=0;this.pitch=0;this.center=null;this.held=0;this.menuAt=null;this.menuArmed=false;this.ignoreHeld=false;this.valid=false;this.sampleAt=-Infinity;this.dual=false;this.savedProfile=null;this.baseProfile=null;}
    get ready(){return this.phase==='paired'&&!!(this.flags&16)&&!(this.flags&4);}
    get inverted(){
      return this.ready && this.badGripAt!==null && this.sampleAt-this.badGripAt>=400 &&
        performance.now()-this.sampleAt<250;
    }
    get sample(){return {roll:this.angle,pitch:this.dual?this.pitch:null,valid:this.valid,at:this.sampleAt};}
    ping(){return this.write(this.claim?[1,1,this.wireSlot,this.claim]:[1,1,this.wireSlot]);}
    recall(){
      this.savedProfile=this.ready?DriveTuning.profile(BayDrivers.control(this).profile):null;
      this.baseProfile=this.savedProfile||null;this.center=null;
      this.gripCentered=false;this.flatAt=this.uprightAt=null;
      this.rest=DriveTuning.restingGrip();
    }
    centerAtRest(automatic=false){
      if(!automatic && this.flatAt!=null && this.sampleAt-this.flatAt>=500){
        // Ready was pressed with the pad on the table. The next upright
        // grip, even if it arrives during the countdown, sets the zero.
        this.gripCentered=false;
        this.uprightAt=null;
        this.rest=DriveTuning.restingGrip();
        return false;
      }
      const now=performance.now(),rest=this.ready && this.dual && (this.rest.read(now,automatic) || this.rest.read(now,true));
      if(!rest)return false;
      // Auto-center only near a natural upright grip. A held steering or
      // pedal command must never gradually become a new zero.
      const known=race && this.gridPitch!=null;
      if(automatic && (Math.abs(rest.roll)>12 || (known?rest.pitch<-12:Math.abs(rest.pitch)>21)))return false;
      // On the grid people already lean on the gas, or still pull the brake. Neither is a new hold.
      if(known)rest.pitch=Math.min(rest.pitch,this.gridPitch);
      // A session offset is temporary. Keep the driver's saved steering
      // axes and pedal ranges intact, even if players swap seats.
      this.baseProfile=DriveTuning.recenter(this.savedProfile || DriveTuning.baseline(true),rest.roll,rest.pitch);
      this.gripCentered=true;this.center=rest.roll;
      return true;
    }
    // The hold while waiting for the lights counts, not the one minutes ago in the garage.
    toGrid(){
      this.gridPitch=this.gripCentered?this.baseProfile?.center.pitch??null:null;
      this.rest=DriveTuning.restingGrip();
    }
    // A tap on the middle key during a race: the wheel only. The pedals and the saved driver stay as they are,
    // and a bend is no moment to say which way is straight.
    straighten(){
      if(!this.valid||performance.now()-this.sampleAt>320||!this.baseProfile)return;
      const level=Math.abs(this.angle)<=16,moved=level && DriveTuning.recenter(this.baseProfile,this.angle,this.baseProfile.center.pitch);
      if(moved){this.gripCentered=true;this.baseProfile=moved;this.center=this.angle;}
      const who=race.playerCount>1?seatName(this)+' · ':'';
      note={text:who+(moved?'方向已回正':'端平手柄，再按中键'),until:performance.now()+1500};
    }
    recenter(){
      if(!this.valid||performance.now()-this.sampleAt>320)return false;
      const moved=this.savedProfile?DriveTuning.recenter(this.savedProfile,this.angle,this.pitch):DriveTuning.baseline(this.dual,this.angle,this.pitch);
      if(!moved)return false;
      this.gripCentered=true;this.baseProfile=moved;this.center=this.angle;
      if(this.savedProfile){this.savedProfile=moved;BayDrivers.control(this).profile=moved;BayDrivers.save();}
      return true;
    }
    packet(v){
      if(v.byteLength===4&&v.getUint8(0)===1&&v.getUint8(1)===1&&v.getUint8(2)===this.wireSlot){
        this.lastAck=performance.now();
        const flags=v.getUint8(3);
        if(!(flags&8)){this.close('手柄固件较旧，请升级到最新的 AI PASSPORT 默认固件，方法见下方「恢复默认固件」。');return;}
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
      const previousAt=this.sampleAt;
      this.sampleAt=performance.now();
      const measured=v.getUint8(dual?6:4)===1;
      // The pad's guard compares absolute source values. Portrait roll is
      // +90° at wheel neutral. Only warn for a sustained *inverted* grip,
      // never for full steering, a single noisy sample or a stalled link.
      // Passing through the table plane while picking up the pad can
      // briefly read -20°. Require a clearly reversed top edge (-0.5 g).
      if(dual && measured && wireRoll>=-90 && wireRoll <= -30) {
        if(this.badGripAt===null || this.sampleAt-previousAt>250)this.badGripAt=this.sampleAt;
      }else this.badGripAt=null;
      this.valid=measured && !!pose && Math.abs(pose.roll)<=90;
      const learning=dual && (!race || race.phase==='countdown');
      // A deep push and a parked wheel can both be nearly flat. Never
      // erase a learned grip mid-gesture, or learn a held brake on return.
      if(learning && measured && Math.abs(wireRoll)<16 && Math.abs(Math.cos(v.getInt16(3,true)*Math.PI/18000))>.96){
        if(this.flatAt==null || this.sampleAt-previousAt>250)this.flatAt=this.sampleAt;
      }else this.flatAt=null;
      if(this.valid){
        this.angle=pose.roll;this.pitch=pose.pitch;
        this.lastPose=this.sample;
        if(learning && !this.held){
          if(Math.abs(this.pitch)<=28)this.uprightAt??=this.sampleAt;
          this.rest.add(this.lastPose);
          if((race || !this.gripCentered) && sheetKind!=='school')this.centerAtRest(true);
        }
      }
      if(this.valid&&this.center===null){
        // Pairing can finish while the driver is lifting the controller off the desk.
        // Use the stored ranges while waiting for the first resting grip.
        this.baseProfile=this.savedProfile||(dual?DriveTuning.baseline(true):DriveTuning.baseline(false,this.angle));
        this.center=this.baseProfile.center.roll;
      }
      if(!this.held){this.menuArmed=true;this.ignoreHeld=false;}
      const edge=this.menuArmed&&old===0?this.held:0;
      if(!race)syncValues();
      if(document.hidden)return;
      if(sheetKind==='grid'){startingGrid.input(this,edge);return;}
      if(sheetKind==='test'){if(this===panelPad)tester.sample(this,old);return;}
      if(sheetKind==='keycheck'){
        if(this===panelPad)readKeys(this,edge);
        return;
      }
      if(sheetKind==='school'&&school.mode==='capture'){
        if(this===school.ui.pad && this.valid)school.captureFrame(this.sample,edge===4);
        return;
      }
      if(sheetKind){
        if(sheetKind==='pad'&&this===panelPad)lightKeys(this.held);
        if(edge&&hasPadMenu())navigatePadMenu(edge);
        return;
      }
      if(!race){
        if(!edge || MotionLessons.open)return;
        if(this!==pad){openGrid();return;}
        if(edge===4)garagePad.confirm();
        if(edge===1||edge===2)garagePad.turn(edge===1?-1:1);
        return;
      }
      const seat=racePads.indexOf(this);
      if(seat<0||this.ignoreHeld)return;
      // Either thumb throws: the left one rests on the bottom key, the right one on the top key.
      if((this.held&4)&&!(old&4)||dual&&edge===1)useItem(seat);
      if(!dual)return;
      // The middle key means the same in every game of the arcade: held it opens the menu,
      // tapped it takes the present hold as straight. The arcade's own menu answers first.
      if(!this.held && this.menuAt!=null && this.sampleAt-this.menuAt<480)this.straighten();
      if(this.held!==2)this.menuAt=null;
      else if(this.sampleAt-(this.menuAt??=this.sampleAt)>1250){this.menuAt=null;this.ignoreHeld=true;pause();}
    }
    driveInput(signal=this.signals()){
      const neutral={steer:0,gas:0};
      if(!this.ready||this.ignoreHeld||performance.now()-this.sampleAt>320)return neutral;
      // Old single-axis firmware has no pedals to spare, so its keys still steer.
      const key=this.dual?0:this.held&1?-1:this.held&2?1:0;
      return {steer:key||signal.steer,gas:signal.throttle};
    }
    signals(){
      const neutral={valid:false,steer:0,throttle:0,steerDegrees:0,throttleDegrees:0};
      // Bridge an isolated invalid notification without refreshing its
      // timestamp. A stalled or disconnected wheel always coasts.
      const now=performance.now();
      if(!this.ready || !this.baseProfile || !this.lastPose || (!this.valid && now-this.lastPose.at>140))return neutral;
      if(!race && this.flatAt!=null && this.sampleAt-this.flatAt>1350)return neutral;
      const s=DriveTuning.map(this.baseProfile,this.lastPose,BayDrivers.current().settings,now);
      // The garage should not show a pedal press as the wheel is lifted.
      // Keep steering live for someone who goes straight into a turn.
      if(this.dual && !this.gripCentered && (!race || race.phase==='countdown') &&
         (this.uprightAt==null || this.sampleAt-this.uprightAt<1200) &&
         (!sheetKind || sheetKind==='grid' || sheetKind==='pad' || sheetKind==='keycheck')){
        s.throttle=s.throttleDegrees=0;
      }
      // Near a flat screen, bank is almost unobservable. Preserve a deep
      // forward push without turning a few degrees of noise into full lock.
      if(this.dual && Math.abs(this.lastPose.pitch)>55){
        const weight=Math.max(0,(75-Math.abs(this.lastPose.pitch))/20);
        s.steer*=weight;s.steerDegrees*=weight;
      }
      if(!this.dual&&config.reverse&&!this.savedProfile){s.steer=-s.steer;s.steerDegrees=-s.steerDegrees;}
      return s;
    }
  }
  let padAction=null;
  function hasPadMenu(){
    return ['pad','pause','finish','practice-end','sound','help'].includes(sheetKind)||
      (sheetKind==='school'&&school.mode!=='capture');
  }
  function padButtons(){return Array.from(body.querySelectorAll('.dialog-actions button:enabled'));}
  function selectPadAction(target){
    let hint=body.querySelector('.pad-menu-hint');
    if(!pads.some(p=>p.ready)||!hasPadMenu()){
      padAction?.removeAttribute('data-pad-selected');padAction=null;hint?.remove();return;
    }
    const buttons=padButtons();
    target=target||buttons.find(b=>b.classList.contains('primary'))||buttons[0];
    if(!target)return;
    padAction?.removeAttribute('data-pad-selected');
    padAction=target;target.dataset.padSelected='true';
    if(!hint){hint=document.createElement('p');hint.className='pad-menu-hint';hint.dataset.padSkip='';body.querySelector('h2').after(hint);}
    hint.textContent='上键、中键选择，按下键「'+target.textContent+'」';
    syncPad();
  }
  function navigatePadMenu(edge){
    const buttons=padButtons();
    if(!buttons.length)return;
    if(!buttons.includes(padAction))selectPadAction();
    if(edge===4){padAction?.click();return;}
    if(edge!==1&&edge!==2)return;
    const next=buttons[(buttons.indexOf(padAction)+(edge===2?1:-1)+buttons.length)%buttons.length];
    selectPadAction(next);next.focus();
  }
  body.addEventListener('focusin',e=>{
    if(pads.some(p=>p.ready)&&hasPadMenu()&&e.target.matches('.dialog-actions button:enabled')&&padAction!==e.target)selectPadAction(e.target);
  });
  function describe(steer,gas,dual){
    const turn=Math.abs(steer)<.02?'直行':(steer<0?'左转 ':'右转 ')+Math.round(Math.abs(steer)*100)+'%';
    return turn+'　·　'+(!dual||Math.abs(gas)<.02?'自动巡航':(gas>0?'加速 ':'刹车 ')+Math.round(Math.abs(gas)*100)+'%');
  }
  const pads=Array.from({length:4},(_,i)=>new RacePad(i));
  let pad=pads[0],panelPad=pad,racePads=[],checkMask=0,checkHoldAt=null;
  function joined(){return pads.filter(p=>p.ready);}
  function nextPad(){return pads.find(p=>!p.device&&!p.retryDevice&&p.phase!=='connecting');}
  function numberOf(p){return p.slot+1;}
  // Every seat shows the model that will race, photographed in the same pit box.
  const gridThumbs=new Map();
  function gridThumbnail(build,seat){
    const key=[build.model,build.paint,build.kit,stand.r?'':seat].join('/');
    if(!gridThumbs.has(key)){
      if(gridThumbs.size>60)gridThumbs.delete(gridThumbs.keys().next().value);
      gridThumbs.set(key,stand.portrait(build,seat,build.kit==='wing'?'rear':'front'));
    }
    return gridThumbs.get(key);
  }
  startingGrid=new BayStartingGrid({pads,lists,pair:pairNow,thumbnail:gridThumbnail,sync:syncPad,track:course.track,
    forge:builds=>catalog.prepare?.(builds.map(b=>[b.model,BayView.detail(builds.length),b.kit])),launch:crew=>start('race',crew)});
  const tester=new PadCheck();
  const school=new DrivingSchool({pad,body,voiceOn:()=>config.effects,title:dialog,text:para,buttons:actions,btn:button,describe,pair:pairNow,sync:syncPad,
    practice:()=>start('practice'),tutorial:()=>start('tutorial'),start:()=>start('race'),pauseSheet,isPaused:()=>paused,
    onAssist:()=>{if(race)race.assist=BayDrivers.current().assist;},
    back:()=>{if(paused&&practiceComplete)practiceEnd();else if(paused)pauseSheet();else if(race&&race.phase==='finished')done();else closeDialog();},
    setProfile:profile=>{
      const valid=DriveTuning.profile(profile);if(!valid)return;
      const link=school.ui.pad;BayDrivers.control(link).profile=valid;BayDrivers.save();link.savedProfile=link.baseProfile=valid;link.center=link.angle;link.gripCentered=true;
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
    const create=()=>{BayDrivers.add(input.value);driverList();pads.forEach(p=>p.recall());closeDialog();};
    button(actions(),'保存车手',create,true);input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)create();};input.focus();
  }
  driverList();
  $('driver-list').onchange=e=>{
    if(e.target.value==='new'){driverList();newDriver();return;}
    BayDrivers.select(Number(e.target.value));driverList();pads.forEach(p=>p.recall());
  };
  $('race-pace').onchange=e=>{BayDrivers.current().pace=e.target.value;BayDrivers.current().paceChosen=true;BayDrivers.save();};
  $('driving-school').onclick=()=>{school.ui.pad=pad;school.intro(false);};
  function seatName(p){return numberOf(p)+'P';}
  function updateCrew(){
    const members=pads.filter(p=>p.ready||p.phase==='connecting'||p.phase==='reconnecting'||p.phase==='paired');
    const count=joined().length;
    setText('crew-count',count+' / 4 手柄');
    const roster=$('crew-seats');roster.replaceChildren();
    for(let i=0;i<4;i++){
      const link=members.find(member=>member.slot===i),b=document.createElement('button');b.type='button';b.className='crew-seat';
      b.style.setProperty('--seat',(BayView.playerColors||['#ffb182','#9bd9fa','#ffe88b','#a0e8ca'])[i]);
      const n=document.createElement('b'),label=document.createElement('span');n.textContent=(i+1)+'P';
      label.textContent=link?(link.ready?(link.name||'已就位'):(link.phase==='reconnecting'?'正在重连':'连接中')):'空位';
      b.append(n,label);b.disabled=!link;b.onclick=()=>manage(link);roster.append(b);
    }
    $('crew-join').disabled=!nextPad()||members.some(p=>p.phase==='connecting');
    $('crew-join').textContent=count===4?'四位玩家已就位':count?'＋ 再加入一只手柄':'连接第 1 只手柄';
    $('garage-pad').hidden=!count;
    $('dot').classList.toggle('on',count>0);
    const link=count?pad:panelPad;
    $('connect').dataset.phase=link.phase;
    $('dot').classList.toggle('wait',['reconnecting','connecting'].includes(link.phase));
    $('connect').querySelector('span').textContent=count?'手柄已连接':link.phase==='connecting'?'正在连接':link.phase==='reconnecting'?'正在重连':'连接手柄';
    setText('controller-status',count>1?count+' 位车手已连接':link.message==='待配对'?'键盘 / 触屏可直接出发':link.message);
  }
  function padChanged(link){
    const wasReady=link.lastReady;link.lastReady=link.ready;
    if(link.ready&&!wasReady){
      link.recall();link.ignoreHeld=true;
      if(paused&&resumeReason.includes('中断')&&racePads.every(p=>p.ready))
        resumeReason='手柄已重新连接，按下键「继续比赛」回到赛道。';
    }
    if(!race){
      const members=joined();
      pad=members[0]||pads[0];
      if(!wasReady&&link.ready&&pad===link)garagePad.draw();
      if(wasReady&&!link.ready){garagePad.cancel();garagePad.index=0;garagePad.draw();}
    }
    if(link.phase==='idle'){link.tested=false;link.manageExtras=false;}
    startingGrid.changed(link);updateCrew();
    if(wasReady&&!link.ready&&racePads.includes(link)&&race&&race.phase!=='finished'&&!paused){
      pause(seatName(link)+' 手柄连接中断。重新连接后按下键继续。');
    }else if(sheetKind==='school'&&school.ui.pad===link)school.connectionChanged();
    else if(sheetKind==='test'&&panelPad===link){if(!link.ready)tester.reset();testSheet();}
    else if((sheetKind==='pad'||sheetKind==='keycheck'&&!link.ready)&&panelPad===link)pairSheet();
    else if(paused&&sheetKind==='pause')pauseSheet();
    if(sheet.open&&wasReady!==link.ready)selectPadAction();
    syncPad();
  }
  function syncPad(){
    for(const link of pads){
      if(link.phase!=='paired'||link.flags&4)continue;
      const i=racePads.indexOf(link),id=seatName(link);
      let lines=[id+' 海湾车库','车库','中选 下确认'];
      if(!race&&!sheet.open){
        if(link===pad){lines=garagePad.lcd();lines[0]=id+' 海湾车库';}
        else lines=[id+' 海湾车库',link.build.model,'下键选车'];
      }
      if(sheetKind==='grid')lines=startingGrid.lcd(link);
      if(sheetKind==='warm')lines=[id+' 准备发车','等待中','请稍候'];
      if(sheetKind==='pad')lines=[id+' 体感手柄','已连接',link===panelPad?'中选 下确认':'请在网页操作'];
      if(race&&i>=0){
        const car=race.cars[i],rank=race.rankOf(i),lap=race.lapOf(i);
        if(car.finishTime!==null)lines=[id+' 冲线','第 '+rank+' / 6 名',timeText(car.finishTime)];
        else if(paused)lines=[id+' 暂停','已暂停','下键继续'];
        else if(race.phase==='countdown')lines=[id+' 准备发车',String(Math.ceil(race.countdown)),link.inverted?'三键朝下横握':'保持方向'];
        else{const itemNames={boost:'加速',disc:'飞盘',buoy:'浮标'};lines=[id+' '+lap+'/3圈 第'+rank+'名',Math.round(car.speed*3.6)+' 公里/时',car.item?'道具：'+(itemNames[car.item]||car.item):'拾取道具箱'];}
        if(tutorialMode&&!paused&&!practiceComplete)lines=coach.lcd();
        else if(practice&&!paused)lines=[id+' 自由练习',Math.max(0,20-Math.floor(race.time))+' 秒','倾斜控制方向'];
        if(practiceComplete)lines=[id+' 练习完成','已完成','下键发车'];
      }
      if(sheetKind==='school'&&school.mode==='capture'&&link===school.ui.pad)lines=[id+' 手柄校准',school.lcd||'保持居中','请保持静止'];
      if(sheetKind==='keycheck')lines=link===panelPad?[id+' 按键检测',[4,2,1].map(m=>checkMask&m?'好':'--').join('  '),'请逐个按三键']:[id+' 等待中','检测 '+seatName(panelPad),'请稍候'];
      if(sheet.open&&hasPadMenu()&&padAction?.isConnected)lines[2]='下键 '+(padAction.dataset.padLcd||'确认');
      if(sheetKind==='test'&&link===panelPad)lines=[id+' 手柄测试',tester.code||'测试输入',tester.code?'核对网页显示':'倾斜或按键'];
      link.display(lines);
    }
    syncWidgets();
  }
  const W=PassportPad.W;
  let padRotation=1,valuesAt=0;
  try{if(localStorage.getItem('tideline.pad.rotation')==='3')padRotation=3;}catch(e){}
  function widgetScene(link){
    if(!link.dual)return [];
    const bars=[{type:W.BAR,src:0,range:100,label:'转向'},{type:W.BAR,src:1,range:100,label:'油门'}];
    const guard={type:W.GUARD,src:3,range:50,label:'三键朝下'};
    const menu={type:W.KEYS,label:'确认|下|上'};
    const drill=sheetKind==='grid'&&startingGrid.seats[link.slot].practice;
    if(drill)return [{type:W.KEYS,label:drill.step.id==='item'?'道具||退出':'|菜单|退出'}];
    if(sheetKind==='school'&&school.mode==='capture'&&link===school.ui.pad)return [{type:W.KEYS,label:'保存|-|-'}];
    if(['test','keycheck'].includes(sheetKind)&&link===panelPad)return [...bars,{type:W.KEYS,label:'1|2|3'}];
    if(race&&!paused&&!sheet.open&&racePads.includes(link))return [...bars,{type:W.NUMBER,src:2,label:'时速'},{type:W.KEYS,label:'道具|菜单|'},guard];
    if(sheet.open)return [menu];
    return [...bars,menu,guard];
  }
  function syncWidgets(){for(const link of pads)if(link.canWidgets)link.widgets(widgetScene(link),padRotation);}
  function syncValues(now=performance.now()){
    if(now-valuesAt<90)return;valuesAt=now;
    for(const link of pads){
      if(!link.canWidgets||!link.dual)continue;
      const i=racePads.indexOf(link),car=race&&!paused&&i>=0?race.cars[i]:null;
      const s=car||link.signals();link.values([s.steer*100,s.throttle*100,car?car.speed*3.6:0,link.inverted?100:0]);
    }
  }
  /* One firmware for every motion game: the shared guide explains installing it and
     can start pairing this seat straight away. */
  function firmwareLinks(label='没有「体感手柄」？恢复默认固件'){
    const links=document.createElement('div');links.className='firmware-links';
    const link=panelPad,guide=PadSetup.link(label,()=>({game:'海湾竞速',
      onConnect:link&&!link.ready&&!['connecting','paired'].includes(link.phase)?()=>pairNow(link):null}));
    guide.classList.add('fw-link');links.append(guide);body.append(links);
  }
  function manage(link){panelPad=link;link.manageExtras=link.ready;pairSheet();}
  function joinNext(){
    const link=nextPad();if(!link)return;
    manage(link);
  }
  $('crew-join').onclick=()=>openGrid();
  $('connect').onclick=()=>manage(race?racePads.find(p=>!p.ready)||pad:joined()[0]||nextPad()||pad);
  function afterSetup(){
    if(paused){pauseSheet();return;}
    closeDialog();
  }
  function keyLegend(dual){
    const grid=document.createElement('div');grid.className='crew-keymap';
    // In the order they sit in the hand: along the bottom edge, or down the side.
    const labels=[['下键','确认',4],['中键','下一项',2],['上键','上一项',1]];
    if(!dual)labels.reverse();
    for(const [key,action,mask] of labels){
      const cell=document.createElement('div'),cap=document.createElement('kbd'),hint=document.createElement('span');
      cap.textContent=key;hint.textContent=action;cell.dataset.key=mask;cell.append(cap,hint);grid.append(cell);
    }
    body.append(grid);
  }
  function lightKeys(mask){
    for(const el of body.querySelectorAll('[data-key]')){
      el.classList.toggle('held',Boolean(mask&Number(el.dataset.key)));
      el.classList.toggle('lit',sheetKind==='keycheck'&&Boolean(checkMask&Number(el.dataset.key)));
    }
  }
  function quickCheck(){
    checkMask=0;checkHoldAt=null;dialog('keycheck',seatName(panelPad)+' · 试按三个键');
    para(panelPad.dual?'屏幕朝自己，三键在下。每个键按一下。':'每个键按一下，看看对应的菜单动作。');
    keyLegend(panelPad.dual);
    const hint=para('已测试 0 / 3');hint.id='keycheck-count';
    para('长按下键 1 秒可跳过。').className='crew-step';
    button(actions(),'跳过测试',afterSetup,true,'SKIP');syncPad();
  }
  function readKeys(link,edge){
    if(edge===4)checkHoldAt=performance.now();
    if(link.held!==4)checkHoldAt=null;
    if(checkHoldAt!==null&&performance.now()-checkHoldAt>=1000){afterSetup();return;}
    if([1,2,4].includes(edge)){checkMask|=edge;syncPad();}
    lightKeys(link.held);
    setText('keycheck-count','已测试 '+[4,2,1].filter(k=>checkMask&k).length+' / 3');
    if(checkMask===7&&!link.held){link.tested=true;pairSheet();}
  }
  function pairSheet(){
    const link=panelPad,id=seatName(link);
    dialog('pad',link.ready?id+' · 手柄已连接':id+' · 连接手柄');
    const status=para(link.ready?(link.name+(link.tested?' · 三键测试通过':'')):link.phase==='idle'&&link.message==='待配对'?'手柄进入首页的「体感手柄」，在蓝牙列表中选择与手柄屏幕同名的设备。':link.message);
    status.setAttribute('role','status');
    if(link.ready){
      keyLegend(link.dual);
      const row=actions();
      if(!link.tested)button(row,'试按三个键',quickCheck,false,'TEST KEYS');
      button(row,link.tested?(paused?'返回暂停菜单':'返回车库'):'跳过测试',afterSetup,true,'CONTINUE');
      if(!race&&nextPad()){
        const add=button(row,'再加入一只手柄',joinNext,false,'ADD PLAYER');add.classList.add('crew-next');
      }
      if(link!==pad&&!race)button(row,'选择赛车',()=>openGrid(),false,'CAR');
      if(!link.manageExtras){
        button(row,'更多手柄设置',()=>{link.manageExtras=true;pairSheet();},false,'SETTINGS');
        return;
      }
      button(row,'测试手柄',()=>openTest(link),false,'PAD TEST');
      button(row,'方向回正',()=>{status.textContent=link.recenter()?'已将当前握姿设为直行与巡航':'等待有效体感数据';},false,'CENTER');
      button(row,'驾驶调校',()=>{school.ui.pad=link;school.tune();},false,'调校');
      button(row,'断开手柄',()=>link.close('手柄已断开'),false,'DISCONNECT');
      return;
    }
    const wrap=actions();
    if(link.phase==='connecting')button(wrap,'取消连接',()=>link.close('已取消配对'),true,'CANCEL');
    else if(link.phase==='paired')button(wrap,'断开手柄',()=>link.close('手柄已断开'),true,'DISCONNECT');
    else{
      const pick=button(wrap,'配对手柄',()=>pairNow(link),true,'PAIR');
      if(link.phase==='reconnecting')button(wrap,'停止重连',()=>link.close('已停止自动重连'),false,'STOP RETRY');
      else PassportPad.known().then(list=>{
        const device=list.find(d=>!link.isUsed(d.id));
        if(!device||!wrap.isConnected||link.ready||link.phase==='connecting')return;
        const quick=button(wrap,'重连 '+(device.name||'上次的手柄'),()=>{audio.unlock();link.resume(device);},true,'RECONNECT');
        wrap.prepend(quick);pick.className='neutral';
      });
    }
    if(paused)button(wrap,'返回暂停菜单',pauseSheet,false,'BACK');
    firmwareLinks();
  }
  function pairNow(link=panelPad){
    if(!MotionPadAccess.available()){link.changed('error','请用桌面 Chrome 或 Edge 打开本地游戏或 HTTPS 网页。');return;}
    audio.unlock();link.pair();
  }
  function openTest(link=pad){panelPad=link;tester.reset();testSheet();}
  function testSheet(){
    const link=panelPad;
    dialog('test','测试手柄');
    if(!link.ready){
      para(link.message==='待配对'?'连接手柄，检查倾角、按键和小屏。':link.message);
      const row=actions();
      if(link.phase==='connecting')button(row,'取消连接',()=>link.close('已取消配对'));
      else if(link.phase!=='paired')button(row,'配对手柄',()=>pairNow(link),true);
      else button(row,'断开手柄',()=>link.close('手柄已断开'));
    }else{
      para(seatName(link)+' · '+(link.dual?'前压加速，回拉刹车。':'单轴转向，自动巡航。'));
      tester.mount(body,link,config,()=>{
        tester.code=String(1000+crypto.getRandomValues(new Uint16Array(1))[0]%9000);syncPad();
      });
    }
    const row=actions();
    if(link.ready&&(link.flags&1))button(row,'调校手柄方向（可选）',()=>{school.ui.pad=link;school.calibrate();});
    if(link.canWidgets&&link.dual)button(row,'小屏画面倒了？翻转方向',()=>{
      padRotation=padRotation===1?3:1;try{localStorage.setItem('tideline.pad.rotation',String(padRotation));}catch(e){}syncWidgets();
    });
    button(row,paused?'返回暂停菜单':'完成测试',()=>{if(link.ready)link.tested=true;afterSetup();},link.ready);
    firmwareLinks('恢复默认固件');
  }
  $('test-pad').onclick=()=>openTest(pad);
  updateCrew();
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
    para('五款车型为本作原创模型，车型卡直接渲染自游戏模型。');
  };
  $('track-preview').onclick=()=>{
    dialog('course','灯塔海岸');
    const shots=[['harbour','港湾起跑'],['terrace','海角看台'],['arc','山城石拱']];
    const figure=document.createElement('figure'),img=document.createElement('img'),nav=document.createElement('div');
    figure.className='venue-preview';nav.className='venue-tabs';nav.setAttribute('role','group');nav.setAttribute('aria-label','赛段');
    figure.append(img,nav);body.append(figure);
    const show=(id,name)=>{
      img.src=window.BayVenueImages?.[id]||'scenery/night/'+id+'.jpg';img.alt=name+'赛段实景';
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.id===id));
    };
    for(const [id,name] of shots){
      const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.id=id;
      b.onclick=()=>show(id,name);nav.append(b);
    }
    show(...shots[0]);
  };
  function stopPreview(){
    if(previewTimer===null)return;
    gameClock.clearInterval(previewTimer);previewTimer=null;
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
      stopPreview();audio.voice=config.model;audio.setMix({...config,music:false});audio.start();
      const began=performance.now();play.textContent='正在试听…';
      previewTimer=gameClock.setInterval(()=>{
        const elapsed=(performance.now()-began)/1000;
        if(elapsed>=2.8){stopPreview();syncControls();return;}
        audio.update({speed:12+elapsed*8,steer:0,throttle:elapsed<2?.7:.1,boost:false,running:true});
      },45);
    };
    button(row,paused?'返回暂停菜单':'返回车库',dismiss,true);
  }
  $('sound-settings').onclick=soundSettings;
  function clearInput(){keys.clear();fingers.clear();pedals.clear();for(const link of pads)link.ignoreHeld=!!link.held;}
  function useItem(i=0){if(race&&!paused&&race.use(i)){if(stats&&i===0)stats.tried.item=true;audio.tone(525,.08);hud();syncPad();}}
  const TOP=62;
  function hud(){
    setText('laps',tutorialMode?'教学':practice?Math.max(0,20-Math.floor(race.time))+' 秒':race.lap+' / 3');setText('timer',timeText(race.time));setText('place',String(race.rank));
    if(!practice&&race.playerCount===1&&BayBoard.live($('standings'),race,0,entrants,performance.now())){
      const place=document.querySelector('.place');place.classList.remove('gain');void place.offsetWidth;place.classList.add('gain');
    }
    setText('speed', String(Math.round(race.player.speed*3.6)));setText('item',race.item?BayRace.items[race.item]+' · 使用':'道具空槽');
    $('item').classList.toggle('loaded',!!race.item);$('item').dataset.item=race.item||'';$('race').style.setProperty('--v',(race.player.speed/TOP).toFixed(3));$('item').disabled=!race.item||race.phase!=='running';
    $('race').dataset.phase=race.phase;
    const count=race.phase==='countdown'?String(Math.max(1,Math.ceil(race.countdown))):performance.now()<goUntil?'GO!':'';
    if($('signal').textContent!==count){
      // Restart the pop animation on every new number.
      const s=$('signal');s.textContent=count;s.classList.remove('pop');void s.offsetWidth;if(count)s.classList.add('pop');
      s.classList.toggle('is-go',count==='GO!');
    }
    setText('announce',performance.now()<note.until?note.text:race.phase==='running'&&performance.now()>=goUntil?race.message:'');
    if(practice&&!tutorialMode&&stats){
      const t=stats.tried;
      const guide=!t.left||!t.right?'先左转，再右转，回到路中。':(!pad.ready||pad.dual)&&(!t.up||!t.down)?'试加速、减速，回正后巡航。':!t.item?'试着使用一次道具。':'自由试驾，留意过弯时的手感。';
      setText('practice-prompt',guide);
    }
    if(race.playerCount===1)BayView.map($('map'),course.track,race,course.rivalColors);
    BaySplit.update($('race'),race,course.rivalColors);
  }
  // Out of sight as well as out of reach: its glass panels would still be blended behind every race frame.
  function lobbyInert(value){
    for(const el of document.querySelectorAll('.mast,#garage,#lobby-footer')){el.inert=value;el.style.visibility=value?'hidden':'';}
  }
  function openGrid(training=false){
    if(race)leave();
    if(garagePad.draft){Object.assign(config,garagePad.draft);renderConfig();}
    const lead=pads[0];
    if(!lead.gridBuild || lead.gridHomeBuild!==[config.model,config.paint,config.kit].join('/')){
      Object.assign(lead.build,{model:config.model,paint:config.paint,kit:config.kit});
    }
    lead.gridHomeBuild=[config.model,config.paint,config.kit].join('/');lead.gridBuild=true;
    dialog('grid','发车准备区');setTimeout(()=>course.lens?.probe(),400);
    startingGrid.open(body,training);
  }
  function askStart(){openGrid(false);}
  // The coast is still being laid. Say so and go as soon as it is down, instead of freezing the page until it is.
  function laying(go){
    dialog('warm','正在准备赛道');const bar=document.createElement('progress'),since=performance.now();
    bar.max=1;bar.value=0;bar.setAttribute('aria-label','正在准备赛道');body.append(bar);
    para('第一次打开需要一点时间，之后会快很多。');syncPad();
    // The way out comes a little later, so that a key pressed twice on the grid does not take it.
    gameClock.setTimeout(()=>{if(sheetKind!=='warm'||!bar.isConnected)return;button(actions(),'返回车库',closeDialog);selectPadAction();syncWidgets();},1500);
    const look=()=>{
      if(sheetKind!=='warm'||!bar.isConnected)return;
      bar.value=Math.max(bar.value,course.progress);
      if(course.built||performance.now()-since>60000){go();return;}
      gameClock.requestAnimationFrame(look);
    };
    look();
  }
  function start(kind='race',crew,waited=false){
    if(typeof kind!=='string')kind='race';
    if(kind==='race'&&!crew){askStart();return;}
    if(!course.push(waited?0:120)&&!waited){laying(()=>start(kind,crew,true));return;}
    if(kind==='race'){BayDrivers.control(crew[0]).seen=true;BayDrivers.save();}
    window.MotionGames?.recordPlay?.();
    racePads=crew||[school.ui.pad?.ready?school.ui.pad:pad];
    pad=racePads[0];
    closeDialog();clearInput();audio.voice=(crew?.[0]?.build||config).model;audio.unlock();audio.start();gameClock.cancelAnimationFrame(frame);
    tutorialMode=kind==='tutorial';practice=kind==='practice'||tutorialMode;tutorialDone=false;practiceComplete=false;paused=false;lobbyInert(true);prevCars=null;goUntil=0;
    if(kind==='race'||kind==='tutorial'){BayDrivers.control(pad).seen=true;BayDrivers.save();}
    $('race').classList.remove('boosting','pad-stale','pad-on');
    const entries=crew?crew.map(link=>({...link.build})):[config];
    const field=entries.map(entry=>catalog.models.find(model=>model.id===entry.model)||catalog.models[0]);
    field.push(...BayView.rivalModels(field.map(model=>model.id),6-field.length));
    const masses=field.map(model=>model.mass);
    race=new BayRace.Race(course.track,{players:racePads.length,masses,assist:BayDrivers.current().assist,pace:BayDrivers.current().pace});stats=new DriveRun();
    race.seatIds=racePads.map(link=>link.slot);
    note.until=0;for(const link of racePads)link.toGrid?.();
    if(practice){race.cars.splice(1);race.countdown=1;}
    if(tutorialMode){race.item=null;coach.begin(race,inputSource());}
    tips=null;
    if(kind==='race'){
      // Coach the first three races with short, one-time lines.
      let n=0;try{n=Number(localStorage.getItem(TIPS_KEY))||0;localStorage.setItem(TIPS_KEY,String(n+1));}catch(e){}
      if(n<3)tips={};
    }
    $('race').hidden=false;document.body.style.overflow='hidden';$('practice-tools').hidden=!practice||tutorialMode;$('coach').hidden=!tutorialMode;
    document.querySelector('.place').hidden=$('standings').hidden=practice;document.querySelector('.place').classList.remove('gain');setText('lap-label',tutorialMode?'新手':practice?'单车练习':'圈数');
    $('pause').focus();course.start(race,config,entries);
    entrants=field.map((model,i)=>({name:model.name,color:i<racePads.length?BayView.playerColors[racePads[i].slot]:course.rivalColors?.[i-1]||'#a7b6c0'}));
    $('race').classList.toggle('lit',!!course.lens);hud();syncPad();
    accumulator=0;lastTime=performance.now();lastHud=screenTime=0;frame=gameClock.requestAnimationFrame(loop);audio.tone(360,.08);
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
    audio.settle();if(tutorialDone)audio.flourish(false);practiceComplete=true;paused=true;gameClock.cancelAnimationFrame(frame);clearInput();$('coach').hidden=true;
    dialog('practice-end',tutorialDone?'教学完成 🏁':'新手教学');syncPad();
    if(tutorialDone)para('转向、控速、道具你都试过了。');
    para('三圈定胜负。弯前收油，出弯加速。');
    const row=actions();button(row,'开始正式比赛',()=>start('race'),true,'发车');
    button(row,'再学一遍',()=>start('tutorial'),false,'教学');button(row,'自由练习 20 秒',()=>start('practice'),false,'练习');
    button(row,'返回车库',leave,false,'回库');
  }
  function practiceEnd(){
    if(!practice||!race)return;
    if(tutorialMode){tutorialEnd();return;}
    audio.settle();practiceComplete=true;paused=true;gameClock.cancelAnimationFrame(frame);clearInput();BayDrivers.control(pad).seen=true;BayDrivers.save();dialog('practice-end','练习小结');syncPad();
    const report=saveReport();
    const t=stats.tried;
    para('转向　'+(t.left?'✓ 左转':'左转待试')+'　'+(t.right?'✓ 右转':'右转待试'));
    if(pad.dual||!pad.ready)para('控速　'+(t.up?'✓ 加速':'加速待试')+'　'+(t.down?'✓ 减速':'减速待试'));
    if(stats.seconds>0){
      const edge=Math.round(stats.edge/stats.seconds*100),sat=Math.round(stats.saturated/stats.seconds*100);
      para('练习 '+Math.round(stats.seconds)+' 秒，路肩时间 '+edge+'%，转向打满 '+sat+'%。');
      para(sat>30?'转向经常打满。如果觉得车身太窜，把转向灵敏度调低一档再试。':edge>25?'过弯前轻轻回拉刹车，出弯后向前压上边加速。':'如果还要倾得很深才转弯，可以把转向灵敏度调高一档。');
    }
    const row=actions();button(row,'开始正式比赛',()=>start('race'),true,'发车');button(row,'调整灵敏度',()=>school.tune(),false,'调校');
    button(row,'再练 20 秒',()=>start('practice'),false,'练习');if(report)button(row,'查看调试摘要',()=>school.report(report),false,'报告');button(row,'返回车库',leave,false,'回库');
  }
  $('finish-practice').onclick=practiceEnd;
  function done(){
    audio.settle();audio.flourish(race.rank===1||race.playerCount>1);syncPad();dialog('finish','第 '+race.rank+' 名冲线');
    if(race.playerCount>1){
      body.querySelector('h2').textContent='全员冲线';
      for(const {i,time:clock,timed} of BayBoard.classify(race)){
        if(i>=racePads.length){
          const r=BayBoard.line('div');r.row.className='crew-rival';r.row.style.setProperty('--chip',entrants[i].color);
          r.rank.textContent=race.rankOf(i);r.name.textContent=entrants[i].name;r.gap.textContent=(timed?'':'≈ ')+timeText(clock);body.append(r.row);continue;
        }
        const row=document.createElement('div'),who=document.createElement('b'),time=document.createElement('span');
        row.className='crew-result';row.style.setProperty('--seat',BayView.playerColors[racePads[i].slot]);
        who.textContent=seatName(racePads[i])+' · 第 '+race.rankOf(i)+' 名';time.textContent=timeText(race.cars[i].finishTime);
        row.append(who,time);body.append(row);
      }
      const row=actions();button(row,'再跑一场',()=>start('race'),true,'再跑');button(row,'返回车库',leave,false,'回库');return;
    }
    const rank=document.createElement('div'),field=document.createElement('span');
    rank.className='result-rank';rank.dataset.rank=race.rank;rank.setAttribute('aria-hidden','true');field.textContent='/ '+race.cars.length;rank.append(String(race.rank),field);body.prepend(rank);
    const time=para(timeText(race.time));time.className='result-time';
    const table=BayBoard.classify(race),own=race.rank-1;
    para(own?'差前一名 '+(table[own].time-table[own-1].time).toFixed(2)+' 秒':'冠军！领先第二名 '+(table[1].time-table[0].time).toFixed(2)+' 秒').className='result-note';
    const splits=[0,...race.splitTimes,race.time],laps=splits.slice(1).map((v,i)=>v-splits[i]);
    const best=Math.min(...laps.filter(v=>v>0)),card=document.createElement('div');card.className='result-laps';
    laps.forEach((v,i)=>{const cell=document.createElement('div'),name=document.createElement('span'),value=document.createElement('b');name.textContent='第 '+(i+1)+' 圈';value.textContent=v>0?timeText(v):'--:--.--';if(v===best)cell.className='best';cell.append(name,value);card.append(cell);});
    body.append(card,BayBoard.table(race,entrants,0,timeText));
    const advice=stats.maxGas<.025?(stats.withPad===0?'本场主要以自动巡航行驶。用手柄时先在车库连接，看到「双轴手柄」再将 USB-C 上边向前压。键盘按 ↑ 加速。':'本场油门峰值不足 3%。可以在「测试手柄」中将 USB-C 上边向前压，核对加速读数。')
      :stats.roadDragTime>stats.seconds*.18?'超过六分之一的比赛时间受到路肩减速，出弯回到路中再加油更容易追近。':'';
    if(advice)para(advice).className='result-advice';
    saveReport();const row=actions();button(row,'再跑一场',()=>start('race'),true,'再跑');button(row,'返回车库',leave,false,'回库');
  }
  function loop(now){
    if(!race||paused)return;
    if(course.lens?.early(now)){frame=gameClock.requestAnimationFrame(loop);return;}
    accumulator+=Math.min(.20,Math.max(0,(now-lastTime)/1000));lastTime=now;
    const keyboard=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
    const finger=[...fingers.values()].reduce((a,b)=>a+b,0);
    const sig=pad.signals(),driverInput=pad.driveInput(sig);
    const input=keyboard||finger||driverInput.steer;
    const keySpeed=Number(keys.has('arrowup')||keys.has('w'))-Number(keys.has('arrowdown')||keys.has('s'));
    const fingerSpeed=[...pedals.values()].reduce((a,b)=>a+b,0);
    const gas=keySpeed||fingerSpeed||driverInput.gas;
    const extraInputs=racePads.slice(1).map(link=>link.driveInput());
    const oldCount=Math.ceil(race.countdown),oldItem=race.item,oldPhase=race.phase;
    let simulated=0;
    while(accumulator>=1/60){
      const running=race.phase==='running';
      prevCars=race.cars.map(c=>({d:c.d,lane:c.lane,steer:c.steer}));
      race.step(1/60,input,gas,extraInputs);accumulator-=1/60;simulated+=1/60;
      if(running)stats.sample(1/60,race,input,gas,sig,pad.ready);
    }
    if(oldCount!==Math.ceil(race.countdown))audio.tone(race.countdown?430:740,.1);
    if(oldPhase==='countdown'&&race.phase==='running')goUntil=now+750;
    if(!oldItem&&race.item)audio.tone(900,.1);
    if(tutorialMode&&race.phase==='running'&&simulated&&coach.update(simulated,race,{steer:input,gas,source:inputSource()})==='finished'){tutorialEnd(true);return;}
    if(tips&&race.phase==='running'){
      const p=race.player;
      if(!tips.start&&race.time>1.4&&race.item){tips.start=true;race.say('你有「'+BayRace.items[race.item]+'」：'+useHint(),2.6);}
      else if(!tips.item&&!oldItem&&race.item&&race.time>2){tips.item=true;race.say('拿到「'+BayRace.items[race.item]+'」，'+useHint(),2.2);}
      if(tips.kerb!==-1){
        tips.kerb=p.edgeLoad>.35?(tips.kerb||0)+simulated:0;
        if(tips.kerb>.5){tips.kerb=-1;race.say('压到路肩会减速，回到灰色路面',2.6);}
      }
      if(!tips.last&&race.lap===3){tips.last=true;race.say('最后一圈！',1.8);}
    }
    const car=race.player;
    let near=0,side=0;
    for(const other of race.cars){
      if(other===car||other.finishTime!=null)continue;
      const along=Math.abs(other.d-car.d),across=other.lane-car.lane;
      if(along>9||Math.abs(across)>7)continue;
      const level=(1-along/9)*(1-Math.abs(across)/9)*(.45+Math.min(.55,Math.abs(other.speed-car.speed)/9));
      if(level>near){near=level;side=Math.sign(across)*Math.min(1,Math.abs(across)/2.4);}
    }
    audio.update({speed:car.speed,steer:car.steer,throttle:car.throttle,boost:car.boost>0,running:race.phase==='running',wet:1,kerb:car.edgeLoad,near,side});
    if(car.impact>struck+.035)audio.crash(car.impact*1.5,-(car.impactSide||0));
    if(car.stun>0&&!stunned)audio.crash(.75,0);
    struck=car.impact;stunned=car.stun>0;
    $('race').classList.toggle('boosting',car.boost>0);
    if(course.lens)course.lens.stamp=now;
    course.draw(race,Math.min(1,accumulator*60),prevCars);window.BayGauge?.frame(now,race);
    if(now-lastHud>=70||race.phase==='finished'){
      hud();
      // A connected pad that stops streaming for >1 s is called out loudly; the car is coasting straight.
      const stale=pad.ready&&race.phase==='running'&&performance.now()-pad.sampleAt>1000;
      $('race').classList.toggle('pad-stale',stale);
      $('race').classList.toggle('pad-off',!pad.ready&&!practice);$('race').classList.toggle('pad-on',pad.ready&&!stale);
      setText('input-source',stale?'手柄信号中断 · 靠近电脑或检查电量':pad.ready?(pad.dual?'双轴手柄':'单轴手柄')+(sig.valid?'':' · 等待体感'):'手柄未连接 · 键盘 / 触屏');
      setText('drive-feedback',describe(car.steer,car.throttle,true)+(car.edgeLoad>.2?' · 路肩减速':''));lastHud=now;}
    if(now-screenTime>=650){syncPad();screenTime=now;}
    syncValues(now);
    if(practice&&!tutorialMode&&race.time>=20){practiceEnd();return;}
    if(race.phase==='finished'){done();rollOut(now);return;}
    frame=gameClock.requestAnimationFrame(loop);
  }
  // The cars run on past the flag behind the results sheet.
  function rollOut(now){
    if(!race||race.phase!=='finished'||course.after>60)return;
    if(course.lens?.early(now)){frame=gameClock.requestAnimationFrame(rollOut);return;}
    const dt=Math.min(.1,Math.max(0,(now-lastTime)/1000));lastTime=now;
    if(course.lens&&!window.MotionFilm?.reduced){course.lens.stamp=now;course.epilogue(race,dt);frame=gameClock.requestAnimationFrame(rollOut);}
  }
  function pause(reason=''){
    if(!race||race.phase==='finished'||paused)return;
    audio.stop();paused=true;resumeReason=reason;gameClock.cancelAnimationFrame(frame);clearInput();syncPad();pauseSheet();
  }
  function pauseSheet(){
    dialog('pause','比赛暂停');syncPad();para(resumeReason||'回到赛道后从当前位置继续。');
    for(const link of racePads)if(link.phase==='reconnecting')para(seatName(link)+' · '+link.message).setAttribute('role','status');
    const row=actions();button(row,'继续比赛',resume,true,'继续');button(row,'声音设置',soundSettings,false,'声音');button(row,'驾驶调校',()=>school.tune(),false,'调校');button(row,'手柄设置',()=>manage(racePads.find(link=>!link.ready)||pad),false,'手柄');if(practice)button(row,tutorialMode?'结束教学':'结束练习',practiceEnd,false,'结束');button(row,'返回车库',leave,false,'回库');
  }
  function resume(){
    if(racePads.length>1&&racePads.some(link=>!link.ready&&!startingGrid.seats[link.slot].keyboard)){
      const missing=racePads.find(link=>!link.ready&&!startingGrid.seats[link.slot].keyboard);resumeReason=seatName(missing)+' 已断开，重连后继续。';manage(missing);return;
    }
    audio.unlock();audio.start();closeDialog();clearInput();paused=false;lastTime=performance.now();accumulator=0;
    frame=gameClock.requestAnimationFrame(loop);syncPad();$('pause').focus();
  }
  function leave(){
    audio.stop(1.3);gameClock.cancelAnimationFrame(frame);closeDialog();clearInput();race=null;paused=false;practice=false;practiceComplete=false;tutorialMode=false;tips=null;$('coach').hidden=true;lobbyInert(false);$('race').hidden=true;
    racePads=[];pad=joined()[0]||pads[0];panelPad=pad;school.ui.pad=pad;BaySplit.clear($('race'));updateCrew();document.body.style.overflow='';syncPad();stand.draw();stand.wake();$('go').focus();if(cardOwed)syncCard();
  }
  $('go').onclick=askStart;$('practice').onclick=()=>openGrid(true);$('pause').onclick=()=>pause();$('item').onclick=()=>useItem();
  $('race').addEventListener('bay-item',event=>{const i=event.detail?.player;if(Number.isInteger(i)&&i>=0&&i<racePads.length)useItem(i);});
  const blockCopy = el => {
    if (!el) return;
    el.oncontextmenu = el.onselectstart = el.ondragstart = e => { e.preventDefault(); return false; };
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  };
  blockCopy($('item'));
  document.querySelectorAll('[data-steer]').forEach(b=>{
    blockCopy(b);
    b.onpointerdown=e=>{try{b.setPointerCapture(e.pointerId);}catch{}lastInput='touch';fingers.set(e.pointerId,Number(b.dataset.steer));b.classList.add('pressed');e.preventDefault();};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{fingers.delete(e.pointerId);b.classList.remove('pressed');};
  });
  document.querySelectorAll('[data-speed]').forEach(b=>{
    blockCopy(b);
    b.onpointerdown=e=>{try{b.setPointerCapture(e.pointerId);}catch{}lastInput='touch';pedals.set(e.pointerId,Number(b.dataset.speed));b.classList.add('pressed');e.preventDefault();};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{pedals.delete(e.pointerId);b.classList.remove('pressed');};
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
  window.addEventListener('blur',()=>{stopPreview();clearInput();if(!sheet.open&&window.MotionRuntime?.running!==false)pause('窗口已切换，比赛进度已暂停。');});
  // Whose pad is it? The arcade points and presses in every menu, the wheel is ours.
  // Its main menu offers our own pause sheet too, under "options".
  if(window.MotionRuntime)window.MotionRuntime.options=()=>pause();
  if(window.MotionRuntime)window.MotionRuntime.padState=()=>({
    state:race&&!paused&&!sheet.open&&race.phase!=='finished' || ['test','keycheck'].includes(sheetKind) ||
      sheetKind==='school'&&school.mode==='capture' || sheetKind==='grid'&&!!startingGrid.seats[0].practice ? 'play' : 'menu',
    first:'.grid-launch:enabled,[data-action="ready"],button.primary:enabled,#go'
  });
  window.MotionRuntime?.manage({
    pause(){clearInput();stopPreview();},
    resume(){lastTime=performance.now();accumulator=0;},
    exit(){
      paused=true;stopPreview();audio.stop();clearInput();
      gameClock.closeAudio(audio.ctx);
      course.lens?.dispose();course.r?.dispose();stand.r?.dispose();
    }
  });
  document.addEventListener('visibilitychange',()=>{
    const over=race&&(practiceComplete||race.phase==='finished');
    if(document.hidden){stopPreview();if(over)audio.stop(.3);else pause('离开页面时已暂停。');}
    else if(over){audio.start();audio.settle();}
    else if(!race)stand.wake();
  });
  addEventListener('scroll',()=>{if(!race)stand.wake();},{passive:true});
  window.addEventListener('pagehide',()=>{stopPreview();audio.stop();for(const link of pads)if(link.device||link.retryDevice)link.close();});
})();
