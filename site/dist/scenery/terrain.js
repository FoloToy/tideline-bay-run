/* Continuous topography, limestone shores and Mediterranean planting. All artwork is generated offline. */
window.BayTerrain = (() => {
  'use strict';
  const TAU=Math.PI*2, SEA=-1.42;
  const mix=(a,b,t)=>a+(b-a)*t;
  const sat=x=>Math.min(1,Math.max(0,x));
  function smooth(lo,hi,x){const q=sat((x-lo)/(hi-lo));return q*q*(3-2*q);}
  function hash(x,z){
    let h=Math.imul(x,374761393)+Math.imul(z,668265263);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function noise(x,z){
    const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
    return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
  }
  function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
  const pt=(x,y,z)=>({x,y,z});
  const moved=(p,x,y,z)=>pt(p.x+x,p.y+y,p.z+z);
  const lerp3=(a,b,t)=>pt(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));
  const palette=new Map();
  function hue(value){
    if(!palette.has(value))palette.set(value,new THREE.Color(value));
    return palette.get(value);
  }
  // Interleaved visual features are accumulated into one mesh per material family.
  function batch(){
    const positions=[],colors=[];
    function tri(a,b,c,col,shade=1){
      const k=typeof col==='string'?hue(col):col;
      for(const p of [a,b,c]){
        positions.push(p.x,p.y,p.z);colors.push(k.r*shade,k.g*shade,k.b*shade);
      }
    }
    function quad(a,b,c,d,col,shade=1){tri(a,b,c,col,shade);tri(a,c,d,col,shade);}
    function geometry(){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      g.computeVertexNormals();g.computeBoundingSphere();
      return g;
    }
    return {tri,quad,geometry};
  }
  function tube(b,centers,radii,sides,shades,phase=0){
    const rings=[];
    for(let j=0;j<centers.length;j++){
      const p=centers[j], r=radii[j];
      const first=centers[Math.max(0,j-1)],last=centers[Math.min(centers.length-1,j+1)];
      const tangent=new THREE.Vector3(last.x-first.x,last.y-first.y,last.z-first.z).normalize();
      const axis=Math.abs(tangent.y)>.85?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0);
      const ex=new THREE.Vector3().crossVectors(tangent,axis).normalize();
      const ey=new THREE.Vector3().crossVectors(tangent,ex).normalize();
      rings.push(Array.from({length:sides},(_,k)=>{
        const a=phase+TAU*k/sides, x=Math.cos(a)*r,z=Math.sin(a)*r;
        return moved(p,ex.x*x+ey.x*z,ex.y*x+ey.y*z,ex.z*x+ey.z*z);
      }));
    }
    for(let j=0;j<rings.length-1;j++)for(let k=0;k<sides;k++){
      const n=(k+1)%sides;
      b.quad(rings[j][k],rings[j][n],rings[j+1][n],rings[j+1][k],shades[j%shades.length],.92+.08*Math.cos(k));
    }
  }

  function relief(track){
    const n=352, frames=Array.from({length:n+1},(_,i)=>track.sample(i*track.length/n));
    const segments=frames.slice(0,-1).map((a,i)=>{
      const b=frames[i+1],dx=b.x-a.x,dz=b.z-a.z;
      return {x:a.x,z:a.z,y:a.y,dy:b.y-a.y,dx,dz,inv:1/(dx*dx+dz*dz)};
    });
    function nearest(x,z){
      let best=Infinity,row,t,idx,port=Infinity,arcade=Infinity,stand=Infinity,cut=Infinity,weight=0,weightedY=0,portY=0,standY=0,arcadeY=0;
      for(let i=0;i<n;i++){
        const s=segments[i],ax=x-s.x,az=z-s.z;
        const u=sat((ax*s.dx+az*s.dz)*s.inv);
        const ex=ax-u*s.dx,ez=az-u*s.dz,dist=ex*ex+ez*ez;
        const phase=i/n,d=phase*track.length;
        if(((d>=0&&d<111)||phase>.971)&&dist<port){port=dist;portY=s.y+u*s.dy;}
        if(phase>=.598&&phase<=.753&&dist<arcade){arcade=dist;arcadeY=s.y+u*s.dy;}
        if(phase>=.388&&phase<=.477&&dist<stand){stand=dist;standY=s.y+u*s.dy;}
        if(phase>=.265&&phase<=.485)cut=Math.min(cut,dist);
        const w=1/((dist+38)*(dist+38));
        weight+=w;weightedY+=w*(s.y+u*s.dy);
        if(dist<best){best=dist;t=u;row=s;idx=i;}
      }
      const outward=(x-row.x)*-row.dz+(z-row.z)*row.dx;
      return {l:(outward>=0?1:-1)*Math.sqrt(best),p:((idx+t)/n)%1,y:row.y+t*row.dy,averageY:weightedY/weight,port:Math.sqrt(port),arcade:Math.sqrt(arcade),stand:Math.sqrt(stand),portY,standY,arcadeY,cut:Math.sqrt(cut)};
    }
    const period=x=>Math.cos(TAU*x);
    function town(p){
      const d=p*track.length, a=1-smooth(110,143,d), b=smooth(.565,.604,p)*(1-smooth(.753,.791,p));
      return Math.max(a,b,smooth(.957,.998,p));
    }
    function coast(p){
      const cove=smooth(-.42,.71,period(p*2-.57))*.78+.22*smooth(-.4,.68,period(p*5-.2));
      const cliff=1-cove;
      const variation=1.15*period(p*11+.12)+.48*Math.sin(TAU*p*29);
      const front=1-smooth(15,40,Math.abs(p*track.length-60));
      return {
        beach:cove,upper:mix(10.7+variation,12.2+variation,cliff),
        wet:mix(26.6+2.2*period(p*4+.112)+variation,15.9+variation,cliff)-front*3.3
      };
    }
    function terrain(x,z,q){
      const a=q.l, roadY=q.y-.165;
      if(a>=-9.2 && a<=9.3)return roadY;
      const n1=noise(x*.10,z*.10),n2=noise(x*.28+7,z*.28+9),n3=noise(x*.065-4,z*.065+6);
      if(a>0){
        const c=coast(q.p),upper=Math.max(10.2,c.upper),wet=Math.max(upper+2.5,c.wet);
        const shore=sat((a-upper)/(wet-upper)), under=smooth(wet,wet+8,a);
        const profile=mix(Math.pow(shore,.88),smooth(.02,1,shore),1-c.beach);
        const angle=smooth(9.3,upper+1,a);
        const bumps=((n1-.5)*.76+(n2-.5)*.22)*angle*(1-under);
        return mix(roadY,SEA+.03,profile)-under*(2.4+n3)+bumps;
      }
      const depth=-a;
      const harbour=1-smooth(48.5,69,q.port), arcade=1-smooth(28.5,47,q.arcade), stand=1-smooth(22.6,35,q.stand);
      // Where two reserves overlap, the less distant frontage controls the building datum.
      const sum=harbour+arcade+stand;
      const siteY=sum ? (harbour*q.portY+arcade*q.arcadeY+stand*q.standY)/sum-.165 : roadY;
      const preserve=Math.max(harbour,arcade,stand)*smooth(9.2,12.8,depth);
      const level=mix(roadY,q.averageY-.165,smooth(10,23,depth));
      const ramp=smooth(9.2,18,depth);
      const natural=smooth(14,53,depth)*(1.8+4*n3)+smooth(15,34,depth)*(n1-.44)*1.29;
      const escarpment=1-smooth(23,51,q.cut);
      const cut=escarpment*(1.6+3.5*n3)*smooth(12.4,25,depth);
      const summit=(x0,z0,rx,rz,h)=>h*Math.exp(-(((x-x0)/rx)**2+((z-z0)/rz)**2));
      const peaks=(summit(-12,-37,34,29,16)+summit(11,24,36,31,11)+summit(-38,72,19,15,6))*smooth(11,35,depth);
      const base=mix(level,4.2,smooth(23,59,depth));
      return mix(base+natural+cut+peaks+(n2-.45)*.46*ramp,siteY,preserve);
    }
    function color(x,y,z,q){
      const variation=noise(x*.075,z*.075), detail=noise(x*.26+7,z*.26-3);
      const grassy=hue('#61804e').clone().lerp(hue('#a1a66d'),sat(variation*.80+detail*.36-.06));
      const limestone=hue('#ae9982').clone().lerp(hue('#d8bfa0'),variation*.51+.23*detail);
      if(q.l>0){
        const c=coast(q.p), margin=smooth(9.3,c.upper+.8,q.l);
        const sand=hue('#c6ae87').clone().lerp(hue('#e3cea6'),variation*.67+.2*detail);
        const wet=smooth(SEA+.13,SEA+1.4,y);
        sand.lerp(hue('#ad9981'),(1-wet)*.78);
        const herbs=smooth(.36,.76,variation+.12*detail)*(1-smooth(c.upper+1,c.wet-.4,q.l));
        const stone=limestone.lerp(sand,c.beach).lerp(grassy,herbs*.60);
        return grassy.lerp(stone,Math.max(margin,smooth(.3,.90,1-c.beach)*.50)).multiplyScalar(.88+.18*detail);
      }
      const depth=-q.l;
      const scrub=smooth(.26,.55,noise(x*.11+37,z*.11+18))*smooth(10,18,depth);
      grassy.lerp(hue('#77895b'),scrub*.34);
      const slopeBand=(1-smooth(25,46,q.cut))*smooth(13,17,depth)*(1-smooth(20,29,depth));
      grassy.lerp(limestone,.49*slopeBand*smooth(.32,.65,detail));
      const paving=Math.max(1-smooth(28,43,q.port),1-smooth(19,37,q.arcade),1-smooth(20,29,q.stand));
      return grassy.lerp(hue('#c0ad8b'),paving*.80).multiplyScalar(.91+.15*detail);
    }
    return {nearest,terrain,color,coast,town,groundHeight(x,z){return terrain(x,z,nearest(x,z));}};
  }

  /* Turf, soil and rock are told apart by slope, height and noise; hollows hold rainwater.
     Colours come from the vertices, detail from the shared grit map. */
  function texturedLandMaterial(){
    const m=new THREE.MeshLambertMaterial({vertexColors:true});
    m.userData.weather={sat:.62,dark:.60,grime:.55,run:0,wet:.34};
    m.onBeforeCompile=shader=>{
      shader.uniforms.earthGrit={value:window.BayStorm.gritMap()};
      shader.vertexShader='varying vec3 vEarth;\nvarying vec3 vEarthN;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvEarth=position;vEarthN=normal;');
      shader.fragmentShader='varying vec3 vEarth;\nvarying vec3 vEarthN;\nuniform sampler2D earthGrit;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 earthN=normalize(vEarthN);float steep=smoothstep(.16,.52,1.-earthN.y);
        vec4 wide=texture2D(earthGrit,vEarth.xz*.031),near0=texture2D(earthGrit,vEarth.xz*.33),fine=texture2D(earthGrit,vEarth.xz*1.31);
        vec2 face=vec2(dot(vEarth.xz,normalize(vec2(earthN.z,-earthN.x)+1e-4)),vEarth.y);
        vec4 rock=texture2D(earthGrit,face*vec2(.10,.24)),chip=texture2D(earthGrit,face*vec2(.55,.9));
        float turf=smoothstep(.36,.62,wide.r*.55+near0.r*.45);
        vec3 soil=diffuseColor.rgb*mix(vec3(.62,.50,.40),vec3(.95,1.02,.82),turf);
        soil*=.52+.62*near0.r+.42*(fine.g-.35);
        vec3 stone0=vec3(.36,.33,.29)*(.35+.95*rock.r)*(.72+.55*chip.r)*(1.-.55*smoothstep(.25,.0,rock.a));
        diffuseColor.rgb=mix(soil,stone0,steep);`)
        .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
        {vec2 lump=vec2(near0.r-.5,fine.r-.5)*.55+vec2(fine.g-.5,near0.g-.5)*.30;normal=normalize(normal+(viewMatrix*vec4(lump.x,0.,lump.y,0.)).xyz*(1.-smoothstep(14.,60.,length(vViewPosition))));}`);
    };
    m.customProgramCacheKey=()=> 'riviera-earth-3';
    return m;
  }
  function* addCoast(scene,track,land){
    const step=1.65,edge=36,core=track.mapPoints;
    const minX=Math.floor((Math.min(...core.map(p=>p.x))-edge)/step)*step;
    const minZ=Math.floor((Math.min(...core.map(p=>p.z))-edge)/step)*step;
    const nx=Math.ceil((Math.max(...core.map(p=>p.x))+edge-minX)/step)+1;
    const nz=Math.ceil((Math.max(...core.map(p=>p.z))+edge-minZ)/step)+1;
    const pos=new Float32Array(nx*nz*3),rgb=new Float32Array(pos.length),indices=[];
    const get=i=>pt(pos[3*i],pos[3*i+1],pos[3*i+2]);
    const surf=batch(), gaps=rng(53421);
    function lather(a,b,c){
      const wet=SEA+.008;
      if(Math.min(a.y,b.y,c.y)>wet||Math.max(a.y,b.y,c.y)<wet)return;
      const dots=[];
      for(const [v,w] of [[a,b],[b,c],[c,a]])if((v.y<wet)!==(w.y<wet))dots.push(lerp3(v,w,(wet-v.y)/(w.y-v.y)));
      if(dots.length!==2)return;
      const [v,w]=dots, dx=w.x-v.x,dz=w.z-v.z,len=Math.hypot(dx,dz);
      if(len<.04)return;
      const dxn=-dz/len,dzn=dx/len,low=[a,b,c].sort((j,k)=>j.y-k.y)[0];
      const s=((low.x-v.x)*dxn+(low.z-v.z)*dzn)>0?1:-1;
      const tx=dxn*s,tz=dzn*s;
      const off=(p,k)=>pt(p.x+tx*k,SEA+.037,p.z+tz*k);
      const width=.19+.19*noise(v.x*.33,v.z*.33);
      surf.quad(off(v,-.05),off(w,-.05),off(w,width),off(v,width),'#ccded3',.95);
      if(gaps()>.33){
        const mid=lerp3(v,w,.76),end=lerp3(v,w,.12);
        const d=.93+.36*Math.sin(v.x*.61+v.z*.32);
        surf.quad(off(mid,d),off(end,d+.14),off(end,d+.21),off(mid,d+.056),'#c2ded8');
      }
    }
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      if(!i&&j%4===3)yield;
      const x=minX+i*step,z=minZ+j*step,q=land.nearest(x,z),k=j*nx+i,o=k*3,y=land.terrain(x,z,q);
      const col=land.color(x,y,z,q);pos.set([x,y,z],o);col.toArray(rgb,o);
      if(i&&j){
        // Face upwards; alternate diagonals so natural slopes do not form parallel ridges.
        const a=k-nx-1,b=k-nx,c=k,d=k-1;
        const pair=(i+j)%2?[[a,d,b],[b,d,c]]:[[a,d,c],[a,c,b]];
        for(const tr of pair){
          if(tr.some(v=>pos[3*v+1]>SEA-.65)){
            indices.push(...tr);
            if(tr.some(v=>pos[3*v+1]<=SEA+.008))lather(...tr.map(get));
          }
        }
      }
    }
    yield;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new THREE.Mesh(g,texturedLandMaterial());mesh.receiveShadow=true;mesh.name='Riviera land and cut banks';scene.add(mesh);
    const foam=new THREE.Mesh(surf.geometry(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,depthWrite:false,color:new THREE.Color(.085,.105,.135)}));
    foam.name='Broken surf on the waterline';foam.renderOrder=1;scene.add(foam);
  }

  function rockGeometry(seed){
    const b=batch(),rand=rng(seed),sides=12,phase=rand()*TAU;
    const outlines=Array.from({length:sides},()=>.76+.27*rand());
    const dx=(rand()-.5)*.36,dz=(rand()-.5)*.40;
    const st=[[0,.85],[.13,1],[.29,.94],[.32,.86],[.39,.92],[.54,.84],[.57,.75],[.64,.79],[.84,.64],[.91,.48],[1,.27]];
    const rows=st.map(([y,r],i)=>Array.from({length:sides},(_,k)=>{
      const a=phase+TAU*k/sides,rim=outlines[k]*(r+.038*Math.sin(k*4+i));
      const change=Math.sin(phase+k*2.7)*.045;
      return pt(Math.cos(a)*rim+dx*y,(y+change)*.88,Math.sin(a)*rim*.68+dz*y);
    }));
    const tones=['#9d8e7d','#ae9d85','#998974','#c3af94','#b5a38d','#a59683','#c5b39b','#b4a899','#d0bea3','#d5c7ae'];
    for(let i=0;i<st.length-1;i++)for(let k=0;k<sides;k++){
      const j=(k+1)%sides;
      b.quad(rows[i][k],rows[i][j],rows[i+1][j],rows[i+1][k],tones[i],.91+.1*rand());
    }
    const peak=pt(dx,.91,dz),row=rows.at(-1);
    for(let k=0;k<sides;k++)b.tri(row[k],row[(k+1)%sides],peak,'#cfc1ac',.95+rand()*.08);
    return b.geometry();
  }
  function shingleGeometry(){
    const b=batch(),n=7,rad=Array.from({length:n},(_,i)=>.84+.14*hash(i,71));
    const row=(scale,y)=>rad.map((r,i)=>{const a=TAU*i/n;return pt(r*scale*Math.cos(a),y+.03*Math.sin(a*2),r*scale*.78*Math.sin(a));});
    const foot=row(.8,0),rim=row(1,.25),top=row(.70,.65),peak=pt(.07,.79,.04);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;b.quad(foot[i],foot[j],rim[j],rim[i],'#a59d90');
      b.quad(rim[i],rim[j],top[j],top[i],'#bfb4a3');b.tri(top[i],top[j],peak,'#cebfac');
    }
    return b.geometry();
  }

  function* scatter(scene,track,land){
    const rand=rng(463719), groups={palm0:[],palm1:[],pine:[],cypress:[],olive:[],scrub:[],sage:[],grass:[],stone:[],slate:[],shingle:[]};
    const soilTrees=[],coastDetail=batch();
    const prohibited=(q)=>q.l<0&&(q.port<49||q.arcade<31||q.stand<23);
    function push(kind,x,z,y,sx,sy,sz,yaw=rand()*TAU){
      groups[kind].push({x,z,y,sx,sy,sz,yaw,tint:.87+.14*rand()});
    }
    function gentleGround(x,z){return land.groundHeight(x,z);}
    // Ground under a crown gets little of the sky; the shade fades out towards the drip line.
    const shade=[];
    function ovalShadow(x,z,r,ratio){
      const N=14,ring=(k)=>Array.from({length:N},(_,i)=>{const a=TAU*i/N,px=x+r*k*Math.cos(a),pz=z+r*k*ratio*Math.sin(a);return [px,gentleGround(px,pz)+.03,pz,k===1?0:k<.4?.62:.36];});
      const mid=[x,gentleGround(x,z)+.03,z,.66],rows=[ring(.34),ring(.68),ring(1)];
      for(let i=0;i<N;i++){const n=(i+1)%N;shade.push(mid,rows[0][i],rows[0][n]);for(const [a,b] of [[rows[0],rows[1]],[rows[1],rows[2]]])shade.push(a[i],b[i],b[n],a[i],b[n],a[n]);}
    }
    function tree(kind,x,z,s){
      const q=land.nearest(x,z),y=land.terrain(x,z,q);
      if(Math.abs(q.l)<10.5 || y<SEA+1.6 || (q.l<0 && (q.port<52.5 || q.arcade<32.5 || q.stand<25.5)))return;
      if(soilTrees.some(t=>(t.x-x)**2+(t.z-z)**2<(kind==='pine'||kind==='olive'?6.4:3.0)))return;
      push(kind,x,z,y-.09,s,s,s);
      soilTrees.push({x,z});ovalShadow(x,z,(kind==='pine'?3.0:kind==='olive'?1.9:1.15)*s,1.1);
    }
    const clusters=[
      [128,12.5,2],[83,12.35,2],[121,-16,3],[164,12.6,2],
      [track.length*.37,-15.5,2],[track.length*.475,12.3,1],[track.length*.565,-18,3],
      [track.length*.764,12.4,2],[track.length*.84,-17.1,2],[track.length*.927,11.8,2]
    ];
    for(const [d,l,count] of clusters)for(let j=0;j<count;j++){
      const p=track.sample(d+j*(2.4+rand()*1.2),l+(rand()-.5)*1.25);
      tree(j%2?'palm1':'palm0',p.x,p.z,j===0?.91+rand()*.22:.66+rand()*.21);
    }
    // Groups leave the two designated town footprints unobstructed, with narrow crowns near apertures.
    for(let i=0;i<78;i++){
      const d=(i+rand()*.6)*track.length/78,p=track.sample(d,-(11.5+rand()*24));
      const kind=i%5===0||i%5===1?'cypress':'pine';
      tree(kind,p.x,p.z,(kind==='pine'?.68:.64)+rand()*.50);
      if(kind==='cypress'&&i%2===0){
        const q=track.sample(d+2.6,-(13+rand()*4));tree('cypress',q.x,q.z,.57+rand()*.35);
      }
    }
    yield;
    for(let i=0;i<55;i++){
      const x=-75+rand()*124,z=-90+rand()*170,q=land.nearest(x,z);
      if(q.l<-23)tree(i%7<=1?'cypress':'pine',x,z,.67+rand()*.60);
    }
    // Cypresses and stone pines articulate the bends. Keep their trunks and projected
    // canopy outside the pavement, and leave the harbour and colonnade footprints empty.
    for(const phase of [.174,.244,.310,.383,.419,.446,.507,.543,.791,.858,.894]){
      const base=phase*track.length;
      for(let j=0;j<5;j++){
        const kind=j===0?'pine':j===1||j===2?'olive':'cypress';
        const p=track.sample(base+j*(1.2+rand()*1.9),-(j===0?14.6:12.7+rand()*7.3));
        tree(kind,p.x,p.z,kind==='olive'?.66+.26*rand():.60+.29*rand());
      }
    }
    yield;
    // Low evergreen scrub on the cuts forms connected masses, with exposed rock ledges between.
    for(let k=0;k<71;k++){
      const d=(k+rand())*track.length/71;
      for(let j=0;j<3;j++){
        const p=track.sample(d+rand()*4.9,-(11.5+rand()*12.5)),q=land.nearest(p.x,p.z);
        if(prohibited(q)||q.l> -10.9)continue;
        const y=land.terrain(p.x,p.z,q),s=.73+rand()*.67;
        push('scrub',p.x,p.z,y-.14,s*(1+.5*rand()),s,s);
      }
    }
    // Holding the outer shore sparse in front of the lighthouse retains a long sea view.
    for(let k=0;k<64;k++){
      const d=(k+rand())*track.length/64,c=land.coast(d/track.length),l=10.7+rand()*Math.max(.4,c.upper-.84-10.7);
      if(Math.abs(d-60)<11)continue;
      const p=track.sample(d,l),q=land.nearest(p.x,p.z),y=land.terrain(p.x,p.z,q);
      if(q.l<10.4 || y<SEA+1.6)continue;
      for(let j=0;j<2;j++){
        const x=p.x+(rand()-.5)*1.5,z=p.z+(rand()-.5)*1.5,sy=.37+.29*rand();
        push('scrub',x,z,gentleGround(x,z)-.13,sy*(1.38+rand()*.40),sy,sy*1.5);
      }
    }
    yield;
    for(let i=0;i<198;i++){
      const d=(i+rand())*track.length/198, p=d/track.length, c=land.coast(p);
      const out=i%5===0?-(15+rand()*12):mix(c.upper+.7,c.wet+4,Math.pow(rand(),.75));
      const v=track.sample(d,out),q=land.nearest(v.x,v.z),y=land.terrain(v.x,v.z,q);
      if(q.l<0 && (q.port<49 || q.arcade<31 || q.stand<23) || Math.abs(q.l)<9.8 || (d>47&&d<74&&out>20))continue;
      if(c.beach>.74 && out>0 && rand()<.60)continue;
      const r=.33+Math.pow(rand(),1.75)*(q.l<0?1.7:2.2);
      push(i%2===0?'stone':'slate',v.x,v.z,Math.max(SEA-.39,y-.27*r),r*(1.12+rand()),r*(.51+rand()*.70),r*(.80+rand()*.42));
    }
    // Pebble fans are grouped into small patches; each stone is a volume with a sunlit top.
    for(let i=0;i<83;i++){
      const d=(i+rand())*track.length/83,c=land.coast(d/track.length), l=mix(c.upper,c.wet,.48+.48*rand());
      if(d>51&&d<68&&l>20)continue;
      for(let j=0;j<4+Math.floor(rand()*5);j++){
        const p=track.sample(d+(rand()-.5)*3.7,l+(rand()-.5)*1.6),q=land.nearest(p.x,p.z);
        if(q.l<10)continue;
        const y=land.terrain(p.x,p.z,q),r=.057+.155*Math.pow(rand(),1.7);
        if(y>SEA-.03)push('shingle',p.x,p.z,y-.045,r*1.7,r*.81,r);
      }
    }
    yield;
    for(let i=0;i<165;i++){
      const d=(i+rand())*track.length/165,l=i%4===0?10.9+rand()*1.22:-(10.9+rand()*12.8);
      const p=track.sample(d,l),q=land.nearest(p.x,p.z), y=land.terrain(p.x,p.z,q);
      if(Math.abs(q.l)<10.05 || y<SEA+1.3 || q.l<0 && (q.port<49 || q.arcade<31 || q.stand<23))continue;
      for(let j=0;j<3;j++){
        const x=p.x+(rand()-.5)*1.85,z=p.z+(rand()-.5)*1.85,s=.76+rand()*.64;
        push('sage',x,z,gentleGround(x,z)-.045,s,s,s);
      }
    }
    // Verge grass stands where nobody mows: behind the shoulder on the open stretches.
    for(let i=0;i<3400;i++){
      if(i%400===0)yield;
      const d=(i+rand())*track.length/3400,inner=i%5<3,l=inner?-(9.0+Math.pow(rand(),1.6)*7.5):9.0+Math.pow(rand(),1.5)*2.6,p=track.sample(d,l),q=land.nearest(p.x,p.z);
      if(Math.abs(q.l)<8.9||prohibited(q)||!inner&&(d<30||d>47&&d<74))continue;
      if(noise(p.x*.21+5,p.z*.21)<.38)continue;
      const y=land.terrain(p.x,p.z,q),s=.62+rand()*.85;
      if(y>SEA+1.2)push('grass',p.x,p.z,y-.05,s*1.25,s,s*1.25);
    }
    const Plants=window.BayFoliage,seeds={palm0:7,palm1:29,pine:11,cypress:5,olive:19,scrub:13,sage:17,grass:3};
    yield* Plants.growing();
    for(const [name,seed] of Object.entries(seeds)){yield;Plants.plant(scene,name.replace(/\d$/,''),groups[name],seed);}
    yield;
    const factory={stone:()=>rockGeometry(319),slate:()=>rockGeometry(951),shingle:shingleGeometry};
    const matrix=new THREE.Object3D();
    for(const [name,make] of Object.entries(factory)){
      const items=groups[name];if(!items.length)continue;
      const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
      mat.userData.weather={sat:.55,dark:.62,grime:.9,run:.3,wet:.65};
      const mesh=new THREE.InstancedMesh(make(),mat,items.length);
      items.forEach((o,i)=>{
        matrix.position.set(o.x,o.y,o.z);matrix.rotation.y=o.yaw;matrix.scale.set(o.sx,o.sy,o.sz);
        matrix.updateMatrix();mesh.setMatrixAt(i,matrix.matrix);
        mesh.setColorAt(i,new THREE.Color(o.tint,o.tint,o.tint*.98));
      });
      mesh.computeBoundingSphere();mesh.userData.tall=.5;
      mesh.name='Riviera '+name;mesh.receiveShadow=true;scene.add(mesh);
    }
    yield;
    const veil=new THREE.BufferGeometry();
    veil.setAttribute('position',new THREE.Float32BufferAttribute(shade.flatMap(v=>v.slice(0,3)),3));
    veil.setAttribute('color',new THREE.Float32BufferAttribute(shade.flatMap(v=>[.006,.008,.009,v[3]]),4));
    const sh=new THREE.Mesh(veil,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,...window.BayStorm.KEEP}));
    sh.name='Soft tree contact';sh.renderOrder=1;scene.add(sh);
    yield;
    // A four-centimetre drop at the joint gives the paved shoulder an actual earthen edge.
    const sections=Math.ceil(track.length/1.5);
    for(const sign of [-1,1])for(let i=0;i<sections;i++){
      const s=i*track.length/sections,t=(i+1)*track.length/sections;
      const edge=(d,l,dy)=>{const p=track.sample(d,sign*l);p.y+=dy;return p;};
      const a=edge(s,8.26,-.037),b=edge(t,8.26,-.037),c=edge(t,9.75,-.189),e=edge(s,9.75,-.189);
      const q=land.nearest(c.x,c.z),col=land.color(c.x,c.y,c.z,q);
      coastDetail.quad(a,b,c,e,col,.98);
    }
    const verge=new THREE.Mesh(coastDetail.geometry(),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    verge.material.userData.weather={sat:.5,dark:.5,grime:.9,run:0,wet:.5};verge.name='Joined road shoulders';scene.add(verge);
  }
  const api={
    groundHeight:null,
    // In steps, for a page that has other things to do meanwhile; `add` takes them all at once.
    *adding(scene,track){
      const land=relief(track);api.groundHeight=land.groundHeight;
      track.shoreWidth=d=>land.coast(d/track.length).wet;
      yield* addCoast(scene,track,land);yield;yield* scatter(scene,track,land);
      return {groundHeight:land.groundHeight};
    },
    add(scene,track){
      const work=api.adding(scene,track);let step;
      while(!(step=work.next()).done);
      return step.value;
    }
  };
  return api;
})();
