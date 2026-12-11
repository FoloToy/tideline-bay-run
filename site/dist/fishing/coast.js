/* CC0 photographed coastal rock scan; local height raster drives water/foam. */
(()=>{'use strict';
const T=THREE;
window.createRockCoast=async function(scene,water){
 const library=new FishLibrary('coast');
 const [template,secondScan]=await Promise.all([library.load('coast_rocks_05'),library.load('coast_land_rocks_02')]);
 const rockMaterials=new Set();
 for(const scan of [template,secondScan])scan.traverse(mesh=>{if(mesh.isMesh)rockMaterials.add(mesh.material);});
 rockMaterials.forEach(material=>window.shadeWetRock(material,water));
 const group=new T.Group();scene.add(group);
 const poses=[
  [[0,-.42,8.5],[2.7,.8,2.2],0],
  [[-5.0,-.22,2.8],[1.1,.82,1.3],.7],
  [[5.8,-.38,4.2],[1.0,.7,1.0],-1.1],
  [[-380,-20,-1100],[95,25,72],.4],
  [[580,-25,-1900],[150,35,90],-1.2],
  [[-6.9,-.45,.7],[.87,.42,.63],2.45],
  [[-3.9,-.77,1.5],[.51,.37,.60],-.8],
  [[4.7,-.69,2.1],[.64,.52,.78],2.2]
 ];
 const sizeOfScan=new T.Box3().setFromObject(secondScan);
 const scanCenter=sizeOfScan.getCenter(new T.Vector3()),scanSize=sizeOfScan.getSize(new T.Vector3());
 const lowReef=new T.Group(),scanMesh=secondScan.clone(true);
 scanMesh.position.set(-scanCenter.x,-sizeOfScan.max.y,-scanCenter.z);lowReef.add(scanMesh);
 const unit=1/Math.max(scanSize.x,scanSize.z);
 lowReef.traverse(mesh=>{if(mesh.isMesh)mesh.material.envMapIntensity=.68;});
 for(const [index,[position,scale,rotation]] of poses.entries()){
  if(index===5||index===7){
   const rock=lowReef.clone(true),width=index===5?4.1:3.7;
   rock.position.set(position[0],index===5?.37:.03,position[2]);
   rock.scale.setScalar(width*unit);rock.rotation.y=rotation;group.add(rock);
  }else{
   const rock=template.clone(true);rock.position.set(...position);rock.scale.set(...scale);rock.rotation.y=rotation;group.add(rock);
  }
 }
 group.updateMatrixWorld(true);
 const size=512,minX=-12,minZ=-8,span=24,step=span/size;
 const height=new Float32Array(size*size);height.fill(-4);
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 group.traverse(mesh=>{if(!mesh.isMesh)return;
  const box=new T.Box3().setFromObject(mesh);if(box.max.x<minX||box.min.x>minX+span||box.max.z<minZ||box.min.z>minZ+span)return;
  const p=mesh.geometry.attributes.position,indices=mesh.geometry.index;
  for(let i=0;i<indices.count;i+=3){
   a.fromBufferAttribute(p,indices.getX(i)).applyMatrix4(mesh.matrixWorld);b.fromBufferAttribute(p,indices.getX(i+1)).applyMatrix4(mesh.matrixWorld);c.fromBufferAttribute(p,indices.getX(i+2)).applyMatrix4(mesh.matrixWorld);
   const x0=Math.max(0,Math.floor((Math.min(a.x,b.x,c.x)-minX)/step)),x1=Math.min(size-1,Math.ceil((Math.max(a.x,b.x,c.x)-minX)/step));
   const z0=Math.max(0,Math.floor((Math.min(a.z,b.z,c.z)-minZ)/step)),z1=Math.min(size-1,Math.ceil((Math.max(a.z,b.z,c.z)-minZ)/step));
   const den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(den)<1e-10)continue;
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const px=minX+(x+.5)*step,pz=minZ+(z+.5)*step;
    const u=((b.z-c.z)*(px-c.x)+(c.x-b.x)*(pz-c.z))/den,v=((c.z-a.z)*(px-c.x)+(a.x-c.x)*(pz-c.z))/den,w=1-u-v;
    if(Math.min(u,v,w)>=-.001)height[z*size+x]=Math.max(height[z*size+x],a.y*u+b.y*v+c.y*w);
   }
  }
 });
 const pixels=new Uint8Array(size*size*4);let shorePixels=0;
 for(let i=0;i<height.length;i++){pixels[i*4]=Math.round(T.MathUtils.clamp((height[i]+4)/8,0,1)*255);pixels[i*4+3]=255;if(height[i]>-1)shorePixels++;}
 const map=new T.DataTexture(pixels,size,size,T.RGBAFormat);map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
 const heightAt=(x,z)=>{
  const i=Math.floor((x-minX)/step),j=Math.floor((z-minZ)/step);
  return i>=0&&i<size&&j>=0&&j<size?height[j*size+i]:-4;
 };
 const sprayEdges=[];
 for(const [left,right] of [[-7.7,-3.2],[3.9,7.1]])for(let z=.5;z<4.8;z+=.28){
  for(let x=left;x<right;x+=.25){
   const surface=heightAt(x,z);
   if(surface< -1.4||surface>.52)continue;
   const deltaX=heightAt(x+.24,z)-heightAt(x-.24,z),deltaZ=heightAt(x,z+.24)-heightAt(x,z-.24);
   const slope=Math.hypot(deltaX,deltaZ);
   if(slope<.27||sprayEdges.some(edge=>Math.hypot(x-edge.x,z-edge.z)<.49))continue;
   sprayEdges.push({x,z,surface,awayX:-deltaX/slope,awayZ:-deltaZ/slope});
  }
 }
 water.shoreMap.value=map;water.shoreReady.value=1;
 return{group,map,shorePixels,sprayEdges,bounds:{minX,minZ,span},source:'Poly Haven coast_rocks_05 CC0'};
};
})();
