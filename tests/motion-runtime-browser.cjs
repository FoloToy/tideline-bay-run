// Pass paths to local MotionPadBridge.swift and MotionPadBridge.kt source files.
// Run against actual injected JS without shipping either native app in this repo.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const base=process.env.ARCADE_URL||'http://127.0.0.1:8916/';
const out=process.env.MAGIC_QA;
function injection(path,platform,id){
  const source=fs.readFileSync(path,'utf8');
  const block=key=>{
    const start=source.indexOf(key);
    if(start<0)throw Error('Missing '+key);
    const body=source.slice(start).split('"""')[1];
    return platform==='ios'?body.replaceAll('\\\\','\\'):body;
  };
  const ios=platform==='ios';
  const runtime=block(ios?'static func gameRuntimeBootstrapJs':'fun gameRuntimeBootstrapJs')
    .replace(ios?'\\(quotedId)':'$quotedId',JSON.stringify(id))
    .replace(ios?'\\(quotedRegion)':'$quotedRegion','"cn"')
    .replace(ios?'\\(dynamicLiteral)':'$dynamicFlag','false');
  const ble=block(ios?'static func webBluetoothPolyfill':'val WEB_BLUETOOTH_POLYFILL')
    .replace('\\(initialConnectedJson)','[]');
  const adapt=block(ios?'static let mobileWebViewAdaptJs':'val MOBILE_WEBVIEW_ADAPT_JS');
  return {runtime,ble,adapt};
}
function nativeStub(platform){
  window.__AP_LANG='zh';
  const log=window.testLog={claims:[],release:0,disconnect:0,ready:0,quit:0,packets:0,frames:0,services:[]};
  const info={id:'test-pad-1',name:'Passport Motion Test'};
  const ack=(id,arg=true)=>queueMicrotask(()=>window.__apBleResolve(id,arg));
  const host=(action)=>{if(action==='gameReady')log.ready++;if(action==='gameExit')log.quit++;};
  const notify=a=>window.__apBleNotify(info.id,'97c10002-46f9-4b71-b6df-0c6cde4117a0',btoa(String.fromCharCode(...a)));
  function write(rid,addr,uuid,data){
    if(!uuid.startsWith('97c10003-'))throw Error('wrong write characteristic');
    ack(rid);
    log.packets++;
    const bytes=Array.from(atob(data),x=>x.charCodeAt(0));
    if(bytes[0]===1&&bytes[1]===1){
      if(bytes[2]===0){log.release++;return;}
      log.claims.push(bytes);
      setTimeout(()=>notify([1,1,bytes[2],43|(bytes[3]?16:0)]),9);
    }
  }
  const start=(rid,addr,uuid)=>{if(!uuid.startsWith('97c10002-'))throw Error('wrong notify characteristic');ack(rid);};
  if(platform==='android'){
    window.AndroidMotionPad={getConnectedDevicesJson:()=>'[]',requestDevice:rid=>ack(rid,info),connect:rid=>ack(rid),onGameEvent:host,
      startNotifications:start,write,disconnect:()=>log.disconnect++};
  }else{
    Object.defineProperty(window,'webkit',{value:{messageHandlers:{iosMotionPad:{postMessage(m){
      host(m.action);
      if(m.action==='requestDevice')ack(m.requestId,info);
      if(m.action==='connect')ack(m.requestId);
      if(m.action==='disconnect')log.disconnect++;
      if(m.action==='startNotifications')start(m.requestId,m.address,m.charUuid);
      if(m.action==='write')write(m.requestId,m.address,m.charUuid,m.data);
    }}}}});
  }
}
async function exercise(browser,id,platform,source){
 const {runtime,ble,adapt}=injection(source,platform,id);
 const p=await browser.newPage({viewport:platform==='ios'?{width:390,height:844}:{width:852,height:393},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.text().includes('Shader Error'))errors.push(m.text().slice(0,400));});
  p.setDefaultTimeout(12000);
  await p.route('**/api/**',r=>r.fulfill({json:{counts:[132,118,109,124]}}));
  await p.addInitScript({content:'('+nativeStub.toString()+')('+JSON.stringify(platform)+');\n'+runtime+'\n'+ble});
  const page=(id==='race'?'':id+'/')+'index.html';
  await p.goto(base+page+'?lang=zh');
  await p.evaluate(adapt);
  await p.evaluate(()=>document.documentElement.setAttribute('data-theme','light'));
  await p.evaluate(()=>__apGameLifecycle('enter'));
  // The race keeps its night scene and its own phone layout inside the apps; the other games take the app's.
  assert.deepEqual(await p.evaluate(()=>[document.documentElement.dataset.theme,document.documentElement.classList.contains('ap-mobile-app')]),id==='race'?['dark',false]:['light',true]);
  await p.waitForFunction(()=>window.testLog.ready===1);
  const check=await p.evaluate(()=>[PassportGame.getEnv().platform,MotionRuntime.phase,MotionRuntime.hosted,document.documentElement.scrollWidth-innerWidth]);
  assert.deepEqual(check.slice(0,3),[platform,'active',true]);
  assert.ok(check[3]<3,'horizontal overflow '+check[3]);
  if(out)await p.screenshot({path:out+'/'+platform+'-'+id+'.jpg',quality:90});
  await p.evaluate(id=>{
    const click=s=>document.querySelector(s).click();
    if(id==='badminton')click('#link0');
    if(id==='magic')click('#btn-connect-wand');
    if(id==='race'){click('#test-pad');Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='配对手柄').click();}
    if(id==='fishing'){click('[data-mode=single]');click('#connect-rod');}
    const draw=()=>{testLog.frames++;MotionRuntime.requestAnimationFrame(draw);};
    draw();
    const audio=new AudioContext();
    window.checkAudio=audio;
  },id);
  await p.waitForFunction(()=>testLog.claims.length>0);
  await p.waitForTimeout(230);
  if(id==='badminton')await p.evaluate(()=>{if(document.querySelector('#sheet').open)document.querySelector('#close').click();document.querySelector('#play').click();});
  if(id==='fishing'){
    await p.evaluate(async()=>{await Lakeside.mixer.start();window.checkOcean=Lakeside.mixer.context;});
    await p.waitForFunction(()=>window.checkOcean?.state==='running');
  }
  const start=await p.evaluate(()=>{__apGameLifecycle('pause');__apGameLifecycle('pause');return testLog.frames;});
  await p.waitForTimeout(250);
  assert.deepEqual(await p.evaluate(()=>[MotionRuntime.phase,testLog.frames,checkAudio.state]),['paused',start,'suspended']);
  if(id==='fishing')assert.equal(await p.evaluate(()=>checkOcean.state),'suspended');
  await p.evaluate(()=>__apGameLifecycle('resume'));
  await p.waitForFunction(n=>testLog.frames>n+1,start);
  assert.equal(await p.evaluate(()=>MotionRuntime.phase),'active');
  const end=await p.evaluate(game=>{
    if(game==='race'||game==='magic')document.querySelector('[data-zone-home]').click();
    else __apGameLifecycle('exit');
    __apGameLifecycle('exit');__apGameLifecycle('resume');
    return testLog.frames;
  },id);
  await p.waitForTimeout(370);
  const result=await p.evaluate(()=>[MotionRuntime.phase,MotionRuntime.pending,testLog.frames,testLog.release,testLog.disconnect,testLog.ready,testLog.quit,checkAudio.state]);
  assert.deepEqual(result,['exited',0,end,0,0,1,(id==='race'||id==='magic')?1:0,'closed']);
  if(id==='fishing')assert.equal(await p.evaluate(()=>checkOcean.state),'closed');
  assert.deepEqual(errors,[]);
  console.log('PASS',platform,id,'ready, GATT, pause/resume, exit, audio closed, BLE retained');
 }catch(e){
   console.log('FAIL',platform,id,e.message.slice(0,380),errors.slice(0,3),await p.evaluate(()=>[window.MotionRuntime?.phase,window.testLog]).catch(()=>false));
   process.exitCode=1;
 }finally{await p.close();}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{for(const [index,platform] of ['ios','android'].entries()){
  for(const id of ['magic','badminton','race','fishing'])if(!process.env.ONLY||process.env.ONLY.includes(id))await exercise(b,id,platform,process.argv[index+2]);
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
