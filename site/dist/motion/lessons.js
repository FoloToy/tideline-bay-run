/* Local films are not fetched until the player asks. The same Blender frames
 * drive practice at the speed of each player, independent of the video. */
(() => {
  "use strict";
  const isEn = !!window.MotionI18n?.isEn;
  const T = (zh,en) => isEn ? en : zh;
  const prefix = new URL("lessons/", document.currentScript.src || document.baseURI);
  const file = name => new URL(name,prefix).href;
  const game = document.body.dataset.game;
  function lessonAsset(name, id) {
    const src = file(name);
    // These media URLs are created after the HTML build. Keep the
    // embedded offline files intact, and refresh each game's web cache.
    const version = MotionGames.byId(id)?.updatedAt;
    return version && /^https?:/.test(src) ? src + "?v=" + version : src;
  }
  const dialog = document.createElement("dialog");
  dialog.id="motion-lesson";
  dialog.setAttribute("aria-labelledby","motion-lesson-title");
  dialog.innerHTML='<div class="lesson-top"><strong id="motion-lesson-title"></strong><button type="button" id="close-lesson">×</button></div><video playsinline controls preload="none" id="lesson-movie"></video><p role="status" hidden></p>';
  document.body.append(dialog);
  const video=dialog.querySelector("video"), status=dialog.querySelector("p");
  const close=dialog.querySelector("button");
  close.setAttribute("aria-label",T("关闭教学视频","Close tutorial"));
  close.onclick=()=>dialog.close();
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
  dialog.addEventListener("close",()=>{
    video.pause();
    video.removeAttribute("src");
    video.load();
  });
  video.onerror=()=>{if(dialog.open && video.hasAttribute("src"))status.hidden=false;};
  window.MotionRuntime?.manage({pause(){video.pause();},exit(){if(dialog.open)dialog.close();}});
  function play(id) {
    if(dialog.open)return;
    dialog.querySelector("strong").textContent=T("观看教学视频","Watch tutorial")+"  /  "+MotionGames.byId(id).title;
    status.hidden=true;
    status.textContent=T("视频暂时无法播放。关闭后可以直接进入动作练习。","Video unavailable. Close to try the interactive practice.");
    video.src=lessonAsset(id+(isEn?"-en":"")+".mp4",id);
    dialog.showModal();
    video.play().catch(()=>{ /* native controls remain available */ });
  }
  function button(id,b) {
    b.type="button";
    b.classList.add("lesson-trigger");
    b.setAttribute("aria-haspopup","dialog");
    b.textContent=T("观看教学视频","Watch tutorial");
    b.onclick=()=>play(id);
    return b;
  }
  if(game && document.getElementById("watch-lesson"))button(game,document.getElementById("watch-lesson"));
  const frames={grip:12,left:15,right:15,down:16,up:16,item:8,rod:21,"rod-side":21,reel:30,forehand:16,backhand:16,drop:12,fast:16};
  function mount(host,key,label) {
    const name=key==="center"?"grip":key;
    const n=frames[name];
    if(!n)return;
    const art=document.createElement("div");
    art.className="lesson-pose";
    art.dataset.motion=name;
    art.setAttribute("role","img");art.setAttribute("aria-label",label);
    const actor=document.createElement("span");
    actor.style.backgroundImage='url("'+lessonAsset(name+".webp",game)+'")';
    actor.style.backgroundSize="400% "+Math.ceil(n/4)*100+"%";
    art.append(actor);
    host.replaceChildren(art);
    let index=-1;
    return value=>{
      const i=Math.max(0,Math.min(n-1,Math.round(value*(n-1))));
      if(i===index)return;
      index=i;
      actor.style.backgroundPosition=(i%4)*100/3+"% "+Math.floor(i/4)*100/(Math.ceil(n/4)-1)+"%";
    };
  }
  function demo(host,key,label) {
    if(host.dataset.clip===key)return;
    host.dataset.clip=key;
    const name=({neutral:"rod",lift:"rod",cast:"rod",strike:"rod"})[key]||key;
    const draw=mount(host,name,label);
    if(!draw)return;
    const node=host.firstChild, start=performance.now(), clock=window.MotionRuntime||window;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
    function animate(now){
      if(!node.isConnected || host.hidden || host.closest("dialog:not([open])")){
        if(host.firstChild===node)delete host.dataset.clip;
        return;
      }
      const t=((now-start)/(key==="reel"?1300:2400))%1;
      const forward=key==="fast"||key==="strike"?.14:.32;
      const value=key==="neutral"?0:reduced?1:key==="reel"?t:key==="cast"?
        ease((t-.08)/.38)-ease((t-.52)/.13):ease((t-.07)/forward)-ease((t-.68)/.27);
      draw(value);
      if(!reduced && key!=="neutral")clock.requestAnimationFrame(animate);
    }
    animate(start);
  }
  window.MotionLessons={button,play,mount,demo,get open(){return dialog.open;}};
})();
