/* One authoritative court. Metres, seconds and player-relative swing directions. */
(function(root){
  "use strict";
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const settings={
    shore:{speed:4.0,reaction:.26,error:.14,pace:1.53,attack:.20},
    tide:{speed:4.6,reaction:.21,error:.095,pace:1.36,attack:.33},
    swell:{speed:5.2,reaction:.16,error:.082,pace:1.25,attack:.47}
  };
  const sign=side=>side===0?1:-1;
  function trajectory(f,t){
    const u=1-(1-t)**1.27;
    return {x:f.start.x+(f.x-f.start.x)*u,z:f.start.z+(f.z-f.start.z)*u,
      y:f.start.y*(1-t)+.07*t+4*f.lift*t*(1-t)};
  }
  function move(p,x,z,speed,dt){
    const dx=x-p.x,dz=z-p.z,dist=Math.hypot(dx,dz);
    const desired=Math.min(speed,dist*7),smooth=1-Math.exp(-12*dt);
    p.vx+=((dist?dx/dist*desired:0)-p.vx)*smooth;
    p.vz+=((dist?dz/dist*desired:0)-p.vz)*smooth;
    p.x+=p.vx*dt;p.z+=p.vz*dt;
  }
  class Match{
    constructor(level="shore",random=Math.random,play=false){
      this.rules=settings[level]||settings.shore;this.random=random;
      this.count=typeof play==="number"?clamp(Math.floor(play),1,4):play?2:1;
      this.duel=this.count>1;this.doubles=this.count>2;
      this.players=Array.from({length:this.doubles?4:2},(_,i)=>{
        const side=i%2,face=sign(side);
        return {id:i,side,human:i<this.count,x:face*(i<2?-1.12:1.28),z:face*(i<2?4.65:3.55),
          vx:0,vz:0,swing:0,impact:null,buffer:null,lastAttempt:-Infinity};
      });
      this.phase="serve";this.server=0;this.serverId=0;this.score=[0,0];this.lastServer=[0,1];
      this.rally=this.best=this.hits=this.clock=this.hit=this.wait=0;this.events=[];
      this.receiver=1;this.ready=true;this.ball=this.serviceBall();this.buffer=null;
    }
    get playerX(){return this.players[0].x;} get playerZ(){return this.players[0].z;}
    get aiX(){return this.players[1].x;} get aiZ(){return this.players[1].z;}
    get playerSwing(){return this.players[0].swing;} get aiSwing(){return this.players[1].swing;}
    serviceBall(){const p=this.players[this.serverId],s=sign(p.side);return {x:p.x+s*.28,y:1.2,z:p.z-s*.48};}
    emit(type,detail,player){this.events.push({type,detail,player});}
    receiverName(i){return this.players[i].human?'P'+(i+1):'电脑';}
    // Allow for a human reaction, the loading stroke and BLE delivery.
    // A serve used to leave ~575 ms after the cue; aim for ~665 ms.
    // A buffered shot still needs a real, reachable shuttle to be returned.
    cue(i){
      if(this.canHit(i))return true;
      const f=this.flight;
      return this.duel && this.phase==="flight" && i===this.receiver &&
        !f.reached.has(i) && f.t<=.80 && (.78-f.t)*f.duration<=.41;
    }
    canHit(i){
      const f=this.flight,p=this.players[i];if(!p||!f||p.side===f.side||this.phase!=="flight")return false;
      const b=this.ball,s=sign(p.side);
      const low=p.human&&f.t>.77;
      if(b.z*s<.12 || b.y<(low?.20:.28) || b.y>2.67 || f.t<.47)return false;
      // Body-to-racket envelope. A contact must be on this side of the net and
      // within the athlete's forward lunge, from knee height to overhead reach.
      const forward=(p.z-b.z)*s;
      const lateral=(b.x-p.x)*s;
      const vertical=(b.y-1.38)/1.43;
      const reach=low?1.44:1.36;
      return Math.hypot(lateral-.23,forward,b.y-(low?1.23:1.34))<=reach&&forward>=-.55&&forward<=1.43&&
        ((lateral-.12)/1.22)**2+((forward-.34)/1.32)**2+vertical**2<=(low?1.29:1.13);
    }
    point(winner,reason="落地"){
      if(this.phase==="point"||this.phase==="over")return;
      this.reason=reason;this.outcome={winner,reason,at:{...this.ball},clock:this.clock};
      this.score[winner]++;this.server=winner;
      if(this.doubles&&this.flight?.servingTeam!==winner)this.lastServer[winner]=(this.lastServer[winner]+2)%4;
      this.serverId=this.lastServer[winner];this.phase=this.score[winner]>=7?"over":"point";
      this.ready=false;this.wait=2.0;this.buffer=null;this.players.forEach(p=>p.buffer=null);
      this.emit(this.phase,winner);
    }
    assignReceiver(f){
      const target=trajectory(f,.79),side=1-f.side,s=sign(side);
      return this.players.filter(p=>p.side===side).sort((a,b)=>
        Math.hypot(a.x-target.x,a.z-target.z-s*.4)-Math.hypot(b.x-target.x,b.z-target.z-s*.4))[0].id;
    }
    launch(side,x,z,duration,lift,style,hitter=side,low=false){
      this.buffer=null;this.players.forEach(p=>p.buffer=null);
      const f=this.flight={side,hitter,servingTeam:this.server,start:{...this.ball},x,z,duration,lift,t:0,style,reached:new Set()};
      const u=clamp(-f.start.z/(z-f.start.z),0,1);
      f.netAt=1-(1-u)**(1/1.27);
      const t=f.netAt,arch=4*t*(1-t);
      if(arch>.01){const base=f.start.y*(1-t)+.07*t;f.lift=low?(1.26-base)/arch:Math.max(lift,(1.65-base)/arch);}
      this.receiver=this.assignReceiver(f);
      const p=this.players[this.receiver];f.chase=Math.hypot(p.x-x,p.z-z);f.errorRoll=this.random();
      // A short cross-court smash can outrun the automatic footwork after
      // a drop. Allow the receiving player time to reach racket range. The
      // shuttle must still meet the racket and an actual swing is required.
      if(this.duel && p.human && style==="扣杀"){
        f.duration=Math.max(f.duration,Math.min(.92,.12+f.chase/8));
      }
      this.phase="flight";this.ready=false;this.hit=1;this.rally++;this.best=Math.max(this.best,this.rally);
      this.players[hitter].swing=1;this.players[hitter].impact={...this.ball,at:this.clock};
      this.emit("stroke",style,hitter);
    }
    serve(){
      const id=this.serverId,p=this.players[id],s=sign(p.side);
      this.ball=this.serviceBall();this.launch(p.side,-Math.sign(p.x||s)*1.43,-s*4.8,1.28,2.18,"发球",id);
    }
    swing(power=.55,aim=0,id=0){
      const p=this.players[id];
      if(!p?.human||this.phase==="point"||this.phase==="over"||this.phase==="net")return false;
      power=clamp(Number.isFinite(power)?power:.55,0,1);aim=clamp(Number.isFinite(aim)?aim:0,-1,1);
      if(this.phase==="serve"){if(id!==this.serverId)return false;this.serve();return true;}
      if(p.side===this.flight.side)return false;
      // A pending attempt owns one stroke. Repeated buttons cannot prolong it.
      if(p.buffer || this.clock-p.lastAttempt<.095)return false;
      p.lastAttempt=this.clock;p.swing=1;
      if(this.canHit(id))return this.returnShot(p,power,aim);
      if(this.flight.reached?.has(id)||this.flight.t>.93 || this.ball.y<.20){this.emit("miss","挥晚了 · 球已过身",id);return false;}
      p.buffer={power,aim,until:this.clock+(this.cue(id) ? .46 : .29)};this.buffer=p.buffer;
      this.emit("buffer","已挥拍 · 等球入拍",id);return false;
    }
    returnShot(p,power,aim){
      const s=sign(p.side),accuracy=clamp(1-Math.abs(this.flight.t-.78)/.28,0,1);
      const smash=power>=.68&&this.ball.y>=1.72&&accuracy>.32,drop=power<.37;
      const width=this.doubles?2.94:2.51;
      const x=clamp(s*aim*width+(this.random()-.5)*(.50-.37*accuracy),-width,width);
      const depth=drop?1.32+2.50*power:4.05+2.15*power;
      const time=drop?1.21-.46*power:smash?1.02-.47*power:1.53-.54*power;
      this.hits++;this.launch(p.side,x,-s*depth,time+.1*(1-accuracy),drop?1.34:smash?.86:2.12,
        drop?"吊球":smash?"扣杀":power>=.68?"平抽":"高远球",p.id);
      return true;
    }
    aiReturn(p){
      const f=this.flight,r=this.rules,s=sign(p.side),opponent=this.players[f.hitter];
      const pressure=clamp((f.chase-1.3)/4,0,1)+(f.style==="扣杀"?.5:0);
      const error=f.errorRoll<r.error*(1+.7*pressure)+Math.min(.09,.004*Math.max(0,this.rally-7));
      const attack=this.random()<r.attack,drop=!attack&&Math.abs(opponent.z)>4.4&&this.random()<.39;
      const lane=Math.abs(opponent.x)>.30?-Math.sign(opponent.x):this.random()<.5?-1:1;
      const x=lane*(.8+this.random()*1.65);
      this.launch(p.side,x,-s*(drop?1.9:4.5+this.random()*1.6),
        r.pace*(attack?.77:drop?.96:1.05),attack?.86:drop?1.33:2.13,
        attack?"平抽":drop?"吊球":"高远球",p.id,error);
    }
    step(dt){
      if(!(dt>0)||!Number.isFinite(dt))return;
      this.clock+=dt;this.hit=Math.max(0,this.hit-dt*4);
      for(const p of this.players)p.swing=Math.max(0,p.swing-dt*2.75);
      if(this.phase==="over")return;
      if(this.phase==="point"){
        for(const p of this.players)move(p,p.x,p.z,3,dt);
        this.wait-=dt;
        if(this.wait<.57){
          const v=clamp(1-this.wait/.57,0,1),blend=v*v*(3-2*v),a=this.outcome.at,b=this.serviceBall();
          this.ball={x:a.x+(b.x-a.x)*blend,z:a.z+(b.z-a.z)*blend,y:a.y+(b.y-a.y)*blend+1.15*Math.sin(v*Math.PI)};
        }
        if(this.wait<=0){
          this.phase="serve";this.rally=0;this.wait=.95;this.ready=this.players[this.serverId].human;
          this.ball=this.serviceBall();this.emit("serve",this.server);
        }
        return;
      }
      if(this.phase==="serve"){
        const lane=this.score[this.server]%2?1:-1;
        for(const p of this.players){
          const s=sign(p.side),sameServiceColumn=p.side===this.server ? p.id===this.serverId : p.id%4<2;
          move(p,s*lane*(sameServiceColumn?-1.15:1.18),s*(sameServiceColumn?4.55:3.65),5,dt);
        }
        this.ball=this.serviceBall();
        if(!this.players[this.serverId].human&&(this.wait-=dt)<=0)this.serve();
        return;
      }
      const f=this.flight;
      if(this.phase==="net"){
        this.netDrop+=dt;const t=this.netDrop;
        this.ball={x:this.netImpact.x,y:Math.max(.07,this.netImpact.y-1.55*t-4.9*t*t),z:sign(f.side)*(.035+.32*t)};
        if(this.ball.y<=.07)this.point(1-f.side,this.receiverName(f.hitter)+"回球触网，落在本方");
        return;
      }
      const old=f.t;f.t=Math.min(1,f.t+dt/f.duration);this.ball=trajectory(f,f.t);
      if(old<f.netAt&&f.t>=f.netAt){
        const impact=trajectory(f,f.netAt),height=1.53+.023*Math.abs(impact.x)/3.05;
        if(impact.y<=height&&Math.abs(impact.x)<=3.05){
          this.netImpact=impact;this.ball={...impact};this.netDrop=0;this.phase="net";this.ready=false;
          this.emit("net",this.receiverName(f.hitter)+"回球触网");return;
        }
      }
      // The initial intercept stays stable. Late in flight, take the last half-step
      // with the live shuttle so a low pickup stays in the physical racket envelope.
      const target=trajectory(f,this.players[this.receiver].human?clamp(f.t+.07,.77,.95):.77);
      for(const p of this.players){
        const s=sign(p.side),receiver=p.id===this.receiver;
        if(receiver){
          if(f.t*f.duration>=(p.human?.045:this.rules.reaction))
            move(p,target.x-s*.20,target.z+s*.49,p.human?7.35:this.rules.speed,dt);
        }else if(this.doubles){
          const partner=this.players[this.receiver];
          const home=p.side===partner.side?(target.x>0?-1.55:1.55):p.id<2?-1.35:1.35;
          move(p,home,s*(p.side===partner.side?4.7:3.9),3.15,dt);
        }else move(p,p.x*.92,p.z,2.0,dt);
        if(p.buffer&&p.buffer.until<this.clock){p.buffer=null;this.emit("miss","挥早了 · 球还没到",p.id);}
      }
      this.buffer=this.players.find(p=>p.buffer)?.buffer||null;
      this.ready=this.players.some(p=>p.human&&this.canHit(p.id));
      for(const p of this.players){
        if(!this.canHit(p.id))continue;
        f.reached.add(p.id);
        if(p.buffer){const b=p.buffer;this.returnShot(p,b.power,b.aim);return;}
        if(!p.human&&p.id===this.receiver&&f.t>=.74&&f.t<.95){this.aiReturn(p);return;}
      }
      if(f.t>=1){
        const outside=Math.abs(this.ball.x)>(this.doubles?3.05:2.59)+.022||Math.abs(this.ball.z)>6.722;
        const region=Math.abs(this.ball.z)<3.25?"前场":"后场";
        this.point(outside?1-f.side:f.side,outside?this.receiverName(f.hitter)+"回球出界":
          this.receiverName(f.hitter)+"回球落在对方"+region+"界内");
      }
    }
  }
  root.TidelineMatch=Match;
  if(typeof module!=="undefined")module.exports=Match;
})(globalThis);
