/* Victory portrait. The lens follows the same actors and wand the match
   used, so a change of costume or a local rematch needs no captured art. */
(function(root) {
  "use strict";
  const T = root.THREE, pi = Math.PI, tau = 2*pi;
  const mix = (a,b,t) => a+(b-a)*t;
  const ease = T.MathUtils.smoothstep;
  const noise = i => T.MathUtils.euclideanModulo(Math.sin(91.33*i+1.6)*15675.443,1);

  // Engraved brass, a moving alidade and twelve larger stars are rendered
  // behind the model. Transparent gaps let the observatory windows through.
  function astrolabe() {
    const paper = document.createElement("canvas");
    paper.width = paper.height = 1024;
    const ctx = paper.getContext("2d");
    ctx.translate(512,512);
    ctx.strokeStyle = ctx.fillStyle = "#fff";
    function arc(r,a=0,b=tau,line=2,alpha=.8) {
      ctx.globalAlpha=alpha; ctx.lineWidth=line;
      ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.stroke();
    }
    function path(x,y,a,b,line,alpha) {
      ctx.globalAlpha=alpha;ctx.lineWidth=line;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
    }
    function star(y,width,length,dot=false) {
      ctx.globalAlpha=1;
      ctx.beginPath();
      for(let k=0;k<8;k++) {
        const rr = k%2 ? width*.28 : k%4 ? width : length;
        ctx.lineTo(Math.sin(pi*k/4)*rr,y+Math.cos(pi*k/4)*rr);
      }
      ctx.closePath();ctx.fill();
      if (dot) { ctx.beginPath();ctx.arc(0,y-37,3.45,0,tau);ctx.fill(); }
    }
    const glow = ctx.createRadialGradient(0,0,150,0,0,504);
    for(const [r,o] of [[0,0],[.61,.03],[.74,.15],[.76,.20],[.79,.09],[.84,.03],[1,0]])
      glow.addColorStop(r,"rgba(255,255,255,"+o+")");
    ctx.fillStyle=glow;ctx.fillRect(-512,-512,1024,1024);ctx.fillStyle="#fff";
    arc(416,0,tau,3.1,.91);arc(408,0,tau,1.65,.62);arc(449,0,tau,1.85,.38);
    for(let i=0;i<144;i++){
      ctx.rotate(tau/144);
      if(i%12)path(0,-423,0,i%3?-432:-444,i%3?1.6:2.2,i%3?.71:.97);
      if(i%12===6)star(-387,6,12);
      if(i%12)continue;
      const big = i%36===0;
      star(-438,big?18:11,big?39:23,!big);
      arc(387,.042,pi/6-.042,2.25,.64);
      arc(461,.047,pi/6-.047,2.8,big?.89:.64);
      ctx.save();ctx.rotate(-pi/6);
      path(0,-389,194.5,-337,2,.6);
      path(0,-389,337,-194.5,1.5,.36);
      ctx.restore();
      ctx.beginPath();ctx.arc(0,-388,6,0,tau);ctx.stroke();
    }
    const map = new T.CanvasTexture(paper);
    const plate = new T.Mesh(new T.PlaneGeometry(1,1),
      new T.MeshBasicMaterial({map,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    plate.renderOrder=1;
    return plate;
  }

  // A short rush of air and a brass catch as the astrolabe locks in.
  // Both decay under the existing announcer, including on a quick replay.
  function latch(sound, delay, tone) {
    const c=sound?.ctx;
    if (!c || c.state!=="running" || sound.muted) return;
    const stem=c.createGain(),now=c.currentTime,hit=now+delay;
    stem.connect(c.destination);
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),level=c.createGain();
    const buffer=c.createBuffer(1,Math.ceil(c.sampleRate*(delay+.45)),c.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=noise(i)*2-1;
    src.buffer=buffer;
    filter.type="bandpass";filter.Q.value=.9;
    filter.frequency.setValueAtTime(168,now);
    filter.frequency.exponentialRampToValueAtTime(1250,hit);
    filter.frequency.exponentialRampToValueAtTime(125,hit+.39);
    level.gain.setValueAtTime(0,now);
    level.gain.linearRampToValueAtTime(.139,hit);
    level.gain.exponentialRampToValueAtTime(.0001,hit+.42);
    src.connect(filter).connect(level).connect(stem);src.start(now);
    // Inharmonic partials of a single impact, with a muted body beneath.
    const metal=tone==="gold"?1:.37;
    for(const [hz,volume,tail] of [[116,.062,.49],[813,.022*metal,.86],[1685,.011*metal,.64],[2504,.008*metal,.42],[4197,.004*metal,.28]]) {
      const part=c.createOscillator(),amp=c.createGain();
      part.frequency.setValueAtTime(hz,hit);
      if(hz===116) part.frequency.exponentialRampToValueAtTime(52,hit+.211);
      amp.gain.setValueAtTime(0,hit);
      amp.gain.linearRampToValueAtTime(volume,hit+.007);
      amp.gain.exponentialRampToValueAtTime(.00001,hit+tail);
      part.connect(amp).connect(stem);
      part.start(hit);part.stop(hit+tail+.01);
      if(hz===813) part.onended=()=>stem.disconnect();
    }
    return ()=>stem.gain.setTargetAtTime(0,c.currentTime,.012);
  }

  function start(w,d) {
    if(w.finale) reset(w);
    const sheet=document.getElementById("sheet"), tone=sheet.dataset.tone;
    const actor = tone==="even" ? null : d.match.winner === d.seat ? w.wiz1 : w.wiz2;
    const color = tone==="gold"?0xffbd60:0x8acfff;
    const plate=actor?astrolabe():null;
    if(plate){
      plate.material.color.setHex(color);
      w.scene.add(plate);
    }
    w.finale = { actor,plate,sheet,since:w.time,color,fill:w.portraitFill.intensity,
      eye:new T.Vector3(),at:new T.Vector3(), last:"", sparkle:false };
    const delay = w.calm.matches ? .064 : w.camera.aspect < .9 ? .571 : actor?.isP1 ? .93 : .416;
    w.finale.quiet=latch(root.MagicAudio,delay,tone);
    step(w);
  }

  function step(w) {
    const f=w.finale, {actor,plate,eye,at}=f;
    const reduced=w.calm.matches, t=reduced?3:w.time-f.since;
    const cam=w.camera, a=cam.aspect, r=w.region, portrait=a<.9;
    const k=ease(t,0,1.26), rise=ease(t,.42,1.58), sun=ease(t,.72,1.73);
    const size=actor?.group.scale.y||1, target=actor?.group.position.x||0;
    // Portrait lets the coat fall away behind the score. Leave a larger
    // margin for the raised crown on the narrowest, near-square displays.
    const close = portrait ? Math.min(.559,a*1.08) : Math.min(1.194,a*.77);
    const x=portrait?.5:actor?(actor.isP1?.666:.719):.707, y=portrait?.212:.495;
    const shift = .036*Math.sin(t*.58)*rise;
    const dist=actor?5.29:8.75;
    const zoom=actor?close*dist*.808/(height(actor)*size):Math.min(portrait?.62:1.26, dist*.808*a*(portrait?.90:.515)/9.05);
    eye.set(target+(actor?.31:0)+.92*Math.sin(pi*k)+shift,actor?2.21:2.51,dist);
    cam.position.lerp(eye,k);
    const centre = height(actor||w.wiz1) * (1 - (y-(portrait?.035:.085))/close);
    at.set(target, .36+(actor?Math.max(1.49,centre)*size:1.50*w.wiz1.group.scale.y),0).lerp(w.camLook,1-k);
    cam.lookAt(at);
    cam.zoom=mix(Math.min(1.49*r.h,a*r.w/1.49),zoom,k);
    cam.setViewOffset(a,1,a*(.5-mix(r.x+r.w*.5,x,k)),.5-mix(r.y+r.h*.5,y,k),a,1);
    if(actor) {
      const p=actor.parts, pulse=Math.sin(pi*ease(t,.38,1.65));
      const yaw=actor.name==="Corin"?.258:.201;
      actor.group.rotation.y=mix(actor.group.rotation.y,yaw+shift*.36,rise);
      if(actor.human) {
        if(p.wisps) p.wisps.visible=rise>.42;
        if(p.filaments) p.filaments.visible=rise>.42;
        p.sleeve.rotation.x+=.21*rise-.062*pulse;
        p.sleeve.rotation.y-=.226*rise;
        p.elbow.rotation.x+=.153*rise-.114*pulse;
        p.hand.rotation.x-=.219*rise;
        p.head.rotation.x+=.093*Math.sin(pi*ease(t,1.05,1.82));
      }
      w.portraitFill.intensity=mix(f.fill,.889,rise);
      actor.charge.material.opacity=sun*(.58+.107*Math.sin(3*t));
      actor.charge.scale.setScalar(.518+.14*pulse);
      actor.charge.material.color.setHex(f.color);
      actor.charge.getWorldPosition(w.spellLight.position);
      w.spellLight.intensity=.41*sun+.46*pulse;
      w.spellLight.color.setHex(f.color);
      if(!f.sparkle && t>.99 && !reduced) {
        f.sparkle=true;
        w.spawn3DBurst(w.spellLight.position,f.color,30,{size:.1,speed:1.27,life:1.15,gravity:1.02});
      }
      plate.position.set(target-.073,.36+2.026*size,-1.12);
      plate.quaternion.copy(cam.quaternion);
      plate.rotateZ(-.46*(1-sun)+t*.023);
      plate.scale.setScalar(size*(3.03+.295*sun));
      plate.material.opacity=.46*sun;
    }
    // On a left-seat victory let the actor cross the shadow first.
    const elapsed=t-(portrait?.269:actor?.isP1?.648:.105);
    const phase=elapsed>1.25?"end":String(t);
    if (phase!==f.last) {
      f.last=phase;
      // A stray tap left over from the last cast must not start another duel.
      f.sheet.classList.toggle("revealing",elapsed<.446);
      for(const [name,v] of [["shade",ease(elapsed,-.081,.417)],["title",ease(elapsed,.043,.419)],["table",ease(elapsed,.17,.516)],["menu",ease(elapsed,.301,.643)]])
        f.sheet.style.setProperty("--finish-"+name,v.toFixed(4));
    }
  }

  function height(actor) { return actor.human ? 2.89 : 2.83; }

  function reset(w) {
    const f=w.finale;
    if(!f) return;
    const {actor,plate}=f;
    f.quiet?.();
    if(plate) {
      w.scene.remove(plate);
      plate.geometry.dispose();plate.material.map.dispose();plate.material.dispose();
      actor.charge.material.opacity=0;
      actor.charge.material.color.setHex(0xffe49e);
    }
    w.portraitFill.intensity=f.fill;
    w.spellLight.intensity=0;
    f.sheet.classList.remove("revealing");
    w.finale=null;
    w.camera.position.copy(w.camPos);
    w.camera.lookAt(w.camLook);
    root.MagicObservatory.layout(w);
  }
  root.AcademyFinale = { start, step, reset };
})(window);
