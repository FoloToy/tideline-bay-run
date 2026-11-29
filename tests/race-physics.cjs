const assert=require('node:assert/strict');
global.window=global;
require('../site/dist/race-model.js');
const track={length:696,halfWidth:7.25,sample:()=>({heading:0})};
function ready(){const r=new BayRace.Race(track);while(r.phase==='countdown')r.step(1/60,0);return r;}
function advance(r,seconds,steer=0){for(let n=0;n<Math.round(seconds*60);n++)r.step(1/60,steer);}
const r=ready();assert.equal(r.rank,6);
assert(r.use());assert(!r.use());advance(r,.8);
assert(r.cars.slice(1).some(c=>c.stun>0),'disc catches another driver');
const test=ready();test.item=null;test.player.d=test.boxes[1].d;test.step(1/60,0);
assert.equal(test.item,'boost');assert(test.use());advance(test,1.8);assert(test.player.speed>40);
test.item='buoy';assert(test.use());const b=test.objects.find(o=>o.type==='buoy');
test.cars[1].d=b.d;test.cars[1].lane=b.lane;test.step(1/60,0);assert(test.cars[1].stun>0);
const right=ready();advance(right,1,1);assert(right.player.lane>4);
const left=ready();advance(left,1,-1);assert(left.player.lane< -4);
for(let i=0;i<12000&&r.phase!=='finished';i++)r.step(1/60,0);
assert.equal(r.phase,'finished');assert.equal(r.lap,3);assert.equal(r.splitTimes.length,2);
assert(r.time>40&&r.time<100);assert(r.rank>=1&&r.rank<=6);
console.log('PASS: three usable items, steering, crossings, ordered finish and three-lap timing.');
