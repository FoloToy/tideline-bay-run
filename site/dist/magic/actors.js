/* The Blender meshes use one indexed draw per joint. Palette attributes vary per vertex,
   so the chased metal, velvet, cornea and enamel can share a shader. */
(function (root) {
  "use strict";
  const T = root.THREE, TAU = Math.PI * 2;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const decoded = new Map();
  function library(name) {
    if (decoded.has(name)) return decoded.get(name);
    const [header, bytes] = root[name];
    const data = new DataView(bytes.buffer);
    let offset = 0;
    const library = {};
    for (const [name, list] of Object.entries(header)) {
      library[name] = list.map(part => {
        const geo = new T.BufferGeometry(), count = part.verts;
        const pos = new Float32Array(count * 3), norm = new Int8Array(count * 3);
        const dye = new Float32Array(count * 3), spec = new Uint8Array(count * 3);
        for (let i = 0; i < count; i++, offset += 15) for (let k = 0; k < 3; k++) {
          const j = i * 3 + k;
          pos[j] = data.getInt16(offset + 2*k, true) / 6500;
          norm[j] = data.getInt8(offset + 6 + k);
          dye[j] = (bytes[offset + 9 + k] / 255) ** 2.2;
          spec[j] = bytes[offset + 12 + k];
        }
        geo.setAttribute("position", new T.BufferAttribute(pos, 3));
        geo.setAttribute("normal", new T.BufferAttribute(norm, 3, true));
        geo.setAttribute("color", new T.BufferAttribute(dye, 3));
        geo.setAttribute("finish", new T.BufferAttribute(spec, 3, true));
        const faces = new Uint16Array(part.indices);
        for (let i = 0; i < faces.length; i++, offset += 2) faces[i] = data.getUint16(offset, true);
        geo.setIndex(new T.BufferAttribute(faces, 1));
        if (part.morphs) {
          // Sparse authoring format. Facial expressions and weight transfers.
          geo.morphTargetsRelative = true;
          geo.morphAttributes.position = Object.entries(part.morphs).map(([label,n]) => {
            const delta = new Float32Array(count*3);
            for (let i=0;i<n;i++,offset+=8) {
              const vertex = data.getUint16(offset,true);
              for (let k=0;k<3;k++) delta[3*vertex+k] = data.getInt16(offset+2+2*k,true)/30000;
            }
            const target = new T.BufferAttribute(delta,3);
            target.name = label;
            return target;
          });
        }
        if (part.comb) {
          const grain=new Float32Array(count*2),tangent=new Int8Array(count*3);
          for (let i=0;i<count;i++,offset+=7) {
            grain[2*i]=data.getInt16(offset,true)/8192;
            grain[2*i+1]=data.getInt16(offset+2,true)/8192;
            for(let k=0;k<3;k++) tangent[3*i+k]=data.getInt8(offset+4+k);
          }
          geo.setAttribute("grain",new T.BufferAttribute(grain,2));
          geo.setAttribute("comb",new T.BufferAttribute(tangent,3,true));
        }
        return { ...part, geo };
      });
    }
    if (offset !== bytes.length) throw new Error("Incomplete cast geometry: " + name);
    root[name] = null;
    decoded.set(name, library);
    return library;
  }


  const loader = new T.TextureLoader();
  const portraits = {Elara:loader.load('elara.webp'), Corin:loader.load('corin.webp')};
  for (const skin of Object.values(portraits)) skin.colorSpace=T.SRGBColorSpace;
  const couture = root.AcademyDye = {value:new T.Vector3()};

  // U follows the circumference of a lock, V its growth direction. Filter a
  // tile of individual fibres down to the pixel footprint in distant shots.
  function fibres() {
    const w=512,h=64,rgba=new Uint8Array(w*h*4);
    let seed=22935;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
    const roots=Array.from({length:w},()=>rand()+rand()-1);
    for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
      const y=TAU*j/h, u=i/w*TAU;
      const x=(w+i+2.03*Math.sin(y+u*3)+1.04*Math.cos(2*y-u*5)+.338*Math.sin(3*y+19*u))%w;
      const a=x|0, m=x-a;
      const fine=(1-m)*roots[a]+m*roots[(a+1)%w];
      const broad=.18*Math.cos(u*43+1.7*Math.sin(y+u*7))+.25*Math.cos(u*18-.69*Math.sin(2*y+u));
      const k=(j*w+i)*4;
      rgba[k]=Math.max(0,Math.min(255,128+119*fine+87*broad));
      rgba[k+1]=Math.max(0,Math.min(255,128+88*roots[(a+9)%w]+163*broad));
      rgba[k+2]=255;
      rgba[k+3]=255;
    }
    const map=new T.DataTexture(rgba,w,h);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.anisotropy=4;
    map.needsUpdate=true;
    return map;
  }
  const fibreMap=fibres();


  // Keep the velvet pile attached to each pattern piece. The two colour
  // channels carry dye variation and nap at different spatial frequencies.
  function pile() {
    const n=512, bytes=new Uint8Array(n*n*4);
    let seed=31;
    const cell=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/2147483648-1;
    const sum=new Float32Array(n*n), micro=new Float32Array(n*n);
    for (const [side,amp] of [[8,.16],[16,.2],[32,.31],[64,.38],[128,.36],[256,.35],[512,.21]]) {
      const v=Float32Array.from({length:side*side},cell), k=side-1;
      for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
        const fx=x*side/n, fy=y*side/n;
        const i=fx|0,j=fy|0,a=fx-i,b=fy-j;
        const ex=a*a*(3-2*a),ey=b*b*(3-2*b);
        const right=(i+1)&k,dn=((j+1)&k)*side;
        const l=(1-ex)*v[i+j*side]+ex*v[right+j*side];
        const r=(1-ex)*v[i+dn]+ex*v[right+dn];
        const q=(l*(1-ey)+r*ey)*amp;
        sum[x+y*n]+=q;
        if(side>=128) micro[x+y*n]+=q;
      }
    }
    const channel=a=>Math.max(0,Math.min(255,128+133*a));
    for (let i=0;i<n*n;i++){
      bytes[4*i]=channel(sum[i]);
      bytes[4*i+1]=channel(micro[i]+.41*cell());
      bytes[4*i+2]=channel(sum[(44399+i)%(n*n)]);
      bytes[4*i+3]=255;
    }
    const tex=new T.DataTexture(bytes,n,n);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.minFilter=T.LinearMipmapLinearFilter; tex.magFilter=T.LinearFilter;
    tex.generateMipmaps=true;tex.needsUpdate=true;
    return tex;
  }
  const velvetMap=pile();


  function portrait(first) {
    // Bind-space projection keeps eyelids and the mouth attached to the face
    // while the real eyeballs and both corneas move independently.
    return `
      vec3 pt=weave/.724;
      float eyeX=abs(pt.x);
      float lid=length((vec2(eyeX,pt.y)-vec2(.065,.265+.087*(eyeX-.065)))/vec2(.037,.0165));
      vec2 uv=pt.xy-vec2(0.,.247);
      ${first?"":"float dy=(pt.y-.138)/.051;uv.y+=.0041*exp(-dy*dy);"}
      vec2 coord=vec2(.5)+uv/.452;
      vec3 pigment=texture2D(complexion,coord).rgb;
      // Only freckles and fine skin detail get the extra contrast. Mip
      // filtering removes the difference naturally at duel distance.
      vec3 softFocus=texture2D(complexion,coord,1.72).rgb;
      float specks=(1.-smoothstep(.073,.119,abs(pt.y-.228)))*(1.-smoothstep(.089,.126,eyeX));
      float lightness=dot(pigment-softFocus,vec3(.31,.622,.068));
      pigment=max(vec3(.01),pigment+clamp(lightness,-.132,.027)*specks*${first?".893":".348"});
      // The painterly plate includes broad, warm pigment in the freckles.
      // Keep the contrast on the nose bridge and upper cheek, away from the lips.
      float cheeks=(1.-smoothstep(.072,.115,eyeX))*(1.-smoothstep(.015,.045,abs(pt.y-.219)));
      pigment*=1.-cheeks*vec3(.069,.1,.129)*${first?"1.":".18"};
      float mask=smoothstep(.061,.127,pt.z)*smoothstep(${first?".06,.119":".025,.082"},pt.y);
      mask*=smoothstep(.916,1.325,lid)*(1.-smoothstep(.346,.401,pt.y))*(1.-smoothstep(.119,.146,eyeX));
      mask*=skinEdge;
      // Bake contact only. Key, eye reflection and spell light stay dynamic.
      float visibility=clamp(enamel.z*(255./218.),0.,1.);
      vec3 contact=mix(vec3(.37,.25,.21),vec3(1.),visibility);
      vec2 mouth=vec2(pt.x,pt.y-${first?".145":".13"});
      float lip=length(mouth/vec2(.052,.017));
      float gloss=1.-smoothstep(.55,1.12,lip);
      float blush=length(vec2(eyeX-.089,pt.y-.214)/vec2(.057,.04));
      pigment*=1.+vec3(.038,-.108,-.121)*(1.-smoothstep(.13,1.14,blush));
      pigment*=mix(vec3(.96,1.,1.064),vec3(.871,1.077,1.16),gloss);
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment*contact,mask*.957);
      // Avoid a blue backlight at the lip seam and under the lashes.
      float cavity=1.-smoothstep(.15,.596,lip);
      diffuseColor.rgb*=1.-.034*cavity;
      // The rolled lip edges face into the mouth. Keep the blue stage light
      // off the wet line at their contact, including both smile corners.
      float corners=1.-smoothstep(.52,1.18,length((vec2(eyeX-.044,mouth.y-.005))/vec2(.014,.008)));
      float oral=max(corners,1.-smoothstep(.65,1.23,lip))*skinEdge*smoothstep(.075,.12,pt.z);
      float inside=1.-smoothstep(.001,.006,abs(enamel.x-.53));
      float lowerLip=1.-smoothstep(.3,1.1,length((mouth+vec2(.008,.008))/vec2(.024,.006)));
      // Small lid fold and contact shadow, attached to the eye socket.
      float underEye=exp(-pow(abs((eyeX-.065)/.033),2.));
      float browLine=pt.y-.286-.018*(eyeX-.065)+17.55*pow(abs(eyeX-.065),2.);
      float shadow=underEye*exp(-pow(abs(browLine/.0039),2.));
      diffuseColor.rgb*=1.-vec3(.392,.518,.471)*shadow*skinEdge;
      float lidRim=underEye*exp(-pow(abs((browLine+.0048)/.0036),2.));
      diffuseColor.rgb+=vec3(.022,.015,.01)*lidRim*skinEdge;
      luster=mix(enamel.z,.012,skinEdge);
    `;
  }

  // Approximate two displaced reflection lobes on the combed cylinders. The
  // cuticle tilt varies along the strand. Partial coverage fades into scalp.
  const glints=`
    vec3 tangent=direction-normal*dot(normal,direction);
    tangent*=inversesqrt(max(.001,dot(tangent,tangent)));
    vec3 hs=normalize(v+normalize(vec3(-.82,1.,.72)));
    vec3 hb=normalize(v+normalize(vec3(.91,.69,-.73)));
    float lightAtten=.16+.84*smoothstep(.08,.81,dot(normal,hs));
    float shift=noisePair.g*.179+noisePair.r*.083;
    // A shallow comb creates clusters of glints at varying distances
    // along the growth axis. Mip filters blend them back into the lock.
    float ribbon=1.+.36*noisePair.y-.137*noisePair.x;
    float ds=dot(tangent,hs)-.161+shift;
    float dt=dot(tangent,hs)+.21+shift;
    float db=dot(tangent,hb)-.03+shift;
    float primary=exp(-46.*ds*ds);
    float secondary=exp(-16.*dt*dt);
    float backlit=exp(-37.*db*db)*smoothstep(-.04,.84,dot(normal,hb));
    vec3 tint=sqrt(max(vec3(.00001),diffuseColor.rgb));
    vec3 silk=(.078*vec3(1.,.835,.712)*primary+.181*tint*secondary)*lightAtten*ribbon;
    silk+=vec3(.46,.59,.91)*(.121*backlit+.06*rim);
    silk*=.92-.815*smoothstep(.627,.718,enamel.x);
    float lit=smoothstep(.022,.36,tint.r);
    // Fine hairs gather surrounding light through the main lock.
    float loose=smoothstep(.546,.592,enamel.x)*coverage;
    float scatter=max(0.,dot(normal,vec3(-.47,.66,.58)));
    outgoingLight+=silk*coverage*lit*max(.23,.98+noisePair.x*.881);
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*(.637+.331*scatter)+silk*.44,loose*.524);
    outgoingLight+=vec3(.113,.082,.064)*tint*scatter*coverage;
    // The silver undercoat picks up cool reflected light from the sky.
    float silver=smoothstep(-.028,.029,tint.b-tint.r)*coverage;
    outgoingLight+=vec3(.043,.055,.076)*silver*max(.08,normal.y*.66+.31);
    // Multiple scattering warms the edges and brings up the roots in shadow.
    float copper=(coverage-silver)*(.86+.14*noisePair.x);
    outgoingLight+=vec3(.017,.008,.008)*copper*(.47+rim*.36);
    outgoingLight*=mix(vec3(1.),vec3(.792,.898,.959),copper);
  `;

  function cloth(colour, face=false, dye={value:new T.Vector3()}, combed=false) {
    const surface = new T.MeshStandardMaterial({vertexColors:true, roughness:1, metalness:1, envMapIntensity:.72, side:T.DoubleSide});
    surface.onBeforeCompile = program => {
      if(face) program.uniforms.complexion={value:portraits[face]};
      if(combed) program.uniforms.fibres={value:fibreMap};
      else program.uniforms.nap={value:velvetMap};
      program.uniforms.dye=dye;
      program.uniforms.houseDye={value:colour};
      const varying = "varying vec3 enamel; varying vec3 weave;\n"+(combed?"varying vec2 tuft;varying vec3 direction;\n":"");
      program.vertexShader=varying+"attribute vec3 finish;\n"+(combed?"attribute vec2 grain;attribute vec3 comb;\n":"")+
        program.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n enamel=finish;weave=position;"+
          (combed?"tuft=grain;direction=normalMatrix*comb;":""));
      if(combed) program.vertexShader=program.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        // Hair volume scatters light between adjacent fibres. Bias the
        // reflected normal toward the broad silhouette under the strand.
        vec3 groupNormal=normalize((position-vec3(.0,.028,-.013))*vec3(1.16,.83,1.));
        float alignment=dot(groupNormal,objectNormal);
        float outside=smoothstep(-.6,.89,alignment);
        objectNormal=normalize(mix(objectNormal,groupNormal,(.35+.124*outside)*smoothstep(-.65,-.13,alignment)));
      `);
      program.fragmentShader = varying+'uniform sampler2D complexion,fibres,nap;uniform vec3 houseDye,dye;\n' + program.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          float luster=enamel.z;
          float skinEdge=1.-smoothstep(.001,.006,abs(enamel.x-.62));
        ` + (face ? portrait(face==="Elara"):'')+(combed?`
          float coverage=smoothstep(.00001,.004,dot(direction,direction));
          vec2 noisePair=texture2D(fibres,tuft).rg*2.-1.;
          diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(.0028),vec3(.86));
          vec2 tuftB=texture2D(fibres,tuft*vec2(.403,.677)+vec2(.47,.572)).rg*2.-1.;
          noisePair+=tuftB*vec2(.41,.28);
          diffuseColor.rgb*=max(.365,1.+(.636*noisePair.x+.076*noisePair.y)*coverage);
          float fabric=0.,twill=0.,grainRough=0.;
        `:`
          diffuseColor.rgb *= enamel.z>.96 ? houseDye : vec3(1.);
          vec2 thread=vec2(dot(weave,vec3(286.,201.,193.)),dot(weave,vec3(-179.,312.,173.)));
          float twill=sin(thread.x)*cos(thread.y)*(1.-smoothstep(1.4,3.1,max(fwidth(thread.x),fwidth(thread.y))));
          float fabric=(1.-smoothstep(.1,.25,enamel.y))*(1.-smoothstep(.001,.01,enamel.z))*(1.-skinEdge);
          float peak=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
          float wool=fabric*(1.-smoothstep(.17,.26,peak))*smoothstep(.012,.057,peak);
          float dyed=smoothstep(.0001,.002,dot(dye,dye));
          float strip=max(diffuseColor.g,diffuseColor.b)/max(.0001,diffuseColor.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,dye*peak*1.42,wool*dyed*smoothstep(.4,.69,strip));
          vec3 pile=texture2D(nap,(weave.xy+weave.z*vec2(.729,.37))*1.256).rgb*2.-1.;
          vec3 fibres2=texture2D(nap,(weave.yz+weave.x*vec2(-.301,.671))*1.463).rgb*2.-1.;
          float pinch=.76*pile.x+.54*fibres2.b;
          float velvet=1.-smoothstep(.001,.011,abs(enamel.x-.61));
          float leather=1.-smoothstep(.001,.013,abs(enamel.x-.48));
          float threadInk=.058*twill+.281*pinch+.244*pile.y+.125*fibres2.g;
          diffuseColor.rgb *= max(.36,1.+threadInk*velvet+(.245*pinch+.185*pile.y)*leather+(.042*twill+.097*pile.y)*fabric);
          float grainRough=(.13*velvet+.118*leather)*pinch+.036*skinEdge*pile.y;
          diffuseColor.rgb *= 1.+.105*pile.y*skinEdge;
          diffuseColor.rgb+=vec3(.011,.006,.004)*skinEdge;
        `))
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=max(.14,enamel.x+grainRough+twill*.031*fabric"+(combed?"+.263":"")+");")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor=enamel.y;")
        .replace("#include <emissivemap_fragment>", `
          totalEmissiveRadiance+=diffuseColor.rgb*(luster>.96 ? .08 : luster*2.55);
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(.073,.087,.093)*skinEdge;
        `)
        .replace("#include <opaque_fragment>", `
          vec3 v=normalize(vViewPosition);
          float rim=pow(1.-clamp(dot(normal,v),0.,1.),3.);
        ` + (combed?glints:`
          vec3 edgeLight=mix(vec3(.35,.76,1.48),vec3(1.25,.63,.22),smoothstep(.09,.86,-normal.x));
          float reflectance=smoothstep(.003,.077,max(diffuseColor.r,diffuseColor.b));
          outgoingLight+=(.048+enamel.x*.132)*rim*edgeLight*smoothstep(-.58,.28,normal.y-.42*normal.x)*(1.-.692*skinEdge)*reflectance;
          outgoingLight+=diffuseColor.rgb*rim*fabric*.22;
          vec3 grazed=sqrt(max(diffuseColor.rgb,vec3(.0001)));
          float backscatter=pow(1.-clamp(dot(normal,v),0.,1.),2.);
          outgoingLight+=grazed*(.034+.132*backscatter)*velvet*max(0.,normal.y*.51+.63);
          outgoingLight+=grazed*leather*vec3(.067,.043,.029)*(.48+.52*max(0.,normal.y))*reflectance;
          outgoingLight+=grazed*skinEdge*vec3(.044,.024,.019)*max(0.,-normal.x);
        ` + (face ? `
          float fold=oral*smoothstep(.079,.45,rim);
          // Indirect light in the mouth picks up the red of the surrounding skin.
          outgoingLight.b=min(outgoingLight.b,mix(outgoingLight.b,outgoingLight.g*.914,oral));
          outgoingLight.g=min(outgoingLight.g,mix(outgoingLight.g,outgoingLight.r*.491,oral));
          vec3 contactLip=vec3(.074,.014,.012)+.073*diffuseColor.rgb;
          contactLip+=vec3(.059,.016,.012)*corners;
          outgoingLight=mix(outgoingLight,contactLip,.96*fold);
          // Tuck the rolled ends into the dimples, out of the rim light.
          float lipEnds=1.-smoothstep(.18,1.08,length(vec2((eyeX-.05)/.01,(mouth.y-.009)/.007)));
          outgoingLight*=1.-skinEdge*lipEnds*vec3(.201,.242,.245)*smoothstep(.102,.138,pt.z);
          outgoingLight=mix(outgoingLight,contactLip*.777,inside);
          outgoingLight+=vec3(.083,.055,.051)*lowerLip*skinEdge*(1.-fold)*smoothstep(.115,.165,pt.z);
          // Thin warm reflected light across the lower lid, fading at the canthi.
          float tear=pt.y-.253+.006*underEye-.032*(eyeX-.065);
          float tearLine=underEye*exp(-pow(abs(tear/.002),2.))*smoothstep(.133,.16,pt.z);
          outgoingLight+=vec3(.029,.019,.012)*tearLine*skinEdge;
          // Soft occlusion just below the lower lid. Keep it away from
          // the inner corner and feather it into the upper cheek.
          float basin=exp(-pow(abs((tear+.0041)/.0046),2.))*underEye*smoothstep(.112,.159,pt.z);
          outgoingLight*=1.-skinEdge*basin*vec3(.052,.09,.077);
        ` : ""))+"\n#include <opaque_fragment>");
      if(combed || face) {
        // A lash or flyaway can cover one sub-sample without crossing the pixel
        // centre. Sample *inside* the covered triangle, never extrapolate.
        const centroid=(source,stage)=>{
          for(const channel of ["color","normal"]) {
            const key=channel+"_pars_"+stage;
            source=source.replace("#include <"+key+">", T.ShaderChunk[key]);
          }
          return "#if __VERSION__ >= 300\n#define FIBRE_CENTROID centroid\n#else\n#define FIBRE_CENTROID\n#endif\n"+
            source.replace(/varying vec([234]) (vColor|vNormal|tuft|direction|enamel|weave);/g,"FIBRE_CENTROID varying vec$1 $2;");
        };
        program.vertexShader=centroid(program.vertexShader,"vertex");
        program.fragmentShader=centroid(program.fragmentShader,"fragment");
      }
    };
    surface.customProgramCacheKey = () => face?'academy-face-'+face:combed?'academy-comb-1':'academy-livery-3';
    return surface;
  }


  function seatWand(wiz) {
    // The common grip centre, at local x = -.77, coincides with the closed palm.
    wiz.wand.rotation.set(0, -Math.PI/2, 0);
    // Present the inlaid face of the disk. Roll about
    // the shaft in local space so the palm and casting point stay registered.
    if (wiz.human) wiz.wand.rotateX(1.12);
    if (wiz.human) wiz.wand.position.set(0,0,.77 * wiz.wand.scale.x);
    else wiz.wand.position.set(.027,.099,.219 + .77 * wiz.wand.scale.x);
  }
  function attach(wiz, wand) {
    wiz.wand = wand;
    wand.scale.setScalar(wiz.human ? .298 : .376);
    wiz.armPivot.add(wand);
    seatWand(wiz);
    wiz.charge.position.copy(wand.position);
    wiz.charge.position.z += 1.36 * wand.scale.x;
  }
  // The cuff follows the arm, while the gathered cloth inside the mantle
  // follows the coat. Share immutable skin weights across both players.
  function setSleeveWeights(geo) {
    if (geo.hasAttribute("skinWeight")) return;
    const p=geo.getAttribute("position"), ids=new Uint16Array(p.count*4), weights=new Float32Array(p.count*4);
    for (let i=0; i<p.count; ++i) {
      const distance=Math.hypot(p.getX(i),p.getY(i),p.getZ(i));
      const pinned=.87*(1-T.MathUtils.smoothstep(distance,.137,.339));
      ids[4*i+1]=1;
      weights[4*i]=pinned;
      weights[4*i+1]=1-pinned;
    }
    geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(ids,4));
    geo.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
  }
  function seatSleeve(mesh) {
    // Both bones pivot at the top of the arm, in their own parent's space.
    const shoulder=new T.Bone(), arm=new T.Bone();
    shoulder.position.copy(mesh.position);
    mesh.parent.add(shoulder);
    mesh.add(arm);
    shoulder.updateMatrixWorld(true);
    arm.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton([shoulder,arm]));
    mesh.frustumCulled=false;
  }

  function rig(file, name, house, receive = false, local=false) {
    const dye = {value:local?couture.value:new T.Vector3()};
    const group = new T.Group(), parts = {}, material = cloth(house,false,dye);
    const hair = portraits[name] ? cloth(house,false,undefined,true) : null;
    for (const part of library(file)[name]) {
      const sleeve=portraits[name] && (part.name==="free" || part.name==="sleeve");
      if (sleeve) setSleeveWeights(part.geo);
      const Garment=sleeve ? T.SkinnedMesh : T.Mesh;
      const mesh = parts[part.name] = new Garment(part.geo, part.comb ? hair : portraits[name] && part.name==="head" ? cloth(house,name) : material);
      mesh.name = part.name;
      mesh.castShadow = part.name!=="filaments" && part.name!=="wisps";
      mesh.receiveShadow = receive;
      mesh.position.fromArray(part.at);
      (parts[part.parent] || group).add(mesh);
    }
    if (portraits[name]) {
      group.updateMatrixWorld(true);
      seatSleeve(parts.free);
      seatSleeve(parts.sleeve);
    }
    return {group, parts, dye};
  }

  function build(world, name, isP1) {
    const human = name==="Elara" || name==="Corin";
    const house = new T.Color(isP1 ? 0xe86a4a : 0x57d99a);
    const {group, parts, dye} = rig(human ? "AcademyScholars" : "AcademyFigures", name, house, human,isP1);
    // The scholars' fingers curl around a sloping handle. Keeping this frame on
    // the hand lets the charge, wand and spell origin use precisely the same axis.
    const armPivot = human ? new T.Group() : parts.hand;
    if (human) {
      armPivot.rotation.x = -.42;
      parts.hand.add(armPivot);
    }
    const charge = new T.Sprite(new T.SpriteMaterial({ map:world.glowTex, color:0xffe49e,
      opacity:0, transparent:true, blending:T.AdditiveBlending, depthWrite:false }));
    armPivot.add(charge);
    const wiz = { name, human, group, parts, dye, charge, armPivot, isP1, sash:{material:{color:house}},
      pose:{ lift:0,lean:0,shake:0 }, chargeOn:false, rise:0, finish:null };
    attach(wiz, world.buildWandMesh(root.MagicCatalog.readWand({form:isP1?"reed":"crescent", wood:"walnut", core:isP1?"stupefy":"patronum"})));
    return wiz;
  }

  function scholarPose(wiz, show, t, breath, cast, energy, hit, strain, win, loss) {
    const p=wiz.parts, lift=show ? cast-.25 : cast;
    const swing=show ? 0 : cast, corin=wiz.name==="Corin";
    const follow=Math.sin(t*2.28-.64);
    // At duel distance each flyaway is a fraction of a pixel wide. Keep
    // the combed geometry and skip the two fine layers for the whole shot.
    // A fixed choice per scene avoids popping when render resolution adapts.
    if(p.wisps) p.wisps.visible=show;
    if(p.filaments) p.filaments.visible=show;
    // The planted boot anchors a weight shift through both knees.
    const brace=show?0:Math.min(1,.173+.827*(wiz.stride||0));
    const step=p.boots.morphTargetInfluences, shape=p.boots.morphTargetDictionary;
    step[shape.Brace]=brace;
    p.cape.morphTargetInfluences[p.cape.morphTargetDictionary.Stride]=brace;
    step[shape.Step]=show?0:Math.sin(Math.PI*(wiz.stride||0))**2;
    p.coat.position.set((corin?-.021:-.057)+.023*brace,1.749+.004*breath-.08*brace-.018*loss-.019*hit,.127*brace);
    p.coat.rotation.set((show?.012:.045)+.007*breath+.164*swing-.109*energy-.211*hit+.118*loss,
      (show?(corin?.112:.176):-.15)+.27*swing+.017*breath-.08*energy-.146*hit, (show?(corin?-.021:.089):-.025)-.037*swing+.077*hit-.32*strain);
    p.head.rotation.set((show?(corin?.134:.126):.045)+.012*Math.sin(t*1.96)-.056*swing+.148*loss-.105*win-.084*hit,
      (show ? (corin?-.303:-.364)+.042*Math.sin(t*.89) : .239)-.115*swing+.067*energy,
      (corin?.031:-.083)+.012*breath-.085*hit);
    // The presenter lowers the wand as it crosses the cheek in a turn.
    // Use the actual angle so dragging, keyboard turns and automated tours agree.
    const turn=wiz.group.rotation.y;
    const pass=show ? T.MathUtils.smoothstep(Math.cos(turn+.72),.634,.966)
                    * (1-.246*T.MathUtils.smoothstep(Math.cos(turn+1.106),.486,.866)) : 0;
    p.free.rotation.set((show?(corin?.079:.167):.045)+breath*.021+.424*swing-.126*energy-.32*win-.53*hit,
      (corin?-.074:.054)-.12*energy+.17*swing, (show?(corin?-.026:-.062):-.082)-.392*lift-.15*energy+.048*loss-.31*hit);
    p.wrist.rotation.set((show?(corin?-.347:-.193):-.32)+.033*follow-.39*energy+.102*swing-.18*hit,
      (corin?-.02:.034)+.16*lift-.17*hit, (show?(corin?.001:.083):.083)-.11*energy-.151*swing);
    p.sleeve.rotation.set((show?(corin?-.12:-.118):.073)-.186*energy-.36*lift-.278*swing-.449*win+.257*loss+.125*hit+.017*breath+.235*pass,
      (show?-.088:.201)+.177*swing-.112*energy, -.026-.122*energy+.102*hit);
    p.elbow.rotation.set((show?(corin?-.059:-.088):.033)+.019*follow-.196*energy+.241*swing-.23*win+.085*loss+.394*pass,
      (show?-.016:.135)+.114*swing, -.025+.052*hit);
    p.hand.rotation.set((show?-.31:.143)+.012*breath+.474*swing-.083*energy-.095*win+.117*loss+.345*pass,
      (show?-.092:.128)+.051*swing, (show?-.064:-.033)-.049*lift+.115*hit+strain);
    // Settle the elbow nearer the waist when turning into profile.
    // The forearm folds back up, keeping the crown inside the portrait.
    if (show) {
      const tuck=T.MathUtils.smoothstep(Math.cos(turn-1.257),.557,.93);
      p.sleeve.rotation.x+=.398*tuck;
      p.elbow.rotation.x-=.421*tuck;
      p.hand.rotation.x-=.066*tuck;
      const fold=T.MathUtils.smoothstep(Math.cos(turn+1.708),.477,.911);
      p.sleeve.rotation.x+=.736*fold;
      p.elbow.rotation.x-=.473*fold;
      p.hand.rotation.x-=.118*fold;
    }
    // The lower coat shares its pivot with the bodice. Follow the hips
    // during a lunge, leaving a small delayed movement in the train.
    p.cape.rotation.set(.019+.013*follow-.73*p.coat.rotation.x-.055*lift+.032*wiz.inertia+.022*energy+.117*hit,
      -.55*p.coat.rotation.y+.011*Math.cos(t*1.08)-.044*lift+.079*hit, -.89*p.coat.rotation.z+.013*breath-.023*hit);
    p.tendrils.rotation.set(.023*follow+.034*lift-.127*hit+.049*energy,
      .021*Math.cos(t*1.21)+.055*lift-.024*energy, -.023*breath+.08*hit+.048*(lift-wiz.inertia));
    if (!show) {
      const side=wiz.isP1?1:-1;
      wiz.group.rotation.set(-.074*hit, side*(.965-.27*win), -side*.063*hit, "YXZ");
      if (wiz.won) wiz.group.position.y=.36+.084*Math.sin(Math.PI*win);
    }
  }


  const undyed=new T.Vector3();
  function animate(world, wiz, dt, show = false) {
    wiz.dye.value=wiz.isP1?couture.value:undyed;
    const p = wiz.parts, k = wiz.pose;
    const calm = reduced.matches;
    const t = (calm ? 0 : world.time) + (wiz.isP1 ? 0 : 2.732);
    const breath = calm ? 0 : Math.sin(t*2.28);
    const charge = wiz.chargeOn || wiz.drawing;
    wiz.inertia=(wiz.inertia||0)+((k.lift||0)-.83*(k.kick||0)-(wiz.inertia||0))*(1-Math.exp(-dt*6));
    const transfer=Math.min(1,Math.max(0,(k.lift||0)*1.39));
    wiz.stride=show?0:(wiz.stride||0)+(transfer-(wiz.stride||0))*(1-Math.exp(-dt*(transfer>wiz.stride?19:8)));
    wiz.rise += (Number(!!charge)-wiz.rise)*(1-Math.exp(-dt*14));
    const energy = wiz.rise;
    const hit = (k.kick || 0)*(calm?.25:1);
    const strain = calm ? 0 : (k.shake || 0)*Math.sin(21*t);
    const age = world.time-world.previewAt;
    const flourish = !calm && age>0 && age<.84 ? Math.sin(Math.PI*age/.84)**2 : 0;
    const cast = show ? .25+.63*flourish : k.lift;
    const lean = k.lean || 0;
    const ending = wiz.finish === null ? 0 : Math.min(1, (world.time-wiz.finish)/.54);
    const win = wiz.won ? ending*ending*(3-2*ending) : 0, loss = wiz.won ? 0 : ending;
    // Blink with a quick lid closure and slower release.
    const tick = (t+1.886)%4.65;
    const blink = calm ? 0 : Math.exp(-Math.pow((tick-2.6)/(tick<2.6?.037:.067),2));
    if (wiz.human) {
      scholarPose(wiz,show,t,breath,cast,energy,hit,strain,win,loss);
      const morph = p.head.morphTargetInfluences, keys = p.head.morphTargetDictionary;
      // Hold a fixation between quick looks. The eyes lead a slight nod
      // and the cheek lift settles after the gaze returns to the viewer.
      const beat = t%9.3;
      const pulse = (start, hold, fade) => T.MathUtils.smoothstep(beat,start,start+fade) -
        T.MathUtils.smoothstep(beat,start+hold,start+hold+fade);
      const dart = calm ? 0 : pulse(2.16,.61,.106) - .71*pulse(5.36,.82,.128);
      const greet = calm ? 0 : pulse(2.781,1.27,.62) + .48*pulse(6.112,1.73,.67);
      const front = show ? wiz.group.rotation.y - (wiz.name==='Corin'?.191:.188) : 0;
      const track = -.415*Math.sin(front)*T.MathUtils.smoothstep(Math.cos(front),.61,.978);
      morph[keys.Blink] = Math.min(1, blink + .25*hit + .22*loss + .07*energy + (show?.009+.036*greet:.026));
      morph[keys.Smile] = show ? (wiz.name==='Elara'?.401:.319)+.037*breath+.288*greet+.235*flourish : .018+.82*win;
      // Rotating the cornea within a fixed socket preserves the aperture of the lids.
      const look=show ? -.008+track+.092*dart+.252*flourish : .213-.107*energy;
      const down=show ? .022+.116*flourish+.046*Math.abs(dart)+.008*breath : .034+.14*energy;
      if (show) {
        p.head.rotation.x+=.029*greet;
        p.head.rotation.y+=.037*(calm?0:pulse(2.24,.415,.22)-.61*pulse(5.43,.66,.21));
      }
      p.head.rotation.y+=.139*flourish*Number(show);
      p.head.rotation.x+=.049*flourish*Number(show);
      p.eyeL.rotation.set(down,look+.022,0,"YXZ");
      p.eyeR.rotation.set(down,look-.022,0,"YXZ");
    } else {
      p.eyeL.scale.y = p.eyeR.scale.y = Math.max(.076, 1-.923*blink - .3*loss - .3*hit);
      const nod = Math.sin(t*1.76)*.018;
      p.coat.rotation.set(-Math.abs(lean)*.35 + .105*cast - .12*energy + .19*loss + breath*.015, -.16+cast*.20+.042*breath, -.04+.085*hit-.29*strain);
      p.coat.position.y = .82 + .012*breath - .04*energy - .064*loss;
      p.head.rotation.set(-.055 + nod - .095*cast + .203*loss - .108*win - hit*.21,
        (show ? -.08+.05*Math.sin(t*1.05) : .38)-cast*.121+energy*.14, -.056+.031*breath - .13*hit);
      p.hat.rotation.x = -.028 + .018*breath + .13*hit - .034*cast;
      p.hat.rotation.z = Math.cos(t*2.29)*.016;
      p.free.rotation.set(.18+breath*.058+cast*.39-energy*.32-win*.6, .088, -.23-cast*.41-energy*.25+loss*.21);
      p.sleeve.rotation.set(-.127-.244*cast-.12*energy-.52*win+.27*loss+breath*.042, .05-energy*.25, -.038-.226*energy+.135*hit);
      p.hand.rotation.set((show?-.415:-.061) + breath*.057 - cast*.143 - energy*.42 - win*.58+.285*loss,
        show?.48:.071+cast*.11, -.052-.045*cast+hit*.27+strain);
      p.cape.rotation.set(.046+.031*Math.sin(t*2.23-.33)+.156*cast+.036*energy+.149*hit, .055*Math.cos(t*1.08),breath*.017+.023*hit);
      if (p.tail) p.tail.rotation.set(.041*Math.cos(t*2.1)+cast*.135, .146*Math.sin(t*1.78)-cast*.19,.034*Math.cos(t*1.7));
      if (!show) {
        // Turn three quarters into the lane, leaving both eyes readable from the gallery.
        const side = wiz.isP1 ? 1 : -1;
        wiz.group.rotation.set(-hit*.14+cast*.04, side*(1.01+.073*cast-.074*energy-.31*win), -side*.064*hit, "YXZ");
        if (wiz.won) wiz.group.position.y=.36+.14*Math.sin(Math.PI*win);
      }
    }
    wiz.charge.material.opacity = (show?.62:0)+.79*energy+.142*energy*Math.sin(t*6.7);
    wiz.charge.scale.setScalar((show?.54:.4)+.43*energy+.05*Math.sin(t*5.09));
  }
  root.AcademyActors = { build, attach, seatWand, animate, rig };
})(window);
