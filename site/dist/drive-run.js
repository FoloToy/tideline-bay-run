window.DriveRun=class DriveRun{
  constructor(){this.seconds=0;this.gasTotal=0;this.maxGas=0;this.highThrottleTime=0;this.roadDragTime=0;this.edge=0;this.peak=0;this.speedSum=0;this.saturated=0;this.withPad=0;this.valid=0;this.left=0;this.right=0;this.up=0;this.down=0;this.tried={left:false,right:false,up:false,down:false,item:false};}
  sample(dt,race,input,gas,motion,padReady){
    this.seconds+=dt;const p=race.player,v=p.speed*3.6;
    this.maxGas=Math.max(this.maxGas,p.throttle);
    this.gasTotal+=Math.max(0,p.throttle)*dt;
    if(p.throttle>=.80)this.highThrottleTime+=dt;
    if(p.edgeLoad>.2)this.roadDragTime+=dt;
    this.speedSum+=v*dt;this.peak=Math.max(this.peak,v);
    if(Math.abs(p.lane)>race.track.halfWidth-1)this.edge+=dt;
    if(Math.abs(input)>.95)this.saturated+=dt;
    if(padReady)this.withPad+=dt;
    if(motion.valid&&padReady){
      this.valid+=dt;
      this.left=Math.max(this.left,-motion.steerDegrees);this.right=Math.max(this.right,motion.steerDegrees);
      this.up=Math.max(this.up,motion.throttleDegrees||0);this.down=Math.max(this.down,-motion.throttleDegrees||0);
    }
    if(input<-.32)this.tried.left=true;if(input>.32)this.tried.right=true;
    if(gas>.30)this.tried.up=true;if(gas<-.30)this.tried.down=true;
  }
  pedalSummary(){
    const average=Math.round(100*this.gasTotal/Math.max(.001,this.seconds));
    return '全程平均油门 '+average+'%　峰值油门 '+Math.round(this.maxGas*100)+'%　油门 ≥80% '+this.highThrottleTime.toFixed(1)+' 秒　路肩减速 '+this.roadDragTime.toFixed(1)+' 秒';
  }
  finishGap(race){
    const times=race.cars.map(c=>c.finishTime).filter(Number.isFinite);
    return Math.max(0,race.player.finishTime-Math.min(...times));
  }
  summary(kind,driver,pad,race){
    const percent=n=>Math.round(100*n/Math.max(.001,this.seconds))+'%';
    const tuning=driver.settings,source=pad.ready?(pad.dual?'1.5 双轴手柄':'1.4 单轴手柄'):'键盘 / 触屏';
    const lines=['海湾竞速 · '+kind+'调试摘要',source+'　'+(race.pace==='pack'?'贴身竞速':race.pace==='sport'?'标准赛':'休闲赛')+'　'+Math.round(this.seconds)+' 秒　弯道辅助'+(driver.assist?'开':'关'),
      '转向 '+tuning.steer.toFixed(2)+'×　控速 '+tuning.throttle.toFixed(2)+'×　回正容差 '+tuning.deadzone+'°',
      '路肩 '+percent(this.edge)+'　转向打满 '+percent(this.saturated)+'　均速 '+Math.round(this.speedSum/Math.max(this.seconds,.001))+' km/h　峰值 '+Math.round(this.peak)+' km/h'];
    lines.push(this.pedalSummary());
    if(this.withPad>0){
      lines.push('有效体感 '+Math.round(100*this.valid/this.withPad)+'%　实测左 / 右 '+Math.round(this.left)+'° / '+Math.round(this.right)+'°');
      if(pad.dual)lines.push('实测前压 / 回拉 '+Math.round(this.up)+'° / '+Math.round(this.down)+'°');
      const prof=pad.savedProfile;
      if(prof){
        const c=DriveTuning.summary(prof),r=c.range;
        lines.push('校准舒适幅度　左 '+Math.round(r.left)+'°　右 '+Math.round(r.right)+'°'+(c.dual?'　前压 '+Math.round(r.up)+'°　回拉 '+Math.round(r.down)+'°':''));
      }
    }
    if(kind==='比赛')lines.push('名次 '+race.rank+' / '+race.cars.length+'　与冠军相差 '+this.finishGap(race).toFixed(2)+' 秒');
    return lines.join('\n');
  }
};
