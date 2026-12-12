const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../site/dist/magic/elements.js");
require("../site/dist/magic/gesture.js");
require("../site/dist/magic/combat.js");
const { Combat, HP, FLIGHT, CHAIN, RECOVERY, GUARD } = global.MagicCombat;
const local = () => new Combat(["tide","grove"]);
const hit = (game, side, element) => {
  assert(game.cast(side, element));
  game.advance(RECOVERY);
};
test("a solo cast lands without waiting; two quick follow-ups survive flight and impact", () => {
  const g = local();
  assert(g.cast(0,"fire"));
  g.advance(60);
  assert(g.cast(0,"earth"));
  assert(g.cast(0,"metal"));
  assert.equal(g.cast(0,"metal"),false);
  assert.deepEqual(g.match.hp,[HP, HP]);
  g.advance(FLIGHT-60);
  assert.deepEqual(g.match.hp,[HP, HP-2]);
  g.advance(2*RECOVERY);
  assert.equal(g.fighters[0].best,3);
  assert.equal(g.fighters[0].hits,3);
  assert.deepEqual(g.match.hp,[HP, HP-2-3-4]);
  assert.equal(g.events.filter(e=>e.kind==="cast").length,3);
  g.advance(CHAIN+1);
  assert.equal(g.fighters[0].combo,0);
  hit(g,0,"water");
  assert.equal(g.match.hp[1],HP-11);
});
test("equal spells cancel immediately, counters break streaks, trades hit both regardless of order", () => {
  for(const first of [0,1]){
    const g=local();
    hit(g,1,"metal");
    for(const pair of [["water","water"],["fire","metal"],["earth","fire"]]){
      g.cast(first,pair[first]);
      g.advance(FLIGHT-45);
      g.cast(1-first,pair[1-first]);
      g.advance(RECOVERY);
    }
    assert.equal(g.events.filter(e=>e.kind==="cancel").length,1);
    assert.equal(g.events.filter(e=>e.kind==="hit"&&e.counter).length,1);
    assert.deepEqual(g.match.hp,[HP-4, HP-6]);
    assert.deepEqual(g.fighters.map(f=>f.combo),[2,1]);
    assert(!g.match.clash);
  }
});
test("upstroke guards against one hit, reflects earth and is pierced by metal", () => {
  for (const [move, damage] of [["fire",[0,0]],["water",[0,0]],["earth",[0,3]],["metal",[3,0]]]){
    const g = local();
    hit(g,0,"wood");
    g.advance(320);
    hit(g,1,move);
    assert.deepEqual(g.match.hp, damage.map(n=>HP-n));
    assert(!g.fighters[0].guardUntil);
  }
  const g=local();
  g.cast(0,"wood");
  g.advance(GUARD+10);
  hit(g,1,"fire");
  assert.equal(g.match.hp[0],HP-2);
});
test("repeated hits have reduced damage, a reply can break a long combo, KO stops pending attacks", () => {
  const g=local();
  for(let i=0;i<4;i++) hit(g,0,"metal");
  assert.equal(g.match.hp[1],HP-5);
  hit(g,1,"fire");
  assert.equal(g.fighters[0].combo,0);
  assert.equal(g.fighters[0].best,4);
  g.cast(0,"earth");
  g.cast(0,"metal");
  g.cast(0,"water");
  g.advance(3*RECOVERY);
  while(g.match.status==="playing") hit(g,0,"fire");
  assert.equal(g.match.winner,0);
  assert(!g.cast(1,"earth"));
  const hp=g.match.hp.slice();
  g.advance(40000);
  assert.deepEqual(g.match.hp,hp);
});
test("a simultaneous knockout is a draw; no follow-up fires", () => {
  const g=local();
  g.match.hp=[2,2];
  g.cast(1,"earth");g.cast(0,"fire");g.cast(0,"metal");
  g.advance(1200);
  assert.equal(g.match.status,"finished");
  assert.equal(g.match.winner,-1);
  assert.equal(g.events.filter(e=>e.kind==="cast").length,2);
});
test("rivals wait for the first cast and telegraph moves before striking", () => {
  for(const id of ["dummy","sebastian","graves"]){
    const g=new Combat(["tide","ember"],id,()=>.4);
    g.advance(60000);
    assert.equal(g.events.length,0);
    g.cast(0,"metal");
    g.advance(10000);
    const preview = g.events.find(e=>e.kind==="warn");
    const reply = g.events.find(e=>e.kind==="cast"&&e.side===1);
    assert(reply.at-preview.at>=650);
    assert.equal(reply.move,preview.move);
    assert(g.match.hp[0]<HP);
  }
});
test("quick complete strokes have a short release, incomplete Zs tolerate key gaps", () => {
  const {WandPen,WandCalibration}=global.MagicGesture;
  const pen=new WandPen(new WandCalibration());
  pen.prev=[0,0,0];
  const points=[[0,0],[8,1],[18,1],[30,1],[39,2]].map(([x,y])=>({x,y}));
  assert(pen.delay(points,true)<=110);
  assert(pen.delay(points)>=230);
  const corner=points.concat([{x:28,y:12},{x:11,y:22},{x:-4,y:31}]);
  assert(pen.delay(corner,true)>226);
});
test("a fast-moving wand with a missing key bit still gets a contact grace period", () => {
  const {WandPen,WandCalibration}=global.MagicGesture;
  const pen=new WandPen(new WandCalibration());
  const trace=[];
  for (let i=0;i<7;i++) trace.push(pen.point({at:40*i,roll:-90,pitch:-90,gyro:[-55,0,0]}));
  pen.pause({at:280,roll:-90,pitch:-90,gyro:[-55,0,0]});
  assert(pen.delay(trace,true)>226);
});
test("trades never give an order-dependent reversal bonus", () => {
  for (const side of [0,1]) {
    const g=local();
    for(let i=0;i<3;i++)hit(g,side,"metal");
    const hp=g.match.hp.slice();
    g.cast(side,"earth");g.cast(1-side,"fire");
    g.advance(RECOVERY);
    assert.deepEqual(g.match.hp,hp.map(h=>h-2));
    assert.equal(g.fighters[side].combo,4);
  }
});
