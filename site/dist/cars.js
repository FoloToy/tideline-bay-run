/* A car id resolves to one source for the turntable, thumbnails and race. */
window.GarageCars=(()=>{
  'use strict';
  // power, body: the card text. mass only decides how far each car is pushed in a collision.
  const models=[
    {id:'tide-gt',name:'潮汐 F07',make:'TIDELINE',line:'Tide F-07',no:'07',type:'地面效应方程式',paint:'cobalt',power:'V6 涡轮混动',body:'文丘里底板',mass:1420},
    {id:'aurora-v8',name:'极光 LP8',make:'TIDELINE',line:'Aurora LP-8',no:'28',type:'耐力原型车',paint:'sun',power:'V8 混动',body:'封闭座舱 · 鲨鱼鳍',mass:1520},
    {id:'coral-spyder',name:'珊瑚 67',make:'TIDELINE',line:'Coral 67',no:'17',type:'六十年代雪茄方程式',paint:'rosso',power:'V8 自然吸气',body:'裸露排气 · 细长车身',mass:1360},
    {id:'thunder-rs',name:'雷霆 RS',make:'TIDELINE',line:'Thunder RS',no:'63',type:'GT3 耐力赛车',paint:'silver',power:'前置 V8',body:'宽体 · 天鹅颈尾翼',mass:1700},
    {id:'azure-ev',name:'蔚蓝 E9',make:'TIDELINE',line:'Azure E-9',no:'09',type:'电动方程式',paint:'pearl',power:'900 V 双电机',body:'三角翼车身',mass:1470}
  ];
  const paints=[
    {id:'cobalt',name:'钴蓝',color:'#2352af',trim:'#d6ea34'}, {id:'rosso',name:'竞速红',color:'#cf262a',trim:'#f3efe6'},
    {id:'sun',name:'赛道黄',color:'#f4c424',trim:'#12161d'}, {id:'silver',name:'钛银',color:'#a4adb2',trim:'#e2321f'},
    {id:'lagoon',name:'青绿',color:'#159d9d',trim:'#ffcf3a'}, {id:'pearl',name:'珍珠白',color:'#e7e8e4',trim:'#1d57c9'},
    {id:'coral',name:'珊瑚橙',color:'#ee641f',trim:'#14213d'}, {id:'orchid',name:'兰花紫',color:'#8457ab',trim:'#ffd23f'}
  ];
  const accessories=[{id:'stock',name:'标准空力'},{id:'wing',name:'高下压尾翼'},{id:'rally',name:'夜战灯组'}];
  const credits=window.BayCredits||[];
  const ready=OriginalCars.ready;
  function create(id,paint,kit,quality,number,stage){
    const model=models.find(m=>m.id===id)||models[0];
    const coat=paints.find(p=>p.id===paint)||paints.find(p=>p.id===model.paint);
    return OriginalCars.create(model.id,[coat.color,coat.trim],kit,quality,number,stage);
  }
  return {models,paints,accessories,credits,ready,get settled(){return OriginalCars.settled;},create,distant:OriginalCars.distant,prepare:OriginalCars.prepare,rearMount:OriginalCars.rearMount};
})();
