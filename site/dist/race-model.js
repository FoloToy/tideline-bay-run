/* Fixed-step arcade physics; distances are unwrapped metres until the finish. */
window.BayRace = (() => {
  'use strict';
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const finiteAxis = input => Number.isFinite(input) ? clamp(input,-1,1) : 0;
  const approach = (value,target,rate,dt) => value+(target-value)*(1-Math.exp(-rate*dt));
  const smooth = t => {t=clamp(t,0,1);return t*t*(3-2*t);};
  // Cruise speeds are in m/s. In close racing, offsets distinguish each car's engine.
  const rivals = [
    {sport:36.6, relaxed:33.8, pack:-5.4, corner:2.9},
    {sport:37.9, relaxed:34.7, pack:-4.2, corner:2.5},
    {sport:39.2, relaxed:35.6, pack:-2.9, corner:2.65},
    {sport:40.0, relaxed:36.55, pack:-1.2, corner:2.3},
    {sport:40.7, relaxed:38.65, pack:1.2, corner:2.15}
  ];
  const items = {boost:'涡轮加速', disc:'追风飞盘', buoy:'浮标路障'};
  class Race {
    constructor(track,options={}) {
      this.track=track;
      this.playerCount=Number.isFinite(options.players) ? clamp(Math.trunc(options.players),1,4) : 1;
      this.assist=options.assist!==false;
      this.pace=['relaxed','sport'].includes(options.pace) ? options.pace : 'pack';
      this.packCruise=40.5;
      this.finish=track.length*3;
      this.time=0;
      this.phase='countdown';
      this.countdown=3;
      this.message=''; this.messageEnd=0;
      this.objects=[]; this.nextObject=0;
      this.cars=Array.from({length:6},(_,i)=>({
        d:i<this.playerCount?0:this.pace==='pack'?i*6.3:3+i*3.1,
        lane:i<this.playerCount?(i-(this.playerCount-1)/2)*2.85:[0,-3.6,0,3.6,-2,2][i], speed:0,
        item:i<this.playerCount?'disc':null, collected:0, splitTimes:[],
        mass:Number.isFinite(options.masses?.[i])?clamp(options.masses[i],600,3500):1450,
        impact:0, impactSide:0, impactFore:0, previousD:0, previousLane:0,
        home:[0,-3.2,.3,3.4,-1.6,1.7][i], stun:0, bump:0, boost:0,
        steer:0, throttle:0, lateralSpeed:0, edgeLoad:0, offroad:false, finishTime:null, pushLap:-1, pursuit:0
      }));
      this.player=this.cars[0];
      this.paceDriver=this.player;
      this.boxes=[];
      for (const pos of [.12,.36,.61,.85])
        for (const lane of [-4.1,0,4.1])
          this.boxes.push({d:track.length*pos,lane,next:0});
      this.nextTrap=12;
    }
    get item() {return this.player.item;}
    set item(value) {this.player.item=value;}
    get collected() {return this.player.collected;}
    set collected(value) {this.player.collected=value;}
    get splitTimes() {return this.player.splitTimes;}
    get lap() {return this.lapOf(0);}
    get rank() {return this.rankOf(0);}
    lapOf(i) {
      const car=this.cars[i];
      return car ? clamp(1+Math.floor(car.d/this.track.length),1,3) : 0;
    }
    rankOf(i) {
      const car=this.cars[i];
      if(!car)return 0;
      return 1+this.cars.filter((other,j)=>{
        if(other===car)return false;
        if(other.finishTime!==car.finishTime){
          if(other.finishTime===null)return false;
          return car.finishTime===null || other.finishTime<car.finishTime;
        }
        return other.d>car.d || (other.d===car.d && j<i);
      }).length;
    }
    localDelta(a,b) {
      const L=this.track.length;
      return ((a-b+L*.5)%L+L)%L-L*.5;
    }
    say(text,seconds=1.6) {this.message=text; this.messageEnd=this.time+seconds;}
    use(i=0) {
      const p=this.cars[i];
      if (this.phase!=='running'||!Number.isInteger(i)||i>=this.playerCount||!p||p.finishTime!==null||!p.item)return false;
      const type=p.item;
      p.item=null;
      if (type==='boost') {p.boost=2.25; this.say('涡轮加速！');}
      else {
        const ahead=this.cars.filter(c=>c.finishTime===null && c.d>p.d).sort((a,b)=>a.d-b.d);
        this.objects.push({id:++this.nextObject,type,owner:i,d:p.d+(type==='disc'?2.5:-4),lane:p.lane,
          target:type==='disc'?ahead[0]:null,life:type==='disc'?3:9});
        this.say(type==='disc'?'追风飞盘已投出':'浮标已放置');
      }
      return true;
    }
    curvature(distance) {
      const a=this.track.sample(distance).heading, b=this.track.sample(distance+5).heading;
      return Math.atan2(Math.sin(b-a),Math.cos(b-a))/5;
    }
    steerPlayer(c,dt,input,bend) {
      const width=this.track.halfWidth;
      c.steer=approach(c.steer,finiteAxis(input),12.5,dt);
      const steeringPower=7.2+Math.min(c.speed,46)*.205;
      // Left bends have positive curvature. In driver's coordinates the outside is then +lane (right).
      const drift=clamp(bend*c.speed*c.speed*.115,-6.2,6.2)*(this.assist ? .78 : 1);
      let correction=0;
      if(this.assist){
        // Near neutral the wheel gently recentres. Deliberate lateral input and evasive manoeuvres take precedence.
        const released=1-smooth(Math.abs(c.steer)/.38);
        const shoulder=Math.max(0,Math.abs(c.lane)-width*.60);
        const drivingOut=Math.max(0,Math.sign(c.lane)*c.steer);
        correction=-c.lane*.27*released-Math.sign(c.lane)*shoulder*2.12*(1-.74*drivingOut);
      }
      const wanted=c.steer*steeringPower+drift+correction;
      c.lateralSpeed=approach(c.lateralSpeed,wanted,8.5,dt);
      const limit=width+1.06;
      c.lane=clamp(c.lane+c.lateralSpeed*dt,-limit,limit);
      if(Math.abs(c.lane)>=limit && Math.sign(c.lateralSpeed)===Math.sign(c.lane))c.lateralSpeed=0;
    }
    steerRival(c,i,dt,bend) {
      // Their lines vary by personality and move toward the apex on tighter turns.
      let line=c.home+Math.sin(c.d*.023+i*1.7)*.88-clamp(bend*26,-1.06,1.06);
      const p=this.paceDriver;
      if(this.pace==='pack'){
        let closest=12,blocker=null;
        for(const other of this.cars){
          if(other===c || other.finishTime!==null)continue;
          const gap=this.localDelta(other.d,c.d);
          if(gap< -2 || gap>=closest || Math.abs(other.lane-line)>2.2)continue;
          blocker=other;closest=gap;
        }
        if(blocker){
          let side=Math.sign(c.lane-blocker.lane)||Math.sign(c.home-blocker.home)||1;
          const limit=this.track.halfWidth-1.2;
          if(Math.abs(blocker.lane+side*2.45)>limit)side=-side;
          const clearance=1-smooth((closest-6)/6);
          line+=(blocker.lane+side*2.45-line)*clearance;
        }
      }else if(Math.abs(c.d-p.d)<6.4 && Math.abs(line-p.lane)<1.85){
        const side=c.lane===p.lane?(i%2?1:-1):Math.sign(c.lane-p.lane);
        line=p.lane+side*1.92;
      }
      line=clamp(line,-this.track.halfWidth+1.2,this.track.halfWidth-1.2);
      const previous=c.lane;
      c.lane=approach(c.lane,line,1.65,dt);
      c.lateralSpeed=(c.lane-previous)/dt;
      c.steer=clamp(c.lateralSpeed/13,-1,1);
    }
    packPace(c,i,dt) {
      // Sector strengths differ by car and repeat on each lap. The racing line,
      // collisions and item use are still resolved through the normal physics.
      const sector=c.d/this.track.length*Math.PI*2;
      const attack=Math.sin(sector*2+i*1.65)*1.9+Math.cos(sector+i)*.7;
      // A rival in clear air has its own cruising speed. The measured player
      // speed only helps a trailing rival close a gap and carry speed into a pass.
      const clearAir=Math.min(this.packCruise,40.8);
      const gap=this.paceDriver.d-c.d;
      const demand=smooth((gap-1)/17);
      c.pursuit=approach(c.pursuit,demand,demand>c.pursuit?2.2:.26,dt);
      const chasePace=this.packCruise+9;
      return clearAir+(chasePace-clearAir)*c.pursuit+rivals[i-1].pack+attack;
    }
    attemptPasses(){
      // One push-to-pass per lap. Wait for a car to chase down on a straight;
      // the normal boost acceleration and braking bounds govern the manoeuvre.
      const length=this.track.length;
      for(const c of this.cars.slice(this.playerCount)){
        const lap=Math.floor(c.d/length);
        if(c.finishTime!==null || c.stun || c.pushLap===lap || c.d<=length*.21)continue;
        const canPass=this.cars.some(other=>{
          const gap=other.d-c.d;
          return other.finishTime===null && gap>10 && gap<58;
        });
        if(canPass && Math.abs(this.curvature(c.d))<.027){
          c.pushLap=lap;c.boost=2.4;
        }
      }
    }
    moveCar(c,i,dt,steer,throttle,front) {
      if(c.finishTime!==null)return;
      c.stun=Math.max(0,c.stun-dt);c.bump=Math.max(0,c.bump-dt);c.boost=Math.max(0,c.boost-dt);
      c.impact*=Math.exp(-dt*7);
      const human=i<this.playerCount, oldSpeed=c.speed, bend=this.curvature(c.d);
      if(human){
        this.steerPlayer(c,dt,steer,bend);
        c.throttle=approach(c.throttle,finiteAxis(throttle),6,dt);
      }else this.steerRival(c,i,dt,bend);

      // Grip fades as wheels cross the edge, so one centimetre cannot switch a whole car to gravel speed.
      const width=this.track.halfWidth;
      c.edgeLoad=smooth((Math.abs(c.lane)-(width-.75))/1.67);
      c.offroad=Math.abs(c.lane)>=width;
      const corner=smooth((Math.abs(bend)-.009)/.069);
      const relaxedRival=!human && this.pace==='relaxed';
      const packRival=!human && this.pace==='pack';
      const pace=human ? 39.15 : packRival ? this.packPace(c,i,dt) : rivals[i-1][this.pace];
      // Small, comfortable throttle inputs use more of the engine's range in assisted races.
      // Keep the calibrated pitch and dead zone intact for the HUD and driving-school reports.
      const learningDriver=human && this.assist;
      const pedal=c.throttle;
      const power=learningDriver && pedal>0 ? 1-(1-pedal)**2.1 : pedal;
      const accelerationRange=learningDriver ? 7.7 : 6.55;
      const lift=power*(power<0 ? 13.85 : accelerationRange);
      const trim=human?(this.assist?1.0:.45):rivals[i-1].corner*(packRival?.55:1);
      // The chase allowance is capped for all six cars; a large skill gap can survive to the finish.
      const chase=clamp((front-c.d-7)*.031,0,relaxedRival ? .74 : 1.42);
      const roadSpeed=pace+lift+chase-corner*trim;
      // Brushing the kerb costs less on a learner run. With all wheels on gravel the full drag returns.
      const shoulderDrag=learningDriver ? c.edgeLoad*(.16+.13*c.edgeLoad) : c.edgeLoad*.29;
      let target=roadSpeed*(1-shoulderDrag)+(c.boost>0?11.25:0);
      if(c.stun>0)target=Math.min(target,15);
      const launch=relaxedRival ? 10.8 : 12.3;
      const acceleration=c.boost>0 ? 28 : launch+Math.max(0,power)*2.5;
      const braking=c.stun>0?30:13.5;
      c.speed+=clamp(target-c.speed,-braking*dt,acceleration*dt);
      // A modest inside line gains ground along the centreline; driving on the shoulder cannot farm an apex bonus.
      const pathScale=clamp(1+bend*c.lane*(1-c.edgeLoad)*.82,.912,1.15);
      c.d+=(oldSpeed+c.speed)*.5*dt/pathScale;
    }
    // Arcade body rectangle in local road metres. Choose the face crossed on
    // entry using the previous step, so a faster rear car cannot tunnel past.
    resolveContact(a,b) {
      const length=4.15,width=1.82;
      const dx=b.lane-a.lane,dz=this.localDelta(b.d,a.d);
      const lateral=width-Math.abs(dx),longitudinal=length-Math.abs(dz);
      if(lateral<=.00001 || longitudinal<=.00001)return false;
      const oldX=b.previousLane-a.previousLane,oldZ=this.localDelta(b.previousD,a.previousD);
      const timeX=Math.abs(oldX)>=width ? (Math.abs(oldX)-width)/Math.max(.000001,Math.abs(oldX-dx)) : -1;
      const timeZ=Math.abs(oldZ)>=length ? (Math.abs(oldZ)-length)/Math.max(.000001,Math.abs(oldZ-dz)) : -1;
      const side=timeX===timeZ ? lateral<longitudinal : timeX>timeZ;
      const normal=Math.sign(side ? (timeX>=0?oldX:dx) : (timeZ>=0?oldZ:dz))||1;
      const aShare=b.mass/(a.mass+b.mass),bShare=1-aShare;
      const axis=side?'lateralSpeed':'speed';
      const closing=(a[axis]-b[axis])*normal;
      if(closing>0){
        const impulse=closing*(side?1.10:1.045);
        a[axis]-=normal*impulse*aShare;b[axis]+=normal*impulse*bShare;
        const strength=clamp(closing/12,0,1);
        if(strength>.04){
          for(const [car,sign] of [[a,-normal],[b,normal]]){
            if(strength<car.impact)continue;
            car.impact=strength;car.impactSide=side?sign:0;car.impactFore=side?0:sign;
            car.bump=Math.max(car.bump,strength*.3);
          }
        }
      }
      // Distribute the overlap by inverse mass. Transfer any share the road
      // boundary or forward-only travel disallows onto the other car.
      const field=side?'lane':'d', overlap=side?lateral:longitudinal;
      const limit=this.track.halfWidth+1.06;
      const bound=(car,value)=>side?clamp(value,-limit,limit):Math.max(car.previousD,value);
      const beforeA=a[field],beforeB=b[field];
      a[field]=bound(a,beforeA-normal*overlap*aShare);
      b[field]=bound(b,beforeB+normal*(overlap-(beforeA-a[field])*normal));
      const left=overlap-(beforeA-a[field]+b[field]-beforeB)*normal;
      if(left>.00001)a[field]=bound(a,a[field]-normal*left);
      return true;
    }
    step(dt,steer=0,throttle=0,extraInputs=[]) {
      if(!Number.isFinite(dt) || dt<=0)return;
      // Match the 60 Hz race loop when an embedding supplies a longer frame.
      if(dt>1/60+1e-9){
        while(dt>1e-9 && this.phase!=='finished'){
          const sub=Math.min(dt,1/60);this.step(sub,steer,throttle,extraInputs);dt-=sub;
        }
        return;
      }
      if(this.phase==='countdown'){
        this.countdown=Math.max(0,this.countdown-dt);
        if(this.countdown===0){this.phase='running'; this.say('出发！',.85);}
        return;
      }
      if(this.phase!=='running')return;
      const humans=this.cars.slice(0,this.playerCount);
      this.paceDriver=humans.filter(c=>c.finishTime===null).reduce((lead,c)=>!lead||c.d>lead.d?c:lead,null)||this.player;
      const p=this.paceDriver;
      if(this.pace==='pack')this.attemptPasses();
      this.time+=dt;
      if(this.pace==='pack' && this.time>3.5 && p.stun===0 && p.boost===0 && p.edgeLoad<.15){
        // Measure sustained clean road speed. Boosts, gravel or braking cannot make
        // the field immediately surge or grind to a halt. No rival's position is set here.
        this.packCruise=approach(this.packCruise,clamp(p.speed,38.5,46.7),.35,dt);
      }
      const front=Math.max(...this.cars.map(car=>car.d));
      this.cars.forEach((c,i)=>{
        c.previousD=c.d;c.previousLane=c.lane;
        const pad=i>0 && i<this.playerCount ? extraInputs?.[i-1] : null;
        this.moveCar(c,i,dt,i===0?steer:pad?.steer,i===0?throttle:pad?.gas,front);
      });
      for(let pass=0;pass<8;pass++){
        let touched=false;
        for(let i=0;i<this.cars.length;i++){
          const a=this.cars[i];if(a.finishTime!==null)continue;
          for(let j=i+1;j<this.cars.length;j++){
            const b=this.cars[j];
            if(b.finishTime===null && this.resolveContact(a,b))touched=true;
          }
        }
        if(!touched)break;
      }
      const length=this.track.length;
      for(const [i,c] of this.cars.entries()){
        if(c.finishTime!==null)continue;
        const line=(Math.floor(c.previousD/length)+1)*length;
        if(c.d<line || c.d<=c.previousD)continue;
        const split=this.time-dt+dt*(line-c.previousD)/(c.d-c.previousD);
        if(line>=this.finish){
          c.finishTime=split;c.exitSpeed=c.speed;c.d=this.finish;c.speed=0;c.lateralSpeed=0;c.boost=0;
        }else{
          c.splitTimes.push(split);
          if(i===0)this.say('第 '+this.lap+' 圈',1.4);
        }
      }
      for(const box of this.boxes){
        if(this.time<box.next)continue;
        const winner=humans.find(c=>c.finishTime===null && !c.item &&
          Math.abs(this.localDelta(c.d,box.d))<2 && Math.abs(c.lane-box.lane)<1.8);
        if(winner){
          winner.item=['boost','buoy','disc'][winner.collected++%3];
          box.next=this.time+4;this.say('获得'+items[winner.item]);
        }
      }
      if(this.time>=this.nextTrap){
        // Rivals lay visible hazards only when the following cars have time to respond.
        // In a tight pack an AI skips this drop instead of spawning a buoy beneath a bumper.
        const candidates=this.cars.slice(this.playerCount).filter((ai)=>{
          if(ai.finishTime!==null)return false;
          let following=false;
          for(const other of this.cars){
            if(other===ai || other.finishTime!==null)continue;
            const gap=this.localDelta(ai.d-4,other.d);
            if(gap>=-3 && gap<Math.max(13,.92*other.speed))return false;
            if(gap>0 && gap<.17*this.track.length)following=true;
          }
          return following;
        });
        const lead=candidates[Math.floor(this.nextTrap/9)%Math.max(1,candidates.length)];
        if(lead)this.objects.push({id:++this.nextObject,type:'buoy',owner:this.cars.indexOf(lead),d:lead.d-4,lane:lead.lane,life:6});
        this.nextTrap+=9;
      }
      for(const o of this.objects){
        o.life-=dt;
        if(o.type==='disc') {
          o.d+=65*dt;
          if(o.target)o.lane+=clamp(o.target.lane-o.lane,-12*dt,12*dt);
        }
        for(const [i,c] of this.cars.entries()){
          if(o.owner===i||c.finishTime!==null||Math.abs(this.localDelta(o.d,c.d))>2.1||Math.abs(c.lane-o.lane)>1.6)continue;
          c.stun=o.type==='buoy' ? .74 : 1.04; c.speed=Math.max(0,c.speed-3.2); o.life=0;
          this.say(i<this.playerCount?(o.type==='buoy'?'撞到浮标！':'被飞盘击中！'):o.owner<this.playerCount?'命中对手！':'前方有路障',1.1);
          break;
        }
      }
      this.objects=this.objects.filter(o=>o.life>0);
      if(humans.every(c=>c.finishTime!==null)){this.time=Math.max(...humans.map(c=>c.finishTime));this.phase='finished';}
      if(this.time>this.messageEnd)this.message='';
    }
  }
  return {Race,items};
})();
