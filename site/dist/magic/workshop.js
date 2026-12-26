/* The counter and instruments are jointed in Instruments.blend.
 * Keep the pivots and the moving parts in the model's coordinate system. */
(function (root) {
  "use strict";
  const T = root.THREE, tau = Math.PI * 2;
  const sat = x => Math.max(0, Math.min(1, x));
  function ease(x) { x = sat(x); return x*x*(3-2*x); }
  function mount(parent,name,dye = 0xffffff) {
    const rig = root.AcademyActors.rig("AcademyInstruments", name, new T.Color(dye), true);
    parent.add(rig.group);
    return rig;
  }
  function counter(parent) {
    mount(parent,"Woodwork");
    return [0x9e1738,0x194685,0x117755].map((color,i) => {
      const {group,parts} = mount(parent,"Casket",color);
      group.position.set((i-1)*1.95,1.125,0);
      return {group,lidPivot:parts.lid,hovered:false,open:0};
    });
  }

  // Split the ruby mesh into latitudinal slices and angular sectors. Each
  // fragment keeps the original enamel and closes against a dark red core.
  function fracture(ruby) {
    const geo = ruby.geometry, pos = geo.attributes.position;
    const index = geo.index.array, bins = Array.from({length:16},()=>[]);
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for(let i=0;i<index.length;i+=3) {
      a.fromBufferAttribute(pos,index[i]);
      b.fromBufferAttribute(pos,index[i+1]);
      c.fromBufferAttribute(pos,index[i+2]);
      a.add(b).add(c).multiplyScalar(1/3);
      const k = (8+Math.floor(Math.atan2(a.z,a.x)*8/tau))%8 + (a.y>0 ? 8 : 0);
      bins[k].push(index[i],index[i+1],index[i+2]);
    }
    return bins.map((ids,i)=>{
      const data = {position:[],normal:[],color:[],finish:[]};
      const centre = new T.Vector3(0,i<8?-.15:.15,0);
      for (let n=0;n<ids.length;n+=3) {
        const v = ids.slice(n,n+3);
        for (const key of Object.keys(data)) for(const j of v) {
          a.fromBufferAttribute(geo.attributes[key],j).toArray(data[key],data[key].length);
        }
        for (let j=0;j<3;j++) {
          a.fromBufferAttribute(pos,v[j]);
          b.fromBufferAttribute(pos,v[(j+1)%3]);
          data.position.push(...a.toArray(), ...b.toArray(), ...centre.toArray());
          c.subVectors(b,a).cross(a.subVectors(centre,a)).normalize();
          for (let k=0;k<3;k++) {
            data.normal.push(c.x,c.y,c.z);
            data.color.push(.43,.016,.054);
            data.finish.push(.25,.48,.11);
          }
        }
      }
      const g = new T.BufferGeometry();
      for (const key of Object.keys(data)) g.setAttribute(key,new T.Float32BufferAttribute(data[key],3));
      g.computeBoundingBox(); const anchor = g.boundingBox.getCenter(new T.Vector3());
      g.translate(-anchor.x,-anchor.y,-anchor.z);
      const chip = new T.Mesh(g,ruby.material);
      ruby.parent.add(chip);
      // An oblique blow gives the leading chips a kick first. Adjacent pieces
      // get different drag and spin, but their velocities stay fixed on replay.
      const seed=k=>.5+.5*Math.sin(51.781*(i+1)+k*13.49);
      const flight = new T.Vector3(anchor.x*(1.66+seed(1))+.49, .34+anchor.y*1.46+.62*seed(2), anchor.z*1.67+seed(4)*.21);
      return {chip,anchor,flight,spin:2+5*seed(8),delay:.032*seed(9)+.05*(anchor.x+.4)};
    });
  }
  // Refract the actual painted horizon through both the table and pavilion
  // of a garnet. Shards share its shader and retain their original cut.
  function garnet(world){
    return new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{lake:world.court.mere},
      vertexShader:`varying vec3 wp,n,loc;
        void main(){
          loc=position;
          wp=(modelMatrix*vec4(position,1.)).xyz;
          n=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        }`,
      fragmentShader:`uniform sampler2D lake;
        varying vec3 wp,n,loc;
        vec3 environment(vec3 dir){
          vec2 uv=vec2(.49+atan(dir.x,dir.z)*.12,.48+dir.y*.39);
          return texture2D(lake,uv,1.6).rgb;
        }
        void main(){
          vec3 v=normalize(wp-cameraPosition);
          vec3 normalFace=normalize(cross(dFdx(wp),dFdy(wp)));
          vec3 f=normalize(normalFace+.093*n);
          vec3 b=refract(v,f,.568);
          vec3 r=reflect(v,f);
          float fresnel=pow(1.-clamp(dot(f,-v),0.,1.),2.76);
          vec3 core=loc+b*.51;
          float brilliance=.57+.39*cos(dot(f,vec3(11.,14.,9.)));
          float caustic=pow(.5+.5*cos(atan(core.x,core.z)*9.+core.y*5.),6.);
          vec3 reflection=environment(r);
          vec3 ruby=vec3(.083,.0008,.013)+vec3(.25,.002,.025)*brilliance;
          vec3 burn=vec3(1.21,.01,.038)*pow(max(0.,1.-length(core.xy)*1.23),2.);
          vec3 interior=environment(reflect(b,normalize(core)))*vec3(2.47,.095,.36);
          vec3 color=ruby*(.43+brilliance)+burn*(.65+caustic)+interior;
          color+=reflection*(.34+fresnel*1.8)+vec3(.58,.113,.104)*fresnel;
          color+=vec3(1.,.73,.53)*3.0*pow(max(0.,dot(r,normalize(vec3(-.71,.98,.52)))),31.);
          color+=vec3(.85,.92,1.)*.69*pow(max(0.,dot(r,normalize(vec3(1.,.57,.31)))),18.);
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
  }
  function build(world) {
    const stage = world.practiceGroup, height = 1.18;
    const plinth = mount(stage,"Pedestal").group;
    plinth.position.x = 2.2;
    const holder = new T.Group();
    holder.position.set(2.2,height,0);
    stage.add(holder);
    const models = new Map(), names = {stupefy:"Astra",protego:"Scutum",expelliarmus:"Fulmen",terra:"Terra",patronum:"Halo"};
    let active, parried;
    function show(id) {
      if (active) active.group.visible=false;
      if (!models.has(id)) {
        const rig = mount(holder,names[id]);
        if (rig.parts.ruby) {
          rig.parts.ruby.material=garnet(world);
          rig.chips=fracture(rig.parts.ruby);
        }
        models.set(id,rig);
      }
      active=models.get(id);
      active.group.visible=true;
      parried=false;
      animate(id,-1);
    }
    function animate(id,t) {
      if (!active) return;
      const {group:g,parts:p}=active;
      const calm=world.calm.matches, clock=calm?0:world.time;
      const hit=Math.max(0,t), finish=1-ease((hit-1.55)/.78);
      const fade=ease(hit/.15)*finish, bob=.058*Math.sin(clock*1.84);
      const motion=calm?.22:1;
      if(id==="stupefy") {
        g.position.y=1.12+bob;
        p.gimbal.rotation.set(-.23,.33*Math.sin(clock*.83),clock*.29+fade*.48);
        p.ruby.rotation.y=clock*.49;
        const split = t>=0 && t<2.33;
        p.ruby.visible=!split;

        for(const [i,part] of active.chips.entries()) {
          const {chip,anchor,flight,spin,delay}=part;
          const s=sat((hit-delay)*(1.03+.053*spin));
          chip.visible=split;
          if(!split) continue;
          const scatter = Math.sin(Math.PI*s*.65)*finish*motion;
          chip.position.copy(anchor).addScaledVector(flight,scatter);
          chip.position.y-=Math.max(0,1.9*s*s)*finish*motion;
          chip.position.applyAxisAngle(T.Object3D.DEFAULT_UP,p.ruby.rotation.y);
          chip.rotation.set(scatter*Math.cos(i)*spin,p.ruby.rotation.y+scatter*Math.sin(i)*spin,scatter*spin*.57);
          chip.scale.setScalar((1-.38*scatter)*(1-ease((s-.63)/.32)*finish));
        }
      } else if (id==="protego") {
        const shield=world.fxSets[2];
        const impact=.32;
        if(t>=impact && !parried) { parried=true; world.practiceImpact(id); }
        const windup=ease(hit/impact), bounce=ease((hit-impact)/.61);
        g.position.set((-1.06*windup+2.07*bounce)*motion*finish,1.05+bob+.47*Math.sin(Math.PI*bounce)*motion,.06);
        p.core.rotation.y=clock*.56+motion*(windup-bounce)*2.5;
        p.meridian.rotation.set(.74+.23*Math.sin(clock),clock*.75,0);
        p.latitude.rotation.set(-.86,0,clock*.49);
        const k=ease(hit/.215)*(1-ease((hit-.61)/.43));
        if(k>0) {
          world.drawShield(shield,.37,k,Math.exp(-Math.abs(hit-impact)*13),Math.sqrt(k));
          shield.shield.group.position.set(.37,2.22,.08);
        } else if(parried) world.hideFxSet(shield);
      } else if (id==="expelliarmus") {
        const spring=motion*Math.sin(hit*15)*Math.exp(-hit*3.17);
        p.body.rotation.set(-spring*.49,-.24+.083*Math.sin(clock*1.46),-spring*.35);
        p.key.rotation.z=clock*.76;
        p.head.rotation.set(.046*Math.sin(clock*1.71)+spring*.28,.14*Math.sin(clock),-.05+.3*spring);
        p.arm.rotation.z=.04*Math.cos(clock*1.91)-.48*spring;
        p.free.rotation.x=.079*Math.cos(clock*1.85)-spring*.91;
        const u=sat(hit/.99), arc=4*u*(1-u)*motion;
        p.wand.position.set(-.254-.34*arc,.053+1.21*arc,.37+.21*arc);
        p.wand.rotation.z=calm?0:tau*u;
      } else if (id==="terra") {
        g.rotation.y=.16+.086*Math.sin(clock*.91);
        for(let i=0;i<7;i++) {
          const stone=p["spire"+i], rise=ease((hit-i*.036)/.32)*finish;
          stone.position.y=.005+rise*(i===0?.36:.12+.036*(i%3))*motion;
          stone.scale.y=.41+rise*(i===0?1.04:.68);
        }
      } else if (id==="patronum") {
        const wing=.25+.234*Math.sin(clock*3.7)+motion*fade*.36*Math.sin(21*hit);
        p.winterL.rotation.y=wing;
        p.winterR.rotation.y=-wing;
        p.shade.position.set(-fade*.33*motion,.93+bob+.83*fade*motion,.32+fade*.72*motion);
        p.shade.rotation.z=.105*Math.sin(clock*1.3)-.34*fade;
        p.shade.scale.setScalar(1-ease((hit-.24)/.65)*finish);
      }
    }
    return {show,animate};
  }
  root.AcademyWorkshop={counter,build};
})(window);
