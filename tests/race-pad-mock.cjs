function gamepadMock(){
  const input=new EventTarget(),device=new EventTarget();
  input.startNotifications=async()=>input;
  device.name='Tideline-TEST';device.id='test';
  const rig=window.rig={claims:[],frames:[],mask:0,angle:0,pitch:0,dual:false,mode:0,valid:1,legacy:false};
  function emit(bytes){
    input.value=new DataView(Uint8Array.from(bytes).buffer);
    input.dispatchEvent(new Event('characteristicvaluechanged'));
  }
  rig.emit=emit;
  rig.drive=()=>{const a=Math.round(rig.angle*100),p=Math.round(rig.pitch*100);emit(rig.mode===2?[5,a&255,(a>>8)&255,p&255,(p>>8)&255,rig.mask,rig.valid]:[4,a&255,(a>>8)&255,rig.mask,rig.valid]);};
  const out={writeValueWithResponse:async bytes=>{
    const b=Array.from(bytes);
    assertSize(b);
    if(b[0]===1){rig.claims.push(b);rig.mode=b[3]||0;emit([1,1,b[2],(rig.legacy?0:8)|(rig.dual?32:0)|(rig.mode?16:0)|3]);}
    else rig.frames.push(new TextDecoder().decode(bytes.slice(2)));
  }};
  function assertSize(b){if(b.length>20)throw Error('MTU exceeded');}
  device.gatt={connected:false,connect:async()=>{
    device.gatt.connected=true;return {getPrimaryService:async()=>({getCharacteristic:async id=>id.startsWith('97c10002')?input:out})};
  },disconnect:()=>{device.gatt.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
  rig.disconnect=()=>device.gatt.disconnect();
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>device}});
  // Observe the physics object's unmodified input and position during the UI test.
  let api;
  Object.defineProperty(window,'BayRace',{get:()=>api,set:value=>{
    api=value;const step=api.Race.prototype.step;
    api.Race.prototype.step=function(dt,steer,throttle){rig.steer=steer;rig.throttle=throttle;rig.state=this;return step.call(this,dt,steer,throttle);};
  }});
}
module.exports=gamepadMock;
