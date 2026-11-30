/* Run with node tests/local-multiplayer-physics.cjs */
const assert = require('node:assert/strict');
const {Current:Race,track} = require('./handling-test.cjs');
const straight = {length:800,halfWidth:7.25,sample:()=>({heading:0})};
const dt = 1/60;
const neutral = {steer:0,gas:0};
const near = (actual,expected,tolerance=.001) =>
  assert(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`);
function ready(n,options={},course=straight) {
  const race=new Race(course,{players:n,...options});
  assert.equal(race.cars.length,6);
  assert.equal(race.use(),false);
  while(race.phase==='countdown')race.step(dt);
  return race;
}
function parked(race) {
  race.cars.forEach((car,i)=>{
    car.d=100+i*80;car.lane=0;car.speed=0;car.lateralSpeed=0;
  });
}
function validateBodies(race,tolerance=.003) {
  const active=race.cars.filter(c=>c.finishTime===null);
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
    const a=active[i],b=active[j];
    const dl=Math.abs(a.lane-b.lane),dz=Math.abs(race.localDelta(a.d,b.d));
    assert(dl>=1.82-tolerance || dz>=4.15-tolerance,
      `Cars ${i} / ${j} overlap, lateral ${dl.toFixed(4)} m, longitudinal ${dz.toFixed(4)} m`);
  }
}
for(const [given,expected] of [[undefined,1],[0,1],[2.9,2],[6,4],[Infinity,1],[NaN,1]]){
  const race=ready(given);
  assert.equal(race.playerCount,expected);
  assert.equal(race.cars.filter(c=>c.item==='disc').length,expected);
  assert(race.cars.slice(0,expected).every(car=>car.d===0),'Each player gets the same starting distance');
  validateBodies(race);
}
{
  const race=ready(4);
  assert.deepEqual(Array.from(race.cars,(_,i)=>race.rankOf(i)),[3,4,5,6,2,1]);
  assert.equal(race.rankOf(9),0);assert.equal(race.lapOf(-1),0);
  assert.equal(race.use(4),false);assert.equal(race.use(-1),false);
  parked(race);
  for(let i=0;i<60;i++)race.step(dt,-.8,1,[{steer:.8,gas:-1},null,{gas:.4,steer:-.25}]);
  const [a,b,c,d]=race.cars;
  assert(a.steer<-.7&&b.steer>.7&&d.steer<-.2);near(c.steer,0);
  assert(a.throttle>.9&&b.throttle<-.9&&d.throttle>.35);near(c.throttle,0);
  for(let i=0;i<60;i++)race.step(dt,0,0,[{steer:Infinity,gas:NaN}]);
  assert(Math.abs(b.steer)<.001&&Math.abs(b.throttle)<.005);
}
{
  const race=ready(4);
  parked(race);
  const [a,b,c,d]=race.cars;
  assert.equal(race.item,a.item);
  race.item='boost';assert(race.use());assert(!race.use());assert(a.boost>0&&b.boost===0);
  b.item='buoy';assert(race.use(1));
  const buoy=race.objects[0];assert.equal(buoy.owner,1);
  d.d=buoy.d;d.lane=buoy.lane;
  race.step(dt);assert(d.stun>0&&b.stun===0);
  assert(race.use(2));assert.equal(race.objects.at(-1).owner,2);assert.equal(c.item,null);
  assert.equal(d.item,'disc');
  a.d=race.boxes[1].d;a.lane=0;b.d=race.boxes[4].d;b.lane=0;
  race.step(dt);assert.equal(a.item,'boost');assert.equal(b.item,'boost');
  assert.equal(a.collected,1);assert.equal(b.collected,1);assert.equal(c.collected,0);
  assert.equal(race.collected,a.collected);
  c.d=a.d;c.lane=a.lane;race.step(dt);
  assert.equal(c.item,null,'A recently consumed pickup must cool down for the whole field');
}
function rearImpact(massRear,massLead,acrossLap=false){
  const race=ready(2,{masses:[massRear,massLead]});parked(race);
  const [rear,lead]=race.cars;rear.d=acrossLap?straight.length*2-4.4:100;
  lead.d=acrossLap?straight.length:104.4;rear.speed=55;lead.speed=15;
  race.step(dt);
  validateBodies(race);assert(rear.impact>.5 && lead.impact>.5);
  assert.equal(rear.impactFore,-1);assert.equal(lead.impactFore,1);
  assert(lead.speed>15 && rear.speed<55);assert(lead.speed>=rear.speed);
  const expectedMomentum=massRear*(55-13.5*dt)+massLead*(15+12.3*dt);
  near(rear.speed*massRear+lead.speed*massLead,expectedMomentum,.02);
  const strength=rear.impact;
  lead.d+=45;race.step(.12);
  assert(rear.impact<strength && rear.impact>0);
  return rear.speed;
}
assert(rearImpact(2100,1000)>rearImpact(1000,2100)+9);
rearImpact(1500,1500,true);
{
  const race=ready(2),[left,right]=race.cars;
  parked(race);
  left.d=right.d=100;left.lane=-.94;right.lane=.94;
  left.lateralSpeed=10;right.lateralSpeed=-10;
  for(let tick=0;tick<180;tick++){
    race.step(dt,1,.2,[{steer:-1,gas:.2}]);validateBodies(race);
    assert(left.lane<right.lane,'Side-by-side cars swapped through one another');
    if(tick===0){
      assert.equal(left.impactSide,-1);assert.equal(right.impactSide,1);
      assert(left.impact>.7 && right.impact>.7);near(left.impactFore,0);
    }
  }
}
{
  const race=ready(4),limit=straight.halfWidth+1.06;
  parked(race);
  const [inner,middle,outer]=race.cars;
  for(const [i,car] of [inner,middle,outer].entries()){
    car.d=100;car.lane=limit-(2-i)*1.82;car.speed=20;
  }
  for(let tick=0;tick<90;tick++){
    race.step(dt,1,0,[{steer:1,gas:0},{steer:1,gas:0},neutral]);validateBodies(race);
    assert(outer.lane<=limit && middle.lane<outer.lane && inner.lane<middle.lane);
  }
}
{
  // A leading human who has already finished does not hold the ongoing race open,
  // take pickups, consume items, move, or block a following driver at the line.
  const race=ready(2),[first,last]=race.cars;parked(race);
  first.d=race.finish-.25;first.speed=36;last.d=race.finish-12;last.speed=20;
  race.step(dt);assert.equal(race.phase,'running');assert(Number.isFinite(first.finishTime));assert.equal(last.finishTime,null);
  assert(!race.use(0));assert(race.use(1));const crossed=first.finishTime;
  while(race.phase==='running')race.step(dt);
  assert.equal(first.finishTime,crossed);assert.equal(first.d,race.finish);
  assert(last.finishTime>first.finishTime);assert.equal(race.time,last.finishTime);
  assert.equal(race.rankOf(0),1);assert.equal(race.rankOf(1),2);
}
const replays=[];
for(const n of [1,2,3,4]){
  const r=ready(n,{},track);let contacts=0;
  const pads=[{steer:0,gas:0},{steer:0,gas:-.45},{steer:0,gas:.48}].slice(0,n-1);
  for(let frame=0;frame<60*130 && r.phase==='running';frame++){
    r.step(dt,.08*Math.sin(frame*.025),1,pads);
    validateBodies(r,.006);
    if(r.cars.some(c=>c.impact>.2))contacts++;
    if(frame===220)for(let j=0;j<n;j++)assert(r.use(j));
  }
  assert.equal(r.phase,'finished');assert.equal(r.splitTimes,r.player.splitTimes);
  const humans=r.cars.slice(0,n);
  for(const [i,c] of humans.entries()){
    assert(Number.isFinite(c.finishTime));assert.equal(r.lapOf(i),3);
    const [lap1,lap2]=c.splitTimes;assert(c.splitTimes.length===2 && lap1<lap2 && lap2<c.finishTime);
  }
  assert.equal(new Set(r.cars.map((_,i)=>r.rankOf(i))).size,6);
  assert.equal(r.time,Math.max(...humans.map(c=>c.finishTime)));
  replays.push({humans:n,places:humans.map((_,i)=>r.rankOf(i)).join('/'),
    seconds:humans.map(c=>c.finishTime.toFixed(2)).join('/'),contactFrames:contacts});
}
console.table(replays);
console.log('PASS independent inputs, ranks, laps, pickups, finish times, weight-sensitive rear and lateral contact, lap seam and a three-car squeeze.');
