// The quantum gravity film: where Einstein's gravity and quantum theory collide. Shots: a glowing sheet of space and
// time that can be curved by a planet, carry the ripples and lumps of a quantum field beside it, jitter (calmer between
// two metal plates), add up its jitters coarse to fine, crowd together into the Big Bang's heat, ripple from two merging
// neutron stars, break into a network of pieces, or resolve into fine woven threads; a probing wave train that shortens until its energy makes a black hole;
// a black hole traced through curved space, with a disk or with Hawking's faint rim; and vibrating strings. Captions
// are returned for the page to lay out over the video.
(function(){
'use strict';
const {Camera,keys,prog}=window.IntuitionFilm;

// ---------------------------------------------------------------- The sheet: space and time (or a field) as a grid
const SHEET=`
uniform float uWell,uJit,uJF,uJit2,uJF2,uJitRamp,uFunnel,uRip,uLump,uGridS,uScale,uSheetA,uBinA,uMoonA,uPlanetA,uFieldTint;
uniform float uSplit,uSplitA,uCrowd,uHeatFill,uStarA,uWeave,uNS,uFlash,uJitSide,uCalmR,uLightR,uLightA,uGal,uLines;uniform vec4 uW2;
uniform vec4 uPlanet,uMoon,uBin,uMk,uPart,uPart2,uPt,uRing,uPlates;uniform vec3 uLumpX,uLumpA;uniform vec3 uCol;uniform float uHeat,uBarA;uniform vec2 uOct;
// Between two close plates the field's jitter is weaker: fewer of its waves fit there.
float plateCalm(vec2 q){if(uPlates.w<=0.)return 1.;float inside=(1.-smoothstep(uPlates.x*.6,uPlates.x*1.15,abs(q.x)))*(1.-smoothstep(uPlates.z*.9,uPlates.z*1.15,abs(q.y)));return 1.-.92*uPlates.w*inside;}
float tintAt(vec2 q){return uSplitA>0.?mix(uFieldTint,smoothstep(uSplit-.3,uSplit+.3,q.x),uSplitA):uFieldTint;}
float hgt(vec2 q){
 q/=uScale;vec2 d=q-uPlanet.xz;float r2=dot(d,d);float h=0.;
 h-=uWell*1.1/sqrt(r2+.55);
 if(uW2.z>0.){vec2 e2=q-uW2.xy;h-=uW2.z*1.1/sqrt(dot(e2,e2)+.55);}
 h-=uFunnel*min(1.6/sqrt(dot(q,q)+.03),8.);
 if(uJit>0.){float n=vnoise(vec3(q*uJF,uTime*1.7))+.5*vnoise(vec3(q*uJF*2.3+7.,uTime*2.9));h+=uJit*(n-.75)*(uJitRamp>0.?mix(1.,smoothstep(-1.5,3.,q.x),uJitRamp):1.)*smoothstep(9.,3.,length(q))*plateCalm(q)*mix(1.,1.-tintAt(q),uJitSide);}
 if(uJit2>0.)h+=uJit2*(vnoise(vec3(q*uJF2,uTime*4.))-.5)*1.4*smoothstep(6.,2.,length(q));
 if(uRip>0.){float rr=length(q),th=atan(q.y,q.x);h+=uRip*sin(rr*3.2-uTime*1.8-2.*th+uBin.w*2.)/sqrt(rr+.6)*smoothstep(.5,1.6,rr)*smoothstep(uCalmR,uCalmR+1.2,rr);if(uLightA>0.)h+=uLightA*.22*exp(-pow((rr-uLightR/uScale)/.35,2.));
  for(int i=0;i<2;i++){float a=uBin.w+float(i)*PI;vec2 c=vec2(cos(a),sin(a))*uBin.x;vec2 e=q-c;h-=uBinA*.45/sqrt(dot(e,e)+.3);}}
 // A ring of ripples spreading from one point, as on a pond.
 if(uRing.w>0.){float rr=length(q-uRing.xy);for(int k=0;k<3;k++){float R=uRing.z-float(k)*.7;if(R>0.)h+=uRing.w*exp(-pow((rr-R)/.13,2.))*(1.-.25*float(k))/sqrt(1.+R*.6);}}
 // Adding up jitters, coarse to fine: on the field side each finer one is weaker (the sum settles); on gravity's side each is stronger (it runs away).
 if(uOct.x>0.||uOct.y>0.){float ft=tintAt(q),sm=0.;for(int i=0;i<5;i++){float fi=float(i),f=1.1*pow(1.6,fi);float n=vnoise(vec3(q*f+fi*7.,uTime*(1.1+.35*fi)))-.5;
  float wa=clamp(uOct.x-fi,0.,1.)*.1*pow(.45,fi),wb=clamp(uOct.y-fi,0.,1.)*.07*pow(1.6,fi);sm+=n*mix(wb,wa,ft);}h+=sm*smoothstep(8.,3.,length(q));}
 if(uLump>0.){float ft=tintAt(q);for(int i=0;i<3;i++){vec2 e=q-vec2(uLumpX[i],float(i-1)*1.4);h+=uLump*uLumpA[i]*ft*.5*exp(-dot(e,e)*4.);}}
 return h*uScale;
}
vec3 nrm(vec2 q){float e=.02*uScale;return normalize(vec3(hgt(q-vec2(e,0))-hgt(q+vec2(e,0)),2.*e,hgt(q-vec2(0,e))-hgt(q+vec2(0,e))));}
vec3 planet(vec3 n,vec3 l){float lon=atan(n.x,n.z)+uTime*.05,lat=asin(clamp(n.y,-1.,1.));
 float land=smoothstep(.52,.6,fbm(vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon))*2.3));float cl=smoothstep(.55,.75,fbm(n*4.1+vec3(uTime*.02,0,0)));
 vec3 c=mix(vec3(.02,.09,.22),vec3(.16,.32,.12),land);c=mix(c,vec3(.9),cl*.8);return c*(max(dot(n,l),0.)*1.6+.04);}
float segRay(vec3 ro,vec3 rd,vec3 a,vec3 b,out float tr){vec3 ba=b-a,oa=ro-a;float d1=dot(rd,ba),d2=dot(ba,ba),d3=dot(rd,oa),d4=dot(ba,oa);float den=d2-d1*d1;
 float s=clamp((d4-d1*d3)/max(den,1e-6),0.,1.);vec3 p=a+ba*s;tr=dot(p-ro,rd);return length(p-ro-rd*tr);}
vec2 boxHit(vec3 ro,vec3 rd,vec3 c,vec3 b,out vec3 nrmOut){vec3 m=1./rd,n=m*(ro-c),k=abs(m)*b,t1=-n-k,t2=-n+k;float tN=max(max(t1.x,t1.y),t1.z),tF=min(min(t2.x,t2.y),t2.z);
 if(tN>tF||tF<0.)return vec2(-1);nrmOut=-sign(rd)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz);return vec2(tN,tF);}
float gridLine(vec2 g,out float dens){vec2 fw=fwidth(g);vec2 gl=abs(fract(g-.5)-.5)/max(fw,1e-4);dens=smoothstep(.15,.9,max(fw.x,fw.y));
 return (1.-clamp(min(gl.x,gl.y)*.7,0.,1.))*smoothstep(.9,.25,max(fw.x,fw.y));}
// Fine woven threads: rows and columns, each rising over one crossing and dipping under the next.
float weave(vec2 q){vec2 g=q/(uGridS*uScale/6.);g+=.05*vec2(vnoise(vec3(g*.5,1.3)),vnoise(vec3(g*.5,4.1)));vec2 id=floor(g+.5),f=g-id;
 float aa=max(max(fwidth(g.x),fwidth(g.y)),1e-4),hw=.27;
 float inX=1.-smoothstep(hw-aa,hw+aa,abs(f.y)),inZ=1.-smoothstep(hw-aa,hw+aa,abs(f.x));
 float pX=sqrt(max(1.-f.y*f.y/(hw*hw),0.)),pZ=sqrt(max(1.-f.x*f.x/(hw*hw),0.));
 float xo=mod(id.x+id.y,2.)<.5?1.:-1.;float hx=xo*cos(PI*f.x),hz=-xo*cos(PI*f.y);
 float vx=inX*pX*(.3+.7*(.5+.5*hx)),vz=inZ*pZ*(.3+.7*(.5+.5*hz));
 float v=mix(max(vx,vz),hx>hz?vx:vz,inX*inZ);vec2 m6=abs(mod(id+3.,6.)-3.);float main=max(inX*step(m6.y,.5),inZ*step(m6.x,.5));return v*(1.+1.4*main)*smoothstep(.45,.12,aa);}
void main(){
 vec3 ro=uCamPos,rd=camRay();vec3 col=stars(rd,pixelAngle(),.8)*uStarA;
 vec3 l=normalize(vec3(-.6,.7,.4));
 // The sheet: march down the ray to where it meets the surface, then refine.
 float tHit=-1.,lineG=0.;float tt=.05,prev=ro.y-hgt(ro.xz);
 for(int i=0;i<440;i++){vec3 p=ro+rd*tt;float s=p.y-hgt(p.xz);if(s<0.&&prev>=0.){float a=tt-max(.018,tt*.012),b=tt;for(int k=0;k<10;k++){float m=.5*(a+b);vec3 pm=ro+rd*m;if(pm.y-hgt(pm.xz)<0.)b=m;else a=m;}tHit=b;break;}prev=s;tt+=max(.018,tt*.012);if(tt>70.)break;}
 // Spheres: a planet in the well, a moon, two dark holes for the ripples, two markers, a glowing particle.
 vec2 hp=uPlanetA>0.?sphereHit(ro,rd,uPlanet.xyz,uPlanet.w):vec2(-1),hm=uMoonA>0.?sphereHit(ro,rd,uMoon.xyz,uMoon.w):vec2(-1);
 float tS=1e9;vec3 sc=vec3(0);
 if(hp.x>0.){tS=hp.x;vec3 n=normalize(ro+rd*hp.x-uPlanet.xyz);sc=planet(n,l);float rim=pow(1.-max(dot(n,-rd),0.),3.);sc+=vec3(.25,.5,1.)*rim*.8;sc*=uPlanetA;}
 if(hm.x>0.&&hm.x<tS){tS=hm.x;vec3 n=normalize(ro+rd*hm.x-uMoon.xyz);sc=vec3(.55,.53,.5)*(max(dot(n,l),0.)*1.4+.03)*(.8+.2*vnoise(n*9.))*uMoonA;}
 if(uNS>0.){for(int i=0;i<2;i++){float a=uBin.w+float(i)*PI;vec3 c=vec3(cos(a)*uBin.x,uBin.y,sin(a)*uBin.x)*uScale;vec2 hb=sphereHit(ro,rd,c,uBin.z*uScale);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=vec3(.8,.88,1.)*(1.1+.5*max(dot(n,-rd),0.))*uNS;}}}
 if(uMk.z>0.){for(int i=0;i<2;i++){float mx=i==0?uMk.x:uMk.y;vec3 c=vec3(mx,hgt(vec2(mx,0.))+uMk.w*.8,0.);vec2 hb=sphereHit(ro,rd,c,uMk.w);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=(vec3(.9,.95,1.)*(max(dot(n,l),0.)*.9+.35))*uMk.z;}}}
 for(int i=0;i<2;i++){vec4 P=i==0?uPart:uPart2;if(P.w>0.){vec3 c=vec3(P.x,hgt(P.xy)+P.z,P.y);vec2 hb=sphereHit(ro,rd,c,P.z);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=vec3(1.,.8,.4)*(1.2+.6*max(dot(n,-rd),0.))*P.w;}}}
 // Two thin metal plates standing on the field, close together.
 if(uPlates.w>0.){for(int i=0;i<2;i++){float sx=i==0?-1.:1.;vec3 nb;vec3 c=vec3(sx*(uPlates.x+.025),uPlates.y*.5-.15,0.);vec2 hb=boxHit(ro,rd,c,vec3(.025,uPlates.y*.5,uPlates.z),nb);
  if(hb.x>0.&&hb.x<tS){tS=hb.x;{vec3 hp2=ro+rd*hb.x;float brush=.85+.15*sin(hp2.y*60.+hp2.z*7.);vec3 hv=normalize(l-rd);sc=(vec3(.42,.45,.52)*(.25+.75*max(dot(nb,l),0.))*brush+vec3(.9,.92,1.)*pow(max(dot(nb,hv),0.),24.)*.8+vec3(.2,.25,.35)*pow(1.-abs(dot(nb,rd)),3.))*uPlates.w;}}}}
 if(tHit>0.&&tHit<tS){vec3 p=ro+rd*tHit;vec3 n=nrm(p.xz);float dens;float line=gridLine(p.xz/(uGridS*uScale),dens);
  float fade=exp(-tHit*.045);float depth=clamp(-p.y/(4.*uScale),0.,1.);float ft=tintAt(p.xz/uScale);lineG=line*fade;
  line*=smoothstep(.05,.28,n.y)*uLines;
  vec3 lc=mix(uCol,vec3(1.,.8,.4),ft);if(uOct.y>0.)lc=mix(lc,vec3(.9,.95,1.),clamp((1.-n.y)*2.5,0.,1.)*clamp(uOct.y/5.,0.,1.)*(1.-ft));vec3 base=mix(vec3(.004,.01,.03),vec3(.006,.004,.001),ft)*(max(dot(n,l),0.)+.25);
  if(uHeat>0.){lc=mix(lc,vec3(1.,.55,.3)*1.3,uHeat);base=mix(base,mix(vec3(.12,.015,.005),vec3(.45,.12,.03),uHeat),uHeat);}
  vec3 sheet=base+lc*line*(1.2+1.6*depth)*(1.-.4*ft)*fade*(1.-.9*uWeave)+lc*mix(.012,.006,ft)*fade+lc*dens*uCrowd*.8;
  if(uWeave>0.)sheet=mix(sheet,vec3(.01,.025,.07),.6*uWeave)+vec3(.3,.6,1.)*weave(p.xz)*uWeave*.42*fade;
  // Galaxies scattered over the sheet: they crowd together as every distance shrinks.
  if(uGal>0.){vec2 q=p.xz/uScale;vec2 id=floor(q/1.1);float px=max(length(fwidth(p.xz)),1e-4)*1.6;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 c=id+vec2(float(a),float(b));vec2 o=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5);vec2 gp=(c+.15+.7*o)*1.1*uScale;vec2 dv=p.xz-gp;float sz=px*(1.+1.6*o.x),el=.6+.8*o.y;float d2=dv.x*dv.x/(el*el)+dv.y*dv.y*el*el;sheet+=mix(vec3(.85,.88,1.),vec3(1.,.85,.6),uHeat)*uGal*exp(-d2/(sz*sz))*(.8+.8*o.y);}}
  // A ring of light travelling out with the ripples.
  if(uLightA>0.)sheet+=vec3(1.,.9,.75)*uLightA*exp(-pow((length(p.xz)-uLightR)/.1,2.))*1.6;
  // The pond rings' crests catch a soft gold light.
  if(uRing.w>0.){float rr=length(p.xz-uRing.xy);for(int k=0;k<3;k++){float R=uRing.z-float(k)*.7;if(R>0.)sheet+=vec3(1.,.8,.45)*uRing.w*5.*exp(-pow((rr-R)/.09,2.))*(1.-.25*float(k));}}
  if(uLump>0.){for(int i=0;i<3;i++){vec2 e=p.xz/uScale-vec2(uLumpX[i],float(i-1)*1.4);sheet+=vec3(1.,.75,.35)*uLump*uLumpA[i]*ft*exp(-dot(e,e)*5.)*1.1;}}
  col=mix(col,sheet,uSheetA);}
 else if(tS<1e8)col=sc;
if(uBarA>0.){vec3 a=vec3(uMk.x,hgt(vec2(uMk.x,0.))+uMk.w*.8,0.),b=vec3(uMk.y,hgt(vec2(uMk.y,0.))+uMk.w*.8,0.);float tr;float d=segRay(ro,rd,a,b,tr);
  if(tr>0.&&tr<tS+.5){float ang=d/tr,w=max(pixelAngle()*1.3,.0025);col+=vec3(1.,.85,.5)*uBarA*(exp(-ang*ang/(w*w))*1.1+exp(-ang*ang/(w*w*16.))*.12);}}
 if(uFlash>0.){vec3 pp=vec3(0.,uBin.y*uScale,0.)-ro;float tp=dot(pp,rd);if(tp>0.){float ang=length(pp-rd*tp)/tp;col+=vec3(1.,.9,.75)*uFlash*(exp(-ang*ang/.0003)*2.+exp(-ang*ang/.006)*.5+exp(-ang*ang/.05)*.12);}}
 // A bright point: where the funnel's maths breaks.
 if(uPt.w>0.){vec3 pp=uPt.xyz-ro;float tp=dot(pp,rd);if(tp>0.){float ang=length(pp-rd*tp)/tp,w=max(pixelAngle()*2.,.004);col+=vec3(1.,.95,.85)*uPt.w*(exp(-ang*ang/(w*w))*1.6+exp(-ang*ang/(w*w*25.))*.18);}}
 // The early universe: every distance crowded together into an even white-hot glow.
 if(uHeatFill>0.){vec2 c=centered()*2.2;float w1=fbm(vec3(c,uTime*.12)),w2=fbm(vec3(c+vec2(5.2,1.3),uTime*.12+3.));float n=fbm(vec3(c+1.8*vec2(w1,w2),uTime*.18));float v=smoothstep(.3,.7,n);
  vec3 hot=mix(vec3(.6,.16,.04),vec3(.95,.45,.15),v)*.55;hot*=1.-.3*smoothstep(.25,.5,abs(centered().y));
  vec2 cc=centered()*70.;vec2 sp=floor(cc);float hs=fract(sin(dot(sp,vec2(12.9898,78.233)))*43758.5);vec2 so=fract(sin(vec2(dot(sp,vec2(41.,289.)),dot(sp,vec2(97.,13.))))*917.3);float dd=length(fract(cc)-so);float tw=.6+.4*sin(uTime*2.+hs*40.);hot+=vec3(1.,.9,.75)*step(.8,hs)*exp(-dd*dd/.02)*tw*1.1*smoothstep(.0,.6,uHeatFill);
  col=mix(col,hot,uHeatFill);}
 o=vec4(col,1.);
}`;

// ---------------------------------------------------------------- A probe: a wave train that shortens until it makes a black hole
const PROBE=`
uniform float uK,uOn,uE,uBH,uInf,uPl;
vec3 waveCol(float k){float x=clamp((k-6.)/40.,0.,1.);return mix(mix(vec3(1.,.25,.12),vec3(.4,1.,.4),smoothstep(0.,.5,x)),vec3(.55,.35,1.),smoothstep(.5,1.,x));}
void main(){
 vec2 p=centered();
 // Light bends round the black hole once it forms: stars are pulled outward from the centre.
 float r=length(p),rh=.1*uBH;vec2 q=p;if(rh>0.)q=p*(1.+rh*rh/max(r*r,1e-4)*1.2);
 vec3 col=stars(normalize(vec3(q*1.4,1.)),pixelAngle()*.7,1.1);
 {float dent=uE*.05+uBH*.03;vec2 pw=p+(r>1e-4?p/r:vec2(0))*(-dent*exp(-r*r/.025));vec2 g=pw/.09;vec2 fw=fwidth(g);vec2 gl=abs(fract(g-.5)-.5)/max(fw,1e-4);col+=vec3(.3,.5,.9)*.26*(1.-clamp(min(gl.x,gl.y)*.8,0.,1.))*smoothstep(.9,.3,r);}
 // The wave train travels in from the left toward the tiny detail at the centre, and keeps coming once the hole forms.
 float x0=-1.+uOn*.97,env=smoothstep(-1.05,-.82,p.x)*smoothstep(x0+.03,x0-.12,p.x);float amp=.065,xs=p.x+1.;
 float ph=uK*2.*(p.x+.45*xs*xs),kl=uK*(1.+.9*xs);float f=amp*sin(ph-uTime*9.)*env;float dfx=amp*2.*kl*cos(ph-uTime*9.)*env;
 float d=abs(p.y-f)/sqrt(1.+dfx*dfx);vec3 wc=waveCol(kl);col+=wc*exp(-d*d/(.0035*.0035))*(.6+uE*1.2)*env;
 col+=wc*exp(-d*d/(.02*.02))*.1*(1.+uE)*env/(1.+kl*.12);
 // The detail being looked at, and the energy piling up there in a tight knot.
 col+=vec3(1.,.9,.75)*exp(-r*r/.00008)*(1.-uBH)*.8+vec3(1.,.85,.65)*uE*exp(-r*r/(.0012+.003*uE))*1.2*(1.-uBH);
 // The black hole: pure black inside, a thin bright ring of bent light just outside.
 if(uBH>0.){col*=smoothstep(rh*.95,rh*1.05,r);col+=vec3(1.,.72,.45)*exp(-pow((r-rh*1.06)/.0018,2.))*uBH*.75;}
 // Where the sums blow up: a hot flickering corona round the ring, never inside it.
 if(uInf>0.){vec2 u=p/max(r,1e-4);float fl=vnoise(vec3(u*3.,uTime*2.4))*vnoise(vec3(u*7.+3.,uTime*4.1))*2.;
  col+=vec3(1.,.45,.18)*uInf*exp(-pow((r-rh*1.22)/(.006+.008*fl),2.))*.3*fl*smoothstep(rh*1.08,rh*1.14,r);}
 if(uPl>0.){float rb=.1*1.06,yb=-rb-.035,w=.0016;float bar=(1.-smoothstep(w,w*2.,abs(p.y-yb)))*step(abs(p.x),rb);float tk=(1.-smoothstep(w,w*2.,abs(abs(p.x)-rb)))*step(abs(p.y-yb),.012);col+=vec3(1.,.9,.75)*uPl*max(bar,tk)*.9;}
 o=vec4(col,1.);
}`;

// ---------------------------------------------------------------- A black hole traced through curved space
const HOLE=`
uniform vec4 uH;uniform float uDisk,uHawk,uGlow;
vec3 milky(vec3 d){float band=exp(-pow(dot(d,normalize(vec3(.25,1.,.15)))*6.,2.));float n=fbm(d*5.)*fbm(d*11.+2.);return vec3(.55,.45,.38)*band*n*.5;}
vec3 diskEmit(vec3 c,vec3 ph,float x,float amt,out float op){
 float Tm=pow(x/6.,-.75)*pow(max(1.-sqrt(6./x),0.),.25);vec3 vdir=normalize(cross(vec3(0,1,0),c));float v=1./sqrt(max(x-2.,1.01));
 float g=sqrt(max(1.-3./x,.02))/(1.-v*dot(vdir,-ph));float ang=atan(c.z,c.x),w=pow(x,-1.5);
 float bands=pow(fbm(vec3(x*2.6,1.7,0.)),2.2)*2.3,fine=fbm(vec3(x*14.,ang*.8-uTime*w*3.,2.));
 float dens=bands*(.35+1.3*fine*fine)*smoothstep(6.,6.6,x)*smoothstep(15.,7.,x);op=1.-exp(-dens*1.6*amt);
 float T=Tm*g;vec3 col=mix(vec3(1.,.34,.08),vec3(1.,.8,.55),clamp(T*1.2-.15,0.,1.));return col*pow(g,4.)*Tm*Tm*dens*9.*amt;}
void main(){
 vec3 ro=uCamPos,rd=camRay();vec3 P=(ro-uH.xyz)/uH.w;float Dm=length(P);vec3 e1=P/Dm;float cr=dot(rd,e1);vec3 tv=rd-cr*e1;float ct=length(tv);
 vec3 col=vec3(0);float alpha=0.;int kind=0;vec3 skyDir=rd;float umax=0.;
 if(ct>1e-5){vec3 s3=tv/ct;float u=1./Dm,w=-u*cr/ct,phi=0.;vec3 prev=Dm*e1,pos=prev;
  for(int i=0;i<480;i++){float dphi=u>.12?.018:.045;
   float k1u=w,k1w=-u+3.*u*u,u2=u+.5*dphi*k1u,w2=w+.5*dphi*k1w,k2u=w2,k2w=-u2+3.*u2*u2,u3=u+.5*dphi*k2u,w3=w+.5*dphi*k2w,k3u=w3,k3w=-u3+3.*u3*u3,u4=u+dphi*k3u,w4=w+dphi*k3w,k4u=w4,k4w=-u4+3.*u4*u4;
   u+=dphi*(k1u+2.*k2u+2.*k3u+k4u)/6.;w+=dphi*(k1w+2.*k2w+2.*k3w+k4w)/6.;phi+=dphi;umax=max(umax,u);
   if(u>=.5){kind=1;break;}if(u<=.8/Dm&&w<0.)break;
   pos=(1./max(u,1e-5))*(cos(phi)*e1+sin(phi)*s3);
   if(uDisk>0.&&prev.y*pos.y<0.){float a=prev.y/(prev.y-pos.y);vec3 c=mix(prev,pos,a);float x=length(c);if(x>6.&&x<15.){float op;vec3 e=diskEmit(c,normalize(pos-prev),x,uDisk,op);col+=e*(1.-alpha);alpha+=(1.-alpha)*op;}}
   if(alpha>.995){kind=2;break;}prev=pos;}
  if(kind==0){float uu=max(u,1e-5);vec3 rad=cos(phi)*e1+sin(phi)*s3,tn=-sin(phi)*e1+cos(phi)*s3;skyDir=normalize(-w/(uu*uu)*rad+tn/uu);}}
 if(kind==0)col+=(stars(skyDir,pixelAngle(),1.)*(1.-smoothstep(.16,.3,umax)*(uHawk>0.?1.:.75))+milky(skyDir)*uGlow)*(1.-alpha);
 // Hawking's glow: a thin, softly flickering warm rim just outside the shadow, which stays pure black.
 if(kind==0&&uHawk>0.){float rim=pow(clamp((umax-.25)/(.3334-.25),0.,1.),3.);float fl=.75+.25*vnoise(vec3(rd*40.)+vec3(0.,0.,uTime*1.3));col+=vec3(1.,.55,.25)*uHawk*rim*fl*1.1;}
 o=vec4(col,1.);
}`;

// ---------------------------------------------------------------- Strings: closed loops vibrating in different notes
const STRINGS=`
uniform vec4 uS[4];uniform vec4 uSn[4];uniform float uAmp,uGold,uSA,uStarA;
vec3 sPoint(int i,float th){vec4 s=uS[i];vec3 n=normalize(uSn[i].xyz);vec3 a=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(n,a);
 float m=uSn[i].w,rr=s.w*(1.+uAmp*(.12*sin(m*th+uTime*(1.5+.5*m))+.05*sin((m+2.)*th-uTime*1.7+float(i)*2.)));return s.xyz+(a*cos(th)+b*sin(th))*rr+n*uAmp*.05*s.w*sin((m+1.)*th-uTime*3.);}
float segRay(vec3 ro,vec3 rd,vec3 a,vec3 b,out float tr){vec3 ba=b-a,oa=ro-a;float d1=dot(rd,ba),d2=dot(ba,ba),d3=dot(rd,oa),d4=dot(ba,oa);float den=d2-d1*d1;
 float s=clamp((d4-d1*d3)/max(den,1e-6),0.,1.);vec3 p=a+ba*s;tr=dot(p-ro,rd);return length(p-ro-rd*tr);}
void main(){
 vec3 ro=uCamPos,rd=camRay();vec3 col=stars(rd,pixelAngle(),.6)*uStarA;
 for(int i=0;i<4;i++){float best=1e9;vec3 pa=sPoint(i,0.);for(int k=1;k<=72;k++){vec3 pb=sPoint(i,float(k)/72.*TAU);float tr;float d=segRay(ro,rd,pa,pb,tr);if(tr>0.)best=min(best,d/tr);pa=pb;}
  float w=max(pixelAngle()*1.2,.0045);vec3 c=i==0?mix(vec3(.45,.75,1.),vec3(1.,.78,.35),uGold):vec3(.45,.75,1.);
  col+=c*(exp(-best*best/(w*w))*1.4+exp(-best*best/(w*w*20.))*.05)*uSA;}
 o=vec4(col,1.);
}`;

// ---------------------------------------------------------------- A spin network: space as pieces joined by links
const NET=`
uniform vec3 uN[24];uniform vec2 uL[40];uniform int uNN,uNL;uniform float uNA,uPulse,uStarA;
float segRay(vec3 ro,vec3 rd,vec3 a,vec3 b,out float tr){vec3 ba=b-a,oa=ro-a;float d1=dot(rd,ba),d2=dot(ba,ba),d3=dot(rd,oa),d4=dot(ba,oa);float den=d2-d1*d1;
 float s=clamp((d4-d1*d3)/max(den,1e-6),0.,1.);vec3 p=a+ba*s;tr=dot(p-ro,rd);return length(p-ro-rd*tr);}
void main(){
 vec3 ro=uCamPos,rd=camRay();vec3 col=stars(rd,pixelAngle(),.5)*uStarA;
 for(int i=0;i<40;i++){if(i>=uNL)break;vec3 a=uN[int(uL[i].x)],b=uN[int(uL[i].y)];float tr;float d=segRay(ro,rd,a,b,tr);if(tr<=0.)continue;float ang=d/tr,w=max(pixelAngle()*1.1,.003);
  float pul=.6+.4*sin(uTime*2.+float(i)*1.7)*uPulse;col+=vec3(.35,.7,1.)*(exp(-ang*ang/(w*w))*1.1+exp(-ang*ang/(w*w*25.))*.08)*uNA*pul;}
 for(int i=0;i<24;i++){if(i>=uNN)break;vec3 p=uN[i]-ro;float t=dot(p,rd);if(t<=0.)continue;float ang=length(p-rd*t)/t,w=max(pixelAngle()*1.8,.007);col+=vec3(1.,.85,.5)*(exp(-ang*ang/(w*w))*1.6+exp(-ang*ang/(w*w*6.))*.08)*uNA;}
 o=vec4(col,1.);
}`;

function build(chapters,{aspect=16/9}={}){
 const C=chapters, at=(c,i)=>C[c].lines[i]?C[c].lines[i].start:C[c].start, X=.3;
 const le=(c,i)=>{const l=C[c].lines[i];return l&&l.end!=null?l.end:(C[c].lines[i+1]?C[c].lines[i+1].start:C[c].end);};
 const part=(id,c,shader,a,b,render,{fi=.6,fo=.6}={})=>({id,shader,start:Math.max(0,a),end:b,fadeIn:a>0?fi:0,fadeOut:fo,render,c});
 const cam=()=>new Camera(), shots=[];
 const orbit=(cm,dist,el,az,target=[0,0,0],fov=40)=>cm.set({pos:[target[0]+Math.sin(az)*dist*Math.cos(el),target[1]+dist*Math.sin(el),target[2]+Math.cos(az)*dist*Math.cos(el)],target,fov});
 const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
 const S0={uWell:0,uJit:0,uJF:2,uJit2:0,uJF2:7,uJitRamp:0,uFunnel:0,uRip:0,uLump:0,uGridS:.5,uScale:1,uSheetA:1,uBinA:0,uMoonA:0,uPlanetA:0,uFieldTint:0,
  uSplit:-20,uSplitA:0,uLines:1,uW2:[0,0,0,0],uCrowd:0,uHeatFill:0,uStarA:1,uWeave:0,uNS:0,uFlash:0,uBarA:0,uJitSide:0,uCalmR:0,uLightR:0,uLightA:0,uGal:0,uOct:[0,0],uPlanet:[0,-.72,0,.62],uMoon:[0,0,0,.16],uBin:[0,0,0,0],uMk:[0,0,0,.1],
  uPart:[0,0,.09,0],uPart2:[0,0,.09,0],uPt:[0,0,0,0],uRing:[0,0,0,0],uPlates:[.4,.9,1.2,0],uLumpX:[0,0,0],uLumpA:[1,1,1],uHeat:0,uCol:[.35,.65,1.]};
 const end=C[C.length-1].end;
 // Three lumps travelling across [lo, lo+span], each fading in and out at the ends of its run.
 const lumps=(u,lo=-4,span=8)=>{const x=[1.1,.8,1.3].map((v,i)=>lo+((u*v*span/8+[1.5,3,5.5][i]*span/8)%span));
  return {uLumpX:x,uLumpA:x.map(v=>Math.max(0,Math.min(1,(v-lo)/.6,(lo+span-v)/.6)))};};
 const moon=(T,a=1)=>{const ma=.9+T*.35;return {uMoonA:a,uMoon:[Math.cos(ma)*2.6,-.25,Math.sin(ma)*2.6,.16]};};
 const mk=T=>[-.75+.13*Math.sin(T*4.7)+.07*Math.sin(T*9.3+1),.75+.12*Math.sin(T*5.9+2)+.08*Math.sin(T*8.1+.5)];

 // 1. Two triumphs: the two theories side by side; Earth curving space, its moon following; a field's lumps; side by side
 // again; then a first glimpse of space itself jittering.
 const c0=cam(), splitCam=(cm,T,k)=>orbit(cm,7+3.2*k,.38+.06*k,.35-.35*k+T*.01,mix([0,-.1,0],[-1.3,-.35,0],k),40);
 const splitU=(T,k,u)=>({uLump:1,uFieldTint:1,uGridS:.25,uSplit:k>0?-11+11*k:-60,uSplitA:1,uWell:k,uPlanet:[-2.7,-.72,0,.62],uPlanetA:k,...lumps(u,-4+4.6*k,8-4.4*k)});
 shots.push(part('both0',0,SHEET,0,at(0,1),(t,T)=>{splitCam(c0,T,1);return {...c0.uniforms(),...S0,...splitU(T,1,T)};}));
 const c0c=cam();
 shots.push(part('curve',0,SHEET,at(0,1),at(0,3),(t,T)=>{orbit(c0c,9.5,.42,.5+(T-at(0,1))*.03,[0,-.4,0],40);return {...c0c.uniforms(),...S0,uWell:1,uPlanetA:1,...moon(T)};}));
 shots.push(part('field',0,SHEET,at(0,3),at(0,5)+.3,(t,T)=>{const k=prog(T,at(0,4)-.2,at(0,4)+2.2,'inOutCubic');splitCam(c0,T,k);return {...c0.uniforms(),...S0,...splitU(T,k,T-at(0,3))};}));
 const c0j=cam();
 shots.push(part('tease',0,SHEET,at(0,5)-.3,C[0].end+X,(t,T)=>{splitCam(c0j,T,1);return {...c0j.uniforms(),...S0,...splitU(T,1,T),uJit:.16*prog(T,at(0,5),at(0,5)+1.5),uJF:2.4,uJitSide:1};},{fi:.4}));
 // 2. A field: a pond-like ripple spreading from a point, then the lumps its energy comes in.
 const c1=cam();
 shots.push(part('pond',1,SHEET,C[1].start+X,C[1].end+X,(t,T)=>{orbit(c1,7.5,.42+.15*prog(T,at(1,2)-.6,at(1,2))*(1-prog(T,at(1,3),at(1,3)+1)),.4+(T-C[1].start)*.02,[0,-.1,0],40);const r0=at(1,2)+.3;
  return {...c1.uniforms(),...S0,uFieldTint:1,uGridS:.25,uRing:[0,0,Math.max(0,T-r0)*1.1,.16*prog(T,r0,r0+.3)*(1-prog(T,at(1,3)+1,at(1,3)+2.5))],uPt:[0,.25+.6*(1-prog(T,r0-.6,r0)),0,prog(T,r0-.8,r0-.5)*(1-prog(T,r0,r0+.4))],uLump:prog(T,at(1,3),at(1,3)+1.2),...lumps((T-at(1,3))*.6,-2.6,5.2)};}));
 // 3. Never still: the empty field jittering; two metal plates held close, the jitter calmer between them; then close up.
 const c2=cam();
 shots.push(part('empty',2,SHEET,C[2].start+X,C[2].end+X,(t,T)=>{const z=prog(T,at(2,5)-.3,C[2].end,'inOutCubic');orbit(c2,7.5-4.6*z,.42-.1*z,.5+(T-C[2].start)*.015,[0,-.1,0],40);
  const pa=prog(T,at(2,2),at(2,2)+1)*(1-prog(T,at(2,5)-.4,at(2,5)+.4));
  return {...c2.uniforms(),...S0,uFieldTint:1,uGridS:.25,uJit:.11*prog(T,C[2].start,at(2,0)+2),uJF:2.4,uJit2:.05*z,uJF2:6,uPlates:[.4-.06*prog(T,at(2,3),at(2,4)+2),.9,1.2,pa]};}));
 // 4. Space itself: Earth curving space; then the grid of space and time jittering, a bar between two markers wobbling.
 const c3=cam();
 shots.push(part('curve2',3,SHEET,C[3].start+X,at(3,3),(t,T)=>{orbit(c3,8.5,.38,.9+(T-C[3].start)*.03,[0,-.4,0],40);return {...c3.uniforms(),...S0,uWell:1,uPlanetA:1,...moon(T)};}));
 const c3s=cam();
 shots.push(part('two',3,SHEET,at(3,3),at(3,4)+.2,(t,T)=>{orbit(c3s,6,.42,.3+(T-at(3,3))*.02,[0,-.15,0],40);const g=.55+.2*Math.sin(T*4);
  return {...c3s.uniforms(),...S0,uWell:.28,uPlanet:[-.9,0,0,0],uW2:[.9,0,.28,0],uPart:[-.9,.0,.16,g],uPart2:[.9,.0,.16,1.1-g]};}));
 const c3j=cam();
 shots.push(part('jitter',3,SHEET,at(3,4),C[3].end+X,(t,T)=>{const z=prog(T,at(3,4)+.5,at(3,5)+2.5,'inOutCubic');orbit(c3j,7.5-3*z,.42-.06*z,.35+(T-at(3,4))*.02,[0,-.1,0],40);const m=mk(T);
  return {...c3j.uniforms(),...S0,uJit:.12*prog(T,at(3,4),at(3,4)+1.6),uJF:2.4,uMk:[m[0],m[1],prog(T,at(3,5),at(3,5)+.8),.1],uBarA:prog(T,at(3,5),at(3,5)+.8)};}));
 // 5. Adding up the jitters, coarse to fine: on the field's side the sum settles; on gravity's side it runs away.
 const c4=cam();
 shots.push(part('sums',4,SHEET,C[4].start+X,at(5,1),(t,T)=>{orbit(c4,9.5,.5,(T-C[4].start)*.008,[0,-.3,0],40);
  return {...c4.uniforms(),...S0,uSplit:0,uSplitA:1,uGridS:.35,uOct:[5*prog(T,at(4,0)+.5,at(4,3)),5*prog(T,at(4,4)-.3,at(4,5)+1.2)]};}));
 // 6. An endless list: two electrons pushing apart on a flat grid that their gravity cannot visibly dent.
 const c5=cam();
 shots.push(part('electrons',5,SHEET,at(5,1),C[5].end+X,(t,T)=>{orbit(c5,6,.36,.2+(T-at(5,1))*.02,[0,-.1,0],40);const d=.35+1.6*prog(T,at(5,1)+.6,C[5].end,'outCubic');
  return {...c5.uniforms(),...S0,uWell:1,uPlanet:[-4.6,-.72,-5.4,.62],uPlanetA:1,uPart:[-d,.4,.09,1],uPart2:[d,.4,.09,1]};}));
 // 7. Looking too closely: a probing wave train shortens until its energy makes a tiny black hole.
 shots.push(part('probe',6,PROBE,C[6].start+X,C[6].end+X,(t,T)=>{const k=keys(T,[[C[6].start,5],[at(6,1),9],[at(6,2),14],[at(6,3),26,'inCubic']]);
  return {uK:k,uOn:prog(T,C[6].start,at(6,0)+2),uE:prog(T,at(6,1),at(6,3)+.8),uBH:prog(T,at(6,3)+.8,at(6,3)+2),uInf:0,uPl:prog(T,at(6,5),at(6,5)+.8)};}));
 // 8. Where nature goes there: a black hole with its disk; then every distance shrinking at once into the Big Bang's heat.
 const c7=cam();
 shots.push(part('hole',7,HOLE,C[7].start+X,at(7,3),(t,T)=>{c7.set({pos:[0,3.2,40-(T-C[7].start)*.2],target:[0,0,0],fov:36});return {...c7.uniforms(),uH:[0,0,0,1],uDisk:1,uHawk:0,uGlow:.5};}));
 const c7b=cam();
 shots.push(part('bang',7,SHEET,at(7,3)-.2,C[7].end+X,(t,T)=>{const k=prog(T,at(7,3)-.2,at(7,4),'inOutCubic');orbit(c7b,8,1.15,.4+(T-at(7,3))*.02,[0,0,0],50);
  return {...c7b.uniforms(),...S0,uGridS:.35,uScale:1-.7*k-.22*prog(T,at(7,4),C[7].end),uStarA:0,uLines:1-prog(T,at(7,3)+.4,at(7,3)+2),uGal:1-prog(T,at(7,4)+1.2,at(7,4)+3),uHeat:prog(T,at(7,3)+2.6,at(7,4)+1.2),uHeatFill:prog(T,at(7,4)+.2,at(7,4)+2.4)*.92};},{fi:.5,fo:.8}));
 // 9. Two guesses: vibrating strings, one in gravity's note; the grid of space breaking into a network of pieces; both.
 const c8=cam();
 const SU={uS:[-1.05,.15,0,.62,1.0,.7,-.2,.42,1.15,-.55,.2,.4,-.3,-1.05,-.2,.3],uSn:[.55,.3,1,2,.6,.5,.4,3,-.3,.8,.3,4,.2,.4,1,5],uAmp:1};
 shots.push(part('strings',8,STRINGS,C[8].start+X,at(8,3),(t,T)=>{orbit(c8,4.6,.22,(T-C[8].start)*.04,[0,0,0],38);
  return {...c8.uniforms(),...SU,uGold:prog(T,at(8,2)+.4,at(8,2)+1.4),uSA:prog(T,C[8].start,at(8,1)+.5),uStarA:1};},{fi:.6,fo:.5}));
 const net=(()=>{const N=[],L=[];let s=11;const r=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
  for(let j=0;j<4;j++)for(let i=0;i<5;i++)N.push([-1.6+.8*i+(r()-.5)*.24,(r()-.5)*.16,-1.6+.8*j+(r()-.5)*.24]);
  const id=(i,j)=>j*5+i;
  for(let j=0;j<4;j++)for(let i=0;i<5;i++){if(i<4)L.push([id(i,j),id(i+1,j)]);if(j<3)L.push([id(i,j),id(i,j+1)]);}
  for(let k=0;k<3&&L.length<40;k++){const i=Math.floor(r()*4),j=Math.floor(r()*3);L.push(r()<.5?[id(i,j),id(i+1,j+1)]:[id(i+1,j),id(i,j+1)]);}
  return {N:N.flat(),L:L.flat(),nn:N.length,nl:L.length};})();
 const NU={uN:net.N,uL:net.L,uNN:net.nn,uNL:net.nl,uPulse:1};
 const c8g=cam(), gcam=T=>{const z=prog(T,at(8,3),at(8,3)+2.6,'inOutCubic');orbit(c8g,7.5-2.6*z,.62-.1*z,.3+(T-at(8,3))*.03,[0,0,-.4],40);};
 shots.push(part('grid',8,SHEET,at(8,3),at(8,3)+2.8,(t,T)=>{gcam(T);return {...c8g.uniforms(),...S0,uGridS:.8};},{fi:.6,fo:1.2}));
 shots.push(part('net',8,NET,at(8,3)+1.4,at(8,4)+.3,(t,T)=>{gcam(T);return {...c8g.uniforms(),...NU,uNA:prog(T,at(8,3)+1.4,at(8,3)+2.6),uStarA:prog(T,at(8,3)+1.8,at(8,3)+2.8)};},{fi:1.2,fo:.6}));
 const c8s=cam(), c8n=cam();
 shots.push(part('strings2',8,STRINGS,at(8,4),C[8].end+X,(t,T)=>{orbit(c8s,7.2,.22,(T-at(8,4))*.04,[2.0,0,0],38);return {...c8s.uniforms(),...SU,uGold:1,uSA:1,uStarA:1};}));
 shots.push(part('net2',8,NET,at(8,4),C[8].end+X,(t,T)=>{orbit(c8n,8.5,.45,.15+(T-at(8,4))*.03,[-2.4,0,-.4],40);return {...c8n.uniforms(),...NU,uNA:1,uStarA:0};}));
 // 10. Clues: a black hole shrinking with Hawking's faint rim; then two neutron stars spiralling in and merging in a flash.
 const c9=cam(), hw=T=>1-.28*prog(T,at(9,0)+.5,at(9,2)+2);
 shots.push(part('hawk',9,HOLE,C[9].start+X,at(9,3)+.3,(t,T)=>{c9.set({pos:[0,.4,46-(T-C[9].start)*.12],target:[0,0,0],fov:30});
  return {...c9.uniforms(),uH:[0,0,0,hw(T)],uDisk:0,uHawk:prog(T,at(9,0)+.3,at(9,0)+2),uGlow:.12};},{fi:.6,fo:.6}));
 const c9w=cam(), w0=at(9,3)-.3, merge=at(9,4)+.4;
 const binary=T=>{const u=Math.max(0,Math.min(T,merge)-w0),k=prog(T,w0,merge,'inCubic');return [1.-.8*k,-1.1,.2,2.4*u+.7*u*u];};
 shots.push(part('waves',9,SHEET,w0,C[9].end+X,(t,T)=>{orbit(c9w,10,.8,.6+(T-w0)*.03,[0,-.6,0],40);
  return {...c9w.uniforms(),...S0,uRip:.3,uBinA:1,uBin:binary(T),uNS:T<merge?1:0,uFlash:prog(T,merge-.15,merge+.15)*(1-.85*prog(T,merge+.2,merge+2.2)),uCalmR:Math.max(0,T-merge)*.5,uLightR:Math.max(0,T-merge)*.56+.3,uLightA:prog(T,merge,merge+.3)*(1-prog(T,merge+8,merge+10))};}));
 // 11. Something deeper: space jittering once more; then the opening Earth, its grid resolving into woven threads.
 const c10=cam();
 shots.push(part('recap',10,SHEET,C[10].start+X,at(10,2),(t,T)=>{orbit(c10,9.5,.5,.1+(T-C[10].start)*.008,[0,-.3,0],40);return {...c10.uniforms(),...S0,uSplit:0,uSplitA:1,uGridS:.35,uOct:[5,5*prog(T,C[10].start,at(10,1)+1.5)]};}));
 const c10d=cam();
 shots.push(part('deeper',10,SHEET,at(10,2),end,(t,T)=>{const z=prog(T,at(10,2)+.3,at(10,3)+3,'inOutCubic');
  orbit(c10d,9.5-6.1*z,.42+.12*z,.5+(T-at(10,2))*.03,mix([0,-.4,0],[1.0,-.5,.75],z),40);
  return {...c10d.uniforms(),...S0,uWell:1,uPlanetA:1,...moon(T,1-prog(T,at(10,2)+1,at(10,2)+2.4)),uWeave:prog(T,at(10,2)+.6,at(10,3)+3)**1.3};},{fi:.6,fo:1.4}));

 const look=t=>({exposure:-.1,bloom:.1,halation:.1,grain:.03,vignette:.34,aberration:.25,contrast:1.05});
 const captions=t=>{const out=[];const fade=(a,b)=>Math.min(prog(t,a,a+.5),1-prog(t,b-.5,b));
  const add=(text,p,{a=1}={})=>{if(p&&a>.01)out.push({text,x:p[0],y:p[1],alpha:a,align:'center'});};
  const point=(text,target,dir,a)=>{if(!target||a<=.01)return;out.push({text,x:target[0]+dir[0],y:target[1]+dir[1],ax:target[0],ay:target[1],alpha:a,align:'center'});};
  for(const s of shots){if(t<s.start||t>s.end)continue;const u=s.render(t-s.start,t),cm=new Camera();if(u&&u.uCamPos){cm.pos=u.uCamPos;cm.f=u.uCamFwd;cm.r=u.uCamRight;cm.u=u.uCamUp;cm.tan=u.uTanHalf;}
   const P=p=>cm.project(p,aspect);
   if(s.id==='both0'||s.id==='field'){const k=s.id==='both0'?1:prog(t,at(0,4)-.2,at(0,4)+2.2);
    if(k>.95){const a=s.id==='both0'?fade(.8,at(0,1)):fade(at(0,4)+1.6,at(0,5));add('gravity',P([-2.7,1.05,0]),{a});add('quantum theory',P([3.1,.5,-1.6]),{a});}
    if(s.id==='field'){const lx=u.uLumpX[0];point('lumps: particles',P([lx,.5,-1.4]),[0,-.13],fade(at(0,3)+.8,at(0,4))*(lx>-3&&lx<3.2?1:0));}}
   if(s.id==='curve'){point('Earth',P([0,-.08,0]),[.08,.1],fade(at(0,1)+.6,at(0,2)));point('the Moon',P(u.uMoon.slice(0,3)),[0,-.1],fade(at(0,2),at(0,3)));add('space and time, curved',[.5,.12],{a:fade(at(0,1)+1,at(0,3))});}
   if(s.id==='tease'){add('space itself, jittering',[.5,.12],{a:fade(at(0,5)+.8,C[0].end)});add('quantum theory',P([3.1,.5,-1.6]),{a:fade(at(0,5)+.2,C[0].end)});}
   if(s.id==='pond'){add('a field',[.5,.12],{a:fade(at(1,1)+.4,at(1,2))});add('a ripple',[.5,.12],{a:fade(at(1,2)+.6,at(1,3))});const xs=u.uLumpX, i=[0,1,2].reduce((b,k)=>Math.abs(xs[k])<Math.abs(xs[b])?k:b,0);
    point('a lump: a particle',P([xs[i],.5,(i-1)*1.4]),[0,-.13],fade(at(1,3)+1,C[1].end));}
   if(s.id==='empty'){add('no particles, still jittering',[.5,.12],{a:fade(at(2,1),at(2,2))});point('metal plates',P([0,.95,-1.2]),[0,-.12],fade(at(2,2)+.8,at(2,4)));
    add('pushed together',[.5,.88],{a:fade(at(2,3)+.6,at(2,5)-.4)});add('smaller patch, harder jitter',[.5,.12],{a:fade(at(2,5)+1,C[2].end)});}
   if(s.id==='curve2')add('gravity: the shape of space',[.5,.12],{a:fade(C[3].start+.8,at(3,3))});
   if(s.id==='two')add('one particle, two places?',[.5,.12],{a:fade(at(3,3)+.3,at(3,4))});
   if(s.id==='jitter'){add('space and time, jittering',[.5,.12],{a:fade(at(3,4)+.4,C[3].end)});point('distance flickers',P([(u.uMk[0]+u.uMk[1])/2,.12,0]),[.15,-.1],fade(at(3,5)+.4,C[3].end));}
   if(s.id==='sums'||s.id==='recap'){const a=s.id==='sums'?fade(at(4,0)+.6,at(5,1)):fade(C[10].start+.6,at(10,2));add('gravity',[.27,.12],{a});add('light and electrons',[.73,.12],{a});
    if(s.id==='sums'){add('settles: a few numbers',[.73,.88],{a:fade(at(4,2),at(4,4))});add('adds up to infinity',[.2,.2],{a:fade(at(4,5),at(5,1))});}}
   if(s.id==='electrons'){add('two electrons, no dent',P([0,-.05,1.8]),{a:fade(at(5,1)+.6,at(5,4))});point('Earth',P([-4.6,.1,-5.4]),[.05,-.1],fade(at(5,4),C[5].end));}
   if(s.id==='probe'){const rh=.1*u.uBH*1.06,q=rh*.707;add('shorter wave, more energy',[.5,.18],{a:fade(at(6,1)+.4,at(6,3))});
    point('a tiny black hole',[.5+q/aspect,.5-q],[.13,-.15],fade(at(6,3)+1.8,at(6,5)));point('the Planck length',[.5,.5+(.1*1.06+.035)],[0,.12],fade(at(6,5)+.5,C[6].end));}
   if(s.id==='hole')point('infinite density?',[.5,.43],[.2,-.22],fade(at(7,2),at(7,3)));
   if(s.id==='bang')add('Big Bang: infinite density',[.5,.12],{a:fade(at(7,4),C[7].end)});
   if(s.id==='strings'){add('strings',[.5,.12],{a:fade(at(8,1)+.4,at(8,3))});point('one note: gravity',P([-1.05,-.5,0]),[-.05,.16],fade(at(8,2)+1.2,at(8,3)));}
   if(s.id==='net')add('space in pieces',[.5,.12],{a:fade(at(8,3)+2,at(8,4))});
   if(s.id==='net2'){add('strings',[.26,.12],{a:fade(at(8,4)+.4,C[8].end)});add('space in pieces',[.74,.12],{a:fade(at(8,4)+.4,C[8].end)});add('not yet confirmed',[.5,.88],{a:fade(at(8,4)+1.4,C[8].end)});}
   if(s.id==='strings2')point('gravity',P([-1.05,-.5,0]),[0,.1],fade(at(8,4)+.8,C[8].end));
   if(s.id==='hawk'){const b=5.196*u.uH[3]*1.04;point('a faint glow',P([b*.707,b*.707,0]),[.13,-.13],fade(at(9,0)+1.2,at(9,3)));}
   if(s.id==='waves'){add('two neutron stars',[.5,.12],{a:fade(w0+.5,merge+.1)});add('waves and light together',[.5,.88],{a:fade(merge+.2,merge+9)});}
  }
  return out;};
 // The poster: a smooth grid of space and time, curved by a planet, breaking into quantum jitter toward one side.
 const poster=part('poster',0,SHEET,0,99,(t,T)=>{const cm=cam();orbit(cm,9,.3,.0,[0,-.35,0],40);
  return {...cm.uniforms(),...S0,uWell:1,uPlanet:[-2.5,-.72,0,.62],uPlanetA:1,uJit:.3,uJitRamp:1,uJF:2.2,uJit2:.05,uJF2:7};});
 return {shots,captions,look,samples:4,duration:end,posterProject:{shots:[poster],look:()=>({exposure:-.05,bloom:.1,halation:.1,grain:.016,vignette:.34,aberration:.12,contrast:1.05}),samples:8}};
}
(window.IntuitionFilms||(window.IntuitionFilms={}))['quantum-gravity']={build,textures:[]};
})();
