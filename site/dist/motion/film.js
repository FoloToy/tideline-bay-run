/* Shared real-time finishing pass. All light, depth and reflections derive from
 * the current 3D frame. HTML instruments and input surfaces stay at native DPI. */
(() => {
  "use strict";
  const T = window.THREE;
  if (!T) return;
  const levels = ["auto", "film", "light"];
  let level = "auto";
  try { level = localStorage.getItem("motion.graphics.v1") || level; } catch (_) {}
  if (!levels.includes(level)) level = "auto";
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")||{matches:false};
  const vertex = `
    varying vec2 uv0;
    void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
  `;
  // Extract highlights in linear space, then scatter at two scales.
  const scatter = `
    varying vec2 uv0;
    uniform sampler2D frame;
    uniform vec2 texel;
    uniform float knee;
    vec3 tap(vec2 offset) {
      vec3 s=texture2D(frame,uv0+offset*texel).rgb;
      float peak=max(s.r,max(s.g,s.b));
      return min(s,vec3(6.))*smoothstep(knee,knee+.72,peak);
    }
    void main(){
      gl_FragColor=vec4(.25*(tap(vec2(-1,-1))+tap(vec2(1,-1))+tap(vec2(-1,1))+tap(vec2(1,1))),1.);
    }
  `;
  const blur = `
    varying vec2 uv0;
    uniform sampler2D frame;
    uniform vec2 axis;
    void main(){
      vec3 a=texture2D(frame,uv0).rgb*.227027;
      a+=(texture2D(frame,uv0+axis*1.384615).rgb+texture2D(frame,uv0-axis*1.384615).rgb)*.316216;
      a+=(texture2D(frame,uv0+axis*3.230769).rgb+texture2D(frame,uv0-axis*3.230769).rgb)*.070270;
      gl_FragColor=vec4(a,1.);
    }
  `;
  const finish = `
    varying vec2 uv0;
    uniform vec2 texel,source;
    uniform float haze,boost,bloom,exposure,quality;
    uniform sampler2D frame,depthMap,small,wide;
    uniform mat4 inverseProjection,projection,world;
    uniform vec3 warmth;
    float hash(vec2 p) {return fract(52.982*.0001+52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    vec3 viewAt(vec2 uv){
      uv=(floor(uv/texel)+.5)*texel;
      vec4 v=inverseProjection*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
      return v.xyz/v.w;
    }
    vec2 projectUV(vec3 p){
      vec4 q=projection*vec4(p,1.);
      return q.xy/q.w*.5+.5;
    }
    float luma(vec3 a){return dot(a,vec3(.2126,.7152,.0722));}
    // Reconstruct subpixel edges from the local brightness gradient. This avoids
    // a multisampled floating-point depth buffer on integrated/mobile GPUs.
    vec3 edgeColor(vec2 uv){
      vec3 c=texture2D(frame,uv).rgb;
      if(quality<.5)return c;
      vec3 a=texture2D(frame,uv+texel*vec2(-.65,.65)).rgb;
      vec3 b=texture2D(frame,uv+texel*vec2( .65,.65)).rgb;
      vec3 d=texture2D(frame,uv+texel*vec2(-.65,-.65)).rgb;
      vec3 e=texture2D(frame,uv+texel*vec2( .65,-.65)).rgb;
      vec4 y=sqrt(max(vec4(0.),vec4(luma(a),luma(b),luma(d),luma(e))));
      float high=max(max(y.x,y.y),max(y.z,y.w)),low=min(min(y.x,y.y),min(y.z,y.w));
      if(high-low<max(.035,high*.11))return c;
      vec2 grad=vec2(y.x+y.y-y.z-y.w,y.x+y.z-y.y-y.w);
      grad=clamp(grad/(min(abs(grad.x),abs(grad.y))+.095),vec2(-4.),vec2(4.))*texel;
      vec3 smoothEdge=(texture2D(frame,uv+.26*grad).rgb+texture2D(frame,uv-.26*grad).rgb)*.5;
      return mix(c,mix(smoothEdge,(a+b+d+e)*.25,.28),.76);
    }
    // Screen-space ray march with a growing stride, then refine the crossing.
    // Don't reflect geometry that is behind the camera or outside this view.
    #if defined(ROAD) || defined(HALL)
    vec3 reflected(vec3 p,vec3 n,float seed,vec3 base){
      vec3 ray=reflect(normalize(p),n);
      float delta=.11, t=delta*(1.+seed*.65);
      float last=t;
      for(int i=0;i<19;i++){
        vec3 q=p+ray*t;
        if(q.z>-.12)break;
        vec2 uv=projectUV(q);
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
        float hit=viewAt(uv).z-q.z;
        if(hit>0. && hit<.20+delta*1.8){
          float hi=t,lo=last;
          for(int j=0;j<3;j++){
            float mid=(lo+hi)*.5;
            vec3 probe=p+ray*mid;
            vec2 at=projectUV(probe);
            if(viewAt(at).z>probe.z) hi=mid; else lo=mid;
          }
          uv=projectUV(p+ray*hi);
          vec2 edge=min(uv,1.-uv);
          float fade=smoothstep(.0,.06,min(edge.x,edge.y))*(1.-smoothstep(12.,47.,t));
          vec2 off=texel*vec2(.56,min(t*.5,3.));
          vec3 reflectedLight=texture2D(frame,uv).rgb*.5+.25*(texture2D(frame,uv+off).rgb+texture2D(frame,uv-off).rgb);
          return mix(base,min(reflectedLight,vec3(2.8)),fade);
        }
        last=t;t+=delta;delta*=1.245;
      }
      return base;
    }
    #endif
    void main(){
      vec2 uv=uv0;
      float seed=hash(gl_FragCoord.xy);
      vec2 radial=uv-.5;
      vec3 c=edgeColor(uv);
      vec3 p=viewAt(uv);
      vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(1e-10));
      if(-p.z<55. && quality>.5){
        // A compact view-space contact term under props, wheels and feet.
        float ao=0.;
        vec2 axis=vec2(cos(seed*6.283),sin(seed*6.283));
        float extent=clamp(.28*projection[1][1]/(-p.z*texel.y),3.,35.);
        for(int i=0;i<7;i++){
          vec3 d=viewAt(uv+axis*texel*(1.2+extent*(float(i)+.5)/7.))-p;
          float len=length(d);
          ao+=max(0.,dot(n,d)/max(.001,len)-.15)*(1.-smoothstep(.08,.72,len));
          axis=mat2(-.7374,-.6755,.6755,-.7374)*axis;
        }
        c*=1.-min(.40,ao*.155);
      }
      #if defined(ROAD) || defined(HALL)
        vec3 wn=mat3(world)*n;
        vec3 wp=(world*vec4(p,1.)).xyz;
        #ifdef HALL
          float floorMask=1.-smoothstep(.39,.48,wp.y);
        #else
          // Pavement alone tags alpha in the off-screen pass.
          float floorMask=1.-smoothstep(.68,.95,texture2D(frame,uv).a);
        #endif
        if(quality>.5 && wn.y>.955 && floorMask>.01 && p.z> -42.){
          float grazing=1.-clamp(dot(n,-normalize(p)),0.,1.);
          #ifdef ROAD
            float wet=.47+.15*sin(wp.z*1.8+wp.x*.98)+.1*sin(wp.x*2.23-wp.z*3.22);
            float reflectivity=(.12+.43*grazing*grazing)*wet;
            vec3 miss=vec3(.24,.33,.47);
          #else
            float reflectivity=.15+.32*grazing*grazing;
            vec3 miss=vec3(.026,.038,.11);
          #endif
          // Sample the geometric plane instead of the quantised depth
          // normal. Depth bands otherwise look like steps on a long straight.
          vec3 up=vec3(world[0].y,world[1].y,world[2].y);
          vec3 normal=normalize(mix(up,n,smoothstep(.012,.04,length(wn.xz))*.75));
          vec3 shine=reflected(p+normal*.028,normal,seed,miss);
          c=mix(c,shine,reflectivity*floorMask);
        }
      #endif
      #ifdef ROAD
        vec3 dir=normalize(mat3(world)*p);
        float distanceToSun=length(dir-normalize(vec3(.47,.197,-1.)));
        float mist=smoothstep(23.,165.,-p.z);
        float sun=exp(-distanceToSun*5.);
        vec3 dusk=mix(vec3(1.74,.76,.34),vec3(.32,.36,.71),smoothstep(.02,.44,dir.y));
        c=mix(c,c*dusk+vec3(.13,.047,.045),mist*.94);
        c+=vec3(1.,.465,.169)*sun*(.09+mist*1.6);
        if(texture2D(depthMap,uv).r>.99999){
          c+=vec3(4.,2.5,1.44)*(1.-smoothstep(.033,.036,distanceToSun));
        }
        if(boost>.01){
          float weight=boost*smoothstep(.19,.61,length(radial));
          vec3 speed=vec3(0.);
          for(int i=0;i<6;i++)speed+=texture2D(frame,uv-radial*(float(i)+seed)*.022*weight).rgb;
          c=mix(c,speed/6.,weight);
        }
      #endif
      vec3 glow=texture2D(small,uv).rgb*.54+texture2D(wide,uv).rgb*.82;
      c+=glow*bloom;
      if(haze>.001){
        vec3 light=vec3(0.);
        vec2 towards=source-uv;
        for(int i=0;i<10;i++){
          float u=(float(i)+seed)*.096;
          light+=texture2D(wide,uv+towards*u).rgb*(1.-u*.5);
        }
        c+=light*.10*haze*exp(-length(towards)*2.9);
      }
      // Soft shoulder with a little colour retained in the highlights.
      c=max(c,vec3(0.))*exposure;
      float lum=luma(c);
      c=mix(vec3(lum),c,1.035);
      c*=mix(vec3(.84,.94,1.07),warmth,smoothstep(.018,.55,lum));
      c*=1.-.235*smoothstep(.06,.51,dot(radial,radial));
      c=max(vec3(0.),c);
      vec3 film=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
      gl_FragColor=vec4(film,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(seed-.5)*.005;
    }
  `;
  const presets = {
    ROAD:  [.81,.44,.21,.76, [1.14,1.0,.88]],
    HALL:  [.99,.42,.26,.78, [1.03,1.01,1.06]],
    COURT: [.86,.25,.37,.85, [1.19,1.015,.86]],
    OCEAN: [.87,.25,.12,.8, [1.07,1.02,.99]]
  };
  class Lens {
    constructor(renderer, type) {
      this.r=renderer; this.type=type;
      this.supported=!!renderer?.capabilities?.isWebGL2 && renderer.extensions.has("EXT_color_buffer_float");
      this.slow=0;this.lite=false;
    }
    prepare(){
      const rt=(depth=false)=>new T.WebGLRenderTarget(2,2,{
        type:T.HalfFloatType,depthBuffer:depth,stencilBuffer:false,generateMipmaps:false
      });
      this.frame=rt(true);
      this.frame.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
      this.small=rt();this.temp=rt();this.wide=rt();this.blurTemp=rt();
      this.scene=new T.Scene();this.eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
      const material=(fs,values)=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fs,depthTest:false,depthWrite:false,
        uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}])),
        defines:{[this.type]:1},toneMapped:false});
      const [exposure,bloom,haze,knee,balance]=presets[this.type];
      const texel=new T.Vector2();
      this.bright=material(scatter,{frame:this.frame.texture,knee,texel});
      this.blur=material(blur,{frame:null,axis:new T.Vector2()});
      this.final=material(finish,{frame:this.frame.texture,depthMap:this.frame.depthTexture,small:this.small.texture,wide:this.wide.texture,
        texel,source:new T.Vector2(this.type==='ROAD'?.74:.32,.91),haze,exposure,bloom,warmth:new T.Vector3(...balance),quality:1,
        boost:0,world:null,projection:null,inverseProjection:null});
      this.screen=new T.Mesh(new T.PlaneGeometry(2,2),this.final);
      this.screen.frustumCulled=false;this.scene.add(this.screen);
    }
    pass(material,target){
      this.screen.material=material;
      this.r.setRenderTarget(target);
      this.r.render(this.scene,this.eye);
    }
    soften(input,tmp,target,spread){
      const u=this.blur.uniforms;
      u.frame.value=input.texture;u.axis.value.set(spread/target.width,0);
      this.pass(this.blur,tmp);
      u.frame.value=tmp.texture;u.axis.value.set(0,spread/target.height);
      this.pass(this.blur,target);
    }
    render(scene,cam,boost=0){
      const r=this.r;
      if(level==="light" && this.frame)this.dispose();
      if(!this.supported||level==="light"||r.getScissorTest()||r.getRenderTarget()){
        this.lastDraw=null;
        r.render(scene,cam);return;
      }
      const now=performance.now(), ms=now-(this.last||now);this.last=now;
      if(level==="auto"&&ms>0&&ms<500){
        this.slow=T.MathUtils.clamp(this.slow+(ms>32?1:-2),0,100);
        if(this.slow>68)this.lite=true;
        if(this.slow<15)this.lite=false;
      }
      const lean=level==="auto"&&(this.lite||window.matchMedia?.("(pointer: coarse)")?.matches);
      if(!this.frame)this.prepare();
      const w=r.domElement.width,h=r.domElement.height;
      const factor=Math.min(lean?1:1.2,Math.sqrt((lean?950000:level==="film"?4150000:2450000)/Math.max(1,w*h)));
      const width=Math.max(2,Math.floor(w*factor)),height=Math.max(2,Math.floor(h*factor));
      if(this.frame.width!==width||this.frame.height!==height){
        this.frame.setSize(width,height);
        for(const t of [this.small,this.temp])t.setSize(Math.ceil(width/4),Math.ceil(height/4));
        for(const t of [this.wide,this.blurTemp])t.setSize(Math.ceil(width/12),Math.ceil(height/12));
      }
      const u=this.final.uniforms;
      u.texel.value.set(1/width,1/height);
      u.boost.value=reduced.matches?0:boost;
      u.quality.value=lean?0:1;
      u.haze.value=lean?0:presets[this.type][2];
      u.world.value=cam.matrixWorld;u.projection.value=cam.projectionMatrix;u.inverseProjection.value=cam.projectionMatrixInverse;
      r.setRenderTarget(this.frame);
      r.render(scene,cam);
      const calls=r.info.render.calls,triangles=r.info.render.triangles;
      this.pass(this.bright,this.small);
      this.soften(this.small,this.temp,this.small,1.07);
      this.soften(this.small,this.blurTemp,this.wide,1.25);
      this.pass(this.final,null);
      this.lastDraw={calls:calls+6,triangles:triangles+12};
    }
    dispose(){
      if(!this.frame)return;
      for(const resource of [this.frame,this.small,this.temp,this.wide,this.blurTemp,this.bright,this.blur,this.final,this.screen.geometry])resource.dispose();
      this.frame=this.small=this.temp=this.wide=this.blurTemp=this.screen=this.scene=this.bright=this.blur=this.final=null;
    }
  }
  function addControl(){
    const tools=document.querySelector(".play-tools, .header-actions");
    if(!tools||tools.querySelector("[data-graphics]"))return;
    const button=document.createElement("button");
    button.type="button";
    button.dataset.graphics="";
    if(!tools.classList.contains("header-actions"))button.className="play-link";
    const refresh=()=>{
      const en=window.MotionI18n?.isEn||document.documentElement.lang.startsWith("en");
      const names=en?["Auto","Cinema","Smooth"]:["自动","电影","流畅"];
      button.textContent=(en?"Graphics · ":"画质 · ")+names[levels.indexOf(level)];
      button.title=en?"Change graphics quality":"点击切换画质";
    };
    button.addEventListener("click",()=>{
      level=levels[(levels.indexOf(level)+1)%levels.length];
      try { localStorage.setItem("motion.graphics.v1",level); } catch (_) {}
      refresh();
    });
    tools.append(button);refresh();
  }
  window.addEventListener("DOMContentLoaded",()=>queueMicrotask(addControl),{once:true});
  window.MotionFilm={Lens, get quality(){return level;}, get reduced(){return reduced.matches;}};
})();
