/* Academy collection. Five small illuminated illustrations also mark the five
 * gesture buttons. Each icon is generated once, independently of display DPI. */
(function (root) {
  "use strict";
  const cache = new Map();
  function gem(id) {
    if (cache.has(id)) return cache.get(id);
    const canvas = document.createElement("canvas");
    canvas.width=600; canvas.height=322;
    const c=canvas.getContext("2d");
    c.scale(3,3);
    const pi=Math.PI;
    let seed=310715;
    const dice=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const grad=(x,y,a,b,...colors)=>{
      const g=c.createLinearGradient(x,y,a,b);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    };
    const glow=(x,y,w,h,cl,power=1)=>{
      c.save();c.translate(x,y);c.scale(w,h);
      const g=c.createRadialGradient(0,0,.01,0,0,1);
      g.addColorStop(0,cl);g.addColorStop(.38,cl+"88");g.addColorStop(1,cl+"00");
      c.globalAlpha=power;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    };
    const path=(d,line,weight=1,fill=null)=>{
      const p=new Path2D(d);
      if(fill){c.fillStyle=fill;c.fill(p);}
      if(line){c.strokeStyle=line;c.lineWidth=weight;c.stroke(p);}
    };
    const star=(x,y,r,color="#fffdf3")=>{
      c.save();c.translate(x,y);c.scale(r,r);
      path("M0 -1 Q.03 -.07 .78 0 Q.03 .07 0 1 Q-.03 .07 -.78 0 Q-.03 -.07 0 -1",null,0,color);
      c.restore();
    };
    const mist={stupefy:"#4f95ff",protego:"#17e692",expelliarmus:"#ff5426",terra:"#ee9729",patronum:"#28a5ff"}[id];
    glow(103,56,94,49,mist,.24);
    c.globalCompositeOperation="lighter";
    for(let i=0;i<64;i++) {
      const x=16+dice()*169,y=16+dice()*75;
      glow(x,y,.4+dice()*1.3,.4+dice()*1.4,mist,dice()*.8);
      if(i%7===0) star(x,y,1+dice()*3,mist+"bc");
    }
    if(id==="stupefy"){
      c.translate(122,48);c.rotate(-.31);
      const g=grad(-117,0,0,0,"#2349fa00","#4a85ff55","#7094ff","#c5f3ff");
      glow(-22,0,92,21,"#417aff",.72);
      for(let i=0;i<20;i++) {
        const y=(dice()-.5)*42,j=(dice()-.5)*90;
        path("M"+(-56-dice()*66)+" "+y+" Q-56 "+j+" 4 0",g,.25+dice()*.9);
      }
      path("M-122 0 Q-70 1 -5 -8 L5 0 L-5 9 Q-69 1 -122 0Z",null,0,g);
      path("M-130 -10 Q-32 8 -1 0 Q18 -9 3 -12 Q-19 -17 -87 17",g,1.5);
      glow(0,0,37,33,"#9abfff",.9);
      for(const [r,h] of [[38,5],[20,20],[13,6]]) {
        c.rotate(.69);c.beginPath();c.ellipse(0,0,r,h,0,0,2*pi);c.strokeStyle="#c0eaffb5";c.lineWidth=.9;c.stroke();
      }
      c.rotate(-1.7);star(0,0,38);c.rotate(.86);star(0,0,18);star(28,-10,8);
    }
    if(id==="protego"){
      c.translate(101,54);c.rotate(.14);
      glow(0,-2,62,46,"#18e592",.47);
      c.globalCompositeOperation="source-over";
      const shield="M-36 -23 Q-13 -28 0 -41 Q12 -29 34 -23 Q37 17 0 39 Q-32 20 -36 -23Z";
      path(shield,"#98ffd5",1.6,grad(-22,-25,18,31,"#90ffc7","#0b8c78","#034553","#2ade8d"));
      c.save();c.scale(.882,.876);path(shield,"#adffd0",1);c.restore();
      c.save();c.clip(new Path2D(shield));
      for(let i=-3;i<4;i++)for(let j=-2;j<3;j++){
        let d="";
        for(let k=0;k<=6;k++){const a=pi*k/3;d+=(k?"L":"M")+(i*13+8.64*Math.cos(a))+" "+(j*15+(i%2)*7.5+8.64*Math.sin(a));}
        path(d,"#b7fff24a",.36);
      }
      c.restore();
      c.globalCompositeOperation="lighter";
      path("M0 -28 L16 -2 L0 24 L-16 -2Z M0 -19 L-9 -2 L0 15 L9 -2Z","#7aefb9",.88);
      star(0,-2,22);
      path("M-19 -26 Q-107 -3 -34 10 C29 22 101 -20 34 -15","#56ffbd",1.33);
      path("M-35 16 Q-69 31 -12 21 T60 -6","#81dfb477",.85);
      star(34,-21,10);star(-23,15,6);
    }
    if(id==="expelliarmus"){
      glow(100,54,66,27,"#ff4512",.64);
      const arc="M35 82 L70 50 L84 54 L117 28 L109 46 L161 16 L131 51 L115 52 L84 80 L90 61Z";
      path(arc,"#ff7126",1.2,grad(76,78,91,35,"#ff762e","#ffdea8","#fe9f30","#f73713"));
      for(let i=0;i<10;i++){
        let x=i%2?92:121,y=i%2?56:43,d="M"+x+" "+y;
        for(let j=0;j<7;j++){x+=(i%2?-1:1)*(dice()-.07)*17;y+=(dice()-.56)*24;d+="L"+x+" "+y}
        path(d,i%3?"#ff5516b0":"#ff976bcc",dice()+.4);
      }
      path("M27 88 L73 54 L86 58 L111 36 L100 57 L156 21 L118 56 L108 55 L78 88 L93 59","#ffdf7b",1.53);
      star(133,36,19);star(69,54,11);star(111,53,6);
      for(let i=0;i<42;i++){
        const x=25+dice()*145,y=10+dice()*81;
        path("M"+x+" "+y+" l"+(dice()*10)+" -3","#ff7735ad",.4+dice()*1.3);
      }
    }
    if(id==="terra"){
      glow(100,67,72,21,"#ffb134",.6);
      c.globalCompositeOperation="source-over";
      for(const [x,y,k,r] of [[58,70,.47,-.8],[133,70,.53,.63],[78,68,.76,-.36],[115,72,.79,.32],[97,76,1,0]]){
        c.save();c.translate(x,y);c.rotate(r);c.scale(k,k);
        path("M-17 -39 L-6 -68 L12 -56 L19 -29 L12 -3 L0 9 L-14 -4 Z","#ffbd5c",.9,grad(-8,0,8,-52,"#401f2a","#bb6226","#ffae3e","#ffe994"));
        path("M-6 -68 L6 -36 L0 9 L-17 -39Z",null,0,"#fff09c6a");
        path("M6 -36 L12 -56 L19 -29 L12 -3 L0 9Z",null,0,"#57232998");
        path("M-17 -39 L6 -36 L19 -29 M0 9 L6 -36 L-6 -68 L12 -56","#ffed97",1.1);
        c.restore();
      }
      c.globalCompositeOperation="lighter";
      path("M111 47 L173 63 L109 87 L30 68 L73 51 M63 66 L105 84 L150 64","#ffb331",1.2);
      for(let i=0;i<23;i++){
        const x=37+dice()*126,y=31+dice()*51;
        path("M"+x+" "+y+"l4 -6 1 5 -3 2Z",null,0,"#ffa73a82");
      }
      star(91,10,10);star(110,75,7);
    }
    if(id==="patronum"){
      c.translate(104,53);c.rotate(-.27);
      const g=grad(-65,0,74,0,"#68f5ff","#3574ff","#5afffc","#5ca8ff");
      for(let i=0;i<15;i++){
        c.rotate(.041-(i%3)*.029);
        const r=44+18*Math.sin(i*1.87),h=24+9*Math.sin(i*.78);
        c.beginPath();c.ellipse(0,0,r,h,-.29+.042*i,i*1.227,i*1.227+3.2);
        c.strokeStyle=g;c.lineWidth=i%3===0?1.95:.68;c.stroke();
      }
      path("M-82 6 Q-54 46 -3 25 Q-54 44 -64 8 M12 -18 Q53 -54 77 -18 Q59 -34 47 -14",null,0,"#3285ffaf");
      glow(-35,14,32,15,"#3186ff");glow(35,-14,21,19,"#3068ff");
      star(-40,15,17);star(43,-22,11);star(0,0,9);
    }
    const url=canvas.toDataURL("image/webp",.95);
    cache.set(id,url);
    return url;
  }

  function mount({ $, T, L, state, getWorld, guidePath }) {
    const { SPELLS, byId }=root.MagicCatalog;
    const { next, byId:element }=root.MagicElements;
    const shelf=$("folio"), bar=$("angles"), stage=$("turntable");
    const buttons=[];
    const names = [T("星图女巫","Star witch"),T("银发法师","Silver mage"),T("赤狐学徒","Fox pupil"),T("角鸮导师","Owl tutor")];
    const preference="folo_magic_character";
    let model=0, angle=.24, drag;
    try { model=Number(localStorage.getItem(preference)); } catch (_) {}
    if (!Number.isInteger(model) || !names[model]) model=0;
    const match=(s,n)=>L(byId(element[next(s.element,n)].spell).name);
    function update(fresh=false) {
      const s=byId(state.activeSpellId);
      const w=getWorld();
      $("model-swap").textContent=names[model];
      $("model-swap").setAttribute("aria-label",T("切换决斗角色，当前为","Change duel character, currently ")+names[model]);
      $("chapter").textContent=L(element[s.element].name).toUpperCase()+"   /   "+T(s.name.en.toUpperCase(), "0"+(SPELLS.indexOf(s)+1));
      $("incantation").textContent=s.latin.replace("!","");
      $("spell-title").textContent=L(s.name);
      $("spell-shape").textContent=L(s.gesture);
      $("spell-beats").textContent=match(s,2);
      $("spell-weak").textContent=match(s,3);
      $("spell-motion").innerHTML=guidePath(s.id,60,8);
      $("spell-info").style.setProperty("--sign",s.color);
      $("spell-info").classList.toggle("long",s.id==="patronum");
      for (const btn of buttons) btn.setAttribute("aria-pressed",String(s.id===btn.dataset.show));
      if (w) {
        w.gallerySpell=s;
        w.selectCast(model);
        w.targetAngle=angle;
        if(fresh) { w.previewAt=w.time; w.previewFired=false; }
      }
    }
    for (const [i,s] of SPELLS.entries()) {
      const btn=document.createElement("button");
      btn.type="button";btn.dataset.show=s.id;
      btn.style.setProperty("--tone",s.color);
      btn.innerHTML='<i aria-hidden="true">0'+(i+1)+'</i><img alt="" src="'+gem(s.id)+'"><b>'+L(s.name)+'</b>';
      btn.onclick=()=>{
        state.activeSpellId=s.id;
        update(true);
        if(!matchMedia("(prefers-reduced-motion:reduce)").matches) $("spell-info").animate(
          [{opacity:.46,transform:"translateX(-11px)"},{opacity:1,transform:"none"}],{duration:270,easing:"ease-out"});
      };
      buttons.push(btn);shelf.append(btn);
    }
    function highlight(value){
      for(const b of bar.children) b.setAttribute("aria-pressed", String(b.dataset.angle===value));
    }
    bar.addEventListener("click",e=>{
      const b=e.target.closest("button");
      if(!b) return;
      const current=getWorld()?.viewAngle??angle;
      const delta=Number(b.dataset.angle)-current;
      angle=current+Math.atan2(Math.sin(delta),Math.cos(delta));
      highlight(b.dataset.angle);
      update();
    });
    stage.addEventListener("keydown",e=>{
      if(e.target!==stage || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      angle+=(e.key==="ArrowLeft"?-1:1)*.32;
      highlight(null);
      if(getWorld()) getWorld().targetAngle=angle;
    });
    stage.addEventListener("pointerdown",e=>{
      if(e.target.closest("button") || e.button!==0)return;
      stage.setPointerCapture(e.pointerId);drag={x:e.clientX,start:getWorld()?.viewAngle??angle};
    });
    stage.addEventListener("pointermove",e=>{
      if(!drag||!stage.hasPointerCapture(e.pointerId))return;
      const dx=e.clientX-drag.x;
      if(!drag.active && Math.abs(dx)<3)return;
      drag.active=true;
      angle=drag.start+dx*7/stage.clientWidth;
      highlight(null);
      if(getWorld()) getWorld().targetAngle=angle;
    });
    stage.addEventListener("lostpointercapture",()=>{drag=null;});
    const closer=$("closer");
    closer.onclick=()=>{
      const close=closer.getAttribute("aria-pressed")!=="true";
      closer.setAttribute("aria-pressed",String(close));
      closer.querySelector("span").textContent=close ? T("全身","Full") : T("特写","Detail");
      if(getWorld()) getWorld().closeUp=close;
    };
    // Keep the selected character on screen while cycling, even on a scrolling phone.
    // Local GLB previews are a standalone authoring aid.
    const fitting=$("fitting");
    const endFitting=root.mountFitting?.({$,T,getWorld});
    const picker=$("model-swap"), slot=picker.parentElement;
    const stacked=matchMedia("(max-width:600px),(max-width:960px) and (orientation:portrait)");
    function placePicker() {
      (stacked.matches ? stage : slot).append(picker);
      slot.hidden=stacked.matches;
      // Keep the try-on control clear of the portrait when the screen is stacked.
      const tools=document.querySelector("#step-welcome .play-title>div:first-child");
      if (fitting) {
        if (stacked.matches) tools.append(fitting);
        else stage.prepend(fitting);
      }
      // Keep the shortcuts close to the launch buttons on a scrolling phone.
      if (stacked.matches) $("folio").parentElement.prepend($("lobby-keys"));
      else $("seat-connect").before($("lobby-keys"));
    }
    stacked.addEventListener("change",placePicker);
    placePicker();
    picker.onclick=()=>{
      endFitting?.();
      model=(model+1)%names.length;
      try { localStorage.setItem(preference,String(model)); } catch (_) {}
      update();
    };
    update();
    return update;
  }
  root.AcademyGallery={mount,gem};
})(window);
