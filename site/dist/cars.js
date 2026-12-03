/* A car id resolves to one source for the turntable, thumbnails and race. */
window.GarageCars=(()=>{
  'use strict';
  const models=[
    {id:'tide-gt',name:'潮汐 GT',make:'TIDELINE',line:'Tide GT',type:'双门 GT 超跑',paint:'cobalt'},
    {id:'aurora-v8',name:'极光 V8',make:'TIDELINE',line:'Aurora V8',type:'中置超跑',paint:'sun'},
    {id:'coral-spyder',name:'珊瑚敞篷',make:'TIDELINE',line:'Coral Spyder',type:'敞篷跑车',paint:'rosso'},
    {id:'thunder-rs',name:'雷霆 RS',make:'TIDELINE',line:'Thunder RS',type:'宽体赛道 GT',paint:'silver'},
    {id:'azure-ev',name:'蔚蓝 EV',make:'TIDELINE',line:'Azure EV',type:'电动猎装跑车',paint:'pearl'}
  ];
  const paints=[
    {id:'cobalt',name:'法国蓝',color:'#2352af'}, {id:'rosso',name:'竞速红',color:'#cf262a'},
    {id:'sun',name:'赛道黄',color:'#f4c424'}, {id:'silver',name:'钛银',color:'#a4adb2'},
    {id:'lagoon',name:'潟湖青',color:'#159d9d'}, {id:'pearl',name:'珍珠白',color:'#e7e8e4'},
    {id:'coral',name:'珊瑚橙',color:'#ee641f'}, {id:'orchid',name:'兰花紫',color:'#8457ab'}
  ];
  const accessories=[{id:'stock',name:'原厂套件'},{id:'wing',name:'竞速尾翼'},{id:'rally',name:'拉力灯架'}];
  const credits=window.BayCredits||[];
  const ready=OriginalCars.ready;
  function create(id,paint,kit){
    const model=models.find(m=>m.id===id)||models[0];
    const color=(paints.find(p=>p.id===paint)||paints.find(p=>p.id===model.paint)).color;
    return OriginalCars.create(model.id,color,kit);
  }
  return {models,paints,accessories,credits,ready,create,rearMount:OriginalCars.rearMount};
})();
