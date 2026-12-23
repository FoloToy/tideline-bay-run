// Original 16-bar instrumental, written and synthesized for the bay circuit.
(() => {
  'use strict';
  const TAU = Math.PI * 2, RATE = 24000, BEAT = 60 / 116, STEP = BEAT / 4;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 0));
  const frames = seconds => Math.round(seconds * RATE);
  const silentDrive = () => ({speed:0, steer:0, throttle:0, boost:false, running:false});

  // Bass root, upper chord voicing, then melody triples (sixteenth, MIDI note, length).
  const song = [
    [41,[57,60,64,67],[[2,69,2],[5,72,2],[8,74,3],[12,72,2],[15,69,1]]],
    [38,[53,57,60,64],[[0,65,4],[6,69,2],[10,72,3],[14,67,2]]],
    [34,[53,57,60,62],[[0,65,2],[3,69,3],[7,70,2],[10,74,4]]],
    [36,[52,58,62,67],[[1,72,2],[4,67,3],[10,64,2],[14,67,2]]],
    [41,[55,57,60,64],[[2,69,2],[5,72,2],[8,74,3],[12,77,3]]],
    [45,[55,60,64,67],[[0,76,4],[6,72,2],[10,69,3],[14,67,2]]],
    [43,[53,58,62,65],[[0,70,4],[6,69,3],[10,65,2],[13,67,3]]],
    [36,[52,58,62,69],[[0,67,5],[8,64,2],[12,67,2],[15,72,1]]],
    [34,[53,57,60,65],[[0,74,4],[6,77,3],[10,79,3],[14,77,2]]],
    [36,[52,58,62,67],[[0,76,3],[4,72,3],[9,74,2],[12,76,3]]],
    [45,[55,60,64,67],[[0,79,4],[6,76,2],[9,72,3],[13,69,2]]],
    [38,[53,57,60,64],[[0,77,3],[4,74,3],[8,72,2],[13,69,3]]],
    [43,[53,58,62,69],[[0,70,3],[4,74,3],[8,77,3],[12,74,2]]],
    [36,[52,58,62,67],[[0,72,3],[6,67,2],[10,69,3],[14,70,2]]],
    [41,[53,57,60,67],[[0,69,3],[4,65,5],[12,72,3]]],
    [36,[52,58,62,69],[[0,67,5],[8,64,2],[11,67,2],[14,69,2]]]
  ];

  function random(seed) {
    let s = seed;
    return () => {
      s = (Math.imul(s,1664525) + 1013904223) >>> 0;
      return s / 2147483648 - 1;
    };
  }
  function sample(seconds, fn) {
    const data = new Float32Array(frames(seconds));
    for (let i = 0; i < data.length; i++) data[i] = fn(i / RATE) * Math.min(1, (data.length-1-i)/70);
    return data;
  }
  function instruments() {
    const noise = random(913);
    let prev = 0, soft = 0;
    function fizz() {
      const n = noise(), high = n - prev;
      prev = n;
      soft += .55*(high-soft);
      return soft;
    }
    const phase = (t, f) => TAU*t*f, sin = Math.sin, exp = Math.exp;
    const hit = (t, a) => Math.min(1, t / a);
    return {
      // E-piano tines, palm-muted rhythm guitar, and a bright hollow mallet.
      keys:sample(1.18,t => {
        const p = phase(t,261.6256);
        return hit(t,.007)*(.70*sin(p+.75*exp(-t*7)*sin(2*p))*exp(-t*2.3)+.15*sin(2.005*p)*exp(-t*3.2));
      }),
      guitar:sample(.35,t => {
        const p = phase(t,261.6256);
        return hit(t,.003)*(.48*sin(p)+.23*sin(2*p)+.17*sin(3*p)+.08*sin(5*p))*exp(-t*15);
      }),
      lead:sample(1.28,t => {
        const p = phase(t,523.2511);
        return hit(t,.006)*(.68*sin(p+.60*exp(-t*12)*sin(2*p))*exp(-t*2.3)+.22*sin(2.007*p)*exp(-t*4.8)+.18*sin(3.97*p)*exp(-t*16));
      }),
      bass:sample(1.18,t => {
        const p = phase(t,130.8128);
        return hit(t,.005)*(.76*sin(p)*exp(-t*2.0)+(.27*sin(2*p)+.135*sin(3*p)+.055*sin(5*p))*exp(-t*5.3));
      }),
      kick:sample(.44,t => hit(t,.0015)*(.96*sin(TAU*(49*t+2.25*(1-exp(-t*42))))*exp(-t*11)+.12*fizz()*exp(-t*240))),
      snare:sample(.27,t => {
        const clap = exp(-t*23) + (t>.013 ? .35*exp(-(t-.013)*43) : 0) + (t>.024 ? .22*exp(-(t-.024)*36) : 0);
        return hit(t,.002)*(.83*fizz()*clap+.30*sin(phase(t,184)+1-exp(-t*44))*exp(-t*21));
      }),
      hat:sample(.13,t => hit(t,.0018)*fizz()*(.74+.24*sin(phase(t,3510)))*exp(-t*40)),
      open:sample(.32,t => hit(t,.004)*fizz()*(.7+.25*sin(phase(t,2760)))*exp(-t*13)),
      tom:sample(.27,t => hit(t,.003)*(.75*sin(TAU*(121*t+1.15*(1-exp(-t*26))))+.13*fizz()*exp(-t*60))*exp(-t*13))
    };
  }

  // Render one seamless stereo loop once. Gameplay needs a single looping source and no timing thread.
  function soundtrack(context) {
    const kit = instruments(), total = frames(song.length*16*STEP);
    const buffer = context.createBuffer(2,total,RATE);
    const l = buffer.getChannelData(0), r = buffer.getChannelData(1);
    function hit(name, at, volume, pan = 0, rate = 1, duration = Infinity) {
      const data = kit[name], start = frames(at);
      const length = Math.min(Math.floor((data.length-1)/rate),frames(duration));
      const release = Math.min(frames(.022),length*.32);
      const left = volume*Math.sqrt((1-pan)*.5), right = volume*Math.sqrt((1+pan)*.5);
      let pos = 0, idx = start % total;
      for (let i = 0; i < length; i++, pos += rate) {
        const n = Math.floor(pos), s = (data[n]+(data[n+1]-data[n])*(pos-n))*Math.min(1,(length-i)/release);
        l[idx] += left*s; r[idx] += right*s;
        if (++idx === total) idx = 0;
      }
    }
    const ratio = (note, reference) => 2 ** ((note-reference)/12);
    const swing = tick => tick % 2 ? .012 : 0;
    song.forEach(([root, chord, melody],bar) => {
      const bridge = bar >= 8 && bar < 14, fill = bar%4===3;
      const at = tick => (bar*16+tick)*STEP+swing(tick);
      for (const tick of bridge ? [0,4,8,12] : [0,6,8,14]) {
        if (!(bar===15 && tick>=12)) hit('kick',at(tick),tick===0 ? .47 : .39);
      }
      for (const tick of [4,12]) hit('snare',at(tick)+.006,.26,.075);
      if (bar%2===1) hit('snare',at(10)+.011,.074,-.08,1.14);
      for (let tick=0; tick<16; tick+=2) {
        const off = tick%4===2, open = (bar%2===1 && tick===14) || (bridge && tick===6);
        hit(open?'open':'hat',at(tick),off ? .125 : .063,off ? .37 : -.24,1+(tick%6)*.018);
        if (bridge && off) hit('hat',at(tick+1),.041,-.40,1.14);
      }
      if (fill) {
        for (const [tick, rate, vol] of [[13,1.30,.11],[14,1.06,.14],[15,.84,.18]]) hit('tom',at(tick),vol,(tick-14)*.27,rate);
      }
      const next = song[(bar+1)%song.length][0];
      const bass = [[0,root,3.6],[5,root+12,1.15],[7,root+7,1.2],[8,root,3.5],[12,root+7,1.4],[14,next+(next>root?-1:1),1.6]];
      for (const [tick,note,len] of bass) hit('bass',at(tick),tick%8===0?.31:.235,-.025,ratio(note,48),len*STEP);
      for (const tick of bar%2===0 ? [0,6,11] : [2,8,14]) {
        chord.forEach((n,i) => hit('keys',at(tick)+i*.009,.112,[-.32,.2,-.18,.37][i],ratio(n,60),(tick===0?5.0:2.7)*STEP));
      }
      for (const tick of (bridge ? [2,6,10,14] : [2,10])) {
        chord.slice(1).forEach((n,i) => hit('guitar',at(tick)+.012+i*.007,.078,-.43,ratio(n,60),.14));
      }
      for (const [tick,note,len] of melody) {
        const time = at(tick), pitch = ratio(note,72);
        hit('lead',time,.266,-.035,pitch,(len+.2)*STEP);
        hit('lead',time+BEAT*.75,.048,.53,pitch,(len+.12)*STEP);
      }
    });
    return buffer;
  }

  // Five engines: pitch against the shared rev range, harmonic recipe, how open the pipe is, and what whines over it.
  const plain = [0,.91,.45,.55,.23,.18,.16,.12,.10,.065,.062,.043,.03];
  const voices = {
    'tide-gt':{pitch:1.92,open:1.75,q:.9,level:.86,partial:[0,.62,.30,.78,.24,.20,.46,.12,.10,.22,.07,.05,.10],whine:5.02,whineType:'sine',whineLevel:.24},
    'aurora-v8':{pitch:1.16,open:1.05,q:.6,level:1.06,partial:[0,.72,.94,.40,.62,.22,.30,.10,.20,.06,.08,.04,.05],whine:1.505,whineType:'triangle',whineLevel:.24},
    'coral-spyder':{pitch:1.62,open:1.95,q:1.1,level:.88,partial:[0,.46,.70,.50,.62,.34,.44,.26,.22,.20,.14,.12,.08],whine:2.99,whineType:'triangle',whineLevel:.13},
    'thunder-rs':{pitch:1.38,open:1.35,q:.7,level:.98,partial:[0,.80,.36,.66,.18,.52,.16,.26,.09,.13,.06,.05,.04],whine:2.52,whineType:'sawtooth',whineLevel:.07},
    'azure-ev':{pitch:2.7,open:2.5,q:.5,level:.50,partial:[0,.90,.10,.06,.16,.02,.05,.01,.04],whine:4.03,whineType:'sine',whineLevel:.60}
  };

  // At 75 the engine is 6 dB above its original mix. The last quarter adds another 3 dB.
  const engineGain = level => 2 * (level/75)**1.2;

  function gain(ctx, value, output) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(output);
    return node;
  }
  function filter(ctx, type, hz, q, output) {
    const node = ctx.createBiquadFilter();
    node.type = type; node.frequency.value = hz; node.Q.value = q; node.connect(output);
    return node;
  }
  function target(param, value, time, tau=.06) {
    param.setTargetAtTime(value,time,tau);
  }
  function silence(param, time) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
    else param.cancelScheduledValues(time);
    param.setTargetAtTime(0,time,.005);
  }
  function noiseBuffer(ctx) {
    const buffer = ctx.createBuffer(1,RATE*2,RATE), data = buffer.getChannelData(0), white = random(541);
    for (let i=0;i<data.length;i++) data[i] = white()*(.76+.14*Math.sin(TAU*i/data.length*19)+.09*Math.sin(TAU*i/data.length*83));
    return buffer;
  }

  class BayRaceAudio {
    constructor() {
      this.ctx = null; this.music = true; this.effects = true; this.engineLevel = 75;
      this.wanted = false; this.session = null; this.alerts = new Set();
      this.drive = silentDrive(); this.offset = 0; this.voice = null; this.fading = null;
    }
    async unlock() {
      try {
        if (!this.ctx || this.ctx.state==='closed') {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) return false;
          this.ctx = new Context();
          const out = this.ctx.createDynamicsCompressor();
          out.threshold.value = -8; out.knee.value = 5; out.ratio.value = 3;
          out.attack.value = .006; out.release.value = .15; out.connect(this.ctx.destination);
          this.out = out;
          this.alertMix = gain(this.ctx,this.effects?1:0,out);
          this.track = null; this.air = null;
        }
        if (this.ctx.state!=='running') await this.ctx.resume();
        if (this.wanted) this._startSession();
        return this.ctx.state==='running';
      } catch (_) { return false; }
    }
    start() {
      if (this.session?.settled) this.stop();
      this.wanted = true;
      if (this.ctx && this.ctx.state==='running') this._startSession();
    }
    _startSession() {
      if (this.session) return;
      const c = this.ctx;
      this.fading?.();
      if (!this.track) this.track = soundtrack(c);
      if (!this.air) this.air = noiseBuffer(c);
      const now = c.currentTime, master = gain(c,0,this.out);
      const s = {master, nodes:[master], sources:[], last:-1, began:now, gear:0};
      this.session = s;
      const add = n => {s.nodes.push(n); return n;};
      const source = n => {s.sources.push(n); return add(n);};
      s.music = add(gain(c,this.music?1:0,master));
      s.fx = add(gain(c,this.effects?1:0,master));
      const music = source(c.createBufferSource());
      music.buffer = this.track; music.loop = true; music.connect(s.music); music.start(now,this.offset);
      s.engineVolume = add(gain(c,engineGain(this.engineLevel),s.fx));
      s.engine = add(gain(c,0,s.engineVolume));
      const voice = s.voice = voices[this.voice] || {pitch:1,open:1,q:.57,level:1,partial:plain,whine:2.017,whineType:'triangle',whineLevel:.16};
      s.exhaust = add(filter(c,'lowpass',480,voice.q,s.engine));
      const harmonic = new Float32Array(voice.partial);
      const wave = c.createPeriodicWave(new Float32Array(harmonic.length),harmonic);
      s.motor = source(c.createOscillator()); s.motor.setPeriodicWave(wave);
      s.motor.frequency.value = 43; s.motor.connect(s.exhaust); s.motor.start(now);
      const secondary = add(gain(c,voice.whineLevel,voices[this.voice]?s.engine:s.exhaust));
      s.transmission = source(c.createOscillator()); s.transmission.type=voice.whineType;
      s.transmission.frequency.value=87; s.transmission.connect(secondary); s.transmission.start(now);
      const air = source(c.createBufferSource()); air.buffer=this.air; air.loop=true;
      s.road = add(gain(c,0,s.fx)); air.connect(add(filter(c,'bandpass',620,.50,s.road)));
      const pan = c.createStereoPanner ? add(c.createStereoPanner()) : add(c.createGain());
      pan.connect(s.fx); s.pan=pan.pan;
      s.tires = add(gain(c,0,pan));
      s.rubber = add(filter(c,'bandpass',1420,2.0,s.tires)); air.connect(s.rubber);
      s.turbine = add(gain(c,0,s.fx)); air.connect(add(filter(c,'bandpass',1920,1.0,s.turbine)));
      // Rain on the bodywork, water off the tyres, ribs of the kerb, and another car's bow wave.
      s.rain = add(gain(c,0,s.fx)); air.connect(add(filter(c,'highpass',4600,.4,s.rain)));
      s.wash = add(gain(c,0,s.fx)); air.connect(add(filter(c,'bandpass',3100,.45,s.wash)));
      const ribs = add(gain(c,0,s.fx)); s.ribs = ribs;
      s.rib = source(c.createOscillator()); s.rib.type='square'; s.rib.frequency.value=30; s.rib.connect(add(filter(c,'lowpass',150,1.4,ribs))); s.rib.start(now);
      const side = c.createStereoPanner ? add(c.createStereoPanner()) : add(c.createGain());
      side.connect(s.fx); s.side=side.pan;
      s.near = add(gain(c,0,side)); s.gust = add(filter(c,'bandpass',480,.8,s.near)); air.connect(s.gust);
      air.start(now);
      target(master.gain,.79,now,.018);
      this.update(this.drive);
    }
    setMix({music,effects,engineLevel}={}) {
      if (typeof music==='boolean') this.music=music;
      if (typeof effects==='boolean') this.effects=effects;
      if (Number.isFinite(engineLevel)) this.engineLevel=Math.round(clamp(engineLevel,0,100));
      if (!this.ctx) return;
      const t=this.ctx.currentTime, s=this.session;
      target(this.alertMix.gain,this.effects?1:0,t,.009);
      if (!s) return;
      target(s.music.gain,this.music?(s.settled?.74:1):0,t,.015);
      target(s.fx.gain,this.effects?1:0,t,.012);
      target(s.engineVolume.gain,engineGain(this.engineLevel),t,.025);
    }
    update({speed=0,steer=0,throttle=0,boost=false,running=false,wet=0,kerb=0,near=0,side=0}={}) {
      this.drive = {speed,steer,throttle,boost,running,wet,kerb,near,side};
      const s=this.session;
      if (!s || s.settled) return;
      const t=this.ctx.currentTime;
      if (t-s.last<.035 && s.running===!!running) return;
      s.last=t; s.running=!!running;
      speed=clamp(speed,0,85); steer=clamp(steer,-1,1); throttle=clamp(throttle,-1,1);
      const speedBands=[0,10,20,32,44,57,85];
      // Gear hysteresis avoids chatter at a steady speed on a corner.
      while (s.gear<speedBands.length-2 && speed>speedBands[s.gear+1]) s.gear++;
      while (s.gear>0 && speed<speedBands[s.gear]-2) s.gear--;
      const band=clamp((speed-speedBands[s.gear])/(speedBands[s.gear+1]-speedBands[s.gear]),0,1);
      const rpm=(s.gear===0?42:69)+band*(s.gear===0?57:41)+throttle*8+(boost?10:0);
      const pace=Math.min(speed/53,1), corner=Math.max(0,(Math.abs(steer)-.12)/.88);
      const v=s.voice;
      target(s.motor.frequency,rpm*v.pitch,t,.077); target(s.transmission.frequency,rpm*v.pitch*v.whine,t,.089);
      target(s.exhaust.frequency,(360+pace*580+Math.max(throttle,0)*310+(boost?200:0))*v.open,t,.09);
      target(s.engine.gain,running ? (.043+.071*pace+.038*Math.max(throttle,0)+(boost?.021:0))*v.level : 0,t,.041);
      target(s.road.gain,running ? pace*pace*.075 : 0,t,.11);
      target(s.tires.gain,running ? corner**1.5*pace*.31 : 0,t,.048);
      target(s.rubber.frequency,1100+pace*480+corner*520,t,.083);
      if (s.pan) target(s.pan,steer*.51,t,.067);
      target(s.turbine.gain,running&&boost ? .16 : 0,t,boost?.12:.08);
      wet=clamp(wet,0,1); kerb=clamp(kerb,0,1); near=clamp(near,0,1);
      target(s.rain.gain,wet*.016,t,.3);
      target(s.wash.gain,running ? wet*pace**1.4*.085 : 0,t,.12);
      target(s.rib.frequency,clamp(speed*1.15,8,70),t,.05); target(s.ribs.gain,running ? kerb*pace*.17 : 0,t,.04);
      target(s.near.gain,running ? near*(.05+.16*pace) : 0,t,.07); target(s.gust.frequency,360+near*520,t,.08);
      if (s.side) target(s.side,clamp(side,-1,1)*.8,t,.05);
    }
    // Contact: a body blow, carbon cracking and debris skittering away, sized by the hit and placed left or right.
    crash(power,side=0) {
      const c=this.ctx, s=this.session;
      if (!s || c.state!=='running' || !(power>.03)) return;
      const t=c.currentTime, force=clamp(power,.05,1);
      if (t-(s.struck||-1)<.09) return;
      s.struck=t;
      const pan=c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (pan.pan) pan.pan.value=clamp(side,-1,1)*.6; pan.connect(s.fx);
      const nodes=[pan];
      const env=(peak,attack,length,out) => {const g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(peak,t+attack); g.gain.exponentialRampToValueAtTime(.0001,t+length); g.connect(out); nodes.push(g); return g;};
      const thud=c.createOscillator(); thud.type='sine'; thud.frequency.setValueAtTime(118+40*force,t); thud.frequency.exponentialRampToValueAtTime(38,t+.16); thud.connect(env(.16+.34*force,.003,.13+.20*force,pan));
      thud.start(t); thud.stop(t+.4); nodes.push(thud);
      const grain=(type,hz,q,peak,length,from) => {
        const n=c.createBufferSource(), f=c.createBiquadFilter(); n.buffer=this.air; n.playbackRate.value=.7+.6*Math.random(); f.type=type; f.frequency.value=hz; f.Q.value=q;
        n.connect(f); f.connect(env(peak,.002,length,pan)); n.start(t,from%1.4); n.stop(t+length+.02); nodes.push(n,f);
      };
      const at=Math.random()*1.4;
      grain('bandpass',900+500*Math.random(),.8,.10+.34*force,.07+.10*force,at);
      grain('bandpass',2700+900*Math.random(),2.2,.04+.20*force,.05+.22*force,at+.3);
      if (force>.35) grain('highpass',5200,.7,.07*force,.55,at+.6);
      thud.onended=() => {for (const n of nodes) n.disconnect();};
    }
    // Past the flag the car is let go and the music carries on, a little further back, over the rain.
    settle() {
      const s=this.session;
      this.drive=silentDrive();
      if (!s || s.settled) return;
      s.settled=true;
      const t=this.ctx.currentTime;
      for (const level of [s.engine,s.road,s.tires,s.turbine,s.wash,s.ribs,s.near]) {level.gain.cancelScheduledValues(t); target(level.gain,0,t,.34);}
      target(s.motor.frequency,44*s.voice.pitch,t,.6); target(s.transmission.frequency,44*s.voice.pitch*s.voice.whine,t,.6);
      target(s.exhaust.frequency,320*s.voice.open,t,.5);
      target(s.rain.gain,.012,t,.5);
      target(s.music.gain,this.music?.74:0,t,.5);
    }
    // F major, rising: the last note is held for a win.
    flourish(win) {
      [698.46,880,1046.5,...(win?[1396.9]:[])].forEach((hz,i,all) => this.tone(hz,i===all.length-1?.62:.2,i*.095));
    }
    stop(tail=0) {
      this.wanted=false; this.drive=silentDrive();
      const c=this.ctx;
      if (!c) return;
      const t=c.currentTime;
      if (!tail) for (const a of this.alerts) {
        silence(a.env.gain,t); a.osc.stop(t+.035);
      }
      const s=this.session;
      if (!s) return;
      this.session=null;
      this.offset=(this.offset+Math.max(0,t-s.began))%this.track.duration;
      const disconnect=() => {for(const node of s.nodes) node.disconnect();};
      const cut=at => {silence(s.master.gain,at); for (const src of s.sources) src.stop(at+.038);};
      s.motor.onended=() => {disconnect(); if (this.fading===s.cut) this.fading=null;};
      if (c.state!=='running') {cut(t); disconnect(); return;}
      if (!tail) {cut(t); return;}
      target(s.master.gain,0,t,tail/4.5);
      for (const src of s.sources) src.stop(t+tail);
      this.fading=s.cut=() => {this.fading=null; cut(c.currentTime);};
    }
    tone(hz,duration=.08,delay=0) {
      const c=this.ctx;
      if (!c || c.state!=='running' || !this.effects || !Number.isFinite(hz) || hz<=0) return;
      const t=c.currentTime+clamp(delay,0,2), len=clamp(duration,.035,1.5);
      const env=gain(c,0,this.alertMix), osc=c.createOscillator();
      osc.type='sine'; osc.frequency.value=clamp(hz,60,3200); osc.connect(env);
      env.gain.setValueAtTime(0,t); env.gain.linearRampToValueAtTime(.13,t+.005);
      env.gain.exponentialRampToValueAtTime(.0001,t+len);
      const voice={env,osc}; this.alerts.add(voice);
      osc.onended=()=>{osc.disconnect();env.disconnect();this.alerts.delete(voice);};
      osc.start(t); osc.stop(t+len+.002);
    }
  }
  window.BayRaceAudio=BayRaceAudio;
})();
