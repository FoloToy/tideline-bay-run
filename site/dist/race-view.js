window.BayView = (() => {
  'use strict';
  const T=THREE, cars=GarageCars;
  const paintIds=['coral','sun','orchid','pearl','cobalt'];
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
  function renderer(canvas,alpha=false) {
    try{
      const r=new T.WebGLRenderer({canvas,antialias:true,alpha,powerPreference:'high-performance'});
      r.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
      r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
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
  let carShadowTexture;
  function roadShadow(){
    if(!carShadowTexture){
      const canvas=document.createElement('canvas');canvas.width=192;canvas.height=320;
      const ctx=canvas.getContext('2d');
      // Soft silhouette of the footprint, offset from the tyres by the coastal sun.
      ctx.filter='blur(5px)';ctx.fillStyle='rgba(18,28,34,0.59)';ctx.beginPath();
      ctx.moveTo(53,25);ctx.quadraticCurveTo(92,13,136,24);
      ctx.quadraticCurveTo(158,35,157,73);ctx.lineTo(151,251);
      ctx.quadraticCurveTo(151,279,130,286);ctx.lineTo(56,286);
      ctx.quadraticCurveTo(32,283,29,256);ctx.lineTo(30,73);ctx.quadraticCurveTo(32,36,53,25);ctx.fill();
      carShadowTexture=new T.CanvasTexture(canvas);carShadowTexture.colorSpace=T.SRGBColorSpace;
    }
    const m=new T.Mesh(new T.PlaneGeometry(3.26,5.53),new T.MeshBasicMaterial({map:carShadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    m.rotation.x=-Math.PI/2;return m;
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
  const markerMaterials=[];
  function roofMarker(seat,height){
    // A compact race tag sits just above the roof; depth testing keeps cars and scenery in front of it.
    if(!markerMaterials[seat]){
      const label=document.createElement('canvas');label.width=160;label.height=100;
      const c=label.getContext('2d');
      c.beginPath();c.roundRect(5,5,150,74,17);c.moveTo(62,74);c.lineTo(80,96);c.lineTo(98,74);
      c.closePath();c.fillStyle='#172a33';c.fill();
      c.beginPath();c.roundRect(10,10,140,64,12);c.fillStyle=playerColors[seat];c.fill();
      c.fillStyle='#152832';c.font='italic 900 58px Arial,sans-serif';c.textAlign='center';
      c.fillText((seat+1)+'P',78,63);
      const texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
      markerMaterials[seat]=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false});
    }
    const tag=new T.Sprite(markerMaterials[seat]);tag.name='Player '+(seat+1)+' roof tag';
    tag.center.set(.5,.03);tag.position.set(0,height+.06,0);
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
  class Stand {
    constructor(canvas){
      this.canvas=canvas;this.r=renderer(canvas,true);this.scene=new T.Scene(); lights(this.scene);
      this.camera=new T.PerspectiveCamera(25,1,.1,100);
      this.yaw=-.86;this.elevation=.19;this.drag=null;softboxes(this.scene,this.r);
      canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);this.drag={x:e.clientX,yaw:this.yaw};});
      canvas.addEventListener('pointermove',e=>{if(this.drag){this.yaw=this.drag.yaw+(e.clientX-this.drag.x)*.009;this.onRotate?.();this.draw();}});
      canvas.addEventListener('lostpointercapture',()=>{if(this.drag){this.drag=null;this.onRest?.();}});
      canvas.addEventListener('keydown',e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();this.yaw+=e.key==='ArrowLeft'?-.18:.18;this.onRotate?.();this.draw();this.onRest?.();}
      });
      this.scene.add(blobShadow(1.15));
    }
    face(side){
      this.yaw={front:-.86,side:-Math.PI/2,rear:-2.83}[side]??-.86;this.draw();
    }
    set(config,seat=0) {
      if(this.car)release(this.car);
      this.car=cars.create(config.model,config.paint,config.kit);
      this.car.add(rearPlate(cars.models.find(entry=>entry.id===config.model)||cars.models[0],seat));
      this.scene.add(this.car);
      this.bounds=new T.Box3().setFromObject(this.car,true);
      this.center=this.bounds.getCenter(new T.Vector3());
      // A sparse set of points keeps long noses, mirrors and tail wings inside the frame.
      this.cloud=[];
      this.car.updateMatrixWorld(true);
      this.car.traverse(m=>{
        if(!m.isMesh)return;
        const a=m.geometry.attributes.position;
        const stride=Math.max(1,Math.ceil(a.count/80));
        for(let i=0;i<a.count;i+=stride)
          this.cloud.push(new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).sub(this.center));
      });
      this.draw();
    }
    frame(w,h,thumbnail=false){
      const cam=this.camera,aspect=w/h;
      cam.aspect=aspect;cam.clearViewOffset();
      const dir=new T.Vector3(Math.sin(this.yaw),this.elevation,-Math.cos(this.yaw)).normalize();
      const right=new T.Vector3(dir.z,0,-dir.x).normalize(),up=dir.clone().cross(right);
      const f=1/Math.tan(T.MathUtils.degToRad(cam.fov/2));
      const maxX=thumbnail?.93:.87, maxY=thumbnail?.86:.71;
      let dist=2;
      for(const p of this.cloud){
        const back=p.dot(dir);
        dist=Math.max(dist,back+Math.abs(p.dot(right))*f/(maxX*aspect),back+Math.abs(p.dot(up))*f/maxY);
      }
      cam.position.copy(this.center).addScaledVector(dir,dist);
      cam.lookAt(this.center);cam.updateMatrixWorld();
      if(!thumbnail)cam.setViewOffset(w,h,0,-.075*h,w,h);
      cam.updateProjectionMatrix();
    }
    paint(w,h,thumbnail=false){
      this.frame(w,h,thumbnail);
      if(this.r)this.r.render(this.scene,this.camera);
      else flatCar(this.canvas.getContext('2d'),this.car,this.camera,w,h);
    }
    thumbnail(){
      const w=380,h=170;
      if(this.r)this.r.setSize(w,h,false);
      else {this.canvas.width=w;this.canvas.height=h;}
      this.paint(w,h,true);
      const cache=document.createElement('canvas');cache.width=w;cache.height=h;
      cache.getContext('2d').drawImage(this.canvas,0,0,w,h);
      const url=cache.toDataURL('image/webp',.90);
      this.draw();
      return url;
    }
    draw(){
      if(!this.car||!this.canvas.clientWidth||!this.canvas.clientHeight)return;
      sizeCanvas(this.r,this.canvas,this.camera);
      this.paint(this.canvas.clientWidth,this.canvas.clientHeight);
    }
  }
  function itemMesh(type){
    const mesh=new T.Group();
    function layer(geo,color,y,rz=0){
      const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.6}));
      m.position.y=y;m.rotation.z=rz;mesh.add(m);
    }
    if(type==='box'){
      const face=document.createElement('canvas');face.width=face.height=256;
      const ctx=face.getContext('2d');
      const bg=ctx.createLinearGradient(0,0,256,256);
      bg.addColorStop(0,'#ffcf55');bg.addColorStop(.6,'#ff9847');bg.addColorStop(1,'#e86238');
      ctx.fillStyle=bg;ctx.fillRect(0,0,256,256);
      ctx.fillStyle='#373a38';ctx.fillRect(7,7,242,242);
      ctx.fillStyle='#0b5e68';ctx.fillRect(13,13,230,230);
      ctx.save();ctx.translate(128,128);ctx.rotate(Math.PI/4);
      ctx.fillStyle='#11747a';ctx.fillRect(-75,-75,150,150);
      ctx.strokeStyle='#eeb15f';ctx.lineWidth=3;ctx.strokeRect(-77,-77,154,154);
      ctx.restore();ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='italic 900 175px "Arial Narrow",sans-serif';ctx.fillStyle='#0d4547';ctx.fillText('?',128,139);
      ctx.fillStyle='#fff1b6';ctx.fillText('?',125,133);
      for(const x of [23,233])for(const y of [23,233]){
        ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.fillStyle='#e5bf85';ctx.fill();
      }
      const atlas=new T.CanvasTexture(face);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=8;
      const casing=new T.MeshStandardMaterial({map:atlas,metalness:.27,roughness:.30,emissive:0x79461e,emissiveIntensity:.15});
      const cube=new T.Mesh(new T.BoxGeometry(1.48,1.48,1.48),casing);
      cube.position.y=1.58;cube.rotation.set(.10,0,.16);mesh.add(cube);
    }else if(type==='disc'){
      layer(new T.TorusGeometry(.66,.18,6,16),0xf87839,.9);
      mesh.children[0].rotation.x=Math.PI*.42;
    }else{
      layer(new T.ConeGeometry(.75,1.5,9),0xfa663c,.8);
      layer(new T.CylinderGeometry(.34,.45,.22,9),0xffe5a5,.82);
    }
    return mesh;
  }
  function place(model,p,y=0){
    model.position.set(p.x,p.y+y,p.z);model.rotation.y=p.heading;
  }
  // Spray stays at the contact patch as the car rotates away. One ring buffer
  // serves the whole field, with age based on race time so pause freezes it.
  function tyreMist(scene){
    const count=1100, geo=new T.BufferGeometry(), values={};
    let head=0,last=0;
    for(const [key,n] of Object.entries({position:3,drift:3,start:1,hot:1})){
      const attr=new T.BufferAttribute(new Float32Array(count*n),n);
      attr.setUsage(T.DynamicDrawUsage);
      geo.setAttribute(key,values[key]=attr);
    }
    values.start.array.fill(-10);
    const mat=new T.ShaderMaterial({
      depthWrite:false,transparent:true,uniforms:{now:{value:0},height:{value:640}},
      vertexShader:`
        attribute vec3 drift;attribute float start,hot;
        uniform float now,height;varying float alpha,fire;
        void main(){
          float t=now-start;
          float u=t/(hot>.5?.18:.38);
          vec3 p=position+drift*t;p.y-=3.7*t*t;
          vec4 q=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*q;
          alpha=step(0.,u)*(1.-smoothstep(.03,1.,u));fire=hot;
          gl_PointSize=alpha>.0?clamp(height*(hot>.5?.091:.039+.164*u)/max(1.,-q.z),1.,46.):1.;
        }`,
      fragmentShader:`varying float alpha,fire;
        void main(){
          vec2 d=gl_PointCoord*2.-1.;
          float a=alpha*pow(max(0.,1.-dot(d,d)),2.);
          if(a<.012)discard;
          gl_FragColor=vec4(mix(vec3(.65,.82,.97),vec3(.25,1.5,4.),fire),a*mix(.29,.95,fire));
          #include <colorspace_fragment>
        }`
    });
    const mist=new T.Points(geo,mat);mist.frustumCulled=false;scene.add(mist);
    const v=new T.Vector3(),rng=()=>Math.random()-.5;
    return function update(time,vehicles,cars,h,enabled){
      mist.visible=enabled;
      if(!enabled)return;
      mat.uniforms.now.value=time;mat.uniforms.height.value=h;
      if(time<last)values.start.array.fill(-10);
      const dt=Math.min(.06,time-last);last=time;
      if(dt<=0)return;
      for(const [i,m] of vehicles.entries()){
        const car=cars[i];
        if(car.speed<6||car.finishTime!=null)continue;
        const speed=Math.min(1,car.speed/43);
        const samples=dt*(i?44:135)*speed;
        for(const side of [-1,1])for(let j=0;j<Math.floor(samples+Math.random());j++){
          const boost=car.boost>0 && j%2===0;
          v.set(side*(boost?.4:.87)+rng()*.15,boost?.31:.11,boost?2.27:1.48+Math.random()*.62).applyQuaternion(m.quaternion).add(m.position);
          values.position.setXYZ(head,v.x,v.y,v.z);
          v.set(side*(.67+rng()*2.),.8+Math.random()*1.8,-car.speed*(.32+.25*rng()));
          if(boost)v.set(rng()*.45,rng()*.88,2.6);
          v.applyQuaternion(m.quaternion);
          values.drift.setXYZ(head,v.x,v.y,v.z);values.start.setX(head,time);values.hot.setX(head,+boost);
          head=(head+1)%count;
        }
      }
      for(const attr of Object.values(values))attr.needsUpdate=true;
    };
  }
  class Course {
    constructor(canvas) {
      this.canvas=canvas;this.scene=new T.Scene();
      this.scene.background=new T.Color(0xbfdfe8);
      this.track=BayCircuit.create();
      this.camera=new T.PerspectiveCamera(59,1,.18,1600);
      this.pool={box:itemMesh('box'),disc:itemMesh('disc'),buoy:itemMesh('buoy')};
      this.objects=new Map();this.vehicles=[];this.crates=[];
    }
    buildLandscape(){
      const scene=this.scene,r=this.r;
      this.lens=window.MotionFilm && new window.MotionFilm.Lens(r,"ROAD");
      this.spray=tyreMist(scene);
      r.toneMappingExposure=.99;
      BayTerrain.add(scene,this.track);
      this.weather=BayAtmosphere.add(scene,this.track);
      BayRoad.add(scene,this.track,r);
      BayLandmarks.add(scene,this.track);
      scene.add(new T.HemisphereLight(0xb6d3fe,0xa37971,1.02));
      const sun=new T.DirectionalLight(0xffbf86,3.25);
      sun.position.set(72,53,-148);
      sun.castShadow=true;this.staticSun=sun;
      const shadow=sun.shadow,cam=shadow.camera;
      cam.left=cam.bottom=-140;cam.right=cam.top=140;cam.near=.5;cam.far=490;cam.updateProjectionMatrix();
      shadow.mapSize.setScalar(Math.min(r.capabilities.maxTextureSize,3072));
      shadow.bias=-.00024;shadow.normalBias=.045;
      scene.add(sun,sun.target);
      r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
      // The fixed land and architecture cast one cached map. Cars carry moving contact shadows.
      r.shadowMap.autoUpdate=false;
      if(this.weather.environment)this.weather.environment(r);
      this.shadowDirty=true;
    }
    // Build the coast ahead of time so pressing start does not freeze the page.
    prepare(){
      if(this.r!==undefined)return;
      this.r=renderer(this.canvas);
      if(!this.r)return;
      this.buildLandscape();
      // One hidden render bakes the static shadow map and compiles the scenery shaders.
      try{
        const s=this.track.sample(0);this.camera.position.set(s.x,s.y+4,s.z);this.camera.lookAt(this.track.sample(20).x,s.y,this.track.sample(20).z);
        this.r.shadowMap.needsUpdate=true;this.r.render(this.scene,this.camera);this.shadowDirty=false;
      }catch(e){}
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
        const rival=(i-this.count)%paintIds.length;
        return {model:cars.models[rival%cars.models.length].id,paint:paintIds[rival],kit:rival%2?'wing':'stock'};
      });
      const models=setup.map(b=>cars.models.find(m=>m.id===b.model)||cars.models[0]);
      this.makes=models.map(m=>m.make);
      this.paints=setup.map((b,i)=>(cars.paints.find(p=>p.id===b.paint)||cars.paints.find(p=>p.id===models[i].paint)).color);
      this.rivalColors=this.paints.slice(1);
      this.cameras=Array.from({length:this.count},(_,i)=>i?this.camera.clone():this.camera);
      this.rigs=[];
      if(this.r)this.r.setPixelRatio(Math.min(devicePixelRatio||1,this.count>1?1:1.6));
      this.vehicles=this.r?setup.map((b,i)=>{
        const g=cars.create(b.model,b.paint,b.kit);
        g.traverse(obj=>{if(obj.isMesh){obj.castShadow=false;obj.receiveShadow=true;}});
        if(i<this.count){
          const seatId=race.seatIds?.[i]??i;
          g.add(rearPlate(models[i],seatId));
          const height=new T.Box3().setFromObject(g).max.y;
          g.userData.marker=roofMarker(seatId,height);g.add(g.userData.marker);
        }
        g.userData.roadShadow=roadShadow();g.add(g.userData.roadShadow);this.scene.add(g);return g;
      }):[];
      this.crates=race.boxes.map(b=>{
        const mesh=this.pool.box.clone();this.scene.add(mesh);place(mesh,this.track.sample(b.d,b.lane));return mesh;
      });
      // Warm up item shaders now; the first flying disc would otherwise compile mid-race.
      if(this.r&&!this.warmed){
        const probe=new T.Group();for(const m of Object.values(this.pool))probe.add(m.clone());
        probe.position.set(0,-500,0);this.scene.add(probe);
        try{this.r.compile(this.scene,this.camera);}catch(e){}
        probe.removeFromParent();this.warmed=true;
      }
      this.perf=null;this.lastDraw=0;this.lastSim=undefined;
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
    // Chase camera: locked to the track distance, but lateral offset, pull-back,
    // field of view and roll ease toward targets so speed and steering read on screen.
    chase(p,d,lane,dt,cars=[],seat=0,cam=this.camera){
      const fast=Math.min(1,p.speed/52),boost=p.boost>0?1:0;
      const aspect=cam.aspect||1.6;
      const portrait=aspect<1;
      const back=(portrait?7.9:7.45)+fast*.45+boost*.55+(portrait?1.1:0);
      // Crane up when a rival tucks in between the camera and the player's car.
      const blocked=cars.some(c=>c!==p&&c.d<d-.8&&c.d>d-back+1.2&&Math.abs(c.lane-lane)<2.7);
      const target={
        lane:lane*.82,
        back,
        rise:(portrait?4.45:2.95)+(blocked?1.5:0),
        fov:57.5+fast*4.5+boost*5,
        roll:-p.steer*(.012+.03*fast),
        shake:p.edgeLoad>.15?p.edgeLoad*fast:0
      };
      // Narrow screens keep at least ~62° horizontally so the road ahead stays in view.
      const minH=portrait?58:62;
      const needV=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(minH/2))/aspect));
      target.fov=Math.min(98,Math.max(target.fov,needV));
      this.rigs||=[];
      const rig=this.rigs[seat]||(this.rigs[seat]={...target});
      const k=rate=>1-Math.exp(-rate*dt);
      rig.lane+=(target.lane-rig.lane)*k(6.5);
      rig.back+=(target.back-rig.back)*k(2.2);
      rig.rise+=(target.rise-rig.rise)*k(3);
      rig.fov+=(target.fov-rig.fov)*k(boost?5:2.4);
      rig.roll+=(target.roll-rig.roll)*k(5);
      rig.shake+=(target.shake-rig.shake)*k(10);
      return rig;
    }
    draw(race,alpha=1,prev=null) {
      const track=this.track,w=this.canvas.clientWidth,h=this.canvas.clientHeight;
      if(!w||!h)return;
      const count=this.count||1;
      sizeCanvas(this.r,this.canvas,count===1?this.camera:null);
      const panels=views(count,w,h);
      const poses=race.cars.map((c,i)=>{
        const o=prev?.[i];
        if(!o||alpha>=1)return c;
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
        if(this.lastDraw)Course.prototype.adapt.call(this,Math.min(.25,(now-this.lastDraw)/1000),now);
        this.lastDraw=now;
      }
      // Camera easing follows interpolated race time: deterministic, frozen while paused,
      // and in step with the blended car positions on high-refresh screens.
      const simTime=race.time-(prev&&alpha<1?(1-alpha)/60:0);
      const dt=this.lastSim===undefined?1:Math.max(0,Math.min(.25,simTime-this.lastSim));this.lastSim=simTime;
      // Physics runs at a fixed 60 Hz; blend the last two steps so 90/120/144 Hz screens move smoothly.
      poses.forEach((c,i)=>{
        const mesh=this.vehicles[i],f=track.sample(c.d,c.lane);
        place(mesh,f,.014);mesh.rotation.y-=c.steer*.13;
        const slope=(track.sample(c.d+1,c.lane).y-track.sample(c.d-1,c.lane).y)*.5;
        const hit=race.cars[i].impact||0;
        mesh.rotation.order='YXZ';
        mesh.rotation.x=Math.atan(slope)-hit*(race.cars[i].impactFore||0)*.055;
        mesh.rotation.z=c.steer*.022+hit*(race.cars[i].impactSide||0)*.085;
        const yaw=mesh.rotation.y,shadow=mesh.userData.roadShadow;
        shadow.position.set(-.49*Math.cos(yaw)-.36*Math.sin(yaw),.018,-.49*Math.sin(yaw)+.36*Math.cos(yaw));
      });
      this.spray?.(simTime,this.vehicles,race.cars,this.r.domElement.height,count===1&&!window.MotionFilm?.reduced&&window.MotionFilm?.quality!=="light");
      this.crates.forEach((m,i)=>{m.visible=race.time>=race.boxes[i].next;m.rotation.y=race.time*1.6+i*.5;m.position.y=track.sample(race.boxes[i].d).y+Math.sin(race.time*3+i)*.18;});
      const alive=new Set();
      race.objects.forEach(o=>{
        alive.add(o.id);
        if(!this.objects.has(o.id)){
          const m=this.pool[o.type].clone();this.scene.add(m);this.objects.set(o.id,m);
        }
        const m=this.objects.get(o.id);place(m,track.sample(o.d,o.lane));
        if(o.type==='disc')m.rotation.y=race.time*8;
      });
      for(const [id,m] of this.objects)if(!alive.has(id)){m.removeFromParent();this.objects.delete(id);}
      const r=this.r;
      if(count>1){
        // Clear before splitting so a rotated/resized 3-player canvas cannot retain pixels in its unused cell.
        if(count===3){r.setScissorTest(false);r.setClearColor(0x000000,1);r.clear();}
        r.setScissorTest(true);
      }
      panels.forEach((panel,i)=>{
        const cam=this.cameras?.[i]||this.camera,p=race.cars[i],pose=poses[i];
        const aspect=panel.w/panel.h;
        if(cam.aspect!==aspect){cam.aspect=aspect;cam.updateProjectionMatrix();}
        const rig=Course.prototype.chase.call(this,p,pose.d,pose.lane,dt,race.cars,i,cam);
        const focus=track.sample(pose.d+9,pose.lane*.65),mount=track.sample(pose.d-rig.back,rig.lane);
        const t=race.time,shake=rig.shake*.045;
        cam.position.set(mount.x+Math.sin(t*41)*shake,mount.y+rig.rise+Math.sin(t*53+1.3)*shake,mount.z+Math.sin(t*37+.7)*shake);
        cam.lookAt(focus.x,focus.y+1.07,focus.z);
        if(Math.abs(rig.roll)>1e-4)cam.rotateZ(rig.roll);
        if(Math.abs(cam.fov-rig.fov)>.01){cam.fov=rig.fov;cam.updateProjectionMatrix();}
        for(let j=0;j<this.vehicles.length;j++){
          const car=this.vehicles[j];
          car.visible=j===i||race.cars[j].finishTime==null;
          const tag=car.userData.marker;
          if(!tag)continue;
          const distance=cam.position.distanceTo(car.position);
          tag.visible=count>1&&(i===j||distance<65);
          const pixelWidth=i===j?Math.max(30,Math.min(48,panel.h*.077)):23;
          const width=Math.min(i===j?2.45:1.3,pixelWidth*distance*2*Math.tan(cam.fov*Math.PI/360)/panel.h);
          tag.scale.set(width,width*.625,1);
        }
        this.weather.update(race.time,cam);
        if(this.shadowDirty || !this.staticSun.shadow.map){
          r.shadowMap.needsUpdate=true;this.shadowDirty=false;
        }
        if(count>1){
          const bottom=h-panel.y-panel.h;
          r.setViewport(panel.x,bottom,panel.w,panel.h);r.setScissor(panel.x,bottom,panel.w,panel.h);
        }
        if(this.lens) this.lens.render(this.scene,cam,p.boost>0?1:Math.max(0,Math.min(.44,(p.speed-22)/75)));
        else r.render(this.scene,cam);
      });
      if(count>1){r.setScissorTest(false);r.setViewport(0,0,w,h);}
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
  const mapBounds=new WeakMap();
  function map(canvas,track,race,colors,seat=0){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,pts=track.mapPoints;
    let b=mapBounds.get(track);
    if(!b){
      const xs=pts.map(p=>p.x),zs=pts.map(p=>p.z),x0=Math.min(...xs),z0=Math.min(...zs);
      b={x0,z0,dx:Math.max(...xs)-x0,dz:Math.max(...zs)-z0};mapBounds.set(track,b);
    }
    const {x0,z0,dx,dz}=b;
    const margin=race?30:16;
    const s=Math.min((w-margin)/dx,(h-margin)/dz), X=x=>(w-dx*s)/2+(x-x0)*s, Z=z=>(h-dz*s)/2+(z-z0)*s;
    c.clearRect(0,0,w,h);c.beginPath();pts.forEach((p,i)=>i?c.lineTo(X(p.x),Z(p.z)):c.moveTo(X(p.x),Z(p.z)));c.closePath();
    c.lineJoin='round';
    if(race){c.lineWidth=9;c.strokeStyle='#0b1a24';c.stroke();}
    c.lineWidth=race?5:4;c.strokeStyle=race?'#a8c0bc':'#9acac0';c.stroke();
    if(race){
      // Start/finish tick so the player can read how far round the lap they are.
      const a=track.sample(0,-8),z=track.sample(0,8);
      c.lineWidth=2;c.strokeStyle='#fff4dc';c.beginPath();c.moveTo(X(a.x),Z(a.z));c.lineTo(X(z.x),Z(z.z));c.stroke();
    }
    function dot(car,i){
      const q=track.sample(car.d,car.lane||0),x=X(q.x),y=Z(q.z);
      const human=race&&i<(race.playerCount||1),own=human&&i===seat;
      const id=race?.seatIds?.[i]??i;
      const color=human?playerColors[id]:race?(colors?.[i-1]||'#fff4dc'):playerColors[0];
      c.fillStyle=color;c.beginPath();c.arc(x,y,own?13:human?9:3.6,0,Math.PI*2);c.fill();
      if(race){
        c.lineWidth=own?3:1.5;c.strokeStyle=own?'#fff7dc':'#142b34';c.stroke();
        if(human){c.textAlign='center';c.textBaseline='middle';c.font='bold '+(own?18:13)+'px Arial,sans-serif';c.fillStyle='#142b34';c.fillText(String(id+1),x,y+.8);}
      }
    }
    if(!race){dot({d:0},0);return;}
    for(let i=race.cars.length-1;i>=0;i--)if(i!==seat)dot(race.cars[i],i);
    dot(race.cars[seat],seat);
  }
  return {Stand,Course,map,playerColors};
})();
