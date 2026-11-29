/* Original 2021 SERES SF5 reconstruction. Units in metres; front is -Z.
   Profile and lighting layout referenced to Huawei’s April 2021 product presentation. */
(() => {
  'use strict';
  const design={
    body:[[-2.34,.845,.865,.905],[-2.17,.890,.935,.939],[-1.90,.932,.985,1.00],[-1.43,.962,1.032,1.078],[-1.05,.95,1.075,1.046],[-.53,.943,1.059,1.021],[.05,.934,1.038,1.032],[.70,.946,1.044,1.066],[1.41,.964,1.119,1.128],[1.92,.952,1.147,1.134],[2.19,.905,1.132,1.132],[2.34,.854,1.102,1.108]],
    cab:[[-1.145,.669,1.043,1.054],[-.98,.829,1.038,1.17],[-.72,.872,1.040,1.355],[-.445,.879,1.048,1.535],[-.198,.883,1.053,1.602],[.24,.888,1.062,1.626],[.63,.883,1.078,1.618],[.98,.871,1.100,1.575],[1.27,.848,1.127,1.518],[1.53,.822,1.151,1.464],[1.76,.800,1.152,1.394],[2.03,.783,1.138,1.249],[2.18,.751,1.112,1.140]],
    axles:[-1.435,1.44],radius:.376,sill:.275,depth:.28,mirror:-.69,
    screen:[-1.095,-.267],rearGlass:[1.355,2.119]
  };
  const TAU=Math.PI*2, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const pathMix=(a,b,t)=>a.map((n,i)=>lerp(n,b[i],t));
  const arc=(u)=>Math.sin(Math.PI*clamp(u,0,1));
  const smooth=(t)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const dark='#101922', grille='#0b1018', liner='#1d252c', chrome='#cbd4db';
  const glass='#233646', alloy='#a3afba', rubber='#1d2024', rearLamp='#ff3942', whiteLamp='#ebf8ff';
  let studioTexture;

  // A small analytic studio panorama supplies softbox highlights on the clear coat
  // even in standalone offline builds which do not ship a photographic HDRI.
  function studio(T) {
    if (studioTexture) return studioTexture;
    const w=128,h=64, pixels=new Uint16Array(w*h*4);
    const strip=(d,width)=>Math.exp(-Math.pow(d/width,6));
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const ax=(x+.5)/w*Math.PI*2-Math.PI, ay=(y+.5)/h*Math.PI-Math.PI*.5;
      let base=.11+.14*smooth((ay+.55)/1.2);
      if(ay<-.22)base=.065+.035*Math.cos(ax*2);
      const ledge=strip(ay-.12,.045)*(.15+.55*Math.pow(Math.sin(ax),2));
      const key=strip(ay-.58,.19)*strip(ax+.72,.65)*3.6;
      const rim=strip(ay-.27,.19)*(strip(ax-1.89,.20)+strip(ax+2.75,.21))*2.7;
      const skylight=strip(ay-1.05,.115)*(1+.65*Math.cos(ax))*.92;
      const brightness=base+ledge+key+rim+skylight, i=(y*w+x)*4;
      pixels[i]=T.DataUtils.toHalfFloat(brightness*.92+key*.09);
      pixels[i+1]=T.DataUtils.toHalfFloat(brightness);
      pixels[i+2]=T.DataUtils.toHalfFloat(brightness*1.08);
      pixels[i+3]=T.DataUtils.toHalfFloat(1);
    }
    studioTexture=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
    studioTexture.mapping=T.EquirectangularReflectionMapping;
    studioTexture.minFilter=T.LinearFilter;studioTexture.magFilter=T.LinearFilter;
    studioTexture.needsUpdate=true;
    return studioTexture;
  }

  // Shape-preserving cubic interpolation avoids both angular chassis breaks and wheelbase drift.
  function sample(stations,z){
    if(z<=stations[0][0])return stations[0].slice(1);
    if(z>=stations.at(-1)[0])return stations.at(-1).slice(1);
    let j=0;while(stations[j+1][0]<z)j++;
    const a=stations[j],b=stations[j+1],p=stations[Math.max(j-1,0)],n=stations[Math.min(j+2,stations.length-1)];
    const dz=b[0]-a[0],t=(z-a[0])/dz;
    const slope=(l,r)=>l*r<=0?0:2*l*r/(l+r);
    return a.slice(1).map((value,k)=>{
      const i=k+1,mid=(b[i]-a[i])/dz;
      const ja=j===0?mid:slope((a[i]-p[i])/(a[0]-p[0]),mid);
      const jb=j+2===stations.length?mid:slope(mid,(n[i]-b[i])/(n[0]-b[0]));
      return lerp(value,b[i],smooth(t))+dz*t*(1-t)*(ja*(1-t)-jb*t);
    });
  }


  function create(paint,kit='stock'){
    const T=window.THREE;
    const batches=new Map(),colors=new Map();
    const root=new T.Group();root.name='SERES SF5';
    const first=design.body[0][0],last=design.body.at(-1)[0];
    const cabStart=design.cab[0][0],cabEnd=design.cab.at(-1)[0];
    const color=(v)=>{if(!colors.has(v))colors.set(v,new T.Color(v));return colors.get(v);};
    function emit(kind,hue,pts,normals) {
      if(!batches.has(kind))batches.set(kind,{p:[],n:[],c:[]});
      const b=batches.get(kind),rgb=color(hue);
      for(let i=0;i<pts.length;i++){b.p.push(...pts[i]);b.n.push(...normals[i]);b.c.push(rgb.r,rgb.g,rgb.b);}
    }
    function normal(a,b,c){
      const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
      const n=[y*w-z*v,z*u-x*w,x*v-y*u],div=Math.hypot(...n)||1;return n.map(t=>t/div);
    }
    // Accumulate adjacency normals before separating paint / glass / trim batches.
    function grid(nx,ny,point,style,reverse=false){
      const pts=[],ns=[],indices=[];
      for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){pts.push(point(x/nx,y/ny));ns.push([0,0,0]);}
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const a=j*(nx+1)+i,b=a+1,c=a+nx+2,d=a+nx+1;
        const tris=reverse?[[a,c,b],[a,d,c]]:[[a,b,c],[a,c,d]];
        const pair=typeof style==='function'?style((i+.5)/nx,(j+.5)/ny):style;
        for(const tri of tris){
          const n=normal(...tri.map(k=>pts[k]));
          for(const k of tri)for(let axis=0;axis<3;axis++)ns[k][axis]+=n[axis];
          indices.push([tri,pair]);
        }
      }
      for(const n of ns){const d=Math.hypot(...n)||1;for(let i=0;i<3;i++)n[i]/=d;}
      for(const [tri,[kind,hue]] of indices)emit(kind,hue,tri.map(k=>pts[k]),tri.map(k=>ns[k]));
    }
    function poly(pts,kind,hue){
      const n=normal(pts[0],pts[1],pts[2]);
      for(let i=1;i<pts.length-1;i++)emit(kind,hue,[pts[0],pts[i],pts[i+1]],[n,n,n]);
    }
    function block(center,size,kind,hue){
      const pts=[];
      for(const zs of [-1,1])for(const [xs,ys] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        pts.push([center[0]+xs*size[0]/2,center[1]+ys*size[1]/2,center[2]+zs*size[2]/2]);
      }
      for(const ids of [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])poly(ids.map(i=>pts[i]),kind,hue);
    }
    function tube(coords,r,kind,hue,closed=false){
      const curve=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p)),closed,'centripetal');
      const mesh=new T.TubeGeometry(curve,Math.max(8,coords.length*2),r,6,closed);
      const p=mesh.attributes.position,n=mesh.attributes.normal,idx=mesh.index.array;
      const pos=i=>[p.getX(i),p.getY(i),p.getZ(i)],norm=i=>[n.getX(i),n.getY(i),n.getZ(i)];
      for(let k=0;k<idx.length;k+=3){const tri=[idx[k],idx[k+1],idx[k+2]];emit(kind,hue,tri.map(pos),tri.map(norm));}
      mesh.dispose();
    }
    function oval(center,radii,kind,hue){
      grid(22,8,(u,v)=>{
        const a=TAU*u,b=(v-.5)*Math.PI;
        return [center[0]+radii[0]*Math.cos(b)*Math.cos(a),center[1]+radii[1]*Math.sin(b),center[2]+radii[2]*Math.cos(b)*Math.sin(a)];
      },[kind,hue],true);
    }

    function arch(z){
      const dz=Math.min(...design.axles.map(x=>Math.abs(x-z))),r=design.radius+.045;
      if(dz>=r+.035)return design.sill;
      const top=design.radius+Math.sqrt(Math.max(0,r*r-dz*dz));
      return lerp(design.sill,top,1-smooth((dz-r+.018)/.053));
    }
    function bend(z,x){
      const ahead=1-smooth((z-first)/.70),aft=smooth((z-last+.65)/.65);
      return z+(design.depth*ahead-.16*aft)*(x*x);
    }
    function hood(z,q) {
      const [w,crown,shoulder]=sample(design.body,z);
      const a=q*Math.PI/2, f=Math.sin(a), c=Math.max(0,Math.cos(a));
      const archY=arch(z),outer=Math.max(shoulder-.055,archY+.039);
      const shape=crown+(outer-crown)*Math.pow(Math.abs(f),2.55);
      const round=.09*(Math.pow(c,.66)-1+Math.pow(Math.abs(f),3.2));
      const ridge=.046*Math.exp(-((Math.abs(f)-.82)**2)/.020)*(1-Math.exp(-Math.pow(Math.min(...design.axles.map(x=>Math.abs(x-z)))-1.6,2)));
      return [w*f,shape+round+ridge,bend(z,f)];
    }
    function side(z,q,s) {
      const top=hood(z,s),bottom=arch(z),w=Math.abs(top[0]);
      const waist=Math.exp(-((z-.19)**2)/.83)*.028*Math.sin(Math.PI*q)**3;
      const shoulder=.013*Math.exp(-((q-.20)**2)/.012);
      const x=w+shoulder-.037*q*q-.043*Math.pow(q,5)-waist;
      return [s*x,lerp(top[1],bottom,q),bend(z,s)*(1-q*.012)+z*q*.012];
    }

    for(const s of [-1,1]){
      grid(16,88,(u,v)=>hood(lerp(first,last,v),s*u),['paint',paint],s===1);
      grid(10,88,(u,v)=>side(lerp(first,last,v),u,s),(u,v)=>{
        const q=lerp(first,last,v);
        const low=u>.88 && arch(q)<design.radius+.06;
        return low ? ['satin',liner] : ['paint',paint];
      },s===1);
      grid(2,88,(u,v)=>{const a=side(lerp(first,last,v),1,s);return [a[0]*(1-u*.24),a[1]-.015*u,a[2]];},['satin',liner],s===1);
    }
    // Fascias curve away from the centre of the bumper, following the hood and lower valance.
    function face(end,x,v,offset=0){
      const z=end?last:first;
      const q=Math.asin(clamp(x,-1,1))*2/Math.PI;
      const cap=hood(z,q),edge=side(z,1-v,1);
      const curve=(end?1:-1)*(.034*Math.sin(v*Math.PI)-.086*(1-v)**2)*(1-x**4);
      const depth=cap[2]+x*x*(edge[2]-bend(z,1))+curve;
      return [x*edge[0],lerp(design.sill,cap[1],v),depth+(end?1:-1)*(.027*arc(v)*(1-x**4)+offset)];
    }
    for(const end of [false,true]){
      grid(36,9,(u,v)=>face(end,u*2-1,v),(u,v)=>v<.13?['satin',dark]:['paint',paint],!end);
    }
    function fascia(end,coords,kind,hue,offset=.006){
      const mid=coords.reduce((a,b)=>[a[0]+b[0]/coords.length,a[1]+b[1]/coords.length],[0,0]);
      for(let k=0;k<coords.length;k++) {
        const a=coords[k],b=coords[(k+1)%coords.length];
        // Tessellate the coloured insert onto the bumper; a single planar polygon
        // would cut through the convex nose on wide grilles and tail lamps.
        const divisions=5;
        for(let row=0;row<divisions;row++)for(let col=0;col<=row;col++){
          const at=(r,c)=>{
            const coord=r?pathMix(mid,pathMix(a,b,c/r),r/divisions):mid;
            return face(end,coord[0],coord[1],offset);
          };
          poly([at(row,col),at(row+1,col),at(row+1,col+1)],kind,hue);
          if(col<row)poly([at(row,col),at(row+1,col+1),at(row,col+1)],kind,hue);
        }
      }
    }
    const signed=(pts,s)=>pts.map(([x,y])=>[s*x,y]);
    const lineOnFace=(end,points,kind,hue,r,offset=.012,closed=false)=>tube(points.map(([x,v])=>face(end,x,v,offset)),r,kind,hue,closed);
    function port(end,coords,s=1){
      const pts=signed(coords,s);fascia(end,pts,'satin',grille,.009);
      lineOnFace(end,pts,'metal','#536071',.008,.015,true);
    }

    // The greenhouse has a broad crown and inset side windows which rise at the C-pillar.
    function canopy(z,t,offset=0){
      const [w,belt,top]=sample(design.cab,z),x=Math.abs(t);
      const section=sample([[0,0,1],[.38,.57,.985],[.56,.77,.933],[.68,.855,.808],
        [.78,.916,.604],[.88,.966,.365],[1,1,0]],x);
      return [Math.sign(t)*(w+offset)*section[0],belt+(top-belt)*section[1]+offset,z];
    }
    grid(34,54,(u,v)=>canopy(lerp(cabStart,cabEnd,v),2*u-1),['paint',paint],true);
    const blackSeal=()=> '#151c20';
    const windowColor='#2d4659';
    for(const [end,limits] of [[false,design.screen],[true,design.rearGlass]]){
      const glassPos=(u,v,offset)=>{
        const s=u*2-1;
        const z=lerp(limits[0]+(end?.035:.065)*s*s,limits[1]+(end?-.07:.048)*s*s,v);
        const spread=lerp(end?.565:.792,end?.807:.571,v);
        return canopy(z,s*spread,offset);
      };
      grid(20,12,(u,v)=>glassPos(u,v,.007),['glass','#314554'],true);
      if(!end){
        const wipers=[[[.14,.064],[.30,.077],[.46,.089],[.57,.105]],[[.53,.057],[.65,.070],[.76,.084],[.865,.101]]];
        for(const line of wipers)tube(line.map(([u,v])=>glassPos(u,v,.016)),.007,'satin','#14212b');
      }
      for(const v of [0,1]){
        const pts=Array.from({length:12},(_,i)=>glassPos(i/11,v,.009));
        tube(pts,.009,'satin',blackSeal());
      }
    }

    // A single chrome window surround encloses front, rear and fixed quarter glass.
    for(const s of [-1,1]){
      function glazing(u,v,offset=0){
        const floorZ=lerp(-.980,1.651,u), topZ=lerp(-.383,1.055,u);
        const z=lerp(floorZ,topZ,v);
        const lo=.973-.115*smooth((u-.63)/.37),hi=.58+.128*Math.pow(2*u-1,4);
        return canopy(z,s*lerp(lo,hi,v),offset);
      }
      grid(30,10,(u,v)=>glazing(u,v,.013),['glass','#263946'],s===-1);
      for(const v of [0,1])tube(Array.from({length:20},(_,i)=>glazing(i/19,v,.017)),.0115,'metal','#c2c6c9');
      for(const u of [0,1])tube(Array.from({length:7},(_,i)=>glazing(u,i/6,.017)),.010,'metal','#bac1c4');
      for(const [start,width] of [[.419,.032],[.779,.019]])grid(2,9,(a,v)=>glazing(start+a*width,v,.021),['satin','#131c23'],s===-1);
    }
    grid(16,22,(u,v)=>canopy(lerp(-.135,1.27,v),(2*u-1)*.460,.007),['glass','#2b3c47'],true);
    // Wheels have rounded sidewalls, a recessed inner barrel, a rotor and split spokes.
    function wheel(s,z){
      const r=design.radius,cx=s*.860,reach=.100;
      const pt=(dx,rad,a)=>[cx+s*dx,r+Math.cos(a)*rad,z+Math.sin(a)*rad];
      const shell=[[-.100,.72],[-.105,.86],[-.087,.96],[-.061,.995],[.039,1],[.076,.985],[.099,.931],[reach,.825],[reach+.001,.735],[reach-.003,.697],[reach-.025,.681]];
      for(let i=0;i<shell.length-1;i++){
        const [x1,r1]=shell[i],[x2,r2]=shell[i+1];
        grid(36,1,(u,v)=>pt(lerp(x1,x2,v),r*lerp(r1,r2,v),u*TAU),[i>=8?'metal':'rubber',i>=8?chrome:rubber],s===-1);
      }
      grid(36,2,(u,v)=>pt(reach-.036,r*lerp(.10,.70,v),u*TAU),['metal','#53606a'],s===1);
      grid(36,1,(u,v)=>pt(reach-.025,r*lerp(.56,.70,v),u*TAU),['satin','#343a40'],s===1);
      // The production twenty-inch aero wheel pairs a wide swept blade with a thin machined face.
      for(let k=0;k<5;k++){
        const a=k*TAU/5;
        const blade=[[.15,-.20],[.43,-.03],[.69,.01],[.707,.31],[.66,.43],[.42,.24],[.22,.14],[.15,.10]];
        poly(blade.map(([radius,angle])=>pt(reach+.004,r*radius,a+angle)),'satin','#343d42');
        const front=[[.15,-.20],[.37,-.105],[.61,-.04],[.692,.010],[.703,.145],[.625,.137],[.435,.072],[.20,-.04]];
        poly(front.map(([radius,angle])=>pt(reach+.012,r*radius,a+angle)),'metal','#c1c7cb');
        const ridge=[[.23,.089],[.43,.170],[.675,.323],[.693,.371],[.484,.297]];
        poly(ridge.map(([radius,angle])=>pt(reach+.015,r*radius,a+angle)),'metal','#8d999f');
      }
      grid(22,2,(u,v)=>pt(reach+.012+v*.002,r*lerp(.01,.143,v),u*TAU),['metal',chrome],s===1);
      grid(22,1,(u,v)=>pt(reach+.015,r*.089*v,u*TAU),['satin',dark],s===1);
      const outer=r+.045;
      const lipPts=Array.from({length:17},(_,i)=>{
        const a=-Math.PI/2+i*Math.PI/16;
        const zz=z+outer*Math.sin(a);
        const p=side(zz,1,s);return [p[0]+s*.004,p[1]+.004,p[2]];
      });
      tube(lipPts,.013,'satin','#34383a');
    }
    for(const s of [-1,1]){
      design.axles.forEach(z=>wheel(s,z));
      const center=design.mirror,y=1.061;
      tube([[s*.80,y-.035,center+.015],[s*.875,y-.003,center-.017],[s*.933,y+.055,center-.035]],.021,'satin',dark);
      oval([s*.957,y+.073,center-.026],[.107,.062,.115],'paint',paint);
      oval([s*.966,y+.073,center+.036],[.081,.043,.025],'glass','#708794');
      const flank=(z,h,extra=.002)=>{
        const upper=side(z,0,s),lower=side(z,1,s);
        const v=clamp((upper[1]-h)/(upper[1]-lower[1]||1),0,1),p=side(z,v,s);
        return [p[0]+s*extra,h,p[2]];
      };

      // Flush handles just below the belt, door shut lines and a brushed sill insert.
      for(const z of [-.07,1.012]){
        const h=z>0?1.013:.978;
        tube([flank(z-.077,h,.011),flank(z,h+.003,.012),flank(z+.087,h+.011,.012)],.013,'satin','#30404d');
        tube([flank(z-.061,h+.004,.020),flank(z+.069,h+.013,.020)],.007,'paint',paint);
      }
      const doorLines=[
        [[-.9,1.002],[-.92,.85],[-.91,.58],[-.82,.352],[-.34,.316],[.23,.319]],
        [[.227,1.009],[.21,.851],[.194,.622],[.218,.359],[.251,.315]],
        [[1.257,1.025],[1.254,.972],[1.175,.907],[.997,.762],[.848,.6],[.79,.45],[.678,.366],[.248,.315]]
      ];
      for(const path of doorLines)tube(path.map(([z,y])=>flank(z,y,.006)),.004,'satin','#313941');
      tube([flank(-.89,.296,.006),flank(-.37,.288,.006),flank(.28,.293,.006),flank(.83,.315,.008)],.022,'metal','#929aa0');
      if(s<0){
        const fuel=[[1.17,1.005],[1.225,1.031],[1.408,1.036],[1.434,1.004],[1.41,.916],[1.354,.901],[1.191,.909],[1.164,.942]];
        tube(fuel.map(([z,y])=>flank(z,y,.005)),.004,'satin','#37414a',true);
      }
    }
    // Bumper insert, perforated transition grille and the polished lower lip.
    const intake=[[-.85,.100],[-.749,.252],[-.566,.316],[0,.332],[.566,.316],[.749,.252],[.85,.100]];
    fascia(false,intake,'satin','#131a20',.011);
    for(const y of [.155,.21,.266])lineOnFace(false,[[-.68,y],[0,y+.022],[.68,y]],'satin','#455058',.008,.021);
    for(const x of [-.52,-.265,.265,.52])lineOnFace(false,[[x,.13],[x,.29]],'satin','#35414a',.010,.025);
    for(let row=0;row<6;row++){
      for(let col=-10;col<=10;col++){
        const x=col*.061+(row%2)*.03,y=.715-row*.057;
        if(Math.abs(x)>.676-row*.051 || Math.abs(x)<.25 && row>2)continue;
        const w=.0245+(1-Math.abs(x))*.006, h=.017;
        const hole=[[x-w,y+.002],[x-w*.62,y+h],[x+w*.79,y+h],[x+w,y+.001],[x+w*.71,y-h],[x-w*.58,y-h]];
        poly(hole.map(([x,y])=>face(false,x,y,.010)),'satin','#33434d');
      }
    }
    // Slender black LED housings sit across the upper corners. Each houses four projectors.
    for(const s of [-1,1]){
      const lamp=[[.369,.840],[.475,.831],[.704,.851],[.930,.918],[.991,.960],[.981,.997],[.811,.999],[.552,.948],[.395,.927]];
      fascia(false,signed(lamp,s),'glass','#111f2a',.017);
      lineOnFace(false,signed([[.395,.910],[.590,.903],[.795,.953],[.971,.986]],s),'light','#edf4fb',.006,.028);
      for(let j=0;j<4;j++){
        const x=.495+j*.1,y=.871+Math.pow(j/4,2)*.069;
        lineOnFace(false,signed([[x,y+.032],[x+.021,y],[x+.039,y]],s),'metal','#b6c4ce',.011,.033);
      }
      // Double sigma signature runs around the outside of the lamp, then back across the bumper.
      const sig=[[.412,.844],[.648,.837],[.837,.878],[.809,.769],[.849,.591],[.898,.365],[.888,.298],[.813,.275],[.566,.277]];
      lineOnFace(false,signed(sig,s),'satin','#40525d',.021,.029);
      lineOnFace(false,signed(sig,s),'light','#e6f6fa',.012,.044);
      const seam=[[-2.197,.314],[-2.046,.371],[-1.781,.430],[-1.427,.474],[-1.142,.509],[-1.026,.558]];
      tube(seam.map(([z,q])=>{const a=hood(z,s*q);a[1]+=.002;return a;}),.004,'satin','#364550');
    }
    // Front/rear registration surrounds and a shiny centre crest set into the bonnet.
    fascia(false,[[-.222,.304],[.222,.304],[.222,.463],[-.222,.463]],'satin','#293038',.037);
    const badge=hood(first+.079,0);oval([0,badge[1]+.004,badge[2]],[.032,.008,.046],'metal','#c2c7cb');
    // The back forms a single light bridge under the rear screen; the outer lamps turn onto the quarters.
    fascia(true,[[-.988,.797],[-.91,.749],[-.749,.744],[-.395,.792],[0,.796],[.395,.792],[.749,.744],[.91,.749],[.988,.797],[.97,.964],[.77,.925],[.4,.896],[0,.892],[-.4,.896],[-.77,.925],[-.97,.964]],'glass','#622029',.014);
    lineOnFace(true,[[-.97,.921],[-.75,.888],[-.45,.86],[0,.857],[.45,.86],[.75,.888],[.97,.921]],'light','#f85b56',.012,.031);
    lineOnFace(true,[[-.962,.795],[-.788,.791],[-.44,.818],[0,.817],[.44,.818],[.788,.791],[.962,.795]],'light','#d93a3e',.009,.032);
    for(const s of [-1,1]){
      tube([face(true,s*.969,.88,.026),[s*.876,1.047,2.172],[s*.919,1.049,2.033],[s*.943,1.066,1.877]],.022,'glass','#741d27');
      tube([face(true,s*.975,.912,.029),[s*.876,1.058,2.160],[s*.920,1.062,2.031],[s*.94,1.075,1.910]],.007,'light','#ee5249');
      fascia(true,signed([[.805,.155],[.900,.131],[.926,.347],[.852,.322]],s),'glass','#b62b32',.014);
    }
    fascia(true,[[-.93,.012],[-.88,.17],[-.62,.22],[-.44,.413],[.44,.413],[.62,.22],[.88,.17],[.93,.012]],'satin','#20252b',.013);
    fascia(true,[[-.237,.156],[.237,.156],[.224,.304],[-.224,.304]],'satin','#c4cbcd',.033);
    // Slim model and manufacturer lettering follow the hatch and the small plate inserts.
    const letters={
      S:[[[.9,.92],[.6,1],[.00,.92],[.06,.61],[.89,.39],[.96,.11],[.73,0],[.08,.05]]],
      E:[[[.9,1],[.04,1],[.04,0],[.91,0]],[[.06,.53],[.74,.53]]],
      R:[[[0,0],[0,1],[.70,.99],[.96,.79],[.82,.55],[.03,.53]],[[.52,.52],[.98,0]]],
      F:[[[.06,0],[.06,1],[.92,1]],[[.08,.54],[.77,.54]]],
      5:[[[.95,1],[.06,1],[.05,.58],[.67,.59],[.94,.40],[.89,.09],[.67,0],[.11,.04]]]
    };
    function lettering(end,word,y,w,h,col,off,thick){
      const step=w*1.42,total=(word.length-1)*step+w;
      for(let i=0;i<word.length;i++)for(const stroke of letters[word[i]]){
        const pts=stroke.map(([u,v])=>[(end?1:-1)*(-total/2+step*i+w*u),y+v*h]);
        for(let j=1;j<pts.length;j++){
          const a=face(end,pts[j-1][0],pts[j-1][1],off),b=face(end,pts[j][0],pts[j][1],off);
          const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,ox=-dy/l*thick,oy=dx/l*thick;
          poly([[a[0]+ox,a[1]+oy,a[2]],[b[0]+ox,b[1]+oy,b[2]],[b[0]-ox,b[1]-oy,b[2]],[a[0]-ox,a[1]-oy,a[2]]],'metal',col);
        }
      }
    }
    lettering(true,'SERES',.840,.039,.034,'#e3e5e2',.043,.0025);
    lettering(true,'SF5',.181,.044,.073,'#293746',.041,.003);
    lettering(false,'SF5',.341,.050,.075,'#dbe4e8',.047,.003);
    const rearWiper=[[-.32,.83],[-.09,.82],[.14,.81],[.39,.80]].map(([x,y])=>canopy(1.952+x*.047,x,.014));
    tube(rearWiper,.010,'satin','#151a1e');
    // Overhanging roof spoiler with a black undercut and an integrated brake light.
    for(const s of [-1,1])tube([canopy(1.30,s*.64,.012),canopy(1.47,s*.62,.019),[s*.650,1.489,1.606]],.025,'satin','#222c32');
    for(const s of [-1,1]){
      const edge=[[s*.698,1.478,1.27],[s*.701,1.444,1.583],[s*.671,1.384,1.556],[s*.660,1.428,1.342]];
      poly(edge,'paint',paint);
    }
    grid(24,8,(u,v)=>{const x=(u*2-1)*.713;return [x,1.51-.07*x*x-.033*v,1.27+.359*v-.095*x*x];},['paint',paint],true);
    tube([[-.66,1.46,1.583],[-.34,1.475,1.62],[0,1.478,1.626],[.34,1.475,1.62],[.66,1.46,1.583]],.016,'satin','#22272b');
    tube([[-.21,1.484,1.624],[0,1.488,1.631],[.21,1.484,1.624]],.008,'light','#c8343b');
    const env=studio(T);
    const props={
      paint: {roughness:.245,metalness:.42,clearcoat:1,clearcoatRoughness:.15,envMapIntensity:.85},
      glass: {roughness:.125,metalness:.49,clearcoat:1,clearcoatRoughness:.075,envMapIntensity:.85},
      metal: {roughness:.27,metalness:.76,envMapIntensity:1.02},
      satin: {roughness:.57,metalness:.20,envMapIntensity:.35},
      rubber: {roughness:.88,metalness:.01,envMapIntensity:.18}
    };
    for(const [kind,b] of batches){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
      geo.computeBoundingSphere();
      const options={vertexColors:true,side:T.DoubleSide};
      const mat=kind==='light'?new T.MeshBasicMaterial(options):
        new (kind==='paint'||kind==='glass'?T.MeshPhysicalMaterial:T.MeshStandardMaterial)({...options,...props[kind],envMap:env});
      const mesh=new T.Mesh(geo,mat);mesh.name=kind;mesh.castShadow=kind!=='light';mesh.receiveShadow=true;
      root.add(mesh);
    }

    window.RetainedCars.addKit(root,paint,kit,'sf5');
    return root;
  }
  (window.RetainedCars ||= {}).sf5=create;
})();
