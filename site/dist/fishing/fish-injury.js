/* Cosmetic abrasion, gravity-led surface trace and small drops. */
(()=>{'use strict';
const T=THREE;
class FishInjuryView{
 constructor(scene){
  this.uniforms={injuryLevel:{value:0},injuryFlow:{value:0},injurySpot:{value:new T.Vector3()},injuryDown:{value:new T.Vector3()}};
  this.dropAt=0;
  const dropGeometry=new T.SphereGeometry(1,10,8),cloudGeometry=new T.CircleGeometry(1,24);
  const dropMaterial=new T.MeshStandardMaterial({color:'#521714',roughness:.27});
  this.drops=Array.from({length:10},()=>{
   const drop=new T.Mesh(dropGeometry,dropMaterial);
   drop.visible=false;drop.scale.set(.004,.009,.004);scene.add(drop);
   const cloud=new T.Mesh(cloudGeometry,new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    uniforms:{strength:{value:0}},vertexShader:'varying vec2 point;void main(){point=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float strength;varying vec2 point;void main(){float r=length(point*vec2(.86,1.));float f=sin(point.x*45.+point.y*27.)*cos(point.y*49.);float cloud=1.-smoothstep(.05,.49,r+.038*f);gl_FragColor=vec4(.36,.095,.067,cloud*strength);}'
   }));
   cloud.visible=false;cloud.rotation.x=-Math.PI/2;scene.add(cloud);
   return {drop,cloud,life:0,fall:0,surfaceAge:0};
  });
 }
 shade(shader){
  shader.fragmentShader=`uniform float injuryLevel,injuryFlow;uniform vec3 injurySpot,injuryDown;varying vec3 fishSurface;\n`+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(injuryLevel>.001){
    vec3 d=fishSurface-injurySpot;float along=dot(d,injuryDown);
    float grain=sin(d.x*470.+sin(d.y*430.)*1.5)*cos(d.z*370.-d.y*291.);
    float abrasion=1.-smoothstep(.013,.041,length(d*vec3(.66,1.7,1.))+.003*grain);
    float width=.012+sin(along*141.)*.0024;
    float filament=(1.-smoothstep(width*.2,width,length(d-injuryDown*along)))*smoothstep(-.011,.012,along)
     *(1.-smoothstep(injuryFlow*.67,injuryFlow,along));
    vec3 stain=mix(vec3(.10,.019,.012),vec3(.26,.026,.015),abrasion*.66);
    diffuseColor.rgb=mix(diffuseColor.rgb,stain,injuryLevel*max(abrasion*.8,filament*.8));
   }
  `);
 }
 update(injury,spot,fish,clock,time,dt){
  const u=this.uniforms;
  u.injuryLevel.value=0;
  if(injury){
   const age=Math.max(0,clock-injury.time);
   u.injurySpot.value.copy(spot);
   u.injuryDown.value.set(0,-1,0).applyQuaternion(fish.quaternion.clone().invert());
   u.injuryFlow.value=Math.min(.20,.024+age*.045);
   u.injuryLevel.value=.72+.24*Math.exp(-age*.11);
   if(dt>0&&age<15&&time>this.dropAt){
    const point=fish.localToWorld(spot.clone().addScaledVector(u.injuryDown.value,u.injuryFlow.value*.84));
    const particle=this.drops.find(p=>p.life<=0&&p.surfaceAge<=0);
    if(particle&&point.y>=oceanHeight(point.x,point.z,time)-.05){
     particle.drop.position.copy(point);particle.drop.visible=true;particle.fall=.04;particle.life=1.4;
     this.dropAt=time+.45+Math.random()*.65;
    }
   }
  }
  for(const p of this.drops){
   if(p.life>0){
    const point=p.drop.position;p.life-=dt;p.fall+=9.81*dt;point.y-=p.fall*dt;
    if(point.y<=oceanHeight(point.x,point.z,time)){
     p.life=0;p.surfaceAge=.94;p.cloud.position.copy(point);
    }
    p.drop.visible=p.life>0;
   }
   if(p.surfaceAge>0){
    p.surfaceAge-=dt;const point=p.cloud.position;point.x+=dt*.06;
    point.y=oceanHeight(point.x,point.z,time)+.015;
    p.cloud.visible=p.surfaceAge>0;p.cloud.scale.set(.028+(1-p.surfaceAge)*.12,.018+(1-p.surfaceAge)*.07,1);
    p.cloud.material.uniforms.strength.value=Math.max(0,p.surfaceAge)*.28;
   }
  }
 }
}
window.FishInjuryView=FishInjuryView;
})();
