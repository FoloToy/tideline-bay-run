/* Academy stationery, brass dies and the three paper hinges.
   All artwork lives in UV space. The writing and the two replies are native text. */
(function(root) {
  "use strict";
  const T=root.THREE, {sin,cos,PI,abs,pow}=Math, TAU=PI*2;
  function random(seed) {
    return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  }
  function path(c,points,stroke,width,fill,close=false) {
    c.beginPath();
    for (const [i,[x,y]] of points.entries()) i ? c.lineTo(x,y) : c.moveTo(x,y);
    if(close)c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function star(x,y,r,d=.27,branches=4) {
    return Array.from({length:branches*2},(_,i)=>[x+sin(i*PI/branches)*(i%2?r*d:r),y+cos(i*PI/branches)*(i%2?r*d:r)]);
  }
  function orbit(c,x,y,r,color,w,count=0,arc=TAU) {
    c.strokeStyle=color;c.lineWidth=w;
    if(count)c.setLineDash([2,r*TAU/count-2]);
    c.beginPath();c.arc(x,y,r,0,arc);c.stroke();c.setLineDash([]);
  }
  function grain(w,h,seed,card) {
    const a=document.createElement("canvas");a.width=w;a.height=h;
    const c=a.getContext("2d"),rand=random(seed);
    const g=c.createRadialGradient(w*.56,h*.42,0,w*.46,h*.48,w*.74);
    for(const [v,color] of [[0,"#fff8da"],[.38,"#fbeec9"],[.72,card?"#f3dfb1":"#efd2a1"],[.94,"#d09b5e"],[1,"#b17d42"]])
      g.addColorStop(v,color);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<420;i++){
      const x=rand()*w,y=rand()*h,r=11+rand()*w*.22;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,i%2?"#9951190a":"#fffff51d");g.addColorStop(1,"#eeb56100");
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
    }
    for(let i=0;i<18000;i++) {
      const x=rand()*w,y=rand()*h,t=rand()*TAU,r=rand()*rand()*16;
      path(c,[[x,y],[x+cos(t)*r,y+sin(t)*r]],i%2?"#fffef74d":"#75320e12",.5+rand());
    }
    for(let i=0;i<47;i++){
      c.strokeStyle="rgba(110,54,11,"+(.042*(1-i/47)**2)+")";c.strokeRect(i,i,w-i*2,h-i*2);
    }
    const image=c.getImageData(0,0,w,h),p=image.data;
    for(let i=0;i<p.length;i+=4){
      const n=(rand()-.5)*15;
      p[i]+=n;p[i+1]+=n;p[i+2]+=n;
    }
    c.putImageData(image,0,0);
    return a;
  }
  function bevel(c,w,h,n,color,size) {
    const r=24;
    c.beginPath();c.moveTo(n+r,n);c.lineTo(w-n-r,n);
    c.quadraticCurveTo(w-n-r,n+r,w-n,n+r);c.lineTo(w-n,h-n-r);
    c.quadraticCurveTo(w-n-r,h-n-r,w-n-r,h-n);c.lineTo(n+r,h-n);
    c.quadraticCurveTo(n+r,h-n-r,n,h-n-r);c.lineTo(n,n+r);
    c.quadraticCurveTo(n+r,n+r,n+r,n);c.closePath();
    c.strokeStyle=color;c.lineWidth=size;c.stroke();
  }
  function filigree(c,w,h,n,ink,night) {
    const gold=night?"#efca7a":"#b57e36";
    for(const i of [-1,1]) for (const j of [-1,1]) {
      c.save();c.translate(i<0?w:0,j<0?h:0);c.scale(i,j);c.translate(n,n);
      path(c,star(9,9,19,.21),null,0,ink,true);
      path(c,[[0,103],[0,58],[28,47],[47,28],[58,0],[103,0]],gold,2);
      path(c,[[0,81],[42,42],[81,0]],ink,3);
      for (const s of [1,-1]) {
        c.save();if(s<0)c.transform(0,1,1,0,0,0);
        path(c,[[17,16],[26,10],[65,7],[102,6],[140,0]],gold,1.8);
        path(c,[[6,118],[13,93],[10,83],[7,95]],gold,1.2,ink,true);
        path(c,[[18,68],[39,49],[48,43],[37,56]],ink,1.5,gold,true);
        c.restore();
      }
      c.restore();
    }
  }
  // The stationery carries an ink engraving of the western observatory.
  function engraving(c,x,y,w) {
    const rand=random(124),ink="#614821",gold="#84582d";
    c.save();c.translate(x,y);c.scale(w/600,w/600);c.globalAlpha=.52;
    for(let i=0;i<62;i++) {
      const x=rand()*600,h=rand()*37;
      path(c,[[x,0],[x+6,-h],[x+13,1]],gold,1,ink);
    }
    function tower(x,b,w,h,spire,dome){
      const y=-b-h;
      c.fillStyle="#907044";c.fillRect(x,y,w,h);
      c.fillStyle=ink;c.fillRect(x,y,w*.22,h);
      for(let i=0;i<w*.5;i+=4)path(c,[[x+i,y+3],[x+i,-b]],ink,.81);
      if(dome){
        c.fillStyle=ink;c.beginPath();c.arc(x+w/2,y,w*.5,PI,TAU);c.fill();
        for(const r of [.09,.21,.37,.46]){
          c.strokeStyle="#eed09b";c.beginPath();c.ellipse(x+w/2,y,w*r,w*.49,0,PI,TAU);c.stroke();
        }
        path(c,[[x+w*.46,y-w*.5],[x+w*.5,y-spire],[x+w*.54,y-w*.5]],ink,2.7,ink);
      }else path(c,[[x-5,y],[x+w*.53,y-spire],[x+w+5,y]],ink,1.3,ink);
      path(c,[[x-4,y+4],[x+w+4,y+4]],"#f1d9ac",3);
      for(let i=10;i<h-9;i+=19)for(let k=6;k<w-5;k+=10) {
        path(c,[[x+k,y+i+8],[x+k,y+i],[x+k+2,y+i-4],[x+k+4,y+i],[x+k+4,y+i+8]],null,0,"#f8e5bf");
      }
    }
    for(let i=0;i<17;i++) {
      const x=46+i*29,h=(1-abs(x-300)/280)*74+rand()*35;
      tower(x,3,26+rand()*27,h,rand()*84+9,i%7===4);
    }
    tower(176,24,42,115,145);tower(251,22,98,98,89,true);tower(388,4,44,105,87);
    for(let i=0;i<11;i++)tower(52+i*39,1,46,16+rand()*26,11);
    path(c,[[0,0],[600,0]],ink,6);
    c.restore();
  }
  // A double struck compass in gold and dark enamel, shared by the folded
  // sheet and its letterhead. Keep this on the UV so it follows the hinges.
  function compass(c,x,y,r) {
    const ink="#754119",metal="#dba349";
    c.save();c.translate(x,y);c.scale(r/100,r/100);
    orbit(c,0,0,82,ink,1.86);
    orbit(c,0,0,73,ink,5.8,60);
    for(const s of [1,-1]) {
      path(c,[[0,-97*s],[84*s,49*s],[-84*s,49*s]],ink,1.9,"#ffea9434",true);
      for(const u of [1,-1]) path(c,star(u*83,s*49,7,.22),null,0,metal,true);
    }
    c.fillStyle="#173639";c.beginPath();c.arc(0,0,51,0,TAU);c.fill();
    orbit(c,0,0,51,ink,2.8);orbit(c,0,0,47,metal,1.9);
    c.save();c.scale(.83,1);path(c,star(0,0,57,.26),ink,1,"#fcd883",true);
    path(c,[[0,-51],[7,0],[0,44],[-7,0]],null,0,"#fff5cf",true);
    path(c,[[0,-38],[7,0],[0,29]],null,0,"#e8b056",true);
    c.restore();c.restore();
  }
  function ribbon() {
    const cover=document.createElement("canvas");cover.width=1400;cover.height=486;
    const c=cover.getContext("2d");
    const w=cover.width,h=cover.height,ink="#78441c";
    c.drawImage(grain(w,h,371,true),0,0);
    bevel(c,w,h,28,ink,3);bevel(c,w,h,37,"#b98734",2);
    filigree(c,w,h,39,ink);
    for(const side of [-1,1]) {
      c.save();c.translate(w/2,h/2);c.scale(side,1);
      path(c,[[184,0],[554,0]],ink,3);
      path(c,[[194,9],[507,9]],"#ad7735",2);
      for(const [x,r] of [[577,23],[612,8],[157,9]])
        path(c,star(x,0,r,.21),null,0,ink,true);
      for(let j=0;j<11;j++){
        const x=205+j*32;
        path(c,star(x,-22-29*sin(PI*(j/10)),10-j*.5,.19),null,0,"#b2823d",true);
      }
      c.restore();
    }
    compass(c,w/2,h/2,151);
    return cover;
  }

  let plate;
  function paintPage(canvas) {
    if(plate) return canvas;
    plate=document.createElement("canvas");
    canvas.width=1400;canvas.height=1460;
    drawPage(plate);
    stamp(canvas,1.04);
    return canvas;
  }
  function stamp(canvas,ratio){
    const c=canvas.getContext("2d"), w=canvas.width,h=canvas.height;
    const r=Math.min(112,w*ratio*.069);
    c.drawImage(plate,0,0);
    c.save();c.scale(1,h/w/ratio);
    const y=.131*w*ratio;
    compass(c,w/2,y,r);
    c.font="bold 29px Georgia,serif";c.textAlign="center";c.textBaseline="middle";c.fillStyle="#73451c";
    c.fillText("F O L O",w/2-r-94,y);
    c.fillText("M A G I C",w/2+r+96,y);
    c.restore();
  }
  function drawPage(canvas) {
    const w=canvas.width=1400,h=canvas.height=1460;
    const c=canvas.getContext("2d");c.drawImage(grain(w,h,958,true),0,0);
    bevel(c,w,h,33,"#84531e",2);bevel(c,w,h,41,"#bb8d4d",4);
    bevel(c,w,h,49,"#ad7e42",1);
    filigree(c,w,h,51,"#71431f");
    const ink="#865522";
    c.save();c.globalAlpha=.39;
    for(const r of [201,212,215,242])orbit(c,w/2,-134,r,ink,r===212?4:1);
    orbit(c,w/2,-134,230,ink,7,128);
    for(const s of [-1,1]) {
      for(const r of [612,625,631]){
        const x=w/2+s*574;
        orbit(c,x,-489,r,ink,r===625?2:1);
      }
      for(let i=0;i<4;i++)path(c,star(w/2+s*(318+i*83),182-i*4,i===1?14:7),null,0,ink,true);
    }
    c.restore();
    for(const s of [-1,1]) {
      const x=w/2;
      path(c,[[x+s*54,485],[x+s*364,485]],"#825328",1.5);
      path(c,star(x+s*31,485,6),null,0,ink,true);
    }
    path(c,star(w/2,485,19),null,0,ink,true);
    engraving(c,134,1026,317);
    path(c,[[109,1044],[w-109,1044]],"#9e754344",1.5);
    const rand=random(34);
    for(let i=0;i<85;i++){
      const x=93+rand()*521,y=782+rand()*211;
      path(c,star(x,y,rand()**5*10+1,.17),null,0,"#99612977",true);
    }
    for(const y of [h/3,h*2/3]) {
      const g=c.createLinearGradient(0,y-17,0,y+17);
      g.addColorStop(0,"#50362100");g.addColorStop(.483,"#85532212");
      g.addColorStop(.5,"#ffffed79");g.addColorStop(1,"#fffbde00");
      c.fillStyle=g;c.fillRect(8,y-17,w-16,34);
    }
    return canvas;
  }
  function outside(base,style) {
    const w=base.width,h=base.height,canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const c=canvas.getContext("2d");
    c.drawImage(base,0,0);
    const flap=style==="flap", blue=style==="lining";
    const ink=blue?"#c99b4b":"#704218",gold=blue?"#ffdf89":"#b17a29";
    if(blue) {
      const g=c.createRadialGradient(w/2,h*.45,23,w/2,h*.46,w*.6);
      g.addColorStop(0,"#226267");g.addColorStop(1,"#102337");
      c.fillStyle=g;c.fillRect(0,0,w,h);
      const rand=random(675);
      for (let i=0;i<384;i++)path(c,star(rand()*w,rand()*h,rand()**5*11+1),null,0,gold,true);
    }
    if(style==="side") {
      const g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,"#6b3e177e");g.addColorStop(1,"#b66a2c0e");
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }
    bevel(c,w,h,23,ink,2.86);bevel(c,w,h,32,gold,1.7);
    filigree(c,w,h,33,ink,blue);
    const x=w/2,y=h*.566;
    if(flap || blue) {
      for(const f of [-1,1]){
        for(const k of [1,2]) {
          c.beginPath();c.moveTo(x+f*(x-42),47+k*17);c.bezierCurveTo(x+f*572,194+14*k,x+f*307,336+k*13,x+f*95,y-32-14*k);
          c.strokeStyle=k===2?gold:ink;c.lineWidth=k===1?1.5:3;c.stroke();
        }
        for(let i=0;i<6;i++)path(c,star(x+f*(323+i*61),191-i*12,3.8+(i%3)*4.5),null,0,gold,true);
      }
      for(const r of [186,193,236])orbit(c,x,y,r,gold,2.3);
      orbit(c,x,y,205,ink,5.2,91);
      // Four-pointed northern star around the red wax.
      for (let i=0;i<24;i++) {
        const t=i*TAU/24;
        c.save();c.translate(x,y);c.rotate(t);
        path(c,[[0,-(i%3?181:221)],[15,-128],[-15,-128]],ink,1,gold,true);
        c.restore();
      }
      if (!blue) {
      c.save();
      c.font='600 33px "Times New Roman", serif';
      c.fillStyle=ink;c.textAlign="center";
      const text="F O L O   ·   M A G I C";
      for(const [i,ch] of Array.from(text).entries()) {
        c.save();c.translate(x,y);c.rotate((i-(text.length-1)*.5)*.071);c.fillText(ch,0,-254);c.restore();
      }
      c.restore();
      }
      path(c,star(x,116,35,.22),null,0,gold,true);
      path(c,[[x-212,116],[x-37,116]],ink,1.6);path(c,[[x+37,116],[x+212,116]],ink,1.6);
    } else if(style==="pocket") {
      for(const r of [181,190,229])orbit(c,x,y,r,gold,r===190?4:1);
      orbit(c,x,y,204,ink,7,80);
      for(const s of [-1,1]) {
        for(const k of [0,1]){
          path(c,[[x+s*142,h*.506+11+k*13],[x+s*(x-47),h-66+k*13]],gold,2);
          path(c,[[x+s*(255+k*53),h-132],[x+s*151,h-132]],ink,1.6);
        }
        path(c,star(x+s*337,h-132,17),null,0,gold,true);
      }
    } else {
      for (const i of [-1,1]) for(const j of [-1,1]) {
        const x=i<0?0:w,y=j<0?0:h;
        for(const r of [191,245,259,276])orbit(c,x,y,r,gold,r===259?5:2,r===259?90:0);
        path(c,star(x-i*84,y-j*286,18,.21),null,0,ink,true);
      }
    }
    return canvas;
  }

  function map(canvas) {
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    return tex;
  }
  function add(parent,geo,mat,z=0) {
    const m=new T.Mesh(geo,mat);
    m.position.z=z;
    parent.add(m);
    return m;
  }
  function sealDie(env) {
    const die=new T.Group();
    const wax=new T.MeshStandardMaterial({color:0xa71418,roughness:.319,metalness:.114,envMap:env,envMapIntensity:.69,side:T.DoubleSide});
    const berry=wax.clone();berry.color.setHex(0x780911);
    const bright=wax.clone();bright.color.setHex(0xc5241d);
    const gilt=new T.MeshStandardMaterial({color:0xffc561,roughness:.31,metalness:.78,envMap:env,envMapIntensity:.85});
    // Cooled, irregular pooled edge with a compressed centre.
    const V=[],I=[],profile=[[.001,.041],[.153,.041],[.162,.039],[.166,.029],[.176,.032],[.185,.058],[.201,.067],[.224,.055],[.243,.027],[.239,.006],[.218,0],[.005,0]];
    const N=124;
    for(const [j,[r,z]] of profile.entries())for(let i=0;i<N;i++) {
      const k=V.length/3,a=i*TAU/N,h=Math.max(0,Math.min(1,(r-.151)/.079));
      const w=.009*sin(3*a)+.004*cos(11*a+.721)+.008*sin(7*a)+.005*cos(4*a);
      V.push(cos(a)*(r+w*h),sin(a)*(r+w*h),z+(.004*sin(5*a)+.002*sin(12*a))*h);
      if(j>0){
        const b=i===N-1?k-N+1:k+1;
        I.push(k-N,k,b,b,b-N,k-N);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(V,3));geo.setIndex(I);geo.computeVertexNormals();
    add(die,geo,wax);
    const ring=(r,width,mat,z)=>add(die,new T.TorusGeometry(r,width,8,96),mat,z);
    ring(.154,.0047,bright,.042);ring(.136,.0031,gilt,.043);
    ring(.121,.0041,berry,.041);ring(.084,.0046,bright,.043);
    for(let i=0;i<2;i++){
      const p=[0,1,2,3].map(j=>new T.Vector3(.115*sin(TAU*j/3+PI*i),.115*cos(TAU*j/3+PI*i),.048));
      for(let j=0;j<3;j++)add(die,new T.TubeGeometry(new T.LineCurve3(p[j],p[j+1]),2,.0037,5),bright);
    }
    for(let i=0;i<16;i++) {
      const a=i*TAU/16;
      const s=add(die,new T.SphereGeometry(i%4===0?.0079:.0047,8,5),gilt,.043);
      s.position.set(.121*sin(a),.121*cos(a),.044);
    }
    const shape=new T.Shape(star(0,0,.113,.248).map(([x,y])=>new T.Vector2(x*.813,y)));
    add(die,new T.ExtrudeGeometry(shape,{depth:.009,bevelThickness:.004,bevelSize:.004,bevelSegments:3}),gilt,.048);
    const gem=add(die,new T.OctahedronGeometry(.02),berry,.067);gem.scale.set(.58,1.72,.57);
    return die;
  }
  function envelope(env,page) {
    const root=new T.Group(), seal=sealDie(env);
    const x=1.22,y=.739,base=grain(1500,904,740,false);
    const side=map(outside(base,"side")),belly=map(outside(base,"pocket")),cover=map(outside(base,"flap")),lining=map(outside(base,"lining"));
    const insert=new T.Group(),flap=new T.Group(), pocket=new T.Group();
    const rect=[[-x,y],[-x,-y],[x,-y],[x,y]];
    const top=[[-x,y],[-x,.684],[-.87,.449],[-.287,.021],[-.109,-.127],[-.046,-.157],[.046,-.157],[.109,-.127],[.287,.021],[.87,.449],[x,.684],[x,y]];
    const under=[[-x,-y],[x,-y],[x,-.648],[.358,-.046],[.18,.032],[-.18,.032],[-.358,-.046],[-x,-.648]];
    function piece(parent,points,map,z,hinge=0,back=false){
      const geo=new T.ShapeGeometry(new T.Shape(points.map(([x,y])=>new T.Vector2(x,y))));
      const a=geo.attributes.position,b=geo.attributes.uv;
      for(let i=0;i<a.count;i++)b.setXY(i,.5+a.getX(i)/(2*x),.5+a.getY(i)/(2*y));
      geo.translate(0,-hinge,0);
      const mat=new T.MeshStandardMaterial({map,roughness:.72,side:back?T.BackSide:T.FrontSide});
      return add(parent,geo,mat,z);
    }
    root.add(pocket,insert);
    piece(pocket,rect,lining,-.046);
    piece(pocket,rect,belly,-.047,0,true);
    for(const s of [-1,1]){
      piece(pocket,[[x*s,y],[x*s,-y],[-s*.091,-.118],[-s*.047,-.012]],side,.029);
    }
    piece(pocket,under,belly,.033);
    // Thin shadows along the paste lines are attached to the paper, not the camera.
    function seam(points,z,mat){
      const pts=points.map(([x,y])=>new T.Vector3(x,y,z));
      const geo=new T.BufferGeometry().setFromPoints(pts);
      const line=new T.Line(geo,mat);pocket.add(line);return line;
    }
    const ink=new T.LineBasicMaterial({color:0x805624,transparent:true,opacity:.57});
    const shade=new T.LineBasicMaterial({color:0x744111,transparent:true,opacity:.55});
    seam(under.slice(2),.035,ink);
    seam(top.slice(1,-1),.042,shade);
    flap.position.set(0,y,.048);pocket.add(flap);
    piece(flap,top,cover,.003,y);
    piece(flap,top,lining,0,y,true);
    seal.position.set(0,-.083,.057);pocket.add(seal);
    const circle=document.createElement("canvas");circle.width=circle.height=192;
    const c=circle.getContext("2d"),gradient=c.createRadialGradient(96,96,21,96,96,96);
    gradient.addColorStop(0,"#1b0706d6");gradient.addColorStop(.68,"#381410ad");gradient.addColorStop(1,"#36140000");
    c.fillStyle=gradient;c.fillRect(0,0,192,192);
    const shadow=add(pocket,new T.PlaneGeometry(.628,.628),
      new T.MeshBasicMaterial({map:map(circle),transparent:true,depthWrite:false}),.055);
    shadow.position.y=-.124;
    const texture=map(page);
    const width=2.236,h=width*1460/1400/3;
    const paper=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false});
    const band=add(insert,new T.PlaneGeometry(width,h),new T.MeshBasicMaterial({
      map:map(ribbon()),transparent:true,depthWrite:false,toneMapped:false
    }),.003);
    const pageTop=new T.Group(),pageBottom=new T.Group();
    function third(parent,idx) {
      const plane=new T.PlaneGeometry(width,h,6,5);
      const u=plane.attributes.uv;
      for(let i=0;i<u.count;i++)u.setY(i,(u.getY(i)+idx)/3);
      plane.translate(0,(idx-1)*h/2,0);
      const obj=add(parent,plane,paper.clone());
      return obj;
    }
    insert.add(pageTop,pageBottom);
    pageTop.position.set(0,h/2,-.004);
    pageBottom.position.set(0,-h/2,-.009);
    const sheets=[third(pageBottom,0),third(insert,1),third(pageTop,2)];
    return {root,pocket,flap,seal,insert,width,h,
      fit(ratio){stamp(page,ratio);texture.needsUpdate=true;},
      open(peel,turn,rise,unfold) {
        seal.position.z=.057+.368*peel;
        seal.rotation.set(.34*peel,-.21*peel,-.126-.92*peel);
        seal.scale.setScalar(1.004+.155*sin(PI*peel)-peel**4);
        seal.visible=peel<.999;
        shadow.visible=peel<.999;
        shadow.material.opacity=1-peel;
        shade.opacity=.55*(1-turn);
        flap.rotation.x=-PI*turn;
        flap.position.z=.048-.107*Math.max(0,(turn-.5)*2);
        insert.position.y=1.21*rise;
        band.material.opacity=1-T.MathUtils.smoothstep(unfold,.12,.948);
        band.visible=unfold<.949;
        band.material.color.setScalar(.78+.22*rise);
        // A letter folded into thirds. Open the top first, then the lower panel.
        pageTop.rotation.x=-3.123*(1-Math.min(1,unfold*1.22));
        pageBottom.rotation.x=3.131*(1-Math.max(0,unfold*1.21-.21));
        for(const obj of sheets) obj.material.color.setScalar(.75+.25*unfold-.326*abs(sin(obj.parent.rotation.x)));
      }
    };
  }
  root.AcademyStationery={paintPage,envelope,random};
})(window);
