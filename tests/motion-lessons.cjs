/* Run on localhost only, without real controllers. Check the video, its layout
   with the launch controls, its steps, localization and the return to the same lobby. */
const {chromium}=require("playwright");
const {visitAcademy}=require("./magic-entry.cjs");
const assert=require("node:assert/strict");
const base=process.env.ARCADE_URL||"http://127.0.0.1:8916/";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--enable-unsafe-swiftshader"]});
  try{
    for(const [id,start] of [["race","go"],["badminton","play"],["fishing","start"],["magic","academy-start"]]){
      for(const lang of ["zh","en"]){
        const p=await browser.newPage({viewport:{width:1280,height:760}});
        p.setDefaultTimeout(15000);
        const errors=[];
        p.on("pageerror",err=>errors.push(err.message));
        if(id==="magic")await visitAcademy(p,base+(id==="race"?"":id+"/")+"?lang="+lang);
        else await p.goto(base+(id==="race"?"":id+"/")+"?lang="+lang);
        const t=p.locator("#watch-lesson");
        assert(await t.count(),id+" needs a lesson");
        assert.match(await t.innerText(),lang==="zh"?/观看教学视频/:/Watch tutorial/);
        assert(!await p.evaluate(()=>!!document.querySelector("#lesson-movie")?.currentSrc));
        if(id==="fishing")await p.click('button[data-mode="keyboard"]');
        for(const width of [1280,390]){
          await p.setViewportSize({width,height:width===390?844:760});
          const [a,b]=await Promise.all([t.boundingBox(),p.locator("#"+start).boundingBox()]);
          assert(a && b && a.x>=0 && a.x+a.width<=b.x+1 && Math.abs(a.y-b.y)<10 && b.x+b.width<width+2,JSON.stringify({id,lang,width,a,b}));
          if(process.env.LESSON_QA && lang==="zh")await p.screenshot({path:process.env.LESSON_QA+"/"+id+"-"+width+".jpg",fullPage:true});
        }
        if(id==="magic"){
          assert(await p.locator("#btn-connect-wand").isVisible(),"quick pairing stays available");
          await p.click("#academy-start");
          assert(await p.locator("#assembly").isVisible());
          await p.keyboard.press("Escape");
          await p.waitForSelector("#assembly",{state:"hidden"});
        }
        await t.click();
        await p.waitForFunction(()=>document.querySelector("#lesson-movie").currentTime>.18);
        if (id==="magic") assert.match(await p.innerText("#motion-lesson-title"),
          lang==="en" ? /Folo Academy of Magic/ : /Folo 魔法学院/);
        const [seconds,file]=await p.evaluate(()=>{const v=document.querySelector("#lesson-movie");return [v.duration,v.currentSrc]});
        const url=new URL(file);
        assert(seconds>8&&seconds<20&&url.pathname.endsWith("/motion/hands/"+id+(lang==="en"?"-en":"")+".mp4"));
        // The steps add up to the film, the running one is marked, and a press goes there.
        const steps=p.locator("#motion-lesson .lesson-moves button"), last=await steps.count()-1;
        assert(last>1);
        await steps.nth(last).click();
        await p.waitForFunction(()=>document.querySelector("#motion-lesson .lesson-moves li:last-child button").getAttribute("aria-pressed")==="true");
        assert(await p.evaluate(()=>{const v=document.querySelector("#lesson-movie");return v.muted&&v.loop&&v.currentTime>v.duration*.55;}));
        const version=await p.evaluate(id=>String(MotionGames.byId(id).updatedAt),id);
        assert.equal(url.searchParams.get("v"),version,"bypass last release's cached lesson");
        if(id==="fishing"){
          const reel=await p.evaluate(()=>{
            const host=document.createElement("div");
            MotionLessons.mount(host,"reel","test")(.25);
            return host.querySelector("span").style.backgroundImage;
          });
          assert(reel.includes("reel"+(lang==="en"?"-en":"")+".webp?v="+version),reel);
        }
        await p.click("#close-lesson");
        await p.waitForFunction(()=>document.querySelector("#lesson-movie").paused);
        assert(await t.isVisible());
        assert.deepEqual(errors,[]);
        console.log(id,lang,Math.round(seconds)+"s", "video playback and desktop/mobile launch layout passed");
        await p.close();
      }
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
