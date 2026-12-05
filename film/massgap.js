// The mass gap film: why the strong force's glue, made of weightless gluons, only comes in heavy lumps. Shots: seven
// glass cards, one solved and one about the glue; a gluon's coil and a photon's wave, both weightless; light waves
// wiggling ever more slowly beside a column of energies crowding down toward zero; gluons curling into a glowing ball of
// glue beside a proton; light's column reaching the floor beside glue's, which starts high above it; a proton's short
// reach beside a lamp's long one; a lattice of points over the ball of glue, refining and fading; a theory's wireframe
// drawing itself beside the gap still to prove; a proton filling with the energy of its glue; and the gap once more.
// Captions are returned for the page to lay out over the video.
(function(){
'use strict';
const {Camera,keys,prog}=window.IntuitionFilm;

// ---------------------------------------------------------------- One 2D stage of glowing light on black
const GLOW=`
uniform float uStarA,uCards,uSolved,uGlueCard,uLift;
uniform vec4 uWv[3];uniform vec2 uWvP[3];
uniform vec4 uCoil[6];uniform float uCoilA[6];
uniform vec4 uBall;uniform float uBallHeat;
uniform vec4 uProton;uniform float uProtonGlow,uQuarkA;
uniform vec4 uStL,uStG;uniform float uStLA,uStGA,uGapA,uStFine,uGapH;
uniform vec4 uLamp;uniform float uHalo;
uniform float uGridS,uGridA,uPrint,uPrintA,uGrey;uniform vec4 uMini;uniform float uMiniA;
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
float glowD(float d,float w){return exp(-d*d/(w*w))+exp(-d*d/(w*w*30.))*.06;}
// A coil (a gluon) or a wave (a photon) along a segment: distance to the wiggling curve, approximated.
float wig(vec2 p,vec2 a,vec2 b,float amp,float turns,float ph,float env){vec2 ba=b-a;float L=length(ba);vec2 u=ba/L,n=vec2(-u.y,u.x);float t=dot(p-a,u)/L;if(t<-.05||t>1.05)return 9.;
 float off=amp*sin(t*turns*TAU+ph)*(env>0.?sin(PI*clamp(t,0.,1.)):1.);return abs(dot(p-a,n)-off)+max(0.,max(-t,t-1.))*L;}
// A gluon as physics diagrams draw it: a looped coil (a prolate cycloid) along a segment; distance by sampling.
float coilD(vec2 p,vec2 a,vec2 b,float amp,float turns,float ph){vec2 ba=b-a;float L=length(ba);vec2 u=ba/L,n=vec2(-u.y,u.x);vec2 q=vec2(dot(p-a,u),dot(p-a,n));
 if(q.x<-amp*2.-.06||q.x>L+amp*2.+.06||abs(q.y)>amp*2.+.06)return 9.;float best=9.;float tn=max(turns,L/.032),ax=amp*1.25;vec2 pc=vec2(ax*cos(ph),amp*sin(ph));for(int i=1;i<=128;i++){float t=float(i)/128.,th=t*tn*TAU+ph;vec2 c=vec2(t*L+ax*cos(th),amp*sin(th));best=min(best,seg(q,pc,c));pc=c;}return best;}
float rbox(vec2 p,vec2 c,vec2 b,float r){vec2 q=abs(p-c)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 plasma(vec2 p,vec2 c,float r,float heat){float d=length(p-c);if(d>r*2.)return vec3(0);vec2 q=(p-c)/r;float an=atan(q.y,q.x);
 float rr=d/r/(1.+.35*(fbm(vec3(cos(an)*1.5,sin(an)*1.5,uTime*.3))-.5));
 vec3 w=vec3(q*2.,uTime*.22);vec3 wq=w+vec3(fbm(w*1.4+3.),fbm(w*1.4+7.),0.)*1.8;
 float haze=smoothstep(1.45,.0,rr)*(.25+.6*fbm(wq));
 float strand=0.;for(int k=0;k<3;k++){float fk=float(k);strand+=pow(1.-abs(vnoise(wq*1.6+fk*5.1)*2.-1.),14.);}
 float body=smoothstep(1.5,.2,rr);
 return (vec3(1.,.38,.07)*haze*.3+vec3(1.,.62,.25)*strand*body*1.4)*heat;}
void main(){
 vec2 p=centered();vec3 col=stars(camRay(),pixelAngle(),.18)*uStarA;
 float px=1./uRes.y;
 // Seven glass cards: one ticked, one (the glue) rising with a coil on it.
 if(uCards>0.){for(int i=0;i<7;i++){float fi=float(i);vec2 c=vec2(-.66+fi*.22,.02+(i==4?uLift*.07:0.));float d=rbox(p,c,vec2(.085,.12),.015);
   vec3 tint=i==2?mix(vec3(.5,.6,.8),vec3(.3,1.,.55),uSolved):(i==4?mix(vec3(.5,.6,.8),vec3(1.,.55,.15),uGlueCard):vec3(.5,.6,.8));
   float edge=exp(-d*d/(px*px*4.))*1.2+exp(-d*d/(.0004))*.12;col+=tint*edge*uCards*(i==4?1.+uGlueCard*1.5:1.);if(d<0.)col+=tint*.025*uCards;
   if(i==2&&uSolved>0.){float k=min(seg(p,c+vec2(-.04,-.0),c+vec2(-.012,-.035)),seg(p,c+vec2(-.012,-.035),c+vec2(.045,.04)));col+=vec3(.3,1.,.5)*glowD(k,.006)*1.6*uSolved;}
   if(i==4&&uGlueCard>0.){float k=coilD(p,c+vec2(-.06,-.06),c+vec2(.06,-.06),.011,4.,uTime*3.);col+=vec3(1.,.5,.12)*glowD(k,.004)*1.8*uGlueCard;}}}
 // Waves of light.
 for(int i=0;i<3;i++){if(uWvP[i].y<=0.)continue;vec4 w=uWv[i];float k=wig(p,vec2(w.x,w.z),vec2(w.y,w.z),w.w,uWvP[i].x,-uTime*uWvP[i].x*.9,0.);float tt=(p.x-w.x)/(w.y-w.x);col+=vec3(1.,.82,.3)*glowD(k,.0045)*1.6*uWvP[i].y*smoothstep(0.,.08,tt)*smoothstep(1.,.92,tt);}
 // Gluon coils.
 for(int i=0;i<6;i++){if(uCoilA[i]<=0.)continue;vec4 s=uCoil[i];float k=coilD(p,s.xy,s.zw,.014,5.,uTime*3.+float(i));col+=vec3(1.,.46,.1)*glowD(k,.0038)*1.7*uCoilA[i];}
 // A ball of glue: warped, glowing plasma with bright ridges.
 if(uBall.w>0.)col+=plasma(p,uBall.xy,uBall.z,uBallHeat)*uBall.w;
 // A proton: a glassy rim, a faint inside, three bright quarks, and its glue's glow.
 if(uProton.w>0.){vec2 c=uProton.xy;float r=uProton.z,d=length(p-c);
  col+=vec3(.55,.7,1.)*(exp(-pow((d-r)/(px*1.8),2.))*.9+exp(-pow((d-r)/.012,2.))*.08)*uProton.w;if(d<r)col+=vec3(.03,.045,.08)*uProton.w;
  if(uProtonGlow>0.)col+=plasma(p,c,r*.95,uProtonGlow)*uProton.w;
  for(int k=0;k<3;k++){float a=-PI*.5+float(k)*TAU/3.+uTime*.35;vec2 q=c+vec2(cos(a),sin(a))*r*.45;float dq=length(p-q);col+=vec3(.55,.75,1.)*(exp(-dq*dq/(r*r*.004))*2.2+exp(-dq*dq/(r*r*.05))*.06)*uProton.w*uQuarkA;}}
 // The strong force's short reach: a halo that fades within about a proton's width.
 if(uHalo>0.){vec2 c=uProton.xy;float r=uProton.z,d=length(p-c);if(d>r){float an=atan(p.y-c.y,p.x-c.x);float fl=pow(vnoise(vec3(an*23.,(d-r)/r*3.-uTime*.8,uTime*.5)),3.);col+=vec3(1.,.45,.12)*exp(-(d-r)/(r*.25))*(.15+1.6*fl)*.5*uHalo*smoothstep(r*1.6,r*1.3,d);}}
 // A lamp whose light reaches to the frame's edge.
 if(uLamp.w>0.){vec2 v=p-uLamp.xy;float d=length(v),an=atan(v.y,v.x);float rays=.7+.3*pow(vnoise(vec3(an*7.,uTime*.2,1.)),2.);col+=vec3(1.,.95,.88)*(exp(-d*d/.00012)*6.+.008/(d+.03)*rays*uLamp.z)*uLamp.w;}
 // Two columns of allowed energies: light's crowding down toward its floor, glue's starting high above it.
 for(int s=0;s<2;s++){vec4 st=s==0?uStL:uStG;float a=s==0?uStLA:uStGA;if(a<=0.)continue;float x0=st.x,y0=st.y,w=st.z,h=st.w;
  if(p.x>x0-.02&&p.x<x0+w+.02){float u=(p.y-y0)/h;float d=9.;
   if(s==0){float N=mix(14.,40.,uStFine);float e=1.7;float uu=pow(clamp(u,0.,1.),1./e);float k=floor(uu*N+.5);for(int j=-1;j<=1;j++){float kk=clamp(k+float(j),1.,N-1.);float yk=y0+h*pow(kk/N,e);d=min(d,abs(p.y-yk));}}
   else{float g=uGapH;float N=14.;float k=floor((u-g)/(1.-g)*N+.5);for(int j=-1;j<=1;j++){float kk=max(0.,k+float(j));float yk=y0+h*(g+(1.-g)*kk/N);d=min(d,abs(p.y-yk));}}
   float inx=smoothstep(x0-.004,x0+.004,p.x)*smoothstep(x0+w+.004,x0+w-.004,p.x);if(u<.004||u>1.01)inx=0.;
   vec3 tint=s==0?vec3(1.,.82,.3):vec3(1.,.48,.12);col+=tint*glowD(d,px*1.3)*1.3*inx*a;
   if(s==1&&uGapA>0.&&u>0.&&u<uGapH)col+=vec3(1.,.4,.1)*.035*inx*a*uGapA*(.75+.25*sin(uTime*2.));}
  float fl=abs(p.y-y0);if(p.x>x0-.03&&p.x<x0+w+.03)col+=vec3(.8,.85,1.)*glowD(fl,px*1.2)*.7*a;}
 // A small screen with glue's few steps, for the calculations.
 if(uMiniA>0.){float d=rbox(p,uMini.xy,uMini.zw,.01);col+=vec3(.55,.7,1.)*exp(-d*d/(px*px*3.))*.8*uMiniA;
  if(d<0.){vec2 q=(p-uMini.xy)/uMini.zw;if(abs(q.x)<.6){float g=.45;float yy=(q.y+.8)/1.6;float k=floor((yy-g)/(1.-g)*5.+.5);float yk=g+(1.-g)*max(0.,k)/5.;float dd=abs(yy-yk)*uMini.w*1.6;if(yy>g-.02)col+=vec3(1.,.48,.12)*glowD(dd,px*1.4)*1.2*uMiniA;if(yy<g&&yy>0.)col+=vec3(1.,.4,.1)*.14*uMiniA;if(abs(yy)<.03)col+=vec3(.8,.85,1.)*.8*uMiniA;}}}
 // A lattice of points over the glue, its spacing halving, then fading away.
 if(uGridA>0.){vec2 g=p/uGridS;vec2 f=abs(fract(g)-.5);float d=length(f)*uGridS;col+=vec3(.55,.7,1.)*exp(-d*d/(px*px*3.5))*1.2*uGridA*smoothstep(.42,.28,length(p-uBall.xy));}
 // A theory's wireframe drawing itself: a box in perspective, its edges appearing one by one.
 if(uPrintA>0.){vec2 o=vec2(-.42,-.03);float s=.2;vec2 P[8];P[0]=o+vec2(-1,-1)*s;P[1]=o+vec2(1,-1)*s;P[2]=o+vec2(1,1)*s;P[3]=o+vec2(-1,1)*s;
  vec2 dk=vec2(.42,.3)*s;for(int i=0;i<4;i++)P[i+4]=P[i]+dk;int E[24]=int[24](0,1,1,2,2,3,3,0,4,5,5,6,6,7,7,4,0,4,1,5,2,6,3,7);
  for(int e=0;e<12;e++){float k=clamp(uPrint*12.-float(e),0.,1.);if(k<=0.)break;vec2 a=P[E[e*2]],b=P[E[e*2+1]];vec2 bb=a+(b-a)*k;float d=seg(p,a,bb);
   float dash=step(.5,fract(dot(p-a,normalize(b-a))*40.));vec3 tint=mix(vec3(.45,.65,1.),vec3(.42,.44,.48),uGrey);col+=tint*glowD(d,px*1.2)*mix(.6+.6*dash,1.2*dash,uGrey)*1.4*uPrintA*(e>=9?1.-.8*uGrey:1.);}}
 o=vec4(col,1.);
}`;

function build(chapters,{aspect=16/9}={}){
 const C=chapters, at=(c,i)=>C[c].lines[i]?C[c].lines[i].start:C[c].start, X=.3, end=C[C.length-1].end;
 const part=(id,c,shader,a,b,render,{fi=.6,fo=.6}={})=>({id,shader,start:Math.max(0,a),end:b,fadeIn:a>0?fi:0,fadeOut:fo,render,c});
 const A=aspect/2;
 const cam0=new Camera();cam0.set({pos:[0,0,5],target:[0,0,0],fov:40});
 const Z={...cam0.uniforms(),uStarA:1,uCards:0,uSolved:0,uGlueCard:0,uLift:0,uWv:new Array(12).fill(0),uWvP:new Array(6).fill(0),uCoil:new Array(24).fill(0),uCoilA:new Array(6).fill(0),
  uBall:[0,0,.1,0],uBallHeat:1,uProton:[0,0,.1,0],uProtonGlow:0,uQuarkA:1,uStL:[0,0,.1,.1],uStG:[0,0,.1,.1],uStLA:0,uStGA:0,uGapA:0,uStFine:0,uGapH:.42,
  uLamp:[0,0,1,0],uHalo:0,uGridS:.1,uGridA:0,uPrint:0,uPrintA:0,uGrey:0,uMini:[0,0,.1,.06],uMiniA:0};
 const shots=[];
 const waves=list=>{const wv=[],wp=[];for(let i=0;i<3;i++){const w=list[i]||[0,0,0,0,0,0];wv.push(w[0],w[1],w[2],w[3]);wp.push(w[4],w[5]);}return {uWv:wv,uWvP:wp};};
 const coils=list=>{const c=[],a=[];for(let i=0;i<6;i++){const s=list[i]||[0,0,0,0,0];c.push(s[0],s[1],s[2],s[3]);a.push(s[4]);}return {uCoil:c,uCoilA:a};};
 const stairs=(k,{la=1,ga=1,gap=1,fine=.6}={})=>({uStL:[-.42,-.36,.26,.7],uStG:[.12,-.36,.26,.7],uStLA:la*k,uStGA:ga*k,uGapA:gap*k,uStFine:fine});
 // 1. Seven glass cards; one gets a green tick; one, the glue, rises with a coil on it.
 shots.push(part('prize',0,GLOW,0,C[0].end+X,(t,T)=>({...Z,uCards:prog(T,.2,1.6),uSolved:prog(T,at(0,1)+.3,at(0,1)+1.2),uGlueCard:prog(T,at(0,3)+.2,at(0,3)+1.2),uLift:prog(T,at(0,3)+.2,at(0,3)+1.4,'inOutCubic'),uStarA:.8})));
 // 2. A gluon's coil drifting alone; a photon's wave joins it; neither weighs anything.
 shots.push(part('weightless',1,GLOW,C[1].start+X,C[1].end+X,(t,T)=>{const dr=.03*Math.sin(T*.4);
  return {...Z,...coils([[-.36,.06+dr,-.04,.06+dr,prog(T,C[1].start+.4,at(1,0)+1.4)]]),...waves([[.08,.5,-.06-dr,.03,6,prog(T,at(1,2),at(1,2)+1.2)]])};}));
 // 3. Light waves wiggling ever more slowly; beside them a column of energies crowding down toward the floor.
 shots.push(part('ramp',2,GLOW,C[2].start+X,C[2].end+X,(t,T)=>{const s=prog(T,at(2,1),at(2,1)+1.6);
  return {...Z,...waves([[-.8,-.1,.2,.035,9,1],[-.8,-.1,.0,.035,4,prog(T,at(2,0)+1,at(2,0)+2)],[-.8,-.1,-.2,.035,1.4-.6*s,prog(T,at(2,1),at(2,1)+1)]]),
   ...stairs(prog(T,at(2,2)-.2,at(2,2)+1),{ga:0,gap:0,fine:.5+.5*prog(T,at(2,2),C[2].end)}),uStL:[.18,-.36,.22,.72]};}));
 // 4. Gluon coils drift and pull on each other, curling into a glowing ball of glue; a proton beside it for scale.
 shots.push(part('lumps',3,GLOW,C[3].start+X,C[3].end+X,(t,T)=>{const k=prog(T,at(3,0)+1.2,at(3,1)+1.2,'inOutCubic'),bx=-.2;
  const list=[0,1,2,3,4,5].map(i=>{const a=i/6*Math.PI*2+T*.3,b=a+Math.PI*2/6,f=[[-.7+.25*i,.28-.11*i],[-.55+.25*i,.22-.11*i]];const r=.12*k+.0;
   const p0=[f[0][0]+(bx+Math.cos(a)*r-f[0][0])*k,f[0][1]+(Math.sin(a)*r-f[0][1])*k],p1=[f[1][0]+(bx+Math.cos(b)*r-f[1][0])*k,f[1][1]+(Math.sin(b)*r-f[1][1])*k];return [...p0,...p1,1-prog(T,at(3,1)+.6,at(3,2))];});
  return {...Z,...coils(list),uBall:[bx,0,.17,prog(T,at(3,1),at(3,1)+1.6)],uBallHeat:.6+.4*prog(T,at(3,1)+.8,at(3,2)+.5),uProton:[.34,0,.13,prog(T,at(3,4),at(3,4)+1)],uStarA:.2};}));
 // 5. The two columns side by side: light's reaching the floor, glue's starting high, the gap between glowing.
 shots.push(part('gap',4,GLOW,C[4].start+X,C[4].end+X,(t,T)=>({...Z,...stairs(prog(T,C[4].start+.3,at(4,0)+1.2),{gap:prog(T,at(4,1),at(4,1)+1)}),uStarA:.6})));
 // 6. A proton with a short halo; a lamp whose light reaches the frame's edge; a small screen showing the gap.
 shots.push(part('reach',5,GLOW,C[5].start+X,C[5].end+X,(t,T)=>({...Z,uProton:[-.4,.05,.12,1],uHalo:prog(T,at(5,1)-.3,at(5,1)+1),uLamp:[.36,.08,1,prog(T,at(5,2),at(5,2)+1.2)],uMini:[-.4,-.3,.13,.08],uMiniA:prog(T,at(5,3),at(5,3)+1),uStarA:.2})));
 // 7. A lattice of points over the ball of glue, its spacing halving step by step; then the points fade away.
 shots.push(part('grid',6,GLOW,C[6].start+X,C[6].end+X,(t,T)=>{const lv=Math.min(2,Math.floor(Math.max(0,T-C[6].start-.6)/2.2));
  return {...Z,uBall:[0,0,.2,1],uBallHeat:.65,uGridS:.16/Math.pow(2,lv),uGridA:(1-.7*prog(T,at(6,3)+.2,at(6,3)+1.8))*[1,.85,.7][lv],uStarA:.15};}));
 // 8. A theory's wireframe drawing itself, greyed as merely reported; beside it, the gap still to prove.
 shots.push(part('build',7,GLOW,C[7].start+X,C[7].end+X,(t,T)=>({...Z,uPrint:prog(T,C[7].start+.4,at(7,2)),uPrintA:1-.5*prog(T,at(7,2),at(7,2)+1),uGrey:prog(T,at(7,2),at(7,2)+1),
  ...stairs(prog(T,at(7,3),at(7,3)+1),{la:0,gap:1}),uStG:[.2,-.3,.22,.6],uStarA:.5})));
 // 9. A proton filling with the glowing energy of its glue and racing quarks; then the ball of glue beside it.
 shots.push(part('matters',8,GLOW,C[8].start+X,C[8].end+X,(t,T)=>{const s=prog(T,at(8,3),at(8,3)+1.6,'inOutCubic');
  return {...Z,uProton:[-.24*s,0,.14,1],uProtonGlow:prog(T,C[8].start+.4,at(8,0)+2)*.5,uBall:[.3,0,.19,s],uBallHeat:.9,uStarA:.2};}));
 // 10. The columns once more, the gap glowing.
 shots.push(part('open',9,GLOW,C[9].start+X,end,(t,T)=>({...Z,...stairs(1,{gap:1}),uStarA:.6+.2*prog(T,at(9,2),end)}),{fo:1.4}));

 const look=t=>({exposure:-.15,bloom:.12,halation:.1,grain:.025,vignette:.34,aberration:.2,contrast:1.05});
 const toScreen=(x,y)=>[.5+x/aspect,.5-y];
 const captions=t=>{const out=[];const fade=(a,b)=>Math.min(prog(t,a,a+.5),1-prog(t,b-.5,b));
  const add=(text,x,y,a)=>{if(a>.01){const [sx,sy]=toScreen(x,y);out.push({text,x:sx,y:sy,alpha:a,align:'center'});}};
  if(t<C[0].end){add('a million dollars each',0,.3,fade(.8,at(0,1)+.2));add('solved: one',-.22,-.2,fade(at(0,1)+.8,at(0,3)));add('the strong force',.22,.28,fade(at(0,3)+1,C[0].end));}
  if(t>=C[1].start&&t<C[1].end){add('gluon',-.2,.18,fade(at(1,1),C[1].end));add('photon',.29,.06,fade(at(1,2)+.8,C[1].end));add('weight: zero',0,-.3,fade(at(1,1)+.6,C[1].end));}
  if(t>=C[2].start&&t<C[2].end){add('less energy',-.45,-.31,fade(at(2,1)+1,C[2].end));add('down toward zero',.29,-.44,fade(at(2,2)+.6,C[2].end));}
  if(t>=C[3].start&&t<C[3].end){add('a lump of glue',-.2,.31,fade(at(3,1)+1,C[3].end));add('a proton',.32,.23,fade(at(3,4)+.6,C[3].end));add('nearly two protons',-.2,-.31,fade(at(3,4)+.9,C[3].end));}
  if(t>=C[4].start&&t<C[4].end){add('light',-.29,.37,fade(C[4].start+.8,C[4].end));add('glue',.25,.37,fade(C[4].start+.8,C[4].end));add('the mass gap',.25,-.21,fade(at(4,2)+.6,C[4].end));add('nothing at all',-.03,-.44,fade(at(4,0)+.6,C[4].end));}
  if(t>=C[5].start&&t<C[5].end){add('short reach',-.4,.28,fade(at(5,1)+.6,C[5].end));add('light reaches far',.3,.3,fade(at(5,2)+.8,C[5].end));add('computers: always a gap',-.4,-.43,fade(at(5,3)+.6,C[5].end));}
  if(t>=C[6].start&&t<C[6].end){add('a grid of points',0,.43,fade(C[6].start+.8,at(6,1)));add('real space: no grid',0,.43,fade(at(6,1)+.2,at(6,2)));add('finer and finer',0,.43,fade(at(6,2)+.2,at(6,3)));add('only a proof will do',0,.43,fade(at(6,3)+.4,C[6].end));}
  if(t>=C[7].start&&t<C[7].end){add('write the theory exactly',-.33,.33,fade(C[7].start+.8,C[7].end));add('reported in 2026',-.33,-.33,fade(at(7,2)+.8,C[7].end));add('prove the gap: open',.31,.38,fade(at(7,3)+.6,C[7].end));}
  if(t>=C[8].start&&t<C[8].end){add('a proton: mostly energy',-.1,.3,fade(at(8,1)+.4,at(8,3)+.4));add('mostly energy',-.24,-.24,fade(at(8,3)+1,C[8].end));add('lightest lump of glue',.3,.29,fade(at(8,3)+1.4,C[8].end));}
  if(t>=C[9].start){add('the mass gap',.25,-.21,fade(C[9].start+.8,end));add('found, not yet proved',0,.45,fade(at(9,0)+.8,end));}
  return out;};
 // The poster: a glowing ball of glue with a faint wave of light passing below it.
 const poster=part('poster',0,GLOW,0,99,(t,T)=>({...Z,uBall:[0,.03,.25,1],uBallHeat:1,...waves([[-.85,.85,-.36,.02,7,.5]]),uStarA:.5}));
 return {shots,captions,look,samples:4,duration:end,posterProject:{shots:[poster],look:()=>({exposure:-.1,bloom:.14,halation:.12,grain:.016,vignette:.34,aberration:.12,contrast:1.05}),samples:8}};
}
(window.IntuitionFilms||(window.IntuitionFilms={}))['massgap']={build,textures:[]};
})();
