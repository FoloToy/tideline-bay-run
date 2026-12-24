const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FishingGame,MotionInput,LURES}=require('../site/dist/fishing/model.js');
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}

test('trophy marlin fatigue allows sustained recovery at 32 N without losing the opening run',()=>{
 const results=[];
 for(let i=0;i<60;i++){
  const game=new FishingGame(rng(988761+i*1051));
  game.nextFishId='makaira_nigricans';game.cast();game.fish.kg=62.4;game.phase='bite';game.hook();
  game.random=rng(123456+i*14209);
  let time=0;
  while(game.phase==='fight' && time<200*60){
   game.step(1/60,{lift:game.jump>.05?.22:.46,reelRate:game.dragActive?0:1.4});time++;
  }
  assert.notEqual(game.phase,'fight');
  if(game.phase==='caught'){
   assert.ok(game.dashCount>=2 && game.lineOut>10);
   results.push(time/60);
  }
 }
 assert.ok(results.length>55);
 const median=results.sort((a,b)=>a-b)[Math.floor(results.length/2)];
 assert.ok(median>=70 && median<=90,median);
});
for(const type of ['travel','slowTravel']){
 test(type+' returns after a probe but keeps moving and sinking on a take',()=>{
  const sample=valid=>{
   const g=new FishingGame(),points=[];
   for(let i=1;i<=120;i++){
    g.floatMotion(type,i/60,1/60,{duration:2,valid});
    if(i%30===0)points.push([g.floatSide,g.floatDepth]);
   }
   return points;
  };
  const probe=sample(false),take=sample(true);
  assert(probe[1][0]>.12 && probe.at(-1)[0]<.01 && probe.at(-1)[1]<.01);
  for(let i=1;i<4;i++)assert(take[i][0]>take[i-1][0] && take[i][1]>take[i-1][1]);
  assert(take[3][0]-take[2][0]>take[1][0]-take[0][0]);
 });
}
test('manual and guided fishing share the same bites, windows and first-hook protection',()=>{
 for(let i=0;i<150;i++){
  const pair=[true,false].map(biteAssist=>{
   const g=new FishingGame(rng(71+997*i));g.biteAssist=biteAssist;g.hasHooked=i%2===1;g.cast();
   for(let tick=0;tick<600 && !['bite','lost'].includes(g.phase);tick++)g.step(.025,{lift:.03});
   if(!g.hasHooked)assert.equal(g.phase,'bite');
   if(g.phase==='bite'){
    assert(g.biteWindow>=(g.hasHooked?4:5));g.step(.025,{lift:.7,strike:true});
   }
   if(!g.hasHooked&&i%2===0)assert.fail('first hook missed');
   if(g.phase==='lost')assert(g.advice);
   return [g.phase,g.reason,g.biteVisual,g.biteWindow,g.clock,g.hookBudget];
  });
  assert.deepEqual(pair[0],pair[1]);
 }
});
test('correct black float timing still has a single 70% roll and a non-blaming tip',()=>{
 for(const roll of [.69,.70]){
  const g=new FishingGame(()=>roll);g.hasHooked=true;g.cast();
  Object.assign(g,{phase:'bite',biteWindow:4,biteVisual:'black',introTake:false});
  g.step(.02,{lift:.7,strike:true});
  assert.equal(g.phase,roll<.70?'fight':'lost');
  if(roll>=.7){assert.match(g.reason,/时机对了/);assert.match(g.advice,/保持/)}
 }
});
for(const profile of LURES)test(profile.id+' keeps the encounter odds and rewards its retrieve',()=>{
 const g=new FishingGame(rng(141));g.method='lure';g.lureId=profile.id;
 let encounters=0;
 for(let i=0;i<3000;i++){
  g.phase='ready';g.cast(.5);encounters+=Number(g.lureEncounter);
  assert(g.distance>=profile.minCast && g.distance<=profile.maxCast);
 }
 assert(Math.abs(encounters/3000-.60)<.035);
 g.phase='retrieving';g.lureEncounter=false;
 for(let i=0;i<100;i++)g.step(.025,{lift:i%32<4?.55:0,reelRate:i%32<26?1:0});
 assert(g.lureQuality>.4 && g.jerkSerial>1);
 if(profile.id==='popper')assert(g.popSerial>0);
 if(profile.surface)assert.equal(g.lureDepth,.025);
 g.lureEncounter=true;g.encounterDistance=g.distance+1;
 g.step(.025,{lift:.6,reelRate:1});assert.equal(g.phase,'fight');
});
const grip={sensor:'motion',source:'spin',fit:{spinAxis:[0,1,0]}};
function frames(m){
 let seq=0,t=0;
 return (speed=0,raw=true,valid=true,step=40)=>{
  t+=step;
  m.ingest({time:t,seq:++seq,valid,calibrated:valid,buttons:0,gyro:[0,speed,0],accel:[0,1,0],rawAccel:raw?[0,1,0]:undefined},t);
 };
}
test('restoring a reel requires matching sensor and a new stationary interval without crediting old motion',()=>{
 const m=new MotionInput({eitherDirection:true}),tick=frames(m);
 assert(m.queueReelFit(grip));
 for(let i=0;i<20;i++)tick(490);
 assert(!m.reelCalibrated,'the remembered circle waits for a quiet moment');
 assert(m.rate>1,'line already comes in meanwhile');
 for(let i=0;i<5;i++)tick(0,true,false);
 assert.equal(m.rate,0);
 const before=m.reelTurns;
 for(let i=0;i<4;i++)tick();
 tick(0,true,false);
 for(let i=0;i<3;i++)tick();
 assert(!m.reelCalibrated);
 for(let i=0;i<5 && !m.reelCalibrated;i++)tick();
 assert(m.reelCalibrated);assert.equal(m.reelTurns,before);assert.equal(m.rate,0);
 const wound=()=>+(m.reelTurns-before).toFixed(6);
 tick(360);assert.equal(wound(),0);
 tick(-360);assert.equal(wound(),.04);
 tick(360,true,true,900);assert.equal(wound(),.04);assert.equal(m.rate,0);
 tick(0,false);assert(!m.reelCalibrated);
});
test('sensor mismatch and invalid stored geometry never enable the reel',()=>{
 const m=new MotionInput(),tick=frames(m);
 for(const bad of [null,{...grip,fit:{spinAxis:[1,2,3]}},{...grip,sensor:'tilt'},{...grip,source:'crank',fit:{}}])assert(!m.queueReelFit(bad));
 m.queueReelFit(grip);
 for(let i=0;i<20;i++)tick(0,false);
 assert(!m.reelCalibrated);assert(!m.pendingFit);
});
