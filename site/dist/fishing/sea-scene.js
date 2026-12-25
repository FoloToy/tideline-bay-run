/* Original 3D marine scene. Three.js MIT, photo environment Poly Haven CC0. */
(()=>{'use strict';
const T=THREE,UP=new T.Vector3(0,1,0),clamp=Tide.clamp;
const rodFlex=t=>{
 const flex=clamp((t-.105)/.895,0,1);
 return .76*flex**1.07+.24*flex**2.15;
};
const rodSamples=Array.from({length:24},(_,i)=>rodFlex((i+.5)/24));
// Resolve the end tangent against the line departing the deformed tip.
// The straight-line angle from the grip is different once the blank flexes.
function limitRodTurn(requested,offset,axis,bend,length){
 const forward=offset.dot(axis),side=offset.dot(bend);
 const remainingSide=angle=>{
  let x=forward,y=side;
  for(const flex of rodSamples){x-=length/24*Math.cos(angle*flex);y-=length/24*Math.sin(angle*flex);}
  return y*Math.cos(angle)-x*Math.sin(angle);
 };
 if(remainingSide(requested)>=0)return requested;
 let low=0,high=requested;
 for(let i=0;i<12;i++){
  const middle=(low+high)*.5;
  if(remainingSide(middle)>0)low=middle;else high=middle;
 }
 return low;
}
// Integrate the rod's tangent over a fixed length. The lower grip section stays
// straight; progressively flexible upper sections turn toward line pressure.
class LoadedRodCurve extends T.Curve{
 constructor(base,axis,bend,length,angle){
  super();this.axis=axis.clone();this.bend=bend.clone();this.length=length;this.angle=angle;this.points=[base.clone()];
  for(let i=0;i<96;i++){const tangent=this.getTangent((i+.5)/96);this.points.push(this.points[i].clone().addScaledVector(tangent,length/96));}
 }
 getPoint(t,target=new T.Vector3()){const p=clamp(t,0,1)*96,i=Math.min(95,Math.floor(p));return target.copy(this.points[i]).lerp(this.points[i+1],p-i);}
  getTangent(t,target=new T.Vector3()){
   const angle=this.angle*rodFlex(t);
   return target.copy(this.axis).multiplyScalar(Math.cos(angle)).addScaledVector(this.bend,Math.sin(angle)).normalize();
  }
}
function spoolTraverseOffset(turns){
 const phase=((turns/4.6+.25)%1+1)%1;
 const traverse=1-Math.abs(2*phase-1),ease=.10;
 const stroke=traverse<ease?traverse*traverse/(2*ease):
  traverse>1-ease?1-ease-(1-traverse)**2/(2*ease):traverse-ease/2;
 return (stroke/(1-ease)-.5)*.068;
}
const rodFraming=lift=>{
 const amount=clamp((lift-.23)/.77,0,1);
 return amount*amount*(3-2*amount);
};
const rodAxis=lift=>{
 const elevation=(25+lift*55)*Math.PI/180;
 return new T.Vector3(-.285*Math.cos(elevation),Math.sin(elevation),-.9585*Math.cos(elevation)).normalize();
};
class SeaScene{
 constructor(canvas){
   this.canvas=canvas;this.time=0;this.tideTime=0;this.lastJump=0;this.fishId=null;
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  this.lens=new window.MotionFilm.Lens(this.renderer,'OCEAN');
  this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.04;
  this.scene=new T.Scene();this.scene.background=new T.Color('#a0c5d3');this.scene.fog=new T.FogExp2('#abc3d9',.00055);
  this.camera=new T.PerspectiveCamera(81,1,.03,12000);this.camera.position.set(0,2.5,7.5);this.camera.rotation.x=.085;
  this.ambient=new T.HemisphereLight('#d4eafa','#62706c',1.65);this.scene.add(this.ambient);
  const sun=this.sun=new T.DirectionalLight('#ffe6c3',3);sun.position.set(-35,45,-50);sun.target.position.set(0,2,5);this.scene.add(sun.target);this.scene.add(sun);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:1,far:140});sun.shadow.bias=-.00015;sun.shadow.normalBias=.001;
  this.buildWater();this.skyCache=new Map();this.environmentReady=this.setEnvironment('shore');
  this.headland=window.makeHeadland(this.scene);
  this.coastReady=createRockCoast(this.scene,this.waterUniforms);this.buildRod();this.buildFloat();this.buildParticles();this.hands=new FishingHands(this.scene,this.camera);
  this.scenery=new FishingScenery(this.scene,this.waterUniforms,this.coastReady,location=>{this.environmentReady=this.setEnvironment(location.id);});
  this.lureView=new FishingLureView(this.scene);
  this.fishRoot=new T.Group();this.scene.add(this.fishRoot);this.library=new FishLibrary();this.buildFishHook();this.injuryView=new FishInjuryView(this.scene);
  this.bodyUniforms={clock:{value:0},activity:{value:.04}};this.quality=Math.min(devicePixelRatio||1,1.5);
  this.resize=()=>{this.renderer.setPixelRatio(this.quality);this.renderer.setSize(innerWidth,innerHeight,false);this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.splash.material.uniforms.scale.value=innerHeight;};
  addEventListener('resize',this.resize);this.resize();this.frameTimes=[];this.slowFrames=0;
  this.stats={fps:0,frameMs:0,drawCalls:0,triangles:0,quality:this.quality,renderer:'WebGL'};
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dispatchEvent(new Event('sea-render-lost'));});
 }
 mat(color,metalness=0,roughness=.5){return new T.MeshStandardMaterial({color,metalness,roughness});}
 mesh(geometry,material,parent,pos,scale){const m=new T.Mesh(geometry,material);m.castShadow=m.receiveShadow=true;if(pos)m.position.set(...pos);if(scale)m.scale.set(...scale);parent.add(m);return m;}
 tube(a,b,r1,r2,mat,parent){const d=b.clone().sub(a);const m=this.mesh(new T.CylinderGeometry(r2,r1,d.length(),20),mat,parent);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(UP,d.normalize());return m;}
 async setEnvironment(id){
  this.requestedSky=id;
  const settings={shore:['offshore_cloud_sky.jpg',3,'#ffe6c3',1.65,'#abc3d9'],
   harbor:['harbor_sunset_sky.jpg',1.85,'#ffd1a3',1.8,'#adaaaf'],
   offshore:['offshore_overcast_sky.jpg',.86,'#c3d5e3',2.1,'#829aaf']};
  const [file,intensity,sun,ambient,fog]=settings[id];
  if(!this.skyCache.has(id)){
   const url=window.LAKESIDE_ASSETS?.skies?.[id]||'assets/sky/'+file;
   this.skyCache.set(id,new T.TextureLoader().loadAsync(url).then(texture=>{
    texture.colorSpace=T.SRGBColorSpace;
    const generator=new T.PMREMGenerator(this.renderer);
    const lighting=generator.fromEquirectangular(texture).texture;generator.dispose();
    return {map:texture,lighting};
   }).catch(()=>{this.skyCache.delete(id);return null;}));
  }
  const sky=await this.skyCache.get(id);
  if(!sky||this.requestedSky!==id)return false;
  if(!this.sky){
   this.sky=new T.Mesh(new T.SphereGeometry(900,48,32),new T.MeshBasicMaterial({map:sky.map,side:T.BackSide,fog:false,toneMapped:false,depthWrite:false}));
   this.sky.renderOrder=-1000;this.sky.position.y=2.5;this.scene.add(this.sky);this.scene.background=null;
  }
  this.sky.material.map=sky.map;this.waterUniforms.skyMap.value=sky.map;this.waterUniforms.skyReady.value=1;
  this.scene.environment=sky.lighting;this.sun.intensity=intensity;this.sun.color.set(sun);
  this.ambient.intensity=ambient;this.scene.fog.color.set(fog);this.activeSky=id;
  return true;
 }
 buildWater(){this.waterUniforms=createOcean(this.scene,this.camera);}
 buildRod(){
  this.rodGroup=new T.Group();this.scene.add(this.rodGroup);
  this.carbon=new T.MeshPhysicalMaterial({color:'#37a8ae',roughness:.25,metalness:.42,clearcoat:.85,clearcoatRoughness:.16});
  this.rodGeometry=new T.BufferGeometry();this.rodPositions=new Float32Array(49*10*3);this.rodGeometry.setAttribute('position',new T.BufferAttribute(this.rodPositions,3).setUsage(T.DynamicDrawUsage));
  const indices=[],uv=[];for(let i=0;i<=48;i++)for(let j=0;j<10;j++){uv.push(j/9,i/48);if(i<48&&j<9){const a=i*10+j;indices.push(a,a+10,a+1,a+1,a+10,a+11);}}
  this.rodGeometry.setIndex(indices);this.rodGeometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));this.mesh(this.rodGeometry,this.carbon,this.rodGroup).frustumCulled=false;
  const chrome=this.mat('#c4cbd1',.96,.16),ceramic=this.mat('#101820',.45,.24),gold=this.mat('#a7afb6',.94,.2);
  this.guides=[];this.guideFeet=[];for(let i=0;i<8;i++){const ring=new T.Group(),size=.017*(1-i/9)+.004;
   this.mesh(new T.TorusGeometry(size,.0025,6,22),chrome,ring).rotation.y=Math.PI/2;this.mesh(new T.TorusGeometry(size*.79,.0025,6,22),ceramic,ring).rotation.y=Math.PI/2;
   this.rodGroup.add(ring);this.guides.push(ring);this.guideFeet.push(this.mesh(new T.CylinderGeometry(.0015,.002,.027,8),chrome,this.rodGroup));}
  // Near-camera metric rig: 70 mm spool, 22 mm grip and 156 mm cork butt.
  // Moving an oversized reel farther away broke blank/hand proportions.
  this.handle=new T.Group();
  this.handle.scale.setScalar(.20);
  this.scene.add(this.handle);
  // Reference 1: long thin saddle, swept neck, black/chrome housing and
  // narrow violet accents. Keep the foot on the actual seat, with no bridge.
  const saddle=new T.Shape();
  saddle.moveTo(-.039,-.19);saddle.quadraticCurveTo(-.045,-.218,-.022,-.222);
  saddle.lineTo(.027,-.222);saddle.quadraticCurveTo(.044,-.22,.038,-.188);
  saddle.bezierCurveTo(.028,-.11,.025,.04,.033,.172);
  saddle.quadraticCurveTo(.034,.193,.014,.195);saddle.lineTo(-.022,.195);
  saddle.quadraticCurveTo(-.039,.19,-.038,.169);saddle.bezierCurveTo(-.027,.02,-.025,-.10,-.039,-.19);
  const footSlot=new T.Path();footSlot.absellipse(0,.006,.011,.092,0,Math.PI*2,true);saddle.holes.push(footSlot);
  const footGeometry=new T.ExtrudeGeometry(saddle,{depth:.013,bevelEnabled:true,bevelSize:.004,bevelThickness:.003,bevelSegments:3});
  this.reelFoot=this.mesh(footGeometry,chrome,this.handle,[0,-.12,-.052]);
  const graphite=new T.MeshPhysicalMaterial({color:'#333b40',metalness:.94,roughness:.18,clearcoat:.85,clearcoatRoughness:.17});
  const stemProfile=new T.Shape();
  stemProfile.moveTo(-.29,-.053);
  stemProfile.bezierCurveTo(-.20,-.064,-.224,-.18,-.247,-.23);
  stemProfile.bezierCurveTo(-.264,-.29,-.34,-.365,-.354,-.447);
  stemProfile.lineTo(-.141,-.462);
  stemProfile.bezierCurveTo(-.16,-.389,-.125,-.328,-.14,-.283);
  stemProfile.bezierCurveTo(-.174,-.216,-.183,-.116,-.155,-.053);
  stemProfile.closePath();
  const opening=new T.Path();
  opening.moveTo(-.229,-.257);opening.quadraticCurveTo(-.166,-.287,-.177,-.32);
  opening.lineTo(-.247,-.382);opening.quadraticCurveTo(-.268,-.386,-.262,-.351);
  opening.lineTo(-.242,-.273);opening.closePath();stemProfile.holes.push(opening);
  const toFrame=new T.Matrix4().set(0,0,1,-.024,1,0,0,0,0,1,0,0,0,0,0,1);
  const stemGeometry=new T.ExtrudeGeometry(stemProfile,{depth:.048,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:4,curveSegments:20});
  stemGeometry.applyMatrix4(toFrame);this.mesh(stemGeometry,graphite,this.handle);
  const neckHighlight=new T.CatmullRomCurve3([new T.Vector3(-.029,-.273,-.062),new T.Vector3(-.032,-.224,-.142),new T.Vector3(-.033,-.24,-.247),new T.Vector3(-.038,-.306,-.361),new T.Vector3(-.044,-.345,-.436)]);
  this.mesh(new T.TubeGeometry(neckHighlight,26,.005,7,false),chrome,this.handle);
  // The first photo shows a rounded asymmetric gearbox, with a silver
  // bearing collar and a polished perimeter on the black shell.
  const casingSections=[
   [-.421,-.518,.001,.001],[-.398,-.525,.049,.072],[-.343,-.529,.082,.092],
   [-.262,-.522,.101,.113],[-.175,-.523,.112,.12],[-.085,-.511,.102,.107],
   [-.013,-.506,.073,.084],[.044,-.504,.028,.040],[.050,-.505,.001,.001]
  ];
  const casingProfile=new T.CatmullRomCurve3(casingSections.map(([y,z,rx,rz])=>new T.Vector3(y,rx,rz)));
  const casingCenter=new T.SplineCurve(casingSections.map(([y,z])=>new T.Vector2(y,z)));
  const casingVertices=[],casingIndices=[];
  for(let i=0;i<=40;i++){
   const {x:y,y:rx,z:rz}=casingProfile.getPoint(i/40),center=casingCenter.getPoint(i/40).y;
   for(let j=0;j<48;j++){
    const angle=j/48*Math.PI*2;
    casingVertices.push(Math.cos(angle)*rx,y,center+Math.sin(angle)*rz);
    if(i<40){const a=i*48+j,b=i*48+(j+1)%48;casingIndices.push(a,a+48,b,b,a+48,b+48);}
   }
  }
  const housing=new T.BufferGeometry();
  housing.setAttribute('position',new T.Float32BufferAttribute(casingVertices,3));
  housing.setIndex(casingIndices);housing.computeVertexNormals();
  this.reelBody=this.mesh(housing,graphite,this.handle);
  const heel=new T.CatmullRomCurve3([new T.Vector3(-.05,-.395,-.545),new T.Vector3(-.073,-.355,-.589),new T.Vector3(-.084,-.29,-.624),new T.Vector3(-.081,-.20,-.636),new T.Vector3(-.072,-.105,-.607)]);
  this.mesh(new T.TubeGeometry(heel,32,.009,8,false),chrome,this.handle);
  const gearY=-.17,gearZ=-.52;
  const bearingProfile=[[.043,-.005],[.071,-.005],[.083,.008],[.084,.015],[.077,.024],[.064,.026],[.063,.041],[.049,.047],[.042,.047]];
  const bearing=this.mesh(new T.LatheGeometry(bearingProfile.map(p=>new T.Vector2(...p)),56),chrome,this.handle,[-.09,gearY,gearZ]);
  bearing.rotation.z=Math.PI/2;
  for(const [y,z] of [[-.274,-.463],[-.123,-.415],[-.245,-.607]]){
   const screw=this.mesh(new T.CylinderGeometry(.006,.006,.004,16),chrome,this.handle,[-.096,y,z]);
   screw.rotation.z=Math.PI/2;
  }
  this.spoolRoot=new T.Group();this.spoolRoot.position.set(0,.23,-.52);this.handle.add(this.spoolRoot);
  const profile=[[.14,-.175],[.175,-.174],[.18,-.166],[.174,-.158],[.132,-.152],[.13,-.081],[.161,-.075],[.164,-.062],[.13,-.052],[.128,.065],[.174,.074],[.185,.085],[.186,.098],[.171,.106],[.09,.109],[.07,.121],[.03,.121]].map(([r,y])=>new T.Vector2(r,y));
  this.mesh(new T.LatheGeometry(profile,64),chrome,this.spoolRoot);
  
  // Fine cross-laid PE braid, rather than oversized individual rope rings.
  const lineGreen='#32d789';
  const braidCanvas=document.createElement('canvas');braidCanvas.width=512;braidCanvas.height=256;const bc=braidCanvas.getContext('2d');bc.fillStyle='#22b771';bc.fillRect(0,0,512,256);bc.lineWidth=.7;
  for(let y=1;y<256;y+=4){
   bc.strokeStyle='#167b4e';bc.beginPath();bc.moveTo(0,y);bc.lineTo(512,y);bc.stroke();
   bc.strokeStyle='#43df91';bc.beginPath();bc.moveTo(0,y+1);bc.lineTo(512,y+1);bc.stroke();
  }
  for(let x=-256;x<512;x+=7){bc.strokeStyle='#11482955';bc.beginPath();bc.moveTo(x,0);bc.lineTo(x+256,256);bc.stroke();}
  const braidMap=new T.CanvasTexture(braidCanvas);braidMap.colorSpace=T.SRGBColorSpace;
  const braidMaterial=new T.MeshStandardMaterial({map:braidMap,bumpMap:braidMap,bumpScale:.00025,roughness:.73,emissiveMap:braidMap,emissive:0xffffff,emissiveIntensity:.18});
  this.woundLineRadius=.139;
  this.woundLine=this.mesh(new T.CylinderGeometry(this.woundLineRadius,this.woundLineRadius,.119,96),braidMaterial,this.spoolRoot,[0,.006,0]);
  const violet=this.mat('#5d7484',.82,.28);
  // Map a chamfered perforated skirt segment onto the spool. Repeated
  // short segments keep the round shape between the large and small holes.
  const radius=.176,count=12,segment=2*Math.PI*radius/count;
  const panel=new T.Shape();
  panel.moveTo(0,0);panel.lineTo(segment,0);panel.lineTo(segment,.088);panel.lineTo(0,.088);panel.closePath();
  for(const [u,y,xRadius,yRadius] of [[.49,.043,.015,.022],[.23,.071,.006,.006],[.75,.018,.007,.007]]){
   const hole=new T.Path();
   hole.absellipse(u*segment,y,xRadius,yRadius,0,Math.PI*2,true);
   panel.holes.push(hole);
  }
  const panelGeometry=new T.ExtrudeGeometry(panel,{depth:.004,bevelEnabled:false,curveSegments:10});
  const positions=panelGeometry.attributes.position;
  for(let i=0;i<positions.count;i++){
   const angle=positions.getX(i)/radius,y=positions.getY(i);
   const r=radius+positions.getZ(i)-.007*y/.088;
   positions.setXYZ(i,Math.sin(angle)*r,y-.166,Math.cos(angle)*r);
  }
  panelGeometry.computeVertexNormals();
  const skirtMaterial=graphite.clone();skirtMaterial.side=T.DoubleSide;
  for(let i=0;i<count;i++)this.mesh(panelGeometry,skirtMaterial,this.spoolRoot).rotation.y=i*2*Math.PI/count;
  for(const [r,y] of [[.18,-.164],[.166,-.077],[.184,.09]]){
   this.mesh(new T.TorusGeometry(r,.0025,8,80),violet,this.spoolRoot,[0,y,0]).rotation.x=Math.PI/2;
  }
  const cap=this.mesh(new T.CylinderGeometry(.062,.081,.031,56),graphite,this.spoolRoot,[0,.128,0]);
  const capPositions=cap.geometry.attributes.position;
  for(let i=0;i<capPositions.count;i++){
   const x=capPositions.getX(i),z=capPositions.getZ(i),angle=Math.atan2(z,x);
   const flare=1+.13*Math.cos(angle*3);
   capPositions.setX(i,x*flare);capPositions.setZ(i,z*flare);
  }
  cap.geometry.computeVertexNormals();
  this.bail=new T.Group();this.bail.position.copy(this.spoolRoot.position);this.handle.add(this.bail);
  // Extend the original 0.12-radius hub into the spool skirt without
  // changing its diameter. The assembled reel doesn't render the spindle.
  const rotorCoverProfile=[
   [0,-.2175],[.100,-.2175],[.119,-.146],[.120,-.1425],
   [.120,-.124],[.118,-.122],[0,-.122]
  ];
  const rotorCover=new T.LatheGeometry(rotorCoverProfile.map(point=>new T.Vector2(...point)),64);
  this.rotorCover=this.mesh(rotorCover,graphite,this.bail);
  // The bail is supported by two broad rotor cheeks with open windows.
  const cheek=new T.Shape();
  cheek.moveTo(-.218,.095);cheek.bezierCurveTo(-.181,.09,-.10,.135,-.068,.191);
  cheek.quadraticCurveTo(-.05,.22,-.096,.219);cheek.bezierCurveTo(-.155,.216,-.203,.16,-.228,.128);cheek.closePath();
  const window=new T.Path();
  window.moveTo(-.191,.13);window.quadraticCurveTo(-.146,.14,-.104,.19);
  window.quadraticCurveTo(-.151,.186,-.191,.145);window.closePath();cheek.holes.push(window);
  const cheekGeometry=new T.ExtrudeGeometry(cheek,{depth:.047,bevelEnabled:true,bevelSize:.006,bevelThickness:.004,bevelSegments:3,curveSegments:18});
  cheekGeometry.applyMatrix4(toFrame);
  for(const side of [-1,1]){
   const rotorArm=this.mesh(cheekGeometry,graphite,this.bail);rotorArm.rotation.y=side<0?-Math.PI/2:Math.PI/2;
   const pivot=this.mesh(new T.SphereGeometry(.031,22,12),chrome,this.bail,[side*.203,-.088,0],[.72,1.28,1]);
   pivot.name='Bail hinge';
  }
  const bailCurve=new T.CatmullRomCurve3([
   new T.Vector3(-.203,0,0),new T.Vector3(-.225,.147,.028),new T.Vector3(-.14,.30,.143),
   new T.Vector3(0,.329,.200),new T.Vector3(.16,.253,.123),new T.Vector3(.216,.12,.035),new T.Vector3(.203,0,0)
  ]);
  this.bailWire=this.mesh(new T.TubeGeometry(bailCurve,48,.005,8,false),chrome,this.bail,[0,-.088,0]);
  // The bearing sits inside the line roller. The line rides in the groove
  // outside the bearing, between the two polished shoulders.
  this.lineRoller=new T.Group();
  this.lineRoller.position.set(-.203,-.035,0);
  this.bail.add(this.lineRoller);
  const rollerProfile=[[.018,-.02],[.022,-.02],[.022,-.013],[.017,-.008],[.0135,-.004],
   [.0135,.004],[.017,.008],[.022,.013],[.022,.02],[.018,.02]];
  const roller=this.mesh(new T.LatheGeometry(rollerProfile.map(p=>new T.Vector2(...p)),48),chrome,this.lineRoller);
  roller.rotation.z=Math.PI/2;
  this.tube(new T.Vector3(-.203,-.087,0),new T.Vector3(-.224,-.036,0),.018,.013,graphite,this.bail);
  this.crank=new T.Group();this.crank.position.set(-.12,-.17,-.52);this.handle.add(this.crank);
  const forgedArm=new T.Shape();forgedArm.moveTo(0,-.018);forgedArm.bezierCurveTo(-.11,-.015,-.12,.12,-.21,.163);forgedArm.lineTo(-.31,.187);forgedArm.lineTo(-.31,.213);forgedArm.bezierCurveTo(-.10,.205,-.14,.048,0,.018);forgedArm.closePath();
  const armGeometry=new T.ExtrudeGeometry(forgedArm,{depth:.012,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:3,curveSegments:32});armGeometry.translate(0,0,-.006);this.mesh(armGeometry,chrome,this.crank);
  this.tube(new T.Vector3(-.30,.2,0),new T.Vector3(-.39,.2,0),.016,.016,chrome,this.crank);
  const foam=this.mat('#12171b',.02,.95);
  this.crankKnob=this.mesh(new T.SphereGeometry(.047,32,24),foam,this.crank,[-.39,.2,0],[1.22,.78,.91]);
  const knobInsert=this.mesh(new T.TorusGeometry(.03,.003,8,32),this.mat('#9f70aa',.85,.23),this.crank,[-.438,.2,0]);
  knobInsert.rotation.y=Math.PI/2;knobInsert.scale.set(.65,1.4,1);
  // A natural slight left roll reveals the spool beside the holding fingers.
  this.reelFrame=new T.Group();this.reelFrame.rotation.y=.67;this.reelFrame.position.z=0;
  for(const child of [...this.handle.children])this.reelFrame.add(child);
  this.handle.add(this.reelFrame);
  
  this.lineGeometry=new T.BufferGeometry();this.linePositions=new Float32Array(65*3);this.lineGeometry.setAttribute('position',new T.BufferAttribute(this.linePositions,3).setUsage(T.DynamicDrawUsage));
  this.line=new T.Line(this.lineGeometry,new T.LineBasicMaterial({color:lineGreen,transparent:true,opacity:.86,toneMapped:false}));this.line.frustumCulled=false;this.scene.add(this.line);
  this.guideLineGeometry=new T.BufferGeometry();this.guideLinePosition=new Float32Array(3*(this.guides.length+12));this.guideLineGeometry.setAttribute('position',new T.BufferAttribute(this.guideLinePosition,3).setUsage(T.DynamicDrawUsage));
  this.guideLine=new T.Line(this.guideLineGeometry,new T.LineBasicMaterial({color:lineGreen,transparent:true,opacity:.8,toneMapped:false}));this.guideLine.frustumCulled=false;this.scene.add(this.guideLine);
  const wrapGeometry=new T.BufferGeometry();
  this.windingPositions=new Float32Array(25*3);
  wrapGeometry.setAttribute('position',new T.BufferAttribute(this.windingPositions,3).setUsage(T.DynamicDrawUsage));
  this.windingTrail=new T.Line(wrapGeometry,this.guideLine.material);
  this.windingTrail.frustumCulled=false;this.spoolRoot.add(this.windingTrail);
  // The cork contact surface is registered in the closed-hand plate.
  this.mesh(new T.CylinderGeometry(.035,.045,.049,32),gold,this.handle,[0,.445,0]);
  // Near-camera reel and guide rings have high vertex detail; skip casting them into the sun shadow map every frame.
  this.handle.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  for(const g of this.guides)g.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  for(const f of this.guideFeet)f.castShadow=false;
  this.rodBase=new T.Vector3();this.rodTip=new T.Vector3();
  this._q=new T.Quaternion();this._q2=new T.Quaternion();this._v=new T.Vector3();this._v2=new T.Vector3();this._v3=new T.Vector3();this._xAxis=new T.Vector3(1,0,0);
 }
 buildFloat(){
  this.float=new T.Group();this.float.userData.type='abo';this.scene.add(this.float);
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;const c=canvas.getContext('2d');
  c.fillStyle='#101c24';c.fillRect(0,0,256,512);c.fillStyle='#ff1744';c.fillRect(0,0,256,285);
  c.fillStyle='#ffffff';c.fillRect(0,272,256,11);c.fillStyle='#101c24';c.fillRect(0,283,256,8);
  c.fillStyle='#fff7db';c.font='bold 29px Arial';c.textAlign='center';
  for(const x of [43,128,213])c.fillText('3B',x,195);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const profile=[[.004,-.072],[.018,-.06],[.032,-.038],[.042,-.012],[.043,.012],[.034,.04],[.02,.059],[.004,.067]].map(([x,y])=>new T.Vector2(x,y));
  const smoothProfile=new T.SplineCurve(profile).getPoints(64);smoothProfile.forEach(p=>{p.x=Math.max(.0038,p.x);});
  this.mesh(new T.LatheGeometry(smoothProfile,64),new T.MeshPhysicalMaterial({map,roughness:.48,metalness:0,clearcoat:.22,clearcoatRoughness:.35,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.14}),this.float);
  const ceramic=this.mat('#e5dcc1',.05,.24);
  for(const y of [-.071,.067])this.mesh(new T.TorusGeometry(.0047,.0012,8,24),ceramic,this.float,[0,y,0]).rotation.x=Math.PI/2;
  this.mesh(new T.CylinderGeometry(.0035,.0035,.137,16),this.mat('#111918'),this.float,[0,-.002,0]);
  this.mesh(new T.CircleGeometry(.0034,24),new T.MeshBasicMaterial({color:'#080c0b'}),this.float,[0,.0675,0]).rotation.x=-Math.PI/2;
 }
 fishScale(fish){
  // Models share a normalized length. A measured visual exaggeration keeps
  // large fish visibly larger at the same distance in the wide camera.
  const shapeFactor={slender:1.22,bill:1.55,sail:1.5,deep:.88,grouper:.94,mahi:1.12}[fish.shape]||1;
  return .205*Math.pow(clamp(fish.kg,.05,68),.435)*shapeFactor;
 }
 buildFishHook(){
  const hook=this.fishHook=new T.Group();hook.visible=false;this.scene.add(hook);
  const steel=new T.MeshPhysicalMaterial({color:'#b59455',metalness:.64,roughness:.28,clearcoat:.55});
  const points=[[.60,.61],[.64,.14],[.39,-.34],[-.02,-.49],[-.32,-.36],[-.28,-.14],[-.08,0]].map(([x,y])=>new T.Vector3(x,y,0));
  this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),32,.039,8,false),steel,hook);
  this.hookEye=new T.Vector3(.60,.74,0);
  this.mesh(new T.TorusGeometry(.133,.039,8,22),steel,hook,this.hookEye.toArray());
  this.fishHookBend=points[4];this.fishHookInnerPoint=points.at(-1);
  this.fishHookPoint=new T.Vector3(.14,0,0);
  const sharpen=(start,end,width)=>{
   const direction=end.clone().sub(start);
   const cone=this.mesh(new T.ConeGeometry(width,direction.length(),9),steel,hook,start.clone().lerp(end,.5).toArray());
   cone.quaternion.setFromUnitVectors(UP,direction.normalize());
  };
  sharpen(points.at(-1),this.fishHookPoint,.039);
  sharpen(new T.Vector3(-.063,0,0),new T.Vector3(-.16,-.08,0),.022);
 }
 seatFishHook(game,target){
  this.fishRoot.updateMatrixWorld(true);
  const seat=this.mouthSeats[game.hookSeat??0];
  const pose=this.fishRoot.matrixWorld;
  // The point returns through the lip from inside, along its local surface
  // normal. The mouth mesh naturally occludes the bend and barb.
  const across=seat.outward.clone().transformDirection(pose);
  const up=UP.clone().addScaledVector(across,-UP.dot(across)).normalize();
  const basis=new T.Matrix4().makeBasis(across,up,across.clone().cross(up));
  this.fishHook.position.copy(this.fishRoot.localToWorld(seat.point.clone()));
  this.fishHook.quaternion.setFromRotationMatrix(basis);
  const hookScale=clamp(.019+.012*Math.sqrt(game.fish.kg),.024,.067);
  this.fishHook.scale.setScalar(hookScale);
  this.fishHook.visible=true;
  return target.copy(this.fishHook.localToWorld(this.hookEye.clone()));
 }
 keepCatchAboveWaves(time,dt){
  this.fishRoot.updateMatrixWorld(true);
  const world=this.fishRoot.matrixWorld,point=new T.Vector3();
  const view=new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse).elements;
  const lowerMargin=.92,raisePerMeter=view[5]+lowerMargin*view[7];
  let lift=0;
  for(const {min,max} of this.fishSections){
   let bottom=Infinity,crest=-Infinity;
   for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z-.025,max.z+.025]){
    point.set(x,y,z).applyMatrix4(world);
    bottom=Math.min(bottom,point.y);
    crest=Math.max(crest,oceanHeight(point.x,point.z,time));
    const clipY=view[1]*point.x+view[5]*point.y+view[9]*point.z+view[13];
    const clipW=view[3]*point.x+view[7]*point.y+view[11]*point.z+view[15];
    // Keep the lowest fin inside the fixed lens without zooming the camera.
    lift=Math.max(lift,(-lowerMargin*clipW-clipY)/raisePerMeter);
   }
   point.copy(min).lerp(max,.5).applyMatrix4(world);
   crest=Math.max(crest,oceanHeight(point.x,point.z,time));
   lift=Math.max(lift,crest+.15-bottom);
  }
  const previous=this.catchHeightOffset??0;
  this.catchHeightOffset=dt>0?Math.max(lift,previous*Math.exp(-dt*3)):lift;
  this.fishRoot.position.y+=this.catchHeightOffset;
 }
 loadPhotoFish(fish){
  this.fishId=fish.id;const expected=fish.id;
  this.modelReady=this.library.load(fish.id).then(template=>{
   if(this.fishId!==expected)return;
   while(this.fishRoot.children.length){const old=this.fishRoot.children[0];this.fishRoot.remove(old);old.traverse(o=>o.material?.dispose());}
   const model=template.clone(true);this.fishRoot.add(model);this.fishBodyHeight=new T.Box3().setFromObject(model).getSize(new T.Vector3()).y;
   const flankRay=new T.Raycaster(new T.Vector3(.25,0,3),new T.Vector3(0,0,-1));
   this.flankInjury=flankRay.intersectObjects(template.children,true)[0]?.point;
   this.bodyUniforms={clock:{value:0},activity:{value:.04},...this.injuryView.uniforms};
   model.traverse(o=>{if(!o.isMesh)return;o.material=o.material.clone();o.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,this.bodyUniforms);shader.vertexShader='uniform float clock;uniform float activity;varying vec3 fishSurface;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfishSurface=position;float tail=pow(clamp((1.15-position.x)/2.4,0.,1.),2.);transformed.z+=sin(clock*12.+position.x*4.8)*tail*activity;');
    this.injuryView.shade(shader);
   };});
   this.mouthSeats=template.userData.mouth;this.fishSections=template.userData.sections;this.catchHeightOffset=0;this.modelLoaded=expected;
  }).catch(error=>dispatchEvent(new CustomEvent('fish-asset-error',{detail:error.message})));
 }
 buildParticles(){
  this.particleData=Array.from({length:320},()=>({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0}));this.particlePosition=new Float32Array(960);this.particleAlpha=new Float32Array(320);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(this.particlePosition,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('alpha',new T.BufferAttribute(this.particleAlpha,1).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{scale:{value:innerHeight}},
   vertexShader:`
    attribute float alpha;
    varying float a;
    varying float seed;
    uniform float scale;
    void main(){
     a=alpha; seed=fract(dot(position,vec3(14.7,37.9,81.4)));
     vec4 v=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*v;
     gl_PointSize=clamp(scale*mix(.008,.019,seed)/max(1.,-v.z),1.,8.);
    }`,
   fragmentShader:`
    varying float a;
    varying float seed;
    void main(){
     vec2 uv=gl_PointCoord-.5;
     uv.x*=mix(1.1,1.85,seed);
     float body=1.-smoothstep(.18,.49,length(uv));
     float glint=exp(-26.*length(uv+vec2(.075,.11)));
     if(body<.01)discard;
     gl_FragColor=vec4(mix(vec3(.52,.75,.78),vec3(.92,.98,1.),glint*.65),a*body*.87);
    }`
  });
  this.splash=new T.Points(geometry,material);this.splash.frustumCulled=false;this.scene.add(this.splash);
 }
 emitSplash(position,count,strength=1,wall=null){
  if(!wall){this.waterUniforms.ripple.value.copy(position);this.waterUniforms.impact.value=this.time;}
  const surface=Math.max(oceanHeight(position.x,position.z,this.time)+.025,position.y);
  for(const p of this.particleData){
   if(count<=0)break;if(p.life>0)continue;
   const angle=Math.random()*Math.PI*2,spread=Math.sqrt(Math.random())*strength;
   Object.assign(p,{life:.28+Math.random()*.56,x:position.x+Math.cos(angle)*spread*.14,y:surface,z:position.z+Math.sin(angle)*spread*.14,
    vx:Math.cos(angle)*spread*1.45+(wall?.awayX||0)*strength*.85,vy:(.65+Math.random()*2.8)*strength,
    vz:Math.sin(angle)*spread*1.45+(wall?.awayZ||0)*strength*.85});
   count--;
  }
 }
 updateWaveSpray(dt){
  if(dt<=0||this.time<(this.nextWaveSpray||0))return;
  this.nextWaveSpray=this.time+.22;
  const shore=this.scenery.current==='shore',boat=this.scenery.current==='offshore';
  if(!shore&&!boat)return;
  const edges=shore?(this.scenery.coast?.sprayEdges||[]):[
   {x:-1.28,z:4.24,surface:.12,awayX:-1,awayZ:-.22},
   {x:1.26,z:4.22,surface:.12,awayX:1,awayZ:-.22},
   {x:.3,z:3.28,surface:.16,awayX:.1,awayZ:-1}
  ];
  let bursts=0;
  for(const edge of edges){
   const location=new T.Vector3(edge.x,edge.surface,edge.z);
   if(boat)this.scenery.groups.offshore.localToWorld(location);
   const {x,z}=location;
   const y=oceanHeight(x,z,this.time),growth=y-oceanHeight(x,z,this.time-.24);
   const contact=y-location.y;
   if(growth>(boat?.076:.048)&&contact>-.09&&contact<growth+.13){
    const power=Math.min(boat?.86:.49,.27+growth*2.1);
    this.emitSplash(new T.Vector3(x,y,z),Math.round(4+growth*31),power,edge);
    if(++bursts===3)break;
   }
  }
 }
 castLift(g){
  // Motion players have already wound up. Follow their actual rod through
  // release, with a brief damped recoil, rather than playing a second wind-up.
  if(g.thrown && g.phase==='casting'){
    return clamp(g.lift + .13*Math.exp(-6*g.phaseTime)*Math.sin(24*g.phaseTime),0,1);
  }
  const castProgress=clamp(g.phaseTime/(g.method==='lure'?1.8:1.2),0,1);
  return g.castCharge!=null?.12+.62*g.castCharge:g.phase==='casting'?(g.castPower!=null?(castProgress<.38?(.12+.62*g.castPower)*(1-castProgress/.38):.08*Math.sin((castProgress-.38)/.62*Math.PI)):clamp(castProgress<.32?castProgress/.32:1-(castProgress-.32)/.28,0,1)*.85):g.lift;
 }
 gripPosition(lift,target){
  const frame=rodFraming(lift);
  // Keep both hands on screen in portrait. Move the rod, reel and line together.
  const portrait=clamp((1-this.camera.aspect)/.6,0,1);
  target.set(.20+frame*.035-.103*portrait,2.46-frame*.195-.047*portrait,7-frame*.30);
  if(this.scenery.current==='offshore')this.scenery.groups.offshore.localToWorld(target);
  return target;
 }
 gripAxis(lift,lean=0){
  const axis=rodAxis(lift);
  if(lean){
   const a=clamp(lean,-1,1)*.36;
   axis.applyAxisAngle(new T.Vector3(0,0,-1),a).normalize();
  }
  if(this.scenery.current==='offshore')axis.applyQuaternion(this.scenery.groups.offshore.quaternion);
  return axis;
 }
 updateRod(g,target,dt=0,lift=this.castLift(g)){
  const base=this.gripPosition(lift,this.rodBase),axis=this.gripAxis(lift,g.phase==='fight'?(g.lean||0):0);
  const fighting=g.phase==='fight',lineDirection=target.clone().sub(base).normalize();
  const bend=fighting?lineDirection.clone():new T.Vector3(0,-1,0);
  bend.addScaledVector(axis,-bend.dot(axis));const transverse=bend.length();
  if(transverse<.0001){bend.set(0,-1,0).addScaledVector(axis,axis.y);if(bend.lengthSq()<.0001)bend.set(1,0,0);}
  bend.normalize();
  const leverage=clamp(transverse/.65,0,1),load=clamp(g.tension*.8+g.surge*.4+(g.strikeShock||0)*.4,0,1);
  const pressure=clamp(g.surge*.35+clamp(g.lineOutRate/2,0,1)*.35+lift*.30,0,1);
   const mass=clamp(Math.log1p(Math.max(.1,g.fish?.kg||1))/Math.log(26),0,1);
   const force=clamp((g.fishPull||0)/140,0,1);
   let degrees=fighting?(g.dragActive?(16+96*mass+18*mass**3)*(.65+.35*pressure)*leverage:(3+(15+52*mass+9*mass**3)*load)*leverage):2;
   if(g.thrown&&g.phase==='casting')degrees+=16*g.castPower*Math.exp(-8*g.phaseTime);
   if(fighting&&g.dragActive)degrees=clamp(degrees+Math.sin(g.phaseTime*11)*g.surge*(.3+force*.4),0,130);
  const length=3.35,start=base.clone().addScaledVector(axis,.09);
  const requested=fighting?limitRodTurn(degrees*Math.PI/180,target.clone().sub(start),axis,bend,length):degrees*Math.PI/180;
  if(dt<=0||this.rodBendAngle==null)this.rodBendAngle=requested;
  else this.rodBendAngle+=(requested-this.rodBendAngle)*(1-Math.exp(-dt*(requested>this.rodBendAngle?12:6)));
  this.rodCurve=new LoadedRodCurve(start,axis,bend,length,this.rodBendAngle);const tip=this.rodTip.copy(this.rodCurve.getPoint(1));
  this.rodMetrics={gripDegrees:25+lift*55,tipBendDegrees:this.rodBendAngle*180/Math.PI,tipElevationDegrees:Math.asin(this.rodCurve.getTangent(1).y)*180/Math.PI,length,leverage};
  const q=this._q,q2=this._q2,radial=this._v,pt=this._v2,tan=this._v3;
  for(let i=0;i<=48;i++){const t=i/48;this.rodCurve.getPoint(t,pt);this.rodCurve.getTangent(t,tan).normalize();q.setFromUnitVectors(UP,tan);const radius=.006*(1-t)+.0007;
   for(let j=0;j<10;j++){const a=j/9*Math.PI*2;radial.set(Math.cos(a)*radius,0,Math.sin(a)*radius).applyQuaternion(q).add(pt);const ix=(i*10+j)*3;this.rodPositions[ix]=radial.x;this.rodPositions[ix+1]=radial.y;this.rodPositions[ix+2]=radial.z;}}
  this.rodGeometry.attributes.position.needsUpdate=true;this.rodGeometry.computeVertexNormals();
  this.guides.forEach((ring,i)=>{const t=.23+i*.108;this.rodCurve.getPoint(t,pt);this.rodCurve.getTangent(t,tan);q2.setFromUnitVectors(UP,tan);radial.set(0,0,-1).applyQuaternion(q2);ring.position.copy(pt).addScaledVector(radial,.027);ring.quaternion.setFromUnitVectors(this._xAxis,tan);this.guideFeet[i].position.copy(pt).addScaledVector(radial,.0135);this.guideFeet[i].quaternion.setFromUnitVectors(UP,radial);});
  this.handle.position.copy(base);this.handle.quaternion.setFromUnitVectors(UP,this.rodCurve.getTangent(0).normalize());
  const handTurns=g.handTurns??g.turns;this.crank.rotation.x=-handTurns*Math.PI*2;
  // Retrieve winds the rotor around an oscillating spool; drag rotates the
  // spool in reverse. A spinning reel is not a rotating baitcaster drum.
  this.bail.rotation.y=handTurns*Math.PI*2*(g.reelGearRatio??6.2);
  this.bailWire.rotation.x=g.phase==='casting'?1.15:0;
  // The worm gear traverses at a nearly uniform rate, easing only at the
  // ends. Rotation for drag stays independent of axial travel.
  const gearRatio=g.reelGearRatio??6.2;
  this.spoolRoot.position.y=.23+spoolTraverseOffset(handTurns);
  this.spoolRoot.rotation.y=-g.dragTurns*Math.PI*2;
  this.hands.update(this.handle,this.crankKnob,-handTurns,lift,rodFraming(lift));
  this.updateReelLine(g.phase==='casting',tip,handTurns,gearRatio);
  const sag=g.phase==='caught'?0:g.phase==='fight'?(g.dragActive?0:Math.max(.03,(1-g.tension)*.28)):1.1;
  for(let i=0;i<=64;i++){const t=i/64,ix=i*3;this.linePositions[ix]=tip.x+(target.x-tip.x)*t;this.linePositions[ix+1]=tip.y+(target.y-tip.y)*t-Math.sin(t*Math.PI)*sag;this.linePositions[ix+2]=tip.z+(target.z-tip.z)*t;}
  this.lineGeometry.attributes.position.needsUpdate=true;this.line.visible=['casting','retrieving','waiting','nibbling','bite','fight','caught'].includes(g.phase);
 }
 updateReelLine(casting,tip,handTurns,gearRatio){
  this.bail.updateWorldMatrix(true,false);
  this.spoolRoot.updateWorldMatrix(true,false);
  const firstGuide=this.bail.worldToLocal(this.guides[0].position.clone());
  const path=[];
  this.windingTrail.visible=!casting;
  if(casting){
   // When the bail is open, the departing line clears the front spool lip.
   const guideFromSpool=this.spoolRoot.worldToLocal(this.guides[0].position.clone());
   const angle=Math.atan2(guideFromSpool.z,guideFromSpool.x);
   path.push(this.spoolRoot.localToWorld(new T.Vector3(.187*Math.cos(angle),.107,.187*Math.sin(angle))));
  }else{
   const roller=this.lineRoller.position,r=this.woundLineRadius;
   const radial=Math.hypot(roller.x,roller.z);
   const takeoffAngle=Math.atan2(roller.z,roller.x)+Math.acos(r/radial);
   const traverse=this.spoolRoot.position.y-this.bail.position.y;
   const windingY=.006-traverse;
   const takeoff=new T.Vector3(r*Math.cos(takeoffAngle),traverse+windingY,r*Math.sin(takeoffAngle));
   const wrapRadius=.0147;
   const incoming=takeoff.clone().sub(roller),outgoing=firstGuide.clone().sub(roller);
   const tangent=point=>Math.acos(clamp(wrapRadius/Math.hypot(point.y,point.z),0,1));
   const angleIn=Math.atan2(incoming.z,incoming.y),angleOut=Math.atan2(outgoing.z,outgoing.y);
   const fullTurn=Math.PI*2;
   const arc=direction=>{
    const from=angleIn+direction*tangent(incoming),to=angleOut-direction*tangent(outgoing);
    const length=((direction*(to-from))%fullTurn+fullTurn)%fullTurn;
    return {from,length,direction};
   };
   const clockwise=arc(-1),counterclockwise=arc(1);
   const wrap=clockwise.length<counterclockwise.length?clockwise:counterclockwise;
   const takeoffWorld=this.bail.localToWorld(takeoff);
   path.push(takeoffWorld);
   // Trace the most recent wrap back from the current point of contact.
   const spoolContact=this.spoolRoot.worldToLocal(takeoffWorld.clone());
   const contactAngle=Math.atan2(spoolContact.z,spoolContact.x);
   for(let i=0;i<=24;i++){
    const fraction=i/24,angle=contactAngle+fullTurn*fraction;
    const y=.006-spoolTraverseOffset(handTurns-fraction/gearRatio);
    this.windingPositions.set([(r+.0014)*Math.cos(angle),y,(r+.0014)*Math.sin(angle)],i*3);
   }
   this.windingTrail.geometry.attributes.position.needsUpdate=true;
   for(let i=0;i<=8;i++){
    const angle=wrap.from+wrap.direction*wrap.length*i/8;
    path.push(this.bail.localToWorld(new T.Vector3(roller.x,roller.y+wrapRadius*Math.cos(angle),roller.z+wrapRadius*Math.sin(angle))));
   }
  }
  path.push(...this.guides.map(guide=>guide.position),tip);
  path.forEach((point,i)=>point.toArray(this.guideLinePosition,i*3));
  this.guideLineGeometry.setDrawRange(0,path.length);
  this.guideLineGeometry.attributes.position.needsUpdate=true;
 }
 render(g,dt,frameMs=dt*1000){
  const start=performance.now();this.time+=dt;
  if(!g.paused)this.tideTime+=dt;
  const t=this.time;this.waterUniforms.time.value=t;this.waterUniforms.tideLevel.value=window.oceanTideLevel=fishingTideLevel(this.tideTime);
  this.scenery.update(t);
  this.headland(t,this.scenery.current==='shore');
  const offshore=this.scenery.current==='offshore';
  const shake=g.phase==='fight'&&!g.paused&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?
   (g.tension>.84?(g.tension-.84)/.16*.018:0)+(g.dragActive?clamp((g.lineOutRate||0)/6,0,1)*.010:0):0;
  this.camera.position.set(shake?Math.sin(t*53)*shake:0,2.5+(offshore?0:Math.sin(t*.7)*.024)+(shake?Math.cos(t*61)*shake*.7:0),7.5);
  if(offshore)this.scenery.groups.offshore.localToWorld(this.camera.position);
  // The deck moves under a mostly level viewpoint. Raising the rod doesn't
  // change the lens or pitch the horizon.
  this.camera.rotation.x=.085;this.camera.rotation.z=(offshore?this.scenery.groups.offshore.rotation.z*.10:0)+(shake?Math.sin(t*47)*shake*.35:0);
  this.camera.updateMatrixWorld(true);
  const lift=this.castLift(g);
  const active=['casting','retrieving','waiting','nibbling','bite','fight'].includes(g.phase),z=3-g.distance*.73;
  if(g.phase==='casting'||g.phase==='ready'){this.lastJump=g.jumpSerial;this.wasJumping=false;}
  const lateral=g.phase==='fight'?Math.min(g.distance*.34,.6+Math.sqrt(g.fish.kg)*1.35)*(.35+.65*g.stamina):0;
  // Float casts land in a stable lane to the left of the foreground hands.
  const openWaterLane=-.32*(7.5-z);
  const castLane=g.method==='lure'?0:Math.max(this.scenery.current==='harbor'?-8.2:-Infinity,openWaterLane);
  const laneSwing=g.phase==='fight'?(g.fishLane||0)*lateral+Math.sin(g.phaseTime*(g.fish.bursts>1?1.15:.72))*lateral*.22:0;
  const target=new T.Vector3(castLane+laneSwing+g.floatSide,0,z);
  const surface=oceanHeight(target.x,target.z,t);
  // A modest screen-space minimum keeps the Abo readable on wide lenses.
  // This is a display aid, not a claim about real tackle dimensions.
  target.y=surface;
  const floatDepthInView=-target.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
  const floatScale=clamp(11*2*floatDepthInView*Math.tan(this.camera.fov*Math.PI/360)/(innerHeight*.086),1.5,14);
  this.float.scale.setScalar(floatScale);
  const floatDip=g.floatDepth*.28*floatScale;
  target.y=surface+.042-floatDip;
  this.float.visible=g.method==='float'&&active&&g.phase!=='fight';this.float.position.set(target.x,surface-.025*floatScale-floatDip,z);this.float.rotation.set(Math.sin(t*1.5)*.05,0,g.floatTilt+Math.sin(t)*.03);
  if(this.float.visible&&g.phase!=='casting')target.copy(this.float.localToWorld(new T.Vector3(0,.067,0)));
  if(g.phase==='casting'){
    const q=clamp(g.phaseTime/(g.method==='lure'?1.8:1.2),0,1);
    if(!this.launchTip) this.launchTip=this.rodTip.clone();
    const from=g.thrown ? this.launchTip : new T.Vector3(0,1.5,4);
    target.lerpVectors(from,target,q);
    target.y+=4*q*(1-q)*(g.method==='lure'?6.1:1.8+1.15*(g.castPower||.5));
    this.float.position.copy(target);
    this.float.scale.setScalar(1.5+(floatScale-1.5)*q);
    if(q>.98&&!this.castSplash){this.emitSplash(target,35,.7);this.castSplash=true;}
  }else {this.castSplash=false;this.launchTip=null;}
  if(g.phase==='retrieving'){target.x=g.lureSide;target.y=surface-g.lureDepth;if(g.popSerial!==this.lastPop){this.lastPop=g.popSerial;if(g.popSerial)this.emitSplash(new T.Vector3(target.x,surface,target.z),24,.45);}}
  this.lureView.update(g,target,t);
  if(this.fishId!==g.fish.id)this.loadPhotoFish(g.fish);
  this.fishRoot.visible=this.modelLoaded===g.fish.id&&(g.phase==='fight'||g.phase==='caught');this.fishHook.visible=false;
  if(g.phase!=='caught')this.catchHeightOffset=0;
  if(g.phase==='fight'){
   const jump=g.jump,jp=g.jumpTime>=0?g.jumpTime/1.55:.5;
   const near=g.distance<9,scale=this.fishScale(g.fish);
   const bodyHalf=(this.fishBodyHeight||1)*scale*.55;
   const depth=bodyHalf+(near?.16+g.surge*.7:1.5+g.surge*.8)+(g.reefDepth||0)*2.4+(g.bottomLock||0)*.9;
   this.fishRoot.position.set(target.x+jump*(jp-.5)*1.2,surface-depth+jump*(depth+.5+g.fish.leap*.8),target.z);
   const heading=Math.PI/2+Math.sin(g.phaseTime*.65)*(near?1.1:.4);
   this.fishRoot.rotation.set(jump*Math.sin(t*13)*.12,heading,jump*(Math.sin(t*14)*.18+(1-2*jp)*.65),'XYZ');this.fishRoot.scale.setScalar(scale);this.bodyUniforms.activity.value=.05+g.surge*.12+jump*.1;
   if(g.jumpSerial!==this.lastJump){this.lastJump=g.jumpSerial;this.emitSplash(new T.Vector3(target.x,surface,target.z),70,.9);}if(this.wasJumping&&jump===0)this.emitSplash(new T.Vector3(target.x,surface,target.z),120,1.4);if(jump>.08&&Math.random()<dt*18)this.emitSplash(this.fishRoot.position,3,.25);if(g.distance<7&&g.surge>.65&&Math.random()<dt*3)this.emitSplash(new T.Vector3(target.x,surface,target.z),12,.45);this.wasJumping=jump>0;
  }else if(g.phase==='caught'){
   const large=clamp((g.fish.kg-5)/35,0,1);
   // Keep the fixed lens. In portrait, present the catch more upright
   // and nearer the centre so the bill and tail stay inside the frame.
   const narrow=clamp((1.18-this.camera.aspect)/.68,0,1);
   const fit=Math.min(1,this.camera.aspect/.70,.66+.82*Math.max(0,this.camera.aspect-.56));
   this.fishRoot.position.set(-(.65+large*.20)*(1-.88*narrow),1.82+large*.17+.16*narrow,3.85-large*.30);
   if(offshore)this.scenery.groups.offshore.localToWorld(this.fishRoot.position);
   this.fishRoot.rotation.set(.08,Math.sin(t*.22)*.15,.86-large*.14+.32*narrow+Math.sin(t*1.2)*.025,'XYZ');
   this.fishRoot.scale.setScalar(this.fishScale(g.fish)*fit);this.bodyUniforms.activity.value=.025;this.wasJumping=false;
   if(g.fish.id==='raja_clavata')this.fishRoot.rotateX(Math.PI);
   if(this.fishRoot.visible)this.keepCatchAboveWaves(t,dt);
  }
  if(this.fishRoot.visible)this.seatFishHook(g,target);
  const injury=g.injury&&this.fishHook.visible?g.injury:null;
  const injurySpot=injury?(injury.site==='flank'&&this.flankInjury)||this.mouthSeats[g.hookSeat??0].point:null;
  this.injuryView.update(injury,injurySpot,this.fishRoot,g.clock,t,dt);
  this.bodyUniforms.clock.value=t;this.updateRod(g,target,dt,lift);
  if(!g.paused)this.updateWaveSpray(dt);
  for(let i=0;i<320;i++){const p=this.particleData[i];if(p.life>0){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=9.81*dt;if(p.y<window.oceanTideLevel-.1)p.life=0;}this.particlePosition[i*3]=p.x;this.particlePosition[i*3+1]=p.y;this.particlePosition[i*3+2]=p.z;this.particleAlpha[i]=Math.max(0,p.life)*.7;}
  this.splash.geometry.attributes.position.needsUpdate=true;this.splash.geometry.attributes.alpha.needsUpdate=true;this.lens.render(this.scene,this.camera);
  const {calls,triangles}=this.lens.lastDraw||this.renderer.info.render;this.hands.compose();
  this.stats.frameMs=performance.now()-start;this.stats.drawCalls=calls;this.stats.triangles=triangles;
  if(dt>0){this.frameTimes.push(frameMs);if(this.frameTimes.length>180)this.frameTimes.shift();if(this.frameTimes.length>30)this.stats.fps=1000/(this.frameTimes.reduce((a,b)=>a+b,0)/this.frameTimes.length);if(frameMs>25)this.slowFrames++;else this.slowFrames=Math.max(0,this.slowFrames-1);if(this.slowFrames>90&&this.quality>.85){this.quality=Math.max(.85,this.quality-.2);this.resize();this.stats.quality=this.quality;this.slowFrames=0;}}
 }
}
window.LakeScene=SeaScene;
})();
