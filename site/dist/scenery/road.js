/* Swept sections follow the same sampled racing line used by the physics. */
window.BayRoad=(()=>{
  'use strict';
  const T=THREE;
  const coral='#cc352b', chalk='#f2e9ce', marine='#12434a', steel='#94a8a8';
  const up=new T.Vector3(0,1,0);
  function paintCanvas(width,height,painter){
    const c=document.createElement('canvas');c.width=width;c.height=height;
    painter(c.getContext('2d'),width,height);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
    return t;
  }
  function banner(){
    return paintCanvas(2048,256,(c,w,h)=>{
      c.fillStyle='#0b3a44';c.fillRect(0,0,w,h);
      c.fillStyle='#0b5960';c.beginPath();c.moveTo(0,0);c.lineTo(565,0);c.lineTo(400,h);c.lineTo(0,h);c.fill();
      for(let i=0;i<3;i++){
        const x=113+i*46;c.fillStyle=i===2?'#ffcc65':'#ff7248';
        c.beginPath();c.moveTo(x,178);c.lineTo(x+63,68);c.lineTo(x+97,68);c.lineTo(x+34,178);c.fill();
      }
      c.textBaseline='middle';c.textAlign='center';c.fillStyle='#fff3d8';
      c.font='italic 900 161px "Avenir Next Condensed","Arial Narrow",sans-serif';
      c.fillText('TIDELINE',930,118,900);
      c.textAlign='left';c.fillStyle='#f0b17e';c.font='700 52px "Arial Narrow",sans-serif';c.fillText('COASTAL',1530,88);
      c.fillStyle='#fff1d5';c.fillText('GRAND PRIX',1530,151);
      c.fillStyle='#fa7857';c.fillRect(0,h-9,w,9);
    });
  }
  function add(scene,track,renderer){
    const root=new T.Group();root.name='灯塔海岸 · 赛道设施';scene.add(root);
    const sample=track.sample, len=track.length, width=track.halfWidth;
    function world(d,x,y){
      const p=sample(d,x);return new T.Vector3(p.x,p.y+y,p.z);
    }
    function local(frame,x,y,z){
      const c=Math.cos(frame.heading),s=Math.sin(frame.heading);
      return new T.Vector3(frame.x+c*x-s*z,frame.y+y,frame.z-s*x-c*z);
    }
    const groups=new Map(), palette=new Map();
    function batch(material){
      const data={p:[],uv:[],co:[],ix:[],material};groups.set(material,data);return data;
    }
    function panel(b,a,c,d,e,color,uv=[0,0,1,0,1,1,0,1]){
      let tint=palette.get(color);
      if(!tint){tint=new T.Color(color);palette.set(color,tint);}
      const start=b.p.length/3;
      for(const pt of [a,c,d,e]){b.p.push(pt.x,pt.y,pt.z);b.co.push(tint.r,tint.g,tint.b);}
      b.uv.push(...uv);b.ix.push(start,start+1,start+2,start,start+2,start+3);
    }
    function meshMaterial(settings){
      return new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.84,...settings});
    }
    const loader=new T.TextureLoader(), anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());
    const map=loader.load(BayRoadTextures.color), normal=loader.load(BayRoadTextures.normal);
    map.colorSpace=T.SRGBColorSpace;
    for(const t of [map,normal]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=anisotropy;}
    const pavement=batch(meshMaterial({map,normalMap:normal,normalScale:new T.Vector2(.23,.23),roughness:.58}));
    // The display stays opaque. MRT-free surface tag for the reflection pass.
    pavement.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.a=.54;');
    };
    const paint=batch(meshMaterial({roughness:.86}));
    const hardware=batch(meshMaterial({metalness:.46,roughness:.47}));
    const signs=batch(meshMaterial({map:banner(),roughness:.78}));
    const finePaint=batch(meshMaterial({map,roughness:.96}));
    function ribbon(b,d0,d1,x0,x1,y,col,uScale=1,vScale=1){
      panel(b,world(d0,x0,y),world(d0,x1,y),world(d1,x1,y),world(d1,x0,y),col,
        [x0/uScale,d0/vScale,x1/uScale,d0/vScale,x1/uScale,d1/vScale,x0/uScale,d1/vScale]);
    }
    function beam(a,b,r,color,n=6){
      const direction=b.clone().sub(a).normalize();
      const tangent=new T.Vector3().crossVectors(Math.abs(direction.y)>.95?new T.Vector3(0,0,1):up,direction).normalize();
      const bitangent=new T.Vector3().crossVectors(direction,tangent);
      const ends=[[],[]];
      for(let i=0;i<n;i++){
        const angle=Math.PI*2*i/n;
        const offset=tangent.clone().multiplyScalar(Math.cos(angle)*r).addScaledVector(bitangent,Math.sin(angle)*r);
        ends[0].push(a.clone().add(offset));ends[1].push(b.clone().add(offset));
      }
      for(let i=0;i<n;i++){const j=(i+1)%n;panel(hardware,ends[0][i],ends[0][j],ends[1][j],ends[1][i],color);}
    }
    function block(f,x,y,z,w,h,l,col){
      const points=[];
      for(const dy of [0,h])for(const dz of [-l/2,l/2])for(const dx of [-w/2,w/2])
        points.push(local(f,x+dx,y+dy,z+dz));
      for(const [a,b,c,d] of [[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5],[4,5,7,6]])
        panel(paint,points[a],points[b],points[c],points[d],col);
    }
    const n=720, step=len/n;
    for(let i=0;i<n;i++){
      const a=i*step,b=(i+1)*step;
      ribbon(pavement,a,b,-width,width,0,'#7f838d',3.8,3.8);
      for(const side of [-1,1]){
        const from=side*width, curbed=Math.floor(i/3)%2===0?coral:chalk;
        ribbon(paint,a,b,side*(width-.24),side*(width-.11),.025,'#dedbc9');
        ribbon(paint,a,b,from,side*(width+.52),.078,curbed);
        panel(paint,world(a,from,.078),world(b,from,.078),world(b,from,.009),world(a,from,.009),curbed);
        ribbon(finePaint,a,b,side*(width+.52),side*8.42,.012,'#c3bb9c',2.1,2.1);
      }
    }
    // Sparse rubber deposits follow the loaded part of the line through turns.
    const rubberMap=paintCanvas(256,512,(c,w,h)=>{
      const gradient=c.createLinearGradient(0,0,w,0);
      gradient.addColorStop(0,'rgba(32,31,30,0)');gradient.addColorStop(.18,'rgba(37,36,35,.33)');
      gradient.addColorStop(.42,'rgba(29,28,27,.58)');gradient.addColorStop(.74,'rgba(36,35,34,.30)');
      gradient.addColorStop(1,'rgba(32,31,30,0)');c.fillStyle=gradient;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='destination-out';
      for(let i=0;i<w;i+=3){c.fillStyle='rgba(0,0,0,'+(.07+.1*(1+Math.sin(i*3.6)))+')';c.fillRect(i,0,1,h);}
    });
    rubberMap.wrapT=T.RepeatWrapping;rubberMap.anisotropy=anisotropy;
    const rubber=batch(meshMaterial({map:rubberMap,transparent:true,opacity:.40,depthWrite:false}));
    for(let i=0;i<n;i++){
      const a=i*step,b=(i+1)*step;
      const line=d=>2.45*Math.sin(4*Math.PI*d/len+.6)+.84*Math.sin(12*Math.PI*d/len+.4);
      for(const tire of [-.87,.87]){
        const la=line(a)+tire,lb=line(b)+tire,w=.46;
        panel(rubber,world(a,la-w,.009),world(a,la+w,.009),world(b,lb+w,.009),world(b,lb-w,.009),'#ffffff',
          [0,a/4,1,a/4,1,b/4,0,b/4]);
      }
    }
    // Individual grid boxes follow the stagger and the crown of the asphalt.
    for(let k=0;k<10;k++){
      const d=22-k*3.7,x=k%2?-2.8:2.8;
      ribbon(paint,d,d+.11,x-1.16,x+1.16,.027,chalk);
      for(const side of [-1,1])ribbon(paint,d-1.08,d,x+side*1.10-.05,x+side*1.10+.05,.027,chalk);
    }
    const tile=2*width/26;
    for(let r=0;r<2;r++)for(let j=0;j<26;j++){
      const x=-width+j*tile;
      ribbon(paint,(r-1)*tile,r*tile,x,x+tile,.031,(j+r)%2?'#ece8d9':'#272c30');
    }
    function guardRail(start,end,side){
      const count=Math.ceil((end-start)/2.8),x=side*8.60;
      for(let i=0;i<=count;i++){
        const d=start+(end-start)*i/count,f=sample(d);
        if(i%2===0){block(f,x+side*.16,-.1,0,.12,1.03,.16,'#767e7c');}
        if(i===count)break;
        const e=start+(end-start)*(i+1)/count;
        // Corrugated W-beam profile with rolled top and bottom lips.
        const shape=[[.44,0],[.49,.075],[.57,.02],[.64,-.058],[.72,.032],[.8,.09],[.84,-.015]];
        for(let j=1;j<shape.length;j++){
          const [h,shift]=shape[j-1],[k,shift2]=shape[j],xa=x+side*shift,xb=x+side*shift2;
          panel(hardware,world(d,xa,h),world(e,xa,h),world(e,xb,k),world(d,xb,k),j%3===1?'#849799':'#bec8c7');
        }
        if(i%4===0)block(f,x-side*.06,.73,0,.05,.095,.19,i%8===0?'#fff1c1':'#ef714c');
      }
    }
    for(const [a,b,s] of [[.043,.127,1],[.215,.42,1],[.474,.558,1],[.81,.906,1],[.28,.366,-1],[.74,.818,-1]])
      guardRail(a*len,b*len,s);
    // A painted aluminium gantry is visible from the grid and frames the harbour beyond.
    const gate=sample(24.5),q=(x,y,z)=>local(gate,x,y,z),top=7.7;
    for(const side of [-1,1]){
      const cx=side*8.73;
      block(gate,cx,-.10,0,1.35,.49,1.44,'#b4aa97');
      for(const dx of [-.31,.31])for(const dz of [-.36,.36])beam(q(cx+dx,.36,dz),q(cx+dx,top+.36,dz),.062,'#c1c6bc');
      for(let i=0;i<7;i++){
        const y=.44+i,dy=.99,sign=i%2?1:-1;
        for(const dz of [-.36,.36])beam(q(cx-.31*sign,y,dz),q(cx+.31*sign,y+dy,dz),.035,'#94a09b',5);
        beam(q(cx+.31,y,-.36*sign),q(cx+.31,y+dy,.36*sign),.034,steel,5);
      }
      block(gate,cx,.42,0,.83,2.4,.83,marine);block(gate,cx,2.53,0,.855,.18,.855,coral);
    }
    for(const y of [top,top+.74])for(const z of [-.38,.38])beam(q(-9,y,z),q(9,y,z),.062,'#bac2b9');
    for(let i=0;i<20;i++)beam(q(-9+i*.9,top,-.38),q(-8.1+i*.9,top+.74,-.38),.034,steel,5);
    block(gate,0,top-.37,0,18.1,1.20,.50,marine);
    const signY=top-.33;
    panel(signs,q(-8.92,signY,-.265),q(8.92,signY,-.265),q(8.92,signY+1.09,-.265),q(-8.92,signY+1.09,-.265),'#ffffff');
    for(const x of [-5.9,5.9]){
      block(gate,x,top-.79,0,1.05,.45,.41,'#252c30');
      for(let j=0;j<3;j++)block(gate,x-.32+.32*j,top-.65,-.225,.15,.15,.06,'#ec9c39');
    }
    // Terrace seating follows the headland on three short level foundations.
    // Individual seats and tensile panels share the same batches as the race furniture.
    // Seated spectators are instanced; clothing, skin and hair use instance colours.
    const people=[];
    const jackets=['#e9debc','#31899b','#b94e31','#de9d39','#5b667a','#d7bba8','#284858','#b98595'];
    const skins=['#b07853','#d4a37a','#9d6347','#deb292','#855740'];
    const hairstyles=['#4f3b34','#302d2b','#997858','#6b5643','#ab916a'];
    function spectator(f,x,y,z,seed){
      let state=seed;
      const roll=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
      const scale=.84+roll()*.25,shirt=jackets[Math.floor(roll()*jackets.length)],skin=skins[Math.floor(roll()*skins.length)];
      const hair=hairstyles[Math.floor(roll()*hairstyles.length)],pants=roll()<.5?'#3e5364':'#665d50';
      const anchor=(xx,yy,zz)=>local(f,x+xx*scale,y+yy*scale,z+zz*scale);
      const oval=(xx,yy,zz,rx,ry,rz,c)=>{
        const m=new T.Matrix4().compose(anchor(xx,yy,zz),new T.Quaternion().setFromAxisAngle(up,f.heading),new T.Vector3(rx*scale,ry*scale,rz*scale));
        people.push([m,c]);
      };
      const limb=(a,b,r,c)=>{
        const start=anchor(...a),end=anchor(...b),axis=end.clone().sub(start);
        const rotation=new T.Quaternion().setFromUnitVectors(up,axis.clone().normalize());
        const center=start.clone().lerp(end,.5);
        people.push([new T.Matrix4().compose(center,rotation,new T.Vector3(r*scale,axis.length()*.60,r*scale)),c]);
      };
      oval(0,.31,0,.146,.30,.211,shirt);
      oval(.012,.697,0,.111,.143,.106,skin);
      oval(-.011,.777,0,.111,.085,.111,hair);
      if(roll()<.29){oval(0,.796,0,.119,.057,.120,shirt);oval(.079,.774,0,.111,.016,.099,shirt);}
      for(const sign of [-1,1]){
        limb([-.034,.08,sign*.093],[.25,.044,sign*.10],.080,pants);
        limb([.25,.044,sign*.10],[.287,-.280,sign*.11],.060,pants);
        oval(.335,-.285,sign*.11,.104,.051,.06,'#494644');
        const wave=roll()<.21;
        const wrist=wave?[-.015,.79,sign*.32]:[.265,.16,sign*.12];
        const elbow=wave?[.04,.55,sign*.29]:[.13,.28,sign*.225];
        limb([0,.52,sign*.163],elbow,.071,shirt);limb(elbow,wrist,.045,skin);
      }
    }
    function flags(d,side,scheme){
      const f=sample(d),cx=side*9.63,skin=[marine,coral,'#e9ab53'][scheme];
      block(f,cx,-.08,0,.57,.3,.65,'#a99c88');beam(local(f,cx,.1,0),local(f,cx,4.8,0),.048,steel);
      for(let i=0;i<10;i++){
        const pt=(t,outer)=>local(f,cx+side*(.10+(outer?.87:.05)*Math.sin(Math.PI*(.15+.8*t))),
          1.04+3.72*t,-.23*Math.sin(4*t+.5*scheme)*(outer?1:.10));
        const lo=i/10,hi=(i+1)/10;
        panel(paint,pt(lo,false),pt(lo,true),pt(hi,true),pt(hi,false),i===2||i===7?'#f6e7c9':skin);
      }
    }
    [[8,-1,1],[17,-1,0],[31,-1,2],[90,-1,0],[.382*len,-1,1],[.416*len,-1,0],[.462*len,-1,2],[.494*len,-1,1],[.649*len,1,0],[.697*len,1,1]]
      .forEach(([d,s,c])=>flags(d,s,c));
    function grandstand(d,section){
      const f=sample(d), y0=.35, front=-10.35, back=-18.2;
      block(f,(front+back)/2,-.55,0,front-back,1.04,17.9,'#a99d88');
      const fabric=batch(meshMaterial({roughness:.98}));
      const seatColors=['#34777a','#ec7b51','#e8cf8a'];
      for(let row=0;row<4;row++){
        const x=front-1.42*row-1.0, y=y0+.49*row;
        block(f,x,y-.12,0,1.40,.44,17.55,'#b7ad99');
        for(let i=0;i<23;i++){
          if(i===11)continue;
          const z=(i-11)*.735,col=seatColors[(section+Math.floor(row/2))%3];
          block(f,x,y+.33,z,.46,.09,.51,col);
          block(f,x-.21,y+.39,z,.085,.31,.51,col);
          const n=section*237+i*29+row*17;
          if(n%8!==1&&n%7!==2)spectator(f,x-.02,y+.45,z,n*113+53);
        }
      }
      for(const z of [-8.85,0,8.85]){
        beam(local(f,back,.1,z),local(f,back,6.35,z),.094,'#b7bcb5',8);
        beam(local(f,back,4.1,z),local(f,front+.12,5.45,z),.081,'#b7bcb5',8);
        beam(local(f,back,6.23,z),local(f,front+.12,5.45,z),.062,'#b7bcb5',8);
      }
      for(let i=0;i<2;i++){
        const z0=-8.85+i*8.85,z1=z0+8.85;
        // Curved rectangular sail, tensioned at all four corners.
        const sheet=(u,v)=>{
          const x=back+u*(front-back+.24),z=z0+v*(z1-z0);
          const y=6.27-.86*u-.57*Math.sin(Math.PI*v)*Math.sin(Math.PI*u)+.25*(2*u-1)*(2*v-1);
          return local(f,x,y,z);
        };
        for(let u=0;u<4;u++)for(let v=0;v<8;v++)
          panel(fabric,sheet(u/4,v/8),sheet((u+1)/4,v/8),sheet((u+1)/4,(v+1)/8),sheet(u/4,(v+1)/8),i===1&&section===1?'#e6a582':'#f4e6cc');
      }
      const q=(x,y,z)=>local(f,x,y,z);
      for(const z of [-8.8,8.8]){
        beam(q(front-.4,1,z),q(back+.1,3.15,z),.05,steel);
        for(let j=0;j<4;j++)beam(q(front-1.7*j-.4,.7+.43*j,z),q(front-1.7*j-.4,1.0+.46*j,z),.039,steel);
      }
    }
    [.397,.436,.476].forEach((t,i)=>grandstand(t*len,i));
    const crowd=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshLambertMaterial({color:'#ffffff'}),people.length);
    for(let i=0;i<people.length;i++){crowd.setMatrixAt(i,people[i][0]);crowd.setColorAt(i,new T.Color(people[i][1]));}
    crowd.receiveShadow=true;crowd.castShadow=true;crowd.name='海角看台观众';root.add(crowd);
    function chevronSign(d,side,direction){
      const f=sample(d),x=side*9.6,w=1.92,h=.84,y=1.08,at=(xx,yy)=>local(f,x+xx,y+yy,0);
      for(const dx of [-.68,.68])beam(local(f,x+dx,-.12,0),local(f,x+dx,y+h,0),.042,'#81908c');
      panel(paint,at(-w/2,0),at(w/2,0),at(w/2,h),at(-w/2,h),'#233c40');
      for(const center of [-.40,.40]){
        const tip=center+.29*direction,tail=center-.22*direction, edge=.137*direction;
        const pt=(xx,yy)=>local(f,x+xx,y+yy,-.018);
        panel(paint,pt(tail,.70),pt(tail+edge,.70),pt(tip+edge,.42),pt(tip,.42),'#ffc66b');
        panel(paint,pt(tip,.42),pt(tip+edge,.42),pt(tail+edge,.13),pt(tail,.13),'#ffc66b');
      }
    }
    for(const t of [.193,.307,.527,.683,.923]){
      const a=sample(t*len-8).heading,b=sample(t*len+12).heading;
      const side=Math.sign(Math.atan2(Math.sin(b-a),Math.cos(b-a)))||1;
      for(const delta of [-3.1,3.1])chevronSign(t*len+delta,side,-side);
    }
    for(const b of groups.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(b.co,3));g.setIndex(b.ix);g.computeVertexNormals();g.computeBoundingSphere();
      const m=new T.Mesh(g,b.material);m.receiveShadow=true;m.castShadow=b!==pavement && b!==rubber && b!==finePaint;root.add(m);
    }
    return root;
  }
  return {add};
})();
