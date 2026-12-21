/* A closed hand and the cork touching it share one contact photograph.
 * Both cork ends are registered to the animated rod axis. */
(()=>{'use strict';
class FishingHands{
 constructor(scene,camera){
  this.camera=camera;this.canvas=document.createElement('canvas');this.canvas.id='human-hands';this.canvas.setAttribute('aria-hidden','true');document.getElementById('lake').insertAdjacentElement('afterend',this.canvas);
  this.displayCtx=this.canvas.getContext('2d');this.mask=document.createElement('canvas');this.ctx=this.mask.getContext('2d');
  this.armBuffer=document.createElement('canvas');this.armContext=this.armBuffer.getContext('2d');
  const assets=window.LAKESIDE_ASSETS || {};
  this.skins={
   gloves:[assets.handsAtlas || 'assets/hands/hands-atlas.webp',assets.rightGrip || 'assets/hands/right-grip.webp'],
   manicure:[assets.manicureAtlas || 'assets/hands/manicure-atlas.png',assets.manicureGrip || 'assets/hands/manicure-grip.png']
  };
  this.plates=new Map();
  this.ready=this.setSkin('gloves');
  this.resize=()=>{const dpr=Math.min(devicePixelRatio||1,1.5);for(const canvas of [this.canvas,this.mask]){canvas.width=Math.round(innerWidth*dpr);canvas.height=Math.round(innerHeight*dpr);}for(const c of [this.ctx,this.displayCtx])c.setTransform(dpr,0,0,dpr,0,0);};
  addEventListener('resize',this.resize);this.resize();this.anchors={};this.cropEdges={};
 }
 async setSkin(skin){
  if(!Object.hasOwn(this.skins,skin))return false;
  this.requestedSkin=skin;
  if(skin===this.skin)return true;
  // Decode both hands before swapping the grip and pinch together. A late
  // load must not undo a more recent choice or clear the current pair.
  if(!this.plates.has(skin)){
   const pair=this.skins[skin].map(url=>{
    const img=new Image();
    img.src=url;
    return img.decode().then(()=>img);
   });
   this.plates.set(skin,Promise.all(pair).then(([image,rightImage])=>({
    image,rightImage,rightCut:this.readArmCut(rightImage),leftContact:this.preparePinch(image)
   })));
  }
  try{
   const plates=await this.plates.get(skin);
   if(this.requestedSkin!==skin)return false;
   Object.assign(this,plates,{skin,loaded:true});
   return true;
  }catch(error){
   this.plates.delete(skin);
   if(this.requestedSkin===skin)throw error;
   return false;
  }
 }
 project(point){point.project(this.camera);return{x:(point.x*.5+.5)*innerWidth,y:(-.5*point.y+.5)*innerHeight};}
 preparePinch(atlas){
  const plate=document.createElement('canvas');
  const w=plate.width=atlas.naturalWidth/2,h=plate.height=atlas.naturalHeight;
  const ctx=plate.getContext('2d');
  // Bring the pads together by a few source pixels. Blend back to the
  // original proportions before reaching the wrist.
  const source=[0,82,126,168,247,h],dest=[0,82,141,159,247,h];
  for(let i=1;i<source.length;i++){
   ctx.drawImage(atlas,0,source[i-1],w,source[i]-source[i-1],0,dest[i-1],w,dest[i]-dest[i-1]);
  }
  return plate;
 }
 readArmCut(img){
  const probe=document.createElement('canvas'),w=probe.width=img.naturalWidth,h=probe.height=img.naturalHeight;
  const context=probe.getContext('2d');context.drawImage(img,0,0);
  const side=context.getImageData(w-1,0,1,h).data,bottom=context.getImageData(0,h-1,w,1).data;
  const cutoff=(rgba,length)=>{
   const solid=i=>rgba[4*i+3]>10;
   let first=0,last=length-1;
   while(first<length&&!solid(first))first++;
   while(last>first&&!solid(last))last--;
   return [Math.max(0,first-2),Math.min(length,last+2)];
  };
  return {side:cutoff(side,h),bottom:cutoff(bottom,w)};
 }
 paintArm(img,fold,blend,armY,scale){
  const w=img.naturalWidth,h=img.naturalHeight;
  const sampling=Math.min(1,scale*Math.min(devicePixelRatio||1,1.5)*1.5);
  const width=Math.ceil(w*sampling),height=Math.ceil((armY(h)-fold)*sampling);
  const buffer=this.armBuffer,ctx=this.armContext;
  if(buffer.width<width)buffer.width=Math.ceil(width/64)*64;
  if(buffer.height<height)buffer.height=Math.ceil(height/128)*128;
  ctx.clearRect(0,0,width,height);
  // Rasterize the stretching strips along integer rows before rotating the
  // arm onto the screen, so antialiasing cannot draw lines between them.
  const row=y=>Math.round((armY(y)-fold)*sampling);
  let from=fold;
  for(let i=1;i<=9;i++){
   const to=i<=8?fold+blend*i/8:h;
   const top=row(from),end=i===9?height:row(to);
   if(end>top)ctx.drawImage(img,0,from,w,to-from,0,top,width,end-top);
   from=to;
  }
  this.ctx.drawImage(buffer,0,0,width,height,0,fold,w,armY(h)-fold);
 }
 drawRight(front,butt){
  const c=this.ctx,img=this.rightImage,w=img.naturalWidth,h=img.naturalHeight;
  // Normalized centers of the two photographed cork end faces.
  const start={x:w*.091,y:h*.060},end={x:w*.392,y:h*.388};
  const sourceAngle=Math.atan2(end.y-start.y,end.x-start.x);
  const angle=Math.atan2(butt.y-front.y,butt.x-front.x)-sourceAngle;
  const scale=Math.hypot(butt.x-front.x,butt.y-front.y)/Math.hypot(end.x-start.x,end.y-start.y);
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const fold=h*.414;
  const point=(x,y)=>({x:front.x+scale*((x-start.x)*cos-(y-start.y)*sin),
                      y:front.y+scale*((x-start.x)*sin+(y-start.y)*cos)});
  // Extend only the forearm past the viewport. The fingers and both cork ends
  // keep their original contact geometry at every lift angle.
  const cut=this.rightCut;
  const blend=h*.075;
  const extra=y=>{
   const length=y-fold;
   return length<blend?length*length/(2*blend):length-blend/2;
  };
  const exitScale=(x,y)=>{
   const base=point(x,y),dx=-extra(y)*scale*sin,dy=extra(y)*scale*cos;
   const exitRight=dx>0?(innerWidth+8-base.x)/dx:Infinity;
   const exitBottom=dy>0?(innerHeight+8-base.y)/dy:Infinity;
   return Math.min(exitRight,exitBottom);
  };
  // The source touches both the right and bottom edges. Fit against the first
  // opaque side pixel too, so a diagonal edge never appears above the bottom.
  const stretch=Math.max(0,exitScale(w,cut.side[0]),exitScale(cut.bottom[0],h),exitScale(cut.bottom[1],h));
  const armY=y=>y+extra(y)*stretch;
  const bottom=armY(h);
  c.save();c.translate(front.x,front.y);c.rotate(angle);c.scale(scale,scale);c.translate(-start.x,-start.y);
  c.drawImage(img,0,0,w,fold+2,0,0,w,fold+2);
  this.paintArm(img,fold,blend,armY,scale);
  c.restore();
  this.cropEdges.right=Array.from({length:9},(_,i)=>i/8).flatMap(t=>[
   point(w,armY(cut.side[0]+(cut.side[1]-cut.side[0])*t)),
   point(cut.bottom[0]+(cut.bottom[1]-cut.bottom[0])*t,bottom)
  ]);
  this.rightForearm={wrist:point(w*.49,fold),elbow:point(w*.83,fold+(bottom-fold)*.72)};
  this.gripContact={front:point(start.x,start.y),butt:point(end.x,end.y)};
 }
 drawLeft(pin,scale,rotation,verticalScale){
  const c=this.ctx,img=this.leftContact,w=img.width,h=img.height;
  // Register the center of the original pinch between the finger pads.
  // Using the nail tip put both fingertips to the left of the knob.
  const u=w*.895,v=h*.101;
  c.save();c.translate(pin.x,pin.y);c.rotate(rotation);c.scale(scale,scale*verticalScale);
  // Keep the pinch in place, extending only the forearm below the viewport.
  const fold=Math.round(h*.48);
  const cos=Math.cos(rotation),sin=Math.sin(rotation);
  const lowerY=v+((innerHeight+6-pin.y)/scale+u*Math.abs(sin))/(cos*verticalScale);
  const end=Math.max(h,lowerY);
  if(end===h)c.drawImage(img,0,0,w,h,-u,-v,w,h);
  else{
   c.drawImage(img,0,0,w,fold+4,-u,-v,w,fold+4);
   c.drawImage(img,0,fold,w,h-fold,-u,fold-v,w,end-fold);
  }
  c.restore();
  this.cropEdges.left=Array.from({length:9},(_,i)=>{
   const x=(w*(.022+.428*i/8)-u)*scale,y=(end-v)*scale*verticalScale;
   return {x:pin.x+x*Math.cos(rotation)-y*Math.sin(rotation),y:pin.y+x*Math.sin(rotation)+y*Math.cos(rotation)};
  });
 }
 update(handle,knob,turns,lift,framing){
  this.ctx.clearRect(0,0,innerWidth,innerHeight);if(!this.loaded)return;
  handle.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  const projectGrip=y=>this.project(handle.localToWorld(new THREE.Vector3(0,y,0)));
  const right=projectGrip(-.11),front=projectGrip(.432),butt=projectGrip(-.653);
  const left=this.project(knob.getWorldPosition(new THREE.Vector3()));
  const lensScale=Math.tan(36*Math.PI/180)/Math.tan(this.camera.fov*Math.PI/360);
  const height=Math.min(innerHeight*.91,Math.max(innerHeight*.55,innerWidth*.64))*lensScale*.82/(1+.45*framing);
  const broadside=(1-Math.cos(turns*Math.PI*2))*.5;
  this.drawRight(front,butt);
  this.drawLeft(left,height/this.image.naturalHeight,Math.sin(turns*Math.PI*2)*.07-lift*.07,1+.20*broadside*(1-framing)*(1-lift));
  this.anchors={right,left};
 }
 compose(){
  this.displayCtx.clearRect(0,0,innerWidth,innerHeight);
  this.displayCtx.drawImage(this.mask,0,0,innerWidth,innerHeight);
 }
}
window.FishingHands=FishingHands;
})();
