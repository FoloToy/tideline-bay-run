/* Diagnostic input is intentionally isolated from the race. All readings are
 * driven by the live BLE packets, including key-down edges and stalls. */
window.PadCheck=class PadCheck {
  constructor(){this.reset();}
  stop(){clearInterval(this.timer);this.timer=null;this.root=null;this.code='';}
  reset(){this.stop();this.count=[0,0,0];this.left=false;this.right=false;}
  sample(pad,previous){
    const rising=pad.held & ~previous;
    this.count.forEach((_,i)=>{if(rising&(1<<i))this.count[i]++;});
    if(pad.valid&&pad.center!==null){
      const deg=pad.signals().steerDegrees;
      this.left ||= deg< -8;
      this.right ||= deg>8;
    }
  }
  mount(parent,pad,config,ping){
    clearInterval(this.timer);this.config=config;
    const el=document.createElement('div');el.className='check-panel';
    el.innerHTML=`
      <div class="check-id"><b data-device></b><span data-feed></span></div>
      <div class="check-head"><strong>左右倾斜</strong><output data-angle>等待数据</output></div>
      <div class="angle-rail"><i></i></div>
      <div class="check-ends"><span data-left>左倾待测</span><button type="button" data-zero>方向回正</button><span data-right>右倾待测</span></div>
      <div class="check-head"><strong>上边前压 / 回拉</strong><output data-pitch></output></div>
      <div class="check-head"><strong>实体按键</strong><span>逐个按下再松开</span></div>
      <div class="check-keys">${(pad.dual?[[2,'左键 · 道具'],[1,'中键 · 右转'],[0,'右键 · 左转']]:[[0,'上键 · 左转'],[1,'中键 · 右转'],[2,'下键 · 道具']]).map(([bit,label])=>'<div data-bit="'+bit+'"><b>'+label+'</b><span></span></div>').join('')}</div>
      <div class="check-head"><strong>手柄小屏</strong><button type="button" data-lcd>发送测试码</button></div>
      <p data-code>点击发送，在手柄小屏核对四位数字。</p>`;
    parent.append(el);this.root=el;
    const q=selector=>el.querySelector(selector), keys=[...el.querySelectorAll('.check-keys>div')];
    q('[data-device]').textContent=pad.name;
    q('[data-zero]').onclick=()=>{if(pad.valid&&performance.now()-pad.sampleAt<400){pad.recenter();this.left=this.right=false;update();}};
    q('[data-lcd]').onclick=()=>{ping();q('[data-code]').textContent='请核对小屏是否显示 '+this.code;};
    const update=()=>{
      const fresh=pad.ready&&performance.now()-pad.sampleAt<400,valid=fresh&&pad.valid&&pad.center!==null;
      const signals=pad.signals(),deg=valid?Math.round(signals.steerDegrees):0;
      q('[data-pitch]').textContent=!pad.dual?'单轴手柄 · 自动巡航':!valid?'等待数据':Math.abs(signals.throttle)<.02?'回正 · 巡航':(signals.throttle>0?'前压 · 加速 ':'回拉 · 刹车 ')+Math.abs(Math.round(signals.throttleDegrees))+'°';
      q('[data-feed]').textContent=fresh?'正在接收':'等待输入帧';
      q('[data-angle]').textContent=valid?(deg>0?'+':'')+deg+'°':pad.inverted?'翻转手柄，三键朝下':fresh?'体感未就绪':'—';
      q('.angle-rail i').style.left=(50+Math.max(-1,Math.min(1,deg/40))*48)+'%';
      q('[data-zero]').disabled=!valid;
      q('[data-left]').textContent=this.left?'✓ 已左倾':'左倾待测';
      q('[data-right]').textContent=this.right?'✓ 已右倾':'右倾待测';
      keys.forEach(key=>{
        const i=Number(key.dataset.bit);
        const held=fresh&&Boolean(pad.held&(1<<i));key.classList.toggle('held',held);
        key.lastElementChild.textContent=held?'按住':this.count[i]?'已松开 · '+this.count[i]+' 次':'待按';
      });
    };
    update();this.timer=setInterval(update,90);
  }
};
