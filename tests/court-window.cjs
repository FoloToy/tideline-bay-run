const assert=require("node:assert/strict");
const Match=require("../site/dist/badminton/match.js");
const m=new Match("shore",()=>.5,2);
m.swing(.55,0,0);
for(let i=0;i<8;i++){
  const id=m.receiver;
  let n=0;
  while(m.phase==="flight" && !m.cue(id) && n++<200)m.step(1/120);
  assert.equal(m.phase,"flight");
  assert(!m.cue(1-id));
  assert(!m.canHit(id),"cue needs to allow for human reaction time and BLE latency");
  const t=m.clock;
  m.swing(.55,0,id);
  assert(m.players[id].buffer);
  while(m.flight.side!==id && m.clock-t<.6)m.step(1/120);
  assert.equal(m.flight.side,id,"a swing on the cue must land within racket reach");
  assert(m.clock-t>.12);
}
assert.equal(m.hits,8);
console.log("Eight early, alternating local returns reached the physical racket envelope.");
