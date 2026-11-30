/* Guided first drive: one task at a time, checked against the real race state,
   worded for whatever the player is actually holding (keyboard, touch or pad). */
window.BayTutorial = (() => {
  'use strict';
  // source: keyboard | touch | dual (1.5 pad) | single (1.4 pad, no throttle axis)
  const say = {
    left:  {keyboard:['按住 <kbd>←</kbd> 或 <kbd>A</kbd>','向左打方向'],touch:['按住左下角 <kbd>◀</kbd>','向左打方向'],
            dual:['左手那端往下压','像方向盘一样向左转'],single:['把左侧往下压','向左转']},
    right: {keyboard:['按住 <kbd>→</kbd> 或 <kbd>D</kbd>','向右打方向'],touch:['按住 <kbd>▶</kbd>','向右打方向'],
            dual:['右手那端往下压','像方向盘一样向右转'],single:['把右侧往下压','向右转']},
    gas:   {keyboard:['按住 <kbd>↑</kbd> 或 <kbd>W</kbd>','松开就自动巡航，不用一直按'],touch:['按住「加速」','松开就自动巡航，不用一直按'],
            dual:['USB-C 那条上边往前压','回到直立就自动巡航，不用一直压']},
    brake: {keyboard:['按 <kbd>↓</kbd> 或 <kbd>S</kbd>','入弯前点一下，出弯再加速'],touch:['按住「减速」','入弯前点一下，出弯再加速'],
            dual:['USB-C 上边往自己回拉','入弯前拉一下，出弯再前压加速']},
    item:  {keyboard:['按 <kbd>空格</kbd>','你拿到了「涡轮加速」，用掉它冲一段'],touch:['点右下角黄色道具按钮','你拿到了「涡轮加速」，用掉它冲一段'],
            dual:['按底边最左边的键','你拿到了「涡轮加速」，用掉它冲一段'],single:['按下键','你拿到了「涡轮加速」，用掉它冲一段']}
  };
  const lcd = {
    left:  {dual:'LEFT HAND DOWN',single:'LEFT EDGE DOWN',other:'STEER LEFT'},
    right: {dual:'RIGHT HAND DOWN',single:'RIGHT EDGE DOWN',other:'STEER RIGHT'},
    gas:   {dual:'PUSH TOP FORWARD',other:'ACCELERATE'},
    brake: {dual:'PULL TOP BACK',other:'BRAKE'},
    item:  {dual:'LEFT KEY = ITEM',single:'LOWER KEY = ITEM',other:'USE ITEM'},
    box:   {other:'DRIVE THRU ? BOX'},
    win:   {other:'3 LAPS, BE FIRST'}
  };
  const STEPS = [
    {id:'left',  title:'转向 · 左', hold:.7, ok:s=>s.steer<-.45},
    {id:'right', title:'转向 · 右', hold:.7, ok:s=>s.steer>.45},
    {id:'gas',   title:'加速', hold:1, axis:true, ok:s=>s.gas>.45},
    {id:'brake', title:'刹车', hold:.5, axis:true, ok:s=>s.gas<-.45},
    {id:'item',  title:'使用道具', enter:r=>{r.item='boost';}, ok:(s,r)=>r.item===null},
    {id:'box',   title:'补给箱', ok:(s,r)=>!!r.item},
    {id:'win',   title:'怎么赢', hold:5, ok:()=>true}
  ];
  class Tutorial {
    constructor(root){
      this.root=root;
      root.innerHTML='<div class="coach-head"><span class="coach-step"></span><button type="button" class="coach-skip">跳过教学</button></div>'+
        '<b class="coach-title"></b><p class="coach-do"></p><small class="coach-note"></small><i class="coach-bar"><i></i></i>';
      this.$=sel=>root.querySelector(sel);
      this.onSkip=null;this.onStep=null;
      this.$('.coach-skip').onclick=()=>this.onSkip?.();
    }
    begin(race,source){
      this.source=source;
      // A 1.4 pad cruises automatically; skip the throttle lessons rather than ask for the impossible.
      this.steps=STEPS.filter(s=>!(s.axis&&source==='single'));
      this.race=race;this.index=-1;this.doneAt=0;this.finished=false;
      this.next();
    }
    next(){
      this.index++;this.progress=0;this.doneAt=0;
      const step=this.steps[this.index];
      if(!step){this.finished=true;return;}
      step.enter?.(this.race);
      this.root.classList.remove('done');
      this.render();
    }
    words(id){const t=say[id];if(!t)return null;return t[this.source]||t.keyboard;}
    render(){
      const step=this.steps[this.index];if(!step)return;
      this.$('.coach-step').textContent='新手教学 '+(this.index+1)+' / '+this.steps.length;
      this.$('.coach-title').textContent=step.title;
      const w=this.words(step.id);
      if(step.id==='box'){
        this.$('.coach-do').textContent='开过前方金色「?」补给箱';
        this.$('.coach-note').textContent=this.boxNote();
      }else if(step.id==='win'){
        this.$('.coach-do').textContent='跑完 3 圈，第一个冲线就赢';
        this.$('.coach-note').textContent='贴着路中开，别压红白路肩（会减速）；出弯加速，拿到道具就用。飞盘追前车，浮标挡后车。';
      }else{
        this.$('.coach-do').innerHTML=w[0];
        this.$('.coach-note').textContent=w[1];
      }
      this.bar();
    }
    boxNote(){
      const r=this.race,p=r.player,L=r.track.length;
      let gap=Infinity;
      for(const b of r.boxes){const d=((b.d-p.d)%L+L)%L;if(d>1&&d<gap)gap=d;}
      return '道具槽空了才能拿新道具。最近一组还有 '+Math.max(0,Math.round(gap))+' 米，从任意一个箱子中间穿过';
    }
    bar(){
      const step=this.steps[this.index];
      const f=step?.hold?Math.min(1,this.progress/step.hold):this.doneAt?1:0;
      this.$('.coach-bar>i').style.width=(f*100).toFixed(1)+'%';
    }
    // dt: simulated seconds since last call. s: {steer,gas,source}.
    update(dt,race,s){
      if(this.finished)return 'finished';
      const step=this.steps[this.index];
      if(s.source!==this.source&&!this.doneAt){this.source=s.source;this.render();}
      if(this.doneAt){
        // Leave the tick on screen briefly so the player registers the success.
        this.doneAt-=dt;
        if(this.doneAt<=0){this.next();if(this.finished)return 'finished';}
        return '';
      }
      if(step.ok(s,race)){
        this.progress+=dt;
        if(!step.hold||this.progress>=step.hold){
          this.doneAt=step.id==='win'?.01:.85;this.root.classList.add('done');
          this.$('.coach-do').textContent=step.id==='win'?'':'✓ 做得好';
          this.onStep?.(step.id);
        }
      }
      if(step.id==='box'&&!this.doneAt)this.$('.coach-note').textContent=this.boxNote();
      this.bar();
      return '';
    }
    lcd(){
      const step=this.steps?.[this.index];if(!step)return ['TUTORIAL','DONE','CHECK ON WEB'];
      const t=lcd[step.id];
      return ['TUTORIAL '+(this.index+1)+'/'+this.steps.length,this.doneAt?'NICE!':(t[this.source]||t.other),'KEYS DOWN USB-C UP'];
    }
  }
  return Tutorial;
})();
