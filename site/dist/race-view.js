window.BayView = (() => {
  'use strict';
  const T=THREE, cars=GarageCars;
  const paintIds=['coral','sun','orchid','pearl','cobalt'];
  // Nobody races in a player's paint. Shades that are easy to mistake for it at speed go to the back of the queue.
  const lookAlike={coral:'rosso',rosso:'coral',cobalt:'orchid',orchid:'cobalt',pearl:'silver',silver:'pearl',sun:'coral',lagoon:'cobalt'};
  function rivalPaints(taken){
    const free=[...paintIds,...cars.paints.map(p=>p.id)].filter((id,i,all)=>all.indexOf(id)===i&&!taken.includes(id)),close=taken.map(id=>lookAlike[id]);
    return [...free.filter(id=>!close.includes(id)),...free.filter(id=>close.includes(id))];
  }
  // Rivals drive what no player has picked, so a player's shape is the only one of its kind out there.
  function rivalModels(taken,count){
    const free=cars.models.filter(m=>!taken.includes(m.id));
    return Array.from({length:count},(_,i)=>free[i%free.length]);
  }
  function release(group){
    group.removeFromParent();
    const geometries=new Set(), materials=new Set();
    group.traverse(o=>{
      if(!o.isMesh)return;
      if(!o.geometry.userData?.shared)geometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material])
        if(!m.userData?.shared)materials.add(m);
    });
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  }
  // three sends every uniform array again for each material, though the lamps have not moved since the last one was drawn.
  function thrifty(gl) {
    for(const name of ['uniform1fv','uniform2fv','uniform3fv','uniform4fv']){
      const send=gl[name];
      if(typeof send!=='function')continue;
      gl[name]=function(at,data){
        if(!at||arguments.length>2||data.length<5)return send.apply(gl,arguments);
        const old=at.sent;
        if(old&&old.length===data.length){
          let k=0;while(k<old.length&&old[k]===data[k])k++;
          if(k===old.length)return;
          old.set(data);
        }else at.sent=Float32Array.from(data);
        send.call(gl,at,data);
      };
    }
  }
  function renderer(canvas,alpha=false,antialias=true) {
    try{
      const r=new T.WebGLRenderer({canvas,antialias,alpha,powerPreference:'high-performance'});
      r.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
      r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;thrifty(r.getContext());
      return r;
    }catch(e){return null;}
  }
  function lights(scene){
    scene.add(new T.HemisphereLight(0xfff8e9,0x687785,1.45));
    const sun=new T.DirectionalLight(0xfff0db,1.9);
    sun.position.set(7,12,-6);scene.add(sun);
  }
  // Both renderers get their own PMREM; WebGL render targets belong to one GL context.
  function softboxes(scene,r){
    // The stand already has direct and ambient lights. Losing the optional
    // reflection map must not stop initialization of input and player slots.
    const image=window.BayStudioLight;
    if(!r || !image?.rgbe)return;
    const bytes=atob(image.rgbe);
    const pix=new Uint16Array(image.width*image.height*4);
    for(let i=0;i<pix.length;i+=4){
      const e=bytes.charCodeAt(i+3),scale=e?2**(e-136):0;
      for(let c=0;c<3;c++)pix[i+c]=T.DataUtils.toHalfFloat(bytes.charCodeAt(i+c)*scale);
      pix[i+3]=0x3c00;
    }
    const texture=new T.DataTexture(pix,image.width,image.height,T.RGBAFormat,T.HalfFloatType);
    texture.flipY=true;texture.mapping=T.EquirectangularReflectionMapping;texture.needsUpdate=true;
    const gen=new T.PMREMGenerator(r);
    scene.environment=gen.fromEquirectangular(texture).texture;
    gen.dispose();texture.dispose();
  }
  function sizeCanvas(r,canvas,camera) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(r){if(canvas.width!==Math.floor(w*r.getPixelRatio())||canvas.height!==Math.floor(h*r.getPixelRatio()))r.setSize(w,h,false);}
    else if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(camera&&camera.aspect!==w/h){camera.aspect=w/h;camera.updateProjectionMatrix();}
  }
  let shadowMap;
  function blobShadow(size) {
    if(!shadowMap){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
      const ctx=canvas.getContext('2d'),r=ctx.createRadialGradient(48,48,7,48,48,46);
      r.addColorStop(0,'rgba(4,13,17,.76)');r.addColorStop(.65,'rgba(4,13,17,.43)');r.addColorStop(1,'rgba(4,13,17,0)');
      ctx.fillStyle=r;ctx.fillRect(0,0,96,96);shadowMap=new T.CanvasTexture(canvas);
    }
    const mesh=new T.Mesh(new T.PlaneGeometry(size*2.8,size*5),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
    mesh.rotation.x=-Math.PI/2;mesh.position.y=.025;return mesh;
  }
  // A race entry number stays with the player, regardless of their current position.
  const playerColors=Object.freeze(['#ff9b74','#78d4ff','#ffdc77','#86e1ae']);
  const entryNumber=i=>String(i+1).padStart(2,'0');
  const plateTextures=new Map();
  function plateTexture(make,seat){
    const key=make+'-'+seat;
    if(plateTextures.has(key))return plateTextures.get(key);
    const face=document.createElement('canvas');face.width=512;face.height=156;
    const ctx=face.getContext('2d');
    ctx.fillStyle='#14272d';ctx.fillRect(0,0,512,156);
    ctx.strokeStyle='#c7d1ca';ctx.lineWidth=6;ctx.strokeRect(5,5,502,146);
    const numberWidth=make.length>8?139:168;
    ctx.fillStyle=seat===0?'#f8ebbc':playerColors[seat];ctx.fillRect(11,11,numberWidth,134);
    ctx.fillStyle='#173239';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='italic 900 133px Arial,sans-serif';ctx.fillText(entryNumber(seat),8+numberWidth/2,86,numberWidth-21);
    const labelLeft=numberWidth+24,labelWidth=496-labelLeft;
    ctx.fillStyle='#f6f5e9';ctx.font='900 64px "Arial Narrow",Arial,sans-serif';
    ctx.fillText(make,labelLeft+labelWidth/2,82,labelWidth-6);
    const map=new T.CanvasTexture(face);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    plateTextures.set(key,map);return map;
  }
  function rearPlate(model,seat=0){
    const make=model.make,mount=cars.rearMount(model.id);
    const geom=new T.PlaneGeometry(mount.width,mount.width*156/512,12,1);
    // Bow the panel around the bumper so the outer corners follow its body line.
    const p=geom.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,-.15*p.getX(i)**2-.055*p.getY(i));
    const mat=new T.MeshBasicMaterial({map:plateTexture(make,seat),toneMapped:false});
    const plate=new T.Mesh(geom,mat);
    plate.userData.entryPlate=true;
    plate.name='Player entry number '+entryNumber(seat)+' · '+make;
    plate.position.set(0,mount.y,mount.z);
    return plate;
  }
  // How finely each driver's car is shaped: the smaller the picture, the less there is to see.
  const detail=drivers=>drivers>2?.7:drivers>1?.9:1;
  // Seat colours as light: the hues of playerColors, saturated enough to survive wet tarmac and bloom.
  const seatLights=[[1,.19,.045],[.07,.42,1],[1,.78,.06],[.05,.95,.10]].map(rgb=>new T.Color(...rgb));
  // Where each car wears its seat light: the trailing edge of its highest wing, or the roll hoop if it has none.
  const EDGES={
    'tide-gt':{stock:[.885,2.19,.42],wing:[.93,2.21,.38]},'aurora-v8':{stock:[.99,2.385,.72],wing:[1.075,2.445,.72]},
    'coral-spyder':{stock:[.905,1.285,.19],wing:[1.585,1.525,.74]},'thunder-rs':{stock:[1.20,2.20,.84],wing:[1.315,2.29,.80]},
    'azure-ev':{stock:[.655,2.215,.25],wing:[.92,2.28,.42]}
  };
  function seatStrip(seat,build){
    const [y,z,half]=(EDGES[build.model]||EDGES['tide-gt'])[build.kit==='wing'?'wing':'stock'];
    const strip=new T.Group(),light=new T.MeshBasicMaterial({color:seatLights[seat].clone(),toneMapped:false,fog:false}),drop=Math.min(.085,half*.34);
    const add=(w,h,x,at)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,.014),light);m.position.set(x,at,z);strip.add(m);};
    add(half*2,.026,0,y);for(const side of [-1,1])add(.022,drop,side*(half-.011),y-drop/2);
    strip.name='Player '+(seat+1)+' light';strip.userData.light=light;return strip;
  }
  const markerMaterials=[];
  function roofMarker(seat,height){
    // A quiet tag above the car; it fades in only when a driver could lose track of which car is theirs.
    if(!markerMaterials[seat]){
      const label=document.createElement('canvas');label.width=192;label.height=144;
      const c=label.getContext('2d');
      c.textAlign='center';c.lineJoin='round';c.font='italic 800 86px "Bay Condensed","Barlow Condensed","Arial Narrow",Arial,sans-serif';
      c.shadowColor='rgba(3,6,10,.85)';c.shadowBlur=14;c.fillStyle='#fff';c.fillText((seat+1)+'P',93,84);c.fillText((seat+1)+'P',93,84);
      c.fillStyle='#'+seatLights[seat].getHexString();c.beginPath();c.moveTo(66,104);c.lineTo(126,104);c.lineTo(96,132);c.closePath();c.fill();
      const texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
      markerMaterials[seat]=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false,fog:false});
    }
    const tag=new T.Sprite(markerMaterials[seat]);tag.name='Player '+(seat+1)+' roof tag';
    tag.center.set(.5,.06);tag.position.set(0,height+.10,0);
    return tag;
  }
  function views(count,w,h){
    const cols=count>1?2:1,rows=count>2?2:1;
    return Array.from({length:count},(_,i)=>{
      const col=i%cols,row=Math.floor(i/cols);
      const x=Math.floor(col*w/cols),y=Math.floor(row*h/rows);
      return {x,y,w:Math.floor((col+1)*w/cols)-x,h:Math.floor((row+1)*h/rows)-y};
    });
  }
  function mapPlayer(ctx,scale,paint,make,seat,focused){
    // Enlarge the player symbol at small map scales so the roof number can be read.
    const width=focused?Math.max(32,2.25*scale):Math.max(15,2.05*scale),height=width*1.72;
    ctx.scale(1/scale,1/scale);
    ctx.beginPath();ctx.roundRect(-width/2,-height/2,width,height,[width*.32,width*.32,width*.19,width*.19]);
    ctx.fillStyle=paint;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#27393b';ctx.stroke();
    ctx.fillStyle='#31525e';ctx.beginPath();
    ctx.moveTo(-width*.35,-height*.36);ctx.lineTo(width*.35,-height*.36);
    ctx.lineTo(width*.29,-height*.21);ctx.lineTo(-width*.29,-height*.21);ctx.closePath();ctx.fill();
    ctx.fillStyle='#172b32';ctx.beginPath();ctx.roundRect(-width*.44,-height*.16,width*.88,height*.51,3);ctx.fill();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=playerColors[seat];
    ctx.font='italic 900 '+Math.round(width*.55)+'px Arial,sans-serif';ctx.fillText((seat+1)+'P',0,height*.025,width*.75);
    ctx.font='bold '+Math.max(8,Math.round(width*.18))+'px Arial,sans-serif';ctx.fillStyle='#fff9ed';
    ctx.fillText(make.length>8?make.slice(0,4)+'.':make,0,height*.245,width*.79);
    ctx.fillStyle='#e7463a';
    for(const side of [-1,1])ctx.fillRect(side*width*.35-width*.095,height*.40,width*.19,2.4);
  }
  function projectPlateTriangle(ctx,face){
    const {a,b,c,uv,image}=face;
    const [u0,v0,u1,v1,u2,v2]=uv,du1=u1-u0,dv1=v1-v0,du2=u2-u0,dv2=v2-v0;
    const det=du1*dv2-du2*dv1;
    const sx=((b[0]-a[0])*dv2-(c[0]-a[0])*dv1)/det;
    const sy=((b[1]-a[1])*dv2-(c[1]-a[1])*dv1)/det;
    const kx=(du1*(c[0]-a[0])-du2*(b[0]-a[0]))/det;
    const ky=(du1*(c[1]-a[1])-du2*(b[1]-a[1]))/det;
    ctx.save();ctx.clip();
    ctx.transform(sx,sy,kx,ky,a[0]-sx*u0-kx*v0,a[1]-sy*u0-ky*v0);
    ctx.drawImage(image,0,0,1,1);ctx.restore();
  }
  // Render the real vehicle mesh into Canvas2D if WebGL is unavailable.
  function flatCar(ctx,root,camera,w,h){
    const faces=[], v=new T.Vector3(), color=new T.Color();
    camera.updateMatrixWorld(); root.updateMatrixWorld(true);
    root.traverse(obj=>{
      if(!obj.isMesh)return;
      const g=obj.geometry,pos=g.attributes.position,col=g.attributes.color,ix=g.index;
      const mats=Array.isArray(obj.material)?obj.material:[obj.material];
      const verts=[];
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld).project(camera);
        verts.push([(v.x+1)*w/2,(1-v.y)*h/2,v.z]);
      }
      const groups=g.groups.length?g.groups:[{start:0,count:ix?ix.count:pos.count,materialIndex:0}];
      for(const group of groups){
        const mat=mats[group.materialIndex]||mats[0];
        for(let j=group.start;j<group.start+group.count;j+=3){
          const i=ix?ix.getX(j):j,ib=ix?ix.getX(j+1):j+1,ic=ix?ix.getX(j+2):j+2;
          const a=verts[i],b=verts[ib],c=verts[ic];
          if(!a||!b||!c)continue;
          color.copy(mat.color||new T.Color(0x999999));
          if(col&&mat.vertexColors)color.multiply(new T.Color().fromBufferAttribute(col,i));
          else if(col&&mat.map)color.fromBufferAttribute(col,i);
          const face={a,b,c,z:a[2]+b[2]+c[2],fill:color.getStyle()};
          if(obj.userData.entryPlate){
            if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>=0)continue;
            const uv=g.attributes.uv;face.image=mat.map.image;face.fill='#273b3d';
            face.uv=[uv.getX(i),1-uv.getY(i),uv.getX(ib),1-uv.getY(ib),uv.getX(ic),1-uv.getY(ic)];
          }
          faces.push(face);
        }
      }
    });
    faces.sort((a,b)=>b.z-a.z);
    ctx.clearRect(0,0,w,h);
    faces.forEach(face=>{
      const {a,b,c,fill}=face;ctx.fillStyle=fill;ctx.beginPath();
      ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.fill();
      if(face.image)projectPlateTriangle(ctx,face);
    });
  }
  // Fixed viewpoint inside the pit box, looking past the car to the open door.
  const STAGE=0,UP=new T.Vector3(0,1,0),ANGLES={front:-.86,side:-Math.PI/2,rear:-2.83};
  // What the box gives up on a busy machine: [share of the pixels, least milliseconds a frame]. The paint stays sharp for as long as it can.
  const GEARS=[[1,12],[.7,12],[.7,30],[.48,30],[.34,30]];
  const clock=window.MotionRuntime||window,still=window.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:false};
  class Stand {
    constructor(canvas){
      this.canvas=canvas;this.scene=new T.Scene(); lights(this.scene);
      this.camera=new T.PerspectiveCamera(25,1,.1,100);
      this.yaw=-.86;this.elevation=.15;this.drag=null;
      // enter: how far a newly rolled-in car has settled. sway: where the camera leans after the pointer.
      this.enter=1;this.sway={x:0,y:0,toX:0,toY:0};this.lively=!still.matches;this.pace=[];
      // The turntable: rest counts down before the car starts to turn again, spin is its present speed.
      this.rest=2.2;this.spin=0;this.aim=null;this.slow=this.calm=this.stall=0;this.patience=3;this.trial=false;
      canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);this.hold();this.drag={x:e.clientX,yaw:this.yaw};});
      canvas.addEventListener('pointermove',e=>{if(this.drag){this.yaw=this.drag.yaw+(e.clientX-this.drag.x)*.009;this.onRotate?.();this.draw();}});
      canvas.addEventListener('lostpointercapture',()=>{if(this.drag){this.drag=null;this.hold();this.onRest?.();}});
      canvas.addEventListener('keydown',e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();this.hold();this.yaw+=e.key==='ArrowLeft'?-.18:.18;this.onRotate?.();this.draw();this.onRest?.();}
      });
      addEventListener('pointermove',e=>{
        if(e.pointerType!=='mouse'||!this.lively)return;
        this.sway.toX=e.clientX/innerWidth*2-1;this.sway.toY=e.clientY/innerHeight*2-1;this.wake();
      },{passive:true});
      this.shade=blobShadow(1.15);this.scene.add(this.shade);
    }
    // Raise the pit box once there is a car for it. The page has shown itself and answers its buttons by then.
    open(){
      if(this.opened)return;
      this.opened=true;this.r=renderer(this.canvas,true);softboxes(this.scene,this.r);
      try{this.pit=this.r&&window.BayPit?new window.BayPit.Pit(this.r):null;}catch(e){this.pit=null;}
      if(!this.pit)return;
      // A machine known to be slow, or a hand-held one, starts with a smaller picture instead of finding out.
      this.shift(this.pit.lens?.rung>3?1:0);
      // Cards are lit by the same tubes as the box, so one car reads the same in both.
      this.scene.environment=this.pit.scene.environment;
      const [sky,key]=this.scene.children;
      sky.color.set(0xcfe0f5);sky.groundColor.set(0x23262b);sky.intensity=.75;
      key.color.set(0xe9f1ff);key.intensity=2.1;key.position.set(-2.4,8,-3.4);
    }
    shift(gear){this.gear=gear;this.pace=[];this.beatGap=GEARS[gear][1];if(this.pit.lens)this.pit.lens.ease=GEARS[gear][0];this.canvas.closest('#garage')?.toggleAttribute('data-plain',gear>0);}
    hold(seconds=4){this.rest=seconds;this.spin=0;this.aim=null;}
    face(side,glide=false){
      const yaw=ANGLES[side]??ANGLES.front;this.hold(side==='front'?2.6:5);
      if(glide&&this.lively&&this.pit){this.aim=this.yaw+Math.atan2(Math.sin(yaw-this.yaw),Math.cos(yaw-this.yaw));this.wake();}
      else this.yaw=yaw;
      this.draw();
    }
    // Which named view the camera is close to, if any.
    get view(){
      return Object.keys(ANGLES).find(side=>Math.abs(Math.atan2(Math.sin(this.yaw-ANGLES[side]),Math.cos(this.yaw-ANGLES[side])))<.3)||null;
    }
    // A car on its wheels with a sparse set of points, so long noses, mirrors and tail wings stay inside the frame.
    build(config,seat=0,number){
      const car=cars.create(config.model,config.paint,config.kit,1,number);
      // Without WebGL the flat drawing has no race numbers of its own, so it keeps the entry plate.
      if(!this.r)car.add(rearPlate(cars.models.find(entry=>entry.id===config.model)||cars.models[0],seat));
      car.updateMatrixWorld(true);
      const center=new T.Box3().setFromObject(car,true).getCenter(new T.Vector3()),cloud=[];
      car.traverse(m=>{
        if(!m.isMesh)return;
        const a=m.geometry.attributes.position;
        const stride=Math.max(1,Math.ceil(a.count/80));
        for(let i=0;i<a.count;i+=stride)
          cloud.push(new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).sub(center));
      });
      return {car,center,cloud};
    }
    set(config,seat=0) {
      // The first car is shaped off the main thread. Whatever is chosen by the time it arrives rolls in.
      if(!cars.settled){
        if(!this.due)cars.ready.then(()=>{const due=this.due;this.due=null;this.set(...due);});
        this.due=[config,seat];return;
      }
      this.open();
      if(this.car)release(this.car);
      if(this.model&&this.model!==config.model&&this.lively&&this.pit)this.enter=0;
      this.model=config.model;
      Object.assign(this,this.build(config,seat));
      this.scene.add(this.car);
      this.draw();this.wake();
    }
    // In the pit box the car turns and the camera stays; cards and the flat fallback walk round the car instead.
    // room: the free part of the picture, as fractions, where the whole car has to fit.
    frame(w,h,room){
      const cam=this.camera,aspect=w/h;
      cam.aspect=aspect;cam.clearViewOffset();
      const dir=new T.Vector3(Math.sin(this.yaw),room?this.elevation:.19,-Math.cos(this.yaw)).normalize();
      const right=new T.Vector3(dir.z,0,-dir.x).normalize(),up=dir.clone().cross(right);
      const f=1/Math.tan(T.MathUtils.degToRad(cam.fov/2));
      const maxX=room?room.w*.96:.93, maxY=room?room.h*.94:.86;
      const boxed=room&&this.pit,fit=(ahead,side,rise)=>{
        let reach=2;
        for(const p of this.cloud){
          const back=p.dot(ahead);
          reach=Math.max(reach,back+Math.abs(p.dot(side))*f/(maxX*aspect),back+Math.abs(p.dot(rise))*f/maxY);
        }
        return reach;
      };
      let dist=boxed?this.reach(fit,maxX*aspect,maxY):fit(dir,right,up);
      const ease=1-(1-this.enter)**3;
      const turn=boxed?this.yaw-STAGE-(1-ease)*.5:0,spin=v=>v.applyAxisAngle(UP,boxed?this.yaw-STAGE:0);
      this.car.rotation.y=turn;
      if(boxed){dir.applyAxisAngle(UP,-this.sway.x*.045);dir.y+=this.sway.y*-.014;dist*=1+.07*(1-ease);}
      cam.position.copy(this.center).addScaledVector(dir,dist);spin(cam.position);
      cam.lookAt(spin(this.center.clone()));cam.updateMatrixWorld();
      if(room)cam.setViewOffset(w,h,(.5-room.x-room.w/2)*w,(.5-room.y-room.h/2)*h,w,h);
      cam.updateProjectionMatrix();
    }
    // The distance that fits the car, all the way round and evened out, so a turning car never pumps in and out.
    reach(fit,wide,tall){
      const n=36,key=[wide.toFixed(3),tall.toFixed(3)].join();
      if(this.orbit?.cloud!==this.cloud||this.orbit.key!==key){
        const raw=Array.from({length:n},(_,i)=>{
          const a=i/n*Math.PI*2,ahead=new T.Vector3(Math.sin(a),this.elevation,-Math.cos(a)).normalize(),side=new T.Vector3(ahead.z,0,-ahead.x).normalize();
          return fit(ahead,side,ahead.clone().cross(side));
        });
        this.orbit={cloud:this.cloud,key,ring:raw.map((_,i)=>{
          let sum=0,weight=0;
          for(let k=-4;k<=4;k++){const w=Math.exp(-k*k/7);sum+=Math.max(raw[i],raw[(i+k+n)%n])*w;weight+=w;}
          return sum/weight;
        })};
      }
      const {ring}=this.orbit,at=((this.yaw/(Math.PI*2))%1+1)%1*n,i=Math.floor(at),t=at-i,blend=t*t*(3-2*t);
      return ring[i%n]*(1-blend)+ring[(i+1)%n]*blend;
    }
    paint(w,h,room){
      this.frame(w,h,room);
      const stage=this.pit&&room?this.pit.scene:this.scene;
      if(this.car.parent!==stage)stage.add(this.car);
      if(stage!==this.scene)this.pit.render(this.camera,.25+.75*Math.min(1,this.enter*1.6));
      else if(this.r)this.r.render(this.scene,this.camera);
      else flatCar(this.canvas.getContext('2d'),this.car,this.camera,w,h);
    }
    // Pictures for the cards need shaders of their own. The driver builds them while the page carries on.
    async ready(){
      await cars.ready;
      if(!this.r||this.warm)return;
      this.warm=true;
      try{this.r.compile(this.car,this.camera,this.scene);}catch(e){}
      for(let i=0;i<50&&(this.r.info.programs||[]).some(p=>p.isReady&&!p.isReady());i++)await new Promise(done=>setTimeout(done,30));
    }
    // Take a picture at a fixed size without disturbing what the page shows.
    shoot(w,h,take){
      const ratio=this.r?.getPixelRatio();
      if(this.r){this.r.setPixelRatio(1);this.r.setSize(w,h,false);}
      else {this.canvas.width=w;this.canvas.height=h;}
      const print=document.createElement('canvas');print.width=w;print.height=h;
      take(print.getContext('2d'));
      const url=print.toDataURL('image/webp',.88);
      if(this.r)this.r.setPixelRatio(ratio);
      return url;
    }
    thumbnail(){
      const w=760,h=340;
      const url=this.shoot(w,h,ctx=>{
        // Cards keep one angle whatever the turntable is doing.
        const {enter,yaw}=this;this.enter=1;this.yaw=ANGLES.front;
        if(this.pit){
          // The dark card is a wet floor: the car first upside down and fading out, then for real.
          this.shade.visible=false;this.frame(w,h);
          if(this.car.parent!==this.scene)this.scene.add(this.car);
          this.car.scale.y=-1;this.r.render(this.scene,this.camera);this.car.scale.y=1;
          ctx.filter='blur(2.5px)';ctx.globalAlpha=.34;ctx.drawImage(this.canvas,0,0,w,h);ctx.filter='none';ctx.globalAlpha=1;
          const fade=ctx.createLinearGradient(0,h*.62,0,h);fade.addColorStop(0,'#000');fade.addColorStop(1,'#0000');
          ctx.globalCompositeOperation='destination-in';ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
          this.shade.visible=true;
        }
        this.paint(w,h);ctx.drawImage(this.canvas,0,0,w,h);this.enter=enter;this.yaw=yaw;
      });
      this.draw();
      return url;
    }
    // One player's car in the box, for the starting grid.
    portrait(config,seat=0,side='front'){
      this.open();
      const keep={car:this.car,center:this.center,cloud:this.cloud,orbit:this.orbit,yaw:this.yaw,enter:this.enter,sway:this.sway};
      keep.car?.removeFromParent();
      Object.assign(this,config?this.build(config,seat):{car:new T.Group()},{yaw:ANGLES[side]??ANGLES.front,enter:1,sway:{x:0,y:0,toX:0,toY:0}});
      // The card crops this to its own shape, so the car keeps to the middle.
      const w=1280,h=1140,url=this.shoot(w,h,ctx=>{this.paint(w,h,{x:.14,y:.22,w:.72,h:.45});ctx.drawImage(this.canvas,0,0,w,h);});
      release(this.car);Object.assign(this,keep);
      this.draw();
      return url;
    }
    // The first picture waits for the driver to compile the box, which takes seconds on some machines. The page answers meanwhile.
    async prime(){
      if(this.priming)return;
      this.priming=true;const began=performance.now(),{r,pit}=this,note=document.createElement('p');
      note.className='stage-wait';note.textContent='车辆加载中';this.canvas.closest('.studio')?.querySelector('.stage-window')?.append(note);
      try{
        if(this.car.parent!==pit.scene)pit.scene.add(this.car);
        for(const target of pit.lens?.active?[pit.mirror]:[pit.mirror,null]){r.setRenderTarget(target);r.compile(pit.scene,this.camera);}
        r.setRenderTarget(null);pit.lens?.compile(null,this.camera);
      }catch(e){}
      r.setRenderTarget(null);
      while(performance.now()-began<15000&&(r.info.programs||[]).some(p=>p.isReady&&!p.isReady()))await new Promise(done=>setTimeout(done,30));
      this.primed=true;note.remove();
      if(performance.now()-began>400&&this.lively)this.enter=0;
      this.draw();this.wake();
    }
    draw(){
      if(!this.car||!this.canvas.clientWidth||!this.canvas.clientHeight)return;
      if(this.pit&&!this.primed){this.prime();return;}
      const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
      if(this.pit?.lens?.active){
        const ratio=Math.max(.5,Math.min(devicePixelRatio||1,1.6,Math.sqrt(this.pit.lens.stage/(w*h))));
        if(Math.abs(ratio-this.r.getPixelRatio())>.01)this.r.setPixelRatio(ratio);
      }
      sizeCanvas(this.r,this.canvas,this.camera);
      this.paint(w,h,this.window?.()||{x:.065,y:.18,w:.87,h:.71});
    }
    // Rain outside the door, the camera lean and a car settling in. Machines that cannot keep pace get the still picture.
    wake(){
      if(this.beat||!this.pit||!this.car||!this.lively)return;
      this.beat=clock.requestAnimationFrame(now=>this.tick(now));
    }
    tick(now){
      this.beat=0;
      const gap=now-(this.last||now);
      if(gap&&gap<this.beatGap){this.beat=clock.requestAnimationFrame(t=>this.tick(t));return;}
      this.last=now;
      if(this.asleep?.()||this.canvas.getBoundingClientRect().bottom<80){this.last=0;return;}
      // Judge the machine by its usual beat. One long gap is the page loading something, not a slow machine.
      this.stall=gap<250?0:this.stall+1;
      if(gap&&(!this.stall||this.stall>2)){
        this.pace.push(gap);
        if(this.pace.length>=40||this.pace.length>=12&&this.pace.reduce((a,b)=>a+b)>1500){
          // Every third frame late looks as bad as all of them late, though the usual one is on time.
          const usual=this.pace.sort((a,b)=>a-b)[this.pace.length>>1],late=this.pace.filter(g=>g>(this.beatGap<30?25:42)).length/this.pace.length;this.pace=[];
          if(usual>(this.beatGap<30?20:41)||late>.3){
            this.calm=0;if(this.trial&&!this.busy?.())this.patience=Math.min(16,this.patience*2);this.trial=false;
            if(this.gear<GEARS.length-1)this.shift(Math.min(GEARS.length-1,this.gear+(usual>70?2:1)));
            else if(usual>90&&++this.slow>2){this.shift(1);this.lively=false;this.enter=1;this.sway.x=this.sway.y=0;if(this.aim!==null)this.yaw=this.aim;this.aim=null;this.draw();return;}
          }else{
            // Whatever kept the machine busy may be over: try the better picture again, less often each time that fails.
            this.slow=0;this.trial=false;
            if(this.gear&&++this.calm>=this.patience){this.calm=0;this.trial=true;this.shift(this.gear-1);}
          }
        }
      }
      const dt=Math.min(.05,gap/1000),lean=1-Math.exp(-dt*4);
      this.enter=Math.min(1,this.enter+dt/.85);
      this.sway.x+=(this.sway.toX-this.sway.x)*lean;this.sway.y+=(this.sway.toY-this.sway.y)*lean;
      if(this.aim!==null){
        this.yaw+=(this.aim-this.yaw)*(1-Math.exp(-dt*6));
        if(Math.abs(this.aim-this.yaw)<.004){this.yaw=this.aim;this.aim=null;}
      }else if(!this.drag){
        // The car waits to turn until the page has finished its heavy lifting.
        this.rest=this.busy?.()?Math.max(.6,this.rest):Math.max(0,this.rest-dt);
        // A slow turn that lingers on the three-quarter views and gets on with it in between.
        const pace=this.rest?0:.36-.15*Math.cos(2*(this.yaw-ANGLES.front));
        this.spin+=(pace-this.spin)*(1-Math.exp(-dt*1.6));
        if(this.spin>.001){this.yaw-=this.spin*dt;this.onTurn?.(this.view);}
      }
      this.pit.advance(dt);
      this.draw();
      this.beat=clock.requestAnimationFrame(t=>this.tick(t));
    }
  }
  /* Cut meshes that run the whole lap into blocks, so whatever is behind the camera costs nothing.
     Blocks share the original buffers. Instances with a plainer form for the distance get both. */
  function* blocks(scene,size=105){
    const list=[],levels=[],v=new T.Vector3(),m4=new T.Matrix4();
    scene.traverse(m=>{if(m.isMesh&&m.visible&&m.frustumCulled&&!m.children.length&&!Array.isArray(m.material))list.push(m);});
    const twin=(from,to)=>{to.name=from.name;to.renderOrder=from.renderOrder;to.castShadow=from.castShadow;to.receiveShadow=from.receiveShadow;to.userData={...from.userData};if(from.customDepthMaterial)to.customDepthMaterial=from.customDepthMaterial;to.position.copy(from.position);to.quaternion.copy(from.quaternion);to.scale.copy(from.scale);from.parent.add(to);return to;};
    for(const m of list){
      yield;
      const g=m.geometry,p=g.attributes.position,cells=new Map(),cell=m.lite?15:size,bin=(x,z,...ids)=>{const key=Math.floor(x/cell)+','+Math.floor(z/cell);let c=cells.get(key);if(!c)cells.set(key,c=[]);c.push(...ids);};
      if(m.isInstancedMesh){
        if(!m.boundingSphere)m.computeBoundingSphere();
        if(!m.lite&&m.boundingSphere.radius<size*.6||m.count*(g.index?.count||p.count)<9000)continue;
        for(let i=0;i<m.count;i++){m.getMatrixAt(i,m4);v.setFromMatrixPosition(m4).applyMatrix4(m.matrixWorld);bin(v.x,v.z,i);}
        const pick=(a,ids)=>{const n=a.itemSize,out=new Float32Array(ids.length*n);ids.forEach((id,k)=>{for(let j=0;j<n;j++)out[k*n+j]=a.array[id*n+j];});return new T.InstancedBufferAttribute(out,n);};
        for(const ids of cells.values()){
          const make=form=>{
            const q=new T.BufferGeometry(),mesh=new T.InstancedMesh(q,m.material,ids.length);
            for(const [name,a] of Object.entries(form.attributes))q.setAttribute(name,a);
            for(const [name,a] of Object.entries(g.attributes))if(a.isInstancedBufferAttribute)q.setAttribute(name,pick(a,ids));
            q.setIndex(form.index);mesh.instanceMatrix=pick(m.instanceMatrix,ids);if(m.instanceColor)mesh.instanceColor=pick(m.instanceColor,ids);
            mesh.computeBoundingSphere();return twin(m,mesh);
          };
          const near=make(g);
          if(m.lite){const far=make(m.lite);far.visible=false;levels.push({near,far,at:near.boundingSphere.center,reach:near.boundingSphere.radius});}
        }
      }else{
        if(!g.index||g.index.count<9000)continue;
        if(!g.boundingSphere)g.computeBoundingSphere();
        if(g.boundingSphere.radius<size*.6||g.boundingSphere.radius>size*3)continue;
        const ix=g.index;
        for(let i=0;i<ix.count;i+=3){
          if(i%24000===23997)yield;
          const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
          v.set((p.getX(a)+p.getX(b)+p.getX(c))/3,0,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3).applyMatrix4(m.matrixWorld);bin(v.x,v.z,a,b,c);
        }
        for(const ids of cells.values()){
          yield;
          const q=new T.BufferGeometry(),box=new T.Box3();
          for(const [name,a] of Object.entries(g.attributes))q.setAttribute(name,a);
          q.setIndex(new T.BufferAttribute(p.count>65535?new Uint32Array(ids):new Uint16Array(ids),1));
          for(const id of ids)box.expandByPoint(v.fromBufferAttribute(p,id));
          q.boundingBox=box;q.boundingSphere=box.getBoundingSphere(new T.Sphere());twin(m,new T.Mesh(q,m.material));
        }
      }
      m.removeFromParent();
    }
    return levels;
  }
  // One mesh per finish: a pickup made of two dozen bars and joints is drawn in a handful of calls.
  function fuse(holder){
    holder.updateMatrixWorld(true);
    const inverse=holder.matrixWorld.clone().invert(),sets=new Map(),parts=[];
    holder.traverse(m=>{if(m.isMesh)parts.push(m);});
    for(const m of parts){
      const k=m.material,key=[k.type,k.uuid.slice(0,k.isShaderMaterial||k.map?36:0),k.color?.toArray().map(c=>c.toFixed(3)),k.roughness,k.metalness,k.side].join();
      if(!sets.has(key))sets.set(key,{material:k,order:m.renderOrder,p:[],n:[],t:[],i:[]});
      const s=sets.get(key),g=m.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld)),base=s.p.length/3,count=g.attributes.position.count;
      for(let i=0;i<count*3;i++){s.p.push(g.attributes.position.array[i]);s.n.push(g.attributes.normal.array[i]);}
      for(let i=0;i<count*2;i++)s.t.push(g.attributes.uv?g.attributes.uv.array[i]:0);
      if(g.index)for(const i of g.index.array)s.i.push(base+i);else for(let i=0;i<count;i++)s.i.push(base+i);
    }
    holder.clear();
    for(const s of sets.values()){
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(s.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(s.t,2));g.setIndex(s.i);
      const m=new T.Mesh(g,s.material);m.renderOrder=s.order;holder.add(m);
    }
  }
  // The question mark as a solid: a swept stroke and its dot, bevelled so the edges catch light, leaning the way the race runs.
  function queryMark(){
    const line=[],W=.052;
    for(let k=0;k<=26;k++){const a=(176-k*8.4)*Math.PI/180;line.push([Math.cos(a)*.140,.120+Math.sin(a)*.140,Math.cos(a),Math.sin(a)]);}
    const from=line[line.length-1],to=[0,-.075];
    for(let k=1;k<=9;k++){
      const t=k/9,u=1-t,mid=[.012,-.018],x=u*u*from[0]+2*u*t*mid[0]+t*t*to[0],y=u*u*from[1]+2*u*t*mid[1]+t*t*to[1];
      const dx=2*u*(mid[0]-from[0])+2*t*(to[0]-mid[0]),dy=2*u*(mid[1]-from[1])+2*t*(to[1]-mid[1]),l=Math.hypot(dx,dy);line.push([x,y,-dy/l,dx/l]);
    }
    line.push([0,-.112,1,0]);
    const lean=([x,y])=>new T.Vector2((x+y*.17)*1.28,(y+.035)*1.28);
    const hook=new T.Shape([...line.map(([x,y,nx,ny])=>lean([x+nx*W,y+ny*W])),...line.slice().reverse().map(([x,y,nx,ny])=>lean([x-nx*W,y-ny*W]))]);
    const dot=new T.Shape(Array.from({length:28},(_,k)=>{const a=k/28*Math.PI*2,c=Math.cos(a),n=Math.sin(a),q=(Math.abs(c)**4+Math.abs(n)**4)**-.25;return lean([c*q*.054,-.235+n*q*.054]);}));
    const g=new T.ExtrudeGeometry([hook,dot],{depth:.070,bevelEnabled:true,bevelThickness:.016,bevelSize:.012,bevelSegments:2,curveSegments:1});
    g.translate(0,0,-.035);return g;
  }
  // A box with its edges cut, so each one holds a thin highlight.
  function chamfer(w,h,d,cut){
    const x=w/2-cut,y=h/2-cut,g=new T.ExtrudeGeometry(new T.Shape([[-x,-y],[x,-y],[x,y],[-x,y]].map(p=>new T.Vector2(...p))),{depth:d-2*cut,bevelEnabled:true,bevelThickness:cut,bevelSize:cut,bevelSegments:1,curveSegments:1});
    g.translate(0,0,cut-d/2);return g;
  }
  // Pickups and hazards carry their own light so they read through spray at 200 km/h.
  function itemMesh(type){
    const mesh=new T.Group(),S=window.BayStorm,lamps=new Map(),mirror=S?.air.mirror||{value:0},clock=S?.air.clock||{value:0};
    const TONE='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
    // Lit parts are marked like bodywork, which the shutter leaves sharp.
    const glow=(geometry,r,g,b)=>{
      const key=[r,g,b].join();
      if(!lamps.has(key))lamps.set(key,new T.ShaderMaterial({uniforms:{mirror},vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform float mirror;void main(){gl_FragColor=vec4(${[r,g,b].map(n=>n.toFixed(3))},mix(1.,.75,mirror));`+TONE}));
      return new T.Mesh(geometry,lamps.get(key));
    };
    const night=m=>S?S.relight(m):m;
    const solid=(geometry,color,o)=>new T.Mesh(geometry,night(new T.MeshStandardMaterial({color,roughness:.32,metalness:.35,...o})));
    const add=(m,x=0,y=0,z=0,o={})=>{m.position.set(x,y,z);if(o.rx)m.rotation.x=o.rx;if(o.ry)m.rotation.y=o.ry;if(o.rz)m.rotation.z=o.rz;(o.on||mesh).add(m);return m;};
    if(type==='box'){
      const cube=new T.Group(),half=.44,arm=.16,tube=new T.CylinderGeometry(.017,.017,half*2-.1,10),post=new T.CylinderGeometry(.040,.040,arm,8),corner=chamfer(.094,.094,.094,.016);cube.position.y=1.02;cube.rotation.set(.10,0,.14);mesh.add(cube);
      // Smoked glass: the far panes darken what is behind the mark, the near ones carry a line of light just inside the frame.
      const pane=(side,body)=>new T.ShaderMaterial({transparent:true,depthWrite:false,side,...(S?.KEEP||{}),uniforms:{clock},
        vertexShader:'varying vec3 at,face,ray,flat0;void main(){at=position;flat0=normal;face=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);ray=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
        fragmentShader:`varying vec3 at,face,ray,flat0;uniform float clock;
          void main(){vec3 a=abs(at)/${(half*.97).toFixed(4)},n=abs(flat0);vec2 q=n.x>.5?a.yz:n.y>.5?a.xz:a.xy;float reach=max(q.x,q.y),lift=at.y*1.2;
            float rim=pow(1.-abs(dot(face,ray)),3.),w=max(fwidth(reach),.0015),line=1.-smoothstep(.010,.010+w*1.5,abs(reach-.80));line*=min(1.,.020/w)*smoothstep(.02,.16,min(q.x,q.y)+max(0.,reach-.8)+.12);
            vec3 c;float o;${body}
            gl_FragColor=vec4(c,o);`+TONE});
      const shell=new T.BoxGeometry(half*1.94,half*1.94,half*1.94);
      const back=new T.Mesh(shell,pane(T.BackSide,'c=vec3(.16,.052,.008)*(1.-.5*lift)+vec3(1.3,.44,.05)*pow(reach,6.)*.30;o=.62;')),front=new T.Mesh(shell,pane(T.FrontSide,'float sweep=exp(-pow((q.x-q.y*.35-fract(clock*.22+at.x*.1)*4.+1.)/.10,2.))*.10;c=vec3(1.5,.66,.13)*(.35+.65*reach)+vec3(2.9,.95,.12)*line+vec3(1.6,1.5,1.35)*(rim*.8+sweep);o=clamp(.05+.13*pow(reach,4.)+.62*line+.42*rim+sweep*.6,0.,.9);'));
      back.renderOrder=3;front.renderOrder=4;cube.add(back,front);
      for(const a of [-half,half])for(const b of [-half,half]){
        add(glow(tube,3.2,.82,.075),a,0,b,{on:cube});add(glow(tube,3.2,.82,.075),0,a,b,{on:cube,rz:Math.PI/2});add(glow(tube,3.2,.82,.075),a,b,0,{on:cube,rx:Math.PI/2});
        for(const c of [-half,half]){
          const metal={metalness:.62,roughness:.30,flatShading:true},s=Math.sign(c),off=c-s*arm*.5;
          add(solid(corner,0xc9ced4,metal),a,b,c,{on:cube});
          add(solid(post,0x828b95,metal),a,off,b,{on:cube});add(solid(post,0x828b95,metal),off,a,b,{on:cube,rz:Math.PI/2});add(solid(post,0x828b95,metal),a,b,off,{on:cube,rx:Math.PI/2});
        }
      }
      fuse(cube);
      // The mark keeps its face to whoever is looking and only sways, so it always reads the right way round.
      const mark=add(new T.Mesh(queryMark(),new T.ShaderMaterial({uniforms:{clock,mirror},
        vertexShader:`uniform float clock;varying vec3 face,ray;varying float lift;
          void main(){vec3 heart=(modelMatrix*vec4(0.,0.,0.,1.)).xyz,to=cameraPosition-heart;float a=atan(to.x,to.z)+.30*sin(clock*1.9+heart.x),c=cos(a),s=sin(a);
            mat3 turn=mat3(c,0.,-s, 0.,1.,0., s,0.,c);vec3 w=heart+turn*position;lift=position.y;face=normal;ray=normalize(transpose(turn)*(cameraPosition-w));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
        fragmentShader:`uniform float mirror;varying vec3 face,ray;varying float lift;
          void main(){vec3 n=normalize(face);float front=smoothstep(.80,.98,n.z),edge=smoothstep(.25,.6,n.z)*(1.-front),shine=pow(max(dot(reflect(-ray,n),normalize(vec3(-.35,.8,.5))),0.),14.);
            vec3 c=mix(vec3(.80,.225,.025)*(.70+.5*n.y),mix(vec3(1.75,1.12,.50),vec3(2.5,2.15,1.55),smoothstep(-.30,.30,lift)),front)+vec3(2.6,1.05,.20)*edge*(.62+.38*n.y)+vec3(2.4)*shine*(1.-front);
            gl_FragColor=vec4(c,mix(1.,.75,mirror));`+TONE})),0,1.02,0);
      mark.name='问号';
      // It hovers over a ring of light let into the tarmac, with a faint shaft rising from it.
      const beam=(geometry,body)=>{const m=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:{clock},
        vertexShader:'varying vec2 at;varying float turned;void main(){at=uv;vec4 q=modelViewMatrix*vec4(position,1.);turned=abs(dot(normalize(normalMatrix*normal),normalize(q.xyz)));gl_Position=projectionMatrix*q;}',fragmentShader:'uniform float clock;varying vec2 at;varying float turned;void main(){vec3 c;'+body+'gl_FragColor=vec4(c,1.);'+TONE}));m.renderOrder=3;return m;};
      const base=mesh.userData.base=new T.Group();mesh.add(base);base.name='光环';
      add(beam(new T.PlaneGeometry(2.6,2.6),`vec2 p=(at-.5)*2.6;float r=length(p),w=fwidth(r)*.8,turn=atan(p.y,p.x)/6.2831853*24.+clock*1.4;
        float ring=exp(-pow((r-.80)/(.026+w),2.))*.026/(.026+w)*1.7,dash=exp(-pow((r-.95)/(.018+w),2.))*.018/(.018+w)*smoothstep(.22,.30,abs(fract(turn)-.5));
        c=vec3(1.,.44,.08)*(1.25*ring+.8*dash+.17*exp(-pow(r/.70,2.)));`),0,.035,0,{on:base,rx:-Math.PI/2});
      add(beam(new T.CylinderGeometry(.80,.80,1.5,40,1,true),'c=vec3(1.,.44,.08)*.17*pow(1.-at.y,2.)*turned*turned;'),0,.78,0,{on:base});
    }else if(type==='disc'){
      const top=new T.Group();top.position.y=.62;top.rotation.x=.16;mesh.add(top);
      const turn=(points,n)=>new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),n);
      add(solid(turn([[.001,.145],[.13,.140],[.215,.115],[.265,.065],[.285,0],[.36,-.045],[.40,-.085],[.39,-.115],[.001,-.125]].reverse(),36),0x30363d,{metalness:.65,roughness:.28}),0,0,0,{on:top});
      add(glow(new T.TorusGeometry(.66,.042,12,64),4.6,.34,.05),0,0,0,{on:top,rx:Math.PI/2});add(solid(new T.TorusGeometry(.595,.022,8,64),0xc3c9cf,{metalness:.7,roughness:.24}),0,0,0,{on:top,rx:Math.PI/2});
      add(glow(new T.TorusGeometry(.200,.016,8,40),3.6,.55,.10),0,.128,0,{on:top,rx:Math.PI/2});
      // Swept vanes with a cut edge.
      const vane=new T.Shape();vane.moveTo(.27,-.085);vane.quadraticCurveTo(.46,-.13,.60,-.02);vane.lineTo(.60,.075);vane.quadraticCurveTo(.44,.02,.27,.095);
      const blade=new T.ExtrudeGeometry(vane,{depth:.016,bevelEnabled:true,bevelThickness:.007,bevelSize:.007,bevelSegments:1,curveSegments:8});
      for(let k=0;k<6;k++){const hub=new T.Group();hub.rotation.y=k*Math.PI/3;top.add(hub);add(solid(blade,0xaeb6bd,{metalness:.7,roughness:.24}),0,0,0,{on:hub,rx:-Math.PI/2+.30});}
      fuse(top);
    }else{
      // A channel marker that has come adrift.
      const paint={roughness:.34,metalness:.05};
      add(solid(new T.LatheGeometry([[.001,-.05],[.44,-.045],[.56,-.01],[.68,.075],[.735,.155],[.745,.24],[.735,.325],[.69,.395],[.60,.445],[.50,.475],[.40,.505],[.345,.545],[.30,.552],[.001,.555]].map(p=>new T.Vector2(...p)),44),0xc92c10,paint));
      add(solid(new T.LatheGeometry([[.742,.185],[.752,.195],[.752,.285],[.742,.295]].map(p=>new T.Vector2(...p)),44),0xece9de,{...paint,roughness:.5}));
      const steel={metalness:.55,roughness:.34};
      for(let k=0;k<4;k++){
        const a=k*Math.PI/2+.4,leg=add(solid(new T.CylinderGeometry(.022,.028,.98,10),0x4a5158,steel),Math.cos(a)*.235,.98,Math.sin(a)*.235);leg.rotation.set(Math.sin(a)*-.20,0,Math.cos(a)*.20);
        add(solid(new T.TorusGeometry(.070,.016,8,18,Math.PI),0x4a5158,steel),Math.cos(a+.78)*.56,.445,Math.sin(a+.78)*.56,{ry:-a-.78+Math.PI/2});
      }
      for(const [y,r] of [[.78,.29],[1.1,.225]])add(solid(new T.TorusGeometry(r,.016,8,36),0x4a5158,steel),0,y,0,{rx:Math.PI/2});
      add(solid(new T.LatheGeometry([[.001,-.055],[.155,-.055],[.172,-.035],[.172,.025],[.150,.05],[.001,.05]].map(p=>new T.Vector2(...p)),28),0x30363d,steel),0,1.44,0);
      add(glow(new T.SphereGeometry(.125,24,16),5.2,.36,.07),0,1.57,0);add(solid(new T.TorusGeometry(.130,.010,6,28),0x4a5158,steel),0,1.57,0,{rx:Math.PI/2});add(solid(new T.CylinderGeometry(.03,.06,.03,16),0x30363d,steel),0,1.70,0);fuse(mesh);
    }
    return mesh;
  }
  function place(model,p,y=0){
    model.position.set(p.x,p.y+y,p.z);model.rotation.y=p.heading;
  }
  // Every model has one kit it wears as a rival, so those shapes can be made ahead of time.
  const rivalKit=id=>cars.models.findIndex(m=>m.id===id)%2?'wing':'stock';
  const rivals=()=>cars.models.map(m=>[m.id,.5,rivalKit(m.id)]);
  class Course {
    constructor(canvas) {
      this.canvas=canvas;this.scene=new T.Scene();
      this.scene.background=new T.Color(0xbfdfe8);
      this.track=BayCircuit.create();
      this.camera=new T.PerspectiveCamera(59,1,.18,1600);
      this.pool={box:itemMesh('box'),disc:itemMesh('disc'),buoy:itemMesh('buoy')};
      this.objects=new Map();this.vehicles=[];this.crates=[];this.progress=0;
    }
    // The coast, in steps. Each yield is a place where the page can take its turn; a true one asks for it.
    *steps(){
      cars.prepare?.(rivals());
      // The finishing lens smooths its own edges; only a machine without it needs the canvas to do that.
      this.r=renderer(this.canvas,false,!window.BayLens.able());
      if(!this.r)return;
      const scene=this.scene,r=this.r,S=window.BayStorm;
      r.toneMappingExposure=1;
      this.lens=new window.BayLens.Lens(r);window.BayGauge?.ready();
      yield;yield* BayTerrain.adding(scene,this.track);this.progress=.12;
      yield;this.weather=yield* BayAtmosphere.adding(scene,this.track,r);
      yield;yield* BayRoad.adding(scene,this.track,r);this.progress=.25;
      yield;yield* BayLandmarks.adding(scene,this.track);this.progress=.35;
      this.beacon=BayLandmarks.beacon(this.track);
      yield;this.trackside=window.BayTrackside?yield* window.BayTrackside.adding(scene,this.track):null;this.progress=.45;
      yield;this.lamps=S.lampSpots(this.track);scene.add(...yield* S.raising(this.lamps));
      scene.add(new T.HemisphereLight(0x7f93b0,0x262b30,1.35));
      // What is left of the sunset rakes in low across the water.
      const sun=new T.DirectionalLight(0xd9a48c,.30);
      sun.position.set(72,34,-148);
      sun.castShadow=true;this.staticSun=sun;
      const shadow=sun.shadow,cam=shadow.camera;
      cam.left=cam.bottom=-140;cam.right=cam.top=140;cam.near=.5;cam.far=490;cam.updateProjectionMatrix();
      shadow.mapSize.setScalar(Math.min(r.capabilities.maxTextureSize,3072));
      shadow.bias=-.00024;shadow.normalBias=.045;
      scene.add(sun,sun.target);
      r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
      // The fixed land and architecture cast one cached map.
      r.shadowMap.autoUpdate=false;
      yield;
      yield* S.baking(scene,this.lamps,[...(BayLandmarks.bulbs||[]),...(this.trackside?.spots||[])].map(b=>S.lantern(b.slice(0,3),b[3],b[4],b[5],b[6])));
      yield;this.levels=yield* blocks(scene);
      yield;this.rain=S.rain();scene.add(this.rain);
      yield* S.puffing();
      this.plumes=new window.BayMotion.Plumes(S);scene.add(this.plumes.ring.sharp,this.plumes.shards);
      this.shadowDirty=true;this.progress=.6;yield;
      yield* this.rehearse();
    }
    // Wait for the driver to finish compiling, unless the race cannot wait any longer. On Windows this is most of the work.
    *drying(from,to){
      const until=performance.now()+45000;
      while(!this.urgent&&performance.now()<until){
        const all=(this.r.info.programs||[]).filter(p=>p.isReady),wet=all.filter(p=>!p.isReady()).length;
        this.progress=from+(to-from)*(1-wet/Math.max(1,all.length));
        if(!wet)return;
        yield true;
      }
    }
    // Hand everything to the graphics card before it is needed: shaders first, then meshes and textures a few at a time.
    *rehearse(){
      const r=this.r,scene=this.scene,cam=this.camera,s=this.track.sample(0),e=this.track.sample(20);
      cam.position.set(s.x,s.y+4,s.z);cam.lookAt(e.x,s.y,e.z);cam.updateMatrixWorld();
      // One car stays behind the scenes for good, so the car shaders are never thrown away between races.
      const stage=new T.Group();stage.position.set(0,-500,0);scene.add(stage);
      for(const m of Object.values(this.pool))stage.add(m.clone());
      const first=cars.models[0],beacon=roofMarker(0,1),strip=seatStrip(0,{model:first.id,kit:'stock'});
      window.BayStorm.relight(strip.userData.light);stage.add(beacon,strip);this.spare=this.car({model:first.id,paint:first.paint,kit:'stock'},.5,17);stage.add(this.spare);
      const aim=edges=>{if(!this.lens?.active)return r.setRenderTarget(null);if(!this.lens.frame)this.lens.prepare();if(edges!==undefined)this.lens.sample(edges);r.setRenderTarget(this.lens.frame);};
      // Everything is drawn with hardware edge samples and without, so changing between the two never stops a race.
      const samples=!this.lens?.active?[undefined]:this.lens.coarse?[0]:[4,0];
      const kept=[];scene.traverse(o=>{if(o.frustumCulled&&(o.isMesh||o.isPoints||o.isLine||o.isSprite)){kept.push(o);o.frustumCulled=false;}});
      try{
        // One finish at a time: each new shader costs a few milliseconds here and the driver builds it elsewhere.
        const finishes=new Map();
        scene.traverse(o=>{for(const m of [o.material].flat())if(m&&!finishes.has(m))finishes.set(m,o);});
        let began=performance.now();
        for(const o of new Set(finishes.values())){
          if(performance.now()-began>10){yield true;began=performance.now();}
          const nested=o.children;o.children=[];
          try{aim();r.compile(o,cam,scene);}finally{o.children=nested;r.setRenderTarget(null);}
        }
        yield true;
        this.lens.compile(this.plumes.scene,cam);yield true;
        yield* this.drying(.62,.88);
        const drawn=[];scene.traverse(o=>{if((o.isMesh||o.isPoints||o.isLine||o.isSprite)&&o.visible)drawn.push(o);});
        for(const o of drawn)o.layers.disable(0);
        for(const edges of samples)for(let i=0,weight=0;i<drawn.length;i++){
          drawn[i].layers.enable(0);weight+=1+(drawn[i].geometry?.attributes.position?.count||0)/2500;
          if(weight<24&&i<drawn.length-1)continue;
          weight=0;aim(edges);r.shadowMap.needsUpdate=false;r.render(scene,cam);r.setRenderTarget(null);
          for(const o of drawn)o.layers.disable(0);
          yield true;
        }
        for(const o of drawn)o.layers.enable(0);
        aim();r.shadowMap.needsUpdate=true;r.render(scene,cam);this.shadowDirty=false;r.setRenderTarget(null);yield true;
        this.lens.render(scene,this.plumes,cam,{seat:0,panels:1,dt:0,beacon:this.beacon,drops:.7});this.lens.cut();
        if(!this.urgent&&!this.lens.known){
          yield true;r.setPixelRatio(1);r.setSize(1220,820,false);
          this.lens.gauge(()=>this.lens.render(scene,this.plumes,cam,{seat:0,panels:1,dt:.016,beacon:this.beacon,drops:.7}));
        }
      }catch(e){}
      r.setRenderTarget(null);
      for(const o of kept)o.frustumCulled=true;
      stage.removeFromParent();
      yield true;
      // Shape the rivals and leave their bodies on the graphics card.
      scene.add(stage);stage.clear();stage.add(this.spare);
      const eye=new T.PerspectiveCamera(50,1,.1,60);eye.position.set(0,-497,9);eye.lookAt(0,-500,0);eye.updateMatrixWorld();
      const field=[];
      for(const [id,quality,kit] of rivals()){
        yield true;const g=this.car({model:id,paint:cars.models[0].paint,kit},quality,1);if(g.userData.far)g.userData.far.visible=true;
        // One axle turns as it does at speed, with smeared rubber and blurred spokes, so that is ready too.
        for(const w of g.userData.wheels)if(w.axle)w.mesh.traverse(o=>{if(o.name==='tyre')o.material=g.userData.spec.materials.smear;if(o.name==='whirl')o.visible=true;});
        stage.add(g);field.push(g);yield true;
        try{aim();r.compile(g,eye,scene);}catch(e){}
        r.setRenderTarget(null);
      }
      yield* this.drying(.92,.97);
      this.spare.visible=false;for(const g of field)g.visible=false;
      for(const g of field){
        for(const edges of samples){
          yield true;g.visible=true;
          try{aim(edges);r.shadowMap.needsUpdate=false;r.render(scene,eye);}catch(e){}
          r.setRenderTarget(null);g.visible=false;
        }
      }
      // Shaders outlive the cars they were made for. Without this the glass of a rival is built again in the middle of a race.
      for(const p of r.info.programs||[])p.usedTimes++;
      for(const g of field)release(g);
      this.spare.visible=true;stage.removeFromParent();
      this.progress=1;
    }
    // Finish the coast now, whatever is left of it.
    prepare(){
      if(this.built)return;
      this.urgent=true;this.work||=this.steps();
      while(!this.work.next().done);
      this.built=true;
    }
    // Work on it for a moment longer. True once there is nothing left to do.
    push(ms){
      const until=performance.now()+ms;this.work||=this.steps();
      while(!this.built&&performance.now()<until)if(this.work.next().done)this.built=true;
      return !!this.built;
    }
    // Build the coast ahead of time in idle moments, so pressing start does not freeze the page.
    ahead(idle,hold=()=>false,still=()=>false){
      const turn=deadline=>{
        if(this.built)return;
        this.work||=this.steps();
        // A slice as long as this frame can spare, so the car on the turntable never stumbles; more while nothing moves.
        const until=performance.now()+Math.max(still()?14:4,Math.min(10,deadline?.timeRemaining?.()??7));
        while(!hold()){
          const {done,value}=this.work.next();
          if(done){this.built=true;return;}
          if(value||performance.now()>until)break;
        }
        idle(turn,{timeout:still()?50:900});
      };
      idle(turn,{timeout:4000});
    }
    // One race car, ready for the night.
    car(build,quality,number){
      const g=cars.create(build.model,build.paint,build.kit,quality,number,'race');
      if(cars.distant&&(quality<1||this.count>1)){
        g.userData.near=[...g.children];
        const far=g.userData.far=cars.distant(build.model,quality,build.kit,g.userData.spec.materials);far.visible=false;g.add(far);
      }
      g.traverse(obj=>{if(obj.isMesh){obj.castShadow=false;window.BayStorm.relight(obj.material);}});
      for(const m of Object.values(g.userData.spec?.materials||{}))window.BayStorm.relight(m);
      return g;
    }
    start(race,config,builds=[]){
      this.prepare();
      for(const v of this.vehicles)release(v);
      for(const m of [...this.crates,...this.objects.values()])m.removeFromParent();
      this.objects.clear();this.crates=[];
      this.count=Math.min(4,race.playerCount||1,race.cars.length);
      const setup=race.cars.map((car,i)=>{
        const fallback=cars.models[i%cars.models.length];
        if(i<this.count)return {...config,...(builds[i]||(i?{model:fallback.id,paint:fallback.paint,kit:'stock'}:{}))};
        return null;
      });
      const field=rivalModels(setup.slice(0,this.count).map(b=>b.model),setup.length-this.count);
      field.forEach((m,i)=>{setup[this.count+i]={model:m.id,paint:null,kit:rivalKit(m.id)};});
      const coats=rivalPaints(setup.slice(0,this.count).map(b=>b.paint));setup.slice(this.count).forEach((b,i)=>{b.paint=coats[i%coats.length];});
      const models=setup.map(b=>cars.models.find(m=>m.id===b.model)||cars.models[0]);
      this.makes=models.map(m=>m.make);
      this.paints=setup.map((b,i)=>(cars.paints.find(p=>p.id===b.paint)||cars.paints.find(p=>p.id===models[i].paint)).color);
      this.rivalColors=this.paints.slice(1);
      this.cameras=Array.from({length:this.count},(_,i)=>i?this.camera.clone():this.camera);
      this.rigs=[];
      if(this.r)this.r.setPixelRatio(Math.min(devicePixelRatio||1,this.count>1?1:1.3));
      this.vehicles=this.r?setup.map((b,i)=>{
        const g=this.car(b,i<this.count?detail(this.count):.5,i<this.count?undefined:[17,24,36,48,71][(i-this.count)%5]);
        if(i<this.count){
          const seatId=race.seatIds?.[i]??i;
          const height=new T.Box3().setFromObject(g).max.y;
          g.userData.marker=roofMarker(seatId,height);g.add(g.userData.marker);
          const strip=seatStrip(seatId,b);window.BayStorm.relight(strip.userData.light);g.userData.strip=strip.userData.light;g.userData.seatLight=seatLights[seatId];g.add(strip);
        }
        g.userData.paint=this.paints[i];this.scene.add(g);this.girth(g);return g;
      }):[];
      this.chassis=race.cars.map((_,i)=>new window.BayMotion.Chassis(i+1));
      this.callouts=[];this.plumes?.reset();this.lens?.begin();window.CarParts.wet.race.value=.8;
      this.crates=race.boxes.map(b=>{
        const mesh=this.pool.box.clone();this.scene.add(mesh);place(mesh,this.track.sample(b.d,b.lane));return mesh;
      });
      this.perf=null;this.lastDraw=0;this.lastSim=undefined;this.after=0;this.cuts=[];this.elbows=null;
      this.draw(race);
    }
    // Slow GPUs (older iPads, integrated laptops) drop render resolution in steps
    // instead of stuttering. It never steps back up within a session to avoid oscillation.
    adapt(dt,now){
      if(!this.r?.setPixelRatio)return;
      const s=this.perf||(this.perf={sum:0,n:0,since:now});
      s.sum+=dt;s.n++;
      if(now-s.since<2000)return;
      const avg=s.sum/s.n,ratio=this.r.getPixelRatio();
      this.perf={sum:0,n:0,since:now};
      const floor=this.count>1?.72:1;
      if(avg>.024&&ratio>floor){this.r.setPixelRatio(Math.max(floor,ratio-.2));sizeCanvas(this.r,this.canvas,null);}
    }
    // Chase camera: low and close, with lateral lag, pull-back, field of view and roll easing toward their targets.
    chase(p,d,lane,dt,cars=[],seat=0,cam=this.camera){
      const fast=Math.min(1,p.speed/52),boost=p.boost>0?1:0;
      const aspect=cam.aspect||1.6;
      const portrait=aspect<1;
      const back=(portrait?7.2:5.7)+fast*.75+boost*.6;
      // Crane up when a rival tucks in between the camera and the player's car.
      const blocked=cars.some(c=>c!==p&&c.d<d-.8&&c.d>d-back-1.5&&Math.abs(c.lane-lane)<2.7);
      const body=this.chassis?.[seat];
      // Air off a car running alongside rocks the picture.
      const wash=cars.reduce((most,c)=>c===p?most:Math.max(most,(1-Math.abs(c.d-d)/6.5)*(1-Math.abs(c.lane-lane)/4.4)*(Math.abs(c.d-d)<6.5&&Math.abs(c.lane-lane)<4.4?1:0)),0);
      const target={
        lane:lane*.88,
        rush:boost,
        back:back+T.MathUtils.clamp((body?.accel||0)*.022,-.42,.42),
        rise:portrait?3.3:2.12,
        dip:0,
        fov:56+fast*6+boost*6,
        roll:-p.steer*(.010+.028*fast),
        shake:Math.max(p.edgeLoad>.15?p.edgeLoad*fast:0,boost*.3,wash*fast*.12,(p.impact||0)*1.2)
      };
      // Narrow screens keep at least ~62° horizontally so the road ahead stays in view.
      const minH=portrait?58:62;
      const needV=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(minH/2))/aspect));
      target.fov=Math.min(98,Math.max(target.fov,needV));
      this.rigs||=[];
      const rig=this.rigs[seat]||(this.rigs[seat]={...target});
      const k=rate=>1-Math.exp(-rate*dt);
      // Eased twice over: the crane starts and stops gently instead of setting off at full speed.
      rig.crowd=(rig.crowd||0)+((blocked?1:0)-(rig.crowd||0))*k(4);
      target.back+=rig.crowd*1.35;target.rise+=rig.crowd*.95;target.dip=rig.crowd*.55;
      rig.lane+=(target.lane-rig.lane)*k(5.2);
      rig.back+=(target.back-rig.back)*k(3.4);
      rig.rise+=(target.rise-rig.rise)*k(4);
      rig.dip+=(target.dip-rig.dip)*k(4);
      rig.fov+=(target.fov-rig.fov)*k(boost?5:2.4);
      rig.rush+=(target.rush-rig.rush)*k(boost?7:3);
      rig.roll+=(target.roll-rig.roll)*k(5);
      rig.shake+=(target.shake-rig.shake)*k(10);
      // A knock throws the operator: sideways and into a lean for a shunt, forward for a shove.
      const hit=(p.impact||0)-(rig.knock||0);rig.knock=p.impact||0;
      rig.sway||=[0,0,0,0];
      const s=rig.sway;
      if(hit>.10){s[1]-=(p.impactSide||0)*(hit-.06)*5;s[3]+=(p.impactFore||0)*(hit-.06)*4;}
      for(let left=Math.min(dt,.1);left>1e-6;left-=.012){
        const h=Math.min(left,.012);
        for(const n of [0,2]){s[n+1]-=(s[n]*150+s[n+1]*19)*h;s[n]+=s[n+1]*h;}
      }
      Course.prototype.follow.call(this,rig,d,lane,dt);
      return rig;
    }
    // Where the operator rides. A shove changes the car's speed within one step; the operator has weight and catches up over the
    // next half second. He turns with the road ahead of the car at his own pace, so the car keeps its place in the picture through a bend.
    follow(rig,d,lane,dt){
      const track=this.track,car=track.sample(d,lane),ahead=track.sample(d+10,lane),turn=Math.atan2(car.x-ahead.x,car.z-ahead.z);
      const run=d-rig.at;
      if(rig.at===undefined||Math.abs(run)>12){Object.assign(rig,{at:d,pace:0,slack:0,turn,swing:0});return;}
      rig.at=d;
      if(dt<=0)return;
      const speed=run/dt;
      if(!rig.pace)rig.pace=speed;
      let off=Math.atan2(Math.sin(turn-rig.turn),Math.cos(turn-rig.turn));
      for(let left=Math.min(dt,.25);left>1e-6;left-=.008){
        const h=Math.min(left,.008);
        rig.pace+=(rig.slack*49+(speed-rig.pace)*14)*h;rig.slack+=(speed-rig.pace)*h;
        rig.swing+=(off*144-rig.swing*24)*h;rig.turn+=rig.swing*h;off-=rig.swing*h;
      }
      rig.slack=T.MathUtils.clamp(rig.slack,-1.1,1.1);
    }
    // The race is over for a car at the line, not for the cameras: it runs on and falls into parade order.
    rollOn(car,i,since){
      const exit=car.exitSpeed||0;
      if(!exit||since<0)return car;
      const fade=Math.exp(-since/2.6),cruise=Math.min(exit,25),slot=[-1.2,1.2,-3.6,3.6,-5.9,5.9][i],settle=1-Math.exp(-since/1.7);
      return {...car,d:car.d+cruise*since+(exit-cruise)*2.6*(1-fade),speed:cruise+(exit-cruise)*fade,lane:car.lane+(slot-car.lane)*settle,steer:0,rolling:true,boost:0};
    }
    // Television shots, in polar form about the car: angle off the nose, distance, height, what to look at and the lens.
    shot(race,i,car,simTime){
      if(window.MotionFilm?.reduced||!this.lens)return null;
      const S=T.MathUtils.smootherstep;
      if(race.phase==='countdown'&&race.countdown<=3){
        const t=3+simTime;
        if(this.count>1)return {turn:Math.PI,far:13,high:6.2,aim:0,fov:44,mix:S(t,0,2.3),cut:0};
        if(t<1.05)return {turn:.50+.22*t,far:6.9-.8*t,high:.62+.05*t,aim:0,fov:36,mix:0,cut:1};
        return {turn:2.12,far:4.5,high:.52,aim:0,fov:46,mix:S(t,1.05,2.5),cut:2};
      }
      const since=car.rolling?simTime-car.finishTime:0;
      if(since>1.15)return {turn:(car.lane>0?-1:1)*(.50+.02*Math.min(since,14)),far:8-.9*S(since,1.15,6),high:.78+.25*S(since,1.15,9),aim:0,fov:38,mix:0,cut:3,side:this.count===1&&(this.camera.aspect||1)>1.2?1:0,low:this.count===1&&(this.camera.aspect||1)<.9?1.9:0};
      return null;
    }
    // Lamps, brake lights and headlights as the shaders see them.
    illuminate(race,simTime=race.time){
      const {air,traffic}=window.BayStorm,v=new T.Vector3();
      for(let i=0;i<window.BayStorm.CARS;i++){
        const mesh=this.vehicles[i],car=race.cars[i],on=!!mesh&&(i<this.count||car.finishTime==null||car.rolling),spec=mesh?.userData.spec,{tail,beam,dir}=traffic[i];
        if(!on){tail.set(0,-99,0,0);beam.set(0,-99,0,0);air.carPos.value[i].set(0,0,0,0);air.seatGlow.value[i].set(0,0,0);continue;}
        const h=mesh.rotation.y,body=this.chassis[i];
        air.carPos.value[i].set(mesh.position.x,mesh.position.z,-Math.sin(h),-Math.cos(h));
        mesh.updateMatrixWorld();
        v.fromArray(spec?.tails?.[0]||[0,.4,2.3]).applyMatrix4(mesh.matrixWorld);
        // Rain lights blink at speed in spray and burn steadily under braking.
        const blink=(Math.sin(simTime*25+i)>-.2?1:.25)*.62,level=Math.max(blink,body.brake*1.5);
        tail.set(v.x,v.y,v.z,level);
        const lamp=spec?.materials?.taillight;if(lamp)lamp.color.setScalar(2.2+level*4.6);
        // The seat light swells under boost and for a moment after a knock.
        if(mesh.userData.strip){
          const lift=1+(race.cars[i].boost>0?.9:0)+Math.min(1,(race.cars[i].impact||0)*1.5);
          mesh.userData.strip.color.copy(mesh.userData.seatLight).multiplyScalar(3.4*lift);
          air.seatGlow.value[i].set(mesh.userData.seatLight.r,mesh.userData.seatLight.g,mesh.userData.seatLight.b).multiplyScalar(.50+.42*lift);
        }else air.seatGlow.value[i].set(0,0,0);
        v.fromArray(spec?.lamps?.[0]||[0,.3,-2.3]);v.x=0;v.applyMatrix4(mesh.matrixWorld);
        beam.set(v.x,v.y,v.z,i<this.count?7:9);
        dir.set(-Math.sin(h),-.035,-Math.cos(h)).normalize();
      }
    }
    // How far a car's bodywork runs ahead of its middle, behind it and to each side.
    girth(mesh){
      const data=mesh?.userData;
      if(!data)return [2.4,2.4,.95];
      if(!data.girth){
        const at=mesh.position.clone(),turn=mesh.rotation.clone(),tag=data.marker,far=data.far,hung=[tag,far].filter(Boolean);
        for(const m of hung)m.removeFromParent();
        mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(mesh);
        for(const m of hung)mesh.add(m);
        mesh.position.copy(at);mesh.rotation.copy(turn);mesh.updateMatrixWorld(true);
        data.girth=box.isEmpty()?[2.4,2.4,.95]:[-box.min.z,box.max.z,Math.max(box.max.x,-box.min.x)];
      }
      return data.girth;
    }
    // Contact is settled on a box a little smaller than the bodywork, so cars in touch are drawn just clear of each other
    // and spring apart after a knock.
    elbow(cars,poses,dt){
      const L=this.track.length,want=cars.map(()=>[0,0]);
      const now=this.elbows||=cars.map(()=>({x:0,z:0,vx:0,vz:0,kx:0,kz:0,hit:0}));
      for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
        const dz=((poses[j].d-poses[i].d+L*.5)%L+L)%L-L*.5,dx=poses[j].lane-poses[i].lane;
        if(Math.abs(dz)>5.6||Math.abs(dx)>2.6)continue;
        const a=this.girth(this.vehicles[i]),b=this.girth(this.vehicles[j]),yaw=Math.abs(this.chassis[i].yaw)+Math.abs(this.chassis[j].yaw);
        const deep=(dz>0?a[0]+b[1]:a[1]+b[0])+.10-Math.abs(dz),wide=a[2]+b[2]+.10+Math.min(.45,yaw*1.5)-Math.abs(dx);
        if(deep<=0||wide<=0)continue;
        // Part along whichever way is shorter, blending where the two are close.
        const side=T.MathUtils.smoothstep(deep-wide,-.45,.45),aside=wide*Math.min(1,side*1.7)*.5,ahead=deep*Math.min(1,(1-side)*1.7)*.5;
        want[i][0]-=Math.sign(dx)*aside;want[j][0]+=Math.sign(dx)*aside;want[i][1]-=Math.sign(dz)*ahead;want[j][1]+=Math.sign(dz)*ahead;
      }
      return now.map((e,i)=>{
        const c=cars[i],hit=(c.impact||0)-e.hit;e.hit=c.impact||0;
        if(hit>.04){e.kz+=(c.impactFore||0)*hit*8.5;e.kx+=(c.impactSide||0)*hit*3.4;}
        for(const [n,axis] of [[0,'x'],[1,'z']]){
          const push=want[i][n]-e[axis];e[axis]+=push*(1-Math.exp(-dt*(Math.abs(want[i][n])>Math.abs(e[axis])?48:7)));
          for(let left=Math.min(dt,.1);left>1e-6;left-=.012){const h=Math.min(left,.012);e['k'+axis]-=(e['v'+axis]*70+e['k'+axis]*11)*h;e['v'+axis]+=e['k'+axis]*h;}
        }
        return [e.x+e.vx,e.z+e.vz];
      });
    }
    // After the flag: keep the film rolling behind the results.
    epilogue(race,dt){
      this.after=(this.after||0)+dt;this.draw(race);
    }
    draw(race,alpha=1,prev=null) {
      const track=this.track,w=this.canvas.clientWidth,h=this.canvas.clientHeight;
      if(!w||!h)return;
      const count=this.count||1;
      if(this.lens?.active){const ratio=this.lens.ratio(w,h,count);if(Math.abs(ratio-this.r.getPixelRatio())>.01)this.r.setPixelRatio(ratio);}
      sizeCanvas(this.r,this.canvas,count===1?this.camera:null);
      const panels=views(count,w,h);
      // The weather runs through the countdown and on after the flag; the race clock does neither.
      const simTime=race.time-(race.phase==='countdown'?race.countdown||0:0)+(race.phase==='finished'?this.after||0:0)-(prev&&alpha<1?(1-alpha)/60:0);
      const cast=this.lens&&race.cars.some(c=>c.finishTime!=null)?race.cars.map((c,i)=>c.finishTime!=null?this.rollOn(c,i,simTime-c.finishTime):c):race.cars;
      const poses=cast.map((c,i)=>{
        const o=prev?.[i];
        if(!o||alpha>=1||c.rolling)return c;
        return {d:o.d+(c.d-o.d)*alpha,lane:o.lane+(c.lane-o.lane)*alpha,steer:o.steer+(c.steer-o.steer)*alpha};
      });
      if(!this.r){
        const ctx=this.canvas.getContext('2d');
        if(count===3){const blank=views(4,w,h)[3];ctx.fillStyle='#000';ctx.fillRect(blank.x,blank.y,blank.w,blank.h);}
        panels.forEach((panel,i)=>this.topDown(race,poses,i,panel));
        return;
      }
      if(typeof performance!=='undefined'){
        const now=performance.now();
        if(this.lastDraw&&!this.lens?.active)Course.prototype.adapt.call(this,Math.min(.25,(now-this.lastDraw)/1000),now);
        this.lastDraw=now;
      }
      // Camera easing follows interpolated race time: deterministic, frozen while paused,
      // and in step with the blended car positions on high-refresh screens.
      const dt=this.lastSim===undefined?1:Math.max(0,Math.min(.25,simTime-this.lastSim));this.lastSim=simTime;
      // Physics runs at a fixed 60 Hz; blend the last two steps so 90/120/144 Hz screens move smoothly.
      const room=this.chassis?this.elbow(cast,poses,dt):null;
      poses.forEach((c,i)=>{
        const mesh=this.vehicles[i],f=track.sample(c.d+(room?.[i][1]||0),c.lane+(room?.[i][0]||0)),body=this.chassis?.[i];
        const slope=(track.sample(c.d+1,c.lane).y-track.sample(c.d-1,c.lane).y)*.5;
        if(!body){place(mesh,f,.014);mesh.rotation.y-=c.steer*.13;return;}
        const a=track.sample(c.d-2).heading,b=track.sample(c.d+2).heading;
        body.step(cast[i],Math.min(.1,dt),Math.atan2(Math.sin(b-a),Math.cos(b-a))/4,simTime);body.pose(mesh,f,slope);
      });
      const show=cast===race.cars?race:Object.create(race,{cars:{value:cast}});
      if(this.lamps)this.illuminate(show,simTime);
      this.trackside?.update(race,this);
      const calm=window.MotionFilm?.reduced;
      this.plumes?.update(simTime,cast,this.vehicles,count,this.vehicles[0]?.position,(calm?.5:1)*(this.lens?.active?this.lens.spec.spray:.4)/(count>2?1.6:1));
      this.crates.forEach((m,i)=>{m.visible=race.time>=race.boxes[i].next&&race.phase!=='finished';m.rotation.y=simTime*1.6+i*.5;const lift=Math.sin(simTime*3+i)*.09,base=m.children.find(o=>o.name==='光环');m.position.y=track.sample(race.boxes[i].d).y+lift;if(base)base.position.y=-lift;});
      const alive=new Set();
      race.objects.forEach(o=>{
        alive.add(o.id);
        if(!this.objects.has(o.id)){
          const m=this.pool[o.type].clone();this.scene.add(m);this.objects.set(o.id,m);
        }
        const m=this.objects.get(o.id);place(m,track.sample(o.d,o.lane));
        if(o.type==='disc')m.rotation.y=simTime*8;
      });
      for(const [id,m] of this.objects)if(!alive.has(id)){m.removeFromParent();this.objects.delete(id);}
      const r=this.r;
      if(count>1){
        // Clear before splitting so a rotated/resized 3-player canvas cannot retain pixels in its unused cell.
        if(count===3){r.setScissorTest(false);r.setClearColor(0x000000,1);r.clear();}
        r.setScissorTest(true);
      }
      panels.forEach((panel,i)=>{
        const cam=this.cameras?.[i]||this.camera,p=cast[i],pose=poses[i];
        const aspect=panel.w/panel.h;
        if(cam.aspect!==aspect){cam.aspect=aspect;cam.updateProjectionMatrix();}
        const rig=Course.prototype.chase.call(this,p,pose.d,pose.lane,dt,cast,i,cam);
        const here=pose.d-rig.slack,car=track.sample(here,pose.lane),fx=-Math.sin(rig.turn),fz=-Math.cos(rig.turn);
        const at=(along,across,y)=>({x:car.x+fx*along-fz*across,y,z:car.z+fz*along+fx*across});
        const focus=at(10,-pose.lane*.28,track.sample(here+10).y),mount=at(-rig.back,rig.lane-pose.lane,track.sample(here-rig.back).y);
        const t=simTime,shake=rig.shake*.045,ride=.010*Math.min(1,p.speed/45),head=rig.turn,[push,,lunge]=rig.sway;
        cam.position.set(mount.x+Math.sin(t*41)*shake+Math.cos(head)*push-Math.sin(head)*lunge,mount.y+rig.rise+Math.sin(t*53+1.3)*shake+Math.sin(t*17.3)*ride,mount.z+Math.sin(t*37+.7)*shake-Math.sin(head)*push-Math.cos(head)*lunge);
        const eyes=new T.Vector3(focus.x,focus.y+.98-rig.dip,focus.z);
        let lean=rig.roll-push*.05,fov=rig.fov;
        const shot=this.lens?Course.prototype.shot.call(this,race,i,p,simTime):null;
        if(shot){
          const car=this.vehicles[i].position,h=track.sample(pose.d).heading,near=1-shot.mix;
          const dx=cam.position.x-car.x,dz=cam.position.z-car.z,along=-dx*Math.sin(h)-dz*Math.cos(h),across=dx*Math.cos(h)-dz*Math.sin(h);
          const turn=T.MathUtils.lerp(Math.atan2(across,along)+(across<0?Math.PI*2:0),shot.turn,near),far=T.MathUtils.lerp(Math.hypot(along,across),shot.far,near);
          const f=Math.cos(turn)*far,r=Math.sin(turn)*far;
          cam.position.set(car.x-Math.sin(h)*f+Math.cos(h)*r,T.MathUtils.lerp(cam.position.y,car.y+shot.high,near),car.z-Math.cos(h)*f-Math.sin(h)*r);
          const heart=new T.Vector3(car.x,car.y+.52,car.z);
          if(shot.side){const view=heart.clone().sub(cam.position).setY(0).normalize();heart.x+=view.z*1.05;heart.z-=view.x*1.05;}
          heart.y-=shot.low||0;
          eyes.lerp(heart,near*near);lean*=shot.mix;fov=T.MathUtils.lerp(fov,cam.aspect<1?shot.fov*1.5:shot.fov,near);
        }
        const take=shot?.cut||0,last=(this.cuts||=[])[i];
        if(take&&last!==undefined&&take!==last)this.lens.cut();
        // The hero shot after the flag: whoever rolls just ahead would stand between the lens and the winner.
        if(take===3&&last!==3)(this.aside||=[])[i]=poses.map((o,j)=>j!==i&&o.d-pose.d>-2.5&&o.d-pose.d<15);
        this.cuts[i]=take;
        cam.lookAt(eyes);
        if(Math.abs(lean)>1e-4)cam.rotateZ(lean);
        if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;cam.updateProjectionMatrix();}
        Course.prototype.expose.call(this,race,i,cam,pose,panel,dt,simTime,count,h);
      });
      if(count>1){r.setScissorTest(false);r.setViewport(0,0,w,h);}
    }
    // How much a driver needs pointing to their own car: at the lights, in a pack, after a knock.
    callout(race,i,dt){
      const p=race.cars[i],state=(this.callouts||=[])[i]||={level:1,hold:0};
      const close=race.cars.some((c,j)=>j!==i&&c.finishTime==null&&Math.abs(c.d-p.d)<8.5&&Math.abs(c.lane-p.lane)<4.6);
      if(race.phase==='countdown'||race.time<3||p.stun>0||(p.impact||0)>.2)state.hold=1.3;
      else if(close)state.hold=Math.max(state.hold,.5);
      state.hold=Math.max(0,state.hold-dt);
      state.level+=((state.hold?1:0)-state.level)*(1-Math.exp(-dt*(state.hold?9:3)));
      return state.level;
    }
    // Draw one seat's picture: tags, weather and the lens that finishes it.
    expose(race,i,cam,pose,panel,dt,simTime,count,h){
      const r=this.r,track=this.track;
      // The far model takes over once a car is small in the picture actually drawn, so little pictures switch sooner.
      const reach=20*Math.max(.45,Math.min(1.1,(this.lens?.active&&this.lens.frame?.height||panel.h)/900));
      for(let j=0;j<this.vehicles.length;j++){
        const car=this.vehicles[j],hero=this.cuts?.[i]===3&&this.aside?.[i];
        // Nor may a later finisher roll through the lens.
        if(hero&&j!==i&&cam.position.distanceTo(car.position)<6.4)hero[j]=true;
        car.visible=j===i||(race.cars[j].finishTime==null||!!(this.lens&&race.cars[j].exitSpeed))&&!(hero&&hero[j]);
        const tag=car.userData.marker,distance=cam.position.distanceTo(car.position),{near,far}=car.userData;
        if(far){const away=j!==i&&distance*cam.fov/56>(far.visible?reach:reach*1.075);if(far.visible!==away){far.visible=away;for(const part of near)part.visible=!away;}}
        if(!tag)continue;
        const level=i===j?Course.prototype.callout.call(this,race,i,dt):.9;
        tag.visible=(i===j?level>.02:distance<65)&&this.cuts?.[i]!==3;tag.material.opacity=level;
        const pixelWidth=i===j?Math.max(40,Math.min(72,panel.h*.078)):32;
        const width=Math.min(i===j?2.45:1.5,pixelWidth*distance*2*Math.tan(cam.fov*Math.PI/360)/panel.h);
        tag.scale.set(width,width*.75,1);
      }
      for(const l of this.levels||[]){const close=cam.position.distanceTo(l.at)-l.reach<30;l.near.visible=close;l.far.visible=!close;}
      for(const m of this.crates)if(m.visible){const far=cam.position.distanceToSquared(m.position);m.visible=far<4e4&&far>34;}
      const ratio=r.getPixelRatio();
      this.weather.update(simTime,cam,panel.h*ratio);
      if(this.shadowDirty || !this.staticSun.shadow.map){
        r.shadowMap.needsUpdate=true;this.shadowDirty=false;
      }
      const bottom=h-panel.y-panel.h;
      if(count>1){r.setViewport(panel.x,bottom,panel.w,panel.h);r.setScissor(panel.x,bottom,panel.w,panel.h);}
      if(!this.lens){r.render(this.scene,cam);return;}
      const S=window.BayStorm,ahead=track.sample(pose.d+16);
      S.air.most.value=this.lens.heed;S.aim(this.lamps,ahead.x,ahead.y,ahead.z);S.queue(this.vehicles[i].position.x,this.vehicles[i].position.z);S.air.own.value=i;
      const eyes=this.eyes||(this.eyes=[]),eye=eyes[i]||(eyes[i]={at:cam.position.clone(),drift:new T.Vector3()});
      if(dt>0){eye.drift.subVectors(cam.position,eye.at).divideScalar(dt);if(eye.drift.length()>120)eye.drift.set(0,0,0);eye.at.copy(cam.position);}
      this.rain.material.uniforms.travel.value.copy(eye.drift);this.plumes.uniforms.travel.value.copy(eye.drift);
      const tilt=d=>{const f=track.sample(d),s=(track.sample(d+2).y-track.sample(d-2).y)/4;return new T.Vector3(Math.sin(f.heading)*s,1,Math.cos(f.heading)*s).normalize();};
      const turn=simTime*.42;this.beacon.dir.set(Math.cos(turn),-.012,Math.sin(turn)).normalize();
      this.lens.render(this.scene,this.plumes,cam,{seat:i,panels:count,last:i===count-1,dt,near:count===1&&this.cuts?.[i]>0,beacon:this.beacon,drops:count===1?.7:0,rush:this.cuts?.[i]?0:this.rigs?.[i]?.rush||0,
        up:[tilt(pose.d+4),tilt(pose.d+60)],view:count>1?{x:panel.x*ratio,y:bottom*ratio,w:panel.w*ratio,h:panel.h*ratio}:null});
    }
    topDown(race,poses,seat,panel){
      const ctx=this.canvas.getContext('2d'),{w,h}=panel;
      const hero=poses[seat],p=this.track.sample(hero.d,hero.lane),scale=Math.max(2.3,Math.min(w,h)/58);
      ctx.save();ctx.beginPath();ctx.rect(panel.x,panel.y,w,h);ctx.clip();ctx.translate(panel.x,panel.y);
      ctx.fillStyle='#559c98';ctx.fillRect(0,0,w,h);
      ctx.translate(w/2,h*.71);ctx.scale(scale,scale);ctx.rotate(p.heading);ctx.translate(-p.x,-p.z);
      ctx.lineJoin='round';ctx.beginPath();this.track.mapPoints.forEach((a,i)=>i?ctx.lineTo(a.x,a.z):ctx.moveTo(a.x,a.z));ctx.closePath();
      for(const [color,width] of [['#f4d2a2',18],['#c55f4a',15.8],['#465761',14.5]]){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      for(const b of race.boxes)if(race.time>=b.next){const f=this.track.sample(b.d,b.lane);ctx.fillStyle='#ffb73f';ctx.fillRect(f.x-.8,f.z-.8,1.6,1.6);}
      race.objects.forEach(o=>{const f=this.track.sample(o.d,o.lane);ctx.fillStyle='#ff703f';ctx.beginPath();ctx.arc(f.x,f.z,.8,0,Math.PI*2);ctx.fill();});
      const drawCar=i=>{
        const v=poses[i],f=this.track.sample(v.d,v.lane);
        ctx.save();ctx.translate(f.x,f.z);ctx.rotate(-f.heading+v.steer*.13);
        if(i<this.count)mapPlayer(ctx,scale,this.paints[i],this.makes[i],race.seatIds?.[i]??i,i===seat);
        else{
          ctx.fillStyle=this.paints[i];
          ctx.fillRect(-1.05,-2.15,2.1,4.3);ctx.fillStyle='#123141';ctx.fillRect(-.78,-1,1.56,1.25);
        }
        ctx.restore();
      };
      for(let i=poses.length-1;i>=0;i--)if(i!==seat&&race.cars[i].finishTime==null)drawCar(i);
      drawCar(seat);
      ctx.restore();
    }
  }
  const mapBounds=new WeakMap(),mapSheets=new WeakMap(),mapDots=new Map();
  // Arcs, outlines and lettering are drawn once; the race only stamps them.
  function mapDot(k,color,number,own){
    const key=[k,color,number,own].join();
    let print=mapDots.get(key);
    if(!print){
      const r=own?11:number?9:6,size=Math.ceil((r+3)*k)*2;
      print=document.createElement('canvas');print.width=print.height=size;
      const c=print.getContext('2d');c.setTransform(k,0,0,k,size/2,size/2);
      c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
      c.lineWidth=own?2.6:1.6;c.strokeStyle=own?'#fff':'#05070a';c.stroke();
      if(number){c.textAlign='center';c.textBaseline='middle';c.font='italic 800 '+(own?17:14)+'px "Bay Condensed","Arial Narrow",Arial,sans-serif';c.fillStyle='#0a0e12';c.fillText(String(number),-.6,1);}
      if(mapDots.size>60)mapDots.clear();
      mapDots.set(key,print);
    }
    return print;
  }
  function map(canvas,track,race,colors,seat=0){
    const c=canvas.getContext('2d'),k=race?canvas.width/240:1,w=canvas.width/k,h=canvas.height/k,pts=track.mapPoints;
    let b=mapBounds.get(track);
    if(!b){
      const xs=pts.map(p=>p.x),zs=pts.map(p=>p.z),x0=Math.min(...xs),z0=Math.min(...zs);
      b={x0,z0,dx:Math.max(...xs)-x0,dz:Math.max(...zs)-z0};mapBounds.set(track,b);
    }
    const {x0,z0,dx,dz}=b;
    const margin=race?30:16;
    const s=Math.min((w-margin)/dx,(h-margin)/dz), X=x=>(w-dx*s)/2+(x-x0)*s, Z=z=>(h-dz*s)/2+(z-z0)*s;
    const key=[canvas.width,canvas.height,!!race].join();
    let sheet=mapSheets.get(canvas);
    if(sheet?.key!==key){
      const print=document.createElement('canvas');print.width=canvas.width;print.height=canvas.height;
      const g=print.getContext('2d');g.setTransform(k,0,0,k,0,0);
      g.beginPath();pts.forEach((p,i)=>i?g.lineTo(X(p.x),Z(p.z)):g.moveTo(X(p.x),Z(p.z)));g.closePath();
      g.lineJoin='round';
      if(race){g.lineWidth=9;g.strokeStyle='#05070aa6';g.stroke();}
      g.lineWidth=race?3.6:4;g.strokeStyle=race?'#eaf1f4':'#9acac0';g.stroke();
      if(race){
        // Start/finish tick so the player can read how far round the lap they are.
        const a=track.sample(0,-8),z=track.sample(0,8);
        g.lineWidth=3;g.strokeStyle='#ff6a2b';g.beginPath();g.moveTo(X(a.x),Z(a.z));g.lineTo(X(z.x),Z(z.z));g.stroke();
      }
      mapSheets.set(canvas,sheet={key,print});
    }
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.drawImage(sheet.print,0,0);
    function dot(car,i){
      const q=track.sample(car.d,car.lane||0),x=X(q.x),y=Z(q.z);
      const human=race&&i<(race.playerCount||1),own=human&&i===seat;
      const id=race?.seatIds?.[i]??i;
      const color=human?playerColors[id]:race?(colors?.[i-1]||'#fff4dc'):playerColors[0];
      if(!race){c.fillStyle=color;c.beginPath();c.arc(x,y,4.6,0,Math.PI*2);c.fill();return;}
      const print=mapDot(k,color,human?id+1:0,own);
      c.drawImage(print,x*k-print.width/2,y*k-print.height/2);
    }
    if(!race){dot({d:0},0);return;}
    for(let i=race.cars.length-1;i>=0;i--)if(i!==seat)dot(race.cars[i],i);
    dot(race.cars[seat],seat);
  }
  return {Stand,Course,map,playerColors,detail,rivalModels};
})();
