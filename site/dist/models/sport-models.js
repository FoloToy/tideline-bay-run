/* See sport-credits.txt for model authors, original sources and CC BY 4.0 terms. */
window.SportMeshes = (() => {
  'use strict';

  const T = THREE;
  const defaults = { ferrari458: '#d32926', porsche918: '#bac2c6' };
  const shared = new Map();
  let badgeTexture;
  const ready = typeof Image === 'undefined' ? Promise.resolve() : new Promise((resolve, reject) => {
    const image = new Image();
    badgeTexture = new T.Texture(image);
    badgeTexture.flipY = false;
    badgeTexture.colorSpace = T.SRGBColorSpace;
    badgeTexture.wrapS = badgeTexture.wrapT = T.RepeatWrapping;
    image.onload = () => { badgeTexture.needsUpdate = true; resolve(); };
    image.onerror = () => reject(new Error('无法解码 918 的原始徽章纹理'));
    image.src = window.SportBadgePNG;
  });

  function unpack(text) {
    return Uint8Array.from(atob(text), c => c.charCodeAt(0));
  }

  function geometry(id, group) {
    const [role, indexWidth, vertices, faces, uvs] = group;
    const key = id + '/' + role;
    if (!shared.has(key)) {
      const raw = unpack(vertices);
      const view = new DataView(raw.buffer);
      const n = raw.length / 8;
      const p = new Float32Array(n * 3), normal = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const at = i * 8;
        for (let k = 0; k < 3; k++) p[i*3+k] = view.getInt16(at+k*2, true) / 6400;
        let x = view.getInt8(at+6) / 127, y = view.getInt8(at+7) / 127;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) {
          const ox = x;
          x = (1-Math.abs(y)) * (ox >= 0 ? 1 : -1);
          y = (1-Math.abs(ox)) * (y >= 0 ? 1 : -1);
        }
        const inv = 1 / Math.hypot(x,y,z);
        normal.set([x*inv,y*inv,z*inv],i*3);
      }
      const bytes = unpack(faces);
      const I = indexWidth === 2 ? Uint16Array : Uint32Array;
      shared.set(key,{p,normal,indices:new I(bytes.buffer),uv:uvs?new Float32Array(unpack(uvs).buffer):null});
    }
    const {p,normal,indices,uv} = shared.get(key);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(p,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
    if(uv) geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    return geometry;
  }

  const finishes = {
    cabinRed: {color:0x512c26, roughness:.72},
    cabin:    {color:0x292c31, roughness:.8},
    metal:    {color:0x79818a, metalness:.71, roughness:.31},
    alloy:    {color:0xb9c3ca, metalness:.84, roughness:.24},
    rubber:   {color:0x232427, metalness:.02, roughness:.84},
    trim:     {color:0x292c31, metalness:.16, roughness:.47},
    carbon:   {color:0x22272a, metalness:.28, roughness:.37},
    rear:     {color:0xaf1021, emissive:0xa70819, emissiveIntensity:.28, metalness:.18, roughness:.21},
    head:     {color:0xb4c7cc, emissive:0xc2e4ff, emissiveIntensity:.15, metalness:.53, roughness:.17},
    amber:    {color:0xd08435, emissive:0xdf5917, emissiveIntensity:.12, roughness:.29},
    caliper:  {color:0xdaae42, metalness:.21, roughness:.34}
  };
  function material(id,role,paint) {
    let m;
    if(role==='paint') {
      m=new T.MeshPhysicalMaterial({color:paint,metalness:.52,roughness:.27,clearcoat:1,clearcoatRoughness:.13});
    } else if(role==='lens') {
      m=new T.MeshPhysicalMaterial({color:0xb3bec6,metalness:.10,roughness:.09,clearcoat:1,
        transparent:true,opacity:.139,depthWrite:false,side:T.DoubleSide});
    } else if(role==='glass') {
      m=new T.MeshPhysicalMaterial({color:0x637886,metalness:.13,roughness:.105,clearcoat:1,
        clearcoatRoughness:.055,transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide});
    } else if(role==='badge') {
      m=new T.MeshStandardMaterial({color:id==='porsche918'?0xffffff:0xffca39,map:id==='porsche918'?(badgeTexture||null):null,
        metalness:.42,roughness:.24});
    } else {
      m=new T.MeshStandardMaterial(finishes[role]);
      if(role==='caliper' && id==='porsche918') m.color.setHex(0x93c62d);
    }
    if(id==='ferrari458')m.side=T.DoubleSide;
    m.name=role;
    return m;
  }

  function addAccessories(car,id,accessory) {
    if(accessory!=='wing' && accessory!=='rally')return;
    const carbon=new T.MeshStandardMaterial({name:'accessoryCarbon',color:0x24292e,metalness:.42,roughness:.36});
    const metal=new T.MeshStandardMaterial({name:'accessoryAlloy',color:0x808b8d,metalness:.68,roughness:.29});
    const lens=new T.MeshStandardMaterial({name:'accessoryLight',color:0xf6f3db,emissive:0xffe9ad,emissiveIntensity:.38});
    function part(geo,mat,x,y,z){
      const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);car.add(mesh);return mesh;
    }
    if(accessory==='wing') {
      const z=id==='porsche918'?1.86:1.78, deck=id==='porsche918'?.77:.78;
      for(const x of [-.54,.54]){
        part(new T.BoxGeometry(.055,.35,.13),metal,x,deck+.115,z).rotation.x=.18;
      }
      part(new T.BoxGeometry(1.80,.062,.26),carbon,0,deck+.30,z+.035).rotation.x=-.09;
      for(const x of [-.89,.89])part(new T.BoxGeometry(.044,.15,.34),carbon,x,deck+.315,z+.045);
    }else{
      // Roof clamps follow the canopy and carry four forward-facing lamp pods.
      const roof=id==='porsche918'?1.13:1.144;
      for(const x of [-.40,.40])part(new T.BoxGeometry(.047,.115,.085),carbon,x,roof+.009,-.13);
      part(new T.BoxGeometry(1.05,.045,.064),metal,0,roof+.068,-.13);
      for(const x of [-.39,-.13,.13,.39]){
        const housing=part(new T.CylinderGeometry(.107,.093,.115,16),carbon,x,roof+.155,-.15);
        housing.rotation.x=Math.PI*.5;
        const light=part(new T.CylinderGeometry(.082,.082,.011,16),lens,x,roof+.155,-.216);
        light.rotation.x=Math.PI*.5;
      }
    }
  }

  function create(id,paint = defaults[id],accessory = 'stock') {
    if(!window.SportMeshData[id])throw new RangeError('Unknown sports model: '+id);
    const car=new T.Group();
    car.name=id;
    for(const group of window.SportMeshData[id]){
      const role=group[0], mesh=new T.Mesh(geometry(id,group),material(id,role,paint));
      mesh.name=role;
      mesh.userData.role=role;
      if(role==='glass')mesh.renderOrder=1;
      car.add(mesh);
    }
    addAccessories(car,id,accessory);
    return car;
  }
  return {create,ready};
})();
