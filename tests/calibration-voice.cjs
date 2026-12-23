const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../site/dist");
const source=fs.readFileSync(path.join(root,"motion/calibration-voice.js"),"utf8");

for (const lang of ["zh","en-GB"]) {
  test("all coach lines have a voice file / "+lang,()=>{
    const shared=require("../tools/calibration-voices.json");
    const magic=require("../tools/magic-voices.json").lines;
    for(const [base,cues] of [["motion/calibration",Object.keys(shared)],
        ["magic/voices",Object.keys(magic).filter(key=>/^(grip|check-)/.test(key))]]) {
      for(const cue of cues) assert.ok(fs.statSync(path.join(root,base,lang,cue+".mp3")).size>2000, cue);
    }
  });
  test("calibration only speaks the current step and stops on mute, pause or exit / "+lang,()=>{
    const events=[],docListeners={};
    let lifecycle;
    const document={currentScript:{src:"https://host.test/motion-games/motion/calibration-voice.js"},
      addEventListener:(key,f)=>{docListeners[key]=f;}};
    const window={MotionI18n:{isEn:lang==="en-GB"},addEventListener(){},
      MotionRuntime:{manage(client){lifecycle=client;}}};
    class Audio {
      play(){events.push(this.src);this.playing=true;return Promise.resolve();}
      pause(){if(this.playing)events.push("stop");this.playing=false;}
    }
    vm.runInNewContext(source,{window,document,Audio,URL});
    const voice=window.CalibrationVoice;
    const clip=key=>"https://host.test/motion-games/motion/calibration/"+lang+"/"+key+".mp3";
    voice.say("center");
    for(let n=0;n<100;n++)voice.say("center");
    voice.say("left");
    voice.say("right",false);
    assert.deepEqual(events,[clip("center"),"stop",clip("left"),"stop"]);
    voice.say("right");lifecycle.pause();
    voice.say("up");document.hidden=true;docListeners.visibilitychange();
    voice.say("down");document.hidden=false;
    voice.say("ready");lifecycle.exit();
    assert.deepEqual(events.slice(4),[clip("right"),"stop",clip("up"),"stop",clip("ready"),"stop"]);
  });
}

test("the offline bundle, which inlines the script, still loads the voice guide",()=>{
  const document={currentScript:{src:""},baseURI:"file:///pack/Bay-Run.html",addEventListener(){}},played=[];
  const window={MotionI18n:{isEn:false},addEventListener(){}};
  class Audio {play(){played.push(this.src);return Promise.reject(Error("no file"));}pause(){}}
  vm.runInNewContext(source,{window,document,Audio,URL});
  window.CalibrationVoice.say("center");
  assert.deepEqual(played,["file:///pack/calibration/zh/center.mp3"]);
});
