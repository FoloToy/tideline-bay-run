const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const mock=require('./race-pad-mock.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:1150,height:760},reducedMotion:'reduce'}),errors=[]; await p.addInitScript(()=>{window.__AP_LANG="zh";});
  const button=name=>p.getByRole('button',{name,exact:true}),heading=name=>p.getByRole('heading',{name,exact:true});
  p.on('pageerror',e=>errors.push(e.message));await p.context().setOffline(true);await p.addInitScript(mock);
  await p.goto(pathToFileURL(resolve(process.argv[2]||join(__dirname,'../site/dist/index.html'))).href);
  assert(await p.locator('#practice').isVisible());
  await p.locator('#driving-school').click();await heading('驾驶练习与调校').waitFor();
  async function launch(){
    await heading('发车准备区').waitFor();
    await p.locator('#sheet .grid-seat[data-slot="1"] [data-action="ready"]').click();
    await p.locator('#sheet .grid-launch').click();
    await p.waitForFunction(()=>rig.state?.cars.length===6);
  }
  for(const [name,pose] of [['握法','center'],['左转','left'],['右转','right'],['加速','up'],['刹车','down']]){
    await button(name).click();assert.equal(await p.locator('.pose-art').getAttribute('data-pose'),pose);
    const motion=pose==="center"?"grip":pose;
    const model=p.locator(".pose-art .lesson-pose");
    assert.equal(await model.getAttribute("data-motion"),motion);
    assert(await model.locator("span").evaluate(async el=>{
      const img=new Image();
      img.src=getComputedStyle(el).backgroundImage.slice(5,-2);
      await img.decode();
      return img.naturalWidth===1600 && img.naturalHeight>=576;
    }));
  }
  await button('握法').click();
  await p.evaluate(()=>{
    const driver=BayDrivers.current();
    driver.controls['pad:test:2-landscape']={seen:true,profile:DriveTuning.baseline(true)};
    driver.settings.steer=1.05;BayDrivers.save();
  });
  await p.evaluate(()=>{rig.dual=true;rig.angle=90;rig.pitch=0;});
  await p.evaluate(()=>{
    window.coaching=[];
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      if(this.src.includes('/calibration/zh/'))coaching.push(this.src.split('/').pop());
      return play.apply(this,args);
    };
  });
  await button('连接手柄并校准').click();
  await p.waitForFunction(()=>rig.mode===2);
  await p.evaluate(()=>{window.testTimer=setInterval(rig.drive,40);});
  const poses=[['竖起手柄','center',90,0],['左手那侧压低','left',66,-90],['右手那侧压低','right',66,90],['前压上边加速','up',70,0],['回拉上边刹车','down',70,180]];
  for(const [title,pose,roll,pitch] of poses){
    await heading(title).waitFor();
    assert.equal(await p.locator('.pose-art').getAttribute('data-pose'),pose);
    await p.evaluate(([a,b])=>{rig.angle=a;rig.pitch=b;},[roll,pitch]);
    if(process.env.BAY_QA_DIR)await p.locator('#sheet').screenshot({path:join(process.env.BAY_QA_DIR,'pose-'+pose+'.png'),timeout:5000});
  }
  await heading('校准完成').waitFor();
  assert.deepEqual(await p.evaluate(()=>coaching),['center','left','right','up','down','ready'].map(x=>x+'.mp3'));
  assert.equal(await p.getByRole('slider',{name:'转向灵敏度'}).inputValue(),'1.05');
  assert(await p.evaluate(()=>BayDrivers.current().controls['pad:test:2-wheel-v1'].profile.dual));
  await p.getByRole('slider',{name:'转向灵敏度'}).fill('1.15');
  if(process.env.BAY_QA_DIR)await p.screenshot({path:join(process.env.BAY_QA_DIR,'tuning.jpg')});
  await button('单车练习 20 秒').click();await p.waitForFunction(()=>rig.state?.phase==='running');
  assert.equal(await p.evaluate(()=>rig.state.cars.length),1);
  for(const [a,b,axis,sign] of [[66,-90,'steer',-1],[66,90,'steer',1],[70,0,'throttle',1],[70,180,'throttle',-1]]){
    await p.evaluate(([a,b])=>{rig.angle=a;rig.pitch=b;},[a,b]);
    await p.waitForFunction(([axis,sign])=>rig[axis]*sign>.80&&Math.abs(rig[axis==='steer'?'throttle':'steer'])<.05,[axis,sign]);
  }
  await p.evaluate(()=>{rig.angle=90;rig.pitch=0;});await p.waitForFunction(()=>rig.steer===0&&rig.throttle===0);
  await heading('练习小结').waitFor({timeout:90000});await button('查看调试摘要').click();
  const report=await p.getByRole('textbox',{name:'调试摘要'}).inputValue();
  assert.match(report,/1.5 双轴手柄/);assert.match(report,/实测前压/);assert.match(report,/校准舒适幅度/);assert(!report.includes('Tideline-TEST'));
  await button('返回').click();await button('开始正式比赛').click();await launch();
  await p.locator('#pause').click();await button('返回车库').click();
  await p.reload();await p.locator('#connect').click();await p.evaluate(()=>{rig.dual=true;});
  await button('配对手柄').click();await p.waitForFunction(()=>rig.mode===2);await p.locator('#close').click();
  await p.locator('#go').click();await launch();
  await p.locator('#pause').click();await button('返回车库').click();
  await p.locator('#driver-list').selectOption('new');await p.getByRole('textbox',{name:'车手名称'}).fill('第二位');
  await button('保存车手').click();await p.locator('#driving-school').click();await heading('驾驶练习与调校').waitFor();
  await button('开始姿势校准').click();await p.evaluate(()=>rig.disconnect());await heading('驾驶练习与调校').waitFor();
  await button('键盘 / 触屏单车练习').click();await p.waitForFunction(()=>rig.state?.phase==='running');
  await p.keyboard.down('w');await p.waitForFunction(()=>rig.throttle===1);await p.keyboard.up('w');
  await p.keyboard.down('s');await p.waitForFunction(()=>rig.throttle===-1);await p.keyboard.up('s');
  await button('结束练习').click();await heading('练习小结').waitFor();
  assert.deepEqual(errors,[]);console.log('PASS dual BLE negotiation, five real-time poses, four motion directions, solo practice, timer, report, driver persistence, second driver, disconnect and keyboard pedals.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
