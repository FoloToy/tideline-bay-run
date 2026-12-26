/* Westmere · strokes of light. Every live spell has a single, reusable ribbon buffer.
 * The lines are authored in world units, with a one-pixel coverage floor on small screens.
 * All motion is sampled from the game clock, including the branching lightning. */
(function (root) {
  "use strict";
  const T = root.THREE, { sin, cos, PI, sqrt } = Math, TAU = PI * 2;
  const sat = n => Math.min(1, Math.max(0, n));
  const rand = n => { const x = sin(n * 73.1 + 1.8) * 47332.13; return x - Math.floor(x); };
  const ice = [1.04, 1.54, 2.3], snow = [1.6,1.76,1.94], blue = [.049,.32,1.5];
  const water = [.035,1.14,1.75], jade = [.075,1.33,.72], brass = [1.48,.81,.23];
  const flame = [2.35,.177,.037], hot = [2.12,1.35,.61];

  class Ribbons {
    constructor(group) {
      const n = 2048, geo = new T.BufferGeometry();
      const pos = this.pos = new Float32Array(n*3);
      const tint = this.tint = new Float32Array(n*4);
      const uv = this.uv = new Float32Array(n*2);
      for (const [key, data, size] of [["position",pos,3],["radiance",tint,4],["uv",uv,2]])
        geo.setAttribute(key, new T.BufferAttribute(data, size).setUsage(T.DynamicDrawUsage));
      this.idx = new Uint16Array(n*3);
      geo.setIndex(new T.BufferAttribute(this.idx,1).setUsage(T.DynamicDrawUsage));
      const mat = new T.ShaderMaterial({
        transparent:true, blending:T.AdditiveBlending, side:T.DoubleSide, depthWrite:false,
        vertexShader:`
          attribute vec4 radiance;
          varying vec4 tint; varying vec2 st;
          void main() {
            tint=radiance; st=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec4 tint; varying vec2 st;
          void main(){
            float x=abs(st.x), glow=max(0.,1.-x);
            float core=1.-smoothstep(.06,.43,x);
            float density=mix(glow*glow,core*.82+glow*glow*.18,st.y);
            gl_FragColor=vec4(tint.rgb,density*tint.a);
            #include <colorspace_fragment>
          }`
      });
      mat.forceSinglePass=true;
      const mesh=this.mesh=new T.Mesh(geo,mat);
      mesh.frustumCulled=false;
      mesh.renderOrder=8;
      group.add(mesh);
    }
    start(alpha, pixel) {
      this.i=0; this.n=0; this.alpha=alpha; this.min=pixel;
    }
    point(x,y,z,dx,dy,width,col,power,sharp,first) {
      let i=this.i;
      const w=Math.max(width,this.min), scale=w/(Math.hypot(dx,dy)||1);
      const a=power*this.alpha*width/w;
      for(let k=-1;k<=1;k+=2,i++) {
        this.pos[i*3]=x-dy*scale*k; this.pos[i*3+1]=y+dx*scale*k; this.pos[i*3+2]=z;
        this.tint[i*4]=col[0]; this.tint[i*4+1]=col[1]; this.tint[i*4+2]=col[2]; this.tint[i*4+3]=a;
        this.uv[i*2]=k; this.uv[i*2+1]=sharp;
      }
      if(!first) {
        const ids=this.idx;
        ids[this.n++]=i-4; ids[this.n++]=i-3; ids[this.n++]=i-2;
        ids[this.n++]=i-3; ids[this.n++]=i-2; ids[this.n++]=i-1;
      }
      this.i=i;
    }
    ray(x,y,z,dx,dy,width,col,power,sharp=0) {
      if(width>.17 && sharp===0) {
        for(let i=-5;i<=5;i++){
          const q=i*.2, falloff=1-q*q;
          this.point(x+dx*q,y+dy*q,z,dx,dy,width*sqrt(falloff),col,power*falloff*falloff,0,i===-5);
        }
        return;
      }
      this.point(x-dx,y-dy,z,dx,dy,width*.13,col,0,sharp,true);
      this.point(x,y,z,dx,dy,width,col,power,sharp,false);
      this.point(x+dx,y+dy,z,dx,dy,width*.13,col,0,sharp,false);
    }
    star(x,y,z,r,col,angle=0,amount=1) {
      const dx=r*cos(angle),dy=r*sin(angle);
      this.ray(x,y,z,dx,dy,r*.121,col,amount,1);
      this.ray(x,y,z,-dy*.82,dx*.82,r*.121,col,amount,1);
      this.ray(x,y,z,r*.75,0,r*.56,col,amount*.39);
    }
    arc(x,y,z,rx,ry,tilt,phase,len,w,col,power=1,n=34) {
      const a=cos(tilt),b=sin(tilt);
      for(let i=0;i<=n;i++){
        const f=i/n,u=phase+len*f,s=sin(u),c=cos(u),t=sin(PI*f);
        this.point(x+a*rx*c-b*ry*s,y+b*rx*c+a*ry*s,z+.127*s,
          -a*rx*s-b*ry*c,-b*rx*s+a*ry*c,w*sqrt(Math.max(0,t)),col,power*(.23+.77*t),.8,i===0);
      }
    }
    flush(){
      const g=this.mesh.geometry;
      this.mesh.visible=this.n>0;
      g.setDrawRange(0,this.n);
      if(!this.n)return;
      for (const key in g.attributes) g.attributes[key].needsUpdate=true;
      g.index.needsUpdate=true;
    }
  }

  // White metal. Blue exhaust separates the hot gold core from the windows behind it.
  function comet(p, t, reach) {
    const r=p.ink, length=Math.min(3.65,reach), k=sat(reach*2);
    for(let j=0;j<12;j++){
      const side=j%2?1:-1,h=j<2?0:(.08+.29*rand(j))*side;
      const span=length*(j<2?1:.45+.55*rand(j+22));
      const col=j===0?blue:j===1?ice:j%4===0?brass:j%3?blue:ice;
      for(let i=0;i<=28;i++){
        const u=i/28,y=h*sin(u*3.1+sin(t*5+j)*1.2*u)*k, bend=sin(u*5+j+t*3)*.055*u;
        const w=j===0?.29:j===1?.068:j%2?.018:.036;
        r.point(-u*span,y+bend,.044*cos(j+u*5),-1,0,w*(1-u*.8),col,k*(1-u)*(j<2?.97:.81),j===0?0:.85,i===0);
      }
    }
    r.arc(-.07,.02,0,.44,.135,.53,t*4,5.92,.024,brass);
    r.arc(-.095,-.016,0,.46,.191,-.56,-t*4,5.86,.018,ice);
    r.ray(0,0,.03,.74,0,.54,blue,.65);
    r.star(0,0,.08,.56,snow,.12*sin(t*3),1.5);
    r.star(0,0,.09,.33,brass,.76,1.06);
    r.ray(-.145,0,.09,.94,0,.029,hot,.93,1);
    for(let j=0;j<24;j++){
      const u=(rand(j+2)+t*.47)%1, s=(rand(j+31)-.5)*u*.96;
      const x=-length*u,y=s*k+.058*sin(j+u*4),a=sin(PI*u)*k;
      if(j%6===1)r.star(x,y,0,.108,ice,.21,a);
      else r.ray(x,y,0,.052+.073*rand(50+j),s*.04,.018,j%3?ice:brass,a,.78);
    }
  }

  // Fire. The same joints drive the white core, penumbra and all fork roots.
  const fireWidths=[.224,.091,.035,.018];
  function lightning(p,t,reach) {
    const r=p.ink, amp=sat(reach*.71), n=36;
    const path=p.bends;
    for(let i=0;i<=n;i++){
      const u=i/n;
      const zig=(rand(i*1.3)-.5)*.26+.092*sin(i*.88+t*7)+.119*cos(i*.53-t*6);
      path[i]=zig*amp*Math.min(1,u*11,(1-u)*11);
    }
    for(let j=0;j<4;j++)for(let i=0;i<=n;i++){
      const u=i/n, heat=.84+.12*sin(t*14-u*17);
      const width=fireWidths[j]*(.68+.44*rand(i+6));
      const y=path[i]+(j===3?amp*.071*sin(u*31+t*8)*sin(u*PI):0);
      r.point(reach*(u-1),y,0,1,0,width,j<2?flame:j===2?hot:brass,heat*(j===0?.61:1.08),j<1?0:.96,i===0);
    }
    for(let j=0;j<7;j++){
      const base=4+j*4, up=j%2?1:-1;
      for(let i=0;i<=8;i++){
        const u=i/8;
        const y=path[base]+amp*up*(u*(.19+.29*rand(j))+.125*(rand(i*j+j+i)-.5)*Math.min(1,u*6)+.047*sin(u*9+t*7)*u);
        const x=reach*(base/n-1)+u*amp*(j%3===1?-.65:.77);
        r.point(x,y,0,1,0,.031*(1-u*.67),j%3?flame:hot,1-u*.75,.63,i===0);
      }
      if(j%2===1)r.star(reach*(base/n-1),path[base],.03,.15,hot,.44,amp*.86);
    }
    r.ray(0,0,0,.57,0,.52,flame,.65);
    r.star(0,0,.05,.32,hot,.35,1.32);
    r.star(-reach,0,0,.24,hot,-.33,.86);
    for(let j=0;j<27;j++) {
      const u=rand(j+9), y=(rand(j)-.5)*.98*amp;
      r.ray(-u*reach,y+.07*sin(t*6+j),0,.067,.021,.026,j%4?flame:brass,.65,.8);
    }
  }

  // Water. Open, crossing crescents rather than a closed opaque disc.
  function tide(p,t,reach,impact=false) {
    const r=p.ink,k=sat(reach*.7);
    for(let j=0;j<10;j++){
      const turn=j%2===0?1:-1, phase=turn*t*(2.67+rand(j+41))+.628*j;
      const tilt=turn*(.39+sin(t*2+j)*.136);
      const rx=.48+.27*rand(j),ry=.214+rand(j+10)*.206;
      const hue=j%4===0?ice:j%2?blue:water;
      r.arc(0,0,0,rx,ry,tilt,phase,4.34,j<2?.102:j%3===1?.04:.02,hue,j<2?.69:1.02);
      const h=phase+2.17,x=rx*cos(h)*cos(tilt)-ry*sin(h)*sin(tilt),y=rx*cos(h)*sin(tilt)+ry*sin(h)*cos(tilt);
      if(j%3===0)r.star(x,y,.08,.126,ice,.3,.88);
      r.ray(x,y,0,.32,0,.32,hue,.45);
    }
    r.star(0,0,.04,.27,ice,-.21,.95);
    r.ray(0,0,0,.98,0,.64,blue,.27);
    if(impact)return;
    for(let j=0;j<7;j++)for(let i=0;i<=26;i++){
      const u=i/26, dx=u*Math.min(reach,2.62);
      const y=(.36-.21*u)*sin(dx*3+t*5+j*.47);
      r.point(-dx,y,.07*cos(dx*3+t*5+j*.47),1,0,j===1?.17:.025,j%2?blue:water,(1-u)*.66*k,.35,i===0);
    }
  }

  // A curved enamel plate. Inlays, hammered glass facets and the raised rim
  // share a texture across all three sets, including the practice dummy.
  let enamel;
  function escutcheon(){
    if(enamel)return enamel;
    const c=document.createElement("canvas");
    c.width=768; c.height=960;
    const ctx=c.getContext("2d");
    ctx.translate(384,480);ctx.scale(4,4);
    const glass=ctx.createLinearGradient(-64,-100,57,99);
    for(const [u,col] of [[0,"#54ffb9"],[.25,"#087a62"],[.53,"#043e52"],[.84,"#0b846d"],[1,"#79ffb4"]])glass.addColorStop(u,col);
    const outline=new Path2D("M0 -110 Q32 -77 84 -72 Q87 49 0 111 Q-87 49 -84 -72 Q-32 -77 0 -110Z");
    const stroke=(path,color,width,scale=1)=>{
      ctx.save();ctx.scale(scale,scale);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(path);ctx.restore();
    };
    ctx.save();
    ctx.clip(outline);ctx.fillStyle=glass;ctx.fillRect(-96,-120,192,240);
    for(let i=0;i<12;i++)for(let j=0;j<13;j++){
      const cx=i*19-95,cy=(j+(i%2)*.5)*22-135;
      ctx.beginPath();
      for(let k=0;k<6;k++) ctx.lineTo(cx+12.6*cos(k*PI/3),cy+12.6*sin(k*PI/3));
      ctx.closePath();ctx.fillStyle='rgba(126,255,207,'+(rand(i*40+j)*.138)+')';ctx.fill();
      ctx.strokeStyle="#aaffdb46";ctx.lineWidth=.59;ctx.stroke();
    }
    ctx.fillStyle="#88ffcd19";ctx.fill(new Path2D("M-90 -82 L0 -114 L0 114Z M0 -114 L80 -73 L0 -51Z"));
    ctx.restore();
    ctx.lineJoin="round";
    stroke(outline,"#1c6b60",6);
    stroke(outline,"#d0ffe4",2.8);
    stroke(outline,"#ffdd87",1.49,.94);
    stroke(outline,"#5fffc9",.7,.88);
    const star=new Path2D("M0 -54 Q2 -5 27 -3 Q2 1 0 42 Q-2 1 -27 -3 Q-2 -5 0 -54Z");
    ctx.fillStyle="#f5ffec";ctx.fill(star);
    stroke(new Path2D("M0 -76 L40 -6 L0 68 L-40 -6Z"),"#64ffd4",2);
    stroke(new Path2D("M0 -61 L31 -5 L0 53 L-31 -5Z"),"#99ffc8",1);
    for(let i=0;i<2;i++) {
      ctx.scale(-1,1);
      stroke(new Path2D("M-51 -36 Q-45 37 0 80 M-42 4 Q-56 -6 -61 -30 Q-44 -18 -42 4 M-30 31 Q-48 30 -55 8 Q-34 17 -30 31 M-18 57 Q-38 55 -43 37 Q-21 42 -18 57"),"#ffdd87",1.62);
      stroke(new Path2D("M-48 -36 Q-16 -40 -13 -73 Q-36 -59 -48 -36"),"#8fffc2",1.54);
      ctx.fillStyle="#b9ffe4";ctx.fill(new Path2D("M-63 -65 L-56 -55 L-63 -45 L-70 -55Z"));
    }
    enamel=new T.CanvasTexture(c);enamel.colorSpace=T.SRGBColorSpace;
    return enamel;
  }
  function shieldMesh(){
    const geo=new T.PlaneGeometry(1.75,2.17,16,20), pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,.31*(1-pos.getX(i)**2-.58*pos.getY(i)**2));
    const mat=new T.MeshBasicMaterial({map:escutcheon(),transparent:true,side:T.DoubleSide,depthWrite:false});
    mat.forceSinglePass=true;
    return new T.Mesh(geo,mat);
  }
  function shield(p,x,k,flare,alpha,t){
    p.group.visible=k>.01&&alpha>.01;
    if(!p.group.visible)return;
    const sign=x>0?-1:1;
    p.group.position.set(x+.355*sign,1.6,.32);
    p.group.scale.setScalar(k*(.853+.024*flare));
    p.plate.rotation.set(-.07,sign*(.74+.06*sin(t*2)),-sign*.064);
    p.plate.material.opacity=(.735+.13*flare)*alpha;
    p.plate.material.color.setRGB(1+flare,1.17+flare,1.12+flare);
    const r=p.ink;
    r.start(alpha,.014);
    for(let i=0;i<6;i++){
      const u=i%2?1:-1, phase=t*(2.4+.3*i)+1.31*i;
      r.arc(0,0,.19,.85+.022*i,.24+.017*i,.33*u,phase,3.76,i===0?.062:.021,i===2?brass:jade,.75);
      const a=phase+1.88, px=.9*cos(a),py=.27*sin(a);
      if(i%2===0)r.star(px*.946-.324*u*py,px*.324*u+py*.946,.24,.104,snow,.109,.69);
    }
    r.ray(.195*sign,-.015,.41,.42,0,.56,jade,.46+.29*flare);
    r.star(.195*sign,-.015,.42,.34,ice,.05,.85+.15*flare);
    r.flush();
  }

  // Six-sided, split-capped amber crystals. Chamfered edges and fractured side
  // planes use different vertex colours, so dozens of pieces need only one draw.
  let crystal;
  function quartz(){
    if(!crystal){
      const pos=[], tint=[];
      function tri(a,b,c,low,mid=low,high=mid){pos.push(...a,...b,...c);tint.push(...low,...mid,...high);}
      const rim=[2.16,1.23,.24], foot=[.019,.009,.047];
      const point=(j,k,y)=>[cos(j*TAU/6)*k,y,sin(j*TAU/6)*k];
      const tip=[-.26,1,.13];
      for(let j=0;j<6;j++){
        const a=point(j,.69,0),b=point(j+1,.69,0);
        const v=point(j,1,.6+rand(j)*.17),w=point(j+1,1,.6+rand((j+1)%6)*.17);
        const u=point(j+.075,1,.6+rand(j)*.17),q=point(j+.075,.69,0);
        const shade=rand(j+7),side=[.054+shade*1.04,.027+shade*.16,.045+shade*.015],cap=[.61+shade,.14+shade*.42,.051+shade*.104];
        tri(a,q,v,foot,foot,rim); tri(v,q,u,rim,foot,rim);
        tri(q,b,u,foot,foot,side); tri(u,b,w,side,foot,side.map(x=>x*.71));
        const bevel=w.map((x,i)=>x*.94+.06*tip[i]);
        const lip=u.map((x,i)=>x*.94+.06*tip[i]);
        tri(v,u,tip,rim);tri(lip,bevel,tip,cap,side,rim);
        tri(u,w,bevel,rim);tri(u,bevel,lip,rim);
      }
      crystal=new T.BufferGeometry();
      crystal.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      crystal.setAttribute("color",new T.Float32BufferAttribute(tint,3));
    }
    const m=new T.InstancedMesh(crystal,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),64);
    m.frustumCulled=false;
    return m;
  }
  function grow(p,x,y,z,radius,height,angle,twist){
    const o=p.sample;
    o.position.set(x,y,z);
    o.rotation.set(.09,twist,angle,"ZXY");
    o.scale.set(radius,height,radius);
    o.updateMatrix();p.crystals.setMatrixAt(p.crystals.count++,o.matrix);
  }
  function earth(p,reach,alpha){
    const r=p.ink, under=p.crystals;
    under.visible=true;under.count=0;
    for(let i=0;i<15;i++){
      const d=i*.431+.072,ahead=reach-d;
      if(ahead<0||ahead>3.47)continue;
      const bloom=sat(ahead/.5)*sat((3.47-ahead)/1.4)*alpha;
      const h=(.76+.74*rand(i+119))*bloom;
      const x=-ahead,z=(rand(i+8)-.5)*.39;
      const lean=-.53+rand(i)*.74;
      grow(p,x,-.024,z,.24*bloom,h,lean,i*1.38);
      grow(p,x+.084,-.02,z+.18,.137*bloom,h*.62,lean+.48,2+i);
      for(let j=0;j<3;j++){
        const phase=rand(i*8+j),u=sat(ahead/2.12),fly=Math.max(0,sin(PI*u));
        if(fly>.04) grow(p,x+(phase-.5)*u*.94,.07+(h*.56+phase*.87)*fly,z+.31,.049*fly*alpha,.138*fly*alpha,phase*8+u*6,i);
      }
      r.star(x-h*sin(lean)-.046,h*cos(lean),z+.08,.126,brass,.14,bloom);
      r.ray(x,.052,z+.28,.54,0,.23,flame,bloom*.44);
    }
    under.instanceMatrix.needsUpdate=true;
    const span=Math.min(3.47,reach);
    for(let j=0;j<3;j++)for(let i=0;i<=24;i++){
      const u=i/24;
      r.point(-u*span,.012+.033*rand(i+j),.33+rand(i+9*j)*.27,1,0,j===0?.135:.027,j===0?flame:brass,1-u,.53,i===0);
    }
    r.arc(-.19,.039,.16,.77,.139,0,.19,5.94,.032,brass,.96);
  }

  function create(parent){
    const group=new T.Group(),guard=new T.Group();
    parent.add(group,guard);
    const crystals=quartz(),plate=shieldMesh();
    group.add(crystals);guard.add(plate);
    group.visible=guard.visible=false;
    return {veil:root.AstralInk.channel(parent),group,crystals,ink:new Ribbons(group),bends:new Float32Array(37),sample:new T.Object3D(),tip:new T.Vector3(),
      shield:{group:guard,ink:new Ribbons(guard),plate},shot:null};
  }
  function clear(p){
    p.shot=null;p.veil.hide();
    p.group.visible=p.shield.group.visible=p.crystals.visible=p.ink.mesh.visible=false;
  }
  function pillars(p,x,y,k){
    const m=p.crystals;
    p.group.visible=m.visible=k>.01; m.count=0;
    p.group.position.set(x,y,0); p.group.scale.setScalar(1);p.group.rotation.set(0,0,0);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      grow(p,.68*cos(a),0,.63*sin(a),.193,(1.22+.56*rand(i))*k,-.42*cos(a),a);
    }
    m.instanceMatrix.needsUpdate=true;
  }
  function wave(p,x,u,t){
    p.group.visible=true;
    p.group.position.set(x,1.45,.39); p.group.scale.setScalar(1.22+2.1*u);
    p.group.rotation.set(0,0,t*.87);
    p.ink.start(1-u,.014);
    tide(p,t,1,true);p.ink.flush();
  }
  function flight(world,p,wiz){
    const {spell,lane,f0,f,alpha}=p.shot;
    const ground=spell==="terra", tip=p.tip;
    if(wiz&&!ground&&f0===0) {
      wiz.charge.getWorldPosition(tip);
    }else tip.lerpVectors(lane.from,lane.to,f0);
    const head=p.group.position;
    head.lerpVectors(lane.from,lane.to,f);
    // Join the authored lane gradually. Recoil must not drag an already airborne projectile.
    if(wiz&&!ground&&f0===0){
      const blend=1-sat(f/.36);
      head.addScaledVector(tip,blend).addScaledVector(lane.from,-blend);
    }
    const sign=head.x<tip.x?-1:1;
    const time=world.calm.matches?0:world.time;
    if(!ground&&spell!=="expelliarmus")head.y+=.15*sin(PI*Math.abs(f-f0));
    const span=tip.distanceTo(head);
    const k=ground||spell==="expelliarmus"?1:.39+.61*sat(span/.85);
    p.group.visible=true;
    p.group.scale.set(sign*k,k,k);
    const dx=Math.abs(head.x-tip.x),dy=(head.y-tip.y)*sign,dz=(head.z-tip.z)*sign;
    p.group.rotation.set(0,ground?0:-Math.atan2(dz,Math.hypot(dx,dy)),ground?0:Math.atan2(dy,dx),"ZYX");
    p.ink.start(alpha,world.camera.aspect < .84 ? .027 : .013);
    if(spell==="stupefy")comet(p,time,span/k);
    if(spell==="expelliarmus")lightning(p,time,span);
    if(ground){
      earth(p,Math.abs(head.x-tip.x),alpha);
      // Keep the fault fixed in the stone, even as the hand recoils above it.
      if(wiz && !f0 && f<.56) {
        const source=wiz.charge.getWorldPosition(p.tip), strength=1-sat(f/.56);
        for(let j=0;j<3;j++)for(let i=0;i<=18;i++){
          const u=i/18,a=sin(PI*u),v=u*u;
          const x=(source.x+(lane.from.x-source.x)*u-head.x)*sign;
          p.ink.point(x+a*.102*sin(u*6+j*2), (source.y-head.y)*(1-v), (source.z-head.z)*(1-u),0,1,
            j===0?.071:.026,j===0?flame:brass,strength,.73,i===0);
        }
      }
    }
    if(spell==="patronum")tide(p,time,span/k);
    p.ink.flush();
    p.veil.cast(world,p,time,spell,tip,head,f,alpha,sign);
    if(alpha*3.2>world.spellLight.intensity){
      world.spellLight.position.copy(head);world.spellLight.position.z+=.38;
      world.spellLight.color.copy(world.fxColors[spell]);
      world.spellLight.intensity=alpha*3.2;
    }
  }
  root.AcademyArcana={create,clear,flight,shield,pillars,wave};
})(window);
