/* Pure fishing simulation and motion protocol; shared by browser and Node tests. */
(function (root) {
  'use strict';
  const {CircleReel,FirstTurns}=typeof module!=='undefined'&&module.exports?require('./orbit.js'):root;
  const LURES=(typeof module!=='undefined'&&module.exports?require('./lures.js'):root.FishingLures).LURES;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Species-inspired game balancing values, not measured biological force data.
  const DRAG_GEARS = [
    { gear: 0, n: 14, label: '1 档 · 极松', en: 'Gear 1 · Ultra-light' },
    { gear: 1, n: 22, label: '2 档 · 偏松', en: 'Gear 2 · Light' },
    { gear: 2, n: 32, label: '3 档 · 标准', en: 'Gear 3 · Standard' },
    { gear: 3, n: 46, label: '4 档 · 偏紧', en: 'Gear 4 · Heavy' },
    { gear: 4, n: 60, label: '5 档 · 强锁', en: 'Gear 5 · Max' }
  ];
  const ARCHETYPE_INFO = {
    light:   { label: '轻快试探', en: 'Light Fighter' },
    acrobat: { label: '跃水洗鳃', en: 'Leaper' },
    reef:    { label: '爆发钻礁', en: 'Reef Diver' },
    bottom:  { label: '贴底重物', en: 'Bottom Hugger' },
    runner:  { label: '高速长冲', en: 'Speed Runner' }
  };
  function classifyFish(id, kg, power, run, leap, shape) {
    if (['sebastes_norvegicus','anarhichas_lupus','cheilinus_undulatus','epinephelus_lanceolatus'].includes(id)) return 'reef';
    if (['scophthalmus_maximus','gadus_morhua','raja_clavata','lampris_guttatus','dissostichus_eleginoides','hippoglossus_hippoglossus'].includes(id)) return 'bottom';
    if (['katsuwonus_pelamis','rachycentron_canadum','caranx_ignobilis','thunnus_albacares','xiphias_gladius'].includes(id)) return 'runner';
    if (['dicentrarchus_labrax','sphyraena_barracuda','coryphaena_hippurus','megalops_atlanticus','istiophorus_platypterus','makaira_nigricans'].includes(id)) return 'acrobat';
    if (kg <= 4.2) return 'light';
    return leap >= .6 ? 'acrobat' : run >= .85 ? 'runner' : shape === 'grouper' ? 'reef' : 'bottom';
  }
  function fishDifficulty(kg, power, run, leap, archetype) {
    const score = Math.log1p(kg) * .55 + power * .75 + run * .5 + leap * .3 + (archetype === 'light' ? -.45 : .2);
    return clamp(Math.round(score), 1, 5);
  }
  const fish = (id, name, kg, power, run, period, leap, shape, back, color, pattern, style) => {
    const archetype = classifyFish(id, kg, power, run, leap, shape);
    const difficulty = fishDifficulty(kg, power, run, leap, archetype);
    return { id, name, kg, power, run, period, leap, shape, back, color, pattern, style, habitat: 'marine',
      archetype, archetypeLabel: ARCHETYPE_INFO[archetype].label, difficulty,
      bursts: ['tuna','jack','slender','bill','sail'].includes(shape) ? 2 : 1,
      dive: archetype === 'reef' ? .95 : archetype === 'bottom' ? .75 : shape === 'tuna' ? .65 : .25 };
  };
  const FISH = [
    fish('sparus_aurata','金头鲷',1.8,.78,.32,7.5,.1,'deep','#3e6771','#ccd8cf','gold','试探吃口 · 间歇下潜'),
    fish('pagrus_major','真鲷',3.2,.92,.38,7,.15,'deep','#a65b66','#edc5b0','dots','侧身摆尾 · 短促发力'),
    fish('lutjanus_kasmira','蓝纹笛鲷',2.4,.86,.36,6.8,.12,'deep','#567f7c','#dbdac0','yellow','反复试线 · 轻快游走'),
    fish('lampris_guttatus','月鱼',16,1.4,.48,6.5,.12,'deep','#6c9998','#e4dcb3','gold','宽身横切 · 持续拉扯'),
    fish('sebastes_norvegicus','挪威平鲉',2.5,.84,.24,8.2,.02,'grouper','#786451','#bdac83','mottle','近底摆尾 · 沉稳拉力'),
    fish('epinephelus_lanceolatus','巨石斑鱼',25,1.85,.49,8,.02,'grouper','#8f6354','#d3b58b','spots','爆发钻礁 · 重头摆动'),
    fish('beryx_decadactylus','金眼鲷',3.8,.95,.36,8.5,.03,'deep','#975e4f','#c7b38a','mottle','持续压竿 · 间歇下潜'),
    fish('sphyraena_barracuda','大梭鱼',9,1.25,.87,6.1,.72,'slender','#497d79','#ccd2ab','silver','切水长冲 · 出水甩头'),
    fish('gadus_morhua','大西洋鳕',8.1,1.14,.39,7.8,.01,'bass','#517a83','#d3ddd3','silver','近底游走 · 低频重拉'),
    fish('anarhichas_lupus','大西洋狼鱼',7.4,1.18,.32,7.4,.01,'slender','#a67d60','#dbc3a1','bars','底层发力 · 沉重摆身'),
    fish('exocoetus_volitans','斑鳍飞鱼',.8,.58,.55,6.4,.96,'slender','#277a96','#8cd0ca','silver','快速出水 · 展鳍滑跃'),
    fish('katsuwonus_pelamis','鲣鱼',7.8,1.3,.92,6.2,.45,'tuna','#416d79','#b9d5ce','stripe','成段冲刺 · 横切鱼线'),
    fish('caranx_ignobilis','浪人鲹（GT）',18,1.72,1.05,5.4,.35,'jack','#344e58','#a4b9b9','silver','蛮力冲刺 · 持续压迫'),
    fish('hippoglossus_hippoglossus','大西洋庸鲽',20,1.65,.57,8.4,.01,'deep','#5e695e','#a5ac99','mottle','贴底滑行 · 重力下压'),
    fish('scomber_scombrus','大西洋鲭',1.2,.68,.48,5.6,.32,'slender','#397e91','#bcd9d2','bars','急速短冲 · 轻巧摆动'),
    fish('clupea_harengus','大西洋鲱',.7,.55,.42,5.2,.3,'slender','#437f8f','#c5d9d6','silver','轻快试饵 · 短促游走'),
    fish('coryphaena_hippurus','鲯鳅',13,1.48,.91,5.7,.94,'mahi','#237e73','#dce65c','dots','连续跃水 · 亮色翻身'),
    fish('thunnus_albacares','黄鳍金枪鱼',26,1.82,1.24,6,.3,'tuna','#274c80','#b9d2d5','yellow','深水猛冲 · 耐力拉锯'),
    fish('dissostichus_eleginoides','小鳞犬牙南极鱼',18,1.58,.54,8.3,.01,'bass','#355c84','#cadbdd','silver','稳步重拉 · 深潜转向'),
    fish('rachycentron_canadum','军曹鱼',16,1.54,.86,7,.58,'slender','#514f43','#bcbba3','stripe','绕船急转 · 近身反扑'),
    fish('scophthalmus_maximus','大菱鲆',6,1.05,.35,8.8,.01,'deep','#477e8b','#d7e4de','mottle','贴底滑移 · 偶发重拉'),
    fish('istiophorus_platypterus','旗鱼',34,1.98,1.45,5.1,.98,'sail','#245e91','#a6d4de','stripe','高帆出水 · 甩头连跳'),
    fish('makaira_nigricans','蓝枪鱼',52,2.25,1.6,5.7,.9,'bill','#244777','#a6bfcf','stripe','长吻腾跃 · 巨物拉力'),
    fish('xiphias_gladius','剑鱼',45,2.12,1.33,6.8,.74,'bill','#56726c','#ded8b9','silver','深潜突进 · 重尾出跃'),
    fish('megalops_atlanticus','海鲢',28,1.88,1.16,5.3,.97,'slender','#537b85','#dce9e8','silver','高频洗鳃 · 连续长冲'),
    fish('dicentrarchus_labrax','欧洲海鲈',4.8,1.08,.72,6.3,.68,'bass','#526c75','#d8dfdb','silver','短冲横切 · 近岸摆头'),
    fish('cheilinus_undulatus','曲纹唇鱼（苏眉）',22,1.64,.44,8.6,.01,'grouper','#448c83','#90bbb0','mottle','贴礁下潜 · 沉重拉扯'),
    fish('sardina_pilchardus','欧洲沙丁鱼',.4,.42,.51,4.7,.16,'slender','#477a94','#ccdbe2','silver','轻快试饵 · 短途急游'),
    fish('odonus_niger','红牙鳞鲀',1.6,.74,.43,6.6,.03,'deep','#254974','#678eb6','silver','斜向窜动 · 反复试线'),
    fish('balistoides_conspicillum','小丑鳞鲀',2.2,.88,.38,7.1,.02,'deep','#263632','#d0d3ba','spots','压底摆动 · 间歇重拉'),
    fish('raja_clavata','刺鳐',12,1.46,.36,9.2,0,'ray','#6b7564','#b6bca5','mottle','贴底滑行 · 持续下压'),
    fish('takifugu_rubripes','红鳍东方鲀',2.0,.79,.34,7.7,.01,'deep','#576e62','#c9d4ba','mottle','轻啄试探 · 短促摆尾')
  ];
  const LOSS_TIPS={
    "鱼只试探了几下，没有真咬": "换个落点再抛一竿。",
    "扬竿早了，鱼还在试探": "横移又回浮时先等，持续走线或下沉再扬竿。",
    "扬竿晚了，鱼已经吐饵": "压低竿尖，漂持续下沉或走线就扬竿。",
    "黑漂时机对了，鱼钩没挂牢": "下次保持这个节奏，再试一竿。",
    "鱼钻进礁缝，磨断了线": "看到钻礁提示，立刻高扬竿锁头。",
    "出线时高举硬收，鱼线断了": "先停轮稳住竿，等出线减慢再收。",
    "连续猛抽，鱼线断了": "平稳抬竿，落竿时收余线。",
    "抽竿太猛，鱼线断了": "放慢抬竿动作，让竿身缓冲。",
    "顶着出线猛收，鱼线断了": "停轮稳住竿，等鱼回气再收。",
    "张力太高，鱼线断了": "张力变红时先停轮，松一档泄力。",
    "鱼线松了，鱼脱钩了": "落竿时轻收，保持线绷紧。",
    "鱼跃出水面时甩掉了钩": "鱼起跳就压低竿尖，落水后再稳稳收线。",
    "这趟回收没有中鱼": "换个落点，试试改变收线节奏。",
  };
  class FishingGame {
    constructor(random = Math.random) { this.random = random; this.reset(); }
    reset() {
      Object.assign(this, { phase: 'ready', clock: 0, phaseTime: 0, hasHooked: false, distance: 24,
        stamina: 1, tension: .22, overload: 0, slack: 0, turns: 0, spool: 0,
        efficiency: 0, lift: 0, lean: 0, reelRate: 0, caught: [], fish: FISH[0], reason: '', advice: '', exhaustedFor: 0,
        paused: false, surge: 0, combo: false, jump: 0, jumpTime: -1,method:'float',location:'shore',lureId:'metal_jig',
        lureDepth:0,lureSide:0,lureQuality:0,jerkSerial:0,popSerial:0,lastJerk:-Infinity,strikeShock:0,cooperative:false,fightPace:1.45,reelGearRatio:6.2,retrieveAssist:2,
        jumpCount: 0, jumpSerial: 0, washRisk: 0, nextFishId: null, fishPull: 0,
        dragGear: 2, dragN: DRAG_GEARS[2].n, lineStrength: 74, lineJerkLoad:0,lastHardJerk:-Infinity,dragActive: false, lineOutRate: 0, lineOut: 0, dragTurns: 0,runDurationScale:1,runPlan:null,nextRunAt:.8,lastRunEnd:-Infinity,
        floatDepth: 0, floatSide: 0, floatTilt: 0, biteStage: '', fishAction: '巡游', dashCount: 0, wasSurging: false,
        fishLane: 0, fishTargetLane: 0, laneSwitchAt: 2.2, counterAlign: 0,
        reefDive: 0, reefDepth: 0, nextReefAt: 3.5, reefEnd: 0,
        bottomLock: 0, pumpWindow: 0, pumpSerial: 0, pumpLowSeen: false,
        fightCue: '', sweetSpot: false, maxPull: 0,
        forcedRunTime:0,forcedRunChecked:false,jerkSeriesStart:0,jerkSeriesCount:0,jerkSeriesChecked:false });
    }
    setDragN(value) {
      this.dragN = clamp(Math.round(Number(value) || DRAG_GEARS[2].n), 12, 68);
      let best = 0, dist = Infinity;
      for (const g of DRAG_GEARS) {
        const d = Math.abs(g.n - this.dragN);
        if (d < dist) { dist = d; best = g.gear; }
      }
      this.dragGear = best;
      return this.dragN;
    }
    setDragGear(index) {
      const idx = clamp(Math.round(index), 0, DRAG_GEARS.length - 1);
      this.dragGear = idx;
      this.dragN = DRAG_GEARS[idx].n;
      return DRAG_GEARS[idx];
    }
    adjustDrag(delta) {
      return this.setDragGear((this.dragGear ?? 2) + (delta >= 0 ? 1 : -1));
    }
    speciesPool() {
      let pool = this.method === 'lure' ? FISH.filter(f => !['deep','ray'].includes(f.shape) && f.id !== 'sardina_pilchardus') : FISH;
      if (this.location === 'offshore') {
        const heavy = pool.filter(f => f.kg >= 7.5 || f.archetype === 'runner' || f.archetype === 'acrobat');
        if (heavy.length) pool = heavy;
      } else if (this.location === 'harbor') {
        const mid = pool.filter(f => f.kg >= 1.5 && f.kg <= 28);
        if (mid.length) pool = mid;
      }
      return pool;
    }
    cast(power = null) {
      if (!['ready', 'caught', 'lost'].includes(this.phase)) return false;
      const suitable = this.speciesPool();
      const species = FISH.find(f => f.id === this.nextFishId) || suitable[Math.floor(this.random() * suitable.length) % suitable.length];
      const weight=species.kg*(.8+this.random()*.4);
      this.fish = { ...species, kg:Math.round(weight*10)/10 };
      const rnd=()=>clamp(this.random(),0,.999999),choose=items=>items[Math.floor(rnd()*items.length)];
      const arrival=rnd(),arrivalBand=arrival<.2?'quick':arrival<.78?'normal':'late';
      const biteAfter=arrivalBand==='quick'?.12+rnd()*.7:arrivalBand==='normal'?.8+rnd()*1.5:2.3+rnd()*1.1;
      const pool=species.shape==='grouper'?['peck','tap','rest','slowBlack','creep']:
        species.bursts>1?['tap','travel','slowTravel','black','rest','peck']:['peck','tap','lift','slowBlack','slowTravel','rest','creep'];
      const durations={peck:[.35,1.3],tap:[.45,1.8],rest:[.6,3.0],travel:[.6,2.2],slowTravel:[1.4,3],black:[.18,.4],slowBlack:[1.2,2.8],lift:[.4,1.8],creep:[.9,2.5]};
      this.bitePlan=[];
      const count=rnd()>.88?0:1+Math.floor(rnd()*5);
      for(let i=0;i<count;i++){
        const type=choose(pool),[base,range]=durations[type];
        const black=['black','slowBlack'].includes(type);
        this.bitePlan.push({type,duration:black?Math.max(2.2,(base+rnd()*range)*.5):(base+rnd()*range)*.5,valid:black});
        if(type!=='rest'&&rnd()>.52)this.bitePlan.push({type:'rest',duration:(.6+rnd()*3.0)*.5,valid:false});
      }
      // Until the first successful hook, offer a real take on every float cast.
      // Later casts retain uncertain takes and the original black-float challenge.
      this.introTake = !this.hasHooked && this.method === 'float';
      const committed=rnd()<.9 || this.introTake;
      if(committed){
        const type=choose(['black','travel','slowBlack','slowTravel','dip','tapHold']);
        const slow=['slowBlack','slowTravel','tapHold'].includes(type);
        this.bitePlan.push({type,duration:slow?2.6+rnd()*1.8:1.6+rnd()*1.0,valid:true});
      }else this.bitePlan.push({type:'rest',duration:(.8+rnd()*1.8)*.5,valid:false});
      // First committed take (when present) begins within 4.5 s of landing.
      // Compress only exploratory movements, never the playable strike window.
      const firstTake=this.bitePlan.findIndex(stage=>stage.valid);
      const before=this.bitePlan.slice(0,firstTake<0?undefined:firstTake);
      const lead=before.reduce((sum,stage)=>sum+stage.duration,0);
      const scale=Math.min(1,Math.max(.1,4.5-biteAfter)/Math.max(.001,lead));
      before.forEach(stage=>stage.duration*=scale);
      Object.assign(this, { phase: 'casting', phaseTime: 0, distance: 24,
        stamina: 1, tension: .22, overload: 0, slack: 0, turns: 0, spool: 0,
        reason: '', advice: '', exhaustedFor: 0, biteAfter, arrivalBand, committed, paused: false, earlyStrikeWasLow: false,
        jump: 0, jumpTime: -1, jumpCount: 0, jumpSerial: 0, washRisk: 0, fishPull: 0,
        nextJump: species.archetype === 'acrobat' ? 2.0 : 3.4,
        dragActive: false, lineOutRate: 0, lineOut: 0, dragTurns: 0,
        floatDepth: 0, floatSide: 0, floatTilt: 0, biteStage: '', dashCount: 0, wasSurging: false, forcedRunTime:0, forcedRunChecked:false,
        fishLane: 0, fishTargetLane: (rnd() < .5 ? -1 : 1) * (.45 + rnd() * .45), laneSwitchAt: 1.8 + rnd() * 1.4, counterAlign: 0,
        reefDive: 0, reefDepth: 0, nextReefAt: 2.6 + rnd() * 1.6, reefEnd: 0,
        bottomLock: species.archetype === 'bottom' ? .65 : 0, pumpWindow: 0, pumpSerial: 0, pumpLowSeen: false,
        fightCue: '', sweetSpot: false, maxPull: 0,
        biteIndex: 0, biteElapsed: 0,runPlan:null,nextRunAt: species.archetype === 'runner' ? .35 : .85,lastRunEnd:-Infinity,lineJerkLoad:0,lastHardJerk:-Infinity,
        jerkSeriesStart:0,jerkSeriesCount:0,jerkSeriesChecked:false });
      this.committed=this.bitePlan.some(stage=>stage.valid);
      this.lineHazard=0;this.hookHazard=0;
      this.lineBudget=.025-Math.log(1-Math.min(.999999,rnd()));this.hookBudget=-Math.log(1-Math.max(.15,rnd()));
      this.lureProfile=LURES.find(l=>l.id===this.lureId)||LURES[0];
      const charge=power==null?null:clamp(Number.isFinite(power)?power:0,0,1);
      this.castPower=charge;
      this.castDistance=this.method==='lure'?this.lureProfile.minCast+(charge==null?rnd():charge)*(this.lureProfile.maxCast-this.lureProfile.minCast):charge==null?24:14+22*charge;
      this.distance=this.castDistance;this.lureEncounter=rnd()<.60;this.encounterDistance=this.castDistance*(.20+rnd()*.6);
      this.lureDepth=0;this.lureSide=0;this.lureQuality=0;this.lastJerk=-Infinity;this.jerkSerial=0;this.popSerial=0;this.strikeShock=0;
      const variation=rnd();
      this.runDurationScale=.85+variation*.45;
      this.hookSeat=Math.floor(variation*3);
      this.injurySeed=variation;this.injuryExposure=0;this.injury=null;
      return true;
    }
    // Single-controller assist only drives the spool. The player still casts,
    // sets the hook and controls the rod. Back off before overload or a run.
    autoReel() {
      if (this.paused) return 0;
      if (this.phase === 'retrieving') {
        const steady = this.lureProfile?.id === 'sinking_minnow';
        return !steady && this.phaseTime % 2.7 > 2.1 ? 0 : 1.12;
      }
      if (this.phase !== 'fight' || this.tension >= .86) return 0;
      const pace = this.dragActive ? .22 : this.jump > .1 ? .45 : 1.55;
      return pace * clamp((.86 - this.tension) / .18,0,1);
    }
    syncRod(height) {
      // Restoring a high rod after a gap is a starting pose, not a rising
      // edge in either the direct strike input or the simulated line.
      this.lift=this.lastInputLift=clamp(height,0,1);
    }
    hook() {
      if (this.phase !== 'bite') return false;
      this.hasHooked = true; this.phase = 'fight'; this.phaseTime = 0;return true;
    }
    step(dt, input = {}) {
      if (this.paused || !Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, .05);
      this.clock += dt; this.phaseTime += dt;
      const previousLift = this.lift;
      const rawLift=clamp(Number.isFinite(input.strikeLift)?input.strikeLift:Number.isFinite(input.lift)?input.lift:0,0,1);
      const liftSpeed=Number.isFinite(input.liftSpeed)?input.liftSpeed:(rawLift-(this.lastInputLift??this.lift))/dt;
      const rawStrike=rawLift>.24&&(this.lastInputLift??0)<=.24||input.strike===true;
      this.lastInputLift=rawLift;
      const lift = clamp(Number.isFinite(input.lift) ? input.lift : 0, 0, 1);
      const lean = clamp(Number.isFinite(input.lean) ? input.lean : 0, -1, 1);
      const rate = clamp(Number.isFinite(input.reelRate) ? input.reelRate : 0, 0, 6);
      this.lift += (lift - this.lift) * (1 - Math.exp(-dt * 12));
      this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 10));
      this.reelRate = rate;
      if (this.phase === 'casting' && this.phaseTime > (this.method==='lure'?1.8:1.2)) {this.phase=this.method==='lure'?'retrieving':'waiting';this.phaseTime=0;}
      if(this.phase==='retrieving')this.stepLure(dt,previousLift,rate);
      if (this.phase === 'waiting' && this.phaseTime > this.biteAfter) {
        this.phase = 'nibbling'; this.phaseTime = 0;
      }
      if (this.phase === 'nibbling') {
        this.biteElapsed += dt;
        let stage = this.bitePlan[this.biteIndex];
        if (this.biteElapsed > stage.duration) { this.biteElapsed = 0; stage = this.bitePlan[++this.biteIndex]; }
        if(!stage)this.lose('鱼只试探了几下，没有真咬');
        else{
          this.floatMotion(stage.type, this.biteElapsed, dt, stage);
          if (stage.valid) { this.phase = 'bite'; this.phaseTime = 0; this.biteWindow = Math.max(this.introTake ? 5 : 4, stage.duration); this.biteVisual = stage.type; }
          if(this.phase==='nibbling'&&rawStrike){this.earlyStrikeTime=this.clock;this.earlyStrikeWasLow=previousLift<.4;}
          if (this.phase === 'nibbling' && this.lift > .65 && previousLift < .65) {const next=this.bitePlan[this.biteIndex+1],soon=stage.duration-this.biteElapsed<.4&&next?.valid;if(!soon)this.lose('扬竿早了，鱼还在试探');}
        }
      }
      if (this.phase === 'bite') {
        this.floatMotion(this.biteVisual, this.phaseTime, dt);
        const strike = rawStrike||this.lift > .38 && (previousLift <= .38 || this.lift - previousLift > dt * 1.2)||this.earlyStrikeWasLow&&this.clock-this.earlyStrikeTime<.4;
        if (this.phaseTime > this.biteWindow) this.lose('扬竿晚了，鱼已经吐饵');
        else if (strike) {
          const black=['black','slowBlack'].includes(this.biteVisual);
          if(!this.introTake&&this.method==='float'&&black&&this.random()>=.70)this.lose('黑漂时机对了，鱼钩没挂牢');
          else this.hook();
        }
      }
      if (this.phase !== 'fight') {if(this.phase!=='retrieving'){this.efficiency=0;this.combo=false;}this.dragActive=false;this.lineOutRate=0;this.fightCue='';this.sweetSpot=false;return;}
      const archetype = this.fish.archetype || 'light';
      this.updateRun();
      if (this.surge > .5 && !this.wasSurging) {
        this.dashCount++;
        this.forcedRunTime=0;
        this.forcedRunChecked=false;
      }
      this.wasSurging = this.surge > .5;
      this.updateJump(dt);
      this.updateArchetypeMechanics(dt, archetype, rate);
      // Low rod: 8 input turns per spool turn. Raised rod: near 1:1.
      const raised = this.cooperative?clamp((this.lift - .25) / .35, 0, 1):1;
      this.efficiency = .125 + .875 * raised;
      const turns = rate * dt;
      const output = turns * this.efficiency;
      this.turns += turns; this.spool += output;
      this.combo = (!this.cooperative||this.lift > .42) && rate > .15;
      // Weight affects game force independently of species temperament. These
      // values are gameplay Newton-like units, not measured fish biomechanics.
      const heavy=clamp((this.fish.kg-7)/21,0,1);
      const lightFish = archetype === 'light';
      const massPull=10.5*Math.pow(Math.max(.1,this.fish.kg),.80)*(1+.62*heavy);
      const peakPull=15+this.fish.power*14+massPull;
      // A spent fish can still burst, but cannot sustain the same peak forever.
      // Keep the initial runs, reserve mechanics and light catches unchanged.
      this.exhaustedFor=this.stamina>0?0:(this.exhaustedFor||0)+dt;
      const remainingPull=(.06+.94*this.stamina**1.22)/(1+heavy*(this.exhaustedFor/90)**2);
      const divePull = this.reefDive * peakPull * .42;
      const bottomPull = this.bottomLock * peakPull * .22;
      this.fishPull = (Math.min(peakPull*.26,this.dragN*.68)+peakPull*(this.surge*1.28+this.jump*.32)+divePull+bottomPull) * remainingPull;
      this.maxPull = Math.max(this.maxPull || 0, this.fishPull);
      this.dragN = clamp(this.dragN, 12, 68);
      this.dragActive = this.fishPull > this.dragN;
      // Reuse per-cast variation so a visual abrasion cannot change bite or line odds.
      if(this.injurySeed<.29&&!this.injury&&this.dragActive&&(this.surge>.67||this.jump>.24)){
        this.injuryExposure+=dt;
        if(this.injuryExposure>1.4+this.injurySeed*8)this.injury={site:this.injurySeed<.11?'flank':'lip',time:this.clock};
      }
      // Heavy fresh fish can genuinely outrun assisted retrieve during a burst.
      // Recovery gaps and fatigue still let the player regain that line.
      const payoutCap=Math.min(9.5,1.1+Math.sqrt(this.fish.kg)*(.72+heavy*.45));
      const excessRatio = this.dragActive ? (this.fishPull - this.dragN) / this.dragN : 0;
      const counterBrake = 1 - this.counterAlign * .22;
      this.lineOutRate = this.dragActive ? Math.min(payoutCap,Math.pow(excessRatio,.68)*(.92+this.fish.run*.72)*(1+heavy*.82)*counterBrake) : 0;
      const payout = this.lineOutRate * dt;
      this.lineOut += payout; this.dragTurns += payout / .9;
      this.lineJerkLoad=Math.max(0,this.lineJerkLoad-dt);
      const hardJerk=this.phaseTime>.8&&rawLift>.5&&liftSpeed>4&&this.clock-this.lastHardJerk>.4&&(this.tension>.3||this.fishPull>this.dragN*.65);
      if(hardJerk){
        const gap=this.clock-this.lastHardJerk;
        const repeated=gap<1.5;
        if(gap>.87){this.jerkSeriesStart=this.clock;this.jerkSeriesCount=0;this.jerkSeriesChecked=false;}
        this.jerkSeriesCount++;
        this.lastHardJerk=this.clock;this.lineJerkLoad=Math.min(1.8,this.lineJerkLoad+.55);
        // Abrupt repeated rod shocks still damage a taut line; a normal
        // initial hook-set is excluded by the fight-time gate above.
        if(repeated)this.lineHazard+=(.025+.017*heavy)*clamp(this.fishPull/this.dragN,.5,2.5);
      }
      // Calibrated tension curve: real mid/heavy runs push tension into 65%–92% so drag & pacing matter.
      const dragCapLoad = Math.min(this.fishPull, this.dragN * 1.26) / this.lineStrength;
      const surgeTension = this.surge * (.08 + heavy * .11) + this.reefDive * .10 + this.bottomLock * .05;
      const counterRelief = this.counterAlign * .085;
      const jumpPenalty = this.jump > .12 && this.lift > .62 ? this.jump * .14 : this.jump * .04;
      const target = clamp(dragCapLoad + this.lift * .14 + rate * (.06 + .14 * (1 - raised)) +
        surgeTension + jumpPenalty + this.lineJerkLoad * .30 - counterRelief, .08, 1.08);
      this.tension += (target - this.tension) * (1 - Math.exp(-dt * 4.2));
      const safe = this.tension < .86;
      this.sweetSpot = this.tension >= .42 && this.tension <= .82;
      this.strikeShock=Math.max(0,this.strikeShock-dt*1.4);
      const pace=this.fightPace;
      const trophy=this.trophyEndurance();
      const enduranceScale=(lightFish ? .12 : .155)+.09*trophy+.11*heavy*(this.dashCount<2?1:0);
      const endurance=(.8+Math.min(1.8,this.fish.kg/11))*(.75+this.fish.run*.22+this.fish.dive*.18)*enduranceScale;
      const sweetBonus = this.sweetSpot ? 1.35 : this.tension < .34 ? .72 : 1.0;
      const counterBonus = 1 + this.counterAlign * .48;
      const reefLockBonus = this.reefDive > .2 && this.lift > .58 ? .055 : 0;
      const pumpBonus = this.pumpWindow > 0 ? .042 : 0;
      const effort=(this.combo&&safe?.042*sweetBonus*counterBonus/Math.sqrt(this.fish.power):.006)+(.032+.024*heavy)*this.surge+reefLockBonus+pumpBonus;
      this.stamina = clamp(this.stamina - dt * pace*effort/endurance, 0, 1);
      // Assistance changes recovered line, never the sensed crank animation.
      const reserveRuns=this.reserveRuns();
      const resisting=this.dragActive?1-heavy*.65:1;
      const bottomDrag = this.bottomLock > .1 ? (this.pumpWindow > 0 ? 1.95 : 1 - this.bottomLock * .52) : (this.pumpWindow > 0 ? 1.35 : 1);
      const recoveryRatio=this.retrieveAssist*resisting*bottomDrag*(1+this.counterAlign*.16);
      const nextDistance=this.distance-output*recoveryRatio*(.9+(1-this.stamina)*.6)/Math.sqrt(this.fish.power)+payout;
      // A fresh big fish within reach holds at the surface briefly before a
      // reserve run. Each reserve spends its existing stamina.
      const holding=reserveRuns>this.dashCount&&this.stamina>.34&&nextDistance<1.9;
      this.distance=clamp(nextDistance,holding?1.9:0,120);
      this.updateFightActionAndCue(archetype, holding);
      // High rod during an acrobatic head-shaking jump builds hook-loss risk.
      // Lower the rod tip ("bow to the fish") to cushion the jump.
      const highOnJump = this.jump > .15 && (this.lift > .68 && (archetype === 'acrobat' || rate > 1.5));
      const washing = highOnJump || (this.jump > .15 && this.lift > .84 && rate > 1.6);
      this.washRisk = clamp(this.washRisk + dt * (washing ? .85 * this.fish.leap : -.38), 0, 1.2);
      this.overload = this.tension > .92 ? this.overload + dt : Math.max(0, this.overload - dt * .8);
      this.slack = this.lift < .08 && rate < .05 && this.jump <= .1 ? this.slack + dt : Math.max(0, this.slack - dt * 2.2);
      // Accumulate exposure against one random survival threshold per cast.
      const excess=Math.max(0,this.tension-.92)*6.2;
      const forceRatio=this.fishPull/this.dragN;
      const opposedRun=clamp((forceRatio-1)/1.5,0,1);
      const windingAgainstRun=opposedRun*(clamp((rate-1.1)/3.6,0,1)*.036+
        heavy*clamp((rate-.85)/1.65,0,1)**2*(.024+.042*clamp((this.lift-.52)/.32,0,1)));
      const surgeShock=clamp(forceRatio-2,0,3)*(.00045+heavy*.0018*clamp((this.dragN-26)/26,0,1));
      const reefAbrasion = this.reefDepth > .78 ? (this.reefDepth - .78) * 1.4 : 0;
      this.lineHazard+=dt*(excess*excess*.16+windingAgainstRun+surgeShock+reefAbrasion);
      const shakeRisk=this.jump>.15?this.fish.leap*(washing?.78:.005):0;
      const slackRisk=this.slack>1.8?.02+Math.pow(this.slack-1.8,2)*.03:0;
      this.hookHazard+=dt*(shakeRisk+slackRisk);
      const minFightTime = lightFish ? 1.8 : 4.2;
      if (this.reefDepth >= 1) this.lose('鱼钻进礁缝，磨断了线');
      else if (this.forcedRunBreak(dt,rate)) this.lose('出线时高举硬收，鱼线断了');
      else if (this.jerkSeriesBreak()) this.lose('连续猛抽，鱼线断了');
      else if (this.lineHazard>this.lineBudget) this.lose(this.clock-this.lastHardJerk<1?'抽竿太猛，鱼线断了':this.dragActive&&rate>1.8?'顶着出线猛收，鱼线断了':'张力太高，鱼线断了');
      else if (this.hookHazard>this.hookBudget) this.lose(this.slack>1.8?'鱼线松了，鱼脱钩了':'鱼跃出水面时甩掉了钩');
      else if (this.distance <= .45&&this.phaseTime>=minFightTime) {
        this.phase = 'caught'; this.phaseTime = 0;
        this.caught.push({ ...this.fish, turns: this.turns, time: this.clock });
      }
    }
    updateArchetypeMechanics(dt, archetype, rate) {
      const rnd = () => clamp(this.random(), 0, .999999);
      // 1) Lateral run lane & counter-lean alignment (strongest for runners & acrobats)
      const lateralStrength = archetype === 'runner' ? 1.0 : archetype === 'acrobat' ? .85 : archetype === 'light' ? .55 : .42;
      if (this.phaseTime >= this.laneSwitchAt) {
        const flip = this.fishTargetLane === 0 ? (rnd() < .5 ? -1 : 1) : -Math.sign(this.fishTargetLane);
        const span = (.38 + rnd() * .62) * lateralStrength * (.4 + .6 * this.stamina);
        this.fishTargetLane = flip * span;
        this.laneSwitchAt = this.phaseTime + (archetype === 'runner' ? 2.1 : 3.0) + rnd() * 2.2;
      }
      // Player leaning opposite to fishLane pulls the fish back toward center.
      const needCounter = Math.abs(this.fishLane) > .28;
      const opposite = needCounter && Math.sign(this.lean) === -Math.sign(this.fishLane) ? Math.abs(this.lean) : 0;
      this.counterAlign = needCounter ? clamp((opposite - .12) / .55, 0, 1) : 0;
      const laneRate = (this.surge > .35 ? 1.35 : .68) * (1 - this.counterAlign * .55);
      const targetLane = this.counterAlign > .3 ? this.fishTargetLane * (1 - this.counterAlign * .65) : this.fishTargetLane;
      this.fishLane = clamp(this.fishLane + (targetLane - this.fishLane) * (1 - Math.exp(-dt * laneRate)), -1, 1);

      // 2) Reef dive mechanic (groupers / napoleon / rockfish dive toward coral rocks)
      if (archetype === 'reef' && this.stamina > .18) {
        if (this.reefDive <= 0 && this.phaseTime >= this.nextReefAt) {
          this.reefDive = 1;
          this.reefEnd = this.phaseTime + 2.8 + rnd() * 1.8;
        }
        if (this.reefDive > 0) {
          if (this.phaseTime >= this.reefEnd) {
            this.reefDive = 0;
            this.nextReefAt = this.phaseTime + 3.6 + rnd() * 2.4;
          } else {
            // High rod locks the fish's head up; low rod lets it plunge toward the reef!
            if (this.lift >= .56) {
              this.reefDepth = Math.max(0, this.reefDepth - dt * (.34 + (this.lift - .56) * .7));
            } else {
              const sink = (.28 + (.56 - this.lift) * .55) * (.60 + .40 * this.stamina);
              this.reefDepth = clamp(this.reefDepth + dt * sink, 0, 1);
            }
          }
        } else {
          this.reefDepth = Math.max(0, this.reefDepth - dt * .25);
        }
      } else {
        this.reefDive = 0;
        this.reefDepth = Math.max(0, this.reefDepth - dt * .4);
      }

      // 3) Pump & Wind (especially rewarding on heavy bottom huggers like rays/halibut/cod)
      this.pumpWindow = Math.max(0, this.pumpWindow - dt);
      if (this.lift < .36) this.pumpLowSeen = true;
      if (this.pumpLowSeen && this.lift > .66 && !this.dragActive && this.jump <= .1) {
        this.pumpLowSeen = false;
        this.pumpWindow = 1.45;
        this.pumpSerial = (this.pumpSerial || 0) + 1;
        this.bottomLock = Math.max(0, this.bottomLock - .55);
        this.distance = Math.max(.45, this.distance - (.45 + .55 * (1 - this.stamina)));
      }
      if (archetype === 'bottom' && this.stamina > .2) {
        const lockTarget = this.pumpWindow > 0 ? .08 : .45 + .45 * this.stamina;
        this.bottomLock += (lockTarget - this.bottomLock) * (1 - Math.exp(-dt * (this.pumpWindow > 0 ? 5 : .8)));
      } else {
        this.bottomLock = Math.max(0, this.bottomLock - dt * 1.5);
      }
    }
    updateFightActionAndCue(archetype, holding) {
      if (this.jump > .12) {
        this.fishAction = '腾跃洗鳃';
        this.fightCue = 'jump';
      } else if (this.reefDive > .2) {
        this.fishAction = this.reefDepth > .55 ? '逼近礁底！' : '爆发钻礁';
        this.fightCue = 'reef';
      } else if (this.tension > .88) {
        this.fishAction = this.dragActive ? '狂暴出线' : '全力抗衡';
        this.fightCue = 'danger';
      } else if (this.dragActive) {
        this.fishAction = archetype === 'runner' ? '高速长冲' : this.fish.bursts > 1 ? '连续冲刺' : '爆发发力';
        this.fightCue = Math.abs(this.fishLane) > .42 && this.counterAlign < .35 ? (this.fishLane < 0 ? 'lean-right' : 'lean-left') : 'run';
      } else if (this.bottomLock > .48 && this.pumpWindow <= 0) {
        this.fishAction = '贴底死沉';
        this.fightCue = 'pump';
      } else if (Math.abs(this.fishLane) > .45 && this.counterAlign < .35 && archetype !== 'light') {
        this.fishAction = this.fishLane < 0 ? '向左横切' : '向右横切';
        this.fightCue = this.fishLane < 0 ? 'lean-right' : 'lean-left';
      } else if (holding) {
        this.fishAction = '近岸蓄力';
        this.fightCue = 'reel';
      } else if (this.pumpWindow > 0) {
        this.fishAction = '抬头松劲';
        this.fightCue = 'reel';
      } else {
        this.fishAction = this.stamina < .25 ? '体力衰减' : '游走蓄力';
        this.fightCue = 'reel';
      }
    }
    forcedRunBreak(dt,rate){
      if(this.forcedRunChecked||!this.wasSurging)return false;
      const forcing=this.fish.kg>=10&&this.dragActive&&rate>=2.2&&(this.lift>=.78||this.clock-this.lastHardJerk<.65);
      this.forcedRunTime=forcing?this.forcedRunTime+dt:0;
      if(this.forcedRunTime<.9)return false;
      this.forcedRunChecked=true;
      return this.random()<.7;
    }
    jerkSeriesBreak(){
      if(this.jerkSeriesChecked||this.jerkSeriesCount<3||this.clock-this.jerkSeriesStart<1.85||this.clock-this.lastHardJerk>.87)return false;
      this.jerkSeriesChecked=true;
      return this.random()<.8;
    }
    updateJump(dt){
      const tendency=this.fish.leap;
      if(this.jumpTime>=0){
        this.jumpTime+=dt;
        const progress=clamp(this.jumpTime/1.55,0,1);
        this.jump=4*progress*(1-progress);
        if(progress===1){
          this.jumpTime=-1;
          this.nextJump=this.phaseTime+3.1+(1-tendency)*6+this.random()*4.4;
        }
        return;
      }
      const near=this.distance<9;
      if(tendency<=0||this.phaseTime<=Math.max(near?4.5:6.4,this.nextJump))return;
      const nearSurface=near||this.surge>.45;
      const bonus=nearSurface?1:.72;
      if(this.random()<tendency*(near?.95:.56)*bonus){
        this.jumpTime=0;this.jumpCount++;this.jumpSerial++;
      }else this.nextJump=this.phaseTime+2.4+(1-tendency)*4+this.random()*3.8;
    }
    reserveRuns(){
      return this.fish.kg>=22?4:this.fish.kg>=9?3:0;
    }
    trophyEndurance(){
      return clamp((this.fish.kg-43)/15,0,1)**1.48;
    }
    updateRun(){
      const rnd=()=>clamp(this.random(),0,.999999),kg=Math.max(.1,this.fish.kg);
      // A fresh heavy fish has a reserve burst when it sees the angler nearby.
      // It spends ordinary stamina; this is not a refill or an invulnerable phase.
      if(this.runPlan&&this.phaseTime>=this.runPlan.end){this.lastRunEnd=this.runPlan.end;this.nextRunAt=this.lastRunEnd+this.runPlan.recovery;this.runPlan=null;}
      if(!this.runPlan&&this.stamina>.34&&this.distance<8&&this.phaseTime>3.2&&this.dashCount<this.reserveRuns()){
        this.nextRunAt=Math.min(this.nextRunAt,Math.max(this.phaseTime,this.lastRunEnd+1.15));
      }
      if(!this.runPlan&&this.phaseTime>=this.nextRunAt){
        const roll=rnd(),heavy=kg>=9,fast=this.fish.run>.85;
        const longChance=heavy?(fast?.52:this.fish.dive>.6?.32:.42):kg>=4?.16:.025;
        let duration;
        if(roll>1-longChance)duration=roll>.97&&heavy?10:6+rnd()*4;
        else if(roll>.40&&kg>=2)duration=3+rnd();
        else duration=1+rnd();
        // Sample one bout, rather than rerolling its length at every frame.
        this.runPlan={start:this.phaseTime,end:this.phaseTime+duration,duration,
          strength:.88+rnd()*.16,recovery:(heavy?(fast?1.8:2.6):3.4)+rnd()*2.8};
      }
      const run=this.runPlan;
      if(!run){this.surge=0;return;}
      const elapsed=this.phaseTime-run.start,remaining=run.end-this.phaseTime;
      const attack=clamp(elapsed/.12,0,1),release=clamp(remaining/.18,0,1);
      const flutter=1-.035*Math.sin(elapsed*(this.fish.bursts>1?15:7))**2;
      this.surge=run.strength*Math.min(attack,release)*flutter;
    }
    stepLure(dt,previousLift,rate){
      const profile=this.lureProfile||LURES[0],up=(this.lift-previousLift)/dt;
      const jerk=up>1.0&&this.lift>.2&&this.clock-this.lastJerk>.24;
      if(jerk){this.lastJerk=this.clock;this.jerkSerial++;if(profile.id==='popper')this.popSerial++;}
      const since=this.clock-this.lastJerk,recent=since<1.15,paused=rate<.12;
      let quality=.20;
      if(profile.id==='metal_jig')quality=.20+(recent?.62:0)+(paused&&since<1.8?.1:0);
      if(profile.id==='sinking_minnow')quality=rate>.2&&rate<2.2?.65:.28;
      if(profile.id==='sinking_pencil')quality=.32+(recent?.40:0)+(paused&&since<2?.22:0);
      if(profile.id==='surface_pencil')quality=.15+(recent?.65:0)+(rate>.2&&rate<1.6?.15:0);
      if(profile.id==='popper')quality=.18+(recent?.62:0)+(paused&&since<1.8?.15:0);
      this.lureQuality+=(quality-this.lureQuality)*(1-Math.exp(-dt*4));
      const turns=rate*dt;this.turns+=turns;this.spool+=turns;this.efficiency=1;this.combo=recent&&rate>.1;
      this.distance=Math.max(0,this.distance-turns*.95*this.retrieveAssist-(jerk?.18:0));
      this.lureDepth=profile.surface?.025:clamp(this.lureDepth+dt*(profile.sink-rate*.65)-(jerk?.6:0),.06,this.sceneDepth||20);
      this.lureSide=profile.id==='surface_pencil'?Math.sin(this.jerkSerial*Math.PI*.5)*Math.exp(-since*2.5)*.35:
        (recent?Math.sin(since*14)*.13*Math.exp(-since*2):0);
      this.lureAction=jerk?(profile.id==='popper'?'打出水花':'短抽诱鱼'):paused?(profile.surface?'停顿':'飘落下沉'):'回收搜索';
      if(this.lureEncounter&&this.distance<this.encounterDistance&&this.distance>2&&this.lureQuality>.40&&(rate>.12||recent)){
        this.phase='fight';this.phaseTime=0;this.strikeShock=1;this.tension=.72;this.fishPull=(8+this.fish.power*12)*1.4;
        this.dragActive=this.fishPull>this.dragN;this.fishAction='突袭中饵';this.jump=0;this.nextJump=2.2;
      }else if(this.distance<=1.5)this.lose('这趟回收没有中鱼');
    }
    floatMotion(type, t, dt, stage=null) {
      // A test tug returns to level within its own (possibly compressed)
      // stage. A take keeps travelling and accelerates into a deeper dip.
      const slow=type==='slowTravel', test=(slow || type==='travel') && stage && !stage.valid;
      const progress=test?clamp(t/stage.duration,0,1):0;
      const tug=Math.sin(Math.PI*clamp(progress/.85,0,1))**2;
      const run=t*(slow?.62:1);
      const travel=test?[.075*tug,(slow?.24:.38)*tug,.38*tug]:
        [.04+Math.min(.29,run*.12),Math.min(3.1,run*(.52+.25*run)),Math.min(.85,.38+.28*run)];
      const motion = {
        tap: [Math.max(0,Math.sin(t*13))*.09,Math.sin(t*4)*.04,Math.sin(t*11)*.16],
        peck: [Math.max(0,Math.sin(t*19))*.045,0,Math.sin(t*8)*.08],
        rest: [0,0,0], black: [Math.min(.62,t*1.1),t*.12,Math.min(.9,t*1.2)],
        lift: [-Math.min(.15,t*.2),t*.06,-.32],
        travel, dip: [Math.max(0,Math.sin(t*4))*.2,t*.3,.25]
        ,slowBlack:[Math.min(.62,t*.18),t*.045,Math.min(.5,t*.18)]
        ,slowTravel:travel
        ,tapHold:[Math.min(.2,t*.1)+Math.max(0,Math.sin(t*5))*.02,t*.03,.12]
        ,creep:[.03+Math.sin(t*2)*.02,t*.04,.1]
      }[type] || [0,0,0];
      const k=1-Math.exp(-dt*(test?Math.max(10,10/stage.duration):10));
      this.floatDepth+=(motion[0]-this.floatDepth)*k; this.floatSide+=(motion[1]-this.floatSide)*k;
      this.floatTilt+=(motion[2]-this.floatTilt)*k;
      this.biteStage={tap:'点漂',peck:'轻啄',rest:'停口',black:'黑漂',lift:'送漂',travel:'走漂',dip:'顿口',slowBlack:'缓慢黑漂',slowTravel:'缓慢横拖',tapHold:'轻点含饵',creep:'轻缓试探'}[type];
    }
    lose(reason) {
      this.phase='lost'; this.phaseTime=0; this.reason=reason;
      this.advice=LOSS_TIPS[reason] || '';
    }
  }
  const SERVICE = 'f0100001-6c75-4c6f-746f-795469646531';
  const CHARACTERISTIC = 'f0100002-6c75-4c6f-746f-795469646531';
  function decodeFrame(value) {
    const v = value instanceof DataView ? value : new DataView(value.buffer || value, value.byteOffset || 0, value.byteLength);
    if (v.byteLength !== 20 || v.getUint8(0) !== 1) throw new Error('不支持的体感数据包');
    return { valid: !!(v.getUint8(1) & 1), calibrated: !!(v.getUint8(1) & 2),
      buttons: v.getUint8(2), battery: v.getUint8(3), seq: v.getUint16(4, true),
      time: v.getUint16(6, true),
      accel: [8, 10, 12].map(i => v.getInt16(i, true) / 4096),
      gyro: [14, 16, 18].map(i => v.getInt16(i, true) / 16) };
  }
  // Operates on rod travel (0 = at rest, 1 = raised), at sensor rate.
  // A low start prevents simply lowering the rod from launching a cast.
  class CastSwing {
    constructor() { this.reset(); }
    reset() {
      this.low = false; this.peak = 0; this.last = -Infinity;
      this.burst = []; this.fastUntil = this.lockUntil = -Infinity;
    }
    push(lift, now, frame) {
      if (now - this.last > 250) this.reset();
      this.last = now;
      if (now < this.lockUntil) return 0;
      // 06 includes actual acceleration and angular velocity. A backswing can
      // cross vertical and wrap the pitch before the lure should leave the rod.
      if (frame?.rawAccel) {
        const g=Math.hypot(...frame.rawAccel), speed=Math.hypot(...frame.gyro);
        if(speed>275 || g>1.85) this.fastUntil=now+380;
        this.burst.push({g,speed,now});
        while(now-this.burst[0].now>145) this.burst.shift();
        const strong=this.burst.filter(x=>x.g>=2.15 && x.speed>=235);
        const peak=Math.max(...strong.map(x=>x.speed));
        if (strong.length>=2 && now-strong[0].now>=20 && peak>=320 && g>=2.15) {
          return this.release(.32 + peak/1420 + g*.032, now);
        }
        if (now<this.fastUntil) { this.peak=0; this.low=false; return 0; }
      }
      // Gentle throws and 05-only pads: release on the downward acceleration.
      // Always arm from low, so lowering a rod that starts high is harmless.
      if (lift <= .2) this.low = true;
      if (!this.low) return 0;
      if (lift >= .5 && lift >= this.peak) {
        this.peak = lift;
        this.raisedAt = now;
      }
      if (!this.peak) return 0;
      const elapsed=now-this.raisedAt, travel=this.peak-lift;
      const speed=travel*1000/Math.max(65,elapsed);
      if (elapsed<=460 && ((travel>=.23 && speed>=1.9) ||
          (lift<=.32 && travel>=.35 && speed>=1.25))) return this.release(.32+speed*.125,now);
      if (elapsed>460) this.peak=0;
      return 0;
    }
    release(power, now) {
      this.reset(); this.last=now; this.lockUntil=now+640;
      return clamp(power,.45,1);
    }
  }

  // Device +Y is the tip of the rod, whichever side of the pad faces up: on edge with
  // the three keys on top as in the lesson, flat like a remote, or upright like a phone.
  // One resting pose therefore says everything. It is the zero, and tipping +Y up lifts.
  const RAD = Math.PI / 180, ROD_SPAN = 48 * RAD;
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function rodGrip(rest, side) {
    const out = Math.hypot(rest[0], rest[2]);
    let level = out > .05 ? [rest[0] / out, 0, rest[2] / out] : side || [1, 0, 0];
    // Close to vertical the sideways part is mostly noise and may even point backwards.
    if (side && (out < .2 || out < .5 && dot3(level, side) < 0)) level = side;
    // An arm hanging down is not the start of a lift, and past upright there is no room left.
    const tilt = clamp(Math.atan2(rest[1], dot3(rest, level)), -30 * RAD, 75 * RAD);
    const c = Math.cos(tilt), s = Math.sin(tilt);
    return { rodSide: level, neutral: [c * level[0], s, c * level[2]], rodTangent: [-s * level[0], c, -s * level[2]] };
  }

  class MotionInput {
    constructor({eitherDirection=false}={}) {
      this.eitherDirection=eitherDirection;
      this.reset();
    }
    reset() {
      this.last = null; this.seq = null; this.time = null; this.received = this.lastGood = -Infinity;
      this.neutral = null; this.axis = 2; this.sign = 1; this.angles = [0, 0, 0];
      this.lift = 0; this.lean = 0; this.rate = 0; this.buttons = 0; this.ready = false;
      this.reelCalibrated = false;
      // rodCalibrated: the rod has a zero, taken silently from the first frame or restored.
      this.rodCalibrated = false; this.rodProvisional = false; this.rodSide = null;
      // Set by the game while no fish is on. Only then may the zero follow the hand.
      this.slack = false; this.restSince = null;
      // Height the rod is held at for casting, and what the hand does once a fish is on.
      this.castHeight = null; this.fishHold = null;
      this.poseSamples=[];this.lastVector=null;
      this.rawLift=0;this.displayLift=0;this.strikeSerial=0;
      this.clearLiftWindow();
      this.reelGesture='gyro';this.orbit=new CircleReel();this.orbitFallback=new CircleReel();this.orbitFallback.kind='cone-gravity';
      this.crank=new CircleReel();this.crank.kind='crank';
      this.orbit.eitherDirection=this.crank.eitherDirection=this.orbitFallback.eitherDirection=this.eitherDirection;
      this.spinHistory=[];this.spinAxis=null;this.reelTurns=0;this.reelClock=null;
      this.reelSource=null;this.reelSensor=null;this.first=new FirstTurns();this.overlap=0;this.windingFor=0;
      this.pendingFit=null;this.quietStart=null;
      this.neutral = [0, 0, 1]; this.rodTangent = [1, 0, 0]; this.rodSpan = ROD_SPAN;
    }
    clearLiftWindow() {
      this.rawHistory=[];
      this.rebased=false;
      this.strikePeak=null;
      this.liftVelocity=0;
      this.lastStrikeTime=this.rodAt=-Infinity;
      this.sensorClock=0;
    }
    ingest(frame, now) {
      if (!frame || !Number.isFinite(now) || !Number.isInteger(frame.seq) ||
          !Number.isInteger(frame.time) || !Array.isArray(frame.accel) ||
          !Array.isArray(frame.gyro) || frame.accel.length !== 3 || frame.gyro.length !== 3 ||
          ![...frame.accel, ...frame.gyro].every(Number.isFinite)) return false;
      const step = this.seq === null ? 1 : (frame.seq - this.seq + 65536) % 65536;
      if (step === 0 || step > 32768) return false;
      const gap = this.received === -Infinity ? 0 : now - this.received;
      if (gap < 0) return false;
      const millis = this.time === null ? 0 : (frame.time - this.time + 65536) % 65536;
      const dt = gap < 250 && millis > 0 && millis < 100 ? millis / 1000 : 0;
      this.rebased=false;
      this.last = frame; this.seq = frame.seq; this.time = frame.time; this.received = now;
      this.ready = !!(frame.valid && frame.calibrated);
      this.buttons = this.ready ? frame.buttons : 0;
      if (!this.ready) {
        this.quietStart=null;
        // Do not synthesize a zero-speed crank in the middle of a circle.
        // Keep only the last good reading for a single short interruption.
        if (this.reelGesture==='cone' && this.reelCalibrated && now-this.lastGood<115) return true;
        this.rate=0;this.liftVelocity=0;this.reelClock=null;this.first.stop();
        for(const o of [this.orbit,this.orbitFallback,this.crank]){
          o.rate=0;o.previousPhase=null;o.history=[];o.delta=0;
        }
        return true;
      }
      this.lastGood = now;
      if(this.reelGesture==='cone') {
        const elapsed=this.reelClock==null?0:(frame.time-this.reelClock+65536)%65536;
        this.reelClock=frame.time;
        // Phase is measured, not extrapolated. The 06 clock may catch up
        // a burst in one step, even when the radio gap was much shorter.
        const limit = frame.rawAccel ? 250 : 160;
        this.trackReel(frame,gap<250 && elapsed<limit ? elapsed/1000 : 0);
        return true;
      }
      if(this.reelGesture==='orbit'){
        this.orbit.ingest(frame.accel,frame.gyro,dt);
        if(this.orbit.calibrated)this.reelCalibrated=true;
      }
      for (let i = 0; i < 3; i++) {
        const g = Math.abs(frame.gyro[i]) < 3 ? 0 : clamp(frame.gyro[i], -1440, 1440);
        this.angles[i] += g * dt;
      }
      const [x, y, z] = frame.accel;
      const magnitude = Math.hypot(x, y, z);
      if (magnitude > .75 && magnitude < 1.25) {
        const vector = [x / magnitude, y / magnitude, z / magnitude];
        // Count elapsed time on valid notifications. Dual BLE streams can
        // deliver fewer than five samples in the old 250 ms window.
        this.lastVector=vector;
        const previous=this.poseSamples.at(-1);
        const speed=Math.hypot(...frame.gyro);
        if (previous && (now-previous.time>230 || previous.vector.reduce((a,x,i)=>a+x*vector[i],0)<Math.cos(6*Math.PI/180))) this.poseSamples=[];
        if (speed>32) this.poseSamples=[];
        else this.poseSamples.push({time:now,vector,speed});
        while(this.poseSamples.length && (now-this.poseSamples[0].time>580 || this.poseSamples.length>80))this.poseSamples.shift();
        // Playable from the first frame. The first moment of rest then refines it.
        if (!this.rodCalibrated) { this.centreRod(vector); this.rodProvisional = true; }
        this.settleRod(now, previous ? Math.min(.25, (now - previous.time) / 1000) : 0, Math.min(.25, gap / 1000));
        const along = dot3(vector, this.rodTangent);
        const target = clamp(Math.asin(clamp(along,-1,1)) / this.rodSpan, 0, 1);
        // Lateral roll/lean axis perpendicular to the lift plane.
        const n=this.neutral, r=this.rodTangent;
        const sx=n[1]*r[2]-n[2]*r[1], sy=n[2]*r[0]-n[0]*r[2], sz=n[0]*r[1]-n[1]*r[0];
        const sn=Math.hypot(sx,sy,sz);
        const sideDot=sn>.1?(vector[0]*sx+vector[1]*sy+vector[2]*sz)/sn:0;
        const leanRaw=Math.abs(sideDot)<.12?0:clamp((sideDot-Math.sign(sideDot)*.12)/.50,-1,1);
        this.lean += (leanRaw - this.lean) * (1 - Math.exp(-Math.max(.02, dt) * 14));
        // A pose received after an interruption is a new starting point,
        // not evidence that the player hooked a fish while offline.
        // A measured pose is useful at 8–10 Hz even when a packet is too
        // far apart to integrate its gyro safely. Keep the lift clock running.
        const continued=now-this.rodAt<250 && millis<250;
        const poseDt=continued?(millis || now-this.rodAt)/1000:0;
        if(!continued){
          this.clearLiftWindow();
          this.rebased=true;
          this.lift=target;
        }
        this.rodAt=now;
        const previousRaw=continued?this.rawLift:target;
        this.liftVelocity=poseDt>0?this.liftVelocity+((target-previousRaw)/poseDt-this.liftVelocity)*(1-Math.exp(-poseDt*18)):0;
        this.rawLift=target;
        this.sensorClock+=poseDt;
        this.rawHistory.push({t:this.sensorClock,v:target});
        while(this.rawHistory.length>64 || this.sensorClock-this.rawHistory[0].t>.22)this.rawHistory.shift();
        const rise=target-Math.min(...this.rawHistory.map(p=>p.v));
        // A sustained lift is one strike. A real downswing rearms even
        // above neutral so a second tug needn't start at the bottom.
        if (this.strikePeak != null) {
          this.strikePeak = Math.max(this.strikePeak, target);
          if (target < .08 || this.strikePeak - target >= .11) this.strikePeak = null;
        }
        if (this.rodCalibrated && this.strikePeak == null && target > .13 &&
            target > previousRaw + .002 && (rise > .06 || target > .24 && previousRaw <= .24) &&
            this.sensorClock - this.lastStrikeTime > .35) {
          this.strikeSerial++;
          this.lastStrikeTime = this.sensorClock;
          this.strikePeak = target;
          this.rawHistory = [];
        }
        // Display the current pose, independent of the slower line/tension
        // simulation. Ease into the top and damp only hand tremor.
        const view = target + .72 * target * (1 - target);
        const delta = view - this.displayLift;
        const response = !poseDt || Math.abs(delta) >= .045 ? 1 : 1 - Math.exp(-poseDt * 22);
        this.displayLift += delta * response;
        this.lift += (target - this.lift) * (1 - Math.exp(-Math.max(poseDt, .01) * 18));
      }else this.liftVelocity=0;
      const speed = frame.gyro[this.axis] * this.sign;
      this.rate = this.reelGesture==='orbit'?this.orbit.rate:dt > 0 && Math.abs(speed) > 5 ? clamp(speed / 360, 0, 6) : 0;
      return true;
    }
    // A saved fit contains geometry only. The current link must first
    // deliver the same sensor format and a fresh, stationary baseline.
    static validFit(record) {
      const {source,sensor,fit}=record||{};
      const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
      const unit=v=>vector(v)&&Math.abs(Math.hypot(...v)-1)<.01;
      if(!fit || !['motion','tilt'].includes(sensor))return false;
      if(source==='spin')return sensor==='motion' && unit(fit.spinAxis);
      if(source!=='tip' && source!==(sensor==='motion'?'crank':'tilt'))return false;
      return vector(fit.center) && Array.isArray(fit.axes) && fit.axes.length===2 &&
        fit.axes.every(unit) && Math.abs(fit.axes[0].reduce((s,v,i)=>s+v*fit.axes[1][i],0))<.01 &&
        Array.isArray(fit.scale) && fit.scale.length===2 && fit.scale.every(x=>Number.isFinite(x)&&x>0) &&
        (fit.sign===1 || fit.sign===-1);
    }
    queueReelFit(record){
      if(!MotionInput.validFit(record))return false;
      this.beginReelCalibration('cone');
      this.pendingFit=record;
      return true;
    }
    settleReel(frame,dt,sensor){
      const {source,fit}=this.pendingFit;
      const sample=sensor==='motion'?frame.rawAccel:frame.accel;
      const still=Math.hypot(...frame.gyro)<12 && Math.abs(Math.hypot(...sample)-1)<.12;
      if(!still){this.quietStart=null;return;}
      const start=this.quietStart;
      if(!dt || !start || dt>.12 || Math.hypot(...sample.map((x,i)=>x-start.sample[i]))>.045){
        this.quietStart={sample:[...sample],at:this.received,seconds:0,frames:1};
        return;
      }
      start.seconds+=dt;start.frames++;
      if(start.frames<5 || start.seconds<.20 || this.received-start.at<200)return;
      if(source==='spin')this.spinAxis=fit.spinAxis;
      else{
        const target=source==='crank'?this.crank:source==='tilt'?this.orbitFallback:this.orbit;
        const {center,axes,scale,sign}=fit;
        Object.assign(target,{center,axes,scale,sign,calibrated:true});
      }
      this.reelSource=source;this.reelCalibrated=true;
      this.pendingFit=this.quietStart=this.reelClock=null;
      this.first.stop();
      this.finishReelCalibration();
    }
    trackReel(frame,dt) {
      const raw=Array.isArray(frame.rawAccel) && frame.rawAccel.length===3 && frame.rawAccel.every(Number.isFinite);
      const sensor=raw?'motion':'tilt';
      if(this.reelSensor && this.reelSensor!==sensor)this.beginReelCalibration('cone');
      this.reelSensor=sensor;
      const first=this.first;
      first.ingest(frame.gyro,raw?frame.rawAccel:null,dt);
      if(this.pendingFit){
        // The remembered circle slips in at the first quiet moment. A player who is
        // already winding is not kept waiting for it: this circle is learned afresh.
        this.windingFor=first.rate>.2?this.windingFor+dt:0;
        if(this.pendingFit.sensor===sensor && this.windingFor<1){
          this.rate=first.rate;this.reelTurns+=first.delta;
          return this.settleReel(frame,dt,sensor);
        }
        this.pendingFit=this.quietStart=null;
      }
      const speed=Math.hypot(...frame.gyro), known=this.reelSource;
      // Choose one physical signal for this calibration. Switching between
      // phases or learning from a later reverse turn would invert the handle.
      if(!this.reelSource || this.reelSource==='tip'){
        this.orbit.kind='cone';
        this.orbit.ingest(frame.accel,frame.gyro,dt);
        if(this.orbit.calibrated)this.reelSource='tip';
      }
      if(raw && (!this.reelSource || this.reelSource==='crank')){
        this.crank.ingest(frame.rawAccel,frame.gyro,dt);
        if(this.crank.calibrated)this.reelSource='crank';
      }
      // Gravity-only tracking is for legacy 05 pads. On 06 a hand
      // picking up the pad can draw a loop in estimated gravity before
      // the player ever turns the reel, locking it to the wrong plane.
      if(!raw && (!this.reelSource || this.reelSource==='tilt')){
        this.orbitFallback.ingest(frame.accel,frame.gyro,dt);
        if(this.orbitFallback.calibrated)this.reelSource='tilt';
      }
      if(raw && !this.reelSource){
        // A steady axial roll has no circular gravity trace. Require more
        // than a complete, consistent rotation before accepting this mode.
        if(!dt || speed<35)this.spinHistory=[];
        else this.spinHistory.push(frame.gyro.map(v=>v*dt));
        if(this.spinHistory.length>80)this.spinHistory.shift();
        if(this.spinHistory.length>=16){
          const total=[0,1,2].map(i=>this.spinHistory.reduce((sum,g)=>sum+g[i],0));
          const travel=this.spinHistory.reduce((sum,g)=>sum+Math.hypot(...g),0);
          const length=Math.hypot(...total);
          if(length>=400 && length>travel*.93){
            this.spinAxis=total.map(v=>v/length);
            this.reelSource='spin';
          }
        }
      }
      this.reelCalibrated=!!this.reelSource;
      // A new fit starts without a phase or a direction. Stay on the first estimate until
      // it has both, so the handle never hesitates in the turn that taught it.
      if(this.reelSource!==known)this.overlap=1;
      const settled=this.reelSource==='spin' || !this.eitherDirection || this.learnedReel.direction;
      this.overlap=Math.max(0,(settled?Math.min(this.overlap,.24):this.overlap)-dt);
      if(!this.reelSource || this.overlap>0 && first.rate>.04){
        if(this.reelSource && this.reelSource!=='spin')this.learnedReel.rate=first.rate;
        this.rate=first.rate;this.reelTurns+=first.delta;
      }else if(this.reelSource==='spin'){
        const forward=frame.gyro.reduce((sum,v,i)=>sum+v*this.spinAxis[i],0);
        const turn = this.eitherDirection ? Math.abs(forward) : forward;
        this.rate=dt && turn>15 && turn>speed*.68 ? clamp(turn/360,0,6) : 0;
        this.reelTurns+=this.rate*dt;
      }else{
        const source=this.learnedReel;
        this.rate=source.rate;
        if(this.eitherDirection || this.rate>.04)this.reelTurns+=source.delta||0;
      }
    }
    get learnedReel() { return this.reelSource==='crank'?this.crank:this.reelSource==='tilt'?this.orbitFallback:this.orbit; }
    // UI stays in its current step through a bad packet. A bad packet
    // never counts toward a hold, a cast or an in-game button edge.
    recent(now) { return now-this.lastGood < 350; }
    steadyProgress() {
      const poses=this.poseSamples;
      if (!poses.length) return 0;
      return Math.min(1, (poses.at(-1).time-poses[0].time)/320,poses.length/3);
    }
    averagePose(poses) {
      const mean=[0,1,2].map(i=>poses.reduce((sum,p)=>sum+p.vector[i],0)/poses.length);
      const length=Math.hypot(...mean);
      if (length<.8) return null;
      const vector=mean.map(x=>x/length);
      return poses.some(p=>p.vector.reduce((sum,x,i)=>sum+x*vector[i],0)<Math.cos(8*Math.PI/180)) ? null : vector;
    }
    // A pose the hand is really resting in, not one it is passing through slowly.
    restPose() {
      const poses=this.poseSamples;
      if (this.steadyProgress()<1 || dot3(poses[0].vector,poses.at(-1).vector)<Math.cos(3*RAD)) return null;
      return this.averagePose(poses);
    }
    centreRod(pose) { Object.assign(this,rodGrip(pose,this.rodSide)); this.rodCalibrated=true; }
    get zeroHeight() { return Math.asin(clamp(this.neutral[1],-1,1)); }
    // A pad pointing at the floor says where the arm hangs, not where the rod is fished.
    markCastHeight() {
      this.castHeight=this.zeroHeight<-25*RAD ? 10*RAD : this.zeroHeight;
      this.fishHold=null;
    }
    // "This is where I hold it": the start press, the top key and the settings button.
    recentre() {
      const pose=this.restPose() || this.lastVector;
      if (!pose) return false;
      this.centreRod(pose);
      this.rodProvisional=false;
      this.markCastHeight();
      this.rawLift=this.lift=this.displayLift=0;
      this.clearLiftWindow();
      return true;
    }
    // Nobody holds a pad still on request, but everybody rests between casts. Let the
    // zero follow that rest: down almost at once, up only after a real pause, never
    // with a fish on. Small differences are left alone so the rod does not wander.
    settleRod(now,dt,elapsed) {
      if (this.slack) {
        this.fishHold=null;
        this.followRest(now,dt);
        if (this.castHeight===null || this.zeroHeight>this.castHeight) this.markCastHeight();
      } else {
        if (this.rodProvisional) this.followRest(now,dt);
        this.liftFromHang(elapsed);
      }
    }
    // An arm often hangs while waiting, and the strike counts from down there. The fight
    // does not: the zero returns to the casting height, or to wherever the hand really
    // goes low between pumps, so somebody who fishes from a lower hold keeps theirs.
    liftFromHang(dt) {
      if (this.castHeight===null || !this.lastVector) return;
      const hold=this.fishHold ??= {wait:this.zeroHeight,strikes:this.strikeSerial,peak:-Infinity,low:Infinity,lows:[],up:false};
      if (this.castHeight-hold.wait<3*RAD) return;
      const height=Math.asin(clamp(this.lastVector[1],-1,1)), poses=this.poseSamples;
      // A short pause at the bottom of a pump is enough.
      const paused=poses.length>2 && poses.at(-1).time-poses[0].time>=110;
      hold.peak=Math.max(hold.peak,height);
      if (!hold.up) {
        const struck=this.sensorClock-this.lastStrikeTime;
        const raised=paused && height>hold.wait+20*RAD && struck>.35;
        // Let the strike itself land first.
        if (!raised && !(this.strikeSerial>hold.strikes && struck>.3)) return;
        hold.up=true;
      }
      if (paused) hold.low=Math.min(hold.low,height);
      if (height>hold.low+12*RAD) { hold.lows=[...hold.lows.slice(-1),hold.low]; hold.low=Infinity; }
      // One deep bow, or an arm dropped once, is not a new way to hold the rod.
      const low=hold.lows.length ? Math.max(...hold.lows) : hold.low;
      this.tiltZero(Math.max(hold.wait,Math.min(this.castHeight,hold.peak-25*RAD,low)),dt);
    }
    tiltZero(height,dt) {
      const tilt=this.zeroHeight+(height-this.zeroHeight)*(1-Math.exp(-dt/.2));
      const [x,,z]=this.rodSide, c=Math.cos(tilt);
      this.centreRod([c*x,Math.sin(tilt),c*z]);
    }
    followRest(now,dt) {
      const rest=this.restPose();
      if (!rest) { this.restSince=null; return; }
      this.restSince ??= now;
      if (this.rodProvisional) { this.rodProvisional=false; this.centreRod(rest); return; }
      if (!dt) return;
      const rise=Math.asin(clamp(dot3(rest,this.rodTangent),-1,1)), off=Math.acos(clamp(dot3(rest,this.neutral),-1,1));
      const low=rise<-3*RAD && this.neutral[1]>-.49;
      // Holding the rod back before a throw is aiming, not a new way to hold it.
      const paused=now-this.restSince>(rise>20*RAD?3000:800);
      // Another side of the pad faces up: it was turned in the hand, or lifted off a table.
      const face=Math.hypot(rest[0],rest[2]);
      const turned=face>.5 && Math.abs(rest[0]*this.rodSide[0]+rest[2]*this.rodSide[2])<face*.5;
      if (turned) { this.centreRod(rest); return; }
      // Back up from a hanging arm: the casting height is already known.
      const height=Math.min(this.castHeight ?? -Infinity,Math.asin(clamp(rest[1],-1,1)));
      if (height>this.zeroHeight+3*RAD) { this.tiltZero(height,dt); return; }
      if (!low && !(paused && (rise>3*RAD || off>12*RAD))) return;
      if (off>70*RAD) { this.centreRod(rest); return; }
      const k=1-Math.exp(-dt/(low?.16:1.1)), next=this.neutral.map((x,i)=>x+(rest[i]-x)*k), n=Math.hypot(...next);
      this.centreRod(next.map(x=>x/n));
    }
    // Grips saved by an earlier version keep their own range. Only a recording whose
    // tip does not rise is useless, such as a pad turned over between its two poses.
    static validGrip(grip) {
      if (!grip?.rodCalibrated) return false;
      const {neutral,rodTangent,rodSpan}=grip;
      const unit=v=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite) && Math.abs(Math.hypot(...v)-1)<.1;
      return unit(neutral) && unit(rodTangent) && Math.abs(dot3(neutral,rodTangent))<.15 &&
        Number.isFinite(rodSpan) && rodSpan>=.3 && rodSpan<=Math.PI*.54 && rodTangent[1]>.3;
    }
    restoreRod(grip) {
      if (!MotionInput.validGrip(grip)) return false;
      const {neutral,rodTangent,rodSpan}=grip;
      Object.assign(this,{neutral,rodTangent,rodSpan,rodCalibrated:true,rodProvisional:false,rodSide:rodGrip(neutral).rodSide});
      this.markCastHeight();
      return true;
    }
    beginReelCalibration(gesture='gyro') {
      this.reelGesture=gesture;this.angles=[0,0,0];this.rate=0;
      this.pendingFit=this.quietStart=null;this.first.stop();this.overlap=this.windingFor=0;
      this.orbit.begin();this.orbit.kind=gesture==='cone'?'cone':'orbit';
      this.orbitFallback.begin();this.crank.begin();
      this.spinHistory=[];this.spinAxis=null;this.reelSource=null;this.reelClock=null;
      this.reelCalibrated=false;
    }
    finishReelCalibration() {
      if(this.reelGesture==='cone' && this.reelSource){
        this.orbit.capturing=this.orbitFallback.capturing=this.crank.capturing=false;
        return;
      }
      if(['orbit','cone'].includes(this.reelGesture)){try{this.orbit.finish();}catch(error){if(this.reelGesture!=='cone')throw error;this.orbitFallback.finish();}this.orbit.capturing=false;this.orbitFallback.capturing=false;this.reelCalibrated=true;return;}
      const axis = this.angles.reduce((best, x, i, a) => Math.abs(x) > Math.abs(a[best]) ? i : best, 0);
      if (Math.abs(this.angles[axis]) < 180) throw new Error('转动不足，请按收线方向完整旋转一圈');
      this.axis = axis; this.sign = Math.sign(this.angles[axis]); this.reelCalibrated = true;
    }
    interrupted(now) { return now - this.lastGood >= 1500; }
    fresh(now) {
      if(this.reelGesture==='cone')return now-this.lastGood<(this.ready?480:115);
      return this.ready && now-this.received<520;
    }
  }
  const api = { CastSwing, FishingGame, FISH, DRAG_GEARS, ARCHETYPE_INFO, LURES, MotionInput, decodeFrame, clamp, SERVICE, CHARACTERISTIC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tide = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
