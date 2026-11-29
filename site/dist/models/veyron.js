/*
 * Geometry from Bugatti Veyron 16.4 by Abdul.Hannan (CC BY 4.0).
 * https://sketchfab.com/3d-models/bugatti-veyron-164-f5e9b76a11604276aacd468c8332f4ea
 * https://creativecommons.org/licenses/by/4.0/
 */
(function () {
  'use strict';
  let decoded;
  function bytes(base64) {
    const text=atob(base64),out=new Uint8Array(text.length);
    for(let i=0;i<out.length;i++)out[i]=text.charCodeAt(i);
    return out;
  }
  function integerStream(data,visit,count){
    let offset=0;
    for(let i=0;i<count;i++){
      let value=0,shift=0,octet;
      do{if(offset>=data.length)throw Error('Incomplete Veyron mesh');octet=data[offset++];value+=(octet&127)*2**shift;shift+=7;}while(octet&128);
      visit(i,(value&1)?-(value+1)/2:value/2);
    }
  }
  function geometry(){
    if(decoded)return decoded;
    decoded=new Map();
    for(const [name,[vertices,indexCount,v64,n64,i64,uv64]] of Object.entries(window.VeyronGeometry)){
      const p=new Float32Array(vertices*3),n=new Float32Array(vertices*3);
      const idx=vertices>65535?new Uint32Array(indexCount):new Uint16Array(indexCount),last=[0,0,0];
      integerStream(bytes(v64),(i,d)=>{const axis=i%3;last[axis]+=d;p[i]=last[axis]/8192;},p.length);
      const oct=new Int8Array(bytes(n64).buffer);
      for(let v=0;v<vertices;v++){
        let x=oct[v*2]/127,y=oct[v*2+1]/127,z=1-Math.abs(x)-Math.abs(y);
        if(z<0){const x0=x;x=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(x0))*(y<0?-1:1);}
        const length=Math.hypot(x,y,z)||1;n[v*3]=x/length;n[v*3+1]=y/length;n[v*3+2]=z/length;
      }
      let prev=0;integerStream(bytes(i64),(i,d)=>{prev+=d;idx[i]=prev;},indexCount);
      const uv=uv64?new Uint16Array(bytes(uv64).buffer):null;
      decoded.set(name,{p,n,idx,uv});
    }
    return decoded;
  }
  const palette={
    secondary:'#182a40',black:'#20252b',tire:'#202125',mesh:'#172028',rim:'#919ba8',projector:'#9dc4d9',reflector:'#3b4e61',
    steel:'#8e9296',silver:'#b5bdc4',chrome:'#d4dae2',rotor:'#454b51',caliper:'#b53e29',
    glass:'#243c50',lens:'#d9f4ff',lamp:'#dcefff',redlens:'#b81324',red:'#ff493e',badge:'#b91d2a',plate:'#263843'
  };
  function surface(T,name,paint,env){
    const primary=name==='primary',secondary=name==='secondary'||name==='wingPaint';
    const color=primary?paint:secondary?palette.secondary:palette[name];
    const opts={color:color||'#626c75',side:T.DoubleSide};
    if(env)opts.envMap=env;
    if((name==='badge'||name==='plate')&&window.VeyronTextures){
      const [w,h,packed]=window.VeyronTextures[name],pixels=new Uint8Array(w*h*4),data=bytes(packed);
      for(let i=0,k=0;i<data.length;i+=4){const count=data[i]+1;for(let j=0;j<count;j++){pixels[k++]=data[i+1];pixels[k++]=data[i+2];pixels[k++]=data[i+3];pixels[k++]=255;}}
      const texture=new T.DataTexture(pixels,w,h,T.RGBAFormat);
      texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
      texture.generateMipmaps=true;texture.needsUpdate=true;opts.map=texture;opts.color='#ffffff';
      const m=new T.MeshStandardMaterial({...opts,metalness:.09,roughness:.39});
      m.addEventListener('dispose',()=>texture.dispose());return m;
    }
    if(primary||secondary)return new T.MeshPhysicalMaterial({...opts,metalness:.53,roughness:.25,clearcoat:1,clearcoatRoughness:.105});
    if(name==='glass')return new T.MeshPhysicalMaterial({...opts,side:T.FrontSide,metalness:.34,roughness:.205,clearcoat:.78,clearcoatRoughness:.14,envMapIntensity:.72});
    if(name==='mesh')return new T.MeshStandardMaterial({...opts,metalness:.19,roughness:.70,envMapIntensity:.25});
    if(name==='rim')return new T.MeshStandardMaterial({...opts,metalness:.62,roughness:.34,envMapIntensity:.65});
    if(name==='reflector')return new T.MeshStandardMaterial({...opts,metalness:.43,roughness:.36,envMapIntensity:.5});
    if(name==='projector')return new T.MeshPhysicalMaterial({...opts,metalness:.20,roughness:.17,clearcoat:.72,envMapIntensity:.55,emissive:'#8ebbd8',emissiveIntensity:.16});
    if(name==='lens'||name==='redlens')return new T.MeshPhysicalMaterial({...opts,metalness:.05,roughness:.17,clearcoat:.52,
      transparent:true,opacity:name==='lens'?.075:.30,envMapIntensity:.35,depthWrite:false});
    if(name==='lamp'||name==='red')return new T.MeshStandardMaterial({...opts,metalness:.33,roughness:.22,emissive:color,emissiveIntensity:name==='lamp'?.16:.30});
    const metal=['chrome','steel','silver','rotor','mesh'].includes(name);
    return new T.MeshStandardMaterial({...opts,metalness:metal?.80:.08,roughness:name==='chrome'?.24:name==='tire'?.91:metal?.38:.56});
  }
  // Opaque radiator surfaces sit behind the open lattice of the original mesh.
  // Each strip follows the measured top and bottom edges of its intake.
  const intakeStrips=[[-0.162,0.3,-2.353,-0.162,0.474,-2.305,-0.146,0.229,-2.358,-0.146,0.52,-2.279,-0.13,0.218,-2.357,-0.13,0.543,-2.263,-0.113,0.221,-2.357,-0.113,0.557,-2.252,-0.097,0.218,-2.357,-0.097,0.567,-2.243,-0.081,0.218,-2.357,-0.081,0.572,-2.239,-0.065,0.218,-2.357,-0.065,0.581,-2.232,-0.049,0.221,-2.357,-0.049,0.584,-2.228,-0.033,0.217,-2.357,-0.033,0.587,-2.226,-0.016,0.217,-2.357,-0.016,0.589,-2.224,0,0.218,-2.357,0,0.589,-2.224,0.016,0.219,-2.357,0.016,0.589,-2.224,0.032,0.217,-2.357,0.032,0.586,-2.227,0.048,0.218,-2.357,0.048,0.583,-2.23,0.065,0.218,-2.357,0.065,0.58,-2.232,0.081,0.219,-2.357,0.081,0.574,-2.238,0.097,0.218,-2.357,0.097,0.566,-2.245,0.113,0.218,-2.357,0.113,0.559,-2.251,0.129,0.221,-2.357,0.129,0.541,-2.264,0.146,0.229,-2.358,0.146,0.52,-2.278,0.162,0.296,-2.353,0.162,0.475,-2.304],[-0.871,0.236,-2.001,-0.871,0.328,-1.985,-0.843,0.217,-2.018,-0.843,0.37,-1.991,-0.815,0.205,-2.029,-0.815,0.389,-2.002,-0.787,0.202,-2.047,-0.787,0.392,-2.014,-0.759,0.199,-2.062,-0.759,0.395,-2.025,-0.731,0.196,-2.076,-0.731,0.399,-2.038,-0.703,0.193,-2.092,-0.703,0.403,-2.058,-0.675,0.192,-2.106,-0.675,0.404,-2.072,-0.647,0.191,-2.121,-0.647,0.405,-2.084,-0.619,0.19,-2.135,-0.619,0.407,-2.096,-0.591,0.19,-2.15,-0.591,0.408,-2.108,-0.563,0.189,-2.163,-0.563,0.409,-2.121,-0.535,0.189,-2.174,-0.535,0.41,-2.134,-0.508,0.189,-2.186,-0.508,0.411,-2.159,-0.48,0.189,-2.199,-0.48,0.412,-2.174,-0.452,0.189,-2.212,-0.452,0.412,-2.188,-0.424,0.19,-2.225,-0.424,0.413,-2.202,-0.396,0.19,-2.238,-0.396,0.413,-2.218,-0.368,0.19,-2.252,-0.368,0.414,-2.23,-0.34,0.197,-2.271,-0.34,0.413,-2.234,-0.312,0.218,-2.278,-0.312,0.368,-2.254],[0.312,0.218,-2.278,0.312,0.368,-2.254,0.34,0.197,-2.271,0.34,0.413,-2.234,0.368,0.19,-2.252,0.368,0.414,-2.23,0.396,0.19,-2.238,0.396,0.413,-2.218,0.424,0.19,-2.225,0.424,0.413,-2.202,0.452,0.189,-2.212,0.452,0.412,-2.188,0.48,0.189,-2.199,0.48,0.412,-2.174,0.508,0.189,-2.186,0.508,0.411,-2.159,0.535,0.189,-2.174,0.535,0.41,-2.134,0.563,0.189,-2.163,0.563,0.409,-2.121,0.591,0.19,-2.15,0.591,0.408,-2.108,0.619,0.19,-2.135,0.619,0.407,-2.096,0.647,0.191,-2.121,0.647,0.405,-2.084,0.675,0.192,-2.106,0.675,0.404,-2.072,0.703,0.193,-2.092,0.703,0.403,-2.058,0.731,0.196,-2.076,0.731,0.399,-2.038,0.759,0.199,-2.062,0.759,0.395,-2.025,0.787,0.202,-2.047,0.787,0.392,-2.014,0.815,0.205,-2.029,0.815,0.389,-2.002,0.843,0.217,-2.018,0.843,0.37,-1.991,0.871,0.236,-2.001,0.871,0.328,-1.985]];
  function intakeBacking(T,root){
    const positions=[],indices=[];
    for(const strip of intakeStrips){
      const offset=positions.length/3;
      positions.push(...strip);
      for(let i=0;i<strip.length/3-2;i+=2)
        indices.push(offset+i,offset+i+1,offset+i+2,offset+i+2,offset+i+1,offset+i+3);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);
    root.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:0x0e1419,side:T.DoubleSide,toneMapped:false})));
  }
  function accessory(T,root,kit,env){
    function element(name,geo,color,x,y,z){
      const material=new T.MeshStandardMaterial({color,metalness:.48,roughness:.32,envMap:env||null});
      const m=new T.Mesh(geo,material);m.name=name;m.position.set(x,y,z);root.add(m);return m;
    }
    if(kit==='wing'){
      // Raise the Veyron author's original movable rear wing as it would deploy on track.
      const wing=root.children.find(x=>x.name==='wingPaint');
      if(!wing)return;
      wing.position.y=.21;
      const b=new T.Box3().setFromObject(wing),c=b.getCenter(new T.Vector3());
      for(const s of [-1,1])element('翼柱',new T.CylinderGeometry(.022,.027,.22,10),'#626c75',s*.41,c.y-.124,c.z);
    }
    if(kit==='rally'){
      element('拉力灯架',new T.BoxGeometry(.93,.042,.063),'#22282c',0,1.37,-.03);
      for(const s of [-1,1])element('灯架座',new T.BoxGeometry(.052,.092,.12),'#202329',s*.33,1.32,-.01);
      for(const x of [-.358,-.12,.12,.358]){
        const body=element('灯壳',new T.CylinderGeometry(.092,.089,.085,20),'#262b31',x,1.436,-.034);body.rotation.x=Math.PI/2;
        const lens=element('灯面',new T.CylinderGeometry(.077,.077,.009,20),'#ffebb4',x,1.436,-.081);lens.rotation.x=Math.PI/2;
        lens.material.emissive.setHex(0xffe5b5);lens.material.emissiveIntensity=.22;
      }
    }
  }
  function create(paint='#23c9cf',kit='stock',env=null){
    const T=window.THREE,group=new T.Group();
    group.name='Bugatti Veyron 16.4 · Abdul.Hannan';
    group.userData.source='https://sketchfab.com/3d-models/bugatti-veyron-164-f5e9b76a11604276aacd468c8332f4ea';
    for(const [name,part] of geometry()){
      const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(part.p,3));
      if(part.uv)g.setAttribute('uv',new T.BufferAttribute(part.uv,2,true));
      g.setAttribute('normal',new T.BufferAttribute(part.n,3));g.setIndex(new T.BufferAttribute(part.idx,1));g.computeBoundingSphere();
      const mesh=new T.Mesh(g,surface(T,name,paint,env));mesh.name=name;
      mesh.castShadow=!mesh.material.transparent;mesh.receiveShadow=true;group.add(mesh);
    }
    intakeBacking(T,group);accessory(T,group,kit,env);return group;
  }
  window.VeyronMesh={create};
})();
