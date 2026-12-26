// Verify the live host switch as well as direct pages in both color schemes.
const {chromium}=require("playwright");
const {visitAcademy}=require("./magic-entry.cjs");
const assert=require("node:assert/strict");
const path=require("node:path");
const checkContrast=require("./controller-ui.cjs");
const base=process.env.ARCADE_URL || "http://127.0.0.1:8916/";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname));
const art=process.env.MAGIC_QA;
const games={magic:".academy-desk",fishing:".tackle-panel",badminton:".match-desk",race:".build-pane"};
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]});
  try{
    for(const [id,selector] of Object.entries(games)){
      // The race lobby is a night scene (<html data-night>) and keeps its dark theme.
      const shown=theme=>id==="race"?"dark":theme;
      const p=await b.newPage({viewport:{width:1280,height:800}});
      const errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      const url=base+(id==="race"?"":id+"/")+"index.html?lang=zh";
      await p.route(base+"parent.html",r=>r.fulfill({contentType:"text/html",body:
        '<html data-theme="light"><body style="margin:0"><script>window.PassportZone={}</script><iframe style="border:none;width:100%;height:100%" src="'+url+'"></iframe>'}));
      await p.goto(base+"parent.html");
      const child=p.frameLocator("iframe"), panel=child.locator(selector);
      await panel.waitFor({timeout:8000});
      for(const theme of ["light","dark","light"]){
        await p.evaluate(v=>document.documentElement.dataset.theme=v,theme);
        await child.locator("html[data-theme="+shown(theme)+"]").waitFor({timeout:2000});
        const c=await panel.evaluate(node=>{
          const css=getComputedStyle(node);
          return [css.backgroundColor,css.color,css.colorScheme,document.documentElement.scrollWidth,innerWidth];
        });
        assert.equal(c[2],shown(theme), JSON.stringify([id,c]));
        assert.equal(parseInt(c[0].split("(")[1])>164,shown(theme)==="light",JSON.stringify([id,c]));
        assert.equal(parseInt(c[1].split("(")[1])<120,shown(theme)==="light",JSON.stringify([id,c]));
        assert(c[3]<=c[4]+2);
        if(art)await p.waitForTimeout(360);
        if(art)await p.screenshot({path:path.join(art,id+"-"+theme+".jpg"),quality:78});
      }
      await p.evaluate(()=>localStorage.setItem("passport:theme","system"));
      await p.emulateMedia({colorScheme:"dark"});
      if(id==="magic")await visitAcademy(p,url);
      else await p.goto(url);
      await p.locator("html[data-theme=dark]").waitFor({timeout:2200});
      await p.emulateMedia({colorScheme:"light"});
      await p.locator("html[data-theme="+shown("light")+"]").waitFor({timeout:2200});
      await p.setViewportSize({width:390,height:810});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
      if(id==="race"){
        // The phone apps write the light theme and their own page class, then add a phone stylesheet scoped to that class. The race keeps its night scene and layout.
        const look=()=>p.evaluate(()=>{
          const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.width,r.height].map(Math.round);};
          return {boxes:[".studio-stage","#model-en","#go"].map(box),ink:getComputedStyle(document.querySelector("#model-en")).color};
        });
        await p.waitForFunction(()=>!document.querySelector(".studio").getAnimations({subtree:true}).some(a=>a.playState==="running"&&Number.isFinite(a.effect.getComputedTiming().endTime)));
        const before=await look();
        await p.evaluate(()=>{
          const html=document.documentElement;html.classList.add("ap-mobile-app");html.setAttribute("data-theme","light");
          html.style.backgroundColor=document.body.style.backgroundColor="#f5f7f6";
          const style=document.createElement("style");style.id="app-look";
          style.textContent="html.ap-mobile-app .garage-grid{display:flex!important;flex-direction:column!important}html.ap-mobile-app .studio-stage{height:214px!important}html.ap-mobile-app .garage-launch{display:flex!important}";
          document.head.append(style);
        });
        await p.locator("html.in-app[data-theme=dark]").waitFor({timeout:2200});
        assert.deepEqual(await look(),before);
        assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),"rgb(5, 7, 10)");
        await p.evaluate(()=>{document.querySelector("#app-look").remove();document.documentElement.classList.remove("in-app");document.documentElement.style.backgroundColor=document.body.style.backgroundColor="";});
      }
      assert.deepEqual(errors,[]);
      console.log(id,"theme, contrast, mobile layout, host switch and system changes OK");
      for (const lang of ["zh","en"]) {
        if(lang==="en")await p.goto(url.replace("lang=zh","lang=en"));
        const link=p.locator(".play-tools .pad-setup-link").first();
        await link.waitFor({timeout:4500});
        assert.match(await link.innerText(),lang==="en"?/restore default firmware/i:/恢复默认固件/);
        await link.click({timeout:4500});
        const guide=p.locator("dialog.pad-setup");
        await guide.waitFor({timeout:2000});
        assert.match(await guide.innerText(),lang==="en"?/QR code[^]*Run full recovery[^]*Motion Pad/:/二维码[^]*执行完整恢复[^]*体感手柄/);
        for(const colorScheme of ["dark","light"]){
          await p.emulateMedia({colorScheme});
          await p.locator("html[data-theme="+shown(colorScheme)+"]").waitFor({timeout:2200});
          const issues=await guide.evaluate(checkContrast);
          assert.deepEqual(issues,[],JSON.stringify({id,lang,colorScheme,issues}));
          if(art)await p.screenshot({path:path.join(art,id+"-guide-"+lang+"-"+colorScheme+".jpg")});
        }
        await guide.locator(".ps-x").click();
      }
      assert.deepEqual(errors,[]);
      await p.close();
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
