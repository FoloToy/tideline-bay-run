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
