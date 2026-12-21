/* Each pad owns one stable seat and its own cursor, car and practice instance.
   The browser's Bluetooth chooser is the only control shared by the seats. */
window.BayStartingGrid=class BayStartingGrid {
  constructor({pads,lists,pair,thumbnail,launch,sync,voiceOn}) {
    Object.assign(this,{pads,lists,pair,thumbnail,launch,sync,voiceOn});
    this.seats=pads.map((pad,index)=>({pad,index,cursor:'model',edit:null,ready:false,
      keyboard:false,deviceId:null,practice:null,pendingPractice:false,awaitClick:false,picker:null,trained:false}));
    this.fields=['model','paint','kit'];
    this.names={model:'车型',paint:'车漆',kit:'装饰',practice:'练习模式',ready:'准备',undo:'取消准备',launch:'开始比赛'};
  }
  open(root,practice=false) {
    this.root=root;this.active=true;
    const intro=document.createElement('div');
    intro.className='grid-intro';
    intro.innerHTML='<p>选择空位加入，左右选车，中键确认。按准备前横握拿稳半秒，三键朝下，每席单独回正。</p>';
    root.append(intro);
    this.cards=document.createElement('div');this.cards.className='grid-seats';root.append(this.cards);
    this.footer=document.createElement('div');this.footer.className='grid-footer';
    this.footer.innerHTML='<output aria-live="polite"></output><button type="button" class="grid-launch" data-action="launch">开始比赛</button>';
    this.footer.querySelector('button').onclick=()=>this.finish();
    root.append(this.footer);
    for(const s of this.seats){
      s.ready=false;s.cursor='model';s.edit=null;s.awaitClick=false;s.picker=null;s.pendingPractice=practice;
      if(s.pad.ready){s.deviceId=s.pad.device?.id;s.keyboard=false;s.edit='model';}
      const card=document.createElement('article');card.className='grid-seat';
      card.dataset.slot=String(s.index+1);card.style.setProperty('--seat',BayView.playerColors[s.index]);
      card.setAttribute('aria-label',(s.index+1)+'P 车手席');
      card.innerHTML='<header class="grid-seat-head"><b class="grid-number"></b><span class="grid-status"></span></header>'+
        '<div class="grid-car"><img alt=""><div class="grid-drill" hidden></div></div>'+
        '<div class="grid-fields"></div><div class="grid-seat-actions"></div><small class="grid-seat-note" aria-live="polite"></small>';
      this.cards.append(card);s.card=card;s.previewKey=null;s.drawKey=null;
      card.querySelector('.grid-number').textContent=(s.index+1)+'P';
      card.onclick=e=>this.click(s,e);
      if(this.occupied(s))s.edit='model';
    }
    for(const s of this.seats)if(practice&&this.occupied(s))this.train(s);
    this.refresh();
  }
  close(){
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
    s.ready=false;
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
      if(edge===1||edge===4){picker.index=(picker.index+(edge===1?1:-1)+n+2)%(n+2);this.refresh();}
      if(edge===2){
        if(picker.index<n)this.pickKnown(target,picker.index);
        else if(picker.index===n)target.card.querySelector('[data-action="pair"]')?.focus();
        else{target.picker=null;target.awaitClick=false;this.refresh();}
      }
      return;
    }
    if(edge===2){this.confirm(s,s.cursor,true);return;}
    if(edge!==4&&edge!==1)return;
    const delta=edge===4?-1:1;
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
      if(s.pendingPractice)this.train(s);else this.refresh();return;
    }
    if(a==='end-practice'){this.endPractice(s);return;}
    if(!this.occupied(s)||s.practice)return;
    if(a==='prev'||a==='next'){if(!s.ready&&s.edit)this.turn(s,s.edit,a==='prev'?-1:1);this.refresh();return;}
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
    img.hidden=!this.occupied(s)||!!s.practice;
    const fields=card.querySelector('.grid-fields'),actions=card.querySelector('.grid-seat-actions');
    const note=card.querySelector('.grid-seat-note');
    const selectedHint=selected.map(t=>(t.index+1)+'P').join(' / ');
    let message='';
    if(state==='empty')message=s.awaitClick?'请在电脑上点此席的「添加手柄」打开蓝牙列表。':selectedHint?selectedHint+' 选中了这个空位':s.pad.message!=='待配对'?s.pad.message:'';
    else if(state==='offline'||state==='joining')message=s.pad.message;
    else if(state==='ready')message=s.cursor==='launch'?'中键开始比赛':s.cursor.startsWith('add')?'中键选择 '+(Number(s.cursor.slice(3))+1)+'P 空位':'左右切换发车或添加手柄';
    else if(state==='editing')message=s.edit?'左右换'+this.names[s.edit]+' · 中键确定':s.cursor.startsWith('add')?'中键选择 '+(Number(s.cursor.slice(3))+1)+'P 空位':s.trained&&s.cursor==='ready'?'练习完成 · 中键准备':'左右选项目 · 中键'+(this.names[s.cursor]||'确定');
    if(s.ready && s.cursor==='launch' && s.pad.dual && !s.keyboard){
      message=s.centered?'已按握姿回正 · 中键开始比赛':'横握拿稳半秒，自动回正';
    }
    if(s.picker){
      const {devices,index}=s.picker;
      if(index<devices.length)message='中键重连 '+(devices[index].name||'手柄');
      else if(index>devices.length)message='中键返回本席';
    }
    if(note.textContent!==message)note.textContent=message;
    const token=[b.model,b.paint,b.kit].join('/');
    if(!img.hidden&&s.previewKey!==token){
      s.previewKey=token;
      img.src=this.thumbnail(b,s.index);img.alt=this.lists.model.find(o=>o.id===b.model).name+' · '+this.lists.paint.find(o=>o.id===b.paint).name+' · '+this.lists.kit.find(o=>o.id===b.kit).name;
    }
    const busy=this.seats.some(t=>t.pad.phase==='connecting');
    const drawKey=[state,token,s.edit,s.cursor,s.awaitClick,s.picker?.index,s.picker?.devices.map(d=>d.id).join(','),busy,s.keyboard,s.pad.phase].join('|');
    if(drawKey===s.drawKey)return;
    s.drawKey=drawKey;
    const previous=card.contains(document.activeElement)?document.activeElement.dataset.action:null;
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
        const choice=this.lists[field].find(o=>o.id===b[field]);
        const control=this.button(fields,field,'','grid-control grid-'+field);
        const title=document.createElement('small'),value=document.createElement('b');
        title.textContent=this.names[field];value.textContent=choice.name;
        control.append(title,value);control.disabled=s.ready;
        if(field==='paint')control.style.setProperty('--paint',choice.color);
        if(s.edit===field){
          const row=document.createElement('div');row.className='grid-adjust';fields.append(row);
          this.button(row,'prev','−').setAttribute('aria-label','上一个'+this.names[field]);
          this.button(row,field,'确定'+this.names[field]);
          this.button(row,'next','＋').setAttribute('aria-label','下一个'+this.names[field]);
        }
      }
      if(s.ready)this.button(actions,'undo','取消准备');
      else{
        this.button(actions,'practice','练习模式');
        this.button(actions,'ready','准备','grid-ready');
      }
      this.button(actions,'remove',s.keyboard?'退出键盘席':'离开席位','grid-remove');
    }
    card.querySelector('[data-action="'+s.cursor+'"]')?.classList.add('grid-focus');
    if(previous)card.querySelector('[data-action="'+previous+'"]:enabled')?.focus({preventScroll:true});
  }
  refresh(){
    if(!this.active)return;
    this.seats.forEach(s=>this.render(s));
    const n=this.seats.filter(s=>this.occupied(s)).length,r=this.seats.filter(s=>s.ready).length;
    const go=this.footer.querySelector('button');go.disabled=!this.canLaunch();
    go.classList.toggle('grid-focus',this.seats.some(s=>s.ready&&s.cursor==='launch'));
    this.footer.querySelector('output').textContent=n?r+' / '+n+' 位已准备':'等待车手加入';
    this.sync();
  }
  lcd(link){
    const s=this.seats[link.slot],id=(s.index+1)+'P';
    const target=this.seats.find(t=>t.picker?.owner===s);
    if(target){
      const {devices,index}=target.picker;
      return [id+' 添加'+(target.index+1)+'P',index<devices.length?devices[index].name||'上次手柄':index===devices.length?'电脑配对':'返回','左右选 确认'];
    }
    if(s.practice){const lines=s.practice.lcd();return [id+' '+lines[0],lines[1],lines[2]];}
    const names={model:'车型',paint:'车漆',kit:'配件',ready:'准备',undo:'取消准备',practice:'练习',launch:'开始比赛'};
    const title=s.cursor.startsWith('add')?'添加'+(Number(s.cursor.slice(3))+1)+'P':names[s.cursor]||'选择';
    return [id+(s.ready?' 已就绪':' 车库'),s.edit?s.pad.build[s.edit]:title,s.edit?'左右选 保存':'左右选 确认'];
  }
};
