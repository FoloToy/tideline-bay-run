/* Six-axis circular-hand motion estimator; cycle rate, not position tracking. */
(function(root){'use strict';
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
 function eigen(matrix){
  const a=matrix.map(r=>r.slice()),v=[[1,0,0],[0,1,0],[0,0,1]];
  for(let n=0;n<20;n++){
   let p=0,q=1;for(const [i,j] of [[0,1],[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j;}
   if(Math.abs(a[p][q])<1e-10)break;
   const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);
   const app=a[p][p],aqq=a[q][q],apq=a[p][q];
   a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
   for(let k=0;k<3;k++){
    if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}
    const x=v[k][p],y=v[k][q];v[k][p]=c*x-s*y;v[k][q]=s*x+c*y;
   }
  }
  return [0,1,2].map(i=>({value:a[i][i],axis:v.map(r=>r[i])})).sort((a,b)=>b.value-a.value);
 }
 class CircleReel{
  constructor(){this.q=[0,0,0,1];this.rate=0;this.elapsed=0;this.samples=[];this.recent=[];this.capturing=false;this.calibrated=false;this.history=[];this.previousPhase=null;this.confidence=0;this.lastFitTime=this.lastMotion=-Infinity;}
  begin(){this.q=[0,0,0,1];this.samples=[];this.recent=[];this.lastFitTime=this.lastMotion=-Infinity;this.refit=false;this.delta=0;this.capturing=true;this.calibrated=false;this.rate=0;this.elapsed=0;this.history=[];this.previousPhase=null;}
  world(accel,gyro,dt){
   if(this.kind==='cone')return gyro.map(x=>x/120);
   if(this.kind==='cone-gravity'||this.kind==='crank')return accel;
   const speed=Math.hypot(...gyro)*Math.PI/180,angle=speed*dt;
   if(speed>1e-6&&dt>0){
    const f=Math.sin(angle/2)/(speed*180/Math.PI),r=[gyro[0]*f,gyro[1]*f,gyro[2]*f,Math.cos(angle/2)],q=this.q;
    const next=[q[3]*r[0]+q[0]*r[3]+q[1]*r[2]-q[2]*r[1],q[3]*r[1]-q[0]*r[2]+q[1]*r[3]+q[2]*r[0],q[3]*r[2]+q[0]*r[1]-q[1]*r[0]+q[2]*r[3],q[3]*r[3]-q[0]*r[0]-q[1]*r[1]-q[2]*r[2]];
    const n=Math.hypot(...next);this.q=next.map(x=>x/n);
   }
   const [x,y,z,w]=this.q,[ax,ay,az]=accel;
   const tx=2*(y*az-z*ay),ty=2*(z*ax-x*az),tz=2*(x*ay-y*ax);
   return [ax+w*tx+y*tz-z*ty,ay+w*ty+z*tx-x*tz,az+w*tz+x*ty-y*tx];
  }
  crankStill(vector){
   // A stationary hand need not be at the fitted circle's centre. Near
   // that centre even a few mg of noise can look like a rotating phase.
   // Require a short, quiet window so a slow turn still has time to move.
   for(let i=this.recent.length-2;i>=0;i--){
    const {t,v}=this.recent[i],age=this.elapsed-t;
    if(age>.18||Math.hypot(vector[0]-v[0],vector[1]-v[1],vector[2]-v[2])>.009)return false;
    if(age>=.095)return true;
   }
   return false;
  }
  ingest(accel,gyro,dt){
   this.delta=0;this.refit=false;
   const maxGap = this.kind==='cone' || this.kind==='crank' ? .25 : .16;
   if(!(dt>0&&dt<maxGap)){this.rate=0;this.history=[];this.previousPhase=null;return;}
   this.elapsed+=dt;const vector=this.world(accel,gyro,dt);
   this.recent??=[];this.recent.push({v:vector,t:this.elapsed});while(this.recent.length>1&&this.elapsed-this.recent[0].t>4.5)this.recent.shift();
   if(this.capturing){this.samples.push({v:vector,t:this.elapsed});if(this.samples.length>1200)this.samples.shift();}
   if(this.elapsed-(this.lastFitTime??-Infinity)>(this.calibrated?1.8:.4)){
    this.lastFitTime=this.elapsed;try{const fit=this.fit(this.recent,this.calibrated);
     const shift=this.center?Math.hypot(...fit.center.map((x,i)=>x-this.center[i])):1;
     const agreement=this.axes?Math.abs(dot(fit.axes[0],this.axes[0])):0;
     if(!this.calibrated||shift>.12||agreement<.94){
      // A refit has a new phase origin. Carry the speed across that one
      // sample so the handle never pauses in the middle of a circle.
      this.refit=this.calibrated;
      Object.assign(this,fit);this.calibrated=true;this.previousPhase=null;this.history=[];
     }
    }catch{/* Keep the last good fit during stops and incomplete circles. */}
   }
   if(!this.calibrated)return;
   const delta=vector.map((x,i)=>x-this.center[i]),x=dot(delta,this.axes[0]),y=dot(delta,this.axes[1]);
   const magnitude=Math.hypot(x,y),phase=Math.atan2(y/this.scale[1],x/this.scale[0]);
   this.confidence=Math.min(1,magnitude/.05);
   // Cone vectors are gyro/120: 2.5 meant only 300 dps and discarded
   // normal fast wrist circles. Bound in the feature's own sensor units.
   const ceiling=this.kind==='cone'?32:this.kind==='cone-gravity'?12:8;
   // Small near-centre twitches have a large apparent phase. Use a
   // noise floor proportional to the learned wrist motion so small
   // deliberate circles remain possible.
   if (this.eitherDirection && this.kind==='cone') {
    // When a player changes the wrist plane between setup and play,
    // the angular-velocity loop may reverse. Follow a coherent arc on
    // either side. Don't integrate every back-and-forth sensor wobble.
    const radius=Math.hypot(x/this.scale[0],y/this.scale[1]);
    const moving=Math.hypot(...gyro)>Math.min(30,this.scale[1]*24) && radius>.27;
    this.followWrist(phase, moving, dt);
    return;
   }
   const quiet=Math.max(8,Math.min(22,this.scale[1]*24));
   const stopped=(this.kind==='cone'&&Math.hypot(...gyro)<quiet)||(this.kind==='crank'&&this.crankStill(vector));
   if(stopped||magnitude<.018||magnitude>ceiling){this.rate=0;this.history=[];this.previousPhase=null;return;}
   if(this.eitherDirection){
    this.followWrist(phase,true,dt);
    return;
   }
   let stepTurns=0;
   if(this.previousPhase===null){this.previousPhase=phase;this.arc=0;}
   else{
    const step=wrap(phase-this.previousPhase);this.previousPhase=phase;
    const limit=this.kind==='cone'?Math.min(2.95,dt*Math.PI*16+.45):Math.min(2.8,dt*Math.PI*16+.12);
    if(Math.abs(step)>limit){this.rate=0;this.history=[];this.previousPhase=null;return;}
    this.arc+=step*this.sign;
    stepTurns=step*this.sign/(2*Math.PI);
    this.delta=Math.max(0,Math.min(dt*6,stepTurns));
   }
   this.history.push({t:this.elapsed,arc:this.arc});
   while(this.history.length>2 && this.elapsed-this.history[0].t>.132)this.history.shift();
   if(this.refit){this.refit=false;this.delta=this.rate*dt;return;}
   const first=this.history[0],span=this.elapsed-first.t,travel=this.arc-first.arc;
   const target=span>=.034&&travel>.065?Math.max(0,Math.min(6,travel/(span*Math.PI*2))):0;
   this.rate+=(target-this.rate)*(1-Math.exp(-dt*(target===0?52:31)));
   if(this.rate<.04)this.rate=0;
  }
  followWrist(phase,moving,dt){
   if(!moving){
    if(this.elapsed-this.lastMotion>.115){this.rate=0;this.history=[];this.previousPhase=null;}
    return;
   }
   const gap=this.elapsed-this.lastMotion;
   this.lastMotion=this.elapsed;
   if(this.refit && this.direction && gap<.25){
    // Same circle, new phase origin: keep winding the way the hand already goes.
    this.previousPhase=phase;this.pending=0;this.delta=this.rate*dt;
    this.history.push({t:this.elapsed,d:this.delta,dt:gap});
    return;
   }
   if(this.previousPhase===null || gap>=.25){
    this.previousPhase=phase;
    this.direction=0;this.pending=0;this.history=[];
    if(!this.refit)this.rate=0;
    return;
   }
   const step=wrap(phase-this.previousPhase)*this.sign/(2*Math.PI);
   this.previousPhase=phase;
   if(Math.abs(step)>.44){this.rate=0;this.history=[];this.previousPhase=null;return;}
   // A small backwards arc is not a new winding direction. First pay
   // back that arc before crediting new travel in the original direction.
   this.pending+=step;
   if(this.pending*this.direction>0 || Math.abs(this.pending)>.13){
    this.direction=Math.sign(this.pending);
    this.delta=Math.abs(this.pending);
    this.pending=0;
   }
   this.history.push({t:this.elapsed,d:this.delta,dt:gap});
   while(this.history.length>1 && this.elapsed-this.history[0].t>.14)this.history.shift();
   const distance=this.history.reduce((s,p)=>s+p.d,0);
   const span=this.history.reduce((s,p)=>s+p.dt,0);
   const target=Math.min(6,distance/span);
   this.rate+=(target-this.rate)*(1-Math.exp(-dt*28));
   if(this.rate<.04)this.rate=0;
  }
  fit(samples,adapt=false){
   if(samples.length<22||samples.at(-1).t-samples[0].t<.65)throw Error('请自然画圆两三圈，让系统识别摇轮动作');
   const center=[0,1,2].map(i=>samples.reduce((s,p)=>s+p.v[i],0)/samples.length);
   const vectors=samples.map(p=>p.v.map((x,i)=>x-center[i]));
   const covariance=[0,1,2].map(i=>[0,1,2].map(j=>vectors.reduce((s,v)=>s+v[i]*v[j],0)/vectors.length));
   const axes=eigen(covariance);
   if(axes[1].value<.0003||axes[1].value/axes[0].value<.12)throw Error('没有识别到稳定圆周，请扩大画圈幅度，避免只来回晃动');
   let basis=axes.slice(0,2).map(a=>a.axis),scale=axes.slice(0,2).map(a=>Math.sqrt(a.value));
   if(adapt&&this.axes){const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};let normal=cross(...basis);if(dot(normal,cross(...this.axes))<0)normal=normal.map(x=>-x);let a=this.axes[0].map((x,i)=>x-dot(this.axes[0],normal)*normal[i]);if(Math.hypot(...a)>.1){a=unit(a);basis=[a,unit(cross(normal,a))];scale=basis.map(axis=>Math.sqrt(vectors.reduce((s,v)=>s+dot(v,axis)**2,0)/vectors.length));}}
   const threshold=Math.max(.018,Math.sqrt(axes[0].value+axes[1].value)*.13);
   const phases=vectors.map((v,i)=>({p:Math.atan2(dot(v,basis[1])/scale[1],dot(v,basis[0])/scale[0]),a:Math.hypot(dot(v,basis[0]),dot(v,basis[1])),t:samples[i].t}));
   let arc=0,total=0,previous=null;for(const p of phases){if(p.a<threshold){previous=null;continue;}if(previous&&p.t-previous.t<.16){const d=wrap(p.p-previous.p);if(Math.abs(d)<2){arc+=d;total+=Math.abs(d);}}previous=p;}
   if(Math.abs(arc)<Math.PI*2.5||Math.abs(arc)/Math.max(.001,total)<.55)throw Error('暂未识别完整摇轮，请自然同向画圆两三圈；快慢和短暂停顿都可以');
   return{center,axes:basis,scale,sign:adapt?this.sign:Math.sign(arc)};
  }
  finish(){
   // Failed confirmation must keep sampling, so the user can complete the
   // circle and retry. An already learned fit remains valid during a stop.
   const fit=this.calibrated?{center:this.center,axes:this.axes,scale:this.scale,sign:this.sign}:this.fit(this.samples);
   this.capturing=false;this.lastCapture=this.samples.slice();
   Object.assign(this,fit);this.calibrated=true;this.previousPhase=null;this.history=[];this.rate=0;
  }
 }
 // Winds line before any circle has been learned, from the very first turn. A hand going
 // round keeps turning the direction of its motion one way. Waving, tapping and picking
 // the pad up do not. The rate is that turning itself, so it needs no radius or centre.
 class FirstTurns{
  constructor(){this.base=null;this.stop();}
  stop(){this.rate=this.delta=0;this.kind='';this.clear();}
  clear(){this.last=null;this.normal=[0,0,0];this.weight=this.arc=this.idle=this.gap=0;this.steps=[];this.roll=[];}
  ingest(gyro,raw,dt){
   this.delta=0;
   if(!(dt>0&&dt<.25)){this.stop();return;}
   const speed=Math.hypot(...gyro);
   let push=null;
   if(raw){
    push=this.base?raw.map((x,i)=>x-this.base[i]):[0,0,0];
    const k=this.base?1-Math.exp(-dt):1;
    this.base=(this.base||raw).map((x,i)=>x+(raw[i]-x)*k);
   }
   // Stay with one signal for a whole turn: a wrist tracing a cone, or a hand cranking
   // round without changing its tilt.
   const kind=speed>28?'wrist':this.kind!=='wrist'&&push&&Math.hypot(...push)>.04?'crank':'';
   this.gap+=dt;
   if(!kind){
    this.idle+=dt;
    if(this.idle>.115){this.rate=0;this.kind='';this.clear();}
    return;
   }
   if(this.kind&&this.kind!==kind){this.rate=0;this.clear();this.gap=dt;}
   this.kind=kind;this.idle=0;
   const v=kind==='wrist'?gyro:push,n=Math.hypot(...v),u=v.map(x=>x/n),span=this.gap;
   this.gap=0;
   let turn=0;
   if(this.last){
    const [a,b]=[this.last,u],c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const s=Math.hypot(...c),angle=Math.atan2(s,dot(a,b));
    if(angle>2.3){this.rate=0;this.clear();this.last=u;return;}
    this.normal=this.normal.map((x,i)=>x*.85+c[i]);this.weight=this.weight*.85+s;
    const steady=Math.hypot(...this.normal)>this.weight*.8;
    this.arc=steady?this.arc+angle:0;
    if(steady&&this.arc>1.2)turn=angle/(2*Math.PI);
   }
   this.last=u;
   // Rolling the pad about its own axis keeps one direction instead.
   this.roll.push({v:gyro.map(x=>x*span),t:span});
   while(this.roll.length>1&&this.roll.reduce((t,p)=>t+p.t,0)>.62)this.roll.shift();
   if(!turn){
    const net=Math.hypot(...[0,1,2].map(i=>this.roll.reduce((t,p)=>t+p.v[i],0)));
    const path=this.roll.reduce((t,p)=>t+Math.hypot(...p.v),0);
    if(net>=150&&net>path*.95)turn=speed*span/360;
   }
   this.steps.push({turn,t:span});
   while(this.steps.length>1&&this.steps.reduce((t,p)=>t+p.t,0)>.17)this.steps.shift();
   const target=Math.min(6,this.steps.reduce((t,p)=>t+p.turn,0)/this.steps.reduce((t,p)=>t+p.t,0));
   this.delta=Math.min(turn,span*6);
   this.rate+=(target-this.rate)*(1-Math.exp(-dt*28));
   if(this.rate<.04)this.rate=0;
  }
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={CircleReel,FirstTurns};else Object.assign(root,{CircleReel,FirstTurns});
})(typeof globalThis!=='undefined'?globalThis:this);
