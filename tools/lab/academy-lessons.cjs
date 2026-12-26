// Build the two silent Motion store lessons. Keep all three hall cue points
// in the hand demonstration. The second half uses the game's practice scene.
const {launch, open} = require("./stage.cjs");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const [out, option] = process.argv.slice(2);
if (!out) throw Error("Give an output directory and optionally --sample");
const dist = path.resolve(__dirname, "../../site/dist");
const sample = option === "--sample";
const length = 215, split = 105, shot = 52;
const dim = {width:1280, height:720};

// The same graphic follows both gestures. Light the stroke, release the key,
// then leave the whole middle of the screen open for the impact.
function overlay({frame, up, en, fire, end}) {
  const c = document.getElementById("motion-cue").getContext("2d");
  const tint = up ? "#73ffd1" : "#98dbff", gold = "#f9d68e";
  const t = frame / 25, progress = Math.min(1, Math.max(0, (frame - 20) / 28));
  const gradient = c.createLinearGradient(0,0,790,0);
  gradient.addColorStop(0,"#030e1bf7");
  gradient.addColorStop(.53,"#051325cc");
  gradient.addColorStop(1,"#04112600");
  c.clearRect(0,0,1280,720);
  c.save();
  c.fillStyle = gradient;
  c.fillRect(0,0,790,720);
  const line = (a,b,x,y,color,w) => {
    c.beginPath(); c.moveTo(a,b); c.lineTo(x,y);
    c.lineWidth=w; c.strokeStyle=color; c.stroke();
  };
  const label = (font, text, x, y, color) => {
    c.font=font; c.fillStyle=color; c.fillText(text,x,y);
  };
  const star = (x,y,r,color) => {
    c.beginPath();
    for (let i=0; i<8; i++) {
      const k = i%2 ? .23 : 1;
      c.lineTo(x + Math.cos(i*Math.PI/4)*r*k, y + Math.sin(i*Math.PI/4)*r*k);
    }
    c.closePath(); c.fillStyle=color; c.fill();
  };
  const mono = '600 22px "Menlo", monospace';
  const body = '600 31px system-ui, sans-serif';
  c.lineCap="round";
  c.letterSpacing="3px";
  star(86,94,16,gold);
  label(mono,up ? "02   SCUTUM" : "01   ASTRA",120,102,gold);
  line(77,131,410,131,"#ffdd9859",1);
  c.letterSpacing="0px";
  const name = up ? ["星盾术","Starshield"] : ["流星击","Starbolt"];
  label(en ? "bold 76px Georgia, serif" : 'bold 74px "Songti SC", serif',name[+en],72,221,"#fff6de");
  const elapsed = frame >= fire;
  const first = elapsed ? ["松开上键","Release the key"] : ["按住上键","Hold the top key"];
  const second = elapsed ? up ? ["弹开铁球","Deflect the ball"] : ["击碎晶石","Shatter the crystal"]
    : up ? ["向上一挑","Flick upward"] : ["向右一扫","Sweep right"];
  label(body,first[+en],77,288,elapsed ? gold : "#cce1f5");
  label(body,second[+en],77,335,"#fff");
  c.save();
  c.translate(222,501);
  c.globalAlpha=elapsed ? .55 : 1;
  for (let i=0;i<64;i++) {
    const a=i*Math.PI/32, x=Math.cos(a), y=Math.sin(a), r=i%8?119:112;
    line(r*x,r*y,122*x,122*y,tint+"66",1.5);
  }
  if (up) c.rotate(-Math.PI/2);
  line(-85,0,85,0,tint+"78",4);
  line(67,-15,86,0,tint,4);
  line(67,15,86,0,tint,4);
  c.shadowColor=tint;
  c.shadowBlur=14;
  const x=-85+170*progress;
  line(-85,0,x,0,tint,6);
  c.beginPath(); c.arc(x,0,7,0,Math.PI*2); c.fillStyle="#fff"; c.fill();
  star(x,0,14+Math.sin(t*11)*3,"#fff");
  c.restore();
  const q=Math.min(1,frame/(end-1));
  line(76,660,409,660,"#aac1ca4b",2);
  line(76,660,76+333*q,660,gold,2);
  star(76+333*q,660,8,gold);
  c.restore();
}

async function film(browser, lang) {
  const dir=path.join(out,lang);
  fs.mkdirSync(dir,{recursive:true});
  const {page:p,context,problems}=await open(browser,dist,"magic/",{size:dim, byHand:true, lang});
  try {
    await p.waitForFunction(()=>window.__magic?.world?.court?.mere.value.image?.width && document.querySelector("#invitation[open]"));
    await p.evaluate(()=>labClock.start());
    await p.evaluate(()=>{
      document.querySelector("#post-skip").click();
      for(let i=0;i<6;i++) labClock.tick(1000/60);
      document.querySelector("#post-home").click();
      for(let i=0;i<10;i++) labClock.tick(1000/60);
      const c=document.createElement("canvas");
      c.width=1280; c.height=720; c.id="motion-cue";
      document.body.append(c);
    });
    await p.addStyleTag({content:
      "body *{visibility:hidden!important}#hall-stage,#world-canvas,#motion-cue{visibility:visible!important}" +
      "#hall-stage,#motion-cue{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2222!important}" +
      "#motion-cue{z-index:2224!important;pointer-events:none}"});
    await p.evaluate(()=>{
      const w=__magic.world;
      w.setCameraMode("practice",true);
      w.resize();
      w.resize=()=>{};
      w.camera.clearViewOffset(); w.camera.zoom=1.06; w.camera.updateProjectionMatrix();
      w.targetCamPos.set(-.01,2.75,6.47);
      w.targetCamLook.set(.04,1.75,0);
      w.setPracticeProp("stupefy");
      for(let i=0;i<80;i++) labClock.tick(1000/60);
      labClock.settle();
    });
    for(let i=0;i<length;i++) {
      const up=i>=split, frame=up ? i-split : i, end=up ? length-split : split;
      const data={up,frame,end,en:lang==="en",fire:shot};
      await p.evaluate(({frame,end,up,fire})=>{
        const w=__magic.world, id=up ? "protego" : "stupefy";
        if(frame===0) w.setPracticeProp(id);
        if(frame===fire) w.triggerPractice3D(id);
        w.targetCamPos.z=6.47-.35*Math.sin(frame*Math.PI/end)**2;
        labClock.tick(20);labClock.tick(20);labClock.settle();
      },data);
      if(sample && ![0,32,55,65,74,90].includes(frame)) continue;
      await p.evaluate(overlay,data);
      await p.screenshot({path:path.join(dir,String(i).padStart(4,"0")+".jpg"), type:"jpeg", quality:97});
    }
    assert.equal(await p.evaluate(()=>__magic.world.cameraMode),"practice");
    assert.deepEqual(problems,[]);
  } finally {await context.close();}
  if (sample) return;
  const input=path.join(dist,"motion/hands",lang==="en"?"magic-en.mp4":"magic.mp4");
  const target=path.join(out,"magic-lesson-"+lang+".mp4");
  execFileSync("ffmpeg",["-v","error","-nostdin","-y","-i",input,"-framerate","25","-i",path.join(dir,"%04d.jpg"),
    "-filter_complex",
    "[0:v]trim=end_frame=215,setpts=PTS-STARTPTS,scale=1044:720,pad=1280:720:118:0,fillborders=left=118:right=118:mode=mirror,setsar=1,format=yuv420p[a];"+
    "[1:v]trim=end_frame=215,setpts=PTS-STARTPTS,scale=1280:720:out_color_matrix=bt709,setsar=1,format=yuv420p[b];"+
    "[a][b]concat=n=2:v=1:a=0[v]","-map","[v]","-an","-c:v","libx264","-profile:v","high","-preset","slow",
    "-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-crf","21","-force_key_frames",
    "0,2.6,5.6,8.6,12.8","-movflags","+faststart",target]);
  console.log(target);
}

(async()=>{
  const b=await launch();
  try { for (const lang of ["zh","en"]) await film(b,lang); }
  finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
