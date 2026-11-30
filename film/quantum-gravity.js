// The quantum gravity film: where Einstein's gravity and quantum theory collide. Shots: a glowing sheet of space and
// time that can be curved by a planet, carry the bright lumps of a quantum field beside it, jitter, funnel down to a
// point, crowd together into the Big Bang's even glow, ripple from two orbiting black holes, break into a network of
// pieces, or resolve into fine woven threads; a probing wave train that shortens until its energy makes a black hole;
// a black hole traced through curved space, with a disk or with Hawking's faint rim; and vibrating strings. Captions
// are returned for the page to lay out over the video.
(function(){
'use strict';
const {Camera,keys,prog}=window.CouncilFilm;

// ---------------------------------------------------------------- The sheet: space and time (or a field) as a grid
const SHEET=`
uniform float uWell,uJit,uJF,uJit2,uJF2,uJitRamp,uFunnel,uRip,uLump,uGridS,uScale,uSheetA,uBinA,uMoonA,uPlanetA,uFieldTint;
uniform float uSplit,uSplitA,uCrowd,uHeatFill,uStarA,uWeave,uNS,uFlash;
uniform vec4 uPlanet,uMoon,uBin,uMk,uPart,uPt;uniform vec3 uLumpX,uLumpA;uniform vec3 uCol;uniform float uHeat;
float tintAt(vec2 q){return uSplitA>0.?mix(uFieldTint,smoothstep(uSplit-.3,uSplit+.3,q.x),uSplitA):uFieldTint;}
float hgt(vec2 q){
 q/=uScale;vec2 d=q-uPlanet.xz;float r2=dot(d,d);float h=0.;
 h-=uWell*1.1/sqrt(r2+.55);
 h-=uFunnel*min(1.6/sqrt(dot(q,q)+.03),8.);
 if(uJit>0.){float n=vnoise(vec3(q*uJF,uTime*1.7))+.5*vnoise(vec3(q*uJF*2.3+7.,uTime*2.9));h+=uJit*(n-.75)*(uJitRamp>0.?mix(1.,smoothstep(-1.5,3.,q.x),uJitRamp):1.)*smoothstep(9.,3.,length(q));}
 if(uJit2>0.)h+=uJit2*(vnoise(vec3(q*uJF2,uTime*2.6))-.5)*1.4*smoothstep(6.,2.,length(q));
 if(uRip>0.){float rr=length(q),th=atan(q.y,q.x);h+=uRip*sin(rr*3.2-uTime*3.4-2.*th+uBin.w*2.)/sqrt(rr+.6)*smoothstep(.5,1.6,rr);
  for(int i=0;i<2;i++){float a=uBin.w+float(i)*PI;vec2 c=vec2(cos(a),sin(a))*uBin.x;vec2 e=q-c;h-=uBinA*.55/sqrt(dot(e,e)+.15);}}
 if(uLump>0.){float ft=tintAt(q);for(int i=0;i<3;i++){vec2 e=q-vec2(uLumpX[i],float(i-1)*1.4);h+=uLump*uLumpA[i]*ft*.5*exp(-dot(e,e)*4.);}}
 return h*uScale;
}
vec3 nrm(vec2 q){float e=.02*uScale;return normalize(vec3(hgt(q-vec2(e,0))-hgt(q+vec2(e,0)),2.*e,hgt(q-vec2(0,e))-hgt(q+vec2(0,e))));}
vec3 planet(vec3 n,vec3 l){float lon=atan(n.x,n.z)+uTime*.05,lat=asin(clamp(n.y,-1.,1.));
 float land=smoothstep(.52,.6,fbm(vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon))*2.3));float cl=smoothstep(.55,.75,fbm(n*4.1+vec3(uTime*.02,0,0)));
 vec3 c=mix(vec3(.02,.09,.22),vec3(.16,.32,.12),land);c=mix(c,vec3(.9),cl*.8);return c*(max(dot(n,l),0.)*1.6+.04);}
float segRay(vec3 ro,vec3 rd,vec3 a,vec3 b,out float tr){vec3 ba=b-a,oa=ro-a;float d1=dot(rd,ba),d2=dot(ba,ba),d3=dot(rd,oa),d4=dot(ba,oa);float den=d2-d1*d1;
 float s=clamp((d4-d1*d3)/max(den,1e-6),0.,1.);vec3 p=a+ba*s;tr=dot(p-ro,rd);return length(p-ro-rd*tr);}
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
 for(int i=0;i<330;i++){vec3 p=ro+rd*tt;float s=p.y-hgt(p.xz);if(s<0.&&prev>=0.){float a=tt-max(.025,tt*.016),b=tt;for(int k=0;k<9;k++){float m=.5*(a+b);vec3 pm=ro+rd*m;if(pm.y-hgt(pm.xz)<0.)b=m;else a=m;}tHit=b;break;}prev=s;tt+=max(.025,tt*.016);if(tt>70.)break;}
 // Spheres: a planet in the well, a moon, two dark holes for the ripples, two markers, a glowing particle.
 vec2 hp=uPlanetA>0.?sphereHit(ro,rd,uPlanet.xyz,uPlanet.w):vec2(-1),hm=uMoonA>0.?sphereHit(ro,rd,uMoon.xyz,uMoon.w):vec2(-1);
 float tS=1e9;vec3 sc=vec3(0);
 if(hp.x>0.){tS=hp.x;vec3 n=normalize(ro+rd*hp.x-uPlanet.xyz);sc=planet(n,l);float rim=pow(1.-max(dot(n,-rd),0.),3.);sc+=vec3(.25,.5,1.)*rim*.8;sc*=uPlanetA;}
 if(hm.x>0.&&hm.x<tS){tS=hm.x;vec3 n=normalize(ro+rd*hm.x-uMoon.xyz);sc=vec3(.55,.53,.5)*(max(dot(n,l),0.)*1.4+.03)*(.8+.2*vnoise(n*9.))*uMoonA;}
 if(uNS>0.){for(int i=0;i<2;i++){float a=uBin.w+float(i)*PI;vec3 c=vec3(cos(a)*uBin.x,uBin.y,sin(a)*uBin.x)*uScale;vec2 hb=sphereHit(ro,rd,c,uBin.z*uScale);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=vec3(.8,.88,1.)*(1.1+.5*max(dot(n,-rd),0.))*uNS;}}}
 if(uMk.z>0.){for(int i=0;i<2;i++){float mx=i==0?uMk.x:uMk.y;vec3 c=vec3(mx,hgt(vec2(mx,0.))+uMk.w*.8,0.);vec2 hb=sphereHit(ro,rd,c,uMk.w);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=(vec3(.9,.95,1.)*(max(dot(n,l),0.)*.9+.35))*uMk.z;}}}
 if(uPart.w>0.){vec3 c=vec3(uPart.x,hgt(uPart.xy)+uPart.z,uPart.y);vec2 hb=sphereHit(ro,rd,c,uPart.z);if(hb.x>0.&&hb.x<tS){tS=hb.x;vec3 n=normalize(ro+rd*hb.x-c);sc=vec3(1.,.8,.4)*(1.2+.6*max(dot(n,-rd),0.))*uPart.w;}}
 if(tHit>0.&&tHit<tS){vec3 p=ro+rd*tHit;vec3 n=nrm(p.xz);float dens;float line=gridLine(p.xz/(uGridS*uScale),dens);
  float fade=exp(-tHit*.045);float depth=clamp(-p.y/(4.*uScale),0.,1.);float ft=tintAt(p.xz/uScale);lineG=line*fade;
  vec3 lc=mix(uCol,vec3(1.,.8,.4),ft);vec3 base=mix(vec3(.004,.01,.03),vec3(.006,.004,.001),ft)*(max(dot(n,l),0.)+.25);
  if(uHeat>0.){lc=mix(lc,vec3(1.,.78,.45)*1.4,uHeat);base=mix(base,vec3(.16,.035,.008),uHeat);}
  vec3 sheet=base+lc*line*(1.2+1.6*depth)*(1.-.4*ft)*fade*(1.-.9*uWeave)+lc*mix(.012,.006,ft)*fade+lc*dens*uCrowd*.8;
  if(uWeave>0.)sheet+=mix(lc,vec3(.85,.92,1.),.25)*weave(p.xz)*uWeave*.36*fade;
  if(uLump>0.){for(int i=0;i<3;i++){vec2 e=p.xz/uScale-vec2(uLumpX[i],float(i-1)*1.4);sheet+=vec3(1.,.75,.35)*uLump*uLumpA[i]*ft*exp(-dot(e,e)*5.)*1.1;}}
  col=mix(col,sheet,uSheetA);}
 else if(tS<1e8)col=sc;
 if(uMk.z>0.){vec3 a=vec3(uMk.x,hgt(vec2(uMk.x,0.))+uMk.w*.8,0.),b=vec3(uMk.y,hgt(vec2(uMk.y,0.))+uMk.w*.8,0.);float tr;float d=segRay(ro,rd,a,b,tr);
  if(tr>0.&&tr<tS+.5){float ang=d/tr,w=max(pixelAngle()*1.3,.0025);col+=vec3(1.,.85,.5)*uMk.z*(exp(-ang*ang/(w*w))*1.1+exp(-ang*ang/(w*w*16.))*.12);}}
 if(uFlash>0.){vec3 pp=vec3(0.,uBin.y*uScale,0.)-ro;float tp=dot(pp,rd);if(tp>0.){float ang=length(pp-rd*tp)/tp;col+=vec3(1.,.9,.75)*uFlash*(exp(-ang*ang/.0003)*2.+exp(-ang*ang/.006)*.5+exp(-ang*ang/.05)*.12);}}
 // A bright point: where the funnel's maths breaks.
 if(uPt.w>0.){vec3 pp=uPt.xyz-ro;float tp=dot(pp,rd);if(tp>0.){float ang=length(pp-rd*tp)/tp,w=max(pixelAngle()*2.,.004);col+=vec3(1.,.95,.85)*uPt.w*(exp(-ang*ang/(w*w))*1.6+exp(-ang*ang/(w*w*25.))*.18);}}
 // The early universe: every distance crowded together into an even white-hot glow.
 if(uHeatFill>0.){vec2 c=centered()*2.2;float w1=fbm(vec3(c,uTime*.12)),w2=fbm(vec3(c+vec2(5.2,1.3),uTime*.12+3.));float n=fbm(vec3(c+1.8*vec2(w1,w2),uTime*.18));float v=smoothstep(.15,.95,n);
  vec3 hot=mix(vec3(.32,.04,.01),vec3(.85,.3,.06),smoothstep(0.,.6,v));hot=mix(hot,vec3(1.,.66,.32),smoothstep(.7,1.,v));hot*=1.-.35*smoothstep(.2,.5,abs(centered().y));col=mix(col,hot*.7,uHeatFill)+vec3(1.,.88,.65)*lineG*.16*uHeatFill;}
 o=vec4(col,1.);
}`;

// ---------------------------------------------------------------- A probe: a wave train that shortens until it makes a black hole
const PROBE=`
uniform float uK,uOn,uE,uBH,uInf;
vec3 waveCol(float k){float x=clamp((k-6.)/40.,0.,1.);return mix(mix(vec3(1.,.25,.12),vec3(.4,1.,.4),smoothstep(0.,.5,x)),vec3(.55,.35,1.),smoothstep(.5,1.,x));}
void main(){
 vec2 p=centered();
 // Light bends round the black hole once it forms: stars are pulled outward from the centre.
 float r=length(p),rh=.1*uBH;vec2 q=p;if(rh>0.)q=p*(1.+rh*rh/max(r*r,1e-4)*1.2);
 vec3 col=stars(normalize(vec3(q*1.4,1.)),pixelAngle()*.7,1.1);
 // The wave train travels in from the left toward the tiny detail at the centre, and keeps coming once the hole forms.
 float x0=-1.+uOn*.97,env=smoothstep(-1.05,-.82,p.x)*smoothstep(x0+.03,x0-.12,p.x);float amp=.065,xs=p.x+1.;
 float ph=uK*2.*(p.x+.45*xs*xs),kl=uK*(1.+.9*xs);float f=amp*sin(ph-uTime*9.)*env;float dfx=amp*2.*kl*cos(ph-uTime*9.)*env;
 float d=abs(p.y-f)/sqrt(1.+dfx*dfx);vec3 wc=waveCol(kl);col+=wc*exp(-d*d/(.0035*.0035))*(.6+uE*1.2)*env;
 col+=wc*exp(-d*d/(.02*.02))*.1*(1.+uE)*env/(1.+uK*.06);
 // The detail being looked at, and the energy piling up there in a tight knot.
 col+=vec3(1.,.9,.75)*exp(-r*r/.00008)*(1.-uBH)*.8+vec3(1.,.85,.65)*uE*exp(-r*r/(.0012+.003*uE))*1.2*(1.-uBH);
 // The black hole: pure black inside, a thin bright ring of bent light just outside.
 if(uBH>0.){col*=smoothstep(rh*.95,rh*1.05,r);col+=vec3(1.,.72,.45)*exp(-pow((r-rh*1.06)/.0018,2.))*uBH*.75;}
 // Where the sums blow up: a hot flickering corona round the ring, never inside it.
 if(uInf>0.){vec2 u=p/max(r,1e-4);float fl=vnoise(vec3(u*3.,uTime*2.4))*vnoise(vec3(u*7.+3.,uTime*4.1))*2.;
  col+=vec3(1.,.45,.18)*uInf*exp(-pow((r-rh*1.22)/(.006+.008*fl),2.))*.3*fl*smoothstep(rh*1.08,rh*1.14,r);}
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
 if(kind==0)col+=(stars(skyDir,pixelAngle(),1.)*(uHawk>0.?1.-smoothstep(.16,.3,umax):1.)+milky(skyDir)*uGlow)*(1.-alpha);
 // Hawking's glow: a thin, softly flickering warm rim just outside the shadow, which stays pure black.
 if(kind==0&&uHawk>0.){float rim=pow(clamp((umax-.25)/(.3334-.25),0.,1.),5.);float fl=.75+.25*vnoise(vec3(rd*40.)+vec3(0.,0.,uTime*1.3));col+=vec3(1.,.55,.25)*uHawk*rim*fl*.9;}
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
 const C=chapters, at=(c,i)=>C[c].lines[i]?C[c].lines[i].start:C[c].start, X=.9;
 const le=(c,i)=>{const l=C[c].lines[i];return l&&l.end!=null?l.end:(C[c].lines[i+1]?C[c].lines[i+1].start:C[c].end);};
 const part=(id,c,shader,a,b,render,{fi=1,fo=1}={})=>({id,shader,start:Math.max(0,a),end:b,fadeIn:a>0?fi:0,fadeOut:fo,render,c});
 const cam=()=>new Camera(), shots=[];
 const orbit=(cm,dist,el,az,target=[0,0,0],fov=40)=>cm.set({pos:[target[0]+Math.sin(az)*dist*Math.cos(el),target[1]+dist*Math.sin(el),target[2]+Math.cos(az)*dist*Math.cos(el)],target,fov});
 const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
 const S0={uWell:0,uJit:0,uJF:2,uJit2:0,uJF2:7,uJitRamp:0,uFunnel:0,uRip:0,uLump:0,uGridS:.5,uScale:1,uSheetA:1,uBinA:0,uMoonA:0,uPlanetA:0,uFieldTint:0,
  uSplit:-20,uSplitA:0,uCrowd:0,uHeatFill:0,uStarA:1,uWeave:0,uPlanet:[0,-.72,0,.62],uMoon:[0,0,0,.16],uBin:[0,0,0,0],uMk:[0,0,0,.07],uPart:[0,0,.09,0],uPt:[0,0,0,0],uLumpX:[0,0,0],uLumpA:[1,1,1],uHeat:0,uCol:[.35,.65,1.]};
 const end=C[C.length-1].end;
 // Three lumps travelling across [lo, lo+span], each fading in and out at the ends of its run.
 const lumps=(u,lo=-4,span=8)=>{const x=[1.1,.8,1.3].map((v,i)=>lo+((u*v*span/8+[1.5,3,5.5][i]*span/8)%span));
  return {x,a:x.map(v=>Math.min(1,(v-lo)/.6,(lo+span-v)/.6))};};

 // 1. A planet curving the sheet of space and time, its moon following the curve; then a quantum field with bright
 // travelling lumps; then the two side by side.
 const c0=cam();
 shots.push(part('curve',0,SHEET,0,at(0,1),(t,T)=>{orbit(c0,9.5,.42,.5+T*.03,[0,-.4,0],40);const ma=.9+T*.35;
  return {...c0.uniforms(),...S0,uWell:1,uPlanetA:1,uMoonA:1,uMoon:[Math.cos(ma)*2.6,-.25,Math.sin(ma)*2.6,.16]};},{fo:.5}));
 shots.push(part('field',0,SHEET,at(0,1),C[0].end+X,(t,T)=>{const k=prog(T,at(0,2)-.3,at(0,2)+2.2,'inOutCubic');
  orbit(c0,7+3.2*k,.38+.06*k,.35+T*.02,mix([0,-.1,0],[-1.3,-.35,0],k),40);const u=T-at(0,1),sp=-11+11*k;
  return {...c0.uniforms(),...S0,uLump:1,uFieldTint:1,uGridS:.25,uSplit:sp,uSplitA:1,uWell:k,uPlanet:[-2.7,-.72,0,.62],uPlanetA:prog(T,at(0,2)+.6,at(0,2)+1.8),...(L=>({uLumpX:L.x,uLumpA:L.a}))(lumps(u,-4+4.6*k,8-4.4*k))};},{fi:.5}));
 // 2. A field jittering even when empty; then the sheet of space and time itself, two markers on it wobbling; then the
 // finest jitters, seen close.
 const c1=cam();
 const mk=T=>[-.75+.13*Math.sin(T*4.7)+.07*Math.sin(T*9.3+1),.75+.12*Math.sin(T*5.9+2)+.08*Math.sin(T*8.1+.5)];
 shots.push(part('jitter',1,SHEET,C[1].start,C[1].end+X,(t,T)=>{const z=prog(T,at(1,1)+.5,at(1,2)+2.6,'inOutCubic');orbit(c1,8-3.2*z,.45-.08*z,1.2+T*.02,[0,-.1,0],40);
  const sp=prog(T,at(1,1)-.3,at(1,1)+1.2),m=mk(T);
  return {...c1.uniforms(),...S0,uFieldTint:1-sp,uGridS:.25+.25*sp,uJit:.07*prog(T,C[1].start,at(1,0)+2)+.1*prog(T,at(1,1),at(1,1)+2),uJF:2.4,
   uJit2:.02*prog(T,at(1,2),at(1,2)+2.5),uJF2:4.5,uMk:[m[0],m[1],prog(T,at(1,1)+.8,at(1,1)+1.6),.1]};},{fi:.5}));
 // 3. A probing wave train shortening until its energy makes a tiny black hole that swallows it; a hot corona flickers.
 shots.push(part('probe',2,PROBE,C[2].start,C[2].end+X,(t,T)=>{const k=keys(T,[[C[2].start,5],[at(2,1),13],[at(2,1)+2,28,'inCubic']]);
  return {uK:k,uOn:prog(T,C[2].start-.4,at(2,0)+1.6),uE:prog(T,at(2,0)+.8,at(2,1)+1.8),uBH:prog(T,at(2,1)+1.7,at(2,1)+2.6),uInf:prog(T,at(2,2)+.2,at(2,2)+1)};},{fi:.6}));
 // 4. A particle crossing the flat sheet without denting it; a black hole with its disk; the funnel of space down to a
 // bright point; then the whole sheet crowding together into the Big Bang's even glow.
 const c3=cam(), cut=at(3,1)+.42*(le(3,1)-at(3,1));
 shots.push(part('particle',3,SHEET,C[3].start,at(3,1)+.2,(t,T)=>{orbit(c3,6,.36,.2+T*.02,[0,-.1,0],40);const x=-2.6+5.2*prog(T,C[3].start,at(3,1)+.2);
  return {...c3.uniforms(),...S0,uPart:[x,.6,.09,1]};},{fi:.6,fo:.6}));
 const c3h=cam();
 shots.push(part('hole',3,HOLE,at(3,1)-.4,at(3,2)+.1,(t,T)=>{c3h.set({pos:[0,3.2,40-(T-at(3,1))*.25],target:[0,0,0],fov:36});return {...c3h.uniforms(),uH:[0,0,0,1],uDisk:1,uHawk:0,uGlow:.5};},{fi:.6,fo:.5}));
 const c3b=cam();
 shots.push(part('bang',3,SHEET,at(3,2)-.2,C[3].end+.3,(t,T)=>{const k=prog(T,at(3,2)-.2,at(3,2)+2.6,'inOutCubic');orbit(c3b,8,1.15,.4+(T-at(3,2))*.02,[0,0,0],50);
  return {...c3b.uniforms(),...S0,uGridS:.35,uScale:1-.55*k-.2*prog(T,at(3,2)+2.6,C[3].end),uStarA:0,uHeat:prog(T,at(3,2),at(3,2)+1.4),uHeatFill:prog(T,at(3,2)+.9,at(3,2)+2.5)};},{fi:.5,fo:.8}));
 // 5. Vibrating strings, one in gravity's note; the sheet of space breaking into a network of pieces; the two side by side.
 const c4=cam();
 const SU={uS:[-1.05,.15,0,.62,1.0,.7,-.2,.42,1.15,-.55,.2,.4,.15,-.95,-.2,.33],uSn:[.55,.3,1,2,.6,.5,.4,3,-.3,.8,.3,4,.2,.4,1,5],uAmp:1};
 shots.push(part('strings',4,STRINGS,C[4].start+.3,at(4,1)+.3,(t,T)=>{orbit(c4,4.6,.22,(T-C[4].start)*.05,[0,0,0],38);
  return {...c4.uniforms(),...SU,uGold:prog(T,at(4,0)+1.6,at(4,0)+2.6),uSA:1,uStarA:1};},{fi:.6,fo:.6}));
 const net=(()=>{const N=[],L=[];let s=11;const r=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
  for(let j=0;j<4;j++)for(let i=0;i<5;i++)N.push([-1.6+.8*i+(r()-.5)*.24,(r()-.5)*.16,-1.6+.8*j+(r()-.5)*.24]);
  const id=(i,j)=>j*5+i;
  for(let j=0;j<4;j++)for(let i=0;i<5;i++){if(i<4)L.push([id(i,j),id(i+1,j)]);if(j<3)L.push([id(i,j),id(i,j+1)]);}
  for(let k=0;k<3&&L.length<40;k++){const i=Math.floor(r()*4),j=Math.floor(r()*3);L.push(r()<.5?[id(i,j),id(i+1,j+1)]:[id(i+1,j),id(i,j+1)]);}
  return {N:N.flat(),L:L.flat(),nn:N.length,nl:L.length,pos:N};})();
 const NU={uN:net.N,uL:net.L,uNN:net.nn,uNL:net.nl,uPulse:1};
 const c4g=cam(), gcam=T=>{const z=prog(T,at(4,1)-.3,at(4,1)+2.4,'inOutCubic');orbit(c4g,7.5-2.6*z,.62-.1*z,.3+(T-at(4,1))*.03,[0,0,-.4],40);};
 shots.push(part('grid',4,SHEET,at(4,1)-.3,at(4,1)+2.6,(t,T)=>{gcam(T);return {...c4g.uniforms(),...S0,uGridS:.8};},{fi:.6,fo:1.2}));
 shots.push(part('net',4,NET,at(4,1)+1.2,at(4,2)+.3,(t,T)=>{gcam(T);return {...c4g.uniforms(),...NU,uNA:prog(T,at(4,1)+1.2,at(4,1)+2.4),uStarA:prog(T,at(4,1)+1.6,at(4,1)+2.6)};},{fi:1.2,fo:.6}));
 const c4s=cam(), c4n=cam();
 shots.push(part('strings2',4,STRINGS,at(4,2),C[4].end+X,(t,T)=>{orbit(c4s,6.5,.22,(T-at(4,2))*.04,[2.3,0,0],38);return {...c4s.uniforms(),...SU,uGold:1,uSA:1,uStarA:1};},{fi:.6}));
 shots.push(part('net2',4,NET,at(4,2),C[4].end+X,(t,T)=>{orbit(c4n,8.5,.45,.15+(T-at(4,2))*.03,[-2.4,0,-.4],40);return {...c4n.uniforms(),...NU,uNA:1,uStarA:0};},{fi:.6}));
 // 6. A black hole shrinking as its faint rim glows (Hawking); gravitational waves rippling from two orbiting holes; the
 // opening sheet and planet again, its smooth lines resolving into fine woven threads as we come close.
 const c5=cam(), hw=T=>1-.28*prog(T,C[5].start+.6,le(5,0)+.3);
 shots.push(part('hawk',5,HOLE,C[5].start,le(5,0)+.3,(t,T)=>{c5.set({pos:[0,.4,46-T*.12],target:[0,0,0],fov:30});
  return {...c5.uniforms(),uH:[0,0,0,hw(T)],uDisk:0,uHawk:prog(T,C[5].start+.3,at(5,0)+2),uGlow:.12};},{fi:.6,fo:.5}));
 const c5w=cam(), w0=le(5,0)+.3, merge=at(5,1)+3.1;
 const binary=T=>{const u=Math.max(0,Math.min(T,merge)-w0),k=prog(T,w0,merge,'inCubic');return [1.-.8*k,-1.1,.2,2.4*u+.7*u*u];};
 shots.push(part('waves',5,SHEET,w0,at(5,2)+.1,(t,T)=>{orbit(c5w,10,.8,.6+(T-at(5,1))*.03,[0,-.6,0],40);
  return {...c5w.uniforms(),...S0,uRip:.3,uBinA:1,uBin:binary(T),uNS:T<merge?1:0,uFlash:prog(T,merge-.15,merge+.15)*(1-.85*prog(T,merge+.2,merge+2.2))};},{fi:.5,fo:.5}));
 const c5d=cam();
 shots.push(part('deeper',5,SHEET,at(5,2)+.1,end,(t,T)=>{const z=prog(T,at(5,2)+.3,at(5,2)+3.6,'inOutCubic');
  orbit(c5d,9.5-7.6*z,.42+.14*z,.5+(T-at(5,2))*.03,mix([0,-.4,0],[1.15,-.5,.85],z),40);const ma=.9+T*.35;
  return {...c5d.uniforms(),...S0,uWell:1,uPlanetA:1,uMoonA:1-prog(T,at(5,2)+1,at(5,2)+2.4),uMoon:[Math.cos(ma)*2.6,-.25,Math.sin(ma)*2.6,.16],uWeave:prog(T,at(5,2)+.6,at(5,2)+3.6)**1.3};},{fi:.6,fo:1.4}));

 const look=t=>({exposure:-.1,bloom:.1,halation:.1,grain:.03,vignette:.34,aberration:.25,contrast:1.05});
 const captions=t=>{const out=[];const fade=(a,b)=>Math.min(prog(t,a,a+.5),1-prog(t,b-.5,b));
  const add=(text,p,{a=1}={})=>{if(p&&a>.01)out.push({text,x:p[0],y:p[1],alpha:a,align:'center'});};
  const point=(text,target,dir,a)=>{if(!target||a<=.01)return;out.push({text,x:target[0]+dir[0],y:target[1]+dir[1],ax:target[0],ay:target[1],alpha:a,align:'center'});};
  for(const s of shots){if(t<s.start||t>s.end)continue;const u=s.render(t-s.start,t),cm=new Camera();if(u&&u.uCamPos){cm.pos=u.uCamPos;cm.f=u.uCamFwd;cm.r=u.uCamRight;cm.u=u.uCamUp;cm.tan=u.uTanHalf;}
   const P=p=>cm.project(p,aspect);
   if(s.id==='curve'){point('Earth',P([0,-.08,0]),[.09,-.08],fade(.8,at(0,1)));add('space and time, curved',[.5,.12],{a:fade(1.6,at(0,1))});}
   if(s.id==='field'){add('a quantum field',[.5,.12],{a:fade(at(0,1)+.4,at(0,2))});const lx=u.uLumpX[0];
    point('lumps: particles',P([lx,.5,-1.4]),[0,-.13],fade(at(0,1)+1.2,at(0,2))*(lx>-3&&lx<3.2?1:0));
    add('gravity',P([-2.7,1.05,0]),{a:fade(at(0,2)+1.6,C[0].end)});add('quantum fields',P([3.1,.5,-1.6]),{a:fade(at(0,2)+1.6,C[0].end)});}
   if(s.id==='jitter'){point('distance flickers',P([(u.uMk[0]+u.uMk[1])/2,.12,0]),[0,-.13],fade(at(1,1)+1.6,at(1,2)+2.2));add(u.uFieldTint>.5?'even empty, it jitters':'space and time itself',[.5,.12],{a:fade(C[1].start,at(1,2))*(Math.abs(u.uFieldTint-.5)>.3?1:0)});}
   if(s.id==='probe'){const rh=.1*u.uBH*1.06,q=rh*.707;add('shorter wave, more energy',[.5,.18],{a:fade(at(2,0)+.6,at(2,1)+1.4)});
    point('a tiny black hole',[.5+q/aspect,.5-q],[.13,-.15],fade(at(2,1)+2.3,at(2,2)+.9));add('endless numbers needed',[.5,.84],{a:fade(at(2,2)+.6,C[2].end)});}
   if(s.id==='particle')point('a particle',P([u.uPart[0],.18,.6]),[.0,-.12],fade(C[3].start+.8,at(3,1)));
   if(s.id==='hole')point('infinite density?',[.5,.43],[.32,-.27],fade(at(3,1)+.4,at(3,2)));
   if(s.id==='bang')add('the Big Bang',[.5,.12],{a:fade(at(3,2)+1.2,C[3].end)});
   if(s.id==='strings'){add('strings',[.5,.12],{a:fade(C[4].start+.4,at(4,1))});point('one note: gravity',P([-1.05,-.5,0]),[0,.14],fade(at(4,0)+2,at(4,1)));}
   if(s.id==='net')add('space in pieces',[.5,.12],{a:fade(at(4,1)+1.8,at(4,2))});
   if(s.id==='net2'){add('strings',[.26,.12],{a:fade(at(4,2)+.4,C[4].end)});add('space in pieces',[.74,.12],{a:fade(at(4,2)+.4,C[4].end)});add('not yet confirmed',[.5,.88],{a:fade(at(4,2)+1.4,C[4].end)});}
   if(s.id==='strings2')point('gravity',P([-1.05,-.5,0]),[0,.1],fade(at(4,2)+.8,C[4].end));
   if(s.id==='hawk'){const b=5.196*u.uH[3]*1.04;point('a faint glow',P([b*.707,b*.707,0]),[.13,-.13],fade(C[5].start+1.4,le(5,0)));}
   if(s.id==='waves'){add('gravitational waves',[.5,.12],{a:fade(le(5,0)+.8,merge+.1)});add('waves, then light',[.5,.12],{a:fade(merge+.2,at(5,2))});}
  }
  return out;};
 // The poster: a smooth grid of space and time, curved by a planet, breaking into quantum jitter toward one side.
 const poster=part('poster',0,SHEET,0,99,(t,T)=>{const cm=cam();orbit(cm,9,.3,.0,[0,-.35,0],40);
  return {...cm.uniforms(),...S0,uWell:1,uPlanet:[-2.5,-.72,0,.62],uPlanetA:1,uJit:.3,uJitRamp:1,uJF:2.2,uJit2:.05,uJF2:7};});
 return {shots,captions,look,samples:4,duration:end,posterProject:{shots:[poster],look:()=>({exposure:-.05,bloom:.1,halation:.1,grain:.016,vignette:.34,aberration:.12,contrast:1.05}),samples:8}};
}
(window.CouncilFilms||(window.CouncilFilms={}))['quantum-gravity']={build,textures:[]};
})();
