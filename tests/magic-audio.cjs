const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "../site/dist/magic");
function room(english=false){
  const files=[], jobs=new Map(), saved={};
  let now=0, id=0;
  class Audio {
    constructor(){this.paused=true;this.volume=1;}
    play(){this.paused=false;files.push(this.src);return Promise.resolve();}
    pause(){this.paused=true;}
    finish(){this.pause();this.onended?.();}
  }
  const window={
    Audio, MotionI18n:{isEn:english}, MagicAudio:{voiceEnabled:true},
    localStorage:{getItem:k=>saved[k]??null,setItem:(k,v)=>saved[k]=v},
    performance:{now:()=>now}, document:{hidden:false},
    setTimeout(fn,delay){jobs.set(++id,{fn,at:now+delay});return id;},
    clearTimeout(id){jobs.delete(id);}
  };
  function wait(dt){
    now+=dt;
    for(const [k,j] of jobs) if(j.at<=now){jobs.delete(k);j.fn();}
  }
  vm.runInNewContext(fs.readFileSync(path.join(dir,"duel-audio.js"),"utf8"),{window});
  return {sound:window.MagicDuelAudio,wait,files,saved};
}
test("duel score loops and ducks, a block follows the call and pausing clears pending speech",()=>{
  const {sound:s,wait,files}=room();
  s.start("ai");
  assert(s.music.loop && !s.music.paused);
  const full=s.music.volume;
  s.cast(0,"stupefy");wait(100);
  assert(files.at(-1).endsWith("zh/arena-you-stupefy.mp3"));
  assert(s.music.volume<full);
  s.block(1,false);
  assert.equal(files.length,2);
  s.voice.finish();
  assert(files.at(-1).endsWith("zh/arena-foe-block.mp3"));
  s.voice.finish();wait(350);
  assert.equal(s.music.volume,full);
  s.cast(1,"patronum");
  s.pause();wait(200);
  assert(s.music.paused && s.voice.paused);
  assert.equal(files.length,3);
  s.resume();
  assert(!s.music.paused && s.voice.paused);
  s.stop();
  assert(s.music.paused);
});
test("simultaneous same spell merges, P1 and P2 have names, voice and music switches are independent",()=>{
  const {sound:s,wait,files}=room(true);
  s.start("local");
  s.cast(1,"terra");s.cast(0,"terra");wait(100);
  assert(files.at(-1).endsWith("en-GB/arena-both-terra.mp3"));
  s.voice.finish();
  s.cast(0,"expelliarmus");s.cast(1,"stupefy");wait(100);
  assert(files.at(-1).endsWith("arena-one-expelliarmus.mp3"));
  s.voice.finish();
  assert(files.at(-1).endsWith("arena-two-stupefy.mp3"));
  s.setCommentary(false);
  assert(s.voice.paused && !s.music.paused);
  s.setMusic(false);s.setCommentary(true);
  s.block(0,true);
  assert(files.at(-1).endsWith("arena-one-reflect.mp3"));
  assert(s.music.paused);
  s.stop();
  assert(s.voice.paused);
});
test("a rapid chain keeps all three spell names, then identifies a different caster",()=>{
  const {sound:s,wait,files}=room();
  s.start("ai");
  for(const name of ["expelliarmus","terra","stupefy"]) {s.cast(0,name);wait(360);}
  s.voice.finish();s.voice.finish();
  s.cast(1,"protego");wait(100);
  s.voice.finish();
  assert.deepEqual(files.slice(1).map(f=>f.split("/").pop()),
    ["arena-you-expelliarmus.mp3","cast-terra.mp3","cast-stupefy.mp3","arena-foe-protego.mp3"]);
});
test("no stale commentary after a long combo, a rematch or exiting",()=>{
  const {sound:s,wait,files}=room();
  s.start("ai");
  for(let i=0;i<8;i++){s.cast(0,"terra");wait(360);}
  wait(2600);
  s.voice.finish();
  assert(s.voice.paused);
  s.cast(1,"stupefy");
  s.start("ai");
  wait(100);
  assert(s.voice.paused);
  s.cast(0,"protego");wait(100);
  assert(files.at(-1).endsWith("arena-you-protego.mp3"));
  s.stop();s.cast(0,"terra");wait(500);
  assert(s.voice.paused);
});
test("every arena cue has a local MP3 for the Chinese and English mentors",()=>{
  const script=require("../tools/magic-voices.json");
  const names=Object.keys(script.lines).filter(name=>name.startsWith("arena-"));
  assert.equal(names.length,39);
  for (const name of names) for(const lang of ["zh","en-GB"]){
    assert.equal(script.lines[name][0],"mentor");
    assert(fs.statSync(path.join(dir,"voices",lang,name+".mp3")).size>2000);
  }
  assert(fs.statSync(path.join(dir,"moonlit-dais.mp3")).size>500000);
});
