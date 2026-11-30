/* The diagrams and calibration prompts use the same player-relative grip. */
const landscapePoses={
  center:['竖起手柄','两手分握左右短端，屏幕朝自己。USB-C 在上，三颗按键在底边朝地面，挂绳孔在右手。','KEYS DOWN'],
  left:['左手那侧压低','左手压低，右手稍抬。保持这个舒服的角度，就是你想要的左转幅度。','LEFT HAND DOWN'],
  right:['右手那侧压低','回到直立中位，再压低右手、稍抬左手。保持住，记录右转幅度。','RIGHT HAND DOWN'],
  up:['前压上边加速','两手保持同高，把 USB-C 上边往赛道推、向前压下，保持舒服的加速角度。','PUSH TO ACCEL'],
  down:['回拉上边刹车','先回到直立，再把 USB-C 上边往自己收。回到自然中位恢复巡航。','PULL TO BRAKE']
};
const portraitPoses={
  center:['竖握放平','1.4 单轴手柄请竖握，屏幕朝上，挂绳孔朝赛道，三键在右边。','HOLD CENTER'],
  left:['压低左侧','轻轻压低左侧长边，稳住，记录舒服的左转幅度。','LEFT EDGE DOWN'],
  right:['压低右侧','回到水平，再轻轻压低右侧的三键长边。','RIGHT EDGE DOWN']
};
const poseChoices=[['center','握法'],['left','左转'],['right','右转'],['up','加速'],['down','刹车']];
class PosePlayback{
  constructor(parent,pose,dual,sequence=false){
    this.poses=poseChoices.filter(([k])=>dual||k!=='up'&&k!=='down');
    this.dual=dual;this.labels=dual?landscapePoses:portraitPoses;
    this.sequence=sequence;this.paused=false;this.capture=!sequence;this.raf=0;this.tabs=new Map();
    this.media=matchMedia('(prefers-reduced-motion: reduce)');
    this.narrow=matchMedia('(max-width: 500px)');
    const panel=document.createElement('section');panel.className='pose-player';
    panel.setAttribute('aria-label','手柄动作示范');parent.append(panel);
    function node(tag,cls,parent,text){
      const el=document.createElement(tag);el.className=cls;
      if(text)el.textContent=text;
      parent.append(el);return el;
    }
    function button(parent,label,action){
      const b=node('button','',parent,label);b.type='button';b.onclick=action;return b;
    }
    const header=node('div','pose-player-head',panel);
    node('strong','',header,'动作示范');
    this.stage=node('span','pose-beat',header);
    this.art=node('div','pose-art',panel);
    if(sequence){
      const tabs=node('div','pose-preview-nav',panel);
      tabs.setAttribute('role','group');tabs.setAttribute('aria-label','选择动作');
      for(const [key,label] of this.poses){
        const b=button(tabs,label,()=>{this.sequence=false;this.paused=false;this.select(key);});this.tabs.set(key,b);
      }
      this.caption=node('p','pose-caption',panel);
    }
    const controls=node('div','pose-controls',panel);
    this.play=button(controls,'暂停',()=>{this.paused=!this.paused;this.last=null;this.paint();this.schedule();});
    this.replay=button(controls,'重播',()=>{
      if(this.media.matches){
        this.staticRest=!this.staticRest;this.paint();
      }else{
        this.paused=false;this.elapsed=0;this.last=null;this.paint();this.schedule();
      }
    });
    if(sequence){
      this.all=button(controls,'依次演示',()=>{
        this.sequence=true;this.paused=false;this.select('center');
      });
    }
    this.preference=()=>{this.staticRest=false;this.elapsed=0;this.last=null;this.paint();this.schedule();};
    this.media.addEventListener('change',this.preference);
    this.layout=()=>{
      if(!this.dual)return;
      const svg=this.art.querySelector('svg'),side=svg.querySelector('[data-side-view]');
      const compact=this.narrow.matches,pitch=this.pose==='up'||this.pose==='down';
      const width=compact?274:440,height=compact&&pitch?374:181;
      svg.setAttribute('viewBox','0 0 '+width+' '+height);
      svg.setAttribute('width',width);svg.setAttribute('height',height);
      svg.querySelector('[data-figure-caption]').style.display='none';
      side.style.display=compact&&!pitch?'none':'';
      if(compact&&pitch)side.setAttribute('transform','translate(-265 172) scale(1.13)');
      else side.removeAttribute('transform');
    };
    this.narrow.addEventListener('change',this.layout);
    this.select(pose);
  }
  select(pose){
    this.pose=pose;this.elapsed=0;this.last=null;this.staticRest=false;
    this.art.dataset.pose=pose;this.draw=PoseGuide.illustration(this.art,pose,this.dual);
    this.layout();
    for(const [key,tab] of this.tabs)tab.setAttribute('aria-pressed',String(key===pose));
    if(this.caption)this.caption.textContent=this.labels[pose][1];
    this.paint();this.schedule();
  }
  paint(){
    const t=this.elapsed,reduced=this.media.matches,center=this.pose==='center';
    const hold=this.capture?2450:1730, end=hold+650;
    let amount=0,stage='中位';
    if(reduced){amount=this.staticRest?0:1;stage=center||this.staticRest?'中位':'目标姿势';}
    else if(!center){
      if(t<220){stage='从中位开始';}
      else if(t<900){amount=(t-220)/680;stage='倾斜';}
      else if(t<hold){amount=1;stage='稳住';}
      else if(t<end){amount=1-(t-hold)/650;stage='回正';}
      else {stage='回到中位';}
      amount=amount*amount*(3-2*amount);
    }
    this.draw(amount);
    const frame=amount.toFixed(2);
    if(this.art.dataset.amount!==frame)this.art.dataset.amount=frame;
    const uiState=[this.pose,stage,this.paused,this.sequence,reduced].join('/');
    if(this.uiState===uiState)return;
    this.uiState=uiState;this.art.dataset.stage=stage;
    const name=this.poses.find(([key])=>key===this.pose)[1];
    this.stage.textContent=name+' · '+stage;
    this.play.hidden=reduced||center&&!this.sequence;this.play.textContent=this.paused?'继续播放':'暂停';
    this.replay.hidden=center&&(reduced||!this.sequence);
    this.replay.textContent=reduced?(this.staticRest?'看目标姿势':'看中位'):'重播';
    if(this.all){this.all.hidden=reduced;this.all.setAttribute('aria-pressed',String(this.sequence));}
  }
  schedule(){
    cancelAnimationFrame(this.raf);this.raf=0;
    if(this.media.matches||this.paused||this.pose==='center'&&!this.sequence)return;
    this.raf=requestAnimationFrame(now=>{
      if(this.last!==null)this.elapsed+=Math.min(now-this.last,100);
      this.last=now;
      const duration=this.pose==='center'?1600:this.capture?3440:2710;
      if(this.elapsed>=duration){
        if(this.sequence){
          const i=this.poses.findIndex(([key])=>key===this.pose);
          this.select(this.poses[(i+1)%this.poses.length][0]);return;
        }
        this.elapsed=0;
      }
      this.paint();this.schedule();
    });
  }
  stop(){
    cancelAnimationFrame(this.raf);
    this.media.removeEventListener('change',this.preference);this.narrow.removeEventListener('change',this.layout);
  }
}
window.DrivingSchool=class DrivingSchool{
  constructor(ui){this.ui=ui;this.mode='';this.session=null;this.timer=0;this.note='';this.demo=null;}
  stop(){
    clearInterval(this.timer);this.demo?.stop();this.demo=null;
    this.mode='';this.timer=0;this.session=null;this.autoAt=null;
  }
  showArt(parent,pose,dual,sequence=false){
    this.demo?.stop();this.demo=new PosePlayback(parent,pose,dual,sequence);
  }
  gripPreview(dual){this.showArt(this.ui.body,'center',dual,true);}
  intro(first=false){
    this.stop();this.mode='intro';this.first=first;
    const {pad,title,text,buttons,btn,body}=this.ui;
    title('school',first?'第一次发车':'驾驶练习与调校');this.ui.sync();
    const dual=!pad.ready||pad.dual;
    this.gripPreview(dual);
    const dl=document.createElement('dl');dl.className='drive-gestures';
    for(const [action,gesture] of [
      ['转向',dual?'左手那端低就左转，右手那端低就右转。':'竖握时左侧压低向左，右侧压低向右。'],
      ['控速',dual?'USB-C 上边向前压加速，向自己回拉刹车，回到直立中位自动巡航。':'1.4 自动巡航。升级到 1.5 可用方向盘握姿转向和控速。'],
      ['按键',dual?'车库用底边左右键选择、中键确认。比赛时底边从左到右是道具、右转、左转。':'上键左转，中键右转，下键使用道具。']]){
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=action;dd.textContent=gesture;dl.append(dt,dd);
    }
    body.append(dl);
    if(!pad.ready)text(pad.phase==='idle'?'键盘用 ← → 转向、↑ ↓ 控速，或用 A / D、W / S。':pad.message);
    const bar=buttons();
    if(pad.ready){
      if(first)btn(bar,'跳过引导，直接比赛',()=>this.ui.start(),true,'START RACE');
      if(pad.flags&1)btn(bar,'开始姿势校准',()=>this.calibrate(),!first,'CALIBRATE');
      btn(bar,'单车练习',()=>this.ui.practice(),!first&&!(pad.flags&1),'PRACTICE');
      btn(bar,'新手教学',()=>this.ui.tutorial(),false,'TUTORIAL');
    }else{
      if(pad.phase==='connecting')btn(bar,'取消连接',()=>pad.close('已取消连接'));
      else{
        // No pad yet: the guided drive teaches keyboard / touch controls first.
        btn(bar,'新手教学（约 1 分钟）',()=>this.ui.tutorial(),true,'TUTORIAL');
        btn(bar,'连接手柄并校准',()=>{this.pairing=true;this.ui.pair();});
      }
      btn(bar,'键盘 / 触屏单车练习',()=>this.ui.practice());
    }
    btn(bar,'调整灵敏度',()=>this.tune(),false,'TUNING');
    if(first&&!pad.ready)btn(bar,'跳过引导，直接比赛',()=>this.ui.start());
    this.lastReport();
  }
  connectionChanged(){
    if(this.mode==='intro'){
      if(this.pairing&&this.ui.pad.ready&&(this.ui.pad.flags&1)){this.pairing=false;this.calibrate();}
      else this.intro(this.first);
    }else if(this.mode==='capture'&&!this.ui.pad.ready){
      this.intro(this.first);
    }else if(this.mode==='tune')this.tune();
  }
  captureFrame(sample,pressed){
    if(this.mode!=='capture')return;
    this.session.add(sample);
    if(pressed)this.capture();
  }
  calibrate(){
    const {pad}=this.ui;
    if(!pad.ready||!(pad.flags&1)){this.intro(this.first);return;}
    this.stop();this.mode='capture';this.session=DriveTuning.begin(pad.dual);
    this.phaseUI();
    this.timer=setInterval(()=>this.updatePose(),70);
  }
  phaseUI(){
    const {title,text,body,buttons,btn}=this.ui;
    const st=this.session.status(performance.now());
    const dual=this.ui.pad.dual,labels=dual?landscapePoses:portraitPoses;
    const [name,instruction,lcd]=labels[st.pose];this.lcd=lcd;
    title('school',name);
    const meta=text('手柄校准　'+(st.index+1)+' / '+st.total);meta.className='school-step';
    this.showArt(body,st.pose,dual);
    text(instruction).className='school-lead';
    const live=document.createElement('div');live.className='pose-input';body.append(live);
    const source=document.createElement('strong');source.textContent='手柄实测';
    this.reading=document.createElement('span');this.reading.textContent='等待手柄数据';
    live.append(source,this.reading);
    this.status=text('正在接收手柄的姿势…');this.status.className='school-status';this.status.setAttribute('role','status');
    const bar=buttons();this.takeButton=btn(bar,'记录当前姿势',()=>this.capture(),true);this.takeButton.disabled=true;
    btn(bar,'重新开始',()=>this.calibrate());
    btn(bar,'返回引导',()=>this.intro(this.first));
    this.autoAt=null;this.lastError='';this.ui.sync();
  }
  updatePose(){
    if(this.mode!=='capture')return;
    const now=performance.now(),st=this.session.status(now);
    this.takeButton.disabled=!st.ready;
    if(!st.ready){this.autoAt=null;this.lastError='';}
    else if(this.autoAt===null)this.autoAt=now;
    const sample=this.ui.pad.sample;
    let reading='等待有效手柄数据';
    if(sample?.valid&&Number.isFinite(sample.at)&&now-sample.at<=250){
      const angle=n=>(n>0?'+':'')+Math.round(n)+'°';
      reading='左右 '+angle(sample.roll)+(this.ui.pad.dual?'　前后 '+angle(sample.pitch):'');
    }
    if(this.reading.textContent!==reading)this.reading.textContent=reading;
    const message=this.lastError||(!st.ready?st.message:'姿势稳定，即将自动记录…');
    if(this.status.textContent!==message)this.status.textContent=message;
    if(st.ready&&now-this.autoAt>=420)this.capture();
  }
  capture(){
    if(this.mode!=='capture')return;
    const result=this.session.capture(performance.now());
    if(!result.ok){this.lastError=result.message;this.autoAt=performance.now();return;}
    if(!result.done){this.phaseUI();return;}
    this.ui.setProfile(result.profile);
    this.tune(true);
  }
  tune(after=false){
    this.stop();this.mode='tune';
    const {pad,title,text,body,buttons,btn}=this.ui,driver=BayDrivers.current();
    title('school',after?'校准完成':'驾驶调校');this.ui.sync();
    text(after?(pad.dual?'先竖起回正，确认「直行 · 自动巡航」。试左右转向，再把 USB-C 上边前压、回拉，核对加速和刹车。':'先放平，再分别压低左右两边，核对下方转向。'):'轻轻一动就打满时调低灵敏度，需要倾得太多时调高。');
    const live=document.createElement('div');live.className='drive-live';body.append(live);
    const update=()=>{
      const sig=pad.signals(),fresh=sig.valid;
      live.textContent=!pad.ready?'键盘 / 触屏模式':!fresh?'等待有效体感数据':this.ui.describe(sig.steer,sig.throttle,pad.dual);
    };
    update();this.timer=setInterval(update,100);
    const wrap=document.createElement('div');wrap.className='drive-settings';body.append(wrap);
    for(const [id,label,min,max,step] of [['steer','转向灵敏度',.6,1.6,.05],['throttle','控速灵敏度',.6,1.6,.05],['deadzone','回正容差',2,8,.5]]){
      if(id==='throttle'&&pad.ready&&!pad.dual)continue;
      const row=document.createElement('label'),caption=document.createElement('span'),name=document.createElement('b'),val=document.createElement('output'),slider=document.createElement('input');
      name.textContent=label;caption.append(name,val);slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.value=driver.settings[id];slider.setAttribute('aria-label',label);
      const show=()=>{val.textContent=id==='deadzone'?Number(slider.value)+'°':Number(slider.value).toFixed(2)+'×';};
      slider.oninput=()=>{driver.settings[id]=Number(slider.value);show();BayDrivers.save();update();};show();row.append(caption,slider);wrap.append(row);
    }
    const assist=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=driver.assist;
    check.onchange=()=>{driver.assist=check.checked;BayDrivers.save();this.ui.onAssist?.();};assist.className='drive-assist';assist.append(check,'新手驾驶辅助 · 更早提速，过弯更稳');body.append(assist);
    const bar=buttons();
    if(!this.ui.isPaused())btn(bar,'开始正式比赛',()=>this.ui.start(),true,'START RACE');
    btn(bar,'单车练习 20 秒',()=>this.ui.practice(),false,'PRACTICE');
    if(!this.ui.isPaused())btn(bar,'新手教学',()=>this.ui.tutorial(),false,'TUTORIAL');
    if(pad.ready&&(pad.flags&1))btn(bar,'重新校准姿势',()=>this.calibrate(),false,'CALIBRATE');
    if(this.ui.isPaused())btn(bar,'返回',()=>this.ui.back(),true,'BACK');
    this.lastReport();
  }
  lastReport(){
    const driver=BayDrivers.current(),previous=driver.report;
    if(driver.results.length>1){
      const row=this.ui.buttons();
      this.ui.btn(row,'最近三场比赛',()=>this.report(driver.results.slice().reverse().join('\n\n────────\n\n')));
    }
    if(previous){const row=this.ui.buttons();this.ui.btn(row,'查看上次调试摘要',()=>this.report(previous));}
  }
  report(value){
    this.stop();this.mode='report';const {title,text,body,buttons,btn}=this.ui;
    title('school','调试摘要');text('把这段摘要和你的手感一起发给我，例如「直道会漂」或「前压要太用力」。');
    const field=document.createElement('textarea');field.className='debug-report';field.readOnly=true;field.value=value;field.setAttribute('aria-label','调试摘要');body.append(field);
    const row=buttons();const copy=btn(row,'复制调试摘要',async()=>{
      try{await navigator.clipboard.writeText(value);copy.textContent='已复制';}catch{field.focus();field.select();copy.textContent='已选中，可直接复制';}
    },true);
    btn(row,'调整灵敏度',()=>this.tune());btn(row,'返回',()=>this.ui.back());
  }
};
