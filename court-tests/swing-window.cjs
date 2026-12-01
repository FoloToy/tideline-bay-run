// Deterministic incoming shots on the playable court, using actual player footwork.
const assert=require('node:assert/strict'),path=require('node:path');
const Current=require('../site/dist/badminton/match.js');
const old=process.env.BEFORE_MATCH?require(path.resolve(process.env.BEFORE_MATCH)):null;
const dt=1/120;
function incoming(Model,id,x,z,duration,lift){
  const m=new Model('shore',()=>.5,2),dir=id===0?1:-1;
  m.ball={x:-x*.55,y:1.78,z:-dir*4.4};
  m.launch(1-id,x,dir*z,duration,lift,'高远球');return m;
}
function check(Model){
  const summary={shots:0,reachable:0,width:[],queuedWait:[],earlyFeedback:[],late:0};
  for(const id of [0,1])for(const x of [-1.8,0,1.8])for(const [z,duration,lift] of [[4.4,1.32,1.9],[2.5,1.2,1.34],[5.8,1.02,1.2]]){
    const create=()=>incoming(Model,id,x,z,duration,lift),r=create();let first,last;
    while(r.phase==='flight'){
      if(r.canHit(id)){first??=r.clock;last=r.clock;}r.step(dt);
    }
    summary.shots++;
    if(first===undefined)continue;
    summary.reachable++;summary.width.push((last-first)*1000);
    const m=create();while(m.clock+dt<=first-.205)m.step(dt);
    const receipt=m.clock;assert.equal(m.swing(.62,-.4,id),false);
    if(m.players[id].swing>0)summary.earlyFeedback.push(0);
    while(m.phase==='flight'&&m.hits===0)m.step(dt);
    assert.equal(m.hits,1);summary.queuedWait.push((m.clock-receipt)*1000);
    if(m.players[id].swing>0&&summary.earlyFeedback.length<summary.reachable)summary.earlyFeedback.push((m.clock-receipt)*1000);
    const after=create();while(after.phase==='flight')after.step(dt);
    const score=[...after.score];assert.equal(after.swing(.7,0,id),false);assert.deepEqual(after.score,score);
    const d=create();while(d.clock<last-.015)d.step(dt);assert.equal(d.swing(.6,0,id),true);
    assert.equal(d.swing(.6,0,id),false);assert.equal(d.hits,1);
    const g=create();while(g.clock+dt<=first-.278)g.step(dt);
    g.swing(.61,0,id);
    while(g.phase==='flight'&&!g.hits)g.step(dt);
    summary.late+=g.hits>0;
  }
  const median=a=>{const n=a.slice().sort((a,b)=>a-b),mid=Math.floor(n.length/2);return Math.round((n[mid]+n[n.length%2?mid:mid-1])/2);};
  return {shots:summary.shots,reachable:summary.reachable,medianWindowMs:median(summary.width),
    medianWaitForContactMs:median(summary.queuedWait),medianRacketFeedbackMs:median(summary.earlyFeedback),acceptedAt278msLead:summary.late};
}
const now=check(Current);console.log('current',now);
assert.equal(now.reachable,now.shots);assert.equal(now.medianRacketFeedbackMs,0);assert.equal(now.acceptedAt278msLead,now.shots);
if(old){const before=check(old);console.log('previous',before);assert(now.medianWindowMs>before.medianWindowMs && before.medianRacketFeedbackMs>100);}
