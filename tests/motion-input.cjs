const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../site/dist/magic/gesture.js");
const { WandCalibration, WandAim, recognize } = global.MagicGesture;
const { FishingGame, MotionInput, CastSwing } = require("../site/dist/fishing/model.js");
const { FrameSynth } = require("../site/dist/fishing/pad-rig.js");

test("six-axis samples preserve horizontal motion with the tip pointed forward", () => {
  const {MotionPose, WandPen} = global.MagicGesture;
  const pose = new MotionPose(), c = new WandCalibration();
  const pen = new WandPen(c);
  const trace = [];
  for (let i=0;i<16;i++){
    const gyro=[i ? -50 : 0,0,0], at=40*i;
    const sample={...pose.update([1,0,0],gyro,at),gyro,at};
    assert(Math.abs(sample.roll+90)<.05);
    trace.push(pen.point(sample,c.tilt(sample)));
  }
  assert(trace.at(-1).x > 28 && Math.abs(trace.at(-1).y)<1);
  assert.equal(recognize(trace,null,{minSize:5,wand:true}).id,"stupefy");
  assert.equal(pose.update([0,0,0],[0,0,0],1200),null);
  const recovered=pose.update([0,1,0],[0,0,0],1240);
  assert(Math.abs(recovered.roll)<.1 && Math.abs(recovered.pitch+90)<.1);
});
test("level sweeps stay level at different starting pitches, even with wrist roll", () => {
  const {WandPen,upVector}=global.MagicGesture;
  for(const [roll,pitch] of [[-65,-90],[-42,-90],[-60,-65],[-50,-112]]) {
    const pen=new WandPen(new WandCalibration());
    const up=upVector(roll,pitch);
    let tip;
    for(let i=0;i<=20;i++) {
      tip=pen.point({roll,pitch,gyro:up.map(v=>-100*v),at:i*40});
      assert(Math.abs(tip.y)<.45,JSON.stringify({roll,pitch,tip}));
    }
    assert(tip.x>50);
  }
});
test("line assistance levels the two bars, preserves diagonal and circle, never edits the samples", () => {
  const {wandInk}=global.MagicGesture;
  const traces=["0,0 -5,0 -7,0 -7,1 -3,1 3,2 13,2 20,2 31,2 40,2 48,1 56,0 59,0 62,-1 64,-1 64,-1 65,-1","0,0 10,0 17,0 27,-1 35,-1 41,-2 44,-4 47,-5 49,-6 51,-6 52,-6 52,-6 52,-6","0,0 6,-3 15,-6 25,-7 30,-6 30,-4 23,1 12,9 0,17 -8,22 -13,26 -14,27 -10,26 -1,25 12,24 28,21 43,18 50,17 56,15 57,15 56,15 55,15","0,0 2,-1 7,-3 14,-6 20,-7 27,-8 29,-8 26,-4 20,0 9,8 -2,16 -11,20 -17,22 -18,23 -16,24 -11,23 -2,21 10,19 20,16 36,12 49,10 56,9 59,9 60,10 60,10 60,10 59,11 58,11"];
  for (const [i,line] of traces.entries()){
    const points=line.split(" ").map(p=>{const [x,y]=p.split(",").map(Number);return {x,y};});
    const saved=JSON.stringify(points);
    const ink=wandInk(points);
    const from=[0,0,11,13][i];
    assert(Math.abs(ink.at(-1).y-ink[from].y)<2);
    assert.equal(saved,JSON.stringify(points));
    if (i>=2) {
      assert(Math.abs(ink[i===2?4:6].y)<2.5);
      assert(ink[from].y-ink[5].y>24);
    }
  }
  for(const points of [Array.from({length:18},(_,i)=>({x:i*2,y:i})),
    Array.from({length:30},(_,i)=>({x:33*Math.sin(i*.22),y:31*Math.cos(i*.22)}))]){
    assert.deepEqual(wandInk(points),points);
  }
});
test("stationary wand and a single bad sample stay put, both edges remain reachable", () => {
  const aim = new WandAim();
  const pose = (x, y) => aim.update({ x, y }, now += 40);
  let now = 0;
  for (let i = 0; i < 25; i++) {
    const p = pose(Math.sin(i) * .45, Math.cos(i) * .45);
    assert(Math.abs(p.x - .5) < .007 && Math.abs(p.y - .5) < .007);
  }
  assert(Math.abs(pose(47, -30).x - .5) < .01);
  for (const sign of [-1, 1]) {
    let p;
    for (let i = 0; i < 14; i++) p = pose(sign * 36, -sign * 32);
    assert.equal(p.x, sign > 0 ? 1 : 0);
    assert.equal(p.y, sign > 0 ? 0 : 1);
  }
});
test("calibration rejects a moving grip and learns a reversed grip", () => {
  const c = new WandCalibration();
  assert.equal(c.setCenter([{roll:0,pitch:-90},{roll:20,pitch:-90}]),false);
  assert(c.setCenter({roll:0,pitch:-90}));
  assert(c.recordRight({roll:0,pitch:-108}).ok);
  assert(c.tilt({roll:0,pitch:-104}).x > 12);
  assert(c.tilt({roll:-15,pitch:-90}).y < -12);
});
test("a sustained side tilt wins over a diagonal return, and a diagonal needs its opposite", () => {
  const c = new WandCalibration();
  c.setCenter({roll:0,pitch:-90});
  const bank = (x,y) => ({roll:-y, pitch:-90+x});
  const hold = (x,y) => Array.from({length:6},()=>bank(x,y));
  const path = [...hold(29,1),...hold(10,9),...hold(8,7)];
  assert(c.learnHorizontal(path).ok);
  assert(c.rightOffsetDegrees() < 4);
  const before=c.toJSON();
  const diagonal = hold(21,-18);
  assert(c.learnHorizontal(diagonal).needsLeft);
  assert.deepEqual(c.toJSON(),before);
  assert(!c.learnHorizontal(diagonal,hold(18,-14)).ok);
  assert.deepEqual(c.toJSON(),before);
  assert(c.learnHorizontal(diagonal,hold(-22,17)).ok);
  assert(Math.abs(c.tilt(bank(20,-17)).y)<2);
});
test("real opposite holds identify the diagonal without assuming one universal rotation", () => {
  const c = new WandCalibration();
  c.setCenter({roll:0,pitch:-90});
  const rad = Math.PI/180;
  const held = [{x:6.9,y:-.4},{x:43.1,y:30.5},{x:-33.4,y:-33.8},{x:40.5,y:-35.7},{x:-18.3,y:40.3}];
  const pose = ({x,y}) => ({roll:-y,pitch:Math.asin(Math.sin(x*rad)/Math.cos(y*rad))/rad - 90});
  const angle = WandCalibration.horizontalOffset(held[1],held[2]);
  assert(Math.abs(angle-40.77) < .05);
  assert.equal(WandCalibration.horizontalOffset(held[1],held[1]),null);
  assert.equal(WandCalibration.horizontalOffset({x:0,y:0},{x:-35,y:1}),null);
  assert.equal(c.rotateAxes(NaN),false);
  assert(c.rotateAxes(angle));
  assert(c.setCenter(pose(held[0])));
  const saved = new WandCalibration(c.toJSON());
  const [center,right,left,up,down] = held.map(sample=>saved.tilt(pose(sample)));
  assert(Math.hypot(center.x,center.y)<.01);
  assert(right.x>35 && left.x < -35 && Math.abs(right.y)<4 && Math.abs(left.y)<4);
  assert(up.y < -40 && down.y>35 && Math.abs(up.x)<10 && Math.abs(down.x)<10);
});
test("a wand Z can have rounded corners and a short recoil, but still needs both turns", () => {
  const trace = [[-6,21],[-8,21],[3,25],[18,28],[23,33],[16,46],[14,50],[22,52],[26,56],[34,49],[35,46],[32,45],[31,44]];
  const cast = points => recognize(points.map(([x,y]) => ({x,y})),null,{minSize:5,wand:true});
  assert.equal(cast(trace)?.id,"expelliarmus");
  const small = trace.map(([x,y])=>[x*.55-20,y*.55-6]);
  assert.equal(cast(small)?.id,"expelliarmus");
  for (const wrong of [trace.slice(0,7),trace.slice(4), trace.map(([x,y])=>[-x,y]), trace.map(([x,y])=>[x,-y]),
    [[-8,29],[-6,29],[-6,28],[-4,28],[2,30],[8,30],[13,30],[17,31],[19,32],[21,33],[18,39]],
    [[0,0],[10,0],[20,1],[20,12],[21,15],[28,17],[32,17]],
    [[0,0],[20,0],[19,1],[15,0],[19,0],[24,1],[27,0]],
    [[0,0],[10,10],[16,18],[7,12],[20,20],[30,35]],
    [[0,1],[16,0],[8,10],[0,20],[15,22],[18,10],[1,0]]]) {
    assert.notEqual(cast(wrong)?.id,"expelliarmus");
  }
});
test("a wrist arc, tilted Z, and circle with a lead-in retain their shape", () => {
  const cast=str=>recognize(str.split(" ").map(p=>{const [x,y]=p.split(",").map(Number);return {x,y};}),null,{wand:true,minSize:5})?.id;
  assert.equal(cast("0,0 0,0 2,1 10,1 21,1 28,-1 39,-9 48,-19 53,-28 56,-33 59,-37 60,-37 61,-36 62,-34 62,-34 62,-33"),"stupefy");
  assert.equal(cast("0,0 1,0 9,-1 22,-5 30,-8 41,-16 50,-22 55,-23 55,-20 46,-7 33,4 14,14 -1,19 -9,20 -11,22 -8,24 -2,25 13,27 33,26 50,23 71,11 86,-6 92,-16 93,-23 93,-26 92,-28 91,-27 90,-26 89,-26 89,-24 88,-23"),"expelliarmus");
  assert.equal(cast("0,0 -2,8 -3,20 -5,30 -7,36 -8,37 -12,39 -21,41 -33,43 -46,47 -56,51 -63,57 -63,63 -59,72 -50,81 -38,88 -28,89 -18,86 -12,80 -11,75 -11,67 -14,58 -17,50 -22,44 -29,39 -36,34 -42,29 -46,27 -49,27 -52,28 -53,30 -53,33"),"patronum");
  assert.notEqual(cast("0,0 2,1 9,3 19,4 31,2 43,-2 52,-6 57,-8 58,-6 50,2 32,13 17,16 -1,16 -13,15 -19,15"),"expelliarmus");
  assert(!cast("0,0 0,1 1,2 2,1 3,0 3,2 2,3 1,2"));
  assert(!cast("0,0 -3,0 -7,0 -13,0 -28,0 -52,5 -62,12"));
  assert(!cast("0,0 2,2 6,6 8,8 15,15 22,22 28,28"));
});
test("a shallow Z still has two bars above and below the backtracking leg", () => {
  for (const trace of ["0,0 16,2 32,4 38,6 39,9 33,11 19,13 2,13 -6,12 -12,12 -11,13 -1,18 19,24 34,27 51,27 60,25 65,23 66,22 66,22","0,0 2,-1 13,2 29,6 48,10 66,11 76,10 85,11 78,27 71,34 46,46 19,47 -4,41 -19,34 -22,36 -14,48 2,63 26,76 57,78 78,73 102,55 115,34 121,15 123,8 123,5 123,9","0,0 2,0 9,2 19,5 30,8 36,10 37,12 28,15 13,17 -2,16 -14,15 -18,15 -15,19 -2,26 2,28 14,33 28,36 43,35 55,32 63,26 67,23 69,20 69,19"]) {
    const pts = trace.split(" ").map(p=>{const [x,y]=p.split(",").map(Number);return {x,y};});
    assert.equal(recognize(pts,null,{minSize:5,wand:true})?.id,"expelliarmus");
    assert.notEqual(recognize(pts.map(({x,y})=>({x,y:-y})),null,{minSize:5,wand:true})?.id,"expelliarmus");
  }
});
test("a loop interrupted at key-up needs the remaining motion to count", () => {
  const {WandPen}=global.MagicGesture;
  const ring=Array.from({length:23},(_,i)=>({x:25*Math.cos(i*Math.PI/11),y:25*Math.sin(i*Math.PI/11)}));
  const pen=new WandPen(new WandCalibration());
  const first=ring.slice(0,11);
  assert.notEqual(recognize(first,null,{minSize:5,wand:true})?.id,"patronum");
  pen.buffer=ring.slice(11);
  pen.complete(first);
  assert.equal(recognize(first,null,{minSize:5,wand:true})?.id,"patronum");
  const line=[0,5,10,15,20,25].map(x=>({x,y:0}));
  pen.buffer=ring.slice();
  pen.complete(line);
  assert.equal(line.length,6);
});
test("a quiet corner with a 166ms key gap is not a finished stroke", () => {
  const pen=new global.MagicGesture.WandPen(new WandCalibration());
  const pts="0,0 0,3 2,4 7,6 13,6 20,5 25,4 29,4 30,5 29,8 19,14 4,20 -10,21 -16,20 -22,20 -24,20".split(" ").map(pair=>{const [x,y]=pair.split(",").map(Number);return {x,y};});
  pen.prev=[0,0,0];
  assert(pen.delay(pts)>166);
  assert(!recognize(pts,null,{minSize:5,wand:true})?.matched);
  const last=pts.at(-1);
  const tail="0,0 10,0 19,0 34,-2 43,-4 48,-6 50,-8 49,-9 47,-9 45,-9 44,-9".split(" ").map(pair=>{const [x,y]=pair.split(",").map(Number);return {x:x+last.x,y:y+last.y};});
  assert.equal(recognize([...pts,...tail],null,{minSize:5,wand:true})?.id,"expelliarmus");
});
test("a delayed release and slight hand tremor do not cancel a straight stroke", () => {
  const points = Array.from({length:34}, (_,i) => ({ x:Math.min(17,i*2), y:.7 * Math.cos(i*2.3) }));
  assert.equal(recognize(points, null, {minSize:5, wand:true})?.id, "stupefy");
  assert(!recognize(points.slice().reverse(), null, {minSize:5, wand:true})?.matched);
});
test("cast requires a backswing and a forward snap, never a slow return or reconnect", () => {
  const s = new CastSwing();
  let now = 0;
  const send = list => list.map(x=>s.push(x,now+=40)).filter(Boolean);
  assert.deepEqual(send([1,.7,.4,0]),[]);
  assert.deepEqual(send([0,.2,.45,.72,.8,...Array.from({length:26},(_,i)=>.8-i*.03)]),[]);
  send([0,.3,.6,.85]); now+=700;
  assert.deepEqual(send([0]),[]);
  assert.equal(send([0,.16,.48,.69,.82,.61,.28,.05,.12,0]).length,1);
});
test("a dropout and one invalid frame are distinct from a missing controller", () => {
  const p=new MotionInput(), synth=new FrameSynth();
  p.ingest(synth.push(0,0,0,true,100),100);
  p.ingest(synth.push(0,0,0,false,140),140);
  assert.equal(p.fresh(150), false);
  assert.equal(p.interrupted(600), false);
  assert.equal(p.interrupted(2200), true);
});
test("first float cast gives a visible take and a late real lift still hooks", () => {
  for(const n of [.001,.5,.72,.99]) {
    const g=new FishingGame(()=>n);
    g.cast(.6);
    for(let i=0;i<180 && g.phase!=='bite';i++)g.step(.04,{lift:0});
    assert.equal(g.phase,'bite');
    assert(g.biteWindow>=4.5);
    for(let i=0;i<100;i++)g.step(.04,{lift:0});
    g.step(.04,{lift:.48});
    assert.equal(g.phase,'fight');
  }
});
test("holding the rod high without a new lift never hooks", () => {
  const g=new FishingGame(()=>.97);
  g.cast();
  for(let i=0;i<370;i++)g.step(.04,{lift:1});
  assert.equal(g.phase,'lost');
});

test("real casting bursts release on acceleration rather than the fast backswing",()=>{
  // Rounded speed (10°/s), total acceleration (0.01g), approximately one sample every 40 ms.
  // Seven rehearsal segments contained nine separate bursts. No device ID or pairing data.
  const traces=[
    ["47/143 43/114 34/132 39/149 37/150 29/144 27/106 33/53 38/45 41/30 44/35 41/70 34/100 27/104 20/122 13/133 12/173 15/357 42/530 67/441 59/454 81/551 73/548 43/338",18],
    ["25/109 29/117 34/115 40/104 42/92 44/45 44/34 42/40 41/71 39/104 33/112 32/144 28/283 15/415 57/498 73/436 71/575 51/559 81/453",14],
    ["26/139 25/143 24/124 29/78 36/65 42/71 45/76 44/97 36/104 28/114 25/142 26/187 28/254 36/275 51/292 51/316 65/262 86/308 64/397 51/243 22/423",13],
    ["29/120 35/102 38/99 42/87 42/105 52/186 50/347 41/332 54/315 51/314 60/237 73/250 67/321 57/308 21/232",6],
    ["48/137 55/113 48/114 46/109 31/120 32/95 32/72 37/61 42/34 53/71 38/203 26/135 18/128 21/115 9/120 2/137 22/214 53/406 61/426 65/412 63/583",17],
    ["25/162 40/219 57/173 59/101 57/43 53/30 49/82 38/125 42/139 42/229 49/366 74/463 59/426 52/447",9],
    ["24/130 29/129 40/95 45/65 50/44 53/75 51/140 36/162 27/114 27/100 35/173 29/315 53/529 56/408 61/628",12],
    ["29/151 35/166 40/90 44/40 51/52 56/99 53/172 48/251 42/302 49/370 57/385 74/437 64/472",7],
    ["31/128 31/95 33/74 34/57 36/46 41/48 43/90 48/122 42/214 22/301 32/425 56/481 70/403 65/559 81/514",10]
  ];
  for (const [line,first] of traces){
    const s=new CastSwing(),hits=[];
    line.split(" ").forEach((sample,i)=>{
      const [speed,g]=sample.split("/").map(Number);
      if(s.push(.7,i*40,{rawAccel:[0,g/100,0],gyro:[0,0,speed*10]}))hits.push(i);
    });
    assert.equal(hits.length,1,line);
    assert(hits[0]>=first && hits[0]<=first+3,JSON.stringify({hits,first}));
  }
  const s=new CastSwing();
  for(let i=0;i<60;i++)assert.equal(s.push(.5,i*40,{rawAccel:[0,i===21?3:1,0],gyro:[0,400,0]}),0);
});

test("upright strokes retain size and corners with two to five frames arriving together",()=>{
  const motion=require("./wand-motion.cjs");
  const {MotionPose,WandPen,GUIDES,wandInk}=global.MagicGesture;
  for(const bank of [0,38,-42,180])for(const width of [22,42,64])for(const id in GUIDES){
    const c=new WandCalibration();
    c.setCenter({roll:0,pitch:-90});c.rotateAxes(bank);
    let baseline;
    for(const burst of [1,2,3,5]){
      const pen=new WandPen(c),pose=new MotionPose(),points=[];
      motion(id,bank,width).forEach(({a,gyro,keys},i)=>{
        if(!keys)return;
        const at=Math.floor(i/burst)*40*burst+i%burst;
        const sample={...pose.update(a.map(n=>n/1000),gyro,at),gyro,at};
        points.push(pen.point(sample,c.tilt(sample)));
      });
      assert.equal(recognize(points,null,{minSize:5,wand:true})?.id,id);
      if(id==="expelliarmus"){
        const ink=wandInk(points);
        assert(Math.abs(ink.at(-1).y-ink[19].y)<1.2,"last bar must remain horizontal");
        assert(Math.abs(points.at(-1).x-.8*width)<1,"Z width must follow actual travel");
      }
      if(!baseline)baseline=points;
      for(let i=0;i<points.length;i++)assert(Math.hypot(points[i].x-baseline[i].x,points[i].y-baseline[i].y)<1.2,"batched packets distorted "+id);
    }
  }
});

test("P2 rolling the grip to face up while pointing forward does not turn right into up",()=>{
  const {WandPen,upVector}=global.MagicGesture;
  // Calibrate upright, then extend the wand. The hand may rotate 90 degrees
  // along the wand between calibration and the actual cast.
  for(const grip of [1,-1]){
    const c=new WandCalibration();
    c.setCenter({roll:0,pitch:-90});c.recordRight({roll:0,pitch:-90+30*grip});
    for(const [roll,pitch] of [[0,0],[0,180],[-8,-20],[8,-155],[-19,-35],[19,-145]]){
      const up=upVector(roll,pitch),len=Math.hypot(up[0],up[2]);
      const pen=new WandPen(c),points=[];
      for(let i=0;i<15;i++)points.push(pen.point({roll,pitch,gyro:up.map(v=>-85*v),at:i*40}));
      assert.equal(recognize(points,null,{minSize:5,wand:true})?.id,"stupefy",JSON.stringify({roll,pitch,grip,tip:points.at(-1)}));
      assert(Math.abs(points.at(-1).y)<1.2 && Math.abs(points.at(-1).x-85*.56*len)<1);
    }
  }
});

test("a labelled upright rehearsal learns P2's casting grip only, then separates up and right",()=>{
  const {WandPen,GUIDES}=global.MagicGesture;
  const c=new WandCalibration(),motion=require("./wand-motion.cjs");
  c.setCenter({roll:0,pitch:-90});c.recordRight({roll:0,pitch:-118});
  const original=c.toJSON();
  const frames=id=>motion(id,-90).map(({gyro,keys},i)=>({roll:0,pitch:-90,gyro,at:40*i,keys}));
  assert(!c.learnSweep(frames("patronum")));
  assert.deepEqual(c.toJSON(),original);
  assert(c.learnSweep(frames("stupefy")));
  assert.deepEqual(c.right,original.right);
  for (const id in GUIDES) {
    const pen=new WandPen(new WandCalibration(c.toJSON()));
    const trace=frames(id).filter(s=>s.keys).map(s=>pen.point(s));
    assert.equal(recognize(trace,null,{wand:true,minSize:5})?.id,id);
  }
});

test("quarter-turn P2 extension keeps an actual upward and downward cast vertical",()=>{
  const {WandPen,upVector}=global.MagicGesture;
  for (const grip of [1,-1]) for(const [roll,pitch] of [[0,0],[0,180],[-19,-35],[19,-145],[-64,-90],[64,-90]]) {
    const c=new WandCalibration();
    c.setCenter({roll:0,pitch:-90});c.recordRight({roll:0,pitch:-90+grip*30});
    const [gx,,gz]=upVector(roll,pitch),r=Math.hypot(gx,gz);
    // Positive pitch about the physical screen-right vector tips the wand up.
    for (const [sign,id] of [[1,"protego"],[-1,"terra"]]) {
      const pen=new WandPen(c);
      const gyro=[sign*85*gz/r,0,-sign*85*gx/r];
      const trace=Array.from({length:12},(_,i)=>pen.point({roll,pitch,gyro,at:40*i}));
      assert.equal(recognize(trace,null,{minSize:5,wand:true})?.id,id,JSON.stringify({roll,pitch,grip,tip:trace.at(-1)}));
      assert(Math.abs(trace.at(-1).x)<1.2);
    }
  }
});

test("a world-horizontal sweep stays right through partial extension, both wrists and BLE batches",()=>{
  const {WandPen,upVector}=global.MagicGesture;
  const rad=Math.PI/180;
  for(const lean of [10,15,18,20,25,30,34,38,39,45,60,85])for(const bank of [-110,-90,-45,0,45,90,110]) {
    const a=lean*rad,b=bank*rad;
    const roll=-Math.asin(Math.sin(a)*Math.cos(b))/rad;
    const pitch=Math.atan2(-Math.cos(a),Math.sin(a)*Math.sin(b))/rad;
    const up=upVector(roll,pitch),r=Math.hypot(up[0],up[2]);
    for(const [want,axis] of [
      ["stupefy",up.map(v=>-v)],
      ...(lean>=20?[["protego",[up[2]/r,0,-up[0]/r]],["terra",[-up[2]/r,0,up[0]/r]]]:[])
    ]) {
      const pen=new WandPen(new WandCalibration());
      const trace=Array.from({length:15},(_,i)=>pen.point({
        roll,pitch,gyro:axis.map((v,k)=>i?Math.round(85*v)+Math.sin(1.8*i+k):0),
        at:Math.floor(i/3)*120+i%3
      }));
      assert.equal(recognize(trace,null,{minSize:5,wand:true})?.id,want,JSON.stringify({lean,bank,want,tip:trace.at(-1)}));
      const across=want==="stupefy"?"y":"x";
      assert(Math.abs(trace.at(-1)[across])<1.2,JSON.stringify({lean,bank,want,tip:trace.at(-1)}));
    }
  }
});

test("a tilted neutral or a labelled sweep stays authoritative for that casting pose",()=>{
  const {WandPen}=global.MagicGesture;
  for(const lean of [20,25,30,35]){
    const s={roll:0,pitch:-90+lean};
    const samples=Array.from({length:12},(_,i)=>({...s,gyro:[i?-82:0,0,0],at:i*40}));
    for(const labelled of [false,true]){
      const c=new WandCalibration();
      const pitch=labelled?-90:s.pitch;
      c.setCenter({roll:0,pitch});
      c.recordRight({roll:0,pitch:pitch+22});
      if(labelled)assert(c.learnSweep(samples));
      const pen=new WandPen(new WandCalibration(JSON.parse(JSON.stringify(c))));
      const points=samples.map(v=>pen.point(v));
      assert.equal(recognize(points,null,{minSize:5,wand:true})?.id,"stupefy",JSON.stringify({lean,labelled,tip:points.at(-1)}));
    }
  }
});
