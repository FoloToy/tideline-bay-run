/* One gyro zero per live Bluetooth channel. Never persist a pose as a
   universal neutral: the wand, wheel, racket and rod are held differently. */
(function () {
  "use strict";
  const axes = [7,9,11];
  function correct(v,bias) {
    return axes.map((byte,i)=>v.getInt16(byte,true) - (bias?.[i] || 0));
  }
  class Stillness {
    constructor() { this.frames = []; }
    add(v,now) {
      if (v.byteLength!==15 || v.getUint8(0)!==6 || v.getUint8(14)!==1) return null;
      const accel=[1,3,5].map(i=>v.getInt16(i,true));
      const gyro=correct(v);
      const frames=this.frames;
      // The firmware already compensates for sensor bias. Only learn a
      // small residual at rest. Slow yaw about gravity looks stationary to
      // the accelerometer, as does holding a key midway through a spell.
      if ((v.getUint8(13)&7) || Math.abs(Math.hypot(...accel)-1000)>95 || Math.hypot(...gyro)>6) {
        frames.length=0;
        return null;
      }
      const first=frames[0];
      if (first && (now-frames.at(-1).now>270 ||
          Math.hypot(...accel.map((x,i)=>x-first.accel[i]))>48 ||
          Math.hypot(...gyro.map((x,i)=>x-first.gyro[i]))>7)) frames.length=0;
      frames.push({accel,gyro,now});
      if (frames.length>80) frames.shift();
      if (frames.length<5 || now-frames[0].now<460) return null;
      return gyro.map((_,i)=>frames.map(s=>s.gyro[i]).sort((a,b)=>a-b)[frames.length>>1]);
    }
  }

  // Listens to frames somebody else already asked for. Connecting never waits for
  // this and nobody has to hold still: the first quiet half second does the job, and
  // until then the firmware's own bias correction is good enough to play with.
  function learn(channel,collector,v,now) {
    if (channel.motionZero || (v.byteLength!==15 && v.byteLength!==20)) return null;
    const bias=collector.add(v.byteLength===15 ? v : new DataView(v.buffer,v.byteOffset,15),now);
    if (bias) channel.motionZero=JSON.stringify(bias);
    return bias;
  }

  // An explicit recalibration, asked for by the player or by a creator game. Connecting
  // never runs this.
  // Subscribe only to the existing characteristic. Probe capabilities with
  // the original 3-byte claim so legacy gamepads never get a raw-mode claim.
  async function prime(channel,seat,active,progress=()=>{}) {
    if (channel.motionZero) return JSON.parse(channel.motionZero);
    const {input,output}=channel, slot=seat%2+1;
    if (!active()) return null;
    let finish,timer,raw=false,seen=false;
    const collector=new Stillness();
    const done=new Promise(resolve=>{finish=resolve;});
    const expire=ms=>{clearTimeout(timer);timer=setTimeout(()=>finish(null),ms);};
    let write=Promise.resolve();
    const send=bytes=>{
      write=write.then(()=>active() && output.writeValueWithResponse(Uint8Array.from(bytes)))
        .catch(()=>finish(null));
    };
    const receive=e=>{
      if (!active()) { finish(null); return; }
      const v=e.target.value;
      if (v.byteLength===4 && v.getUint8(0)===1 && v.getUint8(1)===1 && v.getUint8(2)===slot) {
        const flags=v.getUint8(3);
        if ((flags&129)!==129 || (flags&4)) { finish(null); return; }
        if (raw) return;
        raw=true;
        progress();
        expire(550);
        send([1,1,slot,3]);
      } else if (raw && v.byteLength===15 && v.getUint8(0)===6) {
        // A moving controller or a bridge without 06 must not block pairing.
        if (!seen) { seen=true; expire(4200); }
        const bias=collector.add(v,performance.now());
        if (bias) finish(bias);
      }
    };
    input.addEventListener("characteristicvaluechanged",receive);
    try {
      expire(600);
      send([1,1,slot]);
      const bias=await done;
      if (!active() || !bias) return null;
      channel.motionZero=JSON.stringify(bias);
      return bias;
    } finally {
      clearTimeout(timer);
      input.removeEventListener("characteristicvaluechanged",receive);
    }
  }
  const api={Stillness,correct,learn,prime};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  if (typeof window!=="undefined") globalThis.MotionZero=api;
})();
