/* Courtyard. The distant shore is a panoramic matte beyond the simulated lake. The terrace, arcade,
 * lanterns, brasswork and foreground figures are lit in real time. */
(function(root) {
  "use strict";
  const T = root.THREE, V = T.Vector3, tau = Math.PI*2;
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const noise = i => { const v = Math.sin(i*764.123+337.2)*19724.58; return v-Math.floor(v); };
  const standard = (color, metalness=.08, roughness=.54) => new T.MeshStandardMaterial({color,metalness,roughness});
  const light = (color, power) => new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)});
  // One draw per material per architectural bay. These do not carry shadows from the moving players.
  function mason(parent) {
    const batches = new Map();
    function part(geometry,m,x,y,z,ang=0) {
      if (ang) geometry.rotateY(ang);
      geometry.translate(x,y,z);
      if (!batches.has(m)) batches.set(m,[]);
      batches.get(m).push(geometry);
    }
    function post(x,y,z,foot,top,h,m,n=12){ part(new T.CylinderGeometry(top,foot,h,n),m,x,y,z); }
    function line(points,r,mat,n=24) {
      const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
      part(new T.TubeGeometry(curve,n,r,7,false),mat,0,0,0);
    }
    function finish(){
      for(const [mat,items] of batches) {
        const total = items.reduce((s,g)=>s+g.attributes.position.count,0);
        const pos = new Float32Array(total*3), norm = new Float32Array(total*3), indices = [];
        let offset = 0;
        for(const g of items) {
          pos.set(g.attributes.position.array,offset*3);
          norm.set(g.attributes.normal.array,offset*3);
          const a = g.index?.array;
          for(let i=0;i<(a?.length||g.attributes.position.count);i++) indices.push(offset+(a?a[i]:i));
          offset+=g.attributes.position.count;
          g.dispose();
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.BufferAttribute(pos,3));
        geo.setAttribute("normal",new T.BufferAttribute(norm,3));
        geo.setIndex(indices);
        parent.add(new T.Mesh(geo,mat));
      }
    }
    return {part,post,line,finish};
  }
  function texture(world) {
    const map = new T.TextureLoader().load('westmere.webp');
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy = Math.min(4,world.renderer.capabilities.getMaxAnisotropy());
    return map;
  }
  const skyFragment=`
    varying vec2 st;
    uniform sampler2D mere;
    uniform float time,aspect,nearFocus,lightUp,duel,lesson,shop;
    uniform vec2 shift;
    void main(){
      vec2 p = vec2((st.x-.5)*aspect, st.y-.52);
      float size = max(.784,aspect/2.39);
      vec2 uv = p/size*vec2(.4166667,1.) + vec2(.5,.348)+shift;
      // Reframe the entire sky when the duel panel pushes the horizon upwards.
      uv.y-=max(0.,.48/size+.348+shift.y-.998);
      // The shore is stationary. Water below the horizon reflects the skyline.
      float depth=.235-uv.y;
      float water=smoothstep(0.,.012,depth);
      vec3 ink=texture2D(mere,uv,nearFocus*.96).rgb;
      float d=max(.0,depth);
      vec2 q=vec2(uv.x*10.7,1.1)/(d+.076);
      vec2 slope=vec2(sin(dot(q,vec2(.84,1.6))-time*.87)+.5*cos(q.y*5.+time*1.6),
        sin(dot(q,vec2(.33,3.7))+time*1.14)+.79*sin(.86*q.x-5.1*q.y+time*1.57));
      slope*=1.-smoothstep(.65,3.14,fwidth(q.y)*4.);
      vec2 reflection=vec2(uv.x,.235+d*1.37)+slope*vec2(.0017,.013)*smoothstep(0.,.064,d);
      vec3 distant=texture2D(mere,reflection,1.6).rgb;
      vec3 lake=ink*vec3(.39,.47,.51)+distant*vec3(.24,.31,.42)*(.73+.22*slope.y);
      lake+=vec3(.18,.31,.46)*pow(max(0.,slope.y*.56),8.)*.072;
      ink=mix(ink,lake,water);
      vec2 lunar=(uv-vec2(.316,.763))*vec2(2.4,1.);
      ink *= (.67+.21*smoothstep(.39,.82,uv.y))*(1.-.23*nearFocus);
      ink += vec3(.065,.103,.17)*exp(-13.*length(lunar));
      float veil=(1.-smoothstep(.09,.4,abs(st.y-.47)))*duel;
      ink=mix(ink,ink*vec3(.37,.48,.59)+vec3(.002,.005,.013),veil);
      float drape=(lesson*.59+shop*.31+duel*.29)*(1.-smoothstep(.16,.53,abs(st.y-.52)));
      ink*=mix(vec3(1.),vec3(.17,.27,.37),drape);
      float mid=1.-smoothstep(.14,.42,abs(st.y-.54));
      ink*=1.-mid*.239;
      ink*=1.+lightUp*.065;
      gl_FragColor=vec4(ink,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const floorFragment=`
    varying vec3 wp;
    uniform sampler2D mere, marbling, clockFace;
    uniform float time, duel, glintPower, home, lesson, shop;
    uniform vec3 lamp, power;
    uniform vec2 feet;
    float line(float x,float w){float edge=fwidth(x);return 1.-smoothstep(w-edge,w+edge,abs(x));}
    float shadow(vec2 p,vec2 size){vec2 v=p/size;return exp(-dot(v,v));}
    void main(){
      vec2 p=wp.xz;
      float r=length(p),a=atan(p.y,p.x);
      vec3 v=normalize(wp-cameraPosition);
      vec2 grain=texture2D(marbling,p*.16).gr;
      float mottling=sin(p.x*16.+p.y*13.+grain.x*45.+sin(a*5.)*.37);
      float seams=line(fract((r+.16)*.814)-.5,.002)+line(r*sin(a*12.),.005)*smoothstep(1.6,2.8,r);
      float inlay=line(r-2.19,.012)+line(r-2.27,.026)+line(r-4.829,.018)+line(r-4.887,.009);
      float stars=line(.5-abs(fract(a*35.+.25)-.5),.031)*(step(2.30,r)-step(2.471,r));
      float design=texture2D(clockFace,p*.24+.5).a*step(r,2.04);
      vec2 mirror=vec2(.5+.49*v.x,.45-.56*v.y);
      vec3 spec=texture2D(mere,mirror+.026*(grain-.23),4.96).rgb;
      float wet=.29+.2*mottling*grain.y+.31*grain.x;
      vec3 c=vec3(.012,.023,.052)+.114*grain.x*vec3(.36,.52,.76);
      // Nested slate arcades and brass leaf inlays, cut into the stone itself.
      vec2 pane=vec2(r-3.58,sin(12.*a)*.82);
      float fan=length(pane);
      float apron=smoothstep(2.52,2.57,r)*(1.-smoothstep(4.67,4.74,r));
      float shade=.75+.22*cos(a*24.)+.21*sin(a*12.+1.2)*cos(r*4.);
      c=mix(c,c*shade+vec3(.005,.013,.017),apron);
      float scallop=(line(fan-.728,.012)+line(fan-.796,.013))*apron;
      float rosette=(line(abs(pane.x)*.69+abs(pane.y)-.158,.017)+line(fan-.41,.009))*apron;
      float stem=line(pane.y,.014)*smoothstep(.38,.49,abs(pane.x))*apron;
      vec3 bronze=vec3(.172,.086,.038)*(.61+.25*grain.x+.14*sin(a*8.));
      c+=bronze*(scallop+.89*rosette+stem);
      float sun=line(r-2.59,.027)+line(r-2.69,.009)+line(r-4.54,.016);
      c+=vec3(.32,.202,.073)*sun*.77;
      float shine=shadow(vec2(p.x+1.8,p.y+1.8),vec2(1.48,2.61));
      c+=vec3(.048,.101,.153)*shine*(.4+.96*grain.y);
      c+=wet*spec*.64;
      c*=1.-min(1.,seams)*.63;
      c+=vec3(.40,.213,.075)*(inlay*.74+stars*.72+design*.78);
      vec3 spill=vec3(0.);
      for(int i=0;i<2;i++){
        float x=(i==0?feet.x:feet.y);
        vec2 q=p-vec2(x,0.);
        vec2 f=vec2(q.x-sign(x)*.19,q.y+.24);
        float floorShadow=max(shadow(f,vec2(.75,.68)),.73*shadow(q,vec2(.96,.38)));
        float end=duel+home*(i==0?1.:0.);
        vec3 side=i==0?vec3(.98,.31,.096):vec3(.094,.755,1.);
        c+=end*side*(line(length(q)-1.11,.015)*.62+line(length(q)-1.044,.008)*.33+.087*shadow(q,vec2(1.09,.91)));
        c*=1.-.98*floorShadow*end;
        float sidelight=shadow(vec2(p.x-(i==0?-5.57:5.57),p.y+2.),vec2(.97,2.96));
        spill+=sidelight*vec3(.274,.117,.042);
      }
      c+=spill*.94;
      float underDais=1.-smoothstep(.92,1.32,length(p-vec2(2.2,0.)));
      vec2 underOak=max(vec2(0.),abs(p)-vec2(3.10,.94));
      c*=1.-lesson*(.72*underDais+.24*shadow(p-vec2(2.23,.07),vec2(1.61,1.45)));
      c*=1.-shop*(1.-smoothstep(.015,.56,length(underOak)))*.90;
      c+=power*glintPower*(shadow(p-lamp.xz,vec2(1.27,1.03))*.052+
        shadow(p-lamp.xz-vec2(.01,1.36),vec2(.45,1.49))*.049*(grain.x+.26));
      float fog=smoothstep(1.6,7.,p.y);
      c=mix(c,c*.22,fog);
      gl_FragColor=vec4(c,.87+.09*fog);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  function backdrop(w) {
    const m=texture(w);
    const uni=w.court={mere:{value:m},time:{value:0},aspect:{value:1.6},shift:{value:new T.Vector2()},
      nearFocus:{value:0},lightUp:{value:0},marbling:{value:root.AcademyMarble()},clockFace:{value:w.dialMap},
      duel:{value:0},home:{value:0},lesson:{value:0},shop:{value:0},glintPower:{value:0},lamp:{value:w.spellLight.position},
      power:{value:w.spellLight.color},feet:{value:new T.Vector2(-3.45,3.45)}};
    const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:uni,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,.99999,1.);}',fragmentShader:skyFragment}));
    sky.frustumCulled=false;sky.renderOrder=-1000;w.scene.add(sky);
    const floor=new T.Mesh(new T.PlaneGeometry(48,17),new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,
      vertexShader:'varying vec3 wp; void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}',
      fragmentShader:floorFragment}));
    floor.rotation.x=-Math.PI/2;
    floor.position.set(0,.34,5.66);floor.renderOrder=-21;
    w.terrace=floor;w.scene.add(floor);
  }
  function architecture(w) {
    const dark=standard(0x192039,.32,.57),stone=standard(0x343756,.24,.53),brass=standard(0xe5aa62,.72,.29);
    const patina=standard(0x27505f,.36,.39),glaze=light(0xffb45a,1.54),bulb=light(0xffdca1,2.04),wick=standard(0xffd394,.04,.60);
    w.wings=[];w.candles=[];
    for(const side of [-1,1]) {
      const frame=new T.Group(), m=mason(frame);
      frame.scale.x=side; frame.position.set(6.6*side,0,-2.66);
      w.wings.push(frame);w.scene.add(frame);
      // Clustered piers, leaf capitals, fluted ribs and concentric mouldings.
      for(let ix=0;ix<3;ix++) {
        const x=ix*2.81,z=-.54*ix;
        m.post(x,3.33,z,.546,.427,6.76,dark,12);
        for(let i=0;i<10;i++){
          const a=tau*i/10,xx=x+.473*Math.cos(a),zz=z+.474*Math.sin(a);
          m.post(xx,3.12,zz,.119,.109,5.55,stone,10);
          m.post(xx,3.12,zz+.09,.016,.017,5.2,brass,7);
          for(const y of [.65,4.845,5.61])m.post(xx,y,zz,.16,.174,.114,brass);
          m.post(xx,5.248,zz,.092,.246,.566,patina);
        }
        for(const [y,b,t,d,mat] of [[.26,.894,.829,.488,stone],[.552,.884,.843,.105,brass],[.712,.78,.6,.239,patina],[.88,.633,.62,.029,glaze],
          [1.022,.61,.62,.077,brass],[4.74,.604,.646,.066,brass],[4.848,.621,.642,.035,glaze],[5.67,.691,.872,.24,stone],[5.838,.873,.849,.097,brass]]){
          m.post(x,y,z,b,t,d,mat,12);
        }
        for(const b of [-1,1]) {
          for(const [offset,rad,mat] of [[0,.129,stone],[.158,.041,brass],[-.166,.016,glaze],[-.241,.052,patina]]) {
            m.line([[x+b*.485,4.725+offset,z],[x+b*.7,5.57+offset,z],[x+b*1.041,6.16+offset,z],[x+b*1.41,6.453+offset,z]],rad,mat);
          }
        }
      }
      for(let j=0;j<7;j++){
        const d=j*.153;
        m.line([[-.43,4.481,-.48+d],[-.693,5.114+d*.353,-.403+d],[-1.43-d,5.96+d*.42,-.298+d],[-3.712-d,6.911+d*.643,-.212+d],[-6.571,7.747+d,.17+d]],
          [.088,.042,.027,.093,.014,.014,.094][j],[stone,brass,patina,dark,glaze,brass,stone][j],34);
      }
      // Lancet lattice, stone rail and pendant lamp. No geometry crosses the spell lane.
      for(const [y,thick,width,mat] of [[.698,.196,.351,stone],[.794,.032,.361,brass],[1.536,.13,.317,dark],[1.631,.032,.371,brass]])
        m.part(new T.BoxGeometry(11,thick,width),mat,4.246,y,-.061);
      for(let j=0;j<13;j++){
        const x=j*.757-1.094;
        m.post(x,1.16,0,.084,.054,.764,stone,8);
        m.line([[x,1.077,0],[x+.113,1.287,0],[x+.375,1.456,0],[x+.642,1.287,0],[x+.756,1.077,0]],.035,brass,12);
      }
      function lantern(x,y,z,hang,k) {
        if(hang){
          const anchor=x<0 ? 5.71 : 5.84;
          m.post(x,(y+anchor)/2,z,.013,.012,anchor-y,brass,6);
          m.line([[x,anchor,z],[x*.78,anchor+.07,z-.04],[x*.60,anchor+.06,z-.13]],.039,brass,8);
        }
        // Lantern cage with two galleries, curved ribs and a pierced finial.
        m.post(x,y,z,.122*k,.149*k,.353*k,bulb,12);
        for (const [dy,r,h,finish] of [[.169,.199,.031,brass],[.201,.214,.023,dark],[.304,.161,.031,brass],[-.162,.175,.026,brass],[-.196,.183,.019,dark],[-.31,.079,.03,brass]]){
          m.post(x,y+dy*k,z,r*k,r*k,h*k,finish,12);
        }
        for(let i=0;i<6;i++){
          const at=(a,r,h)=>[x+Math.sin(a)*k*r,y+k*h,z+Math.cos(a)*k*r];
          const a=i*tau/6;
          m.line([at(a,.173,-.18),at(a,.179,-.05),at(a,.192,.075),at(a+.27,.182,.11),at(a+.524,.184,.155),at(a+.79,.182,.11),at(a+1.047,.192,.075)],.011*k,brass,11);
          m.line([at(a,.213,.213),at(a,.203,.27),at(a,.106,.328),at(a,.015,.469)],.016*k,brass,8);
          m.part(new T.OctahedronGeometry(.027*k),glaze,...at(a,.193,-.057));
        }
        m.post(x,y+.241*k,z,.243*k,.117*k,.147*k,brass,8);
        m.post(x,y-.252*k,z,.048*k,.198*k,.168*k,patina,8);
        m.post(x,y+.374*k,z,.124*k,.019*k,.146*k,patina,8);
        m.post(x,y-.356*k,z,.013*k,.069*k,.139*k,brass,8);
        if(!hang) {
          m.post(x,y-.44*k,z,.1*k,.045*k,.22*k,brass,10);
          m.post(x,y-.54*k,z,.185*k,.128*k,.104*k,patina);
          m.line([[x,y-.53*k,z],[x*.94,y-.61*k,z],[x*.68,y-.71*k,z*.8],[0,y-.83*k,0]],.059,brass,12);
        }
        const halo=new T.Sprite(new T.SpriteMaterial({map:w.glowTex,color:0xff9c41,opacity:.41,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
        halo.position.set(x,y,z+.251*k);frame.add(halo);
        w.candles.push({group:halo,halo,phase:x*5.42+side,baseY:y,speed:1,sway:0,haloSize:k*1.62,lamp:true});
      }
      lantern(-1.006,3.889,.164,true,1.06);
      lantern(.104,2.388,.718,false,1.272);
      lantern(-1.121,1.963,.121,false,.80);
      lantern(1.947,3.54,-.26,true,.86);
      // Group the floor candles on two stepped bronze salvers.
      for(const x of [.19,1.66]){
        m.post(x,.40,1.26,.773,.71,.132,patina,20);
        m.post(x,.49,1.26,.733,.755,.051,brass,20);
        m.post(x,.525,1.26,.736,.736,.026,dark,20);
      }
      for(let i=0;i<14;i++){
        const x=(i<7?.19:1.66)+Math.sin(i*2.4)*.49,z=1.26+Math.cos(i*2.4)*.49,height=.375+noise(i+88)*.448;
        m.post(x,.467+height*.5,z,.064,.059,height-.16,wick);
        m.post(x,.398+height,z,.013,.009,.035,dark,6);
        m.post(x,.572,z,.109,.094,.088,brass,9);
        m.post(x,.636,z,.077,.081,.037,brass,9);
        const g=new T.SphereGeometry(.026,7,6);g.scale(1,2.1,1);
        m.part(g,bulb,x,.427+height,z);
      }
      m.finish();
    }
    // Cap both halves of the pointed arch with a stepped keystone.
    const crown=w.keystone=new T.Group(), key=mason(crown);
    w.scene.add(crown);
    key.post(0,8.18,.60,.087,.203,1.01,dark,8);
    for(const [y,r] of [[7.693,.129],[7.859,.138],[8.512,.216],[8.69,.219]])key.post(0,y,.60,r,r,.061,brass,8);
    key.part(new T.OctahedronGeometry(.143),glaze,0,8.16,.763);
    key.finish();
    const g=new T.BufferGeometry(),size=310, loc=new Float32Array(size*3);
    for(let i=0;i<size;i++){loc[i*3]=(noise(i+112)-.5)*17;loc[i*3+1]=noise(i+937)*6.45;loc[i*3+2]=-2.8+noise(i+83)*4.821;}
    g.setAttribute('position',new T.BufferAttribute(loc,3));
    w.dustPoints=new T.Points(g,new T.PointsMaterial({color:0xffd690,size:.034,map:w.glowTex,depthWrite:false,opacity:.76,transparent:true,blending:T.AdditiveBlending}));
    w.scene.add(w.dustPoints);
  }

  function mirror(w,wiz){
    const g=new T.Group(), pairs=[];
    const mat=new T.MeshBasicMaterial({vertexColors:true,color:0x6a7496,side:T.DoubleSide,fog:false});
    // A reflected hierarchy keeps boots connected to their reflections even during recoil.
    const clone=(o,parent)=>{
      const node=o.isMesh ? new T.Mesh(o.geometry,mat) : new T.Group();
      parent.add(node);pairs.push([o,node]);
      for(const c of o.children){
        if(c.name==="wisps" || c.name==="filaments")continue;
        if(c.geometry?.getAttribute('finish'))clone(c,node);
      }
    };
    clone(wiz.group,g);g.scale.y=-1;g.position.y=.704;w.scene.add(g);
    return enabled=>{
      g.visible=enabled&&wiz.group.visible;
      if (!g.visible) return;
      for(const [o,v] of pairs){
        v.position.copy(o.position);v.quaternion.copy(o.quaternion);v.scale.copy(o.scale);
        if(o.morphTargetInfluences) v.morphTargetInfluences=o.morphTargetInfluences;
      }
    };
  }

  function layout(w) {
    const a=w.camera.aspect, stage=w.cameraMode, home=stage==="gallery";
    const duel=stage==="duel", single=stage==="practice", mobile=a<.84;
    const screen = w.canvas.parentElement.getBoundingClientRect();
    const frame = document.getElementById("trail-canvas").getBoundingClientRect();
    const valid = frame.width>0 && frame.height>0 && screen.width>0 && screen.height>0 && !home;
    const r=w.region = valid ? {x:(frame.left-screen.left)/screen.width,y:(frame.top-screen.top)/screen.height,
      w:frame.width/screen.width,h:frame.height/screen.height} : {x:0,y:0,w:1,h:1};
    // Render under the controls, keeping the principal point centred on the drawing surface.
    if(valid) w.camera.setViewOffset(screen.width,screen.height,screen.width*(.5-r.x-r.w*.5),
      screen.height*(.5-r.y-r.h*.5),screen.width,screen.height);
    else w.camera.clearViewOffset();
    const ready = duel && document.body.dataset.room==="ready";
    if (duel) {
      const size = mobile && !ready ? (w.wiz1.human ? 1.206 : 1.105) : 1;
      w.wiz1.group.scale.setScalar(size);
      w.wiz2.group.scale.setScalar(size);
    }
    const zoom=home ? Math.min(1.04,a/1.02) : duel ? Math.min(1.49*r.h,a*r.w/(ready?1.69:1.49)) :
      single ? Math.min(1.084*r.h,a*r.w/1.36) : Math.min(r.h,a*r.w/1.382);
    w.camera.zoom=zoom;
    w.camera.updateProjectionMatrix();
    if(home){
      const slot = document.getElementById("turntable").getBoundingClientRect();
      const stacked = slot.width > screen.width*.78;
      const x = (slot.x-screen.x+slot.width*(stacked?.562:.558))/screen.width;
      const y = (slot.y-screen.y+slot.height*(stacked?.413:.50))/screen.height;
      const fill = Math.min(slot.height*(stacked?.761:1.03), slot.width*(stacked?.83:.76))/screen.height;
      const tall = w.wiz1.name==="Elara" ? 2.868 : w.wiz1.human ? 2.892 : 2.83;
      const height = 4.69/zoom, size = fill*height/tall;
      // Keep the whole staff head on stage in narrow, side-by-side halls.
      // Measure the available space at layout time. During a turn only
      // the actor moves, so the lake horizon and architecture stay fixed.
      const room=slot.width/Math.max(1,fill*screen.height);
      const humanZoom=stacked?1.928:clamp(1.524*room,1.89,2.615);
      const offset=stacked?.061:clamp(.58-.319*room,0,.043)*slot.width/screen.width;
      const aim=w.wiz1.human?x+offset/(humanZoom-1):x;
      w.focusPoint={x:aim,y:y-(w.wiz1.human?(stacked?.546:.449):.436)*fill,stacked,humanZoom};
      w.focusApplied=null;
      const targetY = .36 + size*tall*.509 + height*(y-.5);
      w.targetCamPos.set(0,targetY+.57,5.79);
      w.targetCamLook.set(0,targetY,0);
      w.wiz1.group.position.set((x-.5)*height*a,.36,0);
      w.wiz1.group.scale.setScalar(size);
    }
    const height=(w.targetCamPos.z+2.66)*.808/zoom;
    const edge=clamp(height*a*r.w*.486,5.28,11.4);
    for (const bay of w.wings) {
      bay.position.x=Math.sign(bay.scale.x)*edge;
      bay.scale.x=bay.position.x/6.571;
      bay.position.y=(duel||home ? .352 : -.01)-.344*clamp(height/8.2,.74,1.22);
      bay.scale.y=clamp(height/8.2,.74,1.22);
    }
    w.keystone.position.set(0,w.wings[0].position.y,-2.66);
    w.keystone.scale.y=w.wings[0].scale.y;
    w.terrace.position.y=duel||home ? .352 : -.01;
    const key=w.keyLight;
    if (home) {
      key.target.position.copy(w.wiz1.group.position);
      key.target.position.y+=w.wiz1.group.scale.y*1.55;
    } else key.target.position.set(0,1.8,0);
    key.position.set(-4.7,4.2,4.95).add(key.target.position);
    key.intensity=home?2.284:1.93;
    const half=home?Math.max(1.18,1.85*w.wiz1.group.scale.y):5.24;
    key.shadow.normalBias=home?.0031:.0082;
    Object.assign(key.shadow.camera,{left:-half,right:half,top:half,bottom:-half,near:home?3.2:1,far:home?12:15});
    key.shadow.camera.updateProjectionMatrix();
    w.court.aspect.value=a;
  }

  function step(w,dt) {
    const uni=w.court, home=w.cameraMode==="gallery", duel=w.cameraMode==="duel", t=calm.matches?0:w.time;
    uni.time.value=t;
    // Use an off-axis portrait crop. Interpolate in time so the first contact does not jump.
    if(home) {
      const f=w.focusPoint, goal=w.closeUp?1:0;
      if(goal!==w.focusGoal) {
        w.focusStart=w.focusMix||0;
        w.focusAt=w.time;
        w.focusGoal=goal;
      }
      const phase=calm.matches?1:clamp((w.time-w.focusAt)/.47,0,1);
      const mix=w.focusStart+(goal-w.focusStart)*phase*phase*(3-2*phase);
      w.focusMix=mix;
      if(mix!==w.focusApplied){
        const zoom=1+mix*(w.wiz1.human?f.humanZoom-1:.58), skip=1-1/zoom;
        if(mix===0) w.camera.clearViewOffset();
        else w.camera.setViewOffset(w.camera.aspect,1,f.x*w.camera.aspect*skip,f.y*skip,w.camera.aspect/zoom,1/zoom);
        w.focusApplied=mix;
      }
    }
    uni.nearFocus.value=home?.62+.88*w.focusMix:duel?.08:1.;
    uni.lightUp.value=w.ambientBoost;
    uni.home.value=Number(home);
    uni.duel.value=Number(duel);
    uni.lesson.value=Number(w.practiceGroup.visible);
    uni.shop.value=Number(w.ceremonyGroup.visible);
    uni.feet.value.set(w.wiz1.group.position.x,w.wiz2.group.position.x);
    uni.shift.value.set((home?(w.camera.aspect<.83?-.037:.009):(.5-w.region.x-.5*w.region.w)*.54+(duel?.069:.017))+w.camera.position.x*.009,
      (duel?.040:0)+(.5-w.region.y-w.region.h*.5)*.55+.0015*Math.sin(t*.119));
    uni.glintPower.value=Math.min(8,w.spellLight.intensity);
    w.dustPoints.position.set(.18*Math.sin(t*.45),.149*Math.cos(t*.289),0);
    if (w.fitting) w.fitting.model.visible=home;
    if (home) {
      const who=w.wiz1;
      w.wiz2.group.visible=false;
      who.group.visible=!w.fitting;
      const delta=w.targetAngle-w.viewAngle;
      w.viewAngle+=delta*(calm.matches?1:1-Math.exp(-dt*5.6));
      const u=clamp((w.time-w.spinStart)/3.55,0,1);
      const turn=calm.matches?0:tau*u*u*(3-2*u);
      who.group.rotation.set(0,w.viewAngle+turn+.024*Math.sin(t*.56),0,"YXZ");
      if (w.fitting) {
        const {model,height,mixer}=w.fitting;
        model.position.copy(who.group.position);
        model.quaternion.copy(who.group.quaternion);
        const tall=who.name==="Elara"?2.868:who.human?2.892:2.83;
        model.scale.setScalar(who.group.scale.y*tall/height);
        if (!calm.matches) mixer?.update(dt);
        for (const reflect of w.mirrors) reflect(false);
        return;
      }
      who.charge.material.color.set(w.gallerySpell.color);
      root.AcademyActors.animate(w,who,dt,true);
      const age=w.time-w.previewAt;
      if (!calm.matches && age>=0 && age<.9) {
        const power=Math.sin(Math.PI*Math.sqrt(age/.9))**2;
        who.charge.getWorldPosition(w.spellLight.position);
        w.spellLight.color.copy(who.charge.material.color);
        w.spellLight.intensity=1.04*power;
        who.charge.scale.multiplyScalar(1+power*.94);
        if (!w.previewFired && age>.065) {
          w.previewFired = true;
          w.spawn3DBurst(w.spellLight.position,w.gallerySpell.color,15,{size:.13,speed:.45,life:.71,gravity:2.65});
        }
      }
    } else if(duel) {
      root.AcademyActors.animate(w,w.wiz1,dt);
      root.AcademyActors.animate(w,w.wiz2,dt);
      if (w.finale) root.AcademyFinale.step(w);
    }
    for(const reflect of w.mirrors) reflect((home||duel) && w.lens.rung<3);
  }
  root.MagicObservatory={backdrop,architecture,mirror,step,layout,mason};
})(window);
