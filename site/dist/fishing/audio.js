/* Licensed field recordings, physically-modeled spinning-reel drag and tackle audio.
 * See assets/licenses/audio-fishing-sources.json for recording licenses. */
(()=>{'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class FishingAudio{
 constructor(){
  this.enabled=true;this.volume=.42;this.events=[];
  this.lastPhase='ready';this.lastLift=0;this.jump=0;this.lastTick=0;
  this.context=null;this.dragOmitted=false;
  this.nextDragClick=0;this.dragClickIndex=0;this.dragPreviewStart=0;this.dragPreviewUntil=0;
  this.lastAlert='';this.lastPumpSerial=0;this.lastDragGear=null;
 }
 async start(){
  if(!this.enabled)return;
  try{
   if(!this.context)this.init();
   if(this.context.state!=='running')await this.context.resume();
   await this.ready;
   if(this.context.state!=='running')throw Error('声音尚未启动，请点击试听');
   this.lastError=null;return true;
  }catch(error){this.lastError=error.message;return false;}
 }
 buildDragClicks(c){
  // Physically-modeled spinning-reel drag clicker pawl + aluminum spool skirt modes.
  // Four slightly distinct tooth variants avoid mechanical comb phasing at high speed.
  const sr=c.sampleRate,len=Math.max(128,Math.round(sr*.026));
  const variants=[
   [1.00,1.00,.95],
   [1.028,.98,1.04],
   [.976,1.03,.92],
   [1.014,.99,1.00]
  ];
  return variants.map(([pitch,bright,amp],v)=>{
   const buf=c.createBuffer(1,len,sr),out=buf.getChannelData(0);
   let seed=(v+1)*2654435761>>>0;
   const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296*2-1;};
   const f0=960*pitch,f1=2280*pitch,f2=3920*pitch,f3=6250*pitch;
   for(let i=0;i<len;i++){
    const t=i/sr;
    const snap=Math.exp(-t/.00055)*(rnd()*.75+Math.sin(2*Math.PI*4900*pitch*t)*.45);
    const body=Math.sin(2*Math.PI*f0*t)*Math.exp(-t/.0048)*.26;
    const m1=Math.sin(2*Math.PI*f1*t+.4)*Math.exp(-t/.0058)*.52;
    const m2=Math.sin(2*Math.PI*f2*t+1.1)*Math.exp(-t/.0042)*.46*bright;
    const m3=Math.sin(2*Math.PI*f3*t+2.0)*Math.exp(-t/.0024)*.30*bright;
    const env=i<6?i/6:1;
    out[i]=clamp((snap*.78+body+m1+m2+m3)*env*.52*amp,-0.95,0.95);
   }
   return buf;
  });
 }
 init(){
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)throw Error('Audio unavailable');
  const c=this.context=new C();
  this.master=c.createGain();this.master.gain.value=this.volume;
  const compressor=c.createDynamicsCompressor();
  compressor.threshold.value=-18;compressor.knee.value=16;compressor.ratio.value=4;compressor.attack.value=.005;compressor.release.value=.16;
  const headroom=c.createGain();headroom.gain.value=.58;
  const ceiling=c.createWaveShaper(),curve=new Float32Array(65537);
  // Extra peak margin for the short, bright transients after 4x resampling.
  const knee=.48;
  for(let i=0;i<curve.length;i++){const x=(i/(curve.length-1)*2-1)*2,a=Math.abs(x);curve[i]=a<=knee?x:Math.sign(x)*(knee+.14*Math.tanh((a-knee)/.14));}
  ceiling.curve=curve;ceiling.oversample='4x';
  this.master.connect(compressor);compressor.connect(headroom);headroom.connect(ceiling);ceiling.connect(c.destination);

  // Noise beds
  const seconds=12,brownBuf=c.createBuffer(2,c.sampleRate*seconds,c.sampleRate);
  for(let ch=0;ch<2;ch++){const b=brownBuf.getChannelData(ch);let brown=0;for(let i=0;i<b.length;i++){brown=(brown+(Math.random()*2-1)*.02)/1.02;b[i]=brown*3.5;}}
  this.noise=brownBuf;
  this.white=c.createBuffer(2,c.sampleRate*2,c.sampleRate);
  for(let ch=0;ch<2;ch++){const b=this.white.getChannelData(ch);for(let i=0;i<b.length;i++)b[i]=(Math.random()*2-1)*.5;}

  // Subtle synth ocean bed
  const ocean=c.createBufferSource();ocean.buffer=brownBuf;ocean.loop=true;
  const low=c.createBiquadFilter();low.type='lowpass';low.frequency.value=850;
  this.oceanGain=c.createGain();this.oceanGain.gain.value=.008;
  ocean.connect(low);low.connect(this.oceanGain);this.oceanGain.connect(this.master);ocean.start();

  // Spinning-reel drag bus (metallic pawl clicks + spool/guide friction hiss)
  this.dragClicks=this.buildDragClicks(c);
  this.dragGain=c.createGain();this.dragGain.gain.value=1;
  const dragHp=c.createBiquadFilter();dragHp.type='highpass';dragHp.frequency.value=520;
  const dragPresence=c.createBiquadFilter();dragPresence.type='peaking';dragPresence.frequency.value=3600;dragPresence.Q.value=1.1;dragPresence.gain.value=4.5;
  const dragAir=c.createBiquadFilter();dragAir.type='highshelf';dragAir.frequency.value=5200;dragAir.gain.value=2.5;
  const dragComp=c.createDynamicsCompressor();
  dragComp.threshold.value=-12;dragComp.knee.value=8;dragComp.ratio.value=4;dragComp.attack.value=.001;dragComp.release.value=.04;
  const dragPan=c.createStereoPanner();dragPan.pan.value=.28;
  this.dragGain.connect(dragHp);dragHp.connect(dragPresence);dragPresence.connect(dragAir);dragAir.connect(dragComp);dragComp.connect(dragPan);dragPan.connect(this.master);

  // Continuous line-through-guides friction hiss under fast drag runs
  const hissSrc=c.createBufferSource();hissSrc.buffer=this.white;hissSrc.loop=true;
  this.dragHissFilter=c.createBiquadFilter();this.dragHissFilter.type='bandpass';this.dragHissFilter.frequency.value=3100;this.dragHissFilter.Q.value=1.7;
  this.dragHissGain=c.createGain();this.dragHissGain.gain.value=0;
  hissSrc.connect(this.dragHissFilter);this.dragHissFilter.connect(this.dragHissGain);this.dragHissGain.connect(this.dragGain);hissSrc.start();

  // High-tension line sing (braided line hum + taut wind whistle above 70% tension)
  this.singOsc1=c.createOscillator();this.singOsc1.type='triangle';this.singOsc1.frequency.value=420;
  this.singOsc2=c.createOscillator();this.singOsc2.type='sine';this.singOsc2.frequency.value=423;
  this.singFilter=c.createBiquadFilter();this.singFilter.type='bandpass';this.singFilter.frequency.value=640;this.singFilter.Q.value=2.4;
  this.singGain=c.createGain();this.singGain.gain.value=0;
  const singPan=c.createStereoPanner();singPan.pan.value=.14;
  this.singOsc1.connect(this.singFilter);this.singOsc2.connect(this.singFilter);
  this.singFilter.connect(this.singGain);this.singGain.connect(singPan);singPan.connect(this.master);
  this.singOsc1.start();this.singOsc2.start();

  const singWind=c.createBufferSource();singWind.buffer=this.white;singWind.loop=true;
  this.singWindFilter=c.createBiquadFilter();this.singWindFilter.type='bandpass';this.singWindFilter.frequency.value=1250;this.singWindFilter.Q.value=5.5;
  this.singWindGain=c.createGain();this.singWindGain.gain.value=0;
  singWind.connect(this.singWindFilter);this.singWindFilter.connect(this.singWindGain);this.singWindGain.connect(singPan);singWind.start();

  // Ambient ocean & shore beds
  this.ambient=c.createGain();this.ambient.gain.value=.065;this.ambient.connect(this.master);
  this.waterBed=c.createGain();this.waterBed.gain.value=.62;
  const waterHighpass=c.createBiquadFilter();waterHighpass.type='highpass';waterHighpass.frequency.value=110;
  this.waterBed.connect(waterHighpass);waterHighpass.connect(this.master);

  this.buffers={};this.loadErrors=[];this.recordingLoops=[];
  // 0.7.5 reel recording by HandroMyburg (CC BY-NC 4.0).
  // Preview and live payout share one loop. Synthesize only on load failure.
  const recordings=['ocean','shore_water','splash','big_splash','reel','drag'];
  this.ready=Promise.all(recordings.map(async name=>{try{
   const url=window.LAKESIDE_ASSETS?.audio?.[name]||'assets/audio/'+name+'.mp3';
   const response=await fetch(url);if(!response.ok)throw Error(name+' HTTP '+response.status);
   this.buffers[name]=await c.decodeAudioData(await response.arrayBuffer());
  }catch(error){this.loadErrors.push(error.message);}})).then(()=>{
   if(this.buffers.ocean)this.scheduleOcean(c.currentTime+.03);
   if(this.buffers.shore_water)this.scheduleOcean(c.currentTime+.03,'shore_water');
   if(this.buffers.reel){
    this.reelSource=c.createBufferSource();this.reelSource.buffer=this.buffers.reel;this.reelSource.loop=true;
    this.reelGain=c.createGain();this.reelGain.gain.value=0;
    const p=c.createStereoPanner();p.pan.value=-.25;
    this.reelSource.connect(this.reelGain);this.reelGain.connect(p);p.connect(this.master);this.reelSource.start();
   }
   if(this.buffers.drag){
    this.prepareRecordedDrag(this.buffers.drag);
    delete this.buffers.drag;
   }
   this.event('recordings-ready');return Object.keys(this.buffers);
  });
 }
 prepareRecordedDrag(recording){
  // Restore the 0.7.5 payout, not the winding at the end of the take.
  // Blend the tail into the first 65 ms, then wrap to the end of that fade.
  const c=this.context,sr=recording.sampleRate;
  const start=Math.round(20.55*sr),span=Math.round(1.90*sr),fade=Math.round(.065*sr);
  if(recording.length<start+span)return;
  const length=span-fade,loop=c.createBuffer(recording.numberOfChannels,length,sr);
  let audible=false;
  for(let ch=0;ch<recording.numberOfChannels;ch++){
   const input=recording.getChannelData(ch),out=loop.getChannelData(ch);
   let peak=0,sum=0;
   for(let i=0;i<length;i++){
    const j=i-(length-fade),x=input[start+fade+i];
    const sample=j<0?x:x*(1-j/fade)+input[start+j]*(j/fade);
    out[i]=sample;
    peak=Math.max(peak,Math.abs(sample));sum+=sample*sample;
   }
   if(peak>.001)audible=true;
   const gain=Math.min(.8/Math.max(.001,peak),.12/Math.max(.001,Math.sqrt(sum/length)));
   for(let i=0;i<length;i++)out[i]*=gain;
  }
  if(!audible)return;
  const source=c.createBufferSource();
  source.buffer=loop;source.loop=true;
  const high=c.createBiquadFilter();high.type='highpass';high.frequency.value=350;
  const presence=c.createBiquadFilter();presence.type='peaking';presence.frequency.value=3700;presence.Q.value=.8;presence.gain.value=3;
  const crisp=c.createBiquadFilter();crisp.type='highshelf';crisp.frequency.value=2200;crisp.gain.value=4;
  const level=c.createGain();level.gain.value=0;
  const comp=c.createDynamicsCompressor();
  comp.threshold.value=-8;comp.knee.value=6;comp.ratio.value=6;comp.attack.value=.001;comp.release.value=.05;
  const makeup=c.createGain();makeup.gain.value=2.25;
  const pan=c.createStereoPanner();pan.pan.value=.32;
  source.connect(high);high.connect(presence);presence.connect(crisp);crisp.connect(level);
  level.connect(comp);comp.connect(makeup);makeup.connect(pan);pan.connect(this.master);
  source.start();
  this.dragSource=source;this.recordedDragGain=level;
 }
 scheduleDragClick(time,speed,tension=.5){
  const c=this.context;if(!c||!this.dragClicks?.length)return;
  const src=c.createBufferSource(),gain=c.createGain();
  src.buffer=this.dragClicks[this.dragClickIndex++%this.dragClicks.length];
  const jitter=(Math.random()-.5)*.045;
  src.playbackRate.value=clamp(.94+speed*.055+tension*.09+jitter,.88,1.38);
  const level=clamp(.34+Math.min(1,speed/3.6)*.42+tension*.14,.28,.95);
  gain.gain.setValueAtTime(level*(.92+Math.random()*.16),time);
  src.connect(gain);gain.connect(this.dragGain);
  src.start(time);
  src.onended=()=>{src.disconnect();gain.disconnect();};
 }
 scheduleOcean(time,name='ocean'){
  const c=this.context,b=this.buffers[name];if(!b)return;
  time=Math.max(time,c.currentTime+.01);
  const source=c.createBufferSource(),gain=c.createGain();source.buffer=b;
  const duration=b.duration,fade=3;
  gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(.7,time+fade);
  gain.gain.setValueAtTime(.7,time+duration-fade);gain.gain.linearRampToValueAtTime(0,time+duration);
  source.connect(gain);gain.connect(name==='shore_water'?this.waterBed:this.ambient);
  source.start(time);this.recordingLoops.push(source);
  source.onended=()=>{source.disconnect();gain.disconnect();this.recordingLoops=this.recordingLoops.filter(s=>s!==source);};
  if(name==='shore_water')this.nextWater=time+duration-fade;else this.nextOcean=time+duration-fade;
 }
 water(name,g,strength=1,big=false){
  if(!this.context||!this.enabled)return;
  const b=this.buffers[big?'big_splash':'splash'];
  if(!b){this.burst(name,.4,500,.2);return;}
  const c=this.context,t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();
  const distance=Math.max(1,g.distance||1),size=Math.min(1.8,.65+Math.sqrt(g.fish?.kg||1)*.12);
  source.buffer=b;source.playbackRate.value=(.9+Math.random()*.2)/Math.sqrt(size);
  filter.type='lowpass';filter.frequency.value=1800+6200/(1+distance*.045);
  gain.gain.value=Math.min(.65,strength*size/(1+distance*.035));
  pan.pan.value=clamp((g.floatSide||0)*.13+(g.fishLane||0)*.32+Math.sin((g.phaseTime||0)*.7)*.14,-.75,.75);
  source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.master);
  source.start(t,0,Math.min(b.duration,big?2.8:b.duration));
  source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
  this.event(name);
 }
 setEnabled(value){this.enabled=value;if(this.context)this.master.gain.setTargetAtTime(value?this.volume:0,this.context.currentTime,.08);if(value)this.start();}
 previewWater(){
  const b=this.buffers?.shore_water;if(!b)return false;
  const s=this.context.createBufferSource(),gain=this.context.createGain(),t=this.context.currentTime;
  s.buffer=b;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.65,t+.2);gain.gain.setValueAtTime(.65,t+4.6);gain.gain.linearRampToValueAtTime(0,t+5);
  s.connect(gain);gain.connect(this.master);s.start(t,8,5);
  s.onended=()=>{s.disconnect();gain.disconnect();};this.event('water-preview');return true;
 }
 previewDrag(){
  if(!this.context||!this.dragClicks?.length)return false;
  const now=this.context.currentTime;
  this.dragPreviewStart=now;this.dragPreviewUntil=now+4;this.nextDragClick=now+.01;
  this.event('drag-preview');return true;
 }
 stopDragPreview(){this.dragPreviewUntil=0;}
 setVolume(value){this.volume=clamp(value,0,.85);if(this.context&&this.enabled)this.master.gain.setTargetAtTime(this.volume,this.context.currentTime,.06);}
 event(name){this.events.push({name,time:this.context?.currentTime||0});if(this.events.length>100)this.events.shift();}
 burst(name,duration,frequency,gain=.25,pan=0,sweep=0){
  if(!this.context||!this.enabled)return;
  const c=this.context,t=c.currentTime;
  const source=c.createBufferSource();source.buffer=/line|whoosh|gill|pump/.test(name)?this.white:this.noise;
  const filter=c.createBiquadFilter();filter.type='bandpass';filter.frequency.setValueAtTime(frequency,t);filter.Q.value=.7;
  if(sweep)filter.frequency.exponentialRampToValueAtTime(Math.max(80,frequency+sweep),t+duration);
  const amp=c.createGain();amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(Math.max(.001,gain),t+.015);amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
  const stereo=c.createStereoPanner();stereo.pan.value=pan;
  source.connect(filter);filter.connect(amp);amp.connect(stereo);stereo.connect(this.master);
  source.onended=()=>{source.disconnect();filter.disconnect();amp.disconnect();stereo.disconnect();};
  source.start(t,Math.random()*(source.buffer.duration-duration-.1),duration);this.event(name);
 }
 click(speed=1,drag=false){
  if(!this.context||!this.enabled)return;
  const c=this.context,t=c.currentTime;
  const osc=c.createOscillator(),amp=c.createGain();
  osc.type='triangle';osc.frequency.setValueAtTime(drag?2400:1250,t);osc.frequency.exponentialRampToValueAtTime(220,t+.018);
  amp.gain.setValueAtTime(drag?.045:.018,t);amp.gain.exponentialRampToValueAtTime(.0001,t+.024);
  osc.connect(amp);amp.connect(this.master);osc.start();osc.stop(t+.026);
  osc.onended=()=>{osc.disconnect();amp.disconnect();};
 }
 dragGearClick(level=2){
  if(!this.context||!this.enabled||!this.dragClicks?.length)return;
  const c=this.context,now=c.currentTime;
  for(const offset of [0,.032]){
   const src=c.createBufferSource(),gain=c.createGain();
   src.buffer=this.dragClicks[level%this.dragClicks.length];
   src.playbackRate.value=.86+level*.09;
   gain.gain.setValueAtTime(.55,now+offset);
   src.connect(gain);gain.connect(this.dragGain);
   src.start(now+offset);src.onended=()=>{src.disconnect();gain.disconnect();};
  }
  this.event('drag-gear');
 }
 reefAlert(){
  if(!this.context||!this.enabled)return;
  const c=this.context,t=c.currentTime;
  const osc=c.createOscillator(),amp=c.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(170,t);osc.frequency.exponentialRampToValueAtTime(58,t+.36);
  amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.22,t+.025);amp.gain.exponentialRampToValueAtTime(.0001,t+.38);
  osc.connect(amp);amp.connect(this.master);osc.start(t);osc.stop(t+.4);
  osc.onended=()=>{osc.disconnect();amp.disconnect();};
  this.event('reef-alert');
 }
 biteChime(){
  const c=this.context;
  for(const [delay,hz] of [[0,740],[.16,988]]){
   const osc=c.createOscillator(),amp=c.createGain(),t=c.currentTime+delay;
   osc.frequency.value=hz;
   amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.2,t+.012);
   amp.gain.exponentialRampToValueAtTime(.0001,t+.45);
   osc.connect(amp);amp.connect(this.master);osc.start(t);osc.stop(t+.46);
   osc.onended=()=>{osc.disconnect();amp.disconnect();};
  }
  this.event('bite-chime');
 }
 update(g,dt){
  if(!this.context||!this.enabled)return;
  const c=this.context,now=c.currentTime;
  const active=!g.paused&&!document.hidden;
  const ambienceLevel=document.hidden?.25:g.paused?.55:1;
  if(this.nextOcean&&this.nextOcean<now+4)this.scheduleOcean(this.nextOcean);
  if(this.nextWater&&this.nextWater<now+4)this.scheduleOcean(this.nextWater,'shore_water');

  // Preview plays a realistic 4s curve: gentle clicks -> screaming burst -> taper.
  const previewing=!document.hidden&&now<(this.dragPreviewUntil||0);
  let audioLineOut=g.lineOutRate||0,audioTension=g.tension||0;
  if(previewing){
   const u=clamp((now-this.dragPreviewStart)/4,0,1);
   audioLineOut=.65+3.85*Math.sin(Math.PI*Math.pow(u,.82))**1.35;
   audioTension=.48+.42*Math.sin(Math.PI*u);
  }
  const dragging=(active&&g.dragActive&&audioLineOut>.03)||previewing;
  // Duck the ocean modestly so waves remain alive underneath the crisp metallic drag.
  const duck=dragging?.58:1;
  const place=this.location||'shore';
  this.ambient.gain.setTargetAtTime((place==='harbor'?.035:place==='offshore'?.10:.065)*ambienceLevel*duck,now,dragging?.05:.4);
  this.waterBed.gain.setTargetAtTime((place==='harbor'?.45:place==='offshore'?.50:.68)*ambienceLevel*duck,now,dragging?.05:.4);
  if(this.reelGain){
   this.reelGain.gain.setTargetAtTime(active&&g.reelRate>.03?Math.min(.36,.05+g.reelRate*.12):0,now,.045);
   this.reelSource.playbackRate.setTargetAtTime(clamp(g.reelRate*.75,.35,2.3),now,.08);
  }

  // Never double the field recording with simulated teeth or friction.
  if(this.dragSource){
   this.recordedDragGain.gain.setTargetAtTime(dragging?Math.min(4,2.4+audioLineOut*.8):0,now,.025);
   this.dragSource.playbackRate.setTargetAtTime(clamp(1.08+audioLineOut*.28,1,1.85),now,.10);
  }
  if(dragging&&!this.dragSource){
   const cps=clamp(13+audioLineOut*16.5+Math.max(0,audioTension-.4)*14,13,108);
   const interval=1/cps;
   if(!this.nextDragClick||this.nextDragClick<now-.04)this.nextDragClick=now+.005;
   let guard=0;
   while(this.nextDragClick<now+.075&&guard++<14){
    this.scheduleDragClick(this.nextDragClick,audioLineOut,audioTension);
    this.nextDragClick+=interval*(.94+Math.random()*.12);
   }
   const hiss=clamp((audioLineOut-.35)/4.2,0,1);
   this.dragHissGain.gain.setTargetAtTime(.03+hiss*.20,now,.03);
   this.dragHissFilter.frequency.setTargetAtTime(2400+audioLineOut*520,now,.05);
  }else{
   this.nextDragClick=0;
   this.dragHissGain.gain.setTargetAtTime(0,now,.035);
  }
  if(dragging&&now-(this.lastReelEvent||0)>.45){this.event('drag-payout');this.lastReelEvent=now;}

  // High-tension line sing above 70% tension during active fight
  const taut=active&&!(dragging&&this.dragSource)&&g.phase==='fight'&&g.tension>.70?clamp((g.tension-.70)/.28,0,1):0;
  if(taut>0){
   const baseHz=360+taut*310+(g.surge||0)*45;
   const dangerPulse=g.tension>.87?1+.22*Math.sin(now*32):1;
   this.singOsc1.frequency.setTargetAtTime(baseHz,now,.04);
   this.singOsc2.frequency.setTargetAtTime(baseHz*1.008,now,.04);
   this.singFilter.frequency.setTargetAtTime(baseHz*1.45,now,.04);
   this.singGain.gain.setTargetAtTime((.012+taut*taut*.068)*dangerPulse,now,.04);
   this.singWindFilter.frequency.setTargetAtTime(1100+taut*1500,now,.05);
   this.singWindGain.gain.setTargetAtTime(.01+taut*.065,now,.04);
  }else{
   this.singGain.gain.setTargetAtTime(0,now,.06);
   this.singWindGain.gain.setTargetAtTime(0,now,.06);
  }

  this.oceanGain.gain.setTargetAtTime(active?.008+.002*Math.sin((g.clock||0)*.4):.001,now,.6);
  if(!active)return;

  if(g.phase!==this.lastPhase){
   if(g.phase==='casting'){this.jump=0;this.wasJumping=false;this.lastAlert='';}
   if(g.phase==='casting')this.burst('cast-line',.55,1500,.27,.2,-1100);
   if(['waiting','retrieving'].includes(g.phase))this.water(g.method==='lure'?'lure-entry':'float-entry',g,.32);
   if(g.phase==='bite' && g.biteAssist!==false)this.biteChime();
   if(g.phase==='fight')this.burst('hook-set',.22,2100,.3,.25,-1600);
   if(g.phase==='caught')this.water('landing-water',g,.45,true);
   if(g.phase==='lost')this.burst('slack-line',.35,1100,.14,.2,-850);
   this.lastPhase=g.phase;
  }
  if(g.dragGear!=null&&this.lastDragGear!==null&&g.dragGear!==this.lastDragGear){
   this.dragGearClick(g.dragGear);
  }
  if(g.dragGear!=null)this.lastDragGear=g.dragGear;

  if(g.fightCue&&g.fightCue!==this.lastAlert){
   if(g.fightCue==='reef')this.reefAlert();
   this.lastAlert=g.fightCue;
  }else if(!g.fightCue){this.lastAlert='';}

  if((g.pumpSerial||0)!==this.lastPumpSerial){
   this.lastPumpSerial=g.pumpSerial||0;
   if(this.lastPumpSerial)this.burst('pump-win',.18,1400,.16,.18,900);
  }

  if(g.lift-this.lastLift>dt*2&&now-(this.lastWhoosh||-1)>.32){this.lastWhoosh=now;this.burst('rod-whoosh',.18,650,.13,.35,1500);}
  this.lastLift=g.lift;
  if(g.jumpSerial!==this.jump){this.jump=g.jumpSerial;this.water('fish-launch',g,.65);}
  if(this.wasJumping&&g.jump===0)this.water('fish-splash',g,.85,true);
  this.wasJumping=g.jump>0;
  if(g.phase==='fight'&&g.distance<14&&g.surge>.4&&now-(this.lastThrash||0)>.48+Math.random()*.5){this.lastThrash=now;this.water('surface-thrash',g,.24);}
  if(g.popSerial!==this.pop){this.pop=g.popSerial;if(g.popSerial)this.water('lure-pop',g,.32);}
  if(g.jump>.1&&now-(this.lastShake||0)>.27){this.lastShake=now;this.water('gill-shake',g,.085);}
  const speed=g.reelRate||0;
  if(!dragging&&speed>.05&&now-this.lastTick>1/Math.min(65,8+speed*15)){
   this.lastTick=now;
   if(!this.reelSource)this.click(speed,false);
   if(now-(this.lastReelEvent||0)>.5){this.event('reel-wind');this.lastReelEvent=now;}
  }
 }
}
window.FishingAudio=FishingAudio;
})();
