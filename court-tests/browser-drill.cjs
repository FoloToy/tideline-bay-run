/* Swing drill: forehand, backhand on the other side, a light drop and a fast swing,
   each counted only when the detected swing fits; the pad screen follows each step. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),{mockBluetooth}=require('./browser-duel.cjs');
async function run(){
 const file=path.resolve(process.argv[2]||'site/dist/badminton/index.html');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:1100,height:760}}),errors=[]; await p.addInitScript(()=>{window.__AP_LANG="zh";});
  p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(mockBluetooth);
  await p.goto(pathToFileURL(file).href);
  await p.locator('#court-drill').click();await p.getByRole('heading',{name:'连接 P1 手柄'}).waitFor();
  assert(await p.locator('.pair-tools').getByRole('link',{name:'安装手柄固件'}).isVisible());
  await p.locator('#sheet-content').getByRole('link',{name:/安装手柄固件/}).click();
  const guide=p.locator('dialog.pad-setup');await guide.waitFor();
  assert.match(await guide.locator('.ps-lead').textContent(),/潮汐羽球/);
  if(process.env.COURT_QA)await p.screenshot({path:path.join(process.env.COURT_QA,'badminton-setup.png')});
  await guide.getByRole('button',{name:'去连接手柄'}).click();
  await p.getByRole('heading',{name:'P1 已准备'}).waitFor();
  await p.locator('#sheet-content').getByRole('button',{name:'挥拍练习'}).click();
  await p.getByRole('heading',{name:'P1 挥拍练习'}).waitFor();
  const live=p.locator('#drill-live'),now=p.locator('.drill-steps li[data-state=now] b');
  const swing=async(speed,aim)=>{await p.evaluate(([s,a])=>rig.devices.A001.swing(s,a),[speed,aim]);await p.waitForTimeout(30);};
  assert.equal(await now.textContent(),'正手挥拍');
  await swing(150,200);assert.match(await live.textContent(),/再用力/);
  await swing(300,200);await swing(320,210);
  assert.equal(await now.textContent(),'反手挥拍');
  await swing(300,210);assert.match(await live.textContent(),/另一侧/);
  await swing(300,40);await swing(330,30);
  assert.equal(await now.textContent(),'轻挥吊球');
  await swing(700,127);assert.match(await live.textContent(),/放轻/);
  await swing(150,127);await swing(160,127);
  assert.equal(await now.textContent(),'加速快挥');
  const lcd=await p.evaluate(()=>rig.devices.A001.frames.at(-1));
  assert.deepEqual(lcd,['P1 挥拍练习','加速快挥 0/2','现在挥拍']);
  await swing(300,127);assert.match(await live.textContent(),/再快一点/);
  await swing(700,127);await swing(900,127);
  await p.waitForFunction(()=>document.querySelector('#sheet-content > p').textContent.includes('练习完成'));
  assert.equal(await p.locator('.drill-steps li[data-state=done]').count(),4);
  assert(await p.locator('#sheet-content').getByRole('button',{name:'开始比赛'}).isVisible());
  assert(await p.locator('[data-lcd=skipDrill]').isHidden());
  await p.waitForTimeout(1200);
  if(process.env.COURT_QA)await p.screenshot({path:path.join(process.env.COURT_QA,'badminton-drill.png')});
  const frames=await p.evaluate(()=>rig.devices.A001.frames);
  for(const frame of frames)for(const line of frame)assert(Buffer.byteLength(line)<=18,line);
  assert.deepEqual(frames.at(-1),['P1 挥拍练习','练习完成','左右选 确认']);
  await p.evaluate(()=>{const d=rig.devices.A001;d.notify([3,1]);});
  await p.waitForFunction(()=>window.played||!document.querySelector('#court').hidden);
  assert.deepEqual(errors,[]);
  console.log('Swing drill: four guided steps, other-side backhand, drop and fast bands, pad screen and start passed.');
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
