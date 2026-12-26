/* Small, persistent GPU batches. The seal and motes share the physical origin
   of each cast, including the wand's motion, rather than a screen coordinate. */
(function(root){
  "use strict";
  const T=root.THREE, ids=["stupefy","protego","expelliarmus","terra","patronum"];
  const violet=new T.Color(0x9fcaff), calm=matchMedia("(prefers-reduced-motion:reduce)");
  const quad=new T.PlaneGeometry(2,2);
  const mist={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,toneMapped:false};
  const vertexShader=`varying vec2 xy;
    void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const etch=`
  varying vec2 xy;
  uniform vec3 tint;
  uniform float clock,opacity,points,soft;
  float ink(float v,float w){
    float fw=max(fwidth(v),.0002);
    return (1.-smoothstep(w-.58*fw,w+.58*fw,abs(v)))*min(1.,w*2./fw);
  }
  float glint(float d,float size){return exp(-abs(d)*size);}
  void main(){
    float r=length(xy)+.00001;
    float a=atan(xy.y,xy.x);
    float turn=a+clock*.34;
    float hand=a-clock*.23;
    float lattice=cos(hand*points);
    float band=ink(r-.697,.007)+.36*ink(r-.742,.004)+.45*ink(r-.518,.005);
    float minute=ink(sin(30.*turn),.11)*(smoothstep(.757,.77,r)-smoothstep(.828,.837,r));
    float hour=ink(sin(turn*6.),.071)*(smoothstep(.718,.73,r)-smoothstep(.868,.877,r));
    float curl=.69*ink(r-.43-.257*lattice,.008);
    float window=.066*glint(r-.658,16.)+.19*glint(r-.701,47.);
    float petal=ink(r-.421+.205*lattice,.0045)+.38*ink(r-.339+.205*lattice,.007);
    float bead=length(vec2(r-.701,sin(hand*points*.5)*.42));
    float studs=ink(bead-.046,.009)+1.43*glint(bead,42.);
    float sweep=pow(max(0.,cos(a*3.+clock*.94)),7.);
    float corona=glint(r-.831,87.)*sweep+.09*glint(r-.804,17.);
    float ray=pow(max(0.,cos(a*4.+.4)),36.)*glint(r,4.)+.24*glint(r,6.);
    float geometry=.72*band+.65*minute+.97*hour+studs+curl+.65*petal;
    vec3 color=mix(sqrt(tint),vec3(1.),clamp(studs,.0,1.)*.49);
    float lumen=window+corona*.51+geometry*(.58+.19*sweep)+ray*.82;
    color+=vec3(.53,.34,.08)*(.81*hour+.46*minute+.28*petal);
    gl_FragColor=vec4(color,opacity*min(1.,lumen)*(1.-smoothstep(.91,1.,r))*(1.-soft*.15));
  }`;
  function seal(parent){
    const uniforms={clock:{value:0},opacity:{value:0},tint:{value:new T.Color()},points:{value:5},soft:{value:0}};
    const node=new T.Mesh(quad,new T.ShaderMaterial({...mist,uniforms,vertexShader,fragmentShader:etch}));
    node.frustumCulled=false;node.visible=false;node.renderOrder=7;parent.add(node);
    function reveal(point,time,spell,color,radius,gain,tilt,flat=false){
      node.visible=gain>.008;
      if(!node.visible)return;
      node.position.copy(point);
      node.rotation.set(flat?-Math.PI/2:.12,tilt,0);
      node.scale.setScalar(radius);
      uniforms.tint.value.copy(color||violet);
      uniforms.clock.value=time;
      uniforms.points.value=[5,6,3,4,8][ids.indexOf(spell)]||6;
      uniforms.opacity.value=gain;
      uniforms.soft.value=flat?1:0;
    }
    return {node,reveal};
  }
  // One stream of drifting embers per player. Each ember has a fixed seed.
  let seeds;
  function plume(parent) {
    if(!seeds){
      seeds=new T.BufferGeometry();
      const attrs=[];
      for(let i=0;i<154;i++) attrs.push((i+.5)/154,(i*.618034)%1,(i*.328132)%1);
      seeds.setAttribute("position",new T.Float32BufferAttribute(attrs,3));
    }
    const uniforms={t:{value:0},tint:{value:new T.Color()},gain:{value:1},factor:{value:1},
      fan:{value:1},span:{value:1},phase:{value:1}};
    const trail=new T.Points(seeds,new T.ShaderMaterial({...mist,uniforms,
      vertexShader:`
        varying float brightness,gold,flare;
        uniform float t,factor,fan,span,phase;
        void main(){
          float u=fract(position.x+t*.81);
          float a=position.y*6.2831853+u*4.+t*1.51;
          float dust=position.z;
          float diameter=.082+.65*dust*dust;
          float plume=sin(u*3.14159265);
          vec3 point=vec3(-u*span,cos(a)*plume*diameter+u*(.22-.36*phase),sin(a)*plume*diameter);
          point.y+=fan*plume*(.83-.75*dust);
          vec4 eye=modelViewMatrix*vec4(point,1.);
          gl_Position=projectionMatrix*eye;
          flare=smoothstep(.86,.997,dust);
          gl_PointSize=clamp(factor*(.027+.074*dust+.104*flare)/max(1.,-eye.z),1.,56.);
          gold=step(.71,position.y);
          brightness=plume*(.64+.29*cos(a*2.+dust*5.));
        }`,
      fragmentShader:`
        uniform vec3 tint;uniform float gain;
        varying float brightness,gold,flare;
        void main(){
          vec2 d=abs(gl_PointCoord-.5);
          float c=exp(-12.*length(d))+.19*exp(-6.*length(d));
          float crossLight=exp(-27.*min(d.x,d.y)-6.*max(d.x,d.y));
          vec3 rgb=mix(sqrt(tint),vec3(1.,.72,.29),gold);
          gl_FragColor=vec4(rgb+vec3(.29),brightness*gain*(1.42*c+crossLight*flare));
        }`
    }));
    trail.visible=false;trail.frustumCulled=false;trail.renderOrder=8;parent.add(trail);
    return {trail,uniforms};
  }
  function channel(parent) {
    const mount=seal(parent), pin=seal(parent), embers=plume(parent);
    const aim=new T.Vector3();
    return {
      hide(){mount.node.visible=pin.node.visible=embers.trail.visible=false;},
      cast(w,p,time,spell,tip,head,f,a,sign) {
        const color=w.fxColors[spell]||violet, ground=spell==="terra";
        const len=tip.distanceTo(head), energy=calm.matches?.46:1;
        const k=Math.min(1,len*2), q=Math.sin(Math.PI*Math.min(1,f));
        const dst=aim.copy(tip);dst.z+=.032;
        mount.reveal(dst,time,spell,color,.37+.44*k,a*(.41+.47*q)*energy,sign*(ground?0:.81),ground);
        const end=aim.copy(head);
        if(ground)end.y+=.06;
        pin.reveal(end,time*1.25,spell,color,(ground?.84:.59)*(.49+.56*k),a*(.57+q*.17)*energy,-sign*.98,ground);
        const {trail,uniforms:u}=embers;
        trail.visible=!calm.matches&&len>.12;
        trail.position.copy(head);
        trail.quaternion.copy(p.group.quaternion);
        trail.scale.set(sign,1,1);
        u.span.value=Math.min(len,4.8);u.t.value=time;
        u.tint.value.copy(color);u.gain.value=a*k*1.08;
        u.fan.value=ground?1:0;u.phase.value=spell==="expelliarmus"?1:0;
        u.factor.value=w.renderer.domElement.height*1.24;
      }
    };
  }
  function ambience(w){
    const wand=seal(w.scene),halo=seal(w.scene),glyph=seal(w.scene),tip=new T.Vector3();
    return function(){
      wand.node.visible=halo.node.visible=glyph.node.visible=false;
      const t=calm.matches?0:w.time;
      if(w.cameraMode==="gallery"&&!w.fitting&&w.gallerySpell){
        const wiz=w.wiz1;
        wiz.charge.getWorldPosition(tip);
        tip.z-=.066;
        const boost=Math.exp(-Math.max(0,w.time-(w.previewAt??-100))*2.7);
        const tint=wiz.charge.material.color;
        wand.reveal(tip,t*.73,w.gallerySpell.id,tint,wiz.group.scale.y*(.264+.186*boost),.47+.38*boost,.47);
      }
      if(w.practiceGroup.visible){
        const id=w.activePropId, tint=w.fxColors[id]||violet;
        const alive=w.propTriggered?Math.max(0,1-w.propAnimT/1.24):0;
        tip.set(2.2,1.18,.041);
        glyph.reveal(tip,t*.58,id,tint,.94+.28*alive,.52+.24*alive,0,true);
        tip.set(2.2,2.28+.059*Math.sin(t*1.84),-.33);
        halo.reveal(tip,t*.39,id,tint,1.05+.28*alive,.33+alive*.26,.15);
      }
    };
  }
  root.AstralInk={channel,ambience};
})(window);
