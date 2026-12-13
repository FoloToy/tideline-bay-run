// Physical tip motions, independent of the game's tilt and gyro transforms.
// A quarter turn of the grip rotates both acceleration and angular rate.
function wandMotion(id,bank=0,width=42){
  const a=bank*Math.PI/180, c=Math.cos(a),s=Math.sin(a);
  const roll=([x,y,z])=>[x*c+z*s,y,z*c-x*s];
  const frames=[];
  let g=[0,1,0];
  const add=(vx,vy,keys=2)=>{
    const x=-vx/0.04,z=vy/0.04;
    const [a,b,d]=g;
    const h=Math.hypot(x,z)||1,u=x/h,v=z/h;
    const angle=h*.04*Math.PI/180,k=Math.sin(angle),q=1-Math.cos(angle);
    g=[a+k*b*v+q*v*(d*u-a*v),b+k*(d*u-a*v)-q*b,d-k*b*u+q*u*(a*v-d*u)];
    frames.push({a:roll(g).map(n=>Math.round(n*1000)),gyro:roll([x,0,z]).map(Math.round),keys});
  };
  const line=(dx,dy,n)=>{for(let i=0;i<n;i++)add(width*dx/n,width*dy/n);};
  add(0,0);
  if(id==="stupefy")line(1,0,9);
  if(id==="protego")line(0,-1,10);
  if(id==="terra")line(0,1,10);
  if(id==="expelliarmus"){line(.8,0,8);line(-.8,.7,10);line(.8,0,8);}
  if(id==="patronum"){
    const at=i=>Math.PI*2*i/26;
    for(let i=1;i<=26;i++)add(width*(Math.sin(at(i))-Math.sin(at(i-1)))/2,width*(Math.cos(at(i-1))-Math.cos(at(i)))/2);
  }
  add(0,0);add(0,0,0);add(0,0,0);
  return frames;
}
module.exports=wandMotion;
