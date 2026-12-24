// Four real protocol subscriptions, two game capacities and one header.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const checkContrast=require("./controller-ui.cjs");
const {serve,mockPad}=require("./zone-browser.cjs");
(async()=>{
  const server=await serve(),base="http://127.0.0.1:"+server.address().port;
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]});
  try {
    const p=await b.newPage({viewport:{width:1280,height:850}});
    p.setDefaultTimeout(6000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript(mockPad);
    await p.goto(base+"/motion/?lang=zh");
    const hall=i=>p.locator('[data-seat-card="'+i+'"]');
    const action=i=>p.locator('[data-seat-action="'+i+'"]');
    const select=i=>p.evaluate(i=>window.nextPad=i===1?pad:others[i-2],i);
    const capture=async name=>{if(process.env.MAGIC_QA)await p.screenshot({path:path.join(process.env.MAGIC_QA,name+".jpg")});};
    const status=()=>p.evaluate(()=>[pad,...others].map(d=>d.gatt.connected));
    assert.equal(await p.locator("[data-seat-card]").count(),4);
    assert.equal(await p.locator(".header-actions :is(#ap-motion-lang-btn,.language-switch):visible").count(),1);
    // P1 runs the menus: the first pad is P1 whichever card was clicked.
    await select(1);await hall(2).click();
    await hall(1).filter({hasText:/Passport-/}).waitFor();
    assert.deepEqual(await status(),[true,false,false,false]);
    // One pad cannot hold two seats.
    await hall(2).click();
    await hall(2).filter({hasText:/已分配|已占用/}).waitFor();
    assert.deepEqual(await status(),[true,false,false,false]);
    for(const i of [3,2,4]){
      await select(i);await hall(i).click();
      await hall(i).filter({hasText:/Passport-/}).waitFor();
    }
    assert.deepEqual(await status(),[true,true,true,true]);
    assert.match(await p.locator("#connect").innerText(),/4.*4/);
    await capture("seats-hall");
    await p.locator(".card[data-game=badminton]").click();
    const game=p.frameLocator("iframe");
    await game.locator("#slot3.ready").waitFor();
    for(const theme of ["light","dark","light"]){
      await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      const bar=p.locator(".zone-bar");
      await bar.evaluate(async el=>{
        getComputedStyle(el).backgroundColor;
        await Promise.all(el.getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})));
      });
      const issues=await bar.evaluate(checkContrast);
      assert.deepEqual(issues,[],JSON.stringify({theme,issues}));
    }
    // Between matches the pads stream, so a held middle key can open the arcade's menu.
    assert.deepEqual(await p.evaluate(()=>[pad,...others].map(d=>[d.mode,d.subscriptions])),[[3,1],[3,1],[3,1],[3,1]]);
    await p.click("#connect");
    await action(4).click();
    await game.locator("#slot3.ready").waitFor({state:"hidden"});
    assert.deepEqual(await status(),[true,true,true,false]);
    await select(4);
    await action(4).click();
    await game.locator("#slot3.ready").waitFor();
    await p.click("[data-seat-close]");
    await p.click("#tabs [data-game=fishing]");
    await game.locator("#rod-device").filter({hasText:"A12B"}).waitFor();
    await p.click("#connect");
    await p.locator('[data-seat-row="3"]').filter({hasText:/待用/}).waitFor();
    await capture("seats-manager");
    const fishing=p.frames().find(f=>f.url().includes("/fishing/"));
    assert.equal(await fishing.evaluate(()=>Lakeside.mode),"dual");
    await action(2).click();
    await fishing.waitForFunction(()=>Lakeside.pads.reel.phase==="idle");
    // Rejoin from the toolbar while using a single rod. The existing rod
    // must remain connected and the new seat should wind at once.
    await fishing.evaluate(()=>Lakeside.setMode("single"));
    await select(2);
    await action(2).click();
    await fishing.waitForFunction(()=>Lakeside.pads.reel.phase==="paired");
    assert.equal(await fishing.evaluate(()=>Lakeside.mode),"dual");
    assert.deepEqual(await status(),[true,true,true,true]);
    await action(1).click();
    await p.waitForTimeout(200);
    assert.deepEqual(await status(),[false,true,true,true]);
    // Out of reach: it stays lost until it can be opened again.
    await p.evaluate(()=>{window.near=others[1].gatt.connect;others[1].gatt.connect=()=>Promise.reject(Error("out of reach"));others[1].gatt.disconnect();});
    await action(3).filter({hasText:"连接"}).waitFor();
    await p.click("[data-seat-close]");
    await p.click("#back");
    await hall(2).filter({hasText:"B123"}).waitFor();
    await hall(4).filter({hasText:"D789"}).waitFor();
    assert.deepEqual(await status(),[false,true,false,true]);
    await p.setViewportSize({width:360,height:740});
    await capture("seats-mobile");
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.click("#connect");await p.click("[data-seats-clear]");
    assert.deepEqual(await status(),[false,false,false,false]);
    await p.evaluate(()=>{others[1].gatt.connect=near;});await p.waitForTimeout(2600);
    assert.deepEqual(await status(),[false,false,false,false],"nobody walks back in after everyone was let go");
    await select(1);await hall(1).click();
    await hall(1).filter({hasText:/Passport-/}).waitFor();
    // An old GATT call can resolve after its chooser has timed out. It
    // must not create a ghost connection or take ownership of a new seat.
    await p.evaluate(()=>{
      window.originalTimeout=window.setTimeout;
      window.setTimeout=(fn,ms,...a)=>originalTimeout(fn,ms===22000?80:ms,...a);
      window.slow=others[0];
      window.connectNow=slow.gatt.connect;
      slow.gatt.connect=()=>new Promise(resolve=>window.completeSlow=()=>resolve(connectNow()));
    });
    await select(2);
    await hall(2).click();
    await p.locator('[data-seat-card="2"][data-status="error"]').waitFor();
    await p.evaluate(()=>{window.setTimeout=originalTimeout;slow.gatt.connect=connectNow;completeSlow();});
    assert.deepEqual(await status(),[true,false,false,false]);
    await hall(2).click();
    await hall(2).filter({hasText:"B123"}).waitFor();
    assert.deepEqual(await status(),[true,true,false,false]);
    await p.click("#connect");await p.click("[data-seats-clear]");
    assert.deepEqual(errors,[]);
    console.log("First pad is P1, duplicate prevention, four seats, single disconnect, rejoin in play, idle seats, physical drop and disconnect all passed.");
  }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
