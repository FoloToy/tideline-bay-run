/* One owner per Bluetooth seat in the top-level arcade. Only the current
   game receives input. A seat can outlive any number of game iframes. */
(() => {
  "use strict";
  if (typeof window === "undefined") return;
  const slots=[0,1,2,3];
  const same=(a,b)=>a===b || !!(a?.id && a.id===b?.id);
  const setText=(node,text)=>{ if (node.textContent!==text) node.textContent=text; };

  function mount({zone,root,dialog,zh,game,frame,primaryDevice,connectPrimary,dropPrimary,onChange}) {
    const access=globalThis.MotionPadAccess;
    const t=(a,b)=>zh?a:b;
    const label=i=>"P"+(i+1);
    const device=i=>i?zone.seats[i]?.device:zone.device;
    const live=i=>!!device(i)?.gatt.connected;
    const busy=[],errors=[],listeners=[],away=[];
    let closed=false,primary={state:"idle",text:""};
    const occupied=t("这只手柄已分配给另一位玩家。","Already assigned to another player.");
    const close=t("关闭","Close");
    const connect=t("连接","Connect");
    const disconnect=t("断开","Disconnect");
    const connecting=t("连接中…","Connecting…");
    const cards=[],rows=[];
    const make=(tag,host,text="")=>{
      const el=document.createElement(tag);
      if(tag==="button")el.type="button";
      el.textContent=text;
      host.append(el);
      return el;
    };
    const header=make("header",dialog);
    make("h2",header,t("管理手柄","Controllers")).id="motion-seats-title";
    dialog.setAttribute("aria-labelledby","motion-seats-title");
    const done=make("button",header,"×");
    done.dataset.seatClose="";
    done.setAttribute("aria-label",close);
    done.onclick=()=>dialog.close();
    const note=make("p",dialog);
    for(const i of slots){
      const card=make("button",root);
      card.dataset.seatCard=i+1;
      const badge=make("b",card,label(i));
      badge.setAttribute("aria-hidden","true");
      const words=make("span",card);
      const title=make("strong",words);
      const sub=make("small",words);
      const icon=make("i",card);
      icon.setAttribute("aria-hidden","true");
      card.onclick=()=>live(i)?show(i):void pair(first(i));
      cards.push({card,title,sub,icon});

      const row=make("div",dialog);
      row.dataset.seatRow=i+1;
      make("b",row,label(i));
      const text=make("span",row);
      const name=make("strong",text);
      const detail=make("small",text);
      const action=make("button",row);
      action.dataset.seatAction=i+1;
      action.onclick=()=>live(i)?drop(i):void pair(first(i));
      rows.push({row,name,detail,action});
    }
    const feedback=make("p",dialog);
    feedback.setAttribute("role","status");
    const footer=make("footer",dialog);
    const all=make("button",footer,t("全部断开","Disconnect all"));
    all.dataset.seatsClear="";
    all.onclick=()=>{
      // A pad that is still being looked for would otherwise walk back in later.
      for(const i of [3,2,1,0])if(live(i) || (i?away[i]:zone.away))drop(i);
      dialog.close();
    };
    const accept=make("button",footer,t("完成","Done"));
    accept.onclick=()=>dialog.close();
    function refresh() {
      if(closed)return;
      const ids=slots.filter(live);
      const id=game(), two=id==="magic" || id==="fishing";
      const picking=busy.some(Boolean)||primary.state==="connecting"&&!zone.away;
      const names=ids.map(label).join(" · ");
      setText(note,t("P1 操作大厅，每人选择自己手柄屏幕上的名称。","P1 controls the lobby. Match each pad to its on-screen name."));
      if (two) setText(note,t("本局使用 P1 和 P2。P3、P4 保持连接，切换游戏后可用。","This game uses P1 and P2. P3 and P4 stay connected for other games."));
      for(const i of slots) {
        const connected=live(i), pad=connected?device(i):null;
        if(i && listeners[i]?.device!==pad){
          const old=listeners[i];
          old?.device.removeEventListener("gattserverdisconnected",old.lost);
          listeners[i]=null;
          if(pad){
            const lost=()=>{
              if(!same(device(i),pad) || pad.gatt.connected)return;
              delete zone.seats[i];
              void bringBack(i,pad);
            };
            listeners[i]={device:pad,lost};
            pad.addEventListener("gattserverdisconnected",lost);
          }
          // A game may hear about the drop first and clear the seat before the listener above runs.
          else if(old && !old.device.gatt.connected && !away[i] && !busy[i])void bringBack(i,old.device);
        }
        const missing=!connected && (i?away[i]?.phase:zone.away) || "";
        const waiting=i?busy[i]?.text || (missing==="retry"?(away[i].note||t("断开了，正在自动重连…","Disconnected. Reconnecting…")):""):primary.state==="connecting"?primary.text:"";
        const failure=i?errors[i]:primary.state==="error"||primary.state==="idle"&&zone.lastError?primary.text:"";
        const detail=connected?(two&&i>=2?t("已连接 · 待用","Connected · Standby"):
          id==="fishing" ? (i?t("已连接 · 转轮","Connected · Reel"):t("已连接 · 鱼竿","Connected · Rod")) :
          i?t("已连接","Connected"):t("已连接 · 大厅操作","Connected · Lobby controls")) :
          waiting || failure || (i?t("可加入","Available"):t("操作大厅","Lobby controls"));
        const name=pad?.name || (connected?"AI PASSPORT":waiting?connecting:t("连接手柄","Connect pad"));
        const {card,title,sub,icon}=cards[i], row=rows[i];
        setText(title,name);setText(sub,detail);setText(icon,connected?"●":waiting?"…":"+");
        setText(row.name,connected?name:t("空位","Available"));
        setText(row.detail,detail);setText(row.action,connected?disconnect:waiting?connecting:connect);
        card.dataset.status=row.row.dataset.status=connected?"linked":waiting?"connecting":failure?"error":"idle";
        // A seat that is only waiting for its own pad can be given another one right away.
        card.disabled=row.action.disabled=!!picking && missing!=="retry";
        card.setAttribute("aria-label",label(i)+" "+name+" "+detail);
        row.action.setAttribute("aria-label",(connected?disconnect:connect)+" "+label(i));
      }
      all.disabled=!ids.length || picking;
      setText(feedback,names?names+" "+t("已连接","connected"):t("还没有连接手柄","No controllers connected"));
      onChange(ids.length,names);
    }
    function show(i) {
      refresh();
      if(!dialog.open)dialog.showModal();
      // A device card opens details. Keep a destructive action out of
      // default focus so pressing Enter twice cannot disconnect the pad.
      if(i!=null)rows[i].row.scrollIntoView({block:"nearest"});
      done.focus({preventScroll:true});
    }
    function drop(i) {
      if(!i){dropPrimary();refresh();return;}
      const d=device(i), missing=away[i]?.device;
      away[i]=null;
      try {frame()?.PassportPad?.leaveZone?.(i);} catch { /* frame closing */ }
      delete zone.seats[i];
      errors[i]="";
      refresh();
      if(d?.gatt.connected)d.gatt.disconnect();
      // This also calls off an attempt that is still open.
      else if(missing && !same(primaryDevice?.(),missing) && !slots.some(j=>live(j) && same(device(j),missing)))missing.gatt.disconnect();
    }
    // P1 runs the menus, so the first pad is P1 whichever card was clicked.
    // Games that ask for a seat by number still get exactly that one.
    const first=i=>primaryDevice?.()?i:0;
    // Promise is shared between a picker initiated by the game and one
    // initiated from the toolbar. Retry only GATT, never a user cancellation.
    function pair(i) {
      if(!slots.includes(i) || closed)return Promise.resolve(false);
      if(live(i))return Promise.resolve(true);
      if(!i)return busy.some(Boolean)?Promise.resolve(false):connectPrimary();
      if(busy[i])return busy[i].promise;
      if(busy.some(Boolean) || primary.state==="connecting"&&!zone.away)return Promise.resolve(false);
      const waiting=away[i];
      away[i]=null;
      const request={text:t("选择手柄屏幕上的名称","Choose the name shown on the pad")};
      busy[i]=request;
      errors[i]="";
      refresh();
      request.promise=open(i,request).finally(()=>{
        if(busy[i]===request)busy[i]=null;
        // Nobody was chosen: go on waiting for the pad that was here.
        if(waiting && !live(i) && !closed)void bringBack(i,waiting.device,request.note);
        refresh();
      });
      return request.promise;
    }
    // The page may reopen a device it has held without asking again. Looks for about a
    // minute: a pad takes one host, so it must stay free for another computer after that.
    async function bringBack(i,pad,note="") {
      const job={device:pad,phase:"retry",note},until=Date.now()+60000;
      away[i]=job;
      errors[i]="";
      refresh();
      const active=()=>!closed && away[i]===job && !live(i) &&
        !slots.some(j=>j!==i && live(j) && same(device(j),pad));
      // The system may finish a connection long after it was given up. Nobody would own that pad,
      // and no other computer could have it.
      const letGo=()=>{
        if(!pad.gatt.connected || away[i]===job && job.phase==="retry" || same(primaryDevice?.(),pad) || zone.seatBusy(pad) ||
           slots.some(j=>live(j) && same(device(j),pad) || away[j] && away[j]!==job && away[j].phase==="retry" && same(away[j].device,pad)))return;
        pad.gatt.disconnect();
      };
      for(let n=0;active() && Date.now()<until;n++) {
        await new Promise(resolve=>setTimeout(resolve,[400,800,1500][n]||2000));
        if(!active())break;
        try {
          const opening=access.open(pad,active,()=>{},false);
          opening.then(letGo,letGo);
          const channels=await Promise.race([opening,
            new Promise((_,reject)=>setTimeout(()=>reject(Error("timeout")),12000))]);
          if(!active())break;
          if(!channels || !pad.gatt.connected)continue;
          await channels.output.writeValueWithResponse(Uint8Array.of(1,1,0));
          if(!active())break;
          zone.seats[i]=channels;
          away[i]=null;
          refresh();
          try {frame()?.PassportPad?.joinZone?.(i);} catch { /* new frame will join */ }
          return;
        } catch { /* not back yet */ }
      }
      if(away[i]!==job){letGo();return;}
      if(live(i) || !active())away[i]=null;
      else {
        // An attempt may still be open, and would take the pad away from another computer later.
        pad.gatt.disconnect();
        job.phase="pick";
        errors[i]=t("没有自动连回来，点此重新连接","Didn’t come back. Connect again.");
      }
      refresh();
    }
    async function open(i,request) {
      let chosen,step="choose",timer;
      const active=()=>!closed && busy[i]===request && !request.expired;
      const progress=text=>{request.text=text;refresh();};
      const inUse=()=>!!chosen && (same(primaryDevice?.(),chosen) ||
        slots.some(j=>i!==j && live(j) && same(device(j),chosen)));
      const releaseUnused=()=>{
        if(!chosen?.gatt.connected || same(device(i),chosen) || inUse() ||
           busy.some(other=>other && other!==request && same(other.device,chosen)))return;
        chosen.gatt.disconnect();
      };
      try{
        if(!access.available())throw Error(t("请使用电脑 Chrome 或 Edge。","Use Chrome or Edge on a computer."));
        chosen=request.device=await access.choose();
        if(!active())return false;
        if(inUse())throw Error(occupied);
        const deadline=new Promise((_,reject)=>{
          timer=setTimeout(()=>{request.expired=true;reject(Error(t("连接超时","Connection timed out")));},22000);
        });
        const opening=access.open(chosen,active,(s,n)=>{
          step=s;progress(access.describe(s)+(n?" · "+(n+1)+"/3":"")+"…");
        });
        // A platform GATT connect can outlive our timeout. Only release a
        // late success if no new request or live seat owns this device.
        void opening.then(()=>{if(!active())releaseUnused();},()=>{});
        const channels=await Promise.race([opening,deadline]);
        if(!active() || !channels)return false;
        if(!chosen.gatt.connected || inUse())return false;
        // Start from a clean slot before the game claims its own input protocol.
        await Promise.race([channels.output.writeValueWithResponse(Uint8Array.of(1,1,0)),deadline]);
        if(!active() || !chosen.gatt.connected || inUse())return false;
        zone.seats[i]=channels;
        refresh();
        try {frame()?.PassportPad?.joinZone?.(i);} catch { /* new frame will join */ }
        return true;
      } catch(e) {
        const closedList=e.name==="NotFoundError" && step==="choose";
        errors[i]=closedList?t("未选择手柄","No controller selected"):access.failure(step,e)||t("连接失败，请重试","Connection failed. Try again.");
        // Said next to "reconnecting", or the choice would seem to have done nothing.
        if(!closedList)request.note=errors[i];
        return false;
      } finally {
        clearTimeout(timer);
        releaseUnused();
      }
    }
    zone.seatBusy=pad=>busy.some(req=>req && (!pad || same(req.device,pad)));
    zone.seatChanged=refresh;
    zone.connectSeat=pair;
    zone.seatError=i=>errors[i]||"";
    // Games leave a lost pad to this page, so two of them never pull at one device.
    zone.bringsBack=true;
    refresh();
    return {
      show,refresh,drop,
      // Plain facts for a page that draws its own controller screen.
      // "retry" while a lost pad is looked for, "pick" once only the browser's list can help.
      state:i=>({connected:live(i),name:device(i)?.name||"AI PASSPORT",lost:!live(i) && (i?away[i]?.phase:zone.away) || "",note:!live(i) && (i?away[i]?.note:zone.away && zone.awayNote) || "",
        busy:i?busy[i]?.text||"":primary.state==="connecting"?primary.text:"",
        error:i?errors[i]||"":primary.state==="error"||primary.state==="idle"&&zone.lastError?primary.text:""}),
      update(state,text){primary={state,text};refresh();},
      retry(i){if(away[i] && !live(i))void bringBack(i,away[i].device);},
      destroy(){
        closed=true;
        for(const old of listeners)old?.device.removeEventListener("gattserverdisconnected",old.lost);
        delete zone.seatChanged;delete zone.connectSeat;delete zone.seatError;delete zone.seatBusy;delete zone.bringsBack;
        dialog.close();dialog.replaceChildren();root.replaceChildren();
      }
    };
  }
  globalThis.MotionSeats={mount};
})();
