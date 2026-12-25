// Serve site/dist on ARCADE_URL and run with Playwright + Chromium.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.ARCADE_URL||'http://127.0.0.1:8916/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
  try{
    for(const lang of ['en','zh']){
      const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(l=>window.__AP_LANG=l,lang);
      await page.goto(new URL('fishing/index.html?lang='+lang,base).href);
      const setup=page.locator('#setup[open]');
      await setup.waitFor();
      assert(await page.locator('#connect-rod').isVisible());
      assert(await page.locator('#start').isHidden());
      assert.equal((await page.locator('#connect-rod').innerText()).includes('Connect P1'),lang==='en');
      for(const [width,height] of [[320,568],[430,932],[844,390],[667,375],[390,844]]){
        await page.setViewportSize({width,height});
        await page.waitForFunction(w=>Math.round(visualViewport.width)===w,width);
        const bounds=await page.evaluate(()=>{
          const d=document.getElementById('setup'),c=document.getElementById('connect-rod');
          const r=c.getBoundingClientRect();
          return [innerWidth,document.documentElement.scrollWidth,d.scrollWidth-d.clientWidth,r.y,r.bottom,r.right,
            document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===c];
        });
        assert(bounds[0]===width && bounds[1]===width && bounds[2]<=1 &&
          bounds[3]>=0 && bounds[4]<=height && bounds[5]<=width && bounds[6],
          JSON.stringify({lang,width,height,bounds}));
      }
      const checkHands=async skin=>{
        await page.waitForFunction(id=>window.Lakeside?.scene.hands.skin===id &&
          document.querySelector('#hand-skins input:checked')?.value===id,skin);
        const cover=page.locator('.tide-poster > img');
        await cover.evaluate(img=>img.decode());
        assert.equal((await cover.getAttribute('src')).endsWith('manicure-cover.jpg'),skin==='manicure');
      };
      await checkHands('gloves');
      await setup.locator('label:has(input[value="manicure"])').tap();
      await checkHands('manicure');
      await page.reload();
      await setup.waitFor();
      await checkHands('manicure');
      await setup.locator('label:has(input[value="gloves"])').tap();
      await checkHands('gloves');
      if(lang==='en'){
        const checkSetup=async()=>{
          const labels=await setup.evaluate(d=>[d.innerText,...Array.from(d.querySelectorAll('select:not([hidden]) option'),o=>o.textContent)]);
          assert.doesNotMatch(labels.join(' '),/[\u4e00-\u9fff]/);
        };
        for(const mode of ['single','keyboard']){
          await page.locator('[data-mode="'+mode+'"]').tap();
          await checkSetup();
        }
        await page.locator('#more-settings').tap();
        await checkSetup();
        await page.selectOption('#fishing-method','lure');
        for(const value of await page.locator('#lure-choice option').evaluateAll(options=>options.map(o=>o.value))){
          await page.selectOption('#lure-choice',value);
          await checkSetup();
        }
        await page.selectOption('#fishing-method','float');
        await page.locator('#more-settings').tap();
      } else await page.locator('[data-mode="keyboard"]').tap();
      assert.equal((await page.locator('#start').innerText()).includes('Start fishing'),lang==='en');
      await page.locator('#start').tap({timeout:4500});
      await setup.waitFor({state:'hidden'});
      assert.equal(await page.locator('[data-graphics]').count(), 0);
      await page.locator('#hud-toggle').tap({timeout:4500});
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(lang,'5 viewports and touch controls passed');
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
