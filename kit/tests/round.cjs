const {test} = require("node:test");
const assert = require("node:assert/strict");
global.DriveTuning = require("../../site/dist/drive-tuning.js");
require("../template/game/round.js");
function send(r, roll, at, held=0) {
  r.feed({pose:{roll,pitch:0},at,held});
}
function level(r, offset=0) {
  for(let i=0;i<=10;i++) send(r,offset,i*50);
  assert.equal(r.step,"left");
}
test("two independent grips; wrong way, sustained tilt and jitter never pass practice",()=>{
  const a=new Round(), b=new Round();
  level(a,-5); level(b,6);
  send(a,20,550);
  assert.equal(a.feedback,"opposite");
  send(a,-30,600);
  assert.equal(a.step,"left");
  send(a,-5,650);send(a,-20,700);
  assert.equal(a.step,"left");
  send(a,-24,750);
  assert.equal(a.step,"right");
  assert.equal(b.step,"left");
  assert.equal(b.center.roll,6);
  for(let at=800;at<2200;at+=50)send(a,-24,at);
  assert.equal(a.center.roll,-5);
  assert.equal(a.step,"right");
});
test("motion, invalid frames, held keys, duplicate timestamps and gaps cannot fake stillness",()=>{
  const r=new Round();
  for(let i=0;i<25;i++)send(r,0,0);
  for(let i=1;i<=20;i++)send(r,i%2?10:-10,i*50);
  for(let i=21;i<=34;i++)send(r,0,i*50,2);
  r.feed({pose:null,at:1800});
  for(let i=0;i<=6;i++)send(r,0,2000+i*50);
  send(r,0,2700);
  assert.equal(r.step,"level");
  r.confirm(); assert.equal(r.step,"level");
});
test("practice → confirm → wrong way → six scored turns → replay → reset",()=>{
  const r=new Round();level(r);
  let at=500;
  const move=angle=>send(r,angle,at+=50);
  move(-22);move(0);move(22);move(0);
  assert.equal(r.step,"ready");
  r.confirm();move(0);move(20);move(0);
  assert.equal(r.misses,1);
  for(const value of [-1,1,1,-1,-1,1]){
    move(21*value);move(21*value);move(0);
  }
  assert.equal(r.step,"done");assert.equal(r.score,6);
  r.confirm();assert.equal(r.score,0);assert.equal(r.step,"play");
  r.reset();assert.equal(r.center,null);assert.equal(r.step,"level");
});
