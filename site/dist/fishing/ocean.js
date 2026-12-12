/* Shared CPU/GPU irregular swell, wind ripples and photographic sky reflection. */
(()=>{'use strict';
const waves=[
 [.94,-.34,.19,.34,1.04,.3],[.84,.54,.34,.16,1.45,1.7],
 [.62,-.78,.59,.09,1.87,3.6],[.98,.20,.93,.045,2.38,4.5],
 [.54,-.84,1.43,.025,2.96,2.4],[.87,.49,2.17,.011,3.61,5.8],
 [.77,-.64,.115,.20,.78,2.1],[-.23,.97,.43,.035,1.68,5.2],
 [.31,-.951,.27,.12,1.28,3.2],[.36,-.933,.145,.12,.89,5.6]
];
const f=x=>Number(x).toFixed(6);
const waveGLSL=`uniform float waveScale;vec3 wave(vec2 p,float t){vec3 w=vec3(0.);float a;`+
 waves.map(([x,z,k,h,s,phase])=>`a=dot(p,vec2(${f(x)},${f(z)}))*${f(k)}+t*${f(s)}+${f(phase)};w.x+=sin(a)*${f(h)};w.yz+=cos(a)*${f(h*k)}*vec2(${f(x)},${f(z)});`).join('')+`return w*waveScale;}`;
const choppyGLSL=`vec2 choppy(vec2 p,float t){vec2 d=vec2(0.);`+waves.map(([x,z,k,h,s,phase])=>`d+=vec2(${f(x)},${f(z)})*cos(dot(p,vec2(${f(x)},${f(z)}))*${f(k)}+t*${f(s)}+${f(phase)})*${f(h*.65)};`).join('')+`return d*waveScale;}`;
// Differentiate the same displacement used by the mesh. Compression and
// wave-face slope must change together as the front of a swell steepens.
const surfaceGLSL=`vec4 displacedSurface(vec2 p,float t){
 float a,s,c,height=0.;vec2 dh=vec2(0.);mat2 j=mat2(1.);
`+waves.map(([x,z,k,h,s,phase])=>`a=dot(p,vec2(${f(x)},${f(z)}))*${f(k)}+t*${f(s)}+${f(phase)};
 s=sin(a);c=cos(a);height+=s*${f(h)};
 dh+=vec2(${f(x)},${f(z)})*c*${f(h*k)};
 j-=mat2(${f(x*x)},${f(x*z)},${f(x*z)},${f(z*z)})*s*${f(h*k*.65)}*waveScale;`).join('')+`
 float det=j[0][0]*j[1][1]-j[0][1]*j[1][0];
 vec2 slope=vec2(j[1][1]*dh.x-j[0][1]*dh.y,j[0][0]*dh.y-j[1][0]*dh.x)*waveScale/max(.25,det);
 return vec4(height*waveScale,slope,1.-det);}`;
const noiseGLSL=`
 float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 vec2 capillary(vec2 p,float t,float distance){vec2 slope=vec2(0.);float band=exp(-distance*.014);
  float footprint=length(fwidth(p));
  vec2 gust=vec2(noise(p*.13+vec2(t*.11,0.)),noise(p*.19-vec2(0.,t*.08)));
  p+=gust*.44;
  for(int i=0;i<13;i++){float j=float(i),a=.84+sin(j*7.317)*(.38+.04*j),k=2.5*pow(1.34,j);vec2 d=vec2(cos(a),sin(a));
   float attenuation=1.-smoothstep(.30,1.30,k*footprint);float phase=dot(p,d)*k+t*sqrt(1.45*k)+j*3.79;
   slope+=d*cos(phase)*(.059*pow(.88,j))*attenuation*band;
  }return slope;
 }
 vec3 skyColor(sampler2D sky,vec3 dir,float blur){
  vec2 uv=vec2(fract(atan(dir.z,-dir.x)*.159154943),asin(clamp(dir.y,-1.,1.))*.318309886+.5);
  return texture2D(sky,uv,blur).rgb;
 }
`;
window.shadeWetRock=function(material,water){
 material.onBeforeCompile=shader=>{
  shader.uniforms.coastTime=water.time;shader.uniforms.coastTide=water.tideLevel;shader.uniforms.waveScale=water.waveScale;
  shader.vertexShader='varying vec3 coastPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\ncoastPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 coastPosition;uniform float coastTime,coastTide;'+waveGLSL+choppyGLSL+'\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
   '#include <roughnessmap_fragment>\nvec2 rockDomain=coastPosition.xz-choppy(coastPosition.xz,coastTime);\n'+
   'float newWater=wave(rockDomain,coastTime).x;float oldWater=wave(rockDomain,coastTime-.72).x;\n'+
   'float relativeWater=coastPosition.y-coastTide-max(newWater,oldWater-.06);\n'+
   'float wetRock=(1.-smoothstep(.04,.32,relativeWater))*smoothstep(-.9,-.22,relativeWater);\n'+
   'float submergedRock=1.-smoothstep(-.62,-.07,relativeWater);\n'+
   'diffuseColor.rgb*=mix(vec3(1.),vec3(.48,.55,.59),wetRock);\n'+
   'diffuseColor.rgb*=mix(vec3(1.),vec3(.36,.64,.66),submergedRock);roughnessFactor*=1.-.46*wetRock;');
 };
};
window.createOcean=function(scene,camera){
 const uniforms={time:{value:0},eye:{value:camera.position},ripple:{value:new THREE.Vector3()},impact:{value:-10},
  skyMap:{value:new THREE.Texture()},skyReady:{value:0},shoreMap:{value:new THREE.Texture()},shoreReady:{value:0},waveScale:{value:1},tideLevel:{value:0},
  wind:{value:.62},seaTint:{value:new THREE.Color('#0b5790')},shelfTint:{value:new THREE.Color('#198f9a')},
  reflectionTint:{value:new THREE.Color('#9ebcd6')},worldToHull:{value:new THREE.Matrix4()},
  hullMap:{value:new THREE.Texture()},hullBounds:{value:new THREE.Vector4(-3.8,1,7.6,11.4)},
  skyTransmission:{value:1},seaMist:{value:.00032},boatFoam:{value:0}};
 const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`uniform float time,tideLevel;varying vec3 world;varying float crest;varying vec2 waveDomain;${waveGLSL}${choppyGLSL}
   void main(){vec3 p=position;waveDomain=p.xz;vec3 w=wave(p.xz,time);p.xz+=choppy(p.xz,time);p.y=w.x+tideLevel;world=p;crest=w.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform float time;uniform vec3 eye,ripple;uniform float impact,skyReady,shoreReady,wind,skyTransmission,seaMist,boatFoam;uniform vec3 seaTint,shelfTint,reflectionTint;uniform sampler2D skyMap,shoreMap,hullMap;uniform mat4 worldToHull;uniform vec4 hullBounds;
   varying vec3 world;varying float crest;varying vec2 waveDomain;${waveGLSL}${surfaceGLSL}${noiseGLSL}
   void main(){
    vec2 p=world.xz;float hullDistance=4.;
    if(boatFoam>.5){
     vec3 local=(worldToHull*vec4(world,1.)).xyz;
     vec2 uv=(local.xz-hullBounds.xy)/hullBounds.zw;
     if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.)hullDistance=(texture2D(hullMap,uv).r-.5)*4.;
     // The moving hull masks the water from keel to deck, including crests
     // higher than the static hull mesh, while leaving the outside wash visible.
     if(hullDistance<-.005)discard;
    }
    vec4 w=displacedSurface(waveDomain,time);float dist=length(eye-world);
    float fine=exp(-dist*.022);
    vec2 micro=capillary(p,time,dist)*(.53+wind*.94);
    float distant=1.-smoothstep(95.,720.,dist);
    vec2 slope=w.yz*mix(.035,1.36,distant)+micro*1.46;
    // Broad wind sheets survive sub-pixel filtering beyond the capillary band.
    vec2 fetch=p*vec2(1.5,4.6)+vec2(.53,.9)*time;
    vec2 shear=vec2(noise(fetch),noise(fetch*.53+micro*1.7))-.5;
    vec2 grainUV=fetch*vec2(3.2,3.3)+micro*5.5;
    shear+=vec2(noise(grainUV)-.5,noise(grainUV*1.6+time)-.5)*.66*(1.-smoothstep(.8,3.3,length(fwidth(grainUV))));
    slope+=shear*(.19+wind*.09)*(1.-smoothstep(.35,2.8,length(fwidth(p))));
    float front=time-impact;
    vec2 radial=p-ripple.xz;
    float r=length(radial);
    float phase=r-2.65*front;
    slope+=radial/max(.01,r)*.29*sin(phase*17.)*exp(-phase*phase*4.-max(0.,front)*1.52)*step(0.,front);
    vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 v=normalize(eye-world);float nv=max(dot(n,v),0.);
    vec3 reflected=reflect(-v,n);reflected.y=max(.003,reflected.y);
    float blur=.55+wind*1.7+(1.-fine)*.65;
    vec3 skySample=skyColor(skyMap,normalize(reflected),blur);
    vec3 sky=mix(vec3(.3,.43,.59),skySample,skyReady);
    float fres=.0204+.9796*pow(1.-nv,5.);
    vec3 sun=normalize(vec3(.49,.275,-1.));
    float faceLight=max(0.,dot(n,sun));
    float trough=smoothstep(-.59,.39,crest);
    vec3 water=seaTint*vec3(.31,.77,.67)*(.35+trough*.6+faceLight*.46);
    water+=vec3(.002,.109,.093)*fine*mix(.42,1.,trough);
    vec2 shoreUV=(p-vec2(-12.,-8.))/24.;float floorHeight=-4.;
    if(shoreReady>.5&&shoreUV.x>0.&&shoreUV.y>0.&&shoreUV.x<1.&&shoreUV.y<1.)floorHeight=texture2D(shoreMap,shoreUV).r*8.-4.;
    // The rock mesh writes depth and clips the water at the actual silhouette.
    // The height map only supplies optical depth and a shoreline foam envelope.
    float depth=max(.0,world.y-floorHeight),shallow=0.;
    if(shoreReady>.5&&shoreUV.x>0.&&shoreUV.y>0.&&shoreUV.x<1.&&shoreUV.y<1.){
     // Average optical transmission over the wave footprint. Keep the unfiltered
     // center depth above for foam contact instead of painting the rock edge.
     vec2 width=vec2(.0047);
     vec4 floorSamples=vec4(texture2D(shoreMap,shoreUV+vec2(width.x,0.)).r,texture2D(shoreMap,shoreUV-vec2(width.x,0.)).r,
      texture2D(shoreMap,shoreUV+vec2(0.,width.y)).r,texture2D(shoreMap,shoreUV-vec2(0.,width.y)).r)*8.-4.;
     vec4 transmitted=exp(-max(vec4(0.),vec4(world.y)-floorSamples)*1.65);
     shallow=exp(-depth*1.65)*.52+dot(transmitted,vec4(.12));
    }
    // In daylight the submerged shelf carries a subdued cyan gradient,
    // while only the actual rocks determine surface transparency.
    float shelf=shoreReady*(1.-smoothstep(5.,24.,length(vec2(p.x*.92,p.y+4.))));
    water=mix(water,shelfTint*(.36+faceLight*.76),max(shallow*.83,shelf*.32));
    float transmission=smoothstep(.10,.44,w.w)*smoothstep(.05,.46,crest)*(.3+.7*max(0.,dot(-v,sun)));
    water+=shelfTint*transmission*(.10+wind*.35);
    // A cooler reflected component avoids a milky grey cast in the middle
    // distance. At grazing angles the real horizon fades back in.
    float reflectedStrength=fres*mix(.9,.65,wind);
    vec3 reflectedColor=sky*skyTransmission*mix(reflectionTint,vec3(1.),smoothstep(.94,.997,fres)*.64);
    vec3 color=mix(water,reflectedColor,reflectedStrength);
    vec3 h=normalize(sun+v);
    float nh=max(dot(n,h),0.),rough=.035+wind*.038+.048*(1.-fine),a2=pow(rough,4.);
    float spec=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.));
    float glints=pow(nh,1680.)*3.8+pow(nh,99.)*.087;
    float highlight=(min(4.,spec*.002)+glints)*(1.-smoothstep(62.,260.,dist));
    color+=vec3(1.,.94,.84)*highlight*skyTransmission*exp(-dist*.007)*(1.-wind*.45);
    vec2 flow=p+vec2(.72,-.40)*time+micro*.9;
    float foamCells=noise(flow*1.9)*.59+noise(flow*5.3)*.29+noise(flow*13.)*.12;
    float foamBreak=smoothstep(.43,.73,foamCells);
    float lace=(1.-smoothstep(.025,.12,abs(foamCells-.53)))*smoothstep(.2,.68,noise(flow*.89));
    float breaker=smoothstep(.095,.28,w.w)*smoothstep(.12,.54,crest/max(waveScale,.15));
    // Active whitecaps brighten at the squeezed crest. Older foam follows
    // behind as broken strands, rather than turning the whole wave white.
    float oldWave=wave(waveDomain-vec2(.66,-.31),time-.76).x;
    float foamTrail=smoothstep(.21,.68,oldWave/max(waveScale,.15))*lace*(1.-breaker);
    float crestFoam=(breaker*(.28+.72*foamBreak)*.86+foamTrail*.32)*smoothstep(.37,.93,wind)*distant;
    float wetBand=(1.-smoothstep(.05,.64,depth))*smoothstep(-.055,.042,world.y-floorHeight)*shoreReady;
    float washing=smoothstep(-.13,.29,max(crest,oldWave*.82));
    float shoreFoam=wetBand*(.16+.84*washing)*mix(lace,.80,1.-smoothstep(.042,.18,depth));
    float bowWash=boatFoam*(1.-smoothstep(.09,.92,hullDistance))*smoothstep(-.02,.15,hullDistance)
     *mix(.24,.86,foamBreak)*smoothstep(-.37,.42,crest);
    float foamOpacity=max(max(crestFoam,shoreFoam),bowWash);
    vec3 foamLight=mix(vec3(.37,.58,.60),vec3(.88,.94,.92),foamBreak*.55+faceLight*.45);
    color=mix(color,foamLight*(.65+skyTransmission*.35),foamOpacity*.91);
    float age=time-impact;
    vec2 splashOffset=p-ripple.xz;
    float radius=length(splashOffset*vec2(1.,.89));
    float ripples=exp(-pow((radius-age*2.65)*4.5,2.))+.44*exp(-pow((radius-age*1.65+.045)*5.3,2.));
    float spread=exp(-max(age,0.)*1.75)*step(0.,age)*mix(.38,1.,foamBreak);
    color=mix(color,vec3(.65,.79,.8),ripples*spread*.84);
    vec3 horizon=skyColor(skyMap,normalize(vec3(-v.x,.003,-v.z)),2.7);
    float haze=1.-exp(-dist*seaMist),farBlend=smoothstep(350.,2900.,dist);
    color=mix(color,horizon*mix(skyTransmission,1.,farBlend),mix(haze*.72,1.,farBlend)*skyReady);
    float alpha=1.-shallow*.60;alpha=mix(alpha,1.,max(fres,shoreFoam));
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const near=new THREE.PlaneGeometry(160,160,320,320);near.rotateX(-Math.PI/2);
 const nearMesh=new THREE.Mesh(near,material);nearMesh.renderOrder=2;scene.add(nearMesh);
 // The outer annulus reaches the horizon without overlapping the detailed patch.
 const far=new THREE.BufferGeometry(),positions=[],indices=[];
 const rings=[80,82,86,92,102,118,142,184,252,350,550,850,1350,2200,4000,7000];
 // Match every vertex of the fine 160 m square's boundary, so adjacent
 // surfaces stay joined even when the waves displace them horizontally.
 const edgeSteps=320,sides=edgeSteps*4;
 const corners=[[1,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
 for(const radius of rings)for(let i=0;i<=sides;i++){
  const edge=Math.min(3,Math.floor(i/edgeSteps)),t=(i-edge*edgeSteps)/edgeSteps;
  const [a,b]=[corners[edge],corners[edge+1]];
  positions.push((a[0]+(b[0]-a[0])*t)*radius,0,(a[1]+(b[1]-a[1])*t)*radius);
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<sides;i++){const a=j*(sides+1)+i,b=a+sides+1;indices.push(a,a+1,b,a+1,b+1,b);}
 far.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));far.setIndex(indices);
 const farMesh=new THREE.Mesh(far,material);farMesh.renderOrder=1;scene.add(farMesh);return uniforms;
};
window.oceanWaveScale=1;
window.oceanTideLevel=0;
window.fishingTideLevel=t=>{const x=Math.max(0,Math.min(1,t/720));return -.72*x*x*(3-2*x);};
window.oceanHeight=(x,z,t)=>{let u=x,v=z;const scale=window.oceanWaveScale;
 for(let i=0;i<3;i++){let ox=0,oz=0;for(const[dx,dz,k,a,s,phase]of waves){const c=Math.cos((u*dx+v*dz)*k+t*s+phase)*a*.65*scale;ox+=dx*c;oz+=dz*c;}u=x-ox;v=z-oz;}
 return window.oceanTideLevel+scale*waves.reduce((height,[dx,dz,k,a,s,phase])=>height+Math.sin((u*dx+v*dz)*k+t*s+phase)*a,0);
};
})();
