/* Who is where: three lines beside the position during the race, the whole field on the results sheet. */
window.BayBoard=(()=>{
  'use strict';
  const order=race=>race.cars.map((_,i)=>i).sort((a,b)=>race.rankOf(a)-race.rankOf(b));
  const line=tag=>{
    const row=document.createElement(tag),rank=document.createElement('i'),chip=document.createElement('em'),name=document.createElement('b'),gap=document.createElement('span');
    row.append(rank,chip,name,gap);return {row,rank,chip,name,gap};
  };
  const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};

  // Seconds between two cars on the road, measured at the pace of the one behind.
  function between(race,ahead,behind){
    const a=race.cars[ahead],b=race.cars[behind];
    if(a.finishTime!=null&&b.finishTime!=null)return b.finishTime-a.finishTime;
    if(a.finishTime!=null)return null;
    return Math.max(0,a.d-b.d)/Math.max(15,b.speed);
  }

  const boards=new WeakMap();
  function live(root,race,seat,entrants,now){
    let board=boards.get(root);
    if(!board){
      board={rows:Array.from({length:3},()=>line('li')),at:-1e9,race:null,rank:0};
      root.replaceChildren(...board.rows.map(r=>r.row));boards.set(root,board);
    }
    const rank=race.rankOf(seat),fresh=board.race!==race;
    const gained=!fresh&&race.phase==='running'&&rank<board.rank;
    if(!fresh&&rank===board.rank&&now-board.at<420)return false;
    board.race=race;board.rank=rank;board.at=now;
    const field=order(race),first=Math.max(0,Math.min(field.length-3,rank-2));
    board.rows.forEach((r,k)=>{
      const i=field[first+k],own=i===seat,entry=entrants[i];
      put(r.rank,String(first+k+1));put(r.name,entry.name);
      r.row.classList.toggle('own',own);
      if(r.row.style.getPropertyValue('--chip')!==entry.color)r.row.style.setProperty('--chip',entry.color);
      const gap=own||race.phase==='countdown'?0:first+k+1<rank?between(race,i,seat):between(race,seat,i);
      put(r.gap,gap===null?'已冲线':gap?gap.toFixed(1)+' 秒':'');
    });
    return gained;
  }

  // Rivals still on the road when the last driver finishes are placed by the time they were on course for.
  function classify(race){
    return order(race).map(i=>{
      const car=race.cars[i],timed=car.finishTime!=null;
      return {i,timed,time:timed?car.finishTime:race.time*race.finish/Math.max(1,car.d)};
    });
  }
  function table(race,entrants,seat,clock){
    const list=document.createElement('ol'),field=classify(race),best=field[0].time;list.className='result-board';
    field.forEach((entry,k)=>{
      const r=line('li'),who=entrants[entry.i];
      r.rank.textContent=k+1;r.name.textContent=who.name;r.row.style.setProperty('--chip',who.color);
      r.row.classList.toggle('own',entry.i===seat);r.row.classList.toggle('timed',entry.timed);
      r.gap.textContent=k?(entry.timed?'+':'≈ +')+(entry.time-best).toFixed(2):clock(entry.time);
      list.append(r.row);
    });
    return list;
  }
  return {live,classify,table,line};
})();
