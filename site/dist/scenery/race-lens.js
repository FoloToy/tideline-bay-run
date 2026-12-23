/* Finishing pass for the rain race: wet-road reflections, volumetric spray, camera blur, bloom and grade.
   Everything is derived from the current frame. Alpha below .5 is wet tarmac, near .75 is bodywork. */
window.BayLens = (() => {
  'use strict';
  const T = THREE, S = window.BayStorm, {LAMPS, CARS} = S;
  const VERTEX = 'varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const SPACE = `varying vec2 uv0;uniform highp sampler2D depthMap;uniform mat4 unproject,project;uniform vec3 eye,upNear,upFar;uniform vec2 range;
    vec3 worldAt(vec2 uv){vec4 p=unproject*vec4(uv*2.-1.,textureLod(depthMap,uv,0.).r*2.-1.,1.);return p.xyz/p.w;}
    float deepAt(vec2 uv){float z=textureLod(depthMap,uv,0.).r;return range.x*range.y/(range.y-z*(range.y-range.x));}
    vec3 roadUp(float dist){return normalize(mix(upNear,upFar,smoothstep(6.,60.,dist)));}
    float waterOf(float a){return clamp((.46-a)/.42,0.,1.);}`;

  // Light scattered by rain between the lens and the scene: closed-form for lamps, a sweeping cone for the lighthouse.
  const HAZE = `${S.LIGHT}${SPACE}uniform vec4 beacon;uniform vec3 sweep;
    void main(){
      vec3 p=worldAt(uv0),ray=p-eye;float len=min(length(ray),220.);ray=normalize(ray);vec3 c=vec3(0.);
      for(int i=zero;i<${LAMPS};i++){
        vec3 q=lampPos[i].xyz-eye;float b=dot(q,ray),h=sqrt(max(dot(q,q)-b*b,0.)+1.6);
        float drop=smoothstep(3.5,-5.,eye.y+ray.y*clamp(b,0.,len)-lampPos[i].y);
        c+=lampCol[i]*lampPos[i].w*(atan((len-b)/h)+atan(b/h))/h*mix(.35,1.,drop)*.000034;
      }
      for(int i=zero;i<${CARS};i++){if(float(i)>=most)break;
        vec3 q=tailPos[i].xyz-eye;float b=dot(q,ray),h=sqrt(max(dot(q,q)-b*b,0.)+.10);
        c+=vec3(1.,.045,.025)*tailPos[i].w*(atan((len-b)/h)+atan(b/h))/h*.0015;
      }
      if(beacon.w>0.){
        vec3 w=eye-beacon.xyz;float b=dot(ray,sweep),d=dot(ray,w),e=dot(sweep,w),m=max(1.-b*b,.0009);
        float along=clamp((b*e-d)/m,0.,len),run=max((e-b*d)/m,0.);
        vec3 gap=eye+ray*along-beacon.xyz-sweep*run;float wide=.5+run*.050;
        c+=vec3(1.,.90,.70)*beacon.w*exp(-sq(length(gap)/wide))*smoothstep(0.,3.,run)*wide/sqrt(m+.02)/(1.+run*run*.0010)*.020;
      }
      gl_FragColor=vec4(c,0.);
    }`;

  const REFLECT = `${SPACE}${S.SKY_UV}uniform sampler2D frame,mist,skyMap;uniform int zero;uniform float march,stride;
    void main(){
      float tag=texelFetch(frame,ivec2(uv0*vec2(textureSize(frame,0))),0).a;
      if(tag>.5){gl_FragColor=vec4(0.);return;}
      vec3 p=worldAt(uv0),v=p-eye;float dist=length(v);v/=dist;
      vec3 n=roadUp(dist),r=reflect(v,n);r.y=max(r.y,.004);p+=n*(.015+dist*.0012);
      vec3 sky=textureLod(skyMap,skyUV(r),2.5).rgb;
      float t=.10,last=0.,hit=0.;vec2 at=uv0;vec4 fog=vec4(0.);
      for(int i=zero;i<30;i++){
        if(float(i)>=march)break;
        vec4 q=project*vec4(p+r*t,1.);if(q.w<.15)break;
        vec2 uv=q.xy/q.w*.5+.5;if(uv.x<0.||uv.x>1.||uv.y>1.||uv.y<0.)break;
        if(i%3==2){vec4 m=textureLod(mist,uv,0.);if(m.a>fog.a||m.a==0.)fog=max(fog,m);}
        float s=deepAt(uv),gap=q.w-s;
        if(gap>0.&&gap<.30+(t-last)*1.5&&s<range.y*.6){
          float lo=last,hi=t;
          for(int j=zero;j<4;j++){float mid=(lo+hi)*.5;vec4 k=project*vec4(p+r*mid,1.);vec2 w=k.xy/k.w*.5+.5;if(k.w>deepAt(w))hi=mid;else lo=mid;}
          q=project*vec4(p+r*hi,1.);at=q.xy/q.w*.5+.5;t=hi;hit=1.;break;
        }
        last=t;t=t*stride+.03;
      }
      vec3 c=sky;
      if(hit>.5){vec2 e=min(at,1.-at);vec4 m=textureLod(mist,at,0.);
        vec3 s=min(textureLod(frame,at,0.).rgb,vec3(7.))*(1.-m.a)+m.rgb;c=mix(sky,s,smoothstep(0.,.07,min(e.x,e.y)));}
      else c=c*(1.-fog.a*.8)+fog.rgb*.8;
      gl_FragColor=vec4(c,.03+.97*clamp(hit>.5?t/60.:1.,0.,1.));
    }`;
  // Water roughness turns reflections into long vertical streaks, more so the further the ray travelled.
  const STREAK = `${SPACE}uniform sampler2D frame,refl;uniform float height;uniform vec2 axis;
    void main(){
      vec4 o=textureLod(refl,uv0,0.);if(o.a<.01){gl_FragColor=o;return;}
      float water=waterOf(textureLod(frame,uv0,0.).a),dist=length(worldAt(uv0)-eye),run=(o.a-.03)/.97*60.;
      float rough=mix(.30,.055,water),reach=clamp(rough*run/(run+dist*.55)*height*.42,1.,height*.16);
      if(axis.x>0.)reach=max(1.,reach*.09);
      vec4 sum=vec4(0.);float w=0.;
      for(int i=-6;i<=6;i++){
        float k=float(i)/6.;vec4 s=textureLod(refl,uv0+axis*k*reach,0.);float g=exp(-k*k*2.6)*step(.01,s.a);
        sum+=s*g;w+=g;
      }
      gl_FragColor=vec4(sum.rgb/w,o.a);
    }`;
  const COMBINE = `${SPACE}${S.NOISE}uniform sampler2D frame,refl,mist;uniform float clock,sheen;uniform vec2 texel;
    void main(){
      vec4 f=texture2D(frame,uv0);vec3 c=f.rgb;float road=smoothstep(.56,.48,f.a)*sheen;
      if(road>0.){
        vec3 p=worldAt(uv0),v=p-eye;float dist=length(v);v/=dist;float water=waterOf(f.a),nv=max(dot(-v,roadUp(dist)),.012);
        float near=1.-smoothstep(12.,60.,dist);
        vec2 warp=vec2(vnoise(p.xz*3.2+clock*.8)+.5*vnoise(p.xz*8.-clock),vnoise(p.zx*2.6-clock*.7)+.5*vnoise(p.zx*7.+clock))-.75;
        vec2 uv=uv0+warp*vec2(.010,.022)*mix(1.,.45,water)*(.25+.75*near)*min(1.,dist*.12);
        vec4 r=textureLod(refl,uv,0.);if(r.a<.01)r=textureLod(refl,uv0,0.);
        float fres=.02+.98*pow(1.-nv,5.);
        c+=r.rgb*road*fres*mix(.52,.98,water);
      }
      vec4 m=(texture2D(mist,uv0+texel*vec2(.8,.8))+texture2D(mist,uv0+texel*vec2(-.8,.8))+texture2D(mist,uv0+texel*vec2(.8,-.8))+texture2D(mist,uv0-texel*vec2(.8,.8)))*.25;
      c=c*(1.-m.a)+m.rgb;
      gl_FragColor=vec4(min(max(c,vec3(0.)),vec3(24.)),abs(f.a-.75)<.12?0.:1.);
    }`;
  /* Every frame is drawn a fraction of a pixel off from the last, and this pass lays it over the frames before it, each point followed
     back to where it was: through the lens for the scenery, with its car for bodywork. A few frames together hold far more detail than
     one, so the picture stays sharp at canvas size while the scene itself is drawn with fewer pixels. What no longer fits is let go. */
  const GATHER = `${SPACE}uniform sampler2D frame,past;uniform vec2 inner,outer,jit;uniform mat4 before,carIn[${CARS}],carWas[${CARS}];uniform vec3 carSpot[${CARS}];uniform float fresh;uniform int zero;
    float peak(vec3 c){return max(c.r,max(c.g,c.b));}
    vec3 calm(vec3 c){return c/(1.+peak(c));}
    vec3 pack(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
    vec3 open(vec3 c){float t=c.x-c.z;c=max(vec3(t+c.y,c.x+c.z,t-c.y),vec3(0.));return c/max(1.-peak(c),.03);}
    // How far away the picture before was at this point, at the nearest (below zero for bodywork) and the farthest of four spots about
    // a drawn pixel apart.
    vec2 stood(vec2 uv,float reach){vec2 box=vec2(textureSize(past,0)),v=vec2(9999.,0.);ivec2 top=ivec2(box)-1;
      for(int k=0;k<4;k++){float d=texelFetch(past,clamp(ivec2(uv*box+vec2(k&1,k>>1)*2.*reach-reach),ivec2(0),top),0).a;if(abs(d)<abs(v.x))v.x=d;v.y=max(v.y,abs(d));}return v;}
    // Five taps that keep an image from softening each time it is moved by part of a pixel. Lamps are calmed first and the result stays
    // within what was tapped, or a bright strip would ring in false colours.
    vec3 bring(vec2 uv){
      vec2 box=vec2(textureSize(past,0)),p=uv*box,c=floor(p-.5)+.5,f=p-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d;
      vec2 lo=(c-1.)/box,hi=(c+2.)/box,mid=(c+d/m)/box;
      vec3 o=calm(textureLod(past,mid,0.).rgb),n=calm(textureLod(past,vec2(mid.x,lo.y),0.).rgb),s=calm(textureLod(past,vec2(mid.x,hi.y),0.).rgb),l=calm(textureLod(past,vec2(lo.x,mid.y),0.).rgb),r=calm(textureLod(past,vec2(hi.x,mid.y),0.).rgb);
      float wo=m.x*m.y,wn=m.x*a.y,ws=m.x*e.y,wl=a.x*m.y,wr=e.x*m.y;
      return clamp((o*wo+n*wn+s*ws+l*wl+r*wr)/(wo+wn+ws+wl+wr),min(o,min(min(n,s),min(l,r))),max(o,max(max(n,s),max(l,r))));
    }
    // Where the surface at this depth was in the picture before, and how far away. Road beside a car can stand a little above its wheels,
    // so what is not marked as bodywork only goes along with the car well clear of the ground.
    vec3 back(float z,float road){
      vec4 h=unproject*vec4((uv0-jit)*2.-1.,z*2.-1.,1.);vec3 p=h.xyz/h.w;
      for(int i=zero;i<${CARS};i++){vec3 g=p-carSpot[i];if(dot(g,g)>11.)continue;vec3 l=(carIn[i]*vec4(p,1.)).xyz;if(l.y<(road<.5?-.12:.2)||abs(l.x)>1.25||abs(l.z)>3.1)continue;p=(carWas[i]*vec4(l,1.)).xyz;break;}
      vec4 q=before*vec4(p,1.);return vec3(q.xy/q.w*.5+.5,q.w);
    }
    void main(){
      vec2 at=(uv0-jit)*inner;ivec2 base=ivec2(floor(at)),top=ivec2(inner)-1;
      float zoom=outer.x/inner.x,tight=2.2*zoom*zoom,z=1.,own=1.,w=0.,ws=0.,we=0.,tag=1.,lead=1.,close=9.;vec3 now=vec3(0.),wide=vec3(0.),m1=vec3(0.),m2=vec3(0.);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        ivec2 q=clamp(base+ivec2(x,y),ivec2(0),top);vec4 s=texelFetch(frame,q,0);vec3 c=pack(calm(max(s.rgb,vec3(0.))));vec2 d=vec2(q)+.5-at;float r=dot(d,d),k=exp(-r*2.2),n=exp(-r*tight);
        wide+=c*k;ws+=k;now+=c*n;w+=n;float e=exp(-r*.7);m1+=c*e;m2+=c*c*e;we+=e;if((x+y&1)==0){float t=texelFetch(depthMap,q,0).r;if(t<z){z=t;lead=s.a;}if(r<close){close=r;tag=s.a;own=t;}}
      }
      wide/=ws;
      // An edge follows whatever is in front, which keeps it smooth. Where what is behind a car moves otherwise only the new frame counts,
      // or the rows along a passing edge would be fetched from the wrong place and stay behind as a comb.
      vec3 q=back(z,lead);vec2 from=q.xy;float part=0.;
      if(own>z&&lead<.5){part=smoothstep(.6,1.6,length((back(own,tag).xy-from)*outer));if(part>.5){z=own;lead=tag;}}
      // Kept with the colour: how far away it is, below zero for bodywork.
      tag=(lead>.5?1.:-1.)*range.x*range.y/(range.y-z*(range.y-range.x));
      // What stood in front of this a moment ago has nothing to say about it, nor does the rim of a car that is passing by.
      vec2 stand=stood(from,zoom*1.1);
      if(stand.x<=0.&&q.z>.12-stand.x*1.06){float z0=(range.y-range.x*range.y/max(-stand.x,range.x))/(range.y-range.x);part=max(part,smoothstep(.6,1.6,length((back(z0,0.).xy-from)*outer)));}
      if(fresh>.5||q.z<=0.||from.x<0.||from.y<0.||from.x>1.||from.y>1.||q.z>stand.y*1.06+.12){gl_FragColor=vec4(open(wide),tag);return;}
      // Weighed by distance, or the limits would step from one drawn pixel to the next and show their grid.
      vec3 mean=m1/we,room=sqrt(max(m2/we-mean*mean,vec3(0.)))*1.2+vec3(.0002+mean.x*.015),old=pack(bring(from)),off=old-mean,over=abs(off)/room;
      float far=max(over.x,max(over.y,over.z));if(far>1.)old=mean+off/far;
      // A sample that lands near the middle of this pixel says more about it than one that only grazes it.
      float sure=clamp(w,0.,1.),moved=length((from-uv0)*outer);
      now=mix(wide,now/max(w,1e-4),smoothstep(.02,.25,w)*(1.-.75*smoothstep(1.2,3.,far))*(1.-part));
      float take=mix(mix(.035,.13,sure)+.05*smoothstep(2.,30.,moved),1.,part);
      gl_FragColor=vec4(open(mix(old,now,take)),tag);
    }`;
  const DOWN = `varying vec2 uv0;uniform sampler2D frame;uniform vec2 texel;uniform float knee;
    vec3 tap(vec2 o){vec3 s=texture2D(frame,uv0+o*texel).rgb;if(knee>0.){s=min(max(s,vec3(0.)),vec3(24.));float k=max(s.r,max(s.g,s.b));s*=smoothstep(knee,knee*2.4,k);s/=1.+k*.055;}return s;}
    void main(){gl_FragColor=vec4((tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.1875+tap(vec2(0.))*.25,1.);}`;
  const UP = `varying vec2 uv0;uniform sampler2D frame;uniform vec2 texel;uniform float gain;
    void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(frame,uv0+vec2(x,y)*texel).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*gain,1.);}`;
  const FINISH = `${SPACE}uniform sampler2D frame,glow;uniform mat4 before;uniform float shutter,clock,exposure,drops,enlarge,rush,crisp,film,gleam;uniform vec2 texel,jit;
    float luma(vec3 a){return dot(a,vec3(.2126,.7152,.0722));}
    float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    vec3 soft(vec2 p){vec3 c=textureLod(frame,p,0.).rgb;return c/(1.+luma(c));}
    // Stair steps left by bright edges and by drawing below screen resolution: blend along the edge, never across it.
    vec3 edges(vec2 p){
      float a=luma(soft(p+texel*vec2(-.75,-.75))),b=luma(soft(p+texel*vec2(.75,-.75))),c=luma(soft(p+texel*vec2(-.75,.75))),d=luma(soft(p+texel*.75));
      vec3 m=soft(p);float e=luma(m),lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));
      if(hi-lo>max(.012,hi*.10)){
        vec2 way=vec2((c+d)-(a+b),(a+c)-(b+d));
        way=clamp(way/(min(abs(way.x),abs(way.y))+max((a+b+c+d)*.03,.004)),-6.,6.)*texel;
        vec3 n=.5*(soft(p-way*.1667)+soft(p+way*.1667)),f=n*.5+.25*(soft(p-way*.5)+soft(p+way*.5));
        float l=luma(f);m=l<lo||l>hi?n:f;
      }
      return m/max(1.-luma(m),.02);
    }
    // Contrast that is there already is lifted a little; flat areas and hard edges are left as they are.
    vec3 keen(vec2 p){
      vec3 m=soft(p),a=soft(p+vec2(texel.x,0.)),b=soft(p-vec2(texel.x,0.)),c=soft(p+vec2(0.,texel.y)),d=soft(p-vec2(0.,texel.y));
      vec3 lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d))),w=-crisp*sqrt(clamp(min(lo,1.-hi)/max(hi,vec3(.001)),0.,1.));
      m=max((m+(a+b+c+d)*w)/(1.+4.*w),vec3(0.));return m/max(1.-luma(m),.02);
    }
    void main(){
      vec2 uv=uv0;float aspect=texel.y/texel.x,seed=hash(gl_FragCoord.xy+5.588238*floor(mod(clock*60.,64.))),shine=0.;
      // A few beads crawl over the front element and bend the view behind them.
      if(drops>0.)for(int k=0;k<2;k++){
        float s=k==0?9.:17.;vec2 g=vec2(uv0.x*aspect,uv0.y+clock*.010*float(k+1))*s+float(k)*3.7,id=floor(g),l=fract(g)-.5;
        float h=h2(id),keep=step(k==0?.93:.91,h)*smoothstep(.36,.60,length((uv0-.5)*vec2(1.1,1.)))*drops;
        vec2 o=(vec2(h2(id+2.3),h2(id+7.1))-.5)*.6,d=(l-o)*vec2(1.,.80);float r=.05+.10*h2(id+4.4);
        d+=vec2(sin(d.y/r*2.3+h*61.),sin(d.x/r*1.9+h*37.))*r*.20;float q=length(d)/r,m=1.-smoothstep(.50,1.,q);
        uv-=d/r*q*sqrt(max(0.,1.-q*q))*m*keep*vec2(.040/aspect,.040);
        shine+=keep*m*smoothstep(.45,.72,q)*smoothstep(.45,.98,dot(d/max(length(d),1e-4),vec2(-.45,.89)))*.45;
      }
      vec4 o=texture2D(frame,uv);vec3 c=crisp>0.?keen(uv):enlarge>1.12?edges(uv):o.rgb;
      if(o.a>.5&&shutter>0.){
        vec4 q=before*vec4(worldAt(uv-jit),1.);vec2 v=(uv-(q.xy/q.w*.5+.5))*shutter;
        // Under boost the edges of the view stretch away from where the driver looks, and their colours part a little.
        float edge=rush*smoothstep(.20,.62,length((uv-.5)*vec2(min(aspect*.62,1.1),1.)));v+=(uv-vec2(.5,.54))*edge*.085;
        float len=length(v*vec2(aspect,1.));v*=min(1.,.026/max(len,1e-5));
        if(len*texel.y>.0&&len/texel.y>.8){
          vec3 sum=c;float w=1.;
          for(int i=0;i<11;i++){float k=(float(i)+seed)/11.-.5;vec4 s=textureLod(frame,uv+v*k,0.);float ok=step(.5,s.a);sum+=min(s.rgb,vec3(9.))*vec3(1.+k*1.5*edge,1.,1.-k*1.5*edge)*ok;w+=ok;}
          c=sum/w;
        }
      }
      vec3 bloom=texture2D(glow,uv).rgb;
      c+=bloom*gleam;c=max(c+shine*(bloom*.9+c*.35),c*.72);
      c*=exposure;
      float lum=luma(c);
      c=mix(vec3(lum),c,1.13);
      c*=mix(vec3(.93,.995,1.09),vec3(1.03,1.,.965),smoothstep(.02,.55,lum));
      vec2 r=(uv0-.5)*vec2(1.06,1.);c*=1.-.62*smoothstep(.10,.62,dot(r,r)*1.35);
      c=max(c,vec3(0.));
      vec3 a=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
      gl_FragColor=vec4(a,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(h2(gl_FragCoord.xy*.731+fract(clock*7.13)*61.)-.5)*film*(1.-.6*luma(gl_FragColor.rgb))+(seed-.5)*.004;
    }`;
  const LEVELS = 5;
  /* What the picture gives up, in order, on machines that cannot keep pace. px: pixels drawn. cap: pixels shown. blur: shutter blur.
     march: reflection steps. part: size of the spray and reflection buffers as a fraction. spray: how much water is thrown. cars: how
     many cars light up what is around them. toll: what a frame costs the graphics chip, measured, with the fifth rung as 1.
     The scene costs about six times as much per pixel as gathering it, so what is drawn shrinks long before what is shown: a picture
     that is shown small looks out of focus whatever else is right about it. A canvas that changes size costs a late frame, so there
     are only four sizes. msaa: hardware edge samples, for the showroom, which is finished as drawn. */
  const RUNGS = [
    {px: 20e5, cap: 30e5, msaa: 0, blur: 1, march: 30, part: 2, spray: 1, cars: 6, toll: 2.1},
    {px: 16e5, cap: 30e5, msaa: 0, blur: 1, march: 30, part: 2, spray: 1, cars: 6, toll: 1.85},
    {px: 13e5, cap: 21e5, msaa: 0, blur: 1, march: 24, part: 2, spray: 1, cars: 5, toll: 1.42},
    {px: 10.5e5, cap: 21e5, msaa: 0, blur: 0, march: 20, part: 2.5, spray: .85, cars: 5, toll: 1.22},
    {px: 8.5e5, cap: 21e5, msaa: 0, blur: 0, march: 18, part: 2.5, spray: .7, cars: 4, toll: 1},
    {px: 6.8e5, cap: 14e5, msaa: 0, blur: 0, march: 14, part: 3, spray: .55, cars: 4, toll: .8},
    {px: 5.2e5, cap: 14e5, msaa: 0, blur: 0, march: 10, part: 3, spray: .4, cars: 3, toll: .69},
    {px: 3.4e5, cap: 8.5e5, msaa: 0, blur: 0, march: 7, part: 4, spray: .3, cars: 3, toll: .42}
  ], LAST = RUNGS.length - 1, FILM = {...RUNGS[0], px: 36e5, cap: 50e5, toll: 3}, KEY = 'motion.bay.pace.v1-b';
  // The rung above the first, for a player who asks for cinema and a machine that holds it. One that cannot gets the ordinary ladder:
  // whatever was asked for, an even race comes first.
  const CINEMA = -1;
  // Smooth: the same picture without the passes that cost most. No reflections, no haze, no blur and little spray, so on any rung it is
  // lighter than the ordinary picture, and it uses the shaders that are already built.
  const CLEAR = RUNGS.map((r, i) => ({...r, px: Math.min(r.px, 13e5), cap: Math.min(r.cap, 21e5), blur: 0, march: 0, part: 3, spray: r.spray * .5, cars: i < 4 ? 3 : i < 6 ? 2 : 1, toll: [1.25, 1.25, 1.25, 1.1, .94, .76, .66, .41][i]}));
  // Three or four pictures a frame.
  const PARTY = RUNGS.map((r) => ({...r, blur: 0, march: Math.min(r.march, 20), part: Math.max(r.part, 2.5), cars: Math.min(r.cars, 4)}));
  // The shortest average over eight frames running. Single gaps jitter; eight of them cannot beat the screen.
  const briskest = (gaps) => { let least = Infinity; for (let i = 8, sum = gaps.slice(0, 8).reduce((a, b) => a + b, 0); i <= gaps.length; i++) { least = Math.min(least, sum / 8); sum += gaps[i] - gaps[i - 8]; } return least; };
  // Where in its pixel each frame is drawn: sixteen spots that cover it evenly.
  const WALK = Array.from({length: 16}, (_, i) => [2, 3].map((base) => { let v = 0, f = 1; for (let n = i + 1; n; n = Math.floor(n / base)) { f /= base; v += f * (n % base); } return v - .5; }));
  const strideOf = (march) => 1 + .235 * (30 / march) ** 1.32;

  class Lens {
    constructor(renderer) {
      this.r = renderer; this.seats = [];
      this.coarse = !!window.matchMedia?.('(pointer: coarse)')?.matches;
      this.room = false; this.mode = ''; this.rung = this.coarse ? 4 : 0; this.known = false; this.cost = 0; this.modest = false;
      try { const kept = JSON.parse(localStorage.getItem(KEY)); if (Number.isInteger(kept?.rung)) { this.rung = Math.min(LAST, Math.max(this.coarse ? 3 : 0, kept.rung)); this.known = true; } } catch (e) {}
      this.pace = {frames: 0, sum: 0, gaps: [], work: 0, gpu: [], since: 0, late: 0, wait: 12000, trial: -1e9, started: 0, vain: 0, fall: null, test: 0, tested: false, tick: 16.7, skip: 1, shown: 0, stuck: 0, barred: false, half: false, back: null, cap: Infinity, rest: 0};
      this.supported = !!renderer?.capabilities?.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
      this.exposure = 1;
    }
    get clear() {return !this.sizing && window.MotionFilm?.quality === 'light';}
    // The showroom is one still car: in the smooth setting it is drawn straight to the page.
    get active() {return this.supported && !(this.room && this.clear);}
    get top() {return this.coarse ? 3 : this.clear ? 2 : 0;}
    toll(k) {return (k < 0 ? FILM : (this.clear ? CLEAR : RUNGS)[k]).toll;}
    get spec() {if (this.clear) return CLEAR[Math.max(0, this.rung)]; return this.rung < 0 && !(this.panels > 2) ? FILM : (this.panels > 2 ? PARTY : RUNGS)[Math.max(0, this.rung)];}
    // How many cars, nearest first, throw light on the road, the walls and each other.
    get heed() {return this.active ? this.spec.cars : 3;}
    // Pixels drawn for the showroom.
    get stage() {return 21e5 * (this.ease ?? 1);}
    // Pixels per CSS pixel the canvas is worth, so a slow machine does not finish far more pixels than it drew. It never grows back during a race.
    ratio(w, h, panels = 1) {
      this.panels = panels;
      const most = this.coarse ? 1.8 : 1.6, cap = this.pace.cap = Math.min(this.pace.cap, this.spec.cap);
      return Math.max(.5, Math.min(window.devicePixelRatio || 1, panels > 1 ? Math.min(most, 1.3) : most, Math.sqrt(cap / Math.max(1, w * h))));
    }
    prepare() {
      const half = {type: T.HalfFloatType, depthBuffer: false, stencilBuffer: false, generateMipmaps: false};
      this.frame = new T.WebGLRenderTarget(2, 2, {...half, depthBuffer: true, samples: 4, depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType)});
      this.part = 2;
      for (const name of ['mist', 'refl', 'smear', 'lit']) this[name] = new T.WebGLRenderTarget(2, 2, half);
      this.half = half;
      this.chain = Array.from({length: LEVELS}, () => new T.WebGLRenderTarget(2, 2, half));
      this.scene = new T.Scene(); this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const cam = {depthMap: {value: this.frame.depthTexture}, unproject: {value: new T.Matrix4()}, project: {value: new T.Matrix4()}, eye: {value: new T.Vector3()},
        upNear: {value: new T.Vector3(0, 1, 0)}, upFar: {value: new T.Vector3(0, 1, 0)}, range: {value: new T.Vector2()}, clock: S.air.clock};
      this.cam = cam;
      const make = (fragmentShader, uniforms = {}, more = {}) => new T.ShaderMaterial({vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: {...cam, ...uniforms}, ...more});
      const tex = (rt) => ({value: rt.texture}), frame = tex(this.frame), texel = {value: new T.Vector2()}, jit = {value: new T.Vector2()};
      this.texel = texel; this.jit = jit; this.grain = {value: new T.Vector2()};
      this.haze = make(HAZE, {...S.air, beacon: {value: new T.Vector4()}, sweep: {value: new T.Vector3(1, 0, 0)}});
      this.bounce = make(REFLECT, {frame, mist: tex(this.mist), skyMap: S.air.skyMap, zero: S.air.zero, march: {value: 30}, stride: {value: 1.235}});
      this.streak = make(STREAK, {frame, refl: {value: null}, height: {value: 1}, axis: {value: new T.Vector2()}});
      this.combine = make(COMBINE, {frame, refl: tex(this.refl), mist: tex(this.mist), sheen: {value: 1}, texel});
      const poses = () => ({value: Array.from({length: CARS}, () => new T.Matrix4())});
      this.gather = make(GATHER, {frame: tex(this.lit), past: {value: null}, inner: {value: new T.Vector2()}, outer: {value: new T.Vector2()}, jit, before: {value: new T.Matrix4()}, carIn: poses(), carWas: poses(), carSpot: {value: Array.from({length: CARS}, () => new T.Vector3())}, fresh: {value: 1}, zero: S.air.zero});
      this.down = make(DOWN, {frame: {value: null}, texel: {value: new T.Vector2()}, knee: {value: 0}});
      this.up = make(UP, {frame: {value: null}, texel: {value: new T.Vector2()}, gain: {value: 1}}, {transparent: true, blending: T.AdditiveBlending, premultipliedAlpha: true});
      this.finish = make(FINISH, {frame: tex(this.lit), glow: tex(this.chain[0]), before: {value: new T.Matrix4()}, shutter: {value: 0}, exposure: {value: 1}, drops: {value: 0}, rush: {value: 0}, enlarge: {value: 1}, crisp: {value: 0}, film: {value: .03}, gleam: {value: .085}, jit, texel: this.grain});
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.finish);
      this.quad.frustumCulled = false; this.scene.add(this.quad);
    }
    sample(msaa) {if (this.frame.samples !== msaa) {this.frame.samples = msaa; this.frame.dispose();}}
    size(w, h, spec) {
      this.sample(spec.msaa);
      if (this.frame.width === w && this.frame.height === h && this.part === spec.part) return;
      this.part = spec.part;
      this.frame.setSize(w, h); this.lit.setSize(w, h);
      const a = Math.ceil(w / 2), b = Math.ceil(h / 2);
      for (const t of [this.mist, this.refl, this.smear]) t.setSize(Math.ceil(w / spec.part), Math.ceil(h / spec.part));
      this.chain.forEach((t, i) => t.setSize(Math.max(2, Math.ceil(a / 2 ** i)), Math.max(2, Math.ceil(b / 2 ** i))));
      this.texel.value.set(1 / w, 1 / h);
    }
    /* Which rung this machine can hold. The measure is the share of frames that miss the screen's beat, not the average: a race
       that is quick on average and late one frame in ten still stutters. A fast screen that cannot be kept up with is first
       given an even beat it can hold, every second refresh or third, and only then a plainer picture. When even the plainest
       is late, a better one is shown again for one stretch: if that is no slower, something else is holding the frames up and
       the picture is given back. If neither helps, the race is shown on every second refresh: half as many pictures on an even
       beat are easier on the eye than a beat that keeps slipping. Only stretches that follow each other are compared, as the
       grid is far lighter than the race. Rungs are given back in one go when the chip has room, and a try that
       fails is not repeated in the same race. The rung a machine settles on is remembered for the next visit. */
    govern(ms, now) {
      const p = this.pace, gl = this.r.getContext(), rung = this.rung;
      this.weigh(p, gl, ms, now);
      // The first frames after a change still carry the old picture's work.
      if (this.rung !== rung) p.rest = 8;
      if (rung < 0 && this.rung >= 0) this.modest = true;
    }
    weigh(p, gl, ms, now) {
      if (p.near !== p.close) { p.close = p.near; p.gaps = []; p.gpu = []; p.sum = p.work = p.late = 0; p.since = now; }
      if (p.timer === undefined) p.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') || null;
      if (p.query && !p.open && gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(p.timer.GPU_DISJOINT_EXT)) p.gpu.push(gl.getQueryParameter(p.query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(p.query); p.query = null;
      }
      if (p.timer && !p.query && p.frames++ % 4 === 0) { p.query = gl.createQuery(); gl.beginQuery(p.timer.TIME_ELAPSED_EXT, p.query); p.open = true; }
      if (p.rest > 0) { p.rest--; p.gaps = []; p.gpu = []; p.sum = p.work = 0; return; }
      // One very long frame is the page loading something. Three in a row are a machine that needs the plainest picture now.
      if (ms > 250) { p.prior = ms; p.gaps = []; p.sum = p.late = p.work = 0; p.gpu = []; p.started = now; if (++p.stuck > 2 && this.rung < LAST) { p.stuck = 0; p.since = now; p.kept = false; this.rung = LAST; } return; }
      // One long frame among quick ones is the computer busy with something else. A plainer picture would not have saved it.
      const lone = ms > 90 && p.prior < 40 && p.odd < 4; p.prior = ms;
      if (lone) { p.odd++; p.stuck = 0; return; }
      if (ms > 0) { p.gaps.push(ms); p.sum += ms; p.stuck = 0; }
      p.started ||= now;
      if (p.gaps.length < 45 && (p.sum < 620 || p.gaps.length < 10)) return;
      p.tick = Math.min(p.tick, Math.max(4, briskest(p.gaps) / p.skip));
      const gaps = p.gaps.sort((a, b) => a - b), n = gaps.length, mean = p.sum / n, gpu = p.gpu.length > 2 ? p.gpu.sort((a, b) => a - b)[p.gpu.length >> 1] : null, work = p.work / n;
      // The field leaves the grid nose to tail, in its own spray. What that took away is offered back sooner.
      const wait = now - p.began < 20000 ? Math.min(p.wait, 5000) : p.wait;
      const beat = p.tick * p.skip, missed = gaps.filter((g) => g > beat + p.tick * .5).length / n;
      p.gaps = []; p.sum = p.work = p.odd = 0; p.gpu = []; this.load = {mean, gpu, work, missed, beat, worst: gaps[n - 1], rung: this.rung};
      if (p.test) { const plain = p.test; p.test = 0; p.since = now; p.late = 0; if (mean > plain * 1.15) this.rung = LAST; else p.vain = mean; return; }
      const late = missed > .07 && (gpu === null || gpu > beat * .5 || mean > beat * 1.5);
      // A close-up fills the picture with bodywork and costs twice what the race does: it says little about the race.
      if (late && p.near && mean < beat * 2.2) return;
      if (late) {
        p.late++;
        if (p.late < 2 && (this.rung === LAST || mean < beat * 1.5 && now - p.started > 4000)) { p.since = now; return; }
        p.since = now; p.late = 0; p.kept = false;
        if (p.back !== null) { this.rung = p.back; p.back = null; p.skip *= 2; p.half = p.barred = true; return; }
        if (now - p.trial < 6000) { p.wait = Math.min(160000, p.wait * 2); p.barred = true; }
        const even = Math.ceil(gaps[Math.floor(n * .85)] / p.tick - .35);
        const most = Math.floor(17.6 / p.tick);
        if (even > p.skip && most > p.skip) { p.skip = Math.min(even, most); return; }
        const halve = () => { if (missed < .22 || p.near || p.skip * p.tick * 2 > 34) return; p.skip *= 2; p.half = true; };
        if (mean < p.vain * 1.3) { halve(); p.barred ||= p.half; return; }
        p.vain = 0; p.fall ??= this.rung;
        if (this.rung === LAST) { if (!p.tested && p.fall < 5 && !(gpu > beat * .7)) { p.tested = true; p.test = mean; this.rung = Math.max(p.fall, 3); } else halve(); return; }
        // How far down: as far as the chip's own clock says a frame fits, three rungs at most, or by how late the frames are.
        let to = this.rung + (mean > beat * 2.6 ? 3 : mean > beat * 1.7 ? 2 : 1);
        if (gpu > beat * .5) for (to = this.rung + 1; to < (this.rung < 0 ? LAST : this.rung + 3) && to < LAST && gpu * this.toll(to) / this.toll(this.rung) > beat * .8;) to++;
        this.rung = Math.min(LAST, to);
        return;
      }
      p.late = p.vain = 0; p.fall = null;
      if (!p.kept && now - p.since > 5000) this.keep();
      if (p.half && !p.barred && gpu !== null && now - p.since > wait && gpu * this.toll(LAST) / this.toll(this.rung) < beat * .3) {
        // Every refresh again, once, if the plainest picture would now fit into one with room to spare.
        p.skip /= 2; p.half = false; p.back = this.rung; this.rung = LAST; p.since = p.trial = now; return;
      }
      if (now - p.since > 6000) p.back = null;
      if (this.rung <= this.top || p.barred || now - p.since < (gpu === null ? p.wait * 3 : wait)) return;
      let to = this.rung - 1;
      if (gpu !== null) {
        const fits = (k) => gpu * this.toll(k) / this.toll(this.rung) < beat * (this.clear && k < 4 ? .6 : .74);
        if (!fits(to)) { p.since = now; return; }
        while (to > this.top && fits(to - 1)) to--;
      }
      this.rung = to; p.since = p.trial = now; p.kept = false;
    }
    // How often this screen refreshes, counted while nothing much moves. A race too heavy to keep up could not tell.
    probe() {
      const at = [], count = (t) => { at.push(t); if (at.length < 40) return requestAnimationFrame(count); this.refresh = Math.min(16.7, Math.max(4, briskest(at.slice(1).map((v, i) => v - at[i])))); };
      requestAnimationFrame(count);
    }
    // On a fast screen that is shown every second or third refresh: is this one of those to let pass?
    early(now) {
      const p = this.pace;
      if (p.skip > 1 && this.active && now - p.shown < (p.skip - .5) * p.tick) return true;
      p.shown = now; return false;
    }
    // What the smooth setting holds says nothing about the ordinary picture.
    keep() { this.pace.kept = true; if (this.clear) return; this.known = true; try { localStorage.setItem(KEY, JSON.stringify({rung: Math.max(0, this.rung)})); } catch (e) {} }
    // A new race: forget the pace of whatever ran before it.
    begin() {
      const mode = window.MotionFilm?.quality || 'auto';
      if (mode !== this.mode) {if (mode === 'light') this.full = this.rung; else if (this.mode === 'light' && this.full !== undefined) this.rung = this.full; this.mode = mode;}
      this.rung = window.MotionFilm?.quality === 'film' && !this.modest && this.rung <= 0 ? CINEMA : Math.max(this.top, this.rung);
      const tick = this.refresh || 16.7, half = this.pace.half && !!this.pace.timer; Object.assign(this.pace, {near: false, close: false, odd: 0, prior: 99, began: performance.now(), sum: 0, gaps: [], work: 0, late: 0, stuck: 0, barred: false, started: 0, since: performance.now(), fall: null, vain: 0, test: 0, tested: false, gpu: [], tick, skip: half ? Math.floor(34 / tick) : 1, shown: 0, half, back: null, cap: Infinity, rest: 10}); this.last = this.stamp = 0; this.cut();
    }
    // First visit: time a couple of finished frames before anyone is racing, and start from the rung they suggest.
    // A cold chip on an empty road is about three times as quick as a warm one in a pack, so the guess is a cautious one: a rung given
    // back during the race goes unnoticed, a rung lost does not.
    gauge(paint) {
      if (this.known || !this.active) return;
      const gl = this.r.getContext(), px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let each = 0;
      this.sizing = true;
      try {
        this.rung = 2; paint(); read();
        const from = performance.now(); paint(); read(); each = performance.now() - from;
        if (each < 60) { const again = performance.now(); paint(); paint(); read(); each = Math.min(each, (performance.now() - again) / 2); }
      } finally { this.sizing = false; }
      this.cost = each;
      this.rung = Math.max(this.coarse ? 4 : 0, each < 4 ? 0 : each < 6 ? 1 : each < 9 ? 3 : each < 15 ? 4 : each < 25 ? 5 : 6);
    }
    settle() { const p = this.pace; if (!p.open) return; const gl = this.r.getContext(); gl.endQuery(p.timer.TIME_ELAPSED_EXT); p.open = false; }
    pass(material, target) {this.quad.material = material; this.r.setRenderTarget(target); this.r.render(this.scene, this.eye);}
    // view: {x, y, w, h} in device pixels, or null for the whole canvas.
    render(scene, fx, camera, o = {}) {
      const r = this.r, air = S.air;
      // The finishing passes and the lights on the cars work from the same view as the picture itself, not the one before it.
      camera.updateMatrixWorld(); if (!o.plain) S.look(camera);
      if (!this.active) {
        if (this.frame) this.dispose();
        air.mirror.value = air.tagged.value = 0;
        r.render(scene, camera);
        if (fx) {const clear = r.autoClear; r.autoClear = false; fx.uniforms.soft.value = 0; r.render(fx.scene, camera); r.autoClear = clear;}
        this.lastDraw = {...r.info.render};
        return;
      }
      if (!this.frame) this.prepare();
      const began = performance.now();
      if (!o.seat && !o.plain) {
        // The screen's own time of this frame, when the race hands it over: steadier than whenever the drawing got its turn.
        const now = this.stamp || began, ms = now - (this.last || now); this.last = now; this.stamp = 0; this.pace.near = !!o.near;
        this.govern(ms, now);
      }
      const spec = o.plain ? {...FILM, px: this.stage, msaa: (this.ease ?? 1) < .4 ? 0 : 4} : this.spec, view = o.view, w = Math.round(view ? view.w : r.domElement.width), h = Math.round(view ? view.h : r.domElement.height);
      const budget = spec.px / (o.panels || 1), k = Math.min(!o.plain && this.rung < 0 || o.plain && (this.ease ?? 1) === 1 ? 1.15 : 1, Math.sqrt(budget / Math.max(1, w * h)));
      this.size(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), spec);
      const cam = this.cam, project = cam.project.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), W = this.frame.width, H = this.frame.height;
      cam.unproject.value.copy(project).invert(); cam.eye.value.setFromMatrixPosition(camera.matrixWorld); cam.range.value.set(camera.near, camera.far);
      if (o.up) {cam.upNear.value.copy(o.up[0]); cam.upFar.value.copy(o.up[1]);}
      const seat = this.seats[o.seat || 0] ||= {now: new T.Matrix4(), before: new T.Matrix4(), dt: 0, fresh: true, kept: null, turn: 0, beat: 0, stale: true, last: new T.Matrix4(), cars: Array.from({length: CARS}, () => new T.Matrix4())};
      // A race is gathered over several frames, each seat its own. The showroom is finished as drawn.
      const held = !o.plain, clean = this.clean ||= new T.Matrix4(), [jx, jy] = held ? WALK[seat.beat++ % WALK.length] : [0, 0];
      clean.copy(project); this.jit.value.set(jx / W, jy / H);
      if (o.cut || seat.fresh) seat.stale = true;
      if (held) {
        const e = camera.projectionMatrix.elements; e[8] += 2 * jx / W; e[9] += 2 * jy / H;
        project.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); cam.unproject.value.copy(project).invert();
      }
      if (o.cut || seat.fresh) {seat.now.copy(clean); seat.before.copy(clean); seat.dt = 0; seat.fresh = false;}
      else if (o.dt > 0) {seat.before.copy(seat.now); seat.now.copy(clean); seat.dt = o.dt;}
      const auto = r.autoClear, scissor = r.getScissorTest();
      r.setScissorTest(false); r.autoClear = true;
      const wet = spec.march > 0;
      air.mirror.value = o.plain || !wet ? 0 : 1; air.tagged.value = o.plain ? 0 : 1;
      // Rain, drops and sparks are gone by the next frame: they are drawn over the gathered picture, not into it.
      const loose = held && o.loose || [];
      for (const m of loose) m.visible = false;
      r.setRenderTarget(this.frame); r.render(scene, camera);
      const calls = r.info.render.calls, triangles = r.info.render.triangles;
      if (o.plain) {
        // Showroom: no rain between lens and car, and the floor brings its own mirror. The picture is finished as drawn.
      } else {
      if (o.beacon) {this.haze.uniforms.beacon.value.copy(o.beacon.at); this.haze.uniforms.sweep.value.copy(o.beacon.dir);} else this.haze.uniforms.beacon.value.w = 0;
      if (wet) this.pass(this.haze, this.mist);
      else {const a = r.getClearAlpha(); r.setClearAlpha(0); r.setRenderTarget(this.mist); r.clear(true, false, false); r.setClearAlpha(a);}
      if (fx) {
        const u = fx.uniforms; u.depth.value = this.frame.depthTexture; u.soft.value = 1; u.screen.value.set(this.mist.width, this.mist.height); u.range.value.copy(cam.range.value);
        r.autoClear = false; r.setRenderTarget(this.mist); r.render(fx.scene, camera); r.autoClear = true;
      }
      this.combine.uniforms.sheen.value = wet ? 1 : 0;
      if (wet) {
      this.bounce.uniforms.march.value = spec.march; this.bounce.uniforms.stride.value = strideOf(spec.march);
      this.pass(this.bounce, this.refl);
      const s = this.streak.uniforms;
      s.height.value = this.refl.height; s.refl.value = this.refl.texture; s.axis.value.set(0, 1 / this.refl.height); this.pass(this.streak, this.smear);
      s.refl.value = this.smear.texture; s.axis.value.set(1 / this.refl.width, 0); this.pass(this.streak, this.refl);
      }
      this.pass(this.combine, this.lit);
      }
      if (held) {
        camera.projectionMatrix.elements[8] -= 2 * jx / W; camera.projectionMatrix.elements[9] -= 2 * jy / H;
        this.lay(seat, w, h, clean, o.cars || []);
        const gate = S.gate;
        gate.gate.value = this.frame.depthTexture; gate.gateOn.value = 1; gate.gateBox.value.set(w, h, jx / W, jy / H); gate.gateRange.value.copy(cam.range.value);
        r.autoClear = false; r.setRenderTarget(seat.kept[seat.turn]);
        for (const m of loose) {m.visible = true; r.render(m, camera);}
        r.autoClear = true; gate.gate.value = null; gate.gateOn.value = 0;
      }
      const whole = o.plain ? this.frame : held ? seat.kept[seat.turn] : this.lit;
      const d = this.down.uniforms, u = this.up.uniforms;
      this.chain.forEach((t, i) => {const from = i ? this.chain[i - 1] : whole; d.frame.value = from.texture; d.texel.value.set(1 / from.width, 1 / from.height); d.knee.value = i ? 0 : .85; this.pass(this.down, t);});
      r.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) {const from = this.chain[i]; u.frame.value = from.texture; u.texel.value.set(1 / from.width, 1 / from.height); u.gain.value = i > 2 ? 1.25 : 1; this.pass(this.up, this.chain[i - 1]);}
      const f = this.finish.uniforms, still = window.MotionFilm?.reduced;
      f.frame.value = whole.texture;
      f.before.value.copy(seat.before); f.shutter.value = still || !spec.blur || !seat.dt ? 0 : Math.min(1.2, .0024 / seat.dt); f.exposure.value = this.exposure; f.drops.value = still ? 0 : o.drops || 0; f.rush.value = still ? 0 : o.rush || 0; f.enlarge.value = spec.msaa ? w / W : 2; f.crisp.value = held ? .16 : 0; f.film.value = this.clear ? 0 : held ? .014 : .03; f.gleam.value = o.plain ? .085 : this.clear ? .04 : .065; this.grain.value.set(1 / whole.width, 1 / whole.height);
      r.setRenderTarget(null);
      if (view) {r.setViewport(view.x / r.getPixelRatio(), view.y / r.getPixelRatio(), view.w / r.getPixelRatio(), view.h / r.getPixelRatio()); r.setScissor(view.x / r.getPixelRatio(), view.y / r.getPixelRatio(), view.w / r.getPixelRatio(), view.h / r.getPixelRatio()); r.setScissorTest(true);}
      this.quad.material = this.finish; r.render(this.scene, this.eye);
      r.autoClear = auto; r.setScissorTest(scissor);
      if (o.last !== false) this.settle();
      this.pace.work += performance.now() - began;
      this.lastDraw = {calls: calls + 14, triangles, width: W, height: H, rung: this.rung, load: this.load};
    }
    // The new frame over the ones before it, at the size of the canvas. What came before may still have another size.
    lay(seat, w, h, clean, cars) {
      const u = this.gather.uniforms, kept = seat.kept ||= [0, 1].map(() => new T.WebGLRenderTarget(2, 2, this.half)), past = kept[seat.turn], next = kept[seat.turn ^= 1];
      if (next.width !== w || next.height !== h) next.setSize(w, h);
      u.past.value = past.texture; u.inner.value.set(this.frame.width, this.frame.height); u.outer.value.set(w, h); u.fresh.value = seat.stale ? 1 : 0; u.before.value.copy(seat.last);
      for (let i = 0; i < CARS; i++) {
        const m = cars[i]?.matrixWorld;
        if (!m) {u.carSpot.value[i].set(0, -999, 0); continue;}
        u.carSpot.value[i].setFromMatrixPosition(m); u.carIn.value[i].copy(m).invert(); u.carWas.value[i].copy(seat.stale ? m : seat.cars[i]); seat.cars[i].copy(m);
      }
      seat.last.copy(clean); seat.stale = false;
      this.pass(this.gather, next);
    }
    // Start every finishing shader compiling without waiting for any of them. The showroom has no spray and needs only a few.
    compile(fx, camera) {
      if (!this.active) return;
      if (!this.frame) this.prepare();
      const r = this.r;
      for (const m of fx ? [this.haze, this.bounce, this.streak, this.combine, this.gather, this.down, this.up] : [this.down, this.up]) {this.quad.material = m; r.setRenderTarget(this.mist); r.compile(this.scene, this.eye);}
      if (fx) r.compile(fx, camera);
      this.quad.material = this.finish; r.setRenderTarget(null); r.compile(this.scene, this.eye);
    }
    cut() {for (const s of this.seats) if (s) s.fresh = true;}
    dispose() {
      if (!this.frame) return;
      this.frame.depthTexture.dispose();
      for (const t of [this.frame, this.mist, this.refl, this.smear, this.lit, ...this.seats.flatMap((s) => s?.kept || []), ...this.chain, this.haze, this.bounce, this.streak, this.combine, this.gather, this.down, this.up, this.finish, this.quad.geometry]) t.dispose();
      this.frame = null; this.seats = [];
    }
  }
  // Can this browser run the finishing passes at all? Asked before the race canvas exists.
  const able = () => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const yes = !!gl?.getExtension('EXT_color_buffer_float');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return yes;
  };
  return {Lens, able};
})();
