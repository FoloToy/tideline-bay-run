/* Westmere night post. One renderer, one game clock, no autoplaying media. */
(function(root){
  "use strict";
  const T=root.THREE, $=id=>document.getElementById(id);
  const {sin,cos,PI,pow,min,max,exp,abs}=Math,TAU=PI*2;
  const clamp=x=>max(0,min(1,x)),mix=(a,b,k)=>a+(b-a)*k;
  const smooth=(a,b,x)=>{const p=clamp((x-a)/(b-a));return p*p*(3-2*p);};
  const bell=(x,c,w)=>exp(-(((x-c)/w)**2));
  const {paintPage,envelope,random}=root.AcademyStationery;

  function night(scene,world) {
    const sky=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,
      uniforms:{mere:world.court.mere,time:{value:0},arrival:{value:0},open:{value:0},aspect:{value:1.6}},
      vertexShader:"varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader:`
        uniform sampler2D mere;
        uniform float time,arrival,aspect,open;
        varying vec2 st;
        void main(){
          float focus=arrival+open*.43;
          float scale=max(1.04,aspect/2.375)*(.958+.1*arrival);
          vec2 uv=(st-.5)*vec2(aspect/2.4,1.)/scale+vec2(.5,.49);
          uv.x-=max(0.,.18-aspect*.142)*(1.-arrival);
          uv.y+=.05*arrival;
          float depth=.235-uv.y;
          vec3 col=texture2D(mere,uv,focus*1.747).rgb;
          float d=max(0.,depth);
          vec2 q=vec2(uv.x*12.6,1.1)/(d+.076);
          vec2 slope=vec2(sin(dot(q,vec2(.84,1.65))-time*.87)+.5*cos(q.y*5.+time*1.6),
            sin(dot(q,vec2(.33,3.7))+time*1.14)+.79*sin(.86*q.x-5.1*q.y+time*1.57));
          slope*=1.-smoothstep(.55,3.2,fwidth(q.y)*3.8);
          vec2 reflection=vec2(uv.x,.235+d*1.35)+slope*vec2(.002,.014)*smoothstep(0.,.064,d);
          vec3 glow=texture2D(mere,reflection,1.6+focus*1.4).rgb;
          vec3 water=col*vec3(.41,.49,.55)+glow*vec3(.29,.37,.46)*(.77+.21*slope.y);
          col=mix(col,water,smoothstep(0.,.011,depth));
          float r=length((uv-vec2(.316,.763))*vec2(2.4,1.));
          col*=vec3(.69,.75,.93)*(.73+.4*smoothstep(.44,.7,uv.y));
          col+=vec3(.092,.163,.24)*exp(-11.*r)+vec3(.38,.361,.34)*exp(-23.*r);
          col*=1.-focus*.34;
          col+=vec3(.006,.009,.016)*focus;
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const obj=new T.Mesh(new T.PlaneGeometry(2,2),sky);obj.frustumCulled=false;
    obj.renderOrder=-80;scene.add(obj);
    return sky.uniforms;
  }

  function haloMap(){
    const a=document.createElement("canvas");a.width=a.height=192;
    const c=a.getContext("2d"),g=c.createRadialGradient(96,96,0,96,96,96);
    for(const [p,h] of [[0,"#ffffffff"],[.064,"#ffffffad"],[.23,"#ffffff4c"],[.48,"#ffffff18"],[1,"#ffffff00"]])g.addColorStop(p,h);
    c.fillStyle=g;c.fillRect(0,0,192,192);return new T.CanvasTexture(a);
  }
  function sill(scene,env){
    const rail=new T.Group(),border=new T.Group(),candles=[];
    const rand=random(83);
    const finish=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,metalness,roughness,envMap:env,envMapIntensity:.53});
    const bronze=finish(0x926037,.314,.756),metal=finish(0xf7bd58,.273,.82);
    const slate=finish(0x142133,.56,.21),oak=finish(0x3b1c15,.37);
    const wax=finish(0xffd696,.9),flame=new T.MeshBasicMaterial({color:0xfff1a2,toneMapped:false});
    const halo=haloMap();
    function mesh(g,mat,x,y,z,parent=rail){
      const m=new T.Mesh(g,mat);m.position.set(x,y,z);parent.add(m);return m;
    }
    function lathe(x,y,z,points,material,parent){
      return mesh(new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),32),material,x,y,z,parent);
    }
    function glow(x,y,z,color,size,opacity,parent=rail) {
      const material=new T.SpriteMaterial({color,map:halo,opacity,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
      const light=new T.Sprite(material);
      light.scale.setScalar(size);light.position.set(x,y,z);
      parent.add(light);return light;
    }
    const lamp=(x,y,z,h,r)=>{
      const base=new T.Group();rail.add(base);base.position.set(x,y,z);
      lathe(0,0,0,[[0,0],[.245,0],[.242,.03],[.19,.06],[.17,.115],[.099,.143],[.061,.19],[.049,h*.51],[.09,h*.56],[.11,h*.61],[.059,h*.67],[.06,h-.153],[.16,h-.092],[.217,h-.041],[.199,h+.013],[0,h]],bronze,base);
      for(const [r,dy] of [[.218,.041],[.085,h*.658],[.199,h+.012]]){
        const ring=mesh(new T.TorusGeometry(r,.013,5,32),metal,0,dy,0,base);ring.rotation.x=PI/2;
      }
      const body=mesh(new T.CylinderGeometry(.112,.118,r,24),wax,0,h+r*.5,0,base);
      for(let i=0;i<7;i++) {
        const a=i*2.396,l=.04+rand()*.121;
        const drip=mesh(new T.SphereGeometry(1,8,6),wax,.11*sin(a),h+r-l*.72,.11*cos(a),base);
        drip.scale.set(.019,l,.019);
      }
      const wick=mesh(new T.CylinderGeometry(.005,.01,.07,8),oak,0,h+r+.03,0,base);
      const fire=lathe(0,h+r+.01,0,[[0,0],[.038,.029],[.045,.057],[.034,.093],[.013,.144],[0,.23]],flame,base);
      const glowBall=glow(0,h+r+.095,.033,0xff8d16,1.26,.938,base);
      const faint=glow(0,h+r+.095,.04,0xffb85b,2.63,.314,base);
      glow(0,h+r+.089,.047,0xffdc70,.64,1,base);
      candles.push({fire,glowBall,faint,offset:rand()*TAU});
      return base;
    };
    scene.add(rail,border);
    mesh(new T.BoxGeometry(32,.18,2.43),oak,0,-.768,-.495);
    mesh(new T.BoxGeometry(32,.029,2.32),slate,0,-.674,-.483);
    for(const [dy,z,h] of [[-.691,.694,.042],[-.8,.728,.026],[-.927,.591,.056],[-1.05,.454,.031]]){
      mesh(new T.BoxGeometry(32,h,.098),dy<-.9?bronze:metal,0,dy,z);
    }
    mesh(new T.BoxGeometry(32,.371,1.02),slate,0,-1.024,.029);
    mesh(new T.BoxGeometry(32,.026,2),bronze,0,-1.208,-.351);
    const groups=[];
    for(const s of [-1,1]){
      const pier=new T.Group();border.add(pier);
      for(const [dx,z,r]of [[0,0,.377],[-.23,.188,.184],[.152,.21,.254]]) {
        mesh(new T.CylinderGeometry(r,r*1.05,16,22),slate,dx*s,1,z,pier);
        for(const dy of [-.46,-.313,1.889,2.03])mesh(new T.CylinderGeometry(r*1.23,r*1.29,.073,24),bronze,dx*s,dy,z,pier);
      }
      for(let j=0;j<7;j++){
        const x=(.42+j*.066)*s;
        mesh(new T.BoxGeometry(.016,7,.056),j%3===1?metal:bronze,x,1,-.33,pier);
      }
      for (let i=0;i<22;i++){
        const x=s*(1.264+i*.402);
        lathe(x,-4.466,-.356,[[.267,0],[.192,1.14],[.068,1.678],[.194,2.251],[.16,2.386],[.07,2.609],[.083,2.891],[.215,3.279]],slate,rail);
      }
      const a=lamp(0,-.66,.06,s<0?.926:.731,s<0?.63:.48);
      const b=lamp(0,-.66,-.421,s<0?.59:1.13,s<0?.38:.61);
      groups.push({pier,a,b,s});
    }
    const shadow=mesh(new T.PlaneGeometry(2.396,1.716),new T.MeshBasicMaterial({color:0x040102,map:halo,transparent:true,opacity:.86,depthWrite:false}),0,-.652,.04);
    shadow.rotation.x=-PI*.5;
    return (t,k,aspect,rest,owlX,unit)=>{
      rail.visible=k>.001;rail.position.y=-3.97*(1-k)+.66*(1-unit);
      border.visible=k>.001;border.position.z=-.55;
      shadow.position.x=owlX;
      for (const {pier,a,b,s} of groups) {
        const half=2.5*aspect;
        pier.position.x=(half*(1.026+.48*(1-k))+.219)*s;
        a.position.x=(half*.752+.055)*s;
        b.position.x=(half*.91-.097)*s;
        if(s<0) {
          a.position.x-=rest*half*.577;
          b.position.x-=rest*half*.463;
        }
        a.visible=b.visible=aspect>.79;
      }
      for (const c of candles) {
        const phase=t*8.23+c.offset;
        c.fire.scale.y=1+.067*sin(phase)+.09*cos(phase*.59);
        c.fire.rotation.z=.115*sin(phase*.681);
        c.glowBall.material.opacity=.91+.064*sin(phase*.62);
        c.faint.material.opacity=.314+.056*cos(phase*.874);
      }
    };
  }


  function flight(t,aspect) {
    const scale=max(1.04,aspect/2.375)*.958;
    const start=(-.184+max(0,.18-aspect*.142))*scale*2.4;
    const cross=smooth(.12,1.68,t),arc=smooth(1.47,3.23,t),fall=smooth(3.18,3.829,t);
    const beat=2.21+t*11.15-1.03*sin(t*3.01);
    const thrust=1-.83*bell(t,1.958,.32);
    const span=min(1,aspect*.97);
    const x=mix(mix(start,.198*span,cross),0,arc)-.042*bell(t,2.73,.282)*span;
    const y=(1-fall)*(mix((.763-.49)*scale-.006,.084,cross)+.047*sin((t+.022)*2.783)*cross+.039*smooth(2.39,3.48,t)-.0216*thrust*sin(beat-.69)*smooth(.5,2.75,t))-.012*bell(t,3.91,.097);
    const r=1/(1+max(0,3.79-t)**2.28*.831);
    return {x,y,beat,thrust,r};
  }
  function fireflies(scene,renderer) {
    const rand=random(317);
    const geo=new T.BufferGeometry(),count=397;
    const data=new Float32Array(count*3),info=new Float32Array(count*4),seed=[];
    for(let i=0;i<count;i++)seed.push([rand(),rand(),rand(),rand(),rand()]);
    geo.setAttribute("position",new T.BufferAttribute(data,3));
    geo.setAttribute("kind",new T.BufferAttribute(info,4));
    const mat=new T.ShaderMaterial({
      transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{size:{value:1}},
      vertexShader:`
        attribute vec4 kind;varying vec3 lume;uniform float size;
        void main(){
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=kind.y*size;lume=kind.xzw;
        }`,
      fragmentShader:`
        varying vec3 lume;
        void main(){
          vec2 p=abs(gl_PointCoord*2.-1.);
          float r=length(p);
          float rays=pow(max(0.,1.-min(p.x,p.y)*14.),2.)*pow(max(0.,1.-r),2.);
          float light=.52*exp(-4.6*r)+1.312*exp(-16.*r)+rays*lume.z*1.51;
          vec3 col=mix(vec3(.35,.723,1.),vec3(1.,.532,.142),lume.y);
          gl_FragColor=vec4(mix(col,vec3(1.),min(1.,light*.54)),lume.x*light*(1.-smoothstep(.85,1.,r)));
        }`
    });
    const pts=new T.Points(geo,mat);pts.frustumCulled=false;pts.renderOrder=4;scene.add(pts);
    return (t,o,aspect,unit,sealY)=>{
      mat.uniforms.size.value=min(3.5,renderer.domElement.height/832);
      const cache=[];
      for(let i=0;i<count;i++){
        const [a,b,c,d,e]=seed[i];
        let x,y,z,k,r,f,g;
        if(i<161) {
          z=-2.74+5.08*c;
          const depth=(7.5-z)/1.5;
          x=((a-.5)*aspect+.033*sin(1.49*b*t+c*TAU))*depth;
          y=(((b+t*.034*(e+.346))%1)-.5)*depth;
          k=(.072+.356*pow(.5+.5*cos(t*2.65+d*TAU),3))*(.42+.58*smooth(1,3,t));
          r=4+pow(d,3)*32+c*4;g=c>.4?1:0;f=e>.81?1:.05;
          if(abs(x)<1.13 && z>0 && y>-.97)k*=.19;
        }else if(i<296) {
          // Each spark keeps the place where it left a primary flight feather.
          const phase=(t*1.16+b)%1,u=t-phase*.933;
          const bucket=Math.floor(u*61);
          const p=cache[bucket] || (cache[bucket]=flight(u,aspect));
          z=-(1-p.r)*4.2-.607;
          const depth=(7.5-z)/1.5;
          x=(p.x+(a-.5)*(.04+.491*p.r*unit)*(.53+phase)+.005*sin(e*38+phase*3))*depth;
          y=(p.y+.007+(.64-c)*.052-phase*phase*.066-.005*sin(phase*4))*depth;
          k=.87*(1-phase)*(1-smooth(3.32,4.08,u))*smooth(0,.3,u);
          r=3.6+e*19;g=.49+d*.51;f=1;
        } else {
          const age=o-.048-c*.192,life=.69+a*.739;
          const s=clamp(age/life),theta=d*TAU;
          const radius=(.127+(1-(1-s)**2.1)*(.79+1.712*e))*unit;
          x=radius*cos(theta+s*.63);
          z=1.23+.513*b+.391*s;
          y=sealY+radius*sin(theta+s*.63)+s*(1.619-1.41*s);
          k=smooth(0,.055,age)*(1-smooth(.118,.96,s));
          r=9+27*c;g=.7+.3*e;f=1;
        }
        data[3*i]=x;data[3*i+1]=y;data[3*i+2]=z;
        info[4*i]=k;info[4*i+1]=r;info[4*i+2]=g;info[4*i+3]=f;
      }
      geo.attributes.position.needsUpdate=geo.attributes.kind.needsUpdate=true;
    };
  }
  // Short filtered noise transients for the parchment and the brittle seal.
  function rustle(sound) {
    const playing=new Set();
    function play(kind) {
      const ctx=sound.ctx;
      if(!ctx || sound.muted || ctx.state!=="running")return;
      const [seconds,lo,hi,volume]={
        wax:[.13,4100,230,.37],fold:[.46,350,2900,.12],
        land:[.18,430,106,.34],feather:[.331,930,226,.081]
      }[kind];
      const src=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gain=ctx.createGain();
      const buffer=ctx.createBuffer(1,Math.round(seconds*ctx.sampleRate),ctx.sampleRate);
      const samples=buffer.getChannelData(0),rand=random(66);
      for(let i=0;i<samples.length;i++)samples[i]=(rand()*2-1)*(.67+.31*sin(166*i/samples.length)**2);
      const at=ctx.currentTime;
      band.type="bandpass";band.frequency.setValueAtTime(lo,at);band.frequency.exponentialRampToValueAtTime(hi,at+seconds);
      band.Q.value=kind==="land"?3.5:.742;
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(volume,at+(kind==="wax"?.003:seconds*.24));
      gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
      src.buffer=buffer;src.connect(band).connect(gain).connect(ctx.destination);
      src.onended=()=>{playing.delete(src);src.disconnect();band.disconnect();gain.disconnect();};
      playing.add(src);src.start();
    }
    play.stop=()=>{for(const n of playing)n.stop();};
    return play;
  }
  function release(scene,world) {
    const materials=new Set(),geometry=new Set(),maps=new Set();
    scene.traverse(o=>{
      if(o.geometry)geometry.add(o.geometry);
      if(o.material)materials.add(o.material);
    });
    for(const m of materials){
      if(m.map)maps.add(m.map);
      m.dispose();
    }
    for(const g of geometry)g.dispose();
    for(const tex of maps)if(tex!==world.court.mere.value)tex.dispose();
    scene.clear();
  }


  function show({world,T:word,replay,interrupted,stage,sound,onReply}) {
    const dlg=$("invitation"),stageBox=$("post-stage"),page=$("post-page");
    const skip=$("post-skip"),wax=$("post-break"),learn=$("post-learn"),play=$("post-play"),home=$("post-home");
    const canvas=world.canvas,renderer=world.renderer,env=world.scene.environment;
    const host=canvas.parentNode;
    dlg.classList.remove('key-control');
    stageBox.classList.remove("post-ready");
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(36.869898,1,.085,300);
    camera.position.z=7.5;
    const lake=night(scene,world),owl=root.AcademyCourier.build(env);
    const letter=envelope(env,paintPage($("post-vellum")));
    const rail=sill(scene,env),sparks=fireflies(scene,renderer),foley=rustle(sound);
    scene.add(owl.node,letter.root);
    const hemi=new T.HemisphereLight(0xfff1dc,0xb39f99,1.46);
    scene.add(hemi);
    function light(x,y,z,c,i){
      const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);return l;
    }
    const sun=light(-3,5,5,0xffdda3,2.17),rim=light(3,4,-4,0x94cfff,3.67),bounce=light(0,-2,3,0xffba8b,.71);
    const flash=new T.PointLight(0xffbc4d,0,4.21,1.41);
    scene.add(flash);
    const controller=new AbortController();
    const bind=(el,name,fn)=>el.addEventListener(name,fn,{signal:controller.signal});
    let phase="",sent=0,unfold=-1,waiting=0,warmth=0,disposed=false;
    let w=0,h=0,aspect=0,unit=1,folio,calm=world.calm.matches;
    function layout(){
      const rect=stageBox.getBoundingClientRect();
      w=max(1,Math.round(rect.width));h=max(1,Math.round(rect.height));
      aspect=w/h;unit=min(1,aspect*1.52);
      camera.aspect=aspect;camera.updateProjectionMatrix();world.resize();
      const narrow=aspect<1.03,short=h<521;
      const width=min(w*(narrow?.932:.71),h*(narrow?.795:short?1.18:.839));
      const height=min(h*(narrow?.742:short?.932:.888),width*(narrow?1.373:1.121));
      const gutter=max(short?54:60,w*.032+min(55,max(38,h*.0524))+6);
      const x=narrow?w*.5:min(w*(aspect>1.52?.583:.609),w-gutter-width*.5);
      const y=narrow?min(.646*h,.963*h-height*.5):h*.5;
      // Fit an entire head inside the unoccupied strip, even in split view.
      const margin=narrow?(y-height*.5)/h:(x-width*.5)/h;
      const size=narrow?min(unit,margin*3.023):min(.952,margin*2.27);
      const perchX=narrow?0:(margin*.522-aspect/2)*5.02;
      const perchY=narrow?(.5-margin*.615)*5.04-.96*size:.709*size-.665*unit;
      folio={x,y,width,height,narrow,perchX,perchY,size};
      letter.fit(height/width);
      dlg.classList.toggle("post-portrait",narrow);
      for(const [k,v] of Object.entries({w:width,h:height,x,y}))dlg.style.setProperty("--paper-"+k,v+"px");
    }
    const first=()=>phase==="choice"?"#post-learn":phase==="sealed"?"#post-break":"#post-skip";
    // The host owns focus until the player activates a sandboxed frame.
    const mayFocus=()=>!root.__AP_OFFLINE_PACKAGE || document.hasFocus() || navigator.userActivation?.isActive;
    function setPhase(next){
      phase=dlg.dataset.phase=next;
      skip.hidden=next==="choice";
      home.hidden=next!=="choice";
      wax.hidden=next!=="sealed";
      page.hidden=next!=="choice";
      page.inert=next==="choice" && unfold<2.503;
      if(dlg.open && next!=="opening" && !page.inert && mayFocus())document.querySelector(first()).focus({preventScroll:true});
    }
    function read(){
      if(disposed||phase==="choice")return;
      sound.unlock();
      if(phase==="flight"){sent=4.62;setPhase("sealed");}
      else if (phase==="sealed") {
        unfold=0;
        foley("wax");
        setPhase("opening");
      }
    }
    function fast(){
      sent=max(4.78,sent);unfold=2.88;
      page.style.setProperty('--ink',1);page.style.setProperty('--pen',1);page.style.setProperty('--sign',1);
      setPhase("choice");
    }
    function dispose() {
      if(disposed)return;
      disposed=true;
      controller.abort();
      foley.stop();
      if(dlg.open)dlg.close();
      host.prepend(canvas);
      release(scene,world);
      page.hidden=true;
    }
    function answer(choice) {
      if(disposed || phase!=="choice" || (page.inert && choice!=="home"))return;
      sound.unlock();dispose();onReply(choice);
    }
    function back(){
      if(phase!=="choice")fast();
      else answer("home");
    }
    function act(dt) {
      if(disposed || !dlg.open)return;
      if(w!==stageBox.clientWidth||h!==stageBox.clientHeight)layout();
      if(!calm&&world.calm.matches){calm=true;fast();}
      waiting+=dt;
      // A loaded mesh can precede its atlas and the lake by several frames.
      // Keep the seal up until we can draw the whole view in a single frame.
      if(!stageBox.classList.contains("post-ready")) {
        if((owl.atlas.image?.width && lake.mere.value.image?.width) || waiting>=2.35) {
          stageBox.classList.add("post-ready");
        } else if(phase==="flight")dt=0;
      }
      const before=sent,opening=unfold;
      if(!calm)sent+=dt;
      if(phase==="flight" && sent>=4.16)setPhase("sealed");
      if(before<3.86 && sent>=3.86)foley("land");
      if(phase==="opening") {
        unfold+=dt;
        for(const stamp of [.276,.732,1.38])if(opening<stamp&&unfold>=stamp)foley("fold");
        if(unfold>=1.914)setPhase("choice");
      } else if(phase==="choice" && !calm)unfold+=dt;
      const t=sent,o=unfold;
      const nearSeal=phase==="sealed" && (wax.matches(":hover,.wand-hover") ||
        (document.activeElement===wax && dlg.classList.contains("key-control")));
      warmth+=((nearSeal?1:0)-warmth)*(1-Math.exp(-11*dt));
      if (opening<2.945) dlg.style.setProperty("--post-vignette",1-.87*smooth(1.189,2.088,o));
      if(phase==="choice" && opening<2.945) {
        page.style.setProperty("--ink",smooth(1.899,2.11,o));
        page.style.setProperty("--pen",smooth(1.94,2.728,o));
        page.style.setProperty("--sign",smooth(2.327,2.799,o));
        if (page.inert && o>=2.503) {
          page.inert=false;
          if(document.activeElement!==home && mayFocus())learn.focus({preventScroll:true});
        }
      }
      const p=flight(t,aspect),land=smooth(2.397,3.839,t),tuck=smooth(3.543,4.172,t);
      const arrived=smooth(2.11,4.172,t),open=smooth(.169,1.717,o),step=smooth(.213,1.43,o);
      const peel=smooth(0,.31,o),turn=smooth(.21,.793,o);
      const rise=smooth(.572,1.12,o),flat=smooth(1.118,1.91,o),recede=smooth(.866,1.51,o);
      const unfoldY=smooth(.996,1.798,o);
      const depth=1/p.r,swing=(1-land)*sin(t*4.19+.101);
      const hop=sin(step*PI);
      const high=(1-unit)*.619;
      const wide=!folio.narrow;
      const {perchX,perchY}=folio;
      const ox=p.x*5*depth+step*perchX;
      const oy=p.y*5*depth+mix(high,perchY,step)+.38*hop;
      const oz=7.5-7.5*depth-step*.16;
      owl.node.position.set(ox,oy,oz);
      owl.node.scale.setScalar(mix(unit,folio.size,step));
      owl.node.rotation.set(.081*(1-land),-.231*swing+.139*step,.172*swing+.069*hop);
      const idleTilt=.119*bell(t,4.681,.38)-.154*bell(t,5.878,.82)+.058*sin(t*1.418);
      const tilt=(.813*idleTilt+.173*step-.093*hop)*tuck;
      const look=.116*warmth+bell(t,4.296,.265)*.34+.43*bell(o,.26,.44)+.183*step+.047*sin(1.49*t);
      const shut=(at)=>bell(at,0,.063);
      const blink=calm?0:max(shut(t-3.837),shut(t-5.394),shut(o-.206),shut(o-1.48),shut(((t+1.47)%4.3)-1.146));
      owl.pose({t,phase:p.beat,power:p.thrust*(1-.147*land),fold:tuck-.272*hop,
        tilt,nod:tuck*look,turn:step*(wide?.365:-.152)+.044*sin(t*1.73),blink,grasp:land});
      if(t<3.76&&sin(p.beat)<-.59&&sin(flight(before,aspect).beat)>=-.59)foley("feather");

      // Talons carry the smaller envelope. At the sill it floats towards the reader.
      const float=smooth(3.237,4.282,t),ew=mix(.634,1,float)*unit;
      const flyX=p.x*5*depth+.079*sin(t*4.19+.101)*unit*(1-land),flyY=p.y*5*depth+high-1.195*unit;
      const ey=-.526*unit+.056*(1-unit)+.016*sin(t*2.3);
      // Release forward before descending past the front edge of the sill.
      const reach=smooth(3.035,3.434,t);
      const ez=mix(7.5-7.5*depth+.288*unit,1.081,reach);
      const distance=(7.5-ez)/1.5;
      const tx=(folio.x-w*.5)*distance/h,ty=(.5*h-folio.y)*distance/h;
      const sw=folio.width/h*distance/letter.width,sh=folio.height/h*distance/(3*letter.h);
      letter.root.position.set(mix(flyX,tx,recede),mix(mix(flyY,ey,float),ty,unfoldY),ez);
      letter.root.rotation.set(.132*swing-.055*turn*(1-flat),.191*swing+.031*sin(t*1.77)*(1-flat)*float,
        .081*swing+.0082*cos(t*2.15)*float*(1-flat));
      letter.root.scale.set(mix(ew,sw,flat),mix(ew,sh,flat),ew);
      letter.open(peel,turn,rise,flat);
      letter.seal.scale.multiplyScalar(1+.052*warmth);
      letter.insert.position.y*=1-unfoldY;
      letter.pocket.position.y=-4.169*smooth(.723,1.611,o);
      letter.pocket.rotation.z=-.127*smooth(.786,1.42,o);
      letter.root.visible=phase!=="choice";
      flash.position.set(0,ey-.087,1.53);
      flash.intensity=(.032+.083*warmth)*float*(1-peel)+.673*bell(o,.245,.123)+.423*bell(o,.963,.223);
      sun.intensity=.52+1.315*arrived;
      bounce.intensity=.12+.532*arrived;
      rim.intensity=3.83-.691*arrived;
      hemi.intensity=.697+.467*arrived;
      lake.aspect.value=aspect;lake.time.value=t;
      lake.arrival.value=arrived;lake.open.value=open;
      rail(t,smooth(2.563,3.853,t),aspect,step,ox,unit);
      sparks(t,o,aspect,unit,ey);
      renderer.render(scene,camera);
    }
    $("post-lesson").textContent=stage>=10?word("自由练习","Free practice"):stage>=4?word("继续入学","Resume lessons"):word("先去选择魔杖","Meet your wand");
    $("post-fast").textContent=stage>=10?word("挑战阿木","Face Timber"):word("跳过教程","Skip the tutorial");
    bind(wax,"click",read);
    bind(stageBox,"click",()=>{if(phase==="flight")read();});
    bind(skip,"click",()=>{sound.unlock();fast();});
    bind(home,"click",()=>answer("home"));
    bind(learn,"click",()=>answer("learn"));
    bind(play,"click",()=>answer("duel"));
    bind(dlg,'pointerdown',()=>{
      dlg.classList.remove('key-control');
      // On a real press, start activating the audio device before breaking wax.
      if(!sound.muted && !sound.ctx)sound.unlock();
    });
    bind(dlg,"cancel",e=>{e.preventDefault();back();});
    bind(dlg,"keydown",e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      dlg.classList.add('key-control');
      if(e.key==="Escape"){e.preventDefault();if(!e.repeat)back();return;}
      if(phase==="sealed" && (e.key==="Enter"||e.code==="Space") && document.activeElement!==skip) {
        e.preventDefault();if(!e.repeat)read();return;
      }
      if(phase==="choice"&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){
        e.preventDefault();(e.key==="ArrowRight"||e.key==="ArrowDown"?play:learn).focus({preventScroll:true});return;
      }
      if(e.repeat&&(e.code==="Space"||e.key==="Enter"))e.preventDefault();
    });
    stageBox.prepend(canvas);
    setPhase("flight");
    dlg.inert=!mayFocus();
    dlg.showModal();
    dlg.inert=false;
    layout();
    if(interrupted || calm)fast();
    else if(mayFocus())skip.focus({preventScroll:true});
    act(0);
    return {step:act,first,dispose,back};
  }
  root.AcademyPost={show};
})(window);
