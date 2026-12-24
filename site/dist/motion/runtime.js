/* PassportGame client: v1, and v2, which keeps every v1 call. The native wrapper owns BLE, media suspension and
 * WebView destruction. This scope owns only work started by the game itself.
 * Never replace global timers: the bridge has its own promises and timeouts. */
(() => {
  "use strict";
  if(window.MotionRuntime)return;
  const tasks=new Map(),clients=new Set(),unsub=[];
  let seq=0,phase="boot",sdk=null,ready=false,painted=false;
  const now=()=>performance.now();
  // A native wrapper suspends sound itself. In the web arcade nobody does, so
  // remember what this game started and silence it under the main menu.
  const sounds=new Set(),muted=[];
  let waking=0;
  if(window.HTMLMediaElement){
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){sounds.add(this);return play.call(this);};
  }
  for(const name of ["AudioContext","webkitAudioContext"]){
    const Base=window[name];
    if(Base)window[name]=class extends Base{constructor(...args){super(...args);sounds.add(this);}};
  }
  function hush(){
    for(const sound of sounds){
      if(typeof sound.suspend==="function"){
        if(sound.state==="closed")sounds.delete(sound);
        else if(sound.state==="running"){sound.suspend().catch(()=>{});muted.push(()=>sound.resume().catch(()=>{}));}
      }else if(!sound.paused){sound.pause();muted.push(()=>sound.play().catch(()=>{}));}
    }
  }
  function stop(t){
    if(t.frame)window.cancelAnimationFrame(t.handle);
    else window.clearTimeout(t.handle);
    t.handle=null;
  }
  function cancel(id){
    const t=tasks.get(id);
    if(t){stop(t);tasks.delete(id);}
  }
  function arm(t){
    if(phase==="paused"||phase==="exited"||t.handle!=null)return;
    t.due=now()+t.left;
    const run=stamp=>{
      t.handle=null;
      if(phase==="exited"||phase==="paused"||!tasks.has(t.id))return;
      if(t.repeat){t.left=t.period;arm(t);}
      else tasks.delete(t.id);
      if(t.frame)t.fn(stamp);else t.fn(...t.args);
    };
    t.handle=t.frame?window.requestAnimationFrame(run):window.setTimeout(run,t.left);
  }
  function schedule(frame,repeat,fn,period=0,args=[]){
    if(phase==="exited")return 0;
    const t={id:++seq,frame,repeat,fn,period,args,left:period,handle:null};
    tasks.set(t.id,t);arm(t);return t.id;
  }
  function safe(fn){
    try { fn?.(); } catch(e){ console.warn("Game lifecycle",e); }
  }
  function notify(key){
    for(const client of clients)safe(()=>client[key]?.());
  }
  function signalReady(){
    if(!ready&&painted&&sdk&&phase!=="exited"){
      ready=true;safe(()=>sdk.ready());
    }
  }
  function change(event){
    if(phase==="exited")return;
    if(event==="exit"){
      phase="exited";
      for(const t of tasks.values())stop(t);
      tasks.clear();
      notify("exit");clients.clear();
      for(const off of unsub.splice(0))safe(off);
    }else if(event==="pause"){
      if(phase==="paused")return;
      phase="paused";
      const at=now();
      for(const t of tasks.values()){
        t.left=Math.max(0,t.due-at);
        stop(t);
      }
      notify("pause");
    }else{
      const resume=phase==="paused";
      if(phase!=="active"){
        phase="active";
        notify(resume?"resume":"enter");
        if(resume)for(const t of tasks.values())arm(t);
      }
      signalReady();
    }
  }
  const runtime=window.MotionRuntime={
    get phase(){return phase;},
    get hosted(){return !!sdk;},
    get running(){return phase!=="paused"&&phase!=="exited";},
    // Controllers may speak again slightly before the picture moves.
    get listening(){return phase!=="exited"&&(phase!=="paused"||!!waking);},
    get pending(){return tasks.size;},
    requestAnimationFrame:fn=>schedule(true,false,fn),
    cancelAnimationFrame:cancel,
    setTimeout:(fn,ms,...args)=>schedule(false,false,fn,ms,args),
    setInterval:(fn,ms,...args)=>schedule(false,true,fn,ms,args),
    clearInterval:cancel,clearTimeout:cancel,
    manage(client){
      if(phase==="exited"){safe(()=>client.exit?.());return ()=>{};}
      clients.add(client);
      if(phase==="paused")safe(()=>client.pause?.());
      else if(phase==="active")safe(()=>client.enter?.());
      return ()=>clients.delete(client);
    },
    // The arcade's main menu opens over a running game. Freeze it like a hosted
    // app. Resuming first hands the pads back, then lets the picture move, so a
    // game never wakes to a missing controller.
    pause(){
      if(sdk||phase==="exited")return false;
      window.clearTimeout(waking);waking=0;
      if(phase!=="paused")change("pause");
      hush();
      return true;
    },
    resume(){
      if(sdk||phase!=="paused"||waking)return;
      notify("wake");
      waking=window.setTimeout(()=>{
        waking=0;
        for(const on of muted.splice(0))safe(on);
        change("resume");
      },380);
    },
    closeAudio(context){
      if(context&&context.state!=="closed")safe(()=>context.close().catch(()=>{}));
    },
    exit(){
      if(!sdk||phase==="exited")return false;
      try{sdk.exit();}finally{change("exit");}
      return true;
    }
  };
  // The iOS script runs at document start. Android may inject after parsing.
  const events=["enter","pause","resume","exit"];
  function connect(){
    const host=window.PassportGame;
    if(sdk||!host||phase==="exited"||!["1","2"].includes(String(host.version).split(".")[0]))return;
    sdk=host;
    for(const event of events){
      const key="on"+event[0].toUpperCase()+event.slice(1);
      if(typeof host[key]==="function")unsub.push(host[key](()=>change(event)));
    }
    const state=host.getEnv?.().phase;
    if(state==="paused")change("pause");
    if(state==="active")change("enter");
    if(state==="exited")change("exit");
    signalReady();
  }
  for(const name of events){
    const handler=()=>{connect();if(sdk)change(name);};
    window.addEventListener("passport:"+name,handler);
    unsub.push(()=>window.removeEventListener("passport:"+name,handler));
  }
  connect();
  window.addEventListener("DOMContentLoaded",()=>{
    connect();
    runtime.requestAnimationFrame(()=>runtime.requestAnimationFrame(()=>{
      painted=true;connect();signalReady();
    }));
  },{once:true});
  window.addEventListener("load",connect,{once:true});
  window.addEventListener("pagehide",e=>{
    if(!e.persisted&&sdk)change("exit");
  });
  document.addEventListener("click",e=>{
    if(!sdk||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey)return;
    if(e.target.closest?.("a[data-zone-home],a.play-brand")){
      e.preventDefault();runtime.exit();
    }
  },true);
})();