/* Seat-local practice. BLE samples are in the calibrated wheel frame. */
(() => {
  'use strict';
  const STEPS=[
    {id:'grip',name:'握好手柄',lcd:'握好手柄',action:'屏幕朝自己',tip:'双手分握两端，屏幕朝自己。USB-C 在顶边，三键朝地面，竖直稳住。',key:'Enter',keyName:'回车',manual:'松开方向与油门，按住回车或下方按钮确认中位。'},
    {id:'left',name:'向左转',lcd:'向左转',action:'左手压低',tip:'像转方向盘一样，左手降低、右手抬高，保持片刻。',key:'ArrowLeft',keyName:'←',manual:'按住 ←、A 或下方左转按钮。'},
    {id:'right',name:'向右转',lcd:'向右转',action:'右手压低',tip:'右手降低、左手抬高，保持片刻。',key:'ArrowRight',keyName:'→',manual:'按住 →、D 或下方右转按钮。'},
    {id:'down',name:'回拉刹车',lcd:'回拉刹车',action:'上边回拉',tip:'两手同高。把顶部 USB-C 长边向胸前回拉，直到出现刹车输入。',key:'ArrowDown',keyName:'↓',manual:'按住 ↓、S 或下方刹车按钮。'},
    {id:'up',name:'前压加速',lcd:'前压加速',action:'上边前压',tip:'两手同高。把顶部 USB-C 长边向赛道前压，直到出现油门输入。',key:'ArrowUp',keyName:'↑',manual:'按住 ↑、W 或下方加速按钮。'},
    {id:'item',name:'扔出道具',lcd:'使用道具',action:'按最左键',tip:'按一下底边最左侧的实体键，再松开。',key:'Space',keyName:'空格',manual:'按一次空格或下方道具按钮。'}
  ];
  const oldTips={grip:'挂绳孔朝赛道，屏幕朝上，三键在右侧，稳住中位。',left:'保持原握向，把左侧压低。',right:'保持原握向，把右侧压低。',item:'按一下右侧最下方的确定键，再松开。'};
  const normalKey={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown'};
  const shortKey={grip:'HOLD ENTER',left:'HOLD LEFT',right:'HOLD RIGHT',down:'HOLD DOWN',up:'HOLD UP',item:'PRESS SPACE'};
  const make=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

  class SeatPractice {
    constructor(container,{dual=true,keyboard=false,onComplete,onChange,onGrip}={}){
      this.dual=dual;this.keyboard=keyboard;this.onComplete=onComplete;this.onGrip=onGrip;this.onChange=onChange;
      this.steps=dual||keyboard?STEPS:STEPS.filter(s=>s.id!=='up'&&s.id!=='down');
      this.index=0;this.progress=0;this.bucket=0;this.last=null;this.matched=false;this.itemArmed=false;
      this.keys=new Set();this.listeners=new AbortController();this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
      this.root=make('section','seat-practice');
      this.root.setAttribute('aria-label','本席操作练习');
      const top=make('header','sp-top');
      this.count=make('span','sp-count');this.heading=make('h3','sp-title');this.heading.setAttribute('aria-live','polite');
      top.append(this.count,this.heading);
      this.segments=make('div','sp-segments');this.segments.setAttribute('aria-hidden','true');
      this.steps.forEach(()=>this.segments.append(make('i','')));
      this.art=make('div','sp-art');this.hint=make('p','sp-hint');
      this.status=make('div','sp-status');
      this.meter=make('progress','sp-meter');this.meter.max=1;this.meter.value=0;
      this.meter.setAttribute('aria-label','当前动作进度');
      this.readout=make('span','sp-readout');
      this.status.append(this.readout,this.meter);
      this.root.append(top,this.segments,this.art,this.hint,this.status);
      if(!dual&&!keyboard)this.root.append(make('p','sp-legacy','单轴手柄自动巡航，练习握姿、转向和道具。'));
      container.append(this.root);
      if(keyboard)this.bindManual();
      else if(dual){
        this.size=new ResizeObserver(()=>this.fitArt());
        this.size.observe(this.art);
      }
      this.drawStep();
      this.frame=(globalThis.MotionRuntime || globalThis).requestAnimationFrame(t=>this.animate(t));
    }
    get step(){return this.steps[this.index];}
    drawStep(){
      const s=this.step;
      this.root.dataset.step=s.id;this.root.dataset.mode=this.keyboard?'keyboard':this.dual?'wheel':'legacy';
      this.heading.textContent=s.name;this.count.textContent=(this.index+1)+' / '+this.steps.length;
      for(const [i,el] of Array.from(this.segments.children).entries())el.dataset.state=i<this.index?'done':i===this.index?'active':'waiting';
      this.hint.textContent=this.keyboard?s.manual:this.dual?s.tip:oldTips[s.id];
      this.art.dataset.pose=s.id;
      this.meter.value=0;this.progress=0;this.bucket=0;this.matched=false;this.cycle=null;
      this.readout.textContent=this.keyboard?'等待操作':'等待本席手柄';
      if(this.keyboard){
        this.art.replaceChildren();
        const keys=make('div','sp-keyboard');
        for(const [id,label] of [['grip','↵'],['up','↑'],['left','←'],['down','↓'],['right','→'],['item','SPACE']]){
          const key=make('kbd','sp-key',label);key.dataset.key=id;
          if(id===s.id)key.classList.add('sp-key-active');
          keys.append(key);
        }
        this.art.append(keys);this.touch.textContent=s.id==='grip'?'确认中位':s.name;
      }else{
        this.paint=PoseGuide.illustration(this.art,s.id,this.dual);
        if(this.dual)this.fitArt();
        this.paint(this.reduced.matches?1:0);
      }
    }
    fitArt(){
      const svg=this.art.querySelector('svg'),side=svg?.querySelector('[data-side-view]');
      if(!side||!this.step)return;
      const narrow=this.art.clientWidth>0 && this.art.clientWidth<310;
      const detail=['down','up','item'].includes(this.step.id);
      const width=narrow?274:440,height=narrow&&detail?350:181;
      svg.setAttribute('viewBox','0 0 '+width+' '+height);
      svg.setAttribute('width',width);svg.setAttribute('height',height);
      svg.querySelector('[data-figure-caption]').style.display='none';
      side.style.display=narrow&&!detail?'none':'';
      if(narrow&&detail)side.setAttribute('transform','translate(-218 169)');
      else side.removeAttribute('transform');
    }
    animate(now){
      if(this.stopped||this.done)return;
      if(this.cycle===null)this.cycle=now;
      if(this.keyboard){
        if(this.keys.size||this.touchKey)this.manualSample(now);
      }else if(this.reduced.matches){
        this.paint(1);
      }else{
        const t=(now-this.cycle)%2600;
        const amount=t<200?0:t<950?smooth((t-200)/750):t<1720?1:1-smooth((t-1720)/700);
        this.paint(amount);
      }
      if(!this.done&&!this.stopped)this.frame=(globalThis.MotionRuntime || globalThis).requestAnimationFrame(t=>this.animate(t));
    }
    input({valid,steer=0,throttle=0,edge=0,held=0,now=performance.now(),roll,pitch}={}){
      if(this.stopped||this.done||!Number.isFinite(now)||this.last!==null&&now<this.last)return;
      const gap=this.last===null?0:now-this.last;this.last=now;
      const id=this.step.id;
      if(id==='item'){
        if(edge===4&&this.itemArmed)this.itemPressed=true;
        if(!held){
          this.itemArmed=true;
          if(this.itemPressed){this.advance();return;}
        }
        this.readout.textContent=this.itemPressed?'松开道具键':'等待道具键';
        return;
      }
      let matched=false;
      if(valid&&Number.isFinite(steer)&&Number.isFinite(throttle)&&!held){
        if(id==='grip'){
          const upright=!this.dual||this.keyboard||(
            Number.isFinite(roll)&&Number.isFinite(pitch)&&Math.abs(roll)<32&&Math.abs(pitch)<36);
          matched=upright && Math.abs(steer)<.24 && Math.abs(throttle)<.24 &&
            (!this.keyboard||this.keys.has('Enter')||this.touchKey==='Enter');
        }else if(id==='left'||id==='right'){
          matched=(id==='left'?-steer:steer)>=.32 && Math.abs(throttle)<.58;
        }else matched=(id==='down'?-throttle:throttle)>=.32 && Math.abs(steer)<.58;
      }
      // Only observed consecutive matching samples earn time. A BLE stall or
      // a wrong action pauses the current step without erasing earned progress.
      if(matched&&this.matched&&gap<=160)this.progress+=gap;
      this.matched=matched;
      const required=id==='grip'?520:330;
      this.meter.value=Math.min(1,this.progress/required);
      this.readout.textContent=!valid?'等待有效输入':matched?'已识别，稳住':this.progress?'调整姿势后继续':'等待动作';
      if(this.progress>=required){
        this.itemArmed=!held;this.advance();
      }else{
        const bucket=Math.floor(this.meter.value*4);
        if(bucket!==this.bucket){this.bucket=bucket;this.onChange?.();}
      }
    }
    advance(){
      if(!this.keyboard && this.step.id==='grip')this.onGrip?.();
      this.index++;
      if(this.index>=this.steps.length){
        this.done=true;this.meter.value=1;this.readout.textContent='本席练习完成';
        this.cleanup();
        this.onComplete?.();
      }else{this.drawStep();this.onChange?.();}
    }
    bindManual(){
      const signal=this.listeners.signal;
      this.touch=make('button','sp-touch');
      this.touch.type='button';this.root.append(this.touch);this.touchKey=null;
      const change=(event,pressed)=>{
        const code=normalKey[event.code]||event.code;
        if(!STEPS.some(s=>s.key===code)||event.metaKey||event.ctrlKey||event.altKey)return;
        if(event.target?.matches?.('input,textarea,select,[contenteditable="true"]'))return;
        if(!this.root.isConnected||this.root.closest('[hidden]'))return;
        event.preventDefault();event.stopPropagation();
        if(pressed&&event.repeat)return;
        const wasDown=this.keys.has(code);
        if(pressed)this.keys.add(code);else this.keys.delete(code);
        this.manualSample(performance.now(),code==='Space'&&pressed&&!wasDown?4:0);
      };
      window.addEventListener('keydown',e=>change(e,true),{capture:true,signal});
      window.addEventListener('keyup',e=>change(e,false),{capture:true,signal});
      this.touch.addEventListener('pointerdown',e=>{
        if(this.touchKey||!e.isPrimary||e.button!==0)return;
        this.touch.setPointerCapture(e.pointerId);this.touchKey=this.step.key;
        this.manualSample(performance.now(),this.touchKey==='Space'?4:0);
      },{signal});
      const release=()=>{this.touchKey=null;this.manualSample(performance.now());};
      this.touch.addEventListener('lostpointercapture',release,{signal});
      this.touch.addEventListener('pointerup',release,{signal});
      this.touch.addEventListener('pointercancel',release,{signal});
      this.touch.addEventListener('click',e=>{
        // Assistive technologies can activate the virtual control as a click.
        // Directional and neutral gestures still need a held input.
        if(e.detail!==0||this.step?.id!=='item')return;
        this.manualSample(performance.now(),4);this.manualSample(performance.now());
      },{signal});
      window.addEventListener('blur',()=>{this.keys.clear();this.touchKey=null;this.matched=false;},{signal});
    }
    manualSample(now,edge=0){
      const down=key=>this.keys.has(key)||this.touchKey===key;
      this.input({valid:true,steer:Number(down('ArrowRight'))-Number(down('ArrowLeft')),
        throttle:Number(down('ArrowUp'))-Number(down('ArrowDown')),edge,held:down('Space')?4:0,now});
    }
    lcd(){
      if(this.done)return ['练习完成','返回准备',''];
      const s=this.step;
      return ['练习 '+(this.index+1)+'/'+this.steps.length,s.lcd,
        this.keyboard?shortKey[s.id]:!this.dual&&s.id==='item'?'按下键用道具':!this.dual&&s.id==='grip'?'屏幕朝上':s.action];
    }
    cleanup(){(globalThis.MotionRuntime || globalThis).cancelAnimationFrame(this.frame);this.size?.disconnect();this.listeners.abort();}
    stop(){this.stopped=true;this.cleanup();this.root.remove();}
  }
  window.SeatPractice=SeatPractice;
})();
