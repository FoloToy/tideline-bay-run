const assert=require("node:assert/strict");
const {test}=require("node:test");
const {Stillness,learn,prime,correct}=require("../site/dist/motion/zero.js");
function raw(x,y,z,valid=1,load=1000) {
  return new DataView(Uint8Array.from([6,0,0,load,load>>8,0,0,x,x>>8,y,y>>8,z,z>>8,0,valid]).buffer);
}
test("medians come from a continuous span of still, valid samples only",()=>{
  const s=new Stillness();
  for(let i=0;i<20;i++)assert(!s.add(raw(3,4,-1),0));
  assert(!s.add(raw(3,4,-1),510)); // fresh window, no credit for a gap
  for(let i=1;i<=45;i++){
    assert(!s.add(raw(120,0,0),510+i*32));
    assert(!s.add(raw(0,0,0,0),510+i*32));
    assert(!s.add(raw(0,2,1,1,1410),510+i*32));
  }
  for(let i=0;i<6;i++){
    assert(!s.add(raw(3,-4,1),2000+i*80));
    assert(!s.add(raw(0,0,0,0),2040+i*80));
  }
  assert.deepEqual(s.add(raw(4,-3,2),2480),[3,-4,1]);
});
test("a live channel learns its zero from frames it was already receiving, once",()=>{
  const channel={},s=new Stillness();
  const timed=x=>{const v=raw(x,1,-2),b=new Uint8Array(20);b.set(new Uint8Array(v.buffer));b[15]=50;return new DataView(b.buffer);};
  let learned=null;
  for(let i=0;i<40&&!learned;i++)learned=learn(channel,s,timed(2),i*20);
  assert.deepEqual(learned,[2,1,-2]);
  assert.deepEqual(JSON.parse(channel.motionZero),[2,1,-2]);
  assert.equal(learn(channel,s,timed(5),3000),null);
  assert.deepEqual(JSON.parse(channel.motionZero),[2,1,-2]);
  assert.equal(learn({},new Stillness(),new DataView(new ArrayBuffer(2)),0),null);
});
test("an explicit recalibration belongs to one Bluetooth channel, never shared across slots, new link recalibrates",async()=>{
  const mock=(slot,bias,flags=131)=>{
    const input=new EventTarget(),claims=[],device={gatt:{connected:true}};
    const send=v=>{input.value=v;input.dispatchEvent(new Event("characteristicvaluechanged"));};
    const output={async writeValueWithResponse(b){
      claims.push([...b]);
      send(new DataView(Uint8Array.of(1,1,slot%2+1,flags).buffer));
      if(b[3]===3)for(let i=0;i<10;i++)setTimeout(()=>send(raw(bias,-1,2)),i*66);
    }};
    return {device,input,output,claims};
  };
  await Promise.all([0,1,2,3].map(async i=>{
    const c=mock(i,i+1);
    const offset=await prime(c,i,()=>true);
    assert.deepEqual(offset,[i+1,-1,2]);
    assert.deepEqual(correct(raw(21,4,0),offset),[20-i,5,-2]);
    const n=c.claims.length;
    assert.deepEqual(await prime(c,i,()=>true),offset);
    assert.equal(c.claims.length,n);
    assert.deepEqual(await prime(mock(i,-5),i,()=>true),[-5,-1,2]);
    const old=mock(i,5,35);
    assert.equal(await prime(old,i,()=>true),null);
    assert(old.claims.every(c=>c.length===3));
  }));
});

test("a slow turn or a held action key cannot become a zero offset",()=>{
  for(const frame of [raw(10,0,0),raw(4,0,0)]){
    if(frame.getInt16(7,true)===4)frame.setUint8(13,2);
    const samples=new Stillness();
    for(let i=0;i<36;i++)assert.equal(samples.add(frame,40*i),null);
  }
});
