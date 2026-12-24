const { test }=require("node:test");
const assert=require("node:assert/strict");
const {MotionInput}=require("../site/dist/fishing/model.js");

function rig(kind,hand) {
  const m=new MotionInput();
  m.beginReelCalibration("cone");
  let n=0,angle=0;
  function tick(rate,valid=true) {
    const t=40*n++,direction=hand*rate;
    angle+=Math.PI*2*direction*.04;
    const x=Math.cos(angle),z=Math.sin(angle);
    const gyro=kind==="tip"?[90*x*Math.abs(rate),0,78*z*Math.abs(rate)]:
      kind==="spin"?[0,direction*360,0]:[0,0,0];
    const accel=[0,1,0];
    const rawAccel=kind==="crank" && rate?[.11*x,1,.14*z]:accel;
    m.ingest({accel,rawAccel,gyro,buttons:0,time:t,seq:n,calibrated:valid,valid},t);
    return m.rate;
  }
  return {m,tick};
}
for(const kind of ["tip","crank","spin"])for(const hand of [-1,1]){
  test(kind+" "+(hand<0?"left":"right")+" tracks speed, tolerates a lost frame, stops and rejects reverse",()=>{
    const {tick,m}=rig(kind,hand);
    for(let i=0;i<12;i++)tick(0);
    for(let i=0;i<58;i++)tick(1.25);
    assert(m.reelCalibrated,"learn both directions independently");
    assert(Math.abs(m.rate-1.25)<.28,"initial speed "+m.rate);
    for(const target of [.60,1.4,2.5]){
      const rates=[];
      for(let i=0;i<45;i++){
        const speed=tick(target,i!==25);
        if(i>6)rates.push(speed);
      }
      const mean=rates.reduce((s,v)=>s+v,0)/rates.length;
      assert(Math.abs(mean-target)<target*.17,JSON.stringify({target,mean}));
      assert(Math.min(...rates)>.2*target,"no stops on an isolated bad frame");
    }
    for(let i=0;i<4;i++)tick(0);
    assert(m.rate<.08,"stop within 160 ms, got "+m.rate);
    for(let i=0;i<15;i++)tick(-1.2);
    assert(m.rate<.08,"opposite direction must not wind line");
    for(let i=0;i<7;i++)tick(1);
    assert(m.rate>.65 && m.rate<1.38,"resume speed "+m.rate);
    const initial=m.reelTurns;
    for(let i=0;i<25;i++)tick(1);
    assert(Math.abs(m.reelTurns-initial-1)<.08,"one real circle advances the handle one turn");
  });
}
test("idle, taps, and alternating swings do not learn a circle",()=>{
  const m=new MotionInput();m.beginReelCalibration("cone");
  for(let i=0;i<240;i++){
    const accel=[0,1,0],x=Math.sin(.28*i);
    m.ingest({time:i*40,seq:i,buttons:0,gyro:[140*x,0,0],accel,rawAccel:[x*.08,1,0],valid:true,calibrated:true},i*40);
  }
  assert.equal(m.reelCalibrated,false);
  assert.equal(m.rate,0);
});

test("a stopped crank off its fitted center does not reel in sensor noise",()=>{
  for(const hand of [-1,1]){
    const m=new MotionInput();
    m.beginReelCalibration("cone");
    let n=0,phase=0;
    const tick=rate=>{
      const time=n*40;
      phase+=hand*rate*2*Math.PI*.04;
      const x=rate ? .11*Math.cos(phase) : .027, z=rate ? .14*Math.sin(phase) : 0;
      const rawAccel=[x+.0025*Math.cos(1.45*n),1,z+.0025*Math.sin(1.45*n)];
      m.ingest({accel:[0,1,0],rawAccel,gyro:[0,0,0],buttons:0,time,seq:++n,calibrated:true,valid:true},time);
    };
    for(let i=0;i<65;i++)tick(1.25);
    assert.equal(m.reelSource,"crank");
    for(let i=0;i<4;i++)tick(0);
    const stopped=m.reelTurns;
    for(let i=0;i<50;i++)tick(0);
    assert.equal(m.rate,0);
    assert.equal(m.reelTurns,stopped,"stationary handle must not creep forward");
    for(let i=0;i<15;i++)tick(.55);
    assert(m.rate>.35,"slow winding resumes");
  }
});

test("a valid 06 reel frame survives loss of the gravity estimate after a BLE gap",()=>{
  const vm=require("node:vm"), fs=require("node:fs");
  let now=100;
  const context={
    performance:{now:()=>now},
    PassportPad:class { constructor(slot){this.slot=slot;this.phase="paired";} },
    MotionPadAccess:{angularRate:(_,v)=>[7,9,11].map(i=>v.getInt16(i,true))}
  };
  for (const name of ["magic/gesture","fishing/pad-rig"])
    vm.runInNewContext(fs.readFileSync(require.resolve("../site/dist/"+name+".js"),"utf8"),context);
  const frames=[[],[]];
  const pads=frames.map((a,i)=>new context.FishingPad.RigPad(i,()=>{},(_,f)=>a.push(f),()=>false));
  const send=(a,valid=true)=>{
    const view=new DataView(new ArrayBuffer(15));
    view.setUint8(0,6);view.setUint8(14,+valid);
    view.setInt16(1,a,true);view.setInt16(7,260,true);
    for(const p of pads)p.packet(view);
  };
  send(1000);
  now+=260;
  send(1850);
  assert.equal(frames[0].at(-1).valid,false,"rod still needs gravity");
  assert.equal(frames[1].at(-1).valid,true,"reel can use its real angular velocity");
  assert.equal(frames[1].at(-1).gyro[0],260);
  now+=40;send(0,false);
  assert.equal(frames[1].at(-1).valid,false,"an invalid device report must stay invalid");
});

test("06 must not choose the gravity fallback when picking up the reel",()=>{
  const m=new MotionInput();m.beginReelCalibration("cone");
  let n=0;
  for (;n<76;n++){
    const a=2*Math.PI*n/22;
    const accel=[Math.cos(a)*.25,Math.sqrt(1-.25**2),Math.sin(a)*.25];
    m.ingest({accel,rawAccel:[0,1,0],gyro:[0,0,0],time:40*n,seq:n,calibrated:true,valid:true},40*n);
  }
  assert.equal(m.reelSource,null);
  for (;n<135;n++){
    const a=2*Math.PI*n/20;
    m.ingest({accel:[0,1,0],rawAccel:[0,1,0],gyro:[220*Math.cos(a),0,130*Math.sin(a)],time:40*n,seq:n,calibrated:true,valid:true},40*n);
  }
  assert.equal(m.reelSource,"tip");
});

test("fast 06 winding bridges an isolated delayed packet but never replays a disconnect",()=>{
  const m=new MotionInput();
  m.beginReelCalibration("cone");
  let time=0, seq=0, phase=0;
  const step=(dt,speed=1)=>{
    time+=dt;phase+=speed*2*Math.PI*dt/1000;
    m.ingest({accel:[0,1,0],rawAccel:[0,1,0],gyro:[200*Math.cos(phase),0,150*Math.sin(phase)],time,seq:++seq,calibrated:true,valid:true},time);
  };
  for(let i=0;i<70;i++)step(40);
  assert.equal(m.reelSource,"tip");
  const base=m.reelTurns;
  step(235);step(40);
  assert(Math.abs(m.reelTurns-base-.275)<.05);
  const turns=m.reelTurns;
  step(700);
  assert.equal(m.reelTurns,turns);
  for(let i=0;i<20;i++){
    time+=40;
    m.ingest({accel:[0,1,0],rawAccel:[0,1,0],gyro:[12*Math.cos(i),0,10*Math.sin(i)],time,seq:++seq,calibrated:true,valid:true},time);
  }
  assert.equal(m.rate,0);
  assert.equal(m.reelTurns,turns);
});

test("the two-pad game follows a sustained circle on either side of the calibrated plane",()=>{
  const m=new MotionInput({eitherDirection:true});
  m.beginReelCalibration("cone");
  let n=0,a=0;
  function tick(dir){
    a+=dir*.04*2*Math.PI*1.8;
    const gyro=dir?[215*Math.cos(a),80*Math.sin(a),180*Math.sin(a)]:[0,0,0];
    const time=40*n;
    m.ingest({time,seq:++n,gyro,accel:[0,1,0],rawAccel:[0,1,0],calibrated:true,valid:true},time);
  }
  for(let i=0;i<60;i++)tick(1);
  assert.equal(m.reelSource,"tip");
  for(const dir of [-1,1]) {
    for(let i=0;i<8;i++)tick(0);
    const base=m.reelTurns;
    for(let i=0;i<70;i++)tick(dir);
    assert(Math.abs(m.reelTurns-base-5)<.25,"wound "+(m.reelTurns-base));
    assert(m.rate>1.35 && m.rate<2.15);
    const end=m.reelTurns;
    for(let i=0;i<8;i++)tick(0);
    assert.equal(m.rate,0);
    assert.equal(m.reelTurns,end);
  }
});

for(const kind of ['cone','crank','cone-gravity']) {
  test(kind+' two-way winding ignores a repeated small rocking arc and a disconnected jump',()=>{
    const {CircleReel}=require('../site/dist/fishing/orbit.js');
    const m=new CircleReel(), radius=kind==='cone'?1:.16;
    Object.assign(m,{kind,eitherDirection:true,calibrated:true,lastFitTime:0,
      sign:1,center:[0,1,0],axes:[[1,0,0],[0,0,1]],scale:[radius,radius]});
    let travel=0;
    function pose(turn,dt=.04) {
      const a=2*Math.PI*turn, x=radius*Math.cos(a), z=radius*Math.sin(a);
      m.ingest([x,1,z],[x*120,0,z*120],dt);
      travel+=m.delta;
    }
    for(let i=0;i<=20;i++)pose(i/20);
    assert(Math.abs(travel-1)<.05);
    const start=travel;
    for(let i=0;i<20;i++)pose(i%2?1:.965);
    assert(Math.abs(travel-start)<.03,'rocking added '+(travel-start)+' turns');
    assert(m.rate<.1);
    pose(.46,.6); pose(.4);
    assert.equal(travel,start);
    for(let i=1;i<=20;i++)pose(.4-i/20);
    assert(Math.abs(travel-start-1)<.05);
  });
}

// P2 as the game uses it: nobody teaches it a circle first.
function player(kind,hand,six=true){
  const m=new MotionInput({eitherDirection:true});
  m.beginReelCalibration('cone');
  let n=0,angle=0;
  return {m,tick(rate){
    const t=40*n++,turn=hand*rate,wrist=.32;
    angle+=2*Math.PI*turn*.04;
    const x=Math.cos(angle),z=Math.sin(angle);
    let up=[0,1,0],raw=up,gyro=[0,0,0];
    if(kind==='wrist'){
      up=raw=[Math.sin(wrist)*x,Math.cos(wrist),Math.sin(wrist)*z];
      gyro=[360*turn*wrist*z,0,-360*turn*wrist*x];
    }
    if(kind==='crank' && rate)raw=[.11*x,1,.14*z];
    if(kind==='spin')gyro=[0,360*turn,0];
    m.ingest({accel:up,rawAccel:six?raw:undefined,gyro,buttons:0,time:t,seq:n,calibrated:true,valid:true},t);
    return m.rate;
  }};
}
for(const [kind,six] of [['wrist',true],['wrist',false],['crank',true],['spin',true]])for(const hand of [-1,1])for(const speed of [.6,1.25,2.5]){
  test(`P2 winds from the first turn: ${kind} on ${six?'06':'05'}, ${hand<0?'left':'right'}, ${speed} turns/s`,()=>{
    const {m,tick}=player(kind,hand,six);
    for(let i=0;i<12;i++)tick(0);
    let started=null,learned=null;
    const rates=[], frames=Math.round(6/speed/.04);
    for(let i=1;i<=frames;i++){
      const rate=tick(speed), turn=i*.04*speed;
      if(started===null && rate>speed*.4)started=turn;
      if(learned===null && m.reelCalibrated)learned=turn;
      if(started!==null && turn>started+.3)rates.push(rate);
    }
    // A very slow roll about the pad's own axis looks like picking it up. It needs one turn.
    const slowRoll=kind==='spin' && speed<1;
    assert(started<=(slowRoll?1.2:.55),'line moves after '+started+' turns');
    assert(learned>started-.01 && learned<=2.2,'circle learned after '+learned+' turns');
    assert(Math.min(...rates)>speed*.45,'no stutter when the learned circle takes over: '+Math.min(...rates));
    assert(Math.max(...rates)<speed*1.8,'no jump either: '+Math.max(...rates));
    assert(m.reelTurns>(slowRoll?4.8:5.6) && m.reelTurns<6.1,'counted '+m.reelTurns);
    for(let i=0;i<6;i++)tick(0);
    assert(m.rate<.08,'stops with the hand');
  });
}

test('waving, tapping, picking up and holding P2 bring in no line',()=>{
  const moves={
    wave:t=>({gyro:[140*Math.sin(7*t),30*Math.sin(7*t),0],raw:[.08*Math.sin(7*t),1,0]}),
    tremor:t=>({gyro:[6*Math.sin(41*t),5*Math.cos(47*t),4*Math.sin(53*t)],raw:[.01*Math.sin(41*t),1,.01*Math.cos(47*t)]}),
    taps:t=>t%1<.08?{gyro:[60,-40,20],raw:[.2,1.2,-.1]}:{gyro:[0,0,0],raw:[0,1,0]},
    lift:t=>t<.6?{gyro:[150*Math.sin(Math.PI*t/.6),0,0],raw:[0,Math.cos(t),Math.sin(t)]}:{gyro:[0,0,0],raw:[0,.8,.6]}
  };
  for(const [name,move] of Object.entries(moves)){
    const m=new MotionInput({eitherDirection:true});m.beginReelCalibration('cone');
    for(let i=0;i<250;i++){
      const {gyro,raw}=move(i*.04), n=Math.hypot(...raw);
      m.ingest({time:i*40,seq:i,buttons:0,gyro,accel:raw.map(x=>x/n),rawAccel:raw,valid:true,calibrated:true},i*40);
    }
    assert(m.reelTurns<.35,name+' wound '+m.reelTurns+' turns in ten seconds');
    assert.equal(m.rate,0,name);
  }
});
