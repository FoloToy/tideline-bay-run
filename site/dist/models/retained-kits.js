/* Original adjustable accessories for the 2021 SF5 and Aventador. */
(() => {
  'use strict';
  const api=window.RetainedCars ||= {};
  api.ready=Promise.resolve();
  api.addKit = (car, paint, kit, id) => {
    if(kit!=='wing' && kit!=='rally')return;
    const T=THREE, suv=id==='sf5';
    const graphite='#20292e', alloy='#858c91', optics='#ffedba';
    function add(source,colour,x,y,z,rx=0,ry=0,rz=0,lit=false){
      let geometry=source;
      if(source.index){geometry=source.toNonIndexed();source.dispose();}
      const c=new T.Color(colour), rgb=new Float32Array(geometry.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
      geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      const material=lit?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.35});
      const item=new T.Mesh(geometry,material);item.position.set(x,y,z);item.rotation.set(rx,ry,rz);
      item.castShadow=true;item.receiveShadow=true;car.add(item);return item;
    }
    const box=(color,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>add(new T.BoxGeometry(w,h,l),color,x,y,z,rx,ry,rz);
    if(kit==='wing'){
      const z=suv?1.95:1.91,base=suv?1.30:.798,top=base+(suv?.26:.32);
      for(const s of [-1,1]){
        box(graphite,s*.49,(base+top)/2,z,.05,top-base,.10,.18,0,s*.07);
        box(paint,s*.905,top+.048,z+.006,.035,.14,.32,-.09);
      }
      const foil=add(new T.SphereGeometry(1,24,8),graphite,0,top,z,.105);
      foil.scale.set(.921,.035,.158);
      box(alloy,0,top+.012,z+.134,1.76,.018,.021,.105);
    }else{
      const roof=suv?1.629:1.145, z=suv?-.15:.04;
      for(const s of [-1,1])box(graphite,s*.39,roof+.035,z,.068,.107,.13);
      box(alloy,0,roof+.085,z,1.04,.046,.081);
      for(const x of [-.386,-.13,.13,.386]){
        add(new T.CylinderGeometry(.096,.093,.10,20),graphite,x,roof+.166,z,Math.PI/2);
        add(new T.CylinderGeometry(.078,.078,.018,20),optics,x,roof+.166,z-.057,Math.PI/2,0,0,true);
      }
    }
  };
})();
