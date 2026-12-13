// Verify real 05 frames reach both physics inputs with different resting grips.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const mock=require("./race-pad-mock.cjs");
const {pathToFileURL}=require("node:url");
const {resolve}=require("node:path");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]});
  try{
    const p=await b.newPage({viewport:{width:1280,height:760}});
    p.setDefaultTimeout(8200);
    await p.addInitScript(mock,{count:2});
    await p.goto(pathToFileURL(resolve("site/dist/index.html")).href+"?lang=zh");
    await p.evaluate(()=>{
      Object.assign(rigs[0],{widgets:true,dual:true,angle:78,pitch:90});
      Object.assign(rigs[1],{widgets:true,dual:true,angle:80,pitch:-90});
      let tick=0;
      setInterval(()=>{
        tick++;
        for(const pad of rigs)if(pad.mode){
          pad.valid=(!rig.state && tick%4===0)?0:1;
          pad.drive();
        }
      },64);
    });
    await p.click("#go");
    const action=(i,k)=>p.locator('.grid-seat[data-slot="'+(i+1)+'"] [data-action="'+k+'"]').first();
    for(let i=0;i<2;i++){
      await p.evaluate(i=>rig.choose=i,i);
      await action(i,"pair").click();
      await action(i,"ready").waitFor();
    }
    await p.waitForTimeout(1350);
    for(let i=0;i<2;i++)await action(i,"ready").click();
    await p.click(".grid-launch");
    await p.waitForFunction(()=>rig.state?.phase==="running");
    await p.waitForTimeout(430);
    const atRest=await p.evaluate(()=>rig.inputs);
    assert(atRest.every(v=>v.steer===0 && v.gas===0),JSON.stringify(atRest));
    await p.evaluate(()=>{rigs[0].angle=55;rigs[1].angle=56;});
    await p.waitForFunction(()=>rig.inputs[0].steer>.7 && rig.inputs[1].steer<-.7);
    await p.evaluate(()=>{rigs[0].angle=78;rigs[1].angle=80;});
    await p.waitForFunction(()=>rig.inputs.every(v=>!v.steer && !v.gas));
    assert.deepEqual(await p.evaluate(()=>rigs.map(r=>r.values[3])),[0,0]);
    await p.evaluate(()=>{rigs[1].angle=-90;});
    await p.waitForFunction(()=>rigs[1].values[3]===100);
    assert.equal(await p.evaluate(()=>rigs[0].values[3]),0);
    await p.evaluate(()=>{rigs[1].angle=80;});
    await p.waitForFunction(()=>rigs[1].values[3]===0);
    console.log("P1 +12° and P2 −10° both rest at zero, turn independently and return to zero.");
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
