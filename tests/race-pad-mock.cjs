function gamepadMock(options={}){
  const count=options?.count||1;
  const devices=[];
  function board(i){
    const input=new EventTarget(),device=new EventTarget();
    input.startNotifications=async()=>input;
    device.name=count===1?'Tideline-TEST':'Tideline-TEST-'+(i+1);
    device.id=count===1?'test':'test-'+(i+1);
    const rig={claims:[],frames:[],mask:0,angle:0,pitch:0,dual:false,mode:0,valid:1,legacy:false,widgets:false,packets:[],layout:null,values:[]};
    function emit(bytes){
      input.value=new DataView(Uint8Array.from(bytes).buffer);
      input.dispatchEvent(new Event('characteristicvaluechanged'));
    }
    rig.emit=emit;
    rig.drive=()=>{const a=Math.round(rig.angle*100),p=Math.round(rig.pitch*100);emit(rig.mode===2?[5,a&255,(a>>8)&255,p&255,(p>>8)&255,rig.mask,rig.valid]:[4,a&255,(a>>8)&255,rig.mask,rig.valid]);};
    rig.failWrites=0;
    const out={writeValueWithResponse:async bytes=>{
      if(rig.failWrites>0){rig.failWrites--;throw new DOMException('GATT operation already in progress.','NetworkError');}
      const b=Array.from(bytes);
      assertSize(b);
      if(b[0]===1){rig.claims.push(b);rig.mode=b[3]||0;emit([1,1,b[2],(rig.legacy?0:8)|(rig.dual?32:0)|(rig.widgets?64:0)|(rig.mode?16:0)|3]);}
      else if(b[0]>=0x20){
        // Widget screen: mirror the firmware parser (complete revision, then commit).
        rig.packets.push(b);
        if(b[0]===0x20){if(rig.draftRev!==b[1]){rig.draft=[];rig.draftRev=b[1];}rig.draft[b[2]]={type:b[3],src:b[4],range:b[5],label:new TextDecoder().decode(Uint8Array.from(b.slice(6)))};}
        if(b[0]===0x21)rig.layout={rotation:b[3],widgets:b[2]?rig.draft.slice(0,b[2]):[]};
        if(b[0]===0x22){rig.values=[];for(let i=1;i<b.length;i+=2)rig.values.push((b[i]|b[i+1]<<8)<<16>>16);}
      }
      else rig.frames.push(new TextDecoder().decode(bytes.slice(2)));
    }};
    function assertSize(b){if(b.length>20)throw Error('MTU exceeded');}
    // offline models a pad that was switched off or walked out of range: GATT connects fail.
    rig.offline=false;rig.connects=0;
    device.gatt={connected:false,connect:async()=>{
      if(rig.offline)throw new DOMException('Bluetooth device is no longer in range.','NetworkError');
      rig.connects++;
      device.gatt.connected=true;return {getPrimaryService:async()=>({getCharacteristic:async id=>id.startsWith('97c10002')?input:out})};
    },disconnect:()=>{device.gatt.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
    rig.disconnect=()=>{rig.offline=true;device.gatt.disconnect();};
    // A momentary radio dropout; the pad is still on and accepts the automatic reconnect.
    rig.blip=()=>device.gatt.disconnect();
    devices.push(device);
    return rig;
  }
  const rigs=Array.from({length:count},(_,i)=>board(i));
  window.rigs=rigs;const rig=window.rig=rigs[0];
  rig.chooserCount=0;rig.choose=0;
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>{
    const i=rig.choose;rig.chooserCount++;rigs[i].offline=false;return devices[i];
  }}});
  // Observe the physics object's unmodified input and position during the UI test.
  let api;
  Object.defineProperty(window,'BayRace',{get:()=>api,set:value=>{
    api=value;const step=api.Race.prototype.step;
    api.Race.prototype.step=function(dt,steer,throttle,extraInputs){
      rig.steer=steer;rig.throttle=throttle;rig.state=this;
      rig.inputs=[{steer,gas:throttle},...(extraInputs||[])];
      return step.call(this,dt,steer,throttle,extraInputs);
    };
  }});
}
module.exports=gamepadMock;
