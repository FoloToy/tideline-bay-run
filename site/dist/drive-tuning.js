/* AI Passport driving calibration. Angles in degrees; times are receiver-side performance.now() milliseconds. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DriveTuning = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const POSES = ['center', 'left', 'right', 'up', 'down'];
  const compiled = new WeakMap();
  const defaults = Object.freeze({steer: 1, throttle: 1, deadzone: 3});
  const STALE_MS = 250, HOLD_MS = 560, WINDOW_MS = 720, MAX_GAP_MS = 145;
  const nowTime = () => performance.now();
  const finite = Number.isFinite;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const angleDiff = (a, b) => ((a - b + 540) % 360) - 180;
  const length = v => Math.hypot(v.roll, v.pitch);
  const cross = (a, b) => a.roll*b.pitch - a.pitch*b.roll;
  const dot = (a, b) => a.roll*b.roll + a.pitch*b.pitch;
  const opposite = (a, b) => dot(a, b) < -.62 * length(a) * length(b);
  const distinguishable = (a, b) => Math.abs(cross(a,b)) > .38 * length(a) * length(b);
  const fitLength = v => length(v) >= 9 && length(v) <= 105;
  const copy = v => Object.freeze({roll: v.roll, pitch: v.pitch});
  const issue = (code, message) => ({code, message});

  function settings(value) {
    const input = value || {};
    const pick = (k,lo,hi) => finite(input[k]) ? clamp(input[k],lo,hi) : defaults[k];
    return {steer: pick('steer',.6,1.6), throttle: pick('throttle',.6,1.6), deadzone: pick('deadzone',2,8)};
  }
  function rawAngles(v, dual) {
    return !!v && finite(v.roll) && Math.abs(v.roll) <= 90.001 &&
      (!dual || (finite(v.pitch) && Math.abs(v.pitch) <= 180.001));
  }
  function validPacket(s,dual) {
    return rawAngles(s,dual) && (s.valid === true || s.valid === 1) && finite(s.at) && s.at >= 0;
  }
  function offset(sample, center, dual) {
    return {roll: sample.roll - center.roll, pitch: dual ? angleDiff(sample.pitch,center.pitch) : 0};
  }

  // Each button in the wizard is allowed to commit only a direction that can still form a usable basis.
  function axisProblem(axes, name, dual) {
    const a = axes[name];
    if (!a || !finite(a.roll) || !finite(a.pitch) || (!dual && a.pitch !== 0) || !fitLength(a))
      return issue('range','请从自然握姿转动约 10° 以上，达到舒适幅度后稳住。');
    if (name === 'right' && !opposite(axes.left,a))
      return issue('opposite','先回到中位，再把右手那侧压低，左手那侧抬高。');
    if (name === 'up' || name === 'down') {
      if (!distinguishable(a,axes.left) || !distinguishable(a,axes.right) ||
          cross(axes.left,a)*cross(axes.right,a) >= 0)
        return issue('parallel','两手保持同高，转动手腕，让顶部 USB-C 边向赛道前压或向自己回拉。');
      if (name === 'down' && (!opposite(axes.up,a) || cross(axes.right,axes.up)*cross(axes.right,a) >= 0))
        return issue('opposite','先回到中位，再把顶部 USB-C 边向自己回拉。');
    }
    return null;
  }

  function profile(value) {
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch (_) { return null; }
    }
    if (!value || typeof value !== 'object') return null;
    if (compiled.has(value)) return value;
    if (value.version !== 1 || typeof value.dual !== 'boolean' || !rawAngles(value.center,value.dual) || !value.axes) return null;
    const dual=value.dual, names=POSES.slice(1,dual ? 5 : 3), axes={};
    for (const name of names) {
      const v=value.axes[name];
      if (!v || !finite(v.roll) || !finite(v.pitch)) return null;
      axes[name]=copy(v);
      if (axisProblem(axes,name,dual)) return null;
    }
    const floor=value.noiseFloor;
    if (!floor || ![floor.steer,floor.throttle].every(n=>finite(n) && n>=2 && n<=8)) return null;
    const fitted=Object.freeze({
      version:1,dual,center:copy({roll:value.center.roll,pitch:dual ? value.center.pitch : 0}),
      axes:Object.freeze(axes),noiseFloor:Object.freeze({steer:floor.steer,throttle:dual ? floor.throttle : 2})
    });
    const bands={left:length(axes.left),right:length(axes.right),up:dual ? length(axes.up) : null,down:dual ? length(axes.down) : null};
    const bases=[];
    if (dual) {
      // Four cones allow asymmetric positive/negative reaches and slightly different trajectories.
      for (const h of ['left','right']) for (const v of ['down','up'])
        bases.push({h,v,a:axes[h],b:axes[v],det:cross(axes[h],axes[v])});
    }
    compiled.set(fitted,{bands:Object.freeze(bands),bases});
    return fitted;
  }

  // The wire angles use the case's portrait axes. In the wheel grip the lanyard
  // is on the right, USB-C is on top, and the screen faces the driver. Bank is
  // the direction of gravity in the screen plane; pedal is the face's elevation.
  function horizontalPose(sensorRoll,sensorPitch) {
    if (!rawAngles({roll:sensorRoll,pitch:sensorPitch},true)) return null;
    const rad=Math.PI/180, p=sensorPitch*rad;
    // Firmware 1.5 holds the last pitch while its radial gravity component is
    // <= .045g. Its direction is unknowable inside this cone. Fade continuously
    // out of it, reaching the actual gravity angle at 6 degrees off upright.
    const unreliable=Math.asin(.045)/rad, radius=90-sensorRoll;
    const stableRadius=radius<6 ? 6*Math.max(0,radius-unreliable)/(6-unreliable) : radius;
    const radial=Math.sin(stableRadius*rad), topUp=Math.cos(stableRadius*rad);
    const rightDown=radial*Math.sin(p), faceUp=radial*Math.cos(p);
    const screenPlane=Math.hypot(rightDown,topUp);
    if (topUp<=0 || screenPlane<.08) return null;
    return {roll:Math.atan2(rightDown,topUp)/rad,pitch:Math.atan2(faceUp,screenPlane)/rad};
  }
  function baseline(dual, roll=0, pitch=0) {
    const axes={left:{roll:-28,pitch:0},right:{roll:28,pitch:0},up:{roll:0,pitch:22},down:{roll:0,pitch:-22}};
    return profile({version:1,dual,center:{roll,pitch},
      axes,
      noiseFloor:{steer:2,throttle:2}});
  }
  function recenter(value,roll,pitch) {
    const p=profile(value);
    if (!p || !rawAngles({roll,pitch},p.dual)) return null;
    return profile({...p,center:{roll,pitch:p.dual ? pitch : 0}});
  }
  function summary(value) {
    const p=profile(value);
    if (!p) return null;
    return {dual:p.dual,center:{...p.center},range:{...compiled.get(p).bands},noiseFloor:{...p.noiseFloor}};
  }

  function resolve(p,d) {
    const {bands,bases}=compiled.get(p);
    if (!p.dual) {
      const degrees = d.roll*Math.sign(p.axes.right.roll);
      return {steerDegrees:degrees,throttleDegrees:0,sMax:degrees<0 ? bands.left : bands.right,tMax:1};
    }
    for (const {h,v,a,b,det} of bases) {
      const i=cross(d,b)/det, j=cross(a,d)/det;
      if (i < -1e-8 || j < -1e-8) continue;
      return {steerDegrees:Math.max(0,i)*bands[h]*(h==='left' ? -1 : 1),
        throttleDegrees:Math.max(0,j)*bands[v]*(v==='down' ? -1 : 1),sMax:bands[h],tMax:bands[v]};
    }
    // All directions are covered by a valid four-cone basis. Neutral is also well defined.
    return {steerDegrees:0,throttleDegrees:0,sMax:bands.right,tMax:bands.up};
  }
  function response(degrees,max,dz,gain) {
    const remaining=Math.abs(degrees)-dz;
    if (remaining<=0) return 0;
    // Apply gain before the final clamp so low sensitivity allows a little extra physical reach.
    return Math.sign(degrees)*Math.min(1,remaining*gain/(max-dz));
  }
  function map(value,sample,options,now=nowTime()) {
    const p=profile(value);
    if (!p || !validPacket(sample,p.dual) || !finite(now) || now<sample.at || now-sample.at>STALE_MS)
      return {steer:0,throttle:0,valid:false,steerDegrees:0,throttleDegrees:0};
    const s=settings(options),a=resolve(p,offset(sample,p.center,p.dual));
    return {valid:true,steerDegrees:a.steerDegrees,throttleDegrees:a.throttleDegrees,
      steer:response(a.steerDegrees,a.sMax,Math.max(s.deadzone,p.noiseFloor.steer),s.steer),
      throttle:p.dual ? response(a.throttleDegrees,a.tMax,Math.max(s.deadzone,p.noiseFloor.throttle),s.throttle) : 0};
  }
  function median(list) {
    const sorted=[...list].sort((a,b)=>a-b),i=sorted.length>>1;
    return sorted.length%2 ? sorted[i] : (sorted[i-1]+sorted[i])/2;
  }
  function measure(frames,dual,automatic=false) {
    const ref=frames[0],d=frames.map(s=>offset(s,ref,dual));
    const midR=median(d.map(v=>v.roll)),midP=median(d.map(v=>v.pitch));
    const residual=d.map(v=>({roll:v.roll-midR,pitch:v.pitch-midP}));
    const spread=residual.map(length), rms=Math.sqrt(spread.reduce((a,b)=>a+b*b,0)/spread.length);
    const k=Math.max(2,Math.floor(frames.length/3));
    const drift=Math.hypot(...['roll','pitch'].map(axis=>median(d.slice(0,k).map(v=>v[axis]))-median(d.slice(-k).map(v=>v[axis]))));
    // The first hands-on rest can contain a little tremor. Reject a trend
    // in either case, and retain the stricter limits for explicit calibration.
    if (Math.max(...spread)>(automatic?4.5:3.2) || rms>(automatic?2.15:1.30) || drift>1.65) return null;
    return {center:{roll:ref.roll+midR,pitch:dual ? angleDiff(ref.pitch+midP,0) : 0},residual};
  }
  function noiseFloor(p,residual) {
    const a=residual.map(d=>resolve(p,d));
    function floor(key) {
      const sorted=a.map(s=>Math.abs(s[key])).sort((a,b)=>a-b);
      return clamp(1.45*sorted[Math.floor((sorted.length-1)*.92)]+.55,2,8);
    }
    return {steer:floor('steerDegrees'),throttle:p.dual ? floor('throttleDegrees') : 2};
  }

  // A separate quiet window per wheel. Never infer straight ahead from a
  // single packet (the pad is often still being picked up when it connects).
  function restingGrip() {
    const frames=[];
    function add(sample) {
      if (!validPacket(sample,true)) return;
      // Someone leaning back in a sofa holds the screen well past upright.
      if (Math.abs(sample.roll)>18 || Math.abs(sample.pitch)>42) { frames.length=0; return; }
      const prev=frames.at(-1);
      if (prev && (sample.at-prev.at>205 || length(offset(sample,prev,true))>4)) frames.length=0;
      frames.push(sample);
      while(frames.length>64 || sample.at-frames[0].at>660)frames.shift();
    }
    function read(now=nowTime(),automatic=false) {
      const last=frames.at(-1);
      if(frames.length<4 || now-last.at>200 || last.at-frames[0].at<400)return null;
      // Ignore the tail of the pickup once there is a full quiet window.
      let start=0;
      if(automatic)while(start<frames.length-4 && last.at-frames[start+1].at>=400)start++;
      return measure(start?frames.slice(start):frames,true,automatic)?.center || null;
    }
    return {add,read};
  }

  function begin(dual=true) {
    dual=dual===true;
    const names=POSES.slice(0,dual?5:3), poses={},axes={};
    let index=0,frames=[],lastAt=-Infinity,invalid=false,centerResidual=[],output=null;
    function add(s) {
      if(output||!s||!finite(s.at)||s.at<0||s.at<=lastAt)return false;
      const gap=s.at-lastAt;lastAt=s.at;
      invalid=!validPacket(s,dual);
      if(gap>MAX_GAP_MS||invalid)frames=[];
      if(invalid)return false;
      frames.push({at:s.at,roll:s.roll,pitch:dual?s.pitch:0});
      while(frames.length && s.at-frames[0].at>WINDOW_MS)frames.shift();
      // High-rate duplicate notifications cannot fill an unbounded buffer or fake elapsed time.
      if(frames.length>64)frames.shift();
      return true;
    }
    function inspect(now) {
      if(output)return {code:'done',message:'校准完成',ready:false,done:true};
      if(invalid)return issue('invalid','等待手柄恢复有效的体感数据。');
      if(!finite(now)||now<lastAt||now-lastAt>STALE_MS)
        return issue('stale','等待新的手柄数据。');
      if(frames.length<6 || frames.at(-1).at-frames[0].at<HOLD_MS)
        return issue('hold','保持这个姿势约 0.6 秒。');
      const reading=measure(frames,dual);
      if(!reading)return issue('moving','手柄仍在移动，稳住后再记录。');
      const name=names[index];
      if(index>0){
        const d=offset(reading.center,poses.center,dual);
        const problem=axisProblem({...axes,[name]:d},name,dual);
        if(problem)return problem;
      }
      return {code:'ready',message:'姿态稳定，可以记录。',ready:true,reading};
    }
    function status(now=nowTime()) {
      const {reading,...check}=inspect(now);
      return {ready:false,done:false,pose:names[index]||null,index,total:names.length,points:frames.length,...check};
    }
    function capture(now=nowTime()) {
      const check=inspect(now),name=names[index];
      if(!check.ready) return {ok:false,done:!!output,next:name||null,code:check.code,message:check.message,profile:output};
      poses[name]=check.reading.center;
      if(index===0)centerResidual=check.reading.residual;
      else axes[name]=offset(poses[name],poses.center,dual);
      index++;frames=[];
      if(index===names.length){
        const base=profile({version:1,dual,center:poses.center,axes,noiseFloor:{steer:2,throttle:2}});
        output=profile({...base,noiseFloor:noiseFloor(base,centerResidual)});
      }
      return {ok:true,done:!!output,next:names[index]||null,code:output?'done':'captured',
        message:output?'校准完成':'已记录。',profile:output};
    }
    return {add,status,capture};
  }

  return Object.freeze({defaults,settings,horizontalPose,restingGrip,begin,profile,baseline,recenter,summary,map});
});
