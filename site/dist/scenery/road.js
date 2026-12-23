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
  function* adding(scene,track,renderer){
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
    const storm=window.BayStorm,wet=(kind,offset)=>storm?storm.wetMaterial({map,normal},kind,offset):meshMaterial({map,roughness:.6});
    const pavement=batch(wet(0)),kerb=batch(wet(1,true)),verge=batch(wet(2));
    const paint=batch(meshMaterial({roughness:.7}));
    const hardware=batch(meshMaterial({metalness:.46,roughness:.47}));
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
    // The red channel of the tarmac stores the offset from the racing line, so rubber and tyre tracks follow it.
    const line=d=>2.45*Math.sin(4*Math.PI*d/len+.6)+.84*Math.sin(12*Math.PI*d/len+.4);
    const n=720, step=len/n, lanes=8;
    for(let i=0;i<n;i++)for(let k=0;k<lanes;k++){
      const a=i*step,b=(i+1)*step,x0=-width+k*2*width/lanes,x1=x0+2*width/lanes,start=pavement.p.length/3;
      for(const [d,x] of [[a,x0],[a,x1],[b,x1],[b,x0]]){
        const p=world(d,x,0);pavement.p.push(p.x,p.y,p.z);pavement.co.push(x-line(d%len),0,0);pavement.uv.push(x/3.8,d/3.8);
      }
      pavement.ix.push(start,start+1,start+2,start,start+2,start+3);
    }
    yield;
    // Kerbs live where cars use them: through the bends and a little before and after.
    const bend=d=>{const a=sample(d-3).heading,b=sample(d+3).heading;return Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))/6;};
    const load=Array.from({length:n},(_,i)=>bend(i*step));
    const kerbed=Array.from({length:n},(_,i)=>{for(let k=-11;k<=11;k++)if(load[(i+k+n)%n]>.0125)return true;return false;});
    // [offset from the edge, height]: a ramp up, a ribbed crown and a drop behind it.
    const profile=[[0,.006],[.14,.045],[.58,.082],[.84,.070],[.90,.012]];
    for(let i=0;i<n;i++){
      if(i%96===95)yield;
      const a=i*step,b=(i+1)*step;
      for(const side of [-1,1]){
        ribbon(kerb,a,b,side*(width-.27),side*(width-.12),.012,'#e6e4da');
        const outer=kerbed[i]?.90:0;
        if(kerbed[i]){
          const colour=Math.floor(i/2)%2?'#d3281f':'#eceadf';
          for(let j=1;j<profile.length;j++){
            const [x0,y0]=profile[j-1],[x1,y1]=profile[j],p=(d,x,y)=>world(d,side*(width+x),y);
            panel(kerb,p(a,x0,y0),p(a,x1,y1),p(b,x1,y1),p(b,x0,y0),colour,[x0,a,x1,a,x1,b,x0,b]);
          }
          ribbon(kerb,a,b,side*(width+.9),side*(width+1.18),.012,'#14555c');
        }
        ribbon(verge,a,b,side*(width+(kerbed[i]?1.18:0)),side*8.46,.004,kerbed[i]?'#6f6a5c':'#5f6250',2.1,2.1);
      }
    }
    yield;
    // Individual grid boxes follow the stagger and the crown of the asphalt.
    for(let k=0;k<10;k++){
      const d=22-k*3.7,x=k%2?-2.8:2.8;
      ribbon(kerb,d,d+.11,x-1.16,x+1.16,.012,chalk);
      for(const side of [-1,1])ribbon(kerb,d-1.08,d,x+side*1.10-.05,x+side*1.10+.05,.012,chalk);
    }
    const tile=2*width/26;
    for(let r=0;r<2;r++)for(let j=0;j<26;j++){
      const x=-width+j*tile;
      ribbon(kerb,(r-1)*tile,r*tile,x,x+tile,.013,(j+r)%2?'#ece8d9':'#1a1e22');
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
    [[31,-1,2],[90,-1,0],[.494*len,-1,1],[.649*len,1,0],[.697*len,1,1]]
      .forEach(([d,s,c])=>flags(d,s,c));
    function chevronSign(d,side,direction){
      const f=sample(d),x=side*9.6,w=1.92,h=.84,y=1.08,at=(xx,yy)=>local(f,x+xx,y+yy,0);
      for(const dx of [-.68,.68])beam(local(f,x+dx,-.12,.07),local(f,x+dx,y+h-.06,.07),.042,'#81908c');
      panel(paint,at(-w/2,0),at(w/2,0),at(w/2,h),at(-w/2,h),'#233c40');
      for(const center of [-.40,.40]){
        const tip=center+.29*direction,tail=center-.22*direction, edge=.137*direction;
        const pt=(xx,yy)=>local(f,x+xx,y+yy,-.018);
        panel(paint,pt(tail,.70),pt(tail+edge,.70),pt(tip+edge,.42),pt(tip,.42),'#ffc66b');
        panel(paint,pt(tip,.42),pt(tip+edge,.42),pt(tail+edge,.13),pt(tail,.13),'#ffc66b');
      }
    }
    for(const t of [.307,.527,.683,.923]){
      const a=sample(t*len-8).heading,b=sample(t*len+12).heading;
      const side=Math.sign(Math.atan2(Math.sin(b-a),Math.cos(b-a)))||1;
      for(const delta of [-3.1,3.1])chevronSign(t*len+delta,side,-side);
    }
    for(const b of groups.values()){
      yield;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(b.co,3));g.setIndex(b.ix);g.computeVertexNormals();g.computeBoundingSphere();
      const m=new T.Mesh(g,b.material);m.receiveShadow=true;m.castShadow=b!==pavement&&b!==kerb&&b!==verge;if(b===pavement)m.name='湿沥青';root.add(m);
    }
    return root;
  }
  const add=(...all)=>{const work=adding(...all);let step;while(!(step=work.next()).done);return step.value;};
  return {add,adding};
})();
