/* Original tackle geometry, with distinct silhouettes and surface action. */
(()=>{'use strict';const T=THREE;
class FishingLureView{
 constructor(scene){this.root=new T.Group();scene.add(this.root);this.models={};
  const chrome=new T.MeshPhysicalMaterial({color:'#c7d3da',metalness:.95,roughness:.18,clearcoat:1});
  const add=(geo,mat,parent,pos)=>{const m=new T.Mesh(geo,mat);if(pos)m.position.set(...pos);parent.add(m);return m;};
  for(const profile of FishingLures.LURES){const g=new T.Group();this.models[profile.id]=g;this.root.add(g);
   const jig=profile.id==='metal_jig',pop=profile.id==='popper';
   const body=add(new T.SphereGeometry(1,32,20),new T.MeshPhysicalMaterial({color:profile.color,metalness:.65,roughness:.2,clearcoat:1}),g);
   body.scale.set(jig?.017:.026,pop?.032:jig?.013:.023,jig?.12:.095);
   const belly=add(new T.SphereGeometry(1,24,16),chrome,g,[0,-.012,0]);belly.scale.set(.018,.012,.075);
   for(const side of [-1,1]){add(new T.SphereGeometry(.006,12,8),new T.MeshStandardMaterial({color:'#e9cd71',metalness:.6,roughness:.25}),g,[side*.023,.009,-.06]);add(new T.SphereGeometry(.003,10,8),new T.MeshBasicMaterial({color:'#0b1113'}),g,[side*.027,.01,-.06]);}
   if(profile.id==='sinking_minnow'){const lip=add(new T.BoxGeometry(.042,.004,.045),new T.MeshPhysicalMaterial({color:'#b2dbe3',transparent:true,opacity:.55,roughness:.12}),g,[0,-.02,-.09]);lip.rotation.x=.3;}
   if(pop){add(new T.CircleGeometry(.027,32),new T.MeshStandardMaterial({color:'#6d2933',roughness:.3,side:T.DoubleSide}),g,[0,.003,-.091]);add(new T.TorusGeometry(.028,.004,8,32),chrome,g,[0,.003,-.092]);}
   for(const z of [.08,-.025]){add(new T.TorusGeometry(.009,.0018,6,20),chrome,g,[0,-.026,z]);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3,pts=[[0,-.032,z],[0,-.065,z],[Math.sin(a)*.014,-.077,z+Math.cos(a)*.014],[Math.sin(a)*.019,-.059,z+Math.cos(a)*.019]].map(p=>new T.Vector3(...p));add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),12,.0015,5,false),chrome,g);}}
  }
 }
 update(g,target,time){this.root.visible=g.method==='lure'&&['casting','retrieving'].includes(g.phase);for(const [id,m] of Object.entries(this.models))m.visible=id===g.lureId;this.root.position.copy(target);this.root.rotation.set(.1+Math.sin(time*4)*.12,Math.sin(g.jerkSerial||0)*.3,Math.sin(time*5)*.08);}
}
window.FishingLureView=FishingLureView;
})();
