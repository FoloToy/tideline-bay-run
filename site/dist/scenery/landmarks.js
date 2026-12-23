/* Original Riviera architecture and harbour scenery. Units are metres. */
window.BayLandmarks = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  // Lime wash that has weathered for decades: ochre, bone, faded rose and grey.
  const walls = ['#b89468','#c9b48e','#a98072','#b58a5f','#bfae98','#a5735a','#c8bda5','#9d9486'];
  const shutters = ['#29453f','#39433f','#34454e','#4a3c31'];
  const roofTints = ['#8d6350','#7f5546','#95705c','#7c5a4b','#8a6452'];
  const stone = '#a89a84', ivory = '#cbbd9f', timber = '#6d5444', iron = '#23292c';
  // Small bulbs on the walls; their light is baked together with the floodlights.
  const bulbs = [];
  const v = (x,y,z) => [x,y,z];
  const plus = (p,x,y,z) => [p[0]+x,p[1]+y,p[2]+z];
  const lerp = (a,b,t) => a.map((k,i) => k+(b[i]-k)*t);
  function random(seed) {
    return () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  }

  function texture(kind) {
    if (typeof document === 'undefined') return null;
    const c=document.createElement('canvas');
    c.width = kind==='openings'?1024:256;
    c.height = kind==='openings'?512:256;
    const ctx=c.getContext('2d'), rnd=random(3719);
    if (kind==='openings') {
      // Eight recessed sashes per atlas. Frames, muntins and glass reflections stay crisp in close passes.
      function cell(i) {ctx.setTransform(1,0,0,1,(i%4)*256,Math.floor(i/4)*256);}
      for(let i=0;i<8;i++){
        cell(i);
        ctx.fillStyle='#857867';ctx.fillRect(0,0,256,256);
        ctx.fillStyle='#e7d4b7';ctx.fillRect(7,5,242,245);
        ctx.fillStyle='#504a41';ctx.fillRect(13,12,230,232);
        if(i===7){
          ctx.fillStyle='#eee0bc';ctx.fillRect(0,0,256,256);
          ctx.beginPath();ctx.arc(128,128,117,0,TAU);ctx.fillStyle='#526568';ctx.fill();
          ctx.beginPath();ctx.arc(128,128,108,0,TAU);ctx.fillStyle='#f2e6c8';ctx.fill();
          for(let h=0;h<60;h++){
            const a=TAU*h/60;ctx.lineWidth=h%5===0?6:2;ctx.strokeStyle='#374d50';ctx.beginPath();
            ctx.moveTo(128+Math.sin(a)*98,128-Math.cos(a)*98);
            ctx.lineTo(128+Math.sin(a)*(h%5===0?78:92),128-Math.cos(a)*(h%5===0?78:92));ctx.stroke();
          }
          ctx.lineCap='round';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(72,91);ctx.lineTo(128,128);ctx.lineTo(177,78);ctx.stroke();
          ctx.beginPath();ctx.arc(128,128,8,0,TAU);ctx.fillStyle='#b4854a';ctx.fill();
          continue;
        }
        const g=ctx.createLinearGradient(0,10,160,242);
        g.addColorStop(0,'#4c7181');g.addColorStop(.3,'#688792');g.addColorStop(.50,'#39585e');g.addColorStop(.73,'#25474e');g.addColorStop(1,'#284044');
        ctx.fillStyle=g;ctx.fillRect(19,17,218,222);
        ctx.fillStyle='rgba(187,213,217,.22)';
        ctx.beginPath();ctx.moveTo(20,75);ctx.lineTo(83,17);ctx.lineTo(174,17);ctx.lineTo(20,185);ctx.fill();
        if(i%3===1){
          ctx.fillStyle='#c5bba4';ctx.beginPath();ctx.moveTo(19,17);ctx.lineTo(78,17);ctx.quadraticCurveTo(84,93,52,122);ctx.lineTo(34,230);ctx.lineTo(19,236);ctx.fill();
          ctx.save();ctx.translate(256,0);ctx.scale(-1,1);ctx.beginPath();ctx.moveTo(19,17);ctx.lineTo(71,17);ctx.lineTo(48,132);ctx.lineTo(31,235);ctx.lineTo(19,235);ctx.fill();ctx.restore();
        }
        if(i===4||i===5){ // Clock-tower belfry and recessed arcades
          ctx.fillStyle='#bba990';ctx.fillRect(4,4,248,248);
          ctx.fillStyle=i===4?'#27373b':'#3d4847';ctx.beginPath();ctx.moveTo(32,237);ctx.lineTo(32,100);
          ctx.bezierCurveTo(32,0,224,0,224,100);ctx.lineTo(224,237);ctx.fill();
          if(i===4){ctx.fillStyle='#a28d61';ctx.fillRect(121,48,14,60);ctx.beginPath();ctx.moveTo(90,166);ctx.quadraticCurveTo(112,146,111,108);ctx.quadraticCurveTo(128,80,146,108);ctx.quadraticCurveTo(147,146,167,166);ctx.fill();ctx.fillRect(85,166,85,9);ctx.fillRect(126,172,9,11);}
        } else {
          ctx.fillStyle='#d4c6ae';ctx.fillRect(123,16,8,225);ctx.fillRect(18,95,221,6);
          if(i%2===0)ctx.fillRect(18,168,221,5);
          ctx.fillStyle='#343e3b';ctx.fillRect(132,15,3,224);
          if(i===6){ctx.fillStyle='#886c50';ctx.fillRect(24,132,207,101);ctx.strokeStyle='#b08e68';ctx.lineWidth=3;ctx.strokeRect(33,141,81,80);ctx.strokeRect(139,141,80,80);}
        }
      }
      ctx.setTransform(1,0,0,1,0,0);
    } else if(kind==='signs') {
      const boards=[['CAFFÈ  MARE','#315d5d'],['GELATERIA','#954e42'],['TRATTORIA','#536475'],['RIVIERA','#806342']];
      for(let i=0;i<4;i++){
        const y=i*64;ctx.fillStyle=boards[i][1];ctx.fillRect(0,y,256,64);
        ctx.strokeStyle='#d8b887';ctx.lineWidth=2;ctx.strokeRect(4,y+4,248,56);
        ctx.lineWidth=.8;ctx.strokeRect(8,y+8,240,48);
        ctx.fillStyle='#fff1c8';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold 24px Georgia, serif';ctx.fillText(boards[i][0],128,y+34);
        for(const x of [11,245]){ctx.beginPath();ctx.arc(x,y+32,2,0,TAU);ctx.fill();}
      }
    } else if(kind==='stone') {
      ctx.fillStyle='#9e9990';ctx.fillRect(0,0,256,256);
      for(let j=-1;j<9;j++)for(let i=-1;i<6;i++){
        const w=62,h=33,x=i*w+(j%2)*31,y=j*h,t=Math.floor(182+rnd()*41);
        ctx.fillStyle='rgb('+[t+12,t+6,t-3].join(',')+')';
        ctx.beginPath();ctx.moveTo(x+3,y+2);ctx.lineTo(x+w-3,y+1);ctx.lineTo(x+w-1,y+6);ctx.lineTo(x+w-2,y+h-4);ctx.lineTo(x+w-7,y+h-2);ctx.lineTo(x+2,y+h-2);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(255,255,255,.19)';ctx.fillRect(x+6,y+3,w-14,2);
      }
      for(let i=0;i<3600;i++){ctx.fillStyle=rnd()<.6?'rgba(87,77,62,.09)':'rgba(255,255,255,.17)';ctx.fillRect(rnd()*256,rnd()*256,1+rnd()*2,1);}
    } else if(kind==='tiles') {
      ctx.fillStyle='#ac9385';ctx.fillRect(0,0,256,256);
      for(let y=-32;y<256;y+=32)for(let x=-16;x<256;x+=16){
        const tint=Math.round(rnd()*14);
        const grad=ctx.createLinearGradient(x,y,x+16,y);
        grad.addColorStop(0,'#ae9689');grad.addColorStop(.21,'rgb('+[202+tint,188+tint,174+tint].join(',')+')');
        grad.addColorStop(.52,'#fff5e3');grad.addColorStop(.91,'#cebaaa');grad.addColorStop(1,'#aa9788');
        ctx.fillStyle=grad;ctx.fillRect(x,y,16,32);
        ctx.fillStyle='rgba(110,82,68,.25)';ctx.fillRect(x,y+30,16,2);
      }
    } else if(kind==='shutters') {
      ctx.fillStyle='#efefdf';ctx.fillRect(0,0,256,256);
      for(let i=0;i<256;i+=16){ctx.fillStyle='#9daba3';ctx.fillRect(0,i,256,3);ctx.fillStyle='#f9f9e8';ctx.fillRect(0,i+3,256,2);}
      ctx.fillStyle='#e1e7de';ctx.fillRect(0,0,21,256);ctx.fillRect(235,0,21,256);ctx.fillRect(0,0,256,14);ctx.fillRect(0,242,256,14);
    } else {
      ctx.fillStyle='#ece7dc';ctx.fillRect(0,0,256,256);
      for(let i=0;i<46;i++){const x=rnd()*256,y=rnd()*256,r=8+rnd()*34,g=ctx.createRadialGradient(x,y,0,x,y,r),t=rnd()<.6?'92,84,70':'255,252,240';g.addColorStop(0,'rgba('+t+',.13)');g.addColorStop(1,'rgba('+t+',0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);}
      ctx.strokeStyle='rgba(70,62,52,.20)';ctx.lineWidth=.8;
      for(let i=0;i<9;i++){let x=rnd()*256,y=rnd()*256;ctx.beginPath();ctx.moveTo(x,y);for(let k=0;k<9;k++){x+=(rnd()-.5)*18;y+=6+rnd()*9;ctx.lineTo(x,y);}ctx.stroke();}
      for(let i=0;i<9000;i++){ctx.fillStyle=rnd()<.5?'rgba(126,120,111,.045)':'rgba(255,255,255,.07)';const w=rnd()*2+.5;ctx.fillRect(rnd()*256,rnd()*256,w,w);}
    }
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
    if(kind!=='openings' && kind!=='signs')tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    return tex;
  }

  /* Glass with a room behind it. Most of the town is dark tonight; the shops along the front are open.
     A vertex colour with little blue marks a shop window. */
  function lamplight(material) {
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vPane,vOut;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPane=position;vOut=normal;');
      shader.fragmentShader='varying vec3 vPane,vOut;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        vec3 room=vec3(0.);
        {
          vec2 cell=vec2(floor(vMapUv.x*4.),floor((1.-vMapUv.y)*2.)),inside=fract(vec2(vMapUv.x*4.,vMapUv.y*2.));
          vec3 raw=texture2D(map,vMapUv).rgb;float pane=step(.07,inside.x)*step(inside.x,.93)*step(.05,inside.y)*step(inside.y,.95),glass=smoothstep(.0,.10,raw.b-raw.r+.05)*pane;
          float id=cell.x+cell.y*4.,shop=step(vColor.b,.8);vec3 where=floor(vPane*vec3(.42,.34,.42)+id*3.1);
          float pick=fract(sin(dot(where,vec3(12.99,78.23,37.72)))*43758.5453),more=fract(pick*77.7);
          float on=id>3.5&&id<5.5?.30:mix(step(.62,pick)*(.12+.88*more*more),.75+.35*more,shop);
          vec3 n=normalize(vOut)*(gl_FrontFacing?1.:-1.),t=vec3(n.z,0.,-n.x),ray=normalize(vPane-cameraPosition);
          vec3 d=vec3(dot(ray,t),ray.y,min(dot(ray,n),-.05));vec2 size=mix(vec2(1.15,1.62),vec2(2.3,2.3),shop);
          vec3 at=vec3((inside.x-.5)*size.x,inside.y*size.y+mix(.8,.1,shop),0.),half0=vec3(mix(1.6,2.4,shop),0.,mix(3.,5.,shop));float high=2.75;
          float tx=(sign(d.x)*half0.x-at.x)/(abs(d.x)<.001?.001:d.x),ty=((d.y>0.?high:0.)-at.y)/(abs(d.y)<.001?.001:d.y),tz=half0.z/-d.z,go=min(tx,min(ty,tz));
          vec3 hit=at+d*go;float bulb=1./(1.+.55*dot(hit-vec3(0.,2.1,-half0.z*.5),hit-vec3(0.,2.1,-half0.z*.5)));
          float shelf=tz<=min(tx,ty)?.45+.55*step(.30,fract(hit.y*2.1))*step(.18,fract(hit.x*1.7+floor(hit.y*2.1)*.37)):1.;
          vec3 wall=ty<min(tx,tz)?(d.y>0.?vec3(1.):vec3(.30,.20,.13)):vec3(.86,.76,.62)*mix(1.,shelf,shop);
          vec3 amber=mix(vec3(1.,.52,.19),vec3(1.,.78,.50),fract(pick*13.1));if(more>.93&&shop<.5)amber=vec3(.35,.6,1.);
          room=wall*amber*bulb*on*glass*mix(1.5,2.6,shop);
          room+=raw*amber*on*(pane-glass)*step(.02,on)*mix(.10,.16,shop);
          diffuseColor.rgb*=mix(1.,.16,glass);roughnessFactor=mix(roughnessFactor,.08,glass);
          if(id>6.5)room+=raw*vec3(1.,.80,.50)*.42;
        }
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=room;`);
    };
    material.customProgramCacheKey=()=>'riviera-rooms';
  }
  function makeBatch() {
    const groups=new Map(), colors=new Map();
    function tri(kind,a,b,c,color,uv=[[0,0],[1,0],[0,1]],shade=1) {
      let group=groups.get(kind);
      if(!group){group={p:[],col:[],uv:[]};groups.set(kind,group);}
      if(!colors.has(color))colors.set(color,new THREE.Color(color));
      const tint=colors.get(color);
      for(const [i,p] of [a,b,c].entries()){
        const k=Array.isArray(shade)?shade[i]:shade;
        group.p.push(...p);group.col.push(tint.r*k,tint.g*k,tint.b*k);group.uv.push(...uv[i]);
      }
    }
    // Large faces are split so that lamplight can pool on them; `shade` may vary over the face as (u,v) => k.
    const span=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
    function quad(kind,a,b,c,d,color,uv=[[0,0],[1,0],[1,1],[0,1]],shade=1){
      const fine=typeof shade==='function'?.8:1.4,split=kind==='plaster'||kind==='stone'||kind==='tiles';
      const nu=split?Math.min(24,Math.max(1,Math.round(Math.max(span(a,b),span(d,c))/fine))):1,nv=split?Math.min(24,Math.max(1,Math.round(Math.max(span(a,d),span(b,c))/fine))):1;
      const mixed=(q,u,v)=>q[0].map((_,k)=>(q[0][k]*(1-u)+q[1][k]*u)*(1-v)+(q[3][k]*(1-u)+q[2][k]*u)*v);
      if(nu*nv===1&&typeof shade!=='function'){
        tri(kind,a,b,c,color,[uv[0],uv[1],uv[2]],shade);tri(kind,a,c,d,color,[uv[0],uv[2],uv[3]],shade);return;
      }
      const corner=[a,b,c,d],at=(i,j)=>{const u=i/nu,v=j/nv;return {p:mixed(corner,u,v),uv:mixed(uv,u,v),k:typeof shade==='function'?shade(u,v):shade};};
      const grid=Array.from({length:nv+1},(_,j)=>Array.from({length:nu+1},(_,i)=>at(i,j)));
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
        const w=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]];
        tri(kind,w[0].p,w[1].p,w[2].p,color,[w[0].uv,w[1].uv,w[2].uv],[w[0].k,w[1].k,w[2].k]);
        tri(kind,w[0].p,w[2].p,w[3].p,color,[w[0].uv,w[2].uv,w[3].uv],[w[0].k,w[2].k,w[3].k]);
      }
    }
    function finish(){
      const root=new THREE.Group();
      root.name='Riviera • harbour and hill town';
      for(const [kind,g] of groups) {
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(g.p,3));
        geo.setAttribute('color',new THREE.Float32BufferAttribute(g.col,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(g.uv,2));
        geo.computeVertexNormals();geo.computeBoundingSphere();
        const parameters={vertexColors:true,side:THREE.DoubleSide,roughness:kind==='metal'?.52:.88,metalness:kind==='metal'?.23:0};
        if(['plaster','stone','tiles','shutters','openings','signs'].includes(kind))parameters.map=texture(kind);
        const material=new THREE.MeshStandardMaterial(parameters);
        material.userData.weather={plaster:{sat:.92,dark:.92,grime:.85,run:.75,wet:.30},stone:{sat:.62,dark:.92,grime:.8,run:.5,wet:.5},tiles:{sat:.8,dark:.7,grime:.8,run:.2,wet:.85},
          shutters:{sat:.9,grime:.6,wet:.4},openings:{sat:.8,dark:.9,grime:.2,run:.2,wet:.25},cloth:{sat:.7,dark:.7,grime:.5,wet:.35},metal:{sat:.8,wet:.7},signs:{sat:.85,dark:.9,grime:.2,wet:.4}}[kind];
        if(kind==='openings')lamplight(material);
        const m=new THREE.Mesh(geo,material);
        m.name='Riviera / '+kind;m.castShadow=kind!=='openings';m.receiveShadow=true;root.add(m);
      }
      return root;
    }
    return {tri,quad,finish};
  }

  // Local +Z is the direction a façade or bow faces. +X runs along the façade.
  function frame(origin,angle=0) {
    const cs=Math.cos(angle),sn=Math.sin(angle);
    return {origin,angle,p:(x,y,z)=>[origin[0]+x*cs+z*sn,origin[1]+y,origin[2]-x*sn+z*cs]};
  }
  const uvRepeat = (w,h) => [[0,0],[w,0],[w,h],[0,h]];
  function block(B,F,x0,y0,z0,x1,y1,z1,col,kind='plaster',tone=null) {
    const p=F.p, w=x1-x0,h=y1-y0,d=z1-z0;
    const wall=(a,b,c,e,ww,hh,shade=1)=>B.quad(kind,a,b,c,e,col,uvRepeat(ww/2.9,hh/2.2),tone&&hh===h?(u,v)=>shade*tone(u*ww,v*h,ww,h):shade);
    wall(p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1),w,h);
    wall(p(x1,y0,z0),p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0),w,h,.94);
    wall(p(x0,y0,z0),p(x0,y0,z1),p(x0,y1,z1),p(x0,y1,z0),d,h,.93);
    wall(p(x1,y0,z1),p(x1,y0,z0),p(x1,y1,z0),p(x1,y1,z1),d,h,.98);
    wall(p(x0,y1,z1),p(x1,y1,z1),p(x1,y1,z0),p(x0,y1,z0),w,d,1.02);
    // Undersides remain visible on awnings, balconies, lantern galleries and cornices.
    wall(p(x0,y0,z0),p(x1,y0,z0),p(x1,y0,z1),p(x0,y0,z1),w,d,.74);
  }
  function beam(B,a,b,r,col,sides=6,kind='metal'){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),d=end.clone().sub(start).normalize();
    const t=new THREE.Vector3(Math.abs(d.y)>.9?1:0,Math.abs(d.y)>.9?0:1,0).cross(d).normalize();
    const n=d.clone().cross(t);
    function ring(p,i){const angle=TAU*i/sides;return p.clone().addScaledVector(t,r*Math.cos(angle)).addScaledVector(n,r*Math.sin(angle)).toArray();}
    for(let i=0;i<sides;i++)B.quad(kind,ring(start,i),ring(start,i+1),ring(end,i+1),ring(end,i),col);
  }
  function lathe(B,F,rows,sides,kind='plaster',phase=0){
    for(let j=0;j<rows.length-1;j++){
      const [y,r,col]=rows[j], [h,s]=rows[j+1];
      function q(k,rr,yy){const a=phase+TAU*k/sides;return F.p(Math.cos(a)*rr,yy,Math.sin(a)*rr);}
      for(let i=0;i<sides;i++)B.quad(kind,q(i,r,y),q(i,s,h),q(i+1,s,h),q(i+1,r,y),col,uvRepeat(.55,(h-y)/1.7));
    }
  }
  function front(B,F,x,y,z,w,h,kind,color,uv,shade=1) {
    B.quad(kind,F.p(x-w/2,y,z),F.p(x+w/2,y,z),F.p(x+w/2,y+h,z),F.p(x-w/2,y+h,z),color,uv,shade);
  }
  function windowCell(i) {
    const x=(i%4)*.25,y=1-Math.floor(i/4)*.5;
    return [[x+.002,y-.498],[x+.248,y-.498],[x+.248,y-.002],[x+.002,y-.002]];
  }
  function opening(B,F,x,y,width,height,type,shutterColor,withBalcony=false) {
    const top=y+height;
    front(B,F,x+.048,y-.10,.012,width+.27,height+.17,'plaster','#8d806b');
    front(B,F,x,y,.027,width,height,'openings',type<4&&height>2?'#ffe3b0':'#ffffff',windowCell(type));
    block(B,F,x-width*.56,y-.09,.028,x+width*.56,y+.026,.16,ivory);
    if(shutterColor)for(const side of [-1,1]){
      const w=width*.30,cx=x+side*width*.66;
      front(B,F,cx,y+.035,.044,w,height-.07,'shutters',shutterColor);
    }
    if(withBalcony) {
      const bw=width+1.05;
      block(B,F,x-bw/2,y-.24,.05,x+bw/2,y-.075,.85,'#b4a28a','stone');
      block(B,F,x-bw/2-.04,y-.082,.03,x+bw/2+.04,y-.015,.92,ivory);
      const postColor='#46575a';
      for(let i=0;i<=8;i++){const xx=x-bw*.47+bw*.94*i/8;beam(B,F.p(xx,y-.01,.81),F.p(xx,y+.73,.81),.021,postColor,4);}
      for(const h of [.31,.74])beam(B,F.p(x-bw*.48,y+h,.81),F.p(x+bw*.48,y+h,.81),.028,postColor,5);
      for(const side of [-1,1])beam(B,F.p(x+bw*.48*side,y+.74,.05),F.p(x+bw*.48*side,y+.74,.81),.028,postColor,5);
    } else if(type===1) {
      block(B,F,x-width*.53,y-.08,.15,x+width*.53,y+.12,.38,'#ad6e51');
      block(B,F,x-width*.48,y+.11,.17,x+width*.48,y+.23,.35,'#739062');
      for(let i=0;i<5;i++)front(B,F,x-width*.4+i*width*.2,y+.20,.34,.10,.09,'plaster',i%2?'#cb6765':'#e7a381');
    }
  }

  function awning(B,F,width,height,color) {
    const strips=Math.max(7,Math.round(width/.46)),d=1.26;
    for(let i=0;i<strips;i++){
      const x=-width/2+width*i/strips,n=x+width/strips+.004,c=i%5===2?'#8e8369':color;
      B.quad('cloth',F.p(x,height-.44,d),F.p(n,height-.44,d),F.p(n,height,.02),F.p(x,height,.02),c);
      B.quad('cloth',F.p(x,height-.60,d),F.p(n,height-.60,d),F.p(n,height-.44,d),F.p(x,height-.44,d),c);
    }
    for(const side of [-1,1])beam(B,F.p(side*width*.46,height-1.08,.02),F.p(side*width*.46,height-.48,d-.075),.035,iron,5);
  }
  function roof(B,F,w,d,h,rise,tint) {
    const e=.39,a=w/2+e,b=d/2+e, ridge=Math.max(a*.24,a-b*.70);
    // Hips clip the ends of each ceramic plane. A cap row covers the ridge.
    const p=F.p,L=p(-ridge,h+rise,0),R=p(ridge,h+rise,0);
    B.quad('tiles',p(-a,h,b),p(a,h,b),R,L,tint,[[0,0],[a,0],[(a+ridge)*.5,b*.57],[(a-ridge)*.5,b*.57]]);
    B.quad('tiles',p(a,h,-b),p(-a,h,-b),L,R,tint,[[0,0],[a,0],[(a+ridge)*.5,b*.57],[(a-ridge)*.5,b*.57]],.91);
    B.tri('tiles',p(-a,h,-b),p(-a,h,b),L,tint,[[0,0],[b,0],[b*.5,b*.6]],.91);
    B.tri('tiles',p(a,h,b),p(a,h,-b),R,tint,[[0,0],[b,0],[b*.5,b*.6]]);
    beam(B,L,R,.105,'#c48770',7,'plaster');
    for(const [x,z,m] of [[-a,-b,L],[-a,b,L],[a,-b,R],[a,b,R]])beam(B,p(x,h,z),m,.07,'#c98d70',5,'plaster');
  }

  function hillHouse(B,F,w,d,floors,index,shop){
    const rnd=random(index*17+5206), floor=2.9,h=floors*floor+.45,col=walls[index%walls.length];
    // Soot under the eaves, splash and damp at the foot, and darker corners.
    block(B,F,-w/2,-.18,-d/2,w/2,h,d/2,col,'plaster',(x,y,ww,hh)=>(1-.52*Math.exp(-(hh-y)/.55))*(1-.42*Math.exp(-y/.7))*(1-.22*Math.exp(-Math.min(x,ww-x)/.5)));
    for(const sx of [-1,1])beam(B,F.p(sx*(w/2-.16),.05,d/2+.07),F.p(sx*(w/2-.16),h-.1,d/2+.07),.045,'#3b3a36',6);
    block(B,F,-w/2-.06,-.07,-d/2-.06,w/2+.06,.37,d/2+.06,'#b6a28b','stone');
    block(B,F,-w/2-.11,h-.28,-d/2-.11,w/2+.11,h-.12,d/2+.11,'#a98c70');
    block(B,F,-w/2-.24,h-.11,-d/2-.24,w/2+.24,h+.09,d/2+.24,ivory);
    if(index%3!==0)block(B,F,-w/2-.04,2.73,-d/2-.04,w/2+.04,2.86,d/2+.04,'#e0c5a2');
    const sides=[
      [frame(F.p(0,0,d/2),F.angle),w],
      [frame(F.p(-w/2,0,0),F.angle-Math.PI/2),d],
      [frame(F.p(w/2,0,0),F.angle+Math.PI/2),d],
      [frame(F.p(0,0,-d/2),F.angle+Math.PI),w]
    ];
    for(const [s,[face,span]] of sides.entries()){
      const bays=Math.max(2,Math.round(span/2.55)),step=span/bays;
      for(let level=0;level<floors;level++)for(let j=0;j<bays;j++){
        const x=-span/2+step*(j+.5);
        const door=level===0&&(s===0||s===1)&&j===Math.floor(bays/2);
        const shopGlass=shop&&s===0&&level===0;
        const y=level*floor+(door||shopGlass?.16:.60),hh=door||shopGlass?2.31:1.62;
        const type=door?6:Math.floor(rnd()*4);
        const balcony=s<2&&level>0&&Math.abs(x)<step*.7&&(index+level)%2===0;
        opening(B,face,x,y,shopGlass?step*.74:door?1.22:Math.min(1.18,step*.50),hh,type,
          door||shopGlass||s===3?null:shutters[(index+s)%shutters.length],balcony);
      }
      if(s===0&&shop){
        awning(B,face,span-.50,2.70,index%2?'#5e3029':'#273d38');
        for(const x of [-span*.27,span*.27])bulbs.push([...face.p(x,2.15,.75),26,8.5]);
        const t=1-(index%4)/4;
        front(B,face,0,2.79,.14,Math.min(3.38,span*.64),.61,'signs','#fff8df',
          [[.003,t-.247],[.997,t-.247],[.997,t-.003],[.003,t-.003]]);
      }
    }
    roof(B,F,w,d,h+.11,1.18+w*.035,roofTints[index%roofTints.length]);
    if(!shop)bulbs.push([...F.p((index%2-.5)*w*.5,2.5,d/2+.45),15,8]);
    const cx=(index%2?1:-1)*w*.26, cz=-d*.18;
    block(B,F,cx-.24,h+.72,cz-.24,cx+.24,h+2.23,cz+.24,'#d8b696');
    block(B,F,cx-.32,h+2.19,cz-.32,cx+.32,h+2.32,cz+.32,ivory);
    block(B,F,cx-.28,h+2.32,cz-.26,cx+.28,h+2.50,cz+.26,'#ac7561');
  }

  function church(B,F) {
    const shaft=3.65;
    block(B,F,-2.22,-.4,-2.22,2.22,.83,2.22,stone,'stone');
    block(B,F,-shaft/2,.75,-shaft/2,shaft/2,8.4,shaft/2,'#ebcf9b');
    for(let i=0;i<4;i++){
      const S=frame(F.p(Math.sin(i*Math.PI/2)*shaft/2,0,Math.cos(i*Math.PI/2)*shaft/2),F.angle+i*Math.PI/2);
      opening(B,S,0,1.78,.78,1.72,5,null);
      for(const x of [-1.69,1.69])block(B,S,x-.11,.74,0,x+.11,8.23,.17,'#f4dbb4');
      front(B,S,0,5.80,.035,1.50,1.50,'openings','#ffffff',windowCell(7));
    }
    for(const h of [4.85,8.16,11.46])block(B,F,-2.04,h,-2.04,2.04,h+.24,2.04,ivory);
    block(B,F,-1.64,8.40,-1.64,1.64,11.54,1.64,'#d6b387');
    for(let i=0;i<4;i++){
      const S=frame(F.p(Math.sin(i*Math.PI/2)*1.64,0,Math.cos(i*Math.PI/2)*1.64),F.angle+i*Math.PI/2);
      for(const x of [-.73,.73])front(B,S,x,8.68,.036,1.22,2.25,'openings','#fff5df',windowCell(4));
      for(const x of [-1.50,1.50])block(B,S,x-.08,8.40,0,x+.08,11.46,.12,ivory);
    }
    lathe(B,F,[[11.72,2.49,'#8e6554'],[12.1,2.51,'#c18768'],[13.13,1.59,'#94a498'],[13.52,1.27,'#669189'],[15.66,.12,'#b79d6e'],[15.83,.02,ivory]],4,'plaster',Math.PI/4);
    beam(B,F.p(0,15.56,0),F.p(0,16.52,0),.045,'#b79966',6);
    beam(B,F.p(-.32,16.18,0),F.p(.32,16.18,0),.035,'#b79966',5);
  }

  function* addVillage(B,track) {
    const sp=(d,l)=>track.sample(d,l);
    const townFrame=(d,l,rise,rotation=0)=>{
      const f=sp(d,l);
      return frame(v(f.x,f.y+rise,f.z),f.heading+Math.PI/2+rotation);
    };
    const rows=[
      {front:-10.9,back:-22.2,from:32,to:106,h:.48,mid:-16.3,
        homes:[[36,6.35,5.78,2],[46.5,7.45,6.18,3],[58,7.5,6.45,2],[70,8.0,6.17,3],[82.8,7.5,6.47,2],[96,8.2,6.02,3]]},
      {front:-22.2,back:-34.1,from:40,to:111,h:5.3,mid:-27.8,
        homes:[[44,7.7,6.15,3],[56.7,7.45,6.77,3],[70.5,8.6,6.25,3],[86,7.4,6.2,2],[100,8.58,6.12,3]]},
      {front:-34.1,back:-47.7,from:53,to:107,h:10.4,mid:-40.1,
        homes:[[60.5,7.74,6.85,3],[74,8.2,6.42,2],[99,10.25,6.59,2]]}
    ];
    for(let row=0;row<rows.length;row++){
      const {front:near,back:far,from,to,h,mid,homes}=rows[row], count=Math.ceil((to-from)/4);
      for(let i=0;i<count;i++){
        const d=from+(to-from)*i/count,e=from+(to-from)*(i+1)/count;
        const P=(t,l,up)=>{const q=sp(t,l);return v(q.x,q.y+up,q.z);};
        B.quad('stone',P(d,near-.20,-.55),P(e,near-.20,-.55),P(e,near-.20,h),P(d,near-.20,h),'#d5b999',uvRepeat((e-d)/3.1,(h+.55)/2.4));
        B.quad('stone',P(d,near,h),P(e,near,h),P(e,far,h),P(d,far,h),'#eed4b2',uvRepeat((e-d)/5.2,(near-far)/5.2));
        B.quad('stone',P(d,near+.08,h-.19),P(e,near+.08,h-.19),P(e,near+.08,h+.01),P(d,near+.08,h+.01),ivory);
        for(const [edge,other] of [[from,from===d],[to,to===e]])if(other){
          B.quad('stone',P(edge,far,-.50),P(edge,near,-.50),P(edge,near,h),P(edge,far,h),stone,uvRepeat((near-far)/3.1,(h+.5)/2.4));
        }
      }
      for(const [i,[d,w,dep,levels]] of homes.entries()){
        yield;const F=townFrame(d,mid,h,(i%3-1)*.035);
        hillHouse(B,F,w,dep,levels,i+row*8,row===0&&i!==4);
      }
    }
    yield;
    const tower=townFrame(71.8,-34.6,5.26,.08);
    block(B,tower,-1.96,0,-1.96,1.96,6.64,1.96,stone,'stone');
    block(B,tower,-1.99,6.57,-1.99,1.99,7.02,1.99,ivory);
    church(B,frame(tower.p(0,7,0),tower.angle));
    for(const [x,z] of [[-3.1,3.1],[3.1,3.1],[-3.1,-1],[3.1,-1]])bulbs.push([...tower.p(x,6.9,z),95,17]);
    for(const [x,z] of [[0,2.6],[2.6,0],[-2.6,0]])bulbs.push([...tower.p(x,15.3,z),46,10]);
    function streetLamp(F) {
      lathe(B,F,[[0,.17,iron],[.17,.19,iron],[.26,.11,iron],[.71,.095,iron],[.83,.069,iron],[2.97,.057,iron],[3.08,.14,iron],
        [3.16,.21,'#fff0c8'],[3.56,.28,'#fff0c8'],[3.64,.30,iron],[3.80,.085,iron],[3.90,.025,iron]],6,'metal',.52);
      for(let k=0;k<6;k++){const a=k*TAU/6+.52;beam(B,F.p(Math.cos(a)*.21,3.15,Math.sin(a)*.21),F.p(Math.cos(a)*.28,3.58,Math.sin(a)*.28),.023,iron,4);}
    }
    for(const d of [39.5,52,66,78.5,91.5,104]){const F=townFrame(d,-11.65,.48);streetLamp(F);bulbs.push([...F.p(0,3.35,0),46,13]);}
    for(const [d,umbrella] of [[50.6,'#6d4f2c'],[74.3,'#314a43']]){
      const F=townFrame(d,-12.1,.48,.25);
      lathe(B,F,[[0,.31,iron],[.07,.28,iron],[.13,.067,timber],[.88,.067,timber],[.91,.57,'#b5916b'],[.99,.57,'#d3b991'],[1.01,.05,timber],[2.72,.05,timber]],12);
      for(let k=0;k<10;k++){
        const a=TAU*k/10,b=TAU*(k+1)/10;
        const lip=(t,y,r)=>F.p(Math.cos(t)*r,y,Math.sin(t)*r);
        B.tri('cloth',lip(a,2.35,1.16),lip(b,2.35,1.16),F.p(0,2.83,0),k%2?umbrella:'#8d8470');
        B.tri('cloth',lip(a,2.35,1.16),lip(b,2.35,1.16),lip((a+b)/2,2.25,1.15),k%2?umbrella:'#8d8470');
      }
      for(const x of [-.82,.82]){
        block(B,F,x-.21,.43,-.21,x+.21,.49,.21,'#b58057');
        for(const xx of [-.16,.16])for(const z of [-.15,.15]){
          beam(B,F.p(x+xx,.03,z),F.p(x+xx,.47,z),.023,iron,4);
        }
        block(B,F,x-.21,.56,-.20,x+.21,.86,-.16,'#be8e62');
      }
    }
    // Stair alleys bridge each level of the hill town.
    for(const [d,start,h] of [[63,-17.0,.48],[90,-29.2,5.3]]){
      const F=townFrame(d,start,h);
      for(let i=0;i<19;i++)block(B,F,-.94,0,-(i+1)*.42,.94,(i+1)*.255,-i*.42,'#deccb0','stone');
    }
  }

  function island(B,F) {
    // Eroded limestone islet with paler strata just above the tide line.
    const rnd=random(7817), count=19;
    const shape=Array.from({length:count},(_,i)=>{const a=TAU*i/count;const r=.85+.23*rnd();return [Math.cos(a)*7.55*r,Math.sin(a)*6.15*r];});
    const heights=shape.map(()=>rnd()*.45);
    const shelf=(i,k,yy)=>F.p(shape[i][0]*k,yy+heights[i]*.45,shape[i][1]*k);
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      for(const [a,b,ka,kb,col] of [[-.65,.54,1.15,1.10,'#947f72'],[.54,.99,1.10,1.06,'#c6a989'],[.99,2.58,1.06,.99,'#ad937f'],[2.58,3.15,.99,.9,'#d2b598'],[3.15,3.42,.9,.83,'#e0cba5']]){
        B.quad('stone',shelf(i,ka,a),shelf(i,kb,b),shelf(j,kb,b),shelf(j,ka,a),col,uvRepeat(1.1,(b-a)/2));
      }
      B.tri('plaster',F.p(0,3.42,0),shelf(i,.83,3.42),shelf(j,.83,3.42),'#d5c3a1');
    }
  }

  function lighthouse(B,F) {
    island(B,F);
    const center=frame(F.p(-.85,3.38,-.46),F.angle), p=center.p;
    lathe(B,center,[
      [-.25,2.24,'#bba58b'],[.38,2.24,'#ddc9a9'],[.58,1.95,'#e9dfc5'],
      [3.08,1.77,'#ac5648'],[5.45,1.61,'#ebdfc4'],[7.82,1.46,'#ba5b49'],
      [10.30,1.32,'#e9dec7'],[12.04,1.22,'#d1bca2'],[12.24,1.48,'#596269'],
      [12.39,1.76,'#dad5bd'],[12.57,1.76,'#e0d9be'],[12.59,1.30,'#e2d8bf']
    ],28);
    for(const [y,r] of [[.58,1.97],[7.82,1.48],[12.05,1.26]]){
      lathe(B,center,[[y,r,'#d7c3a1'],[y+.095,r+.015,'#e9d7b7'],[y+.14,r-.025,'#d5c7a9']],28);
    }
    const door=frame(p(0,0,1.96),F.angle);
    front(B,door,0,.59,.02,.88,1.86,'openings','#fff2dd',windowCell(6));
    for(const [y,rad,angle] of [[3.48,1.70,.6],[6.36,1.53,2.24],[8.92,1.39,.2]]){
      const wall=frame(p(Math.sin(angle)*rad,y,Math.cos(angle)*rad),center.angle+angle);
      front(B,wall,0,0,.025,.46,.72,'openings','#fff1cf',windowCell(2));
    }
    // Cast-iron gallery and gallery brackets.
    for(let i=0;i<20;i++){
      const a=TAU*i/20,b=TAU*(i+1)/20;
      const rail=(t,y,rr=1.68)=>p(Math.cos(t)*rr,y,Math.sin(t)*rr);
      beam(B,rail(a,12.57),rail(a,13.46),.037,iron,5);
      for(const h of [12.95,13.44])beam(B,rail(a,h),rail(b,h),.033,iron,5);
      if(i%2===0)beam(B,rail(a,11.97,1.22),rail(a,12.42),.076,'#5a6667',6);
    }
    lathe(B,center,[[12.59,1.05,'#3a5159'],[12.78,1.08,'#b7a171'],[12.83,.98,'#8bada8'],[14.45,.98,'#4b6669'],[14.55,1.15,'#8b5048'],[14.66,1.28,'#b7604f'],[15.05,1.11,'#a05f50'],[15.43,.70,'#955749'],[15.72,.13,'#7c6856'],[15.85,.04,'#adb0a0']],20,'metal');
    // A visible rotating-lens silhouette is striped on the glazing.
    for(let i=0;i<10;i++){
      const a=TAU*i/10,b=TAU*(i+1)/10;
      const c=Math.abs(Math.cos(a+1.2));
      B.quad('metal',p(.99*Math.cos(a),12.92,.99*Math.sin(a)),p(.99*Math.cos(a),14.38,.99*Math.sin(a)),
        p(.99*Math.cos(b),14.38,.99*Math.sin(b)),p(.99*Math.cos(b),12.92,.99*Math.sin(b)),
        c>.67?'#eedba2':'#8fada9',undefined,.89+c*.11);
      beam(B,p(.995*Math.cos(a),12.81,.995*Math.sin(a)),p(.995*Math.cos(a),14.48,.995*Math.sin(a)),.044,'#486165',6);
    }
    beam(B,p(0,15.60,0),p(0,16.42,0),.040,'#57605b',5);
    // Small keeper's store and an outdoor stair cut into the southern quay.
    const shed=frame(F.p(2.54,3.42,1.63),F.angle-.24);
    block(B,shed,-1.60,0,-1.05,1.60,1.92,1.05,'#e5cfa9');
    const wall=frame(shed.p(0,0,1.05),shed.angle);
    opening(B,wall,-.68,.28,.68,1.10,3,null);
    opening(B,wall,.58,.06,.78,1.57,6,null);
    roof(B,shed,3.22,2.12,1.93,.71,'#c78367');
    for(let i=0;i<11;i++)block(B,F,3.81,-.20,1.68+i*.30,5.00,3.38-i*.255,2.00+i*.30,'#c7b395','stone');
  }

  function boat(B,F,scale,hullColor,sailing) {
    const base=F.p, p=(x,y,z)=>base(x*scale,y*scale,z*scale);
    // At every station the chine, coloured topsides, rub rail and wooden deck share the same sheer.
    const stations=sailing?
      [[-2.95,.47,.50],[-2.49,.83,.53],[-1.50,1.00,.53],[.05,1.07,.58],[1.48,.90,.69],[2.55,.50,.83],[3.27,.025,.96]]:
      [[-2.52,.80,.64],[-2.33,.98,.70],[-1.26,1.07,.69],[.18,1.08,.73],[1.31,.84,.83],[2.13,.55,.95],[2.62,.06,1.04]];
    function cross(s,side){
      const [z,w,h]=s;
      return [p(side*w*.48,-.36,z),p(side*w*.89,.16,z),p(side*w*.985,h-.21,z),p(side*w,h-.105,z),p(side*w,h,z)];
    }
    for(let j=0;j<stations.length-1;j++){
      for(const side of [-1,1]){
        const a=cross(stations[j],side),b=cross(stations[j+1],side);
        for(const [k,col] of [[0,'#425e65'],[1,hullColor],[2,'#f2d4a2'],[3,'#835e44']])B.quad('plaster',a[k],b[k],b[k+1],a[k+1],col);
      }
      const l=cross(stations[j],-1),r=cross(stations[j],1),ln=cross(stations[j+1],-1),rn=cross(stations[j+1],1);
      B.quad('plaster',l[4],ln[4],rn[4],r[4],sailing?'#d6b38a':'#bda98f');
      for(const x of [-.65,-.32,0,.32,.65]){
        const a=lerp(l[4],r[4],(x+1)/2),b=lerp(ln[4],rn[4],(x+1)/2);
        beam(B,plus(a,0,.018,0),plus(b,0,.018,0),.011*scale,'#957b5f',4,'plaster');
      }
    }
    for(const k of [0,stations.length-1]){
      const a=cross(stations[k],-1),b=cross(stations[k],1);
      for(let j=0;j<4;j++)B.quad('plaster',a[j],a[j+1],b[j+1],b[j],j===3?timber:hullColor);
    }
    if(sailing) {
      const mastZ=.49, peak=7.85;
      beam(B,p(0,.60,mastZ),p(0,peak,mastZ),.063*scale,'#a38d6b',8);
      beam(B,p(0,1.44,mastZ),p(0,1.51,-2.40),.055*scale,timber,6);
      // Six sailcloth panels form a cambered mainsail. A second jib opens at the bow.
      for(let i=0;i<8;i++){
        const y=i/8, yn=(i+1)/8;
        const cloth=(t,u)=>p(.09+.42*Math.sin(Math.PI*u)*(1-t),1.52+(peak-1.79)*t,mastZ-.09-u*2.74*(1-t));
        for(let k=0;k<4;k++){
          const u=k/4,un=(k+1)/4;
          B.quad('cloth',cloth(y,u),cloth(y,un),cloth(yn,un),cloth(yn,u),
            i===5?hullColor:i%2?'#faf0d1':'#f0e8d1');
        }
      }
      const jib=(t,u)=>p(-.09-.29*Math.sin(Math.PI*u)*(1-t),1.28+5.85*t,mastZ+.13+u*2.48*(1-t));
      for(let i=0;i<6;i++)for(let j=0;j<3;j++){
        const t=i/6,u=j/3;
        B.quad('cloth',jib(t,u),jib((i+1)/6,u),jib((i+1)/6,(j+1)/3),jib(t,(j+1)/3),i===1?hullColor:'#f8eed2');
      }
      for(const [x,z] of [[-.84,-.82],[.84,-.82],[0,3.10],[0,-2.62]])beam(B,p(0,peak-.18,mastZ),p(x,.64,z),.016*scale,iron,4);
      const cabin=frame(p(0,.56,-.50),F.angle);
      block(B,cabin,-.60*scale,0,-.85*scale,.60*scale,.45*scale,.77*scale,'#e6d9b9');
    }else{
      const cabin=frame(p(0,.66,.68),F.angle);
      block(B,cabin,-.78*scale,0,-.90*scale,.78*scale,1.42*scale,.78*scale,'#f0d9b4');
      for(const [x,z,ang] of [[0,.78,0],[-.78,0,-Math.PI/2],[.78,0,Math.PI/2], [0,-.90,Math.PI]]){
        const face=frame(cabin.p(x*scale,0,z*scale),cabin.angle+ang);
        front(B,face,0,.53*scale,.018,1.12*scale,.62*scale,'openings','#f8ebcb',windowCell(3));
      }
      block(B,cabin,-.86*scale,1.4*scale,-1.0*scale,.86*scale,1.53*scale,.86*scale,'#557579');
      beam(B,p(0,1.97,.40),p(0,4.20,.40),.052*scale,timber,6);
      beam(B,p(0,3.95,.40),p(0,3.12,-1.86),.044*scale,iron,6);
      for(let i=0;i<3;i++){
        const f=frame(p((i%2-.5)*.78,.63,-1.50+Math.floor(i/2)*.47),F.angle);
        block(B,f,-.27*scale,0,-.19*scale,.27*scale,.32*scale,.19*scale,'#ac825c');
      }
    }
  }

  function* addHarbour(B,track){
    function at(d,r,ang=0){
      const s=track.sample(d,r);
      return frame(v(s.x,-1.42,s.z),s.heading+ang);
    }
    const isle=at(62,30,-.27);
    lighthouse(B,isle);
    for(const [x,z] of [[-3.6,-2.6],[2.0,-2.4],[-3.4,2.0]])bulbs.push([...isle.p(x,3.9,z),120,19]);bulbs.push([...isle.p(-.85,12.0,2.0),26,7]);
    yield;const pier=at(46,23,-Math.PI/2+.04);
    // Weathered landing stage with pilings, toe rail, cleats and mooring bollards.
    for(let i=0;i<44;i++){
      const z=-6+i*.38;
      block(B,pier,-1.31,.89,z,1.31,1.04,z+.352,i%4===0?'#bba184':'#c4ac89');
    }
    for(let i=0;i<7;i++)for(const x of [-1.03,1.03]){
      const z=-5.2+i*2.34;
      beam(B,pier.p(x,-1,z),pier.p(x,1.08,z),.13,'#8f806a',8,'plaster');
      if(i%2===0){
        beam(B,pier.p(x,1.04,z),pier.p(x,1.42,z),.11,'#56636a',8);
        beam(B,pier.p(x,1.34,z-.16),pier.p(x,1.34,z+.16),.075,'#58676b',6);
      }
    }
    for(const [d,r,yaw,scale,col,sail] of [
      [42,32,.74,1.04,'#c86b50',false],[53,42,-.54,1.08,'#2b7983',true],
      [75,40,.32,.91,'#bf715b',true],[94,54,-1.26,1.19,'#436d85',true],
      [105,37,.43,.97,'#af6e50',false]
    ]){yield;boat(B,at(d,r,yaw),scale,col,sail);}
    for(const [d,r] of [[31,32],[80,47],[101,57]]){
      const F=at(d,r);
      lathe(B,F,[[-.28,.34,'#9c6454'],[.20,.51,'#d37a53'],[.56,.42,ivory],[.76,.34,'#ca7452'],[.98,.18,'#d4b78b'],[1.02,.07,ivory]],10);
    }
  }

  function addArcade(B,track) {
    const center=track.sample(track.length*.68);
    const F=frame(v(center.x,center.y,center.z),center.heading),p=F.p;
    const r=9.05,spring=7.1,height=3.65,band=.64,halfDepth=1.04,top=11.78;
    // The main opening is 18.1 m wide and vertical for its first 7.1 m.
    // Individual voussoirs carry through the barrel. Two faces read from either approach.
    for(const side of [-1,1]){
      const x=side*(r+.92);
      block(B,F,x-1.00,-.55,-1.29,x+1.00,.43,1.29,'#c7af91','stone');
      block(B,F,x-.91,.40,-halfDepth,x+.91,spring,halfDepth,'#d8c1a2','stone');
      block(B,F,x-1.02,spring-.28,-1.23,x+1.02,spring+.02,1.23,ivory,'stone');
      for(const face of [-1,1]){
        const S=frame(p(x,0,face*(halfDepth+.003)),F.angle+(face<0?Math.PI:0));
        front(B,S,0,2.86,.02,.92,1.82,'openings','#ddd1b8',windowCell(5));
      }
    }
    for(const side of [-1,1])for(const face of [-1,1]){
      bulbs.push([...p(side*(r-.35),.35,face*2.1),120,15]);bulbs.push([...p(side*(r+.4),.5,face*2.3),50,9]);
    }
    const n=29,palette=['#a89c86','#988c78','#b1a48c','#9c9079','#a69781'];
    function edge(t,thick,z){
      return p((r+thick)*Math.cos(t),spring+(height+thick)*Math.sin(t),z);
    }
    for(let i=0;i<n;i++){
      const a=Math.PI*i/n,b=Math.PI*(i+1)/n,lip=i===14?band+.20:band;
      // Wall behind the raised ring avoids daylight through the masonry joints.
      for(const z of [-halfDepth,halfDepth]){
        const A=edge(a,0,z),C=edge(b,0,z);
        B.quad('stone',A,C,[C[0],center.y+top,C[2]],[A[0],center.y+top,A[2]],'#d4bf9e',uvRepeat(.72,1.8));
        const f=z+Math.sign(z)*.065;
        const from=a+.0025,to=b-.0025;
        B.quad('stone',edge(from,0,f),edge(to,0,f),edge(to,lip,f),edge(from,lip,f),palette[i%palette.length],uvRepeat(.33,.32));
      }
      B.quad('stone',edge(a,0,-halfDepth),edge(b,0,-halfDepth),edge(b,0,halfDepth),edge(a,0,halfDepth),
        i%2?'#bba78b':'#c4af91',uvRepeat(.45,.96));
    }
    for(const side of [-1,1]){
      const x=side*(r+.91);
      block(B,F,x-.89,spring,-halfDepth,x+.89,top,halfDepth,'#d6c1a2','stone');
    }
    block(B,F,-11.0,top-.12,-1.18,11.0,top+.14,1.18,'#c4aa8c','stone');
    block(B,F,-11.03,top+.14,-1.23,11.03,top+.31,1.23,ivory);
    for(let i=-5;i<=5;i++) {
      const x=i*2.02;
      block(B,F,x-.15,top+.30,-.92,x+.15,top+.82,-.59,'#ddc8a6','stone');
      block(B,F,x-.15,top+.30,.59,x+.15,top+.82,.92,'#ddc8a6','stone');
    }
    for(const z of [-.76,.76])beam(B,p(-10.26,top+.75,z),p(10.26,top+.75,z),.045,iron,6);
  }

  function beacon(track) {
    const s=track.sample(62,30),F=frame([s.x,-1.42,s.z],s.heading-.27),[x,y,z]=F.p(-.85,16.95,-.46);
    return {at:new THREE.Vector4(x,y,z,1),dir:new THREE.Vector3(1,0,0)};
  }
  function* adding(scene,track) {
    const B=makeBatch();
    yield* addVillage(B,track);yield;
    yield* addHarbour(B,track);yield;
    addArcade(B,track);yield;
    const group=B.finish();
    scene.add(group);
    return group;
  }
  const add=(scene,track)=>{const work=adding(scene,track);let step;while(!(step=work.next()).done);return step.value;};
  return {add,adding,beacon,bulbs};
})();
