/* Deliberately scoped reader for the pinned uncompressed GLB fish assets.
 * Supports indexed triangles, float attributes and embedded WebP/PNG/JPEG only.
 * Web build (tools/build_fishing_assets.py): files are gzip'd .glb.gz, float
 * attributes are stored as 16-bit values with accessor.extras.q (offset) and
 * .s (span) per component, and are decoded back to float32 here.
 * Asset data is never evaluated as code. Source/licence: assets/models/fish/sources.json. */
(()=>{'use strict';
const T=THREE;
// Lip and mouth-corner landmarks measured on the normalized model, in body
// coordinates. Billfish use the jaw under the bill; the ray uses its belly.
const mouthLandmarks={
 anarhichas_lupus:[1.19,-.03,1.08,-.05],balistoides_conspicillum:[1.21,-.085,1.15,-.12],
 beryx_decadactylus:[1.19,.12,1.10,.08],caranx_ignobilis:[1.20,-.06,1.10,-.08],
 cheilinus_undulatus:[1.20,-.17,1.10,-.20],clupea_harengus:[1.20,-.015,1.10,-.045],
 coryphaena_hippurus:[1.20,-.04,1.10,-.06],dicentrarchus_labrax:[1.20,-.022,1.10,-.055],
 dissostichus_eleginoides:[1.20,.015,1.10,-.015],epinephelus_lanceolatus:[1.19,-.012,1.08,-.035],
 exocoetus_volitans:[1.20,-.10,1.10,-.12],gadus_morhua:[1.20,-.005,1.10,-.035],
 hippoglossus_hippoglossus:[1.19,.04,1.10,.015],istiophorus_platypterus:[1.00,-.127,.87,-.15],
 katsuwonus_pelamis:[1.20,-.032,1.10,-.064],lampris_guttatus:[1.19,.035,1.10,.015],
 lutjanus_kasmira:[1.20,.002,1.09,-.028],makaira_nigricans:[.90,-.035,.77,-.056],
 megalops_atlanticus:[1.14,.067,1.01,.01],odonus_niger:[1.20,-.078,1.10,-.10],
 pagrus_major:[1.20,-.109,1.10,-.132],rachycentron_canadum:[1.19,-.015,1.09,-.04],
 raja_clavata:[1.11,.0,1.08,.045],sardina_pilchardus:[1.20,-.018,1.11,-.042],
 scomber_scombrus:[1.20,-.009,1.11,-.038],scophthalmus_maximus:[1.19,.04,1.11,.008],
 sebastes_norvegicus:[1.20,.079,1.10,.042],sparus_aurata:[1.20,-.105,1.11,-.132],
 sphyraena_barracuda:[1.20,.02,1.10,.0],takifugu_rubripes:[1.20,.04,1.11,.016],
 thunnus_albacares:[1.20,.012,1.10,-.02],xiphias_gladius:[.67,-.07,.53,-.10]
};
function fishMouth(group,id){
 const [lipX,lipY,cornerX,cornerY]=mouthLandmarks[id],side=id==='raja_clavata'?-1:1;
 const origin=new T.Vector3(),direction=new T.Vector3(0,0,-side),ray=new T.Raycaster();
 return [[lipX,lipY],[cornerX,cornerY],[lipX-.025,lipY-.032]].map(([x,y])=>{
  // Project each lip landmark onto the visible mouth mesh. A short inward
  // search accommodates a landmark centered in an open lip seam.
  for(const dx of [0,-.015,-.03,-.045])for(const dy of [0,.015,-.015]){
   ray.set(origin.set(x+dx,y+dy,3*side),direction);
   const hit=ray.intersectObjects(group.children,false)[0];
   if(hit){
    const outward=(hit.normal??hit.face.normal).clone().normalize();
    if(outward.dot(direction)>0)outward.negate();
    return {point:hit.point,outward,side};
   }
  }
  throw Error('Missing mouth surface on '+id);
 });
}
function fishBodySections(group){
 const sections=Array.from({length:16},()=>new T.Box3());
 const point=new T.Vector3();
 for(const mesh of group.children){
  const positions=mesh.geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
   point.fromBufferAttribute(positions,i);
   sections[Math.min(15,Math.max(0,Math.floor((point.x+1.25)*6.4)))].expandByPoint(point);
  }
 }
 return sections.filter(section=>!section.isEmpty());
}
class FishLibrary{
 constructor(kind='fish'){this.cache=new Map();this.kind=kind;}
 load(id){if(this.cache.has(id))return this.cache.get(id);const task=this.read(id);this.cache.set(id,task);return task;}
 async read(id){
  if(!/^[a-z_0-9]+$/.test(id)||!['fish','coast','props'].includes(this.kind))throw Error('Invalid asset id');
  const source=window.LAKESIDE_ASSETS?.[this.kind]?.[id];
  let buffer;
  if(source){const raw=atob(source),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);buffer=bytes.buffer;}
  else{const response=await fetch('assets/models/'+this.kind+'/'+id+'.glb.gz');if(!response.ok||!response.body)throw Error('Model could not be loaded');
   const bytes=new Uint8Array(await response.arrayBuffer());
   // A server may already have undone the gzip (Content-Encoding); only unpack real gzip bytes.
   buffer=bytes[0]===0x1f&&bytes[1]===0x8b?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes.buffer;}
  const view=new DataView(buffer);if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)throw Error('Invalid GLB');
  let offset=12,json,bin;
  while(offset<buffer.byteLength){const n=view.getUint32(offset,true),kind=view.getUint32(offset+4,true);if(offset+8+n>buffer.byteLength)throw Error('Truncated GLB');
   if(kind===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,offset+8,n)));
   if(kind===0x004e4942)bin=new Uint8Array(buffer,offset+8,n);offset+=8+n;}
  if(!json||!bin)throw Error('Missing GLB chunks');
  const read=index=>{const a=json.accessors[index],b=json.bufferViews[a.bufferView],size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
   const bytes={5126:4,5125:4,5123:2,5121:1}[a.componentType];if(!size||!bytes)throw Error('Unsupported fish accessor');
   const q=a.extras?.q,s=a.extras?.s,dequant=a.componentType===5123&&Array.isArray(q)&&Array.isArray(s)&&q.length===size&&s.length===size;
   const data=a.componentType===5126||dequant?new Float32Array(a.count*size):new Uint32Array(a.count*size);
   const start=(b.byteOffset||0)+(a.byteOffset||0),stride=b.byteStride||size*bytes;
   const d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
   if(start+(a.count-1)*stride+size*bytes>bin.byteLength)throw Error('Fish accessor out of bounds');
   for(let i=0;i<a.count;i++)for(let j=0;j<size;j++){const p=start+i*stride+j*bytes;data[i*size+j]=a.componentType===5126?d.getFloat32(p,true):dequant?q[j]+d.getUint16(p,true)/65535*s[j]:a.componentType===5123?d.getUint16(p,true):a.componentType===5125?d.getUint32(p,true):d.getUint8(p);}
   return new T.BufferAttribute(data,size,!!a.normalized);
  };
  const group=new T.Group();
  const textures=new Map();
  const texture=async(index,srgb=false)=>{
   if(index===undefined)return null;const key=index+':'+srgb;if(textures.has(key))return textures.get(key);
   const def=json.textures[index],image=json.images[def.source??def.extensions?.EXT_texture_webp?.source];
   const v=json.bufferViews[image.bufferView];
   const bitmap=await createImageBitmap(new Blob([bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)],{type:image.mimeType}),{imageOrientation:'none',premultiplyAlpha:'none'});
   const map=new T.Texture(bitmap);map.flipY=false;map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;map.needsUpdate=true;textures.set(key,map);return map;
  };
  for(const mesh of json.meshes){for(const p of mesh.primitives){
   if(p.mode!==undefined&&p.mode!==4)throw Error('Unsupported primitive');const geometry=new T.BufferGeometry();
   for(const [key,name] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',_FIN:'finData',_PIV:'finPivot'}))if(p.attributes[key]!==undefined)geometry.setAttribute(name,read(p.attributes[key]));
   if(p.indices!==undefined)geometry.setIndex(read(p.indices));
   const def=json.materials[p.material],texIndex=def.pbrMetallicRoughness?.baseColorTexture?.index;
   const map=await texture(texIndex,true);
   const material=this.kind==='fish'?new T.MeshPhysicalMaterial({map,color:'#ffffff',metalness:.12,roughness:.35,clearcoat:.8,clearcoatRoughness:.16,alphaTest:.3,side:T.DoubleSide,envMapIntensity:.9}):
    new T.MeshStandardMaterial({map,normalMap:await texture(def.normalTexture?.index),roughnessMap:await texture(def.pbrMetallicRoughness?.metallicRoughnessTexture?.index),metalnessMap:await texture(def.pbrMetallicRoughness?.metallicRoughnessTexture?.index),metalness:this.kind==='props'?(def.pbrMetallicRoughness?.metallicFactor??0):0,roughness:.95,side:T.DoubleSide,envMapIntensity:.65});
   if(this.kind==='coast')material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float coastElevation;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoastElevation=(modelMatrix*vec4(transformed,1.)).y;');
    shader.fragmentShader='varying float coastElevation;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat dry=smoothstep(.15,.9,coastElevation);roughnessFactor*=mix(.35,1.,dry);diffuseColor.rgb*=mix(.63,1.,dry);');
   };
   const object=new T.Mesh(geometry,material);object.frustumCulled=false;group.add(object);
  }}
  const box=new T.Box3().setFromObject(group),center=box.getCenter(new T.Vector3()),extent=box.getSize(new T.Vector3());
  if(this.kind==='fish'){const scale=2.5/extent.x;group.children.forEach(m=>{m.geometry.translate(-center.x,-center.y,-center.z);m.geometry.scale(scale,scale,scale);});}
  group.userData={id,sourceSize:buffer.byteLength};
  if(this.kind==='fish'){
   group.userData.mouth=fishMouth(group,id);
   group.userData.sections=fishBodySections(group);
  }
  return group;
 }
}
window.FishLibrary=FishLibrary;
})();
