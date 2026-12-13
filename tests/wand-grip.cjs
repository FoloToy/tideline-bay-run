// Send only button and orientation samples. Never set calibration from the test.
module.exports = async function grip(page, side, direction=1) {
  const title=page.locator('#grip-heading');
  await title.filter({hasText:'P'+side}).waitFor({timeout:6000});
  await title.evaluate(async (node,{side,direction})=>{
    const w=node.ownerDocument.defaultView, root=w.parent;
    const pads=w.wands || [root.pad,root.others?.[0]];
    const pad=pads[side-1], other=pads[2-side];
    const emit=(pad,keys,pitch)=>{
      if(pad)pad.notify([5,0,0,pitch*100&255,(pitch*100>>8)&255,keys,1]);
      else w.secondSample(keys,pitch);
    };
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const phase=name=>w.__magic.state.gripPhase===name;
    if(pad)pad.held=true;
    if(other)for(let i=0;i<6;i++)emit(other,i===0?4:0,-40);
    if(!phase('hold'))throw Error("wrong seat moved calibration");
    for(let i=0;phase("hold")&&i<35;i++){
      emit(pad,i===0?4:0,-90);
      await wait(48);
    }
    if(!phase("flick"))throw Error("no center");
    for(const a of [0,12,20,23,23,21,15,4,0]){
      emit(pad,0,-90+direction*a);
      await wait(43);
    }
    if(!phase("check"))throw Error("did not learn right");
    emit(pad,4,-90);emit(pad,0,-90);
    if(pad)pad.held=false;
  },{side,direction});
};
