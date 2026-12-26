// Render an eight-second silent gameplay preview. Capture the WebGL surface without the HUD.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {launch,open} = require('./stage.cjs');
const [dir,widthArg='1920',everyArg='1'] = process.argv.slice(2);
const width=+widthArg, height=width*9/16, every=+everyArg;
if(!dir || !Number.isInteger(height) || !(every>=1)) throw Error('Give an output folder, 16:9 width and optional step');
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const b=await launch();
  try {
    const {page:p,context,problems}=await open(b,path.resolve(__dirname,'../../site/dist'),'magic/',{
      size:{width,height},byHand:true,lang:'zh',storage:{'passport:theme':'dark',folo_magic_music:'off',folo_magic_commentary:'off',folo_magic_voice:'off'}
    });
    await p.route('**/motion-games/started/*',r=>r.fulfill({status:204}));
    await p.waitForFunction(()=>window.__magic?.world?.court?.mere.value.image?.width && document.querySelector('#invitation[open]'));
    await p.evaluate(()=>labClock.start());
    await p.waitForTimeout(120);
    const tick=(n)=>p.evaluate(n=>{for(let i=0;i<n;i++)labClock.tick(1000/60);labClock.settle()},n);
    await p.evaluate(()=>document.querySelector('#post-skip').click());
    await tick(6);
    await p.evaluate(()=>document.querySelector('#post-play').click());
    await p.addStyleTag({content:'body *{visibility:hidden!important} #hall-stage,#world-canvas{visibility:visible!important} #hall-stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2222!important}'});
    await tick(18);
    console.log(await p.evaluate(()=>{
      const w=__magic.world;
      w.targetCamPos.set(0,2.32,7.65);
      w.targetCamLook.set(0,1.72,-.25);
      w.resize();
      // A score change can resize the hidden HUD. Keep our fixed, full-frame
      // composition instead of recalculating offsets around that HUD.
      w.resize=()=>{};
      w.camera.clearViewOffset();w.camera.zoom=.978;w.camera.updateProjectionMatrix();
      return [w.cameraMode,w.canvas.width,w.canvas.height,w.canvas.id,w.camera.aspect];
    }));
    await tick(42);
    const shots = [[3,1],[24,2],[49,5],[73,3],[98,1],[120,4],[143,5],[169,2],[190,1],[212,3]];
    for(let i=0;i<240;i++){
      const shot=shots.find(([frame])=>frame===i);
      if(shot) await p.keyboard.press('Digit'+shot[1]);
      await p.evaluate(i=>{
        const w=__magic.world, along=Math.sin(i*Math.PI/240)**2;
        w.targetCamPos.z=7.65-.386*along;
        const arc=Math.sin(i*Math.PI/120)*Math.cos(i*Math.PI/158);
        w.targetCamPos.x=.44*arc;
        w.targetCamLook.x=.043*arc;
        labClock.tick(1000/60);labClock.tick(1000/60);labClock.settle();
      },i);
      if(i===78) await p.screenshot({path:path.join(dir,'cover.png')});
      if(i%every===0) await p.screenshot({path:path.join(dir,'f'+String(i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:98});
    }
    console.log(await p.evaluate(()=>__magic.state.duel.match.hp));
    await context.close();
    assert.deepEqual(problems,[]);
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
