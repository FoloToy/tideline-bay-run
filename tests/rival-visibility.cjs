/* 60 Hz race, 5 Hz chase-camera samples. Run with node tests/rival-visibility.cjs. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {profile,track,Current}=require('./handling-test.cjs');
const site=path.resolve(process.env.BAY_DIST || path.join(__dirname,'../site/dist'));
const T=require(path.join(site,'badminton/assets/three.min.js'));
function load(file,globals={}){
  const ctx={THREE:T,window:{},...globals};
  vm.runInNewContext(fs.readFileSync(path.join(site,file),'utf8'),ctx,{filename:file});
  return ctx.window;
}
const {BayView}=load('race-view.js',{GarageCars:{}});
const cellSize=5;
const cell=n=>Math.floor(n/cellSize);
const cellKey=(x,z)=>(x+512)*1024+z+512;

// Skip painted textures, contact shadows and instanced vegetation/spectators. The
// opaque road, barriers, buildings, terrain and bridges use the playable meshes.
function scenerySightlines(){
  const scene=new T.Scene();
  const drawing=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    measureText:text=>({width:text.length*8}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>o[k]||(()=>{})});
  const mockDocument={createElement:()=>({getContext:()=>drawing})};
  const textureClass=class {load(){return new T.Texture();}};
  const renderer={capabilities:{getMaxAnisotropy:()=>1}};
  const shared={window:{},THREE:{...T,TextureLoader:textureClass},document:mockDocument,BayRoadTextures:{}};
  for(const file of ['storm','road','foliage','terrain','trackside','landmarks'])load('scenery/'+file+'.js',shared);
  const {BayTerrain,BayLandmarks,BayRoad,BayTrackside}=shared.window;
  BayTerrain.add(scene,track);BayLandmarks.add(scene,track);BayRoad.add(scene,track,renderer);BayTrackside.add(scene,track,renderer);
  scene.updateMatrixWorld(true);
  const cells=new Map();
  scene.traverse(mesh=>{
    if(!mesh.isMesh || mesh.isInstancedMesh || mesh.material.transparent)return;
    const {attributes,index}=mesh.geometry;
    const vertices=Array.from({length:attributes.position.count},(_,i)=>
      new T.Vector3().fromBufferAttribute(attributes.position,i).applyMatrix4(mesh.matrixWorld));
    const at=i=>vertices[index?index.getX(i):i];
    for(let j=0;j<(index?index.count:vertices.length);j+=3){
      const a=at(j),b=at(j+1),c=at(j+2),tri={a,b,c};
      const minX=cell(Math.min(a.x,b.x,c.x)),maxX=cell(Math.max(a.x,b.x,c.x));
      const minZ=cell(Math.min(a.z,b.z,c.z)),maxZ=cell(Math.max(a.z,b.z,c.z));
      for(let ix=minX;ix<=maxX;ix++)for(let iz=minZ;iz<=maxZ;iz++){
        const key=cellKey(ix,iz);
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(tri);
      }
    }
  });
  const ray=new T.Ray(),hit=new T.Vector3();
  return (from,to)=>{
    const delta=to.clone().sub(from),length=delta.length();
    ray.set(from,delta.multiplyScalar(1/length));
    let ix=cell(from.x),iz=cell(from.z);
    const sx=Math.sign(delta.x),sz=Math.sign(delta.z);
    const dx=cellSize/Math.abs(delta.x),dz=cellSize/Math.abs(delta.z);
    let tx=sx===0?Infinity:((ix+(sx>0?1:0))*cellSize-from.x)/delta.x;
    let tz=sz===0?Infinity:((iz+(sz>0?1:0))*cellSize-from.z)/delta.z;
    while(true){
      for(const tri of cells.get(cellKey(ix,iz))||[]){
        if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit) && hit.distanceTo(from)<length-.12)return false;
      }
      if(Math.min(tx,tz)>=length)return true;
      if(tx<tz){ix+=sx;tx+=dx;}else{iz+=sz;tz+=dz;}
    }
  };
}

// Execute the real draw method with a no-op GPU, including vehicle transforms,
// camera look-at, and canvas resize. Test the canopy centre in the resulting frustum.
function courseView(race,width=1280,height=720){
  const renderer={getPixelRatio:()=>1,render(){}};
  const vehicles=race.cars.map(()=>{
    const g=new T.Group();g.userData.roadShadow=new T.Object3D();return g;
  });
  return {r:renderer,canvas:{width,height,clientWidth:width,clientHeight:height},
    camera:new T.PerspectiveCamera(59,1,.18,1600),track,vehicles,
    crates:[],objects:new Map(),weather:{update(){}},staticSun:{shadow:{map:true}}};
}

function competitionInput(name,feel){
  if(!['clean','late-wheel','wavering-wheel'].includes(name))return profile(name,feel);
  let lastPacket=-1,input=[0,1];
  return r=>{
    // Firmware sends one drive sample every two 20 ms IMU ticks. A 60 Hz
    // game loop consumes alternately two or three frames of the same packet.
    const packet=Math.floor(r.time*25+1e-8);
    if(packet===lastPacket)return input;
    lastPacket=packet;
    const p=r.player,late=name!=='clean',wave=name==='wavering-wheel';
    const seen=p.d-(late?p.speed*.22:0);
    const turn=r.curvature(seen+6);
    const target=Math.max(-2.6,Math.min(2.6,-turn*32));
    const steer=(target-p.lane)*.24-turn*.7+(late ? .15*Math.sin(r.time*4.2) : 0);
    const gas=wave ? .87+.10*Math.sin(r.time*1.73)+.03*Math.sin(r.time*4.51) : 1;
    input=[Math.max(-1,Math.min(1,steer)),gas];
    return input;
  };
}

function measure(Race,name,feel,clear){
  const r=new Race(track,{assist:true,pace:feel.pace}),drive=competitionInput(name,feel);
  const view=courseView(r), ndc=new T.Vector3(), target=new T.Vector3();
  const ownBody=new T.Box3(new T.Vector3(-.94,.24,-2.05),new T.Vector3(.94,1.18,2.05));
  const ray=new T.Ray(),intersection=new T.Vector3(),inverse=new T.Matrix4();
  const counts={frames:0,close:0,visible:0,near:0,solo:0,straight:0,straightVisible:0,bend:0,bendVisible:0,offscreen:0,blocked:0};
  let longestSolo=0,soloStreak=0,longestClear=0,clearStreak=0;
  let overtakes=0;
  const previous=new Map(),distances=r.cars.map(c=>c.d);
  let shoulder=0,gasTime=0,steps=0,packSpeed=0;
  while(r.phase==='countdown')r.step(1/60,0);
  for(let frame=0;r.phase==='running' && frame<9000;frame++){
    const [steer,gas]=drive(r);
    r.step(1/60,steer,gas);
    shoulder+=r.player.offroad;gasTime+=gas;steps++;packSpeed+=r.packCruise;
    for(const [i,c] of r.cars.entries()){
      assert(c.d>=distances[i] && c.d-distances[i]<1.3,'Every car must reach its new position by driving');
      distances[i]=c.d;
    }
    if(frame%12 || r.phase==='finished')continue;
    BayView.Course.prototype.draw.call(view,{...r,objects:[]});
    const camera=view.camera;camera.updateMatrixWorld();
    const p=r.player;
    view.vehicles[0].updateMatrixWorld(true);
    inverse.copy(view.vehicles[0].matrixWorld).invert();
    let inRange=false,inFrame=false,visible=false,nearest=Infinity;
    for(let i=1;i<r.cars.length;i++){
      const rival=r.cars[i];
      if(rival.finishTime!==null)continue;
      const gap=r.localDelta(rival.d,p.d);
      const ahead=rival.d>p.d;
      if(previous.has(i)&&previous.get(i)!==ahead)overtakes++;
      previous.set(i,ahead);
      nearest=Math.min(nearest,Math.abs(gap));
      if(gap<0||gap>70)continue;
      inRange=true;
      target.copy(view.vehicles[i].position);target.y+=.98;
      ndc.copy(target).project(camera);
      if(Math.abs(ndc.x)>1||Math.abs(ndc.y)>1||ndc.z< -1||ndc.z>1)continue;
      inFrame=true;
      ray.origin.copy(camera.position);ray.direction.subVectors(target,camera.position).normalize();
      ray.applyMatrix4(inverse);
      if(ray.intersectBox(ownBody,intersection) &&
        ray.origin.distanceTo(intersection)<camera.position.distanceTo(target))continue;
      if(clear(camera.position,target))visible=true;
    }
    const bend=Math.abs(r.curvature(p.d))>.018?'bend':'straight';
    counts.frames++;counts[bend]++;counts[bend+'Visible']+=visible;
    counts.close+=inRange;counts.visible+=visible;counts.near+=nearest<20;
    counts.offscreen+=inRange&&!inFrame;counts.blocked+=inFrame&&!visible;
    const solo=r.rank===1 && nearest>25;
    counts.solo+=solo;soloStreak=solo?soloStreak+.2:0;
    longestSolo=Math.max(longestSolo,soloStreak);
    clearStreak=visible?0:clearStreak+.2;longestClear=Math.max(longestClear,clearStreak);
  }
  assert.equal(r.phase,'finished');assert.equal(r.cars.length,6);
  assert.equal(r.rank,1+r.cars.slice(1).filter(c=>c.finishTime!==null&&c.finishTime<r.player.finishTime).length);
  const pct=(n,base=counts.frames)=>Math.round(100*n/base);
  const fastest=Math.min(...r.cars.filter(c=>c.finishTime!==null).map(c=>c.finishTime));
  const nearestRival=Math.max(...r.cars.slice(1).map(c=>c.d));
  const lead=r.rank===1 ? +(r.player.d-nearestRival).toFixed(1) : null;
  return {rank:r.rank,time:+r.time.toFixed(2),championGap:+(r.time-fastest).toFixed(2),
    leadMeters:lead,shoulderPct:pct(shoulder,steps),gasPct:pct(gasTime,steps),fieldCruise:+(packSpeed/steps).toFixed(2),front:pct(counts.close),visible:pct(counts.visible),
    straight:pct(counts.straightVisible,counts.straight),bend:pct(counts.bendVisible,counts.bend),
    offscreen:pct(counts.offscreen),blocked:pct(counts.blocked),near:pct(counts.near),
    longestSolo:+longestSolo.toFixed(1),longestClear:+longestClear.toFixed(1),overtakes};
}
const profiles=[
  ['cruise','fixed',0],['light','late',.18],['medium','late',.35],['full','fixed',1],['apex + items','skilled',0]
];
function checkRaceOutcomes(Race,clear){
  const cases=[['clean',1],['late-wheel',1],['wavering-wheel',1],['hands-off',0],['shoulder',1]];
  const results=Object.fromEntries(cases.map(([name,gas])=>[name,measure(Race,name,{pace:'pack',gas},clear)]));
  console.table(Object.entries(results).map(([drive,row])=>({drive,...row})));
  const {clean,'late-wheel':late,'wavering-wheel':wave,'hands-off':cruise,shoulder}=results;
  assert.equal(clean.shoulderPct,0,'Clean-line replay touched the shoulder');
  assert(Math.min(clean.rank,late.rank)===1,'A good full-throttle race must be winnable without an item');
  assert(Math.max(clean.rank,late.rank,wave.rank)<=2,'Minor late steering and pedal variation must still contest the lead');
  assert(cruise.rank>1 && shoulder.rank>=4 && shoulder.shoulderPct>80,'Cruise and prolonged shoulder driving should cost positions');
  assert(shoulder.time>clean.time+6,'Driving on the shoulder must still cost real elapsed time');
}
if(require.main===module){
  const clear=scenerySightlines(), rows=[];
  const paces=process.argv.slice(2).length?process.argv.slice(2):['relaxed','sport','pack'];
  for(const pace of paces){
    for(const [drive,name,gas] of profiles){
      const row=measure(Current,name,{pace,gas},clear);
      if(pace==='pack'){
        const expert=name==='skilled';
        assert(row.visible >= (expert?45:65),drive+' must see opponents for a substantial part of the race');
        assert(row.bend >= (expert?40:55),drive+' must see opponents through bends');
        assert(row.near>=65 && row.longestSolo<10,drive+' must race alongside a nearby field');
        assert(row.longestClear<15 && row.overtakes>=3,drive+' must see repeated battles for position');
        if(expert)assert.equal(row.rank,1,'A skilled driver can earn the win');
      }
      rows.push({pace,drive,...row});
    }
  }
  console.table(rows);
  if(paces.includes('pack'))checkRaceOutcomes(Current,clear);
  // Practice uses the same physics object, then removes all rivals before Course.start.
  const practice=new Current(track);practice.cars.splice(1);practice.countdown=1;
  for(let i=0;i<21*60;i++)practice.step(1/60,.1,.25);
  assert.equal(practice.cars.length,1);assert.equal(practice.rank,1);
  assert(!practice.objects.some(o=>o.owner>0));
}
module.exports={measure,profiles,scenerySightlines};
