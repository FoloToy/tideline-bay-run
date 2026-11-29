/* Deterministic 60 Hz controller replays on the playable three-lap Bay Circuit. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const site=path.resolve(process.env.BAY_DIST || path.join(__dirname,'../site/dist'));
const three = require(path.join(site, 'badminton/assets/three.min.js'));
function load(file, symbol) {
  const ctx = {window:{}, THREE:three};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx, {filename:file});
  return ctx.window[symbol];
}
const track = load(path.join(site,'circuit.js'),'BayCircuit').create();
const oldFile=process.env.BAY_PREVIOUS;
const Old=oldFile ? load(path.resolve(oldFile),'BayRace').Race : undefined;
const Current=load(path.resolve(process.env.BAY_MODEL || path.join(site,'race-model.js')),'BayRace').Race;
const dt=1/60, clip=(n,a,b)=>Math.max(a,Math.min(b,n));

function profile(name,feel={}) {
  const history=[];
  let held=0, throttle=0, nextRead=0, nextItem=3.7;
  return function drive(r) {
    const t=r.time,p=r.player;
    history.push(p.lane);if(history.length>32)history.shift();
    if(name==='hands-off')return [0,0];
    if(name==='shoulder')return [1, feel.gas??0];
    if(name==='fixed'){
      // Clock-based tape shared by both versions. A reference lap guides a delayed
      // driver; the competing car's actual speed, lane and rank cannot alter its inputs.
      const seen=Math.max(0,Math.floor(t/.46)*.46-.34);
      const launch=3.3, acceleration=12.3;
      const d=seen<launch ? .5*acceleration*seen*seen :
        .5*acceleration*launch*launch+(seen-launch)*acceleration*launch;
      const a=track.sample(d).heading, b=track.sample(d+9).heading;
      const turn=Math.atan2(Math.sin(b-a),Math.cos(b-a));
      const steer=clip(-.56*turn,-.45,.45);
      const gas=feel.pulses && t%4>2.5 ? 0 : feel.gas;
      return [steer,gas];
    }
    if(t>=nextRead){
      if(name==='late' || name==='launch'){
        // Look again every 0.46 s; respond to a lane measurement from 0.34 s ago.
        const perceived=history[Math.max(0,history.length-1-(feel.latencyFrames??20))];
        held=Math.abs(perceived)<(feel.deadband??1.85) ? 0 : -Math.sign(perceived)*(feel.strength??.46);
        const inThrottleWindow=!feel.throttleWindow || (t>=feel.throttleWindow[0] && t<feel.throttleWindow[1]);
        throttle=(name==='launch' && t>=4) || !inThrottleWindow ? 0 : feel.gas??0;
        nextRead=t+(feel.interval??.46);
      } else {
        // A driver looks 10 m ahead, picks the inside line and tilts up on the straights.
        const now=track.sample(p.d).heading, ahead=track.sample(p.d+10).heading;
        const turn=Math.atan2(Math.sin(ahead-now),Math.cos(ahead-now));
        const inside=clip(-turn*3.6,-2.8,2.8);
        held=clip((inside-p.lane)*.30-turn*.32,-.95,.95);
        throttle=clip(.86-Math.abs(turn)*1.15,-.25,.86);
        nextRead=t+.12;
      }
    }
    if(name==='skilled' && t>=nextItem){r.use();nextItem=t+.65;}
    return [held,throttle];
  };
}

function replay(Race,name,assist=true,feel={}) {
  const r=new Race(track,{assist,pace:feel.pace}), drive=profile(name,feel);
  let off=0,speedSum=0,samples=0,minRank=6,bestLap=6;
  while(r.phase==='countdown')r.step(dt,0,0);
  for(let i=0;i<150/dt && r.phase==='running';i++){
    const [steer,throttle]=drive(r);
    r.step(dt,steer,throttle);
    // Compare both versions on the same band: the old model's abrupt slowdown began here.
    if(Math.abs(r.player.lane)>track.halfWidth-1)off+=dt;
    speedSum+=r.player.speed;samples++;minRank=Math.min(minRank,r.rank);
    if(r.lap>1)bestLap=Math.min(bestLap,r.rank);
  }
  assert.equal(r.phase,'finished');assert.equal(r.splitTimes.length,2);
  assert(r.splitTimes[0]<r.splitTimes[1] && r.splitTimes[1]<r.time);
  return {profile:name,assist,rank:r.rank,seconds:+r.time.toFixed(2),outerSeconds:+off.toFixed(1),
    averageKph:Math.round(speedSum/samples*3.6),bestRank:minRank,bestAfterLap1:bestLap};
}

// Isolate the controls on the same bends used for the ranking replays.
function solo(assist=true,pace) {
  const r=new Current(track,{assist,pace});
  while(r.phase==='countdown')r.step(dt,0,0);
  r.cars=[r.player];r.nextTrap=Infinity;
  return r;
}
function run(r,seconds,steer,throttle){
  for(let i=0;i<Math.round(seconds/dt);i++)r.step(dt,steer,throttle);
}

function testControls(){
  assert.equal(new Current(track).assist,true);
  const right=solo(), left=solo();
  run(right,1,.8,0);run(left,1,-.8,0);
  assert(right.player.lane>3 && left.player.lane< -3);
  const camera=new three.PerspectiveCamera(59,16/9,.18,1600);
  const before=track.sample(0),ahead=track.sample(14);
  camera.position.set(before.x,before.y+3.65,before.z);
  camera.lookAt(ahead.x,ahead.y+1.07,ahead.z);camera.updateMatrixWorld();
  const xScreen=lane=>{
    const a=track.sample(18,lane);
    return new three.Vector3(a.x,a.y,a.z).project(camera).x;
  };
  assert(xScreen(right.player.lane)>xScreen(0) && xScreen(left.player.lane)<xScreen(0),
    'Positive controller input moves the car to screen-right in the chase camera');

  const assisted=solo(),manual=solo(false);
  assisted.player.lane=manual.player.lane=6;
  assisted.player.d=manual.player.d=15;
  run(assisted,1.2,0,0);run(manual,1.2,0,0);
  assert(Math.abs(assisted.player.lane)+1.2<Math.abs(manual.player.lane),'Assist recentres after release');

  const paces=[-1,0,1].map(axis=>{const r=solo();run(r,7,0,axis);return r;});
  assert(paces[0].player.speed+8<paces[1].player.speed && paces[1].player.speed+4<paces[2].player.speed);
  assert(paces[1].player.speed>32,'Neutral pitch still accelerates and cruises');
  const up=paces[2],v=up.player.speed;up.step(dt,0,-1);
  assert(Math.abs(up.player.speed-v)<.26 && up.player.throttle>.5,'Reversing pitch cannot change speed instantly');
  const item=solo();run(item,5,0,0);const cruising=item.player.speed;
  item.item='boost';assert(item.use());run(item,.95,0,0);
  assert(item.player.speed>cruising+6,'Turbo still works at neutral pitch');
  run(item,.60,NaN,Infinity);
  assert(Number.isFinite(item.player.d) && Number.isFinite(item.player.speed));
  console.log('PASS: screen-relative steering, optional recentering, smooth positive/negative pitch, automatic cruise and turbo.');
}

function testPacing() {
  const cases=[
    {label:'no input',driver:'hands-off',gas:0},
    {label:'late neutral',driver:'late',gas:0},
    {label:'late light',driver:'late',gas:.18},
    {label:'late medium',driver:'late',gas:.35},
    {label:'late medium, standard',driver:'late',gas:.35,assist:false},
    {label:'late full brake',driver:'late',gas:-1},
    {label:'fixed light',driver:'fixed',gas:.18},
    {label:'fixed quarter',driver:'fixed',gas:.25},
    {label:'fixed medium',driver:'fixed',gas:.35},
    {label:'fixed intermittent',driver:'fixed',gas:.35,pulses:true},
    {label:'fixed medium, standard',driver:'fixed',gas:.35,assist:false},
    {label:'fixed full',driver:'fixed',gas:1},
    {label:'apex and items',driver:'skilled',gas:0}
  ];
  const results=new Map();
  const rows=cases.map(c=>{
    const assist=c.assist!==false;
    const current=replay(Current,c.driver,assist,{...c,pace:'sport'});
    const previous=Old && replay(Old,c.driver,assist,c);
    results.set(c.label,current);
    if(previous && typeof new Old(track).assist==='boolean'){
      if(!assist)assert.deepEqual(current,previous,'Standard controls keep the same three-lap trajectory');
    }
    return {run:c.label,throttle:c.driver==='skilled'?'variable':c.gas,
      oldPlace:previous?.rank,oldSeconds:previous?.seconds,place:current.rank,
      seconds:current.seconds,outerSeconds:current.outerSeconds};
  });
  console.table(rows);
  const at=label=>results.get(label);
  assert(at('no input').rank>1 && at('late neutral').rank>1);
  assert(at('late full brake').rank>at('late light').rank);
  assert(at('fixed light').rank<=3 && at('fixed quarter').rank===1);
  assert(at('late medium').rank<=2 && at('fixed intermittent').rank<=2);
  assert(at('fixed full').seconds<at('fixed quarter').seconds);
  assert(at('apex and items').rank<=2);
  const manual=replay(Current,'hands-off',false,{pace:'sport'});
  assert(manual.outerSeconds>at('no input').outerSeconds+5);
}
// Both fields run identical player physics. Steering assist remains a separate option.
function testOpponentPace() {
  assert.equal(new Current(track).pace,'pack');
  assert.equal(new Current(track,{assist:false}).pace,'pack');
  assert.equal(new Current(track,{pace:'sport'}).assist,true);
  for(const assist of [true,false]){
    const relaxed=solo(assist,'relaxed'), sport=solo(assist,'sport');
    for(let i=0;i<900;i++){
      const steer=Math.sin(i*.022)*.54;
      const throttle=Math.sin(i*.014)*.68;
      relaxed.step(dt,steer,throttle);sport.step(dt,steer,throttle);
    }
    assert.equal(relaxed.player.speed,sport.player.speed);
    assert.equal(relaxed.player.lane,sport.player.lane);
    assert.equal(relaxed.player.d,sport.player.d);
  }
  const cases=[
    {label:'gentle centreline cruise',driver:'fixed',gas:0,places:[1,1]},
    {label:'late neutral corrections',driver:'late',gas:0,places:[1,3]},
    {label:'four-second launch, then neutral',driver:'launch',gas:.4,places:[1,2]},
    {label:'late corrections, gas only at 15–32 s',driver:'late',gas:.35,throttleWindow:[15,32],places:[1,1]},
    {label:'light throttle',driver:'late',gas:.18,places:[1,1]},
    {label:'outer shoulder, neutral',driver:'shoulder',gas:0},
    {label:'outer shoulder, full throttle',driver:'shoulder',gas:1},
    {label:'completely hands-off',driver:'hands-off',gas:0,places:[2,3]},
    {label:'centreline with assist disabled',driver:'fixed',gas:0,assist:false}
  ];
  const rows=[];
  for(const c of cases){
    const assist=c.assist!==false;
    const sport=replay(Current,c.driver,assist,{...c,pace:'sport'});
    const relaxed=replay(Current,c.driver,assist,{...c,pace:'relaxed'});
    if(c.places)assert(relaxed.rank>=c.places[0] && relaxed.rank<=c.places[1],c.label);
    if(c.driver==='shoulder')assert(relaxed.rank>=4 && relaxed.outerSeconds>50,'Sustained shoulder driving still costs places');
    if(c.driver==='fixed' && assist)assert(sport.rank>1,'Sport keeps the original front-running pace');
    rows.push({drive:c.label,assist,sportPlace:sport.rank,sportSeconds:sport.seconds,
      relaxedPlace:relaxed.rank,relaxedSeconds:relaxed.seconds});
  }
  console.table(rows);
}

if(require.main===module){
  testControls();
  testPacing();
  testOpponentPace();
}
module.exports={replay,profile,track,Old,Current};
