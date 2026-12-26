/* Morrow • the observatory's letter carrier. Original rig, one UV atlas.
   The shoulder leads the wrist. The long primaries trail both joints. */
(function (root) {
  "use strict";
  const T = root.THREE, {sin, cos, max, min, abs, PI} = Math;
  const ease = t => (t = min(1, max(0, t)), t*t*(3-2*t));
  function bend(x, y, z, s, beat, reach, closed) {
    const span = abs(x), wrist = ease((span - .67) / 1.87);
    if (closed) {
      const a = .55*span - .64*z;
      const along = ease((span + abs(z)*.88)/3.34);
      const radius = .162+.258*ease(span*.85)+.038*cos(3*z) - .228*along;
      return [s*(radius - .125*z*z + .67*y),
        .058 - .331*span + .18*z,
        .457 + .44*z - .24*a - .279*along + .043*y];
    }
    const flap = beat*(.762+.124*wrist) - reach*wrist*.298;
    z *= 1.48;
    const bank = .69 + .184*reach - .18*beat + .161*wrist;
    const h = y*cos(bank)-z*sin(bank);
    const l = span*(1.259 - .128*reach*wrist);
    return [s*(l*cos(flap)-h*sin(flap)),
      l*sin(flap)+h*cos(flap)+.145*sin(span*1.99),
      z*cos(bank)+y*sin(bank)-wrist*reach*.325+.097*beat*span];
  }

  function build(env) {
    const atlas = new T.TextureLoader().load('plumage.webp');
    atlas.colorSpace = T.SRGBColorSpace;
    atlas.anisotropy = 4;
    const [origins, parents, sections, bytes] = root.AcademyOwl;
    const rootNode = new T.Group(), parts = {}, mats = {}, wings = [];
    const packed = new Int16Array(bytes.buffer), uv16 = new Uint16Array(bytes.buffer);
    const options = {
      plume:{map:atlas}, face:{map:atlas}, eyes:{map:atlas,roughness:.175,envMapIntensity:.165},
      quill:{map:atlas}, ivory:{color:0xffecc5}, buff:{color:0xc48852}, stripe:{color:0x583321},
      down:{color:0xefcb93}, nib:{color:0xe19841,roughness:.47}, claw:{color:0x352120,roughness:.42},
      silk:{color:0x095464,roughness:.49}, edge:{color:0x11253f},
      metal:{color:0xffbe61,metalness:.81,roughness:.31}, ruby:{color:0xac1628},
      lagoon:{color:0x10b797,metalness:.28,roughness:.12,emissive:0x053f37}
    };
    function material(name) {
      if (!mats[name]) mats[name] = name === "glint" ? new T.MeshBasicMaterial({toneMapped:false}) :
        new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87,envMap:env,envMapIntensity:.39, ...options[name]});
      return mats[name];
    }
    let k=0;
    for (const [part,name,n,length] of sections) {
      if (!parts[part]) {
        const node=parts[part]=new T.Group();
        node.name=part;
        node.position.fromArray(origins[part] || [0,0,0]);
        (parts[parents[part]] || rootNode).add(node);
      }
      const pos=new Float32Array(3*n), uv=new Float32Array(2*n);
      for(let i=0;i<n;i++) {
        pos[i*3]=packed[k++]/8000; pos[i*3+1]=packed[k++]/8000; pos[i*3+2]=packed[k++]/8000;
        uv[i*2]=uv16[k++]/65535; uv[i*2+1]=uv16[k++]/65535;
      }
      const geo=new T.BufferGeometry();
      geo.setIndex(new T.BufferAttribute(uv16.slice(k,k+length),1));
      k+=length;
      geo.setAttribute("uv",new T.BufferAttribute(uv,2));
      const wing=part.startsWith("Wing"), s=part==="WingR"?1:-1;
      if(wing) {
        // Convert five poses to GPU morphs once, never re-tessellate feathers on a frame.
        const poses=[],normals=[];
        for(const [beat,reach,closed] of [[0,0,0],[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[0,0,1]]) {
          const dst=new Float32Array(pos.length);
          for(let i=0;i<pos.length;i+=3)
            dst.set(bend(pos[i],pos[i+1],pos[i+2],s,beat,reach,closed),i);
          geo.setAttribute("position",new T.BufferAttribute(dst,3));
          geo.computeVertexNormals();
          poses.push(geo.attributes.position);
          normals.push(geo.attributes.normal.clone());
        }
        geo.setAttribute("position",poses.shift());
        geo.setAttribute("normal",normals.shift());
        geo.morphAttributes.position=poses;
        geo.morphAttributes.normal=normals;
      } else {
        geo.setAttribute("position",new T.BufferAttribute(pos,3));
        geo.computeVertexNormals();
      }
      const ob=new T.Mesh(geo,material(name));
      ob.name=part+" · "+name;
      ob.frustumCulled=false;
      parts[part].add(ob);
      if (wing) wings.push(ob);
    }

    // The eyelid crosses the iris in an arc. Its outer edge fades into
    // the painted disc rather than exposing the socket during a blink.
    const lids=[];
    const lidMat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{map:{value:atlas},cover:{value:0}},
      vertexShader:"varying vec2 v; void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:`varying vec2 v;
        uniform float cover;
        uniform sampler2D map;
        void main(){
          float r=length(v);
          float line=-.098+.25*v.x*v.x;
          float d=abs(v.y-line);
          float open=(1.-cover)*(.78-.16*v.x*v.x);
          float mask=(1.-smoothstep(.79,1.,r))*smoothstep(open-.023,open+.01,d+.022);
          vec3 c=texture2D(map,vec2(.1875,.0625)+v*.059).rgb;
          c*=.63+.16*v.y+.16*max(0.,1.-r);
          c=mix(c,vec3(.047,.015,.008),exp(-46.*abs(d-open))*1.38);
          gl_FragColor=vec4(c,mask);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    for(const s of [-1,1]) {
      const surface=new T.PlaneGeometry(.382,.362,24,18);
      const p=surface.attributes.position;
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i), y=p.getY(i);
        p.setZ(i,.129-.252*s*x-3.29*(x*x+y*y));
      }
      const lid=new T.Mesh(surface,lidMat);
      const eye=s<0?parts.LidL:parts.LidR;
      eye.add(lid); lids.push([eye,lid]);
    }

    function pose({t,phase,power=1,fold=0,tilt=0,nod=0,turn=0,blink=0,grasp=0}) {
      const lift=sin(phase),beat=lift*power,reach=cos(phase)*power;
      const q=1-fold;
      // Cubic weights have continuous velocities even at the neutral pose.
      for(const mesh of wings) {
        const w=mesh.morphTargetInfluences;
        w[0]=q*.5*beat*(1+beat);
        w[2]=q*.5*beat*(beat-1);
        w[1]=q*.5*reach*(1+reach);
        w[3]=q*.5*reach*(reach-1);
        w[4]=fold;
      }
      const breath=.012*sin(t*2.83);
      parts.Head.position.y=1.012+q*(.023*beat-.047)+breath-.039*nod;
      parts.Head.position.z=.123+q*.18+.081*nod;
      parts.Head.rotation.set(nod+.011*sin(t*3.12),turn,tilt,"YXZ");
      parts.Mantle.rotation.x=q*.57;
      parts.Mantle.scale.set(1+breath*.4,1+breath,1);
      parts.Tail.rotation.x=.044+.48*q+.148*beat;
      parts.Tail.position.y=.32*q;
      parts.Brooch.position.set(0,.368+breath-.309*q,.587+.111*q);
      parts.Brooch.rotation.set(.211*q,.049*sin(phase),-.14*beat);
      parts.Feet.position.y=.023*grasp;
      parts.Feet.position.z=.129*q;
      lidMat.uniforms.cover.value=blink;
      for (const [eye,lid] of lids) {
        lid.visible=blink>.001;
        for (const ob of eye.children) if (ob!==lid) ob.visible=blink<.989;
      }
    }
    return {node:rootNode,parts,pose,atlas};
  }
  root.AcademyCourier={build};
})(window);
