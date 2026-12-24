/* The film is not fetched until the player asks. Every game shows the same gloves,
 * without sound, with the steps beside them. The same model's frames drive practice
 * at the speed of each player. */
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
  // Seconds, then what the hands do. The big screen shows the same film and the same words.
  const MOVES = {
    race: [[2.6,"横握，三颗键朝下","Hold it sideways, buttons down"],[2.6,"左手压低，向左转","Left hand down to turn left"],[2.6,"右手压低，向右转","Right hand down to turn right"],
      [2.6,"顶边往前压，加速","Push the top away to speed up"],[2.6,"顶边往回拉，刹车","Pull the top back to brake"],[2.4,"最左边的键，用道具","Leftmost button uses your item"]],
    badminton: [[2.6,"竖着握，像握球拍","Hold it upright like a racket"],[2.4,"正手，向前上方挥","Forehand: swing up and forward"],[2.4,"反手，手背带着挥","Backhand: lead with your knuckles"],
      [2.4,"轻轻一送，吊到网前","A soft push drops it at the net"],[2.4,"高点快挥，扣杀","A fast swing smashes"]],
    fishing: [[2.6,"侧着握，三颗键朝上","Hold it on edge, buttons on top"],[3,"抬起来，再向前甩竿","Lift it, then cast forward"],[2.6,"看到提示，马上扬竿","Lift the moment you see the cue"],
      [3,"第二只手柄画圈，摇轮收线","Circle a second controller to reel"]],
    magic: [[2.6,"竖着拿，像一根魔杖","Hold it upright like a wand"],[3,"按住上键画一笔，松开施法","Hold the top button, draw, let go"],[3,"换个方向，就是另一道咒语","Another direction, another spell"]]
  };
  const films = new URL("hands/", document.currentScript.src || document.baseURI);
  const dialog = document.createElement("dialog");
  dialog.id="motion-lesson";
  dialog.setAttribute("aria-labelledby","motion-lesson-title");
  dialog.innerHTML='<div class="lesson-top"><strong id="motion-lesson-title"></strong><button type="button" id="close-lesson">×</button></div><video playsinline muted loop preload="none" id="lesson-movie"></video><ol class="lesson-moves"></ol><p role="status" hidden></p>';
  document.body.append(dialog);
  const video=dialog.querySelector("video"), status=dialog.querySelector("p"), list=dialog.querySelector("ol");
  let spans=[];
  video.ontimeupdate=()=>{
    const at=spans.findIndex(([,to])=>video.currentTime<to);
    if(at>=0)[...list.children].forEach((li,i)=>li.firstChild.setAttribute("aria-pressed",String(i===at)));
  };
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
    let from=0;
    spans=(MOVES[id]||[]).map(([seconds])=>[from,from+=seconds]);
    list.replaceChildren(...(MOVES[id]||[]).map(([,zh,en],i)=>{
      const li=document.createElement("li"), step=document.createElement("button");
      step.type="button";step.textContent=T(zh,en);step.setAttribute("aria-pressed",String(!i));
      step.onclick=()=>{video.currentTime=spans[i][0]+.01;video.play().catch(()=>{});};
      li.append(step);return li;
    }));
    const src=new URL(id+(isEn?"-en":"")+".mp4",films).href, version=MotionGames.byId(id)?.updatedAt;
    video.muted=true;
    video.src=version && /^https?:/.test(src)?src+"?v="+version:src;
    dialog.showModal();
    video.play().catch(()=>{ /* A step starts it as well. */ });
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
    actor.style.backgroundImage='url("'+lessonAsset(name+(isEn?"-en":"")+".webp",game)+'")';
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
