// The middle picture. One still life per section, carved out of simple solids, lit from the left and printed
// in one ink with a 4 x 4 dot screen. Each idea turns its object a little differently.
const HEAD = `precision highp float;
uniform vec2 uRes; uniform float uT, uTurn, uMix, uSeed;
#define R(a) mat2(cos(a),-sin(a),sin(a),cos(a))
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float disc(vec3 p,float r,float h){return cyl(p.xzy,r,h);}
float tor(vec3 p,float R0,float r){return length(vec2(length(p.xy)-R0,p.z))-r;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float lathe(float y,float a,float b,float c,float d,float e,float f){ // six radii, evenly up from y=0 to 1
  y=clamp(y,0.,1.)*5.;float s=fract(min(y,4.999));s=s*s*(3.-2.*s);float i=floor(min(y,4.999));
  return i<1.?mix(a,b,s):i<2.?mix(b,c,s):i<3.?mix(c,d,s):i<4.?mix(d,e,s):mix(e,f,s);}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
`;
// each scene: vec2 map(vec3 p) gives distance and how light the material is (0 black, 1 paper). y = 0 is the floor.
const SCENES = {
  television: `vec2 map(vec3 p){p.y-=1.25;
    float b=box(p,vec3(1.15,.88,.6),.16);b=max(b,-box(p-vec3(-.2,.02,.72),vec3(.78,.66,.2),.14));
    vec2 r=vec2(b,.42);
    vec3 s=p-vec3(-.2,.02,.0);float sc=max(length(s-vec3(0,0,-1.35))-1.98,box(s,vec3(.8,.68,.75),.12));
    vec2 e=s.xy*vec2(1.,1.35);float lid=max(length(e-vec2(0,-.42))-.82,length(e+vec2(0,-.42))-.82);
    float iris=length(s.xy-vec2(.08*sin(uT*.6),0.));float m=.12;if(lid<0.)m=1.;if(lid<0.&&iris<.3)m=.4+.25*sin(atan(s.y,s.x)*18.);if(iris<.14)m=0.;if(length(s.xy-vec2(-.07,.09))<.055)m=1.;
    if(lid>0.&&lid<.05)m=.9;
    r=U(r,vec2(sc,m));
    r=U(r,vec2(disc(p-vec3(.82,.42,.62),.13,.08),.85));r=U(r,vec2(disc(p-vec3(.82,.05,.62),.13,.08),.85));
    float g=box(p-vec3(.82,-.42,.6),vec3(.16,.24,.05),.02);g=max(g,-(abs(fract(p.y*9.)-.5)-.22)/9.);r=U(r,vec2(g,.9));
    r=U(r,vec2(min(cap(p,vec3(0,.85,0),vec3(-.75,1.75,-.1),.028),cap(p,vec3(0,.85,0),vec3(.6,1.85,-.1),.028)),.2));
    vec3 q=p;q.x=abs(q.x);r=U(r,vec2(cap(q,vec3(.7,-.85,.2),vec3(.95,-1.25,.35),.06),.2));return r;}`,
  cursor: `float arrow(vec2 p){float d=-1e5;vec2 v[7];v[0]=vec2(0,0);v[1]=vec2(0,-1.7);v[2]=vec2(.4,-1.32);v[3]=vec2(.68,-1.95);v[4]=vec2(.96,-1.82);v[5]=vec2(.68,-1.2);v[6]=vec2(1.2,-1.2);
      float dd=dot(p-v[0],p-v[0]),s=1.;vec2 j=v[6];for(int i=0;i<7;i++){vec2 a=v[i];vec2 e=j-a,w=p-a;vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);dd=min(dd,dot(b,b));
      bvec3 c=bvec3(p.y>=a.y,p.y<j.y,e.x*w.y>e.y*w.x);if(all(c)||(!c.x&&!c.y&&!c.z))s=-s;j=a;}return s*sqrt(dd);}
    vec2 map(vec3 p){vec3 q=p-vec3(-.55,2.55,0);float a=arrow(q.xy);vec2 w=vec2(a,abs(q.z)-.2);float d=min(max(w.x,w.y),0.)+length(max(w,0.))-.03;
      vec2 r=vec2(d,a<-.1?.95:.12);
      r=U(r,vec2(box(p-vec3(0,.3,0),vec3(.95,.3,.6),.04),.6));r=U(r,vec2(box(p-vec3(0,.08,0),vec3(1.2,.12,.8),.03),.45));
      for(int i=0;i<5;i++){float f=float(i);float an=f*1.13+.5;vec3 c=vec3(cos(an)*1.55,0,sin(an)*1.35);r=U(r,vec2(ell(p-c-vec3(0,.12,0),vec3(.18,.3+.08*sin(f*3.),.17)),.35));}return r;}`,
  house: `vec2 map(vec3 p){vec2 r=vec2(9,0);float y=.17;
      for(int i=0;i<5;i++){float f=float(i);vec3 q=p-vec3(.1*sin(f*2.3),y,.06*cos(f*3.1));q.xz*=R(.22*sin(f*4.7));float w=1.15-.07*f;
        float c=box(q,vec3(w,.165,.78),.03);float in1=box(q-vec3(.06,0,.05),vec3(w,.125,.78),.01);
        r=U(r,vec2(max(c,-in1),mod(f,2.)<1.?.25:.6));r=U(r,vec2(box(q-vec3(.0,0,0),vec3(w-.05,.12,.73),.01),.85+.15*sin(q.y*140.)));y+=.335;}
      vec3 h=p-vec3(0,1.68,0);h.xz*=R(.35);float b=box(h-vec3(0,.3,0),vec3(.42,.32,.34),.01);r=U(r,vec2(b,(abs(h.x)<.1&&h.y<.36)?0.:(abs(abs(h.x)-.26)<.08&&abs(h.y-.36)<.09)?.05:.95));
      vec3 t=h-vec3(0,.62,0);float ro=max(dot(vec2(abs(t.x),t.y),vec2(.62,.785))-.33,max(-t.y,abs(t.z)-.42));r=U(r,vec2(ro,.2));
      return U(r,vec2(box(h-vec3(.24,.92,.0),vec3(.07,.2,.07),.0),.4));}`,
  column: `vec2 map(vec3 p){float a=atan(p.z,p.x);float rr=.5-.05*p.y/2.4-.035*abs(sin(a*8.));
      float cut=2.5+.25*sin(p.x*4.+1.)+.18*sin(p.z*7.);float s=max(length(p.xz)-rr,p.y-cut);vec2 r=vec2(s*.8,.85);
      r=U(r,vec2(cyl(p-vec3(0,.42,0),.6,.09)-.03,.8));r=U(r,vec2(box(p-vec3(0,.16,0),vec3(.8,.17,.8),.02),.6));
      vec3 q=p-vec3(1.15,.42,.45);q.xy*=R(1.2);q.xz*=R(.5);r=U(r,vec2(box(q,vec3(.62,.13,.55),.02),.75));q-=vec3(0,.0,.0);q.y-=-.28;r=U(r,vec2(cyl(q,.45,.16)-.03,.85));
      return U(r,vec2(ell(p-vec3(-1.1,.08,.6),vec3(.25,.16,.2)),.6));}`,
  magnifier: `vec2 map(vec3 p){vec2 r=vec2(9,0);vec3 b=p-vec3(0,.16,.1);float sx=abs(b.x);float pg=.1*exp(-sx*3.)+.05-.04*sx;vec3 q=vec3(sx-.72,b.y-.08-.1*sin(min(sx,1.4)*2.2),b.z);
      float line=step(.45,fract(b.z*7.))*step(abs(sx-.75),.5)*step(abs(b.z),.75);r=vec2(box(q,vec3(.7,.07,.95),.02)*.8,line>.5?.35:1.);
      r=U(r,vec2(box(b+vec3(0,.1,0),vec3(1.5,.05,1.02),.02),.15));
      vec3 m=p-vec3(.1,1.75,.2);m.xy*=R(-.6);r=U(r,vec2(tor(m,.72,.085),.2));r=U(r,vec2(disc(m,.68,.02),.97-.5*step(.0,sin((m.x+m.y)*9.))*step(length(m.xy),.62)*step(.2,m.x+m.y)));
      r=U(r,vec2(cap(m,vec3(0,-.8,0),vec3(0,-1.0,0),.06),.8));return U(r,vec2(cap(m,vec3(0,-1.05,0),vec3(0,-1.75,0),.115),.12));}`,
  hole: `vec2 map(vec3 p){vec2 r=vec2(9,0);float a=atan(p.z,p.x);float l=length(p.xz);
      for(int i=0;i<7;i++){float f=float(i);float R0=1.75-.24*f;float top=1.25-.0*f-.18*f;float w=max(abs(l-R0)-.125,abs(p.y-top*.5)-top*.5);r=U(r,vec2(w,mod(f,2.)<.5?.95:.3));}
      float rung=0.;vec3 q=p-vec3(.62,1.0,0);q.xy*=R(-.42);vec3 z=q;z.z=abs(z.z)-.17;r=U(r,vec2(cap(z,vec3(0,-1.,0),vec3(0,1.45,0),.035),.1));
      vec3 y=q;y.y=mod(q.y+.12,.24)-.12;r=U(r,vec2(max(cap(y,vec3(0,0,-.17),vec3(0,0,.17),.03),abs(q.y-.2)-1.2),.1));return r;}`,
  candle: `vec2 map(vec3 p){float wob=.02*sin(p.y*14.)*sin(atan(p.z,p.x)*3.);float c=cyl(p-vec3(0,1.3,0),.27+wob,.85)-.03;c=smin(c,ell(p-vec3(.22,1.75,.16),vec3(.08,.36,.08)),.12);c=smin(c,ell(p-vec3(-.2,1.5,.2),vec3(.07,.5,.07)),.1);
      vec2 r=vec2(c*.8,.95);r=U(r,vec2(cyl(p-vec3(0,2.27,0),.02,.13),0.));
      vec3 f=p-vec3(.03*sin(uT*3.+p.y*4.),2.62,0);float k=max(.0,(f.y+.28)/.75);r=U(r,vec2(ell(f,vec3(.15*(1.25-k),.34,.15*(1.25-k)))*.6,2.));
      r=U(r,vec2(cyl(p-vec3(0,.38,0),.36,.1)-.02,.3));r=U(r,vec2(cyl(p-vec3(0,.2,0),.13,.2),.3));float l=length(p.xz);r=U(r,vec2(max(abs(p.y-.08-.1*l*l)-.035,l-1.02)*.8,.35));
      vec3 h=p-vec3(1.12,.32,0);return U(r,vec2(tor(h,.2,.05),.35));}`,
  rings: `vec2 map(vec3 p){vec3 a=p-vec3(-.38,1.45,0);a.xz*=R(.35);a.xy*=R(.3);vec3 b=p-vec3(.42,1.15,0);b.xz*=R(1.75);b.xy*=R(-.3);
      float s=.5+.5*step(0.,sin(atan(a.y,a.x)*12.));return U(vec2(tor(a,.78,.2),.95),vec2(tor(b,.78,.2),.12+.16*step(0.,sin(atan(b.y,b.x)*9.))));}`,
  egg: `vec2 map(vec3 p){vec3 e=p-vec3(0,1.72,0);float k=e.y>0.?.98:.72;float a=atan(e.z,e.x);float d=ell(e,vec3(.66,k,.66));
      float crack=abs(e.y-.22-.13*(abs(fract(a*1.6)-.5)*4.-1.));float m=crack<.028?0.:.97;vec2 r=vec2(d,m);
      float y=p.y/1.35;float c=length(p.xz)-lathe(y,.62,.2,.16,.3,.62,.7);float cup=max(c*.7,p.y-1.35);cup=max(cup,-ell(e,vec3(.63,.95,.63)));
      return U(r,vec2(cup,.35+.4*step(.5,fract(p.y*3.2))));}`,
  cup: `vec2 map(vec3 p){vec3 q=p-vec3(.15,.78,0);q.xy*=R(-1.18);float l=length(q.xz);float rr=.62+.16*(q.y+.8)/1.6;float o=max(l-rr,abs(q.y)-.8);o=max(o,-max(l-rr+.08,-(q.y+.68)));
      vec2 r=vec2(o*.85,(abs(q.y-.45)<.1)?.15:.92);vec3 h=q-vec3(-.82,-.05,0);r=U(r,vec2(tor(h,.36,.085),.92));
      vec3 s=p-vec3(1.35,0.,.35);float bl=length(s.xz*vec2(.75,1.1))-.95-.22*sin(atan(s.z,s.x)*3.+1.)-.1*sin(atan(s.z,s.x)*7.);r=U(r,vec2(max(bl*.6,abs(s.y)-.04),.04));
      return U(r,vec2(min(ell(p-vec3(2.3,.05,1.3),vec3(.16,.05,.13)),ell(p-vec3(.2,.05,1.5),vec3(.12,.05,.1))),.04));}`,
  coin: `vec2 map(vec3 p){vec3 q=p-vec3(0,1.32,0);q.xz*=R(uT*.35);float l=length(q.xy);float a=atan(q.y,q.x);float edge=.02*step(.0,sin(a*70.));float d=disc(q,1.22-edge*.6,.13);
      float rim=max(abs(l-1.12)-.07,abs(q.z)-.17);float st=cos(mod(a-1.5708,1.2566)-.6283)*l; float sr=mix(.36,.86,pow(abs(mod((a-1.5708)/1.2566,1.)*2.-1.),1.3));float star=max(l-sr,abs(q.z)-.18);
      float m=q.z>0.?.92:.35;vec2 r=vec2(d,l<.98&&l>.92?.1:m);r=U(r,vec2(rim,.7));return U(r,vec2(star*.6,q.z>0.?.15:1.));}`,
  volcano: `vec2 map(vec3 p){float l=length(p.xz);float a=atan(p.z,p.x);float n=.11*sin(a*7.+l*3.)+.06*sin(a*13.-l*5.);float h=1.95*exp(-l*1.05)*1.25-.06+n*smoothstep(.2,1.,l)*.9;h=min(h,1.72+.05*sin(a*5.));
      float d=(p.y-h)*.5;d=max(d,l-2.1);d=max(d,-(length(p-vec3(0,1.95,0))-.42));float lava=abs(sin(a*2.+p.y*1.8+.5))<.13&&p.y<1.7&&l>.15?1.:0.;
      vec2 r=vec2(d,lava>.5?2.:.5+.25*sin(p.y*22.+n*20.));
      for(int i=0;i<6;i++){float f=float(i);float t=fract(uT*.16+f*.167);float an=f*2.4;vec3 c=vec3(cos(an)*t*1.1,1.8+2.6*t-2.7*t*t,sin(an)*t*.9);r=U(r,vec2(length(p-c)-.075,.05));}return r;}`,
  amphora: `vec2 map(vec3 p){float y=p.y/2.7;float rr=lathe(y,.36,.62,.95,.72,.25,.42);if(p.y<.16)rr=.42;float c=length(p.xz)-rr;float d=max(c*.6,abs(p.y-1.35)-1.35);d=max(d,-max(length(p.xz)-.3,-(p.y-2.5)));
      float a=atan(p.z,p.x);float m=.9;if(abs(y-.43)<.1)m=(abs(fract(a*2.55)-.5)+abs((y-.43)*4.5)<.4)?.05:.95;if(abs(abs(y-.43)-.125)<.012)m=.05;if(y<.2)m=fract(a*3.82)<.5+.35*(y-.2)*5.?.08:.9;if(y>.62&&y<.7)m=fract(a*3.82+step(.66,y)*.5)<.5?.06:.92;if(y>.72)m=.1;
      vec2 r=vec2(d,m);vec3 h=p;h.x=abs(h.x);h-=vec3(.42,1.98,0);h.y*=.72;return U(r,vec2(tor(h,.34,.065)*.8,.1));}`,
  door: `vec2 map(vec3 p){vec3 q=p-vec3(0,1.45,0);float f=max(box(q,vec3(.95,1.45,.14),.01),-box(q-vec3(0,-.12,0),vec3(.72,1.4,.3),0.));vec2 r=vec2(f,.75);
      vec3 d=p-vec3(-.72,1.35,.05);d.xz*=R(-1.0);d.x-=.7;float b=box(d,vec3(.7,1.33,.05),.01);vec3 e=d;e.y=abs(e.y-.05)-.6;float pan=max(box(e,vec3(.48,.44,.09),.0),-box(e,vec3(.42,.38,.2),0.));
      r=U(r,vec2(b,.28));r=U(r,vec2(pan,.12));r=U(r,vec2(length(d-vec3(.55,-.05,.11))-.07,1.));
      vec3 k=p-vec3(.0,.035,.9);r=U(r,vec2(box(k,vec3(.6,.03,.35),.01),abs(k.x)>.5||abs(k.z)>.26?.1:.6));
      return U(r,vec2(box(p-vec3(0,1.4,-.35),vec3(.72,1.38,.02),0.),length((p.xy-vec2(.25,2.0)))<.26?2.:.0));}`,
  reel: `vec2 map(vec3 p){vec3 q=p-vec3(0,1.4,0);q.xy*=R(uT*.25);float l=length(q.xy);float a=atan(q.y,q.x);vec3 h=q;float s=1.2566;float k=floor(a/s+.5)*s;h.xy*=R(-k);h.xy=vec2(cos(k)*q.x+sin(k)*q.y,-sin(k)*q.x+cos(k)*q.y);
      float holes=length(h.xy-vec2(.74,0))-.29;vec3 z=q;z.z=abs(z.z)-.24;float f=max(max(l-1.3,abs(z.z)-.035),-holes);f=max(f,-(l-.11));vec2 r=vec2(f,.62+.2*step(1.2,l));
      r=U(r,vec2(max(l-1.02,abs(q.z)-.2),.1+.12*step(.5,fract(l*12.))));
      vec3 t=p-vec3(1.05,.06,.35);float w=.06*sin(t.x*4.);r=U(r,vec2(box(t-vec3(.25,w,0),vec3(1.2,.02,.24),0.)*.7,(abs(abs(t.z)-.19)<.03&&fract(t.x*6.)<.5)?1.:abs(t.z)<.13&&fract(t.x*2.)>.12?.75:.05));return r;}`,
  bottle: `vec2 map(vec3 p){float y=p.y/2.75;float rr=lathe(y,.5,.42,.58,.36,.2,.2);float a=atan(p.z,p.x);rr+=.022*cos(a*12.)*smoothstep(.95,.6,y);float d=max((length(p.xz)-rr)*.6,abs(p.y-1.375)-1.375);float m=y<.62?.22:.5;if(y>.4&&y<.53)m=.97;if(abs(y-.465)<.02&&sin(a*9.)>-.2)m=.1;
      vec2 r=vec2(d,m);r=U(r,vec2(cyl(p-vec3(0,2.78,0),.235+.02*cos(a*18.),.07),.9));
      vec3 t=p-vec3(-1.05,.11,.55);float l=length(t.xz);float pie=max(l-.6-.35*(t.y+.1),abs(t.y)-.11);pie=max(pie,-max(l-.54-.35*(t.y+.1),-(t.y+.07)));return U(r,vec2(pie*.8,.8));}`,
  camera: `vec2 map(vec3 p){vec3 q=p-vec3(0,2.0,0);float b=box(q,vec3(.78,.46,.3),.07);float m=abs(q.y+.05)<.22?.15:.8;vec2 r=vec2(b,m);r=U(r,vec2(box(q-vec3(0,.53,0),vec3(.26,.13,.22),.04),.8));
      r=U(r,vec2(disc(q-vec3(0,-.03,.45),.36,.2),.1));vec3 k=q-vec3(0,-.03,.45);r=U(r,vec2(max(tor(k-vec3(0,0,.2),.33,.045),-1.),.9));r=U(r,vec2(length(k-vec3(0,0,-.05))-.31,length(k.xy-vec2(-.1,.1))<.08?2.:.03));
      r=U(r,vec2(cyl(q-vec3(.55,.5,0),.09,.06),.2));r=U(r,vec2(cyl(p-vec3(0,1.45,0),.12,.12),.2));
      for(int i=0;i<3;i++){float a=float(i)*2.094+.52;r=U(r,vec2(cap(p,vec3(0,1.4,0),vec3(cos(a)*.95,.03,sin(a)*.95),.045),.25));}return r;}`,
  trophy: `vec2 map(vec3 p){vec2 r=vec2(box(p-vec3(0,.2,0),vec3(.62,.2,.62),.02),.12);r=U(r,vec2(box(p-vec3(0,.21,.62),vec3(.34,.1,.02),.0),.95));r=U(r,vec2(box(p-vec3(0,.46,0),vec3(.46,.07,.46),.02),.3));
      float y=(p.y-.5)/2.;float rr=lathe(y,.36,.1,.16,.62,.8,.86);float c=max((length(p.xz)-rr)*.6,abs(p.y-1.5)-1.);c=max(c,-max(length(p.xz)-rr+.07,-(p.y-1.55))*.7);r=U(r,vec2(c,abs(p.y-2.36)<.05?.25:.92));
      vec3 h=p-vec3(0,1.92,0);h.x=abs(h.x)-.86;h.y*=.8;r=U(r,vec2(tor(h,.34,.06)*.8,.75));return r;}`,
  bench: `vec2 map(vec3 p){vec2 r=vec2(9,0);vec3 q=p;q.x=abs(q.x)-1.15;
      for(int i=0;i<4;i++){float f=float(i);r=U(r,vec2(box(p-vec3(0,.78,-.32+.24*f),vec3(1.5,.045,.095),.015),.9));}
      for(int i=0;i<3;i++){float f=float(i);vec3 b=p-vec3(0,1.12+.27*f,-.5-.07*f);b.yz*=R(.2);r=U(r,vec2(box(b,vec3(1.5,.1,.04),.015),.85));}
      r=U(r,vec2(cap(q,vec3(0,.74,.42),vec3(0,0,.5),.055),.1));r=U(r,vec2(cap(q,vec3(0,1.75,-.72),vec3(0,.72,-.42),.055),.1));r=U(r,vec2(cap(q,vec3(0,.72,-.42),vec3(0,0,-.6),.055),.1));
      r=U(r,vec2(cap(q,vec3(0,1.15,-.5),vec3(0,1.12,.42),.05),.1));r=U(r,vec2(cap(q,vec3(0,1.12,.42),vec3(0,.74,.42),.05),.1));
      vec3 n=p-vec3(.55,.88,.0);n.xz*=R(.35);return U(r,vec2(box(n,vec3(.36,.05,.26),.01),fract(n.z*9.)<.3?.3:1.));}`,
  crate: `vec2 map(vec3 p){vec3 q=p-vec3(0,.62,0);float b=max(box(q,vec3(1.15,.6,.8),.02),-box(q-vec3(0,.2,0),vec3(1.05,.7,.7),.01));float g=abs(fract(q.y*2.5)-.5);vec2 r=vec2(b,g<.05?.05:.6);
      vec3 k=q;k.xz=abs(k.xz)-vec2(1.1,.8);r=U(r,vec2(box(k,vec3(.1,.62,.04),.01),.85));
      for(int i=0;i<4;i++){float f=float(i);vec3 s=p-vec3(-.7+.44*f,1.25+.16*sin(f*2.7),.1*cos(f*4.));s.xy*=R(.24*sin(f*3.3));s.zy*=R(.12*cos(f*2.));float l=step(.55,fract(s.y*6.))*step(abs(s.x),.13);r=U(r,vec2(box(s,vec3(.18,.72,.45),.02),mod(f,2.)<.5?.97-.6*l:.16+.7*l));}
      return r;}`,
  scales: `vec2 map(vec3 p){vec2 r=vec2(cyl(p-vec3(0,.1,0),.72,.1)-.02,.25);r=U(r,vec2(cyl(p-vec3(0,.28,0),.4,.08)-.02,.5));r=U(r,vec2(cyl(p-vec3(0,1.4,0),.07,1.15),.85));r=U(r,vec2(length(p-vec3(0,2.62,0))-.14,.9));
      float t=.2+.03*sin(uT*1.3);vec3 b=p-vec3(0,2.42,0);b.xy*=R(t);r=U(r,vec2(cap(b,vec3(-1.35,0,0),vec3(1.35,0,0),.055),.2));
      for(int i=0;i<2;i++){float s=float(i)*2.-1.;vec3 e=vec3(s*1.35*cos(t),2.42+s*1.35*sin(t)*-1.,0);vec3 q=p-e;for(int j=0;j<3;j++){float a=float(j)*2.094;r=U(r,vec2(cap(q,vec3(0),vec3(cos(a)*.5,-1.0,sin(a)*.5),.02),.1));}
        vec3 d=q+vec3(0,1.02,0);float bowl=max(abs(length(d-vec3(0,.5,0))-.76)-.03,d.y+.02);r=U(r,vec2(bowl*.8,.92));if(s>0.)r=U(r,vec2(box(d-vec3(0,.02,0),vec3(.24,.24,.24),.03),.12));else r=U(r,vec2(ell(d+vec3(0,.1,0),vec3(.2,.1,.2)),.95));}return r;}`,
  mask: `vec2 map(vec3 p){vec2 r=vec2(9,0);for(int i=0;i<2;i++){float s=float(i)*2.-1.;vec3 q=p-vec3(s*.72,1.45-s*.2,s*-.2);q.xy*=R(s*.2);q.xz*=R(-.2-s*.12);
        float w=.74-.16*smoothstep(.1,-1.,q.y);float d=ell(q,vec3(w,.98,.42));d=max(d,-q.z-.02);d=max(d,-ell(q,vec3(w-.08,.9,.34)));
        vec2 e=vec2(abs(q.x)-.28,q.y-.2);e.y-=s*.16*(e.x)*-1.;float eye=length(e*vec2(1.,1.7))-.17;vec2 m=q.xy-vec2(0,-.42);float bend=s*-.95*m.x*m.x+s*.1;float mouth=max(abs(m.y+bend*1.2)-.1,abs(m.x)-.36);
        float hole=min(eye,mouth);d=max(d,-hole);float nose=ell(q-vec3(0,-.06,.42),vec3(.09,.22,.12));d=smin(d,nose,.1);r=U(r,vec2(d*.7,s<0.?.86:.3));r=U(r,vec2(max(ell(q,vec3(w-.1,.88,.3)),-q.z-.02),s<0.?0.:2.));}
      return r;}`,
  record: `vec2 map(vec3 p){vec2 r=vec2(box(p-vec3(0,.3,0),vec3(1.5,.24,1.15),.05),.5);r=U(r,vec2(box(p-vec3(0,.3,1.15),vec3(1.2,.1,.02),0.),.9));vec3 q=p-vec3(-.25,.62,0);q.xz*=R(uT*1.2);float l=length(q.xz);
      float g=l<.36?(l<.05?0.:abs(q.x)<.05?.2:.95):.08+.2*step(.6,fract(l*11.));r=U(r,vec2(cyl(q,1.02,.035),g));r=U(r,vec2(cyl(p-vec3(-.25,.7,0),.04,.08),.9));
      vec3 a=p-vec3(1.12,.72,-.7);r=U(r,vec2(cyl(a,.17,.17),.9));r=U(r,vec2(cap(a,vec3(0,.16,0),vec3(-.22,.1,1.05),.045),.95));r=U(r,vec2(cap(a,vec3(-.22,.1,1.05),vec3(-.52,.02,1.28),.06),.85));
      return U(r,vec2(cyl(p-vec3(1.12,.58,.75),.12,.06),.15));}`,
  pencil: `vec2 map(vec3 p){vec3 q=p-vec3(0,1.3,0);q.xy*=R(.38);float a=atan(q.z,q.x);float hx=cos(mod(a,1.0472)-.5236)*length(q.xz);float body=max(hx-.2,abs(q.y-.2)-1.05);float cone=max(length(q.xz)*.93+(-q.y-1.5)*.32*-1.*-1.-.0,abs(q.y+1.15)-.3);
      cone=max(length(q.xz)-.22*clamp((q.y+1.45)/.6,0.,1.),abs(q.y+1.15)-.32);vec2 r=vec2(body*.9,mod(floor((a+3.1416)/1.0472),2.)<.5?.9:.35);r=U(r,vec2(cone*.8,q.y<-1.25?0.:1.));
      r=U(r,vec2(cyl(q-vec3(0,1.33,0),.2,.1),.5+.4*step(.5,fract(q.y*14.))));r=U(r,vec2(cyl(q-vec3(0,1.53,0),.18,.1)-.02,.15));
      vec3 n=p-vec3(-.2,.03,.3);n.xz*=R(.3);return U(r,vec2(box(n,vec3(1.15,.03,.85),.01),fract(n.z*5.)<.12?.3:1.));}`
};
const TAIL = `
vec2 M(vec3 p){return U(map(p),vec2(p.y,3.));}
vec3 nor(vec3 p){vec2 e=vec2(.004,0);return normalize(vec3(M(p+e.xyy).x-M(p-e.xyy).x,M(p+e.yxy).x-M(p-e.yxy).x,M(p+e.yyx).x-M(p-e.yyx).x));}
float bay(vec2 p){p=floor(mod(p,4.));float v=0.;vec2 a=mod(p,2.),b=floor(p/2.);v=(a.x==a.y?(a.x==0.?0.:1.):(a.x==1.?2.:3.))*4.+(b.x==b.y?(b.x==0.?0.:1.):(b.x==1.?2.:3.));return (v+.5)/16.;}
void main(){
  vec2 f=floor(gl_FragCoord.xy);float asp=uRes.x/uRes.y;float unit=min(uRes.x,uRes.y*(asp>1.?.94:1.02));
  vec2 uv=(f+.5-vec2(uRes.x*.5,uRes.y*(asp>1.?.47:.40)))/unit;
  float an=uTurn;vec3 ta=vec3(0,1.2,0),ro=vec3(sin(an)*7.2,3.5,cos(an)*7.2);vec3 w=normalize(ta-ro),u=normalize(cross(w,vec3(0,1,0))),v=cross(u,w);
  vec3 rd=normalize(uv.x*u+uv.y*v+ZOOM*w);float t=4.;vec2 h=vec2(1,0);float hit=0.;
  for(int i=0;i<110;i++){vec3 p=ro+rd*t;h=M(p);if(h.x<.002*t){hit=1.;break;}t+=h.x*.85;if(t>22.)break;}
  // paper sky with a plume of smoke
  vec2 q=uv*vec2(1.,1.);float drift=uT*.03;float pl=fbm(q*3.1+vec2(uSeed*7.,-drift*2.));float x=q.x+.16*sin(q.y*4.+uSeed*5.)*step(0.,q.y);
  float col=smoothstep(.62,.0,abs(x-.12))*smoothstep(-.35,.12,q.y)*smoothstep(1.05,.45,q.y);float sky=1.-.5*smoothstep(.40,.78,pl*.75+col*.5);
  float c=sky;
  if(hit>.5){vec3 p=ro+rd*t,n=nor(p);vec3 L=normalize(vec3(cos(an)*-.75+sin(an)*.55,.95,sin(an)*.75+cos(an)*.55));
    float sh=1.;float s=.05;for(int i=0;i<34;i++){float d=map(p+n*.01+L*s).x;sh=min(sh,9.*d/s);s+=clamp(d,.03,.25);if(sh<.01||s>5.)break;}sh=clamp(sh,0.,1.);
    float ao=0.,k=1.;for(int i=1;i<5;i++){float d=.09*float(i);ao+=(d-M(p+n*d).x)*k;k*=.65;}ao=clamp(1.-1.9*ao,0.,1.);
    float di=max(dot(n,L),0.)*sh;
    if(h.y>2.5){float l=length(p.xz);c=mix((.34+.66*sh)*mix(.55,1.,ao),sky,smoothstep(2.6,6.5,l));c=min(c,1.);c-=.22*smoothstep(1.2,4.5,l)*(1.-smoothstep(5.,9.,l))*(.5+.5*sin(p.z*9.+2.*fbm(p.xz*2.)))*step(0.,uv.y*-1.);}
    else if(h.y>1.5)c=1.;
    else{float rim=pow(1.-max(dot(n,-rd),0.),3.);c=h.y*(.1+.98*di)+.1*ao*h.y+.10*di*(1.-h.y);c*=mix(.45,1.,ao);c+=.22*rim*sh*(1.-h.y*.5);c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.85)*1.12;if(dot(n,-rd)<.16)c*=.25;}}
  c-=1.25*smoothstep(-.46,-1.0,uv.y+.05*fbm(uv*6.));
  float b=bay(f);float ink=step(c,b*.94+.03);
  float r=bay(floor(f/3.)+floor(uSeed*9.));if(uMix<1.&&r>uMix)discard;
  gl_FragColor=vec4(mix(vec3(.925,.898,.847),vec3(.153,.145,.137),ink),1.);
}`;
const ZOOM = { volcano: 1.75, hole: 1.75, reel: 1.95, television: 2.15, cup: 1.95, bottle: 2.05, magnifier: 1.95, cursor: 2.05, house: 2.1, amphora: 2.4, column: 2.1, camera: 2.4, trophy: 2.3, bench: 2.05, crate: 2.25, scales: 1.85, mask: 2.15, record: 2.25 };
const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

const SUBJECT = { "Screen and self": "television", "Internet anthropology": "cursor", "The middle-class boy": "house", "Origins": "column",
  "Behind the research": "magnifier", "Rabbit hole": "hole", "Life": "candle", "Odd couple": "rings", "Origin": "egg", "Accident": "cup", "Flip": "coin",
  "Event": "volcano", "Object": "amphora", "Personal": "door", "Screen": "reel", "Across culture": "bottle", "Captured": "pencil", "extra": "camera",
  // Fourthwall, by where each idea fell
  "The shortlist": "trophy", "The top 25": "trophy", "The bench": "bench", "Never researched": "pencil", "Set aside": "crate", "Facts don't hold": "scales", "Not a Fourthwall story": "door", "Story batch": "magnifier", "New batch": "egg",
  // the Writing studio inbox, by subject
  "Storytelling": "mask", "Technology": "cursor", "Culture": "amphora", "Psychology": "candle", "Business": "coin", "AI": "television", "History": "column", "Systems Thinking": "rings", "Personal Development": "door", "Music": "record", "Philosophy": "egg", "Creativity": "pencil", "Writing": "pencil", "Economics": "coin", "Marketing": "bottle", "Branding": "bottle", "Worldbuilding": "volcano", "Education": "magnifier" };

class Art {
  constructor(canvas) {
    this.c = canvas;
    this.gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, powerPreference: "low-power" });
    this.made = {};
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!this.gl) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.made = {}; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); this.draw(); });
    this.sizing = new ResizeObserver(() => this.size());
    this.sizing.observe(canvas.parentElement);
    const tick = now => {
      requestAnimationFrame(tick);
      if (this.lost || !this.scene || document.hidden || !canvas.offsetParent) return;
      const mixing = this.mix < 1;
      if (this.still && !mixing) return;
      if (now - (this.last || 0) < (mixing ? 50 : 125)) return;       // slow frames, like a printed flick book
      this.last = now;
      this.draw();
    };
    requestAnimationFrame(tick);
  }
  size() {
    const b = this.c.parentElement.getBoundingClientRect(), px = b.width < 500 ? 2 : 3;
    const w = Math.max(40, Math.ceil(b.width / px)), h = Math.max(40, Math.ceil(b.height / px));
    if (w === this.c.width && h === this.c.height) return;
    this.c.width = w; this.c.height = h;
    this.c.style.width = w * px + "px"; this.c.style.height = h * px + "px";
    this.mix = 1; this.draw();
  }
  program(name) {
    if (this.made[name]) return this.made[name];
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + `#define ZOOM ${(ZOOM[name] || 2.3).toFixed(2)}\n` + SCENES[name] + TAIL]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(name, gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    const at = {}; for (const u of ["uRes", "uT", "uTurn", "uMix", "uSeed"]) at[u] = gl.getUniformLocation(p, u);
    return this.made[name] = { p, at };
  }
  show(name, n) {
    if (!this.gl) return;
    this.scene = SCENES[name] ? name : "pencil";
    this.turn = 0.12 + 0.42 * Math.sin(n * 2.399);
    this.seed = (n * 0.618) % 1;
    this.from = performance.now(); this.mix = this.still ? 1 : 0;
    this.size(); this.draw();
  }
  draw() {
    if (!this.gl || !this.scene || this.lost) return;
    const gl = this.gl, { p, at } = this.program(this.scene), t = this.still ? 1 : performance.now() / 1000;
    if (this.mix < 1) this.mix = Math.min(1, (performance.now() - this.from) / 520);
    gl.viewport(0, 0, this.c.width, this.c.height); gl.useProgram(p); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(at.uRes, this.c.width, this.c.height); gl.uniform1f(at.uT, t % 600);
    gl.uniform1f(at.uTurn, this.turn + 0.1 * Math.sin(t * 0.35)); gl.uniform1f(at.uMix, this.mix); gl.uniform1f(at.uSeed, this.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
