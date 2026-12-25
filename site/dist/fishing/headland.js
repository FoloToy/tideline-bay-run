/* Leeward side of the island. Shared, static terrain and one flock with
 * independently hinged wings. Only visible at the open shoreline. */
window.makeHeadland=function(scene){
  const T=window.THREE,root=new T.Group(),pts=[],col=[];
  scene.add(root);
  const tone=new T.Color();
  const tri=(a,b,c,hue,k=1)=>{
    tone.set(hue).multiplyScalar(k);
    pts.push(...a,...b,...c);
    for(let i=0;i<3;i++)col.push(tone.r,tone.g,tone.b);
  };
  const quad=(a,b,c,d,color,k)=>{tri(a,b,c,color,k);tri(c,d,a,color,k);};
  const rand=n=>{const t=4375.291*Math.sin(n*71.9);return t-Math.floor(t);};
  function ridge(x,z,w,h,tint,seed){
    let last;
    for(let i=0;i<=180;i++){
      const u=i/180,peak=Math.sin(Math.PI*u);
      const top=h*peak**.64*(.55+.15*Math.cos(u*10+seed)+.133*Math.cos(u*22)+.068*Math.sin(u*56)+.069*rand(i));
      const a=x+w*(u-.5),b=z+w*(.016*Math.sin(u*15)+.006*rand(i+22));
      const row=[[a,top,b],[a,top*(.68+.2*rand(i)),b+w*.039],[a,top*.16,b+w*.06],[a,-3,b+w*.061]];
      if(last)for(let j=0;j<3;j++)quad(last[j],row[j],row[j+1],last[j+1],tint[j],.98+rand(i+seed)*.049);
      last=row;
    }
  }
  ridge(-246,-317,473,64,[0x7d9fbc,0x7699b9,0x91b0cb],35);
  ridge(294,-404,495,44,[0xa1b7c8,0x98b1c8,0xa8bece],27);
  ridge(-148,-151,214,36,[0x416878,0x415f76,0x7692a2],1);
  ridge(208,-153,201,26,[0x657a85,0x627b8e,0x8da1ad],5);
  ridge(-89,-102,72,12,[0x294a43,0x364757,0x576f76],13);
  // Lighthouse with a gallery, alternating painted bands and a lantern.
  function drum(x,y,z,r1,r2,h,paint){
    const p=(i,r,Y)=>[x+r*Math.cos(i*Math.PI/8),Y,z+r*Math.sin(i*Math.PI/8)];
    for(let i=0;i<16;i++)quad(p(i,r1,y),p(i+1,r1,y),p(i+1,r2,y+h),p(i,r2,y+h),paint,.76+.37*Math.cos((i-.8)*Math.PI/8));
  }
  for(let i=0;i<6;i++)drum(-79,3+i*1.68,-99,1.9-i*.12,1.78-i*.12,1.7,i%2?0xdeece8:0xc45142);
  drum(-79,13,-99,1.75,1.75,.55,0x24394b);
  drum(-79,13.55,-99,1.13,1.13,1.41,0xffdaa0);
  drum(-79,14.96,-99,1.56,.04,1.18,0x973c37);
  for(const [x,z,k] of [[48,-89,.85],[54,-115,.55],[-43,-136,.56]]){
    tri([x,.61,z],[x,11*k,z],[x-4*k,1.34,z],0xffefd6);
    tri([x+.25,.8,z],[x+.25,9.5*k,z],[x+2.7*k,1.17,z],0xfbfaff);
    quad([x-3.8*k,.83,z],[x+3.4*k,.83,z],[x+2.3*k,-.06,z],[x-2.4*k,-.06,z],0x333e4a);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
  const rockFace=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  rockFace.onBeforeCompile=s=>{
    s.vertexShader="varying vec3 cliff;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ncliff=position;");
    s.fragmentShader=`
      varying vec3 cliff;
      float grain(vec2 p){vec3 k=fract(vec3(p.xyx)*.107);k+=dot(k,k.yzx+31.2);return fract((k.x+k.y)*k.z);}
      float cliffNoise(vec2 p){
        vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+vec2(1,1)),f.x),f.y);
      }
    `+s.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      if(cliff.z< -112. || (cliff.x< -50. && cliff.z< -100.)) {
        vec2 p=vec2(cliff.x+.23*cliff.y,cliff.y+cliff.z*.48);
        float gullies=cliffNoise(p*vec2(.36,.1));
        float rock=cliffNoise(p*.84+gullies*3.)*.45+cliffNoise(p*1.6)*.3+cliffNoise(p*4.)*.25;
        float forest=smoothstep(.33,.66,rock+.21*gullies-.095);
        float along=smoothstep(0.,12.,cliff.y);
        diffuseColor.rgb*=.64+.44*rock+.18*gullies;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.52,.36),forest*along);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.69,.80),.42*(1.-along)+.32*smoothstep(130.,360.,-cliff.z));
      }
    `);
  };
  root.add(new T.Mesh(geo,rockFace));
  const wings=new T.BufferGeometry();
  wings.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.42,.21,-.1,.71,.115,.124,.42,.21,-.1,1,.04,.3,.71,.115,.124,0,0,0,.71,.115,.124,0,-.09,.15],3));
  const birds=new T.InstancedMesh(wings,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x304a60,fog:false}),14);
  birds.frustumCulled=false;root.add(birds);
  const pivot=new T.Object3D();
  return (time,enabled)=>{
    root.visible=enabled;if(!enabled)return;
    const t=window.MotionFilm?.reduced?0:time;
    for(let i=0;i<7;i++)for(let j=0;j<2;j++){
      const u=t+i*5.7;
      pivot.position.set(76*Math.sin(.039*t-.48+i*.097),11+4*rand(i)+Math.cos(.51*u)*1.2,-52-rand(i+16)*28);
      pivot.scale.set(j?1:-1,1,1);
      pivot.rotation.set(0,.55,Math.cos(u*.8)*.154+(j?1:-1)*(.06+.39*Math.sin(5.3*u)*Math.max(0,Math.sin(u))));
      pivot.updateMatrix();birds.setMatrixAt(i*2+j,pivot.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;
  };
};
