/* Local drivers share the garage but keep their own input settings and calibrations. */
window.BayDrivers=(()=>{
  'use strict';
  const key='tideline.drivers.v1';
  const newDriver=name=>({name,assist:true,pace:'pack',settings:DriveTuning.settings({}),controls:{},report:null,results:[]});
  let data;
  try{data=JSON.parse(localStorage.getItem(key));}catch{}
  if(!data||!Array.isArray(data.list))data={index:0,list:[]};
  data.list=data.list.filter(d=>d&&typeof d.name==='string').map(d=>({
    ...newDriver(d.name),assist:d.assist!==false,pace:d.pace==='sport'?'sport':d.pace==='relaxed'&&d.paceChosen?'relaxed':'pack',paceChosen:d.paceChosen===true,settings:DriveTuning.settings(d.settings||{}),
    controls:d.controls&&typeof d.controls==='object'?d.controls:{},report:typeof d.report==='string'?d.report:null,
    results:Array.isArray(d.results)?d.results.filter(s=>typeof s==='string').slice(-3):[]
  }));
  if(!data.list.length)data.list.push(newDriver('车手 1'));
  if(!Number.isInteger(data.index)||!data.list[data.index])data.index=0;
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
  function select(index){if(data.list[index]){data.index=index;save();}}
  function add(name){data.list.push(newDriver(name.trim().slice(0,24)||'车手 '+(data.list.length+1)));select(data.list.length-1);}
  const current=()=>data.list[data.index];
  const deviceKey=pad=>pad.ready?'pad:'+String(pad.device?.id||pad.name)+':'+(pad.dual?'2-wheel-v1':'1'):'manual';
  function control(pad){
    const d=current(),key=deviceKey(pad);
    if(!d.controls[key]||typeof d.controls[key]!=='object')d.controls[key]={seen:false,profile:null};
    return d.controls[key];
  }
  return {get list(){return data.list;},get index(){return data.index;},current,save,select,add,control,deviceKey};
})();
