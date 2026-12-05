/* Guided swing drill: forehand, backhand, a light drop and a fast swing.
   The pad reports only swing speed and a left/right aim, so the drill learns the
   player's forehand side from their own swings and asks for the other side on the
   backhand. No handedness or grip is assumed. Power bands match the match rules:
   below .37 a drop, from .68 a flat drive or smash, in between a clear. */
(function(root){
  "use strict";
  const DROP=.37, FAST=.68, SIDE=.15, NEED=2, LENIENT=4;
  const STEPS=[
    {id:"forehand",title:"正手挥拍",lcd:"FOREHAND",goal:"中等力度挥 2 次",
     how:"手心朝前，从持拍手这一侧向前上方挥出，像打高远球。"},
    {id:"backhand",title:"反手挥拍",lcd:"BACKHAND",goal:"朝正手的另一侧挥 2 次",
     how:"手背朝前，从身体另一侧向前挥出。球会飞向和正手相反的一路。"},
    {id:"drop",title:"轻挥吊球",lcd:"LIGHT DROP",goal:"轻挥 2 次",
     how:"放慢手腕，轻轻一送，球会落在网前。"},
    {id:"fast",title:"加速快挥",lcd:"FAST SWING",goal:"快挥 2 次",
     how:"小臂带动手腕快速甩出：挥得越快，球速越快、落点越深；高点迎球就是扣杀。"}
  ];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const kind=p=>p<DROP?"吊球":p>=FAST?"平抽 / 扣杀":"高远球";
  const kmh=p=>Math.round(40+280*Math.pow(clamp(p,0,1),1.3));
  /* Landing and flight time follow TidelineMatch.returnShot, so the drill court and
     the real court agree: depth in metres past the net, time in seconds. */
  const flight=(p,aim)=>{
    const drop=p<DROP,fast=p>=FAST;
    return {x:clamp(aim,-1,1),depth:drop?1.32+2.50*p:4.05+2.15*p,
            time:drop?1.21-.46*p:fast?1.02-.47*p:1.53-.54*p};
  };
  class SwingDrill{
    constructor(){this.reset();}
    reset(){Object.assign(this,{step:0,count:0,misses:0,side:0,aimSum:0,best:0,last:null,done:false});}
    get current(){return STEPS[this.step]||null;}
    advance(){
      this.step++;this.count=0;this.misses=0;
      if(this.step>=STEPS.length)this.done=true;
    }
    swing(power,aim,speed){
      power=clamp(+power||0,0,1);aim=clamp(+aim||0,-1,1);
      const shot={power,aim,speed:+speed||0,kind:kind(power),kmh:kmh(power),...flight(power,aim)};
      this.best=Math.max(this.best,shot.kmh);
      if(this.done)return this.last={...shot,ok:false,done:true,note:shot.kind+" · 约 "+shot.kmh+" km/h"};
      const step=this.current.id;let ok=false,note;
      if(step==="forehand"){
        ok=power>=DROP;if(ok)this.aimSum+=aim;
        note=ok?"正手 · "+shot.kind:"再用力一点";
      }else if(step==="backhand"){
        if(!this.side)this.side=Math.sign(this.aimSum);
        const side=Math.abs(aim)>=SIDE?Math.sign(aim):0;
        const other=this.side?side===-this.side:side!==0;
        if(power<DROP)note="再用力一点";
        else if(other||++this.misses>=LENIENT){ok=true;note="反手 · "+shot.kind;}
        else note="还是正手那一侧，换到身体另一侧挥";
      }else if(step==="drop"){
        ok=power<DROP;note=ok?"吊球 · 落在网前":"太快了，放轻一点";
      }else{
        ok=power>=FAST;note=ok?"快挥 · 球速约 "+shot.kmh+" km/h":"再快一点（这拍约 "+shot.kmh+" km/h）";
      }
      if(ok&&++this.count>=NEED)this.advance();
      return this.last={...shot,ok,note,step,done:this.done};
    }
    skip(){if(!this.done)this.advance();}
    /* One pad text line, at most 18 bytes. */
    lcd(){return this.done?"DRILL DONE":this.current.lcd+" "+this.count+"/"+NEED;}
  }
  Object.assign(SwingDrill,{STEPS,NEED,DROP,FAST,kind,kmh,flight});
  root.SwingDrill=SwingDrill;
  if(typeof module!=="undefined")module.exports=SwingDrill;
})(globalThis);
