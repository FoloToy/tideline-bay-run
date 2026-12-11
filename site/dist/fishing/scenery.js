/* Three marine locations share lighting and controller coordinates. */
(()=>{'use strict';const T=THREE;
const LOCATIONS=[
 {id:'shore',name:'海岛礁岸',subtitle:'近岸涌浪 · 碎礁清水',wave:.61,depth:20,wind:.36,tint:'#1a639b',shelf:'#198f9a',light:.94,mist:.00030,reflect:'#b4c7de'},
 {id:'harbor',name:'港湾防波堤',subtitle:'灯塔与泊船 · 港湾缓流',wave:.39,depth:12,wind:.29,tint:'#38586a',shelf:'#47747b',light:.89,mist:.00052,reflect:'#e2d9ce'},
 {id:'offshore',name:'外海船钓',subtitle:'离岸甲板 · 开阔深水',wave:1.79,depth:35,wind:1,tint:'#154572',shelf:'#246488',light:.78,mist:.00069,reflect:'#a6b8d1'}
];
const boatPivot=new T.Vector3(0,0,6.7);
const movedPivot=new T.Vector3();
function makeHullDistanceMap(outline){
 const width=96,height=176,minX=-3.8,minZ=1.0,spanX=7.6,spanZ=11.4;
 const vertices=outline.getPoints(36).map(point=>[point.x,-point.y]);
 const data=new Uint8Array(width*height*4);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=minX+spanX*(i+.5)/width,z=minZ+spanZ*(j+.5)/height;
  let inside=false,distance=Infinity;
  for(let k=1;k<vertices.length;k++){
   const [a,b]=vertices[k-1],[c,d]=vertices[k];
   if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
   const dx=c-a,dz=d-b,length=dx*dx+dz*dz;
   if(length===0)continue;
   const u=T.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/length,0,1);
   distance=Math.min(distance,Math.hypot(x-a-u*dx,z-b-u*dz));
  }
  const index=(j*width+i)*4;
  data[index]=Math.round(T.MathUtils.clamp(.5+(inside?-distance:distance)/4,0,1)*255);
  data[index+3]=255;
 }
 const texture=new T.DataTexture(data,width,height,T.RGBAFormat);
 texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return {texture,bounds:new T.Vector4(minX,minZ,spanX,spanZ)};
}
class FishingScenery{
 constructor(scene,water,coastReady,onChange){this.scene=scene;this.water=water;this.current='shore';this.locations=LOCATIONS;this.onChange=onChange;this.ready=this.build(coastReady);}
 async build(coastReady){
  const coast=await coastReady;this.coast=coast;this.groups={shore:coast.group};
  const maps={};for(const [name,srgb] of [['concrete_color',true],['concrete_normal',false],['concrete_arm',false]]){
   maps[name]=await new T.TextureLoader().loadAsync(window.LAKESIDE_ASSETS?.surfaces?.[name]||'assets/surfaces/'+name+'.jpg');
   maps[name].colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;maps[name].wrapS=maps[name].wrapT=T.RepeatWrapping;maps[name].repeat.set(3,4);
  }
  const concrete=new T.MeshStandardMaterial({color:'#b8bab4',map:maps.concrete_color,normalMap:maps.concrete_normal,normalScale:new T.Vector2(.35,.35),roughnessMap:maps.concrete_arm,roughness:.9});
  const cream=new T.MeshPhysicalMaterial({color:'#e1e3dd',roughness:.3,clearcoat:.65});
  const steel=new T.MeshStandardMaterial({color:'#bac4c6',metalness:.92,roughness:.19});
  const dark=new T.MeshStandardMaterial({color:'#263034',roughness:.75});
  const mesh=(geo,mat,parent,position)=>{const m=new T.Mesh(geo,mat);if(position)m.position.set(...position);parent.add(m);return m;};
  const tube=(points,radius,mat,parent)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),48,radius,8,false),mat,parent);
  const harbor=this.groups.harbor=new T.Group();this.scene.add(harbor);harbor.visible=false;
  mesh(new T.BoxGeometry(7,.7,9),concrete,harbor,[0,.25,8.1]);
  mesh(new T.BoxGeometry(7.3,.15,.25),concrete,harbor,[0,.68,3.65]);
  for(const x of [-2.7,2.7]){
   mesh(new T.CylinderGeometry(.12,.14,.45,24),dark,harbor,[x,.82,4.1]);
   mesh(new T.CylinderGeometry(.17,.17,.06,24),steel,harbor,[x,1.05,4.1]);
   tube([[x,.87,4.1],[x-.4,.76,4.7],[x+.25,.75,5.1],[x+.32,.78,4.5],[x,.87,4.1]],.018,new T.MeshStandardMaterial({color:'#9b8b69',roughness:1}),harbor);
  }
  const wallMat=concrete.clone();wallMat.color.set('#8b8e86');window.shadeWetRock(wallMat,this.water);
  const block=new T.Shape();block.moveTo(-3,-.75);block.lineTo(3.08,-.75);block.lineTo(2.83,.77);
  block.lineTo(2.65,.94);block.lineTo(-3,.94);block.closePath();
  const breakwaterBlock=new T.ExtrudeGeometry(block,{depth:3.92,steps:1,bevelSize:.033,bevelThickness:.025,bevelSegments:2});
  const wallUv=breakwaterBlock.attributes.uv,wallPosition=breakwaterBlock.attributes.position,wallNormal=breakwaterBlock.attributes.normal;
  for(let i=0;i<wallUv.count;i++)wallUv.setXY(i,
   (Math.abs(wallNormal.getX(i))>.65?wallPosition.getZ(i):wallPosition.getX(i))*.20,
   (Math.abs(wallNormal.getY(i))>.65?wallPosition.getZ(i):wallPosition.getY(i))*.24);
  for(let i=0;i<16;i++)mesh(breakwaterBlock,wallMat,harbor,[-13,-.03+Math.sin(i*2.3)*.024,-65+i*4]);
  for(let i=0;i<25;i++){
   const rock=coast.group.children[1].clone(true),variation=Math.sin(i*3.81);
   rock.position.set(-9.90+variation*.42,-.39+Math.cos(i*1.23)*.10,-4-i*2.46+variation*.47);
   rock.scale.set(.73+variation*.19,.62+variation*.14,.90+Math.cos(i*2.6)*.25);
   rock.rotation.y=i*1.67;harbor.add(rock);
  }
  const beacon=new T.Group();beacon.position.set(-13,1,-61);harbor.add(beacon);
  mesh(new T.CylinderGeometry(.7,1.0,5.2,32),cream,beacon,[0,2.6,0]);
  const red=new T.MeshStandardMaterial({color:'#b94e3d',roughness:.5});
  for(const y of [1.2,3.6])mesh(new T.CylinderGeometry(.84,.88,.65,32),red,beacon,[0,y,0]);
  mesh(new T.CylinderGeometry(.9,.9,.9,24),dark,beacon,[0,5.55,0]);
  mesh(new T.ConeGeometry(1.25,.8,24),red,beacon,[0,6.4,0]);
  const boat=await new FishLibrary('props').load('fishing_boat');
  const moored=this.moored=boat.clone(true);moored.scale.setScalar(5);moored.position.set(14,2,-32);moored.rotation.y=-.5;harbor.add(moored);
  for(const index of [3,4])harbor.add(coast.group.children[index].clone(true));
  const offshore=this.groups.offshore=new T.Group();this.scene.add(offshore);offshore.visible=false;
  const outline=new T.Shape();outline.moveTo(-1.65,-10.5);outline.lineTo(-1.65,-5.2);outline.quadraticCurveTo(-1.6,-3.6,0,-3.1);outline.quadraticCurveTo(1.6,-3.6,1.65,-5.2);outline.lineTo(1.65,-10.5);outline.closePath();
  const hullMask=makeHullDistanceMap(outline);
  this.water.hullMap.value=hullMask.texture;this.water.hullBounds.value.copy(hullMask.bounds);
  const hull=new T.ExtrudeGeometry(outline,{depth:1.0,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.08,bevelThickness:.08,curveSegments:32});hull.rotateX(-Math.PI/2);mesh(hull,cream,offshore,[0,-.25,0]);
  const deck=new T.ShapeGeometry(outline,32);deck.rotateX(-Math.PI/2);
  const deckMat=concrete.clone();deckMat.color.set('#acb6bd');deckMat.roughness=.64;
  deckMat.normalScale=new T.Vector2(.19,.19);deckMat.envMapIntensity=.8;
  const deckUV=deck.attributes.uv,deckPositions=deck.attributes.position;
  for(let i=0;i<deckUV.count;i++)deckUV.setXY(i,deckPositions.getX(i)*.39,deckPositions.getZ(i)*.39);
  mesh(deck,deckMat,offshore,[0,.84,0]);
  const gunwale=[[-1.62,.91,9],[-1.62,.91,5.3],[-1.37,.91,4.23],[-.72,.91,3.54],[0,.91,3.15],
   [.72,.91,3.54],[1.37,.91,4.23],[1.62,.91,5.3],[1.62,.91,9]];
  tube(gunwale,.028,dark,offshore);
  const hatch=mesh(new T.BoxGeometry(.83,.045,.90),cream,offshore,[0,.867,5.12]);
  hatch.material=cream.clone();hatch.material.roughness=.48;
  const hatchEdge=[[ -.43,.875,4.65],[.43,.875,4.65],[.43,.875,5.59],[-.43,.875,5.59],[-.43,.875,4.65]];
  for(let i=1;i<hatchEdge.length;i++){
   const a=new T.Vector3(...hatchEdge[i-1]),b=new T.Vector3(...hatchEdge[i]);
   const seal=mesh(new T.CylinderGeometry(.009,.009,a.distanceTo(b),8),dark,offshore);
   seal.position.copy(a).lerp(b,.5);seal.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());
  }
  for(const x of [-1.17,1.17]){
   mesh(new T.BoxGeometry(.31,.034,.12),steel,offshore,[x,.862,4.52]);
   tube([[x-.15,.882,4.52],[x-.085,.91,4.52],[x+.085,.91,4.52],[x+.15,.882,4.52]],.024,steel,offshore);
  }
  const rail=[[-1.62,1.38,9],[-1.62,1.38,5.2],[-1.1,1.38,3.8],[0,1.38,3.16],[1.1,1.38,3.8],[1.62,1.38,5.2],[1.62,1.38,9]];
  tube(rail,.025,steel,offshore);for(const [x,,z] of rail)tube([[x,.86,z],[x,1.38,z]],.02,steel,offshore);
  mesh(new T.BoxGeometry(.7,.4,.9),cream,offshore,[-1.12,1.02,6.0]);
  const ring=mesh(new T.TorusGeometry(.24,.075,12,48),new T.MeshStandardMaterial({color:'#df6e36',roughness:.6}),offshore,[1.48,1.05,5.7]);ring.rotation.y=Math.PI/2;
  this.distantBoat=boat.clone(true);this.distantBoat.scale.setScalar(4);this.distantBoat.position.set(-24,0,-75);this.distantBoat.rotation.y=.4;
  this.distantBoatDraft=-new T.Box3().setFromObject(this.distantBoat).min.y-.42;
  this.scene.add(this.distantBoat);
  this.selectNow('shore');return this;
 }
 selectNow(id){const location=LOCATIONS.find(s=>s.id===id);if(!location)throw Error('未知钓点');
  Object.entries(this.groups).forEach(([key,group])=>{group.visible=key===id;});
  this.distantBoat.visible=id==='offshore';
  this.current=id;this.water.waveScale.value=location.wave;window.oceanWaveScale=location.wave;
  this.water.shoreReady.value=id==='shore'?1:0;if(id==='shore')this.water.shoreMap.value=this.coast.map;
  this.water.wind.value=location.wind;this.water.seaTint.value.set(location.tint);this.water.shelfTint.value.set(location.shelf);
  this.water.reflectionTint.value.set(location.reflect);
  this.water.skyTransmission.value=location.light;this.water.seaMist.value=location.mist;this.water.boatFoam.value=id==='offshore'?1:0;
  this.onChange(location);return location;
 }
 async select(id){await this.ready;return this.selectNow(id);}
 update(time){
  const tide=window.oceanTideLevel||0;
  if(this.moored)this.moored.position.y=2+tide+Math.sin(time*.6)*.025;
  if(this.current==='offshore'){
   const boat=this.groups.offshore;
   // A weighted recent swell sample models the hull's inertia. The front
   // and rear (and the two sides) respond in the order the wave reaches them.
   const sample=(x,z)=>.52*oceanHeight(x,z,time)+.33*oceanHeight(x,z,time-.23)+.15*oceanHeight(x,z,time-.48)-tide;
   const fore=(sample(-.78,3.92)+sample(.78,3.92))*.5;
   const aft=(sample(-.88,9.15)+sample(.88,9.15))*.5;
   const port=(sample(-1.13,5.45)+sample(-1.13,7.65))*.5;
   const starboard=(sample(1.13,5.45)+sample(1.13,7.65))*.5;
   const trim=(slope,limit)=>slope/Math.sqrt(1+(slope/limit)**2);
   this.heave=(fore+aft+port+starboard)*.14;
   boat.rotation.set(trim(Math.atan2(fore-aft,5.23)*.62,.11),0,trim(Math.atan2(starboard-port,2.26)*.56,.10));
   movedPivot.copy(boatPivot).applyQuaternion(boat.quaternion);
   boat.position.copy(boatPivot).sub(movedPivot);boat.position.y+=tide+this.heave;
   boat.updateMatrixWorld(true);
   this.water.worldToHull.value.copy(boat.matrixWorld).invert();
   this.distantBoat.position.y=oceanHeight(-24,-75,time)*.74+tide*.26+this.distantBoatDraft;
  }else this.heave=0;
 }
}
window.FishingScenery=FishingScenery;
})();
