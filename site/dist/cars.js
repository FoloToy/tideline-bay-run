/* A car id resolves to one source for the turntable, thumbnails and race. */
window.GarageCars=(()=>{
  'use strict';
  const models=[
    {id:'veyron',name:'布加迪威龙',make:'BUGATTI',line:'Veyron 16.4',type:'双门超跑',paint:'cobalt'},
    {id:'aventador',name:'兰博基尼 Aventador',make:'LAMBORGHINI',line:'Aventador',type:'双门超跑',paint:'sun'},
    {id:'ferrari458',name:'法拉利 458 Spider',make:'FERRARI',line:'458 Spider',type:'敞篷跑车',paint:'rosso'},
    {id:'porsche918',name:'保时捷 918 Spyder',make:'PORSCHE',line:'918 Spyder',type:'敞篷超跑',paint:'silver'},
    {id:'sf5',name:'赛力斯 SF5',make:'SERES',line:'SF5',type:'运动 SUV',paint:'pearl'}
  ];
  const paints=[
    {id:'cobalt',name:'法国蓝',color:'#2352af'}, {id:'rosso',name:'竞速红',color:'#cf262a'},
    {id:'sun',name:'赛道黄',color:'#f4c424'}, {id:'silver',name:'钛银',color:'#a4adb2'},
    {id:'lagoon',name:'潟湖青',color:'#159d9d'}, {id:'pearl',name:'珍珠白',color:'#e7e8e4'},
    {id:'coral',name:'珊瑚橙',color:'#ee641f'}, {id:'orchid',name:'兰花紫',color:'#8457ab'}
  ];
  const accessories=[{id:'stock',name:'原厂套件'},{id:'wing',name:'竞速尾翼'},{id:'rally',name:'拉力灯架'}];
  const credits=window.BayCredits||[];
  const ready=Promise.all([window.RetainedCars?.ready,window.SportMeshes?.ready,window.VeyronMesh?.ready]);
  function create(id,paint,kit){
    const model=models.find(m=>m.id===id)||models[0];
    const color=(paints.find(p=>p.id===paint)||paints.find(p=>p.id===model.paint)).color;
    if(model.id==='veyron')return VeyronMesh.create(color,kit);
    if(model.id==='sf5'||model.id==='aventador')return RetainedCars[model.id](color,kit);
    return SportMeshes.create(model.id,color,kit);
  }
  return {models,paints,accessories,credits,ready,create};
})();
