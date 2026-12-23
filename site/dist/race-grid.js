/* Each pad owns one stable seat and its own cursor, car and practice instance.
   The browser's Bluetooth chooser is the only control shared by the seats. */
window.BayStartingGrid=class BayStartingGrid {
  constructor({pads,lists,pair,thumbnail,launch,sync,voiceOn,forge,track}) {
    Object.assign(this,{pads,lists,pair,thumbnail,launch,sync,voiceOn,forge,track});
    this.seats=pads.map((pad,index)=>({pad,index,cursor:'model',edit:null,ready:false,
      keyboard:false,deviceId:null,practice:null,pendingPractice:false,awaitClick:false,picker:null,trained:false}));
    this.fields=['model','paint','kit'];
    this.quick=true;this.calm=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.names={model:'车型',paint:'车漆',kit:'配件',practice:'练习模式',ready:'准备',undo:'取消准备',launch:'开始比赛'};
  }
  open(root,practice=false) {
    this.root=root;this.active=true;
    const intro=document.createElement('div');
    intro.className='grid-intro';
    intro.innerHTML='<p>按准备前，把手柄横握拿稳半秒，三键朝下，每席单独回正。</p>';
    root.append(intro);
    this.cards=document.createElement('div');this.cards.className='grid-seats';root.append(this.cards);
    this.footer=document.createElement('div');this.footer.className='grid-footer';
    this.footer.innerHTML='<output aria-live="polite"></output><p class="grid-keys"></p><button type="button" class="grid-launch" data-action="launch"><i class="flag" aria-hidden="true"></i><span>开始比赛</span></button>';
    this.footer.querySelector('button').onclick=()=>this.finish();
    root.append(this.footer);
    for(const s of this.seats){
      s.ready=false;s.cursor='model';s.edit=null;s.awaitClick=false;s.picker=null;s.pendingPractice=practice;
      if(s.pad.ready){s.deviceId=s.pad.device?.id;s.keyboard=false;s.edit='model';}
      const card=document.createElement('article');card.className='grid-seat';
      card.dataset.slot=String(s.index+1);card.style.setProperty('--seat',BayView.playerColors[s.index]);
      card.setAttribute('aria-label',(s.index+1)+'P 车手席');
      card.innerHTML='<header class="grid-seat-head"><b class="grid-number"></b><span class="grid-status"></span></header>'+
        '<div class="grid-car"><img alt=""><div class="grid-title"><b></b><span></span></div><div class="grid-drill" hidden></div></div>'+
        '<div class="grid-fields"></div><div class="grid-seat-actions"></div><small class="grid-seat-note" aria-live="polite"></small>';
      this.cards.append(card);s.card=card;s.previewKey=null;s.drawKey=null;
      card.querySelector('.grid-number').textContent=(s.index+1)+'P';
      card.onclick=e=>this.click(s,e);
      if(this.occupied(s))s.edit='model';
    }
    if(this.track)this.cards.append(this.brief());
    for(const s of this.seats)if(practice&&this.occupied(s))this.train(s);
    this.typed=e=>this.type(e);document.addEventListener('keydown',this.typed);
    this.refresh();this.warm();
    // Opening the sheet put the focus on its close button; one Enter must not throw the driver out again.
    if(!practice){const join=this.cards.querySelector('[data-action="keyboard"]');if(join)join.focus({preventScroll:true});else document.activeElement?.blur?.();}
  }
  // The race ahead, on the wall beside a driver who is here alone. It makes way as soon as somebody joins.
  brief(){
    const box=document.createElement('aside'),points=this.track.mapPoints,xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,h=Math.max(...zs)-z0,pad=16;
    const at=p=>(p.x-x0).toFixed(1)+' '+(p.z-z0).toFixed(1),path='M'+points.map(at).join('L')+'Z',a=this.track.sample(0,-13),b=this.track.sample(0,13);
    const pace=BayDrivers.current().pace;
    box.className='grid-brief';
    box.innerHTML='<header><small>本场赛道</small><b lang="en">LIGHTHOUSE COAST</b><span>灯塔海岸</span></header>'+
      '<svg viewBox="'+[-pad,-pad,w+pad*2,h+pad*2].map(v=>v.toFixed(1)).join(' ')+'" aria-hidden="true"><path class="edge" d="'+path+'"/><path class="lane" d="'+path+'"/><path class="lap" pathLength="100" d="'+path+'"/><path class="line" d="M'+at(a)+'L'+at(b)+'"/></svg>'+
      '<dl></dl>';
    const facts=box.querySelector('dl');
    for(const [name,value] of [['总圈数','3 圈'],['单圈长度',Math.round(this.track.length)+' 米'],['天气','雨夜'],['电脑对手','5 台'],['对手节奏',pace==='pack'?'贴身竞速':pace==='sport'?'标准赛':'休闲赛']]){
      const row=document.createElement('div'),term=document.createElement('dt'),text=document.createElement('dd');term.textContent=name;text.textContent=value;row.append(term,text);facts.append(row);
    }
    return box;
  }
  close(){
    document.removeEventListener('keydown',this.typed);
    if (this.active) window.CalibrationVoice?.stop();
    this.active=false;
    for(const s of this.seats){
      s.practice?.stop();s.practice=null;s.card=null;s.awaitClick=false;s.picker=null;s.pendingPractice=false;s.ready=false;
    }
  }
  occupied(s){return s.pad.ready||s.keyboard;}
  state(s){
    if(s.practice)return 'training';
    if(this.occupied(s))return s.ready?'ready':'editing';
    if(s.pad.phase==='reconnecting'||s.deviceId)return 'offline';
    if(s.pad.phase==='connecting'||s.pad.phase==='paired')return 'joining';
    return 'empty';
  }
  canLaunch(){
    return this.seats.some(s=>this.occupied(s))&&this.seats.every(s=>this.occupied(s)?s.ready:
      this.state(s)==='empty'&&!s.awaitClick);
  }
  finish(){
    if(this.active&&this.canLaunch())this.launch(this.seats.filter(s=>this.occupied(s)).map(s=>s.pad));
  }
  changed(link){
    const s=this.seats[link.slot];
    if(link.ready){
      const id=link.device?.id;
      if(id!==s.deviceId||!s.online){
        if(id!==s.deviceId)s.trained=false;
        s.deviceId=id;s.ready=false;s.cursor='model';s.edit='model';s.awaitClick=false;s.picker=null;s.keyboard=false;
      }
      s.online=true;
      if(this.active&&s.pendingPractice&&!s.practice)this.train(s);
    }else{
      if(s.online)for(const t of this.seats)if(t.picker?.owner===s){t.picker=null;t.awaitClick=false;}
      if(s.online){if(s.ready && !s.centered)window.CalibrationVoice?.stop();s.ready=false;s.edit=null;s.practice?.stop();s.practice=null;}
      s.online=false;
      if(link.phase==='idle'&&!link.retryDevice){
        s.awaitClick=false;
        if(!this.active){s.deviceId=null;s.trained=false;}
      }
    }
    if(this.active)this.refresh();
  }
  options(s){
    const choices=s.ready?['undo']:['model','paint','kit','practice','ready'];
    for(const target of this.seats)if(this.state(target)==='empty')choices.push('add'+target.index);
    if(this.canLaunch())choices.push('launch');
    return choices;
  }
  beginPair(s,owner=null){
    if(this.occupied(s)||this.seats.some(t=>t.pad.phase==='connecting'))return;
    if(!owner){s.picker=null;s.awaitClick=false;this.pair(s.pad);this.refresh();return;}
    if(s.picker&&s.picker.owner!==owner)return;
    const picker={owner,devices:[],index:0};
    s.awaitClick=true;s.picker=picker;this.refresh();
    s.card.querySelector('[data-action="pair"]')?.focus({preventScroll:true});
    PassportPad.known().then(devices=>{
      if(!this.active||s.picker!==picker||this.occupied(s))return;
      picker.devices=devices.filter(d=>!this.pads.some(p=>p.device?.id===d.id||p.retryDevice?.id===d.id));
      this.refresh();
    });
  }
  pickKnown(s,index){
    const device=s.picker?.devices[index];
    if(!device)return;
    s.picker=null;s.awaitClick=false;
    s.pad.resume(device);this.refresh();
  }
  forget(s){
    s.practice?.stop();s.practice=null;s.keyboard=false;s.deviceId=null;s.online=false;s.awaitClick=false;s.picker=null;
    s.ready=false;s.edit=null;s.trained=false;s.pendingPractice=false;s.cursor='model';
    s.pad.close();this.refresh();
  }
  train(s){
    if(!this.occupied(s)||s.practice)return;
    s.pendingPractice=false;s.ready=false;s.edit=null;s.cursor='practice';
    const host=s.card.querySelector('.grid-drill');host.replaceChildren();host.hidden=false;
    s.practice=new SeatPractice(host,{dual:s.keyboard||s.pad.dual,keyboard:s.keyboard,
      onGrip:()=>{if(s.pad.dual)s.pad.centerAtRest();else if(!s.pad.savedProfile)s.pad.recenter?.();},
      onChange:()=>{if(this.active)this.sync();},onComplete:()=>{
        if(!this.active)return;s.trained=true;this.endPractice(s);
      }});
    this.refresh();
  }
  endPractice(s){
    s.practice?.stop();s.practice=null;s.edit=null;s.cursor='ready';this.refresh();
  }
  turn(s,field,delta){
    const values=this.lists[field],i=values.findIndex(v=>v.id===s.pad.build[field]);
    const v=values[(i+delta+values.length)%values.length];
    s.pad.build[field]=v.id;
    if(field==='model')s.pad.build.paint=v.paint;
    s.ready=false;s.slide=delta;
  }
  // The keyboard seat reads the card as a list: up and down pick a line, left and right change it.
  type(e){
    const s=this.seats[0];
    if(!this.active||!s.keyboard||s.practice||e.altKey||e.ctrlKey||e.metaKey)return;
    const held=document.activeElement,down={ArrowUp:-1,ArrowDown:1}[e.key],across={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!down&&!across){
      if(e.key!=='Enter'||e.repeat||held?.matches?.('button:focus-visible'))return;
      e.preventDefault();this.confirm(s,s.cursor);return;
    }
    e.preventDefault();held?.blur?.();
    if(across&&s.edit)this.turn(s,s.edit,across);
    else{
      const lines=(s.ready?['undo']:[...this.fields,'practice','ready']).concat(this.canLaunch()?'launch':[]);
      s.cursor=lines[Math.max(0,Math.min(lines.length-1,Math.max(0,lines.indexOf(s.cursor))+(down||across)))];
      s.edit=this.fields.includes(s.cursor)?s.cursor:null;
    }
    this.refresh();
  }
  // Photograph the other cars while nothing else is happening, so switching does not wait for the camera.
  warm(){
    if(!window.requestIdleCallback||this.warming||!this.quick)return;
    const queue=this.lists.model.map(m=>({model:m.id,paint:m.paint,kit:'stock'}));
    const next=()=>{
      this.warming=0;if(!this.active||!this.quick||!queue.length)return;
      if(this.seats.some(s=>s.practice)){queue.length=0;return;}
      this.shoot(queue.shift(),0);this.warming=requestIdleCallback(next,{timeout:3000});
    };
    this.warming=requestIdleCallback(next,{timeout:3000});
  }
  shoot(build,seat){
    const began=performance.now(),url=this.thumbnail(build,seat);
    if(performance.now()-began>400)this.quick=false;
    return url;
  }
  confirm(s,action,physical=false){
    if(action.startsWith('add')){this.beginPair(this.seats[Number(action.slice(3))],physical?s:null);return;}
    if(action==='launch'){this.finish();return;}
    if(action==='practice'){this.train(s);return;}
    if(action==='undo'){window.CalibrationVoice?.stop();s.ready=false;s.cursor='ready';s.edit=null;}
    if(action==='ready'){
      s.centered=!s.keyboard && (s.pad.centerAtRest() || s.pad.gripCentered);
      s.ready=true;s.edit=null;s.cursor='undo';
      if(!s.keyboard && s.pad.dual && !s.centered) window.CalibrationVoice?.say('center',this.voiceOn?.());
      if(this.canLaunch())for(const t of this.seats)if(t.ready)t.cursor='launch';
    }
    if(this.fields.includes(action)){
      if(s.edit===action){
        const next=this.fields[this.fields.indexOf(action)+1];
        s.cursor=next||'ready';s.edit=next||null;
      }else{s.edit=action;s.cursor=action;}
    }
    this.refresh();
  }
  input(link,edge){
    const s=this.seats[link.slot];if(!this.active||!this.occupied(s))return;
    if(s.ready && link.dual && s.centered!==link.gripCentered){
      s.centered=link.gripCentered;this.render(s);
      if(s.centered && !this.seats.some(t=>t.ready && !t.keyboard && t.pad.dual && !t.centered))
        window.CalibrationVoice?.say('ready',this.voiceOn?.());
    }
    if(s.practice){
      const sample=link.signals();
      if(link.dual && s.practice.step.id==='grip' && link.rest.read()){
        // Assess a natural resting pose before applying an old dead zone.
        sample.steer=sample.throttle=0;
      }
      s.practice.input({...sample,edge,held:link.held,now:performance.now(),roll:link.angle,pitch:link.pitch});return;
    }
    if(!edge)return;
    const target=this.seats.find(t=>t.picker?.owner===s);
    if(target){
      const picker=target.picker,n=picker.devices.length;
      if(edge===1||edge===2){picker.index=(picker.index+(edge===2?1:-1)+n+2)%(n+2);this.refresh();}
      if(edge===4){
        if(picker.index<n)this.pickKnown(target,picker.index);
        else if(picker.index===n)target.card.querySelector('[data-action="pair"]')?.focus();
        else{target.picker=null;target.awaitClick=false;this.refresh();}
      }
      return;
    }
    if(edge===4){this.confirm(s,s.cursor,true);return;}
    if(edge!==1&&edge!==2)return;
    const delta=edge===1?-1:1;
    if(s.edit)this.turn(s,s.edit,delta);
    else{
      const options=this.options(s),i=options.indexOf(s.cursor);
      s.cursor=options[(Math.max(0,i)+delta+options.length)%options.length];
    }
    this.refresh();
  }
  click(s,event){
    const b=event.target.closest('button[data-action]');if(!b||b.disabled)return;
    const a=b.dataset.action;
    if(a==='pair'){this.beginPair(s);return;}
    if(a.startsWith('known-')){this.pickKnown(s,Number(a.slice(6)));return;}
    if(a==='remove'||a==='cancel'){this.forget(s);return;}
    if(a==='keyboard'){
      if(s.index!==0||this.state(s)!=='empty')return;
      s.keyboard=true;s.edit=s.cursor='model';s.ready=false;
      if(s.pendingPractice)this.train(s);else{this.refresh();this.warm();}return;
    }
    if(a==='end-practice'){this.endPractice(s);return;}
    if(!this.occupied(s)||s.practice)return;
    if(a==='prev'||a==='next'){
      const field=b.dataset.field||s.edit;
      if(!s.ready&&field){s.edit=s.cursor=field;this.turn(s,field,a==='prev'?-1:1);}
      this.refresh();return;
    }
    if(!s.ready||a==='undo')this.confirm(s,a);
  }
  button(parent,action,text,cls=''){
    const b=document.createElement('button');b.type='button';b.dataset.action=action;b.className=cls;b.textContent=text;parent.append(b);return b;
  }
  render(s){
    const card=s.card,state=this.state(s),b=s.pad.build;
    const choices=this.options(s);
    if(!choices.includes(s.cursor))s.cursor=s.ready?'undo':'model';
    const selected=this.seats.filter(t=>this.occupied(t)&&t.cursor==='add'+s.index);
    const stateName={empty:'空位',joining:'连接中',editing:'选车中',ready:'已准备',training:'练习中',offline:'等待重连'};
    card.dataset.state=state;card.dataset.focused=String(selected.length>0);
    card.querySelector('.grid-status').textContent=stateName[state];
    const area=card.querySelector('.grid-car'),img=area.querySelector('img');
    const drill=area.querySelector('.grid-drill');drill.hidden=!s.practice;
    // The way in shows the car that is waiting for a driver.
    img.hidden=!this.occupied(s)&&!(state==='empty'&&card.dataset.lead==='true')||!!s.practice;
    const fields=card.querySelector('.grid-fields'),actions=card.querySelector('.grid-seat-actions');
    const note=card.querySelector('.grid-seat-note');
    const selectedHint=selected.map(t=>(t.index+1)+'P').join(' / ');
    // One line of help, in the words of whatever this seat holds: a pad, a keyboard or a touch screen.
    const ok=s.keyboard?'回车':'下键',touch=s.keyboard&&window.matchMedia?.('(pointer: coarse)')?.matches;
    let message='';
    if(state==='empty')message=s.awaitClick?'请在电脑上点此席的「添加手柄」打开蓝牙列表。':selectedHint?selectedHint+' 选中了这个空位':s.pad.message!=='待配对'?s.pad.message:'';
    else if(state==='offline'||state==='joining')message=s.pad.message;
    else if(state==='ready')message=s.cursor==='launch'?(touch?'可以开始比赛':ok+'开始比赛'):s.cursor.startsWith('add')?'下键选择 '+(Number(s.cursor.slice(3))+1)+'P 空位':s.keyboard?'等待其他车手准备':'上键、中键切换发车或添加手柄';
    else if(state==='editing')message=touch?'点左右箭头更换':s.edit?(s.keyboard?'← → 换':'上、中键换')+this.names[s.edit]+' · '+ok+'确定':s.cursor.startsWith('add')?'下键选择 '+(Number(s.cursor.slice(3))+1)+'P 空位':s.trained&&s.cursor==='ready'?'练习完成 · '+ok+'准备':(s.keyboard?'↑ ↓ 选项目 · ':'上、中键选项目 · ')+ok+(this.names[s.cursor]||'确定');
    if(s.ready && s.cursor==='launch' && s.pad.dual && !s.keyboard){
      message=s.centered?'已按握姿回正 · 下键开始比赛':'横握拿稳半秒，自动回正';
    }
    if(s.picker){
      const {devices,index}=s.picker;
      if(index<devices.length)message='下键重连 '+(devices[index].name||'手柄');
      else if(index>devices.length)message='下键返回本席';
    }
    if(note.textContent!==message)note.textContent=message;
    const token=[b.model,b.paint,b.kit].join('/');
    if(!img.hidden&&s.previewKey!==token){
      const was=s.previewKey&&!this.calm?img.cloneNode():null;s.previewKey=token;
      img.src=this.shoot(b,s.index);
      if(was){
        // The new picture slides in over the old one, from the side the player pushed towards.
        was.className='grid-was';was.alt='';img.before(was);
        img.animate([{opacity:0,transform:'translateX('+(s.slide||1)*7+'%)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.16,.9,.3,1)'}).finished.catch(()=>{}).then(()=>was.remove());
      }
      const model=this.lists.model.find(o=>o.id===b.model),title=area.querySelector('.grid-title');
      title.querySelector('b').textContent=model.line||model.name;title.querySelector('span').textContent=model.name+(model.type?' · '+model.type:'');
      img.alt=this.lists.model.find(o=>o.id===b.model).name+' · '+this.lists.paint.find(o=>o.id===b.paint).name+' · '+this.lists.kit.find(o=>o.id===b.kit).name;
    }
    const busy=this.seats.some(t=>t.pad.phase==='connecting');
    const drawKey=[state,token,s.edit,s.cursor,s.awaitClick,s.picker?.index,s.picker?.devices.map(d=>d.id).join(','),busy,s.keyboard,s.pad.phase].join('|');
    if(drawKey===s.drawKey)return;
    s.drawKey=drawKey;
    const held=card.contains(document.activeElement)?document.activeElement.dataset:null,previous=held?.action&&'[data-action="'+held.action+'"]'+(held.field?'[data-field="'+held.field+'"]':'');
    fields.replaceChildren();actions.replaceChildren();
    if(state==='empty'||state==='offline'){
      if(s.picker)for(const [i,d] of s.picker.devices.entries()){
        const known=this.button(actions,'known-'+i,'重连 '+(d.name||'手柄'));
        known.classList.toggle('grid-focus',s.picker.index===i);
      }
      this.button(actions,'pair',state==='offline'?'重新连接':'添加手柄','grid-add').disabled=busy||s.pad.phase==='reconnecting';
      if(state==='empty'&&s.index===0&&!s.awaitClick)this.button(actions,'keyboard','键盘 / 触屏加入');
      if(s.awaitClick||state==='offline')this.button(actions,'cancel',state==='offline'?'移出此席':'取消');
    }else if(state==='joining')this.button(actions,'cancel','取消连接');
    else if(state==='training')this.button(actions,'end-practice','返回选车');
    else{
      for(const field of this.fields){
        const values=this.lists[field],choice=values.find(o=>o.id===b[field]),row=document.createElement('div');
        row.className='grid-row';row.dataset.on=String(s.edit===field);fields.append(row);
        const arrow=(action,text,label)=>{const key=this.button(row,action,text);key.dataset.field=field;key.disabled=s.ready;key.setAttribute('aria-label',label+this.names[field]);};
        arrow('prev','‹','上一个');
        const control=this.button(row,field,'','grid-control grid-'+field);
        const title=document.createElement('small'),value=document.createElement('b'),pips=document.createElement('i');
        title.textContent=this.names[field];value.textContent=choice.name;pips.className='grid-pips';pips.setAttribute('aria-hidden','true');
        for(const v of values){
          const pip=document.createElement('i');pip.classList.toggle('on',v===choice);if(field==='paint')pip.style.background=v.color;pips.append(pip);
        }
        control.append(title,value,pips);control.disabled=s.ready;
        arrow('next','›','下一个');
      }
      if(s.ready)this.button(actions,'undo','取消准备');
      else{
        this.button(actions,'practice','练习模式');
        this.button(actions,'ready','准备','grid-ready');
      }
      this.button(actions,'remove',s.keyboard?'退出键盘席':'离开席位','grid-remove');
    }
    card.querySelector('[data-action="'+s.cursor+'"]')?.classList.add('grid-focus');
    if(previous)card.querySelector(previous+':enabled')?.focus({preventScroll:true});
  }
  refresh(){
    if(!this.active)return;
    // Before anyone has joined, the first seat stands open as the way in.
    const taken=this.seats.some(s=>this.state(s)!=='empty');
    this.cards.dataset.taken=this.seats.filter(s=>this.state(s)!=='empty').length;
    this.seats.forEach(s=>{s.card.dataset.lead=String(!taken&&!s.index);this.render(s);});
    const keys=this.footer.querySelector('.grid-keys'),hands=[this.seats.some(s=>s.pad.ready)&&'pad',this.seats[0].keyboard&&'board'].filter(Boolean).join();
    if(keys.dataset.hands!==hands){
      keys.dataset.hands=hands;
      keys.innerHTML=[/pad/.test(hands)&&'<kbd>上</kbd><kbd>中</kbd><span>切换</span><kbd>下</kbd><span>确认</span>',/board/.test(hands)&&'<kbd>←</kbd><kbd>→</kbd><span>更换</span><kbd>↑</kbd><kbd>↓</kbd><span>选项目</span><kbd>Enter</kbd><span>确认</span>'].filter(Boolean).join('<em></em>');
    }
    const n=this.seats.filter(s=>this.occupied(s)).length,r=this.seats.filter(s=>s.ready).length;
    const go=this.footer.querySelector('button');go.disabled=!this.canLaunch();
    go.classList.toggle('grid-focus',this.seats.some(s=>s.ready&&s.cursor==='launch'));
    if(n>1)this.forge?.(this.seats.filter(s=>this.occupied(s)).map(s=>s.pad.build));
    this.footer.querySelector('output').textContent=n?r+' / '+n+' 位已准备':'等待车手加入';
    this.sync();
  }
  lcd(link){
    const s=this.seats[link.slot],id=(s.index+1)+'P';
    const target=this.seats.find(t=>t.picker?.owner===s);
    if(target){
      const {devices,index}=target.picker;
      return [id+' 添加'+(target.index+1)+'P',index<devices.length?devices[index].name||'上次手柄':index===devices.length?'电脑配对':'返回','中选 下确认'];
    }
    if(s.practice){const lines=s.practice.lcd();return [id+' '+lines[0],lines[1],lines[2]];}
    const names={model:'车型',paint:'车漆',kit:'配件',ready:'准备',undo:'取消准备',practice:'练习',launch:'开始比赛'};
    const title=s.cursor.startsWith('add')?'添加'+(Number(s.cursor.slice(3))+1)+'P':names[s.cursor]||'选择';
    return [id+(s.ready?' 已就绪':' 车库'),s.edit?s.pad.build[s.edit]:title,s.edit?'中换 下保存':'中选 下确认'];
  }
};
