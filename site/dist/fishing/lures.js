/* Species-neutral game presentation and retrieve profiles, not tackle ratings. */
(function(root){'use strict';
 const LURES=[
  {id:'metal_jig',name:'铁板',sink:1.7,surface:false,minCast:55,maxCast:90,color:'#5f8dd5',guide:'短促扬竿，收回余线；抽、收、停，让铁板下沉飘落。'},
  {id:'sinking_minnow',name:'沉水米诺',sink:.38,surface:false,minCast:35,maxCast:65,color:'#86b9a9',guide:'匀速收线，穿插一两下短抽与停顿，模拟受伤的小鱼。'},
  {id:'sinking_pencil',name:'沉水铅笔',sink:.65,surface:false,minCast:45,maxCast:80,color:'#ac8bbd',guide:'轻抽、停顿、再收线；也可以倒数下沉后慢收。'},
  {id:'surface_pencil',name:'水面铅笔',sink:0,surface:true,minCast:35,maxCast:65,color:'#d9c88d',guide:'保持收回余线，以连续小幅短抽带出左右“狗步”。'},
  {id:'popper',name:'波爬',sink:0,surface:true,minCast:35,maxCast:70,color:'#d47762',guide:'短促拉动，让杯口打水花，再稍作停顿后重复。'}
 ];
 if(typeof module!=='undefined'&&module.exports)module.exports={LURES};else root.FishingLures={LURES};
})(typeof globalThis!=='undefined'?globalThis:this);
