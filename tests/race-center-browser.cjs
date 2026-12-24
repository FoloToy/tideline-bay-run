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
    // The second wheel can be on the table when Ready is clicked. Its
    // first stable grip in the countdown must still be learned, separately.
    await p.evaluate(()=>Object.assign(rigs[1],{angle:8,pitch:-1.1}));
    await p.waitForTimeout(1350);
    for(let i=0;i<2;i++)await action(i,"ready").click();
    await p.click(".grid-launch");
    await p.evaluate(()=>Object.assign(rigs[1],{angle:76,pitch:-5}));
    await p.waitForFunction(()=>rig.state?.phase==="running");
    await p.waitForTimeout(430);
    const atRest=await p.evaluate(()=>rig.inputs);
    assert(atRest.every(v=>v.steer===0 && v.gas===0),JSON.stringify(atRest));
    await p.evaluate(()=>{rigs[0].angle=55;Object.assign(rigs[1],{angle:53,pitch:-67});});
    await p.waitForFunction(()=>rig.inputs[0].steer>.7 && rig.inputs[1].steer<-.7);
    await p.evaluate(()=>{rigs[0].angle=78;Object.assign(rigs[1],{angle:76,pitch:-5});});
    await p.waitForFunction(()=>rig.inputs.every(v=>!v.steer && !v.gas));
    assert.deepEqual(await p.evaluate(()=>rigs.map(r=>r.values[3])),[0,0]);
    await p.evaluate(()=>Object.assign(rigs[1],{angle:52,pitch:69}));
    await p.waitForFunction(()=>rig.inputs[1].steer>.8 && Math.abs(rig.inputs[1].gas)<.12);
    await p.evaluate(()=>Object.assign(rigs[1],{angle:52,pitch:0}));
    await p.waitForFunction(()=>rig.inputs[1].gas>.9 && !rig.inputs[1].steer);
    // Natural forward pushes approach flat. Don't magnify small sideways
    // noise into a full steering command as the wheel plane vanishes.
    await p.evaluate(()=>Object.assign(rigs[1],{angle:8.46,pitch:4.28}));
    await p.waitForFunction(()=>rig.inputs[1].gas>.95 && !rig.inputs[1].steer);
    await p.evaluate(()=>Object.assign(rigs[1],{angle:68,pitch:174}));
    await p.waitForFunction(()=>rig.inputs[1].gas<-.9 && Math.abs(rig.inputs[1].steer)<.15);
    await p.evaluate(()=>Object.assign(rigs[1],{angle:-18.8,pitch:20}));
    await p.waitForTimeout(580);
    assert.equal(await p.evaluate(()=>rigs[1].values[3]),0,"a shallow pickup must not be called upside down");
    await p.evaluate(()=>{rigs[1].angle=-90;});
    await p.waitForFunction(()=>rigs[1].values[3]===100);
    assert.equal(await p.evaluate(()=>rigs[0].values[3]),0);
    await p.evaluate(()=>{Object.assign(rigs[1],{angle:76,pitch:-5});});
    await p.waitForFunction(()=>rigs[1].values[3]===0);
    // A tap of the middle key straightens the wheel only when the pad is about level, and leaves the pedals alone.
    await p.evaluate(()=>Object.assign(rigs[0],{angle:55,pitch:90}));
    await p.waitForFunction(()=>rig.inputs[0].steer>.7);
    const tap=async()=>{await p.evaluate(()=>{rigs[0].mask=2;});await p.waitForTimeout(200);await p.evaluate(()=>{rigs[0].mask=0;});await p.waitForTimeout(120);};
    // The words are drawn with the next picture, which can take a while without a graphics card.
    const says=words=>p.waitForFunction(words=>document.querySelector("#announce").innerText.includes(words),words,{timeout:1000});
    await tap();
    await says("1P · 端平手柄");
    await p.evaluate(()=>Object.assign(rigs[0],{angle:78,pitch:90}));
    await p.waitForFunction(()=>!rig.inputs[0].steer,null,{timeout:3000});
    await tap();
    await says("1P · 方向已回正");
    assert.equal(await p.evaluate(()=>rig.inputs[0].steer),0);

    // Four drivers: a new hold after Ready, an early foot on the gas, a sofa hold, and no change at all.
    const wire=(bank,face)=>{const r=Math.PI/180,x=-Math.cos(face*r)*Math.cos(bank*r),y=-Math.cos(face*r)*Math.sin(bank*r),z=Math.sin(face*r);return {angle:-Math.asin(x)/r,pitch:Math.atan2(-y,z)/r};};
    // Four pictures at once are slow without a graphics card, and a hold is only read from an unbroken run of frames.
    const q=await b.newPage({viewport:{width:960,height:600}});q.setDefaultTimeout(12000);
    await q.addInitScript(mock,{count:4});
    await q.goto(pathToFileURL(resolve("site/dist/index.html")).href+"?lang=zh");
    const grid=[wire(8,18),wire(0,0),wire(2,35),wire(-5,10)],go=[wire(-6,-4),wire(0,20),wire(2,35),wire(-5,10)];
    await q.evaluate(grid=>{grid.forEach((pose,i)=>Object.assign(rigs[i],{widgets:true,dual:true,...pose}));
      setInterval(()=>{for(const pad of rigs)if(pad.mode){pad.valid=1;pad.drive();}},50);},grid);
    await q.click("#go");
    const seat=(i,k)=>q.locator('.grid-seat[data-slot="'+(i+1)+'"] [data-action="'+k+'"]').first();
    for(let i=0;i<4;i++){await q.evaluate(i=>rig.choose=i,i);await seat(i,"pair").click();await seat(i,"ready").waitFor();}
    await q.waitForTimeout(1600);
    for(let i=0;i<4;i++)await seat(i,"ready").click();
    await q.click(".grid-launch");
    await q.evaluate(go=>go.forEach((pose,i)=>Object.assign(rigs[i],pose)),go);
    await q.waitForFunction(()=>rig.state?.phase==="running");await q.waitForTimeout(400);
    const [moved,eager,sofa,same]=await q.evaluate(()=>rig.inputs);
    for(const [name,v] of Object.entries({moved,sofa,same}))assert(v.steer===0&&v.gas===0,name+" "+JSON.stringify(v));
    assert(eager.gas>.6,"an early push on the gas stays a push: "+JSON.stringify(eager));
    await q.close();
    console.log("Two different grips, late pickup, sustained steering, pedal isolation and inverted warning passed.");
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
