const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MotionInput, FishingGame, CastSwing, FISH } = require('../site/dist/fishing/model.js');

function rod() {
  const m = new MotionInput();
  m.rodSpan = 54 * Math.PI / 180;
  m.rodCalibrated = true;
  let seq = 0, prev = 0;
  function tick(deg) {
    const a = deg * Math.PI / 180, t = 42 * seq++;
    const frame = { time:t, seq, valid:true, calibrated:true, buttons:0,
      accel:[Math.sin(a), 0, Math.cos(a)], gyro:[0, (deg - prev)/.042, 0] };
    assert(m.ingest(frame, t));
    prev = deg;
    return m.displayLift;
  }
  tick(0);
  return { m, tick };
}
test('a continuous slow lift counts once, then lowering rearms the rod', () => {
  const {m,tick} = rod();
  for (let i = 0; i <= 37; i++) tick(i);
  for (let i = 0; i < 23; i++) tick(37 + .35 * Math.sin(i));
  assert.equal(m.strikeSerial, 1);
  assert(m.displayLift > .81 && m.displayLift < .94);
  assert(Math.abs(m.lift - 37 / 54) < .015, 'line tension uses the full span');
  for (const deg of [27, 18, 14, 14, 21, 32]) tick(deg);
  assert.equal(m.strikeSerial, 2);
});
test('a brisk lift reaches the screen on the peak frame and follows a quick drop', () => {
  const {m,tick} = rod();
  for (const peak of [45,32]) {
    for (let i = 0; i < 10; i++) tick(.18);
    assert(m.displayLift < .012);
    tick(7); tick(18);
    assert(tick(peak) > (peak === 45 ? .90 : .72));
    assert(Math.abs(m.rawLift - peak / 54) < .001);
    assert(m.lift < m.rawLift);
    tick(12);
    assert(tick(0) < .025);
  }
  assert.equal(m.strikeSerial, 2);
  assert.equal(tick(68), 1);
  m.reset();
  assert.equal(m.displayLift, 0);
});

test('a resumed rod shows the new pose but does not strike across a radio gap', () => {
  const {m,tick} = rod();
  tick(3); tick(4);
  const update = (time, degrees) => {
    const a = degrees * Math.PI / 180;
    assert(m.ingest({time,seq:m.seq + 1,valid:true,calibrated:true,buttons:0,
      accel:[Math.sin(a),0,Math.cos(a)],gyro:[0,0,0]},time));
  };
  update(900,30);
  assert.equal(m.strikeSerial,0);
  assert(m.displayLift>.7);
  update(950,0); update(990,25);
  assert.equal(m.strikeSerial,1,'a fresh lift after a gap must still register');
  m.reset();
  assert.deepEqual(m.rawHistory,[]);
});
test('re-centring after a strike does not carry a cooldown or an old lift across poses', () => {
  const {m,tick} = rod();
  tick(24); tick(26);
  assert(m.recentre());
  assert.equal(m.rawLift,0);
  assert.equal(m.displayLift,0);
  const base=m.strikeSerial;
  m.ingest({...m.last,time:m.time+42,seq:m.seq+1},m.received+42);
  assert.equal(m.strikeSerial,base,'pressing the button is not a strike');
});

test('a high pose restored during a bite cannot hook until another lift', () => {
  const game=new FishingGame(()=>.27);
  game.cast(.33);
  for(let i=0;i<1000 && game.phase!=='bite';i++)game.step(.025,{lift:0});
  assert.equal(game.phase,'bite');
  const {m}=rod();
  m.ingest({time:720,seq:2,valid:true,calibrated:true,buttons:0,
    accel:[.7,0,Math.sqrt(1-.7**2)],gyro:[0,0,0]},720);
  assert(m.displayLift>.8);
  if(m.rebased)game.syncRod(m.rawLift);
  for(let i=0;i<25;i++)game.step(.025,{lift:m.lift,strikeLift:m.rawLift,strike:false});
  assert.equal(game.phase,'bite');
  for(let i=0;i<12;i++)game.step(.025,{lift:0,strikeLift:0,strike:false});
  game.step(.025,{lift:.6,strikeLift:.65,strike:true});
  assert.equal(game.phase,'fight');
});

test('two lifts still register on a slow shared BLE connection', () => {
  const {m}=rod();
  let t=0;
  for(const deg of [0,12,28,14,0,0,14,31,0,...Array(18).fill(0)]) {
    const a=deg*Math.PI/180;
    t+=120;
    m.ingest({time:t,seq:m.seq+1,valid:true,calibrated:true,buttons:0,
      accel:[Math.sin(a),0,Math.cos(a)],gyro:[0,0,0]},t);
  }
  assert.equal(m.strikeSerial,2);
  assert(m.rawHistory.length<=3);
});

// Nothing below calibrates. A hand picks the pad up, rests and fishes.
const RAD=Math.PI/180;
// Which side of the pad faces up when the tip points straight ahead.
const HOLDS={
  'on edge, as the lesson shows':[1,0,0],
  'on edge, rolled a little':[.94,0,.342],
  'left-handed on edge':[-1,0,0],
  'flat like a remote':[0,0,1]
};
function hand(level) {
  const m=new MotionInput(), n=Math.hypot(...level), side=level.map(x=>x/n);
  let seq=0, now=0, last=null, wobble=0;
  m.slack=true;
  // The tip points this many degrees above the horizon.
  function hold(degrees,ms=40,from=degrees) {
    const steps=Math.max(1,Math.round(ms/40));
    for(let i=1;i<=steps;i++){
      const e=(from+(degrees-from)*i/steps+.4*Math.sin(++wobble*1.7))*RAD;
      const up=[Math.cos(e)*side[0],Math.sin(e),Math.cos(e)*side[2]];
      const speed=last?Math.acos(Math.min(1,up.reduce((s,x,j)=>s+x*last[j],0)))/RAD/.04:0;
      last=up; now+=40;
      m.ingest({time:now&65535,seq:++seq,valid:true,calibrated:true,buttons:0,accel:up,gyro:[0,0,speed]},now);
    }
    return m.rawLift;
  }
  return {m,hold,move:(from,to,ms=160)=>hold(to,ms,from),clock:()=>now};
}

for(const [name,level] of Object.entries(HOLDS))for(const start of [-15,0,20]){
  test(`P1 needs no setup: ${name}, tip resting at ${start} degrees`,()=>{
    const {m,hold,move}=hand(level);
    hold(start);
    assert(m.rodCalibrated,'the very first frame is playable');
    hold(start,600);
    assert(m.rawLift<.05,'at rest '+m.rawLift);
    assert.equal(m.strikeSerial,0);
    m.slack=false;
    move(start,start+24);
    assert.equal(m.strikeSerial,1,'half a lift strikes');
    assert(Math.abs(hold(start+24,400)-.5)<.05,'half lift '+m.rawLift);
    move(start+24,start+48);
    assert(hold(start+48,300)>.95);
    move(start+48,start);
    assert(hold(start,300)<.05);
  });
}

test('an upright hold still has a full lift, all the way past vertical',()=>{
  const {m,hold,move}=hand([0,0,1]);
  hold(65,600);
  assert(m.rawLift<.05);
  m.slack=false;
  move(65,113);
  assert(hold(113,300)>.95,'past vertical '+m.rawLift);
});

test('rolling the wrist leans the rod without lifting it, in a tilted hold too',()=>{
  const m=new MotionInput();
  const e=20*RAD, base=[Math.cos(e),Math.sin(e),0];
  let seq=0;
  const put=(up,count)=>{for(let i=0;i<count;i++){const t=40*seq++;m.ingest({time:t,seq,valid:true,calibrated:true,buttons:0,accel:up,gyro:[0,0,0]},t);}};
  put(base,12);
  const a=30*RAD;
  put([Math.cos(a)*base[0],Math.cos(a)*base[1],Math.sin(a)],14);
  assert(m.lean>.6,'lean '+m.lean);
  assert(m.lift<.08,'lift '+m.lift);
});

test('the zero follows a hand that settles somewhere else, and never strikes by itself',()=>{
  const {m,hold,move}=hand([1,0,0]);
  hold(10,600);
  move(10,-12,400); hold(-12,1200);
  assert.equal(m.strikeSerial,0);
  move(-12,12);
  assert(hold(12,120)>.42,'a lift from the lower rest counts in full: '+m.rawLift);
  const strikes=m.strikeSerial;
  move(12,-12); hold(-12,300);
  move(-12,2,800); hold(2,6000);
  assert(m.rawLift<.1,'a higher rest becomes the new zero: '+m.rawLift);
  assert(m.strikeSerial<=strikes+1);
});

test('with a fish on, the zero stays put however long the rod is held up',()=>{
  const {m,hold,move}=hand([1,0,0]);
  hold(5,600);
  m.slack=false;
  move(5,40);
  const up=hold(40,300);
  assert(Math.abs(hold(40,9000)-up)<.03);
  move(40,5);hold(5,2000);
  assert(m.rawLift<.05);
});

test('aiming with the rod drawn back does not spoil a gentle throw',()=>{
  const {m,hold,clock}=hand([1,0,0]), swing=new CastSwing();
  hold(0,600);
  let power=0;
  const feed=(from,to,ms)=>{for(let t=0;t<ms;t+=40){hold(from+(to-from)*(t+40)/ms);power=power||swing.push(m.rawLift,clock());}};
  feed(0,0,200);
  feed(0,45,320);
  feed(45,45,2400);
  assert.equal(power,0,'drawing back does not cast');
  feed(45,2,200);
  assert(power>=.45,'the throw still counts');
});

test('a pad picked up from the table finds the hand it lands in',()=>{
  const {m}=hand([0,0,1]);
  let seq=100,now=1000;
  const put=(up,count)=>{for(let i=0;i<count;i++){now+=40;m.ingest({time:now,seq:++seq,valid:true,calibrated:true,buttons:0,accel:up,gyro:[0,0,0]},now);}};
  put([0,0,1],20);
  put([.97,.243,0],20);
  assert(m.rawLift<.05,'rest in the new grip '+m.rawLift);
  m.slack=false;
  const e=14.1*RAD+30*RAD;
  put([Math.cos(e),Math.sin(e),0],6);
  assert(Math.abs(m.rawLift-.625)<.05,'lift in the new grip '+m.rawLift);
});

test('a grip saved by the old two-step setup keeps its zero and range',()=>{
  const old={rodCalibrated:true,neutral:[.988,.076,.137],rodTangent:[-.065,.995,-.08],rodSpan:.94};
  assert.equal(MotionInput.validGrip(old),true);
  const m=new MotionInput();
  assert(m.restoreRod(JSON.parse(JSON.stringify(old))));
  assert.deepEqual([m.neutral,m.rodTangent,m.rodSpan],[old.neutral,old.rodTangent,.94]);
  m.ingest({time:40,seq:1,valid:true,calibrated:true,buttons:0,accel:[.75,.66,0],gyro:[0,0,0]},40);
  assert(m.rawLift>.6,'no new zero is taken over a saved one');
  for(const entry of [null,{}, {...old,rodSpan:Infinity}, {...old,rodTangent:[0,-1,0]},
    {...old,neutral:[0,0,1],rodTangent:[1,0,0]}, {...old,neutral:[1,0,0],rodTangent:[0,0,1]},
    {...old,rodSpan:2.15}, {...old,rodTangent:[1,1,1]}, {...old,rodCalibrated:false}]){
    assert.equal(MotionInput.validGrip(entry),false);
    const fresh=new MotionInput();
    assert.equal(fresh.restoreRod(entry),false);
    fresh.ingest({time:40,seq:1,valid:true,calibrated:true,buttons:0,accel:[1,0,0],gyro:[0,0,0]},40);
    assert(fresh.rodCalibrated,'a useless save falls back to the silent zero');
  }
});

// Waiting for a bite takes a while and arms get tired. Where the arm hung must not
// decide how the fight reads.
for(const [name,level] of Object.entries(HOLDS))test(`an arm left hanging in the wait does not spoil the fight: ${name}`,()=>{
  const {m,hold,move}=hand(level);
  hold(15,600); m.recentre();
  move(15,-50,400); hold(-50,6000);
  assert.equal(m.strikeSerial,0,'hanging the arm is not a strike');
  m.slack=false;
  hold(-50,400);
  move(-50,40,320);
  assert.equal(m.strikeSerial,1,'the strike counts from where the arm hung');
  assert(m.rawLift>.6,'and shows in full: '+m.rawLift);
  hold(40,1500);
  assert(Math.abs(m.rawLift-25/48)<.06,'then the casting height is the zero again: '+m.rawLift);
  move(40,15,300); hold(15,800);
  assert(m.rawLift<.05,'the old height reads as low: '+m.rawLift);
  move(15,-50,300); hold(-50,600); move(-50,40,400); hold(40,300);
  move(40,15,300); hold(15,300); move(15,40,300);
  assert(Math.abs(hold(40,1500)-25/48)<.06,'an arm dropped once in the fight changes nothing: '+m.rawLift);
});

test('back from a hanging arm, the rod is ready at the casting height at once',()=>{
  const {m,hold,move}=hand([1,0,0]);
  hold(15,600); m.recentre();
  move(15,-50,400); hold(-50,3000);
  move(-50,15,400); hold(15,1300);
  assert(m.rawLift<.06,'at rest '+m.rawLift);
  const before=m.strikeSerial;
  m.slack=false;
  move(15,39);
  assert.equal(m.strikeSerial,before+1);
  assert(Math.abs(hold(39,200)-.5)<.08,'half lift '+m.rawLift);
});

test('start pressed with the arm hanging still leaves a usable rod',()=>{
  const {m,hold,move}=hand([1,0,0]);
  hold(-65,600); m.recentre();
  move(-65,20,500); hold(20,1500);
  assert(m.rawLift<.35,'at rest '+m.rawLift);
  hold(20,4000);
  assert(m.rawLift<.1,'after a pause '+m.rawLift);
});

test('a lower hold taken up in the wait keeps its full lift through the fight',()=>{
  for(const [rest,pause] of [[-12,400],[-12,200],[-24,400]]){
    const {m,hold,move}=hand([1,0,0]);
    hold(15,600); m.recentre();
    move(15,rest,400); hold(rest,5000);
    m.slack=false;
    move(rest,rest+30);
    assert.equal(m.strikeSerial,1);
    for(let pump=0;pump<5;pump++){
      move(rest+30,rest,400); hold(rest,pause);
      assert(m.rawLift<.05);
      move(rest,rest+36,400);
      assert(hold(rest+36,300)>.66,`pump ${pump} from ${rest}: ${m.rawLift}`);
    }
    const high=m.rawLift;
    assert(Math.abs(hold(rest+36,6000)-high)<.03,'holding high does not wear it down');
  }
});

// The whole chain, a hand on the pad to a fish in the boat, wired like the page does it.
function fishOnce(id,seed,{cast,wait,low,high,bow}) {
  let state=seed;
  const {m,hold}=hand([1,0,0]), game=new FishingGame(()=>(state=(state*1103515245+12345)%2147483648)/2147483648);
  let at=cast, strikes=0;
  const tick=to=>{
    const next=at+Math.max(-7,Math.min(7,(to-at)*.5));
    m.slack=!['bite','fight','retrieving'].includes(game.phase);
    hold(next,40,at); at=next;
    const strike=m.strikeSerial!==strikes; strikes=m.strikeSerial;
    for(let i=0;i<2;i++)game.step(.02,{lift:m.lift,strikeLift:m.rawLift,liftSpeed:m.liftVelocity,strike:strike&&!i,
      reelRate:game.phase==='fight'&&game.tension<=.84?game.autoReel():0});
  };
  for(let i=0;i<20;i++)tick(cast);
  m.recentre(); strikes=m.strikeSerial;
  game.nextFishId=id; game.cast(.5);
  for(let i=0;i<1500&&!['bite','lost'].includes(game.phase);i++)tick(wait);
  for(let i=0;i<8&&game.phase==='bite';i++)tick(wait);
  for(let i=0;i<60&&game.phase==='bite';i++)tick(high);
  if(game.phase!=='fight')return 'missed';
  let jump=0;
  for(let i=0;i<4000&&game.phase==='fight';i++){
    jump=game.jump>.12?jump+1:0;
    tick(jump>6?bow:i%38<13?low:high);
  }
  return game.phase;
}
test('a hanging arm or a lower hold loses no more leaping fish than a steady rod',()=>{
  const leapers=FISH.filter(f=>f.archetype==='acrobat');
  assert(leapers.length>3);
  const losses=hands=>{
    let lost=0,total=0;
    for(const fish of leapers)for(let s=1;s<=12;s++){
      const end=fishOnce(fish.id,s*7919,hands);
      assert(end!=='missed','every bite can be hooked');
      total++; if(end!=='caught')lost++;
    }
    return lost/total;
  };
  const steady=losses({cast:15,wait:15,low:20,high:40,bow:12});
  for(const [name,hands] of Object.entries({
    'arm hanging':{cast:15,wait:-50,low:20,high:40,bow:12},
    'pad on the lap':{cast:15,wait:-12,low:20,high:40,bow:12},
    'started with the arm down':{cast:-60,wait:-50,low:20,high:40,bow:12},
    'really fishing lower':{cast:15,wait:-12,low:-7,high:13,bow:-15}
  })){
    const share=losses(hands);
    assert(share<=steady+.06,`${name}: lost ${(share*100).toFixed(0)}% against ${(steady*100).toFixed(0)}%`);
  }
});

test('a lure still answers to the wrist after the arm hung before the cast',()=>{
  const {m,hold}=hand([1,0,0]);
  hold(15,600); m.recentre();
  hold(-50,400,15); hold(-50,4000);
  m.slack=false;
  hold(15,300,-50); hold(15,700);
  let twitches=0;
  for(let i=0;i<6;i++){
    const before=m.rawLift;
    hold(37,160,15); if(m.rawLift-before>.35)twitches++;
    hold(37,200); hold(15,200,37); hold(15,500);
  }
  assert(twitches>=5,'twitches seen '+twitches);
});
