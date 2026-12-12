/* Licensed field recordings, distance-filtered water and tackle layers.
 * See assets/audio/fishing/sources.json for each recording's license. */
(()=>{'use strict';
class FishingAudio{
 constructor(){this.enabled=true;this.volume=.42;this.events=[];this.lastPhase='ready';this.lastLift=0;this.jump=0;this.lastTick=0;this.context=null;}
 async start(){if(!this.enabled)return;try{if(!this.context)this.init();if(this.context.state!=='running')await this.context.resume();await this.ready;if(this.context.state!=='running')throw Error('声音尚未启动，请点击试听');this.lastError=null;return true;}catch(error){this.lastError=error.message;return false;}}
 init(){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Audio unavailable');const c=this.context=new C();
  this.master=c.createGain();this.master.gain.value=this.volume;
  const compressor=c.createDynamicsCompressor();compressor.threshold.value=-18;compressor.knee.value=16;compressor.ratio.value=4;compressor.attack.value=.006;compressor.release.value=.18;
  // Unity below ordinary playback peaks; smoothly contain loud tackle
  // transients so the louder drag cannot overload the digital output.
  const headroom=c.createGain();headroom.gain.value=.5;
  const ceiling=c.createWaveShaper(),curve=new Float32Array(65537);
  for(let i=0;i<curve.length;i++){const x=(i/(curve.length-1)*2-1)*2,a=Math.abs(x);curve[i]=a<=.65?x:Math.sign(x)*(.65+.13*Math.tanh((a-.65)/.13));}
  ceiling.curve=curve;ceiling.oversample='4x';
  this.master.connect(compressor);compressor.connect(headroom);headroom.connect(ceiling);ceiling.connect(c.destination);
  const seconds=12,thisNoise=c.createBuffer(2,c.sampleRate*seconds,c.sampleRate);
  for(let ch=0;ch<2;ch++){const b=thisNoise.getChannelData(ch);let brown=0;for(let i=0;i<b.length;i++){brown=(brown+(Math.random()*2-1)*.02)/1.02;b[i]=brown*3.5;}}
  this.noise=thisNoise;
  this.white=c.createBuffer(2,c.sampleRate*2,c.sampleRate);for(let ch=0;ch<2;ch++){const b=this.white.getChannelData(ch);for(let i=0;i<b.length;i++)b[i]=(Math.random()*2-1)*.5;}
  const ocean=c.createBufferSource();ocean.buffer=thisNoise;ocean.loop=true;const low=c.createBiquadFilter();low.type='lowpass';low.frequency.value=850;
  this.oceanGain=c.createGain();this.oceanGain.gain.value=.008;ocean.connect(low);low.connect(this.oceanGain);this.oceanGain.connect(this.master);ocean.start();
  this.dragGain=c.createGain();this.dragGain.gain.value=0;
  const dragCompressor=c.createDynamicsCompressor();dragCompressor.threshold.value=-8;dragCompressor.knee.value=6;dragCompressor.ratio.value=6;dragCompressor.attack.value=.001;dragCompressor.release.value=.05;
  const makeup=c.createGain();makeup.gain.value=2.25;
  const pan=c.createStereoPanner();pan.pan.value=.32;this.dragGain.connect(dragCompressor);dragCompressor.connect(makeup);makeup.connect(pan);pan.connect(this.master);
  this.ambient=c.createGain();this.ambient.gain.value=.065;this.ambient.connect(this.master);
  this.waterBed=c.createGain();this.waterBed.gain.value=.62;const waterHighpass=c.createBiquadFilter();waterHighpass.type='highpass';waterHighpass.frequency.value=110;this.waterBed.connect(waterHighpass);waterHighpass.connect(this.master);
  this.buffers={};this.loadErrors=[];this.recordingLoops=[];
  this.dragOmitted=/(^|\.)folotoy\.(cn|com)$/.test(location.hostname);
  this.ready=Promise.all(['ocean','shore_water','splash','big_splash','reel',...(this.dragOmitted?[]:['drag'])].map(async name=>{try{
   const url=window.LAKESIDE_ASSETS?.audio?.[name]||'assets/audio/'+name+'.mp3';
   const response=await fetch(url);if(!response.ok)throw Error(name+' HTTP '+response.status);
   this.buffers[name]=await c.decodeAudioData(await response.arrayBuffer());
  }catch(error){this.loadErrors.push(error.message);}})).then(()=>{
   if(this.buffers.ocean)this.scheduleOcean(c.currentTime+.03);
   if(this.buffers.shore_water)this.scheduleOcean(c.currentTime+.03,'shore_water');
   if(this.buffers.reel){this.reelSource=c.createBufferSource();this.reelSource.buffer=this.buffers.reel;this.reelSource.loop=true;
    this.reelGain=c.createGain();this.reelGain.gain.value=0;const p=c.createStereoPanner();p.pan.value=-.25;
    this.reelSource.connect(this.reelGain);this.reelGain.connect(p);p.connect(this.master);this.reelSource.start();}
   if(this.buffers.drag){
    // The recording's middle section is line being pulled against the drag;
    // the final section is winding. Retain the original file and trim at runtime.
    const b=this.buffers.drag,start=20.55,seconds=1.90,fade=Math.round(b.sampleRate*.065),n=Math.round(seconds*b.sampleRate),length=n-fade;
    const loop=c.createBuffer(b.numberOfChannels,length,b.sampleRate);
    for(let ch=0;ch<b.numberOfChannels;ch++){const input=b.getChannelData(ch),out=loop.getChannelData(ch),offset=Math.round(start*b.sampleRate);let peak=0,sum=0;
     for(let i=0;i<length;i++){let x=input[offset+i+fade];if(i>=length-fade){const j=i-(length-fade),u=j/fade;x=x*(1-u)+input[offset+j]*u;}out[i]=x;peak=Math.max(peak,Math.abs(x));sum+=x*x;}
     const gain=Math.min(.8/Math.max(.001,peak),.12/Math.max(.001,Math.sqrt(sum/length)));for(let i=0;i<length;i++)out[i]*=gain;
    }
    this.dragSource=c.createBufferSource();this.dragSource.buffer=loop;this.dragSource.loop=true;
    const filter=c.createBiquadFilter();filter.type='highpass';filter.frequency.value=350;
    const presence=c.createBiquadFilter();presence.type='peaking';presence.frequency.value=3700;presence.Q.value=.8;presence.gain.value=3;
    const crisp=c.createBiquadFilter();crisp.type='highshelf';crisp.frequency.value=2200;crisp.gain.value=4;
    this.dragSource.connect(filter);filter.connect(presence);presence.connect(crisp);crisp.connect(this.dragGain);this.dragSource.start();
   }
   this.event('recordings-ready');return Object.keys(this.buffers);
  });
 }
 scheduleOcean(time,name='ocean'){const c=this.context,b=this.buffers[name];if(!b)return;
  time=Math.max(time,c.currentTime+.01);
  const source=c.createBufferSource(),gain=c.createGain();source.buffer=b;
  const duration=b.duration,fade=3;gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(.7,time+fade);gain.gain.setValueAtTime(.7,time+duration-fade);gain.gain.linearRampToValueAtTime(0,time+duration);
  source.connect(gain);gain.connect(name==='shore_water'?this.waterBed:this.ambient);source.start(time);this.recordingLoops.push(source);source.onended=()=>{source.disconnect();gain.disconnect();this.recordingLoops=this.recordingLoops.filter(s=>s!==source);};
  if(name==='shore_water')this.nextWater=time+duration-fade;else this.nextOcean=time+duration-fade;
 }
 water(name,g,strength=1,big=false){if(!this.context||!this.enabled)return;const b=this.buffers[big?'big_splash':'splash'];if(!b){this.burst(name,.4,500,.2);return;}
  const c=this.context,t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();
  const distance=Math.max(1,g.distance||1),size=Math.min(1.8,.65+Math.sqrt(g.fish?.kg||1)*.12);
  source.buffer=b;source.playbackRate.value=(.9+Math.random()*.2)/Math.sqrt(size);filter.type='lowpass';filter.frequency.value=1800+6200/(1+distance*.045);
  gain.gain.value=Math.min(.65,strength*size/(1+distance*.035));pan.pan.value=Math.max(-.75,Math.min(.75,(g.floatSide||0)*.13+Math.sin(g.phaseTime*.7)*.2));
  source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.master);source.start(t,0,Math.min(b.duration,big?2.8:b.duration));
  source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};this.event(name);
 }
 setEnabled(value){this.enabled=value;if(this.context)this.master.gain.setTargetAtTime(value?this.volume:0,this.context.currentTime,.08);if(value)this.start();}
 previewWater(){const b=this.buffers?.shore_water;if(!b)return false;const s=this.context.createBufferSource(),gain=this.context.createGain(),t=this.context.currentTime;s.buffer=b;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.65,t+.2);gain.gain.setValueAtTime(.65,t+4.6);gain.gain.linearRampToValueAtTime(0,t+5);s.connect(gain);gain.connect(this.master);s.start(t,8,5);s.onended=()=>{s.disconnect();gain.disconnect();};this.event('water-preview');return true;}
 previewDrag(){if(!this.dragSource)return false;this.dragPreviewUntil=this.context.currentTime+4;this.event('drag-preview');return true;}
 stopDragPreview(){this.dragPreviewUntil=0;}
 setVolume(value){this.volume=Math.max(0,Math.min(.85,value));if(this.context&&this.enabled)this.master.gain.setTargetAtTime(this.volume,this.context.currentTime,.06);}
 event(name){this.events.push({name,time:this.context?.currentTime||0});if(this.events.length>100)this.events.shift();}
 burst(name,duration,frequency,gain=.25,pan=0,sweep=0){if(!this.context||!this.enabled)return;const c=this.context,t=c.currentTime;
  const source=c.createBufferSource();source.buffer=/line|whoosh|gill/.test(name)?this.white:this.noise;const filter=c.createBiquadFilter();filter.type='bandpass';filter.frequency.setValueAtTime(frequency,t);filter.Q.value=.7;
  if(sweep)filter.frequency.exponentialRampToValueAtTime(Math.max(80,frequency+sweep),t+duration);
  const amp=c.createGain();amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(Math.max(.001,gain),t+.015);amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
  const stereo=c.createStereoPanner();stereo.pan.value=pan;source.connect(filter);filter.connect(amp);amp.connect(stereo);stereo.connect(this.master);
  source.onended=()=>{source.disconnect();filter.disconnect();amp.disconnect();stereo.disconnect();};source.start(t,Math.random()*(source.buffer.duration-duration-.1),duration);this.event(name);
 }
 click(speed=1,drag=false){if(!this.context||!this.enabled)return;const c=this.context,t=c.currentTime;
  const osc=c.createOscillator(),amp=c.createGain();osc.type='triangle';osc.frequency.setValueAtTime(drag?2200:1250,t);osc.frequency.exponentialRampToValueAtTime(200,t+.018);
  amp.gain.setValueAtTime(drag?.022:.018,t);amp.gain.exponentialRampToValueAtTime(.0001,t+.024);osc.connect(amp);amp.connect(this.master);osc.start();osc.stop(t+.026);osc.onended=()=>{osc.disconnect();amp.disconnect();};}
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
 update(g,dt){if(!this.context||!this.enabled)return;const c=this.context,now=c.currentTime;
  const active=!g.paused&&!document.hidden;
  const ambienceLevel=document.hidden?.25:g.paused?.55:1;
  if(this.nextOcean&&this.nextOcean<now+4)this.scheduleOcean(this.nextOcean);
  if(this.nextWater&&this.nextWater<now+4)this.scheduleOcean(this.nextWater,'shore_water');
  const previewing=!document.hidden&&now<(this.dragPreviewUntil||0),audioLineOut=previewing?1.8:g.lineOutRate;
  const dragging=active&&g.dragActive||previewing,duck=dragging?.18:1;
  const place=this.location||'shore';this.ambient.gain.setTargetAtTime((place==='harbor'?.035:place==='offshore'?.10:.065)*ambienceLevel*duck,now,dragging?.045:.45);
  this.waterBed.gain.setTargetAtTime((place==='harbor'?.45:place==='offshore'?.50:.68)*ambienceLevel*duck,now,dragging?.045:.45);
  if(this.reelGain){this.reelGain.gain.setTargetAtTime(active&&g.reelRate>.03?Math.min(.36,.05+g.reelRate*.12):0,now,.045);this.reelSource.playbackRate.setTargetAtTime(Math.max(.35,Math.min(2.3,g.reelRate*.75)),now,.08);}
  this.dragGain.gain.setTargetAtTime(dragging?Math.min(4,2.40+audioLineOut*.8):0,now,.025);
  if(this.dragSource)this.dragSource.playbackRate.setTargetAtTime(Math.max(1,Math.min(1.85,1.08+audioLineOut*.28)),now,.10);
  this.oceanGain.gain.setTargetAtTime(active?.008+.002*Math.sin(g.clock*.4):.001,now,.6);
  if(!active)return;
  if(g.phase!==this.lastPhase){
   if(g.phase==='casting'){this.jump=0;this.wasJumping=false;}
   if(g.phase==='casting')this.burst('cast-line',.55,1500,.27,.2,-1100);
   if(['waiting','retrieving'].includes(g.phase))this.water(g.method==='lure'?'lure-entry':'float-entry',g,.32);
   if(g.phase==='bite')this.biteChime();
   if(g.phase==='fight')this.burst('hook-set',.22,2100,.3,.25,-1600);
   if(g.phase==='caught')this.water('landing-water',g,.45,true);
   if(g.phase==='lost')this.burst('slack-line',.35,1100,.14,.2,-850);
   this.lastPhase=g.phase;
  }
  if(g.lift-this.lastLift>dt*2&&now-(this.lastWhoosh||-1)>.32){this.lastWhoosh=now;this.burst('rod-whoosh',.18,650,.13,.35,1500);}this.lastLift=g.lift;
  if(g.jumpSerial!==this.jump){this.jump=g.jumpSerial;this.water('fish-launch',g,.65);}
  if(this.wasJumping&&g.jump===0)this.water('fish-splash',g,.85,true);this.wasJumping=g.jump>0;
  if(g.phase==='fight'&&g.distance<14&&g.surge>.4&&now-(this.lastThrash||0)>.48+Math.random()*.5){this.lastThrash=now;this.water('surface-thrash',g,.24);}
  if(g.popSerial!==this.pop){this.pop=g.popSerial;if(g.popSerial)this.water('lure-pop',g,.32);}
  if(g.jump>.1&&now-(this.lastShake||0)>.27){this.lastShake=now;this.water('gill-shake',g,.085);}
  const speed=g.dragActive?g.lineOutRate*5:g.reelRate;
  if(speed>.05&&now-this.lastTick>1/Math.min(65,8+speed*15)){this.lastTick=now;if(!g.dragActive&&!this.reelSource)this.click(speed,false);if(now-(this.lastReelEvent||0)>.5){this.event(g.dragActive?'drag-payout':'reel-wind');this.lastReelEvent=now;}}
 }
}
window.FishingAudio=FishingAudio;
})();
