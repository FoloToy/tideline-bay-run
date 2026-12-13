const assert=require("node:assert/strict");
const Match=require("../site/dist/badminton/match.js");
// A physical pad reported a swing 616 ms after the split-screen cue.
// Give both receivers time to react; never rewind a point after landing.
for(const id of [0,1]) {
  const serve=new Match("shore",()=>.5,2);
  serve.server=serve.serverId=1-id;
  serve.serve();
  while(serve.phase==="flight" && !serve.cue(id))serve.step(1/120);
  assert.equal(serve.phase,"flight");
  for(let n=0;n<75;n++)serve.step(1/120);
  assert(serve.swing(.57,.2,id),"P"+(id+1)+" can still reach the serve 625 ms after the prompt");
  assert.equal(serve.hits,1);
}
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

// A wide smash immediately following a soft corner shot used to display
// "Swing now" to a player who could not possibly reach the shuttle.
for (const count of [2,4]) {
  let seed=9;
  const random=()=>((seed=seed*1664525+1013904223>>>0)/4294967296);
  for(let game=0;game<160;game++){
    const court=new Match("shore",random,count);
    court.swing(.55,0,0);
    for(let r=0;r<20 && court.phase==="flight";r++){
      const flight=court.flight,id=court.receiver,power=.16+.78*random(),aim=2*random()-1;
      let cue=null,attempt=false;
      while(court.phase==="flight" && court.flight===flight){
        if(court.cue(id))cue??=court.clock;
        if(cue!=null&&!attempt&&court.clock-cue>=.165){attempt=true;court.swing(power,aim,id);}
        court.step(1/120);
      }
      assert.notEqual(court.phase,"point","unreachable cue for P"+(id+1)+" on "+flight.style+" after "+r+" shots");
    }
  }
}
