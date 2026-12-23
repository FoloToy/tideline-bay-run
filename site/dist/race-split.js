// The world canvas and the HUD use the same row-major seat order.
window.BaySplit=(()=>{
  'use strict';
  const states=new WeakMap();
  function node(tag,style,text){
    const el=document.createElement(tag);el.className=style;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function set(el,text){if(el.textContent!==text)el.textContent=text;}
  function pane(root,i,id){
    const box=node('section','split-view');
    box.style.setProperty('--seat-color',BayView.playerColors[id]);
    box.dataset.seat=String(id+1);box.setAttribute('aria-label',(id+1)+'P 比赛视角');
    const header=node('div','split-standing'),seat=node('b','split-seat',(id+1)+'P');
    const place=node('strong','split-place'),lap=node('span','split-lap');
    header.append(seat,place,lap);
    const map=node('canvas','split-map');map.width=480;map.height=328;
    map.setAttribute('aria-label',(id+1)+'P 赛道位置');
    const speed=node('strong','split-speed'),gauge=node('div','split-gauge');
    gauge.append(speed,node('small','split-unit','KM/H'));
    const item=node('button','split-item');item.type='button';
    item.onclick=()=>root.dispatchEvent(new CustomEvent('bay-item',{detail:{player:i},bubbles:true}));
    const signal=node('div','split-signal'),notice=node('div','split-notice');
    box.append(header,map,gauge,item,signal,notice);
    return {box,place,lap,map,speed,item,signal,notice};
  }
  function clear(root){
    const previous=states.get(root);
    if(previous)previous.layer.remove();
    states.delete(root);delete root.dataset.views;
  }
  function update(root,race,colors){
    if(!race){clear(root);return;}
    const count=Math.min(4,race.playerCount||1,race.cars.length);
    let state=states.get(root);
    if(!state || state.race!==race || state.count!==count){
      clear(root);
      root.dataset.views=String(count);
      const layer=node('div','bay-splits'),panes=[];
      const seat=race.seatIds?.[0]??0,label=root.querySelector('.race-label');
      if(label){label.dataset.seat=(seat+1)+'P';label.style.setProperty('--seat-color',BayView.playerColors[seat]);}
      if(count>1){
        for(let i=0;i<count;i++){const p=pane(root,i,race.seatIds?.[i]??i);layer.append(p.box);panes.push(p);}
        root.append(layer);
      }
      state={race,count,layer,panes};states.set(root,state);
    }
    if(count===1)return;
    const sharedSignal=root.querySelector('#signal')?.textContent||'';
    state.panes.forEach((p,i)=>{
      const id=race.seatIds?.[i]??i;
      const car=race.cars[i],finished=car.finishTime!=null;
      set(p.place,'第 '+race.rankOf(i)+' 名');
      set(p.lap,race.lapOf(i)+'/3 圈');
      set(p.speed,String(Math.round(Math.max(0,car.speed)*3.6)));
      const item=car.item&&BayRace.items[car.item];
      set(p.item,item||'道具空槽');p.item.dataset.item=item?car.item:'';p.item.disabled=!item||finished||race.phase!=='running';
      p.item.setAttribute('aria-label',(id+1)+'P '+(item?'使用'+item:'道具空槽'));
      set(p.signal,sharedSignal || (race.phase==='countdown'?String(Math.max(1,Math.ceil(race.countdown))):''));
      set(p.notice,finished?'已冲线':car.boost>0?'涡轮加速':'');
      BayView.map(p.map,race.track,race,colors,i);
    });
  }
  return {update,clear};
})();
