// Optional local playtest. The requested label is used only to score the
// result, never as a hint to the recognizer. Keep traces inside this tab.
window.createWandLab = function ({$, T, L, SPELLS, GUIDES, gameClock, maxDuration, classify, isHeld, flags, makePen}) {
  const sheet = $("lab-sheet");
  const modes = { train:3, verify:5, focus:5, level:2 };
  const limit=()=>modes[mode] || 5;
  const inRound = s => {
    if (mode==="single") return s.id===data.singleId;
    if (mode==="level") return ["stupefy","expelliarmus"].includes(s.id);
    return mode!=="focus" || ["expelliarmus","patronum"].includes(s.id);
  };
  let mode = "train", selected = 0, data, storageKey;
  let stroke = null, released = null, blocked = false;
  const spell = id => SPELLS.find(s=>s.id === id);
  const name = id => id ? L(spell(id).name) : T("未识别","Miss");
  const count = id => data[mode].filter(r=>r.target === id);
  const next = () => SPELLS.findIndex(s=>inRound(s) && count(s.id).length < limit());
  let lastTick=0, totalFrames=0, since=0, hz=0, lastUp=0;
  const instructions = [
    T("向右平扫","Sweep right"), T("杖尖朝自己收，向上挑","Pull the tip toward you"),
    T("向右 → 斜向左下 → 再向右","Right, down-left, right"),
    T("杖尖向电脑方向压下","Tip forward toward your screen"), T("画一个完整的圈","Draw a full circle")
  ];
  function assist(points, ink=window.MagicGesture.wandInk(points)) {
    return ink.map((p,i)=>({...p, before:points[i]}));
  }
  function toPoints(r) { return r.points.map(([x,y])=>({x,y})); }
  function plot(el, pts, color, target) {
    if (!pts.length) { el.replaceChildren(); return; }
    const old=mode==="level" ? pts.map(p=>p.before).filter(Boolean) : [];
    // Show the same fixed origin and scale as the game. The reference
    // drawing is a normalized template; the player's samples are degrees.
    const project=el===$("lab-path")
      ? window.WandOverlay2D.penProjector(240,156,target,.07,pts[0])
      : p=>({x:.5+(p.x-.5)*.625,y:p.y});
    const coords=arr=>arr.map(v=>{
      const p=project(v);
      return [(p.x*240).toFixed(1),(p.y*156).toFixed(1)];
    });
    const p=coords(pts);
    const ghost=old.length ? '<polyline fill="none" stroke="#aeb9cd" stroke-dasharray="5 4" stroke-width="3" points="'+coords(old).join(" ")+'"/>' : "";
    el.innerHTML=ghost+'<polyline fill="none" stroke="'+color+'" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" points="'+p.join(" ")+'"/>'+
      '<circle cx="'+p[0][0]+'" cy="'+p[0][1]+'" r="5" fill="white"/><circle cx="'+p.at(-1)[0]+'" cy="'+p.at(-1)[1]+'" r="8" fill="'+color+'"/>';
  }
  function render() {
    for (const m of Object.keys(modes)) $("lab-"+m).setAttribute("aria-pressed",String(mode===m));
    const task = SPELLS[selected];
    const goal = limit();
    $("lab-heading").textContent=task ? task.icon+" "+L(task.name)+"   "+(Math.min(goal,count(task.id).length+1))+" / "+goal
      : mode === "train" ? T("五招采样完成","Samples complete") : T("本轮验收完成","Retest complete");
    $("lab-guide").textContent=task ? T("按住上键，","Hold the top key, ")+instructions[selected]+T("，画完松开。每次只画一笔。"," and release. One stroke at a time.") :
      T("下方显示每招命中次数和尝试次数。","Hits and attempts are shown below.");
    if(task) plot($("lab-model"),GUIDES[task.id],"#ffcf86");
    else $("lab-guide").textContent = T("本轮共命中 ","Correct this round ")+data[mode].filter(r=>r.target===r.predicted).length+" / "+data[mode].length;
    if(mode==="level") $("lab-guide").textContent+=T(" 灰色虚线是实测轨迹，彩色实线是游戏画出的线。"," Grey dashes show the measured stroke, the solid line shows the game ink.");
    $("lab-stats").replaceChildren();
    SPELLS.forEach((s,i)=>{
      if(!inRound(s))return;
      const a=count(s.id);
      const btn=document.createElement("button");
      btn.className="play-secondary play-small";
      btn.textContent=L(s.name)+" "+a.filter(r=>r.predicted===s.id).length+"/"+a.length;
      btn.setAttribute("aria-pressed",String(i===selected));
      btn.onclick=()=>{
        if(stroke) return;
        if(a.length>=goal) {
          if (data.single?.length) (data.history ||= []).push(data.single);
          data.single=[];
          data.singleId=s.id;
          mode="single";
          save();
          ready();
          return;
        }
        selected=i;
        $("lab-path").replaceChildren();
        render();
      };
      $("lab-stats").append(btn);
    });
    const replay = (mode==="train" ? data.train : []).map(r=>({target:r.target,res:classify(r.points.map(([x,y])=>({x,y})))}));
    $("lab-replay").textContent = mode==="train" && replay.length ? T("采样回放  ","Replay  ")+SPELLS.map(s=>{
      const a = replay.filter(r=>r.target===s.id);
      return s.icon+" "+a.filter(r=>r.res?.matched && r.res.id===s.id).length+"/"+a.length;
    }).join(" · ") : "";
    if(mode==="level") {
      $("lab-replay").textContent=data.level.map(r=>compareInk(r.target,assist(toPoints(r),r.ink))).join("   ");
      const last=data.level.at(-1);
      if(last && !task) plot($("lab-path"), assist(toPoints(last),last.ink), last.target===last.predicted?"#83ebc9":"#ff9686",last.target);
    }
    $("lab-log").textContent=data[mode].map((r,i)=> (i+1)+" "+name(r.target)+" → "+name(r.predicted)+" ["+r.gap+"/"+r.interruptions+"/"+(r.between??"-")+"] "+r.ms+" ms "+r.points.map(p=>p.join(",")).join(" ")).join("\n");
  }
  function ready() {
    selected=next();
    lastUp=0;
    $("lab-feedback").textContent=selected<0 ?
      T("点下方招式可单独复测，点「新一轮」重新开始。","Select a spell below to retest it, or start a new round.") :
      T("等待上键 · 白点是起点","Waiting for top key · White dot marks the start");
    $("lab-path").replaceChildren();
    render();
  }
  function save() {
    try { sessionStorage.setItem(storageKey,JSON.stringify({...data,lastMode:mode})); } catch (_) {}
  }
  function compareInk(target,pts) {
    if(pts.length<2) return "";
    let start=0;
    if(target==="expelliarmus"){
      let peak=pts[0].x, back=0;
      pts.forEach((p,i)=>{
        peak=Math.max(peak,p.x);
        if(peak-p.x>back){back=peak-p.x;start=i;}
      });
    }
    const a=pts[start], b=pts.at(-1);
    const drift=(u,v)=>((v.y-u.y)<0?"↑":"↓")+Math.abs(v.y-u.y).toFixed(1)+"°";
    return spell(target).icon+" "+drift(a.before,b.before)+" → "+drift(a,b);
  }
  function finish() {
    if (!stroke || !sheet.open) return;
    const {points,start,target,up,gap,interruptions}=stroke;
    stroke.pen.complete(points);
    const ink=stroke.pen.ink(points);
    stroke=null;
    const ms=Math.round((up||performance.now())-start);
    const result=points.length>=4 ? classify(points) : null;
    const predicted=result?.matched ? result.id : null;
    const rounded=points.map(p=>[+p.x.toFixed(2),+p.y.toFixed(2)]);
    const between=lastUp?Math.round(start-lastUp):0;
    lastUp=up || performance.now();
    const record={target,predicted,ms,points:rounded,gap,interruptions,between};
    // The line comparison must replay the ink the player actually saw.
    if (mode==="level") record.ink=ink;
    data[mode].push(record);
    save();
    const pass = target===predicted;
    $("lab-feedback").textContent=(pass?"✓ ":"× ")+name(target)+" → "+name(predicted)+" · "+ms+" ms";
    plot($("lab-path"),assist(points,ink),pass?"#83ebc9":"#ff9686",target);
    if(count(target).length>=limit()) selected=next();
    render();
  }
  function sample(held, tilt, s) {
    const now=performance.now();
    if(!since) since=now;
    totalFrames++;
    if(now-since>=1000) { hz=Math.round(totalFrames*1000/(now-since));since=now;totalFrames=0; }
    if (now-lastTick>110 || !!stroke!==held) {
      lastTick=now;
      $("lab-link").textContent = (s.gyro ? T("六轴实测","6-axis stream") : T("双轴倾角","2-axis tilt")) +
        " · "+flags()+" · "+hz+" Hz · "+T("按键 ","Keys ")+s.keys+" · X "+tilt.x.toFixed(1)+"° Y "+tilt.y.toFixed(1)+"°";
    }
    if(!held){
      blocked=false;
      if(stroke) stroke.pen.pause(s,tilt);
      if(stroke && !released){
        stroke.up=performance.now();
        released=gameClock.setTimeout(()=>{released=null;finish();},stroke.pen.delay(stroke.points));
      }
      return;
    }
    if(blocked || selected<0) return;
    if (released && stroke) stroke.interruptions++;
    gameClock.clearTimeout(released);
    released=null;
    if (!stroke) {
      stroke={points:[],start:now,target:SPELLS[selected].id,pen:makePen(),last:now,gap:0,interruptions:0};
      $("lab-feedback").textContent=T("正在画… 画完松开上键","Drawing… release when done");
    }
    stroke.gap=Math.max(stroke.gap,Math.round(now-stroke.last));
    stroke.last=now;
    stroke.up=0;
    stroke.points.push(...stroke.pen.resume(),stroke.pen.point(s,tilt));
    plot($("lab-path"),assist(stroke.points,stroke.pen.ink(stroke.points)),"#93dcff",stroke.target);
    if(performance.now()-stroke.start > maxDuration){blocked=true;finish();}
  }
  function cancel() {
    gameClock.clearTimeout(released);
    released=stroke=null;
    blocked=isHeld();
  }
  $("lab-close").onclick=()=>sheet.close();
  sheet.addEventListener("close",cancel);
  for(const m of Object.keys(modes)) $("lab-"+m).onclick=()=>{cancel();mode=m;save();ready();};
  $("lab-reset").onclick=()=>{cancel();if(data[mode].length)(data.history ||= []).push(data[mode]);data[mode]=[];save();ready();};
  function interrupt() {
    const drawing=!!stroke;
    cancel();
    if (!drawing) return;
    $("lab-path").replaceChildren();
    $("lab-feedback").textContent=T("信号中断，松开上键后重新画这一笔。","Signal lost. Release the key and redraw this stroke.");
  }
  return {sample,interrupt,open(id){
    cancel();
    // Keep recordings from the earlier tilt-only test separate from gyro trials.
    storageKey="magic-lab-v2-"+id;
    data={train:[],verify:[],focus:[],level:[]};
    try{const saved=JSON.parse(sessionStorage.getItem(storageKey)); if(saved?.train && saved?.verify)Object.assign(data,saved);}catch(_){}
    mode=Object.hasOwn(modes,data.lastMode) || (data.lastMode==="single" && data.singleId) ? data.lastMode : "train";
    ready();
    sheet.showModal();
  }};
};
