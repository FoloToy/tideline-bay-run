const assert=require('node:assert/strict');
const Match=require('../site/dist/badminton/match.js');
const dt=1/120;
function advance(m,when,frames=1200){
  for(let n=0;n<frames;n++){if(when())return;m.step(dt);}
  assert(when(),'court event timed out');
}
for(const count of [1,2,3,4]){
  let seed=3;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const m=new Match('shore',rnd,count),hits=new Set(),outcomes=new Set();
  let previous=0,n=0;
  for(;n<80000&&m.phase!=='over';n++){
    if(m.phase==='serve')m.swing(.6,0,m.serverId);
    if(m.phase==='flight'){
      const id=m.receiver,p=m.players[id];
      if(p.human&&m.canHit(id)&&m.rally<14+(m.score[0]+m.score[1])%8){
        const before={...m.ball},rally=m.rally,side=m.flight.side;
        assert.equal(m.swing(.68,rnd()*2-1,id),true);
        assert.equal(m.rally,rally+1);assert.equal(m.flight.hitter,id);
        assert.equal(m.flight.side,1-side);assert.deepEqual(m.flight.start,before);
        assert.deepEqual(m.ball,before,'no reposition on a stroke');hits.add(id);
      }
    }
    m.step(dt);
    const total=m.score[0]+m.score[1];
    if(total!==previous){
      assert.equal(total,previous+1);previous=total;
      assert.equal(m.outcome.at.y,.07);assert.match(m.reason,/触网|界内|出界/);outcomes.add(m.reason);
    }
  }
  assert.equal(m.phase,'over');assert.equal(hits.size,count);
  assert.equal(m.players.length,count>2?4:2);
  console.log(count+' player(s): '+m.score.join('–')+', human hitters '+[...hits].sort().map(i=>'P'+(i+1)).join(', ')+', '+outcomes.size+' distinct point reasons.');
}
// Contact interpolation is independent of frame boundaries. A driven net shot
// stops on the mesh, drops to the hitter's side, then awards exactly one point.
for(const step of [1/30,1/60,1/120]){
  const m=new Match('shore',()=>.5,4);m.launch(0,1,-5,1.2,1,'平抽',0,true);
  while(m.phase==='flight')m.step(step);
  assert.equal(m.phase,'net');assert.equal(m.score[1],0);
  assert(Math.abs(m.netImpact.z)<1e-7 && m.netImpact.y<1.53);
  while(m.phase==='net')m.step(step);
  assert.deepEqual(m.score,[0,1]);assert.match(m.reason,/P1.*触网/);assert(m.ball.z>0);
}
for(const [count,x,scorer] of [[2,2.85,1],[4,2.85,0],[4,3.23,1]]){
  const m=new Match('shore',()=>.5,count);m.launch(0,x,-6,1.28,2.2,'高远球',0);
  advance(m,()=>m.phase==='point');assert.equal(m.score[scorer],1);
  assert.equal(m.reason.includes('出界'),scorer===1);
}
const far=new Match('shore',()=>.5,4);far.launch(1,2,5,1.2,1.9,'高远球',1);
advance(far,()=>far.canHit(far.receiver));
const faraway=far.players[(far.receiver+2)%4];faraway.x=-7;
const ball={...far.ball};assert.equal(far.swing(1,1,faraway.id),false);assert.deepEqual(ball,far.ball);
console.log('PASS floor, court widths, physical net, wrong teammate, fixed-step contact and scoring.');
