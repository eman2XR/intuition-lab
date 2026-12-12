/* Drawing is a pure function of (scene, time, stage, mass, distance); playback only advances time. */
(function(){
const ACCENT={mint:'#0e9f7a',blue:'#2563eb',gold:'#d97706'};
const TAU=Math.PI*2, FONT='-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif';
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
function rgba(hex,a){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`;}
function trace(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));}
// Labels drawn on the stage during one paint, so checks can hold every picture to a small label budget. Text that is
// the subject itself (the words of a sentence being studied) is passed with content: true and not counted.
let LABELS=null, lastLabels=[];
function text(ctx,value,x,y,{align='left',color='rgba(20,23,28,.64)',size=11,weight=500,spacing='0px',content=false}={}){
 if(LABELS&&!content)LABELS.push(String(value));
 ctx.font=`${weight} ${size}px ${FONT}`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
 if('letterSpacing' in ctx)ctx.letterSpacing=spacing;ctx.fillText(value,x,y);if('letterSpacing' in ctx)ctx.letterSpacing='0px';
}

function drawStar(ctx,cx,cy,R,presence){
 // A star with a soft corona and a darker limb; it grows in with the mass.
 const r=R*(.35+.65*presence);ctx.globalAlpha=presence;
 const corona=ctx.createRadialGradient(cx,cy,r*.8,cx,cy,r*4.5);corona.addColorStop(0,'rgba(255,214,140,.35)');corona.addColorStop(.35,'rgba(255,190,110,.12)');corona.addColorStop(1,'rgba(255,190,110,0)');
 ctx.fillStyle=corona;ctx.fillRect(cx-r*4.5,cy-r*4.5,r*9,r*9);
 const body=ctx.createRadialGradient(cx-r*.15,cy-r*.15,r*.05,cx,cy,r);
 body.addColorStop(0,'#fffaf0');body.addColorStop(.45,'#ffe2a3');body.addColorStop(.82,'#f7a644');body.addColorStop(1,'#d9701c');
 ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fillStyle=body;ctx.fill();
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.clip();
 for(let i=0;i<26;i++){const a=hash(i*3.1)*TAU, d=Math.sqrt(hash(i*7.7))*r*.85, sr=r*(.06+.08*hash(i*1.3));
  ctx.beginPath();ctx.arc(cx+Math.cos(a)*d,cy+Math.sin(a)*d,sr,0,TAU);ctx.fillStyle=`rgba(${hash(i)>.5?'255,255,255':'200,110,30'},${.06+.05*hash(i*2.2)})`;ctx.fill();}
 ctx.restore();ctx.globalAlpha=1;return r;
}
function drawPlanet(ctx,w,h,horizon,presence){
 // A rocky planet rises into view with its thin atmosphere; texture is deterministic.
 const cx=w/2, rise=horizon+(1-presence)*(h-horizon+h*.06), PR=Math.max(w*w/(8*(h-horizon)*.7),h), cy=rise+PR;
 ctx.globalAlpha=Math.min(1,presence*1.4);
 const air=ctx.createRadialGradient(cx,cy,PR,cx,cy,PR+h*.05);air.addColorStop(0,'rgba(160,200,255,.45)');air.addColorStop(1,'rgba(160,200,255,0)');
 ctx.beginPath();ctx.arc(cx,cy,PR+h*.05,0,TAU);ctx.fillStyle=air;ctx.fill();
 const body=ctx.createLinearGradient(0,rise,0,h);body.addColorStop(0,'#d9925a');body.addColorStop(.35,'#b8693a');body.addColorStop(1,'#7a3e1f');
 ctx.beginPath();ctx.arc(cx,cy,PR,0,TAU);ctx.fillStyle=body;ctx.fill();
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,PR,0,TAU);ctx.clip();
 for(let i=0;i<40;i++){const x=hash(i*5.3)*w, y=rise+hash(i*2.9)*(h-rise)*1.2, rx=w*(.06+.1*hash(i*1.7)), ry=rx*.12;
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fillStyle=`rgba(${hash(i*4.1)>.5?'255,230,200':'90,40,20'},${.03+.04*hash(i*6.3)})`;ctx.fill();}
 const shade=ctx.createLinearGradient(0,0,w,0);shade.addColorStop(0,'rgba(60,25,10,.28)');shade.addColorStop(.5,'rgba(60,25,10,0)');shade.addColorStop(1,'rgba(60,25,10,.28)');
 ctx.fillStyle=shade;ctx.fillRect(0,rise-2,w,h-rise+2);ctx.restore();
 ctx.beginPath();ctx.arc(cx,cy,PR,Math.PI*1.08,Math.PI*1.92);ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1.2;ctx.stroke();
 ctx.globalAlpha=1;
}

function drawLight(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.mint, s=Math.min(w/15,h/9), cx=w*.5, cy=h*.47, m=st.mass, small=w<520;
 // Tilted view of the optical mesh: distance on it is light travel time, its dip drawn for six times the model mass.
 const tilt=1.2, mu=6*Physics.m(m), lift=Math.sin(tilt), drop=Math.cos(tilt), rim=Physics.meshHeight(mu,9.5);
 // The mesh opens to a circle of radius core + 2mu around the mass; the star is sized and placed to fill it.
 const R=(9+m*9)*clamp(s/40,.6,1.4), core=Math.max(.2,R/s-2*mu);
 const at=(x,y)=>{const r=Math.max(Math.hypot(x,y),1e-6), f=(r+2*mu)/r, dip=Math.max(0,rim-Physics.meshHeight(mu,Math.max(r,core)));
  return [cx+x*f*s,cy-y*f*s*lift+dip*s*drop];};
 const centre=[cx,cy+Math.max(0,rim-Physics.meshHeight(mu,core))*s*drop];
 // Mesh lines darken where the surface is steep, lit from the far side, so the dip's depth reads.
 const line=(pts)=>{let prev=null;for(const [x,y] of pts){const r=Math.hypot(x,y);if(m>.001&&r<core){prev=null;continue;}const q=at(x,y);
  if(prev){const steep=mu>1e-6?clamp(Math.sqrt(4*mu/r+4*mu*mu/(r*r))*.7):0, light=.5+.5*y/Math.max(r,1e-6);
   ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(q[0],q[1]);ctx.strokeStyle=`rgba(20,23,28,${.12+steep*(.12+.22*(1-light))})`;ctx.stroke();}
  prev=q;}};
 if(mu>1e-6){const [sx,sy]=centre, g=ctx.createRadialGradient(sx,sy,0,sx,sy,3*s);
  g.addColorStop(0,`rgba(60,45,25,${.16*clamp(mu/.05)})`);g.addColorStop(1,'rgba(60,45,25,0)');ctx.fillStyle=g;
  ctx.beginPath();ctx.ellipse(sx,sy,3*s,3*s*lift,0,0,TAU);ctx.fill();}
 ctx.lineWidth=1;
 for(let i=-10;i<=10;i++){const x=i*.75;line(Array.from({length:81},(_,j)=>[x,-4+8.5*j/80]));}
 for(let j=0;j<=11;j++){const y=-4+j*.75;line(Array.from({length:121},(_,i)=>[-7.5+15*i/120,y]));}
 if(m>.001){
  const r=drawStar(ctx,centre[0],centre[1],Math.max(R,(core+2*mu)*s),clamp(m/.25));
  if(st.labels)text(ctx,'MASS',cx,centre[1]+r+16,{align:'center',size:10,weight:600,spacing:'1.5px'});
 }else{
  ctx.setLineDash([3,5]);ctx.beginPath();ctx.ellipse(cx,cy,R,R*lift,0,0,TAU);ctx.strokeStyle='rgba(20,23,28,.22)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
  if(st.labels)text(ctx,'no mass',cx,cy+R+18,{align:'center',size:10,weight:600,spacing:'1px'});
 }
 const count=spec.ray_count||1, N=240;
 for(let r=count-1;r>=0;r--){
  const b=st.distance+r*.4, main=r===0, path=Physics.lightPath(mu,b), points=path.filter((_,i)=>i%Math.max(1,Math.floor(path.length/N))===0).concat([path.at(-1)]).map(([x,y])=>at(x,y));
  const n=points.length-1;
  if(spec.show_reference){ctx.setLineDash([4,6]);trace(ctx,[[cx-7.5*s,cy-b*s*lift],[cx+7.5*s,cy-b*s*lift]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);}
  ctx.lineCap='round';ctx.lineJoin='round';
  trace(ctx,points);ctx.strokeStyle=rgba(accent,main?.14:.06);ctx.lineWidth=(main?spec.line_width:1.2)*5;ctx.stroke();
  trace(ctx,points);ctx.strokeStyle=rgba(accent,main?.95:.4);ctx.lineWidth=main?spec.line_width:1.2;ctx.stroke();
  // Pulses are moving markers along the path, not a measurement of coordinate speed.
  for(let k=0;k<3;k++){
   const phase=((st.t/6+k/3+r*.13)%1+1)%1, fade=smooth(phase/.06)*smooth((1-phase)/.06);
   for(let i=14;i>=1;i--){const p=phase-i*.0055;if(p<0)continue;const [x,y]=points[Math.floor(p*n)];
    ctx.beginPath();ctx.arc(x,y,(main?3.2:2)*(1-i/16),0,TAU);ctx.fillStyle=rgba(accent,.4*(1-i/15)*fade);ctx.fill();}
   const [x,y]=points[Math.floor(phase*n)];
   const glow=ctx.createRadialGradient(x,y,0,x,y,main?16:9);glow.addColorStop(0,rgba(accent,.38*fade));glow.addColorStop(1,rgba(accent,0));
   ctx.fillStyle=glow;ctx.fillRect(x-16,y-16,32,32);
   ctx.beginPath();ctx.arc(x,y,main?4:2.6,0,TAU);ctx.fillStyle=rgba(accent,fade);ctx.fill();
   ctx.beginPath();ctx.arc(x,y,main?1.6:1,0,TAU);ctx.fillStyle=`rgba(255,255,255,${fade})`;ctx.fill();
  }
  if(st.labels&&main){
   const end=points[n], size=small?10:11, x=Math.min(w-16,end[0]);
   // Name the light where it enters: beside its start when there is room, else just above it.
   const [lx0,ly0]=points[0];if(lx0>70)text(ctx,'LIGHT',lx0-10,ly0,{align:'right',size:10,weight:600,spacing:'1.5px'});else text(ctx,'LIGHT',Math.max(6,lx0+6),ly0+16,{size:10,weight:600,spacing:'1.5px'});
   if(m>.001){text(ctx,'straightest line across the mesh',x,Math.min(h-14,end[1]+16),{align:'right',size,weight:600,color:accent});
    if(spec.show_reference)text(ctx,'dashed: without the mass',Math.min(w-16,cx+7.5*s),cy-(st.distance+(count-1)*.4)*s*lift-14,{align:'right',size});}
   else text(ctx,'flat mesh: light goes straight',x,end[1]+16,{align:'right',size,weight:600,color:accent});
  }
 }
}

function drawClocks(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, m=st.mass, presence=clamp(m/.3);
 const ratio=Physics.clockRatio(m,st.distance), rate=1-12*(1-ratio), small=w<520;
 const cx=w*.5, rad=Math.min(w*.13,h*.135), horizon=h*.9;
 let lowerY=h*(.68-.09*(st.distance-1)), upperY=lowerY-Math.max(h*.34,rad*2.5);
 // Keep the top clock and its label clear of the stage notes.
 const clear=(st.labels?(small?92:24):6)-(upperY-rad-(st.labels&&small?13:0));
 if(clear>0){upperY+=clear;lowerY+=clear;}
 // Warm haze marks "deeper in gravity".
 if(presence>0){
  const haze=ctx.createLinearGradient(0,h,0,h*.4);haze.addColorStop(0,`rgba(245,158,66,${.2*presence})`);haze.addColorStop(1,'rgba(245,158,66,0)');
  ctx.fillStyle=haze;ctx.fillRect(0,h*.4,w,h*.6);
  drawPlanet(ctx,w,h,horizon,presence);
 }else{
  ctx.setLineDash([3,5]);trace(ctx,[[w*.08,horizon],[w*.92,horizon]]);ctx.strokeStyle='rgba(20,23,28,.2)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
  if(st.labels)text(ctx,'no mass',cx,horizon+(h-horizon)*.5,{align:'center',size:10,weight:600,spacing:'1px'});
 }
 // Fixed gap bracket.
 const gx=small?cx-rad-Math.min(40,w*.09):cx-rad-150;
 ctx.strokeStyle='rgba(20,23,28,.28)';ctx.lineWidth=1;
 trace(ctx,[[gx-4,upperY],[gx+4,upperY]]);ctx.stroke();trace(ctx,[[gx-4,lowerY],[gx+4,lowerY]]);ctx.stroke();
 ctx.setLineDash([2,4]);trace(ctx,[[gx,upperY],[gx,lowerY]]);ctx.stroke();ctx.setLineDash([]);
 if(st.labels){ctx.save();ctx.translate(gx-12,(upperY+lowerY)/2);ctx.rotate(-Math.PI/2);text(ctx,'SAME GAP',0,0,{align:'center',size:9,weight:600,spacing:'1.5px'});ctx.restore();}
 // Both clocks start together at each chapter, so the lag shown is the lag since that start.
 const clockT=st.since??st.t, reference=clockT*.5;
 function face(y,speed,name,lower){
  const angle=clockT*.5*speed;
  ctx.save();ctx.shadowColor='rgba(20,30,50,.14)';ctx.shadowBlur=26;ctx.shadowOffsetY=10;
  ctx.beginPath();ctx.arc(cx,y,rad,0,TAU);ctx.fillStyle='#fff';ctx.fill();ctx.restore();
  ctx.beginPath();ctx.arc(cx,y,rad,0,TAU);ctx.strokeStyle='rgba(20,23,28,.12)';ctx.lineWidth=1;ctx.stroke();
  for(let i=0;i<60;i++){const a=i*TAU/60, major=i%5===0, r0=rad*(major?.8:.86);
   trace(ctx,[[cx+Math.sin(a)*r0,y-Math.cos(a)*r0],[cx+Math.sin(a)*rad*.92,y-Math.cos(a)*rad*.92]]);
   ctx.strokeStyle=major?'rgba(20,23,28,.5)':'rgba(20,23,28,.14)';ctx.lineWidth=major?1.5:1;ctx.stroke();}
  if(lower&&spec.show_reference&&presence>0){
   const lag=((reference-angle)%TAU+TAU)%TAU;
   if(lag>.004){ctx.beginPath();ctx.moveTo(cx,y);ctx.arc(cx,y,rad*.88,-Math.PI/2+angle,-Math.PI/2+angle+lag);ctx.closePath();ctx.fillStyle=`rgba(234,88,12,${.22*presence})`;ctx.fill();}
   ctx.setLineDash([3,4]);trace(ctx,[[cx,y],[cx+Math.sin(reference)*rad*.74,y-Math.cos(reference)*rad*.74]]);
   ctx.strokeStyle='rgba(20,23,28,.38)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
  }
  ctx.lineCap='round';
  trace(ctx,[[cx-Math.sin(angle)*rad*.12,y+Math.cos(angle)*rad*.12],[cx+Math.sin(angle)*rad*.76,y-Math.cos(angle)*rad*.76]]);
  ctx.strokeStyle=accent;ctx.lineWidth=Math.max(2.5,rad*.045);ctx.stroke();
  ctx.beginPath();ctx.arc(cx,y,Math.max(3.5,rad*.06),0,TAU);ctx.fillStyle=accent;ctx.fill();
  ctx.beginPath();ctx.arc(cx,y,Math.max(1.5,rad*.025),0,TAU);ctx.fillStyle='#fff';ctx.fill();
  if(st.labels){const o={size:small?10:11,weight:600,spacing:'1.5px',color:'rgba(20,23,28,.62)'};
   if(small)text(ctx,name,cx,y-rad-13,{...o,align:'center'});else text(ctx,name,cx-rad-22,y,{...o,align:'right'});}
 }
 face(upperY,1,'HIGHER CLOCK',false);
 face(lowerY,rate,'LOWER CLOCK',true);
 if(st.labels&&spec.show_reference&&presence>0){
  const lx=cx+rad+16, size=small?10:11;
  ctx.fillStyle=`rgba(234,88,12,${.5*presence})`;ctx.fillRect(lx,lowerY-13,9,9);
  text(ctx,'fallen behind',lx+15,lowerY-8,{size});
  ctx.setLineDash([3,3]);trace(ctx,[[lx,lowerY+12],[lx+9,lowerY+12]]);ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
  text(ctx,small?'higher pace':'higher clock’s pace',lx+15,lowerY+12,{size});
 }
}

// A soft shaded sphere lit from the upper left, with a faint shadow, for pictures drawn in a rounder 3D style.
function sphere(ctx,x,y,r,hex,a=1){
 ctx.save();ctx.globalAlpha=a;
 const shade=ctx.createRadialGradient(x,y+r*.9,0,x,y+r*.9,r*1.2);shade.addColorStop(0,'rgba(0,0,0,.18)');shade.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=shade;ctx.beginPath();ctx.ellipse(x,y+r*.95,r*1.05,r*.35,0,0,TAU);ctx.fill();
 const body=ctx.createRadialGradient(x-r*.35,y-r*.4,r*.08,x,y,r);body.addColorStop(0,'#ffffff');body.addColorStop(.18,rgba(hex,1));body.addColorStop(1,rgba(hex,1));
 ctx.fillStyle=body;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 const rim=ctx.createRadialGradient(x,y,r*.6,x,y,r);rim.addColorStop(0,'rgba(0,0,0,0)');rim.addColorStop(1,'rgba(0,0,0,.28)');ctx.fillStyle=rim;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.restore();
}
// Ink for lines and words: dark on a light stage, light on a dark one.
const inkOf=(st,a=1)=>st?.dark?`rgba(229,233,240,${a})`:`rgba(20,23,28,${a})`;
function pill(ctx,value,x,y,opts={}){
 // A label on a soft white backing so moving labels stay legible over lines and other text.
 const size=opts.size||11;ctx.font=`${opts.weight||500} ${size}px ${FONT}`;if('letterSpacing' in ctx)ctx.letterSpacing=opts.spacing||'0px';
 const width=ctx.measureText(value).width, left=opts.align==='right'?x-width:opts.align==='center'?x-width/2:x;
 ctx.fillStyle='rgba(255,255,255,.88)';ctx.beginPath();ctx.roundRect?ctx.roundRect(left-5,y-size*.75,width+10,size*1.5,size*.75):ctx.rect(left-5,y-size*.75,width+10,size*1.5);ctx.fill();
 if('letterSpacing' in ctx)ctx.letterSpacing='0px';text(ctx,value,x,y,opts);
}
function drawSpacetime(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, v=Physics.speed(st.mass), g=Physics.gamma(v), T=Physics.turnaround(st.distance), H=2*T, small=w<520;
 // Scale to the whole trip, so the drawing fills the stage; the shape (and the percentage) does not depend on trip length.
 const k=Math.min((h-(st.labels?(small?128:92):52))/(H+.1),(w*.62)/Math.max(.9,v*T+1.1)), x0=w*.5-v*T*k*.5, y0=h-28, map=(x,t)=>[x0+x*k,y0-t*k];
 const top=y0/k;
 ctx.beginPath();ctx.moveTo(...map(0,0));ctx.lineTo(...map(top,top));ctx.lineTo(...map(-top,top));ctx.closePath();ctx.fillStyle=rgba(accent,.045);ctx.fill();
 ctx.setLineDash([2,5]);ctx.strokeStyle=rgba('#d97706',.6);ctx.lineWidth=1.2;
 trace(ctx,[map(-top,top),map(0,0),map(top,top)]);ctx.stroke();ctx.setLineDash([]);
 const tc=Math.min(H,((st.t*.42*Math.max(1,H/4.8))%(H+1.4)+H+1.4)%(H+1.4));
 const xAt=t=>t<=T?v*t:v*(H-t);
 ctx.lineCap='round';
 // Home: a tick every half year, a numbered mark every year.
 trace(ctx,[map(0,0),map(0,H)]);ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=2;ctx.stroke();
 for(let s=.5;s<=H+1e-9;s+=.5){const whole=Math.abs(s-Math.round(s))<1e-9,[x,y]=map(0,s);trace(ctx,[[x-(whole?7:4),y],[x+(whole?7:4),y]]);ctx.strokeStyle=whole?'rgba(20,23,28,.6)':'rgba(20,23,28,.3)';ctx.lineWidth=whole?1.6:1;ctx.stroke();
  if(whole&&st.labels)text(ctx,String(s),x-12,y,{align:'right',size:9,weight:600,color:'rgba(20,23,28,.5)'});}
 if(v>.001){
  trace(ctx,[map(0,0),map(v*T,T),map(0,H)]);ctx.strokeStyle=accent;ctx.lineWidth=Math.max(2.2,spec.line_width||2.5);ctx.stroke();
  // Traveller: one mark per half year of the traveller's own time, numbered each year; dilation spaces them out.
  for(let s=.5;s*g<=H+1e-9;s+=.5){const whole=Math.abs(s-Math.round(s))<1e-9,t=s*g,[x,y]=map(xAt(t),t);
   ctx.beginPath();ctx.arc(x,y,whole?4.2:2.4,0,TAU);ctx.fillStyle=accent;ctx.fill();
   if(whole){ctx.beginPath();ctx.arc(x,y,1.6,0,TAU);ctx.fillStyle='#fff';ctx.fill();if(st.labels)text(ctx,String(s),x+10,y,{size:9,weight:600,color:rgba(accent,.85)});}}
  if(st.labels||spec.show_reference){
   const slope=tc<=T?v:-v, xc=xAt(tc), left=-1.1, right=v*T+1.4, a=map(left,tc+slope*(left-xc)), b=map(right,tc+slope*(right-xc));
   ctx.setLineDash([5,5]);trace(ctx,[a,b]);ctx.strokeStyle=rgba(accent,.45);ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
   if(st.labels)pill(ctx,'traveller’s “now”',b[0],b[1],{align:'right',size:10,weight:500,color:rgba(accent,.9)});
  }
 }
 const [hx,hy]=map(0,tc),[tx,ty]=map(xAt(tc),tc);
 for(const [x,y,c] of [[hx,hy,'#14171c'],[tx,ty,accent]]){const glow=ctx.createRadialGradient(x,y,0,x,y,15);glow.addColorStop(0,rgba(c,.3));glow.addColorStop(1,rgba(c,0));ctx.fillStyle=glow;ctx.fillRect(x-15,y-15,30,30);
  ctx.beginPath();ctx.arc(x,y,5.5,0,TAU);ctx.fillStyle=c;ctx.fill();ctx.beginPath();ctx.arc(x,y,2,0,TAU);ctx.fillStyle='#fff';ctx.fill();}
 if(st.labels){
  const size=small?10:11, close=Math.abs(tx-hx)<150;
  if(Math.abs(hy-map(0,H*.5)[1])>34&&!small)text(ctx,'time ↑',x0-34,map(0,H*.5)[1],{align:'right',size:10});
  text(ctx,'space →',x0+12,y0+16,{size:10});
  text(ctx,'LIGHT',map(top*.8,top*.8)[0]+8,map(0,top*.8)[1],{size:9,weight:600,spacing:'1.5px',color:'rgba(217,119,6,.8)'});
  pill(ctx,`HOME  ${tc.toFixed(1)} yr`,hx-30,hy,{align:'right',size,weight:600,color:'rgba(20,23,28,.8)',spacing:'.5px'});
  if(v>.001)pill(ctx,`TRAVELLER  ${(tc/g).toFixed(1)} yr`,Math.max(tx,hx)+16,close?Math.min(ty,hy)-16:ty,{size,weight:600,color:accent,spacing:'.5px'});
  else pill(ctx,'traveller stays home',hx+16,hy,{size,weight:500,color:accent});
 }
}

// A screen lit by brightness samples [[x, 0..1], ...], drawn as one smooth gradient so no seams show.
function screenStrip(ctx,pts,y,band){
 const x0=pts[0][0], x1=pts.at(-1)[0], g=ctx.createLinearGradient(x0,0,x1,0);
 for(const [x,I] of pts)g.addColorStop((x-x0)/(x1-x0),`rgba(255,244,214,${Math.min(1,Math.max(0,I))})`);
 ctx.fillStyle=g;ctx.fillRect(x0,y,x1-x0,band);
}
let fieldBuffer=null;
function drawInterference(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, A=st.mass, lam=Math.max(22,Math.min(w,h)/9), k=TAU/lam, d=Physics.separation(st.distance)*lam;
 const cx=w/2, sy=st.labels&&w<520?h*.22:h*.1, screen=st.labels?h*.8:h, s1=[cx-d/2,sy], s2=[cx+d/2,sy], phase=st.t*TAU*.55;
 const cell=w<520?3:4, cols=Math.ceil(w/cell), rows=Math.ceil(screen/cell);
 fieldBuffer=fieldBuffer||document.createElement('canvas');
 if(fieldBuffer.width!==cols||fieldBuffer.height!==rows){fieldBuffer.width=cols;fieldBuffer.height=rows;}
 const fctx=fieldBuffer.getContext('2d'), image=fctx.createImageData(cols,rows), data=image.data;
 const n=parseInt(accent.slice(1),16), ar=n>>16, ag=n>>8&255, ab=n&255;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=i*cell, y=j*cell, r1=Math.hypot(x-s1[0],y-s1[1]), r2=Math.hypot(x-s2[0],y-s2[1]);
  const f=(Math.cos(k*r1-phase)/Math.sqrt(1+r1/lam)+A*Math.cos(k*r2-phase)/Math.sqrt(1+r2/lam))/2;
  const o=4*(j*cols+i), a=Math.min(1,Math.abs(f)*1.15);
  if(f>0){data[o]=ar;data[o+1]=ag;data[o+2]=ab;data[o+3]=a*150;}else{data[o]=20;data[o+1]=30;data[o+2]=50;data[o+3]=a*55;}
 }
 fctx.putImageData(image,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(fieldBuffer,0,0,cols*cell,rows*cell);
 // Time-averaged brightness on the screen: crests meeting crests stay bright.
 const band=h*.08, sx0=w*.04, sx1=w*.96;
 if(st.labels){
 const pts=[];for(let i=0;i<=200;i++){const x=sx0+(sx1-sx0)*i/200, dr=Math.hypot(x-s1[0],screen-s1[1])-Math.hypot(x-s2[0],screen-s2[1]);pts.push([x,Physics.brightness(A,k*dr)]);}
 ctx.fillStyle='rgba(255,255,255,.7)';ctx.fillRect(0,screen,w,h-screen);
 ctx.fillStyle='#1e1d1b';ctx.fillRect(sx0,screen+6,sx1-sx0,band);
 screenStrip(ctx,pts.map(([x,I])=>[x,I*1.05]),screen+6,band);
 }
 for(const [p,on] of [[s1,1],[s2,A]]){ctx.globalAlpha=on>0.001?.4+.6*Math.min(1,on):.25;ctx.beginPath();ctx.arc(p[0],p[1],6,0,TAU);ctx.fillStyle=on>0.001?accent:'#fff';ctx.fill();ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1;ctx.stroke();ctx.globalAlpha=1;}
 if(st.labels){
  const size=w<520?10:11;
  text(ctx,'SOURCE',s1[0]-12,s1[1],{align:'right',size,weight:600,spacing:'1.5px'});
  const far=s2[0]+130>w;text(ctx,A>0.001?'SECOND SOURCE':'second source off',far?s2[0]-12:s2[0]+12,far?s2[1]+18:s2[1],{size,weight:600,spacing:A>0.001?'1.5px':'0px',color:A>0.001?'rgba(20,23,28,.64)':'rgba(20,23,28,.5)'});
  text(ctx,'SCREEN · brightness averaged over time',sx0,screen+band+22,{size:10,weight:600,spacing:'1px'});
 }
}

const hash=i=>{let x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);};
let patternCache={key:'',cdf:null};
function slitPattern(A,geo,bins,known=false){
 const key=[A.toFixed(3),geo.L.toFixed(1),geo.d.toFixed(2),geo.lam.toFixed(3),geo.span.toFixed(1),bins,known].join('|');
 if(patternCache.key===key)return patternCache;
 const p=[];let total=0;
 // The waves from the two drawn slits meet each point of the screen out of step by their path difference over the
 // drawn wavelength, so the stripes fall exactly where the drawn ripples meet top on top.
 for(let i=0;i<bins;i++){const y=(i+.5)/bins*2-1, Y=y*geo.span, env=Math.pow(Math.cos(y*Math.PI/2.15),2);
  const dl=Math.hypot(geo.L,Y-geo.d/2)-Math.hypot(geo.L,Y+geo.d/2), I=env*(known?Physics.knownPath:Physics.intensity)(A,TAU*dl/geo.lam);p.push(I);total+=I;}
 const cdf=[];let run=0;for(const v of p){run+=v/total;cdf.push(run);}
 patternCache={key,p:p.map(v=>v/Math.max(...p)),cdf};return patternCache;
}
// The double-slit experiment in perspective, like a lab bench seen from the side and a little above: a laser fires
// particles one at a time at an upright barrier with two tall slits (a mustard shutter covers the second), and each
// lands as one glowing dot on a dark screen beyond. Arrivals are deterministic samples of the predicted pattern.
// Chapter plan: one slit, a few dots; one slit, thousands (one soft patch); both slits, a few dots; both slits,
// thousands (stripes, with the dots one slit sent into the gaps shown faintly); the waves through both slits, drawn
// as ripples on the level plane through the slits' middle; the screen cleared and one slit covered again; then a
// sensor at one slit that clicks when a particle passes it, and the stripes give way to one soft patch; then why: the
// sensed slit's ripples are marked by the record, so the two no longer blend. A particle's path is drawn
// only where the setup makes it known.
const PARTICLES={A:null,from:-1e9,geo:null};
const PARTICLES_TOUCH={hint:'tap the second slit to cover or uncover it.',
 grab(w,h,spec,st,x,y){const g=PARTICLES.geo;return g&&Math.abs(x-g.wallX)<g.slab/2+16&&Math.abs(y-g.y2)<g.slit+16?{cursor:'pointer'}:null;},
 release(w,h,spec,st,x,y,hd,moved){return moved?null:{mass:st.target>.5?0:1};}};
// The double-slit bench as plain state in bench coordinates: x along the beam (laser at 0, barrier at XB, screen at
// XS), y across (the slits sit side by side), z up; panels are 2 across and 2 high. drawParticles projects it, and
// other renderers (the visionOS app runs this file in JavaScriptCore) read it through IntuitionBench. `small` is the
// phone layout, which draws a slightly shorter wavelength.
function particlesBench(spec,st,small=false){
 const preview=st.since===undefined, live=!!st.live, CLEAR=5, SENSE=6, WHY=7;
 const stage=preview?3:live?WHY:Math.min(st.stage,WHY), since=preview?99:Math.max(0,st.since), ch=st.chapters?.[stage];
 const at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4*i, dur=ch?Math.max(1,ch.end-ch.start):20, pT=since/dur;
 // In chapter 3 the cover slides off the second slit with its first sentence; in chapter 6 the screen is cleared,
 // then the second slit is covered, then the dots land again.
 const A=stage<=1?0:stage===2&&!preview?smooth((since-.4)/1.2):stage===CLEAR?1-smooth((pT-.07)/.08):1;
 const known=stage>=SENSE, sep=Physics.separation(spec.distance);
 const XB=1.3, L=1.5, XS=XB+L, yc=.25*sep, sw=.04, zs=.34, lam=(small?.25:.3)*2*yc/L, geo={L,d:2*yc,span:1,lam};
 const bins=60, pat=slitPattern(A,geo,bins,known);
 // Particles that pass the sensor's slit (chapters 7 and 8): about half, as for two equal slits.
 const clicked=i=>stage>=SENSE&&hash(i+11.7)<.5;
 const spot=(i,p)=>{const u=hash(i+1);let lo=0,hi=bins-1;while(lo<hi){const m=(lo+hi)>>1;if(p.cdf[m]<u)lo=m+1;else hi=m;}
  return [lo,-1+(lo+hash(i+7.3))/bins*2,(hash(i+3.1)*2-1)*.62];};
 // How many have landed so far in this chapter; chapters 2 and 4 carry on from the dots already there.
 const t1=at(1), t2=at(2);
 const n=preview||live?2400:Math.floor(stage===0?Math.min(14,Math.max(0,since-1)/1.1):stage===1?14+2386*smooth((since-.3)/8):
  stage===2?Math.min(18,Math.max(0,since-1.9)/.45):stage===3?18+2382*smooth((since-.2)/9):stage===4?2400:
  stage===CLEAR?(pT<.05?2400:pT<.16?0:2400*smooth((pT-.16)/.5)):stage===WHY?2400:since<t1?0:since<t2?Math.min(12,1+(since-t1)/.75):12+2388*smooth((since-t2)/4));
 const slow=stage===0||stage===2||stage===SENSE&&n<=12, rate=stage===0?1.1:stage===2?.45:.75;
 const fire=slow?(stage===SENSE?(since-t1)%rate:(since-1)%rate):9, flash=fire>=0&&fire<.25?1-fire/.25:0;
 // The photon in flight during the one-at-a-time stretches: it leaves the laser as the laser flashes and lands as the
 // next dot. Its path is drawn only where it is known: through the open slit when one is covered, and through the
 // sensor's slit or the other when the sensor is there.
 const fly=slow&&(stage===0?n<14&&since>=1:stage===2?n<18&&since>=1.9:n<12&&since>=t1)?{i:n,u:clamp(fire/rate)}:null;
 // Waves (chapters 5, 6 and 8), one drawn wavelength apart on the level plane through the slits' middle: the laser's
 // light arrives with flat fronts, and each open slit sends out ripples to the screen. Where tops from the two slits
 // meet at the screen, the stripes are bright. In chapter 6 they hold still and dim; in chapter 8 the ripples from
 // the slit with the sensor are violet, marked by its record, so they no longer match the other slit's.
 const waves=stage===4||stage===CLEAR||stage===WHY, still=stage===CLEAR, ph=still?0:(since*.8)%1, dimW=still?.55:1;
 const fronts=[], arcs=[];
 if(waves){const nS=Math.ceil(XB/lam);for(let r=0;r<nS;r++){const x=(r+ph)*lam+.06;if(x<=XB-.02)fronts.push(x);}
  const nW=Math.ceil(L/lam);
  for(const [y,on] of [[-yc,1],[yc,A]]){if(on<.01)continue;for(let r=0;r<nW;r++){const rad=(r+ph)*lam;if(rad<.03)continue;
   const marked=stage===WHY&&y<0;arcs.push({y,r:rad,alpha:(marked?.55:.4)*dimW*on*(1-.45*r/nW),marked});}}}
 // Where the photon in flight is: from the laser to the slit it takes, then from that slit to its dot. With both
 // slits open and no sensor it is not known which slit it takes, so it fades out as it nears the barrier and is next
 // seen as its dot. Each point carries the position a moment earlier, for a short fading trail.
 let leg=null;
 if(fly){const [,yl,zl]=spot(fly.i,pat), ys=stage===0?-yc:stage===SENSE?(clicked(fly.i)?-yc:yc):null, zb=clamp(zl*XB/XS,-zs*.85,zs*.85);
  const k=.45, go=(a,b,f)=>a.map((v,j)=>v+(b[j]-v)*clamp(f)), src=[0,0,0], slit=[XB,ys??0,zb], land=[XS,yl,zl];
  if(fly.u<k){const f=fly.u/k, to=ys===null?[XB*.9,0,zb*.9]:slit;leg={pos:go(src,to,f),prev:go(src,to,f-.18),a:ys===null?1-smooth((f-.45)/.5):1,c:'#ffb46b'};}
  else if(ys!==null){const f=(fly.u-k)/(1-k);leg={pos:go(slit,land,f),prev:f<.12?slit:go(slit,land,f-.12),a:1,c:clicked(fly.i)?'#c79cff':'#ffb46b'};}}
 // The sensor at the first slit (chapters 7 and 8) drops in from above in chapter 7; it glows each time a particle
 // passes that slit.
 const sensor=stage>=SENSE, up=sensor?(stage===SENSE?1-smooth((since-.3)/1):0)*1.6:0;
 const click=sensor&&fly&&clicked(fly.i)&&fly.u>=.45?Math.max(0,1-(fly.u-.45)/.5):0;
 // For comparison in chapter 4, the dots one slit alone sent into what are now the dark gaps.
 const compare=stage===3&&since>=at(2)-.2, dimD=compare?1-.55*smooth((since-at(2)+.2)/.8):1, fade=compare?smooth((since-at(2)+.2)/.8):0, rings=[];
 let gapY=null;
 if(compare){const one=slitPattern(0,geo,bins), two=slitPattern(1,geo,bins);
  for(let i=0;i<2400;i+=small?4:3){const [lo,y,z]=spot(i,one);if(two.p[lo]>.15*one.p[lo])continue;if(gapY===null&&y>.12)gapY=y;rings.push([y,z]);}
  slitPattern(A,geo,bins,known);}
 return {stage,since,A,known,XB,L,XS,yc,sw,zs,lam,n,slow,fly,flash,fronts,frontAlpha:.26*dimW,arcs,leg,sensor,up,click,compare,dimD,fade,rings,gapY,
  dot:i=>{const [,y,z]=spot(i,pat);return [y,z,clicked(i)];}};
}
// Labels for renderers that place their own text: the words the 2D picture shows, each at a point on the bench.
function particlesLabels(spec,st,b){
 if(!st.labels)return [];
 const out=[], add=(id,text,at,tone='ink')=>out.push({id,text,at,tone});
 if(b.stage===0)add('source',spec.source_label||'SOURCE',[-.11,0,.34]);
 add('screen','SCREEN',[b.XS-.06,0,1.16]);
 add('barrier',b.A<.5?'ONE SLIT OPEN':'TWO SLITS',[b.XB-.18,0,-1.18]);
 add('count',`${b.n.toLocaleString('en-US')} ${spec.count_noun||'particle'}${b.n===1?'':'s'}`,[b.XS-.12,0,-1.18],'accent');
 if(b.compare&&b.gapY!==null)add('compare','one slit',[b.XS-.05,b.gapY,.82],'pill');
 if(b.A<.5)add('covered','COVERED',[b.XB-.12,b.yc+b.sw+.2,b.zs*.4],'pill');
 if(b.sensor){add('sensor','SENSOR',[b.XB-.32,-b.yc,1.12+b.up],'violet');if(b.click>.15)add('click','click',[b.XB-.12,-b.yc-b.sw-.22,-b.zs*.2],'violet');}
 return out;
}
function drawParticles(ctx,w,h,spec,st){
 const small=w<520, b=particlesBench(spec,st,small);
 const {stage,since,A,XB,L,XS,yc,sw,zs,n,slow,fly,flash,leg,click,compare,dimD,gapY}=b;
 const barC='#7d8796', barEdge='#3c4350', shutter='#f2b134', screenC='#141d2b', dot='#ffb46b', wave='#4c9be8', violet='#7a3fb2', hole='#fdf6f3';
 // The view is a fixed oblique projection of the bench.
 const cz=Math.min(h*.3,w*(small?.27:.25)), bx=cz*(small?.38:.62), by=cz*.36;
 const ox=w*(small?.12:.1), oy=h*(small?.5:.52), ax=(w*.96-ox-bx)/XS;
 const P=(x,y,z)=>[ox+x*ax+y*bx,oy+y*by-z*cz];
 const poly=(pts,fill,stroke,lw=1.2)=>{trace(ctx,pts);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}};
 const panel=(x,y0,y1,z0,z1)=>[P(x,y0,z0),P(x,y1,z0),P(x,y1,z1),P(x,y0,z1)];
 const sub=pts=>{pts.forEach(([a,c],k)=>k?ctx.lineTo(a,c):ctx.moveTo(a,c));ctx.closePath();};
 PARTICLES.geo={wallX:P(XB,yc,0)[0],slab:bx*.25,y2:P(XB,yc,0)[1],slit:zs*cz};
 const [lx,ly]=P(0,0,0), lr=cz*(small?.13:.12);
 const ripple=(cx,cy,r,x0,x1,alpha,ymax=1,col=wave)=>{ctx.strokeStyle=rgba(col,alpha);let seg=[];
  const flush=()=>{if(seg.length>1){trace(ctx,seg);ctx.stroke();}seg=[];};
  for(let k=0;k<=64;k++){const a=-Math.PI/2+Math.PI*k/64, x=cx+r*Math.cos(a), y=cy+r*Math.sin(a);
   if(x>x0&&x<x1&&Math.abs(y)<=ymax)seg.push(P(x,y,0));else flush();}flush();};
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 if(b.fronts.length||b.arcs.length){ctx.lineWidth=small?2:2.6;for(const x of b.fronts){ctx.strokeStyle=rgba(wave,b.frontAlpha);trace(ctx,[P(x,-.62,0),P(x,.62,0)]);ctx.stroke();}}
 const photon=({pos,prev,a,c})=>{if(a<.02)return;const [px,py]=P(...pos), [qx,qy]=P(...prev), core=c==='#ffb46b'?'#ffe0b0':'#e3ccff';
  const tr=ctx.createLinearGradient(qx,qy,px,py);tr.addColorStop(0,rgba(c,0));tr.addColorStop(1,rgba(c,.7*a));
  ctx.strokeStyle=tr;ctx.lineWidth=small?2.4:3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(qx,qy);ctx.lineTo(px,py);ctx.stroke();
  const g=ctx.createRadialGradient(px,py,0,px,py,small?9:12);g.addColorStop(0,rgba(core,.95*a));g.addColorStop(1,rgba(c,0));
  ctx.fillStyle=g;ctx.fillRect(px-12,py-12,24,24);ctx.beginPath();ctx.arc(px,py,small?2.6:3.2,0,TAU);ctx.fillStyle=rgba('#fff6e8',a);ctx.fill();};
 // The barrier, with its two slits cut through it.
 poly(panel(XB,-1,1,-1,1),barC,barEdge,1.4);
 for(const [y,open] of [[-yc,1],[yc,A]]){poly(panel(XB,y-sw,y+sw,-zs,zs),hole,barEdge,1.2);
  if(open<.999)poly(panel(XB,y-sw-.02,y+sw+.02,-zs-.03,zs+.03),rgba(shutter,1-open),rgba('#9a6b10',.8*(1-open)),1.2);}
 if(b.fronts.length||b.arcs.length){ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);sub(panel(XB,-1,1,-1,1));ctx.clip('evenodd');ctx.lineWidth=small?2:2.6;
  for(const arc of b.arcs)ripple(XB,arc.y,arc.r,XB+.005,XS-.01,arc.alpha,1,arc.marked?violet:wave);ctx.restore();}
 // The sensor: a violet frame around the slit, which stays open, on a stem rising above the barrier.
 if(b.sensor){const up=b.up, f=.035;
  if(click){const [gx,gy]=P(XB,-yc,0), g=ctx.createRadialGradient(gx,gy,0,gx,gy,cz*.55);g.addColorStop(0,rgba('#c89bff',.8*click));g.addColorStop(1,rgba('#c89bff',0));ctx.fillStyle=g;ctx.fillRect(gx-cz*.55,gy-cz*.55,cz*1.1,cz*1.1);}
  poly(panel(XB-.01,-yc-.012,-yc+.012,zs+f+up,1.3+up),violet,'#3f1d63',1);
  const out=panel(XB-.01,-yc-sw-f,-yc+sw+f,-zs-f+up,zs+f+up), inn=panel(XB-.01,-yc-sw,-yc+sw,-zs+up,zs+up);
  ctx.beginPath();sub(out);sub(inn);ctx.fillStyle=rgba(violet,click?1:.9);ctx.fill('evenodd');ctx.strokeStyle='#3f1d63';ctx.lineWidth=1;ctx.stroke();}
 // The laser: a small box on the bench, its open end facing the barrier, with a red glow at the opening that
 // flashes as each particle leaves.
 {const L0=small?.36:.22, hy=.07, hz=.1;
  poly([P(-L0,hy,-hz),P(0,hy,-hz),P(0,hy,hz),P(-L0,hy,hz)],'#3a4250','#1d222b',1.2);
  poly([P(-L0,-hy,hz),P(0,-hy,hz),P(0,hy,hz),P(-L0,hy,hz)],'#5a6474','#1d222b',1.2);
  poly([P(0,-hy,-hz),P(0,hy,-hz),P(0,hy,hz),P(0,-hy,hz)],'#2a303a','#1d222b',1.2);
  const r=lr*(1.6+1.4*flash), g=ctx.createRadialGradient(lx,ly,0,lx,ly,r);g.addColorStop(0,rgba('#ff4d3d',.75));g.addColorStop(1,rgba('#ff4d3d',0));ctx.fillStyle=g;ctx.fillRect(lx-r,ly-r,2*r,2*r);
  ctx.beginPath();ctx.arc(lx,ly,Math.max(2.5,lr*.22),0,TAU);ctx.fillStyle='#ff6b5a';ctx.fill();}
 // The screen and the landings, one glowing dot each; the latest is larger.
 poly(panel(XS,-1,1,-1,1),screenC,'#06090f',1.4);
 for(let i=0;i<n;i++){const [y,z,isClicked]=b.dot(i), [x,yy]=P(XS,y,z), fresh=slow&&!fly&&i>=n-1, c=isClicked?'#c79cff':dot;
  if(fresh){const g=ctx.createRadialGradient(x,yy,0,x,yy,12);g.addColorStop(0,rgba(c,.95));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;ctx.fillRect(x-12,yy-12,24,24);}
  ctx.beginPath();ctx.arc(x,yy,fresh?3.4:n>200?(small?1:1.25):2.4,0,TAU);ctx.fillStyle=fresh?'#fff6e8':rgba(c,(n>200?.75:.95)*dimD);ctx.fill();}
 // The photon in flight, drawn over everything so it is seen entering the slit and landing on the screen.
 if(leg)photon(leg);
 // The dots one slit alone sent into what are now the dark gaps, as faint rings.
 if(compare){ctx.strokeStyle=rgba('#d6dde8',.6*b.fade);ctx.lineWidth=1.1;
  for(const [y,z] of b.rings){const [x,yy]=P(XS,y,z);ctx.beginPath();ctx.arc(x,yy,small?1.3:1.7,0,TAU);ctx.stroke();}}
 ctx.restore();
 if(!st.labels)return;
 const size=small?10:12, label=(s,x,y,o={})=>text(ctx,s,x,y,{size,weight:700,spacing:'1.2px',color:'rgba(20,23,28,.75)',...o});
 if(stage===0)label(spec.source_label||'SOURCE',lx,ly-lr*1.4-12,{align:'center'});
 label('SCREEN',P(XS,0,1)[0],P(XS,-1,1)[1]-14,{align:'center'});
 const below=x=>[P(x,0,-1)[0],P(x,1,-1)[1]+(small?16:20)];
 const [wx,wy]=below(XB);label(A<.5?'ONE SLIT OPEN':'TWO SLITS',wx,wy,{align:'center'});
 const [cx,cy]=below(XS);text(ctx,`${n.toLocaleString('en-US')} ${spec.count_noun||'particle'}${n===1?'':'s'}`,cx,cy,{align:'center',size,weight:700,color:'#c2410c'});
 if(compare&&gapY!==null){const [gx,gy]=P(XS,gapY,1);pill(ctx,'one slit',gx,gy-14,{align:'center',size:small?10:11,weight:600,color:'rgba(20,23,28,.8)'});}
 if(A<.5){const [px,py]=P(XB,yc+sw+.06,zs*.4);pill(ctx,'COVERED',px+8,py,{size:small?9:10,weight:700,spacing:'1.2px',color:'rgba(20,23,28,.75)'});}
 if(b.sensor){const [sx,sy]=P(XB,-yc,1.32);label('SENSOR',sx,sy-12,{align:'center',color:violet});
  if(click>.15){const [kx,ky]=P(XB,-yc-sw-.06,-zs*.2);pill(ctx,'click',kx-6,ky,{align:'right',size:small?10:11,weight:700,color:violet});}}
}

// The rope: simulated, not drawn from a formula. Each chapter has its own shaking plan; the simulation runs from the
// chapter's start, is advanced frame by frame during playback and rebuilt when seeking, so frames match playback.
const ROPE={key:'',s:null,rate:0,size:0,held:0};
function ropePlan(spec,st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0;
 const third=lines[1]?lines[1].start-c0:8;
 if(st.stage===0)return {key:'pulse',plan:{pulse:true},t:Math.max(0,st.since-1.2)*.125,rate:0};
 const rates=st.stage===1?[[.8,1]]:st.stage===2?[[.8,1.5]]:[[.8,2],[third,3]];
 const t=Math.max(0,st.since), seg=rates.filter(([t0])=>t>=t0).at(-1)||rates[0];
 return {key:`${st.stage}|${third.toFixed(2)}`,plan:{rates},t,rate:seg[1],held:t-seg[0]};
}
function ropeAdvance(spec,st){
 const P=Physics, {key,plan,t,rate,held}=ropePlan(spec,st);
 if(ROPE.key!==key||!ROPE.s||t<ROPE.s.t-1e-6){ROPE.key=key;ROPE.s=P.ropeStart();}
 P.ropeStep(ROPE.s,t,P.ropeHand(plan));
 ROPE.rate=rate;ROPE.held=held??0;
 ROPE.size=ROPE.rate>0?P.ropeSize(ROPE.s,ROPE.rate):0;
 return {y:ROPE.s.y,t:ROPE.s.t,rate:ROPE.rate,size:ROPE.size,held:ROPE.held};
}
// Previews: a still frame of the steady swing at two shakes a second, in two loops at their biggest, sized by the exact
// steady swing; the player's simulation is left alone.
function ropeStill(){
 const {N,A}=Physics.ropeModel, size=Physics.ropeSteady(2);
 return {y:Array.from({length:N+1},(_,i)=>size*A*Math.sin(2*Math.PI*i/N)),t:0,rate:2,size,held:Infinity};
}
// A fist gripping the rope's end, seen from the side: the forearm in a sleeve, the back of the hand, four curled
// fingers wrapped around the rope and the thumb laid across them. (x, y) is where the rope leaves the fist.
function drawHand(ctx,x,y,size){
 const skin='#e0ad86', edge='rgba(110,62,35,.55)', u=size;
 const blob=(x0,y0,w,h,r)=>{ctx.beginPath();ctx.roundRect(x0,y0,w,h,r);ctx.fill();ctx.stroke();};
 // The rope runs into the grip, hidden by the fingers.
 trace(ctx,[[x-u*1.2,y],[x,y]]);ctx.strokeStyle='rgba(37,99,235,.9)';ctx.lineWidth=2.5;ctx.stroke();
 // Sleeve and cuff.
 ctx.fillStyle='#4a5566';ctx.beginPath();ctx.roundRect(x-u*4.8,y-u*.52,u*3.2,u*1.04,u*.24);ctx.fill();
 ctx.fillStyle='#3a4352';ctx.beginPath();ctx.roundRect(x-u*1.78,y-u*.6,u*.3,u*1.2,u*.1);ctx.fill();
 ctx.lineWidth=1.2;ctx.strokeStyle=edge;
 // Back of the hand.
 ctx.fillStyle=skin;blob(x-u*1.55,y-u*.66,u*1.05,u*1.32,u*.42);
 // Four curled fingers, top to bottom, each wrapping over the rope.
 ctx.fillStyle=skin;for(let k=3;k>=0;k--)blob(x-u*.82,y-u*.66+k*u*.33,u*.86,u*.36,u*.18);
 // The thumb, resting along the top of the fingers and pointing forward.
 ctx.save();ctx.translate(x-u*1.2,y-u*.62);ctx.rotate(.18);ctx.fillStyle=skin;blob(0,-u*.22,u*1.05,u*.36,u*.18);ctx.restore();
}
// The guitar string: pulled into a bend and let go; it rings in its in-step patterns, mostly the slowest. Pressing it
// at the middle leaves half the string ringing, twice as fast. Drawn slowed down 220 times; heard at the real pitch.
const GUITAR={active:false,len:1,plucked:[],tAbs:null,lastSince:-1,lastLen:null,key:'',p:.25,sign:1,hold:null,geo:null};
const guitarLen=b=>1-(b-1)/1.5*.5;
function guitarPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0;
 const press=lines[2]?lines[2].start-c0:9;
 return {plucks:[[.9,1],[press+.9,.5]],press};
}
// The guitar chapter's playback at a moment: which plucks have happened, whether a fingertip is pulling the string
// before the next one, how long the string has rung since the last, and whether it is pressed at the middle.
function guitarMoment(st){
 const {plucks,press}=guitarPlan(st), since=st.since;
 const last=plucks.filter(([tp])=>since>=tp).at(-1), next=plucks.find(([tp])=>since<tp);
 const len=since>=press?.5:1;let pull=0, age=null;
 if(next&&next[0]-since<.6)pull=1-(next[0]-since)/.6;
 else age=last?since-last[0]:null;
 return {plucks,press,len,pull,age};
}
function drawGuitar(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.gold, warm='#c2410c', small=w<520, P=Physics;
 let p=P.stringPluckAt, sign=1;
 const x0=w*(small?.08:.12), x1=w*(small?.92:.88), yc=h*.46, W=x1-x0, amp=(small?.16:.1)*W*st.mass;
 let len, age, pull=0;
 if(st.live){
  // Exploring: the viewer pulls the string and lets go (GUITAR.hold while it is pulled), or presses it somewhere new,
  // which plucks it again at the new length.
  len=guitarLen(st.distance);
  if(GUITAR.lastLen===null)GUITAR.lastLen=len;
  if(Math.abs(len-GUITAR.lastLen)>.004){GUITAR.lastLen=len;GUITAR.hold=null;GUITAR.p=P.stringPluckAt;GUITAR.sign=1;GUITAR.tAbs=st.t;soundPluck(220/len,st.mass);GUITAR.plucked.push(Math.round(220/len));}
  if(GUITAR.hold){pull=GUITAR.hold.sign;p=GUITAR.hold.p;age=null;}
  else{p=GUITAR.p;sign=GUITAR.sign;age=GUITAR.tAbs===null?99:st.t-GUITAR.tAbs;}
 }else{
  GUITAR.p=P.stringPluckAt;GUITAR.sign=1;GUITAR.hold=null;
  const m=guitarMoment(st), since=st.since, plucks=m.plucks;
  if(GUITAR.key!==String(st.stage)||since<GUITAR.lastSince){GUITAR.key=String(st.stage);GUITAR.lastSince=-1;}
  for(const [tp,L] of plucks)if(st.playing&&GUITAR.lastSince<tp&&since>=tp){soundPluck(220/L);GUITAR.plucked.push(Math.round(220/L));}
  GUITAR.lastSince=since;
  len=m.len;pull=m.pull;age=m.age;
  GUITAR.tAbs=age===null?null:st.t-age;GUITAR.lastLen=len;
 }
 GUITAR.active=true;GUITAR.len=len;
 // The fretboard, its frets at real guitar spacing, the nut on the left and the bridge on the right.
 const board=small?h*.1:h*.13;
 ctx.fillStyle='#8a5a3b';ctx.beginPath();ctx.roundRect(x0-8,yc-board/2,W+16,board,6);ctx.fill();
 for(let k=1;k<=12;k++){const fx=x0+W*(1-Math.pow(2,-k/12));trace(ctx,[[fx,yc-board/2],[fx,yc+board/2]]);ctx.strokeStyle='rgba(235,225,210,.55)';ctx.lineWidth=1.4;ctx.stroke();}
 ctx.fillStyle='#efe6d4';ctx.fillRect(x0-6,yc-board/2-2,6,board+4);ctx.fillStyle='#2a2a2e';ctx.fillRect(x1,yc-board/2-2,7,board+4);
 // The string: still between the nut and a pressing finger; the ringing part from there to the bridge.
 const xs=x0+W*(1-len), N=200, ring=Array.from({length:N+1},(_,i)=>{const u=i/N;let v=0;
  if(pull!==0)v=pull*(u<p?u/p:(1-u)/(1-p));else if(age!==null)v=sign*P.stringY(u,age,len,16,p);return [xs+u*(x1-xs),yc-v*amp];});
 GUITAR.geo={x0,x1,xs,yc,W,board,reach:(small?.16:.1)*W,len};
 if(xs>x0+1){trace(ctx,[[x0,yc],[xs,yc]]);ctx.strokeStyle='rgba(225,225,230,.9)';ctx.lineWidth=2;ctx.stroke();}
 trace(ctx,ring);ctx.strokeStyle='rgba(245,240,230,.95)';ctx.lineWidth=2.4;ctx.stroke();
 trace(ctx,ring);ctx.strokeStyle=rgba(accent,.35);ctx.lineWidth=6;ctx.stroke();
 const skin='#e0ad86', edge='rgba(110,62,35,.55)';
 // A fingertip pulls the string before each pluck.
 if(pull!==0){const fx=xs+p*(x1-xs), fy=yc-pull*amp;ctx.fillStyle=skin;ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(fx,fy-9*Math.sign(pull),8,11,0,0,TAU);ctx.fill();ctx.stroke();}
 // A finger pressing the string at the middle.
 if(len<.999){const f=small?9:12;ctx.fillStyle=skin;ctx.strokeStyle=edge;ctx.lineWidth=1.2;
  ctx.beginPath();ctx.roundRect(xs-f*.9,yc-f*5.2,f*1.8,f*4.6,f*.9);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.ellipse(xs,yc-f*.35,f,f*1.25,0,0,TAU);ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(255,240,230,.9)';ctx.strokeStyle=edge;ctx.beginPath();ctx.roundRect(xs-f*.5,yc-f*1.05,f,f*.75,f*.3);ctx.fill();ctx.stroke();}
 if(!st.labels)return;
 const lsize=small?10:11, base=yc+board/2+(small?24:30);
 text(ctx,'a guitar string',(x0+x1)/2,yc-board/2-(small?40:52),{align:'center',size:lsize,weight:600,color:'rgba(20,23,28,.7)'});
 text(ctx,len<.999?(len>.51?`${Math.round(len*100)}% of it rings`:'pressed at the middle'):'open string',(x0+x1)/2,base,{align:'center',size:small?11:12,weight:600,color:len<.999?warm:accent});
 if(pull>0&&!st.live)pill(ctx,'pluck',xs+p*(x1-xs),yc-amp-34,{align:'center',size:lsize,weight:600,color:accent});
}
// Playing the string directly: pull it up or down and let go to pluck it (how far sets how hard), or tap a fret to
// press the string there, which plucks it at the new length; a tap on the pressed fret lets the string go open.
const GUITAR_TOUCH={hint:'pull the string and let go, or tap a fret to press it.',
 grab(w,h,spec,st,x,y){const g=GUITAR.geo;return GUITAR.active&&g&&x>g.x0-10&&x<g.x1+10&&Math.abs(y-g.yc)<g.board/2+(w<520?26:20)?{cursor:'grab'}:null;},
 move(w,h,spec,st,x,y){const g=GUITAR.geo;if(x<g.xs+4)return null;
  const d=(g.yc-y)/g.reach;GUITAR.hold={p:clamp((x-g.xs)/(g.x1-g.xs),.06,.94),sign:d<0?-1:1};return {mass:clamp(Math.abs(d),.04,1)};},
 release(w,h,spec,st,x,y,hd,moved){const g=GUITAR.geo;
  if(GUITAR.hold){const {p,sign}=GUITAR.hold;GUITAR.hold=null;Object.assign(GUITAR,{p,sign,tAbs:st.t});soundPluck(220/g.len,st.mass);GUITAR.plucked.push(Math.round(220/g.len));return {};}
  if(moved)return null;
  // Fret k leaves 2^(-k/12) of the string ringing; frets past the twelfth (the middle) are not offered.
  const k=Math.round(-12*Math.log2(Math.max(1e-6,1-(x-g.x0)/g.W))), now=Math.round(-12*Math.log2(g.len));
  if(k>12){Object.assign(GUITAR,{p:Physics.stringPluckAt,sign:1,tAbs:st.t});soundPluck(220/g.len,Math.max(.5,st.mass));GUITAR.plucked.push(Math.round(220/g.len));return {};}
  const len=Math.pow(2,-(k===now?0:k)/12);return {distance:1+(1-len)/.5*1.5};}};
function drawRope(ctx,w,h,spec,st){
 if(st.stage>=4||st.live)return drawGuitar(ctx,w,h,spec,st);
 const still=st.since===undefined;if(!still)GUITAR.active=false;
 const accent=ACCENT[spec.accent]||ACCENT.gold, warm='#c2410c', small=w<520, P=Physics, A=P.ropeModel.A, N=P.ropeModel.N;
 const r=still?ropeStill():ropeAdvance(spec,st), y=r.y, x0=w*(small?.22:.17), x1=w*(small?.9:.86), yc=h*.46, W=x1-x0, size=small?15:24;
 // Heights use the rope's own scale; on a phone they are drawn 2.2 times taller so the swing stays easy to see.
 const V=small?W*2.2:W, X=i=>x0+i/N*W, Y=v=>yc-v*V;
 trace(ctx,[[x0,yc],[x1,yc]]);ctx.strokeStyle='rgba(20,23,28,.1)';ctx.lineWidth=1;ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([]);
 // The wall, with the ring the rope is tied to.
 ctx.fillStyle='rgba(20,23,28,.78)';ctx.fillRect(x1+5,yc-h*.24,10,h*.48);
 ctx.beginPath();ctx.arc(x1+3,yc,4.5,0,TAU);ctx.strokeStyle='rgba(20,23,28,.8)';ctx.lineWidth=2;ctx.stroke();
 const pts=Array.from({length:N+1},(_,i)=>[X(i),Y(y[i])]);
 ctx.lineCap='round';ctx.lineJoin='round';
 trace(ctx,pts);ctx.strokeStyle=rgba(accent,.16);ctx.lineWidth=(spec.line_width||2.5)*4;ctx.stroke();
 trace(ctx,pts);ctx.strokeStyle=accent;ctx.lineWidth=spec.line_width||2.5;ctx.stroke();
 drawHand(ctx,x0,Y(y[0]),size);
 // In step at a whole-number rate: mark the still points between the loops.
 const n=Math.round(r.rate), inStep=r.size>3.2&&r.held>2.5&&n>=1&&Math.abs(r.rate-n)<.04;
 if(inStep)for(let m=1;m<n;m++){ctx.beginPath();ctx.arc(x0+m/n*W,yc,4.5,0,TAU);ctx.fillStyle=warm;ctx.fill();}
 if(!st.labels)return;
 const lsize=small?10:11, base=yc+h*.3, rsize=small?11:13, shakes=r.rate, rateText=st.stage===0?'one shake, 8× slower':`${shakes%1?shakes.toFixed(1):shakes} shake${shakes===1?'':'s'} a second`;
 // The hand's labels sit under it, kept inside the stage.
 ctx.font=`600 ${rsize}px ${FONT}`;const hx=Math.max(x0-size*1.2,ctx.measureText(rateText).width/2+6);
 if(st.stage===0)text(ctx,'your hand',hx,base,{align:'center',size:lsize,weight:600,color:'rgba(20,23,28,.7)'});
 if(st.stage===0)text(ctx,'wall',small?w-6:x1+10,base,{align:small?'right':'center',size:lsize,weight:600,color:'rgba(20,23,28,.7)'});
 text(ctx,rateText,hx,base+18,{align:'center',size:rsize,weight:600,color:'rgba(20,23,28,.78)'});
 if(st.stage===0){
  // Follow the hump: out to the wall, then back upside down.
  let k=4;for(let i=4;i<N;i++)if(Math.abs(y[i])>Math.abs(y[k]))k=i;
  const leg=Math.floor(Math.max(0,2*(r.t-.15)));
  if(leg<2&&Math.abs(y[k])>.25*A){const up=y[k]>0;pill(ctx,leg?'← back, upside down':'hump →',X(k),Y(y[k])+(up?-22:22),{align:'center',size:lsize,weight:600,color:leg?warm:accent});}
 }else if(inStep){
  text(ctx,`in step: ${n} loop${n>1?'s':''}`,(x0+x1)/2,base,{align:'center',size:small?11:12,weight:600,color:accent});
  // The still point's tag sits below the swing, joined to its dot by a thin line.
  if(n>1){const px=x0+W/n, ty=yc+.17*V+14;trace(ctx,[[px,yc+6],[px,ty-8]]);ctx.strokeStyle=rgba(warm,.5);ctx.lineWidth=1;ctx.stroke();pill(ctx,'still point',px,ty,{align:'center',size:10,weight:600,color:warm});}
 }else if(shakes>0&&Math.abs(shakes-n)>.04&&st.since>3)text(ctx,'out of step',(x0+x1)/2,base,{align:'center',size:small?11:12,weight:600,color:warm});
}

function drawTunnel(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, bar=Physics.barrier(st.mass,st.distance), small=w<520, C=Physics.cx;
 const xmin=-14,xmax=14, X=x=>w*.05+(x-xmin)/(xmax-xmin)*w*.9, y0=h*(small?.6:.56), amp=h*.15, phase=st.t*2.2;
 const rot=[Math.cos(-phase),Math.sin(-phase)];
 // Barrier band; its height relative to the particle's energy is printed on it.
 if(bar.V>1e-4){
  const x0=X(0),x1=X(bar.w);ctx.fillStyle=`rgba(20,23,28,${.06+.12*Math.min(1,bar.V/2)})`;ctx.fillRect(x0,h*.14,x1-x0,h*.72);
  ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1;ctx.strokeRect(x0,h*.14,x1-x0,h*.72);
 }
 trace(ctx,[[X(xmin),y0],[X(xmax),y0]]);ctx.strokeStyle='rgba(20,23,28,.12)';ctx.stroke();
 const N=520, env=[], re=[];
 for(let i=0;i<=N;i++){const x=xmin+(xmax-xmin)*i/N, v=bar.psi(x), m=Math.sqrt(C.abs2(v)), r=C.mul(v,rot)[0];env.push([X(x),m]);re.push([X(x),y0-r*amp]);}
 ctx.beginPath();env.forEach(([x,m],i)=>i?ctx.lineTo(x,y0-m*amp):ctx.moveTo(x,y0-m*amp));for(let i=env.length-1;i>=0;i--)ctx.lineTo(env[i][0],y0+env[i][1]*amp);ctx.closePath();
 ctx.fillStyle=rgba(accent,.1);ctx.fill();
 ctx.lineJoin='round';trace(ctx,re);ctx.strokeStyle=accent;ctx.lineWidth=spec.line_width||2.4;ctx.stroke();
 if(st.labels){
  const size=small?10:11, top=h*.14-12;
  text(ctx,'COMING IN + BOUNCING BACK',X(-7),top,{align:'center',size,weight:600,spacing:'1px'});
  text(ctx,'GETS THROUGH',X(7.4),top,{align:'center',size,weight:600,spacing:'1px'});
  if(bar.V>1e-4)pill(ctx,`barrier ${(bar.V/bar.E).toFixed(1)}× the energy`,(X(0)+X(bar.w))/2,h*.86+14,{align:'center',size:10,weight:500});
  else text(ctx,'no barrier',X(.5),h*.86+14,{align:'center',size:10});
  pill(ctx,`${Math.round(bar.T*100)}% through`,X(10.5),y0-Math.sqrt(bar.T)*amp-18,{align:'center',size,weight:600,color:accent});
  text(ctx,'shaded band: how spread out the wave is · line: the wave at this instant',w/2,h-14,{align:'center',size:small?9:10});
 }
}

// A blend of waves. A long beep is one pitch; adding pitches in between, all at their crests in one place, makes a
// short click. A particle's wave works the same way, each wave length being a different speed. Each chapter has a
// fixed plan; after playback the viewer sets how wide the blend of speeds is.
const BLEND={count:1};
const blendSk=a=>a<.02?0:.5*clamp(a);
function blendPlan(st){
 const P=Physics, c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since);
 const bell=sk=>P.blendRange(sk).map(j=>[j,P.blendAmp(j,sk),1]);
 if(st.since===undefined)return {mode:'particle',comps:bell(.25),rows:1,particle:1,band:1,speeds:0};
 if(st.live){const sk=blendSk(st.mass);return {mode:'live',sk,comps:bell(sk),rows:0,particle:1,band:1,speeds:1,brackets:1,extremes:true};}
 // 1: one steady wave draws in; from the second sentence a second, slightly higher one joins it.
 if(st.stage===0){const e=smooth((t-at(1)-.2)/1.4);
  return {mode:'beep',comps:[[-1,1,1],[1,e,1]],rows:1,particle:0,marks:smooth((t-at(1)-2)/.8)};}
 // 2: pitches in between join one by one, settling into a bell curve; together they make one short click.
 if(st.stage===1){const order=[0,2,-2,3,-3,4,-4], settle=smooth(t/2.2), sk=.25;
  const comps=[[-1,1+(P.blendAmp(1,sk)-1)*settle,1],[1,1+(P.blendAmp(1,sk)-1)*settle,1]];
  order.forEach((j,i)=>{const e=smooth((t-.6-i*.9)/.8);comps.push([j,P.blendAmp(j,sk)*e,1]);});
  const click=smooth((t-.6-order.length*.9-.4)/.8);
  return {mode:'click',comps,rows:1,particle:0,click,steps:click};}
 // 3: the same picture as a particle's wave: where it is big, the particle is likely to be; length sets speed.
 if(st.stage===2)return {mode:'particle',comps:bell(.25),rows:1,particle:smooth(t/1),band:smooth((t-1.4)/1),speeds:smooth((t-at(1))/1)};
 // 4: the rows fade; then the burst is squeezed until speeds spread everywhere, and spread out until one wave is left.
 const u=t-at(1), sk=u<2?.25+.65*smooth(u/2):u<3.2?.9:u<5.6?.9-.88*smooth((u-3.2)/2.4):.02;
 return {mode:'squeeze',sk,comps:bell(sk),rows:1-smooth((t-at(1)+.6)/1),particle:1,band:1,speeds:1,brackets:smooth((t-.8)/1),extremes:true};
}
function drawPacket(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, small=w<520, P=Physics, plan=blendPlan(st), D=P.blendDelta, KC=P.blendCentre, warm='#c2410c';
 const half=small?12:16, X=x=>w/2+x/half*w*(small?.46:.45), lsize=small?10:12;
 const comps=plan.comps.filter(([,a])=>a>1e-3), B=P.blendWaves(comps.map(([j,a])=>[j,a])), total=comps.reduce((s,[,a])=>s+a,0)||1;
 Object.assign(BLEND,{count:comps.filter(([,a])=>a>.02).length,sk:plan.sk??null,sound:plan.particle<=.5});
 // Each wave length has its own colour, from blue-green for the longest to violet for the shortest.
 const hue=(j,al=1)=>`hsla(${232+j*11},70%,${46-Math.min(6,Math.abs(j))}%,${al})`;
 const word=(sound,particle)=>plan.particle>.5?particle:sound, speedWord=(sound,particle)=>(plan.speeds??0)>.5?particle:sound;
 // The waves mixed in, one row each, slower (longer) waves at the top, each as tall as its share of the mix.
 const rTop=h*(small?.14:.1), rBot=h*(small?.4:.4), slot=(rBot-rTop)/9, rowY=j=>rTop+(j+4.5)*slot;
 // One scale for rows and their sum while the rows are shown, so the total really is the rows added up; once the rows
 // fade the total is drawn to fit.
 const full=P.blendRange(.25).reduce((s,j)=>s+P.blendAmp(j,.25),0), y0=h*((small?.56:.57)-(1-plan.rows)*(small?.14:.17)), amp=h*(small?.1:.11);
 const S=amp/full, scale=plan.rows*S+(1-plan.rows)*amp/total;
 if(plan.rows>.01){
  for(const [j,a] of comps){if(Math.abs(j)>4)continue;
   const pts=[];for(let i=0;i<=320;i++){const x=-half+2*half*i/320;pts.push([X(x),rowY(j)-a*S*Math.cos((KC+j*D)*x)]);}
   trace(ctx,pts);ctx.strokeStyle=hue(j,.95*plan.rows*Math.min(1,a*1.6));ctx.lineWidth=1.8;ctx.stroke();}
  if(st.labels){ctx.globalAlpha=plan.rows;
   if(plan.mode==='beep')text(ctx,'WAVES MIXED IN',small?X(half):X(-half),rTop-(small?12:14),{align:small?'right':'left',size:lsize,weight:600,spacing:'1px'});
   if(plan.speeds>0){ctx.globalAlpha=plan.rows*plan.speeds;
    pill(ctx,'slower',X(half),rowY(-1)-2,{align:'right',size:lsize,weight:600,color:hue(-1)});
    pill(ctx,'faster',X(half),rowY(1)+2,{align:'right',size:lsize,weight:600,color:hue(1)});}
   ctx.globalAlpha=1;}
 }
 // Where the crests line up, and where crest meets trough.
 const markTop=y0-amp-(small?6:8);
 if(plan.marks>0){ctx.globalAlpha=plan.marks;
  for(const x of [0,8,-8]){if(Math.abs(x)>half)continue;trace(ctx,[[X(x),rTop-4],[X(x),rBot+4]]);trace(ctx,[[X(x),markTop],[X(x),y0+amp+6]]);ctx.strokeStyle=x?'rgba(194,65,12,.55)':rgba(accent,.6);ctx.lineWidth=1.2;ctx.setLineDash([3,4]);ctx.stroke();ctx.setLineDash([]);}
  if(st.labels){pill(ctx,'loud',X(0),y0+amp+20,{align:'center',size:lsize,weight:600,color:accent});
  pill(ctx,'quiet',X(8),y0+amp+20,{align:'center',size:lsize,weight:600,color:warm});}
  ctx.globalAlpha=1;}
 if(plan.steps>0){ctx.globalAlpha=plan.steps;const far=7;
  for(const x of [0,far,-far]){trace(ctx,[[X(x),rTop-4],[X(x),rBot+4]]);ctx.strokeStyle=x?'rgba(194,65,12,.5)':rgba(accent,.6);ctx.lineWidth=1.2;ctx.setLineDash([3,4]);ctx.stroke();trace(ctx,[[X(x),markTop],[X(x),y0+amp+6]]);ctx.stroke();ctx.setLineDash([]);}
  if(st.labels)pill(ctx,'in step',X(0),y0+amp+20,{align:'center',size:lsize,weight:600,color:accent});
  ctx.globalAlpha=1;}
 // Everything added together; the shaded band shows where the particle is likely to be.
 const N=small?420:700, pts=[];
 if(plan.band>0){ctx.beginPath();for(let i=0;i<=N;i++){const x=-half+2*half*i/N;ctx.lineTo(X(x),y0-B.env(x)*total*scale);}
  for(let i=N;i>=0;i--){const x=-half+2*half*i/N;ctx.lineTo(X(x),y0+B.env(x)*total*scale);}ctx.closePath();ctx.fillStyle=rgba(accent,.13*plan.band);ctx.fill();}
 trace(ctx,[[X(-half),y0],[X(half),y0]]);ctx.strokeStyle='rgba(20,23,28,.12)';ctx.lineWidth=1;ctx.stroke();
 for(let i=0;i<=N;i++){const x=-half+2*half*i/N;pts.push([X(x),y0-B.sum(x)*total*scale]);}
 trace(ctx,pts);ctx.strokeStyle=accent;ctx.lineWidth=spec.line_width||2.4;ctx.lineJoin='round';ctx.stroke();
 const sk=plan.sk??.25, sx=sk>.01?.5/sk:Infinity;
 if(st.labels){
  if(plan.mode==='beep'||plan.mode==='particle')text(ctx,word('ALL ADDED TOGETHER','THE PARTICLE’S WAVE'),X(-half),y0-amp-(small?14:18),{size:lsize,weight:600,spacing:'1px'});
  if(plan.click>0){ctx.globalAlpha=plan.click;pill(ctx,'a short click',small?X(half):X(0),y0-amp-(small?14:18),{align:small?'right':'center',size:lsize,weight:600,color:accent});ctx.globalAlpha=1;}

 }
 // The recipe: how much of each wave length is mixed in, on a fixed scale.
 const bBase=h*.93, bTall=h*(small?.15:.17), K=k=>w/2+(k-KC)/(13*D)*w*(small?.44:.32), bw=Math.max(2,(K(KC+D)-K(KC))*.62);
 trace(ctx,[[K(KC-13*D),bBase],[K(KC+13*D),bBase]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1;ctx.stroke();
 const top=Math.max(...comps.map(([,a])=>a),1e-9);
 for(const [j,a] of comps){const hh=a/top*bTall;ctx.fillStyle=hue(j,.85);ctx.fillRect(K(KC+j*D)-bw/2,bBase-hh,bw,hh);}
 if(st.labels){
  text(ctx,speedWord('pitch: low → high','speed: slow → fast'),w/2,bBase+12,{align:'center',size:lsize,weight:600});
 }
 // Brackets: where the particle may be, and the speeds it may have (each covering most of its spread).
 if(plan.brackets>0){ctx.globalAlpha=plan.brackets;
  const brace=(x0,x1,y,label)=>{trace(ctx,[[x0,y+5],[x0,y],[x1,y],[x1,y+5]]);ctx.strokeStyle=warm;ctx.lineWidth=1.6;ctx.stroke();if(st.labels)pill(ctx,label,(x0+x1)/2,y-12,{align:'center',size:lsize,weight:600,color:warm});};
  if(2*sx<half*.95)brace(X(-2*sx),X(2*sx),y0-amp-(small?8:10),'where it may be');
  else if(st.labels)pill(ctx,'anywhere',X(0),y0-amp-(small?18:22),{align:'center',size:lsize,weight:600,color:warm});
  if(sk>.01)brace(K(KC-2*sk),K(KC+2*sk),bBase-bTall-(small?28:34),'its speeds');
  else if(st.labels)pill(ctx,'one exact speed',K(KC),bBase-bTall-(small?40:46),{align:'center',size:lsize,weight:600,color:warm});
  ctx.globalAlpha=1;}
}

// A trapped particle's wave at a trial energy, started fading into the left wall. Inside the trap it wiggles; in the
// walls it can only fade or grow. Only at a few energies does it fade into the right wall too: the allowed energies.
// Each chapter has a fixed plan; after playback the viewer chooses the energy and the trap's width.
const TRAP={mode:'',found:0,fits:false,colours:0,L:2,geo:null};
// Trying energies directly: drag the energy line up or down (it clicks onto an allowed energy when close), or drag a
// wall sideways to make the trap wider or narrower.
const TRAP_TOUCH={hint:'drag the energy line up and down, or drag a wall to widen the trap.',
 grab(w,h,spec,st,x,y){const g=TRAP.geo;if(TRAP.mode!=='live'||!g)return null;
  for(const s of [-1,1])if(Math.abs(x-(g.cx+s*g.half*g.sx))<14&&y>g.rim-10&&y<g.floor+10)return {kind:'wall',cursor:'ew-resize'};
  return Math.abs(y-g.yE)<Math.max(16,g.A*.8)?{kind:'energy',cursor:'ns-resize'}:null;},
 move(w,h,spec,st,x,y,hd){const g=TRAP.geo;if(hd.kind==='wall')return {distance:clamp(2*Math.abs(x-g.cx)/g.sx,1,2.5)};
  const E=g.Etop-(y-g.top)/(g.bottom-g.top)*(g.Etop-g.Ebot);return {mass:clamp((1+E/Physics.trapDepth)/.985)};}};
const trapE=a=>-Physics.trapDepth*(1-.985*clamp(a)), trapL=b=>clamp(b,1,2.5);
// The energy control clicks onto an allowed energy when it comes close, like a dial finding a station.
const trapSnap=(E,levels)=>levels.find(e=>Math.abs(e-E)<.35)??E;
// Colour of the light given off by a drop, from red for the smallest drop to violet for the largest (illustrative).
function dropColour(f){
 const nm=1/(1/650+clamp(f)*(1/420-1/650));let r=0,g=0,b=0;
 if(nm<440){r=(440-nm)/60;b=1;}else if(nm<490){g=(nm-440)/50;b=1;}else if(nm<510){g=1;b=(510-nm)/20;}
 else if(nm<580){r=(nm-510)/70;g=1;}else if(nm<645){r=1;g=(645-nm)/65;}else r=1;
 const c=v=>Math.round(255*Math.pow(clamp(v),.8));return {nm,css:`rgb(${c(r)},${c(g)},${c(b)})`};
}
function trapPlan(st){
 const P=Physics, V=P.trapDepth, c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, dur=c?c.end-c.start:14;
 const at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since);
 if(st.live){const L=trapL(st.distance), lv=P.trapLevels(L);return {mode:'live',L,E:trapSnap(trapE(st.mass),lv),levels:lv,found:lv.map((_,i)=>i)};}
 const L=2, lv=P.trapLevels(L), mid=(lv[1]+lv[2])/2, floor=-V+.4;
 if(st.since===undefined)return {mode:'all',L,levels:lv,found:[0,1,2],show:[1,1,1]};
 // 1: the wave inside the trap; with the second sentence its energy rises and it wiggles more.
 if(st.stage===0)return {mode:'inside',L,E:-14+(mid+14)*smooth((t-at(1))/3.6),levels:lv,found:[],name:t<at(1)};
 // 2: the same wave with the walls: it fades into the left wall and grows in the right one. The second sentence
 // lights up the fading tail (the particle pokes in only a little), the third the growing one (impossible).
 if(st.stage===1)return {mode:'walls',L,E:mid,levels:lv,found:[],grow:smooth((t-.6)/1.6),focus:t>=at(2)?'right':t>=at(1)?'left':''};
 // 3: first the rule: a fade would need a sharp corner where the wave enters the right wall. Then the energy rises
 // through every value (almost every wave grows), drops back, and with the third sentence rises again, stopping at
 // each energy where the wave arrives at just the slope a fade needs.
 if(st.stage===2){
  const s2=at(1)-.2, s3=Math.max(s2+5,at(2)-.2);
  if(t<s2)return {mode:'corner',L,E:mid,levels:lv,found:[],corner:smooth((t-.5)/.8)};
  if(t<s3){const u=(t-s2)/(s3-s2), E=u<.6?mid+(-.6-mid)*smooth(u/.6):-.6+(floor+.6)*smooth((u-.6)/.4);return {mode:'sweep',L,E,levels:lv,found:[]};}
  const stops=[floor,...lv], seg=Math.max(1.2,(dur-(s3-0)-.4)/3), move=seg*.35;
  let u=t-s3, E=floor;const found=[];
  for(let i=0;i<3;i++){if(u<move){E=stops[i]+(stops[i+1]-stops[i])*smooth(u/move);break;}u-=move;E=stops[i+1];found.push(i);if(u<seg-move)break;u-=seg-move;}
  return {mode:'sweep',L,E,levels:lv,found};
 }
 // 4: the allowed waves together, one more loop each.
 if(st.stage===3)return {mode:'all',L,levels:lv,found:lv.map((_,i)=>i),show:lv.map((_,i)=>i?smooth((t-.3-i*1.1)/.8):1)};
 // 5: an atom: drops between allowed energies give off light, one colour per drop, one drop at a time.
 return {mode:'atom',L,levels:lv,found:lv.map((_,i)=>i),drops:[[1,0],[2,1],[2,0]].map(([u,d],i)=>({u,d,p:clamp((t-at(1)-.2-i*2.2)/1.1)}))};
}
function drawWell(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, warm='#c2410c', small=w<520, P=Physics, V=P.trapDepth, plan=trapPlan(st);
 const xm=small?2.3:3.0, sx=(small?.94:.84)*w/(2*xm), cx=w/2, X=x=>cx+x*sx;
 const Etop=2.2, Ebot=-V-1.2, top=h*(small?.22:.15), bottom=h*.93, Y=E=>top+(Etop-E)/(Etop-Ebot)*(bottom-top);
 const half=plan.L/2, rim=Y(0), floor=Y(-V), A=small?22:30, lsize=small?10:12, lv=plan.levels;
 Object.assign(TRAP,{mode:plan.mode,found:plan.found.length,L:plan.L,fits:false,colours:0,geo:{cx,sx,half,rim,floor,top,bottom,Etop,Ebot,A,yE:Y(plan.E??0)}});
 // Ground: the walls and the rock under the floor. Being there takes more energy than the particle has.
 ctx.beginPath();ctx.moveTo(0,rim);ctx.lineTo(X(-half),rim);ctx.lineTo(X(-half),floor);ctx.lineTo(X(half),floor);ctx.lineTo(X(half),rim);ctx.lineTo(w,rim);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();
 ctx.fillStyle='rgba(150,112,78,.12)';ctx.fill();
 trace(ctx,[[0,rim],[X(-half),rim],[X(-half),floor],[X(half),floor],[X(half),rim],[w,rim]]);ctx.strokeStyle='rgba(60,40,25,.7)';ctx.lineWidth=2.2;ctx.lineJoin='round';ctx.stroke();
 if(st.labels){
  for(const x of [(-xm-half)/2,(xm+half)/2])text(ctx,'WALL',X(x),floor+16,{align:'center',size:lsize,weight:600,spacing:'1.5px',color:'rgba(90,60,35,.8)'});
  text(ctx,'TRAP',cx,floor+16,{align:'center',size:lsize,weight:600,spacing:'1.5px',color:'rgba(90,60,35,.8)'});
  text(ctx,'↑ energy',small?6:14,rim-14,{size:lsize-1,weight:600,color:'rgba(20,23,28,.45)'});
 }
 // One wave at energy E, drawn around its energy line at the same size inside the trap for every energy; the shading
 // between wave and line shows how much wave is there, above or below. A tail that grows without end is drawn warm and
 // cut where it leaves the picture. sym: the symmetric wave inside the trap only, before the walls are discussed.
 const wave=(E,{alpha=1,inside=false,reach=1,sym=false}={})=>{
  const s=P.wellShoot(E,V,plan.L), y0=Y(E), N=small?280:460, lim=[rim+3,h*.975], left=[], mid=[], right=[];let cut=null;
  for(let i=0;i<=N;i++){
   const x=-xm+2*xm*i/N;if(inside&&Math.abs(x)>half+1e-9)continue;if(x>half&&(x-half)>(xm-half)*reach)break;
   const v=sym?Math.cos(s.k*x):s.psi(x)/s.top, y=y0-v*A, top=x>half?lim[0]:h*.02;
   if(y<top||y>lim[1]){cut={x:X(x),y:clamp(y,top,lim[1]),up:v>0};break;}
   const pt=[X(x),y];if(x<-half)left.push(pt);else if(x<=half)mid.push(pt);else right.push(pt);
  }
  if(!mid.length)return {fits:false,cut,s,y0,right:[],end:null};
  if(left.length)left.push(mid[0]);if(right.length)right.unshift(mid.at(-1));
  const fits=!cut&&Math.abs(s.psi(xm)/s.top)<.35;
  ctx.globalAlpha=alpha;ctx.lineCap='round';ctx.lineJoin='round';
  for(const [seg,col] of [[left,accent],[mid,accent],[right,fits||!reach?accent:warm]]){if(seg.length<2)continue;
   ctx.beginPath();ctx.moveTo(seg[0][0],y0);seg.forEach(([x,y])=>ctx.lineTo(x,y));ctx.lineTo(seg.at(-1)[0],y0);ctx.closePath();ctx.fillStyle=rgba(col,col===warm?.14:.1);ctx.fill();
   trace(ctx,seg);ctx.strokeStyle=rgba(col,.16);ctx.lineWidth=7;ctx.stroke();
   trace(ctx,seg);ctx.strokeStyle=col;ctx.lineWidth=spec.line_width||2.4;ctx.stroke();}
  if(cut){const d=cut.up?-1:1;ctx.beginPath();ctx.moveTo(cut.x,cut.y+d*2);ctx.lineTo(cut.x-6,cut.y-d*9);ctx.lineTo(cut.x+6,cut.y-d*9);ctx.closePath();ctx.fillStyle=warm;ctx.fill();}
  ctx.globalAlpha=1;
  return {fits,cut,s,y0,right,left,end:right.at(-1)||mid.at(-1)};
 };
 const junction=(r,{show=1,label=true}={})=>{if(show<=0)return;const s=r.s, e=1e-5, ph=s.psi(half-e), slope=(s.psi(half-e)-s.psi(half-3*e))/(2*e);
  const px=X(half), py=r.y0-ph/s.top*A, dx=.42, go=x=>r.y0-(ph+slope*x)/s.top*A, fade=x=>r.y0-ph*Math.exp(-s.kappa*x)/s.top*A;
  const match=Math.abs(slope+s.kappa*ph)/(Math.abs(slope)+s.kappa*Math.abs(ph)+1e-9)<.04;
  ctx.globalAlpha=show;
  trace(ctx,Array.from({length:12},(_,i)=>[X(half+dx*i/11),fade(dx*i/11)]));ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
  trace(ctx,[[px,py],[X(half+dx),go(dx)]]);ctx.strokeStyle=match?accent:warm;ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.arc(px,py,9,0,TAU);ctx.strokeStyle=match?accent:warm;ctx.lineWidth=2;ctx.stroke();
  if(st.labels&&label&&!match)pill(ctx,small?'needs a kink':'fading here needs a kink',px+14,py+(small?20:24),{size:lsize,weight:600,color:warm});
  ctx.globalAlpha=1;return match;};
 const line=E=>{trace(ctx,[[0,Y(E)],[w,Y(E)]]);ctx.strokeStyle='rgba(20,23,28,.28)';ctx.lineWidth=1;ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([]);
  };
 // Allowed energies found so far: a solid rung across the trap, labelled.
 const rungs=list=>{for(const i of list){trace(ctx,[[X(-half),Y(lv[i])],[X(half),Y(lv[i])]]);ctx.strokeStyle=rgba(accent,.45);ctx.lineWidth=1.6;ctx.stroke();
  }};
 const glow=(seg,col)=>{if(!seg||seg.length<2)return;trace(ctx,seg);ctx.strokeStyle=rgba(col,.28);ctx.lineWidth=14;ctx.lineCap='round';ctx.stroke();};
 const tailNote=(r,good,bad,extra)=>{if(!st.labels||!r.right.length)return null;
  const far=r.cut?Math.abs(r.cut.y-r.y0):0, pt=r.fits?r.end:(r.right.find(([,y])=>Math.abs(y-r.y0)>=.5*far)||r.end);
  const label=r.fits?good:bad;ctx.font=`600 ${lsize}px ${FONT}`;const room=ctx.measureText(extra&&!small?extra:label).width+18;
  const right=pt[0]+14+room<w, x=right?pt[0]+14:pt[0]-14, y=r.fits?pt[1]-18:pt[1];
  pill(ctx,label,x,y,{align:right?'left':'right',size:lsize,weight:600,color:r.fits?accent:warm});
  if(extra)pill(ctx,extra,x,y+(small?17:21),{align:right?'left':'right',size:lsize,weight:600,color:warm});
  return [x,y];};
 if(plan.mode==='inside'){
  line(plan.E);wave(plan.E,{inside:true});
  if(st.labels&&plan.name)pill(ctx,'the particle’s wave',cx,Y(plan.E)-A-18,{align:'center',size:lsize,weight:600,color:accent});
  return;
 }
 if(plan.mode==='walls'){
  line(plan.E);
  const r=wave(plan.E,{reach:plan.grow});
  if(plan.focus==='left')glow(r.left,accent);
  if(plan.focus==='right')glow(r.right,warm);
  if(st.labels&&plan.grow>.6){
   pill(ctx,plan.focus==='left'?'pokes in a little':'fades',X((-xm-half)/2),Y(plan.E)+(small?20:22),{align:'center',size:lsize,weight:600,color:accent});
   tailNote(r,'fades',plan.focus==='right'?'grows: impossible':'grows');
  }
  return;
 }
 if(plan.mode==='corner'){
  line(plan.E);const r=wave(plan.E,{reach:0});junction(r,{show:plan.corner});
  return;
 }
 if(plan.mode==='sweep'||plan.mode==='live'){
  rungs(plan.found);line(plan.E);
  const r=wave(plan.E);TRAP.fits=r.fits;
  if(r.fits)tailNote(r,'fits','');else if(plan.mode==='live')tailNote(r,'fits','grows');
  return;
 }
 if(plan.mode==='all'){
  lv.forEach((E,i)=>{if(plan.show[i]<=0)return;wave(E,{alpha:plan.show[i]});
   if(st.labels){ctx.globalAlpha=plan.show[i];pill(ctx,`${i+1} loop${i?'s':''}`,X(half)+(small?6:14),Y(E)-(small?12:16),{size:lsize,weight:600,color:rgba(accent,.95)});ctx.globalAlpha=1;}});
  return;
 }
 // An atom's light: each drop between allowed energies gives off one colour; a bigger drop gives bluer light.
 lv.forEach(E=>wave(E,{alpha:.35}));rungs(plan.found);
 const gaps=plan.drops.map(d=>lv[d.u]-lv[d.d]), lo=Math.min(...gaps), hi=Math.max(...gaps);
 // A spectrum strip from violet to red; each colour the atom gives off lights up as a line.
 const sw=small?150:260, sx0=small?w-sw-14:cx-sw/2, sy=h*(small?.07:.06), nm=x=>sx0+(x-390)/(700-390)*sw;
 const strip=ctx.createLinearGradient(sx0,0,sx0+sw,0);[[0,'rgba(120,60,200,.22)'],[.3,'rgba(40,120,230,.22)'],[.5,'rgba(40,180,90,.22)'],[.7,'rgba(240,200,40,.22)'],[1,'rgba(220,50,40,.22)']].forEach(([o,c])=>strip.addColorStop(o,c));
 ctx.fillStyle='#202028';ctx.beginPath();ctx.roundRect(sx0,sy,sw,14,4);ctx.fill();ctx.fillStyle=strip;ctx.beginPath();ctx.roundRect(sx0,sy,sw,14,4);ctx.fill();
 if(st.labels){text(ctx,'light from the atom',sx0+sw/2,sy+26,{align:'center',size:small?10:11,weight:600});
 }
 plan.drops.forEach((d,i)=>{if(d.p<=0)return;
  const x=X(-half*.55+i*half*.55), yu=Y(lv[d.u]), yd=Y(lv[d.d]), y=yu+(yd-yu)*smooth(d.p), col=dropColour((gaps[i]-lo)/(hi-lo||1));
  const done=d.p>=1, fade=done&&plan.drops[i+1]&&plan.drops[i+1].p>0?.45:1;
  ctx.globalAlpha=fade;trace(ctx,[[x,yu],[x,y]]);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.6;ctx.stroke();
  if(done){ctx.beginPath();ctx.moveTo(x,yd);ctx.lineTo(x-5,yd-9);ctx.lineTo(x+5,yd-9);ctx.closePath();ctx.fillStyle='rgba(20,23,28,.7)';ctx.fill();}
  else{ctx.beginPath();ctx.moveTo(x,y+2);ctx.lineTo(x-5,y-7);ctx.lineTo(x+5,y-7);ctx.closePath();ctx.fillStyle='rgba(20,23,28,.8)';ctx.fill();}
  if(done){TRAP.colours++;
   const ym=(yu+yd)/2, x1=Math.min(w-10,X(half)+(small?70:200)), pts=[];
   for(let j=0;j<=80;j++){const xx=x+8+(x1-x-8)*j/80;pts.push([xx,ym+Math.sin(j*.9)*4]);}
   trace(ctx,pts);ctx.strokeStyle=col.css;ctx.lineWidth=2.4;ctx.stroke();
   ctx.globalAlpha=1;ctx.save();ctx.shadowColor=col.css;ctx.shadowBlur=8;ctx.fillStyle=col.css;ctx.fillRect(nm(col.nm)-3,sy,6,14);ctx.restore();}
  ctx.globalAlpha=1;
 });
}
function drawFall(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, F=Physics.fall(st.mass,st.distance), small=w<520, warm='#c2410c';
 // Height against time, with a side view of the same throw at the left edge of the diagram.
 const col=small?w*.1:w*.07, x0=small?w*.2:w*.13, x1=small?w*.94:w*.5, ground=h*(small?.5:.76), topY=small?96:70, scaleA=Math.max(F.best,F.ref)*2;
 const X=t=>x0+t/F.T*(x1-x0), Y=hh=>ground-hh/scaleA*(ground-topY);
 const shade=ctx.createLinearGradient(0,ground,0,topY);shade.addColorStop(0,`rgba(245,158,66,${.24*Math.min(1,F.g/.8)})`);shade.addColorStop(1,'rgba(245,158,66,0)');
 ctx.fillStyle=shade;ctx.fillRect(col-18,topY,x1-col+18,ground-topY);
 trace(ctx,[[col-18,ground],[x1,ground]]);ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=1.6;ctx.stroke();
 // Candidate paths between the same two moments: stay put, a low throw, the real throw, a high throw.
 const unit=F.best>1e-9?F.best:F.ref, paths=[['Held at the ground',0,'#14171c'],['A low throw',.45*unit,'rgba(20,23,28,.4)'],[F.best>1e-9?'The real throw':'A throw',unit,accent],['A high throw',1.75*unit,'rgba(20,23,28,.4)']];
 const best=F.best>1e-9?2:0, u=Math.min(1,(st.since??st.t)*.18), t=u*F.T;
 const curve=apex=>Array.from({length:121},(_,i)=>{const s=F.T*i/120;return [X(s),Y(F.height(apex,s))];});
 paths.forEach(([,apex,c],i)=>{if(!apex)return;trace(ctx,curve(apex));if(i!==2)ctx.setLineDash([4,5]);ctx.strokeStyle=c;ctx.lineWidth=i===2?2.6:1.3;ctx.lineCap='round';ctx.stroke();ctx.setLineDash([]);});
 for(const [i,c] of [[0,'#14171c'],[2,accent]]){const p=[X(t),Y(F.height(paths[i][1],t))];ctx.beginPath();ctx.arc(p[0],p[1],5.5,0,TAU);ctx.fillStyle=c;ctx.fill();ctx.beginPath();ctx.arc(p[0],p[1],2,0,TAU);ctx.fillStyle='#fff';ctx.fill();}
 // The side view: the ball goes straight up and comes back to the hand.
 trace(ctx,[[col,ground],[col,topY]]);ctx.setLineDash([2,4]);ctx.strokeStyle='rgba(20,23,28,.15)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
 const by=Y(F.height(paths[2][1],t));ctx.beginPath();ctx.arc(col,by,7,0,TAU);ctx.fillStyle=accent;ctx.fill();
 ctx.beginPath();ctx.ellipse(col,ground+5,11,5,0,0,TAU);ctx.fillStyle='rgba(122,84,52,.55)';ctx.fill();
 if(!st.labels)return;
 const size=small?10:11;
 text(ctx,'height ↑',x0,topY-16,{size:10});text(ctx,'time →',x1,ground+32,{align:'right',size:10});
 text(ctx,'leave',X(0),ground+16,{align:'center',size,weight:600,color:'rgba(20,23,28,.75)'});text(ctx,'meet again',X(F.T),ground+16,{align:'right',size,weight:600,color:'rgba(20,23,28,.75)'});
 text(ctx,'side view',col,ground+28,{align:'center',size:9,color:'rgba(20,23,28,.55)'});
 if(F.g>1e-4)text(ctx,'clocks run slower down here',X(F.T*.5),ground-12,{align:'center',size:10,color:'rgba(180,83,15,.9)'});
 // Scoreboard: each path's clock compared with the held one, built up as the clocks travel.
 const px=small?w*.06:w*.56, pr=small?w*.94:w*.94, py=small?h*.6:h*.18, lh=small?17:24, mid=small?w*.58:w*.8, half=Math.min((pr-mid)*.9,mid-px-(small?88:120));
 text(ctx,small?'Each clock measures its path':'Each clock measures its path. With gravity, two effects:',px,py,{size:small?12:16,weight:700,color:'#14171c'});
 text(ctx,'higher up: clocks run faster (gain)',px,py+lh,{size:small?10:13,weight:600,color:warm});
 text(ctx,'moving: clocks run slower (loss)',px,py+lh*(small?1.9:1.8),{size:small?10:13,weight:600,color:accent});
 const parts=paths.map(([,apex])=>[F.bonusUntil(apex,t),F.costUntil(apex,t)]), full=Math.max(1e-9,...paths.map(([,a])=>Math.max(F.bonusUntil(a,F.T),F.costUntil(a,F.T))));
 const y0=py+lh*(small?3.1:3.2), rh=small?22:34;
 trace(ctx,[[mid,y0-rh*.5],[mid,y0+rh*(paths.length-.5)]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1;ctx.stroke();
 paths.forEach(([name],i)=>{const y=y0+i*rh,[gain,loss]=parts[i],net=gain-loss,isBest=i===best&&u>=1;
  if(isBest){ctx.fillStyle=rgba(accent,.08);ctx.beginPath();ctx.roundRect(px-8,y-rh*.45,pr-px+16,rh*.9,8);ctx.fill();}
  text(ctx,name,px,y,{size:small?10:12,weight:isBest?700:500,color:i===2?accent:'rgba(20,23,28,.75)'});
  const bh=small?6:8;ctx.fillStyle=rgba(warm,.75);ctx.fillRect(mid,y-bh-1,gain/full*half,bh);ctx.fillStyle=rgba(accent,.6);ctx.fillRect(mid-loss/full*half,y+1,loss/full*half,bh);
  const nx=mid+net/full*half;trace(ctx,[[nx,y-bh-4],[nx,y+bh+4]]);ctx.strokeStyle='#14171c';ctx.lineWidth=2.2;ctx.stroke();});
 const ny=y0+rh*(paths.length-.2)+6;
 text(ctx,'loss ←',mid-6,ny,{align:'right',size:9,color:'rgba(20,23,28,.5)'});text(ctx,'→ gain   | = total',mid+6,ny,{size:9,color:'rgba(20,23,28,.5)'});
 if(u>=1)pill(ctx,F.g>1e-4?'The path that keeps the most time is the arc a real ball follows':'No gravity: staying put keeps the most time',small?w/2:(px+pr)/2,small?h*.965:ny+lh*1.4,{align:'center',size:small?10:12,weight:600});
}

let gapBuffer=null;
function drawGap(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, G=Physics.gap(st.mass,st.distance), small=w<520;
 const u=Math.min(w,h)/12, k=TAU/(G.lambda*u), yb=h*(st.labels&&small?.3:.24), screen=st.labels?h*.8:h, cx=w/2, phase=st.t*TAU*.55, open=G.width!==Infinity;
 const half=open?Math.min(w*.45,G.width*u/2):w;
 // Huygens: the open gap acts as a row of in-phase sources; with no barrier the plane wave continues.
 const n=open?Math.max(6,Math.min(16,Math.ceil(G.width*u/(G.lambda*u)*4))):0, src=Array.from({length:n},(_,i)=>cx-half+(i+.5)/n*2*half);
 const ref=open?src.reduce((s,x)=>s+1/Math.sqrt(1+Math.hypot(x-cx,3*G.lambda*u)/(G.lambda*u)),0)/1.15:1;
 const cell=small?4:6, cols=Math.ceil(w/cell), rows=Math.ceil(screen/cell);
 gapBuffer=gapBuffer||document.createElement('canvas');
 if(gapBuffer.width!==cols||gapBuffer.height!==rows){gapBuffer.width=cols;gapBuffer.height=rows;}
 const g=gapBuffer.getContext('2d'), image=g.createImageData(cols,rows), data=image.data;
 const c=parseInt(accent.slice(1),16), ar=c>>16, ag=c>>8&255, ab=c&255;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=i*cell, y=j*cell;let f;
  if(!open||y<yb)f=Math.cos(k*y-phase);
  else{f=0;for(const sx of src){const r=Math.hypot(x-sx,y-yb);f+=Math.cos(k*(yb+r)-phase)/Math.sqrt(1+r/(G.lambda*u));}f/=ref;}
  const o=4*(j*cols+i), a=Math.min(1,Math.abs(f)*1.1);
  if(f>0){data[o]=ar;data[o+1]=ag;data[o+2]=ab;data[o+3]=a*150;}else{data[o]=20;data[o+1]=30;data[o+2]=50;data[o+3]=a*55;}
 }
 g.putImageData(image,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(gapBuffer,0,0,cols*cell,rows*cell);
 if(open){ctx.fillStyle='rgba(20,23,28,.82)';ctx.fillRect(0,yb-4,cx-half,8);ctx.fillRect(cx+half,yb-4,w-cx-half,8);}
 // Screen: time-averaged brightness from the single-gap pattern.
 if(!st.labels)return;
 const band=h*.08;ctx.fillStyle='rgba(255,255,255,.7)';ctx.fillRect(0,screen,w,h-screen);
 ctx.fillStyle='#1e1d1b';ctx.fillRect(w*.04,screen+6,w*.92,band);
 screenStrip(ctx,Array.from({length:201},(_,i)=>{const x=w*.04+w*.92*i/200, dx=x-cx, s=dx/Math.hypot(dx,screen-yb);return [x,open?Physics.singleSlit(st.mass,st.distance,s):1];}),screen+6,band);
 if(open&&G.sinMin<1&&(spec.show_reference||st.labels)){
  const L=screen-yb, tan=G.sinMin/Math.sqrt(1-G.sinMin*G.sinMin);
  ctx.setLineDash([4,5]);ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1.2;
  for(const sgn of [-1,1]){trace(ctx,[[cx,yb],[cx+sgn*L*tan,screen]]);ctx.stroke();}ctx.setLineDash([]);
 }
 if(st.labels){
  const size=small?10:11;
  pill(ctx,'WAVE COMING IN',cx,Math.max(16,yb-24),{align:'center',size,weight:600,spacing:'1px'});
  if(open)pill(ctx,`gap: ${(G.width/G.lambda).toFixed(1)} waves wide`,cx,yb+18,{align:'center',size:10,weight:500});
  else pill(ctx,'no barrier',cx,yb+18,{align:'center',size:10,weight:500});
  text(ctx,!open?'SCREEN · lit straight ahead':G.sinMin>=1?'SCREEN · lit on every side':'SCREEN · dashed: first dark bands',w*.04,screen+band+22,{size:10,weight:600,spacing:'.5px'});
 }
}

function clockDial(ctx,cx,cy,r,angle,accent){
 ctx.save();ctx.shadowColor='rgba(20,30,50,.14)';ctx.shadowBlur=18;ctx.shadowOffsetY=6;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fillStyle='#fff';ctx.fill();ctx.restore();
 ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.strokeStyle='rgba(20,23,28,.14)';ctx.lineWidth=1;ctx.stroke();
 for(let i=0;i<12;i++){const a=i*TAU/12;trace(ctx,[[cx+Math.sin(a)*r*.78,cy-Math.cos(a)*r*.78],[cx+Math.sin(a)*r*.9,cy-Math.cos(a)*r*.9]]);ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1.3;ctx.stroke();}
 ctx.lineCap='round';trace(ctx,[[cx,cy],[cx+Math.sin(angle)*r*.72,cy-Math.cos(angle)*r*.72]]);ctx.strokeStyle=accent;ctx.lineWidth=Math.max(2,r*.07);ctx.stroke();
 ctx.beginPath();ctx.arc(cx,cy,Math.max(2.5,r*.08),0,TAU);ctx.fillStyle=accent;ctx.fill();
}
// Coastlines as [longitude, latitude] pairs, simplified to about a degree; inland seas are drawn back as water.
const LAND=[
 [[-166,68],[-156,71],[-141,70],[-128,70],[-117,68.5],[-108,68],[-95,72],[-85,70],[-82,66],[-90,63.5],[-94,59],[-92,57],[-85,55],[-80,52],[-79,55],[-77,60],[-78,62.5],[-72,61],[-65,60],[-61,56],[-56,52],[-60,47],[-66,45],[-70,42],[-74,40.5],[-76,37],[-75.5,35],[-81,31.5],[-80,27],[-80.5,25.2],[-82,26.5],[-83,29.8],[-89,30.2],[-94,29.6],[-97.4,27.5],[-97.5,22],[-95.5,18.8],[-91,19],[-90.5,21],[-87,21.5],[-88,17],[-83.5,15],[-83.5,11],[-79.5,9],[-77.5,8.5],[-80,7.3],[-85.5,10],[-87.5,13],[-91.5,14],[-95,16],[-105.5,20],[-105.5,22.5],[-109,26.5],[-112.5,29.5],[-114.7,31.7],[-114,30],[-112,27.8],[-110,24],[-111,24.3],[-114,28],[-115.7,30.5],[-117.1,32.5],[-120.5,34.5],[-122.5,37.8],[-124.2,40.4],[-124,46],[-124.7,48.4],[-123,49],[-127,50.5],[-131,54],[-133,57],[-137.5,58.5],[-141,60],[-146,61],[-150,59.5],[-154,57.5],[-158,56.5],[-163,54.8],[-158,58.5],[-162,60],[-165,62],[-164.5,64.5],[-168,65.6]],
 [[-80,73.5],[-72,71],[-62,66.5],[-65,63],[-71,62.5],[-78,64.5],[-81,68],[-88,70]],
 [[-118,73],[-102,73],[-101,69],[-117,69]],
 [[-90,77],[-80,76.5],[-63,82],[-80,83],[-92,81]],
 [[-73,78],[-60,82],[-35,83.5],[-20,82],[-18,77],[-22,70.5],[-32,68],[-40,65],[-43,60],[-48,61],[-52,65],[-54,69.5],[-58,75.5],[-66,76.5]],
 [[-22.7,64],[-21.9,65.4],[-22.4,66.4],[-16,66.5],[-14.5,65.8],[-13.6,65],[-14.9,64.3],[-18.7,63.4],[-21,63.8]],
 [[-77.5,8.5],[-75.5,10.8],[-71.5,12.4],[-68,10.6],[-62,10.7],[-60,8.5],[-57,6],[-52,5],[-50,1.8],[-48.5,-1],[-44,-2.5],[-39,-3.5],[-35,-5.5],[-35,-9],[-38.5,-13],[-39,-17.8],[-40.5,-22],[-44.5,-23.2],[-48.5,-26],[-49,-28.6],[-53,-33.5],[-58.5,-34.5],[-57,-36.5],[-58,-38.5],[-62,-39],[-65,-41],[-64,-42.5],[-67.5,-46],[-66,-47.8],[-69,-50.5],[-68.5,-52.5],[-71,-54],[-74.5,-52],[-75.5,-47],[-73.5,-42],[-73.5,-37],[-71.5,-32],[-71.3,-28],[-70.3,-18.5],[-75,-15.3],[-79,-8],[-81.2,-5.5],[-80,-2],[-80,1],[-78.8,1.8],[-77.5,4],[-77.3,7]],
 [[-9.5,43],[-8.8,37],[-6,36.2],[-2,36.7],[.2,38.8],[3.2,41.9],[4,43.5],[7.5,43.8],[10,44],[12.3,41.7],[15.7,38],[16.6,39],[18.5,40.1],[16,41.9],[12.4,44.5],[12.3,45.4],[13.7,45.6],[15.5,43.5],[19.5,42],[19.4,40.2],[21,38],[22.8,36.5],[24,38.2],[23,40.5],[26.2,40.8],[26.2,40],[27,38.5],[28,36.7],[32,36.1],[36,36.6],[35.9,34.5],[34.5,31.5],[34.9,29.5],[36.9,25.5],[39,21.5],[42.8,16],[43.4,12.7],[45,12.8],[49,14.1],[52.2,15.6],[55.5,17.8],[57.8,19],[59.8,22.5],[58.5,23.6],[56.4,24.9],[56.3,26.3],[55.5,25.5],[54,24.2],[51.6,24.3],[51.2,26.1],[50.1,26.2],[48.5,28.5],[48,30],[50.2,30.2],[51.5,27.9],[54.5,26.6],[56.5,27.1],[57.3,25.7],[61.5,25.2],[66.5,25.4],[67.5,24],[70,21],[72.8,21.5],[73,19],[74.9,13.5],[76.5,8.6],[77.6,8.1],[78.3,9],[80.3,13.3],[80.2,15.8],[83.3,17.6],[86.9,20.8],[88.5,21.7],[91.8,22.4],[92.6,21],[94.3,16],[97.5,16.8],[98.5,13],[98.3,8.5],[100.2,5.6],[101.4,2.8],[103.5,1.3],[104.2,1.6],[103.4,4.2],[102.4,6.2],[100.3,8.4],[99.2,10.8],[100.5,13.5],[102.5,12],[105,8.6],[106.8,10.4],[109.2,11.6],[108.8,15.5],[106.6,17.5],[105.7,19],[107.5,21.5],[109.7,21.5],[110.3,20.3],[113.5,22.2],[117,23.5],[119.6,26],[121.9,30.8],[120.5,33.5],[119.2,35],[122.5,37],[118,38],[117.8,39.2],[121.5,40.9],[121.3,39],[124.3,39.9],[126.5,37.5],[126.5,34.5],[129.3,35.2],[129.5,37],[128,39.5],[129.7,41],[131,42.6],[135.5,43.8],[140.5,48.5],[141.4,52.2],[137,54],[135.3,54.8],[141,59],[149,59.4],[155,59.4],[157,57.8],[156.5,51],[158.5,52.8],[162,56.2],[163.5,59.9],[170,60],[179,62.3],[180,65],[190,66],[185,67.5],[180,69],[170,70],[161,69.5],[150,71.5],[140,72.5],[130,71],[127,73.5],[113,73.7],[106,77],[100,79.5],[95,76],[88,75.5],[80,73.5],[73,73],[69,73],[69,68.5],[60,69.8],[54,68.3],[44,68.4],[43.5,66.3],[40,66.4],[36.5,64.5],[34.7,66],[32.5,67],[41,67.8],[38,69],[33,69.4],[28,71],[23,70.6],[18.5,69.8],[14.5,67.9],[12.5,65.5],[10,64],[5.1,62],[5,59.5],[6.5,58],[8,58],[10.6,59.4],[11.5,58.3],[12.7,56],[14.3,55.6],[16.4,56.6],[18,59.2],[17.5,61],[21.3,64.5],[25.3,65.6],[22.5,63],[21.3,61],[21.5,60.6],[25,60.2],[28.5,60.5],[24,59.3],[23.5,58.4],[21.1,57],[21.3,55.2],[19.8,54.4],[18.4,54.8],[14.5,53.9],[12.5,54.4],[10.9,54],[9.9,54.8],[10.5,57.5],[8.6,57.1],[8.1,55.5],[8.6,53.9],[5,53.4],[4.2,52],[3.3,51.3],[1.6,50.9],[-1.4,49.6],[-1.9,48.7],[-4.7,48.4],[-2.2,47.2],[-1.2,46],[-1.5,43.5],[-4,43.5],[-8,43.7],[-9.3,43.1]],
 [[-5.7,50],[1.4,51.2],[1.7,52.7],[0,53.5],[-1.6,55.5],[-2,57.6],[-3,58.6],[-5,58.6],[-6.2,57.5],[-5.6,55.3],[-3,54.9],[-3.2,53.4],[-4.6,53.3],[-4.2,52.3],[-5.3,51.7],[-3.2,51.4]],
 [[-6,52.2],[-6.2,54],[-5.5,54.9],[-7.3,55.3],[-10,54.2],[-9.8,52.1],[-8.4,51.6]],
 [[-17,21],[-16.5,24],[-13,27.7],[-9.8,29.8],[-9.6,32.5],[-6.8,34],[-5.9,35.8],[-2,35.1],[3,36.8],[9.8,37.3],[11,36.9],[10.2,34.3],[11.5,33.1],[15.2,32.3],[19.5,30.3],[20.1,32.3],[23.5,32.4],[25.2,31.6],[29.5,31],[32.3,31.3],[34.2,31.2],[34.9,29.5],[34.2,27.8],[32.6,29.9],[33.6,27.3],[35.5,23.9],[37.2,21],[38.5,18],[39.7,15.1],[42.4,12.5],[43.4,11.6],[44.5,10.4],[47.5,11.2],[51.2,11.8],[51,10.4],[49.8,7],[47.9,4.5],[43.6,.6],[40.9,-2.1],[39.2,-4.7],[39.7,-7.9],[40.5,-10.5],[40.6,-15.5],[37,-17.9],[35.4,-22.1],[35.5,-24],[32.8,-25.8],[32.4,-28.6],[30,-31.3],[27.5,-33.5],[25.6,-34],[22,-34.2],[20,-34.8],[18.4,-34.2],[17.9,-31.5],[15.2,-27],[14.5,-22.9],[11.8,-17.3],[12.3,-13.5],[13.6,-11.5],[13.2,-8.8],[12.2,-6],[9.4,-1.5],[9.8,2.8],[9.7,3.8],[8.5,4.5],[6,4.3],[4.5,6.3],[2,6.3],[-2,4.8],[-4,5.2],[-7.5,4.4],[-9.7,5.6],[-11.4,6.9],[-13.2,8.9],[-15,10.9],[-16.8,13],[-17.5,14.7],[-16.3,19]],
 [[49.3,-12],[50.5,-15.5],[49.8,-17],[47.1,-24.9],[45.2,-25.5],[43.7,-22.6],[43.3,-21],[44.3,-16.8],[46.3,-15.7],[48,-13.7]],
 [[79.8,6.1],[80.3,9.8],[81.9,7.4],[81.2,6.2]],
 [[95.3,5.6],[97.5,5.2],[100.4,2.3],[103.7,-1],[106,-3.2],[105.8,-5.8],[104.5,-5.9],[102.3,-4],[100.5,-1.2],[98.7,1.7],[96,4.2]],
 [[105.2,-6.8],[108.5,-6.4],[111,-6.4],[114.5,-7.8],[114.4,-8.7],[111,-8.2],[108.3,-7.8],[106,-7.4]],
 [[109,1.9],[110.4,1.7],[113,3.2],[115.4,5],[117,7],[119.2,5.2],[118.2,4.3],[117.8,1.8],[116.5,-1.6],[116,-3.9],[114.5,-3.9],[111.4,-3.2],[110.2,-1.7],[109,.4]],
 [[119.5,-5.5],[120.5,-2.5],[121,1.2],[124.8,1.5],[121.5,-.8],[123.3,-4.8],[121,-3],[120.5,-5.6]],
 [[131,-1.2],[134,-.9],[137.8,-1.5],[141,-2.6],[145.7,-4.8],[147.6,-6.1],[148,-8.1],[150.8,-10.3],[147,-10.1],[144,-7.8],[141,-9.1],[138.5,-8.3],[137.8,-5.5],[134.5,-4],[132,-2.9]],
 [[120.6,18.5],[122.3,18.3],[122,16.2],[124,13],[121.5,13.7],[120,14.8],[119.9,16.4]],
 [[122,7],[126.6,7.3],[125.4,9.8],[123.8,8.5]],
 [[120.2,22.7],[121,25.3],[121.9,24.6],[120.8,21.9]],
 [[130,31.3],[131.5,31.5],[132,33.8],[135,33.5],[137,34.6],[139.8,35],[141,37],[142,39.5],[141.5,41.4],[140,40.5],[139.5,38],[136.8,37.2],[133,35.5],[130.9,34.2],[129.6,33.2]],
 [[140,41.5],[141.7,42.6],[145.5,43.3],[143,44.5],[141.7,45.4],[141.3,43.3],[140.3,42.6]],
 [[113.5,-22.5],[114.1,-26],[115,-34.2],[117.9,-35.1],[123.5,-33.9],[126,-32.3],[131,-31.5],[134.5,-32.7],[137.8,-35.6],[138.5,-34.8],[140,-37.5],[143.5,-38.8],[146.3,-39.1],[150,-37.5],[151.3,-33.8],[153.6,-28.2],[153,-25.3],[150.8,-22.5],[146.3,-19],[145.4,-15],[143.5,-14],[142.5,-10.7],[141.6,-12.9],[141.5,-16.5],[139.3,-17.4],[135.9,-15],[136.7,-12.2],[132.6,-11.5],[130.1,-13.2],[129.3,-15],[127,-14],[125,-14.5],[122.2,-17.2],[121,-19.6],[117,-20.6],[114.2,-21.9]],
 [[144.6,-40.7],[148.3,-40.9],[148,-43.2],[146,-43.6],[145.2,-42.2]],
 [[172.7,-34.4],[174.6,-36.2],[178.5,-37.7],[177,-39.6],[175.2,-41.5],[174.6,-39.9],[173.8,-39.1],[174.4,-37]],
 [[172.7,-40.5],[174.3,-41.7],[173.2,-43.4],[171.2,-44.4],[169,-46.6],[166.5,-46],[166.6,-45.2],[168.5,-44],[171.1,-42.3]],
 [...Array.from({length:37},(_,i)=>{const lon=-180+i*10;return [lon,-70+3*Math.sin(lon*.05)+(lon>-75&&lon<-55?6:0)];}),[180,-90],[-180,-90]],
];
const SEAS=[
 [[28,41.6],[28.6,43.5],[30.7,46.5],[33,45.8],[32.5,45.3],[33.5,44.5],[36.5,45.2],[38.2,46.6],[39.5,47.2],[37.7,44.6],[41.6,41.6],[36.7,41.3],[35,42],[31.5,41.2],[29,41.2]],
 [[47,44.5],[49,46.5],[51.5,47],[53,45],[51.3,44.5],[52.8,41.5],[54,39],[53.9,37.3],[50.3,37.4],[49,38.5],[49.5,40.3],[47.5,42.9]],
];
const ICE=new Set([4,LAND.length-1]);
const earthCache=new Map();
// A globe in orthographic projection, centred on the given latitude and longitude; cached per size and view.
function earthImage(r,lat,lon){
 const key=`${Math.round(r)}|${lat}|${lon}`;if(earthCache.has(key))return earthCache.get(key);
 const size=Math.ceil(2*r+4), c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'), o=size/2;
 const p0=lat*Math.PI/180, l0=lon*Math.PI/180;
 const proj=([lo,la])=>{const p=la*Math.PI/180, l=lo*Math.PI/180-l0, x=Math.cos(p)*Math.sin(l), y=Math.cos(p0)*Math.sin(p)-Math.sin(p0)*Math.cos(p)*Math.cos(l), z=Math.sin(p0)*Math.sin(p)+Math.cos(p0)*Math.cos(p)*Math.cos(l);
  // Points on the far side are pushed to the rim so shapes crossing the edge stay closed.
  if(z<0){const k=Math.hypot(x,y)||1;return [o+x/k*r,o-y/k*r];}return [o+x*r,o-y*r];};
 const sea=g.createRadialGradient(o-r*.35,o-r*.35,r*.1,o,o,r);sea.addColorStop(0,'#6fb2ee');sea.addColorStop(.6,'#2b6cc4');sea.addColorStop(1,'#163a7a');
 g.beginPath();g.arc(o,o,r,0,TAU);g.fillStyle=sea;g.fill();g.save();g.clip();
 const visible=([lo,la])=>{const p=la*Math.PI/180, l=lo*Math.PI/180-l0;return Math.sin(p0)*Math.sin(p)+Math.cos(p0)*Math.cos(p)*Math.cos(l)>0;};
 const fill=(poly,color)=>{if(!poly.some(visible))return;const pts=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];
   const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3));for(let k=0;k<n;k++)pts.push(proj([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]));}
  g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=color;g.fill();};
 // Antarctica wraps the pole, so it is drawn only when the view looks from the south.
 LAND.forEach((poly,i)=>{if(i===LAND.length-1&&lat>=0)return;fill(poly,ICE.has(i)?'#eef2f4':'#6f9a58');});
 SEAS.forEach(poly=>fill(poly,'#3577cf'));
 const shade=g.createRadialGradient(o-r*.4,o-r*.4,r*.2,o,o,r*1.02);shade.addColorStop(0,'rgba(255,255,255,.12)');shade.addColorStop(.7,'rgba(10,20,40,0)');shade.addColorStop(1,'rgba(10,20,40,.35)');
 g.fillStyle=shade;g.fillRect(0,0,size,size);g.restore();
 earthCache.set(key,c);return c;
}
function drawEarth(ctx,x,y,r,{lat=20,lon=10}={}){
 const air=ctx.createRadialGradient(x,y,r*.9,x,y,r*1.5);air.addColorStop(0,'rgba(120,180,255,.35)');air.addColorStop(1,'rgba(120,180,255,0)');ctx.fillStyle=air;ctx.beginPath();ctx.arc(x,y,r*1.5,0,TAU);ctx.fill();
 const img=earthImage(r,lat,lon);ctx.drawImage(img,x-img.width/2,y-img.height/2);
 const night=ctx.createLinearGradient(x-r,0,x+r,0);night.addColorStop(.55,'rgba(10,20,40,0)');night.addColorStop(1,'rgba(10,20,40,.3)');
 ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.clip();ctx.fillStyle=night;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
}
function drawRocket(ctx,x,y,size,dir,thrust,t,jet){
 ctx.save();ctx.translate(x,y);ctx.scale(dir,1);
 if(jet){
  // A steady jet always burns from the nozzle; an active push flares it longer and brighter. The gentle flicker is
  // driven by the scene time t, never a clock or randomness, so a seeked frame is identical.
  const flick=.9+.1*Math.sin(t*9)*Math.sin(t*5.7), reach=(thrust?1.5:.8)*flick, spread=thrust?.26:.18, bright=thrust?.95:.82;
  const flame=ctx.createLinearGradient(-size*(.9+reach),0,-size*.9,0);flame.addColorStop(0,'rgba(255,170,60,0)');flame.addColorStop(.6,`rgba(255,150,45,${(bright*.55).toFixed(3)})`);flame.addColorStop(1,`rgba(255,138,38,${bright.toFixed(3)})`);
  ctx.beginPath();ctx.moveTo(-size*.9,-size*spread);ctx.quadraticCurveTo(-size*(.9+reach),0,-size*.9,size*spread);ctx.closePath();ctx.fillStyle=flame;ctx.fill();
  // A hot inner core keeps the jet legible on the dark background.
  const core=ctx.createLinearGradient(-size*(.9+reach*.55),0,-size*.9,0);core.addColorStop(0,'rgba(255,241,205,0)');core.addColorStop(1,`rgba(255,244,214,${(bright*.9).toFixed(3)})`);
  ctx.beginPath();ctx.moveTo(-size*.9,-size*spread*.52);ctx.quadraticCurveTo(-size*(.9+reach*.55),0,-size*.9,size*spread*.52);ctx.closePath();ctx.fillStyle=core;ctx.fill();
 }else if(thrust){const f=.7+.3*Math.sin(t*40)*Math.sin(t*23);const flame=ctx.createLinearGradient(-size*1.9,0,-size*.9,0);flame.addColorStop(0,'rgba(255,170,60,0)');flame.addColorStop(1,'rgba(255,140,40,.9)');
  ctx.beginPath();ctx.moveTo(-size*.9,-size*.22);ctx.quadraticCurveTo(-size*(1.3+.6*f),0,-size*.9,size*.22);ctx.closePath();ctx.fillStyle=flame;ctx.fill();}
 ctx.beginPath();ctx.moveTo(size,0);ctx.quadraticCurveTo(size*.55,-size*.36,-size*.9,-size*.3);ctx.lineTo(-size*.9,size*.3);ctx.quadraticCurveTo(size*.55,size*.36,size,0);ctx.closePath();
 const hull=ctx.createLinearGradient(0,-size*.35,0,size*.35);hull.addColorStop(0,'#ffffff');hull.addColorStop(1,'#cfd6e0');ctx.fillStyle=hull;ctx.fill();ctx.strokeStyle='rgba(20,23,28,.35)';ctx.lineWidth=1;ctx.stroke();
 ctx.beginPath();ctx.moveTo(-size*.55,-size*.3);ctx.lineTo(-size*.95,-size*.62);ctx.lineTo(-size*.9,-size*.3);ctx.closePath();ctx.fillStyle='#e04f2c';ctx.fill();
 ctx.beginPath();ctx.moveTo(-size*.55,size*.3);ctx.lineTo(-size*.95,size*.62);ctx.lineTo(-size*.9,size*.3);ctx.closePath();ctx.fill();
 ctx.beginPath();ctx.arc(size*.35,0,size*.13,0,TAU);ctx.fillStyle='#5aa9ff';ctx.fill();ctx.strokeStyle='rgba(20,23,28,.4)';ctx.stroke();
 ctx.restore();
}
function drawTwinTrip(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, v=Physics.speed(st.mass), g=Physics.gamma(v), T=Physics.turnaround(st.distance), H=2*T, small=w<520;
 // The trip runs once per chapter and then waits at the reunion.
 const tc=Math.min(H,(st.since??st.t)*.42*Math.max(1,H/4.8)), leg=tc<=T?tc/T:(H-tc)/T, moving=v>.001&&tc>0&&tc<H;
 const xE=w*(small?.16:.14), xS=w*(small?.86:.84), yTrip=h*(st.labels&&small?.33:.24), r=Math.min(w,h)*.055;
 // The route, Earth and the destination star.
 ctx.setLineDash([3,6]);trace(ctx,[[xE+r*1.3,yTrip],[xS-r*1.1,yTrip]]);ctx.strokeStyle='rgba(20,23,28,.2)';ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
 drawEarth(ctx,xE,yTrip,r);drawStar(ctx,xS,yTrip,r*.75,v>.001?1:.35);
 const rx=v>.001?xE+r*1.9+(xS-xE-r*3.7)*leg:xE+r*1.9, ry=yTrip-(v>.001?0:r*1.2);
 drawRocket(ctx,rx,ry,r*.75,tc<=T?1:-1,moving,st.t);
 // Ages: two bars that grow with each twin's own time; the gap between them is the whole story.
 const x0=w*(small?.4:.3), x1=w*(small?.82:.74), full=x1-x0, bh=small?14:18, rows=[[tc,'#14171c','Home twin',h*(small?.66:.62)],[tc/g,accent,'Traveller',h*(small?.8:.76)]];
 // A small clock (one turn per year of that twin's own time) and one notch per birthday.
 const cr=bh*.95;
 for(const [years,color,name,y] of rows){
  ctx.fillStyle='rgba(20,23,28,.07)';ctx.beginPath();ctx.roundRect(x0,y-bh/2,full,bh,bh/2);ctx.fill();
  if(years>0){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x0,y-bh/2,Math.max(bh,full*years/H),bh,bh/2);ctx.fill();}
  for(let i=1;i<H-1e-9;i++){const x=x0+full*i/H;trace(ctx,[[x,y-bh/2],[x,y+bh/2]]);ctx.strokeStyle=i<=years?'rgba(255,255,255,.85)':'rgba(20,23,28,.12)';ctx.lineWidth=1.5;ctx.stroke();}
  clockDial(ctx,x0-cr-12,y,cr,years*TAU,color);
  if(st.labels){text(ctx,name,x0-2*cr-24,y,{align:'right',size:small?11:13,weight:600,color:color==='#14171c'?'rgba(20,23,28,.8)':accent});
   text(ctx,`${years.toFixed(1)} yr`,x0+Math.max(bh,full*years/H)+10,y,{size:small?11:12,weight:600,color:'rgba(20,23,28,.7)'});}
 }
 if(st.labels){
  text(ctx,'EARTH',xE,yTrip+r*1.9,{align:'center',size:10,weight:600,spacing:'1.5px'});
  text(ctx,'STAR',xS,yTrip+r*1.9,{align:'center',size:10,weight:600,spacing:'1.5px'});
  if(tc>=H-1e-6&&v>.001)pill(ctx,`traveller: ${(H-H/g).toFixed(1)} years younger`,w/2,h*(small?.93:.9),{align:'center',size:small?11:13,weight:600});
 }
}

// Twin paths: one layout shared by drawing and dragging, so the handle sits exactly on the turnaround.
function pathsLayout(w,h,st){
 // Previews (no labels) use the wide layout with small margins, whatever their size.
 const small=w<520&&st.labels!==false, v=Physics.speed(st.mass), T=Physics.turnaround(st.distance), H=2*T, Hmax=2*Physics.turnaround(2.5);
 const top=st.labels===false?12:small?104:64, bottom=h*(small?.58:.74), k=Math.min((bottom-top)/Hmax,(w*(small?.62:.32))/(.9*Hmax/2+.6));
 const x0=w*(small?.2:.14), map=(x,t)=>[x0+x*k,bottom-t*k];
 return {small,v,T,H,k,x0,top,bottom,map,kink:map(v*T,T)};
}
// Why a moving clock ticks slowly: light crosses a light clock at the same speed for everyone, so on the moving
// rocket (seen from Earth) it must zigzag farther between the mirrors and each tick takes longer.
// Two light clocks. Seen from Earth: Earth's clock (top) has light going straight up and down; the rocket's clock
// (bottom) flies right at v, so its light, keeping light speed, must slant to hit the moving mirrors and ticks
// sqrt(1 - v^2) as often. A scene may name one chapter (crew_view) seen from the rocket instead: the rocket's clock
// stands still and Earth's flies left, so Earth's clock is the slow one. Light keeps one speed on screen in every
// chapter, set so the planned speed crosses the stage once in the longest chapter. During playback the picture holds
// once the moving clock reaches the far edge; when the viewer drives the controls it starts again instead. The ratio
// pill can wait for a chapter (ratio_from) or a sentence (ratio_lines); the tick counters are hidden while the speed
// changes.
const LIGHTCLOCK={crew:false};
function drawLightClocks(ctx,w,h,spec,st,{vplan}={}){
 const accent=st.dark?'#8fb0ff':ACCENT[spec.accent]||ACCENT.blue, dark=inkOf(st), light=st.dark?'#f59e0b':'#d97706', small=w<520, v=Physics.speed(st.mass), since=Math.max(0,(st.since??st.t)-1);
 const L=small?h*.13:Math.min(h*.24,130), lanes=small?[h*.33,h*.7]:[h*.3,h*.7], xa=w*(small?.16:.12), xb=w*(small?.9:.88);
 const last=(st.chapters?.length??0)-1, crew=Number.isInteger(spec.crew_view)&&st.stage===spec.crew_view&&!st.live;
 if(st.since!==undefined)LIGHTCLOCK.crew=crew;
 const spans=(st.chapters||[]).map(c=>c.end-c.start+1), span=spans.length?Math.max(6,...spans):18;
 const c=Math.min(L/1.1,(xb-xa)/(Math.max(vplan??Physics.speed(spec.mass),.2)*span)), slow=1/Physics.lightTick(v), moving=v>.01;
 const bounce=y=>{const f=((y%2)+2)%2;return f<1?f:2-f;}, step=L/c/5;
 // The story clock: during playback it stops when the moving clock reaches the far edge, so the picture holds there.
 // After playback it keeps holding until the viewer moves a control.
 const driving=st.live&&!!st.touched, now=moving&&!driving?Math.min(since,.999*(xb-xa)/(v*c)):since;
 const mirrors=(x,y0)=>{ctx.lineCap='round';for(const y of [y0-L/2,y0+L/2]){trace(ctx,[[x-18,y],[x+18,y]]);ctx.strokeStyle=inkOf(st,.75);ctx.lineWidth=3;ctx.stroke();}};
 const photon=(x,y)=>{const g=st.dark?18:12, glow=ctx.createRadialGradient(x,y,0,x,y,g);glow.addColorStop(0,rgba(light,st.dark?.75:.5));glow.addColorStop(1,rgba(light,0));ctx.fillStyle=glow;ctx.fillRect(x-g,y-g,2*g,2*g);
  ctx.beginPath();ctx.arc(x,y,4,0,TAU);ctx.fillStyle=light;ctx.fill();};
 const dots=pts=>{ctx.fillStyle=rgba(light,.65);for(const [x,y] of pts){ctx.beginPath();ctx.arc(x,y,1.9,0,TAU);ctx.fill();}};
 const path=pts=>{trace(ctx,pts);ctx.setLineDash([3,4]);ctx.strokeStyle=rgba(light,.5);ctx.lineWidth=1.4;ctx.stroke();ctx.setLineDash([]);};
 const iconY=y=>y+L/2+(small?16:22);
 const icon=(who,x,y)=>who==='earth'?drawEarth(ctx,x,iconY(y),small?9:12):drawRocket(ctx,x,iconY(y),small?12:16,1,
  !crew&&moving&&st.stage===last&&!st.live&&st.mass<.99,st.t);
 // The clock at rest in this view: light straight up and down. Dots mark equal steps of time along its path.
 const still=crew?{who:'rocket',y:lanes[1],x:xb}:{who:'earth',y:lanes[0],x:xa}, stillTicks=now*c/L;
 path([[still.x,still.y+L/2],[still.x,still.y-L/2]]);dots(Array.from({length:6},(_,k)=>[still.x,still.y-L/2+k*L/5]));
 icon(still.who,still.x,still.y);mirrors(still.x,still.y);photon(still.x,still.y+L/2-bounce(stillTicks)*L);
 // The moving clock: it travels at v, and its light, keeping light speed, climbs at only sqrt(1 - v^2) of it, so each
 // crossing takes more equal time steps.
 const mover=crew?{who:'earth',y:lanes[0],x0:xb,dir:-1}:{who:'rocket',y:lanes[1],x0:xa,dir:1};
 // A lap is a whole number of round trips, so each new lap starts with the light on the bottom mirror.
 const trip=2*L/(c*slow), lap=Math.max(trip,Math.floor((xb-xa)/(Math.max(v,.01)*c)/trip)*trip), s0=moving&&driving?Math.floor(since/lap)*lap:0, x=mover.x0+mover.dir*v*c*(now-s0), moverTicks=now*c*slow/L;
 const at=t=>[mover.x0+mover.dir*v*c*(t-s0),mover.y+L/2-bounce(t*c*slow/L)*L];
 if(moving){path(Array.from({length:161},(_,i)=>at(s0+(now-s0)*i/160)));dots(Array.from({length:Math.floor((now-s0)/step)+1},(_,k)=>at(s0+k*step)));}
 else{path([[mover.x0,mover.y+L/2],[mover.x0,mover.y-L/2]]);dots(Array.from({length:6},(_,k)=>[mover.x0,mover.y-L/2+k*L/5]));}
 icon(mover.who,x,mover.y);mirrors(x,mover.y);photon(...at(now));
 if(!st.labels)return;
 const size=small?11:13, ticks=n=>`${n} tick${n===1?'':'s'}`, tint=who=>who==='earth'?dark:accent;
 pill(ctx,crew?'SEEN FROM THE ROCKET':'SEEN FROM EARTH',small?14:20,small?16:24,{size:small?10:11,weight:700,spacing:'1.2px',color:'rgba(20,23,28,.8)'});
 // The tick counters are exact only while the speed holds, so they are left out while it changes.
 if(st.stage!==last&&!st.live){
  // Each clock's own icon says whose it is, so its counter is only the count.
  const label=(who,n,cx,y,side,moves)=>{const room=small?64:84, left=side<0||cx+28+room>w;
   if(small&&moves)return text(ctx,ticks(Math.floor(n)),clamp(cx,36,w-36),y-L/2-14,{align:'center',size,weight:600,color:tint(who)});
   text(ctx,ticks(Math.floor(n)),left?cx-28:cx+28,y-L/2+4,{align:left?'right':'left',size,weight:600,color:tint(who)});};
  label(still.who,stillTicks,still.x,still.y,1,false);label(mover.who,moverTicks,x,mover.y,mover.dir,true);
 }
 const ratio=Math.round(slow*100)/10, shown=Number.isInteger(ratio)?String(ratio):ratio.toFixed(1);
 const line=spec.ratio_lines?.[st.stage], said=line===undefined?since>6&&st.stage>=(spec.ratio_from??0):(st.chapters?.[st.stage]?.lines?.[line]?.start??0)-(st.chapters?.[st.stage]?.start??0)<=(st.since??0);
 if(!crew&&moving&&said)pill(ctx,`${shown} ticks to ${crew?'rocket’s':'Earth’s'} 10`,w/2,small?h*.94:h*.9,{align:'center',size:small?11:13,weight:600});
}

// Einstein's train: lightning strikes both ends of a train as it passes a platform. Seen from the platform the strikes
// are simultaneous: the light from each spreads at light speed from where it struck, meets the person halfway between
// the strikes together, and reaches the rider, who moves toward the front, front first. Seen from the train, the train
// stands still and the platform (with its clouds) slides back, shortened by gamma; both ends are equally far from the
// rider and light keeps one speed, so the front must have been struck first, earlier by Physics.simulGap. The train's
// own length always spans the same width, so light keeps one speed on screen in both views. Seven chapters: at rest;
// the platform's view; the rider's arrivals; the change to the train's view; the front-first strikes; the size of the
// gap; and no single "now". The last two hold the result, and the controls drive the replay afterwards. Story time runs
// six times slower than playback; each platform replay holds once its flashes have arrived.
const SIMUL={show:false,gap:0};
function simulTrain(ctx,x0,x1,top,bottom,accent,alpha,n){
 // The front (right) end has a rounder nose and a headlight, the back end a red lamp. The window count stays the same
 // when the moving train is shorter, so the rider stays in the middle window.
 const H=bottom-top, len=x1-x0, cell=len/n, rf=Math.min(H*.45,26), rb=Math.min(H*.18,8), ly=top+H*.88;
 const box=(x,y,w,h,r)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);};
 ctx.save();ctx.globalAlpha=alpha;
 box(x0,top,len,H,[rb,rf,3,3]);ctx.fillStyle='#f8fafc';ctx.fill();ctx.strokeStyle=rgba(accent,.8);ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle=rgba(accent,.78);ctx.fillRect(x0+1,top+H*.7,len-2,H*.09);
 for(let i=0;i<n;i++){box(x0+cell*i+cell*.2,top+H*.14,cell*.6,H*.42,3);ctx.fillStyle='rgba(186,206,234,.85)';ctx.fill();}
 const lamp=ctx.createRadialGradient(x1-7,ly,0,x1-7,ly,16);lamp.addColorStop(0,'rgba(255,236,170,.95)');lamp.addColorStop(1,'rgba(255,236,170,0)');
 ctx.fillStyle=lamp;ctx.fillRect(x1-23,ly-16,32,32);ctx.beginPath();ctx.arc(x1-7,ly,3.2,0,TAU);ctx.fillStyle='#fcd34d';ctx.fill();
 ctx.beginPath();ctx.arc(x0+6,ly,2.6,0,TAU);ctx.fillStyle='#dc2626';ctx.fill();
 ctx.restore();
}
function simulBolt(ctx,x,y0,y1,seed,alpha){
 if(alpha<=.01)return;
 const pts=[[x+(hash(seed)-.5)*14,y0]];
 for(let i=1;i<7;i++){const f=i/7;pts.push([x+(hash(seed+i*1.7)-.5)*(30*(1-f)+6),y0+(y1-y0)*f]);}
 pts.push([x,y1]);
 ctx.save();ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.lineCap='round';
 trace(ctx,pts);ctx.strokeStyle='rgba(109,40,217,.22)';ctx.lineWidth=10;ctx.stroke();
 trace(ctx,pts);ctx.strokeStyle='#facc15';ctx.lineWidth=3.6;ctx.stroke();
 trace(ctx,pts);ctx.strokeStyle='#fffdf2';ctx.lineWidth=1.3;ctx.stroke();
 ctx.restore();
}
function drawSimultaneity(ctx,w,h,spec,st){
 const small=w<520, accent=ACCENT[spec.accent]||ACCENT.blue, amber='#d97706', ink='#14171c', mint='#0e9f7a';
 const preview=st.since===undefined, live=!!st.live, last=(st.chapters?.length||5)-1, stage=preview?1:live?last:st.stage;
 const own=live||stage===last, v=stage===0?0:Physics.simulSpeed(own?st.mass:spec.mass), L=Physics.simulLength(own?st.distance:(spec.distance||1));
 const g=Physics.simulGamma(v), gap=Physics.simulGap(v,L), trainView=stage>=3, S=6, still=stage>=5&&!live;
 if(!preview){SIMUL.show=live||stage>=5;SIMUL.gap=gap;}
 const ch=st.chapters?.[stage], c0=ch?.start||0, at=i=>ch?.lines?.[i]?ch.lines[i].start-c0:1+4*i, since=preview?0:Math.max(0,st.since);
 const trainPx=small?w*.64:Math.min(w*.56,760), k=trainPx/L;
 const cx=w/2, yPlat=h*(small?.74:.77), platH=h*(small?.075:.085), platTop=platH*.42, yFace=yPlat+platTop, yGround=yPlat+platH+(small?12:16);
 const trainH=small?Math.min(h*.16,86):Math.min(h*.17,120), top=yPlat-trainH, nWin=2*Math.round((trainPx/(trainH*.62)-1)/2)+1;
 const rHead=trainH*(small?.1:.085), yEye=top+trainH*.3, yFeet=yPlat+platTop*.8, yHead=yFeet-trainH*.56+rHead;
 // Where things are. Platform view: platform time t is zero at the strikes, which hit the train's ends together.
 // Train view: train time tau is zero at the front strike; the back end is struck gap later.
 let drift=0, tiles=1;
 const P={};
 if(!trainView){
  P.arr=Physics.simulArrivals(v,L);P.cx=w/2-(stage>0?v*(P.arr.back+.25)*k/2:0);
  P.half=L/g/2;P.xF=P.cx+P.half*k;P.xB=P.cx-P.half*k;P.dP=Math.hypot(P.half*k,yHead-yEye)/k;
  P.ts=preview?0:stage===0?Math.max(at(0)+1.6,at(1)+.8-P.dP*S):stage===1?Math.max(at(0)+3,at(1)+.8-P.dP*S):Math.max(at(0)+1,at(1)+.25-P.arr.front*S);
  P.hold=stage===1?P.dP+.45:stage===2?P.arr.back+.25:1e9;
  P.raw=preview?.22:(since-P.ts)/S;P.t=Math.min(P.raw,P.hold);P.frozen=P.raw>P.hold?smooth((P.raw-P.hold)*S):0;P.xr=P.cx+v*P.t*k;
 }else{
  // One train clock runs through chapters 4 and 5: the platform slides past first, and the strikes come with
  // chapter 5's third sentence. The last two chapters hold the result where chapter 5 left it.
  const loop=(gap+L/2+1.2)*S+1.5, c4=st.chapters?.[4], strikeAt=c4?.lines?.[2]?c4.lines[2].start+.3:null, now=c0+since;
  P.tau=live?(since%loop)/S-.3:strikeAt===null?gap+L/2+2:stage<=4?(now-strikeAt)/S:Math.max((c4.end-strikeAt)/S,gap);
  P.xF=cx+L/2*k;P.xB=cx-L/2*k;P.xP=cx-v*(P.tau-v*L/2)*k;
  drift=P.xP-cx;tiles=1/g;
 }
 // Sky with storm cloud (fixed to the ground, so it slides with the platform in the train view), and the ground.
 const sky=ctx.createLinearGradient(0,0,0,yPlat);sky.addColorStop(0,'#c9d2df');sky.addColorStop(1,'#eef1f5');ctx.fillStyle=sky;ctx.fillRect(0,0,w,yPlat);
 const sinceStrike=trainView?Math.min(...[P.tau*S,(P.tau-gap)*S].filter(e=>e>=0),1):P.raw*S;
 if(!still&&sinceStrike>=0&&sinceStrike<.35){ctx.fillStyle=`rgba(255,255,255,${.3*(1-sinceStrike/.35)})`;ctx.fillRect(0,0,w,yPlat);}
 ctx.fillStyle='#e9e4da';ctx.fillRect(0,yPlat,w,h-yPlat);ctx.fillStyle='#ddd6c9';ctx.fillRect(0,yPlat+platH,w,h*.02);
 const cloudY=h*(small?.08:.09), span=w*1.3;
 for(let i=0;i<13;i++){const x=((w*(i/12)*1.3+(hash(i*4.1)-.5)*w*.08+drift)%span+span)%span-w*.15, y=cloudY+hash(i*2.3)*h*.03, r=w*(.06+.05*hash(i*1.9));
  ctx.fillStyle=`rgba(120,132,152,${.12+.08*hash(i*3.7)})`;ctx.beginPath();ctx.ellipse(x,y,r,r*.32,0,0,TAU);ctx.fill();}
 const burn=(x,y,r,e=9,a=1)=>{ctx.save();ctx.globalAlpha=a*(.55+.45*Math.exp(-Math.max(0,e)/.6));ctx.fillStyle='rgba(38,30,24,.82)';ctx.beginPath();ctx.arc(x,y,r*.42,0,TAU);ctx.fill();ctx.strokeStyle=rgba(amber,.9);ctx.lineWidth=1.6;
  ctx.beginPath();ctx.arc(x,y,r*.72,0,TAU);ctx.stroke();for(let i=0;i<8;i++){const a=i*TAU/8+.2;trace(ctx,[[x+Math.cos(a)*r*.9,y+Math.sin(a)*r*.9],[x+Math.cos(a)*r*1.3,y+Math.sin(a)*r*1.3]]);ctx.stroke();}ctx.restore();};
 const glow=(x,y,a)=>{if(a<=.01)return;const r=small?20:28, gr=ctx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,rgba(amber,.62*a));gr.addColorStop(1,rgba(amber,0));ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,2*r,2*r);};
 const fade=r=>1-smooth((r-(trainView?.62:.92)*L*k)/(.3*L*k));
 const ring=(x,r,a)=>{if(r<=0||a<=.01)return;ctx.save();ctx.beginPath();ctx.rect(0,0,w,yFace);ctx.clip();
  ctx.beginPath();ctx.arc(x,yEye,r,0,TAU);ctx.strokeStyle=rgba(amber,.2*a);ctx.lineWidth=7;ctx.stroke();
  ctx.beginPath();ctx.arc(x,yEye,r,0,TAU);ctx.strokeStyle=rgba(amber,.9*a);ctx.lineWidth=2;ctx.stroke();ctx.restore();};
 const flashAt=e=>e>=0?Math.exp(-e/1.2):0;
 const person=(x,a)=>{ctx.save();ctx.globalAlpha=a;ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,yHead,rHead,0,TAU);ctx.fill();const b=yHead+rHead*1.25;
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-rHead*.95,b,rHead*1.9,yFeet-b,rHead*.6);else ctx.rect(x-rHead*.95,b,rHead*1.9,yFeet-b);ctx.fill();ctx.restore();};
 const riderAt=(x,a)=>{ctx.save();ctx.globalAlpha=a;ctx.fillStyle=mint;ctx.beginPath();ctx.arc(x,yEye,rHead,0,TAU);ctx.fill();
  ctx.beginPath();ctx.ellipse(x,yEye+rHead*2.2,rHead*1.25,rHead*1.05,0,Math.PI,TAU);ctx.fill();ctx.restore();};
 const platform=()=>{ctx.fillStyle='#e4ded3';ctx.fillRect(0,yPlat,w,platTop);ctx.fillStyle='#d3ccbe';ctx.fillRect(0,yFace,w,platH-platTop);
  ctx.fillStyle='#b9b1a2';ctx.fillRect(0,yFace,w,1.5);const step=Math.max(28,k*.12)*tiles, o=((drift%step)+step)%step;ctx.strokeStyle='rgba(20,23,28,.12)';ctx.lineWidth=1;
  for(let x=o-step;x<w+step;x+=step){trace(ctx,[[x,yFace+3],[x,yPlat+platH]]);ctx.stroke();}};
 const strike=(x,e)=>{if(e<0)return;simulBolt(ctx,x,cloudY+h*.02,yEye,Math.round(x),1-e/.45);};
 const equal=(x0,x1,xm,y,a)=>{if(a<=.01)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.4;
  for(const [p,q] of [[x0,xm],[xm,x1]]){trace(ctx,[[p+3,y],[q-3,y]]);ctx.stroke();for(const x of [p+3,q-3]){trace(ctx,[[x,y-5],[x,y+5]]);ctx.stroke();}}ctx.restore();};
 const size=small?11:13, secs=x=>x.toFixed(2)+' s', labels=st.labels!==false, r0=small?8:11, onStage=x=>clamp(x,small?30:40,w-(small?30:40));
 const tag=s=>{ctx.save();ctx.globalAlpha=preview||live?1:smooth(since/.8);pill(ctx,s,small?14:20,small?16:24,{size:small?10:11,weight:700,spacing:'1.2px',color:'rgba(20,23,28,.8)'});ctx.restore();};
 if(!trainView){
  const {xF,xB,xr,t,raw,dP,arr,frozen}=P, e=raw*S, half=P.half;
  const dimTrain=stage===1?1-.5*smooth(e/1.5):1, dimPerson=stage===2?.4:1, rings=1-frozen;
  simulTrain(ctx,xr-half*k,xr+half*k,top,yPlat+2,accent,dimTrain,nWin);
  if(raw>=0){burn(xr+half*k-6,yEye,r0,e,dimTrain);burn(xr-half*k+6,yEye,r0,e,dimTrain);}
  riderAt(xr,dimTrain);if(stage!==1)glow(xr,yEye,Math.max(flashAt((raw-arr.front)*S),flashAt((raw-arr.back)*S)));
  platform();
  if(raw>=0&&stage>0){burn(xF,yPlat+platTop*.5,r0*.8,e);burn(xB,yPlat+platTop*.5,r0*.8,e);}
  person(P.cx,dimPerson);glow(P.cx,yHead,stage===2?0:flashAt((raw-dP)*S));
  if(raw>=0){ring(xF,t*k,fade(t*k)*rings);ring(xB,t*k,fade(t*k)*rings);}
  strike(xF,e);strike(xB,e);
  if(!labels)return;
  if(stage===0){pill(ctx,'rider',onStage(xr),top-(small?12:16),{align:'center',size,weight:600,color:mint});
   text(ctx,'platform',P.cx,yFace+(platH-platTop)*.55,{align:'center',size:small?10:12,weight:600,color:'rgba(20,23,28,.62)'});
   const a=smooth((since-at(2))/.6);equal(xB,xF,P.cx,top-(small?30:40),a);if(a>.01)text(ctx,'same distance',P.cx,top-(small?42:56),{align:'center',size:small?10:12,weight:600,color:'rgba(20,23,28,.7)'});
   return;}
  tag('SEEN FROM THE PLATFORM');
  if(stage===1){equal(xB,xF,P.cx,yGround,smooth((since-at(1))/.6));
   if(since>=at(2))for(const x of [xF,xB])pill(ctx,secs(0),onStage(x),yFace+(platH-platTop)*.55,{align:'center',size,weight:600,color:ink});}
  if(stage===2){if(t>=arr.front)pill(ctx,'front flash first',clamp(xr,small?62:84,w-(small?62:84)),top-(small?12:16),{align:'center',size,weight:600,color:mint});
   // The two light paths along the track: short from the front strike to where it met her, long from the back.
   const a=smooth((since-at(2))/.6);if(a>.01){const mF=P.cx+v*arr.front*k, mB=P.cx+v*arr.back*k, y2=yGround+(small?14:18);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=amber;ctx.fillStyle=amber;ctx.lineWidth=2.4;ctx.lineCap='round';
    for(const [x0,x1,y] of [[xF,mF,yGround],[xB,mB,y2]]){const d=Math.sign(x1-x0), tip=x1-d*6;trace(ctx,[[x0,y],[tip,y]]);ctx.stroke();
     ctx.beginPath();ctx.moveTo(tip,y);ctx.lineTo(tip-d*8,y-5);ctx.lineTo(tip-d*8,y+5);ctx.closePath();ctx.fill();}
    for(const [x,y] of [[mF,yGround],[mB,y2]]){ctx.beginPath();ctx.arc(x,y,4,0,TAU);ctx.fillStyle=mint;ctx.fill();}ctx.restore();}}
  return;
 }
 const {xF,xB,xP,tau}=P, eF=tau*S, eB=(tau-gap)*S;
 simulTrain(ctx,xB,xF,top,yPlat+2,accent,1,nWin);
 if(tau>=0)burn(xF-6,yEye,r0,still?9:eF);if(tau>=gap)burn(xB+6,yEye,r0,still?9:eB);
 riderAt(cx,1);glow(cx,yEye,still?0:Math.max(flashAt((tau-L/2)*S),flashAt((tau-gap-L/2)*S)));
 platform();
 person(xP,still?.4*(1-smooth(since/.5)):.4);
 const ringA=still?(stage===5?1-smooth(since/.5):0):1;
 if(ringA>.01){if(tau>=0)ring(xF,tau*k,fade(tau*k)*ringA);if(tau>=gap)ring(xB,(tau-gap)*k,fade((tau-gap)*k)*ringA);}
 if(!still){strike(xF,eF);strike(xB,eB);}
 if(!labels)return;
 tag('SEEN FROM THE TRAIN');
 if(stage===4){const a=smooth((since-at(0))/.6), words=a*(1-smooth((since-at(2))/.6));equal(xB,xF,cx,top-(small?30:40),a);
  if(words>.01){ctx.save();ctx.globalAlpha=words;text(ctx,'same distance',cx,top-(small?42:56),{align:'center',size:small?10:12,weight:600,color:'rgba(20,23,28,.7)'});ctx.restore();}}
 // Chapters 6 and 7: the train's own length, so 0.40 s reads as 40% of the time light takes to cross it.
 if(stage>=5){const a=live?1:stage===5?smooth((since-at(0))/.6):1, y=top-(small?30:40);if(a>.01){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.4;
  trace(ctx,[[xB+3,y],[xF-3,y]]);ctx.stroke();for(const x of [xB+3,xF-3]){trace(ctx,[[x,y-5],[x,y+5]]);ctx.stroke();}
  text(ctx,Math.abs(L-1)<1e-9?'1 light-second':L.toFixed(1)+' light-seconds',cx,top-(small?42:56),{align:'center',size:small?10:12,weight:600,color:'rgba(20,23,28,.7)'});ctx.restore();}}
 if(tau>=0||still)pill(ctx,secs(0),onStage(xF),top-(small?12:16),{align:'center',size,weight:600,color:ink});
 if(tau>=gap||still)pill(ctx,secs(gap),onStage(xB),top-(small?12:16),{align:'center',size,weight:600,color:ink});
}
function drawPaths(ctx,w,h,spec,st){
 if(st.stage===1&&st.labels!==false)return drawLightClocks(ctx,w,h,spec,st,{vplan:Physics.speed(spec.mass)});
 const accent=ACCENT[spec.accent]||ACCENT.blue, L=pathsLayout(w,h,st), {small,v,T,H,map,x0,bottom}=L, g=Physics.gamma(v);
 // The trip plays once per chapter, in step with Earth time, then waits at the reunion.
 const tc=st.stage===3?H:Math.min(H,(st.since??st.t)*.5*Math.max(1,H/5)), xAt=t=>t<=T?v*t:v*(H-t), own=Math.min(tc,H)/g;
 // Light from the goodbye: its path has zero length, the edge no clock can cross.
 const reach=Math.min(H,(w*(small?.75:.46)-x0)/L.k);
 ctx.setLineDash([2,5]);trace(ctx,[map(0,0),map(reach,reach)]);ctx.strokeStyle=rgba('#d97706',.6);ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
 // Home path: straight up. Traveller path: out to the turnaround and back.
 ctx.lineCap='round';ctx.lineJoin='round';
 trace(ctx,[map(0,0),map(0,H)]);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=2.4;ctx.stroke();
 if(v>.001){trace(ctx,[map(0,0),L.kink,map(0,H)]);ctx.strokeStyle=accent;ctx.lineWidth=2.6;ctx.stroke();}
 // One dot per year of each twin's own time; the traveller's sit farther apart on paper because fewer fit.
 for(let s=1;s<=H+1e-9;s++){const [x,y]=map(0,s);ctx.beginPath();ctx.arc(x,y,s<=tc+1e-9?4.5:3,0,TAU);ctx.fillStyle=s<=tc+1e-9?'#14171c':'rgba(20,23,28,.25)';ctx.fill();}
 if(v>.001)for(let s=1;s*g<=H+1e-9;s++){const t=s*g,[x,y]=map(xAt(t),t);ctx.beginPath();ctx.arc(x,y,s<=own+1e-9?4.5:3,0,TAU);ctx.fillStyle=s<=own+1e-9?accent:rgba(accent,.3);ctx.fill();}
 const [hx,hy]=map(0,tc),[tx,ty]=map(xAt(tc),tc);
 for(const [x,y,c] of [[hx,hy,'#14171c'],[tx,ty,accent]]){const glow=ctx.createRadialGradient(x,y,0,x,y,16);glow.addColorStop(0,rgba(c,.32));glow.addColorStop(1,rgba(c,0));ctx.fillStyle=glow;ctx.fillRect(x-16,y-16,32,32);
  ctx.beginPath();ctx.arc(x,y,6,0,TAU);ctx.fillStyle=c;ctx.fill();ctx.beginPath();ctx.arc(x,y,2.2,0,TAU);ctx.fillStyle='#fff';ctx.fill();}
 // The turnaround is a handle: drag it to change the speed (sideways) and the trip (up).
 if(spec.controls!=='none'&&st.stage>0){const [kx,ky]=L.kink;ctx.beginPath();ctx.arc(kx,ky,11,0,TAU);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fill();ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.arc(kx,ky,3.5,0,TAU);ctx.fillStyle=accent;ctx.fill();}
 // The same trip seen as ordinary space: Earth under the home path, the star under the turnaround.
 const sy=h*(small?.665:.85), r=small?10:14;
 trace(ctx,[[x0,sy],[map(v*T,0)[0],sy]]);ctx.setLineDash([3,6]);ctx.strokeStyle='rgba(20,23,28,.2)';ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
 ctx.setLineDash([2,4]);trace(ctx,[[x0,bottom+6],[x0,sy-r-4]]);if(v>.001)trace(ctx,[[map(v*T,0)[0],bottom+6],[map(v*T,0)[0],sy-r-4]]);ctx.strokeStyle='rgba(20,23,28,.12)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
 drawEarth(ctx,x0,sy,r);if(v>.001)drawStar(ctx,map(v*T,0)[0],sy,r*.8,1);
 if(v>.001&&tc>0&&tc<H)drawRocket(ctx,map(xAt(tc),0)[0],sy-r*1.3,r*.7,tc<=T?1:-1,true,st.t);
 if(!st.labels)return;
 const size=small?10:11, T2=n=>n.toFixed(1);
 const intro=st.stage===0, ty0=(bottom+map(0,H)[1])/2;if(Math.abs(hy-ty0)>22)text(ctx,'time ↑',x0-14,ty0,{align:'right',size:10});
 text(ctx,'space →',x0+L.k*4.4,bottom+14,{size:10});
 if(intro)text(ctx,'goodbye',x0,bottom+14,{align:'center',size,weight:600,color:'rgba(20,23,28,.75)'});
 if(intro)text(ctx,'reunion',x0,map(0,H)[1]-14,{align:'center',size,weight:600,color:'rgba(20,23,28,.75)'});
 const [lx,ly]=map(Math.min(reach,H)*.82,Math.min(reach,H)*.82);if(intro)text(ctx,'light',lx+8,ly+4,{size:10,color:'rgba(180,83,9,.9)'});
 if(v>.001&&st.stage<=2&&tc<H-1e-6)pill(ctx,'turnaround',L.kink[0]+14,L.kink[1]+22,{size:10,weight:600,color:accent});
 text(ctx,'EARTH',x0,sy+r+12,{align:'center',size:9,weight:600,spacing:'1.5px'});
 const sx=map(v*T,0)[0], close=sx-x0<(small?90:150);
 if(v>.001)text(ctx,'STAR',close?sx+r+8:sx,close?sy:sy+r+12,{align:close?'left':'center',size:9,weight:600,spacing:'1px'});
 pill(ctx,`${T2(tc)} yr`,hx-14,hy,{align:'right',size,weight:600,color:'rgba(20,23,28,.85)'});
 if(v>.001&&tc>0)pill(ctx,`${T2(own)} yr`,tx+14,ty,{size,weight:600,color:accent});
 // At the reunion: how much younger the traveller is.
 if(tc>=H-1e-6&&v>.001)pill(ctx,`traveller: ${T2(H-H/g)} years younger`,small?w/2:w*.745,small?h*.95:h*.3+132,{align:'center',size:small?11:13,weight:600});
}
const PATHS_TOUCH={hint:'drag the turnaround sideways for a faster trip, or up for a longer one.',
 grab:(w,h,spec,st,x,y)=>dragPaths(w,h,spec,st,x,y,true)?{cursor:'grab'}:null,
 move:(w,h,spec,st,x,y)=>dragPaths(w,h,spec,st,x,y,false)};
function dragPaths(w,h,spec,st,x,y,grab){
 const L=pathsLayout(w,h,st);
 if(grab)return st.stage>0&&Math.hypot(x-L.kink[0],y-L.kink[1])<22;
 const t=Math.max(.1,(L.bottom-y)/L.k), xs=Math.max(0,(x-L.x0)/L.k);
 return {mass:Math.min(1,xs/t/.9),distance:Math.min(2.5,Math.max(1,t/1.6))};
}

// The river picture of a black hole. First a real river: it speeds up toward a waterfall, and a fish swims upstream at
// its own fixed speed; where the current matches that speed the fish holds still, and past it the fish is swept over.
// Then space around a black hole, pictured flowing inward the same way, with light as the swimmer. Both follow
// Physics.riverSwim: outward speed 1 through the flowing medium, inflow sqrt(rs/r). Fixed plan per chapter.
const RIVER={live:false};
const RIVER_K=.25;
function riverPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since);
 const ch0=st.chapters?.[0], first=ch0?ch0.end-ch0.start:12;
 if(st.since===undefined){const T=st.t||0;return {mode:'hole',rs:1,t:T,horizon:1,pulses:[{r0:1.8,from:T-3,ang:-.95},{r0:1,from:T-30,ang:0},{r0:.62,from:T-.8,ang:.75}]};}
 if(st.live){const rs=clamp(st.mass), re=.6+(st.distance-1);return {mode:'hole',rs,t,pulses:[{r0:re,every:2.6,label:true}],live:true};}
 // 1: one fish far from the falls gets away.
 if(st.stage===0)return {mode:'river',t,fish:[{r0:2.4,tau:t*RIVER_K,arrows:true}],line:0};
 // 2: it keeps going; a second fish holds still at the point of no return; a third, just past it, is swept over.
 if(st.stage===1)return {mode:'river',t,line:smooth((t-at(0)-.2)/.8),fish:[{r0:2.4,tau:(first+t)*RIVER_K,dim:true},
  {r0:1.2,tau:(t-at(0)-.2)*RIVER_K,show:smooth((t-at(0)-.2)/.6),arrows:true},{r0:.75,tau:(t-at(1)-.2)*RIVER_K,show:smooth((t-at(1)-.2)/.6),arrows:true,below:true}]};
 // 3: space around a black hole flows inward; light, far out, swims outward through it and gets away.
 const c2=st.chapters?.[2], l2=c2?.lines||[], third=c2?c2.end-c2.start:15, from3=l2[1]?l2[1].start-c2.start-.4:6;
 if(st.stage===2)return {mode:'hole',rs:1,t,pulses:[{r0:2.3,from:from3,ang:-.95}]};
 // 4: at the horizon light holds still; just outside it escapes, slowly; inside it is carried in.
 if(st.stage===3)return {mode:'hole',rs:1,t,horizon:smooth((t-.4)/.8),pulses:[{r0:2.3,from:from3-third,ang:-.95,quiet:true},{r0:1,from:at(0)+.4,ang:0},{r0:1.35,from:at(1)+.2,ang:-.5},{r0:.62,from:at(1)+.2,ang:.75}]};
 // 5: inside, space flows in faster than light, yet light still moves through it at light speed.
 return {mode:'hole',rs:1,t,horizon:1,pulses:[{r0:.75,from:at(0)+.2,ang:.75,slow:.5},{r0:1,from:-30,ang:0,quiet:true}]};
}
function drawFish(ctx,x,y,size,flap,alpha=1){
 // A small fish facing left, upstream: body, flapping tail and an eye.
 ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);const L=size, H=size*.44;
 ctx.fillStyle='#e07a2e';ctx.save();ctx.translate(L*.42,0);ctx.rotate(Math.sin(flap)*.4);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(L*.34,-H*.6);ctx.lineTo(L*.3,0);ctx.lineTo(L*.34,H*.6);ctx.closePath();ctx.fill();ctx.restore();
 ctx.beginPath();ctx.ellipse(0,0,L*.5,H*.5,0,0,TAU);ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.arc(-L*.27,-H*.1,H*.16,0,TAU);ctx.fill();ctx.fillStyle='#14171c';ctx.beginPath();ctx.arc(-L*.3,-H*.1,H*.08,0,TAU);ctx.fill();
 ctx.restore();
}
// Two arrows above a swimmer: its own speed outward (gold) and the inflow carrying it in (blue).
function swimArrows(ctx,x,y,dir,own,flow,{small,labels,names}){
 const head=(x0,y0,dx,col)=>{const s=Math.sign(dx)||1;ctx.beginPath();ctx.moveTo(x0+dx,y0);ctx.lineTo(x0+dx-s*7,y0-4.5);ctx.lineTo(x0+dx-s*7,y0+4.5);ctx.closePath();ctx.fillStyle=col;ctx.fill();};
 const line=(x0,y0,dx,col)=>{trace(ctx,[[x0,y0],[x0+dx,y0]]);ctx.strokeStyle=col;ctx.lineWidth=2.4;ctx.stroke();head(x0,y0,dx,col);};
 const gold='#d97706', blue='#2563eb';
 line(x,y,dir*own,gold);line(x,y+11,-dir*Math.min(flow,own*2.6),blue);
 if(labels){const size=small?10:11;
  pill(ctx,names[0],x+dir*own+dir*6,y-1,{align:dir<0?'right':'left',size,weight:600,color:gold});
  pill(ctx,names[1],x-dir*Math.min(flow,own*2.6)-dir*6,y+12,{align:dir<0?'left':'right',size,weight:600,color:blue});}
}
function arrowLegend(ctx,x,y,names,small,dirs=[1,-1]){
 const size=small?10:12, gold='#d97706', blue='#2563eb', arrow=(x0,col,dir)=>{trace(ctx,[[x0,y],[x0+dir*18,y]]);ctx.strokeStyle=col;ctx.lineWidth=2.4;ctx.stroke();
  ctx.beginPath();ctx.moveTo(x0+dir*22,y);ctx.lineTo(x0+dir*15,y-4.5);ctx.lineTo(x0+dir*15,y+4.5);ctx.closePath();ctx.fillStyle=col;ctx.fill();};
 ctx.font=`600 ${size}px ${FONT}`;const w1=ctx.measureText(names[0]).width, w2=ctx.measureText(names[1]).width, gap=small?14:22, total=28+w1+gap+28+w2;
 let x0=x-total/2;arrow(dirs[0]>0?x0:x0+22,gold,dirs[0]);text(ctx,names[0],x0+28,y,{size,weight:600,color:gold});x0+=28+w1+gap;
 arrow(dirs[1]>0?x0:x0+22,blue,dirs[1]);text(ctx,names[1],x0+28,y,{size,weight:600,color:blue});
}
function drawRiver(ctx,w,h,spec,st){
 const small=w<520, P=Physics, plan=riverPlan(st), lsize=small?10:12, warm='#c2410c';
 RIVER.live=!!plan.live;
 if(plan.mode==='river'){
  // Side view: the river runs left to right into a waterfall. r is the distance upstream from the edge.
  const R=small?3.3:4.2, rs=1.2, xe=w*(small?.84:.84), sx=(xe-w*(small?.03:.05))/R, X=r=>xe-r*sx;
  const yw=h*(small?.33:.34), yb=h*(small?.6:.62), tau=plan.t*RIVER_K, flow=r=>Math.sqrt(rs/Math.max(r,.05));
  const bank=ctx.createLinearGradient(0,yb,0,h);bank.addColorStop(0,'#a07a55');bank.addColorStop(1,'#7a5a3d');ctx.fillStyle=bank;ctx.fillRect(0,yb,xe,h-yb);
  ctx.fillStyle='#8a6a4a';ctx.fillRect(xe,yb,w-xe,h-yb);
  const water=ctx.createLinearGradient(0,yw,0,yb);water.addColorStop(0,'#7fb3e6');water.addColorStop(1,'#3f7fc4');ctx.fillStyle=water;ctx.fillRect(0,yw,xe,yb-yw);
  // The falls: the water sheet curves over the edge and drops.
  const fall=u=>[xe+u*w*(small?.1:.09),yw+u*u*(h-yw)*1.05];
  ctx.beginPath();ctx.moveTo(xe,yw);for(let i=1;i<=30;i++){const [x,y]=fall(i/30);ctx.lineTo(x,y);}
  for(let i=30;i>=0;i--){const [x,y]=fall(i/30);ctx.lineTo(x,y+(yb-yw)*(1-i/30));}ctx.closePath();
  const sheet=ctx.createLinearGradient(xe,yw,xe,h);sheet.addColorStop(0,'#5d97d6');sheet.addColorStop(1,'rgba(220,235,250,.95)');ctx.fillStyle=sheet;ctx.fill();
  for(let i=0;i<14;i++){const u=hash(i*3.3), [fx,fy]=fall(.55+.45*hash(i*7.1));ctx.beginPath();ctx.arc(fx+u*20-10,Math.min(h-4,fy),3+5*hash(i*1.7),0,TAU);ctx.fillStyle='rgba(255,255,255,.55)';ctx.fill();}
  // The current: streaks carried along, faster near the edge.
  const span=(2/3)*(Math.pow(R,1.5)-Math.pow(.05,1.5))/Math.sqrt(rs);
  for(let i=0;i<46;i++){const lane=yw+(.15+.7*hash(i*5.7))*(yb-yw), ph=hash(i*2.3)*span, u=((tau+ph)%span+span)%span;
   const r=Math.pow(Math.max(0,Math.pow(R,1.5)-1.5*Math.sqrt(rs)*u),2/3);if(r<.06)continue;
   const len=Math.min(w*.06,6+10*flow(r));trace(ctx,[[X(r),lane],[X(r)-len,lane]]);ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=2;ctx.lineCap='round';ctx.stroke();}
  // The point of no return: where the current equals the fish's own speed.
  if(plan.line>0){ctx.globalAlpha=plan.line;trace(ctx,[[X(rs),yw-(small?34:44)],[X(rs),yb]]);ctx.strokeStyle=warm;ctx.lineWidth=1.6;ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([]);
   if(st.labels)pill(ctx,'point of no return',X(rs),yw-(small?44:56),{align:'center',size:lsize,weight:600,color:warm});ctx.globalAlpha=1;}
  if(st.labels)text(ctx,'WATERFALL',Math.min(w-8,xe+w*.05),h*.9,{align:small?'right':'center',size:lsize,weight:600,spacing:'1.5px',color:'rgba(255,255,255,.9)'});
  // The fish: each swims upstream at the same speed through the water.
  plan.fish.forEach((f,i)=>{const show=f.show??1;if(show<=0)return;
   const m=P.riverSwim(f.r0,rs,Math.max(0,f.tau)), size=small?26:38, y=yw+(yb-yw)*[.3,.55,.8][i%3];
   let x=X(m.r), yy=y+Math.sin(st.t*2.2+i)*2, alpha=show*(f.dim?.55:1)*smooth((X(m.r)-8)/70);
   if(m.fell>=0){const u=Math.min(1,m.fell*RIVER_K*3.2), [fx,fy]=fall(.1+u*.9);x=fx;yy=fy;alpha*=1-smooth((u-.6)/.4);}
   if(alpha<=.01)return;
   drawFish(ctx,x,yy,size,st.t*9+i,alpha);
   if(f.arrows&&m.fell<0&&show>.6){ctx.globalAlpha=show;const own=small?30:48;
    swimArrows(ctx,x,f.below?yy+size*.62:yy-size*.75,-1,own,own*flow(m.r),{small,labels:false,names:[]});ctx.globalAlpha=1;}
   if(st.labels&&show>.6&&!f.dim){const drift=1-flow(m.r), note=m.fell>=0?'swept over':Math.abs(drift)<.01?'holds still':drift>0?'gets away':'swept along';
    // Beside the fish, or before it where the stage ends.
    ctx.font=`600 ${lsize}px ${FONT}`;const right=x+size*.8+ctx.measureText(note).width+10<w;
    pill(ctx,note,right?x+size*.8:x-size*.8,yy,{align:right?'left':'right',size:lsize,weight:600,color:note==='gets away'?'#1f6f43':warm});}
  });
  if(st.labels)arrowLegend(ctx,w/2,h*(small?.08:.1),['swims','current'],small,[-1,1]);
  return;
 }
 // Top view of a black hole: space pictured flowing inward along spokes, faster closer in; light pulses swim outward.
 const rs=plan.rs, cx=w/2, cy=h*(small?.5:.53), rmax=3, k=Math.min(w*(small?.45:.4),h*(small?.41:.43))/rmax, tau=plan.t*RIVER_K;
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,rmax*k);glow.addColorStop(0,`rgba(20,23,28,${.16*Math.min(1,rs)})`);glow.addColorStop(1,'rgba(20,23,28,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(cx,cy,rmax*k,0,TAU);ctx.fill();
 // After playback the mass can be turned down to none: then there is no hole and no inflow, and light simply travels out.
 const hole=rs>=.01;
 if(hole){ctx.beginPath();ctx.arc(cx,cy,rs*k,0,TAU);const inner=ctx.createRadialGradient(cx,cy,0,cx,cy,rs*k);inner.addColorStop(0,'#05060a');inner.addColorStop(1,'#1b2233');ctx.fillStyle=inner;ctx.fill();
 const hz=plan.horizon??0;ctx.setLineDash([6,5]);ctx.strokeStyle=`rgba(217,119,6,${.6+.4*hz})`;ctx.lineWidth=2+1.5*hz;ctx.stroke();ctx.setLineDash([]);
 // Flowing space: dots on spokes, each carried inward at the local inflow speed, with a trail as long as its speed.
 const span=(2/3)*(Math.pow(rmax,1.5)-Math.pow(.06,1.5))/Math.sqrt(rs), spokes=small?12:16;
 for(let i=0;i<spokes;i++){const ang=i/spokes*TAU+.13;
  trace(ctx,[[cx+Math.cos(ang)*rmax*k,cy+Math.sin(ang)*rmax*k],[cx+Math.cos(ang)*.1*k,cy+Math.sin(ang)*.1*k]]);ctx.strokeStyle='rgba(37,99,235,.08)';ctx.lineWidth=1;ctx.stroke();
  for(let j=0;j<5;j++){const u=((tau+(j/5+hash(i*1.3)*.2)*span)%span+span)%span, r=Math.pow(Math.max(0,Math.pow(rmax,1.5)-1.5*Math.sqrt(rs)*u),2/3);if(r<.08)continue;
   const v=Math.sqrt(rs/r), len=Math.min(k*.5,k*.07*v), x=cx+Math.cos(ang)*r*k, y=cy+Math.sin(ang)*r*k, inside=r<rs;
   trace(ctx,[[x,y],[x+Math.cos(ang)*len,y+Math.sin(ang)*len]]);ctx.strokeStyle=inside?'rgba(180,200,255,.55)':'rgba(37,99,235,.45)';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.stroke();
   ctx.beginPath();ctx.arc(x,y,2.2,0,TAU);ctx.fillStyle=inside?'rgba(200,215,255,.8)':'rgba(37,99,235,.75)';ctx.fill();}}}
 if(st.labels){if(hole)pill(ctx,'horizon',cx-rs*k-10,cy,{align:'right',size:lsize,weight:600,color:'rgba(180,83,9,.95)'});
 arrowLegend(ctx,w/2,h*(small?.1:.07),['light','space flows in'],small);}
 // Light pulses, each sent outward along its own direction.
 const states=[];
 plan.pulses.forEach((q,i)=>{
  const ang=plan.live?-.4:q.ang??0, start=q.from??0;
  // After playback the light is sent again every few seconds; the newest pulse carries the arrows.
  const draws=plan.live?Array.from({length:3},(_,n)=>plan.t%q.every+n*q.every):[plan.t-start];
  draws.forEach((age,n)=>{if(age<0)return;
   const m=P.riverSwim(q.r0,rs,age*RIVER_K*(q.slow||1)), r=m.r;if(m.fell>=0)return;if(r>rmax*1.02)return;
   const x=cx+Math.cos(ang)*r*k, y=cy+Math.sin(ang)*r*k, fade=Math.min(1,age/.4)*smooth((r-.06)/.12)*(n?.55:1);
   const g=ctx.createRadialGradient(x,y,0,x,y,14);g.addColorStop(0,`rgba(255,196,80,${.95*fade})`);g.addColorStop(1,'rgba(255,196,80,0)');ctx.fillStyle=g;ctx.fillRect(x-14,y-14,28,28);
   ctx.beginPath();ctx.arc(x,y,4,0,TAU);ctx.fillStyle=`rgba(255,250,235,${fade})`;ctx.fill();
   if(n===0)states.push({x,y,r,ang,q,i});
  });
 });
 for(const s0 of states){const {x,y,r,q,ang}=s0, own=small?24:34, v=Math.sqrt(rs/Math.max(r,.05)), ux=Math.cos(ang), uy=Math.sin(ang), px=-uy*7, py=ux*7;
  // Along the light's own line: its own speed outward (gold) and the inflow carrying it in (blue).
  const ray=(x0,y0,len,dir,col)=>{const x1=x0+dir*ux*len, y1=y0+dir*uy*len;trace(ctx,[[x0,y0],[x1,y1]]);ctx.strokeStyle=col;ctx.lineWidth=2.4;ctx.stroke();
   ctx.beginPath();ctx.moveTo(x1+dir*ux*3,y1+dir*uy*3);ctx.lineTo(x1-dir*ux*5+px*.7,y1-dir*uy*5+py*.7);ctx.lineTo(x1-dir*ux*5-px*.7,y1-dir*uy*5-py*.7);ctx.closePath();ctx.fillStyle=col;ctx.fill();};
  if(q.quiet)continue;
  ray(x+px,y+py,own,1,'#d97706');if(v>.01)ray(x-px,y-py,Math.min(own*2.6,own*v),-1,'#2563eb');
  if(!st.labels)continue;
  const note=r<rs*.985?'carried in':Math.abs(r-rs)<.015*rs?'stands still':'escapes', align=ux>=-.2?'left':'right', left=align==='left';
  // Past the arrow's tip, kept inside the stage.
  ctx.font=`700 ${lsize}px ${FONT}`;const room=ctx.measureText(note).width+9;
  const lx=clamp(x+ux*(own+16)+(ux>=0?4:-4),left?9:room,left?w-room:w-9), ly=y+uy*(own+16);
  pill(ctx,note,lx,ly,{align,size:lsize,weight:700,color:note==='escapes'?'#1f6f43':warm});
 }
}

// One toss, two views: from the ground (the ball arcs) and floating with the ball (the ground moves).
function viewsStage(st){
 const since=st.since??st.t, flight=x=>Math.min(1,(x*.16)%1.25);
 if(st.stage<=1)return {s:0,u:flight(since)};
 if(st.stage===2){const s=smooth((since-1.5)/3.5);return {s,u:since<5.5?0:flight(since-5.5)};}
 return {s:1,u:flight(since)};
}
function drawPerson(ctx,x,feet,size,color){
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,size*.3);ctx.lineCap='round';ctx.lineJoin='round';
 trace(ctx,[[x-size*.4,feet],[x,feet-size*1.1],[x+size*.4,feet]]);ctx.stroke();
 trace(ctx,[[x,feet-size*1.1],[x,feet-size*2.2]]);ctx.stroke();
 trace(ctx,[[x-size*.7,feet-size*1.5],[x,feet-size*2],[x+size*.5,feet-size*2.6]]);ctx.stroke();
 ctx.beginPath();ctx.arc(x,feet-size*2.75,size*.45,0,TAU);ctx.fillStyle=color;ctx.fill();
}
function drawViews(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, dark='#14171c', warm='#c2410c', small=w<520, V=Physics.views(st.mass,st.distance), full=Physics.views(1,st.distance), {s,u}=viewsStage(st), stage=st.stage;
 const apex=full.h(full.T/2), grav=Math.min(1,st.mass), tn=u*V.T, free=stage===0;
 // With no gravity the ball rises steadily; that chapter gets its own height scale so the whole straight path fits.
 const hi=free?Math.max(1.35*apex,1.08*V.h(V.T)):1.35*apex, lo=free?-.12*hi:-1.3*apex, top=free?hi*.92:apex*4/3;
 const M=small?{l:w*.3,r:w*.95,t:96,b:h*.8}:{l:w*.25,r:w*.88,t:70,b:h*.88};
 const X=t=>M.l+t/V.T*(M.r-M.l), Y=hh=>M.b-(hh-lo)/(hi-lo)*(M.b-M.t), shift=t=>s*V.h(t);
 ctx.save();ctx.beginPath();ctx.rect(M.l-10,M.t-6,M.r-M.l+20,M.b-M.t+12);ctx.clip();
 // The map: faint lines of equal height and of equal time. Changing the view bends them.
 for(let i=0;i<=4;i++){const hh=top*i/4;trace(ctx,Array.from({length:61},(_,j)=>{const t=V.T*j/60;return [X(t),Y(hh-shift(t))];}));ctx.strokeStyle='rgba(20,23,28,.08)';ctx.lineWidth=1;ctx.stroke();}
 for(let j=0;j<=8;j++){const t=V.T*j/8;trace(ctx,[[X(t),Y(-shift(t))],[X(t),Y(top-shift(t))]]);ctx.strokeStyle='rgba(20,23,28,.05)';ctx.lineWidth=1;ctx.stroke();}
 const path=f=>Array.from({length:81},(_,j)=>{const t=V.T*j/80;return [X(t),Y(f(t)-shift(t))];});
 ctx.lineCap='round';ctx.lineJoin='round';
 trace(ctx,path(()=>0));ctx.strokeStyle=dark;ctx.lineWidth=2.6;ctx.stroke();
 trace(ctx,path(V.h));ctx.strokeStyle=accent;ctx.lineWidth=2.8;ctx.stroke();
 for(const [hh,c] of [[-shift(tn),dark],[V.h(tn)-shift(tn),accent]]){const x=X(tn),y=Y(hh);ctx.beginPath();ctx.arc(x,y,6,0,TAU);ctx.fillStyle=c;ctx.fill();ctx.beginPath();ctx.arc(x,y,2.2,0,TAU);ctx.fillStyle='#fff';ctx.fill();}
 ctx.restore();
 // A ball that has left the chart is marked with an arrow at the top edge.
 if(Y(V.h(tn)-shift(tn))<M.t){let te=0;for(let j=1;j<=200;j++){const t=V.T*j/200;if(Y(V.h(t)-shift(t))<M.t){te=t;break;}}
  const ax=X(te);trace(ctx,[[ax,M.t+10],[ax,M.t-6]]);ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.stroke();trace(ctx,[[ax-4,M.t],[ax,M.t-6],[ax+4,M.t]]);ctx.stroke();}
 // Side view: the same moment as it looks. You stand on a scale; the ground pushes up through it.
 const sx=small?w*.14:w*.12, size=small?8:11, hand=Y(-shift(tn)), feet=hand+size*2.6, by=Y(V.h(tn)-shift(tn)), scaleH=grav>0?size*.55:0;
 ctx.save();ctx.beginPath();ctx.rect(sx-size*4.5,M.t-6,size*9,h-M.t);ctx.clip();
 if(grav>0){ctx.fillStyle='#e9e4da';ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(sx-size*1.3,feet,size*2.6,scaleH,3);ctx.fill();ctx.stroke();
  const g0=feet+scaleH, soil=ctx.createLinearGradient(0,g0,0,g0+size*5);soil.addColorStop(0,`rgba(122,84,52,${.32*grav})`);soil.addColorStop(1,'rgba(122,84,52,0)');ctx.fillStyle=soil;ctx.fillRect(sx-size*4,g0,size*8,size*5);
  trace(ctx,[[sx-size*4,g0],[sx+size*4,g0]]);ctx.strokeStyle=`rgba(122,84,52,${.8*grav})`;ctx.lineWidth=2;ctx.stroke();}
 drawPerson(ctx,sx,feet,size,dark);
 ctx.beginPath();ctx.arc(sx+size*.6,by-size*.6,size*.55,0,TAU);ctx.fillStyle=accent;ctx.fill();
 if(grav>0&&stage>=1){const g0=feet+scaleH,ay=g0+size*2.4;ctx.globalAlpha=grav;trace(ctx,[[sx,ay],[sx,g0+3]]);ctx.strokeStyle=warm;ctx.lineWidth=2.4;ctx.stroke();trace(ctx,[[sx-5,g0+9],[sx,g0+3],[sx+5,g0+9]]);ctx.stroke();ctx.globalAlpha=1;}
 ctx.restore();
 if(!st.labels)return;
 const size2=small?10:11, held=grav>.5&&u>=.999&&stage!==2;
 pill(ctx,stage===0?'far from any planet':s<.5?'from the ground':'from the ball',M.l,M.t-30,{size:small?11:13,weight:700,color:dark});
 text(ctx,'height ↑',M.l-10,M.t+6,{align:'right',size:10});text(ctx,'time →',M.r,M.b+14,{align:'right',size:10});
 if(grav>0&&stage>=1&&feet+scaleH+size*2<h-6)text(ctx,'push',sx+8,feet+scaleH+size*2,{size:10,weight:600,color:warm});
 if(!held&&by>M.t&&by<h-8)pill(ctx,'scale: 0',sx+size*1.6,by-size*.6,{size:10,weight:600,color:accent});
 if(stage>=3){const mid=V.T/2;
  pill(ctx,'straight',X(mid),Y(V.h(mid)-shift(mid))-16,{align:'center',size:size2,weight:600,color:accent});
  if(grav>.05)pill(ctx,'pushed',X(mid),Y(-shift(mid))+18,{align:'center',size:size2,weight:600,color:dark});
 }
}

// What curvature means: straight paths that start side by side come together or spread apart.
// Progress 0..1 of a motion that plays once per chapter, finishing at three quarters of it, then holds.
function onceInChapter(st,lead=.8){
 const c=st.chapters?.[st.stage], span=c?Math.max(3,(c.end-c.start)*.75-lead):10;
 return clamp(((st.since??st.t)-lead)/span);
}
function drawTides(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, dark='#14171c', warm='#c2410c', small=w<520, stage=st.stage, P=Physics.tides(Math.max(st.mass,1e-6));
 const dot=(x,y,r,c)=>{ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=c;ctx.fill();};
 if(stage===0){
  // A plain ball seen from a little above its middle; two walkers start side by side and walk straight ahead.
  const cx=w/2, cy=small?h*.46:h*.5, R=Math.min(small?w*.38:w*.24,small?h*.32:h*.4), tilt=.42;
  const G=(lat,lon)=>{const c=Math.cos(lat),x=c*Math.sin(lon),y=Math.sin(lat),z=c*Math.cos(lon);return [cx+R*x,cy-R*(y*Math.cos(tilt)-z*Math.sin(tilt)),y*Math.sin(tilt)+z*Math.cos(tilt)];};
  const sea=ctx.createRadialGradient(cx-R*.35,cy-R*.4,R*.1,cx,cy,R);sea.addColorStop(0,'#fdf9f1');sea.addColorStop(1,'#e8dcc6');ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.fillStyle=sea;ctx.fill();ctx.strokeStyle='rgba(20,23,28,.18)';ctx.lineWidth=1;ctx.stroke();
  const arc=(f,n,style,width,dash)=>{let prev=null;for(let i=0;i<=n;i++){const p=f(i/n);if(prev&&p[2]>0&&prev[2]>0){trace(ctx,[prev,p]);ctx.strokeStyle=style;ctx.lineWidth=width;if(dash)ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}prev=p;}};
  for(let k=-5;k<=6;k++)arc(q=>G(-Math.PI/2+Math.PI*q,k*Math.PI/6),60,'rgba(20,23,28,.06)',1);
  for(let k=-2;k<=2;k++)arc(q=>G(k*Math.PI/6,TAU*q),120,k===0?'rgba(20,23,28,.25)':'rgba(20,23,28,.06)',k===0?1.3:1);
  const u=onceInChapter(st), lat=u*Math.PI/2*.999, lons=[-.35,.35];
  for(const lon of lons){arc(q=>G(Math.PI/2*q,lon),60,rgba(accent,.28),1.6,[3,4]);arc(q=>G(lat*q,lon),60,accent,2.8);}
  const a=G(lat,lons[0]),b=G(lat,lons[1]);trace(ctx,[a,b]);ctx.setLineDash([2,3]);ctx.strokeStyle=warm;ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
  dot(...a.slice(0,2),6,accent);dot(...b.slice(0,2),6,accent);
  if(!st.labels)return;
  const gap=Physics.walkersGap(lat,lons[1]-lons[0])/Physics.walkersGap(0,lons[1]-lons[0]);
  if(gap>.06)pill(ctx,'gap',(a[0]+b[0])/2,(a[1]+b[1])/2+16,{align:'center',size:small?10:11,weight:600,color:warm});
  else{const pole=G(Math.PI/2,0);pill(ctx,'they meet',pole[0],pole[1]-16,{align:'center',size:small?10:11,weight:600,color:warm});}
  return;
 }
 if(stage===1){
  // Two balls let go side by side, at rest, high above the Earth; beside them, their paths through time.
  const Re=small?h*.1:h*.14, ex=small?w*.24:w*.28, ey=small?h*.7:h*.8, r0=3, d=.3, tEnd=P.fallTime(r0,1.6), tt=tEnd*onceInChapter(st);
  drawEarth(ctx,ex,ey,Re);
  const gap=t=>{const [a,b]=[P.fall(-d,r0,t),P.fall(d,r0,t)];return Math.hypot(a[0]-b[0],a[1]-b[1]);};
  [-d,d].map(x=>P.fall(x,r0,tt)).forEach(([x,y])=>dot(ex+x*Re,ey-y*Re,5.5,accent));
  const D=small?{l:w*.5,r:w*.94,t:h*.24,b:h*.56}:{l:w*.5,r:w*.8,t:h*.3,b:h*.68}, mid=(D.t+D.b)/2, half=(D.b-D.t)*.32, Xt=t=>D.l+t/tEnd*(D.r-D.l);
  trace(ctx,[[D.l,D.t-6],[D.l,D.b+6]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1;ctx.stroke();
  for(const sgn of [-1,1]){trace(ctx,[[D.l,mid+sgn*half],[D.r,mid+sgn*half]]);ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
   const pts=Array.from({length:41},(_,i)=>{const t=tt*i/40;return [Xt(t),mid+sgn*half*gap(t)/(2*d)];});trace(ctx,pts);ctx.strokeStyle=accent;ctx.lineWidth=2.6;ctx.stroke();dot(...pts.at(-1),4.5,accent);}
  if(!st.labels)return;
  text(ctx,'their paths through time',(D.l+D.r)/2,D.t-26,{align:'center',size:small?10:12,weight:600,color:'rgba(20,23,28,.75)'});
  text(ctx,'time →',D.r,D.b+18,{align:'right',size:10});
  text(ctx,'dashed: far from any planet',D.r,mid-half-12,{align:'right',size:10,color:'rgba(20,23,28,.5)'});
  return;
 }
 if(stage===2){
  // A ring of balls let go all around the Earth shrinks; people on the ground are held off those paths.
  const cx=w/2, cy=small?h*.44:h*.5, r0=2.3, R=Math.min(small?w*.44:w*.26,small?h*.34:h*.42)/r0, n=12;
  const tEnd=P.fallTime(r0,1), tt=tEnd*onceInChapter(st);
  ctx.beginPath();ctx.arc(cx,cy,r0*R,0,TAU);ctx.setLineDash([3,5]);ctx.strokeStyle='rgba(20,23,28,.2)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
  drawEarth(ctx,cx,cy,R);
  for(const ang of [-Math.PI/2,-Math.PI/2+TAU/3,-Math.PI/2-TAU/3]){ctx.save();ctx.translate(cx+Math.cos(ang)*R,cy+Math.sin(ang)*R);ctx.rotate(ang+Math.PI/2);drawPerson(ctx,0,0,small?4.5:6,dark);
   trace(ctx,[[0,small?16:20],[0,3]]);ctx.strokeStyle=warm;ctx.lineWidth=2.2;ctx.stroke();trace(ctx,[[-4,9],[0,3],[4,9]]);ctx.stroke();ctx.restore();}
  const pos=Array.from({length:n},(_,i)=>{const ang=-Math.PI/2+TAU*(i+.5)/n,[x,y]=P.fall(Math.cos(ang)*r0,Math.sin(ang)*r0,tt);return [cx+x*R,cy+y*R];});
  trace(ctx,[...pos,pos[0]]);ctx.strokeStyle=rgba(accent,.4);ctx.lineWidth=1.4;ctx.stroke();pos.forEach(([x,y])=>dot(x,y,5.5,accent));
  return;
 }
 // Tides: a small ring falling from high above, and the same ring seen floating with its middle ball.
 // After playback the viewer sets the Earth's mass; the fall lasts as long as with the real mass (Physics.tideStretch).
 const r0=3, rho=.3, n=12, Q=st.live?Physics.tides(clamp(st.mass)):P, tEnd=(st.live?Physics.tides(1):P).fallTime(r0,2.3), tt=tEnd*onceInChapter(st);
 const Re=small?h*.085:h*.14, ex=small?w*.26:w*.3, ey=small?h*.62:h*.82;
 drawEarth(ctx,ex,ey,Re);
 const start=[[0,r0],...Array.from({length:n},(_,i)=>{const a=TAU*i/n;return [rho*Math.cos(a),r0+rho*Math.sin(a)];})], now=start.map(([x,y])=>Q.fall(x,y,tt));
 now.forEach(([x,y],i)=>dot(ex+x*Re,ey-y*Re,i?2.6:3.4,i?accent:dark));
 const [cx0,cy0]=[ex+now[0][0]*Re,ey-now[0][1]*Re], box=rho*Re*2.2;
 ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1;ctx.strokeRect(cx0-box,cy0-box,box*2,box*2);
 const ix=small?w*.72:w*.66, iy=small?h*.36:h*.48, Ri=Math.min(small?w*.12:w*.07,small?h*.1:h*.13);
 trace(ctx,[[cx0+box,cy0],[ix-Ri*1.6,iy]]);ctx.setLineDash([2,4]);ctx.strokeStyle='rgba(20,23,28,.2)';ctx.stroke();ctx.setLineDash([]);
 ctx.beginPath();ctx.arc(ix,iy,Ri,0,TAU);ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(20,23,28,.3)';ctx.stroke();ctx.setLineDash([]);
 const rel=now.slice(1).map(([x,y])=>[ix+(x-now[0][0])/rho*Ri,iy-(y-now[0][1])/rho*Ri]);
 trace(ctx,[...rel,rel[0]]);ctx.strokeStyle=rgba(accent,.5);ctx.lineWidth=1.4;ctx.stroke();rel.forEach(([x,y])=>dot(x,y,5,accent));dot(ix,iy,5.5,dark);
 if(!st.labels||tt<tEnd*.4||(st.live&&st.mass<.05))return;
 text(ctx,'stretched ↕',ix+Ri*.9,iy-Ri*1.25,{size:small?10:11,weight:600,color:warm});text(ctx,'squeezed ↔',small?ix:ix+Ri*1.05,small?iy+Ri*1.95:iy+Ri*.3,{align:small?'center':'left',size:small?10:11,weight:600,color:warm});
}

// A person on a bathroom scale in a lift: parked at the bottom, one ride to the top, then the cable snaps and the lift
// falls freely for the rest of the guide. Each chapter continues where the last one ended; nothing loops.
const LIFT_SLOW=.28, LIFT_SNAP=1;
// The explore control: the lift's upward acceleration, from falling freely (-g) at the left, through steady (0), to +g.
const liftAccel=a=>Physics.lift().g*(2*clamp(a)-1);
const liftSpeedUp=a=>{const acc=liftAccel(a);return a<.005?'falling freely':Math.abs(acc)<.15?'steady':`${Math.round(Math.abs(acc)*3.6)} km/h a second, ${acc>0?'up':'down'}`;};
function liftFallTime(st,since){
 // Seconds of free fall, slowed down for viewing; the last chapter carries on from the end of the previous one.
 const ch=st.chapters?.[2], before=ch?Math.max(0,ch.end-ch.start-LIFT_SNAP):0;
 return st.stage===2?Math.max(0,since-LIFT_SNAP)*LIFT_SLOW:(before+since)*LIFT_SLOW;
}
function drawLift(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, dark='#14171c', warm='#c2410c', small=w<520, since=st.since??st.t, stage=st.stage, L=Physics.lift();
 const sx0=small?w*.08:w*.28, sx1=small?w*.56:w*.5, top=small?40:30, bot=h*(small?.66:.94), carH=Math.min((bot-top)*.45,small?150:210), carW=(sx1-sx0)*.74, k=(bot-top-carH)/24;
 // Where the car is (metres above the lowest stop), its upward acceleration, and whether the cable still holds.
 const climb=t=>{let v=0,y=0;for(let q=0;q<t;q+=.02){v+=L.accelAt(q)*.02;y+=v*.02;}return y;}, topY=1+climb(30);
 // After playback the viewer sets how the lift speeds up (liftAccel): falling freely at the left, steady in the middle.
 const live=!!st.live, accLive=live?liftAccel(st.mass):0, readLive=live?L.reading(accLive):1;
 let yc=1,a=0,snapped=false,fall=0,tf=0;
 if(live){yc=topY;a=accLive;snapped=readLive<.005;}
 else if(stage===1){yc=1+climb(since);a=L.accelAt(since);}
 else if(stage>=2){tf=liftFallTime(st,since);yc=topY;if(tf>0){snapped=true;fall=.5*L.g*tf*tf;a=-L.g;yc=topY-fall;}}
 // The dial's needle eases to each new reading instead of jumping: averaged over the last 0.7 s of the ride,
 // and swinging down over 0.7 s once the cable snaps. Computed from time alone, so seeking stays exact.
 const settle=.7, sinceSnap=stage===2?since-LIFT_SNAP:stage>2?99:-1;
 const reading=live?readLive:stage===1?Array.from({length:15},(_,i)=>L.reading(L.accelAt(Math.max(0,since-settle*i/14)))).reduce((x,y)=>x+y)/15
  :sinceSnap>0?1-smooth(sinceSnap/settle):1;
 const offset=snapped?fall:0, floorY=yw=>bot-(yw+offset)*k, cx=(sx0+sx1)/2;
 // The shaft: walls with a mark at every floor. While falling, the view follows the car and the walls stream past.
 ctx.fillStyle='rgba(20,23,28,.03)';ctx.fillRect(sx0,0,sx1-sx0,h);
 for(const x of [sx0,sx1]){trace(ctx,[[x,0],[x,h]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1.5;ctx.stroke();}
 for(let m=Math.floor((-offset-4)/3)*3;m<=-offset+30;m+=3){const y=floorY(m);if(y<-10||y>h+10)continue;
  for(const x of [sx0,sx1]){trace(ctx,[[x,y],[x+(x===sx0?10:-10),y]]);ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1.2;ctx.stroke();}}
 const floor=floorY(yc), roof=floor-carH;
 // The cable: attached to the roof, or snapped and left behind in the shaft.
 if(!snapped){trace(ctx,[[cx,0],[cx,roof]]);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=2;ctx.stroke();}
 else{const end=floorY(topY)-carH-8;trace(ctx,Array.from({length:12},(_,i)=>[cx+Math.sin(i*1.3)*3*(i/11),end-i*6]));ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=2;ctx.stroke();}
 ctx.fillStyle='#fffdf8';ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.6;ctx.beginPath();ctx.roundRect(cx-carW/2,roof,carW,carH,6);ctx.fill();ctx.stroke();
 // You, standing on a bathroom scale, holding an apple; after the snap the apple is let go and stays where it was.
 const size=carH/7.2, scaleH=size*.5, feet=floor-scaleH-3, px=cx-size*.6;
 ctx.fillStyle='#e9e4da';ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(px-size*1.2,feet,size*2.4,scaleH,3);ctx.fill();ctx.stroke();
 ctx.fillStyle=reading>.01?warm:'rgba(20,23,28,.25)';ctx.fillRect(px-size*.3,feet+scaleH*.25,size*.6,scaleH*.5);
 // Floating: once nothing pushes, you drift gently off the scale, bobbing and turning a little; so does the apple.
 const drift=live?clamp(1-reading*4):sinceSnap>0?smooth(sinceSnap/1.6):0, lift=size*drift*(.45+.12*Math.sin(since*1.3)), sway=.09*drift*Math.sin(since*.7);
 ctx.save();ctx.translate(px,feet-lift-size*1.3);ctx.rotate(sway);drawPerson(ctx,0,size*1.3,size,dark);ctx.restore();
 // The push: the scale pushing up on your feet, as long as the reading; gone once nothing pushes.
 if(reading>.03){const ux=px-size*1.7, len=size*1.5*reading;trace(ctx,[[ux,feet],[ux,feet-len]]);ctx.strokeStyle=warm;ctx.lineWidth=2.2;ctx.lineCap='round';ctx.stroke();
  trace(ctx,[[ux-4,feet-len+6],[ux,feet-len],[ux+4,feet-len+6]]);ctx.stroke();if(st.labels)text(ctx,'push',ux-6,feet-len/2,{align:'right',size:10,weight:600,color:warm});}
 const ax=px+size*(snapped?1.3+.45*drift+.15*drift*Math.sin(since*.9):.75), ay=feet-size*(snapped?2.35+.8*drift+.1*drift*Math.cos(since*1.1):2.75);
 ctx.beginPath();ctx.arc(ax,ay,size*.38,0,TAU);ctx.fillStyle='#d6453d';ctx.fill();
 // Which way the lift is speeding up.
 if(Math.abs(a)>.01){const ux=cx+carW/2+16,dir=a>0?-1:1,y0=(roof+floor)/2,len=Math.min(60,10+Math.abs(a)*5);trace(ctx,[[ux,y0-dir*len/2],[ux,y0+dir*len/2]]);ctx.strokeStyle=accent;ctx.lineWidth=2.4;ctx.stroke();
  trace(ctx,[[ux-5,y0+dir*(len/2-7)],[ux,y0+dir*len/2],[ux+5,y0+dir*(len/2-7)]]);ctx.stroke();}
 // The dial: what the scale reads, from zero to twice your weight.
 const dx=small?w*.79:w*.73, dy=small?h*.36:h*.5, R=Math.min(small?w*.17:w*.12,small?h*.16:h*.26);
 ctx.beginPath();ctx.arc(dx,dy,R,Math.PI*.9,Math.PI*2.1);ctx.strokeStyle='rgba(20,23,28,.15)';ctx.lineWidth=R*.14;ctx.lineCap='round';ctx.stroke();
 const ang=f=>Math.PI*.9+Math.PI*1.2*Math.min(1,f/2);
 ctx.beginPath();ctx.arc(dx,dy,R,Math.PI*.9,ang(reading));ctx.strokeStyle=reading>.01?warm:'rgba(20,23,28,.15)';ctx.stroke();ctx.lineCap='butt';
 for(const f of [0,1,2]){const t=ang(f);trace(ctx,[[dx+Math.cos(t)*R*.78,dy+Math.sin(t)*R*.78],[dx+Math.cos(t)*R*.9,dy+Math.sin(t)*R*.9]]);ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1.5;ctx.stroke();}
 const na=ang(reading);trace(ctx,[[dx,dy],[dx+Math.cos(na)*R*.72,dy+Math.sin(na)*R*.72]]);ctx.strokeStyle=dark;ctx.lineWidth=3;ctx.lineCap='round';ctx.stroke();ctx.beginPath();ctx.arc(dx,dy,5,0,TAU);ctx.fillStyle=dark;ctx.fill();
 if(stage>=3&&!small&&!live){const ex=w*.88,ey=h*.16,er=16,ang2=st.t*.6;drawEarth(ctx,ex,ey,er);ctx.beginPath();ctx.arc(ex,ey,er*2.1,0,TAU);ctx.setLineDash([2,4]);ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(ex+Math.cos(ang2)*er*2.1,ey+Math.sin(ang2)*er*2.1,3.5,0,TAU);ctx.fillStyle=dark;ctx.fill();}
 if(!st.labels)return;
 text(ctx,'you weigh',dx,dy-R-(small?34:40),{align:'center',size:small?11:12,weight:600,color:'rgba(20,23,28,.6)'});
 text(ctx,`${Math.round(reading*70)} kg`,dx,dy+R*.35,{align:'center',size:small?22:30,weight:700,color:reading>.01?dark:accent});
 text(ctx,'0',dx+Math.cos(ang(0))*R*1.2,dy+Math.sin(ang(0))*R*1.2,{align:'center',size:10});

 if(snapped&&stage===2)pill(ctx,'apple let go',ax+size*.6,ay-size*.5,{size:10,weight:600,color:'#b3362f'});
 // While falling: how fast, so "faster and faster" can be seen; the fall is shown in slow motion.
 if(snapped&&!live){text(ctx,`falling at ${Math.round(L.g*tf*3.6)} km/h`,cx,small?bot+18:h*.06,{align:'center',size:small?11:12,weight:600,color:accent});
  }
 if(stage>=3&&!small&&!live)text(ctx,'orbiting',w*.88,h*.16+40,{align:'center',size:10,color:'rgba(20,23,28,.6)'});
}

// The Moon stretches the Earth: it pulls the near side more and the far side less than the centre, so the oceans bulge both ways.
function drawMoonTides(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, dark='#14171c', warm='#c2410c', small=w<520, since=st.since??st.t, stage=st.stage, M=Physics.moonTides();
 // After playback the viewer sets the Moon's mass (1 = the real Moon): the bulges grow in step, and the Moon keeps its density.
 const mass=st.live?clamp(st.mass):1;
 // On a phone the Earth sits nearer the middle and a little smaller, so every label stays on screen.
 const ex=small?w*.42:w*.36, ey=small?h*.36:h*.5, Re=Math.min(small?w*.16:w*.15,small?h*.17:h*.27), mx=small?w*.88:w*.8, mr=Re*.27*Math.cbrt(mass);
 // How much of the stretch to show: none while the pulls are compared, growing as the Earth's own fall is taken away.
 const morph=stage===0?1:stage===1?0:stage===2?smooth((since-2.5)/4):1, b=.11*morph*mass;
 // Seen from above the North Pole the Earth turns anticlockwise: a negative angle on the canvas.
 const spin=stage>=3?-since*.35:0;
 const ocean=ctx.createRadialGradient(ex,ey,Re*.9,ex,ey,Re*1.3);ocean.addColorStop(0,'rgba(59,130,246,.35)');ocean.addColorStop(1,'rgba(59,130,246,.2)');
 ctx.beginPath();for(let i=0;i<=120;i++){const th=TAU*i/120,r=Re*(1.08+b*M.shape(th));const x=ex+Math.cos(th)*r,y=ey+Math.sin(th)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fillStyle=ocean;ctx.fill();ctx.strokeStyle='rgba(37,99,235,.45)';ctx.lineWidth=1;ctx.stroke();
 ctx.save();ctx.translate(ex,ey);ctx.rotate(spin);drawEarth(ctx,0,0,Re,{lat:90,lon:-10});ctx.restore();
 if(mr>.5){ctx.beginPath();ctx.arc(mx,ey,mr,0,TAU);const moon=ctx.createRadialGradient(mx-mr*.3,ey-mr*.3,mr*.1,mx,ey,mr);moon.addColorStop(0,'#f4f1ea');moon.addColorStop(1,'#a9a39a');ctx.fillStyle=moon;ctx.fill();}
 // Arrows: the Moon's pull at the near side, centre and far side (differences enlarged), or the stretch left after the Earth's own fall.
 if(stage===1||stage===2){const c=M.centre[0], E=.45/(M.tide(1,0)[0]/c), Lc=Re*.55;
  const pts=[[1,0],[0,0],[-1,0],[0,1],[0,-1]];
  for(const [x,y] of pts){const t=M.tide(x,y), pull=[c+E*t[0],E*t[1]], keep=[E*t[0],E*t[1]], v=stage===1?pull:[pull[0]+(keep[0]-pull[0])*morph,pull[1]+(keep[1]-pull[1])*morph];
   if(stage===1&&(y!==0))continue;
   const sx=ex+x*Re*(x?1.08:0), sy=ey+y*Re*1.08, L=Lc/c, vx=v[0]*L, vy=v[1]*L, len=Math.hypot(vx,vy);if(len<3)continue;
   trace(ctx,[[sx,sy],[sx+vx,sy+vy]]);ctx.strokeStyle=x===0&&y===0?dark:warm;ctx.lineWidth=2.6;ctx.lineCap='round';ctx.stroke();
   const ux=vx/len,uy=vy/len;trace(ctx,[[sx+vx-ux*8-uy*5,sy+vy-uy*8+ux*5],[sx+vx,sy+vy],[sx+vx-ux*8+uy*5,sy+vy-uy*8-ux*5]]);ctx.stroke();}}
 // Two tides a day: a place on the coast turns through both bulges; its water level is traced below.
 let mark=null;
 if(stage>=3){const ang=Math.PI*.75+spin;mark=[ex+Math.cos(ang)*Re,ey+Math.sin(ang)*Re];ctx.beginPath();ctx.arc(...mark,5,0,TAU);ctx.fillStyle=dark;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
  const gx=small?w*.1:w*.6, gw=small?w*.8:w*.32, gy=small?h*.7:h*.72, gh=small?h*.12:h*.14;
  trace(ctx,[[gx,gy+gh/2],[gx+gw,gy+gh/2]]);ctx.strokeStyle='rgba(20,23,28,.15)';ctx.lineWidth=1;ctx.stroke();
  trace(ctx,Array.from({length:121},(_,i)=>{const f=i/120;return [gx+f*gw,gy+gh/2-M.shape(Math.PI*.75-f*TAU)*gh*.45*mass];}));ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.stroke();
  const f=((-spin%TAU)+TAU)%TAU/TAU;ctx.beginPath();ctx.arc(gx+f*gw,gy+gh/2-M.shape(Math.PI*.75+spin)*gh*.45*mass,4.5,0,TAU);ctx.fillStyle=dark;ctx.fill();
  if(st.labels){text(ctx,'your water level, one day',gx,gy-12,{size:small?10:11,weight:600,color:'rgba(20,23,28,.65)'});}}
 if(!st.labels)return;
 const size=small?10:11;
 if(mass>.05)text(ctx,'Moon',small?w-8:mx,ey+Re*.27+16,{align:small?'right':'center',size:10,color:'rgba(20,23,28,.55)'});
 if(stage===0||stage>=3&&mass>.05){pill(ctx,'high tide',ex+Re*1.25,ey-Re*.28,{size,weight:600,color:accent});pill(ctx,'high tide',ex-Re*1.25,ey-Re*.28,{align:'right',size,weight:600,color:accent});
  if(stage===0){pill(ctx,'low tide',ex,ey-Re*1.12-14,{align:'center',size,color:'rgba(20,23,28,.6)'});}}
 if(stage===1){pill(ctx,'pulled most',ex+Re*1.08,ey+24,{align:'center',size,weight:600,color:warm});pill(ctx,'centre',ex,ey+24,{align:'center',size,weight:600,color:dark});pill(ctx,'pulled least',ex-Re*1.08,ey+24,{align:'center',size,weight:600,color:warm});
  }
 if(stage===2&&morph>.6){pill(ctx,'pulled ahead',ex+Re*1.3,ey+22,{size,weight:600,color:warm});pill(ctx,'left behind',ex-Re*1.3,ey+22,{align:'right',size,weight:600,color:warm});pill(ctx,'squeezed',ex+12,ey-Re*1.2,{size,weight:600,color:warm});}
}

// Why nothing can travel faster than light. A rocket fires the same push again and again. By everyday adding each
// push adds half light speed, so the second would reach light speed and the third pass it. But light does not add:
// as the coasting rocket passes a lamp on the ground, both lamps flash together and, seen from the ground, the two
// flashes travel side by side at light speed. The crew time their own flash too and find it leaving them at full light
// speed, after every push, so they never gain on light. Seen from the ground the rocket's speed therefore climbs 50%,
// 80%, 93%... toward light speed without reaching it. Each chapter has a fixed plan; after playback the viewer sets the
// number of pushes. Exact for equal pushes (Physics.limitSpeed); motion on screen is slowed for viewing.
const LIMIT={mode:''};
// Whole percentages until the speed is within a few percent of light, then just enough decimals never to show 100%.
function limitPct(v){const d=Math.max(0,Math.floor(-Math.log10(Math.max(1e-9,1-v)))-1);return (v*100).toFixed(Math.min(4,d))+'%';}
// Light's speed on screen, in strip widths per second, shared by chapters 1 to 3 so light and the rocket keep their
// speeds: slow enough that chapter 2's flashes (fired a second before its second sentence) and chapter 3's flash (fired
// early in its first sentence) are still in flight as each chapter ends.
function limitLight(chapters){
 const timing=i=>{const c=chapters?.[i], lines=c?.lines||[], c0=c?.start||0, at=k=>lines[k]?lines[k].start-c0:3+4*k;return {lines,at,end:c?.end!=null?c.end-c0:null};};
 const two=timing(1), three=timing(2), flash=two.lines[1]?Math.max(1.2,two.at(1)-1):two.at(0)+1.2, crew=three.at(0)+.6;
 const speed=Math.min(.8/Math.max(3,(two.end??flash+6)-flash-.2),.84/Math.max(3,(three.end??crew+8)-crew-.2));
 return {flash,crew,speed};
}
function limitPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 if(st.since===undefined)return {mode:'thumb',t:2};
 if(st.live){const n=Math.round(clamp(st.mass)*10);return {mode:'live',n,t:st.t||0};}
 // 1: the rocket fires one push and coasts half way to the wall; with the second sentence, ghost rockets take equal
 // leaps that reach the wall on the second and sail past it on the third.
 if(st.stage===0)return {mode:'add',n:smooth((t-.5)/.7),everyday:smooth((t-at(1)-.2)/1.9),burn:t>.5&&t<1.2,t};
 // 2: seen from the ground, the rocket coasts past a lamp post; both lamps flash and the flashes travel side by side.
 if(st.stage===1)return {mode:'lamp',n:1,flash:limitLight(st.chapters).flash,dim:smooth(t/.6),t};
 // 3: seen from the rocket: the ground streams back and the crew's flash leaves at light speed; with the second
 // sentence another push makes the ground stream faster, and the same flash still pulls away at light speed.
 if(st.stage===2)return {mode:'crew',n:1,push:at(1)+.5,first:limitLight(st.chapters).crew,dim:1,t};
 // 4: the same push again and again. The near-wall speeds are spread out (a fixed square-root scale) so the shrinking
 // leaps stay visible and the rocket only ever advances towards the wall.
 const pushes=[at(0)+1,at(0)+2.6,at(1)+.5,at(1)+1.7,at(1)+2.9];
 let n=1,burn=false;for(const p of pushes){n+=smooth((t-p)/.7);if(t>=p&&t<p+.7)burn=true;}
 return {mode:'climb',n,burn,t};
}
// A deep space background with calm, static, deterministic stars, shared by every speed-limit chapter. It reuses the
// night-sky star array and palette so the lab's two space scenes match.
function spaceBg(ctx,w,h){
 const g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'rgb(6,9,24)');g.addColorStop(.6,'rgb(9,13,34)');g.addColorStop(1,'rgb(13,18,44)');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 for(const [u,v,s,warm] of NIGHT_STARS){const x=u*w, y=v*h, rr=.4+1.3*s**5, col=nightMix([200,214,255],[255,224,190],warm), a=+(.22+.55*s).toFixed(3);
  if(s>.972){const halo=ctx.createRadialGradient(x,y,0,x,y,rr*6);halo.addColorStop(0,nightRgb(col,.3));halo.addColorStop(1,nightRgb(col,0));ctx.fillStyle=halo;ctx.fillRect(x-rr*6,y-rr*6,rr*12,rr*12);}
  ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.fillStyle=nightRgb(col,a);ctx.fill();}
}
function drawLimit(ctx,w,h,spec,st){
 const plan=limitPlan(st), small=w<520, light='#f59e0b', accent='#8ec2ff', ink='rgba(232,237,255,.95)', muted='rgba(200,210,245,.7)';
 LIMIT.mode=plan.mode;
 const T=plan.t, size=small?10:12;
 // The rocket flies in space: a deep night sky with calm, static stars behind every chapter.
 spaceBg(ctx,w,h);
 // The track runs from rest on the left to a glowing light-speed wall on the right; a position along it is the speed
 // seen from the ground, as a fraction of light speed. Chapters 2 and 3 reuse it as the ground strip.
 const x0=w*(small?.08:.12), x1=w*(small?.92:.88), lane=x1-x0, lampX=x0+lane*.2, win={top:h*.12,base:h*.88};
 const r=small?17:26, ry=h*.38, gy=h*.78, head=h*.6, lampY=ry-r*.45;
 const c=limitLight(st.chapters).speed*lane;
 // A label on a dark chip so light text stays legible over the stars; counted toward the label budget via text().
 const tag=(value,x,y,{align='left',color=ink,weight=600,sz=size}={})=>{ctx.font=`${weight} ${sz}px ${FONT}`;const wd=ctx.measureText(value).width, left=align==='right'?x-wd:align==='center'?x-wd/2:x;
  ctx.fillStyle='rgba(6,10,26,.62)';ctx.beginPath();ctx.roundRect?ctx.roundRect(left-6,y-sz*.82,wd+12,sz*1.64,sz*.82):ctx.rect(left-6,y-sz*.82,wd+12,sz*1.64);ctx.fill();
  text(ctx,value,x,y,{align,size:sz,weight,color});};
 const glow=(x,y,rr,a=1)=>{const g=ctx.createRadialGradient(x,y,0,x,y,rr*3);g.addColorStop(0,rgba(light,.6*a));g.addColorStop(1,rgba(light,0));ctx.fillStyle=g;ctx.fillRect(x-rr*3,y-rr*3,rr*6,rr*6);
  ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.fillStyle=rgba(light,a);ctx.fill();};
 const frame=(a,name)=>{ctx.save();ctx.globalAlpha=a;
  trace(ctx,[[x0,gy],[x1,gy]]);ctx.strokeStyle='rgba(200,210,245,.32)';ctx.lineWidth=1.4;ctx.stroke();
  if(st.labels){tag('ground',x1,gy+(small?13:15),{align:'right',color:muted,sz:size-1});
   if(name)tag(name,x0,win.top+(small?12:15),{color:muted,weight:700,sz:size-1});}
  ctx.restore();};
 const rocket=(x,a,burn,flash)=>{ctx.save();ctx.globalAlpha=a;drawRocket(ctx,x,ry,r,1,burn,T,true);
  ctx.beginPath();ctx.arc(x,lampY,5,0,TAU);ctx.fillStyle='#fde68a';ctx.fill();ctx.strokeStyle='rgba(120,80,0,.6)';ctx.lineWidth=1;ctx.stroke();
  if(flash>0)glow(x,lampY,6+5*flash,flash);ctx.restore();};
 // The glowing light-speed wall: a tall bright-amber bar at a point on the track, with its glow.
 const wall=wx=>{ctx.save();const top=win.top+(small?8:12), bot=gy, g=ctx.createLinearGradient(wx-11,0,wx+11,0);
  g.addColorStop(0,rgba(light,0));g.addColorStop(.5,rgba(light,.6));g.addColorStop(1,rgba(light,0));
  ctx.fillStyle=g;ctx.fillRect(wx-11,top,22,bot-top);ctx.fillStyle='#fcd34d';ctx.fillRect(wx-2,top,4,bot-top);
  if(st.labels)tag('light speed',wx-(small?8:10),top+(small?9:12),{align:'right',color:light,weight:700});ctx.restore();};
 if(plan.mode==='lamp'){
  // As the rocket passes the lamp post, its own lamp and the post's lamp flash together; both flashes travel at light
  // speed, side by side, and the rocket falls behind.
  frame(plan.dim,'');
  const since=T-plan.flash, burst=since>=0?clamp(1-since/.35):0;
  ctx.save();ctx.globalAlpha=plan.dim;ctx.fillStyle='rgba(205,214,248,.5)';ctx.fillRect(lampX-2,head,4,gy-head);
  ctx.beginPath();ctx.arc(lampX,head,5.5,0,TAU);ctx.fillStyle='#fde68a';ctx.fill();ctx.strokeStyle='rgba(120,80,0,.6)';ctx.lineWidth=1;ctx.stroke();ctx.restore();
  if(burst>0)glow(lampX,head,6+5*burst,burst);
  const rx=lampX+.5*c*since;
  if(rx>x0-r&&rx<x1+r)rocket(rx,clamp((rx-x0+r)/30)*clamp((x1-rx)/30),false,burst);
  const travel=(x1-lampX)/c;
  if(since>.05&&since<travel+.4){const px=Math.min(x1,lampX+c*since), fade=clamp((travel+.4-since)/.4);
   ctx.save();ctx.globalAlpha=fade;
   // Faint trails back to the post show that both flashes left it together.
   for(const y of [lampY,head]){const g=ctx.createLinearGradient(lampX,0,px,0);g.addColorStop(0,rgba(light,0));g.addColorStop(1,rgba(light,.45));
    trace(ctx,[[lampX,y],[px,y]]);ctx.strokeStyle=g;ctx.lineWidth=3;ctx.stroke();}
   glow(px,lampY,6);glow(px,head,6);
   ctx.setLineDash([3,4]);trace(ctx,[[px,lampY+7],[px,head-7]]);ctx.strokeStyle=rgba(light,.6);ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
   // The label rides beside the flashes, and switches to their left side where the stage ends.
   ctx.font=`600 ${size}px ${FONT}`;const right=px+16+ctx.measureText('same speed').width<x1;
   if(st.labels)tag('same speed',right?px+10:px-10,(ry+r*.9+head)/2,{align:right?'left':'right',color:light});ctx.restore();}
 }
 if(plan.mode==='crew'){
  // Seen from the rocket: the crew stay put while the ground streams backward at the rocket's speed. Their lamp flashes
  // once and the flash pulls away at light speed; after another push the ground streams faster, and the same flash
  // still pulls away at exactly the same speed.
  frame(1,'seen from the rocket');
  const rx=x0+lane*.16, ramp=.6, g0=.5*c, g1=Physics.limitSpeed(2)*c, go=T-plan.push;
  const back=g0*T+(go<=0?0:go<ramp?(g1-g0)*go*go/(2*ramp):(g1-g0)*(ramp/2+go-ramp)), gap=lane/7;
  for(let k=0;k<7;k++){const px=x0+((k*gap-back)%lane+lane)%lane;ctx.fillStyle='rgba(200,210,245,.4)';ctx.fillRect(px-1.5,gy-16,3,16);}
  const since=T-plan.first, burst=since>=0?clamp(1-since/.35):0;
  if(since>.05){const px=Math.min(x1,rx+c*since), fade=clamp((x1+4-px)/40);
   ctx.save();ctx.globalAlpha=fade;const g=ctx.createLinearGradient(rx,0,px,0);g.addColorStop(0,rgba(light,0));g.addColorStop(1,rgba(light,.45));
   trace(ctx,[[rx,lampY],[px,lampY]]);ctx.strokeStyle=g;ctx.lineWidth=3;ctx.stroke();glow(px,lampY,6);
   if(st.labels&&px>rx+50){ctx.font=`600 ${size}px ${FONT}`;const half=ctx.measureText('full light speed').width/2+6;
    tag('full light speed',clamp(px,x0+half,x1-half),lampY-(small?14:17),{align:'center',color:light});}
   ctx.restore();}
  rocket(rx,1,go>0&&go<ramp,burst);
 }
 if(plan.mode==='add'||plan.mode==='climb'||plan.mode==='live'||plan.mode==='thumb'){
  const wallFrac=plan.mode==='add'?.62:1, wallX=x0+lane*wallFrac, span=wallX-x0;
  // Speed to a point on the track. Chapters 4/live use a fixed square-root scale that spreads the near-wall speeds, so
  // the shrinking leaps stay visible and the rocket only ever advances towards the wall, never back. Chapter 1 stays
  // linear so the everyday-adding ghost can sail past the wall.
  const noseX=plan.mode==='add'?s=>wallX-span*(1-s):s=>wallX-span*Math.sqrt(Math.max(0,1-s));
  const v=plan.mode==='add'?.5*clamp(plan.n):plan.mode==='thumb'?.62:Physics.limitSpeed(Math.max(0,plan.n||0));
  frame(1,'');
  // The rail the rocket rides, from rest to the wall.
  const railY=ry+r*.7;trace(ctx,[[x0,railY],[wallX,railY]]);ctx.strokeStyle='rgba(200,210,245,.24)';ctx.lineWidth=2;ctx.stroke();
  wall(wallX);
  if(plan.mode==='add'&&plan.everyday>0){
   // Just adding up: equal leaps of half light speed each, reaching the wall on the second and sailing past it on the third.
   const e=clamp(plan.everyday), vLead=.5+e;
   ctx.save();ctx.globalAlpha=.7;ctx.setLineDash([6,6]);trace(ctx,[[x0,ry],[noseX(vLead),ry]]);ctx.strokeStyle='rgba(185,196,235,.55)';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);
   for(const vk of [.5,1,1.5])if(vLead+1e-6>=vk){const gx=noseX(vk);ctx.beginPath();ctx.arc(gx,ry,5.5,0,TAU);ctx.fillStyle='rgba(10,14,32,.9)';ctx.fill();ctx.strokeStyle='rgba(205,214,248,.7)';ctx.lineWidth=1.6;ctx.stroke();}
   drawRocket(ctx,noseX(vLead)-r*.85,ry,r*.85,1,e>0&&e<1,plan.t,true);
   if(st.labels)tag('just adding up',x0,ry-r-(small?10:14),{color:muted});ctx.restore();}
  const rx=clamp(noseX(v)-r,x0,wallX-r-3);
  drawRocket(ctx,rx,ry,r,1,plan.burn,plan.t,true);
  if(plan.mode==='climb'){
   // The near-wall speeds are shown spread out, so name it a closer look at the wall.
   if(st.labels)tag('closer look',wallX-(small?8:10),win.top+(small?28:34),{align:'right',color:muted,sz:size-1});
   // One flame glyph per push, all the same size: equal effort, while the leaps toward the wall shrink.
   const pushes=clamp(Math.ceil(plan.n-1e-6),1,6), fy=h*.63, step=small?22:30, gw=small?8:11, gx0=x0+gw+(small?4:8);
   for(let k=0;k<pushes;k++){const fx=gx0+k*step, fl=ctx.createLinearGradient(fx-gw,0,fx+gw,0);fl.addColorStop(0,'rgba(255,186,84,.98)');fl.addColorStop(1,'rgba(255,130,40,.25)');
    ctx.beginPath();ctx.moveTo(fx+gw,fy);ctx.quadraticCurveTo(fx-gw*.3,fy-gw*.8,fx-gw,fy);ctx.quadraticCurveTo(fx-gw*.3,fy+gw*.8,fx+gw,fy);ctx.closePath();ctx.fillStyle=fl;ctx.fill();}
   if(st.labels)tag('equal pushes',gx0-gw,fy-(small?16:20),{color:muted});}
  if(st.labels&&v>.02)tag(limitPct(v),clamp(rx,x0+26,x1-26),ry+r+(small?15:18),{align:'center',color:accent,weight:700,sz:size+1});
 }
}

// Why the night sky is dark (Olbers' paradox). You stand on a hill under the night sky. If stars filled space evenly,
// forever and unchanging, each shell of stars around you would add the same light and every sight line would end on a
// star, so the sky would blaze like the Sun's surface. The universe began 13.8 billion years ago, so only light from a
// bubble around you has arrived, and within it stars cover a tiny share of the sky (Physics.nightCover). The shells are
// a slice through space. After playback the viewer sets how long the stars have shone in an unchanging universe.
// Layouts and star layers are cached per stage size (the player and the previews differ).
const NIGHT={mode:'',sky:new Map(),field:new Map()};
const nightKeep=(map,key,value)=>{if(map.size>5)map.delete(map.keys().next().value);map.set(key,value);return value;};
const nightRand=seed=>{let x=seed;return ()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648;};};
// Fixed stars and Milky Way dust, as fractions of the sky, so every frame matches.
const NIGHT_STARS=(()=>{const r=nightRand(17);return Array.from({length:280},()=>[r(),r(),r(),r()]);})();
const NIGHT_DUST=(()=>{const r=nightRand(29);return Array.from({length:1400},()=>[r(),(r()+r()+r()-1.5)/1.5,r()]);})();
const nightMix=(a,b,f)=>a.map((v,i)=>Math.round(v+(b[i]-v)*clamp(f)));
const nightRgb=(c,a=1)=>`rgba(${c[0]},${c[1]},${c[2]},${a})`;
// Years in words, from "no time" to powers of ten.
function nightAge(y){
 if(y<=0)return 'no time';
 if(y<1e15){const [s,name]=y>=1e12?[1e12,'trillion']:[1e9,'billion'], x=y/s;return `${x<100?x.toFixed(1).replace(/\.0$/,''):Math.round(x).toLocaleString('en-US')} ${name} years`;}
 let e=Math.floor(Math.log10(y)), m=Math.round(y/10**e);if(m>=10){m=1;e++;}
 return `${m===1?'':m+' × '}10${String(e).split('').map(d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join('')} years`;
}
// A share of the sky in words: tiny shares as one part in so many.
function nightShare(v){
 if(v<=0)return 'none';
 if(v>=.9995)return 'all of it';
 if(v>=.01)return Math.round(v*100)+'%';
 if(v>=1e-3)return (v*100).toFixed(1)+'%';
 const n=1/v;
 for(const [s,name] of [[1e12,'trillion'],[1e9,'billion'],[1e6,'million'],[1e3,'thousand']])
  if(n>=s){const x=n/s;return `1 part in ${x<10?x.toFixed(1).replace(/\.0$/,''):Math.round(x).toLocaleString('en-US')} ${name}`;}
 return `1 part in ${Math.round(n)}`;
}
function nightPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 const last=at(Math.max(1,lines.length-1));
 if(st.since===undefined)return {mode:'thumb',t:2};
 if(st.live)return {mode:'live',years:Physics.nightYears(clamp(st.mass)),t:st.t||0};
 // 1: dusk turns to night while the stars come out; with the second sentence a dark gap between them is ringed.
 if(st.stage===0)return {mode:'night',night:smooth((t-.2)/Math.max(2.4,at(1)-.4)),gap:smooth((t-at(1)-.3)/.8),t};
 // 2: shells of stars appear one after another out to the stage edge; with the second sentence a near and a far shell
 // are compared; with the last, sight lines reach out until each ends on a star, and the sky blazes.
 if(st.stage===1)return {mode:'shells',shells:clamp((t-.3)/Math.max(1.6,at(1)-1)),compare:smooth((t-at(1)+.4)/.5)*(1-smooth((t-last+.1)/.5)),reach:clamp((t-last-.3)/3.6),t};
 // 3: the blaze fades and a bubble grows around you to the distance light has crossed since the beginning; with the
 // second sentence light from stars beyond it creeps inward, still on its way; with the last, sight lines go out and
 // most find only darkness.
 if(st.stage===2)return {mode:'bubble',fade:smooth(t/.9),grow:smooth((t-.7)/Math.max(1.6,at(1)-1)),travel:Math.max(0,t-at(1)-.2),way:smooth((t-at(1)-.2)/.6),look:lines.length>2?clamp((t-last-.3)/1.8):0,t};
 // 4: back to the night; with the last sentence the oldest light travels toward you, stretching and fading.
 return {mode:'end',back:smooth(t/1.2),wave:lines.length>1?clamp((t-last-.2)/3.4):0,t};
}
function nightLayout(w,h){
 const small=w<520, gy=h*(small?.84:.8), cx=w*.5, s=small?20:25, eye=[cx-s*.09,gy-s*.93];
 const ax=small?(w/2-8)/9:(w/2-18)/14, ay=small?(eye[1]-10)/15:Math.min(ax*.8,(eye[1]-12)/12);
 return {small,gy,cx,s,eye,ax,ay,rho:Math.max(1.9,.075*Math.sqrt(ax*ay)),H:3.4,gap:small?[w*.72,h*.3,22]:[w*.73,h*.36,30]};
}
// The slice of space: shells k = 1, 2, ... around your eye, 2k stars on shell k (even spacing in the slice), each
// covering the same share of the shell, so every shell covers the same share of the sky. Sight lines spread evenly
// across the sky end on the first star they meet; the layout is chosen so each ends on a star inside the stage.
function nightField(L,w,h){
 const key=`${w}x${h}`;if(NIGHT.field.has(key))return NIGHT.field.get(key);
 const K=L.small?24:22, rays=L.small?15:25, lo=L.small?.5:.2, hi=Math.PI-lo, pos=(k,a)=>[L.eye[0]+k*Math.cos(a)*L.ax,L.eye[1]-k*Math.sin(a)*L.ay];
 const inside=([x,y])=>x>8&&x<w-8&&y>8;
 let best=null;
 for(let seed=1;seed<400&&!(best&&best.hits.length===rays);seed++){
  const r=nightRand(seed*7919+3), stars=[];
  for(let k=1;k<=K;k++)for(let i=0;i<k;i++){const a=(i+.15+.7*r())/k*Math.PI;stars.push({k,a,half:.24/k,p:pos(k,a)});}
  const hits=[];
  for(let j=0;j<rays;j++){const th=lo+(hi-lo)*(j+.5)/rays, star=stars.find(s=>Math.abs(s.a-th)<=s.half);if(star&&inside(star.p))hits.push({th,star});}
  if(!best||hits.length>best.hits.length)best={stars,hits};
 }
 // Stars beyond the bubble whose light is shown on its way, spread around the sky at varied distances.
 const pulses=[];
 for(let i=0;i<8;i++){const want=.35+(Math.PI-.7)*i/7, wantK=L.H+3+(i*3)%6;
  const pick=best.stars.filter(s=>s.k>=L.H+3&&inside(s.p)&&s.p[1]>24&&!pulses.includes(s)).sort((a,b)=>Math.abs(a.a-want)*6+Math.abs(a.k-wantK)-(Math.abs(b.a-want)*6+Math.abs(b.k-wantK)))[0];
  if(pick)pulses.push(pick);}
 return nightKeep(NIGHT.field,key,{K,pos,stars:best.stars,hits:best.hits,pulses,far:Math.max(...best.hits.map(x=>x.star.k))});
}
// The sky's own stars and the Milky Way, drawn once per stage size.
function nightStarsLayer(w,h,L){
 const dpr=window.devicePixelRatio||1, key=`${w}x${h}x${dpr}`;
 if(NIGHT.sky.has(key))return NIGHT.sky.get(key);
 const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
 const g=c.getContext('2d');g.scale(dpr,dpr);
 const A=[-.05*w,L.gy*.95], B=[1.05*w,L.gy*.0], dx=B[0]-A[0], dy=B[1]-A[1], len=Math.hypot(dx,dy), nx=-dy/len, ny=dx/len, wide=h*(L.small?.075:.1);
 g.save();g.translate((A[0]+B[0])/2,(A[1]+B[1])/2);g.rotate(Math.atan2(dy,dx));g.scale(1,wide*1.7/(len/2));
 const band=g.createRadialGradient(0,0,0,0,0,len/2);band.addColorStop(0,'rgba(178,186,236,.17)');band.addColorStop(.55,'rgba(150,160,220,.08)');band.addColorStop(1,'rgba(150,160,220,0)');
 g.fillStyle=band;g.beginPath();g.arc(0,0,len/2,0,TAU);g.fill();g.restore();
 const [gx,gy,gr]=L.gap, clear=(x,y)=>Math.hypot(x-gx,y-gy)>gr*1.15;
 for(const [u,n,s] of NIGHT_DUST){const x=A[0]+dx*u+nx*n*wide, y=A[1]+dy*u+ny*n*wide;if(!clear(x,y))continue;
  g.fillStyle=`rgba(215,222,255,${((.1+.28*s)*(1-Math.abs(n)*.85)).toFixed(3)})`;g.fillRect(x,y,.9,.9);}
 for(const [u,v,s,warm] of NIGHT_STARS){const x=u*w, y=v*(L.gy-8);if(!clear(x,y))continue;
  const fade=clamp((L.gy-y)/(h*.2)), r=.45+1.5*s**5, col=nightMix([200,214,255],[255,224,190],warm), a=(.3+.7*s)*fade;
  if(s>.965){const halo=g.createRadialGradient(x,y,0,x,y,r*6);halo.addColorStop(0,nightRgb(col,.35*fade));halo.addColorStop(1,nightRgb(col,0));g.fillStyle=halo;g.fillRect(x-r*6,y-r*6,r*12,r*12);
   g.strokeStyle=nightRgb(col,.3*fade);g.lineWidth=.7;trace(g,[[x-r*5,y],[x+r*5,y]]);g.stroke();trace(g,[[x,y-r*5],[x,y+r*5]]);g.stroke();}
  g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=nightRgb(col,a.toFixed(3));g.fill();}
 return nightKeep(NIGHT.sky,key,c);
}
function nightDot(ctx,x,y,r,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,r*2.6);g.addColorStop(0,`rgba(255,253,244,${a})`);g.addColorStop(.3,`rgba(255,236,196,${a*.8})`);g.addColorStop(.45,`rgba(255,220,160,${a*.25})`);g.addColorStop(1,'rgba(255,214,150,0)');
 ctx.fillStyle=g;ctx.fillRect(x-r*2.6,y-r*2.6,r*5.2,r*5.2);
}
function nightTag(ctx,value,x,y,{align='center',size=11,color='rgba(228,234,255,.9)',back='rgba(5,9,24,.72)',weight=600}={}){
 ctx.font=`${weight} ${size}px ${FONT}`;const width=ctx.measureText(value).width, left=align==='right'?x-width:align==='center'?x-width/2:x;
 ctx.fillStyle=back;ctx.beginPath();ctx.roundRect?ctx.roundRect(left-6,y-size*.8,width+12,size*1.6,size*.8):ctx.rect(left-6,y-size*.8,width+12,size*1.6);ctx.fill();
 text(ctx,value,x,y,{align,size,weight,color});
}
// You, standing on the hilltop seen from behind, looking out at the stars: one solid silhouette with the arms hanging
// close to the body. The head sits where the sight lines meet; a faint rim of skylight traces the outline.
function nightPerson(ctx,x,feet,s,col,rim){
 const cx=x-s*.09, P=(dx,dy)=>[cx+dx*s,feet+dy*s];
 const shape=grow=>{const g=grow/2;
  // Torso and shorts: sloping shoulders, a slimmer waist.
  ctx.beginPath();ctx.moveTo(...P(-.17,-.7));
  ctx.bezierCurveTo(...P(-.18,-.77),...P(-.12,-.8),...P(-.05,-.81));ctx.lineTo(...P(.05,-.81));
  ctx.bezierCurveTo(...P(.12,-.8),...P(.18,-.77),...P(.17,-.7));
  ctx.quadraticCurveTo(...P(.13,-.58),...P(.13,-.47));ctx.lineTo(...P(.15,-.31));ctx.lineTo(...P(-.15,-.31));ctx.lineTo(...P(-.13,-.47));
  ctx.quadraticCurveTo(...P(-.13,-.58),...P(-.17,-.7));ctx.closePath();
  if(g){ctx.lineWidth=grow;ctx.lineJoin='round';ctx.stroke();}ctx.fill();
  // Legs, arms close to the body, and the neck.
  ctx.lineCap='round';
  const limb=(pts,width)=>{ctx.lineWidth=width+grow;trace(ctx,pts.map(q=>P(...q)));ctx.stroke();};
  limb([[-.07,-.33],[-.075,-.17],[-.07,-.03]],.11);limb([[.07,-.33],[.075,-.17],[.07,-.03]],.11);
  limb([[-.16,-.7],[-.18,-.56],[-.17,-.43]],.075);limb([[.16,-.7],[.18,-.56],[.17,-.43]],.075);
  limb([[0,-.8],[0,-.86]],.1);
  // Head, tipped slightly up.
  ctx.beginPath();ctx.ellipse(...P(0,-.935),s*.105+g,s*.12+g,0,0,TAU);ctx.fill();};
 ctx.save();
 if(rim){ctx.strokeStyle=rim;ctx.fillStyle=rim;shape(1.8);}
 ctx.strokeStyle=col;ctx.fillStyle=col;shape(0);ctx.restore();
}
function nightGround(ctx,w,h,L,blaze){
 const far=x=>L.gy-h*.042+h*.016*Math.sin(x/w*6.3+1.1)+h*.011*Math.sin(x/w*15.7+.4);
 const near=x=>L.gy+((x-L.cx)/(w*.5))**2*h*(L.small?.06:.085)+h*.005*Math.sin((x-L.cx)/w*21);
 const shape=(f,col)=>{ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w+4;x+=4)ctx.lineTo(x,f(x));ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=col;ctx.fill();};
 const glow=ctx.createLinearGradient(0,L.gy-h*.14,0,L.gy);glow.addColorStop(0,'rgba(80,100,170,0)');glow.addColorStop(1,`rgba(80,100,170,${.2*(1-blaze)})`);
 ctx.fillStyle=glow;ctx.fillRect(0,L.gy-h*.14,w,h*.14);
 shape(far,nightRgb(nightMix([16,24,50],[150,118,96],blaze)));
 shape(near,nightRgb(nightMix([6,9,19],[52,40,34],blaze)));
 ctx.beginPath();for(let x=0;x<=w+4;x+=4)x?ctx.lineTo(x,near(x)):ctx.moveTo(x,near(x));
 ctx.strokeStyle=blaze>0?`rgba(255,238,205,${.85*blaze})`:'rgba(140,160,230,.2)';ctx.lineWidth=1.2;ctx.stroke();
 // Two pines on the hillside.
 const dark=nightRgb(nightMix([4,6,14],[40,30,26],blaze));ctx.fillStyle=dark;
 for(const [fx,fh] of [[L.small?.34:.27,L.small?.13:.16],[L.small?.42:.31,L.small?.09:.11]]){
  const tx=L.cx+w*fx, ty=near(tx)+2, th=h*fh;ctx.fillRect(tx-th*.025,ty-th*.2,th*.05,th*.22);
  for(let i=0;i<4;i++){const y0=ty-th*.14-i*th*.19, wd=th*(.27-.05*i);ctx.beginPath();ctx.moveTo(tx-wd,y0);ctx.lineTo(tx,y0-th*.36);ctx.lineTo(tx+wd,y0);ctx.closePath();ctx.fill();}}
 nightPerson(ctx,L.cx,L.gy+1,L.s,dark,blaze>.5?null:'rgba(150,170,240,.22)');
}
function drawNight(ctx,w,h,spec,st){
 const plan=nightPlan(st), L=nightLayout(w,h), F=['shells','bubble','end'].includes(plan.mode)?nightField(L,w,h):null, size=L.small?10:12, m=plan.mode, [ex,ey]=L.eye;
 NIGHT.mode=m;
 let night=1, blaze=0, diagram=0, bg=1;
 if(m==='night')night=plan.night;
 // Live: the eye judges brightness by ratios, so the glow follows the covered share on a log scale, from a
 // ten-thousandth (no visible glow) to all of it; the readout gives the real share.
 if(m==='live'){const c=Physics.nightCover(plan.years);blaze=c>0?clamp(1+Math.log10(c)/4):0;bg=plan.years>0?1:0;}
 if(m==='shells'){diagram=1;bg=.35;blaze=smooth((plan.reach-.72)/.22);}
 if(m==='bubble'){diagram=1;bg=.35;blaze=1-plan.fade;}
 if(m==='end'){diagram=1-plan.back;bg=.35+.65*plan.back;}
 // The sky: dusk to night, then the stars and the Milky Way.
 const sky=ctx.createLinearGradient(0,0,0,L.gy);
 sky.addColorStop(0,nightRgb(nightMix([38,58,112],[3,6,18],night)));sky.addColorStop(.62,nightRgb(nightMix([110,100,142],[8,13,34],night)));sky.addColorStop(1,nightRgb(nightMix([240,164,112],[22,32,64],night)));
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 const starsOn=bg*smooth((night-.25)/.6);
 if(starsOn>0){ctx.save();ctx.globalAlpha=starsOn;ctx.drawImage(nightStarsLayer(w,h,L),0,0,w,h);ctx.restore();}
 const lit=m==='bubble'?plan.grow*L.H:Infinity, shown=m==='shells'?plan.shells*F.K:F?F.K:0, NEAR=3, FAR=6, hl=m==='shells'?plan.compare:0;
 if(diagram>0){
  ctx.save();ctx.globalAlpha=diagram;
  // The shells, then their stars: the same size everywhere, each looking dimmer from farther away.
  for(let k=1;k<=F.K;k++){const on=clamp(shown-k+1);if(on<=0)break;const focus=k===NEAR||k===FAR;
   ctx.beginPath();ctx.ellipse(ex,ey,k*L.ax,k*L.ay,0,Math.PI,TAU);ctx.strokeStyle=`rgba(150,172,255,${((.13+(focus?.4*hl:0))*on*(1-(focus?0:.6*hl))*(k>lit?.5:1)).toFixed(3)})`;ctx.lineWidth=focus&&hl>0?1.5:1;ctx.stroke();}
  if(m==='bubble'&&lit>0){
   // The bubble whose light has had time to reach you since the beginning.
   const fill=ctx.createRadialGradient(ex,ey,0,ex,ey,lit*Math.max(L.ax,L.ay));fill.addColorStop(0,'rgba(120,150,255,.03)');fill.addColorStop(1,'rgba(120,150,255,.12)');
   ctx.beginPath();ctx.ellipse(ex,ey,lit*L.ax,lit*L.ay,0,Math.PI,TAU);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
   ctx.beginPath();ctx.ellipse(ex,ey,lit*L.ax,lit*L.ay,0,Math.PI,TAU);ctx.strokeStyle='rgba(255,214,150,.75)';ctx.lineWidth=1.6;ctx.stroke();}
  const front=m==='shells'?plan.reach/.7*(F.far+.4):0;
  const ended=new Set(F.hits.filter(x=>front>=x.star.k).map(x=>x.star));
  for(const s of F.stars){const on=clamp(shown-s.k+1);if(on<=0)continue;const [x,y]=s.p;if(y<-10||x<-10||x>w+10)continue;
   const focus=s.k===NEAR||s.k===FAR, a=on*Math.min(1,1.6/Math.sqrt(s.k))*(1-(focus?0:.6*hl));
   // Beyond the bubble the stars are there, but their light has not arrived: faint marks, rings for those whose light is shown.
   if(s.k>lit){if(m==='bubble'&&plan.way>0&&F.pulses.includes(s)){ctx.beginPath();ctx.arc(x,y,L.rho*1.1,0,TAU);ctx.strokeStyle=`rgba(255,214,150,${(.55*plan.way).toFixed(3)})`;ctx.lineWidth=1;ctx.stroke();}
    else{ctx.beginPath();ctx.arc(x,y,L.rho*.55,0,TAU);ctx.fillStyle='rgba(170,185,240,.16)';ctx.fill();}continue;}
   nightDot(ctx,x,y,L.rho*(ended.has(s)?1.25:1),ended.has(s)?1:a);}
  if(front>0){
   // Sight lines spread across the sky; each ends on the first star it meets.
   ctx.lineWidth=1.1;
   for(const {star} of F.hits){const f=clamp(front/star.k), [x,y]=star.p;
    trace(ctx,[[ex,ey],[ex+(x-ex)*f,ey+(y-ey)*f]]);ctx.strokeStyle='rgba(255,226,170,.5)';ctx.stroke();}}
  if(m==='bubble'&&plan.way>0){
   // Light from stars beyond the bubble, still on its way toward you.
   for(const s of F.pulses){const [x,y]=s.p, d=Math.min(.3+plan.travel*.22,s.k-L.H-.6), f=d/s.k, px=x+(ex-x)*f, py=y+(ey-y)*f;
    ctx.save();ctx.globalAlpha*=plan.way;const g=ctx.createLinearGradient(x,y,px,py);g.addColorStop(0,'rgba(255,214,150,0)');g.addColorStop(1,'rgba(255,214,150,.75)');
    trace(ctx,[[x,y],[px,py]]);ctx.strokeStyle=g;ctx.lineWidth=1.6;ctx.stroke();nightDot(ctx,px,py,L.small?1.8:2.4,1);ctx.restore();}}
  if(m==='bubble'&&plan.look>0){
   // Sight lines again: a few end on stars inside the bubble; the rest cross it and find only darkness.
   ctx.lineWidth=1.1;
   for(const [j,{th,star}] of F.hits.entries()){if(j%2)continue;const inner=star.k<=L.H, k=(inner?star.k:L.H+1.4)*plan.look, [tx,ty]=inner?star.p:F.pos(L.H+1.4,th);
    const f=clamp(k/(inner?star.k:L.H+1.4)), px=ex+(tx-ex)*f, py=ey+(ty-ey)*f, g=ctx.createLinearGradient(ex,ey,tx,ty);
    g.addColorStop(0,'rgba(255,226,170,.5)');g.addColorStop(inner?1:L.H/(L.H+1.4),'rgba(255,226,170,.5)');g.addColorStop(1,inner?'rgba(255,226,170,.5)':'rgba(255,226,170,0)');
    trace(ctx,[[ex,ey],[px,py]]);ctx.strokeStyle=g;ctx.stroke();}}
  ctx.restore();}
 // The blaze: warm gold as it grows, so the sky brightens like sunlight rather than greying.
 if(blaze>0){const top=nightMix([255,196,120],[255,252,243],blaze), low=nightMix([255,170,90],[255,228,176],blaze), b=ctx.createLinearGradient(0,0,0,L.gy);
  b.addColorStop(0,nightRgb(top,(blaze**1.6).toFixed(3)));b.addColorStop(1,nightRgb(low,(blaze**.6).toFixed(3)));ctx.fillStyle=b;ctx.fillRect(0,0,w,L.gy+h*.02);}
 // The oldest light comes in from far away, stretching as space expands, from gold through red to out of sight.
 let wave=null;
 if(m==='end'&&plan.wave>0){
  const u=plan.wave, P0=[w*(L.small?.16:.2),h*(L.small?.07:.09)], P1=[ex+L.s*.05,ey-L.s*.25], dx=P1[0]-P0[0], dy=P1[1]-P0[1], len=Math.hypot(dx,dy), ux=dx/len, uy=dy/len;
  const reach=len*(.06+.92*smooth(u)), lam=(L.small?8:10)*(1+3.2*u), amp=L.small?3.4:4.4, col=nightMix(nightMix([255,224,150],[244,104,64],u*1.7),[214,84,96],u*1.7-.7), alpha=1-.7*smooth(u);
  ctx.beginPath();for(let d=0;d<=reach;d+=1.2){const off=amp*Math.sin(TAU*(d-reach)/lam), x=P0[0]+ux*d-uy*off, y=P0[1]+uy*d+ux*off;d?ctx.lineTo(x,y):ctx.moveTo(x,y);}
  ctx.strokeStyle=nightRgb(col,alpha.toFixed(3));ctx.lineWidth=2.1;ctx.lineCap='round';ctx.stroke();
  wave={P0,head:[P0[0]+ux*reach,P0[1]+uy*reach],u,ux,uy};}
 nightGround(ctx,w,h,L,blaze);
 if(!st.labels||m==='thumb')return;
 if(m==='night'&&plan.gap>0){const [gx,gy,gr]=L.gap;ctx.save();ctx.globalAlpha=plan.gap;ctx.setLineDash([3,4]);ctx.beginPath();ctx.arc(gx,gy,gr,0,TAU);ctx.strokeStyle='rgba(200,212,255,.55)';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
  text(ctx,'dark between stars',gx,gy+gr+(L.small?12:15),{align:'center',size,weight:600,color:'rgba(226,232,255,.85)'});ctx.restore();}
 if(hl>.05){ctx.save();ctx.globalAlpha=hl;
  nightTag(ctx,'nearer shell',ex,ey-NEAR*L.ay-(L.small?9:11),{size});
  nightTag(ctx,'more stars, each dimmer',ex,ey-FAR*L.ay-(L.small?9:11),{size});ctx.restore();}
 if(m==='shells'&&blaze>.5){ctx.save();ctx.globalAlpha=smooth((blaze-.5)/.4);text(ctx,'as bright as the Sun',w/2,h*(L.small?.2:.17),{align:'center',size:size+3,weight:700,color:'rgba(120,70,10,.85)'});ctx.restore();}
 if(m==='live'&&Physics.nightCover(plan.years)>.99)text(ctx,'as bright as the Sun',w/2,h*(L.small?.2:.17),{align:'center',size:size+3,weight:700,color:'rgba(120,70,10,.85)'});
 if(m==='bubble'&&plan.grow>.6){ctx.save();ctx.globalAlpha=smooth((plan.grow-.6)/.3);nightTag(ctx,'13.8 billion light-years',ex,ey-L.H*L.ay-(L.small?10:12),{size,color:'rgba(255,222,170,.95)'});ctx.restore();}
 if(m==='bubble'&&plan.way>0&&F.pulses.length){
  // The pulse nearest the upper right whose label stays clear of the bubble's label and inside the stage.
  const where=s=>{const d=Math.min(.3+plan.travel*.22,s.k-L.H-.6), f=d/s.k;return [s.p[0]+(ex-s.p[0])*f,s.p[1]+(ey-s.p[1])*f];};
  const clear=s=>{const [x,y]=where(s);return y<ey-L.H*L.ay-(L.small?40:34)&&y>30;};
  const s=[...F.pulses].sort((a,b)=>Math.abs(a.a-.75)-Math.abs(b.a-.75)).find(clear)||F.pulses[0], [px,py]=where(s);
  ctx.font=`600 ${size}px ${FONT}`;const right=px+16+ctx.measureText('light still on its way').width<w-6;
  ctx.save();ctx.globalAlpha=plan.way;nightTag(ctx,'light still on its way',right?px+10:px-10,py-(L.small?12:14),{align:right?'left':'right',size});ctx.restore();}
 if(wave){ctx.save();ctx.globalAlpha=smooth(wave.u/.15);text(ctx,'oldest light',wave.P0[0]+(L.small?6:10),wave.P0[1]-(L.small?11:13),{size,weight:600,color:'rgba(255,214,160,.9)'});ctx.restore();
  if(wave.u>.6){ctx.save();ctx.globalAlpha=smooth((wave.u-.6)/.25);text(ctx,'stretched out of sight',wave.head[0]-(L.small?10:16),wave.head[1]-(L.small?16:20),{align:'right',size,weight:600,color:'rgba(226,232,255,.85)'});ctx.restore();}}
}

// How Eratosthenes measured the Earth, in soft shaded spheres. At noon on the longest day the Sun stood overhead at
// Syene, so upright sticks cast no shadow there, while in Alexandria, 800 km north, a stick's shadow came in at about
// 7 degrees. Sunlight arrives parallel, so that is also the angle between the two sticks at the Earth's centre: one
// fiftieth of a circle, so the Earth is 50 times 800 km around (Physics.earthAngle, earthAround). The world has Syene
// at the origin and the ground curving away with curvature k (0 flat, 1 the real Earth, whose radius is the unit); u
// is the distance along the ground towards Alexandria. Sticks keep a fixed size on screen so their shadows show, and
// every angle is true. Chapter plan: Syene and its well; both cities; flat ground, then round again; the whole globe
// with the sticks meeting at its centre and Alexandria's shadow close up; fifty arcs around the globe; then a smaller
// Earth (the first control sets the curvature, 0.5 for the real Earth).
const ERA={angle:0,show:false};
// Land outlines (Natural Earth, public domain, simplified to half-degree steps; values are degrees times two).
const ERA_LAND=[[-90,-156,-87,-158,-90,-161,-93,-161,-97,-162,-101,-162,-106,-162,-108,-160,-104,-160,-101,-158,-97,-156,-93,-156,-90,-156],[-137,-142,-140,-145,-145,-145,-148,-145,-150,-143,-146,-142,-143,-141,-142,-138,-139,-139,-137,-141],[-117,-128,-120,-128,-123,-129,-125,-131,-127,-133,-130,-134,-131,-137,-128,-138,-125,-140,-123,-142,-122,-145,-123,-148,-127,-149,-129,-151,-132,-151,-137,-152,-140,-152,-144,-153,-148,-153,-151,-153,-154,-153,-151,-155,-147,-156,-150,-156,-153,-156,-156,-157,-154,-159,-151,-161,-146,-161,-143,-161,-140,-162,-136,-163,-131,-163,-127,-163,-123,-164,-119,-165,-116,-166,-111,-165,-107,-165,-103,-164,-100,-163,-95,-163,-90,-164,-86,-164,-82,-163,-76,-163,-73,-162,-69,-162,-65,-162,-60,-161,-57,-161,-59,-159,-63,-159,-67,-159,-71,-159,-71,-156,-68,-156,-64,-155,-60,-154,-55,-153,-52,-153,-48,-152,-45,-152,-42,-152,-38,-151,-35,-150,-31,-149,-31,-146,-27,-145,-23,-144,-18,-143,-15,-143,-12,-142,-9,-143,-6,-143,-1,-142,2,-143,6,-142,10,-141,13,-141,17,-140,20,-141,24,-141,27,-140,30,-141,34,-140,39,-140,43,-140,47,-141,50,-141,54,-141,58,-140,62,-140,66,-139,68,-137,71,-138,74,-138,77,-140,80,-138,84,-137,88,-137,91,-136,95,-135,98,-134,102,-134,104,-132,107,-132,111,-132,114,-132,116,-134,120,-135,123,-136,126,-136,130,-135,134,-136,138,-136,139,-139,136,-141,136,-144,140,-145,143,-143,146,-141,149,-140,153,-139,156,-138,160,-136,163,-135,166,-134,169,-134,174,-134,176,-132,178,-134,181,-134,185,-134,188,-134,192,-135,196,-134,199,-134,202,-133,206,-131,210,-133,214,-134,218,-134,222,-133,226,-132,229,-132,233,-133,237,-134,240,-135,243,-134,246,-133,250,-133,254,-133,258,-134,262,-133,266,-133,270,-132,273,-134,277,-134,280,-134,284,-134,289,-134,292,-134,295,-136,298,-137,303,-137,307,-138,310,-138,314,-139,318,-139,322,-140,325,-141,328,-141,332,-142,335,-142,339,-142,342,-143,340,-146,336,-148,332,-149,328,-151,327,-154,329,-156,333,-157,330,-158,327,-158,324,-158,321,-160,322,-163,325,-164,330,-165,333,-166,338,-167,345,-168,352,-168,357,-169,360,-169,360,-180,-360,-180,-360,-169,-355,-169,-352,-168,-349,-169,-346,-168,-340,-168,-337,-168,-334,-169,-328,-170,-324,-170,-316,-171,-310,-170,-302,-171,-297,-171,-292,-171,-286,-170,-294,-169,-300,-169,-307,-167,-305,-165,-309,-164,-314,-162,-309,-162,-304,-162,-301,-163,-298,-162,-294,-161,-296,-159,-299,-159,-303,-159,-307,-158,-311,-158,-315,-157,-317,-154,-314,-155,-311,-154,-307,-154,-303,-155,-300,-154,-297,-154,-292,-153,-290,-150,-286,-151,-283,-150,-280,-150,-275,-149,-270,-149,-267,-149,-262,-149,-259,-149,-256,-149,-251,-149,-248,-149,-245,-149,-242,-149,-239,-149,-235,-148,-232,-148,-228,-147,-226,-149,-223,-149,-220,-150,-217,-150,-212,-150,-207,-150,-204,-150,-201,-151,-203,-148,-206,-147,-203,-146,-198,-146,-195,-147,-190,-147,-187,-147,-183,-147,-180,-147,-178,-145,-175,-146,-172,-146,-168,-147,-165,-147,-161,-147,-156,-147,-152,-148,-148,-147,-143,-147,-140,-146,-136,-146,-134,-144,-136,-142,-137,-139,-135,-137,-135,-134,-132,-132,-129,-131,-126,-129,-123,-129,-120,-128,-117,-127,-114,-127,-117,-128],[-136,-108,-133,-109,-130,-109,-133,-110,-136,-111,-140,-110,-145,-109,-149,-106,-145,-107,-142,-108,-139,-105,-136,-106],[291,-82,294,-82,297,-82,296,-85,294,-87,291,-85,289,-82],[346,-82,348,-84,346,-86,343,-88,341,-92,337,-93,333,-92,337,-88,341,-86,343,-84,346,-81],[349,-72,351,-74,354,-76,357,-75,356,-78,354,-80,352,-83,349,-83,350,-80,348,-78,349,-75,348,-72,346,-70,349,-71],[100,-27,100,-30,100,-33,99,-36,97,-41,96,-45,95,-48,93,-50,90,-51,88,-49,87,-46,87,-43,89,-40,88,-37,89,-34,91,-32,94,-30,96,-28,98,-26],[287,-28,290,-29,291,-33,292,-36,295,-39,298,-41,299,-45,302,-47,304,-49,306,-51,306,-55,307,-58,306,-61,305,-65,303,-68,301,-70,300,-73,299,-76,295,-76,293,-78,290,-77,287,-78,284,-77,281,-76,280,-73,278,-71,276,-69,274,-71,275,-68,272,-70,270,-68,268,-66,266,-64,263,-63,259,-63,256,-64,252,-64,248,-66,246,-68,243,-68,240,-68,237,-69,233,-70,230,-68,232,-64,230,-61,229,-58,228,-55,227,-52,227,-49,228,-46,231,-43,233,-41,236,-41,239,-40,242,-39,244,-36,246,-33,249,-33,250,-30,252,-28,256,-29,259,-30,260,-27,262,-24,265,-24,269,-24,272,-24,273,-27,271,-29,273,-31,277,-34,280,-35,283,-33,283,-30,283,-27,284,-24,285,-21,286,-24,287,-27],[217,-14,221,-14,225,-14,229,-16,225,-17,221,-16,217,-15,213,-15,212,-12,215,-12,217,-14],[268,-2,269,-6,273,-5,275,-3,278,-4,282,-5,285,-7,289,-8,292,-10,295,-12,294,-15,297,-18,300,-19,302,-21,298,-21,294,-19,292,-16,289,-15,287,-18,284,-18,280,-17,275,-17,277,-15,277,-12,272,-9,267,-7,264,-6,268,-5,264,-4,261,-2,264,-1,268,-2],[250,3,247,0,242,1,240,-1,242,-3,247,-1,245,-3,245,-6,246,-9,244,-11,243,-8,242,-5,241,-8,241,-11,239,-9,238,-6,239,-3,240,0,242,3,246,2,250,3],[212,-12,209,-12,205,-8,203,-6,200,-1,198,2,195,5,193,8,191,10,195,10,198,7,201,4,205,3,208,0,209,-4,212,-6,212,-9,212,-12],[236,4,238,2,235,0,233,-3,232,-8,229,-7,224,-7,220,-6,220,-3,218,-1,218,3,221,3,223,5,226,6,228,9,231,11,233,14,235,12,238,11,236,8,236,5],[253,17,253,14,251,12,248,12,248,15,244,14,246,17,249,17,251,20,253,18],[243,37,245,34,243,32,243,29,248,28,248,25,246,27,242,27,241,30,240,33,241,37],[-145,40,-142,40,-138,39,-137,36,-140,37,-143,35,-146,36,-149,37,-145,37,-147,39],[-159,46,-156,45,-154,43,-151,42,-148,41,-151,40,-156,40,-157,43,-160,44,-164,44,-167,44,-170,44,-168,46,-165,46,-161,46],[282,74,281,70,278,69,274,69,272,67,270,69,267,69,264,68,263,63,260,63,259,67,262,68,265,71,269,71,273,75,278,76,280,79,281,82,284,80,282,76],[288,88,291,89,288,86,286,84,283,85,280,83,281,87,283,90,286,89],[-112,101,-110,99,-107,98,-105,95,-107,93,-108,96,-111,94,-115,95,-119,95,-117,98,-115,101,-113,103],[287,101,289,98,286,99,285,96,287,94,284,92,284,96,284,99,284,102,283,107,285,109,287,105,287,101],[-14,105,-17,103,-20,104,-18,106,-17,109,-13,110,-12,106],[-6,117,-8,115,-4,115,-6,112,-2,109,0,107,3,105,1,102,-2,102,-5,101,-9,101,-12,100,-9,102,-11,104,-8,105,-6,107,-10,110,-11,113,-12,116,-8,117],[-170,131,-166,130,-163,129,-160,127,-165,127,-168,127,-171,126,-174,127,-172,130],[-29,133,-27,130,-30,129,-36,127,-40,127,-46,128,-48,130,-44,130,-49,131,-47,133,-44,133,-41,131,-38,133,-32,133,-29,133],[-350,133,-344,134,-340,132,-345,131,-348,129,-352,130,-357,131,-360,132,-360,138,-355,136,-350,134],[-181,139,-178,139,-176,137,-175,134,-173,136,-171,138,-168,140,-165,139,-162,137,-163,134,-167,133,-172,133,-174,130,-177,128,-180,128,-182,126,-186,124,-188,122,-189,118,-186,118,-185,114,-182,115,-178,114,-175,112,-172,111,-167,110,-164,107,-163,104,-160,102,-157,105,-158,108,-156,110,-154,112,-155,116,-157,118,-155,120,-156,125,-151,125,-148,125,-143,123,-139,122,-139,118,-135,116,-132,118,-130,120,-125,116,-123,114,-121,112,-119,110,-116,110,-114,108,-111,104,-114,103,-118,102,-120,100,-123,100,-128,101,-131,101,-134,99,-137,98,-140,95,-137,97,-133,98,-130,98,-130,94,-126,91,-123,92,-121,94,-122,91,-127,89,-131,87,-129,91,-132,91,-136,89,-140,87,-142,85,-140,83,-144,83,-147,82,-144,82,-147,81,-150,78,-152,74,-152,77,-153,74,-151,71,-155,69,-158,67,-161,65,-163,63,-163,60,-161,57,-160,54,-161,50,-163,52,-165,55,-166,58,-168,60,-171,59,-173,61,-177,61,-179,59,-182,58,-185,59,-188,59,-191,57,-194,56,-195,53,-195,50,-196,46,-195,43,-193,40,-190,37,-187,37,-184,37,-182,39,-181,42,-177,43,-174,43,-175,39,-177,37,-177,34,-177,31,-174,32,-171,32,-168,31,-166,29,-167,26,-167,23,-166,20,-164,18,-161,18,-158,19,-155,18,-152,19,-150,22,-147,22,-144,24,-143,21,-143,18,-143,22,-140,23,-136,22,-132,21,-129,21,-126,21,-123,20,-121,17,-118,16,-116,14,-114,12,-110,12,-107,11,-104,9,-102,7,-101,4,-101,0,-97,0,-93,-2,-90,-3,-87,-5,-83,-6,-80,-6,-77,-7,-74,-10,-71,-10,-70,-13,-70,-18,-74,-22,-77,-26,-78,-31,-78,-34,-79,-37,-82,-42,-84,-45,-89,-47,-93,-48,-95,-50,-97,-52,-97,-56,-99,-58,-101,-62,-103,-64,-105,-66,-107,-68,-110,-70,-114,-69,-117,-68,-114,-71,-114,-74,-118,-77,-122,-78,-125,-78,-124,-81,-128,-82,-130,-84,-127,-85,-130,-87,-131,-90,-135,-91,-133,-94,-134,-97,-136,-100,-138,-104,-142,-106,-145,-107,-150,-105,-150,-102,-151,-97,-148,-94,-151,-93,-149,-88,-146,-89,-145,-85,-147,-87,-148,-84,-147,-80,-147,-77,-147,-74,-145,-71,-144,-68,-143,-65,-143,-62,-143,-58,-142,-55,-141,-51,-141,-47,-140,-43,-140,-40,-141,-37,-143,-35,-147,-33,-150,-31,-152,-29,-154,-24,-156,-21,-158,-17,-160,-14,-162,-12,-163,-9,-161,-7,-160,-4,-162,-2,-160,1,-158,3,-156,5,-154,8,-155,11,-156,14,-156,17,-159,18,-161,16,-164,16,-167,17,-169,19,-172,20,-172,23,-174,25,-176,27,-179,27,-182,28,-187,31,-191,32,-195,32,-198,33,-202,34,-204,36,-207,37,-210,39,-211,42,-211,45,-214,48,-217,50,-219,52,-221,54,-224,57,-226,60,-228,63,-229,60,-227,58,-225,55,-223,53,-221,50,-219,47,-222,48,-224,51,-226,53,-229,54,-228,57,-230,59,-233,62,-234,65,-236,67,-239,69,-243,72,-245,75,-247,78,-249,81,-248,84,-248,87,-248,91,-248,94,-249,97,-246,96,-250,100,-255,102,-256,105,-259,107,-261,109,-264,111,-267,114,-270,116,-273,116,-276,117,-280,119,-285,120,-288,120,-292,121,-296,121,-299,119,-303,118,-303,121,-301,123,-304,121,-308,119,-308,116,-311,115,-316,113,-319,111,-322,111,-326,109,-330,109,-326,111,-321,112,-317,114,-315,117,-318,117,-321,118,-324,117,-325,120,-328,120,-331,121,-331,124,-329,126,-326,126,-323,127,-322,130,-325,129,-330,129,-333,129,-336,131,-333,132,-329,133,-323,132,-327,134,-331,136,-334,137,-329,138,-326,139,-324,141,-318,142,-313,143,-310,142,-304,142,-301,141,-295,140,-291,140,-287,140,-284,140,-278,139,-275,138,-271,139,-266,139,-263,140,-260,140,-257,140,-252,139,-249,140,-246,139,-243,140,-240,139,-235,138,-232,138,-228,137,-231,136,-227,135,-222,136,-218,135,-216,137,-212,138,-209,136,-206,136,-203,135,-200,136,-197,136,-192,136,-189,136,-191,139,-193,142,-190,144,-186,143,-183,140],[-228,146,-225,146,-222,145,-218,145,-216,143,-217,146,-213,146,-210,143,-206,141,-202,140,-205,139,-208,138,-212,138,-218,138,-224,137,-227,137,-230,139,-235,140,-230,140,-227,140,-233,141,-236,141,-232,143,-235,143,-239,143,-237,145,-230,147],[-173,146,-170,147,-165,148,-161,145,-158,145,-151,144,-148,144,-144,143,-138,141,-134,138,-138,137,-133,136,-130,136,-127,134,-124,134,-128,130,-133,133,-136,133,-134,130,-131,129,-129,127,-133,126,-138,127,-135,126,-132,124,-138,125,-142,126,-147,128,-150,129,-155,128,-156,131,-152,131,-148,131,-145,135,-150,137,-154,138,-156,140,-159,140,-163,139,-170,140,-174,141,-177,141,-180,142,-179,146,-172,148],[-201,148,-198,147,-195,148,-193,145,-197,143,-200,143,-205,145,-201,145,-203,147],[-186,146,-189,144,-192,146,-189,148,-185,148,-181,148,-184,146],[-241,143,-246,142,-252,144,-250,146,-250,149,-243,149,-240,148,-235,148,-231,147,-234,146,-238,145,-241,144],[290,151,281,150,278,149,274,151,278,152,283,152,290,151],[-197,153,-195,151,-200,150,-205,151,-203,153,-200,153,-197,153],[-216,152,-212,152,-219,150,-224,149,-227,149,-224,150,-233,150,-231,153,-225,152,-222,151,-218,151,-221,153,-217,153],[115,141,107,142,103,143,105,146,109,147,112,149,116,151,122,153,129,153,132,154,136,154,129,151,123,151,117,149,114,147,111,145,115,141],[-189,154,-183,154,-180,152,-176,151,-173,151,-170,151,-166,152,-162,151,-164,149,-172,149,-176,149,-180,149,-185,150,-188,153,-192,153,-189,154],[-232,155,-234,153,-240,152,-243,152,-246,152,-242,154,-238,155,-235,155,-232,155],[214,154,222,153,227,152,220,149,224,148,227,147,231,148,238,147,246,146,251,147,254,147,257,146,259,142,263,142,265,144,268,143,271,143,275,143,280,143,278,145,281,146,299,144,306,142,314,142,318,142,319,139,322,139,325,139,328,139,332,139,336,139,339,137,342,138,347,140,351,140,357,139,360,138,360,130,357,129,359,126,355,125,349,124,344,122,341,121,338,121,333,120,330,119,327,120,324,116,326,112,323,111,321,109,320,106,317,106,314,102,312,106,311,111,312,114,314,116,317,116,320,119,324,121,327,122,329,125,325,123,320,121,319,124,313,123,308,120,310,118,306,118,303,118,300,119,297,118,291,119,284,118,278,114,270,109,273,109,276,108,280,108,283,106,281,102,280,97,277,94,274,90,271,88,267,86,262,85,259,83,257,80,255,78,258,75,259,71,256,70,253,69,252,73,251,76,251,79,246,79,242,78,244,81,239,80,236,78,238,76,242,76,245,75,242,73,239,71,241,67,244,63,243,60,243,56,241,54,239,51,237,49,235,47,232,46,228,44,224,43,221,41,217,43,213,41,211,38,213,36,215,33,218,31,219,27,218,23,214,21,210,17,210,20,207,21,205,24,202,25,200,27,199,22,198,18,201,17,202,14,204,12,207,10,207,7,208,3,205,4,203,6,201,8,200,11,199,14,197,17,197,20,198,23,197,26,196,30,194,34,191,31,188,32,189,35,187,39,185,41,184,44,181,46,179,44,176,43,174,41,170,39,168,37,166,35,164,33,161,32,160,28,160,24,160,21,158,19,156,17,153,18,152,21,151,24,149,28,147,32,146,36,146,41,142,42,138,44,136,47,134,49,129,50,126,50,123,50,119,51,115,51,114,54,111,54,107,54,103,56,100,60,97,60,97,57,99,55,100,52,102,50,104,48,107,48,109,50,112,52,114,48,117,47,119,45,118,42,116,40,114,38,111,36,108,34,105,33,102,30,99,29,96,28,93,27,90,26,87,25,87,28,85,30,86,33,84,36,82,39,80,41,78,43,77,47,75,49,73,52,71,55,70,58,68,56,65,60,65,57,67,55,68,52,70,50,71,46,73,44,74,40,75,37,78,34,80,31,82,29,85,27,87,25,85,23,88,21,91,21,95,22,98,23,101,23,101,18,99,14,97,11,95,8,93,6,91,4,88,2,84,-2,82,-4,80,-7,78,-9,77,-12,79,-14,78,-17,80,-20,81,-24,81,-28,81,-31,79,-33,75,-35,73,-37,70,-39,70,-43,71,-46,70,-49,66,-51,65,-55,64,-58,62,-60,60,-62,58,-64,56,-66,53,-67,50,-68,47,-68,43,-69,40,-70,37,-68,36,-65,35,-61,33,-57,30,-54,29,-51,29,-48,29,-45,27,-42,26,-39,24,-36,23,-33,24,-30,25,-27,27,-25,27,-21,26,-18,26,-15,24,-13,24,-10,22,-8,20,-6,18,-2,19,1,19,5,18,8,15,9,12,9,10,11,7,13,4,12,-1,11,-4,9,-7,10,-12,10,-15,9,-18,10,-22,12,-25,15,-26,18,-28,20,-30,22,-33,24,-33,27,-35,29,-33,31,-33,34,-33,38,-33,41,-34,44,-32,47,-30,49,-29,53,-26,55,-23,56,-21,58,-19,60,-19,64,-17,66,-14,68,-12,70,-10,72,-7,71,-4,70,0,72,3,73,6,74,10,74,13,74,17,74,20,74,22,71,20,69,22,67,25,66,28,65,31,63,36,62,39,61,40,64,43,66,46,65,50,64,53,63,57,62,60,63,63,63,66,62,69,62,70,66,72,69,72,72,69,74,65,72,61,73,57,73,54,75,54,78,55,81,58,81,62,82,65,83,70,84,74,83,77,82,81,82,83,84,81,86,77,89,73,90,76,92,78,94,75,94,72,93,70,91,73,91,70,90,67,89,65,91,63,93,59,91,57,87,55,85,58,83,55,82,53,80,51,82,47,81,47,78,48,75,46,73,43,74,42,77,40,79,39,83,37,85,34,86,30,88,28,90,25,91,25,88,28,86,30,84,34,82,37,81,34,81,34,78,32,76,31,79,29,81,26,83,22,85,20,88,17,88,13,86,9,87,6,86,4,82,1,81,-1,79,-1,75,-4,73,-7,73,-10,73,-13,74,-16,74,-18,77,-18,80,-18,83,-19,86,-16,87,-11,87,-7,87,-4,87,-2,92,-4,94,-9,96,-7,98,-3,97,-4,100,3,100,5,102,8,103,9,106,12,107,16,107,17,110,16,113,19,114,22,113,19,111,22,109,25,109,28,108,33,109,37,109,40,110,43,110,42,114,45,116,47,114,49,116,47,118,52,119,56,119,53,121,49,120,46,120,43,121,42,125,45,128,49,130,44,131,40,127,36,125,34,123,36,121,36,118,33,114,29,112,26,111,24,115,22,118,17,117,14,116,11,117,10,124,17,127,21,129,25,132,30,136,33,137,38,140,43,141,46,140,49,142,53,142,56,142,63,141,60,140,64,140,68,139,73,138,81,136,80,133,77,132,68,134,70,132,70,129,74,128,79,129,84,133,88,132,87,135,93,137,91,135,93,133,96,134,100,136,107,138,109,136,115,137,118,138,122,138,127,139,130,138,137,136,136,139,133,141,137,144,140,146,145,146,144,143,146,141,145,138,146,135,143,133,146,133,148,135,150,138,147,139,149,141,146,143,150,144,153,142,155,145,159,145,163,144,161,147,165,148,169,148,174,148,177,150,181,151,186,152,192,152,198,153,202,153,204,155,209,155,212,155,209,154,214,154],[37,159,43,158,38,157,35,155,32,154,28,155,22,158,26,160,30,159,34,160,37,159],[51,161,55,160,52,159,46,159,40,159,37,160,41,161,44,161,51,161],[200,158,196,158,190,158,187,159,182,161,188,162,192,163,196,161,200,160],[-174,159,-178,157,-182,156,-186,157,-190,159,-193,160,-191,162,-185,163,-182,161,-179,161,-176,161,-174,159],[-137,166,-132,166,-127,166,-124,165,-129,164,-134,163,-131,163,-136,162,-139,161,-142,160,-146,159,-154,159,-151,158,-153,156,-156,156,-160,154,-156,154,-161,152,-166,153,-172,153,-175,153,-179,153,-176,154,-170,155,-173,156,-176,157,-171,158,-174,161,-168,160,-164,161,-168,161,-175,161,-179,162,-183,163,-180,164,-174,165,-171,165,-166,165,-162,166,-159,166,-152,166,-146,166,-141,166,-137,166],[-54,167,-42,165,-45,165,-53,165,-64,164,-56,164,-50,164,-46,164,-41,163,-32,164,-26,163,-33,161,-40,160,-35,160,-38,159,-39,155,-43,153,-40,152,-39,149,-43,148,-47,147,-45,145,-49,145,-44,143,-47,141,-51,143,-53,140,-47,140,-50,139,-55,137,-61,136,-64,136,-68,133,-73,132,-77,131,-80,131,-81,128,-86,125,-86,122,-90,120,-93,122,-97,122,-100,125,-103,127,-105,130,-107,132,-106,137,-103,137,-102,140,-105,139,-109,139,-109,142,-103,141,-106,142,-110,143,-111,146,-115,149,-117,151,-123,152,-127,152,-132,152,-137,152,-143,154,-138,155,-134,155,-142,155,-147,156,-139,158,-131,159,-136,160,-127,162,-124,163,-121,164,-114,164,-108,164,-101,165,-96,164,-93,164,-89,163,-94,164,-87,166,-80,166,-77,167,-70,167,-54,167]];
// The globe as seen with Syene at the top and the meridian through Syene and Alexandria as its rim, north to the left:
// the visible face is centred on the equator at 57° W, over the Atlantic, with the Americas, Africa and Europe.
const ERA_VIEW=(()=>{const r=Math.PI/180, la=24.1*r, lo=32.9*r, up=[Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)],
 north=[-Math.sin(la)*Math.cos(lo),-Math.sin(la)*Math.sin(lo),Math.cos(la)];return {up,right:north.map(v=>-v),out:[Math.sin(lo),-Math.cos(lo),0]};})();
function eraLand(ctx,gx,gy,R){
 const V=ERA_VIEW, r=Math.PI/180, dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 ctx.save();ctx.beginPath();ctx.arc(gx,gy,R,0,TAU);ctx.clip();ctx.fillStyle='#9cbf7c';
 for(const ring of ERA_LAND){const pts=[];let seen=false;
  for(let i=0;i<ring.length;i+=2){const lo=ring[i]/2*r, la=ring[i+1]/2*r, q=[Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)];
   let x=dot(q,V.right), y=dot(q,V.up);if(dot(q,V.out)<0){const m=Math.hypot(x,y)||1;x/=m;y/=m;}else seen=true;pts.push([gx+x*R,gy-y*R]);}
  // Land behind the globe is pressed onto its rim; outlines entirely behind are skipped.
  if(seen){trace(ctx,pts);ctx.closePath();ctx.fill();}}
 ctx.restore();}
const ERA_U=800/(40000/TAU);
function eraPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 if(st.since===undefined)return {z:1,k:1,t:2,centre:1,inset:1,thumb:true,pulse:0};
 if(st.live||st.stage>=5)return {z:1,k:Physics.earthCurvature(st.mass),t:st.live?st.t||0:t,centre:1,inset:1,last:true,pulse:0};
 // 1: Syene alone; with the second sentence, no shadow; with the third, light reaches the water in the well.
 if(st.stage===0)return {z:0,focus:0,k:1,t,map:smooth(t/.8),town:1,syene:true,none:smooth((t-at(1)-.3)/.6),well:smooth((t-at(2)-.1)/1.2),pulse:1};
 // 2: the view slides over to show Alexandria too; with the first sentence's end the distance, with the second the angle.
 if(st.stage===1)return {z:0,focus:smooth((t-.3)/1.8),k:1,t,map:1,route:smooth((t-at(0)-.4)/1),town:1,dist:smooth((t-at(0)-1.8)/.6),angle:smooth((t-at(1)-.5)/.6),shadow:smooth((t-at(0)-2)/.6),none:1,pulse:0};
 // 3: the rays glow with the first sentence; the ground flattens with the second and curves again with the third.
 if(st.stage===2){const flat=smooth((t-at(1)+.4)/1.2)-smooth((t-at(2)-.2)/1.8);
  const glow=smooth(t/.8)*(1-smooth((t-at(1))/.8));
  const ghost=smooth((t-at(2)-1.8)/.8);
  return {z:0,focus:1,k:1-flat,flat,t,glow,pulse:glow,tag:t<at(1)?'':flat>.95?'flat ground':t>at(2)+1.6?'round Earth':'',angle:(1-flat)*(1-.7*ghost),ghost};}
 // 4: zoom out to the whole globe; with the second sentence the sticks reach the centre; with the third, Alexandria up close.
 if(st.stage===3)return {z:smooth((t-.4)/2.6),k:1,t,centre:smooth((t-at(1)-.4)/1.4),inset:smooth((t-at(2)-.3)/1),pulse:0};
 // 5: the arc between the cities, then fifty of them around the globe with the second sentence.
 // The wedge from chapter 4 stays while the first sentence counts slices of the circle.
 return {z:1,k:1,t,centre:1-smooth((t-at(1))/.6),slices:smooth((t-at(0)-.6)/1.2)*(1-.6*smooth((t-at(1))/.8)),arc:smooth((t-at(0)-.3)/.6),ring:clamp((t-at(1)-.2)/5.5),total:smooth((t-at(2)-.2)/.6),pulse:0};
}
// A small map of Egypt (a simplified outline and the Nile, from well-known coordinates), marking Syene and, with route,
// Alexandria and the way between them, so the close-up reads as a real place.
const ERA_EGYPT=[[25,31.6],[27.3,31.4],[29.9,31.2],[31.3,31.55],[32.3,31.3],[34.2,31.3],[34.9,29.5],[34.25,27.75],[33.5,28.6],[32.55,29.95],[32.65,29.2],[33.9,27.2],[35.6,23.9],[36.9,22],[25,22]];
const ERA_NILE=[[32.9,22],[32.9,24.09],[32.64,25.69],[32.72,26.16],[31.18,27.18],[30.75,28.1],[31.24,30.04],[30.6,30.7],[30.4,31.45]];
function eraMap(ctx,x,y,w,h,{route=0,alpha=1,labels,small}){
 ctx.save();ctx.globalAlpha=alpha;
 ctx.fillStyle='#bcd8ee';ctx.beginPath();ctx.roundRect(x,y,w,h,10);ctx.fill();ctx.strokeStyle='rgba(20,23,28,.2)';ctx.lineWidth=1;ctx.stroke();
 ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,10);ctx.clip();
 const P=([lo,la])=>[x+w*(lo-24.2)/(37.6-24.2),y+h*(1-(la-21.3)/(32.3-21.3))];
 trace(ctx,ERA_EGYPT.map(P));ctx.closePath();ctx.fillStyle='#e9cf94';ctx.fill();ctx.strokeStyle='rgba(120,84,40,.55)';ctx.stroke();
 trace(ctx,ERA_NILE.map(P));ctx.strokeStyle='#3d7fc4';ctx.lineWidth=small?1.6:2.2;ctx.lineJoin='round';ctx.stroke();
 const sy=P([32.9,24.09]), al=P([29.92,31.2]), fs=small?9:11;
 if(route>0){ctx.save();ctx.globalAlpha=alpha*route;trace(ctx,[al,sy]);ctx.setLineDash([3,3]);ctx.strokeStyle='#c2410c';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(al[0],al[1],small?3:4,0,TAU);ctx.fillStyle='#c2410c';ctx.fill();if(labels)text(ctx,'Alexandria',al[0]+6,Math.max(al[1]-8,y+fs+3),{size:fs,weight:700,color:'rgba(20,23,28,.85)'});ctx.restore();}
 ctx.beginPath();ctx.arc(sy[0],sy[1],small?3:4,0,TAU);ctx.fillStyle='#c2410c';ctx.fill();
 if(labels){text(ctx,'Syene',sy[0]+7,sy[1]+3,{size:fs,weight:700,color:'rgba(20,23,28,.85)'});if(route<.5)text(ctx,'EGYPT',x+w*.32,y+h*.42,{align:'center',size:fs,weight:800,spacing:'1.5px',color:'rgba(120,84,40,.6)'});}
 ctx.restore();ctx.restore();}
function eraHouse(ctx,x,y,s){ctx.fillStyle='#d9b77e';ctx.strokeStyle='rgba(110,75,35,.7)';ctx.lineWidth=1.2;ctx.fillRect(x-s*.5,y-s*.62,s,s*.62);ctx.strokeRect(x-s*.5,y-s*.62,s,s*.62);
 ctx.fillStyle='#c9a46a';ctx.fillRect(x-s*.56,y-s*.68,s*1.12,s*.08);ctx.fillStyle='rgba(60,40,20,.75)';ctx.fillRect(x-s*.1,y-s*.3,s*.2,s*.3);ctx.fillRect(x-s*.36,y-s*.48,s*.14,s*.12);ctx.fillRect(x+s*.22,y-s*.48,s*.14,s*.12);}
function eraPalm(ctx,x,y,s){ctx.strokeStyle='#8a6a45';ctx.lineWidth=Math.max(2,s*.06);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+s*.12,y-s*.5,x+s*.05,y-s);ctx.stroke();
 ctx.strokeStyle='#5f8f4e';ctx.lineWidth=Math.max(2,s*.07);for(const a of [-2.6,-2,-1.3,-.7,-.2]){ctx.beginPath();ctx.moveTo(x+s*.05,y-s);ctx.quadraticCurveTo(x+s*.05+Math.cos(a)*s*.3,y-s+Math.sin(a)*s*.3-s*.06,x+s*.05+Math.cos(a)*s*.45,y-s+Math.sin(a)*s*.2+s*.1);ctx.stroke();}}
function drawEratosthenes(ctx,w,h,spec,st){
 const plan=eraPlan(st), small=w<520, accent=ACCENT[spec.accent]||ACCENT.blue, gold='#e8a33a', ink='rgba(20,23,28,.8)', size=small?10:12;
 const k=Math.max(0,plan.k), D=ERA_U, theta=k*D, deg=(theta*180/Math.PI).toFixed(1), labels=st.labels;
 ERA.angle=theta;ERA.show=!plan.thumb&&!plan.syene;
 // The camera: a close look at the ground (800 km across most of the stage) or the whole globe, zooming between them
 // about a point that moves with the widening view.
 const s0=(small?.62:.56)*w/D, s1=small?Math.min(w*.29,h*.23):h*.36;
 const s=Math.exp(Math.log(s0)+(Math.log(s1)-Math.log(s0))*plan.z), ws=clamp((1/s-1/s0)/(1/s1-1/s0));
 const R=k>1e-6?1/k:Infinity;
 const ground=u=>R<Infinity?[-Math.sin(k*u)/k,-(1-Math.cos(k*u))/k]:[-u,0], up=u=>[-Math.sin(k*u),Math.cos(k*u)];
 const V0=ground(D/2*(plan.focus??1)), C=[0,R<Infinity?-R:0], o0=[w/2,h*(small?.6:.64)], o1=small?[w/2,h*.46]:[w*.34,h*.54];
 const V=[V0[0]+(C[0]-V0[0])*ws,V0[1]+(C[1]-V0[1])*ws], o=[o0[0]+(o1[0]-o0[0])*ws,o0[1]+(o1[1]-o0[1])*ws];
 const X=([x,y])=>[o[0]+s*(x-V[0]),o[1]-s*(y-V[1])], rpx=s*R, [gx,gy]=X(C);
 // Where a ray falling straight down at screen x meets the ground, or passes beside the globe.
 const hitY=x=>{const xw=V[0]+(x-o[0])/s;if(!(R<Infinity))return o[1]+s*V[1];if(Math.abs(xw)>R)return h+20;return o[1]-s*(-R+Math.sqrt(R*R-xw*xw)-V[1]);};
 // Sunlight from straight above: a warm glow at the top and parallel rays, each with one bright pulse falling.
 const sun=ctx.createLinearGradient(0,0,0,h*.3);sun.addColorStop(0,'rgba(255,200,90,.26)');sun.addColorStop(1,'rgba(255,200,90,0)');ctx.fillStyle=sun;ctx.fillRect(0,0,w,h*.3);
 // Over the globe, straight above Syene, whose stick points at it.
 {ctx.save();const sx=plan.z<.5?w*.5:gx, sy=plan.z<.5?h*.075:h*.04, sr=h*(small?.04:.05)*(plan.z<.5?1:.7), halo=ctx.createRadialGradient(sx,sy,sr*.4,sx,sy,sr*3.2);
  halo.addColorStop(0,'rgba(255,214,120,.65)');halo.addColorStop(1,'rgba(255,214,120,0)');ctx.fillStyle=halo;ctx.fillRect(sx-sr*3.4,sy-sr*3.4,sr*6.8,sr*6.8);
  ctx.beginPath();ctx.arc(sx,sy,sr,0,TAU);ctx.fillStyle='#ffd166';ctx.fill();ctx.strokeStyle='rgba(222,128,20,.6)';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();}
 const gap=small?24:34, glow=plan.glow||0;
 for(let i=0,x=gap/2;x<w;i++,x+=gap){const y1=Math.min(h,hitY(x));if(y1<=0)continue;
  trace(ctx,[[x,0],[x,y1]]);ctx.strokeStyle=`rgba(232,163,58,${.22+.3*glow})`;ctx.lineWidth=1.3;ctx.stroke();
  const run=y1+30, y=((plan.t*(small?60:90)+i*53)%run)-15;
  if(plan.pulse>0&&y>0&&y<y1){trace(ctx,[[x,Math.max(0,y-12)],[x,Math.min(y1,y+6)]]);ctx.strokeStyle=`rgba(255,214,140,${.85*plan.pulse})`;ctx.lineWidth=2;ctx.stroke();}}
 if(!(rpx<4*w)){
  // Close up: the ground's surface, with the desert in cross-section below it.
  const span=w/s, mid=D/2*(plan.focus??1), pts=[];
  for(let i=0;i<=96;i++)pts.push(X(ground(mid-span+2*span*i/96)));
  trace(ctx,pts);ctx.lineTo(pts.at(-1)[0],h+2);ctx.lineTo(pts[0][0],h+2);ctx.closePath();
  const sand=ctx.createLinearGradient(0,o[1]-30,0,h);sand.addColorStop(0,'#ecd29c');sand.addColorStop(1,'#cfa968');ctx.fillStyle=sand;ctx.fill();
  trace(ctx,pts);ctx.strokeStyle='rgba(120,84,40,.6)';ctx.lineWidth=1.6;ctx.stroke();
 }else{
  // The globe: sea lit from straight above (the Sun is overhead at Syene), night underneath, and the desert around the
  // two cities as a band at the top.
  const sea=ctx.createRadialGradient(gx,gy-rpx*.55,rpx*.08,gx,gy,rpx*1.02);sea.addColorStop(0,'#a8d0f2');sea.addColorStop(.5,'#4a88c8');sea.addColorStop(1,'#1f4a80');
  ctx.beginPath();ctx.arc(gx,gy,rpx,0,TAU);ctx.fillStyle=sea;ctx.fill();
  eraLand(ctx,gx,gy,rpx);
  const a1=Math.PI/2-.2, a2=Math.PI/2+theta+.03;
  ctx.beginPath();ctx.arc(gx,gy,rpx,-a1,-a2,true);ctx.arc(gx,gy,rpx*.96,-a2,-a1,false);ctx.closePath();
  const desert=ctx.createLinearGradient(0,gy-rpx,0,gy-rpx*.88);desert.addColorStop(0,'#ecd29c');desert.addColorStop(1,'#d9b77a');ctx.fillStyle=desert;ctx.fill();
  const night=ctx.createLinearGradient(0,gy,0,gy+rpx);night.addColorStop(0,'rgba(8,16,36,0)');night.addColorStop(1,'rgba(8,16,36,.5)');
  ctx.beginPath();ctx.arc(gx,gy,rpx,0,TAU);ctx.fillStyle=night;ctx.fill();
  ctx.beginPath();ctx.arc(gx,gy,rpx+1.5,0,TAU);ctx.strokeStyle='rgba(150,200,255,.55)';ctx.lineWidth=3;ctx.stroke();
 }
 // Syene as a town on the Nile: houses, palms and the river, with a person by the stick. At noon on this day nothing
 // there casts a shadow.
 if(plan.town&&plan.z<.5){const at=u=>X(ground(u)), Lt=h*(small?.28:.4);
  const [n0,ny]=at(-(small?.46:.56)*D), [n1]=at(-(small?.62:.74)*D), nx=Math.min(n0,n1), nw=Math.min(Math.abs(n1-n0),w-8-nx);
  if(nx<w){ctx.fillStyle='#3d7fc4';ctx.beginPath();ctx.roundRect(nx,ny-2,nw,small?9:13,4);ctx.fill();ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillRect(nx+4,ny,nw-8,2);
   ctx.strokeStyle='#5f8f4e';ctx.lineWidth=1.6;ctx.lineCap='round';for(const ex of [nx-2,nx+nw+2])for(let k=-2;k<=2;k++){ctx.beginPath();ctx.moveTo(ex+k*3,ny);ctx.lineTo(ex+k*3+(k%2)*2,ny-(small?9:14)+Math.abs(k)*2);ctx.stroke();}
   if(labels&&plan.syene)text(ctx,'Nile',nx+nw/2,ny+(small?24:30),{align:'center',size,weight:700,color:'#2f6aa8'});}
  const pieces=small?[[.44,'house',.48],[.62,'palm',.7],[-.44,'house',.48]]:[[.3,'house',.5],[.42,'palm',.8],[-.33,'house',.42],[-.42,'house',.55],[-.5,'palm',.9]];
  for(const [u,kind,f] of pieces){const [hx,hy]=at(u*D);if(hx<-60||hx>w+60)continue;kind==='house'?eraHouse(ctx,hx,hy,Lt*f):eraPalm(ctx,hx,hy,Lt*f);}
  const [px,py]=at(-.055*D);drawPerson(ctx,px,py,Lt*(small?.075:.07),'#2b2f36');}
 // The well at Syene: a round stone rim with a rope and bucket above the ground, cut open below it, where sunlight
 // goes straight down onto the water.
 if(plan.town&&plan.z<.5){const [bx,by]=X(ground(-(small?.18:.16)*D)), ww=small?20:28, wd=small?h*.2:h*.24, lit=plan.well??1;
  const rim=small?14:20, rw=ww+(small?18:26), post=small?34:50;
  ctx.fillStyle='#b39c82';ctx.beginPath();ctx.roundRect(bx-rw/2,by-rim,rw,rim,[5,5,0,0]);ctx.fill();ctx.strokeStyle='rgba(70,50,30,.75)';ctx.lineWidth=1.2;ctx.stroke();
  for(let k=1;k<4;k++){trace(ctx,[[bx-rw/2+rw*k/4,by-rim],[bx-rw/2+rw*k/4,by]]);ctx.stroke();}trace(ctx,[[bx-rw/2,by-rim/2],[bx+rw/2,by-rim/2]]);ctx.stroke();
  ctx.strokeStyle='#6b4f32';ctx.lineWidth=small?2.5:3.5;ctx.lineCap='round';trace(ctx,[[bx-rw/2+4,by-rim],[bx-rw/2+4,by-rim-post]]);ctx.stroke();trace(ctx,[[bx+rw/2-4,by-rim],[bx+rw/2-4,by-rim-post]]);ctx.stroke();
  trace(ctx,[[bx-rw/2,by-rim-post],[bx+rw/2,by-rim-post]]);ctx.stroke();ctx.lineWidth=1.3;trace(ctx,[[bx+ww*.2,by-rim-post],[bx+ww*.2,by-rim-post*.42]]);ctx.stroke();
  ctx.fillStyle='#7a5a3a';ctx.beginPath();ctx.moveTo(bx+ww*.2-(small?6:8),by-rim-post*.42);ctx.lineTo(bx+ww*.2+(small?6:8),by-rim-post*.42);ctx.lineTo(bx+ww*.2+(small?4:6),by-rim-post*.42+(small?9:12));ctx.lineTo(bx+ww*.2-(small?4:6),by-rim-post*.42+(small?9:12));ctx.closePath();ctx.fill();
  ctx.fillStyle='#8a6a45';ctx.fillRect(bx-ww/2-4,by,ww+8,wd+5);
  const shaft=ctx.createLinearGradient(0,by,0,by+wd);shaft.addColorStop(0,'#3a2a1b');shaft.addColorStop(1,'#140d07');ctx.fillStyle=shaft;ctx.fillRect(bx-ww/2,by,ww,wd);
  trace(ctx,[[bx,0],[bx,by+wd-4]]);ctx.strokeStyle=`rgba(255,214,140,${.25+.65*lit})`;ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.ellipse(bx,by+wd-3,ww/2-2,3.5,0,0,TAU);ctx.fillStyle=lit>.05?`rgba(255,240,190,${.35+.6*lit})`:'#2f5d7c';ctx.fill();
  if(labels&&plan.syene&&lit>.5)text(ctx,'well',bx+ww/2+10,by+wd*.55,{size,weight:600,color:ink});}
 // A stick at ground distance u: standing straight up from the ground there; its shadow lies along the ground, as long
 // as the stick times the tangent of its lean.
 const Lc=h*(small?.28:.4), Ls=Lc+((small?18:26)-Lc)*ws;
 const stick=u=>{const [bx,by]=X(ground(u)), n=up(u), lean=k*u, tip=[bx+Ls*n[0],by-Ls*n[1]], sl=Ls*Math.tan(lean), end=[bx-sl*Math.cos(lean),by+sl*Math.sin(lean)];
  if(sl>.5){const c=Math.min(3,sl*.3);trace(ctx,[[bx-c*Math.cos(lean),by+c*Math.sin(lean)],end]);ctx.strokeStyle='rgba(20,23,28,.78)';ctx.lineWidth=ws>.5?(small?3:4):(small?5:6);ctx.lineCap='round';ctx.stroke();}
  trace(ctx,[[bx,by],tip]);ctx.strokeStyle='#3b2f2a';ctx.lineWidth=small?2.6:3.4;ctx.lineCap='round';ctx.stroke();
  return {base:[bx,by],tip,end,lean};};
 const syene=stick(0), alex=stick(D), onStage=p=>p[0]>-20&&p[0]<w+20;
 // The light that just passes Alexandria's stick, and the angle it makes with the stick.
 const angle=plan.z<.5?(plan.angle??0):0;
 if(angle>0&&alex.lean>1e-4&&onStage(alex.tip)){ctx.save();ctx.globalAlpha=angle;
  trace(ctx,[[alex.tip[0],0],alex.tip,alex.end]);ctx.strokeStyle='rgba(222,128,20,.95)';ctx.lineWidth=2;ctx.stroke();
  const r=Ls*.6;ctx.beginPath();ctx.moveTo(alex.tip[0],alex.tip[1]);ctx.arc(alex.tip[0],alex.tip[1],r,Math.PI/2-alex.lean,Math.PI/2);ctx.closePath();
  ctx.fillStyle=rgba(accent,.3);ctx.fill();ctx.strokeStyle=rgba(accent,.95);ctx.lineWidth=1.4;ctx.stroke();
  trace(ctx,[alex.base,alex.tip]);ctx.strokeStyle='#3b2f2a';ctx.lineWidth=small?2.6:3.4;ctx.lineCap='round';ctx.stroke();
  if(labels)pill(ctx,`${deg}°`,alex.tip[0]-10,alex.tip[1]+r*.7,{align:'right',size,weight:700,color:ink});ctx.restore();}
 if(labels&&plan.z<.5){
  if(onStage(syene.base))text(ctx,'SYENE',syene.base[0],syene.base[1]+(small?20:26),{align:'center',size,weight:700,spacing:'1.2px',color:ink});
  if(onStage(alex.base))text(ctx,'ALEXANDRIA',alex.base[0],alex.base[1]+(small?20:26),{align:'center',size,weight:700,spacing:'1.2px',color:ink});
  if(plan.none>.5&&onStage(syene.base))pill(ctx,'no shadow',syene.base[0]-12,syene.base[1]-(small?Lc*.45:14),{align:'right',size,weight:600,color:ink});
  if(plan.shadow>.5&&onStage(alex.end))pill(ctx,'shadow',alex.end[0]-12,alex.end[1]-12,{align:'right',size,weight:600,color:ink});
  if(plan.tag)pill(ctx,plan.tag,w*.5,plan.tag==='round Earth'?Math.min(h-14,hitY(w*.5)+(small?20:24)):hitY(w*.5)-(small?16:20),{align:'center',size:size+1,weight:700,color:ink});}
 // After the ground curves again, the flat ground stays as a faint dashed line, with Alexandria's stick as it would stand.
 if(plan.ghost>0){const [fx,fy]=X([-D,0]);ctx.save();ctx.globalAlpha=.55*plan.ghost;ctx.setLineDash([6,6]);
  trace(ctx,[[0,syene.base[1]],[w,syene.base[1]]]);ctx.strokeStyle=ink;ctx.lineWidth=1.3;ctx.stroke();
  trace(ctx,[[fx,fy],[fx,fy-Ls]]);ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
  ctx.restore();if(labels&&plan.ghost>.5)pill(ctx,'flat',small?10:16,syene.base[1]-(small?12:14),{size,weight:700,color:ink});}
 // The distance between the cities, below the ground.
 if(plan.map>0&&plan.z<.5){const [mx,my,mw,mh]=small?[w*.66,h*.03,w*.31,h*.2]:[w*.02,h*.05,w*.17,h*.34];eraMap(ctx,mx,my,mw,mh,{route:plan.route||0,alpha:plan.map,labels,small});}
 if(plan.dist>0&&plan.z<.5){const y=Math.max(syene.base[1],alex.base[1])+(small?40:50);ctx.save();ctx.globalAlpha=plan.dist;
  trace(ctx,[[alex.base[0],y],[syene.base[0],y]]);ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.stroke();
  for(const x of [alex.base[0],syene.base[0]]){trace(ctx,[[x,y-6],[x,y+6]]);ctx.stroke();}
  if(labels)pill(ctx,'800 km',(alex.base[0]+syene.base[0])/2,y,{align:'center',size,weight:700,color:ink});ctx.restore();}
 if(R<Infinity&&plan.z>.5){
  // The globe: the sticks extended to the Earth's centre, where they meet at the shadow's angle.
  if(plan.centre>0){ctx.save();ctx.globalAlpha=plan.centre;
   for(const b of [syene.base,alex.base]){trace(ctx,[b,[gx,gy]]);ctx.setLineDash([4,5]);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.4;ctx.stroke();ctx.setLineDash([]);}
   const rw=Math.max(26,rpx*.3);ctx.beginPath();ctx.moveTo(gx,gy);ctx.arc(gx,gy,rw,-Math.PI/2-theta,-Math.PI/2);ctx.closePath();
   ctx.fillStyle=rgba(accent,.3);ctx.fill();ctx.strokeStyle=rgba(accent,.95);ctx.lineWidth=1.4;ctx.stroke();
   ctx.beginPath();ctx.arc(gx,gy,3.2,0,TAU);ctx.fillStyle=ink;ctx.fill();
   if(labels){pill(ctx,`${deg}°`,gx-rw*Math.sin(theta/2)-10,gy-rw*Math.cos(theta/2)-4,{align:'right',size,weight:700,color:ink});
    if(!plan.thumb)pill(ctx,'Earth’s centre',gx,gy+(small?16:20),{align:'center',size,weight:600,color:ink});}
   ctx.restore();}
  if(labels&&!small&&!plan.ring&&!plan.arc){text(ctx,'SYENE',syene.tip[0]+8,syene.tip[1]-2,{size,weight:700,spacing:'1.2px',color:ink});
   text(ctx,'ALEXANDRIA',alex.tip[0]-8,alex.tip[1]-2,{align:'right',size,weight:700,spacing:'1.2px',color:ink});}
  if(plan.last&&k>1.04){ctx.beginPath();ctx.arc(gx,gy,s1,0,TAU);ctx.setLineDash([5,6]);ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1.4;ctx.stroke();ctx.setLineDash([]);}
  if(labels&&plan.last&&k>1.12){const m=(rpx+s1)/2;pill(ctx,'smaller Earth',gx+m*.7,gy+m*.7,{align:'center',size,weight:700,color:ink});
   pill(ctx,'our Earth',gx-s1-10,gy,{align:'right',size,weight:600,color:ink});}
  if(plan.slices>0){ctx.save();ctx.globalAlpha=plan.slices;ctx.strokeStyle=rgba(accent,.55);ctx.lineWidth=1;
   for(let i=0;i<50;i++){const b=Math.PI/2+i*theta;trace(ctx,[[gx,gy],[gx+rpx*Math.cos(-b),gy+rpx*Math.sin(-b)]]);ctx.stroke();}ctx.restore();}
  // Fifty arcs, each from Syene's distance to Alexandria's, go once around.
  if(plan.arc>0){const n=50*plan.ring, band=small?6:8, rr=rpx-band/2-1;ctx.save();ctx.lineCap='butt';
   for(let i=0;i<Math.min(50,Math.ceil(n-1e-9));i++){const b1=Math.PI/2+i*theta, b2=b1+theta*Math.min(1,n-i);
    ctx.beginPath();ctx.arc(gx,gy,rr,-b1,-b2,true);ctx.strokeStyle=i%2?rgba(accent,.45):rgba(accent,.9);ctx.lineWidth=band;ctx.stroke();}
   ctx.globalAlpha=plan.arc;ctx.beginPath();ctx.arc(gx,gy,rr,-Math.PI/2,-Math.PI/2-theta,true);ctx.strokeStyle=gold;ctx.lineWidth=band+2;ctx.stroke();ctx.globalAlpha=1;
   if(labels){if(plan.arc>.5){const top=Math.min(syene.tip[1],alex.tip[1]);if(small)pill(ctx,'800 km',gx+rpx*.14,gy-rpx-14,{size,weight:700,color:ink});else pill(ctx,'800 km',(syene.tip[0]+alex.tip[0])/2,top-16,{align:'center',size,weight:700,color:ink});}
    const say=plan.ring>0?`${Math.max(1,Math.min(50,Math.ceil(n-1e-9)))} × 800 km`:'';
    if(say)pill(ctx,say,gx,gy-(plan.total>0?(small?10:12):0),{align:'center',size:size+2,weight:700,color:ink});
    if(plan.total>.5)pill(ctx,'= 40,000 km',gx,gy+(small?14:18),{align:'center',size:size+2,weight:700,color:ink});}
   ctx.restore();}
 }
 // Alexandria up close: the stick stands straight, the sunlight slants in at the angle, and the shadow lies on the ground.
 if(plan.inset>0){ctx.save();ctx.globalAlpha=plan.inset;
  const [px,py,pw,ph]=small?[w*.06,h*.7,w*.88,h*.28]:[w*.64,h*.14,w*.31,h*.72];
  // A ring around Alexandria's stick on the globe; the close-up beside it carries the city's name.
  if(plan.z>.5){const [ax,ay]=alex.base;ctx.beginPath();ctx.arc(ax,ay,small?8:10,0,TAU);ctx.strokeStyle=rgba(accent,.9);ctx.lineWidth=1.6;ctx.stroke();}
  ctx.beginPath();ctx.roundRect(px,py,pw,ph,14);ctx.fillStyle='rgba(255,255,255,.86)';ctx.fill();ctx.strokeStyle='rgba(20,23,28,.12)';ctx.lineWidth=1;ctx.stroke();
  ctx.save();ctx.beginPath();ctx.roundRect(px,py,pw,ph,14);ctx.clip();
  const base=py+ph*.8, sx=px+pw*(small?.66:.62), L=ph*(small?.52:.5), sl=L*Math.tan(theta), tg=Math.tan(theta);
  ctx.fillStyle='#ecd29c';ctx.fillRect(px,base,pw,py+ph-base);trace(ctx,[[px,base],[px+pw,base]]);ctx.strokeStyle='rgba(120,84,40,.6)';ctx.lineWidth=1.4;ctx.stroke();
  const step=small?24:30;
  for(let j=-14;j<=14;j++){const xg=sx-sl+j*step, top=xg+(base-py)*tg;
   trace(ctx,[[top,py],[xg,base]]);ctx.strokeStyle=j?'rgba(232,163,58,.4)':'rgba(222,128,20,.95)';ctx.lineWidth=j?1.3:2;ctx.stroke();}
  trace(ctx,[[sx-2,base],[sx-sl,base]]);ctx.strokeStyle='rgba(20,23,28,.8)';ctx.lineWidth=small?6:8;ctx.lineCap='round';ctx.stroke();
  const r=L*.42;ctx.beginPath();ctx.moveTo(sx,base-L);ctx.arc(sx,base-L,r,Math.PI/2,Math.PI/2+theta);ctx.closePath();ctx.fillStyle=rgba(accent,.3);ctx.fill();ctx.strokeStyle=rgba(accent,.95);ctx.lineWidth=1.4;ctx.stroke();
  trace(ctx,[[sx,base],[sx,base-L]]);ctx.strokeStyle='#3b2f2a';ctx.lineWidth=small?3:4;ctx.stroke();
  if(labels){text(ctx,'ALEXANDRIA',px+14,py+(small?18:22),{size,weight:700,spacing:'1.2px',color:ink});
   pill(ctx,`${deg}°`,sx+10,base-L+r*.75,{size,weight:700,color:ink});}
  ctx.restore();ctx.restore();}
}

// The Monty Hall problem, in flat line art: three doors, a car behind one and goats behind the others. You pick a
// door; the host, who knows where the car is, opens another with a goat and offers a switch, which wins two games in
// three (Physics.montyGames). Chapter plan: the game; fifty-fifty against the true odds; the three equally likely
// cases; 300 games kept score; 100 doors; the 1990 column and its letters. After playback the viewer plays: pick a
// door, then stay or switch, with a running score (MONTY_TOUCH).
const MONTY={mode:'',doors:null,game:{seq:0,phase:'pick',pick:-1,open:-1,final:-1,at:0},score:{stay:[0,0],swap:[0,0]}};
const montyCarAt=seq=>Math.min(2,Math.floor(hash(seq*9.7+1.3)*3)), MONTY_SAMPLE=1068;
function montyPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 if(st.since===undefined)return {mode:'game',pick:1,open:1,arrow:1,thumb:true};
 if(st.live)return {mode:'live',t:st.t||0};
 // 1: the doors; with the second sentence you pick door 1 and the host opens door 3; with the third, the offer.
 if(st.stage===0)return {mode:'game',pick:smooth((t-at(1)-.2)/.5),open:smooth((t-at(1)-1.8)/.8),arrow:smooth((t-at(2)-.2)/.6)};
 // 2: fifty-fifty is tempting; with the second sentence the true odds.
 if(st.stage===1)return {mode:'game',pick:1,open:1,arrow:0,fifty:smooth((t-at(0)-.4)/.5)*(1-smooth((t-at(1)-.1)/.4)),odds:smooth((t-at(1)-.3)/.6)};
 // 3: the three cases, one at a time with the sentences.
 if(st.stage===2)return {mode:'cases',first:smooth((t-at(0)-.3)/.5),others:smooth((t-at(1)-.3)/.5),reveal:smooth((t-at(2)-.3)/.8)};
 // 4: 300 games fill in through the chapter; each sentence points at its column.
 if(st.stage===3)return {mode:'many',n:Math.floor(300*clamp((t-at(0)-.6)/Math.max(3,at(2)-at(0)))),stay:smooth((t-at(1)-.2)/.5),swap:smooth((t-at(2)-.2)/.5)};
 // 5: a hundred doors: your pick, 98 opened, then the one left shut.
 if(st.stage===4)return {mode:'hundred',pick:smooth((t-at(0)-.5)/.5),opened:98*clamp((t-at(1)-.4)/3.2),final:smooth((t-at(2)-.2)/.6)};
 // 6: the column, the letters, and the answer.
 return {mode:'letters',page:smooth((t-at(0)-.2)/.6),letters:clamp((t-at(1)-.2)/3),right:smooth((t-at(2)-.3)/.6)};
}
function montyCar(ctx,x,y,s){
 const body='#e4572e', glass='#cfe3f2', dark='#2b2f36';
 ctx.save();ctx.translate(x,y);ctx.lineWidth=Math.max(1.2,s*.03);ctx.strokeStyle=dark;ctx.lineJoin='round';
 ctx.beginPath();ctx.moveTo(-s*.42,s*.02);ctx.lineTo(-s*.4,-s*.12);ctx.lineTo(-s*.2,-s*.15);ctx.lineTo(-s*.1,-s*.3);ctx.lineTo(s*.16,-s*.3);ctx.lineTo(s*.27,-s*.15);ctx.lineTo(s*.42,-s*.12);ctx.lineTo(s*.44,s*.02);ctx.closePath();ctx.fillStyle=body;ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.moveTo(-s*.15,-s*.16);ctx.lineTo(-s*.07,-s*.26);ctx.lineTo(s*.13,-s*.26);ctx.lineTo(s*.21,-s*.16);ctx.closePath();ctx.fillStyle=glass;ctx.fill();ctx.stroke();
 for(const wx of [-s*.24,s*.26]){ctx.beginPath();ctx.arc(wx,s*.03,s*.09,0,TAU);ctx.fillStyle=dark;ctx.fill();ctx.beginPath();ctx.arc(wx,s*.03,s*.035,0,TAU);ctx.fillStyle='#d9dde3';ctx.fill();}
 ctx.restore();}
function montyGoat(ctx,x,y,s){
 const coat='#f3efe6', horn='#8a7a63', dark='#2b2f36';
 ctx.save();ctx.translate(x,y);ctx.lineWidth=Math.max(1.2,s*.03);ctx.strokeStyle=dark;ctx.lineCap='round';ctx.lineJoin='round';
 for(const lx of [-s*.2,-s*.1,s*.1,s*.2]){trace(ctx,[[lx,-s*.02],[lx,s*.13]]);ctx.stroke();}
 trace(ctx,[[-s*.27,-s*.15],[-s*.33,-s*.24]]);ctx.stroke();
 ctx.beginPath();ctx.ellipse(0,-s*.1,s*.28,s*.13,0,0,TAU);ctx.fillStyle=coat;ctx.fill();ctx.stroke();
 // Neck, a long head with a beard, an ear, and two horns curving back.
 ctx.beginPath();ctx.moveTo(s*.18,-s*.18);ctx.lineTo(s*.26,-s*.32);ctx.lineTo(s*.34,-s*.3);ctx.lineTo(s*.26,-s*.12);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.moveTo(s*.24,-s*.34);ctx.quadraticCurveTo(s*.34,-s*.38,s*.43,-s*.27);ctx.quadraticCurveTo(s*.4,-s*.22,s*.32,-s*.24);ctx.closePath();ctx.fill();ctx.stroke();
 trace(ctx,[[s*.41,-s*.25],[s*.4,-s*.16]]);ctx.stroke();
 ctx.strokeStyle=horn;ctx.lineWidth=Math.max(1.6,s*.04);
 for(const o of [0,s*.05]){ctx.beginPath();ctx.moveTo(s*.27+o,-s*.36);ctx.quadraticCurveTo(s*.22+o,-s*.5,s*.12+o,-s*.46);ctx.stroke();}
 ctx.strokeStyle=dark;ctx.lineWidth=Math.max(1.2,s*.03);trace(ctx,[[s*.22,-s*.34],[s*.15,-s*.36]]);ctx.stroke();
 ctx.beginPath();ctx.arc(s*.33,-s*.31,s*.014,0,TAU);ctx.fillStyle=dark;ctx.fill();
 ctx.restore();}
// One door: the doorway shows what is behind it, and the door swings open on its left hinge as open goes from 0 to 1.
function montyDoor(ctx,x,y,w,h,{open=0,item='goat',pick=0,ghost=0,accent,colour='#3d6fb6'}){
 ctx.fillStyle='#fbf7f0';ctx.fillRect(x,y,w,h);
 const icon=(a)=>{ctx.save();ctx.globalAlpha=a;(item==='car'?montyCar:montyGoat)(ctx,x+w/2,y+h*.66,w*.86);ctx.restore();};
 if(open>0)icon(Math.min(1,open*1.5));
 const dw=w*(1-.84*open);
 if(dw>.5){ctx.fillStyle=colour;ctx.fillRect(x,y,dw,h);
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.4;if(dw>w*.3){ctx.strokeRect(x+dw*.16,y+h*.08,dw*.68,h*.36);ctx.strokeRect(x+dw*.16,y+h*.52,dw*.68,h*.4);}
  ctx.beginPath();ctx.arc(x+dw*.84,y+h*.52,Math.max(1.5,w*.035),0,TAU);ctx.fillStyle='#f2c14e';ctx.fill();}
 if(ghost>0&&open<.5){const a=ghost*(1-open*2);ctx.save();ctx.globalAlpha=a*.9;ctx.fillStyle='#fbf7f0';ctx.beginPath();ctx.roundRect(x+w*.08,y+h*.42,w*.84,h*.42,w*.08);ctx.fill();ctx.restore();icon(Math.min(1,a*1.6));}
 ctx.strokeStyle='#2b2f36';ctx.lineWidth=1.6;ctx.strokeRect(x,y,w,h);
 if(pick>0){ctx.save();ctx.globalAlpha=pick;ctx.strokeStyle=accent;ctx.lineWidth=Math.max(3,w*.05);ctx.strokeRect(x-5,y-5,w+10,h+10);ctx.restore();}
}
function drawMonty(ctx,w,h,spec,st){
 const plan=montyPlan(st), small=w<520, accent=ACCENT[spec.accent]||ACCENT.blue, ink='rgba(20,23,28,.82)', size=small?11:13, labels=st.labels;
 const win='#2f9e6f', lose='rgba(20,23,28,.18)';
 MONTY.mode=plan.mode;MONTY.doors=null;
 const L=(s,x,y,o={})=>labels&&text(ctx,s,x,y,{align:'center',size,weight:700,color:ink,...o});
 const P=(s,x,y,o={})=>labels&&pill(ctx,s,x,y,{align:'center',size,weight:700,color:ink,...o});
 // Three big doors in a row.
 const row=(open,{pick=-1,pickA=0,car=1,openDoor=2,ghost=0,top=h*.16,dh=h*(small?.42:.52)}={})=>{
  const dw=Math.min(dh/1.7,w*(small?.24:.15)), gap=dw*.45, x0=w/2-(3*dw+2*gap)/2, doors=[0,1,2].map(i=>({x:x0+i*(dw+gap),y:top,w:dw,h:dh}));
  doors.forEach((d,i)=>{montyDoor(ctx,d.x,d.y,d.w,d.h,{open:typeof open==='function'?open(i):i===openDoor?open:0,item:i===car?'car':'goat',pick:i===pick?pickA:0,ghost,accent});L(String(i+1),d.x+d.w/2,d.y-(small?12:16));});
  return doors;};
 if(plan.mode==='game'){
  const doors=row(plan.open,{pick:0,pickA:plan.pick});
  if(plan.pick>.5)P('your pick',doors[0].x+doors[0].w/2,doors[0].y+doors[0].h+(small?18:24));
  if(plan.arrow>0){const a=doors[0], b=doors[1], y=a.y+a.h+(small?40:52);ctx.save();ctx.globalAlpha=plan.arrow;ctx.strokeStyle=accent;ctx.lineWidth=2.4;
   ctx.beginPath();ctx.moveTo(a.x+a.w*.6,y);ctx.quadraticCurveTo((a.x+b.x+b.w)/2,y+(small?18:24),b.x+b.w*.4,y);ctx.stroke();
   ctx.beginPath();ctx.moveTo(b.x+b.w*.4,y);ctx.lineTo(b.x+b.w*.4-9,y-5);ctx.lineTo(b.x+b.w*.4-7,y+7);ctx.closePath();ctx.fillStyle=accent;ctx.fill();
   P('switch?',(a.x+b.x+b.w)/2,y+(small?30:38),{color:accent});ctx.restore();}
  if(plan.fifty>0){ctx.save();ctx.globalAlpha=plan.fifty;P('50/50?',(doors[0].x+doors[0].w+doors[1].x)/2,doors[0].y-(small?30:40),{size:size+4});ctx.restore();}
  if(plan.odds>0){ctx.save();ctx.globalAlpha=plan.odds;const y=doors[0].y+doors[0].h+(small?44:58), bh=small?10:12;
   for(const [d,f,name] of [[doors[0],1/3,'stay 1/3'],[doors[1],2/3,'switch 2/3']]){ctx.fillStyle='rgba(20,23,28,.08)';ctx.fillRect(d.x,y,d.w,bh);ctx.fillStyle=f>.5?win:accent;ctx.fillRect(d.x,y,d.w*f,bh);
    ctx.strokeStyle='rgba(20,23,28,.35)';ctx.lineWidth=1;for(const k of [1,2]){trace(ctx,[[d.x+d.w*k/3,y-2],[d.x+d.w*k/3,y+bh+2]]);ctx.stroke();}
    P(name,d.x+d.w/2,y+bh+(small?16:20));}ctx.restore();}
  return;}
 if(plan.mode==='cases'){
  // Three equally likely cases, one per row: the car behind door 1, 2 or 3. You always pick door 1.
  const dh=h*(small?.16:.2), dw=dh/1.6, gap=dw*.35, rowsY=[h*.09,h*.38,h*.67], x0=w/2-(3*(dw+gap)+(small?104:140))/2;
  if(labels)text(ctx,'your pick',x0+dw/2,h*.05,{align:'center',size:size-1,weight:700,color:accent});
  rowsY.forEach((y,car)=>{const show=car===0?plan.first:plan.others;if(show<=0)return;ctx.save();ctx.globalAlpha=.25+.75*show;
   const host=car===0?1:[1,2].find(d=>d!==car);
   for(let i=0;i<3;i++)montyDoor(ctx,x0+i*(dw+gap),y,dw,dh,{open:i===host?plan.reveal:0,item:i===car?'car':'goat',pick:i===0?1:0,ghost:.45,accent});
   if(plan.reveal>.5){const winSwap=car!==0;P(winSwap?'switch wins':'switch loses',x0+3*(dw+gap)+(small?52:70),y+dh/2,{color:winSwap?win:'rgba(20,23,28,.6)'});}
   ctx.restore();});
  return;}
 if(plan.mode==='many'){
  // The same 300 games scored both ways: staying wins when your first pick hid the car; switching wins otherwise.
  const cols=20, rows=15, cell=Math.min(w*(small?.4:.3)/cols,h*.62/rows), gw=cols*cell, panels=[[w*.5-gw-(small?12:40),'stay',plan.stay,true],[w*.5+(small?12:40),'switch',plan.swap,false]];
  for(const [x,name,em,stayCol] of panels){let wins=0;
   for(let i=0;i<300;i++){const cx=x+(i%cols)*cell, cy=h*.16+Math.floor(i/cols)*cell;
    if(i<plan.n){const car=montyCarAt(i+MONTY_SAMPLE), won=stayCol?car===0:car!==0;if(won)wins++;ctx.fillStyle=won?(stayCol?accent:win):lose;}else ctx.fillStyle='rgba(20,23,28,.05)';
    ctx.fillRect(cx+1,cy+1,cell-2,cell-2);}
   L(name,x+gw/2,h*.1,{size:size+1});
   if(plan.n>0)P(`${wins} wins`,x+gw/2,h*.16+rows*cell+(small?18:24),{color:stayCol?accent:win,size:size+(em>.5?2:0)});}
  return;}
 if(plan.mode==='hundred'){
  // A hundred doors: your pick is the first; the car is behind door 64; the host opens all the others but that one.
  const cols=10, cell=Math.min(w*(small?.8:.36)/cols,h*.78/10), dw=cell*.72, dh=cell*.86, x0=w/2-cols*cell/2, y0=h*.08, carAt=63;
  const order=[...Array(100).keys()].filter(i=>i!==0&&i!==carAt).sort((a,b)=>hash(a*3.3)-hash(b*3.3));
  const opened=new Set(order.slice(0,Math.floor(plan.opened)));
  for(let i=0;i<100;i++){const x=x0+(i%cols)*cell+(cell-dw)/2, y=y0+Math.floor(i/cols)*cell;
   montyDoor(ctx,x,y,dw,dh,{open:opened.has(i)?1:0,item:i===carAt?'car':'goat',pick:i===0?plan.pick:(i===carAt?plan.final:0),accent:i===carAt?win:accent});}
  if(plan.pick>.5)P('your pick',x0+cell/2,y0-(small?10:14),{color:accent});
  if(plan.final>.5){const x=x0+(carAt%cols)*cell+(cell+dw)/2, y=y0+Math.floor(carAt/cols)*cell+dh/2, ex=x0+cols*cell+(small?4:12);
   if(!small){ctx.save();ctx.globalAlpha=plan.final;ctx.setLineDash([3,4]);ctx.strokeStyle=win;ctx.lineWidth=1.4;trace(ctx,[[x+3,y],[ex,y]]);ctx.stroke();ctx.restore();P('left shut',ex+8,y,{align:'left',color:win});}
   else P('left shut',w/2,y0+10*cell+14,{color:win});}
  return;}
 if(plan.mode==='letters'){
  // The 1990 column, then letters piling up, then the answer.
  const px=w*(small?.5:.3), py=h*(small?.27:.42), pw=w*(small?.3:.17), ph=pw*1.3;
  if(plan.page>0){ctx.save();ctx.globalAlpha=plan.page;ctx.fillStyle='#fffdf8';ctx.strokeStyle='#2b2f36';ctx.lineWidth=1.6;ctx.fillRect(px-pw/2,py-ph/2,pw,ph);ctx.strokeRect(px-pw/2,py-ph/2,pw,ph);
   ctx.fillStyle='#2b2f36';ctx.fillRect(px-pw/2,py-ph/2,pw,ph*.16);ctx.fillStyle='rgba(20,23,28,.18)';for(let i=0;i<5;i++)ctx.fillRect(px-pw*.38,py-ph*.24+i*ph*.08,pw*(i===4?.42:.76),ph*.03);
   montyDoor(ctx,px-pw*.36,py+ph*.2,pw*.2,ph*.24,{open:0,accent});montyDoor(ctx,px-pw*.1,py+ph*.2,pw*.2,ph*.24,{open:0,accent});montyDoor(ctx,px+pw*.16,py+ph*.2,pw*.2,ph*.24,{open:1,accent});
   ctx.restore();P('Parade, 1990',px,py-ph/2-(small?12:18));}
  const n=Math.floor(60*plan.letters), cx=small?w*.5:w*.66, base=small?h*.92:h*.8;
  for(let i=0;i<n;i++){const a=hash(i*1.7), b=hash(i*2.9), x=cx+(a-.5)*w*(small?.6:.34), y=base-Math.floor(i/12)*(small?10:14)-b*(small?18:24), ew=small?26:38, eh=ew*.62;
   ctx.save();ctx.translate(x,y);ctx.rotate((b-.5)*.6);ctx.fillStyle='#fffaf0';ctx.strokeStyle='#5b5f66';ctx.lineWidth=1.2;ctx.fillRect(-ew/2,-eh/2,ew,eh);ctx.strokeRect(-ew/2,-eh/2,ew,eh);
   trace(ctx,[[-ew/2,-eh/2],[0,eh*.08],[ew/2,-eh/2]]);ctx.stroke();ctx.restore();}
  if(n>0)P(`about ${Math.round(10000*plan.letters).toLocaleString('en-US')} letters`,cx,base-(small?58:84),{size:size+1});
  if(plan.right>0){ctx.save();ctx.globalAlpha=plan.right;P('she was right',small?w*.5:px,small?h*.62:py+ph/2+(small?18:26),{size:size+4,color:win});ctx.restore();}
  return;}
 // Live: play the game yourself.
 const g=MONTY.game, car=montyCarAt(g.seq), now=plan.t, since=now-g.at;
 const doors=row(i=>g.phase==='done'?(i===g.open?1:smooth(since/.6)):i===g.open?smooth(since/.6):0,{pick:g.phase==='pick'?-1:g.pick,pickA:1,car,ghost:0});
 MONTY.doors=doors;
 // Until the viewer's first tap, a bobbing hand shows that the doors are there to be tapped.
 if(g.seq===0&&g.phase==='pick'&&MONTY.score.stay[1]+MONTY.score.swap[1]===0){const d=doors[1];montyHand(ctx,d.x+d.w*.5,d.y+d.h*.62,Math.min(d.w*.55,small?48:72),now);}
 const say=g.phase==='pick'?'pick a door':g.phase==='decide'?'stay or switch?':g.final===car?'a car!':'a goat';
 P(say,w/2,doors[0].y+doors[0].h+(small?22:30),{size:size+2,color:g.phase==='done'?(g.final===car?win:ink):accent});
 const sc=MONTY.score, y=doors[0].y+doors[0].h+(small?52:66);
 P(`stay wins ${sc.stay[0]}/${sc.stay[1]}`,w/2-(small?72:110),y);P(`switch wins ${sc.swap[0]}/${sc.swap[1]}`,w/2+(small?72:110),y,{color:win});
}
// Playing the game directly: tap a door to pick it; the host opens a goat door; tap your door to stay or the other
// closed door to switch; tap again for a new game. The car's place changes from game to game.
const MONTY_TOUCH={hint:'pick a door, then stay or switch, and keep score over many games.',
 grab(w,h,spec,st,x,y){if(MONTY.mode!=='live'||!MONTY.doors)return null;const i=MONTY.doors.findIndex(d=>x>=d.x-6&&x<=d.x+d.w+6&&y>=d.y-6&&y<=d.y+d.h+6);
  return i>=0||MONTY.game.phase==='done'?{i,cursor:'pointer'}:null;},
 release(w,h,spec,st,x,y,hd,moved){if(moved)return null;const g=MONTY.game, car=montyCarAt(g.seq);
  if(g.phase==='done'){Object.assign(g,{seq:g.seq+1,phase:'pick',pick:-1,open:-1,final:-1,at:st.t});return {};}
  const i=hd.i;if(i<0)return null;
  if(g.phase==='pick'){const goats=[0,1,2].filter(d=>d!==i&&d!==car);Object.assign(g,{pick:i,open:goats[goats.length>1?Math.floor(hash(g.seq*5.3+2)*2):0],phase:'decide',at:st.t});return {};}
  if(g.phase==='decide'&&i!==g.open){const k=i===g.pick?'stay':'swap';MONTY.score[k][1]++;if(i===car)MONTY.score[k][0]++;Object.assign(g,{final:i,phase:'done',at:st.t});return {};}
  return null;}};

// Simpson's paradox, in bold colour fields: every patient of a real kidney-stone study is one tile, coloured when the
// treatment worked. Sorted by treatment, A worked for 78% and B for 83%; sorted by stone size as well, A wins for small
// stones and for large ones, because A was given mostly the hard large-stone cases (Physics.simpsonData). Chapter
// plan: the totals; the tiles slide into small and large stones; large stones; who got which treatment; the paradox.
function simpsonPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 if(st.since===undefined||st.live)return {group:1,small:1,large:1,overall:1};
 if(st.stage===0)return {group:0,overall:smooth((t-at(1)-.2)/.6)};
 if(st.stage===1)return {group:smooth((t-at(0)-.3)/1.4),small:smooth((t-at(1)-.2)/.6)};
 if(st.stage===2)return {group:1,small:1,large:smooth((t-at(0)-.2)/.6),overall:smooth((t-at(2)-.2)/.6)};
 if(st.stage===3)return {group:1,small:1,large:1,hard:smooth((t-at(0)-.5)/.6),counts:smooth((t-at(0)-1.4)/.6)};
 return {group:1,small:1,large:1,hard:1,overall:smooth((t-at(0)-.2)/.6),whole:smooth((t-at(0)-.2)/.6)};
}
function drawSimpson(ctx,w,h,spec,st){
 const plan=simpsonPlan(st), small=w<520, D=Physics.simpsonData, labels=st.labels, ink='rgba(20,23,28,.82)', size=small?10:12;
 const colour={A:'#e4572e',B:'#2f6fb6'}, failC='rgba(20,23,28,.1)';
 const cols=25, ts=Math.min(w*(small?.4:.3)/cols,h*(small?.5:.66)/19), bw=cols*ts, gapX=small?w*.08:w*.1, top=h*(small?.2:.14), sectionGap=ts*1.6;
 const P=(s,x,y,o={})=>labels&&pill(ctx,s,x,y,{align:'center',size,weight:700,color:ink,...o});
 // Both blocks' large-stone parts start at the same height, so one pair of names serves both.
 const maxSm=Math.max(...['A','B'].map(k=>Math.ceil(D[k].small[1]/cols))), maxLg=Math.max(...['A','B'].map(k=>Math.ceil(D[k].large[1]/cols)));
 // Totals sit on one line under both columns, below a thin rule, so they read as whole-column totals.
 const totalY=(g=>g>.5?top+(maxSm+maxLg)*ts+sectionGap:top+14*ts)(plan.group||0)+(small?22:30);
 for(const [k,t] of [['A',0],['B',1]]){
  const x0=w/2+(t?gapX/2:-gapX/2-bw), d=D[k], sm=d.small, lg=d.large, smRows=Math.ceil(sm[1]/cols);
  // Every tile's place when sorted by treatment only (successes first) and by stone size as well.
  const tiles=[];
  for(const [g,[ok,n]] of [['small',sm],['large',lg]])for(let i=0;i<n;i++)tiles.push({g,ok:i<ok,gi:i});
  const okAll=sm[0]+lg[0];let oi=0,fi=0;
  for(const tl of tiles){const i=tl.ok?oi++:okAll+fi++, gy=tl.g==='small'?0:maxSm*ts+sectionGap;
   tl.a=[x0+(i%cols)*ts,top+Math.floor(i/cols)*ts];tl.b=[x0+(tl.gi%cols)*ts,top+gy+Math.floor(tl.gi/cols)*ts];}
  const lgTop=top+maxSm*ts+sectionGap, lgRows=Math.ceil(lg[1]/cols);
  // The hard cases, shaded, once the guide points at them.
  if(plan.hard>0){ctx.fillStyle=`rgba(20,23,28,${.07*plan.hard})`;ctx.fillRect(x0-6,lgTop-6,bw+12,lgRows*ts+12);}
  const g=plan.group||0;
  for(const tl of tiles){const x=tl.a[0]+(tl.b[0]-tl.a[0])*g, y=tl.a[1]+(tl.b[1]-tl.a[1])*g;ctx.fillStyle=tl.ok?colour[k]:failC;ctx.fillRect(x+.6,y+.6,ts-1.2,ts-1.2);}
  if(labels)text(ctx,k,x0+bw/2,top-(small?20:20),{align:'center',size:size+6,weight:800,color:colour[k]});
  const pct=v=>Math.round(v*100)+'%';
  if(plan.small>0){ctx.save();ctx.globalAlpha=plan.small;P(pct(sm[0]/sm[1]),x0+bw/2,top+Math.min(smRows,maxSm)*ts/2,{color:colour[k]});ctx.restore();}
  if(plan.large>0){ctx.save();ctx.globalAlpha=plan.large;P(pct(lg[0]/lg[1]),x0+bw/2,lgTop+lgRows*ts/2,{color:colour[k]});ctx.restore();}
  if(plan.counts>0){ctx.save();ctx.globalAlpha=plan.counts;P(`${lg[1]} patients`,x0+bw/2,lgTop+lgRows*ts+(small?12:16));ctx.restore();}
  const ov=plan.overall||0;
  if(plan.whole>0){ctx.save();ctx.globalAlpha=plan.whole;ctx.strokeStyle=colour[k];ctx.lineWidth=2;ctx.strokeRect(x0-9,top-9,bw+18,totalY-top-(small?8:12));ctx.restore();}
  if(ov>0&&!(plan.counts>0)){ctx.save();ctx.globalAlpha=ov;trace(ctx,[[x0,totalY-(small?12:16)],[x0+bw,totalY-(small?12:16)]]);ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1;ctx.stroke();
   P(`overall ${pct(Physics.simpsonOverall(k))}`,x0+bw/2,totalY,{size:size+1});ctx.restore();}
  // Stone sizes named beside the first block.
  // Stone sizes named for each block: beside it on a wide stage, just above each part on a phone.
  if(labels&&g>.5&&!t){const ga=Math.min(1,(g-.5)*2);ctx.save();ctx.globalAlpha=ga;
   if(small){pill(ctx,'small stones',x0+4,top-9,{size,weight:700,color:ink});pill(ctx,'large stones',x0+4,lgTop-9,{size,weight:700,color:ink});}
   else{text(ctx,'small',x0-14,top+smRows*ts/2,{align:'right',size,weight:700,color:ink});text(ctx,'large',x0-14,lgTop+lgRows*ts/2,{align:'right',size,weight:700,color:ink});}
   ctx.restore();}
 }
}
// A simple pointing hand below the spot it taps, its index finger pointing up at the door, to show that the doors
// can be tapped: the finger, a rounded fist with three folded fingers along its top, and the thumb at its side.
function montyHand(ctx,x,y,s,t){
 const ph=t%1, press=Math.max(0,Math.sin(ph*Math.PI*2))*s*.1, skin='#f2c9a5', edge='rgba(110,62,35,.8)';
 // A ring spreads from the fingertip at each tap.
 if(ph<.5){ctx.beginPath();ctx.arc(x,y,s*(.12+ph*.7),0,TAU);ctx.strokeStyle=`rgba(255,255,255,${(1-ph*2)})`;ctx.lineWidth=Math.max(2.5,s*.045);ctx.stroke();}
 ctx.save();ctx.translate(x,y+s*.1-press);ctx.lineWidth=Math.max(1.4,s*.026);ctx.lineJoin='round';ctx.strokeStyle=edge;ctx.fillStyle=skin;
 const box=(x0,y0,w,h,r)=>{ctx.beginPath();ctx.roundRect(s*x0,s*y0,s*w,s*h,s*r);ctx.fill();ctx.stroke();};
 box(-.13,.42,.62,.56,.2);
 for(const [x0,h] of [[.36,.17],[.22,.2],[.08,.22]])box(x0,.36,.14,h,.07);
 ctx.save();ctx.translate(-s*.12,s*.62);ctx.rotate(-.5);box(-.08,-.06,.16,.34,.08);ctx.restore();
 box(-.09,0,.18,.58,.09);
 ctx.restore();}

// Why summer is warmer than winter, in bold colour fields. Chapters: Earth's yearly trip around the Sun, nearest in
// early January; an Earth with an upright axis, where Paris's daily circle is half in sunlight all year (12 hours);
// the axis tilted 23 degrees and keeping its direction, so Paris's circle is mostly lit in June (16 hours) and mostly
// dark in December (8); noon in Paris, the Sun high in June and low in December; one beam of sunlight of fixed width
// spread over about three times the ground by the low Sun, and the daily sunlight that adds up to; the south tilted
// toward the Sun in December, so its seasons are opposite, and the small effect of distance. After playback the viewer
// tilts the axis and drags Earth around the Sun. Numbers are Physics.noonSun, beamSpread, dayHours and dailySun.
const SEASONS={geo:null};
// Earth's place on its orbit as an angle: 0 at the December solstice, a quarter turn per season.
const SEASON_AT={december:0,january:.22,march:Math.PI/2,june:Math.PI,july:Math.PI+.22};
// The month at a place on the orbit, from the days since the December solstice (21 December) at an even pace: each
// entry is the day on which January, February and so on begin, and 1 December comes 345 days on.
const SEASON_MONTHS=['December','January','February','March','April','May','June','July','August','September','October','November'];
const seasonMonth=f=>{const d=((f/TAU*365.25)%365.25+365.25)%365.25;let i=0;for(const start of [11,42,70,101,131,162,192,223,254,284,315,345])if(d>=start)i++;return SEASON_MONTHS[i%12];};
// A globe drawn from real 3D geometry: world x to the right, y up (perpendicular to the orbit), z toward the viewer;
// the camera looks from the front and `view` radians above the orbit's plane. `sun` is the unit direction from Earth
// to the Sun and `axis` the unit direction of the north pole. The lit half faces the Sun; Paris's daily ring is the
// circle at latitude `ring` around the axis, gold where it is in sunlight. Returns the lit share of that ring and the
// screen points of any `marks` ({lat, turn}, turn in radians around the axis).
const v3={dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 add:(...vs)=>vs.reduce((s,v)=>[s[0]+v[0],s[1]+v[1],s[2]+v[2]],[0,0,0]),mul:(v,k)=>[v[0]*k,v[1]*k,v[2]*k],unit:v=>{const l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l];}};
function seasonGlobe(ctx,x,y,R,{sun,axis=[0,1,0],view=.3,ring=null,dot=null,marks=[],north=false,rod=true,rodLength=1.5,behind=false,rodEdge=false}){
 const V=[0,Math.sin(view),Math.cos(view)], up=[0,Math.cos(view),-Math.sin(view)];
 const P=p=>[x+R*p[0],y-R*v3.dot(p,up)], front=p=>v3.dot(p,V)>=0, lit=p=>v3.dot(p,sun)>0;
 // Two directions perpendicular to the north pole, for circles of latitude.
 const u=v3.unit(Math.abs(axis[2])<.9?v3.cross(axis,[0,0,1]):v3.cross(axis,[1,0,0])), w=v3.cross(axis,u);
 const onRing=(lat,t)=>{const r=lat*Math.PI/180;return v3.add(v3.mul(axis,Math.sin(r)),v3.mul(u,Math.cos(r)*Math.cos(t)),v3.mul(w,Math.cos(r)*Math.sin(t)));};
 const stub=s=>{const a=P(v3.mul(axis,s)), b=P(v3.mul(axis,s*rodLength));if(rodEdge){trace(ctx,[a,b]);ctx.strokeStyle='#1d2a55';ctx.lineWidth=Math.max(2.5,R*.08)+3;ctx.lineCap='round';ctx.stroke();}trace(ctx,[a,b]);ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(2.5,R*.08);ctx.lineCap='round';ctx.stroke();return b;};
 const backPole=v3.dot(axis,V)<0?1:-1;
 if(rod)stub(backPole);
 ctx.save();ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fillStyle='#1d4f9e';ctx.fill();ctx.clip();
 // The sunlit half: the visible half of the day-night circle, closed along the sunlit edge of the disc.
 const k0=v3.cross(sun,V), kl=Math.hypot(...k0);
 if(kl<1e-3){if(v3.dot(sun,V)>0){ctx.fillStyle='#5aaaff';ctx.fillRect(x-R,y-R,2*R,2*R);}}
 else{const k=v3.mul(k0,1/kl);let m=v3.cross(sun,k);if(v3.dot(m,V)<0)m=v3.mul(m,-1);let n=v3.cross(V,k);if(v3.dot(n,sun)<0)n=v3.mul(n,-1);
  const pts=[];for(let i=0;i<=40;i++){const a=Math.PI*i/40;pts.push(P(v3.add(v3.mul(k,Math.cos(a)),v3.mul(m,Math.sin(a)))));}
  for(let i=0;i<=40;i++){const a=Math.PI*i/40;pts.push(P(v3.add(v3.mul(k,-Math.cos(a)),v3.mul(n,Math.sin(a)))));}
  trace(ctx,pts);ctx.closePath();ctx.fillStyle='#5aaaff';ctx.fill();}
 // A soft highlight toward the Sun, so the ball reads as round.
 {const hx=x+R*.45*sun[0], hy=y-R*.45*v3.dot(sun,up), g=ctx.createRadialGradient(hx,hy,R*.05,hx,hy,R*1.1);
  g.addColorStop(0,'rgba(255,255,255,.28)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(x-R,y-R,2*R,2*R);}
 // The equator, faint, on the near side.
 {let seg=[];const flush=()=>{if(seg.length>1){trace(ctx,seg);ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.2;ctx.stroke();}seg=[];};
  for(let i=0;i<=72;i++){const p=onRing(0,TAU*i/72);if(front(p))seg.push(P(p));else flush();}flush();}
 let share=null;
 if(ring!==null){let on=0;const N=144;
  // Pieces in a row on the same side (near or far, lit or dark) are drawn as one line, the far side dashed and first.
  const runs=[];
  for(let i=0;i<N;i++){const t0=TAU*i/N, t1=TAU*(i+1)/N, mid=onRing(ring,(t0+t1)/2), key=(front(mid)?'f':'b')+(lit(mid)?'l':'d');
   if(lit(mid))on++;
   const last=runs.at(-1);if(last&&last.key===key)last.pts.push(P(onRing(ring,t1)));else runs.push({key,pts:[P(onRing(ring,t0)),P(onRing(ring,t1))]});}
  const look={fl:['#ffd23f',Math.max(4,R*.06),[]],fd:['rgba(255,255,255,.6)',2,[]],bl:['rgba(255,210,63,.75)',2,[4,4]],bd:['rgba(255,255,255,.3)',2,[4,4]]};
  for(const side of 'bf')for(const r of runs){if(r.key[0]!==side||side==='b'&&!behind)continue;const [c,lw,dash]=look[r.key];
   trace(ctx,r.pts);ctx.setLineDash(dash);ctx.strokeStyle=c;ctx.lineWidth=lw;ctx.lineCap='butt';ctx.lineJoin='round';ctx.stroke();}
  ctx.setLineDash([]);share=on/N;}
 ctx.restore();
 ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=1;ctx.stroke();
 if(rod)stub(-backPole);
 const northTip=P(v3.mul(axis,rodLength));
 if(north&&rod)text(ctx,'N',northTip[0]+(northTip[0]>x?(north==='wide'?15:9):(north==='wide'?-15:-9)),northTip[1]-(north==='wide'?8:4),{align:'center',size:12,weight:700,color:'#ffffff'});
 if(dot!==null&&ring!==null){const p=onRing(ring,dot);if(front(p)){const [px,py]=P(p);ctx.beginPath();ctx.arc(px,py,Math.max(4,R*.07),0,TAU);ctx.fillStyle=lit(p)?'#fff3b0':'#9aa7c4';ctx.fill();ctx.strokeStyle='#1d2a55';ctx.lineWidth=1.5;ctx.stroke();}}
 // A mark at turn 'face' sits where its circle best faces both the viewer and the Sun.
 const points=marks.map(({lat,turn})=>{let t=turn;if(t==='face'){let best=-9;for(let i=0;i<72;i++){const q=onRing(lat,TAU*i/72), sc=v3.dot(q,sun)+v3.dot(q,V);if(sc>best){best=sc;t=TAU*i/72;}}}
  const p=onRing(lat,t);return {at:P(p),front:front(p),lit:lit(p)};});
 return {share,points,tip:northTip};
}
// The north pole's direction for a tilt in degrees, leaning toward +x, the way it points all year.
const seasonAxis=deg=>{const t=deg*Math.PI/180;return [Math.sin(t),Math.cos(t),0];};
// Where Earth is on its orbit (f = 0 at the December solstice) as the direction from Earth to the Sun, and the
// Sun's declination there.
const seasonSunDir=f=>v3.unit([-Math.cos(f),0,Math.sin(f)]);
const seasonDec=(f,tilt)=>Math.asin(Math.sin(tilt*Math.PI/180)*-Math.cos(f))*180/Math.PI;
function seasonSun(ctx,x,y,r){
 const g=ctx.createRadialGradient(x,y,r*.9,x,y,r*1.9);g.addColorStop(0,'rgba(255,200,70,.45)');g.addColorStop(1,'rgba(255,200,70,0)');
 ctx.fillStyle=g;ctx.fillRect(x-r*2,y-r*2,r*4,r*4);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle='#ffc23d';ctx.fill();
}
// The Eiffel Tower in silhouette, from its real proportions: 330 m tall on a 125 m base, platforms at 58, 116 and
// 276 m, concave legs, the great arch between the legs, the opening below the second platform and a faint lattice.
function eiffelTower(ctx,x,gy,H){
 const prof=[[0,.19],[.06,.155],[.12,.128],[.175,.106],[.26,.082],[.35,.062],[.46,.046],[.6,.033],[.74,.024],[.835,.019],[.9,.011],[.96,.006]];
 const L=prof.map(([f,hw])=>[x-hw*H,gy-f*H]), Rr=prof.map(([f,hw])=>[x+hw*H,gy-f*H]).reverse();
 const outline=()=>{ctx.moveTo(L[0][0],L[0][1]);
  for(let i=1;i<L.length-1;i++){const mx=(L[i][0]+L[i+1][0])/2, my=(L[i][1]+L[i+1][1])/2;ctx.quadraticCurveTo(L[i][0],L[i][1],mx,my);}
  ctx.lineTo(L.at(-1)[0],L.at(-1)[1]);ctx.lineTo(Rr[0][0],Rr[0][1]);
  for(let i=1;i<Rr.length-1;i++){const mx=(Rr[i][0]+Rr[i+1][0])/2, my=(Rr[i][1]+Rr[i+1][1])/2;ctx.quadraticCurveTo(Rr[i][0],Rr[i][1],mx,my);}
  ctx.lineTo(Rr.at(-1)[0],Rr.at(-1)[1]);ctx.closePath();};
 const holes=()=>{
  // The great arch between the legs, up to just under the first platform.
  ctx.moveTo(x-.118*H,gy);ctx.bezierCurveTo(x-.112*H,gy-.1*H,x-.06*H,gy-.148*H,x,gy-.148*H);
  ctx.bezierCurveTo(x+.06*H,gy-.148*H,x+.112*H,gy-.1*H,x+.118*H,gy);ctx.closePath();
  // Between the first and second platforms the legs lean in and leave a tall pointed opening.
  ctx.moveTo(x-.068*H,gy-.195*H);ctx.quadraticCurveTo(x-.03*H,gy-.27*H,x,gy-.33*H);ctx.quadraticCurveTo(x+.03*H,gy-.27*H,x+.068*H,gy-.195*H);ctx.closePath();};
 ctx.save();ctx.beginPath();outline();holes();ctx.fillStyle='#3a3f4b';ctx.fill('evenodd');
 // A faint criss-cross lattice of ironwork, inside the silhouette.
 ctx.clip('evenodd');ctx.strokeStyle='rgba(255,255,255,.13)';ctx.lineWidth=Math.max(.6,H*.006);
 const step=H*.045;for(let k=-12;k<=12;k++){trace(ctx,[[x+k*step-H*.3,gy],[x+k*step+H*.3,gy-H]]);ctx.stroke();trace(ctx,[[x+k*step+H*.3,gy],[x+k*step-H*.3,gy-H]]);ctx.stroke();}
 ctx.restore();
 // The three platforms, a little wider than the tower, and the mast on top.
 ctx.fillStyle='#2c3039';
 for(const [f,hw,t] of [[.175,.122,.026],[.35,.074,.018],[.835,.03,.014]])ctx.fillRect(x-hw*H,gy-f*H-t*H*.5,hw*2*H,t*H);
 trace(ctx,[[x,gy-.96*H],[x,gy-H]]);ctx.strokeStyle='#2c3039';ctx.lineWidth=Math.max(1.2,H*.008);ctx.stroke();
}
// After playback, dragging the tip of Earth's axis tilts it, and dragging Earth moves it around its orbit, which sets
// the time of year.
const SEASONS_TOUCH={hint:'drag Earth round and watch Paris’s daylight, then stand the axis upright by its knob.',
 grab(w,h,spec,st,x,y){const g=SEASONS.geo;if(!g||!g.live)return null;
  if(g.tip&&Math.hypot(x-g.tip[0],y-g.tip[1])<20)return {kind:'tilt',cursor:'grab'};
  return Math.hypot(x-g.ex,y-g.ey)<g.er+18?{kind:'orbit',cursor:'grab'}:null;},
 move(w,h,spec,st,x,y,hd){const g=SEASONS.geo;if(!g)return null;
  // The axis is drawn as (sin t, cos t times cos view) from Earth's centre, so the pointer gives the tilt t back.
  if(hd?.kind==='tilt'){const t=Math.atan2(x-g.ex,Math.max(1e-6,(g.ey-y)/Math.cos(g.view)))*180/Math.PI;return {mass:clamp(t/Physics.seasonTilt)};}
  const f=(Math.atan2(-(y-g.cy)/g.ry,(x-g.cx)/g.rx)+TAU)%TAU;return {distance:1+1.5*f/TAU};}};
// The seasons picture's moment as plain values, shared by drawSeasons and by other renderers through IntuitionBench:
// the stage and its clock, Earth's place on its orbit (f = 0 at the December solstice), the axis tilt, and for the
// noon chapters how far the noon Sun has gone from its June height to its December one.
function seasonsPlan(spec,st){
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1;
 const stage=preview?2:Math.min(st.live?last:st.stage,last), since=preview?99:Math.max(0,st.since), ch=st.chapters?.[stage];
 const at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4*i, T=Physics.seasonTilt;
 const live=!!st.live&&!preview;
 let f=null, tilt=T;
 if(live){f=((clamp(st.distance??1,1,2.5)-1)/1.5)*TAU;tilt=T*clamp(st.mass??1);}
 else if(stage===0)f=SEASON_AT.june+smooth((since-.6)/Math.max(1,at(2)+.6))*(Math.PI+.22);
 // With no tilt, Earth waits in June while Paris goes round its circle, then goes on to December with the third
 // sentence.
 else if(stage===1){tilt=0;f=SEASON_AT.june+smooth((since-at(2)+.2)/3)*Math.PI;}
 // Chapter 3 opens in June, where the axis tilts to 23 degrees; with the third sentence Earth goes on to December.
 else if(stage===2){tilt=preview?T:T*smooth((since-.8)/2.4);f=preview?SEASON_AT.june:SEASON_AT.june+smooth((since-at(2)+.2)/3)*Math.PI;}
 // Earth goes from June to December, and on to its nearest point in early January with the third sentence.
 else if(stage===5)f=SEASON_AT.june+smooth((since-.4)/2)*Math.PI+smooth((since-at(2)+.2)/1.2)*SEASON_AT.january;
 const turn=stage===3?smooth((since-at(2)+.3)/1.6):stage===4?smooth((since-at(1)+.2)/1.8):0;
 return {preview,last,stage,since,at,live,tilt,f,turn};
}
// The orbit pictures' layout for a stage. Tall stages stack the orbit above the close-up of Paris's day; wider ones keep
// the close-up at the bottom left and the orbit to its right. Earth, its axis and the Sun are sized so that Earth, its
// axis and the knob on it stay inside the field and clear of the Sun all the way round: the orbit is seen from lower
// down on short stages, and Earth and the Sun shrink when even that is not enough.
function seasonLayout(w,h,small,inset){
 const fx=w*.03, fy=h*.04, fw=w*.94, fh=h*.92, stacked=small||h/w>.62;
 const R=stacked?Math.min(52,h*.1,w*.14):Math.min(62,Math.max(34,Math.min(h*.12,(fh-28)/3.05)));
 const box=stacked?[w/2-R*1.55,fy+fh-R*3.05-8,R*3.1,R*3.05]:[fx+14,fy+fh-R*3.05-12,R*3.1,R*3.05];
 const area=stacked&&!inset?[fx,fy,fx+fw,fy+fh]:stacked?[fx,fy,fx+fw,box[1]-8]:[box[0]+box[2]+14,fy,fx+fw,fy+fh];
 const cx=(area[0]+area[2])/2, cy=(area[1]+area[3])/2+4, full=stacked?.2:.38;
 let er=small?24:32, sr=Math.min(w,h)*(small?.075:.085), rx=20, ry=10, view=.3;
 const rod=()=>er*Math.max(1,2.1*Math.cos(view));
 for(let n=0;n<14;n++){
  rx=Math.max(20,Math.min(w*(stacked?.36:.25),(area[2]-area[0])/2-er-10));
  const most=Math.min(h*full,rx*.7);ry=most;
  for(let k=0;k<6;k++){view=Math.asin(clamp(ry/rx,.02,.95));ry=Math.min(most,cy-area[1]-rod()-20,area[3]-cy-rod()-10);}
  view=Math.asin(clamp(ry/rx,.02,.95));
  if(ry>=rod()+18+sr*1.15)break;
  er*=.9;sr*=.93;
 }
 ry=Math.max(ry,10);view=Math.asin(clamp(ry/rx,.02,.95));
 return {fx,fy,fw,fh,stacked,R,box,ix:box[0]+R*1.55,iy:box[1]+R*1.5,cx,cy,rx,ry,view,er,sr};
}
function drawSeasons(ctx,w,h,spec,st){
 const P=Physics, small=w<520, plan=seasonsPlan(spec,st), {preview,stage,since,at}=plan;
 const labels=st.labels, size=small?11:13;
 const T=P.seasonTilt, lat=P.seasonLat, eJ=P.noonSun(lat,T), eD=P.noonSun(lat,-T);
 const ink='rgba(20,23,28,.82)', white='#ffffff';
 // Earth as a ball lit by the Sun, its axis a rod that keeps its direction in space all year.
 const globeAt=(f,ex,ey,er,view,o={})=>seasonGlobe(ctx,ex,ey,er,{sun:seasonSunDir(f),view,...o});
 if(stage===0||stage===1||stage===2||stage===5){
  // Space as one deep field, the Sun near the middle of the orbit and Earth's nearly round orbit seen from above at an
  // angle; chapters 2 and 3 and live play add a close-up of Paris's day.
  const live=plan.live, inset=live||stage===1||stage===2, L=seasonLayout(w,h,small,inset);
  const {fx,fy,fw,fh,cx,cy,rx,ry,view,sr,R,ix,iy}=L, ecc=.0167;
  ctx.fillStyle='#1f2b5c';ctx.beginPath();ctx.roundRect(fx,fy,fw,fh,18);ctx.fill();
  ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,TAU);ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.5;ctx.stroke();
  const pos=f=>[cx+rx*Math.cos(f),cy-ry*Math.sin(f)], sun=[cx+ecc*rx*Math.cos(SEASON_AT.january),cy-ecc*ry*Math.sin(SEASON_AT.january)];
  const tilt=plan.tilt, axis=seasonAxis(tilt), f=plan.f, rod=stage>0, er=stage===0&&!live?Math.max(8,L.er*.55):L.er;
  const [ex,ey]=pos(f), far=Math.sin(f)>.05, opts={axis,rod,north:rod&&(live?'wide':true),rodLength:2.1};
  // In chapters 2 and 3 Earth's June place stays drawn, faintly, once Earth has moved clear of it.
  const [gx,gy]=pos(SEASON_AT.june), ghost=(stage===1||stage===2)&&!live&&!preview&&since>=at(2)&&Math.hypot(ex-gx,ey-gy)>er*2.6;
  let gtip=null;
  if(ghost){ctx.globalAlpha=.4;gtip=globeAt(SEASON_AT.june,gx,gy,er,view,opts).tip;ctx.globalAlpha=1;}
  let earth=null;
  const marks=stage===5&&!live?[{lat:lat,turn:'face'},{lat:-30,turn:'face'}]:[];
  if(far)earth=globeAt(f,ex,ey,er,view,{...opts,marks});
  seasonSun(ctx,sun[0],sun[1],sr);
  if(!far)earth=globeAt(f,ex,ey,er,view,{...opts,marks});
  // After playback a knob on the north end of the axis shows that it can be grabbed and tilted, and small arrows on the
  // orbit either side of Earth show that Earth can be dragged along it.
  if(live&&earth?.tip){ctx.beginPath();ctx.arc(earth.tip[0],earth.tip[1],small?6:7,0,TAU);ctx.fillStyle='#ffffff';ctx.fill();ctx.strokeStyle='#1d2a55';ctx.lineWidth=2.5;ctx.stroke();
   for(const s of [-1,1]){let a=f;while(Math.hypot(pos(a)[0]-ex,pos(a)[1]-ey)<er*1.7&&Math.abs(a-f)<Math.PI)a+=s*.01;
    const [px,py]=pos(a), [qx,qy]=pos(a+s*.02), ang=Math.atan2(qy-py,qx-px), z=small?5:6;
    ctx.beginPath();ctx.moveTo(px+Math.cos(ang)*z,py+Math.sin(ang)*z);ctx.lineTo(px+Math.cos(ang+2.4)*z,py+Math.sin(ang+2.4)*z);ctx.lineTo(px+Math.cos(ang-2.4)*z,py+Math.sin(ang-2.4)*z);ctx.closePath();ctx.fillStyle='rgba(255,255,255,.75)';ctx.fill();}}
  SEASONS.geo={cx,cy,rx,ry,ex,ey,er,live,view,tip:earth?.tip};
  const month=seasonMonth(f);
  if(inset){
   // The globe at this time of year, with Paris riding its daily circle, gold where it is in sunlight, and the month.
   const dec=seasonDec(f,tilt), turn=live?(st.t||0)*1.4:since*1.3, [bx,by,bw,bh]=L.box;
   ctx.fillStyle='rgba(255,255,255,.08)';ctx.beginPath();ctx.roundRect(bx,by,bw,bh,14);ctx.fill();
   const close=seasonGlobe(ctx,ix,iy,R,{sun:seasonSunDir(f),axis,view:.62,ring:lat,dot:turn,behind:true,rodLength:1.3,marks:[{lat,turn}]});
   if(labels){text(ctx,month,bx+4,L.stacked?by+12:by-12,{size,weight:700,color:white});
    // The caption shrinks a little if it would run past the box.
    const cap=`Paris's daylight: ${Math.round(P.dayHours(lat,dec))} hours`;ctx.font=`700 ${size}px ${FONT}`;const fit=Math.min(size,Math.floor(size*R*2.9/ctx.measureText(cap).width));
    text(ctx,cap,ix,by+bh-(small?6:8),{align:'center',size:fit,weight:700,color:white});
    // Chapter 2 names the dot once, while the sentence says that each spin carries Paris round its circle.
    const d=close.points[0];if(stage===1&&!live&&since>=at(1)&&since<at(2)-.2&&d.front)pill(ctx,'Paris',d.at[0]+(small?20:24),d.at[1]-(small?12:14),{align:'center',size:size-1,weight:700,color:ink});}
  }
  if(!labels)return;
  // Labels go by what they name: each tries its spots in turn (below, above, right or left of the thing, then a row
  // further out and the corners), kept inside the field, and takes the first clear of the Sun, the globes and their
  // axes, the close-up and labels already placed, a size smaller if none is; a label for a dot gets a short line to it.
  const keep=[[sun[0]-sr*1.3,sun[1]-sr*1.3,sun[0]+sr*1.3,sun[1]+sr*1.3]];
  if(inset){const [bx,by,bw,bh]=L.box;keep.push([bx-4,by-(L.stacked?4:24),bx+bw+4,by+bh+4]);}
  const body=(x,y,r,tip)=>{const up=tip?Math.max(r,y-tip[1]):r, side=tip?Math.max(r,Math.abs(tip[0]-x)):r;
   keep.push([x-side-4,y-up-(tip?16:4),x+side+4,y+up+4]);return {up:up+(tip?16:4),down:up+4,side:side+4};};
  const tag=(s,x0,y0,c,order,from=null)=>{
   for(let z=size,last=false;;z-=2){last=z<=size-2;ctx.font=`700 ${z}px ${FONT}`;const tw=ctx.measureText(s).width+12, th=z*1.6;
    const at={below:[x0,y0+c.down+th/2+4],above:[x0,y0-c.up-th/2-4],right:[x0+c.side+tw/2+6,y0],left:[x0-c.side-tw/2-6,y0]};
    const spots=[...order.map(k=>at[k]),[x0,at.below[1]+th+4],[x0,at.above[1]-th-4],[at.right[0],at.below[1]],[at.left[0],at.below[1]],[at.right[0],at.above[1]],[at.left[0],at.above[1]]];
    const fit=([x,y])=>[clamp(x,fx+6+tw/2,fx+fw-6-tw/2),clamp(y,fy+6+th/2,fy+fh-6-th/2)];
    const free=([x,y])=>keep.every(([a,b,c2,d])=>x+tw/2<a||x-tw/2>c2||y+th/2<b||y-th/2>d);
    const pick=spots.map(fit).find(free);
    if(pick||last){const [px,py]=pick||fit(spots[0]);keep.push([px-tw/2,py-th/2,px+tw/2,py+th/2]);
     if(from){trace(ctx,[from,[clamp(from[0],px-tw/2,px+tw/2),clamp(from[1],py-th/2,py+th/2)]]);ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1.2;ctx.stroke();}
     pill(ctx,s,px,py,{align:'center',size:z,weight:700,color:ink});return;}}};
  const here=body(ex,ey,er,rod?earth?.tip:null), there=ghost?body(gx,gy,er,gtip):null;
  if(live){const deg=Math.round(tilt);tag(month,ex,ey,here,['below','above','right','left']);tag(deg===0?'no tilt':`tilted ${deg} degree${deg===1?'':'s'}`,ex,ey,here,['above','right','left','below']);return;}
  const onField=(s,x,y,o={})=>text(ctx,s,x,y,{size,weight:700,color:white,spacing:'1px',...o});
  if(stage===0){onField('Sun',sun[0],sun[1]+sr+20,{align:'center'});keep.push([sun[0]-24,sun[1]+sr+10,sun[0]+24,sun[1]+sr+30]);
   if(since<at(2))onField('Earth',ex,ey-er-10,{align:'center'});
   if(since>=at(2)-.2){const [jx,jy]=pos(SEASON_AT.january), [lx,ly]=pos(SEASON_AT.july), c={up:er+4,down:er+4,side:er+4};
    ctx.beginPath();ctx.arc(lx,ly,er,0,TAU);ctx.setLineDash([3,3]);ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
    keep.push([lx-er-4,ly-er-4,lx+er+4,ly+er+4]);
    tag('January: 147 million km',jx,jy,c,['right','below','above','left']);tag('July: 152 million km',lx,ly,c,['left','below','above','right']);}}
  // The axis's tag while Earth waits in June; once Earth has gone on to December, the two months.
  if((stage===1||stage===2)&&since<at(2)-.2){const t=stage===1?(since>=at(0)+.4?'imagine no tilt':''):(since>=at(0)+2?'tilted 23 degrees':'');
   if(t)tag(t,ex,ey,here,['above','right','left','below']);}
  if(ghost){tag('June',gx,gy,there,['below','above','left','right']);if(since>=at(2)+2.8)tag(month,ex,ey,here,['below','above','right','left']);}
  if(stage===5&&earth){const ready=since>=at(1)-.2, [paris,oz]=earth.points;
   if(ready){for(const m of [paris,oz]){ctx.beginPath();ctx.arc(m.at[0],m.at[1],4,0,TAU);ctx.fillStyle='#ffde59';ctx.fill();ctx.strokeStyle='#1d2a55';ctx.lineWidth=1.2;ctx.stroke();}
    // Each tag sits beside Earth at its dot's height (or above or below Earth), with a short line to the dot.
    const by=m=>({up:here.up+(m.at[1]-ey),down:here.down-(m.at[1]-ey),side:here.side});
    tag('Paris: winter',ex,paris.at[1],by(paris),['left','above','right','below'],paris.at);
    tag('Australia: summer',ex,oz.at[1],by(oz),['left','below','right','above'],oz.at);}
   if(since>=at(2)-.1)tag('nearest: 7% more than July',ex,ey,here,['below','above','right','left']);}
  return;
 }
 if(stage===3||stage===4){
  // Noon in Paris: one field of sky above one field of ground, the Sun on its height above the horizon.
  const gy=h*(small?.72:.76), turn=plan.turn;
  const e=eJ+(eD-eJ)*turn, rad=e*Math.PI/180, sky=['#7cc4ff','#aebfd6'], ground=['#4f9d57','#8a9a74'];
  const mix=(a,b)=>{const p=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)), A=p(a), B=p(b);return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*turn)).join(',')})`;};
  ctx.fillStyle=mix(...sky);ctx.fillRect(0,0,w,gy);ctx.fillStyle=mix(...ground);ctx.fillRect(0,gy,w,h-gy);
  const ox=w*(small?.2:.24), sr=Math.min(w,h)*(small?.06:.055);
  // The Eiffel Tower marks Paris.
  eiffelTower(ctx,ox,gy,h*(small?.24:.27));
  if(stage===3){
   const R=Math.min(w*(small?.62:.5),(gy-sr-20)/Math.sin(eJ*Math.PI/180)), sx=ox+R*Math.cos(rad), sy=gy-R*Math.sin(rad);
   // The first sentence imagines a Sun straight overhead, at 90 degrees: a faint Sun above the tower. The real noon Sun
   // comes in with the second sentence.
   const real=preview?1:smooth((since-at(1)+.3)/.6);
   if(real<1){const top=Math.max(sr+12,gy-R), a=1-real;ctx.globalAlpha=a;
    trace(ctx,[[ox,gy],[ox,top+sr+4]]);ctx.setLineDash([4,6]);ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(ox,top,sr,0,TAU);ctx.setLineDash([4,4]);ctx.strokeStyle='rgba(255,236,170,.95)';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
    if(labels)text(ctx,'90°',ox+sr+10,top,{size:size+2,weight:700,color:'#ffffff'});ctx.globalAlpha=1;}
   ctx.globalAlpha=real;
   trace(ctx,[[ox,gy],[sx,sy]]);ctx.setLineDash([6,6]);ctx.strokeStyle='rgba(255,236,170,.95)';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
   // A low Sun's angle gets a wider arc, so it still reads as an angle.
   const ar=(small?58:84)*(1+.8*clamp((40-e)/22));ctx.beginPath();ctx.moveTo(ox+ar,gy);ctx.arc(ox,gy,ar,0,-rad,true);ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.stroke();
   seasonSun(ctx,sx,sy,sr);
   if(labels&&real>.02){text(ctx,`${Math.round(e)}°`,ox+ar*1.2*Math.cos(rad/2)+6,Math.min(gy-14,gy-ar*1.2*Math.sin(rad/2)+5),{size:size+2,weight:700,color:'#ffffff'});
    pill(ctx,turn<.5?'June noon':'December noon',22,32,{align:'left',size,weight:700,color:ink});}
   ctx.globalAlpha=1;
   if(labels)pill(ctx,'Paris',ox,gy+(small?22:26),{align:'center',size,weight:700,color:ink});
  }else{
   // One beam of sunlight, the same width each time, and the patch of ground it lands on.
   const G=[w*(small?.5:.46),gy], Wb=small?34:52, F=Wb/Math.sin(rad), d=[-Math.cos(rad),Math.sin(rad)], n=[d[1],-d[0]];
   const Ls=Math.min((w-G[0]-sr*2.4)/Math.cos(rad),(gy-sr*2.4)/Math.sin(rad)), sun=[G[0]-Ls*d[0],G[1]-Ls*d[1]];
   const bright=Math.sin(rad)/Math.sin(eJ*Math.PI/180), edge=k=>{const t0=[sun[0]+n[0]*k,sun[1]+n[1]*k], t=(gy-t0[1])/d[1];return [t0,[t0[0]+d[0]*t,gy]];};
   const [a1,a2]=edge(Wb/2), [b1,b2]=edge(-Wb/2), p1=[Math.min(a2[0],b2[0]),gy];
   trace(ctx,[a1,a2,b2,b1]);ctx.closePath();ctx.fillStyle=`rgba(255,226,90,${.22+.43*bright})`;ctx.fill();
   seasonSun(ctx,sun[0],sun[1],sr);
   const F0=Wb/Math.sin(eJ*Math.PI/180), x0=G[0]-F0/2;
   if(turn>.02){ctx.setLineDash([5,4]);ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=2;ctx.strokeRect(x0,gy-3,F0,9);ctx.setLineDash([]);}
   ctx.fillStyle=`rgba(255,122,26,${.25+.7*bright})`;ctx.fillRect(p1[0],gy-3,F,9);
   if(labels){if(turn<.5)pill(ctx,'June patch',G[0],gy+(small?28:32),{align:'center',size,weight:700,color:ink});
    else{pill(ctx,'June patch',G[0],gy-(small?22:26),{align:'center',size,weight:600,color:ink});pill(ctx,'December patch',G[0],gy+(small?28:32),{align:'center',size,weight:700,color:ink});}
    if(turn>.9){const y=gy+(small?54:62);
     if(y+size<=h-4)pill(ctx,'covers 3 times the ground',G[0],y,{align:'center',size,weight:700,color:ink});
     else{ctx.font=`700 ${size}px ${FONT}`;const a=ctx.measureText('December patch').width/2, b=ctx.measureText('covers 3 times the ground').width/2;
      if(G[0]+a+2*b+22<=w-10)pill(ctx,'covers 3 times the ground',G[0]+a+b+22,gy+(small?28:32),{align:'center',size,weight:700,color:ink});
      else pill(ctx,'covers 3 times the ground',clamp(G[0],b+10,w-b-10),gy-(small?48:56),{align:'center',size,weight:700,color:ink});}}
    pill(ctx,'Paris',ox,gy+(small?22:26),{align:'center',size,weight:700,color:ink});}
  }
  return;
 }
}

// Why a passing siren drops in pitch, on a night street seen from above, its sound drawn as thin, faint rings of
// squeezed air. Chapters: an ambulance passing you, its note high, then sliding low, while its driver hears one steady
// note; time slowed right down, a parked siren's rings reaching you at its own 700 a second; a siren racing at half the
// speed of sound, each ring starting further along and spreading at the speed of sound, so the rings plainly bunch up
// ahead and spread out behind; a real ambulance at 108 km/h, where 767 a second arrive ahead and 644 behind; and why the
// note slides as it passes: only the part of its motion toward you counts. Numbers are Physics.dopplerHeard,
// passingNote and sirenCrests for a 700-hertz siren. One ring is drawn for every fifteen squeezes of the air, and the
// pictures run much slower than real time, keeping the true ratio of the siren's speed to the speed of sound.
const DOPPLER={geo:null,hold:null,offset:0,live:null};
const DOP={every:15,slow:60,side:7,top:171.5};
const dopplerSpeed=a=>DOP.top*clamp(a);
// What you hear at time t (seconds): a two-tone siren that alternates its high note with a low one a fourth below,
// each held 0.55 s. A moving siren shifts both by the same factor, so `heard` (its high note as it reaches you) sets both.
const sirenSound=(t,heard)=>Math.floor((t||0)/.55)%2?heard*.75:heard;
// After playback the viewer drags the ambulance along the road; it follows the finger smoothly, never faster than the
// slider's top speed.
const DOPPLER_TOUCH={hint:'drag the ambulance along the road and watch what you hear on the plot.',
 grab(w,h,spec,st,x,y){const g=DOPPLER.geo;if(!(g&&g.live&&Math.hypot(x-g.ax,y-g.ay)<g.reach))return null;DOPPLER.offset=(x-g.ax)/g.k;return {kind:'drive',cursor:'grab'};},
 move(w,h,spec,st,x,y){const g=DOPPLER.geo;if(!g)return null;DOPPLER.hold=(x-g.ox)/g.k-(DOPPLER.offset||0);return {};},
 release(){DOPPLER.hold=null;return {};}};
// The moment as plain values. The passing chapters (1 and 5) drive the ambulance past you, slowed so that it crosses the
// road you can see (span metres) during the chapter and passes you mid-chapter; the note you hear depends only on where
// it is. Chapters 2 and 4 run 60 times slower than real time, the siren parked and then driving at 108 km/h between its
// two listeners. Chapter 3 drives at half the speed of sound, slowed so it crosses most of the road you can see. Rings
// are already spreading when a driving chapter opens.
function dopplerPlan(spec,st,span=80){
 const preview=st.since===undefined, last=(st.chapters?.length||5)-1, stage=preview?2:Math.min(st.live?last:st.stage,last);
 const since=preview?9.5:Math.max(0,st.since), ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4*i;
 const live=!!st.live&&!preview, v=Physics.sirenSpeed;
 if(live)return {mode:'live',stage,since,at,live,preview};
 const dur=ch?ch.end-ch.start:18;
 if(stage===0||stage===4){const edge=span/2-6, t0=.3, pace=2*edge/Math.max(1,dur-.6), xAt=s=>-edge+pace*(s-t0);
  return {mode:'pass',stage,since,at,live,preview,v,x:xAt(since),xAt,t0,dur};}
 const fast=stage===2, vd=fast?Physics.soundSpeed/2:v, drive=stage>=2, start=stage===1?1:fast?-4:-3;
 const cross=span<60?.5:.7, slow=fast?vd*Math.max(1,dur)/(cross*span):DOP.slow, vs=vd/slow, x0=stage===1?-.18*span:fast?-.5*span:-vs*(dur/2-start);
 return {mode:'rings',stage,since,at,live,preview,v:drive?vd:0,x0,start,slow,x:x0+(drive?vs*(since-start):0)};
}
// An ambulance seen from above, 6 m long and 2.3 m wide, its siren on the light bar at (x, y), facing dir (1 is +x).
function dopAmbulance(ctx,x,y,k,dir=1){
 const L=6*k, W=2.3*k;ctx.save();ctx.translate(x,y);ctx.scale(dir,1);ctx.translate(-.6*k,0);
 ctx.fillStyle='#f2f4f7';ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(-L/2,-W/2,L,W,W*.24);ctx.fill();ctx.stroke();
 ctx.fillStyle='#d4383b';ctx.fillRect(-L/2+L*.05,-W/2+W*.1,L*.6,W*.12);ctx.fillRect(-L/2+L*.05,W/2-W*.22,L*.6,W*.12);
 ctx.fillStyle='#24324f';ctx.beginPath();ctx.roundRect(L/2-L*.21,-W*.38,L*.12,W*.76,W*.08);ctx.fill();
 const g=ctx.createRadialGradient(L*.1,0,0,L*.1,0,W*1.3);g.addColorStop(0,'rgba(80,150,255,.5)');g.addColorStop(1,'rgba(80,150,255,0)');
 ctx.fillStyle=g;ctx.fillRect(L*.1-W*1.3,-W*1.3,W*2.6,W*2.6);ctx.fillStyle='#4b86ff';ctx.fillRect(L*.07,-W*.36,L*.07,W*.72);
 ctx.restore();
}
// A person seen from above, shoulders and head, facing the road (up).
function dopPerson(ctx,x,y,s,coat){
 ctx.fillStyle=coat;ctx.beginPath();ctx.ellipse(x,y+s*.08,s*.5,s*.27,0,0,TAU);ctx.fill();
 ctx.fillStyle='#e7c19c';ctx.beginPath();ctx.arc(x,y,s*.2,0,TAU);ctx.fill();
 ctx.fillStyle='#3a2a22';ctx.beginPath();ctx.arc(x,y+s*.03,s*.2,0,Math.PI);ctx.fill();
}
// The note heard over time, in a box: time across, the note up (lo to hi crests a second), a dashed line at the
// siren's own note, and the heard note as a line ending in a dot.
function dopPlot(ctx,box,lo,hi,t0,t1,samples,{label,steady,size,small}){
 // The two lines' names sit in a key just above the box, where the curve never goes.
 const [x,y,bw,bh]=box, f0=Physics.sirenNote, px=t=>x+56+(t-t0)/(t1-t0)*(bw-70), py=f=>y+bh-14-clamp((f-lo)/(hi-lo))*(bh-28);
 ctx.fillStyle='rgba(9,13,27,.86)';ctx.beginPath();ctx.roundRect(x,y,bw,bh,10);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=1;ctx.stroke();
 text(ctx,'higher',x+12,y+16,{size:size-2,weight:700,color:'rgba(255,255,255,.8)'});text(ctx,'lower',x+12,y+bh-14,{size:size-2,weight:700,color:'rgba(255,255,255,.8)'});
 ctx.setLineDash([5,4]);trace(ctx,[[x+56,py(f0)],[x+bw-14,py(f0)]]);ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
 if(samples.length>1){trace(ctx,samples.map(([t,f])=>[px(t),py(f)]));ctx.strokeStyle='#ffd36b';ctx.lineWidth=small?2.5:3;ctx.lineJoin='round';ctx.stroke();}
 const end=samples.at(-1);if(end){ctx.beginPath();ctx.arc(px(end[0]),py(end[1]),small?4:5,0,TAU);ctx.fillStyle='#ffd36b';ctx.fill();}
 let kx=x+bw-4;const ky=y-12;ctx.font=`700 ${size}px ${FONT}`;
 if(label){const lw=ctx.measureText(label).width;kx-=lw;text(ctx,label,kx,ky,{size,weight:700,color:'#ffd36b'});trace(ctx,[[kx-24,ky],[kx-6,ky]]);ctx.strokeStyle='#ffd36b';ctx.lineWidth=3;ctx.stroke();kx-=40;}
 if(steady){const lw=ctx.measureText(steady).width;kx-=lw;text(ctx,steady,kx,ky,{size,weight:700,color:'rgba(255,255,255,.85)'});ctx.setLineDash([5,4]);trace(ctx,[[kx-26,ky],[kx-6,ky]]);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);}
}
// The live play: where the ambulance has been, as samples of time and place, so each ring keeps the place it started
// from when the ambulance speeds up, turns or is dragged.
function dopLive(st,span){
 const t=st.t||0, c=Physics.soundSpeed/DOP.slow, vmax=DOP.top/DOP.slow, edge=span/2-4;
 let L=DOPPLER.live;
 if(!L||t<L.t-.001){const x=clamp(DOPPLER.stillX??-span/4,-edge,edge);L=DOPPLER.live={t,x,dir:DOPPLER.stillX!==undefined?-1:1,path:[[t-12,x],[t,x]],notes:[],speed:0};}
 const dt=Math.min(.1,t-L.t), x0=L.x;
 if(DOPPLER.hold!==null){const want=clamp(DOPPLER.hold,-edge,edge), step=clamp((want-L.x)*(1-Math.exp(-dt*10)),-vmax*dt,vmax*dt);L.x+=step;if(dt>0&&Math.abs(step)/dt>.4)L.dir=Math.sign(step);}
 else{L.x+=L.dir*dopplerSpeed(st.mass)/DOP.slow*dt;if(L.x>edge){L.x=edge;L.dir=-1;}if(L.x<-edge){L.x=-edge;L.dir=1;}}
 if(dt>0)L.speed+=(Math.abs(L.x-x0)/dt*DOP.slow-L.speed)*(1-Math.exp(-dt*6));L.t=t;
 if(dt>0)L.path.push([t,L.x]);while(L.path.length>2&&L.path[1][0]<t-12)L.path.shift();
 const at=s=>{const p=L.path;if(s<=p[0][0])return p[0][1];for(let i=p.length-1;i>0;i--)if(p[i-1][0]<=s){const [ta,xa]=p[i-1], [tb,xb]=p[i];return tb>ta?xa+(xb-xa)*(s-ta)/(tb-ta):xb;}return p[0][1];};
 // The note you hear now: the squeeze that reaches you left when its distance to you equalled the speed of sound
 // times its age; its pitch comes from how fast the ambulance was closing on you then.
 let note=Physics.sirenNote;
 for(let i=L.path.length-1;i>0;i--){const [ta,xa]=L.path[i-1], g=c*(t-ta)-Math.hypot(xa,DOP.side);
  if(g>=0){const [tb,xb]=L.path[i], gb=c*(t-tb)-Math.hypot(xb,DOP.side), s=gb<g?ta+(tb-ta)*g/(g-gb):ta, xs=at(s), u=(at(Math.min(t,s+.08))-at(s-.08))/(Math.min(t,s+.08)-s+.08);
   note=Physics.sirenNote/(1-u*(-xs)/(Math.hypot(xs,DOP.side)*c));break;}}
 L.notes.push([t,note]);while(L.notes.length>2&&L.notes[0][0]<t-10)L.notes.shift();
 const period=DOP.every/Physics.sirenNote*DOP.slow, rings=[];
 for(let k=Math.floor(t/period);k>=0&&rings.length<60;k--){const tk=k*period, r=c*(t-tk);if(r>span*.75)break;if(tk<L.path[0][0])break;rings.push({x:at(tk),r});}
 return {L,rings,note,t};
}
function drawDoppler(ctx,w,h,spec,st){
 // After playback the picture holds still and silent on the last chapter's end (the note's whole drop on the plot), so
 // the takeaway is easy to read; it comes alive, driving and sounding, once the viewer drags the ambulance or moves the
 // speed slider.
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still){const c=st.chapters?.at(-1);st={...st,live:false,playing:false,stage:(st.chapters?.length||5)-1,since:c?c.end-c.start:18};DOPPLER.live=null;}
 const small=w<520, P=Physics, passView=!st.live&&st.since!==undefined&&(st.stage===0||st.stage===4);
 // Phones show 44 m of road where rings are drawn and 70 m in the passing chapters, so the ambulance starts further off.
 const span=small?(passView?70:44):80, plan=dopplerPlan(spec,st,span), labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)';
 const k=w/span, ox=w/2, oy=h*(small?.3:.4), X=m=>ox+m*k, Y=m=>oy+m*k, f0=P.sirenNote;
 // The street at night: a road 7 m wide along x, a pavement on each side, a few lamps on the far one.
 ctx.fillStyle='#0b1020';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#151b2c';ctx.fillRect(0,Y(-8.5),w,5*k);ctx.fillRect(0,Y(3.5),w,5*k);
 ctx.fillStyle='#1c2335';ctx.fillRect(0,Y(-3.5),w,7*k);
 for(const y of [-3.5,3.5]){trace(ctx,[[0,Y(y)],[w,Y(y)]]);ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=1.5;ctx.stroke();}
 ctx.setLineDash([2.5*k,2*k]);trace(ctx,[[0,Y(0)],[w,Y(0)]]);ctx.strokeStyle='rgba(255,255,255,.2)';ctx.lineWidth=Math.max(1.5,.15*k);ctx.stroke();ctx.setLineDash([]);
 for(const lx of [-30,-10,10,30]){if(Math.abs(lx)>span/2)continue;const g=ctx.createRadialGradient(X(lx),Y(-7),0,X(lx),Y(-7),5*k);
  g.addColorStop(0,'rgba(255,196,120,.22)');g.addColorStop(1,'rgba(255,196,120,0)');ctx.fillStyle=g;ctx.fillRect(X(lx)-5*k,Y(-7)-5*k,10*k,10*k);
  ctx.beginPath();ctx.arc(X(lx),Y(-7),Math.max(2,.3*k),0,TAU);ctx.fillStyle='rgba(255,214,150,.9)';ctx.fill();}
 DOPPLER.geo=null;
 const tagAt=(s,x,y)=>{ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+14;pill(ctx,s,clamp(x,half,w-half),y,{align:'center',size,weight:700,color:ink});};
 const people=Math.max(small?20:28,1.7*k), youAt=[X(0),Y(DOP.side)], you=s=>{dopPerson(ctx,youAt[0],youAt[1],people,'#e0833a');if(labels&&s)pill(ctx,'you',youAt[0],youAt[1]+(small?22:26),{align:'center',size,weight:700,color:ink});};
 // Rings of squeezed air, each centred where it started: thin and faint, gone well before the picture's ends, and
 // fading out with distance from the road (full within 8 m, gone by 14 m), so a few slow rings carry the idea near the
 // road and the rest of the picture stays still. With marks, each ring's two crossings of the road's centre line get a
 // short tick, so the gaps between rings ahead and behind can be compared at a glance.
 const rings=(list,reach,marks=false)=>{for(const {x,r} of list){if(r<=0||r>=reach)continue;const fade=Math.pow(1-r/reach,marks?1.1:1.4), a=.55*fade;
   const band=ctx.createLinearGradient(0,Y(-14),0,Y(14)), c=v=>`rgba(170,215,255,${v})`;band.addColorStop(0,c(0));band.addColorStop(6/28,c(a));band.addColorStop(22/28,c(a));band.addColorStop(1,c(0));
   ctx.beginPath();ctx.arc(X(x),Y(0),r*k,0,TAU);ctx.strokeStyle=band;ctx.lineWidth=small?1.2:1.5;ctx.stroke();
   if(marks)for(const e of [x-r,x+r]){trace(ctx,[[X(e),Y(-.9)],[X(e),Y(.9)]]);ctx.strokeStyle=`rgba(200,232,255,${.8*fade})`;ctx.lineWidth=small?1.5:2;ctx.stroke();}}};
 // The note plot sits top right on a wide screen and under the street on a phone.
 const by0=Math.max(h*.66,Y(DOP.side)+58), box=small?[w*.05,by0,w*.9,Math.max(40,Math.min(h*.28,h-by0-8))]:[w*.6,Math.min(h-Math.min(150,h*.28)-14,Y(8.5)+30),Math.min(380,w*.36),Math.min(150,h*.28)];
 if(plan.mode==='pass'){
  const {since,at,stage}=plan, x=plan.x, lo=620, hi=790;
  you(true);dopAmbulance(ctx,X(x),Y(0),k,1);
  const dist=Math.hypot(x,DOP.side), note=P.passingNote(f0,plan.v,DOP.side,x);
  if(st.playing&&Math.abs(x)<70)soundTone(sirenSound(st.t,note),clamp(14/dist));
  if(stage===4&&X(x)>-3*k&&X(x)<w+3*k){
   // The ambulance's motion along the road, and the part of it toward you: the line from it to you, with an arrow as
   // long as its speed toward you, pointing at you while it comes and away once it has passed.
   const sx=X(x), sy=Y(0), dx=youAt[0]-sx, dy=youAt[1]-sy, d=Math.hypot(dx,dy), cos=-x/Math.hypot(x,DOP.side), A=(small?46:70);
   trace(ctx,[[sx,sy],[youAt[0],youAt[1]]]);ctx.setLineDash([4,5]);ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
   // Its whole motion, faintly, along the road ahead of it.
   {const fx0=sx+3.4*k, fx1=Math.min(fx0+A,w-18);if(fx1-fx0>14){trace(ctx,[[fx0,sy],[fx1,sy]]);ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.moveTo(fx1+7,sy);ctx.lineTo(fx1-2,sy-5);ctx.lineTo(fx1-2,sy+5);ctx.closePath();ctx.fillStyle='rgba(255,255,255,.45)';ctx.fill();}}
   const ux=dx/d, uy=dy/d, s0=Math.min(d*.4,1.6*k), bx=sx+ux*s0*Math.sign(cos||1), by=sy+uy*s0*Math.sign(cos||1);
   let len=A*cos;{const room=ux*len>0?(w-18-bx)/(ux||1e-9):(18-bx)/(ux||-1e-9);if(Math.abs(len)>Math.abs(room))len=Math.sign(len)*Math.abs(room);}
   const ex=bx+ux*len, ey=by+uy*len;
   if(Math.abs(cos)>.04){trace(ctx,[[bx,by],[ex,ey]]);ctx.strokeStyle='rgba(20,23,40,.8)';ctx.lineWidth=(small?3:4)+3;ctx.lineCap='round';ctx.stroke();ctx.strokeStyle='#ffd36b';ctx.lineWidth=small?3:4;ctx.stroke();
    const s=Math.sign(cos), hx=ex, hy=ey, a=Math.atan2(uy*s,ux*s);ctx.beginPath();ctx.moveTo(hx+Math.cos(a)*9,hy+Math.sin(a)*9);ctx.lineTo(hx+Math.cos(a+2.5)*9,hy+Math.sin(a+2.5)*9);ctx.lineTo(hx+Math.cos(a-2.5)*9,hy+Math.sin(a-2.5)*9);ctx.closePath();ctx.fillStyle='#ffd36b';ctx.fill();
    // Its tag sits above the road, never between the ambulance and you: over the ambulance while it comes, and to its
    // left once it goes, clear of the arrow pointing away.
    if(labels&&sx>-20&&sx<w+20){const s=cos>0?'speed toward you':'speed away from you';ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;
     tagAt(s,cos>0?sx:sx-half,Y(-3.3)-(small?2:0));}}
  }
  if(still){DOPPLER.stillX=x;DOPPLER.geo={live:true,ax:X(x),ay:Y(0),reach:Math.max(34,3.6*k),ox,k};
   for(const sgn of [-1,1]){const ax=X(x)+sgn*(4.3*k+8), z=small?5:6;ctx.beginPath();ctx.moveTo(ax+sgn*z,Y(0));ctx.lineTo(ax-sgn*z*.6,Y(0)-z);ctx.lineTo(ax-sgn*z*.6,Y(0)+z);ctx.closePath();ctx.fillStyle='rgba(255,255,255,.8)';ctx.fill();}}
  const samples=[];for(let s=0;s<=since+1e-9;s+=.05)samples.push([s,P.passingNote(f0,plan.v,DOP.side,plan.xAt(s))]);
  dopPlot(ctx,box,lo,hi,0,Math.max(plan.dur,since),samples,{label:labels?'you hear':'',steady:labels?'siren plays':'',size,small});
  return;
 }
 if(plan.mode==='rings'){
  const {since,at,stage}=plan, tr=(since-plan.start)/plan.slow, list=P.sirenCrests(plan.v,DOP.every/f0,tr,plan.x0), reach=stage===3?span/2+4:stage===2?(span<60?.6:.45)*span:.4*span;
  rings(list,reach,stage>=2);dopAmbulance(ctx,X(plan.x),Y(0),k,1);
  // Where each ring started: small gold dots along the road behind the racing siren.
  if(stage===2)for(const {x,r} of list){if(r>=reach)continue;const fade=Math.pow(1-r/reach,.6);ctx.beginPath();ctx.arc(X(x),Y(0),Math.max(2.5,.2*k),0,TAU);ctx.fillStyle=`rgba(255,211,107,${.9*fade})`;ctx.fill();}
  const flash=(px,py,d)=>{const hit=list.find(c=>c.r>=d);if(!hit||hit.r>=reach)return;const age=(hit.r-d)/(P.soundSpeed/plan.slow), g=ctx.createRadialGradient(px,py,0,px,py,1.6*k+12);
   g.addColorStop(0,`rgba(175,236,255,${.35*Math.exp(-age/.25)})`);g.addColorStop(1,'rgba(175,236,255,0)');ctx.fillStyle=g;ctx.fillRect(px-60,py-60,120,120);};
  if(stage===1){you(since<at(2));
   // Your ear lights up as each ring reaches it.
   flash(youAt[0],youAt[1],Math.hypot(plan.x,DOP.side));
   if(labels&&since>=at(1))tagAt('high note: 700 a second',X(plan.x),Y(-3.3));
   if(labels&&since>=at(2))tagAt('you count 700 a second',youAt[0],youAt[1]+(small?22:26));}
  if(stage===2&&labels){
   if(since>=at(1)){tagAt('sound: 1,235 km/h',w/2,Math.max(size+10,Y(-11)));tagAt(`${Math.round(plan.v*3.6)} km/h`,X(plan.x),Y(-3.3));}
   // The two tags go either side of the ambulance; on a narrow stage where they would meet, 'spread out' moves above the road.
   if(since>=at(2)){ctx.font=`700 ${size}px ${FONT}`;const a=ctx.measureText('bunched up').width/2+14, b=ctx.measureText('spread out').width/2+14;
    // Both sit just below the ambulance's lane, low enough to clear it even when the edge of the picture pushes them in.
    // 'spread out' goes under the widest gap between the rings' crossings behind the siren, not under the start points.
    const backs=list.filter(c=>c.r>0&&c.r<reach&&c.x-c.r<plan.x-3.6).map(c=>c.x-c.r).sort((p,q)=>q-p);let gx=X(plan.x)-(small?70:140);
    if(backs.length>2)gx=X((backs[1]+backs[2])/2);else if(backs.length>1)gx=X((backs[0]+backs[1])/2);
    const bx=clamp(X(plan.x)+(small?70:130),a,w-a), sx=clamp(gx,b,w-b), apart=bx-sx>=a+b-10, ty=Math.max(Y(2.4),Y(1.15)+size*.75+6);
    tagAt('bunched up',bx,ty);tagAt('spread out',sx,apart?ty:Y(-2.4));}}
  if(stage===3){const ahead=span/2-(small?2.5:5), behind=-ahead;
   for(const px of [ahead,behind]){const near=list.find(c=>c.r>=Math.abs(px-c.x));if(px>0||since>=at(2))flash(X(px),Y(0),near?Math.abs(px-near.x):1e9);dopPerson(ctx,X(px),Y(0),people,px>0?'#e0833a':'#7aa6d6');}
   if(labels){tagAt('108 km/h',X(plan.x),Y(-3.3));
    // Each count sits under its listener, kept inside the picture.
    const under=(s,px)=>{ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(X(px),half,w-half),Y(3.8),{align:'center',size,weight:700,color:ink});};
    // The two listeners are named from the start; each count replaces its name with its sentence.
    under(since>=at(1)?`you count ${Math.round(P.dopplerHeard(f0,plan.v,0))} a second`:'you',ahead);
    under(since>=at(2)?`behind: ${Math.round(P.dopplerHeard(f0,plan.v,Math.PI))} a second`:'behind',behind);}}
  return;
 }
 // Live play: the ambulance drives back and forth at the chosen speed, or follows the viewer's finger.
 const {L,rings:list,note,t}=dopLive(st,span);
 rings(list,.45*span);you(true);dopAmbulance(ctx,X(L.x),Y(0),k,L.dir);
 if(DOPPLER.hold!==null){ctx.globalAlpha=.3;dopAmbulance(ctx,X(clamp(DOPPLER.hold,-span/2+4,span/2-4)),Y(0),k,L.dir);ctx.globalAlpha=1;}
 for(const sgn of [-1,1]){const ax=X(L.x)+sgn*(4.3*k+8), z=small?5:6;ctx.beginPath();ctx.moveTo(ax+sgn*z,Y(0));ctx.lineTo(ax-sgn*z*.6,Y(0)-z);ctx.lineTo(ax-sgn*z*.6,Y(0)+z);ctx.closePath();ctx.fillStyle='rgba(255,255,255,.8)';ctx.fill();}
 DOPPLER.geo={live:true,ax:X(L.x),ay:Y(0),reach:Math.max(34,3.6*k),ox,k};
 const dist=Math.hypot(L.x,DOP.side);soundTone(sirenSound(st.t,note),clamp(14/dist));
 // The plot's range covers the chosen speed's two notes and every note now on the plot, so nothing is drawn flat on
 // its edges.
 const vr=Math.max(30,dopplerSpeed(st.mass));let nlo=f0*P.soundSpeed/(P.soundSpeed+vr), nhi=f0*P.soundSpeed/(P.soundSpeed-vr);
 for(const [,f] of L.notes){nlo=Math.min(nlo,f);nhi=Math.max(nhi,f);}
 const lo=nlo*.985, hi=nhi*1.015;
 dopPlot(ctx,box,lo,hi,t-10,t,L.notes,{label:labels?'you hear':'',steady:labels?'siren plays':'',size,small});
 if(labels)tagAt(`${DOPPLER.hold===null?Math.round(dopplerSpeed(st.mass)*3.6):Math.round(L.speed*3.6/5)*5} km/h`,X(L.x),Y(-3.3));
}

// How a radio signal carries a voice. A station pushes the electrons in its mast up and down at its rhythm; as they move,
// their push on charges far away changes, and the change spreads outward at the speed of light: the radio wave, drawn
// as soft bands of push through the air (teal up, violet down) and as arrows along the ground that show which way, and
// how hard, it would push an electron at that spot. Chapter 5 compares how it fades with an electron's steady push, and chapter 6 shows the whole
// Earth, where charged air high above bends radio waves back down. Where the wave reaches a car's antenna it pushes that
// antenna's electrons up and down in step. Chapter 8 adds two more stations and the radio's tuner, drawn as a swing that
// builds up only when pushed at its own rhythm; chapter 9 has the station change how hard it pushes in time with a voice
// (AM). The pictures run 1.6 million times slower than real time (chapter 6 about 200 times), so one push of a station
// at 1,000 kHz takes 1.6 s, and the mast stands between a quarter and five-eighths of a wave tall, as real masts do.
const RAD={period:1.6,stations:[700,1000,1300],
 // Each station's broadcast (recordings in audio/, all public domain) and where in it to start, in seconds: 1000 is
 // Roosevelt's first fireside chat (12 March 1933), 1300 the WWV time station as heard off the air on shortwave.
 clips:{1000:['fdr',0],1300:['wwv',0],700:['wwv',35]},
 // The NBC chimes that open chapter 1, in seconds, and where the voice chapter picks up the talk.
 chimes:2.7, talk:22};
const RADIO={geo:null,hold:null,offset:0,live:null};
// The guide's chapters, in order.
const RS={intro:0,mast:1,ripple:2,light:3,far:4,world:5,antenna:6,tuner:7,voice:8};
// A station's recording, as heard at time t (s) into the guide, at a loudness; the voice chapter plays a 1933 radio
// talk instead.
function radioPlay(station,t,gain){const [name,start]=RAD.clips[station];if(gain>.01)soundClip(name,gain,start+Math.max(0,t||0));}
// After playback the viewer drags the mast's electrons up and down; the transmitter's own pushes take over again,
// smoothly, when they let go.
const RADIO_TOUCH={hint:'drag the mast’s electrons up and down, and watch your car’s antenna.',
 grab(w,h,spec,st,x,y){const g=RADIO.geo;if(!(g&&g.live&&Math.abs(x-g.mx)<g.reach&&y>g.top-14&&y<g.base+6))return null;
  RADIO.offset=(g.y0-y)/g.unit-(RADIO.live?RADIO.live.y:0);return {kind:'wiggle',cursor:'grab'};},
 move(w,h,spec,st,x,y){const g=RADIO.geo;if(!g)return null;RADIO.hold=clamp((g.y0-y)/g.unit-(RADIO.offset||0),-1.6,1.6);return {};},
 release(){if(RADIO.live&&RADIO.hold!==null){RADIO.live.from=RADIO.hold;RADIO.live.rel=RADIO.live.t;}RADIO.hold=null;return {};}};
// Where everything sits: the ground, the mast (its height set from the wavelength), the car and its antenna, the row
// of arrows at the antenna's middle, and the panel that shows the inside of the radio.
function radioLayout(w,h){
 const small=w<520, gy=h*(h<330?.8:.84), mx=Math.max(small?40:56,w*(small?.12:.1));
 const carW=clamp(w*.17,78,150), cx=w-carW/2-Math.max(12,w*.05), wr=carW*.1, roof=gy-wr-carW*.31, ax=cx+carW*.22;
 // Phones fit at least 1.6 waves between the mast and the car, so one wave never spans the whole way.
 const D=ax-mx, lam=D/(small?clamp(D/170,1.6,2.1):clamp(D/330,1.15,2.1)), H=clamp(.6*lam,(small?.2:.3)*h,.56*h), La=clamp(H*.34,46,110), ya=roof-La/2;
 const Lmax=Math.max(10,Math.min(.85*(gy-8-ya),ya-14,.24*H+12,70));
 const pw=small?w-24:Math.min(340,Math.max(w*.38,290)), pb=small?Math.min(gy-H-34,roof-La-22):roof-La-22, ph=Math.max(56,Math.min(small?160:210,pb-12));
 return {small,gy,mx,H,top:gy-H,carW,cx,wr,roof,ax,La,ya,lam,Lmax,D,panel:[small?12:w-pw-14,Math.max(10,pb-ph),pw,ph]};
}
// The moment as plain values. Each chapter's source gives the mast electrons' displacement and the push the wave
// carries, as functions of time within the chapter (u); the push reaching a spot r from the mast left the mast r/c
// earlier. Steady pushes keep one rhythm across chapters (their phase follows the whole guide's clock).
function radioPlan(spec,st){
 const preview=st.since===undefined, last=(st.chapters?.length||9)-1;
 const stage=preview?RS.antenna:Math.min(st.live?last:st.stage,last), since=preview?6:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5.5*i, g0=ch?ch.start:0;
 const T=RAD.period, W=TAU/T, live=!!st.live&&!preview, ramp=x=>{x=clamp(x);return x*x*x*(x*(6*x-15)+10);}, h=.03;
 const steady=u=>Math.sin(W*(g0+u)), accel=y=>u=>-(y(u+h)-2*y(u)+y(u-h))/(h*h*W*W);
 let mast=steady, push=steady, others=0, env=null, bumps=[];
 if(stage===RS.mast){const s0=at(0)+1;mast=u=>ramp(u-s0)*steady(u);push=mast;}
 if(stage===RS.ripple){
  // Chapter 3: the electrons come to rest, then each single push (up and back) sends one ripple, which travels on by
  // itself while they rest; a second push follows a few seconds later. The push a far electron feels is opposite to the mast electrons' acceleration (for steady
  // pushes it follows their displacement), so the ripple is a strong push up with weaker pushes down either side.
  const sig=T/3.5, tc=Math.max(at(1)+.6+3*sig,at(2)-.4), bump=c=>u=>Math.exp(-(((u-c)/sig)**2)), b1=bump(tc), b2=bump(tc+4.2);bumps=[tc,tc+4.2];
  mast=u=>(u<1.2?(1-ramp(u/1.2))*steady(u):0)+1.4*(b1(u)+b2(u));push=accel(mast);}
 if(stage===RS.light){
  // Chapter 4: steady pushing starts again, and the wave's front travels out across the picture.
  const ts=at(0)+.3;mast=u=>ramp((u-ts)/2)*steady(u);push=accel(mast);}
 if(stage===RS.tuner)others=ramp((since-at(0))/1.5);
 if(stage===RS.voice){
  // The voice chapter: the strength follows a voice (Physics.amWave). Silence would be the steady push at 0.625 of the
  // strongest; the voice raises and lowers the strength around it, and is already on as the chapter opens.
  const voice=u=>.62*Math.sin(TAU*(g0+u)/9)+.38*Math.sin(TAU*(g0+u)/5.3+1.3);
  env=u=>(1+.6*voice(u))/1.6;mast=u=>Physics.amWave(g0+u,1/T,()=>voice(u),.6)/1.6;push=mast;}
 return {mode:live?'live':'story',stage,since,at,live,preview,g0,mast,push,others,env,bumps,T,W};
}
// The live play: the mast's electrons follow the viewer's finger, or the transmitter's steady pushes at the chosen
// strength, through a stiff spring; the push they send is opposite to their acceleration. Its history lets every spot
// feel the push that left the mast r/c earlier.
function radioLive(st,small){
 const t=st.t||0, T=RAD.period, W=TAU/T, k=small?9:14;
 let Lv=RADIO.live;
 if(!Lv||t<Lv.t-.001){const a0=clamp(st.mass), hist=[];for(let s=t-8;s<=t+1e-9;s+=.05)hist.push([s,a0*Math.sin(W*s)]);
  Lv=RADIO.live={t,y:a0*Math.sin(W*t),v:a0*W*Math.cos(W*t),hist,from:0,rel:null};}
 const dt=Math.min(.1,t-Lv.t), a=clamp(st.mass);
 for(let n=0;n<4&&dt>0;n++){const d=dt/4, s=Lv.t+d*(n+1);let want=a*Math.sin(W*s);
  if(RADIO.hold!==null){want=RADIO.hold;Lv.rel=null;}
  else if(Lv.rel!==null){const f=smooth((s-Lv.rel)/.6);want=Lv.from+(want-Lv.from)*f;if(f>=1)Lv.rel=null;}
  const acc=k*k*(want-Lv.y)-2*k*Lv.v;Lv.v+=acc*d;Lv.y+=Lv.v*d;Lv.hist.push([s,clamp(-acc/(W*W),-2.2,2.2)]);}
 Lv.t=t;
 let cut=0;while(cut<Lv.hist.length-2&&Lv.hist[cut+1][0]<t-8)cut++;if(cut)Lv.hist.splice(0,cut);
 const p=Lv.hist, pushAt=u=>{if(u<=p[0][0])return 0;if(u>=p[p.length-1][0])return p[p.length-1][1];
  let lo=0, hi=p.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(p[m][0]<=u)lo=m;else hi=m;}
  const [ta,a0]=p[lo], [tb,b0]=p[hi];return tb>ta?a0+(b0-a0)*(u-ta)/(tb-ta):b0;};
 return {Lv,pushAt};
}
// A guyed steel mast in red and white bands, which is the station's antenna, with its beacon on top.
function radioMast(ctx,x,base,H){
 const bw=clamp(H*.045,5,11), tw=bw*.45, top=base-H;
 ctx.strokeStyle='rgba(70,60,50,.22)';ctx.lineWidth=1;
 for(const f of [.42,.78])for(const s of [-1,1]){trace(ctx,[[x,base-H*f],[x+s*H*f*.5,base]]);ctx.stroke();}
 for(let i=0;i<7;i++){const y0=base-H*i/7, y1=base-H*(i+1)/7, w0=bw+(tw-bw)*i/7, w1=bw+(tw-bw)*(i+1)/7;
  ctx.beginPath();ctx.moveTo(x-w0/2,y0);ctx.lineTo(x+w0/2,y0);ctx.lineTo(x+w1/2,y1);ctx.lineTo(x-w1/2,y1);ctx.closePath();ctx.fillStyle=i%2?'#f7f3eb':'#cf6f5a';ctx.fill();}
 ctx.beginPath();ctx.moveTo(x-bw/2,base);ctx.lineTo(x-tw/2,top);ctx.lineTo(x+tw/2,top);ctx.lineTo(x+bw/2,base);ctx.closePath();ctx.strokeStyle='rgba(60,40,30,.35)';ctx.stroke();
 const g=ctx.createRadialGradient(x,top-3,0,x,top-3,9);g.addColorStop(0,'rgba(230,70,50,.28)');g.addColorStop(1,'rgba(230,70,50,0)');ctx.fillStyle=g;ctx.fillRect(x-9,top-12,18,18);
 ctx.beginPath();ctx.arc(x,top-2,2.6,0,TAU);ctx.fillStyle='#d9432f';ctx.fill();
}
// A car seen from the side, facing the station, its antenna rising from the back of the roof.
function radioCar(ctx,cx,gy,cw){
 const wr=cw*.1, by=gy-wr*.9, bh=cw*.17, ct=by-bh-cw*.15;
 ctx.fillStyle='rgba(60,40,20,.12)';ctx.beginPath();ctx.ellipse(cx,gy+1,cw*.52,wr*.35,0,0,TAU);ctx.fill();
 ctx.fillStyle='#c75c4a';ctx.beginPath();ctx.roundRect(cx-cw/2,by-bh,cw,bh,bh*.38);ctx.fill();
 ctx.beginPath();ctx.moveTo(cx-cw*.3,by-bh+1);ctx.lineTo(cx-cw*.15,ct);ctx.lineTo(cx+cw*.24,ct);ctx.lineTo(cx+cw*.37,by-bh+1);ctx.closePath();ctx.fill();
 ctx.fillStyle='#e4eef5';
 ctx.beginPath();ctx.moveTo(cx-cw*.25,by-bh);ctx.lineTo(cx-cw*.135,ct+cw*.025);ctx.lineTo(cx+cw*.02,ct+cw*.025);ctx.lineTo(cx+cw*.02,by-bh);ctx.closePath();ctx.fill();
 ctx.beginPath();ctx.moveTo(cx+cw*.06,by-bh);ctx.lineTo(cx+cw*.06,ct+cw*.025);ctx.lineTo(cx+cw*.225,ct+cw*.025);ctx.lineTo(cx+cw*.32,by-bh);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(255,240,200,.9)';ctx.fillRect(cx-cw/2+1,by-bh*.72,cw*.04,bh*.3);
 for(const wx of [cx-cw*.3,cx+cw*.3]){ctx.beginPath();ctx.arc(wx,gy-wr,wr,0,TAU);ctx.fillStyle='#2b2f36';ctx.fill();ctx.beginPath();ctx.arc(wx,gy-wr,wr*.45,0,TAU);ctx.fillStyle='#b9bec6';ctx.fill();}
}
// One push arrow: up for a push up, down for a push down, its length the push's strength.
function radioArrow(ctx,x,y,len,color,width){
 if(Math.abs(len)<1.2)return;
 const s=Math.sign(len), hs=Math.min(6,Math.abs(len)*.45), tip=y-len;
 trace(ctx,[[x,y],[x,tip+s*hs*.6]]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 ctx.beginPath();ctx.moveTo(x,tip);ctx.lineTo(x-hs*.75,tip+s*hs);ctx.lineTo(x+hs*.75,tip+s*hs);ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
// The whole Earth seen from space (chapter 6). A ray launched from the station 8 degrees above the ground would go on
// straight into space; charged air high up bends it back down, so it hops between that layer and the ground, about
// 2,150 km a hop (a ray that leaves grazing the ground goes up to 3,500 km). The layer is drawn 250 km up (the ionosphere
// spans about 50 to 1,000 km); the Earth, the layer's height and the hops keep their true proportions. A hop takes 1.5 s,
// about 200 times slower than real; the straight ray's signal runs at the same pace.
function radioWorld(ctx,w,h,plan,tag,small){
 const {since,at}=plan, RE=Physics.earthR, beta=8*Math.PI/180, hop=Physics.hopDistance(250e3,beta), a=hop/RE, n=3, span=n*a;
 const R=.86*w/(2*Math.sin(span/2)), cx=w/2, cy=Math.min(h*(small?.56:.4),h-28-R*(1-Math.cos(span/2)))+R, hl=250e3/RE*R, th0=-Math.PI/2-span/2;
 const P=(r,th)=>[cx+r*Math.cos(th),cy+r*Math.sin(th)], fade=(s0,d=.5)=>clamp((since-s0)/d), gold='#d98c06';
 // The Earth: a soft blue ball with a thin glow of air; the charged layer as a faint band.
 const g=ctx.createRadialGradient(cx,cy-R*.6,R*.2,cx,cy,R);g.addColorStop(0,'#b9d3e2');g.addColorStop(1,'#6d97b5');
 ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.fillStyle=g;ctx.fill();
 const air=ctx.createRadialGradient(cx,cy,R,cx,cy,R+hl*.7);air.addColorStop(0,'rgba(120,170,210,.35)');air.addColorStop(1,'rgba(120,170,210,0)');
 ctx.beginPath();ctx.arc(cx,cy,R+hl*.7,0,TAU);ctx.arc(cx,cy,R,0,TAU,true);ctx.fillStyle=air;ctx.fill();
 const layer=fade(at(1),.6);
 if(layer>0){ctx.beginPath();ctx.arc(cx,cy,R+hl,0,TAU);ctx.strokeStyle=`rgba(124,92,196,${.28*layer})`;ctx.lineWidth=Math.max(4,hl*.5);ctx.stroke();}
 // The station and a radio far away, standing on the Earth.
 const stand=(th,drawIt)=>{const [x,y]=P(R,th);ctx.save();ctx.translate(x,y);ctx.rotate(th+Math.PI/2);drawIt();ctx.restore();};
 const ms=clamp(R*.05,16,30);stand(th0,()=>radioMast(ctx,0,0,ms));
 const hs=clamp(R*.03,10,18), thL=th0+span;
 stand(thL,()=>{ctx.fillStyle='#e9dcc4';ctx.fillRect(-hs/2,-hs*.8,hs,hs*.8);ctx.fillStyle='#b05a46';ctx.beginPath();ctx.moveTo(-hs*.62,-hs*.8);ctx.lineTo(0,-hs*1.35);ctx.lineTo(hs*.62,-hs*.8);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(60,50,40,.55)';ctx.fillRect(-hs*.15,-hs*.45,hs*.3,hs*.45);});
 // The path: up to the layer and down again, hop after hop; the signal runs along it at one pace (px a second).
 const pts=[P(R,th0)];for(let k=0;k<n;k++){pts.push(P(R+hl,th0+(k+.5)*a));pts.push(P(R,th0+(k+1)*a));}
 const leg=Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1]), pace=2*leg/1.5;
 // Straight on: the first leg's direction, continued out past the picture's edge, where it would leave the Earth.
 const [sx,sy]=pts[0], dir=[(pts[1][0]-sx)/leg,(pts[1][1]-sy)/leg];
 let out=1e9;if(dir[0]>0)out=Math.min(out,(w-sx)/dir[0]);if(dir[0]<0)out=Math.min(out,-sx/dir[0]);if(dir[1]<0)out=Math.min(out,-sy/dir[1]);if(dir[1]>0)out=Math.min(out,(h-sy)/dir[1]);
 const k1=fade(at(0)+.3,.4), len=Math.min(out,pace*Math.max(0,since-at(0)-.3));
 if(k1>0){ctx.save();ctx.globalAlpha=k1*(since>=at(1)?.45:1);trace(ctx,[[sx,sy],[sx+dir[0]*len,sy+dir[1]*len]]);ctx.setLineDash([6,5]);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=1.8;ctx.stroke();ctx.setLineDash([]);
  if(len<out){ctx.beginPath();ctx.arc(sx+dir[0]*len,sy+dir[1]*len,4,0,TAU);ctx.fillStyle=gold;ctx.fill();}ctx.restore();}
 const q=clamp((since-(at(2)-1.6))/1.5,0,n);
 if(q>0){const segs=Math.floor(2*q), f=2*q-segs, trail=pts.slice(0,segs+1);
  if(segs<2*n){const [x0,y0]=pts[segs], [x1,y1]=pts[segs+1];trail.push([x0+(x1-x0)*f,y0+(y1-y0)*f]);}
  trace(ctx,trail);ctx.strokeStyle=gold;ctx.lineWidth=small?2.2:2.8;ctx.lineJoin='round';ctx.stroke();
  // Where the hops touch the ground, a small mark.
  for(let k=1;k<n;k++)if(2*q>=2*k){const [gx,gy]=pts[2*k], age=(q-k)*1.5;if(age<.7){ctx.beginPath();ctx.arc(gx,gy,(small?5:7)+age*26,0,TAU);ctx.strokeStyle=`rgba(217,140,6,${.6*(1-age/.7)})`;ctx.lineWidth=2;ctx.stroke();}
   ctx.beginPath();ctx.arc(gx,gy,small?3.5:4.5,0,TAU);ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=gold;ctx.stroke();}
  const end=trail.at(-1);if(q<n){ctx.beginPath();ctx.arc(end[0],end[1],small?4:5,0,TAU);ctx.fillStyle=gold;ctx.fill();}
  else{const [lx,ly]=P(R,thL), gl=ctx.createRadialGradient(lx,ly,0,lx,ly,hs*2.2);gl.addColorStop(0,'rgba(255,196,60,.55)');gl.addColorStop(1,'rgba(255,196,60,0)');ctx.fillStyle=gl;ctx.fillRect(lx-hs*2.2,ly-hs*2.2,hs*4.4,hs*4.4);}}
 // Words: 'into space' where the straight ray leaves the picture, nudged inside it.
 const [tx,ty]=P(R+ms+14,th0);tag('station',tx,ty-6);
 if(since<at(1)&&len>110){const ex=sx+dir[0]*len, ey=sy+dir[1]*len, done=len>=out-1;tag('into space',done?ex-dir[0]*60:ex+30,done?ey+22:ey-16);}
 if(layer>.5){const [lx,ly]=P(R+hl+(small?16:18),th0+1.5*a);tag('charged air',lx,ly);}
 if(since>=at(2)){const [hx,hy]=P(R-(small?20:24),th0+1.5*a);tag(`one hop: about ${(Math.round(hop/5e4)*50).toLocaleString('en-US')} km`,hx,hy);}
 if(q>=n-.02){const [lx,ly]=P(R-(small?28:26),thL-(small?.6:.3)*a);tag('a radio far away',lx,ly);}
}
function drawRadio(ctx,w,h,spec,st){
 // After playback the picture holds still on the last chapter's end, so it is easy to read; it comes alive once the
 // viewer drags the mast's electrons or moves the strength slider.
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still){const c=st.chapters?.at(-1);st={...st,live:false,playing:false,stage:(st.chapters?.length||9)-1,since:c?c.end-c.start:18};RADIO.live=null;}
 const Lo=radioLayout(w,h), {small,gy,mx,H,top,carW,cx,roof,ax,La,ya,lam,Lmax,panel}=Lo;
 const plan=radioPlan(spec,st), {stage,since,at,T,W}=plan, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)';
 // Distances are measured from the mast's foot, as the arcs are; the arrows sit at the antenna's middle height.
 const v=lam/T, A=r=>Math.min(1,.55*lam/Math.max(r,1)), dyRow=gy-ya, rOf=x=>Math.hypot(x-mx,dyRow), rCar=rOf(ax), xOf=r=>mx+Math.sqrt(Math.max(0,r*r-dyRow*dyRow));
 const teal='#0f766e', gold='#d98c06', blue='#2563eb';
 const fade=(s0,d=.5)=>plan.live?1:clamp((since-s0)/d);
 // While the panel inside the radio is the subject (chapters 8 and 9 from their second line), the scene outside dims.
 const dim=!plan.live&&(stage===RS.tuner||stage===RS.voice)?1-.62*fade(at(1),.8):1;
 const tag=(s,x,y,o={})=>{if(!labels)return;const z=o.size||size;ctx.font=`700 ${z}px ${FONT}`;const half=ctx.measureText(s).width/2+8, c=o.left?x+half-3:o.right?x-half+3:x;
  pill(ctx,s,clamp(c,half,w-half),clamp(y,z,h-z),{align:'center',size:z,weight:700,color:o.color||ink});};
 // Chapter 6 is the whole Earth, seen from space.
 // Its sound is a real shortwave signal from far away, the WWV time station heard off the air.
 if(!plan.live&&stage===RS.world){RADIO.geo=null;radioWorld(ctx,w,h,plan,tag,small);if(st.playing&&since>=at(1))soundClip('wwv',.75*fade(at(1),1),40+since-at(1));return;}
 // The ground: a far ridge, the land and a road.
 ctx.fillStyle='rgba(214,196,160,.35)';ctx.beginPath();ctx.moveTo(0,gy);for(let i=0;i<=24;i++){const x=w*i/24;ctx.lineTo(x,gy-h*(.035+.025*Math.sin(i*.9+1.2)+.015*Math.sin(i*2.3)));}ctx.lineTo(w,gy);ctx.closePath();ctx.fill();
 ctx.fillStyle='#e8dbc0';ctx.fillRect(0,gy,w,h-gy);ctx.fillStyle='#d8c6a2';ctx.fillRect(0,gy,w,clamp((h-gy)*.28,5,14));
 trace(ctx,[[0,gy],[w,gy]]);ctx.strokeStyle='rgba(120,95,60,.35)';ctx.lineWidth=1;ctx.stroke();
 // The push the wave carries to a spot r from the mast now, and the mast electrons' displacement now. In chapter 8
 // two far stations, far behind the scene, add their pushes, which reach the whole row at once; the sum is scaled so
 // the arrows keep their size.
 let field, mastY, pushR;
 if(plan.live){const L=radioLive(st,small);pushR=r=>L.pushAt((st.t||0)-r/v);field=r=>A(r)*pushR(r);mastY=L.Lv.y;}
 else{const o=plan.others, ph=r=>plan.g0+since-r/v;
  const far=o?o*.36*(Math.sin(.7*W*(plan.g0+since)+1.1)+Math.sin(1.3*W*(plan.g0+since)+2.3)):0;
  pushR=r=>plan.push(since-r/v);field=r=>(A(r)*pushR(r)+far)/(1+.72*o);mastY=plan.mast(since);}
 const showWave=plan.live?1:stage===RS.ripple?fade(at(1)):stage>=RS.light?1:0;
 const showArcs=(plan.live?1:stage===RS.ripple?fade(at(1)+1,1):stage>=RS.light?1:0)*(1-plan.others)*dim;
 // Two far-off stations stand small on the ridge while chapter 8 adds their pushes.
 if(plan.others>0){ctx.save();ctx.globalAlpha=.6*plan.others*dim;for(const [f,s] of [[.42,.2],[.68,.16]])radioMast(ctx,mx+f*(cx-carW*.6-mx),gy-h*.03,H*s);ctx.restore();}
 // The ripple in the field: soft bands of push spreading from the mast's foot, teal where the push is up and violet
 // where it is down, strongest along the ground, fading overhead (where a mast sends almost nothing) and with distance.
 // The row of arrows is a slice through them at the antenna's height.
 const Rmax=Math.hypot(w-mx,gy)*1.02;
 if(showArcs>0){const band=Math.max(3,lam/26), off=(((plan.live?(st.t||0):plan.g0+since)*v)%band+band)%band, top=plan.live?.26:.36;
  for(let r=off-band/2;r<Rmax;r+=band){if(r+band/2<=0)continue;const s=pushR(Math.max(r,0))*A(Math.max(r,1)), a0=top*showArcs*clamp(Math.abs(s))*clamp((Rmax-r)/(.1*Rmax));if(a0<.006)continue;
   const col=s>0?'15,118,110':'124,92,196';
   // Each ring in one piece, its strength varying smoothly around it (a conic gradient), so no seams or spokes show;
   // browsers without conic gradients get ring pieces that tile exactly.
   const ring=(p0,p1)=>{ctx.beginPath();ctx.arc(mx,gy,r+band/2,p0,p1);ctx.arc(mx,gy,Math.max(0,r-band/2),p1,p0,true);ctx.closePath();};
   if(ctx.createConicGradient){const g=ctx.createConicGradient(Math.PI,mx,gy);
    for(let j=0;j<=16;j++){const f=j/16, side=Math.cos(Math.PI*f);g.addColorStop(f/2,`rgba(${col},${a0*side*side})`);}g.addColorStop(1,`rgba(${col},${a0})`);
    ring(Math.PI,TAU);ctx.fillStyle=g;ctx.fill();}
   else for(let k=0;k<24;k++){const p0=Math.PI+Math.PI*k/24, p1=p0+Math.PI/24, side=Math.sin(Math.abs((p0+p1)/2-1.5*Math.PI));ring(p0,p1);ctx.fillStyle=`rgba(${col},${a0*side*side})`;ctx.fill();}}}
 // The mast, its transmitter hut and its electrons.
 radioMast(ctx,mx,gy,H);
 const hw=clamp(H*.14,16,34), hx=mx+clamp(H*.045,5,11)/2+5;
 ctx.fillStyle='#d9ccb4';ctx.fillRect(hx,gy-hw*.62,hw,hw*.62);ctx.fillStyle='#a8957a';ctx.beginPath();ctx.moveTo(hx-2,gy-hw*.62);ctx.lineTo(hx+hw/2,gy-hw*.9);ctx.lineTo(hx+hw+2,gy-hw*.62);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(60,50,40,.35)';ctx.fillRect(hx+hw*.38,gy-hw*.32,hw*.24,hw*.32);
 const showMastE=plan.live?1:stage===RS.mast?fade(at(0),.6):stage>=RS.ripple?1:0, Ne=clamp(Math.round(H/26),5,9), re=clamp(H/45,small?3.5:3.2,5.5), sp=H*.76/(Ne-1), dm=.36*sp;
 // Chapter 7 follows one crest, sent as its second line starts, from the mast to the car, and fades once it has passed
 // the car.
 let crest=null;
 if(!plan.live&&stage===RS.antenna){const n=Math.round((plan.g0+at(1))/T-.25), u=(n+.25)*T-plan.g0, r=(since-u)*v, arrive=u+rCar/v;
  if(r>=0&&since>=at(1)-.3){const a=since<=arrive?fade(at(1)-.3,.4):1-clamp((since-arrive)/.8);if(a>0)crest={r,a};}}
 // Each electron's resting place: a faint ring it rocks about, so it plainly stays in the metal.
 const home=(x,y,r,a)=>{if(a<=.02)return;ctx.beginPath();ctx.arc(x,y,r*1.35,0,TAU);ctx.strokeStyle=`rgba(37,99,235,${.4*a})`;ctx.lineWidth=1.2;ctx.stroke();};
 if(showMastE>0){const dy=dm*clamp(mastY,-1.6,1.6), al=showMastE*dim;
  for(let i=0;i<Ne;i++)home(mx,gy-H*.1-i*sp,re,al);
  for(let i=0;i<Ne;i++){const y=gy-H*.1-i*sp-dy;if(al<.999){ctx.beginPath();ctx.arc(mx,y,re,0,TAU);ctx.fillStyle=`rgba(249,244,234,${clamp(2.5*al)})`;ctx.fill();}sphere(ctx,mx,y,re,blue,al);}}
 // The row of push arrows along the ground, right past the car; over the car a push down stops short of its roof.
 const step=clamp(lam/11,9,18), x0=ax-Math.floor((ax-(mx+Math.max(18,.2*lam)))/step)*step, carL=cx-carW*.55, carR=cx+carW*.55, room=roof-3-ya, ease=plan.live?.6:.2;
 if(showWave>0){ctx.save();ctx.globalAlpha=dim;
  const xc=crest?xOf(crest.r):-1e9;
  for(let x=x0;x<=w-8;x+=step){if(Math.abs(x-ax)<5||Math.abs(x-xc)<8)continue;const f=field(rOf(x));
   let len=Lmax*(Math.abs(f)<=.8?f:Math.sign(f)*(.8+.2*Math.tanh((Math.abs(f)-.8)/ease)))*showWave;if(x>carL&&x<carR&&len<-room)len=-room;
   ctx.beginPath();ctx.arc(x,ya,1.1,0,TAU);ctx.fillStyle=`rgba(15,118,110,${.22*showWave})`;ctx.fill();radioArrow(ctx,x,ya,len,len>=0?`rgba(15,118,110,${.85*showWave})`:`rgba(110,78,182,${.85*showWave})`,small?1.6:2);}
  ctx.restore();}
 if(crest){const xc=xOf(crest.r), len=Lmax*A(crest.r);if(xc<=w-6){ctx.save();ctx.globalAlpha=crest.a;ctx.fillStyle='rgba(217,140,6,.16)';ctx.beginPath();ctx.roundRect(xc-7,ya-len-6,14,len+12,7);ctx.fill();
  radioArrow(ctx,xc,ya,len,gold,small?3:3.6);ctx.restore();}}
 // Why it carries so far (chapter 5): how strong each push is along the row, for the steady push of electrons that
 // sit still (a quarter as strong twice as far; grey, dashed) and for the ripple (half as strong; gold, through the
 // arrows' tips), equal near the mast.
 if(!plan.live&&stage===RS.far){const r1=.55*lam, curve=(f,col,dash,k)=>{if(k<=0)return;const runs=[[]];for(let x=x0;x<=ax-12;x+=3){if(rOf(x)<r1)continue;runs.at(-1).push([x,ya-Lmax*f(rOf(x))]);}
   ctx.save();ctx.globalAlpha=k;ctx.setLineDash(dash);ctx.strokeStyle=col;ctx.lineWidth=2.2;for(const pts of runs)if(pts.length>1){trace(ctx,pts);ctx.stroke();}ctx.restore();};
  curve(r=>Physics.steadyPush(r,r1),'rgba(90,80,70,.8)',[6,5],fade(at(0)+.2,.8));curve(r=>Physics.ripplePush(r,r1),gold,[],fade(at(1)+.2,.8));}
 // The car, its antenna and the antenna's electrons, which follow the push where they are: weaker than at the mast.
 radioCar(ctx,cx,gy,carW);
 trace(ctx,[[ax,roof+1],[ax,roof-La]]);ctx.strokeStyle='#8a929c';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(ax,roof-La,2.4,0,TAU);ctx.fillStyle='#8a929c';ctx.fill();
 const showCarE=plan.live?1:stage===RS.ripple?fade(at(0)+.4,.6):stage>=RS.light?1:0, Nc=clamp(Math.round(La/24),3,4), spc=La*.8/(Nc-1), dc=.36*spc;
 if(showCarE>0){const dy=dc*clamp(field(rCar)*2,-1.6,1.6);
  for(let i=0;i<Nc;i++)home(ax,roof-La*.1-i*spc,re*.9,showCarE);
  for(let i=0;i<Nc;i++)sphere(ctx,ax,roof-La*.1-i*spc-dy,re*.9,blue,showCarE);}
 // The panel inside the radio: the tuner as a swing and the dial (chapter 8), then the push the antenna feels and the
 // speaker (chapter 9). A dashed line ties it to the car's windscreen.
 const [px,py,pw,ph]=panel, showPanel=plan.live?0:stage===RS.tuner?fade(at(0),.6):stage===RS.voice?1:0;
 let tuned=null;
 if(showPanel>0){
  ctx.save();ctx.globalAlpha=showPanel;ctx.fillStyle='rgba(255,255,255,.92)';ctx.beginPath();ctx.roundRect(px,py,pw,ph,12);ctx.fill();ctx.strokeStyle='rgba(20,23,28,.14)';ctx.lineWidth=1;ctx.stroke();
  trace(ctx,[[clamp(cx-carW*.35,px+16,px+pw-16),py+ph],[cx-carW*.1,roof+carW*.05]]);ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.stroke();ctx.setLineDash([]);ctx.restore();
  const tsz=small?11:12;
  if(stage===RS.tuner){
   const s2=at(1), s3=at(2)+.2, dialAt=s=>s<s3?1300:1300-300*smooth((s-s3)/2.4), dial=dialAt(since), uCar=since-rCar/v;
   // Each station's share of the swing builds up and dies down over a few seconds as the dial moves.
   const rho=RAD.stations.map(f=>{let r=0;for(let s=s2;s<=since;s+=.05)r+=(Physics.tunedResponse(f,dialAt(s))-r)*(1-Math.exp(-.05/2.5));return r;});
   // The swing hangs at the panel's left; its rope is short enough that the seat stays inside at its widest swing.
   const sw=Math.min(ph*1.1,pw*.38), pivotX=px+12+sw/2, pivotY=py+28, rmax=Math.max(12,Math.min(ph-28-14,(sw/2-11)/.45)), rope=rmax*(1000/dial)**2;
   const theta=.42*RAD.stations.reduce((s,f,i)=>s+rho[i]*Math.sin(W*(f/1000)*(plan.g0+uCar)+[1.1,0,2.3][i]),0);
   ctx.save();ctx.beginPath();ctx.roundRect(px,py,pw,ph,12);ctx.clip();ctx.globalAlpha=showPanel;
   trace(ctx,[[pivotX-sw*.3,pivotY],[pivotX+sw*.3,pivotY]]);ctx.strokeStyle='rgba(60,50,40,.7)';ctx.lineWidth=3;ctx.lineCap='round';ctx.stroke();ctx.lineCap='butt';
   const sx=pivotX+rope*Math.sin(theta), sy=pivotY+rope*Math.cos(theta);
   for(const o of [-5,5]){trace(ctx,[[pivotX+o,pivotY],[sx+o*Math.cos(theta),sy-o*Math.sin(theta)]]);ctx.strokeStyle='rgba(60,50,40,.6)';ctx.lineWidth=1.2;ctx.stroke();}
   ctx.translate(sx,sy);ctx.rotate(-theta);ctx.fillStyle='#b45309';ctx.beginPath();ctx.roundRect(-11,-2,22,6,2);ctx.fill();ctx.restore();
   // The dial: stations as dots, the pointer where the tuner is set.
   const d0=px+12+sw+18, d1=px+pw-18, dy=Math.min(py+28+(ph-28)*.42,py+ph-tsz*.75-24), X=f=>d0+(f-550)/(1450-550)*(d1-d0);
   ctx.save();ctx.globalAlpha=showPanel;trace(ctx,[[d0,dy],[d1,dy]]);ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1.5;ctx.stroke();
   for(let f=600;f<=1400;f+=100){trace(ctx,[[X(f),dy-3],[X(f),dy+3]]);ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1;ctx.stroke();}
   RAD.stations.forEach(f=>{ctx.beginPath();ctx.arc(X(f),dy,4.5,0,TAU);ctx.fillStyle=f===1000?teal:'rgba(20,23,28,.45)';ctx.fill();});
   trace(ctx,[[X(dial),dy-12],[X(dial),dy+12]]);ctx.strokeStyle='#d9432f';ctx.lineWidth=2.5;ctx.stroke();ctx.restore();
   if(showPanel>.5){RAD.stations.forEach(f=>tag(String(f),X(f),dy+20,{size:tsz}));tag('inside your radio',px+pw-10,py+14,{size:tsz,right:true});
    if(since>=s2)tag('tuner',pivotX,py+13,{size:tsz});}
   const best=rho.indexOf(Math.max(...rho));if(rho[best]>.05)tuned=[RAD.stations[best],rho[best]];
  }
  if(stage===RS.voice){
   // The push at the car's antenna over the last 16 s, newest at the right: the fast pushes fill a band whose outline,
   // in gold, is the voice. The speaker, side on, moves out and in with that outline as it reaches the car, and a gold
   // dashed line carries the outline's newest point to it.
   const e=plan.env(since-rCar/v), cw0=pw*(small?.6:.62), gx0=px+12, gx1=px+cw0, gy0=py+(ph<90?24:28), gh=ph-(ph<90?24:28)-6, mid=gy0+gh/2, amp=gh/2-3, span=16;
   const X=s=>gx0+(s-(since-span))/span*(gx1-gx0), Yp=val=>mid-amp*val;
   ctx.save();ctx.globalAlpha=showPanel;trace(ctx,[[gx0,mid],[gx1,mid]]);ctx.strokeStyle='rgba(20,23,28,.18)';ctx.lineWidth=1;ctx.stroke();
   const band=[],topL=[],botL=[];for(let s=since-span;s<=since+1e-9;s+=.04){const u=s-rCar/v;band.push([X(s),Yp(plan.push(u))]);const k=plan.env(u);topL.push([X(s),Yp(k)]);botL.push([X(s),Yp(-k)]);}
   trace(ctx,band);ctx.strokeStyle='rgba(15,118,110,.8)';ctx.lineWidth=1.5;ctx.stroke();
   for(const line of [topL,botL]){trace(ctx,line);ctx.strokeStyle=gold;ctx.lineWidth=line===topL?2.5:1.5;ctx.globalAlpha=showPanel*(line===topL?1:.55);ctx.stroke();}
   ctx.globalAlpha=showPanel;const sh=Math.min(gh*(ph>=110?.62:.8),58), sx=gx1+(px+pw-gx1)*.48, sy=ph>=110?mid-8:mid, d=(e-.625)*(small?16:22);
   trace(ctx,[[gx1,Yp(e)],[sx-sh*.62,sy]]);ctx.setLineDash([4,4]);ctx.strokeStyle=gold;ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
   ctx.fillStyle='#4b4f57';ctx.fillRect(sx-sh*.62,sy-sh*.18,sh*.26,sh*.36);
   ctx.beginPath();ctx.moveTo(sx-sh*.36,sy-sh*.14);ctx.lineTo(sx+d,sy-sh*.5);ctx.lineTo(sx+d,sy+sh*.5);ctx.lineTo(sx-sh*.36,sy+sh*.14);ctx.closePath();ctx.fillStyle='#b9bec6';ctx.fill();
   trace(ctx,[[sx+d,sy-sh*.5],[sx+d,sy+sh*.5]]);ctx.strokeStyle='#3d4148';ctx.lineWidth=3;ctx.stroke();
   for(let i=0;i<3;i++){const f=((st.t||since)*1.2+i/3)%1, r=(6+f*18)*(small?.8:1.1);ctx.beginPath();ctx.arc(sx+d+6,sy,r,-.7,.7);ctx.strokeStyle=`rgba(80,70,60,${.5*showPanel*(1-f)})`;ctx.lineWidth=1.5;ctx.stroke();}
   ctx.restore();
   if(labels&&showPanel>.5){tag('push at your antenna',px+10,py+14,{size:tsz,left:true});
    // The outline's name sits in a key at the top right, with a sample of the gold line.
    if(since>=at(0)+.6){ctx.font=`700 ${tsz}px ${FONT}`;const kw=ctx.measureText('the voice').width, kx=px+pw-12-kw/2-5;
     tag('the voice',kx,py+14,{size:tsz});trace(ctx,[[kx-kw/2-28,py+14],[kx-kw/2-10,py+14]]);ctx.strokeStyle=gold;ctx.lineWidth=2.5;ctx.stroke();}
    if(since>=at(1)&&ph>=110)tag('speaker',sx-sh*.12,Math.min(py+ph-12,sy+sh*.5+14),{size:tsz});}
  }
 }
 // Sound plays while the guide plays: the station's music in chapters 1 and 9, and whichever station the tuner picks
 // in chapter 8.
 if(st.playing&&!plan.live){const tg=plan.g0+since;
  if(stage===RS.intro){const g=.7*fade(.4,.8);if(since<.4+RAD.chimes)soundClip('chimes',g,since-.4);else radioPlay(1000,since-.4-RAD.chimes,g);}
  if(stage===RS.tuner){if(tuned)radioPlay(tuned[0],since,.8*clamp(tuned[1]*1.2));soundClip('static',.3*(1-clamp((tuned?tuned[1]:0)*1.3)));}
  if(stage===RS.voice)soundClip('fdr',.8,RAD.talk+since);}
 // Grabbing the mast's electrons is offered once the guide has played.
 RADIO.geo=st.live||still?{live:true,mx,top,base:gy,y0:gy-H*.5,unit:clamp(H*.16,18,46),reach:Math.max(24,H*.1)}:null;
 if(still){for(const sgn of [-1,1]){const tx=mx+14, ty=gy-H*.5+sgn*12, z=small?5:6;
  ctx.beginPath();ctx.moveTo(tx,ty+sgn*z);ctx.lineTo(tx-z,ty-sgn*z*.4);ctx.lineTo(tx+z,ty-sgn*z*.4);ctx.closePath();ctx.fillStyle='rgba(37,99,235,.7)';ctx.fill();}}
 // Words, a few at a time.
 if(plan.live)return;
 const aboveRow=ya-Lmax-12;
 if(stage===RS.intro){tag('radio station',mx+8,top-16,{left:true});tag('your car radio',cx,gy+(h-gy)/2);}
 if(stage===RS.mast){if(since>=at(0)+.4)tag(since<at(2)?'electrons':'a million pushes a second',mx+12,top+H*.22,{left:true});if(since>=at(1))tag('transmitter',hx+hw/2,gy+(h-gy)/2);}
 if(stage===RS.ripple){if(since>=at(0)+.4&&since<at(2))tag('electrons',ax,roof-La-16);
  if(since>=at(1)){let lx=mx+.3*(ax-mx);const b=plan.bumps.filter(c=>since>=c).at(-1);if(b!==undefined){const rr=v*(since-b);if(rr>dyRow&&rr<rOf(w-8))lx=xOf(rr);}tag('electric push',clamp(lx,x0,w-8),aboveRow);}
  if(since>=at(2))tag('speed of light →',mx+.6*(ax-mx),gy+(h-gy)/2);}
 if(stage===RS.light&&labels&&since>=at(1)){
  // One wave along the arrows: from the first arrow to where the push is a whole wave later.
  const b0=x0, b1=xOf(rOf(x0)+lam), by=aboveRow+2;trace(ctx,[[b0,by+6],[b0,by],[b1,by],[b1,by+6]]);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();
  tag(`one wave: ${Math.round(Physics.radioWavelength(1e6))} m`,(b0+b1)/2,by-12);}
 if(stage===RS.antenna){tag(since<at(2)?'your antenna':'tiny current',ax,roof-La-16);}
 if(stage===RS.far&&labels){
  // The two curves' names, in a key above the arrows, each beside a sample of its line.
  const kx=mx+.4*(ax-mx), key=(s,y,col,dash,k)=>{if(k<=0)return;ctx.save();ctx.globalAlpha=k;trace(ctx,[[kx,y],[kx+24,y]]);ctx.setLineDash(dash);ctx.strokeStyle=col;ctx.lineWidth=2.2;ctx.stroke();ctx.restore();tag(s,kx+32,y,{left:true});};
  key('steady push',aboveRow-24,'rgba(90,80,70,.8)',[6,5],fade(at(0)+.2,.8));key('the ripple',aboveRow-2,gold,[],fade(at(1)+.2,.8));}
}

// Why the Moon changes shape. The Sun lights the half of the Moon that faces it; the Moon circles Earth once a month,
// and from Earth we see the share of that lit half that faces us. Seen from above Earth's north, with sunlight from the
// left, the Moon goes round anticlockwise: new Moon on the Sun's side, a half Moon a quarter of the way round, full Moon
// opposite the Sun. Earth's shadow points away from the Sun, so it reaches the Moon only near full Moon (an eclipse).
// The view from Earth is drawn as seen from Earth's northern half, where a growing Moon is lit on its right.
const PHASE={geo:null,hold:null};
// The angle between the Sun and the Moon as seen from Earth (0 new, pi full, 2 pi new again), from days since new Moon.
const phaseAt=day=>TAU*(((day/29.53)%1)+1)%TAU;
const phaseName=psi=>{const k=Physics.moonLit(psi), wax=psi<Math.PI;return k<.03?'new Moon':k>.97?'full Moon':Math.abs(k-.5)<.06?'half Moon':k<.5?(wax?'growing crescent':'shrinking crescent'):(wax?'growing gibbous':'shrinking gibbous');};
// The Moon as seen from Earth at angle psi: dark disc, then the lit part bounded by the limb and the terminator, an
// ellipse whose width follows cos(psi). A growing Moon is lit on the right.
function phaseDisc(ctx,x,y,r,psi,red=0){
 ctx.save();ctx.translate(x,y);if(psi>Math.PI)ctx.scale(-1,1);
 ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fillStyle='#2a2f40';ctx.fill();
 const c=Math.cos(psi>Math.PI?TAU-psi:psi);
 ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2,false);ctx.ellipse(0,0,r*Math.abs(c)+.01,r,0,Math.PI/2,-Math.PI/2,c>0);ctx.closePath();
 const g=ctx.createRadialGradient(r*.3,-r*.3,r*.1,0,0,r);g.addColorStop(0,'#fbf7ec');g.addColorStop(1,'#cfc6b2');let fill=g;if(red>0){fill=ctx.createRadialGradient(-r*.35,-r*.3,r*.1,0,0,r);fill.addColorStop(0,'rgb(128,58,38)');fill.addColorStop(1,'rgb(82,34,26)');}ctx.fillStyle=fill;ctx.fill();
 ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.strokeStyle='rgba(255,255,255,.18)';ctx.lineWidth=1;ctx.stroke();ctx.restore();
}
// A ball lit from the left: its left half bright, its right half dark, with a soft edge between.
function litBall(ctx,x,y,r,light,dark){
 ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=dark;ctx.fill();
 ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.clip();const g=ctx.createLinearGradient(x-r,y,x+r,y);g.addColorStop(0,light);g.addColorStop(.47,light);g.addColorStop(.53,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
 // Round shading: brightest toward the light, darker toward the rim, so it reads as a ball.
 const s=ctx.createRadialGradient(x-r*.45,y-r*.25,r*.1,x,y,r*1.05);s.addColorStop(0,'rgba(255,255,255,.18)');s.addColorStop(.7,'rgba(0,0,0,0)');s.addColorStop(1,'rgba(0,0,0,.35)');ctx.fillStyle=s;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
}
// After playback the viewer drags the Moon round its path; the view from Earth follows.
const PHASE_TOUCH={hint:'drag the Moon round the Earth and watch how it looks from Earth.',
 grab(w,h,spec,st,x,y){const g=PHASE.geo;if(!(g&&Math.hypot(x-g.mx,y-g.my)<g.reach))return null;return {kind:'moon',cursor:'grab'};},
 move(w,h,spec,st,x,y){const g=PHASE.geo;if(!g)return null;const a=Math.atan2(y-g.ey,x-g.ex);PHASE.hold=((Math.PI-a)%TAU+TAU)%TAU;return {};},
 release(){return {};}};
function phaseLayout(w,h){
 const small=w<520, fx=w*.02, fy=h*.03, fw=w*.96, fh=h*.94;
 // Wide: the view from above on the left, the view from Earth on the right; phones: above and below.
 const orbit=small?[fx,fy,fw,fh*.62]:[fx,fy,fw*.62,fh], sky=small?[fx,fy+fh*.62,fw,fh*.38]:[fx+fw*.64,fy,fw*.36,fh];
 const ex=orbit[0]+orbit[2]*(small?.56:.55), ey=orbit[1]+orbit[3]*.52, ro=Math.min(orbit[2]*(small?.3:.33),orbit[3]*.36);
 const re=clamp(ro*.15,9,24), rm=Math.max(re*.5,8), dr=Math.min(sky[2]*(small?.26:.34),sky[3]*(small?.25:.3));
 return {small,fx,fy,fw,fh,orbit,sky,ex,ey,ro,re,rm,dr,sx:sky[0]+sky[2]/2,sy:sky[1]+sky[3]*.5};
}
function drawPhases(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||5)-1,since:c?c.end-c.start:16};}
 const L=phaseLayout(w,h), {small,fx,fy,fw,fh,orbit,sky,ex,ey,ro,re,rm,dr,sx,sy}=L, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||5)-1, stage=preview?3:Math.min(st.live?last:st.stage,last), since=preview?9:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16, live=!!st.live&&!preview;
 const fade=(s0,d=.6)=>live?1:clamp((since-s0)/d), ink='rgba(20,23,28,.85)';
 const tag=(s,x,y,o={})=>{if(!labels)return;const z=o.size||size;ctx.font=`700 ${z}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,z,h-z),{align:'center',size:z,weight:700,color:ink});};
 // Space: one deep field with a few faint stars, and sunlight arriving from the left.
 const g=ctx.createLinearGradient(0,fy,0,fy+fh);g.addColorStop(0,'#141a36');g.addColorStop(1,'#0c1026');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(fx,fy,fw,fh,18);ctx.fill();
 for(let i=0;i<46;i++){const x=fx+hash(i*3.7)*fw, y=fy+hash(i*9.1)*fh;ctx.beginPath();ctx.arc(x,y,.6+hash(i*1.3)*.9,0,TAU);ctx.fillStyle=`rgba(255,255,255,${.15+.35*hash(i*5.9)})`;ctx.fill();}
 // The angle of the Moon from the Sun as seen from Earth, for this moment.
 let psi=Math.PI/3, view='orbit';
 if(live)psi=PHASE.hold!==null?PHASE.hold:Math.PI*clamp(st.mass);
 else if(stage===0){view='sky';psi=phaseAt(1.5+26.5*clamp((since-at(0)-.3)/(dur-1.6)));}
 else if(stage===1)view='ball';
 else if(stage===2)psi=Math.PI*.15+TAU*clamp((since-at(1))/(dur-at(1)-.8))*.85;
 else if(stage===3){const step=(i,a,b)=>a+(b-a)*smooth((since-at(i))/1.4);psi=since<at(1)?step(0,Math.PI*1.75,TAU-.02):since<at(2)?step(1,.02,Math.PI/2):step(2,Math.PI/2,Math.PI);}
 else if(stage===4)psi=since<at(2)?Math.PI/4:Math.PI/4+(Math.PI*.75)*smooth((since-at(2))/1.8);
 // Sunlight from the left: a warm glow at the edge and a few faint rays, in every view but the evening sky.
 if(view!=='sky'){const sg=ctx.createLinearGradient(fx,0,fx+Math.min(fw*.35,orbit[2]*.5),0);sg.addColorStop(0,'rgba(255,214,140,.3)');sg.addColorStop(1,'rgba(255,214,140,0)');ctx.save();ctx.beginPath();ctx.roundRect(fx,fy,fw,fh,18);ctx.clip();ctx.fillStyle=sg;ctx.fillRect(fx,fy,fw,fh);ctx.restore();
  for(let k=0;k<5;k++){const y=orbit[1]+orbit[3]*(.15+.175*k);trace(ctx,[[fx+10,y],[fx+Math.min(70,orbit[2]*.14),y]]);ctx.strokeStyle='rgba(255,214,140,.5)';ctx.lineWidth=1.5;ctx.stroke();
   ctx.beginPath();ctx.moveTo(fx+Math.min(70,orbit[2]*.14)+7,y);ctx.lineTo(fx+Math.min(70,orbit[2]*.14),y-4);ctx.lineTo(fx+Math.min(70,orbit[2]*.14),y+4);ctx.closePath();ctx.fillStyle='rgba(255,214,140,.6)';ctx.fill();}}
 const words=[];
 if(view==='sky'){
  // Chapter 1: the Moon in the evening sky, a month in a few seconds.
  const R=Math.min(fw,fh)*.22, x=fx+fw/2, y=fy+fh*.46;phaseDisc(ctx,x,y,R,psi);
  words.push([`day ${Math.max(1,Math.round(psi/TAU*29.53))}`,x,y+R+(small?22:28)]);
 }
 else if(view==='ball'){
  // Chapter 2: the Moon close up, lit on the side facing the Sun.
  const R=Math.min(fw,fh)*.24, x=fx+fw*.55, y=fy+fh*.5;litBall(ctx,x,y,R,'#efe8d8','#262a38');
  if(since>=at(0)+.4)words.push(['sunlight',fx+Math.min(70,orbit[2]*.14)/2+12,orbit[1]+orbit[3]*.15-16]);
  if(since>=at(1))words.push(['lit half',x-R*.5,y-R-16],['dark half',x+R*.5,y+R+18]);
 }
 else{
  // The view from above: Earth, the Moon's path, and the Moon with its lit half toward the Sun.
  const showShadow=stage===4&&!live?fade(at(1)):0;
  if(showShadow>0){ctx.save();ctx.globalAlpha=showShadow;const len=ro*1.45;ctx.beginPath();ctx.moveTo(ex,ey-re);ctx.lineTo(ex+len,ey-re*.62);ctx.lineTo(ex+len,ey+re*.62);ctx.lineTo(ex,ey+re);ctx.closePath();
   const sh=ctx.createLinearGradient(ex,0,ex+len,0);sh.addColorStop(0,'rgba(0,0,0,.6)');sh.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=sh;ctx.fill();ctx.restore();}
  ctx.beginPath();ctx.arc(ex,ey,ro,0,TAU);ctx.strokeStyle='rgba(255,255,255,.22)';ctx.setLineDash([4,6]);ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
  const a=Math.PI-psi, mx=ex+ro*Math.cos(a), my=ey+ro*Math.sin(a);
  if(stage>=3||live){trace(ctx,[[ex,ey],[mx,my]]);ctx.strokeStyle='rgba(255,255,255,.3)';ctx.setLineDash([3,4]);ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);}
  litBall(ctx,ex,ey,re,'#5aa0d6','#14284a');
  const eclipse=stage===4&&!live?clamp((since-at(2)-1.6)/.6):0;
  if(eclipse>0){ctx.beginPath();ctx.arc(mx,my,rm,0,TAU);ctx.fillStyle='#6e2f22';ctx.fill();}
  else litBall(ctx,mx,my,rm,'#efe8d8','#3a3f50');
  // The half of the Moon that faces Earth, outlined, so the share we see is where it overlaps the lit half.
  if(eclipse<=0&&(stage>=3||live)){const toE=Math.atan2(ey-my,ex-mx);ctx.beginPath();ctx.arc(mx,my,rm+2.2,toE-Math.PI/2,toE+Math.PI/2);ctx.strokeStyle='rgba(140,200,255,.85)';ctx.lineWidth=1.8;ctx.stroke();}
  PHASE.geo=live||still?{mx,my,ex,ey,reach:Math.max(26,rm*3)}:null;
  if(still){for(const s of [-1,1]){const t=a+s*.22, x=ex+ro*Math.cos(t), y=ey+ro*Math.sin(t);ctx.beginPath();ctx.arc(x,y,3,0,TAU);ctx.fillStyle='rgba(255,255,255,.7)';ctx.fill();}}
  // The view from Earth, once it is introduced.
  const showSky=live?1:stage===2?fade(at(2)):stage>=3?1:0;
  if(showSky>0){ctx.save();ctx.globalAlpha=showSky;ctx.beginPath();ctx.roundRect(sky[0]+8,sky[1]+8,sky[2]-16,sky[3]-16,14);ctx.fillStyle='rgba(255,255,255,.05)';ctx.fill();
   phaseDisc(ctx,sx,sy,dr,psi,eclipse);ctx.restore();
   if(showSky>.5){words.push(['seen from Earth',sx,Math.max(sky[1]+8+(small?13:18),sy-dr-(small?16:22))]);words.push([eclipse>.5?'lunar eclipse':phaseName(psi),sx,sy+dr+(small?18:24)]);}}
  if(stage===2&&since>=at(0)+.3)words.push(['Earth',ex,ey+re+(small?16:20)]);
  if((stage===2&&since>=at(1))||(stage===3&&since<at(1)))words.push(['Moon',mx,my-rm-14]);
  if((stage===2&&since>=at(0)+.3)||stage===3)words.push(['sunlight',fx+Math.min(70,orbit[2]*.14)/2+12,orbit[1]+orbit[3]*.15-16]);
  if(stage===4&&since>=at(1))words.push(["Earth's shadow",ex+ro*.9,ey+re+(small?18:22)]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// How we know the universe is expanding. Light from distant galaxies arrives with its colour lines shifted toward red,
// more the farther the galaxy; the shift measures how fast it recedes, and speed grows in proportion to distance
// (Hubble's law). A grid whose every gap grows by the same share shows that pattern from every galaxy, so none is the
// centre; light crossing the growing gaps is stretched with them; run backwards, everything was once packed close.
// Flat line art: galaxies are small ink spirals on a light page.
const EXPAND={geo:null,home:null};
// A wavelength in nanometres (380 to 750) as a colour.
function nmColour(nm,a=1){
 const t=clamp((nm-380)/(750-380)), stops=[[0,[120,60,200]],[.18,[60,80,230]],[.3,[40,170,220]],[.42,[60,190,90]],[.54,[230,220,60]],[.62,[250,150,40]],[.68,[235,60,40]],[1,[150,25,25]]];
 let i=0;while(i<stops.length-2&&t>stops[i+1][0])i++;const [t0,c0]=stops[i],[t1,c1]=stops[i+1], f=(t-t0)/(t1-t0||1);
 return `rgba(${c0.map((c,k)=>Math.round(c+(c1[k]-c)*f)).join(',')},${a})`;
}
// A galaxy as a small two-armed ink spiral with a soft core.
function inkGalaxy(ctx,x,y,r,rot=0,hot=false){
 ctx.save();ctx.translate(x,y);ctx.rotate(rot);
 const g=ctx.createRadialGradient(0,0,0,0,0,r*.6);g.addColorStop(0,hot?'rgba(225,80,110,.75)':'rgba(190,120,140,.55)');g.addColorStop(1,'rgba(190,120,140,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r*.6,0,TAU);ctx.fill();
 ctx.strokeStyle=hot?'rgba(160,30,60,.95)':'rgba(40,30,45,.75)';ctx.lineWidth=Math.max(1,r*.12);ctx.lineCap='round';
 for(const s of [0,Math.PI]){ctx.beginPath();for(let k=0;k<=24;k++){const u=k/24, a=s+u*3.4, rr=r*(.12+.88*u);k?ctx.lineTo(rr*Math.cos(a),rr*Math.sin(a)*.62):ctx.moveTo(rr*Math.cos(a),rr*Math.sin(a)*.62);}ctx.stroke();}
 ctx.restore();
}
// Tapping a galaxy, after playback, makes it the one we watch from. On the last picture, which has no galaxies, any
// tap starts the row.
const EXPAND_TOUCH={hint:'tap the picture for a row of galaxies, then tap any one to watch from there.',
 grab(w,h,spec,st,x,y){const g=EXPAND.geo;if(!g)return null;if(g.any)return {kind:'galaxy',cursor:'pointer',k:null};
  let best=null,bd=1e9;g.pts.forEach(([k,px,py])=>{const d=Math.hypot(x-px,y-py);if(d<bd){bd=d;best=k;}});return bd<g.reach?{kind:'galaxy',cursor:'pointer',k:best}:null;},
 move(){return null;},release(w,h,spec,st,x,y,hd,moved){if(!moved&&hd&&hd.k!==null)EXPAND.home=hd.k;return {};}};
// The poster: a night sky of galaxies with one wave of light crossing it, its waves stretching from blue to red.
function expansionPoster(ctx,w,h){
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#0b1030');g.addColorStop(1,'#1c1238');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 for(let k=0;k<180;k++){const x=hash(k*1.31)*w, y=hash(k*2.17)*h, r=.4+1.2*hash(k*3.7);ctx.fillStyle=`rgba(255,255,255,${.25+.5*hash(k*4.9)})`;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}
 const s=Math.min(w,h);
 for(let k=0;k<14;k++){const x=(.06+.88*hash(k*7.7))*w, y=(.08+.84*hash(k*5.3))*h, r=s*(.018+.035*hash(k*9.9));
  if(Math.abs(y-h*.5)<h*.12&&x>w*.1&&x<w*.9)continue;
  const sz=1.15-.75*x/w, gr=r*1.8*sz, glow=ctx.createRadialGradient(x,y,0,x,y,gr);glow.addColorStop(0,`rgba(255,220,235,${.55*(1-.6*x/w)})`);glow.addColorStop(1,'rgba(255,220,235,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,gr,0,TAU);ctx.fill();
  const far=x/w;ctx.save();ctx.translate(x,y);ctx.rotate(k*1.7);ctx.scale(1.15-.75*far,(1.15-.75*far)*.5);ctx.globalAlpha=1-.65*far;
  const core=ctx.createRadialGradient(0,0,0,0,0,r);core.addColorStop(0,'rgba(255,245,235,.95)');core.addColorStop(.25,'rgba(250,215,230,.55)');core.addColorStop(1,'rgba(200,170,230,0)');ctx.fillStyle=core;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();
  ctx.strokeStyle='rgba(255,236,245,.45)';ctx.lineWidth=Math.max(1,r*.12);ctx.lineCap='round';
  for(const a0 of [0,Math.PI]){ctx.beginPath();for(let q=0;q<=24;q++){const u=q/24, a=a0+u*3.2, rr=r*(.2+.8*u);q?ctx.lineTo(rr*Math.cos(a),rr*Math.sin(a)):ctx.moveTo(rr*Math.cos(a),rr*Math.sin(a));}ctx.stroke();}ctx.restore();}
 // The wave: its wavelength grows steadily across the picture, and its colour runs from blue to deep red.
 const y0=h*.5, amp=h*.07, x0=w*.04, x1=w*.96;
 for(const [lw,al] of [[s*.03,.08],[s*.014,.22],[s*.005,1]]){
  let ph=-Math.PI/2, prev=null;
  for(let x=x0;x<=x1;x+=1.5){const f=(x-x0)/(x1-x0), lam=s*(.05+.22*f*f), nm=430+290*f;ph+=TAU*1.5/lam;const p=[x,y0+amp*Math.sin(ph)];
   if(prev){ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(p[0],p[1]);ctx.strokeStyle=nmColour(nm,al);ctx.lineWidth=lw;ctx.lineCap='round';ctx.stroke();}prev=p;}
 }
}
function drawExpansion(ctx,w,h,spec,st){
 if(st.since===undefined)return expansionPoster(ctx,w,h);
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:16};}
 const small=w<520, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)', faint='rgba(20,23,28,.35)';
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.live?last:st.stage,last), since=preview?16:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16, live=!!st.live&&!preview;
 const fade=(s0,d=.6)=>live?1:clamp((since-s0)/d);
 const tag=(s,x,y,o={})=>{if(!labels)return;const z=o.size||size;ctx.font=`700 ${z}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,z,h-z),{align:'center',size:z,weight:700,color:o.color||ink});};
 const words=[];EXPAND.geo=null;
 const L=w*.08, R=w*.92;
 if(stage===0||stage===1){
  if(stage===0){
  // A star's light passes through a prism and fans out into a rainbow. Hydrogen in the star has soaked up four exact
  // colours (410, 434, 486 and 656 nm), which leave dark gaps. A distant galaxy's light, spread the same way, shows the
  // same four gaps slid toward red; small ticks above its rainbow mark where hydrogen's gaps belong.
  const hh=Math.min(h*.12,54), fanH=Math.min(h*.11,56), ps=small?28:40, sx=L+(small?8:14), px=w*(small?.27:.24), sr=small?9:12, S0=px+ps*.4;
  const X=nm=>S0+(R-S0)*(nm-380)/(750-380), lines=[410.2,434.0,486.1,656.3];
  const row=(yb,galaxy,on,gap,z)=>{
   const yTop=yb+fanH, beam=clamp(on*2), spread=clamp(on*2-1);
   if(galaxy)inkGalaxy(ctx,sx,yb,sr*1.7,.4,true);
   else{const g=ctx.createRadialGradient(sx,yb,0,sx,yb,sr*2.2);g.addColorStop(0,'rgba(255,214,120,1)');g.addColorStop(.45,'rgba(250,180,70,.8)');g.addColorStop(1,'rgba(250,180,70,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(sx,yb,sr*2.2,0,TAU);ctx.fill();}
   const bx=px-ps*.28;if(beam>0){trace(ctx,[[sx+sr,yb],[sx+sr+(bx-sx-sr)*beam,yb]]);ctx.strokeStyle='rgba(215,165,60,.9)';ctx.lineWidth=3;ctx.stroke();}
   ctx.beginPath();ctx.moveTo(px,yb-ps*.6);ctx.lineTo(px-ps*.52,yb+ps*.3);ctx.lineTo(px+ps*.52,yb+ps*.3);ctx.closePath();ctx.fillStyle='rgba(190,215,235,.45)';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();
   if(spread<=0)return yTop;
   const ax=px+ps*.25, fan=ctx.createLinearGradient(S0,0,R,0), band=ctx.createLinearGradient(S0,0,R,0);
   for(let k=0;k<=12;k++){const nm=380+370*k/12;fan.addColorStop(k/12,nmColour(nm,.22*spread));band.addColorStop(k/12,nmColour(nm,spread));}
   ctx.fillStyle=fan;ctx.beginPath();ctx.moveTo(ax,yb);ctx.lineTo(R,yTop);ctx.lineTo(S0,yTop);ctx.closePath();ctx.fill();
   ctx.fillStyle=band;ctx.beginPath();ctx.roundRect(S0,yTop,R-S0,hh,6);ctx.fill();
   lines.forEach((nm,k)=>{const x=X(nm*(1+z)), a=gap(k);if(a<=0||x>R-2)return;trace(ctx,[[x,yTop],[x,yTop+hh]]);ctx.strokeStyle=`rgba(15,15,20,${.88*a})`;ctx.lineWidth=small?2.5:3.5;ctx.stroke();});
   return yTop;};
  const yb1=h*(small?.12:.13), yb2=h*(small?.55:.56), gapIn=k=>live?1:clamp((since-at(1)-.3-k*.45)/.4);
  const on1=live?1:clamp((since-at(0)-.2)/2.2), on2=live?1:clamp((since-at(2)+.2)/1.6), z=live?.08:.08*smooth((since-at(2)-1.8)/1.6);
  const top1=row(yb1,false,on1,gapIn,0);
  words.push(['a star',sx,yb1-sr*2-6],['prism',px,yb1-ps*.6-14]);
  if(since>=at(1)+.3)words.push(['hydrogen’s fingerprint',w/2,top1+hh+18]);
  if(since>=at(2)-.2){
   const top2=row(yb2,true,on2,()=>1,z);words.push(['a distant galaxy',sx+(small?40:0),yb2-sr*1.7-14]);
   if(on2>=1){ctx.strokeStyle='rgba(20,23,28,.7)';ctx.lineWidth=2;for(const nm of lines){const x=X(nm);trace(ctx,[[x,top2-11],[x,top2-1]]);ctx.stroke();}}
   if(z>.01){const x0=X(656.3), x1=X(656.3*(1+z)), ya=top2+hh+12;trace(ctx,[[x0,ya],[x1,ya]]);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x1+6,ya);ctx.lineTo(x1-1,ya-4);ctx.lineTo(x1-1,ya+4);ctx.closePath();ctx.fillStyle=ink;ctx.fill();words.push(['slid toward red',(x0+x1)/2,ya+18]);}
  }
  }else{
   // Light from a galaxy moving away arrives with its waves stretched: longer, so redder.
   const y1=h*.32, y2=h*.66, amp=Math.min(h*.07,24), gx0=R-20, v=since<at(1)?0:smooth((since-at(1))/2.5);
   const wave=(y,lam,nm,gx)=>{const pts=[];for(let x=L;x<=gx;x+=2)pts.push([x,y+amp*Math.sin(TAU*(gx-x)/lam-since*4*Math.min(w*.07,70)/lam)]);trace(ctx,pts);ctx.strokeStyle=nmColour(nm);ctx.lineWidth=small?2:2.6;ctx.stroke();inkGalaxy(ctx,gx+16,y,small?11:15,.4);};
   const lam0=Math.min(w*.07,70);wave(y1,lam0,500,R-30);const st2=1+.5*v;wave(y2,lam0*st2,500*st2>750?750:500*st2,R-30-(1-v)*w*.06);
   words.push(['a galaxy holding still',w/2,y1-amp-18]);if(since>=at(1))words.push(['a galaxy moving away',w/2,y2-amp-18]);if(since>=at(2))words.push(['longer waves, redder light',w/2,y2+amp+20]);
  }
 }
 else if(stage===2){
  // Hubble's plot: speed away against distance, galaxy by galaxy.
  const x0=w*(small?.14:.12), x1=w*.9, y0=h*.82, y1=h*.14, dMax=600, vMax=Physics.hubbleSpeed(dMax)*1.1, X=d=>x0+(x1-x0)*d/dMax, Y=v=>y0-(y0-y1)*v/vMax;
  trace(ctx,[[x0,y1],[x0,y0],[x1,y0]]);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();
  const n=Math.floor(clamp((since-at(0)-.5)/(at(1)-at(0))*14,0,14));
  for(let k=0;k<n;k++){const d=30+k*40+15*Math.sin(k*2.3), v=Physics.hubbleSpeed(d)*(1+.12*Math.sin(k*1.7));inkGalaxy(ctx,X(d),Y(v),small?6:8,k);}
  if(since>=at(1)){const k=fade(at(1),1);trace(ctx,[[X(0),Y(0)],[X(dMax*k),Y(Physics.hubbleSpeed(dMax*k))]]);ctx.strokeStyle='rgba(190,18,60,.8)';ctx.lineWidth=2.5;ctx.stroke();}
  words.push(['distance',(x0+x1)/2,y0+18],['speed away',x0+58,y1-4]);
  if(since>=at(1))words.push(['speed grows with distance',X(dMax*.36),Y(Physics.hubbleSpeed(dMax*.66))]);
 }
 else if(stage===5&&!live){
  // Run backwards, the galaxies crowd closer everywhere at once (the field is laid out afresh to cover the stage, so it
  // never shows an edge) until all of space glows hot and dense. Then forward again: that glow, stretched ever since by
  // the growing gaps, reddens past what eyes can see and still arrives from every direction as faint microwaves.
  const cx=w/2, cy=h*.5, gap=Math.min(w*(small?.2:.11),h*(small?.17:.24));
  const a=Math.max(.04,1.15-1.11*smooth((since-at(0)-.3)/(at(1)-at(0)+1.2))), hot=1-clamp((a-.04)/.04), u=since<at(2)?0:clamp((since-at(2))/Math.max(2,dur-at(2)-1));
  // The glow cools from hot yellow-white through orange and red as its waves stretch, and the sky goes dark.
  const temp=[[0,[255,200,105]],[.3,[255,160,80]],[.6,[200,60,50]],[1,[110,30,60]]];let q=0;while(q<temp.length-2&&u>temp[q+1][0])q++;
  const [u0,c0]=temp[q],[u1,c1]=temp[q+1], mix=c0.map((c,k)=>Math.round(c+(c1[k]-c)*clamp((u-u0)/(u1-u0)))).join(','), glow=.92*hot*Math.pow(1-u,6), night=smooth(u*4);
  if(night>0){ctx.fillStyle=`rgba(18,16,32,${night})`;ctx.fillRect(0,0,w,h);}
  if(glow>0){ctx.fillStyle=`rgba(${mix},${glow})`;ctx.fillRect(0,0,w,h);
   // An even shimmer over the whole glow, with no brighter middle: hot everywhere at once.
   const cell=small?12:16;for(let j=0;j*cell<h;j++)for(let i=0;i*cell<w;i++){const v=.5+.5*Math.sin(since*1.6+hash(i*31.7+j*7.3)*TAU), ox=(hash(i*3.1+j*17.9)-.5)*cell, oy=(hash(i*11.3+j*5.7)-.5)*cell;ctx.fillStyle=`rgba(255,250,228,${.2*glow*v})`;ctx.beginPath();ctx.arc(i*cell+ox,j*cell+oy,cell*.8,0,TAU);ctx.fill();}}
  const seen=clamp((a-.1)/.3), step=gap*a;
  if(seen>0){ctx.save();ctx.globalAlpha=seen;
   for(let j=Math.floor(-cy/step)-1;j<=Math.ceil((h-cy)/step)+1;j++)for(let i=Math.floor(-cx/step)-1;i<=Math.ceil((w-cx)/step)+1;i++)inkGalaxy(ctx,cx+i*step,cy+j*step,small?9:12,(i*7+j*3)*.9,false);ctx.restore();}
  if(since<at(2)){const ago=13.8*(1-Math.pow(clamp((a-.04)/1.11),1.5));
   if(since>=at(0)+.4)words.push([ago<.05?'today':ago>13.75?'13.8 billion years ago':`${ago.toFixed(1)} billion years ago`,cx,h*.12]);
   if(since>=at(1)+1.4)words.push(['hot and dense everywhere',cx,cy]);}
  if(u>0){
   // The glow's waves, from every direction, stretching as they come; a radio dish catches them.
   const dx=cx, ds=small?20:26, dy=h-ds*1.5, ex=dx, ey=dy-ds*.3, far=Math.hypot(w,h), lam=(small?7:9)*(1+7*u), amp=small?4:5, nm=600+300*u, k=clamp((nm-740)/120);
   const col=nm<=740?nmColour(nm,.95*clamp(u*6)):`rgba(${Math.round(150+55*k)},${Math.round(25+180*k)},${Math.round(25+187*k)},${.95-.25*k})`, dark=night>.5, dishInk=dark?'rgba(235,232,245,.92)':ink;
   for(let i=0;i<7;i++){const an=Math.PI*(1.08+.84*i/6), ux=Math.cos(an), uy=Math.sin(an), pts=[];
    for(let s=ds*.7;s<far;s+=2){const wv=amp*Math.sin(TAU*(s+since*lam*1.2)/lam);pts.push([ex+ux*s-uy*wv,ey+uy*s+ux*wv]);}
    trace(ctx,pts);ctx.strokeStyle=col;ctx.lineWidth=2.2;ctx.stroke();
    // An arrowhead near the dish: the waves come in.
    if(small&&i%2)continue;const s0=ds*(2.2+(i%2)*1.6), tx=ex+ux*s0, ty=ey+uy*s0;ctx.beginPath();ctx.moveTo(tx-ux*7,ty-uy*7);ctx.lineTo(tx+ux*3-uy*5,ty+uy*3+ux*5);ctx.lineTo(tx+ux*3+uy*5,ty+uy*3-ux*5);ctx.closePath();ctx.fillStyle=col;ctx.fill();}
   ctx.beginPath();ctx.moveTo(dx-ds*1.1,dy-ds*.5);ctx.quadraticCurveTo(dx,dy+ds*.45,dx+ds*1.1,dy-ds*.5);ctx.closePath();ctx.fillStyle=dark?'rgba(44,40,66,1)':'rgba(235,232,228,1)';ctx.fill();ctx.strokeStyle=dishInk;ctx.lineWidth=2.2;ctx.stroke();
   ctx.lineWidth=1.3;trace(ctx,[[dx-ds*.8,dy-ds*.35],[dx,dy-ds*.95],[dx+ds*.8,dy-ds*.35]]);ctx.stroke();ctx.beginPath();ctx.arc(dx,dy-ds*.95,2.8,0,TAU);ctx.fillStyle=dishInk;ctx.fill();
   ctx.lineWidth=2.2;trace(ctx,[[dx-ds*.45,dy+ds*.75],[dx,dy-ds*.02],[dx+ds*.45,dy+ds*.75]]);ctx.stroke();
   if(u>.5)words.push(['a radio dish today',dx+ds+(small?62:70),dy]);
   if(u>.55)words.push(['faint microwaves',w*(small?.72:.76),h*.3]);
}
  if(still)EXPAND.geo={any:true};
 }
 else{
  // A row of galaxies, every gap growing at the same rate. Arrows show how fast nearby galaxies move away as seen from
  // a ringed one: one gap away, one length; two gaps away, twice that.
  const cx=w/2, y=h*.5, g=stage===4&&!live?Math.min(w*(small?.16:.12),130):Math.min(130,(w/2-(small?16:24))/((small?3.3:4.3)*1.2)), r=small?9:12, sc=.4, dy=small?22:28, vis=x=>x>-20&&x<w+20;
  const rose='rgba(190,18,60,', teal='rgba(15,118,110,';
  const ring=(x,c)=>{ctx.beginPath();ctx.arc(x,y,small?14:18,0,TAU);ctx.strokeStyle=c+'.9)';ctx.lineWidth=2;ctx.stroke();};
  const links=(X,from,to,alpha)=>{ctx.strokeStyle=`rgba(120,60,80,${alpha})`;ctx.lineWidth=1.2;for(let k=from;k<to;k++){const x0=X(k)+r+4, x1=X(k+1)-r-4;if(x1>x0&&(vis(x0)||vis(x1))){trace(ctx,[[x0,y],[x1,y]]);ctx.stroke();}}};
  const arrow=(x,len,yy,c)=>{if(Math.abs(len)<3)return;trace(ctx,[[x,yy],[x+len,yy]]);ctx.strokeStyle=c+'.7)';ctx.lineWidth=2;ctx.stroke();const s=Math.sign(len);
   ctx.beginPath();ctx.moveTo(x+len+s*6,yy);ctx.lineTo(x+len-s*1,yy-4.5);ctx.lineTo(x+len-s*1,yy+4.5);ctx.closePath();ctx.fillStyle=c+'.85)';ctx.fill();};
  if(stage===4&&!live){
   // Chapter 5: seen from the ringed galaxy at the right, a far galaxy's light crosses the growing gaps and stretches.
   const hx=w*(small?.8:.82), a=1+1.1*clamp(since/dur), aEmit=1+1.1*clamp((at(1)-.5)/dur), far=small?-2:-3, X=k=>hx+k*g*a;
   links(X,-14,3,.22);for(let k=-14;k<=3;k++){const x=X(k);if(vis(x))inkGalaxy(ctx,x,y,r,k*.9,k===0);}ring(hx,rose);
   const lam=(small?14:18)*a/aEmit, nm=Math.min(740,450*a/aEmit), sxp=X(far), dd=hx-sxp, fMax=Math.max(.1,(dd-(small?14:18)-2.6*lam)/dd), f=.06+(fMax-.06)*clamp((since-at(1)+.5)/(dur-at(1)-1.5)), px=sxp+dd*f;
   if(since>=at(1)-.5){const pts=[];for(let s=-lam*2.5;s<=lam*2.5;s+=1.5)pts.push([px+s,y-(small?13:16)-7*Math.exp(-(s*s)/(2*lam*lam))*Math.sin(TAU*s/lam)]);trace(ctx,pts);ctx.strokeStyle=nmColour(nm);ctx.lineWidth=2.4;ctx.stroke();}
   if(since>=at(1))words.push(['light stretches too',px,y-(small?40:46)]);
  }else{
   // Chapter 4, and the picture to play with after playback: the row grows about a point between two galaxies, so none
   // holds still on the page.
   const a=live?1+.2*clamp(st.mass)*(((st.t||0)*.035)%1):1+.2*clamp(since/dur), X=k=>cx+(k+.5)*g*a;
   const A=live?(EXPAND.home??-1):small?-1:-2, B=small?0:1, grow=s0=>live?clamp(st.mass):clamp((since-s0)/1), showA=live||since>=at(1)-.2, showB=!live&&since>=at(2)-.2;
   links(X,-14,14,live?.22:.22+.3*clamp((since-at(0)-.5)/.6)*(1-clamp((since-at(1)+.6)/.6)));
   for(let k=-14;k<=14;k++){const x=X(k);if(vis(x))inkGalaxy(ctx,x,y,r,k*.9,showA&&k===A);}
   const fan=(home,yy,c,gr)=>{for(let d=-2;d<=2;d++){const x=X(home+d);if(d&&vis(x))arrow(x,(x-X(home))*sc*gr,yy,c);}};
   if(showA){ring(X(A),rose);fan(A,y-dy,rose,grow(at(1)-.2));words.push(['seen from here',X(A),y-dy-(small?22:26)]);}
   if(showB){ring(X(B),teal);fan(B,y+dy,teal,grow(at(2)-.2));words.push(['or from here',X(B),y+dy+(small?22:26)]);}
   if(live)EXPAND.geo={pts:Array.from({length:29},(_,i)=>[i-14,X(i-14),y]).filter(([,x])=>vis(x)),reach:Math.max(18,g*.45)};
  }
 }
 for(const [s,x,y] of words)if(s)tag(s,x,y);
}

// The holographic principle. Soft shaded spheres: bits as small lit balls in a box, Earth squeezed into a black hole,
// a black hole whose horizon is tiled with glowing bits (each tile far smaller than an atom in reality), two black
// holes of one and two widths (four times the tiles), and a hologram's flat film showing a 3D ball. The numbers come
// from Physics.holoBits, holoRadius and holoBoxCells.
const HOLO_BIT='#2563eb', HOLO_OFF='#c9d6ea';
// A 3D point (u right, v away, w up) seen from yaw a and pitch p: [screen x, screen y, depth] (larger depth is nearer).
function holoView(u,v,w,a=.62,p=.38){const x=u*Math.cos(a)+v*Math.sin(a), z=-u*Math.sin(a)+v*Math.cos(a);return [x,-(w*Math.cos(p)-z*Math.sin(p)),-(z*Math.cos(p)+w*Math.sin(p))];}
// A box n cells wide of bits, each a small shaded ball, 1s blue and 0s pale, flickering slowly; cell is one cell's width.
function holoCube(ctx,cx,cy,cell,n,t,seed){
 const half=n/2, pts=[], P=(u,v,w)=>{const [x,y,d]=holoView(u,v,w);return [cx+cell*x,cy+cell*y,d];};
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){const q=P(i+.5-half,j+.5-half,k+.5-half);pts.push([...q,hash(seed+i*31+j*7+k*3+Math.floor(t*.8+hash(i+j*5+k*11)*4))<.5]);}
 const E=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]].map(([a,b,c])=>P(a*n-half,b*n-half,c*n-half));
 ctx.strokeStyle='rgba(40,60,90,.32)';ctx.lineWidth=1.2;
 for(const [a,b] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]){ctx.beginPath();ctx.moveTo(E[a][0],E[a][1]);ctx.lineTo(E[b][0],E[b][1]);ctx.stroke();}
 pts.sort((p,q)=>p[2]-q[2]);
 for(const p of pts)sphere(ctx,p[0],p[1],cell*.27,p[3]?HOLO_BIT:HOLO_OFF);
 return {w:cell*n*1.25,h:cell*n*1.35};
}
// A black hole: a black ball with a faint rim of bent light. Optionally its horizon carries n bits: soft dots spread
// evenly over the sphere (a Fibonacci spiral), each lit or dim, fading toward the rim so it reads as a surface.
function holoHole(ctx,x,y,R,t,{bits=0,spin=0,glow=1,seed=1,dot=0}={}){
 const halo=ctx.createRadialGradient(x,y,R*.96,x,y,R*1.35);halo.addColorStop(0,`rgba(90,130,200,${.3*glow})`);halo.addColorStop(1,'rgba(90,130,200,0)');
 ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,R*1.35,0,TAU);ctx.fill();
 const body=ctx.createRadialGradient(x-R*.3,y-R*.35,R*.05,x,y,R);body.addColorStop(0,'#1c2230');body.addColorStop(.6,'#090b11');body.addColorStop(1,'#020306');
 ctx.fillStyle=body;ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fill();
 if(bits>0){
  const golden=Math.PI*(3-Math.sqrt(5)), tilt=.3, ct=Math.cos(tilt), st=Math.sin(tilt), r0=dot||R*Math.sqrt(4/bits)*.62;
  for(let i=0;i<bits;i++){
   const Y=1-2*(i+.5)/bits, rr=Math.sqrt(1-Y*Y), ph=i*golden+spin, X=rr*Math.cos(ph), Z=rr*Math.sin(ph), y2=Y*ct-Z*st, z2=Y*st+Z*ct;
   if(z2<=.05)continue;
   const on=hash(seed+i*13.1+Math.floor(t*.9+hash(i*3.7)*6))<.5, k=Math.pow(z2,.7), px=x+R*X, py=y-R*y2, rad=r0*(.45+.55*k);
   const g=ctx.createRadialGradient(px,py,0,px,py,rad);
   if(on){g.addColorStop(0,`rgba(170,215,255,${.9*k})`);g.addColorStop(1,'rgba(120,180,255,0)');}else{g.addColorStop(0,`rgba(110,130,170,${.28*k})`);g.addColorStop(1,'rgba(110,130,170,0)');}
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,rad,0,TAU);ctx.fill();
  }
 }
 const rim=ctx.createRadialGradient(x,y,R*.8,x,y,R);rim.addColorStop(0,'rgba(0,0,0,0)');rim.addColorStop(1,'rgba(0,0,0,.6)');ctx.fillStyle=rim;ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fill();
}
// Earth: an ocean ball lit from the upper left, with continents, a few clouds and a soft night side.
function holoEarth(ctx,x,y,R){
 ctx.save();ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.clip();
 const sea=ctx.createRadialGradient(x-R*.35,y-R*.35,R*.1,x,y,R);sea.addColorStop(0,'#5fa3e6');sea.addColorStop(1,'#1f4f8f');ctx.fillStyle=sea;ctx.fillRect(x-R,y-R,2*R,2*R);
 ctx.fillStyle='#6fa85c';
 const blob=pts=>{ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(x+a*R,y+b*R):ctx.moveTo(x+a*R,y+b*R));ctx.closePath();ctx.fill();};
 blob([[-.12,-.62],[.12,-.6],[.18,-.42],[.08,-.3],[.22,-.18],[.3,.05],[.22,.32],[.1,.55],[0,.5],[-.05,.22],[-.2,.05],[-.3,-.12],[-.22,-.3],[-.28,-.46]]);
 blob([[.38,-.52],[.62,-.5],[.7,-.3],[.55,-.22],[.42,-.32]]);
 blob([[-.7,-.3],[-.5,-.4],[-.42,-.2],[-.55,.05],[-.72,0]]);
 ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=Math.max(1.5,R*.05);ctx.lineCap='round';
 for(const [a,b,c,d] of [[-.6,-.7,-.1,-.75],[-.1,.7,.45,.62],[.35,-.05,.75,.1],[-.75,.35,-.35,.42]]){ctx.beginPath();ctx.moveTo(x+a*R,y+b*R);ctx.quadraticCurveTo(x+(a+c)/2*R,y+((b+d)/2-.08)*R,x+c*R,y+d*R);ctx.stroke();}
 const night=ctx.createRadialGradient(x-R*.55,y-R*.5,R*.4,x-R*.2,y-R*.2,R*1.6);night.addColorStop(0,'rgba(0,10,30,0)');night.addColorStop(.55,'rgba(0,10,30,.15)');night.addColorStop(1,'rgba(0,10,30,.75)');
 ctx.fillStyle=night;ctx.fillRect(x-R,y-R,2*R,2*R);ctx.restore();
}
function drawHolography(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:16};}
 const small=w<520, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)';
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16, t=since;
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,size+12,h-size),{align:'center',size,weight:700,color:ink});};
 const m=Math.min(w,h);
 // The poster: a black hole on a deep night background, its horizon covered in glowing bits.
 if(preview){
  const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.max(w,h)*.7);g.addColorStop(0,'#16223d');g.addColorStop(1,'#05070d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let k=0;k<90;k++){ctx.fillStyle=`rgba(255,255,255,${.2+.5*hash(k*2.3)})`;ctx.beginPath();ctx.arc(w*hash(k*1.7),h*hash(k*3.1),.5+hash(k*5.3),0,TAU);ctx.fill();}
  holoHole(ctx,w/2,h/2,m*.36,3,{bits:700,spin:.4,glow:2,seed:5});return;
 }
 if(stage===0){
  // A box of 8 bits, then one exactly twice as wide holding 64.
  const two=since>at(1)-.3, cell=Math.min(w*.9/(small?7.6:8.6),h*.62/5.6);
  if(!two){const c=holoCube(ctx,w/2,h*.5,cell*1.4,2,t,3);words.push(['8 bits',w/2,h*.5+c.h*.62+16]);}
  else{const k=smooth((since-at(1)+.3)/.8), tall=h>w*1.05, cc=tall?Math.min(w*.9/5.6,h*.8/9.5):cell;
   // Side by side on wide stages; stacked on tall ones, so neither box crowds the other.
   const xa=tall?w/2:w/2-cc*3.3, ya=tall?h*.2:h*.52, xb=tall?w/2:w/2+cc*1.5, yb=tall?h*.62:h*.52;
   holoCube(ctx,xa,ya,cc,2,t,3);ctx.save();ctx.globalAlpha=k;const c=holoCube(ctx,xb,yb,cc,4,t,9);ctx.restore();
   words.push(['8 bits',tall?xa+cc*2.4:xa,tall?ya:ya+cc*1.6+16],['twice as wide: 64',xb,yb+c.h*.62+16]);}
 }
 else if(stage===1){
  // Earth squeezed smaller and smaller, its old size dashed, until it turns into a black hole (drawn larger than real).
  const u=smooth((since-.6)/Math.max(2,at(2)-.8)), R0=m*.3, R1=m*.045, R=R0*Math.pow(R1/R0,u), dark=smooth((u-.9)/.1), x=w/2, y=h*.52;
  if(u>.02&&dark<.5){ctx.setLineDash([5,6]);ctx.strokeStyle=`rgba(40,70,120,${.45*(1-2*dark)})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,R0,0,TAU);ctx.stroke();ctx.setLineDash([]);}
  if(dark<1){ctx.save();ctx.globalAlpha=1-dark;holoEarth(ctx,x,y,R);ctx.restore();}
  if(dark>0){ctx.save();ctx.globalAlpha=dark;holoHole(ctx,x,y,R*.8,t,{glow:1});ctx.restore();}
  words.push([dark>.5?'black hole':'Earth',x,dark>.5?y-R*1.6-16:y-Math.max(R,R0*(u>.02?1:0))-28]);
  if(dark>.5)words.push(['marble-sized',x,y+R*1.6+20]);
  if(u>.05&&dark<.5)words.push(['its old size',x,y+R0+18]);
 }
 else if(stage===2){
  // A book falls and vanishes behind the horizon; the horizon then grows (drawn far larger than real).
  const R0=m*.2, x=w/2, y=h*.56, fall=smooth((since-.5)/Math.max(2,at(1)+1.2)), grow=smooth((since-at(1)-1)/1.6), R=R0*(1+.28*grow);
  // It flies to the horizon's edge and shrinks into it there.
  if(fall<1){const ex=x+R0*.72, ey=y-R0*.72, bx=x+R0*2.2+(ex-x-R0*2.2)*fall, by=h*.1+(ey-h*.1)*fall, s=m*.08*(1-.75*smooth((fall-.6)/.4));ctx.save();ctx.translate(bx,by);ctx.rotate(fall*2.2);
   ctx.globalAlpha=1-smooth((fall-.7)/.3);ctx.fillStyle='#b4413a';ctx.fillRect(-s*.5,-s*.65,s,s*1.3);ctx.fillStyle='#f3ead8';ctx.fillRect(s*.38,-s*.6,s*.1,s*1.2);ctx.restore();
   if(fall<.75)words.push(['a book',bx,by-m*.08-12]);}
  holoHole(ctx,x,y,R,t,{glow:1});
  if(grow>0){ctx.setLineDash([5,5]);ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,R0,0,TAU);ctx.stroke();ctx.setLineDash([]);}
  if(grow>.3)words.push(['horizon grows',x+R*.95+(small?40:62),y-R*.75]);
 }
 else if(stage===3){
  // The horizon covered in bits, finer and finer: in reality each is far smaller than a proton.
  const n=since<at(1)-.2?160:since<at(2)-.2?420:1100, R=m*.3, cy=h*.56;
  holoHole(ctx,w/2,cy,R,t,{bits:n,spin:since*.1,glow:1,seed:7});
  words.push(['one bit per patch',w/2,Math.max(30,cy-R*1.35-14)]);
 }
 else if(stage===4){
  // Twice as wide, bits of the same size: four times as many.
  const R=Math.min(m*(small?.13:.15),w*.095), xa=w*.5-R*2.6, xb=w*.5+R*1.4, y=h*.54, dot=R*Math.sqrt(4/150)*.62;
  holoHole(ctx,xa,y,R,t,{bits:150,spin:since*.1,seed:3,dot});holoHole(ctx,xb,y,R*2,t,{bits:600,spin:since*.1,seed:9,dot});
  words.push(['1× wide: 150 bits',xa,y+R*1.35+20],['2× wide: 600 bits',xb,Math.min(h-14,y+R*2.35+20)]);
 }
 else{
  // A hologram: a flat film of fine fringes, and the 3D ball it shows floating just in front of it, ghostly.
  const fx=w*(small?.42:.44), fy=h*.52, fw=m*.42, fh=m*.56, sk=fw*.3, bx=fx+fw*.5+m*.2, by=fy-m*.02, br=m*.13, show=smooth((since-.4)/1.4);
  const film=()=>{ctx.beginPath();ctx.moveTo(fx-fw/2,fy-fh/2+sk*.3);ctx.lineTo(fx+fw/2,fy-fh/2-sk*.3);ctx.lineTo(fx+fw/2,fy+fh/2-sk*.3);ctx.lineTo(fx-fw/2,fy+fh/2+sk*.3);ctx.closePath();};
  ctx.save();film();const fg=ctx.createLinearGradient(fx-fw/2,0,fx+fw/2,0);fg.addColorStop(0,'#d3dbe8');fg.addColorStop(1,'#eef2f8');ctx.fillStyle=fg;ctx.fill();ctx.clip();
  // Swirled interference fringes: rings around two centres, like a recorded hologram.
  for(let k=1;k<46;k++){ctx.strokeStyle=`hsla(${(200+k*7+since*25)%360},55%,55%,${.22-.003*k})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(fx+fw*.1,fy-fh*.05,k*fw*.022,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(fx-fw*.15,fy+fh*.12,k*fw*.026,0,TAU);ctx.stroke();}
  ctx.restore();ctx.strokeStyle='rgba(40,60,90,.45)';ctx.lineWidth=1.5;film();ctx.stroke();
  const glow=ctx.createRadialGradient(bx,by,0,bx,by,br*1.8);glow.addColorStop(0,`rgba(120,170,255,${.35*show})`);glow.addColorStop(1,'rgba(120,170,255,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(bx,by,br*1.8,0,TAU);ctx.fill();
  ctx.save();ctx.globalAlpha=.6*show;ctx.beginPath();ctx.arc(bx,by,br,0,TAU);const bg=ctx.createRadialGradient(bx-br*.35,by-br*.4,br*.05,bx,by,br);bg.addColorStop(0,'#e8f1ff');bg.addColorStop(.3,'#7fa8ec');bg.addColorStop(1,'#3d66b8');ctx.fillStyle=bg;ctx.fill();
  ctx.clip();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;for(let yy=by-br;yy<by+br;yy+=4){ctx.beginPath();ctx.moveTo(bx-br,yy+(since*8)%4);ctx.lineTo(bx+br,yy+(since*8)%4);ctx.stroke();}ctx.restore();
  words.push(['flat film',fx-fw*.15,fy+fh/2+sk*.3+20],['3D image',bx,by-br-20]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// What a particle is (quantum field theory), in flat line art. A field is drawn as a sheet of fine lines seen in
// perspective: each line is one row of the field, lifted by the field's value there, drawn from far to near with the
// stage colour filled beneath it, so nearer rows hide the ones behind. A particle is a lump of ripple on the sheet, every
// lump of one field the same size; the vacuum's jitter is a faint, restless shimmer (drawn far larger than real).
const QFT_INK={light:'#2f5d8a',electron:'#a4502c',plain:'#4a3d2c'};
// The vacuum's shimmer: a few small waves running in different directions (u across, z into the picture).
function qftJitter(u,z,t,seed=1){let s=0;for(let n=0;n<10;n++){const a=hash(seed*7.3+n*1.37)*TAU,k=13+22*hash(seed*3.1+n*2.17),w=2.2+3.5*hash(n*3.71+seed);
 s+=Math.sin(k*(u*Math.cos(a)+z*1.7*Math.sin(a))+w*t+hash(n*5.13+seed)*TAU)/(1+n*.15);}return s*.034;}
// One lump: a smooth hill at (uc, zc); a dip if size is negative.
function qftLump(u,z,uc,zc,size=1){const du=(u-uc)/.1,dz=(z-zc)/.15;return size*.95*Math.exp(-(du*du+dz*dz));}
// A sheet's point on screen: rows bunch toward the far edge and narrow with distance; v lifts the point.
function qftProj(box,u,z,v){const p=.5+.5*z, y=box.y+box.H*Math.pow(z,1.25);return [box.x+box.W/2+u*box.W/2*p, y-v*box.amp*(.55+.45*z)];}
function qftSheet(ctx,box,field,{ink=QFT_INK.plain,bg,alpha=1,tints=[]}={}){
 const R=Math.round(clamp(box.H/6.2,20,54)), C=Math.round(clamp(box.W/4.5,60,180)), yb=box.y+box.H+box.amp;
 for(let j=0;j<R;j++){const z=j/(R-1),pts=[];
  for(let i=0;i<=C;i++){const u=i/C*2-1,edge=smooth((1-Math.abs(u))/.22);pts.push(qftProj(box,u,z,field(u,z)*edge));}
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const q of pts)ctx.lineTo(q[0],q[1]);ctx.lineTo(pts[C][0],yb);ctx.lineTo(pts[0][0],yb);ctx.closePath();ctx.fillStyle=bg;ctx.fill();
  ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.globalAlpha=alpha*(.2+.8*z);ctx.strokeStyle=ink;ctx.lineWidth=z>.55?1.3:1;ctx.stroke();ctx.globalAlpha=1;
  // Tinted lumps: the rows through a lump drawn again in its own colour, where the lump is.
  for(const tn of tints){const dz=Math.abs(z-tn.z);if(dz>.13)continue;ctx.beginPath();let on=false;
   // Short pieces, each as strong as the lump is there, so the colour fades out with the lump instead of ending in a wedge.
   ctx.strokeStyle=tn.ink;ctx.lineWidth=1.7;
   for(let i=0;i<C;i++){const u=(i+.5)/C*2-1,du=u-tn.u;if(Math.abs(du)>.3)continue;
    ctx.globalAlpha=alpha*(1-dz/.13)*(tn.a??1)*Math.exp(-Math.pow(du/.17,2));ctx.beginPath();ctx.moveTo(pts[i][0],pts[i][1]);ctx.lineTo(pts[i+1][0],pts[i+1][1]);ctx.stroke();}
   ctx.globalAlpha=1;}}
}
// Faint dotted trails on a sheet from where lumps were made (from) to where they are now.
function qftTrails(ctx,box,from,to,ink){ctx.save();ctx.setLineDash([2,4]);ctx.strokeStyle=ink;ctx.globalAlpha=.5;ctx.lineWidth=1.2;
 for(const [u,z] of to){ctx.beginPath();for(let k=0;k<=12;k++){const f=k/12,q=qftProj(box,from[0]+(u-from[0])*f,from[1]+(z-from[1])*f,0);k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);}ctx.stroke();}ctx.restore();}
// Short dotted tails behind lumps, pointing back the way they came (toward where they were made).
function qftTails(ctx,box,from,to,ink){ctx.save();ctx.setLineDash([2,4]);ctx.strokeStyle=ink;ctx.lineWidth=1.3;
 for(const [u,z] of to){const du=u-from[0],dz=z-from[1],l=Math.hypot(du,dz)||1,len=Math.min(l,.32);ctx.beginPath();
  for(let k=0;k<=8;k++){const f=k/8,q=qftProj(box,u-du/l*len*f,z-dz/l*len*f,0);k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);}ctx.globalAlpha=.6;ctx.stroke();}ctx.restore();}
// A faint glow joining two sheets where energy passes from one field to the other.
function qftBridge(ctx,topBox,botBox,ut,ub,a){const p=qftProj(topBox,ut[0],ut[1],0),q=qftProj(botBox,ub[0],ub[1],0),g=ctx.createLinearGradient(0,p[1],0,q[1]);
 g.addColorStop(0,`rgba(255,200,130,${.35*a})`);g.addColorStop(1,`rgba(255,200,130,${.6*a})`);ctx.fillStyle=g;ctx.beginPath();ctx.ellipse((p[0]+q[0])/2,(p[1]+q[1])/2,10,(q[1]-p[1])/2+6,0,0,TAU);ctx.fill();}
// A lump moving along a path: where it is at time t (u, z), or null before it starts.
const qftAt=(t,t0,u0,z0,du,dz)=>t<t0?null:[u0+du*(t-t0),z0+dz*(t-t0)];
function drawQFT(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||8)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||8)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], tag=(s,x,y,color='rgba(40,32,22,.88)')=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color});};
 const tall=h>w*1.1;
 // Layouts: one sheet, or two stacked (light's field above, the electron field below).
 const one={x:w*.05,y:h*(tall?.3:.2),W:w*.9,H:h*(tall?.42:.58)};one.amp=one.H*.34;
 const top={x:w*.12,y:h*(tall?.13:.07),W:w*.76,H:h*(tall?.26:.3)};top.amp=top.H*.42;
 const bot={x:w*.05,y:h*(tall?.52:.5),W:w*.9,H:h*(tall?.32:.36)};bot.amp=bot.H*.4;
 const P=(box,u,z,v=0)=>qftProj(box,u,z,v);
 // The poster: one field, three identical lumps rising from a faintly shimmering sheet.
 if(preview){const box={x:w*.02,y:h*.2,W:w*.96,H:h*.66};box.amp=box.H*.38;
  qftSheet(ctx,box,(u,z)=>qftJitter(u,z,1.3,4)*.6+qftLump(u,z,-.45,.45)+qftLump(u,z,.05,.7)+qftLump(u,z,.5,.38),{ink:QFT_INK.electron,bg});return;}
 const V=Physics.qftDraw, wrap=u=>((u+1.15)%2.3+2.3)%2.3-1.15, top1=one.y-52;
 // A label just above a lump's peak.
 const over=(box,u,z,dy=22)=>{const q=P(box,u,z,1);return [q[0],q[1]-dy];};
 // Twelve chapters, each with its picture: light's ripple; why a field is real; light's energy in whole steps; steps of
 // three colours; electrons; one electron spread out and caught whole; the vacuum; the mirrors; the electron's
 // magnetism, predicted and measured; making particles; many fields; and gravity's field, the one that won't fit.
 const pic=['ripple','field','lumps','colours','electrons','caught','vacuum','mirrors','precision','making','many','gravity'][stage]||'gravity';
 const loop=u=>((u+.92)%1.84+1.84)%1.84-.92;
 if(pic==='ripple'){
  // Light: a ripple running across a calm field, again and again, at light's speed in the picture.
  const period=6.5, rip=(u,z)=>{let v=0;for(let k=0;k<3;k++){const tt=t-.3-k*period;if(tt<0)continue;const uc=-1.4+tt*V.photon,d=(u-uc)/.22;v+=.55*Math.exp(-d*d)*Math.cos(9*(u-uc)+1.2);}return v;};
  qftSheet(ctx,one,rip,{ink:QFT_INK.light,bg});
  if(t>at(2)-.3)words.push(["light's field",w*.18,top1]);
 }
 else if(pic==='field'){
  // A charge wiggles at one place; the change spreads out as a ring at light's speed in the picture, and a compass
  // farther off twitches only when the ring reaches it (first line). While it travels, its energy is in the field
  // (second line). Then the whole sheet rolls gently: a value at every point (third line).
  const src=[-.62,.55], cmp=[.55,.55], t0=.9, arrive=t0+(cmp[0]-src[0])/V.photon;
  const roll=(u,z)=>(.42*Math.sin(2.1*u+.7+t*.22)*Math.cos(3.4*z-.5+t*.1)+.22*Math.sin(3.9*u-2.6*z+1.2-t*.17))*.8*smooth((t-at(2)+.6)/1.4);
  const t1=at(1)+.1, ringAt=(t0r,amp)=>(u,z)=>{const tt=t-t0r;if(tt<0)return 0;const R=V.photon*tt, r=Math.hypot(u-src[0],(z-src[1])*1.6), d=(r-R)/.12;return amp*Math.exp(-d*d)*Math.exp(-R*.35)*(1-smooth((R-1.2)/.4));};
  const ring1=ringAt(t0,.6), ring2=ringAt(t1,.5), ring=(u,z)=>ring1(u,z)+ring2(u,z);
  const bob=(tw)=>.55*Math.sin(TAU*(t-tw+.5))*smooth((t-tw+.7)/.3)*(1-smooth((t-tw-.2)/.3)), wig=bob(t0)+bob(t1), arrive2=t1+(cmp[0]-src[0])/V.photon, twitch=Math.exp(-Math.pow((t-arrive)/.4,2))+Math.exp(-Math.pow((t-arrive2)/.4,2));
  qftSheet(ctx,one,(u,z)=>roll(u,z)+ring(u,z)+qftLump(u,z,src[0],src[1],wig),{ink:QFT_INK.light,bg});
  // The charge (a dot) and the compass (a needle that swings as the ring passes).
  const qs=P(one,src[0],src[1],wig),qc=P(one,cmp[0],cmp[1],0),fade=1-.35*smooth((t-at(2)+.4)/.8);
  if(fade>0){ctx.save();ctx.globalAlpha=fade;ctx.fillStyle='#a4502c';ctx.beginPath();ctx.arc(qs[0],qs[1],5.5,0,TAU);ctx.fill();
   ctx.strokeStyle='rgba(46,58,70,.55)';ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(qc[0],qc[1],16,10,0,0,TAU);ctx.stroke();
   const ang=-Math.PI/2+.9*twitch*Math.sin(TAU*(t-(t<arrive2-1?arrive:arrive2))*1.5);ctx.strokeStyle='#2e3a46';ctx.lineWidth=2.4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(qc[0]-Math.cos(ang)*12,qc[1]-Math.sin(ang)*12);ctx.lineTo(qc[0]+Math.cos(ang)*12,qc[1]+Math.sin(ang)*12);ctx.stroke();
   ctx.fillStyle='#b23b2a';ctx.beginPath();ctx.arc(qc[0]+Math.cos(ang)*12,qc[1]+Math.sin(ang)*12,3,0,TAU);ctx.fill();ctx.restore();}
  words.push(["light's field",w*.16,top1]);
  words.push(['a charge',qs[0],qc[1]+34],['a compass',qc[0],qc[1]+34]);
  if(t>at(2)-.3)words.push(['a value at every point',w/2,P(one,0,1,0)[1]+30]);
  else if(t>t1+1.2&&t<arrive2){const R=V.photon*(t-t1),q=P(one,src[0]+R,src[1],0);words.push(['energy in the field',q[0],P(one,0,1,0)[1]+30]);}
 }
 else if(pic==='lumps'){
  // Whole lumps: a train of photons running across without stopping, one, then two, then three, all the same size.
  // They loop through the sheet's width, fading in at one edge and out at the other, so all three stay in view.
  // One wave of the field swings like a mass on a spring (first line); its energy can only climb a ladder of equal
  // steps, the swing growing with each (second line); then whole steps run across as photons (third line).
  const T92=ch?(ch.end-ch.start)*.92:14, born=[.5,0,-.5].map(u=>Math.max(at(2)-.2,T92-(u+.92)/V.photon)).sort((a,b)=>a-b), n=born.filter(b=>t>=b).length, sw=1-smooth((t-at(2)+.6)/.6);
  const level=t<at(1)+.3?1:1+Math.min(2,Math.floor((t-at(1)-.3)/1.5)), amp=.3*Math.sqrt(level), v0=sw*amp*Math.sin(TAU*t/1.2);
  const L=born.map((b,i)=>t<b?null:[loop(-.92+V.photon*(t-b)),.6]).filter(Boolean).map(([u,z])=>[u,z,smooth((.92-Math.abs(u))/.05)]);
  const swing=(u,z)=>sw>0?v0*Math.cos(u*3.9)*Math.exp(-((z-.6)*(z-.6))/.05):0;
  qftSheet(ctx,one,(u,z)=>L.reduce((v,[uc,zc,a])=>v+qftLump(u,z,uc,zc,a),0)+swing(u,z),{ink:QFT_INK.light,bg});
  {const ladder=t>at(1)-.2;ctx.save();ctx.globalAlpha=sw>0?sw:0;
   // The bead on its track, and, from the second line, a ladder of equal energy steps with the current one lit.
   const top0=P(one,0,.6,.3*Math.sqrt(3)),bot0=P(one,0,.6,-.3*Math.sqrt(3)),bead=P(one,0,.6,v0);
   ctx.strokeStyle='rgba(47,93,138,.35)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(top0[0],top0[1]);ctx.lineTo(bot0[0],bot0[1]);ctx.stroke();
   ctx.fillStyle=QFT_INK.light;ctx.beginPath();ctx.arc(bead[0],bead[1],6,0,TAU);ctx.fill();ctx.globalAlpha=sw>0?Math.max(sw,.7):.7;
   const lx=top0[0]+(small?44:64),ly0=bot0[1],step=(bot0[1]-top0[1])/4;
   if(ladder){ctx.strokeStyle='rgba(74,61,44,.4)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(lx,ly0);ctx.lineTo(lx,top0[1]);ctx.moveTo(lx+22,ly0);ctx.lineTo(lx+22,top0[1]);ctx.stroke();
    for(let k=1;k<=3;k++){const y=ly0-step*k;ctx.strokeStyle=(sw>0?k===level:k<=n)?'#2e6b46':'rgba(74,61,44,.35)';ctx.lineWidth=(sw>0?k===level:k<=n)?3:1.6;ctx.beginPath();ctx.moveTo(lx,y);ctx.lineTo(lx+22,y);ctx.stroke();}}
   ctx.restore();
   if(sw>.5&&t<at(1)-.2)words.push(['one wave, swinging',bead[0]+(small?80:96),P(one,0,.6,0)[1]-10]);
   else if(ladder)words.push([sw>.5?'equal steps of energy':'equal steps',lx+11,top0[1]-24]);}
  words.push(["light's field",w*.18,top1]);
  const row=P(one,0,.6,1);
  if(sw>.5){}
  else if(t<at(2)+2.6){if(n&&L.length){const nl=L[L.length-1],q=P(one,nl[0],nl[1],1);const ly=row[1]-48;words.push([`${n} lump${n>1?'s':''}`,clamp(q[0],Math.abs(Math.max(ly,size+12)-Math.max(top1,size+12))<30?w*.42:w*.2,w*.8),ly]);}}
  else words.push(['each lump: 1 photon',w/2,row[1]-48]);
 }
 else if(pic==='colours'){
  // Lumps of three colours, red, blue and then ultraviolet, side by side in one row, travelling together while the view
  // follows them (the field's faint shimmer slides back past them), each a
  // short train of waves spaced by its wavelength and drawn taller in proportion to its energy
  // (Physics.qftColourLump): the shorter the waves, the bigger the lump.
  const C=Physics.qftColour, set=[['red light',C.red,'#c2412d',0,0],['blue light',C.blue,'#2563c9',.6,1],['ultraviolet',C.ultraviolet,'#7c3aed',Math.max(1.4,at(2)-.6),2]];
  const S=set.filter(s=>t>=s[3]).map(([name,nm,ink,d,i])=>{const uc=-.52+.52*i;return {name,nm,zc:.6,ink,uc,a:smooth((t-d)/.6)};});
  const lump=(u,z,s)=>{const du=(u-s.uc)/.15,dz=(z-s.zc)/.09;return Physics.qftColourLump(s.nm)*s.a*Math.exp(-(du*du+dz*dz))*Math.cos(Physics.qftColourK(s.nm)*(u-s.uc));};
  qftSheet(ctx,one,(u,z)=>S.reduce((v,s)=>v+lump(u,z,s),0)+qftJitter(u+V.photon*t,z,0,12)*.12,{ink:QFT_INK.light,bg,tints:S.map(s=>({u:s.uc,z:s.zc,ink:s.ink,a:s.a}))});
  for(const s of S)if(s.a>.6){const q=P(one,s.uc,s.zc,Physics.qftColourLump(s.nm));words.push([s.name,q[0],q[1]-22]);}
  if(t>at(1)-.2)words.push(['shorter waves, more energy',w/2,P(one,0,1,0)[1]+30]);
 }
 else if(pic==='electrons'){
  // Two fields: light's (above) and the electron field (below), with three identical electrons drifting slowly, all in view.
  const E=[[-.58,.6,-.4,0],[.02,.6,.2,0],[.6,.6,.4,0]].map(([u0,z0,du,dz])=>[u0+du*V.drift*t,z0+dz*V.drift*t]);
  qftSheet(ctx,top,(u,z)=>qftJitter(u,z,t,6)*.15,{ink:QFT_INK.light,bg,alpha:.85});
  qftSheet(ctx,bot,(u,z)=>E.reduce((v,[uc,zc])=>v+qftLump(u,z,uc,zc),0)+qftJitter(u,z,t,7)*.15,{ink:QFT_INK.electron,bg});
  words.push(["light's field",w*.17,top.y-18],['electron field',w*.17,bot.y-18]);
  if(t>at(1)-.3&&t<at(2)-.2)words.push(['an electron',...over(bot,E[2][0],E[2][1])]);
  if(t>at(2)+.3)words.push(['same mass, same charge',w/2,bot.y+bot.H+bot.amp*.3+12]);
 }
 else if(pic==='caught'){
  // One electron's lump spreads out across its field, through both slits of a wall; beyond it the two spreading
  // ripples overlap in stripes. Then a screen takes the whole lump at one spot: a single dot.
  const xs=-.08, slits=[.36,.68], xd=.8, src=[-.74,.52], t0=.9, hit=Math.max(t0+2.5,at(2)-.3);
  const r0=slits.map(zs=>Math.hypot(xs-src[0],(zs-src[1])*1.5)), far=Math.max(...slits.map((zs,i)=>r0[i]+Math.hypot(xd-xs,0)));
  const R=Math.max(0,Math.min(t,hit)-t0)*far/(hit-t0), gone=Math.min(1,Math.max(0,(t-hit)/7))*.9, lump=1-smooth((t-t0)/.7);
  const wave=(r,Rr)=>{const d=(r-Rr)/.11;return Math.exp(-d*d)*Math.cos((r-Rr)*28);};
  const field=(u,z)=>{let v=qftLump(u,z,src[0],src[1],lump);if(R<=0||gone>=1)return v;const amp=.42*(1-gone);
   if(u<xs){const r=Math.hypot(u-src[0],(z-src[1])*1.5),open=Math.max(...slits.map(zs=>smooth((.06-Math.abs(z-zs))/.03)));v+=amp*wave(r,R)/Math.sqrt(1+r*2.5)*Math.max(smooth((xs-u)/.05),open);}
   else if(u<xd+.02){for(let i=0;i<2;i++){const r=Math.hypot(u-xs,(z-slits[i])*1.5);if(R>r0[i])v+=amp*.8*wave(r,R-r0[i])/Math.sqrt(1+(r+r0[i])*2.5);}}
   return v;};
  qftSheet(ctx,one,field,{ink:QFT_INK.electron,bg});
  // The wall with two slits, and the screen.
  ctx.save();ctx.lineCap='round';ctx.strokeStyle='rgba(60,46,32,.85)';ctx.lineWidth=4.5;
  for(const [z0,z1] of [[0,slits[0]-.06],[slits[0]+.06,slits[1]-.06],[slits[1]+.06,1]]){ctx.beginPath();for(let k=0;k<=20;k++){const q=P(one,xs,z0+(z1-z0)*k/20,0);k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);}ctx.stroke();}
  ctx.strokeStyle='rgba(60,46,32,.5)';ctx.lineWidth=6;const sa=P(one,xd,0,0),sb=P(one,xd,1,0);ctx.beginPath();ctx.moveTo(sa[0],sa[1]);ctx.lineTo(sb[0],sb[1]);ctx.stroke();ctx.restore();
  // Where it could have landed: faint bright and dark bands along the screen, from the two slits' ripples; and the
  // one dot where the screen took the whole lump.
  if(R>far*.97){const vis=smooth((R-far*.97)/(far*.06))*.35*(1-.7*smooth((t-hit)/.4));ctx.save();ctx.lineCap='butt';ctx.lineWidth=6;
   for(let k=0;k<40;k++){const z0=k/40,z1=(k+1)/40,zm=(z0+z1)/2,d1=Math.hypot(xd-xs,(zm-slits[0])*1.5)+r0[0],d2=Math.hypot(xd-xs,(zm-slits[1])*1.5)+r0[1],I=Math.pow(Math.cos((d1-d2)*14),2)*Math.exp(-Math.pow((zm-.52)/.45,2));
    const a=P(one,xd,z0,0),b=P(one,xd,z1,0);ctx.strokeStyle=`rgba(240,190,120,${(vis*I).toFixed(3)})`;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}ctx.restore();}
  const caught=smooth((t-hit)/.3);
  if(caught>0){const q=P(one,xd,.52,0),r=7+12*Math.exp(-(t-hit)*1.4),g=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],r*2.4);g.addColorStop(0,`rgba(255,196,110,${.95*caught})`);g.addColorStop(1,'rgba(255,196,110,0)');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(q[0],q[1],r*2.4,0,TAU);ctx.fill();ctx.fillStyle=`rgba(130,52,20,${caught})`;ctx.beginPath();ctx.arc(q[0],q[1],4,0,TAU);ctx.fill();}
  words.push(['electron field',w*.16,top1]);
  if(t<t0+.6){const q=P(one,src[0],src[1],1);words.push(['one electron',q[0],q[1]-26]);}
  if(t<at(1)-.2){const q=P(one,xs,0,0);words.push(['wall with two slits',q[0],q[1]-18]);}
  else if(caught<.3){const q=P(one,xd,0,0);words.push(['screen',q[0],q[1]-18]);}
  else if(t<hit-.2&&R>=Math.min(...r0))words.push(['through both slits at once',w/2,P(one,0,1,0)[1]+30]);
  else if(caught>.3){const q=P(one,xd,.52,0);words.push(['caught whole, at one spot',q[0]-(small?90:130),q[1]+30]);}
 }
 else if(pic==='vacuum'){
  // No lumps at all, yet the field never lies still: the vacuum's shimmer.
  const k=smooth((t-.4)/2.2);qftSheet(ctx,one,(u,z)=>qftJitter(u,z,t,2)*k,{ink:QFT_INK.light,bg});
  if(t>at(1)-.4)words.push(['no particles, still shimmering',w/2,top1]);
 }
 else if(pic==='mirrors'){
  // Side on: the field's shimmer as one line, with two mirrors close together. Outside, ripples of every length
  // shimmer, long swells included; between the mirrors only ripples pinned at both mirrors fit, so there is less
  // shimmer inside than out, and the busier outside pushes the mirrors together.
  const y0=h*.56, gap=Math.min(w*.16,90), xa=w/2-gap/2, xb=w/2+gap/2, A=Math.min(h*.07,30), show=smooth((t-at(0)-1.2)/1.2), push=smooth((t-at(2)+.4)/1.2);
  const out=x=>{let s=0;for(let n=0;n<10;n++){const k=TAU/(22+48*hash(n*1.7));s+=Math.sin(k*x+(1.5+2.5*hash(n*2.9))*t*1.6+hash(n*4.1)*TAU)/(1+n*.25);}
   for(let n=0;n<3;n++){const k=(1.2+1.4*n)/w*TAU;s+=.55*Math.sin(k*x+(.5+.3*n)*t+n*2.1);}return s*.38;};
  const ins=x=>{const u=(x-xa)/gap;let s=0;for(let n=1;n<=7;n++)s+=Math.sin(n*Math.PI*u)*Math.sin((2.4+.9*n)*t+n*1.7)*.95/Math.sqrt(n);return s;};
  ctx.lineWidth=1.6;ctx.strokeStyle=QFT_INK.light;ctx.beginPath();
  for(let x=w*.04;x<=w*.96;x+=2){const inside=x>xa&&x<xb, pin=1-show*Math.exp(-Math.pow(Math.min(Math.abs(x-xa),Math.abs(x-xb))/10,2)), v=(inside?ins(x)*show+out(x)*(1-show):out(x))*(inside?1:pin);const y=y0-v*A;x<=w*.04?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();
  if(t<at(1)-.2)words.push(['the field, seen side on',w*.24,y0+A*2.6+24]);
  if(show>0){ctx.globalAlpha=show;ctx.fillStyle='#5b4a35';for(const x of [xa,xb])ctx.fillRect(x-3,y0-A*2.6,6,A*5.2);ctx.globalAlpha=1;
   words.push([push>.5?'outside jiggles push in':'mirrors',w/2,y0-A*3.4-28]);if(t>=at(1)-.2)words.push(['fewer jiggles fit',w/2,y0+A*2.6+24]);}
  if(push>0){ctx.strokeStyle=`rgba(164,80,44,${.9*push})`;ctx.lineWidth=2.5;for(const [x,d] of [[xa-14,1],[xb+14,-1]]){const x1=x-d*Math.min(46,w*.07);ctx.beginPath();ctx.moveTo(x1,y0-A*3.4);ctx.lineTo(x,y0-A*3.4);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x,y0-A*3.4);ctx.lineTo(x-d*8,y0-A*3.4-6);ctx.lineTo(x-d*8,y0-A*3.4+6);ctx.closePath();ctx.fillStyle=`rgba(164,80,44,${.9*push})`;ctx.fill();}}
 }
 else if(pic==='precision'){
  // The electron's magnetism: the predicted value appears during the first line, the measured one digit by digit under
  // it during the second, and each matching pair is joined as it appears (Physics.qftElectronG; every digit agrees).
  const G=Physics.qftElectronG, digits=G.agreed.replace(/^(\d\.)(\d{3})(\d{3})(\d{3})(\d+)$/,'$1$2 $3 $4 $5').split(''), fs=Math.min(w/15,h/7,64);
  const reveal=(t0)=>Math.min(digits.length,Math.max(0,Math.floor((t-t0)*4))), n1=reveal(.5), n2=reveal(at(1)-.2);
  ctx.save();ctx.font=`600 ${fs}px ${FONT}`;ctx.textBaseline='middle';const cw=ctx.measureText('0').width*1.02, wid=d=>d==='.'?cw*.45:d===' '?cw*.4:cw, xs=[];let acc=0;for(const d of digits){xs.push(acc);acc+=wid(d);}
  const x0=w/2-(acc+cw*1.2)/2, rows=[h*.4,h*.62];
  rows.forEach((y,r)=>{const n=r?n2:n1;digits.forEach((d,i)=>{if(d===' ')return;ctx.fillStyle=i<n?(r&&i<n1?'#2e6b46':'#4a3d2c'):'rgba(74,61,44,.13)';ctx.fillText(i<n?d:'·',x0+xs[i],y);});
   if(n>=digits.length){ctx.fillStyle='rgba(74,61,44,.5)';ctx.fillText('…',x0+acc,y);}});
  for(let i=0;i<Math.min(n1,n2);i++){if(digits[i]===' '||digits[i]==='.')continue;const x=x0+xs[i]+cw/2;ctx.strokeStyle='rgba(46,107,70,.32)';ctx.lineWidth=Math.max(2,cw*.12);ctx.beginPath();ctx.moveTo(x,rows[0]+fs*.42);ctx.lineTo(x,rows[1]-fs*.42);ctx.stroke();}
  ctx.restore();
  words.push(["predicted: electron's magnetism",w/2,rows[0]-fs*.95]);
  if(t>at(1)-.4)words.push(['measured',w/2,rows[1]+fs*.95]);
  if(n2>=digits.length)words.push([`${G.agreed.replace(/[^0-9]/g,'').length} digits agree`,w/2,Math.min(h-30,rows[1]+fs*1.9)]);
 }
 else if(pic==='making'){
  // A crash: two lumps meet with a flash; from its energy new lumps appear there and move out: a new electron and
  // positron pair and the first two slowly in the electron field, and two photons racing off in light's field. Each
  // has a short tail pointing back to the crash, which keeps a soft glow.
  const tc=Math.max(1.1/V.electronIn,(ch?(ch.end-ch.start)*.92:12)-1.8), sp=1.1/tc, pre=t<tc, a=[[-1.1+sp*t,.55],[1.1-sp*t,.55]];
  const flash=t>tc?Math.exp(-(t-tc)*.7)*smooth((t-tc)/.15):0, out=t>tc+.1?t-tc-.1:-1, gr=out<0?0:smooth(out/.6);
  const dirB=[[1,.4],[-1,-.4],[.55,-.5],[-.55,.5]].map(([a,b])=>{const l=Math.hypot(a,b*1.4);return [a/l,b/l];}), dirT=[[1,-.25],[-1,.25]];
  const B=out<0?[]:dirB.map(([a,b])=>[.1*a+V.electronOut*out*a,.55+.1*b+V.electronOut*out*b]), o2=Math.min(out,2.5), raw=out<0?[]:dirT.map(([a,b])=>[.1*a+V.photon*out*a,.5+.1*b+V.photon*o2*b*.6]), Tp=raw.map(([u,z])=>[wrap(u),z]);
  const glow=Math.max(flash,out>0?.3:0);
  // The stir: while the first line plays, the left electron bobs and each bob sends a ring across light's field above it.
  const stir=t<at(1)-.2, bobs=[at(0)+.4,at(0)+2.2], stirRing=(u,z)=>stir?bobs.reduce((v,tb)=>{const tt=t-tb;if(tt<0)return v;const R=V.photon*tt,r=Math.hypot(u-a[0][0],(z-.5)*1.6),d=(r-R)/.12;return v+.45*Math.exp(-d*d)*Math.exp(-R*.6);},0):0;
  const bobH=stir?.35*bobs.reduce((v,tb)=>v+Math.max(0,Math.sin(Math.PI*Math.min(1,Math.max(0,(t-tb)/.6)))),0):0;
  if(stir&&t>at(0)+.3){const q1=P(top,a[0][0],.5,0),q2=P(bot,a[0][0],.55,0);ctx.save();ctx.strokeStyle='rgba(230,140,60,.8)';ctx.lineWidth=2.5;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(q1[0],q1[1]);ctx.lineTo(q2[0],q2[1]);ctx.stroke();ctx.restore();}
  qftSheet(ctx,top,(u,z)=>Tp.reduce((v,[uc,zc])=>v+qftLump(u,z,uc,zc,gr),0)+stirRing(u,z)+qftJitter(u,z,t,8)*.15,{ink:QFT_INK.light,bg});
  if(out>0)qftTrails(ctx,top,[0,.5],raw.filter(([u])=>Math.abs(u)<1.05),QFT_INK.light);
  if(out>0)qftBridge(ctx,top,bot,[0,.5],[0,.55],Math.max(.45,flash));
  qftSheet(ctx,bot,(u,z)=>(pre?a.reduce((v,q,i)=>v+qftLump(u,z,q[0],q[1],1+(i?0:bobH)),0):0)+B.reduce((v,[uc,zc])=>v+qftLump(u,z,uc,zc,gr),0)+qftJitter(u,z,t,9)*.15,{ink:QFT_INK.electron,bg});
  if(out>0)qftTails(ctx,bot,[0,.55],B,QFT_INK.electron);
  if(glow>0){const q=P(bot,0,.55,0),r=Math.min(w,h)*.16,g=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],r);g.addColorStop(0,`rgba(255,190,110,${.95*glow})`);g.addColorStop(1,'rgba(255,190,110,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(q[0],q[1],r,0,TAU);ctx.fill();}
  words.push(["light's field",w*.17,top.y-18],['electron field',w*.17,bot.y-18]);
  if(t>tc-1&&t<tc+1.2&&out<.4){const q=P(bot,0,.55,1);words.push(['a crash',q[0],q[1]-30]);}
  if(out>.4&&B.length){const q1=P(bot,B[2][0],B[2][1],1),q2=P(bot,B[3][0],B[3][1],1);words.push(['new particles',(q1[0]+q2[0])/2,Math.min(q1[1],q2[1])-26]);}
  if(stir&&t>at(0)+.6){const q=P(bot,a[0][0],.55,0);words.push(['a charge stirs light',Math.max(q[0],small?w*.64:w*.46),(top.y+top.H+top.amp*.3+bot.y)/2]);}
  if(t>at(2)-.2&&out>.4){const q=P(bot,0,.55,0);words.push(['E = mc²',q[0]+(small?70:110),q[1]-10]);}
 }
 else{
  // The last two chapters. Resting and passing lumps on light's field and the electron field stand for everything else.
  const rest=[[-.55,.68],[.5,.36]], pass=[[wrap(-.55+V.photon*(t+6)),.7],[wrap(.6+V.photon*(t+6)),.35]], edge=u=>smooth((.9-Math.abs(u))/.12);
  const lumpsTop=(u,z)=>pass.reduce((v,[uc,zc])=>v+qftLump(u,z,uc,zc,edge(uc)),0)+qftJitter(u,z,t,3)*.15;
  const lumpsBot=(u,z)=>rest.reduce((v,[uc,zc])=>v+qftLump(u,z,uc,zc),0)+qftJitter(u,z,t,5)*.15;
  if(pic==='many'){
   // Two of many fields, with faint others behind them. Then the weak field slides down into light's field and the two
   // become one, as they do at high energy (electroweak).
   const TB=tall?{x:w*.12,y:h*.27,W:w*.76,H:h*.2}:{x:w*.12,y:h*.3,W:w*.76,H:h*.22}, BB=tall?{x:w*.05,y:h*.56,W:w*.9,H:h*.26}:{x:w*.05,y:h*.6,W:w*.9,H:h*.26};TB.amp=TB.H*.42;BB.amp=BB.H*.4;
   const k=smooth((t-at(1)+.2)/1.8), W0=tall?{x:w*.14,y:h*.05,W:w*.72,H:h*.15}:{x:w*.16,y:h*.04,W:w*.68,H:h*.16}, W0Box={...W0,amp:W0.H*.42}, WB={};for(const key of ['x','y','W','H'])WB[key]=W0[key]+(TB[key]-W0[key])*k;WB.amp=WB.H*.42;
   const ghost=(b,dx,dy)=>({x:b.x+w*dx,y:b.y-h*dy,W:b.W*.94,H:b.H*.9,amp:b.amp*.9}), g=smooth((t-.3)/1.2);
   if(k>.2){ctx.save();ctx.setLineDash([4,5]);ctx.globalAlpha=.6*smooth((k-.2)/.4);ctx.strokeStyle='#7a5c9e';ctx.lineWidth=1.4;
    const c=[P(W0Box,-1,0,0),P(W0Box,1,0,0),P(W0Box,1,1,0),P(W0Box,-1,1,0)];ctx.beginPath();c.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.stroke();ctx.setLineDash([]);
    const ax=w*.78,a0=P(W0Box,0,1,0)[1]+8,a1=TB.y-4;ctx.beginPath();ctx.moveTo(ax,a0);ctx.lineTo(ax,a1);ctx.stroke();ctx.beginPath();ctx.moveTo(ax-6,a1-8);ctx.lineTo(ax,a1);ctx.lineTo(ax+6,a1-8);ctx.stroke();ctx.restore();}
   if(k<1)qftSheet(ctx,WB,(u,z)=>qftJitter(u,z,t,23)*.2,{ink:'#7a5c9e',bg,alpha:1-k*.85});
   qftSheet(ctx,TB,lumpsTop,{ink:k>.95?'#55588f':QFT_INK.light,bg});
   qftSheet(ctx,BB,lumpsBot,{ink:QFT_INK.electron,bg});
   words.push([k>.95?'light and weak, joined':"light's field",w*.17,TB.y-18],['electron field',w*.17,BB.y-18]);
   words.push(['weak field',w*.17,(k<.5?WB.y:W0.y)-14]);
   if(g>.5)words.push(['many more fields',w/2,BB.y+BB.H+BB.amp*.3+12]);
  }
  else{
   // Gravity: the other fields ripple across space; beneath them space and time itself, drawn dashed, bends into a well
   // under a mass. There is no full quantum theory of it yet.
   const k=smooth((t-.3)/1.6);
   const TB=tall?{x:w*.14,y:h*.07,W:w*.72,H:h*.17}:{x:w*.14,y:h*.05,W:w*.72,H:h*.18}, BB={x:w*.08,y:h*.3,W:w*.84,H:h*.2}, GB=tall?{x:w*.04,y:h*.6,W:w*.92,H:h*.25}:{x:w*.04,y:h*.6,W:w*.92,H:h*.26};
   TB.amp=TB.H*.42;BB.amp=BB.H*.4;GB.amp=GB.H*.5;
   const well=(u,z)=>-1.1*k*Math.exp(-(u*u/.05+(z-.55)*(z-.55)/.05));
   const sag=(u,z)=>-.35*k*Math.exp(-(u*u/.06+(z-.55)*(z-.55)/.08));
   qftSheet(ctx,TB,(u,z)=>lumpsTop(u,z)+sag(u,z),{ink:QFT_INK.light,bg});
   qftSheet(ctx,BB,(u,z)=>lumpsBot(u,z)+sag(u,z),{ink:QFT_INK.electron,bg});
   if(k>0){ctx.save();ctx.setLineDash([6,5]);qftSheet(ctx,GB,well,{ink:'#5f554a',bg,alpha:.9*k});ctx.restore();
    const q=P(GB,0,.55,well(0,.55));ctx.fillStyle=`rgba(74,61,44,${k})`;ctx.beginPath();ctx.arc(q[0],q[1]-7,7,0,TAU);ctx.fill();}
   words.push(["light's field",w*.17,TB.y-16],['electron field',w*.17,BB.y-16]);
   if(k>.4)words.push(['spacetime itself, bending',w/2,GB.y-14]);
  }
 }
 for(const [s,x,y,c] of words)tag(s,x,y,c);
}

// Atoms (kind atoms): why a wall stops your hand when atoms are nearly empty. Electron clouds are drawn as soft glowing
// density around a tiny nucleus, on a light stage: the pull and the jiggle that set an atom's size, the rule that no two
// electrons share a cloud shape, the push that rule makes, the colours atoms give off, and what holds up dead stars.
const ATOM_INK={cloud:'109,40,217',core:'#b4532a',ink:'#3b2f55',dot:'#4c1d95'};
// A soft electron cloud: a glow fading out from the centre.
function atomCloud(ctx,x,y,r,{col=ATOM_INK.cloud,a=1,squash=1,rot=0}={}){
 if(r<=0||a<=0)return;ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(1,squash);
 const g=ctx.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,`rgba(${col},${.5*a})`);g.addColorStop(.45,`rgba(${col},${.3*a})`);g.addColorStop(.8,`rgba(${col},${.1*a})`);g.addColorStop(1,`rgba(${col},0)`);
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();ctx.restore();
}
// The electron's wave inside its cloud, as a wavy loop standing in place: always the same number of wiggles, so a
// smaller cloud holds a shorter wave and its wiggles crowd together.
function atomRipples(ctx,x,y,r,a=1,n=9,ph=0){if(r<=0||a<=0)return;ctx.save();ctx.strokeStyle=`rgba(76,29,149,${.5*a})`;ctx.lineWidth=1.6;ctx.beginPath();
 for(let i=0;i<=180;i++){const q=i/180*TAU, rr=r*.62+r*.07*Math.sin(n*q)*Math.cos(ph);i?ctx.lineTo(x+Math.cos(q)*rr,y+Math.sin(q)*rr):ctx.moveTo(x+Math.cos(q)*rr,y+Math.sin(q)*rr);}ctx.closePath();ctx.stroke();ctx.restore();}
// A wavy loop round an ellipse: the extra electrons' squeezed wave in the overlap of two pressed atoms.
function atomLoop(ctx,x,y,rx,ry,n,amp,col,ph=0){ctx.save();ctx.strokeStyle=col;ctx.lineWidth=1.8;ctx.beginPath();
 for(let i=0;i<=240;i++){const q=i/240*TAU, k=1+amp*Math.sin(n*q)*Math.cos(ph);i?ctx.lineTo(x+Math.cos(q)*rx*k,y+Math.sin(q)*ry*k):ctx.moveTo(x+Math.cos(q)*rx*k,y+Math.sin(q)*ry*k);}ctx.closePath();ctx.stroke();ctx.restore();}
// A nucleus with its charge shown: a small pale disc with n plus signs.
function atomNucleus(ctx,x,y,ss,n=2,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='rgba(250,226,205,1)';ctx.strokeStyle='rgba(180,83,42,1)';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y,ss*1.25,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
 for(let i=0;i<n;i++)atomSign(ctx,x+(i-(n-1)/2)*ss*1.1,y,true,ss*.7,'rgba(160,62,24,.95)',a);}
function atomCore(ctx,x,y,s=3,a=1){ctx.save();ctx.globalAlpha=a;ctx.fillStyle=ATOM_INK.core;ctx.beginPath();ctx.arc(x,y,s,0,TAU);ctx.fill();ctx.restore();}
function atomDot(ctx,x,y,s=3.8,a=1,col=ATOM_INK.dot){ctx.save();ctx.globalAlpha=a;ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,s,0,TAU);ctx.fill();ctx.restore();}
function atomArrow(ctx,x0,y0,x1,y1,col,lw=2.2){const a=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(a-.45)*9,y1-Math.sin(a-.45)*9);ctx.lineTo(x1-Math.cos(a+.45)*9,y1-Math.sin(a+.45)*9);ctx.closePath();ctx.fill();ctx.restore();}
// A charge sign drawn as two short strokes: '+' for the nucleus, '-' for electrons.
function atomSign(ctx,x,y,plus,s,col,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=Math.max(1.6,s*.28);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-s/2,y);ctx.lineTo(x+s/2,y);if(plus){ctx.moveTo(x,y-s/2);ctx.lineTo(x,y+s/2);}ctx.stroke();ctx.restore();}
// A right hand seen from the back, fingers up and palm flat on a wall: (x, y) is the palm's centre, s its scale, and the
// arm runs down to y0 (below the stage). Each part is painted twice, a little wider in a darker tone first, for an edge.
function atomHand(ctx,x,y,s,y0){
 const fingers=[[-20,44],[-6.5,52],[7,48],[20,38]];
 const parts=grow=>{ctx.lineCap='round';
  ctx.lineWidth=48*s+grow;ctx.beginPath();ctx.moveTo(x,y+20*s);ctx.lineTo(x-14*s,y0);ctx.stroke();
  for(const [dx,len] of fingers){ctx.lineWidth=12.5*s+grow;ctx.beginPath();ctx.moveTo(x+dx*s,y-16*s);ctx.lineTo(x+dx*1.12*s,y-(16+len)*s);ctx.stroke();}
  ctx.lineWidth=14*s+grow;ctx.beginPath();ctx.moveTo(x-19*s,y-2*s);ctx.lineTo(x-44*s,y-27*s);ctx.stroke();
  ctx.beginPath();ctx.ellipse(x,y,26*s+grow/2,30*s+grow/2,0,0,TAU);ctx.fill();};
 ctx.save();ctx.translate(3*s,4*s);ctx.strokeStyle=ctx.fillStyle='rgba(40,24,60,.16)';parts(4*s);ctx.restore();
 ctx.save();ctx.strokeStyle=ctx.fillStyle='rgba(122,72,44,.62)';parts(2.6);ctx.strokeStyle=ctx.fillStyle='#e9bb98';parts(0);
 ctx.strokeStyle='rgba(122,72,44,.35)';ctx.lineWidth=1.1;for(const [dx,len] of fingers){const fy=y-(16+len*.5)*s, fx=x+dx*1.06*s;ctx.beginPath();ctx.moveTo(fx-3.5*s,fy);ctx.lineTo(fx+3.5*s,fy);ctx.stroke();}
 ctx.restore();
}
// A brick wall face on: a pale rectangle with staggered courses.
function atomWall(ctx,wx,wy,ww,wh,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#ddd2ea';ctx.fillRect(wx,wy,ww,wh);ctx.strokeStyle='rgba(59,47,85,.22)';ctx.lineWidth=1;const bh=wh/10;
 for(let r=0;r<=10;r++){const y=wy+r*bh;ctx.beginPath();ctx.moveTo(wx,y);ctx.lineTo(wx+ww,y);ctx.stroke();if(r<10)for(let x=wx+(r%2?ww/8:0);x<wx+ww;x+=ww/4){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+bh);ctx.stroke();}}ctx.restore();}
function drawAtoms(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||5)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||5)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y,color='rgba(40,32,22,.88)')=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color});};
 const cx=w/2, cy=h*.5, R=Math.min(w,h)*.3, P=Physics, ink=ATOM_INK.ink, PULL='rgba(180,83,42,.88)', JIG='rgba(109,40,217,.85)';
 // An energy meter along the bottom: an outlined track that fills, named on its left.
 const meter=(lab,v,a=1)=>{if(a<=0)return;const mx0=cx-w*.06, mx1=cx+w*.24, my=h-22;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='rgba(59,47,85,.1)';ctx.fillRect(mx0,my-4,mx1-mx0,8);ctx.fillStyle=PULL;ctx.fillRect(mx0,my-4,(mx1-mx0)*clamp(v),8);ctx.strokeStyle='rgba(59,47,85,.5)';ctx.lineWidth=1.2;ctx.strokeRect(mx0,my-4,mx1-mx0,8);ctx.restore();if(a>.5)words.push([lab,mx0-half(lab)-4,my]);};
 const pic=['wall','neutral','squeeze','push','room'][stage]||'room';
 // The poster: two atoms pressed together, a bright seam of squeezed waves where they meet.
 if(preview){const r=Math.min(w,h)*.34;atomCloud(ctx,w*.33,h*.52,r,{a:1.1});atomCloud(ctx,w*.67,h*.52,r,{a:1.1});
  ctx.save();ctx.translate(w*.5,h*.52);ctx.scale(1,h*.36/14);const g=ctx.createRadialGradient(0,0,0,0,0,14);g.addColorStop(0,'rgba(255,240,220,.9)');g.addColorStop(1,'rgba(255,240,220,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.fill();ctx.restore();
  atomCore(ctx,w*.33,h*.52,3.5);atomCore(ctx,w*.67,h*.52,3.5);return;}
 if(pic==='wall'){
  // A hand pressed flat on a brick wall (first line); the view zooms into the wall, a field of faint clouds round tiny
  // nuclei, and settles on one atom: a tiny nucleus in a wide, faint cloud of electrons (second and third).
  const z=smooth((t-at(1)+.3)/.9), one=smooth((t-at(1)-1.4)/.9);
  const ww=w*.56, wx=(w-ww)/2, wy=h*.08, wh=h*.84, s=Math.min(w,h)*.0042;
  if(z<1){atomWall(ctx,wx,wy,ww,wh,1-smooth(z*1.8));if(t<at(1)-.3)words.push(['a wall',cx,wy+22]);}
  if(z>0&&one<1){const n=small?5:7, g1=Math.min(w/n,h/3.4), g0=ww/(n+1), g=g0+(g1-g0)*z, zc=smooth((z-.4)/.6), ca=smooth((z-.35)/.5);
   ctx.save();ctx.globalAlpha=smooth((z-.25)*2.5)*(1-one);
   for(let i=-1;i<=n;i++)for(let j=-1;j<=4;j++){const x=cx+(i-(n-1)/2)*g, y=h*.5+(j-1.5)*g;atomCloud(ctx,x,y,g*.6,{a:.8});atomCore(ctx,x,y,1.4,ca);}ctx.restore();
   if(z>.3&&one<.3)words.push(['atoms in the wall',cx,h*.5-g]);}
  if(z<.4){ctx.save();ctx.globalAlpha=1-smooth(z*3);atomHand(ctx,cx-w*.04,h*.56,s,h+40);ctx.restore();}
  if(one>0){const rc=R*1.15;ctx.save();ctx.globalAlpha=one;atomCloud(ctx,cx,cy,rc,{a:.28});atomCore(ctx,cx,cy,1.8);ctx.strokeStyle='rgba(180,83,42,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,4.5,0,TAU);ctx.stroke();ctx.restore();
   if(one>.5){ctx.save();ctx.strokeStyle='rgba(59,47,85,.5)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(cx+5,cy-5);ctx.lineTo(cx+R*.5,cy-R*.55);ctx.stroke();ctx.restore();
    words.push(['nucleus',cx+R*.55,cy-R*.62]);words.push(['a cloud of electrons',cx,cy+rc*.88]);}}
 }
 else if(pic==='neutral'){
  // Two atoms drifting toward each other. Each holds two electrons (minus signs in its cloud, first line) and a nucleus
  // carrying two plus charges (a small disc with two plus signs, second): overall neutral, so nothing pushes them apart
  // as they come close (third). The same two-electron atom is the full atom pressed in the push chapter.
  const Rn=Math.min(R*.62,w*.17), sep0=Rn*3.6, sep1=Rn*1.85, drift=smooth((t-at(0))/Math.max(3,at(2)-at(0)+2.5)), sep=sep0+(sep1-sep0)*drift;
  const mi=smooth((t-at(0)-.3)/.6), pl=smooth((t-at(1)+.2)/.6), ss=Math.max(8,Math.min(11,Rn*.11));
  for(const s of [-1,1]){const x=cx+s*sep/2;atomCloud(ctx,x,cy,Rn,{a:.85});
   for(const sy of [-1,1]){const ey=cy+sy*Rn*.55;atomDot(ctx,x,ey,ss*.55,mi);atomSign(ctx,x,ey,false,ss*.55,'rgba(255,255,255,.95)',mi);}
   ctx.save();ctx.fillStyle=`rgba(250,226,205,${.4+.6*pl})`;ctx.strokeStyle=`rgba(180,83,42,${.35+.65*pl})`;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,cy,ss*1.25,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
   if(pl<1)atomCore(ctx,x,cy,3,1-pl);
   for(const o of [-1,1])atomSign(ctx,x+o*ss*.55,cy,true,ss*.7,'rgba(160,62,24,.95)',pl);
   if(pl>.5)words.push(['neutral',x,cy+Rn+16]);}
  const top=cy-Rn-22;
  if(t>at(2)-.2)words.push(['what stops them?',cx,top]);else if(pl>.5)words.push(['two plus, two minus',cx,top]);else if(mi>.5)words.push(['electrons: negative',cx,top]);
 }
 else if(pic==='squeeze'){
  // First, a cloud squeezed from both sides: its wave's rings crowd and the energy meter rises (first line). Then a
  // guitar string shortened by a fingertip vibrates faster (second). Last, the atom again:
  // the nucleus pulls the cloud in, the squeezed wave pushes back, and it settles at one size (third).
  const toB=smooth((t-at(1)+.3)/.6), toC=smooth((t-at(2)+.3)/.6), aA=1-toB, aB=toB*(1-toC), aC=toC;
  const sA=smooth((t-at(0)-1.2)/2.4), rr=R*(1-.5*sA), eA=(P.atomJiggle(rr)/P.atomJiggle(R)-1)/3;
  if(aA>0){ctx.save();ctx.globalAlpha=aA;if(sA>.05){ctx.save();ctx.strokeStyle='rgba(59,47,85,.35)';ctx.setLineDash([4,5]);ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(cx,cy,R*.85,0,TAU);ctx.stroke();ctx.restore();}
   atomCloud(ctx,cx,cy,rr,{a:1});atomRipples(ctx,cx,cy,rr,.8,9,t*3*R/rr);atomCore(ctx,cx,cy,3);
   for(const s of [-1,1])atomArrow(ctx,cx+s*(rr*.85+R*.42),cy,cx+s*rr*.85,cy,ink,2.2);ctx.restore();
   if(aA>.5&&sA>.3)words.push(['squeezed: a shorter wave',cx,cy-R*.85-18]);}
  const x0=cx-Math.min(w*.32,R*1.6), x1=cx+Math.min(w*.32,R*1.6), sB=smooth((t-at(1)-.5)/2.4), xf=x1-(x1-x0)*.5*sB, L=xf-x0;
  if(aB>0){ctx.save();ctx.globalAlpha=aB;ctx.fillStyle=ink;ctx.fillRect(x0-4,cy-14,6,28);ctx.fillRect(x1-2,cy-14,6,28);
   const amp=R*.3*(L/(x1-x0)), om=7*(x1-x0)/L;
   // The faint envelope of the swing, so a still frame shows the string vibrating.
   ctx.save();ctx.fillStyle='rgba(59,47,85,.08)';ctx.beginPath();for(let x=x0;x<=xf;x+=2)ctx.lineTo(x,cy-amp*Math.sin(Math.PI*(x-x0)/L));for(let x=xf;x>=x0;x-=2)ctx.lineTo(x,cy+amp*Math.sin(Math.PI*(x-x0)/L));ctx.fill();ctx.restore();
   ctx.strokeStyle=ink;ctx.lineWidth=2.6;ctx.beginPath();
   for(let x=x0;x<=xf;x+=2){const y=cy+amp*Math.sin(Math.PI*(x-x0)/L)*Math.cos(om*t);x===x0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.lineTo(xf,cy);ctx.lineTo(x1,cy);ctx.stroke();
   // A fingertip pressing the string from above: a short finger in skin tone with a nail.
   const fx0=xf+R*.32, fy0=cy-R*.85, fy1=cy-13, fa=Math.atan2(fy1-fy0,xf-fx0);ctx.lineCap='round';ctx.strokeStyle='rgba(122,72,44,.62)';ctx.lineWidth=28;ctx.beginPath();ctx.moveTo(fx0,fy0);ctx.lineTo(xf,fy1);ctx.stroke();ctx.strokeStyle='#e9bb98';ctx.lineWidth=25;ctx.stroke();
   const ux=Math.cos(fa), uy=Math.sin(fa), mx=fx0+(xf-fx0)*.45, my=fy0+(fy1-fy0)*.45;ctx.strokeStyle='rgba(122,72,44,.35)';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(mx-uy*7,my+ux*7);ctx.lineTo(mx+uy*7,my-ux*7);ctx.stroke();
   ctx.fillStyle='rgba(255,236,226,.9)';ctx.strokeStyle='rgba(122,72,44,.4)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(xf-ux*7,fy1-uy*7,5.5,7.5,fa-Math.PI/2,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
   if(aB>.5)words.push(['shorter string, faster jiggle',cx,cy-R*1.05]);}
  meter('energy cost',eA,aA);
  if(aC>0){const settle=smooth((t-at(2)-.2)/1.8), osc=Math.sin(t*1.4)*(1-settle), rc=R*(.95+.3*osc);
   ctx.save();ctx.globalAlpha=aC;atomCloud(ctx,cx,cy,rc,{a:1});ctx.save();ctx.lineWidth=2;atomRipples(ctx,cx,cy,rc,1.4,12,0);ctx.restore();atomCore(ctx,cx,cy,3);
   const pull=1-.6*Math.max(0,-osc), push=.6+Math.max(0,-osc)*1.4;
   for(let k=0;k<6;k++){const a=k/6*TAU+.3, c=Math.cos(a), sn=Math.sin(a), b=a+TAU/12, cb=Math.cos(b), sb=Math.sin(b);
    ctx.save();ctx.strokeStyle='rgba(194,65,12,.25)';ctx.setLineDash([2,4]);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx+c*rc*.42,cy+sn*rc*.42);ctx.lineTo(cx+c*7,cy+sn*7);ctx.stroke();ctx.restore();
    atomArrow(ctx,cx+c*rc*(.7+.04*pull),cy+sn*rc*(.7+.04*pull),cx+c*rc*.44,cy+sn*rc*.44,PULL);
    atomArrow(ctx,cx+cb*rc*.7,cy+sb*rc*.7,cx+cb*rc*(.84+.1*push),cy+sb*rc*(.84+.1*push),JIG);}
   ctx.restore();
   if(aC>.5){const a1=.3+Math.PI, s1='pull of the nucleus', s2='squeezed wave pushes back';
    words.push([s1,cx+Math.cos(a1)*R*1.0+Math.sign(Math.cos(a1))*half(s1),cy+Math.sin(a1)*R*1.0,'rgba(150,62,24,.95)']);const va=.3+TAU/6+TAU/12, vx=cx+Math.cos(va)*rc*.8, vy=cy+Math.sin(va)*rc*.8, ly=cy+R*1.32;ctx.save();ctx.strokeStyle='rgba(86,28,170,.55)';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(vx+4,vy+6);ctx.lineTo(cx+R*.5,ly-12);ctx.stroke();ctx.restore();
    words.push([s2,cx+R*.5,ly,'rgba(86,28,170,.95)']);}}
 }
 else if(pic==='push'){
  // One full atom, its two electrons either side of its nucleus (two plus signs); a third comes close and is turned
  // away, no room (first line). The wall's atom slides in and the two are pressed until their clouds
  // overlap deeply; all four electrons drift into the brightened overlap, room for two (second line). Then two of them,
  // the extras (in fuchsia), leave the overlap for each atom's outer side, on a shorter wave with many wiggles round
  // each nucleus that has a gap (a node) midway between the atoms; the meter fills and violet arrows push the atoms
  // apart (third) (Physics.atomPushCost).
  const Rp=Math.min(R*.85,w*.16), r=Rp, ay=cy-h*.03, touch=P.atomTouch, L1=at(2)-at(1), join=smooth((t-at(1)+.6)/.8);
  const sq=.7*smooth((t-at(1)+.3)/(L1*.5))+.3*smooth((t-at(2)+.2)/2.4);
  const d=2*r+r*1.55*(touch-sq), xL=cx-d/2, xR=cx+d/2+(1-join)*w*.6, o=Math.max(0,(sq-touch)/(1-touch)), cost=P.atomPushCost(sq);
  const crowd=smooth(o*1.6), ex=smooth((t-at(2)+.1)/1.2), EX='#ec4899';
  const nss=Math.max(7,r*.09), atom=(x,a)=>{atomCloud(ctx,x,ay,r,{a:a});atomRipples(ctx,x,ay,r*.95,.7*a*(1-.97*crowd),9,t*3);};
  atom(xL,1);if(join>0)atom(xR,join);
  if(o>0){ctx.save();ctx.beginPath();ctx.arc(xL,ay,r*.95,0,TAU);ctx.clip();ctx.beginPath();ctx.arc(xR,ay,r*.95,0,TAU);ctx.clip();const g=ctx.createRadialGradient(cx,ay,0,cx,ay,r*.7);g.addColorStop(0,`rgba(255,240,250,${.6*crowd*(1-.7*ex)})`);g.addColorStop(1,'rgba(255,240,250,0)');ctx.fillStyle=g;ctx.fillRect(cx-r,ay-r,2*r,2*r);ctx.restore();}
  // The extras' shorter wave: a wiggly loop round each nucleus, open where it faces the other atom (the wave is zero
  // midway between them), with a faint dashed line marking that middle.
  const lr=r*.62;
  if(ex>0){ctx.save();ctx.globalAlpha=ex;ctx.strokeStyle=EX;ctx.lineWidth=2.2;ctx.shadowColor='rgba(236,72,153,.45)';ctx.shadowBlur=6;
   for(const [x0,g0] of [[xL,0],[xR,Math.PI]]){ctx.beginPath();for(let k=0;k<=120;k++){const a=g0+.7+k/120*(TAU-1.4), rr=lr*(1+.08*Math.sin(14*a+t*4));const px=x0+Math.cos(a)*rr, py=ay+Math.sin(a)*rr;k?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();}
   ctx.shadowBlur=0;ctx.strokeStyle='rgba(236,72,153,.45)';ctx.lineWidth=1.4;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(cx,ay-r*.75);ctx.lineTo(cx,ay+r*.75);ctx.stroke();ctx.restore();}
  atomNucleus(ctx,xL,ay,nss,2,1);if(join>0)atomNucleus(ctx,xR,ay,nss,2,join);
  // The electrons: home places either side of each nucleus, crowding into the overlap; then the two extras move out to
  // their atoms' outer sides, onto the shorter wave, and the other two ease back from the middle.
  const dots=[[xL-r*.32,ay,cx-6,ay-7,null],[xL+r*.32,ay,cx-6,ay+7,[xL-lr*1.02,ay]],[xR-r*.32,ay,cx+6,ay-7,null],[xR+r*.32,ay,cx+6,ay+7,[xR+lr*1.02,ay]]];
  dots.forEach(([hx,hy,qx,qy,e],i)=>{if(i>1&&join<=0)return;let x=hx+(qx-hx)*crowd, y=hy+(qy-hy)*crowd;if(e){x+=(e[0]-x)*ex;y+=(e[1]-y)*ex;}else{x+=(hx-x)*.35*ex;y+=(hy-y)*.35*ex;}
   const big=e&&ex>.3, col=big?EX:ATOM_INK.dot, al=i>1?join:1, rd=big?4.4+2.4*ex:4.4;if(big){ctx.save();ctx.globalAlpha=al;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,rd+2,0,TAU);ctx.fill();ctx.restore();}atomDot(ctx,x,y,rd,al,col);atomSign(ctx,x,y,false,rd,'rgba(255,255,255,.95)',al);});
  const away=1-join;
  if(away>0&&t>at(0)+.3){const th=smooth((t-at(0)-.6)/1.8), a0=-.55, rad=th<.5?r*(1.9-.88*smooth(th*2)):r*(1.02+.16*smooth((th-.5)*2)), x3=xL+Math.cos(a0)*rad, y3=ay+Math.sin(a0)*rad;
   atomDot(ctx,x3,y3,4.4,away,'#8f3bd0');atomSign(ctx,x3,y3,false,4.4,'rgba(255,255,255,.95)',away);
   if(t<at(1)-.3){words.push(['two at most',xL,ay-r-16]);if(th>.55){const s3='a third: no room';words.push([s3,Math.min(w-half(s3),x3+half(s3)+10),y3]);}}}
  if(o>0){const lbl=t<at(2)-.1?'four in room for two':'two take shorter waves', lx=t<at(2)-.1?cx:xL-r*.15, lyy=ay-r-16;words.push([lbl,lx,lyy]);
   if(t>=at(2)-.1&&ex>.4){ctx.save();ctx.globalAlpha=ex;ctx.strokeStyle='rgba(236,72,153,.7)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(lx,lyy+10);ctx.lineTo(xL-lr*.55,ay-lr*.86);ctx.stroke();ctx.restore();}}
  if(join>.6){const lh='hand: two, full', lw='wall: two, full', gapL=Math.max(r*.3,half(lh)-d/2+6);words.push([lh,xL-gapL,ay+r+14]);words.push([lw,xR+gapL,ay+r+14]);}
  if(t>at(2)-.4){for(const s of [-1,1])for(const dy of [-.42,.42]){const xc=s<0?xL:xR, x0=xc+s*lr*.55;atomArrow(ctx,x0,ay+dy*r,x0+s*Rp*(.3+.4*cost),ay+dy*r,JIG,2.6);}}
  meter('energy cost',cost,smooth((t-at(1)+.2)/.6));
 }
 else{
  // Matter with the rule, roomy (left), beside matter without it, collapsing into one dark smudge (right; first line);
  // a dead star, a white dwarf held up by its electrons against gravity's arrows (second); and back to the opening, the
  // hand pressed on the wall, a soft violet glow round it for the push that holds it off (third).
  const k=smooth((t-at(0)-.6)/1.6), star=smooth((t-at(1)+.4)/.8), home=smooth((t-at(2)+.4)/.8), gap=Math.min(w*.13,h/4.4), lx=w*.27, rx=w*.73, ly=cy+h*.03;
  if(star<1){ctx.save();ctx.globalAlpha=1-star;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){atomCloud(ctx,lx+i*gap,ly+j*gap,gap*.56,{a:.8});atomCore(ctx,lx+i*gap,ly+j*gap,1.5);
    const g=gap*(1-.84*k);atomCloud(ctx,rx+i*g,ly+j*g,gap*.56*(1-.6*k),{a:.8*(1-.7*k)});atomCore(ctx,rx+i*g,ly+j*g,1.5,1-k);}
   if(k>0){atomCloud(ctx,rx,ly,gap*.55,{a:1.3*k,col:'76,29,149'});atomCloud(ctx,rx,ly,gap*.3,{a:1.2*k,col:'60,20,120'});}ctx.restore();
   if(star<.5){words.push(['with the rule',lx,ly-gap*1.6]);words.push([k>.5?'without it: collapse':'without the rule',rx,k<.3?ly-gap*1.6:ly-Math.max(gap*(1-.84*k)*1.6,gap*.62)-12]);}}
  const sa=star*(1-home);
  if(sa>0){ctx.save();ctx.globalAlpha=sa;const r=R*.36, g=ctx.createRadialGradient(cx,cy,0,cx,cy,r*1.5);g.addColorStop(0,'#ffffff');g.addColorStop(.45,'#eef1ff');g.addColorStop(.68,'rgba(170,190,255,.7)');g.addColorStop(1,'rgba(170,190,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,r*1.5,0,TAU);ctx.fill();
   for(let q=0;q<8;q++){const a=q/8*TAU;atomArrow(ctx,cx+Math.cos(a)*r*1.05,cy+Math.sin(a)*r*1.05,cx+Math.cos(a)*r*1.45,cy+Math.sin(a)*r*1.45,JIG,2);}
   for(let q=0;q<8;q++){const a=q/8*TAU+Math.PI/8;atomArrow(ctx,cx+Math.cos(a)*R*.98,cy+Math.sin(a)*R*.98,cx+Math.cos(a)*R*.68,cy+Math.sin(a)*R*.68,'rgba(59,47,85,.55)',1.8);}ctx.restore();
   if(sa>.5){words.push(['gravity squeezing',cx,cy-R*1.2]);words.push(['a dead star, held up',cx,cy+R*1.2]);}}
  if(home>0){const ww=w*.56, wx=(w-ww)/2, wy=h*.08, wh=h*.84, s=Math.min(w,h)*.0042, hx=cx-w*.04, hy=h*.56;
   atomWall(ctx,wx,wy,ww,wh,home);
   // The push: a soft violet glow on the wall round the hand, where its atoms meet the wall's.
   ctx.save();ctx.globalAlpha=home*(.55+.15*Math.sin(t*2));atomCloud(ctx,hx,hy-14*s,62*s,{a:.9,squash:1.25});ctx.restore();
   ctx.save();ctx.globalAlpha=home;atomHand(ctx,hx,hy,s,h+40);ctx.restore();
   if(home>.5){const lab='the push you feel';words.push([lab,Math.min(wx+ww-half(lab)-6,hx+70*s+half(lab)),hy-40*s]);}}
 }
 for(const [s,x,y,c] of words)tag(s,x,y,c);
}

// Atomic energy (kind nuclear): where the energy in a uranium pellet comes from. Nucleons are drawn as soft shaded
// balls (protons warm red with a plus, neutrons pale grey-blue) on a rose stage: the electric push every proton feels
// from every other, the strong force's grip between neighbours only, a nucleus that wobbles, stretches and splits, the
// lighter pieces on a balance, a chain of splits, and the grip-per-particle curve with iron at its peak.
const NUC={push:'rgba(205,52,40,.55)',grip:'#d99a1e',ink:'#4a2a2e'};
// A deterministic number in [0, 1) for scattering drawn things (coal lumps) the same way every frame.
function nucRnd(i){const x=Math.sin(i*12.9898+78.233)*43758.5453;return x-Math.floor(x);}
// One nucleon: a shaded ball, a proton with a small plus when large enough to show it.
function nucBall(ctx,x,y,r,proton,a=1){if(a<=0||r<=0)return;ctx.save();ctx.globalAlpha=a;const g=ctx.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);
 if(proton){g.addColorStop(0,'#ffd6c8');g.addColorStop(.55,'#e0573d');g.addColorStop(1,'#a32f1f');}else{g.addColorStop(0,'#f6f8fb');g.addColorStop(.55,'#b3bccb');g.addColorStop(1,'#717d90');}
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 if(proton&&r>=7){ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=Math.max(1.3,r*.18);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r*.38,y);ctx.lineTo(x+r*.38,y);ctx.moveTo(x,y-r*.38);ctx.lineTo(x,y+r*.38);ctx.stroke();}ctx.restore();}
// A nucleus of n nucleons, z of them protons spread evenly through it, packed on a sunflower spiral of ball size s;
// returns [x, y, proton] offsets from the centre.
function nucCluster(n,z,s){const out=[];for(let i=0;i<n;i++){const rr=s*.95*Math.sqrt(i+.5), a=i*2.39996;out.push([Math.cos(a)*rr,Math.sin(a)*rr,Math.floor((i+1)*z/n)>Math.floor(i*z/n)]);}return out;}
function nucBalanced(n,z,s){const b=nucCluster(n,z,s), side=q=>q[0]<0?0:1, cnt=[0,0];b.forEach(q=>{if(q[2])cnt[side(q)]++;});
 while(Math.abs(cnt[0]-cnt[1])>1){const hi=cnt[0]>cnt[1]?0:1, lo=1-hi, from=b.filter(q=>q[2]&&side(q)===hi).sort((u,v)=>Math.abs(v[0])-Math.abs(u[0]))[0], to=b.filter(q=>!q[2]&&side(q)===lo).sort((u,v)=>Math.abs(v[0])-Math.abs(u[0]))[0];if(!from||!to)break;from[2]=false;to[2]=true;cnt[hi]--;cnt[lo]++;}return b;}
// A small nucleus for the chain pictures: four balls, two protons and two neutrons; split, two pairs parting.
function nucMini(ctx,x,y,r,part=0,a=1){const o=r*.62, d=part*r*1.6;nucBall(ctx,x-o-d,y-o*.4,r*.62,true,a);nucBall(ctx,x-o*.3-d,y+o*.7,r*.62,false,a);nucBall(ctx,x+o+d,y+o*.4,r*.62,false,a);nucBall(ctx,x+o*.3+d,y-o*.7,r*.62,true,a);}
function nucArrow(ctx,x0,y0,x1,y1,col,lw=2){const a=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(a-.45)*9,y1-Math.sin(a-.45)*9);ctx.lineTo(x1-Math.cos(a+.45)*9,y1-Math.sin(a+.45)*9);ctx.closePath();ctx.fill();ctx.restore();}
// A uranium fuel pellet resting on a fingertip: a short dark ceramic cylinder; glow warms it (the last chapter).
function nucPellet(ctx,x,y,s,glow=0,y0=y+s*12){const pw=s*1.1, ph=s*1.3, fw=pw*2.1, tip=y+ph/2+fw*.45;
 if(y0!==null){ctx.save();ctx.lineCap='round';ctx.strokeStyle='rgba(122,72,44,.62)';ctx.lineWidth=fw+3;ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x,tip);ctx.stroke();ctx.strokeStyle='#e9bb98';ctx.lineWidth=fw;ctx.stroke();
 ctx.fillStyle='rgba(255,236,226,.9)';ctx.strokeStyle='rgba(122,72,44,.4)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,tip+fw*.2,fw*.3,fw*.36,0,0,TAU);ctx.fill();ctx.stroke();
 ctx.strokeStyle='rgba(122,72,44,.35)';ctx.lineWidth=1.2;for(const k of [1.4,2.9]){const cyk=tip+fw*k;if(cyk<y0-4){ctx.beginPath();ctx.moveTo(x-fw*.28,cyk);ctx.quadraticCurveTo(x,cyk+fw*.08,x+fw*.28,cyk);ctx.stroke();}}ctx.restore();}
 if(glow>0){ctx.save();const g=ctx.createRadialGradient(x,y,0,x,y,s*4);g.addColorStop(0,`rgba(255,170,90,${.55*glow})`);g.addColorStop(1,'rgba(255,170,90,0)');ctx.fillStyle=g;ctx.fillRect(x-s*4,y-s*4,s*8,s*8);ctx.restore();}
 const g=ctx.createLinearGradient(x-pw/2,0,x+pw/2,0);g.addColorStop(0,'#2a2a2e');g.addColorStop(.45,'#5c5c63');g.addColorStop(1,'#232327');
 ctx.fillStyle=g;ctx.fillRect(x-pw/2,y-ph/2,pw,ph);ctx.fillStyle='#6f6f78';ctx.beginPath();ctx.ellipse(x,y-ph/2,pw/2,pw*.18,0,0,TAU);ctx.fill();ctx.fillStyle='#232327';ctx.beginPath();ctx.ellipse(x,y+ph/2,pw/2,pw*.18,0,0,Math.PI);ctx.fill();}
function drawNuclear(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y,color='rgba(40,32,22,.88)')=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color});};
 const cx=w/2, cy=h*.5, R=Math.min(w,h)*.3, P=Physics, ink=NUC.ink;
 // A nucleus drawn ball by ball, back to front; tf maps each ball's offset (for wobble, stretch and split).
const nucleus=(x,y,n,z,s,{a=1,tf=null,hot=-1,dim=1,list=null}={})=>{const balls=(list||nucCluster(n,z,s)).map(([dx,dy,p],i)=>{const q=tf?tf(dx,dy,i):[dx,dy];return [x+q[0],y+q[1],p,i];});
  balls.sort((u,v)=>u[1]-v[1]).forEach(([bx,by,p,i])=>nucBall(ctx,bx,by,s*(i===hot?1.12:1),p,i===hot?a:a*dim));return balls;};
 const pic=['pellet','held','split','mass','chain','stars'][stage]||'stars';
 // The poster: a nucleus caught as it splits, two halves with a bright gap and the push between them.
 if(preview){const s=Math.min(w,h)*.045, gap=s*3.2;
  const g=ctx.createRadialGradient(cx,cy,0,cx,cy,s*7);g.addColorStop(0,'rgba(255,200,130,.95)');g.addColorStop(1,'rgba(255,214,160,0)');ctx.fillStyle=g;ctx.fillRect(cx-s*7,cy-s*7,s*14,s*14);
  const mix=nucCluster(26,10,s).map(([x,y],i)=>[x,y,nucRnd(i*7+3)<.3]);nucleus(cx-gap*1.35,cy,26,10,s,{list:mix,tf:(x,y)=>[x*.8-Math.abs(y)*.1,y]});nucleus(cx+gap*1.35,cy,26,10,s,{list:mix,tf:(x,y)=>[x*.8+Math.abs(y)*.1,y]});return;}
 if(pic==='pellet'){
  // A uranium pellet on the fingertip of a small hand (left) beside a tonne of coal drawn at its real size beside it, a
  // heap some fourteen hand widths across that grows as the question is asked (first line); the heap's flames: burning
  // moves electrons (second); then the view dives into the pellet: a small nucleus in a cloud of electrons (third).
  const dive=smooth((t-at(2)+.2)/1.4), grow=smooth((t-at(0)-.3)/Math.max(2,at(1)-at(0)));
  if(dive<.6){ctx.save();ctx.globalAlpha=1-smooth(dive*1.8);const base=h*.92, hx0=w*.09, xL0=w*.2, xR=w*.98;
   let pw=xR-xL0, ph=pw/3;if(ph>h*.7){ph=h*.7;pw=ph*3;}const sh=pw/28/52, xL=Math.max(xL0,hx0+40*sh), hx=(xL+xR)/2;pw=xR-xL;
   const s=sh*6.2, py=base-(16+52)*sh-6*sh-s*.75-40*sh, hy0=base-40*sh;
   // The pellet balanced on the tip of the hand's middle finger (the hand drawn as in the wall guide).
   if(typeof atomHand==='function')atomHand(ctx,hx0+6.5*1.12*sh,hy0,sh,h+60);nucPellet(ctx,hx0,py,s,0,null);
   // A magnified circle of the fingertip and pellet, joined to them by a thin line.
   const mr=Math.min(w,h)*.15, mx=Math.max(mr+8,Math.min(w*.16,xL-mr-8)), my=h*.3, k=mr/(s*5.2);
   ctx.save();ctx.strokeStyle='rgba(74,42,46,.4)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(hx0+s*.8,py+s*.6);ctx.lineTo(mx+mr*.7,my+mr*.7);ctx.stroke();
   ctx.beginPath();ctx.arc(mx,my,mr,0,TAU);ctx.fillStyle='rgba(255,252,248,.95)';ctx.fill();ctx.clip();
   ctx.translate(mx,my+mr*.15);ctx.scale(k,k);ctx.translate(-hx0,-py);if(typeof atomHand==='function')atomHand(ctx,hx0+6.5*1.12*sh,hy0,sh,h+60);nucPellet(ctx,hx0,py,s,0,null);ctx.restore();
   ctx.save();ctx.strokeStyle='rgba(74,42,46,.55)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(mx,my,mr,0,TAU);ctx.stroke();ctx.restore();
   const M=520, rl=Math.max(2.5,16*sh);
   const lumps=[];for(let k=0;k<M*grow;k++){const u=nucRnd(k), v=nucRnd(k+99), hf=1-Math.sqrt(v);lumps.push([hx+(u-.5)*pw*(1-hf*.92),base-hf*ph,k]);}
   lumps.sort((p,q)=>p[1]-q[1]).forEach(([x,y,k])=>{ctx.fillStyle=nucRnd(k+7)>.5?'#2b2a2f':'#38363c';ctx.beginPath();for(let j=0;j<6;j++){const a=j/6*TAU+nucRnd(k+j)*.6, rr=rl*(.7+.5*nucRnd(k*3+j));j?ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr*.8):ctx.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr*.8);}ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(255,255,255,.12)';ctx.lineWidth=1;ctx.stroke();});
   const fl=smooth((t-at(1)+.2)/.8);if(fl>0){for(let k=0;k<11;k++){const fx=hx+(k-5)*pw*.07, fy=base-ph*.78+Math.abs(k-5)*ph*.12, fh=ph*(.16+.08*Math.sin(t*6+k*1.9)+.04*Math.sin(t*11+k))*fl;
     for(let j=0;j<3;j++){const yy=fy-fh*(.25+.3*j), rr=pw*.04*(1-.25*j)*(1+.15*Math.sin(t*9+k+j));const g=ctx.createRadialGradient(fx,yy,0,fx,yy,rr*1.6);g.addColorStop(0,`rgba(255,${200+20*j},${110+40*j},${.55*fl})`);g.addColorStop(1,'rgba(255,150,60,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(fx,yy,rr*1.6,0,TAU);ctx.fill();}}}
   ctx.restore();
   if(dive<.5){const mr=Math.min(w,h)*.15, mx=Math.max(mr+8,Math.min(w*.16,xL-mr-8));words.push(['one uranium pellet',Math.max(half('one uranium pellet'),mx),h*.3-mr-16]);words.push([t>at(1)-.2?'about a tonne of coal':'how much coal?',hx,base-ph-24]);if(fl>.5){const bl='burning: electrons move';words.push([bl,Math.min(w-half(bl),xR-pw*.18),base-ph*.42-26]);}}}
  if(dive>.3){const s=R*.075*smooth((dive-.45)/.55), rE=Math.min(R*1.75,h*.42, w*.42);ctx.save();ctx.globalAlpha=dive;
   if(typeof atomCloud==='function')atomCloud(ctx,cx,cy,rE*1.15,{a:.38});ctx.restore();if(s>1)nucleus(cx,cy,30,13,s,{a:dive});
   if(dive>.6){const ea=Math.max(0,Math.min(1,dive*2.5-1.5));for(const a of [.5,2.2,3.9,5.4])atomDot?.(ctx,cx+Math.cos(a)*rE,cy+Math.sin(a)*rE*.8,3.6,ea,'#5b2ca0');
    const cr=s*.95*Math.sqrt(30)+s;words.push(['the nucleus',cx+cr+half('the nucleus')+8,cy]);words.push(['its electrons, far out',cx,cy+rE*.8+20]);}}
 }
 else if(pic==='held'){
  // A nucleus of twenty: one proton's push from every other proton (red lines, first line); gold grips only between
  // touching neighbours (second); it grows to a big nucleus, jittering, pushed by all, gripped by few (third).
  const big=smooth((t-at(2)+.2)/1.6), n=Math.round(20+70*big), z=Math.round(9+27*big), sBig=Math.min(R*.1,w/36), s=R*.17+(sBig-R*.17)*big, jit=big*1.6;
  const tf=(x,y,i)=>[x+Math.sin(t*9+i*1.3)*jit,y+Math.cos(t*8+i*.7)*jit];
  const list=n===90?nucBalanced(90,36,s):nucCluster(n,z,s), pts=list.map(([dx,dy,p],i)=>{const q=tf(dx,dy,i);return [cx+q[0],cy+q[1],p];});
  const hot=pts.findIndex(p=>p[2]&&Math.hypot(p[0]-cx,p[1]-cy)>s*1.5);
  const pa=smooth((t-at(0)-.3)/.8), ga=smooth((t-at(1)+.1)/.8);
  // Grips: short gold links between touching neighbours.
  nucleus(cx,cy,n,z,s,{tf,hot,dim:1-.4*Math.max(pa*big,ga*.6),list});
  if(ga>0){ctx.save();ctx.strokeStyle=NUC.grip;ctx.globalAlpha=.9*ga;ctx.lineWidth=2.6;ctx.lineCap='round';
   for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const d=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(d<s*2.15&&i!==hot&&j!==hot){ctx.globalAlpha=.95*ga*.14*(1-big);const mx=(pts[i][0]+pts[j][0])/2, my=(pts[i][1]+pts[j][1])/2, ux=(pts[j][0]-pts[i][0])/d, uy=(pts[j][1]-pts[i][1])/d, hl=Math.min(d*.3,s*.55);ctx.beginPath();ctx.moveTo(mx-ux*hl,my-uy*hl);ctx.lineTo(mx+ux*hl,my+uy*hl);ctx.stroke();}}ctx.restore();}
  // Pushes: from the highlighted proton to every other proton, near and far, drawn over the balls.
  if(pa>0&&hot>=0){const [hx,hy]=pts[hot];ctx.save();ctx.globalAlpha=pa;ctx.strokeStyle='rgba(205,52,40,.8)';ctx.lineWidth=2.1;ctx.setLineDash([4,4]);
   pts.forEach(([x,y,p],i)=>{if(!p||i===hot)return;ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(x,y);ctx.stroke();});ctx.restore();
   if(big<.3){ctx.save();ctx.globalAlpha=pa*(1-big/.3);pts.map((q,i)=>[q,i]).filter(([q,i])=>q[2]&&i!==hot).sort((u,v)=>Math.hypot(v[0][0]-hx,v[0][1]-hy)-Math.hypot(u[0][0]-hx,u[0][1]-hy)).slice(0,3).forEach(([[x,y]])=>{const d=Math.hypot(hx-x,hy-y)||1, ux=(hx-x)/d, uy=(hy-y)/d;nucArrow(ctx,hx+ux*s*1.45,hy+uy*s*1.45,hx+ux*s*3.4,hy+uy*s*3.4,'rgba(205,52,40,.95)',2.6);});ctx.restore();}
   ctx.save();ctx.globalAlpha=pa;ctx.strokeStyle='rgba(205,52,40,.95)';ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(hx,hy,s*1.3,0,TAU);ctx.stroke();ctx.restore();}
  if(ga>0&&hot>=0){const [hx,hy]=pts[hot];ctx.save();ctx.globalAlpha=ga;ctx.lineCap='round';pts.forEach(([x,y],i)=>{if(i===hot)return;const d=Math.hypot(x-hx,y-hy);if(d<s*2.3){const ux=(x-hx)/d, uy=(y-hy)/d, a0=s*.55, a1=d-s*.55;ctx.strokeStyle='rgba(255,250,235,.9)';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(hx+ux*a0,hy+uy*a0);ctx.lineTo(hx+ux*a1,hy+uy*a1);ctx.stroke();ctx.strokeStyle=NUC.grip;ctx.lineWidth=4.5;ctx.stroke();}});ctx.restore();}
  const top=cy-R*1.25;
  if(big>.5){words.push(['uranium: barely held',cx,top]);words.push(['all push, few grip',cx,cy+R*1.25]);}
  else if(ga>.5)words.push(['grip: neighbours only',cx,top,'rgba(150,100,10,.95)']);else if(pa>.5)words.push(['every proton pushes',cx,top,'rgba(170,40,30,.95)']);
 }
 else if(pic==='split'){
  // A neutron drifts in from the left, slowly, and joins, ringed (first line); the nucleus wobbles, then stretches into a
  // peanut, two lumps joined by a narrow bridge whose gold grips snap near the end of the line (second); the push flings
  // the halves apart, each rounding into a ball, with red arrows, a warm glow, two neutrons trailing dots upward, and
  // faint neighbouring atoms at the sides that warm as the halves crash into them (third).
  const n=90, z=36, s=Math.min(R*.1,w/40), R0=s*.95*Math.sqrt(n), L0=at(1)-at(0), L1=at(2)-at(1);
  const inN=smooth((t-at(0)-.2)/Math.max(1.6,L0*.62)), wob=smooth((t-at(0)-L0*.6)/1.2)*(1-smooth((t-at(1))/1));
  const st2=smooth((t-at(1)+.2)/Math.max(1.6,L1*.45)), neck=smooth((t-at(1)-L1*.25)/Math.max(.8,L1*.35)), snap=smooth((t-at(2)+.9)/.5), fly=smooth((t-at(2)+.1)/2.2);
  const e=(st2*.6+wob*.22*Math.sin(t*7))*(1-fly), ex=1+e*.9, c=R0*ex*.42, grow=1+.41*fly;
  const gapX=Math.min(R0*1.6*fly,Math.max(0,w/2-(c+(R0*ex-c)*grow)-s*1.6));
  const tf=(x,y)=>{const side=x<0?-1:1, ax=Math.abs(x)*ex, ax2=c+(ax-c)*grow, prof=Math.exp(-((x/(R0*.3))**2));return [side*(ax2+gapX),y*(1-.12*e)*(1-.72*neck*prof*(1-fly))*(1-.29*fly)];};
  const list=nucBalanced(n,z,s);
  if(fly>0){const g=ctx.createRadialGradient(cx,cy,0,cx,cy,R*1.6);g.addColorStop(0,`rgba(255,190,110,${.55*Math.sin(Math.min(1,fly*1.4)*Math.PI*.9)+.12*fly})`);g.addColorStop(1,'rgba(255,190,110,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
  // Neighbouring atoms at the sides, warming as the halves crash into them.
  if(fly>0&&typeof atomCloud==='function'){const warm=smooth((fly-.6)/.4);for(const sd of [-1,1]){const ax=cx+sd*(w/2-R*.18), ay=cy+R*.5;atomCloud(ctx,ax,ay,R*.22,{a:.6*fly});if(warm>0){const g=ctx.createRadialGradient(ax,ay,0,ax,ay,R*.3);g.addColorStop(0,`rgba(255,170,90,${.7*warm})`);g.addColorStop(1,'rgba(255,170,90,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(ax,ay,R*.3,0,TAU);ctx.fill();}}}
  const pts=list.map(([dx,dy])=>{const q=tf(dx,dy);return [cx+q[0],cy+q[1],dx];});
  nucleus(cx,cy,n,z,s,{tf,list});
  // Grips across the bridge, until they snap.
  if(neck>.2&&snap<1){ctx.save();ctx.strokeStyle=NUC.grip;ctx.lineCap='round';ctx.lineWidth=Math.max(3,s*.34);
   for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){if(Math.sign(pts[i][2])===Math.sign(pts[j][2]))continue;const d=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(d<s*2.3){ctx.globalAlpha=.95*(1-snap)*Math.min(1,neck*2);const mx=(pts[i][0]+pts[j][0])/2, my=(pts[i][1]+pts[j][1])/2, ux=(pts[j][0]-pts[i][0])/d, uy=(pts[j][1]-pts[i][1])/d, hl=Math.min(d*.32,s*.6);ctx.beginPath();ctx.moveTo(mx-ux*hl,my-uy*hl);ctx.lineTo(mx+ux*hl,my+uy*hl);ctx.stroke();}}ctx.restore();}
  const nIn=cx-R0*ex-s*.2;
  if(inN<1){const nx=nIn-(w*.42)*(1-inN);nucBall(ctx,nx,cy-s*.5,s,false);}
  else if(t<at(1)){nucBall(ctx,nIn,cy-s*.5,s,false);ctx.save();ctx.strokeStyle='rgba(74,42,46,.75)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(nIn,cy-s*.5,s*1.35,0,TAU);ctx.stroke();ctx.restore();}
  if(fly>0){const inner=gapX-R0*.1;if(inner>s*3)for(const sd of [-1,1])nucArrow(ctx,cx+sd*s*.8,cy,cx+sd*(inner-s*.6),cy,'rgba(205,52,40,.9)',3);
   for(const [dx,dy] of [[-.28,-1],[.28,-1]]){const d=fly*R*1.4, L=Math.hypot(dx,dy), nx=cx+dx*d, ny=cy+dy*d, al=Math.min(1,fly*3);
    for(let k=1;k<=6;k++){const td=Math.min(d,R*.5)*k/6;ctx.fillStyle=`rgba(113,125,144,${.55*al*(1-k/7)})`;ctx.beginPath();ctx.arc(nx-dx/L*td,ny-dy/L*td,Math.max(1.5,s*.22),0,TAU);ctx.fill();}
    nucBall(ctx,nx,ny,s*.9,false,al);}}
  if(inN>.05&&t<at(1)-.3){const nx=inN<1?nIn-(w*.42)*(1-inN):nIn, nl='a neutron, no charge';words.push([nl,Math.max(half(nl),Math.min(nx,nIn-half(nl)-s*.6)),cy-s*.5-s*1.4-16]);}
  if(neck>.3&&t<at(2)-.3)words.push(['the neck',cx,cy-R0*1.05]);
  if(fly>.3)words.push(['pushed apart',cx,cy+s*2.4]);
 }
 else if(pic==='mass'){
  // A balance: on the left the uranium nucleus and the neutron that split it; on the right the two halves and the freed
  // neutrons. The right pan rises: the pieces are lighter (first line); the missing bit leaves as a bright speck that
  // swells into light, the energy (second); then a small grain stands for Hiroshima's less than a gram (third).
  const tilt=-.12*smooth((t-at(0)-1.2)/1.4), px=cx, py=cy-R*.75, arm=Math.min(w*.3,R*1.5), s=R*.058, fade=1-.45*smooth((t-at(2)+.2)/.8);
  const ends=[-1,1].map(sd=>[px+sd*Math.cos(tilt)*arm,py+sd*Math.sin(tilt)*arm]);
  ctx.save();ctx.globalAlpha=fade;ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(ends[0][0],ends[0][1]);ctx.lineTo(ends[1][0],ends[1][1]);ctx.stroke();
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-14,cy+R*.9);ctx.moveTo(px,py);ctx.lineTo(px+14,cy+R*.9);ctx.moveTo(px-R*.32,cy+R*.9);ctx.lineTo(px+R*.32,cy+R*.9);ctx.stroke();ctx.fillStyle=ink;ctx.beginPath();ctx.arc(px,py,5,0,TAU);ctx.fill();
  const panY=e=>e[1]+R*.85, panW=arm*.74;
  ends.forEach(e=>{ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0]-panW*.45,panY(e));ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0]+panW*.45,panY(e));ctx.stroke();ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(e[0]-panW/2,panY(e));ctx.quadraticCurveTo(e[0],panY(e)+R*.14,e[0]+panW/2,panY(e));ctx.stroke();});ctx.restore();
  const show=smooth((t-at(0)-.2)/.8);
  const sa=show*fade;nucleus(ends[0][0]-s*1.5,panY(ends[0])-s*5.4,30,12,s,{a:sa});nucBall(ctx,ends[0][0]+s*4.2,panY(ends[0])-s*.9,s,false,sa);
  nucleus(ends[1][0]-s*5,panY(ends[1])-s*4,15,6,s,{a:sa});nucleus(ends[1][0]+s*5,panY(ends[1])-s*4,14,6,s,{a:sa});
  nucBall(ctx,ends[1][0]-s*1.05,panY(ends[1])-s*.8,s,false,sa);nucBall(ctx,ends[1][0]+s*1.05,panY(ends[1])-s*.8,s,false,sa);
  if(show>.5&&t<at(2)-.3){words.push(['before',ends[0][0],panY(ends[0])+R*.3]);words.push(['the pieces: lighter',ends[1][0],panY(ends[1])+R*.3]);}
  // The energy: a warm glow rising from the lighter pan and staying above it, gently pulsing.
  const sp=smooth((t-at(1)+.3)/1.6);if(sp>0){const gx=ends[1][0], gy=panY(ends[1])-s*6-R*.22*sp, rr=R*(.12+.2*sp)*(1+.06*Math.sin(t*3)), g=ctx.createRadialGradient(gx,gy,0,gx,gy,rr);g.addColorStop(0,`rgba(255,226,170,${.9*fade})`);g.addColorStop(.5,`rgba(255,180,100,${.5*fade})`);g.addColorStop(1,'rgba(255,170,90,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(gx,gy,rr,0,TAU);ctx.fill();
   if(t<at(2)-.3&&sp>.5)words.push(['the missing mass: energy',gx,gy-rr-14]);}
  if(t>at(2)-.3){const ga2=smooth((t-at(2)+.3)/.6), cl=R*.38, gx=Math.min(w-cl*.8,cx+arm*.7), gy=cy+R*1.02;
   ctx.save();ctx.globalAlpha=ga2;ctx.strokeStyle=ink;ctx.lineWidth=2.4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(gx-cl*.75,gy+cl*.22);ctx.quadraticCurveTo(gx,gy+cl*.42,gx+cl*.75,gy+cl*.22);ctx.stroke();ctx.beginPath();ctx.moveTo(gx,gy+cl*.32);ctx.lineTo(gx,gy+cl*.6);ctx.moveTo(gx-cl*.25,gy+cl*.6);ctx.lineTo(gx+cl*.25,gy+cl*.6);ctx.stroke();
   // A paperclip, about a gram: two nested rounded loops of wire, resting on a small scale pan.
   ctx.strokeStyle='#5d6470';ctx.lineWidth=2.6;const pr=(x0,y0,x1,y1,r)=>{ctx.moveTo(x1,y0+r);ctx.lineTo(x1,y1-r);ctx.arc(x1-r,y1-r,r,0,Math.PI/2);ctx.lineTo(x0+r,y1);ctx.arc(x0+r,y1-r,r,Math.PI/2,Math.PI);ctx.lineTo(x0,y0+r);ctx.arc(x0+r,y0+r,r,Math.PI,Math.PI*1.5);ctx.lineTo(x1-r*1.2,y0);};
   const py0=gy+cl*.05;ctx.beginPath();pr(gx-cl*.6,py0-cl*.16,gx+cl*.6,py0+cl*.16,cl*.16);ctx.stroke();ctx.beginPath();pr(gx-cl*.42,py0-cl*.08,gx+cl*.45,py0+cl*.08,cl*.08);ctx.stroke();ctx.restore();
   if(ga2>.5)words.push(['Hiroshima: one paperclip lighter',gx,gy-cl*.4-16]);}
 }
 else if(pic==='chain'){
  // A chain of splits, left to right: one nucleus splits and sends neutrons to two more (first line), and the splits
  // double generation after generation (second); then a reactor: control rods take every spare neutron, so the chain runs
  // on one split at a time (third) (Physics.nucSplits).
  const re=smooth((t-at(2)+.3)/.8), G=small?3:4, x0=w*.1, dx=w*.8/G, y0=h*.12, y1=h*.82, s=Math.max(5,Math.min(R*.09,(y1-y0)/2**G*.4));
  const gen=t<at(1)-.2?Math.min(1,Math.floor((t-at(0)-.4)/1.3)):1+Math.floor((t-at(1)+.2)/((at(2)-at(1))/(G)));
  const live=Math.max(-1,Math.min(G,gen));
  if(re<1){ctx.save();ctx.globalAlpha=1-re;
   for(let g=0;g<=G;g++){const m=2**g;for(let k=0;k<m;k++){const x=x0+g*dx, y=y0+(y1-y0)*(k+.5)/m;
     if(g<=live+1&&g>0){const pyy=y0+(y1-y0)*(Math.floor(k/2)+.5)/(m/2);ctx.strokeStyle=g<=live?'rgba(74,42,46,.6)':'rgba(74,42,46,.25)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x-dx+s,pyy);ctx.lineTo(x-s,y);ctx.stroke();
      if(g===live+1){const f=(t*.8)%1;nucBall(ctx,x-dx+s+(dx-2*s)*f,pyy+(y-pyy)*f,Math.max(2,s*.55),false);}}
     const sg=s*(1+.35*Math.max(0,2-g));if(g<=live){nucMini(ctx,x,y,sg,1);const gl=ctx.createRadialGradient(x,y,0,x,y,s*2.5);gl.addColorStop(0,'rgba(255,200,120,.45)');gl.addColorStop(1,'rgba(255,200,120,0)');ctx.fillStyle=gl;ctx.beginPath();ctx.arc(x,y,s*2.5,0,TAU);ctx.fill();}
     else if(g<=live+1)nucMini(ctx,x,y,sg,0);}}
   ctx.restore();
   if(re<.5&&live>=0)words.push([`splits so far: ${P.nucSplits(live)}`,cx,h*.93]);
   if(re<.5&&t>at(1)-.2)words.push(['a bomb: doubling',cx,h*.06+size]);}
  if(re>0){const N=small?3:6, ry=cy+R*.32, s2=Math.max(8,R*.13), xs=k=>w*.1+k*(w*.8/(N-1)), on=Math.min(N,1+Math.floor((t-at(2)+.3)/.7));
   ctx.save();ctx.globalAlpha=re;
   for(let k=0;k<N-1;k++){const xm=(xs(k)+xs(k+1))/2;ctx.fillStyle='rgba(90,96,110,.45)';ctx.fillRect(xm-7,ry-R*1.05,14,R*.5);}
   for(let k=0;k<N;k++){const x=xs(k);if(k<on){const gl=ctx.createRadialGradient(x,ry,0,x,ry,s2*2.4);gl.addColorStop(0,'rgba(255,200,120,.5)');gl.addColorStop(1,'rgba(255,200,120,0)');ctx.fillStyle=gl;ctx.beginPath();ctx.arc(x,ry,s2*2.4,0,TAU);ctx.fill();nucMini(ctx,x,ry,s2,1.3);
     if(k<N-1&&k<on-1){const xn=xs(k+1), xm=(x+xn)/2;nucArrow(ctx,x+s2*.4,ry,xn-s2*1.6,ry,'rgba(110,120,140,.85)',1.6);nucArrow(ctx,x+s2*.2,ry-s2*.4,xm-2,ry-R*.6,'rgba(110,120,140,.85)',1.6);nucBall(ctx,xm,ry-R*.68,Math.max(3,s2*.4),false);}}
    else nucMini(ctx,x,ry,s2,0);}
   ctx.restore();if(re>.5){words.push(['a reactor: one more each',cx,ry+s2*2.2+16]);words.push(['rods soak up neutrons',cx,ry-R*1.15]);}}
 }
 else{
  // Grip per particle against the size of the nucleus (Physics.nucPerNucleon), highest at iron: small nuclei climb it by
  // joining, the Sun's fusion; uranium by splitting (first line). Two dead stars spiral together and burst, forging
  // uranium (second). Back to the pellet on its fingertip, glowing with that stored energy (third).
  const toB=smooth((t-at(1)+.6)/1.5), toC=smooth((t-at(2)+.6)/1.5), aA=1-toB, aB=toB*(1-toC);
  if(aA>0){const gx0=w*.14, gx1=w*.86, gy0=h*.8, gy1=h*.2, Amax=240, X=A=>gx0+(gx1-gx0)*A/Amax, f=v=>v<6?v/6*.3:.3+(v-6)/3*.7, Y=v=>gy0-(gy0-gy1)*f(v), C=A=>P.nucCurve(A);
   ctx.save();ctx.globalAlpha=aA;ctx.strokeStyle='rgba(74,42,46,.45)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(gx0,gy1-10);ctx.lineTo(gx0,gy0);ctx.lineTo(gx1+8,gy0);ctx.stroke();
   ctx.strokeStyle=ink;ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(X(1),Y(0));ctx.lineTo(X(4),Y(C(4)));ctx.lineTo(X(12),Y(C(12)));for(let A=14;A<=238;A+=2)ctx.lineTo(X(A),Y(C(A)));ctx.stroke();
   ctx.fillStyle=ink;ctx.beginPath();ctx.arc(X(238),Y(C(238)),3.5,0,TAU);ctx.fill();
   const fa=smooth((t-at(0)-.4)/1);if(fa>0){const ax0=X(8), ay0=Y(C(8))+18, ax1=X(48), ay1=Y(C(48))+18;nucArrow(ctx,ax0,ay0,ax0+(ax1-ax0)*fa,ay0+(ay1-ay0)*fa,'rgba(217,154,30,.95)',3);
    nucArrow(ctx,X(232),Y(C(232))+16,X(232)-(X(232)-X(120))*fa,Y(C(232))+16-(Y(C(232))-Y(C(120)))*fa,'rgba(217,154,30,.95)',3);}
   ctx.fillStyle=ink;ctx.beginPath();ctx.arc(X(56),Y(C(56)),4.5,0,TAU);ctx.fill();ctx.restore();
   if(aA>.5){words.push(['iron',X(56),Y(C(56))+24]);words.push(['bigger nuclei',gx1-half('bigger nuclei'),gy0+18]);words.push(['how tightly held',gx0+half('how tightly held'),gy1-44]);
    if(fa>.5){words.push(['joining: in stars',X(28),Y(C(28))+46]);words.push(['splitting: uranium',X(196),Y(C(196))+44]);}}}
  if(aB>0){const L1=at(2)-at(1), sp=smooth((t-at(1)-.1)/Math.max(2.4,L1*.75)), burst=smooth((sp-.88)/.12), rr=R*.85*(1-sp*.95), ang=t*1.1+sp*sp*16;
   ctx.save();ctx.globalAlpha=aB*.9;ctx.fillStyle='#2a2140';ctx.fillRect(0,0,w,h);ctx.globalAlpha=aB;
   for(let k=0;k<40;k++){ctx.fillStyle=`rgba(255,255,255,${.25+.5*nucRnd(k+300)})`;ctx.fillRect(nucRnd(k+100)*w,nucRnd(k+200)*h,1.4,1.4);}
   if(burst<1){for(const sd of [-1,1]){ctx.strokeStyle='rgba(190,210,255,.35)';ctx.lineWidth=2;ctx.beginPath();for(let q=0;q<=30;q++){const aa=ang-q*.08, r2=rr*(1+q*.012);const x=cx+Math.cos(aa)*r2*sd, y=cy+Math.sin(aa)*r2*sd*.45;q?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();
     const x=cx+Math.cos(ang)*rr*sd, y=cy+Math.sin(ang)*rr*sd*.45, g=ctx.createRadialGradient(x,y,0,x,y,R*.2);g.addColorStop(0,'#ffffff');g.addColorStop(.35,'rgba(200,220,255,.95)');g.addColorStop(1,'rgba(190,210,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,R*.2,0,TAU);ctx.fill();}}
   if(burst>0){const g=ctx.createRadialGradient(cx,cy,0,cx,cy,R*(.3+1.1*burst));g.addColorStop(0,'rgba(255,236,200,.95)');g.addColorStop(.4,'rgba(255,150,90,.7)');g.addColorStop(1,'rgba(220,80,60,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R*(.3+1.1*burst),0,TAU);ctx.fill();
    for(let k=0;k<26;k++){const a=k/26*TAU+nucRnd(k)*.3, d=R*(.4+1.3*burst)*(.7+.4*nucRnd(k+50));ctx.fillStyle=`rgba(255,${200+Math.round(50*nucRnd(k+9))},170,${.9*(1-burst*.4)})`;ctx.beginPath();ctx.arc(cx+Math.cos(a)*d,cy+Math.sin(a)*d*.8,2.2,0,TAU);ctx.fill();}}
   ctx.restore();if(aB>.5)words.push([burst>.3?'uranium forged':'two dead stars collide',cx,cy-R*1.3]);}
  if(toC>0){const gl=smooth((t-at(2)-.4)/1.4);ctx.save();ctx.globalAlpha=toC;nucPellet(ctx,cx,cy,Math.min(w,h)*.06,gl,null);
   // A faint ghost of the two dead stars merging, high to one side, with a dotted trail down to the pellet: where its
   // energy was packed in.
   if(gl>0){const sx=cx+R*.95, sy=cy-R*.7, dr=R*.28;ctx.save();ctx.globalAlpha=gl;ctx.fillStyle='#2a2140';ctx.beginPath();ctx.arc(sx,sy,dr,0,TAU);ctx.fill();
    for(const sd of [-1,1]){const g2=ctx.createRadialGradient(sx+sd*dr*.28,sy,0,sx+sd*dr*.28,sy,dr*.4);g2.addColorStop(0,'#ffffff');g2.addColorStop(.4,'rgba(200,220,255,.95)');g2.addColorStop(1,'rgba(190,210,255,0)');ctx.fillStyle=g2;ctx.beginPath();ctx.arc(sx+sd*dr*.28,sy,dr*.4,0,TAU);ctx.fill();}
    ctx.strokeStyle='rgba(150,110,90,.6)';ctx.lineWidth=1.6;ctx.setLineDash([3,6]);ctx.beginPath();ctx.moveTo(sx-dr*.7,sy+dr*.7);ctx.quadraticCurveTo(cx+R*.7,cy-R*.05,cx+R*.18,cy-R*.02);ctx.stroke();ctx.setLineDash([]);ctx.restore();}
   ctx.restore();if(toC>.5)words.push(['packed in by dead stars',cx,cy-R*.95]);}
 }
 for(const [s,x,y,c] of words)tag(s,x,y,c);
}

// Quantum gravity (kind quantum-gravity) is a film guide: its pictures are a pre-rendered video (film/quantum-gravity.js).
// This draws the stage behind and before the video, and the card when no poster is set: a dark sky over a grid of space
// curving into a well.
function drawQuantumGravity(ctx,w,h,spec,st){
 ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);for(let k=0;k<60;k++){ctx.fillStyle=`rgba(255,255,255,${.2+.5*nucRnd(k+400)})`;ctx.fillRect(nucRnd(k+100)*w,nucRnd(k+200)*h*.55,1.3,1.3);}
 const cx=w/2, hy=h*.55;ctx.strokeStyle='rgba(110,170,255,.7)';ctx.lineWidth=1.2;
 const P=(x,z)=>{const r=Math.hypot(x,z), d=-1.4/Math.sqrt(r*r+.5), s=1/(z+4);return [cx+x*s*w*.5,hy+(.9-d)*s*h*.5-(.9)*h*.05];};
 for(let i=-6;i<=6;i++){ctx.beginPath();for(let k=0;k<=40;k++){const z=-2+k*.2, p=P(i*.6,z);k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);}ctx.stroke();ctx.beginPath();for(let k=0;k<=40;k++){const x=-4+k*.2, p=P(x,-2+(i+6)*.6);k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);}ctx.stroke();}
}
// Learning from mistakes (kind learn): a dark stage with glowing light. Emails as glowing dots on a plane of two clues,
// junk amber diamonds and real mail teal circles, split by a bright line set by two knobs (the weights); misread mail
// ringed red and an error bar; the map of error over both knobs, a valley glowing where the error is low; a ball
// stepping downhill on it while the line swings into place (Physics.learnPath); a valley cross-section with a ball
// bouncing, one crawling and one settling (Physics.learnValley); layers of units with a pulse forward and blame flowing
// back; digit cards it practised on and new ones it is tested on; and a rugged landscape of many valleys.
const LN={bg0:'#0c1222',bg1:'#18203a',junk:'#ffa64d',mail:'#45d6c8',line:'#f1ecff',grid:'rgba(170,180,230,.13)',ink:'rgba(226,230,255,.8)',bad:'#ff5470',ball:'#ffe08a',low:[34,20,84],high:[200,190,244]};
function lnGlow(ctx,x,y,r,col,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(x,y,0,x,y,r*3);g.addColorStop(0,col+'aa');g.addColorStop(.4,col+'40');g.addColorStop(1,col+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*3,0,TAU);ctx.fill();ctx.restore();
 ctx.save();ctx.globalAlpha=a;ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function lnDot(ctx,x,y,r,junk,a=1){if(a<=0)return;if(!junk){lnGlow(ctx,x,y,r,LN.mail,a);return;}
 ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(x,y,0,x,y,r*3);g.addColorStop(0,LN.junk+'aa');g.addColorStop(1,LN.junk+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*3,0,TAU);ctx.fill();ctx.restore();
 ctx.save();ctx.globalAlpha=a;ctx.fillStyle=LN.junk;ctx.beginPath();ctx.moveTo(x,y-r*1.25);ctx.lineTo(x+r*1.25,y);ctx.lineTo(x,y+r*1.25);ctx.lineTo(x-r*1.25,y);ctx.closePath();ctx.fill();ctx.restore();}
// The plane of the two clues: a faint frame and grid; returns the map from clue values (0 to 1) to the stage.
function lnPlane(ctx,X,Y,S,a=1){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=LN.grid;ctx.lineWidth=1;for(let k=1;k<5;k++){ctx.beginPath();ctx.moveTo(X+S*k/5,Y);ctx.lineTo(X+S*k/5,Y+S);ctx.moveTo(X,Y+S*k/5);ctx.lineTo(X+S,Y+S*k/5);ctx.stroke();}
 ctx.strokeStyle='rgba(200,205,240,.45)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(X,Y+S);ctx.lineTo(X+S,Y+S);ctx.stroke();ctx.restore();return p=>[X+p.x*S,Y+S-p.y*S];}
// The sorting line w1·x + w2·y = 1 inside the plane, with the junk side tinted.
function lnLine(ctx,X,Y,S,w1,w2,a=1){if(a<=0)return;const P=(x,y)=>[X+x*S,Y+S-y*S];let A,B;
 if(Math.abs(w2)>1e-6){A=[-2,(1+2*w1)/w2];B=[3,(1-3*w1)/w2];}else{A=[1/w1,-2];B=[1/w1,3];}
 const n=Math.hypot(w1,w2)||1, nx=w1/n*4, ny=w2/n*4;ctx.save();ctx.beginPath();ctx.rect(X,Y,S,S);ctx.clip();ctx.globalAlpha=a*.16;ctx.fillStyle=LN.junk;ctx.beginPath();
 for(const [x,y] of [A,B,[B[0]+nx,B[1]+ny],[A[0]+nx,A[1]+ny]]){const [px,py]=P(x,y);ctx.lineTo(px,py);}ctx.closePath();ctx.fill();
 ctx.globalAlpha=a;ctx.strokeStyle=LN.line;ctx.shadowColor='rgba(230,220,255,.9)';ctx.shadowBlur=12;ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(...P(...A));ctx.lineTo(...P(...B));ctx.stroke();ctx.restore();}
// The error over both knobs, computed once into a small buffer: a dark field brightening into a glowing valley.
let lnMapBuffer=null;
function lnMap(ctx,X,Y,S,a=1){if(a<=0)return;const n=160, top=2.6;if(!lnMapBuffer){lnMapBuffer=document.createElement('canvas');lnMapBuffer.width=lnMapBuffer.height=n;const g=lnMapBuffer.getContext('2d'), img=g.createImageData(n,n);
  const lo=Math.log(Physics.learnError(.54,1.61)), hi=Math.log(2.2);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const e=Physics.learnError((i+.5)/n*top,(1-(j+.5)/n)*top), v=clamp((Math.log(e)-lo)/(hi-lo)), f=Math.pow(1-v,2.2), band=Math.abs(((v*9)%1)-.5)<.05?.18:0, o=(j*n+i)*4;
   for(let c=0;c<3;c++)img.data[o+c]=Math.round(LN.high[c]+(LN.low[c]-LN.high[c])*Math.min(1,f+band));img.data[o+3]=255;}
  g.putImageData(img,0,0);}
 ctx.save();ctx.globalAlpha=a;ctx.imageSmoothingEnabled=true;ctx.drawImage(lnMapBuffer,X,Y,S,S);ctx.strokeStyle='rgba(200,205,240,.45)';ctx.lineWidth=1.4;ctx.strokeRect(X,Y,S,S);ctx.restore();return (w1,w2)=>[X+w1/top*S,Y+S-w2/top*S];}
function lnArrow(ctx,x0,y0,x1,y1,col,lw=2.4,a=1){if(a<=0)return;const an=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(an-.45)*10,y1-Math.sin(an-.45)*10);ctx.lineTo(x1-Math.cos(an+.45)*10,y1-Math.sin(an+.45)*10);ctx.closePath();ctx.fill();ctx.restore();}
function lnKnob(ctx,x,y,r,turn,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#232c4a';ctx.strokeStyle='rgba(210,215,250,.6)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.stroke();
 const an=-Math.PI*.75+turn*Math.PI*1.5;ctx.strokeStyle=LN.ball;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(an)*r*.8,y+Math.sin(an)*r*.8);ctx.stroke();ctx.restore();}
const lnPX=(w,small)=>small?w*.06:(w-Math.min(w*.36,w*.36)-w*.16)/2;
let lnPathCache=null;const lnPath=()=>lnPathCache||(lnPathCache=Physics.learnPath(2.2,.2,.5,40));
function drawLearn(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||9)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||9)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,LN.bg1);bg.addColorStop(1,LN.bg0);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y)=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color:'rgba(30,36,60,.92)'});};
 const data=Physics.learnData(), path=lnPath(), cy=h*.5;
 const S=small?Math.min(w*.42,h*.5):Math.min(h*.66,w*.36), LX=small?w*.05:w*.12, RX=small?w*.53:w*.88-S, PY=cy-S/2;
 const dots=(X,Y,S2,a=1,w1=null,w2=null,ring=0)=>{const P=p=>[X+p.x*S2,Y+S2-p.y*S2], r=Math.max(3,S2*.018);for(const p of data){const [x,y]=P(p);lnDot(ctx,x,y,r,p.junk,a);
  if(ring>0&&w1!==null&&(Physics.learnScore(w1,w2,p)>0)!==p.junk){ctx.save();ctx.globalAlpha=ring*(.65+.35*Math.sin(t*5));ctx.strokeStyle=LN.bad;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(x,y,r*3.2,0,TAU);ctx.stroke();ctx.restore();}}};
 const pic=['loop','unit','error','map','descend','rate','layers','test','open'][stage]||'open';
 // The poster: the error map, a glowing valley, and a ball's trail of steps running down into it.
 if(preview){const s=Math.min(w,h)*.8, X=(w-s)/2, Y=(h-s)/2, M=lnMap(ctx,X,Y,s);ctx.save();ctx.strokeStyle='rgba(255,176,32,.95)';ctx.lineWidth=2.6;ctx.setLineDash([2,7]);ctx.lineCap='round';ctx.beginPath();path.forEach(([a,b],i)=>{const [x,y]=M(a,b);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.restore();
  const [bx,by]=M(...path[14]);lnGlow(ctx,bx,by,s*.03,LN.ball);return;}
 if(pic==='loop'){
  // The whole story in fast forward: a sorting line swings from a bad guess into place, again and again (first and
  // second lines), then rests while the loop's three steps are named (third).
  const X=lnPX(w,small), go=smooth((t-at(0)-.6)/Math.max(3,at(2)-at(0)-1)), k=Math.round(go*40), [w1,w2]=path[clamp(k||0,0,40)];
  lnPlane(ctx,X,PY,S);
  lnLine(ctx,X,PY,S,w1,w2);dots(X,PY,S);
  if(t>at(1)-.2&&t<at(2))words.push(['learned from examples',X+S/2,PY-20]);if(t>=at(2))words.push(['guess, measure, nudge',X+S/2,PY-20]);
 }
 else if(pic==='unit'){
  // Emails appear as dots (first line), placed by two clues, the axes named (second); two knobs turn and the line
  // swings with them, junk on its tinted side (third).
  const X=lnPX(w,small), a1=smooth((t-at(0)-.2)/1), a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8), turn=a3*Math.sin((t-at(2))*1.1)*.35;
  const w1=1+turn*1.2, w2=1.25-turn*.5;lnPlane(ctx,X,PY,S,a1);if(a3>0)lnLine(ctx,X,PY,S,w1,w2,a3);dots(X,PY,S,a1);
  if(a2>0){words.push(['links',X+S/2,PY+S+20]);words.push(['exclamation marks',X+half('exclamation marks')-8,PY-20]);}
  if(a3>0){const kx=small?w*.8:X+S+w*.1, r=Math.min(30,S*.11);lnKnob(ctx,kx,cy-r*1.8,r,.5+turn,a3);lnKnob(ctx,kx,cy+r*1.8,r,.5-turn*.6,a3);if(a3>.5){words.push(['knob 1',kx,cy-r*3.3]);words.push(['knob 2',kx,cy+r*3.4]);}}
  if(a1>.5&&a2<.5){words.push(['junk',X+S*.82,PY+S*.14]);words.push(['real mail',X+S*.2,PY+S*.88]);}
 }
 else if(pic==='error'){
  // The first guess, a badly placed line (first line); the mail it sorts wrongly ringed red (second); an error bar (third).
  const X=lnPX(w,small), [w1,w2]=path[0], r2=smooth((t-at(1)-.2)/.8), r3=smooth((t-at(2)-.2)/1);
  lnPlane(ctx,X,PY,S);lnLine(ctx,X,PY,S,w1,w2);dots(X,PY,S,1,w1,w2,r2);
  {const kx=small?w*.8:X+S+w*.1, r=Math.min(30,S*.11), spin=smooth((t-at(0)-.2)/1.2);lnKnob(ctx,kx,cy-r*1.8,r,.5+spin*.42);lnKnob(ctx,kx,cy+r*1.8,r,.5-spin*.4);if(t<at(1)){words.push(['knob 1',kx,cy-r*3.3]);words.push(['knob 2',kx,cy+r*3.4]);}}
  if(r3>0){const bx=X, bw=S, by=PY+S+28, v=Physics.learnError(w1,w2)/Physics.learnError(.2,.3);ctx.save();ctx.globalAlpha=r3;ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(bx,by-5,bw,10);ctx.fillStyle=LN.bad;ctx.fillRect(bx,by-5,bw*clamp(v)*r3,10);ctx.restore();if(r3>.5)words.push(['error',bx+bw*clamp(v)*.5,by+22]);}
  if(t>at(0)+.4&&r2<.5)words.push(['a first, random guess',X+S/2,PY-20]);if(r2>.5){const bad=data.filter(p=>(Physics.learnScore(w1,w2,p)>0)!==p.junk).sort((a,b)=>b.y-a.y)[0];words.push(['wrong side',X+bad.x*S,PY+S-bad.y*S-34]);}
 }
 else if(pic==='map'){
  // The plane stays small on the left with its line; on the right a map of both knobs, the current setting marked
  // (first line); the error fills it in as brightness, a valley glowing (second); its lowest point marked (third).
  const a2=smooth((t-at(1)-.2)/1.4), a3=smooth((t-at(2)-.2)/.8), [w1,w2]=path[0];
  lnPlane(ctx,LX,PY,S);lnLine(ctx,LX,PY,S,w1,w2);dots(LX,PY,S);
  ctx.save();ctx.strokeStyle='rgba(200,205,240,.45)';ctx.lineWidth=1.4;ctx.strokeRect(RX,PY,S,S);ctx.restore();const M=lnMap(ctx,RX,PY,S,a2)||((a,b)=>[RX+a/2.6*S,PY+S-b/2.6*S]);
  const [mx,my]=M(w1,w2);lnGlow(ctx,mx,my,6,LN.ball);words.push(['knob 1',RX+S/2,PY+S+20]);words.push(['knob 2',RX+S/2,PY-20]);
  if(t>at(0)+.4&&a2<.5)words.push(['current knobs',mx-S*.1,my-26]);if(a2>.5&&a3<.5){const [vx,vy]=M(.54,1.61);words.push(['dark: low error',vx+S*.1,vy+34]);}
  if(a3>0){const [vx,vy]=M(.54,1.61);ctx.save();ctx.globalAlpha=a3;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(vx,vy,12,0,TAU);ctx.stroke();ctx.restore();if(a3>.5){const hw=half('lowest error');words.push(['lowest error',clamp(vx,RX+hw+6,RX+S-hw-6),vy-26]);}}
 }
 else if(pic==='descend'){
  // The ball walks down the map step by step, an arrow showing the downhill slope (all three lines); on the left the
  // sorting line swings into place with it.
  const go=clamp((t-at(0)-.4)/(Math.max(6,at(2)+3-at(0)))), k=Math.min(40,Math.floor(go*40)), [w1,w2]=path[k];
  lnPlane(ctx,LX,PY,S);lnLine(ctx,LX,PY,S,w1,w2);dots(LX,PY,S);const M=lnMap(ctx,RX,PY,S);
  ctx.save();ctx.strokeStyle='rgba(255,176,32,.95)';ctx.lineWidth=2.4;ctx.setLineDash([2,6]);ctx.lineCap='round';ctx.beginPath();for(let i=0;i<=k;i++){const [x,y]=M(...path[i]);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();ctx.restore();
  const [bx,by]=M(w1,w2), [g1,g2]=Physics.learnGrad(w1,w2), gl=Math.hypot(g1,g2);if(gl>.02&&t>at(1)-.2)lnArrow(ctx,bx,by,bx-g1/gl*S*.14,by+g2/gl*S*.14,'#ffffff',2.4);lnGlow(ctx,bx,by,7,LN.ball);
  if(t<at(1))words.push(['a step downhill',RX+S/2,PY-20]);else if(t<at(2))words.push(['step against the gradient',RX+S/2,PY-20]);else words.push(['the line swings into place',LX+S/2,PY-20]);
 }
 else if(pic==='rate'){
  // A valley seen side on: a ball taking big steps leaps across and back (first line); one taking tiny steps creeps
  // (second); one with a middling step settles at the bottom (third) (Physics.learnValley).
  const vx=w/2, vw=w*(small?.42:.34), vy=h*.78, vh=h*.56, V=x=>[vx+x*vw,vy-x*x*vh];
  ctx.save();ctx.strokeStyle='rgba(214,196,255,.85)';ctx.lineWidth=2.6;ctx.shadowColor='rgba(214,196,255,.6)';ctx.shadowBlur=10;ctx.beginPath();for(let i=0;i<=80;i++){const [x,y]=V(-1+i/40);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();ctx.restore();
  const phase=t<at(1)?0:t<at(2)?1:2;
  const ball=(rate,x0,t0,col,lab,on)=>{const tt=t-t0;if(tt<0)return;const seq=Physics.learnValley(x0,rate,24), f=Math.min(23.999,tt/0.55), i=Math.floor(f), u=smooth(f-i), x=seq[i]+(seq[i+1]-seq[i])*u, a=on?1:.4;
   if(rate>.6){for(let k=0;k<=Math.min(i,3);k++){const [lx,ly]=V(seq[k]);ctx.save();ctx.globalAlpha=a*.8;ctx.fillStyle=col;ctx.beginPath();ctx.arc(lx,ly-3,3.5,0,TAU);ctx.fill();ctx.restore();}
    ctx.save();ctx.globalAlpha=a*.35;ctx.strokeStyle=col;ctx.lineWidth=1.6;ctx.setLineDash([3,5]);ctx.beginPath();for(let q=0;q<=40;q++){const f2=q/40, xx=seq[0]+(seq[1]-seq[0])*f2, [qx,qy]=V(xx);ctx.lineTo(qx,qy-8-Math.sin(f2*Math.PI)*vh*.95);}ctx.stroke();ctx.restore();}
   const [px,py]=V(x), hop=rate>.6?Math.sin(u*Math.PI)*vh*.95:0;lnGlow(ctx,px,py-8-hop,7,col,a);if(lab&&(on||phase===2))words.push([lab,rate>.6?w/2:clamp(px,w*.15,w*.85),rate>.6?h*.12:py-hop-40]);};
  ball(1,-.92,at(0)+.3,LN.junk,'too big: bounces',phase===0);
  ball(.01,.7,at(1),LN.mail,'too small: crawls',phase===1);
  ball(.3,-.92,at(2),LN.ball,'about right: settles',phase===2);
 }
 else if(pic==='layers'){
  // Layers of units joined by many faint links; a pulse runs forward (first line); then blame runs backward, lighting
  // each link in turn (second and third).
  const L=[3,5,5,4,2], lx=i=>w*(.18+.64*i/(L.length-1)), ly=(i,j)=>cy+(j-(L[i]-1)/2)*Math.min(h*.13,52), fw=((t-at(0)-.3)/2.4)%1.2, back=clamp((t-at(2)-.2)/2.6);
  for(let i=0;i<L.length-1;i++)for(let a=0;a<L[i];a++)for(let b=0;b<L[i+1];b++){const band=L.length-2-i, prog=back*(L.length-1), fwd=t<at(2)?clamp(1-Math.abs(fw*(L.length-1)-i-.5)*1.6):0, bk=t>=at(2)?clamp(1-Math.abs((1-back)*(L.length-1)-i-.5)*1.6):0, s=Math.abs(Math.sin(i*7.1+a*3.3+b*1.7));
   const lit=t>=at(2)?(band<Math.floor(prog)?.95-.18*band:band===Math.floor(prog)?clamp(prog-band)*(.95-.18*band):0):0;ctx.save();ctx.globalAlpha=Math.min(1,.12+.6*fwd+lit*(.5+.5*s));ctx.strokeStyle=lit>0?LN.junk:LN.mail;ctx.lineWidth=1+1.6*fwd+lit*2.4*s;ctx.beginPath();ctx.moveTo(lx(i),ly(i,a));ctx.lineTo(lx(i+1),ly(i+1,b));ctx.stroke();ctx.restore();}
  for(let i=0;i<L.length;i++)for(let j=0;j<L[i];j++)lnGlow(ctx,lx(i),ly(i,j),7,'#cfc4ff',.95);
  if(t>at(0)+.4&&t<at(1))words.push(['layers of sorters',w/2,h*.1]);else if(t>=at(1)&&t<at(2))words.push(['GPT-3: 175 billion knobs',w/2,h*.1]);else if(t>=at(2))words.push(['blame flows back',w/2,h*.1]);
  if(t>=at(2)){const ox=lx(L.length-1), oy=ly(L.length-1,1);ctx.save();ctx.strokeStyle=LN.bad;ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(ox,oy,15,0,TAU);ctx.stroke();ctx.restore();words.push(['the mistake',ox,oy+40]);}
 }
 else if(pic==='test'){
  // Digit cards it practised on (first line); new cards it never saw (second); ticks appear on the new ones (third).
  const card=(x,y,s,d,rot,a,mark)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.translate(x,y);ctx.fillStyle='#1d2645';ctx.strokeStyle='rgba(210,215,250,.5)';ctx.lineWidth=1.4;ctx.fillRect(-s/2,-s/2,s,s);ctx.strokeRect(-s/2,-s/2,s,s);
   ctx.rotate(rot);ctx.fillStyle='#f1ecff';ctx.font=`600 ${Math.round(s*.64)}px 'Bradley Hand','Noteworthy','Segoe Print','Comic Sans MS',cursive`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(d),0,s*.03);ctx.restore();
   if(mark==='miss'){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=LN.bad;ctx.lineWidth=2.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+s*.2,y+s*.2);ctx.lineTo(x+s*.4,y+s*.4);ctx.moveTo(x+s*.4,y+s*.2);ctx.lineTo(x+s*.2,y+s*.4);ctx.stroke();ctx.restore();}
   else if(mark){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=LN.mail;ctx.lineWidth=2.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+s*.18,y+s*.3);ctx.lineTo(x+s*.27,y+s*.39);ctx.lineTo(x+s*.43,y+s*.2);ctx.stroke();ctx.restore();}};
  const s=Math.min(w*.07,h*.13), gap=s*1.25, a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/1.2), D1=[3,7,1,9,4,0,2,8], D2=[5,1,6,3,8,2,9,7];
  const grid=(x0,ds,a,mk,miss=-1)=>ds.forEach((d,k)=>card(x0+(k%4)*gap,cy-gap*.5+Math.floor(k/4)*gap,s,d,Math.sin(k*2.3+d)*.12,a,mk&&mk>k/8?(k===miss?'miss':true):false));
  const x1=w*.27-gap*1.5, x2=w*.73-gap*1.5;grid(x1,D1,1,t>at(0)+.6?1:0);grid(x2,D2,a2,a3,6);
  words.push(['examples it practised on',w*.27,cy-gap*1.4]);if(a2>.5)words.push(['new ones, never seen',w*.73,cy-gap*1.4]);if(a3>.5)words.push(['over 99% right',w*.73,cy+gap*1.5]);
 }
 else{
  // A rugged landscape with many valleys; several balls roll down into different ones (first line); a question
  // glows over it (second); the three steps return (third).
  const gx0=w*.08, gw=w*.84, gy=cy+h*.24, gh=h*.4, F=x=>.55+.22*Math.sin(x*7.3)+.13*Math.sin(x*17.1+1)+.08*Math.sin(x*31.7+2)-.25*Math.cos(x*2.1), P=x=>[gx0+x*gw,gy-F(x)*gh];
  ctx.save();ctx.strokeStyle='rgba(214,196,255,.85)';ctx.lineWidth=2.4;ctx.shadowColor='rgba(214,196,255,.6)';ctx.shadowBlur=10;ctx.beginPath();for(let i=0;i<=200;i++){const [x,y]=P(i/200);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();ctx.restore();
  const roll=smooth((t-at(0)-.3)/2.6);[.03,.2,.37,.57,.77,.95].forEach((x0,k)=>{let x=x0;for(let s=0;s<500*roll;s++){const d=(F(x+1e-3)-F(x-1e-3))/2e-3;x-=.0012*d;}const [px,py]=P(x);lnGlow(ctx,px,py-8,6,LN.ball);});
  const q=smooth((t-at(1)-.2)/1);
  const ly0=gy-gh*1.15-30;if(t>at(0)+.4&&q<.5)words.push(['many knobs, many valleys',w/2,ly0]);const both=t>=at(2)+.2, side=both&&!small;if(q>.5)words.push(['why it generalises: open',side?w*.3:w/2,ly0]);if(both)words.push(['guess, measure, nudge',side?w*.7:w/2,side?ly0:ly0-34]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}
// Why a quark never comes out alone (kind confine): soft shaded spheres on a warm stage. A proton as a glassy sphere
// holding three shaded quark balls; two protons colliding into a spray with no lone quark; electrons darting through a
// proton, a few bouncing back off hidden stones; two magnets whose pull arrows shrink as they part beside two quarks
// whose arrows stay the same, a weight block for the fifteen tonnes; gluon beads bunching into a glowing string; the
// string stretched with an energy meter (Physics.quarkStringGeV); the snap into a new quark and antiquark; jets with
// snap after snap along one spray; the proton's mass, one percent quarks and the rest glue energy; and the open question.
const CF={ink:'#4a2f3a',quark:'#d9485f',anti:'#4f7fd1',glass:'rgba(255,240,244,.55)',edge:'rgba(120,70,90,.55)',string:'#f2a93b',electron:'#5fb8e8',bead:'#f6c25b',north:'#6b6f7a',south:'#8e939e'};
// A soft shaded sphere: a lit top-left, a darker rim and a faint shadow on the ground below.
function cfBall(ctx,x,y,r,col,a=1,shadow=true){if(a<=0||r<=0)return;ctx.save();ctx.globalAlpha=a;
 if(shadow){ctx.fillStyle='rgba(70,30,45,.12)';ctx.beginPath();ctx.ellipse(x+r*.15,y+r*1.05,r*.85,r*.22,0,0,TAU);ctx.fill();}
 const g=ctx.createRadialGradient(x-r*.38,y-r*.42,r*.08,x,y,r);g.addColorStop(0,'#ffffff');g.addColorStop(.18,col);g.addColorStop(1,cfShade(col,.55));ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
const cfShade=(hex,k)=>{const n=parseInt(hex.slice(1),16), c=[n>>16,(n>>8)&255,n&255].map(v=>Math.round(v*k));return `rgb(${c[0]},${c[1]},${c[2]})`;};
// A proton: a glassy sphere with a soft highlight, drawn behind its quarks.
function cfGlass(ctx,x,y,r,a=1,glow=0){if(a<=0)return;ctx.save();ctx.globalAlpha=a;const g=ctx.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);g.addColorStop(0,'rgba(255,255,255,.85)');g.addColorStop(.5,CF.glass);g.addColorStop(1,'rgba(230,180,195,.55)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 if(glow>0){const h=ctx.createRadialGradient(x,y,0,x,y,r);h.addColorStop(0,`rgba(246,190,80,${.75*glow})`);h.addColorStop(1,`rgba(246,190,80,${.25*glow})`);ctx.fillStyle=h;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}
 ctx.strokeStyle=CF.edge;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.restore();}
// The gluon string: a glowing band between two points, a little thinner in the middle.
function cfString(ctx,x0,y0,x1,y1,wd,a=1){if(a<=0)return;const L=Math.hypot(x1-x0,y1-y0);if(L<1)return;const ux=(x1-x0)/L, uy=(y1-y0)/L, nx=-uy, ny=ux;ctx.save();ctx.globalAlpha=a;ctx.shadowColor='rgba(246,169,59,.8)';ctx.shadowBlur=12;
 const g=ctx.createLinearGradient(x0+nx*wd,y0+ny*wd,x0-nx*wd,y0-ny*wd);g.addColorStop(0,'rgba(242,169,59,.55)');g.addColorStop(.5,'#ffd27a');g.addColorStop(1,'rgba(242,169,59,.55)');ctx.fillStyle=g;ctx.beginPath();
 ctx.moveTo(x0+nx*wd,y0+ny*wd);ctx.quadraticCurveTo((x0+x1)/2+nx*wd*.7,(y0+y1)/2+ny*wd*.7,x1+nx*wd,y1+ny*wd);ctx.lineTo(x1-nx*wd,y1-ny*wd);ctx.quadraticCurveTo((x0+x1)/2-nx*wd*.7,(y0+y1)/2-ny*wd*.7,x0-nx*wd,y0-ny*wd);ctx.closePath();ctx.fill();ctx.restore();}
function cfArrow(ctx,x0,y0,x1,y1,col,lw=3,a=1){if(a<=0)return;const an=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(an-.45)*11,y1-Math.sin(an-.45)*11);ctx.lineTo(x1-Math.cos(an+.45)*11,y1-Math.sin(an+.45)*11);ctx.closePath();ctx.fill();ctx.restore();}
function cfFlash(ctx,x,y,r,a){if(a<=0)return;ctx.save();ctx.globalAlpha=a;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,236,170,.95)');g.addColorStop(1,'rgba(255,236,170,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function cfPair(ctx,x,y,r,an,a=1){const d=r*2.2, ux=Math.cos(an)*d/2, uy=Math.sin(an)*d/2;cfString(ctx,x-ux,y-uy,x+ux,y+uy,Math.max(1.2,r*.3),a*.8);cfBall(ctx,x-ux,y-uy,r,CF.quark,a,false);cfBall(ctx,x+ux,y+uy,r,CF.anti,a,false);}
const cfRnd=k=>{const s=Math.sin(k*91.7+2.3)*43758.5453;return s-Math.floor(s);};
// Three quarks inside a proton at (x, y) of radius r, the threesome turning slowly.
const cfTrio=(x,y,r,t,a=1,spin=.15)=>[0,1,2].map(k=>{const an=-Math.PI/2+k*TAU/3+t*spin;return [x+Math.cos(an)*r*.42,y+Math.sin(an)*r*.42];});
function drawConfine(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||9)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||9)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y)=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color:'rgba(60,32,44,.92)'});};
 const cx=w/2, cy=h*.48, R=Math.min(w*.3,h*.36), rq=Math.max(8,Math.min(18,R*.11));
 const meter=(lab,v)=>{const mx0=cx-w*.18, mx1=cx+w*.18, my=h-26;ctx.save();ctx.fillStyle='rgba(74,47,58,.12)';ctx.fillRect(mx0,my-5,mx1-mx0,10);ctx.fillStyle=CF.string;ctx.fillRect(mx0,my-5,(mx1-mx0)*clamp(v),10);ctx.restore();words.push([lab,cx,my-22]);};
 const pic=['core','darts','fade','glue','stretch','snap','jets','mass','open'][stage]||'open';
 // The poster: two quarks held by a glowing string that is cracking in the middle.
 if(preview){const r=Math.min(w,h)*.1, x0=cx-w*.24, x1=cx+w*.24;cfString(ctx,x0,cy,cx-r*.25,cy,r*.32);cfString(ctx,cx+r*.25,cy,x1,cy,r*.32);cfFlash(ctx,cx,cy,r*1.4,.85);cfBall(ctx,x0,cy,r,CF.quark);cfBall(ctx,x1,cy,r,CF.anti);return;}
 if(pic==='core'){
  // A proton with three quarks (first line); two protons fly together and burst into a spray, no quark alone (second);
  // two quarks held by a string (third).
  const s2=t>=at(1)-.2, s3=t>=at(2)-.1;
  if(!s2){const r=R*.75, a=smooth((t-.2)/1);cfGlass(ctx,cx,cy,r,a);cfTrio(cx,cy,r,t).forEach(([x,y])=>cfBall(ctx,x,y,r*.17,CF.quark,a));if(a>.5){words.push(['a proton',cx,cy-r-20]);words.push(['three quarks',cx,cy+r+22]);}}
  else if(!s3){const tt=t-at(1)+.2, go=clamp(tt/2.2), r=R*.3, x1=cx-w*.36*(1-go), x2=cx+w*.36*(1-go), burst=smooth((tt-2.2)/1.4);
   if(burst<.3)for(const x of [x1,x2]){cfGlass(ctx,x,cy,r,1-burst*3);cfTrio(x,cy,r,t).forEach(([qx,qy])=>cfBall(ctx,qx,qy,r*.18,CF.quark,1-burst*3,false));}
   cfFlash(ctx,cx,cy,R*.7,burst*(1-smooth((tt-2.6)/1.2)));
   for(let k=0;k<12;k++){const an=cfRnd(k)*TAU, d=burst*R*(.5+1.1*cfRnd(k+30));cfPair(ctx,cx+Math.cos(an)*d,cy+Math.sin(an)*d*.75,Math.max(4,rq*.45),an+1.3*cfRnd(k+5),burst);}
   if(burst>.5)words.push(['never a lone quark',cx,cy+R*1.1]);}
  else{const a=smooth((t-at(2)+.1)/.8), x0=cx-w*.18, x1=cx+w*.18;cfString(ctx,x0,cy,x1,cy,rq*.55,a);cfBall(ctx,x0,cy,rq*1.3,CF.quark,a);cfBall(ctx,x1,cy,rq*1.3,CF.anti,a);if(a>.5)words.push(['a pull that never fades',cx,cy-R*.5]);}
 }
 else if(pic==='darts'){
  // A proton, its inside hidden (first line); electrons dart in from the left and pass through (second); a few bounce
  // back hard off three small stones, which then show (third).
  const r=R*.8, fire=smooth((t-at(1)+.3)/.6), show=smooth((t-at(2)-.3)/1.2), stones=cfTrio(cx,cy,r,0,1,0);
  cfGlass(ctx,cx,cy,r);ctx.save();ctx.globalAlpha=.55*(1-show);ctx.fillStyle='rgba(225,180,195,.9)';ctx.beginPath();ctx.arc(cx,cy,r*.96,0,TAU);ctx.fill();ctx.restore();
  stones.forEach(([x,y])=>cfBall(ctx,x,y,r*.12,CF.quark,show,false));
  if(fire>0)for(let k=0;k<8;k++){if(small&&k%2===0&&k!==2)continue;const hard=t>=at(2)-.2&&(k===1||k===5), sp=hard?.28:.5, ph=((t-at(1))*sp+cfRnd(k+70)*.9+k/8)%1, y0=cy-r*.8+(k+.3*cfRnd(k+90))/7.3*r*1.6, x=cx-w*.42+ph*w*.84, st=stones[k===1?0:2], bx=st[0]-r*.12, dir=k===1?-1:1;
   let px=x, py=y0, tx=-1, ty=0;if(hard){py=st[1];if(x>bx){const d=x-bx, an=dir*1.1;px=bx+Math.cos(an)*d*.9;py=st[1]+Math.sin(an)*d*.9;tx=-Math.cos(an);ty=-Math.sin(an);if(d<w*.05)cfFlash(ctx,st[0],st[1],r*.32,.9*(1-d/(w*.05)));
     ctx.save();ctx.globalAlpha=fire*.45;ctx.strokeStyle=CF.electron;ctx.lineWidth=2;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(cx-w*.42,st[1]);ctx.lineTo(bx,st[1]);ctx.lineTo(px,py);ctx.stroke();ctx.restore();}}
   const vis=fire*(1-smooth((Math.max(Math.abs(px-cx)-w*.42,Math.abs(py-cy)-h*.44))/20));
   ctx.save();ctx.globalAlpha=vis*.45;ctx.strokeStyle=CF.electron;ctx.lineWidth=2.4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(px+tx*16,py+ty*16);ctx.lineTo(px,py);ctx.stroke();ctx.restore();
   cfBall(ctx,px,py,5,CF.electron,vis,false);}
  if(t>at(0)+.4&&fire<.5)words.push(['a proton',cx,cy-r-20]);else if(fire>=.5&&show<.5)words.push(['fast electrons',cx-w*.32,cy-r-20]);if(show>.5)words.push(['glancing off small stones',cx,cy+r+24]);
 }
 else if(pic==='fade'){
  // Two magnets drift apart, their pull arrows shrinking (first line); two quarks drift apart on a string, their arrows
  // the same length all along (second); a weight block for the fifteen tonnes hangs from the string (third).
  const y1=h*.3, y2=h*.66, go=clamp((t-at(0)-.4)/Math.max(2.5,at(1)-at(0)-.6)), sep=w*(small?.16:.1)+w*(small?.5:.3)*smooth(Math.min(1,go*1.4)), a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8);
  const mg=(x,col,lab)=>{ctx.save();ctx.fillStyle=col;ctx.strokeStyle=cfShade(col,.6);ctx.lineWidth=1.6;const bw=Math.min(64,w*.08), bh=bw*.55;ctx.beginPath();ctx.roundRect?ctx.roundRect(x-bw/2,y1-bh/2,bw,bh,6):ctx.rect(x-bw/2,y1-bh/2,bw,bh);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font=`800 ${Math.round(bh*.6)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lab,x,y1+1);ctx.restore();};
  const mL=cx-sep/2, mR=cx+sep/2, s0=w*(small?.16:.1), pullM=Math.max(10,w*.07*Math.pow(s0/sep,2));mg(mL,CF.north,'N');mg(mR,CF.south,'S');
  {const e=Math.min(64,w*.08)/2+6;cfArrow(ctx,mL+e,y1,mL+e+pullM,y1,CF.ink,3);cfArrow(ctx,mR-e,y1,mR-e-pullM,y1,CF.ink,3);}
  words.push(['magnets: the pull fades',cx,y1-46]);
  if(a2>0){const qL=cx-sep/2, qR=cx+sep/2;cfString(ctx,qL,y2,qR,y2,rq*.5,a2);cfBall(ctx,qL,y2,rq*1.2,CF.quark,a2);cfBall(ctx,qR,y2,rq*1.2,CF.anti,a2);const pl=w*.05;cfArrow(ctx,qL+rq*1.6,y2,qL+rq*1.6+pl,y2,CF.ink,3,a2);cfArrow(ctx,qR-rq*1.6,y2,qR-rq*1.6-pl,y2,CF.ink,3,a2);
   if(a2>.5)words.push(['quarks: the pull stays',cx,y2-48]);
   if(a3>0){const bx=cx, top=y2+rq*.5, by=y2+h*.14, bw=Math.min(90,w*.13);ctx.save();ctx.globalAlpha=a3;ctx.strokeStyle=CF.ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(bx,top);ctx.lineTo(bx,by-bw*.3);ctx.stroke();
    const g=ctx.createLinearGradient(bx,by-bw*.3,bx,by+bw*.35);g.addColorStop(0,'#8a7a80');g.addColorStop(1,'#4d4146');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(bx-bw*.38,by-bw*.3);ctx.lineTo(bx+bw*.38,by-bw*.3);ctx.lineTo(bx+bw*.5,by+bw*.35);ctx.lineTo(bx-bw*.5,by+bw*.35);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fff';ctx.font=`800 ${Math.round(bw*.26)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`${Math.round(Physics.quarkTensionTonnes())} t`,bx,by+bw*.05);ctx.restore();if(a3>.5)words.push(['about 15 tonnes',bx,by+bw*.35+24]);}}
 }
 else if(pic==='glue'){
  // Two quarks; gluon beads flow between them along wide arcs (first line); the beads stick together and the arcs pull
  // in to a narrow string (second); the string glows on its own (third).
  const x0=cx-w*.22, x1=cx+w*.22, bunch=smooth((t-at(1)-.2)/2), s3=smooth((t-at(2)-.2)/1);
  cfString(ctx,x0,cy,x1,cy,rq*.55,s3);
  for(let lane=-3;lane<=3;lane++)for(let k=0;k<9;k++){const f=((k/9+t*.12+lane*.05)%1+1)%1, x=x0+(x1-x0)*f, bow=Math.sin(Math.PI*f)*lane*R*.22*(1-bunch);
   const y=cy+bow+lane*rq*.12*bunch;cfBall(ctx,x,y,Math.max(2.5,rq*.28),CF.bead,(1-s3*.45)*smooth((t-at(0)-.2)/.8),false);}
  cfBall(ctx,x0,cy,rq*1.3,CF.quark);cfBall(ctx,x1,cy,rq*1.3,CF.anti);
  if(t>at(0)+.4&&bunch<.5)words.push(['gluons, the glue',cx,cy-R*.6]);else if(bunch>=.5&&s3<.5)words.push(['they stick together',cx,cy-R*.4]);if(s3>.5)words.push(['a narrow string',cx,cy-R*.4]);
 }
 else if(pic==='stretch'){
  // Two quarks pulled apart: the string lengthens at the same width while the energy stored climbs (all three lines).
  const pull=smooth((t-at(0)-.3)/Math.max(3,at(2)+2-at(0))), sep=w*(.1+(small?.5:.62)*pull), x0=cx-sep/2, x1=cx+sep/2;
  cfString(ctx,x0,cy,x1,cy,rq*.55);cfBall(ctx,x0,cy,rq*1.3,CF.quark);cfBall(ctx,x1,cy,rq*1.3,CF.anti);
  cfArrow(ctx,x0-rq*1.7,cy,x0-rq*1.7-w*.05,cy,CF.ink);cfArrow(ctx,x1+rq*1.7,cy,x1+rq*1.7+w*.05,cy,CF.ink);
  {const v=Physics.quarkStringGeV(.4+2.4*pull)/Physics.quarkStringGeV(2.8), mx0=cx-w*.2, mx1=cx+w*.2, my=cy+R*.62;ctx.save();ctx.fillStyle='rgba(74,47,58,.12)';ctx.fillRect(mx0,my-5,mx1-mx0,10);ctx.fillStyle=CF.string;ctx.fillRect(mx0,my-5,(mx1-mx0)*clamp(v),10);ctx.restore();
   if(v>.92)cfFlash(ctx,mx1,my,26+6*Math.sin(t*5),.7);words.push(['energy stored',cx,my+26]);}if(t>at(0)+.4)words.push(['pulling apart',cx,cy-R*.5]);
 }
 else if(pic==='snap'){
  // The stretched string (first line); it snaps in a flash and a new quark and antiquark appear at the break (second);
  // the two pairs drift apart (third).
  const brk=smooth((t-at(0)-1.6)/.5), drift=smooth((t-at(2)-.2)/1.6), half0=small?w*.24:w*.32, gap=Math.max(rq*5,w*.06)+(small?w*.08:w*.14)*drift;
  const L0=cx-half0-gap*.4, L1=cx-gap/2, R0=cx+gap/2, R1=cx+half0+gap*.4;
  if(brk<1)cfString(ctx,cx-half0,cy,cx+half0,cy,rq*.55,1-brk);
  if(brk>0){cfString(ctx,L0,cy,L1,cy,rq*.55,brk);cfString(ctx,R0,cy,R1,cy,rq*.55,brk);cfFlash(ctx,cx,cy,R*.6,brk*(1-smooth((t-at(0)-2.6)/1.4)));
   const nw=smooth((t-at(1)-.1)/.8);cfBall(ctx,L1,cy,rq*1.3*nw,CF.anti);cfBall(ctx,R0,cy,rq*1.3*nw,CF.quark);}
  cfBall(ctx,brk>0?L0:cx-half0,cy,rq*1.3,CF.quark);cfBall(ctx,brk>0?R1:cx+half0,cy,rq*1.3,CF.anti);
  if(t<at(1))words.push([brk>.5?'snap':'a long string',cx,cy-R*.5]);else if(t<at(2))words.push(['a new quark and antiquark',cx,cy-R*.5]);else words.push(['two pairs, no lone quark',cx,cy-R*.5]);
 }
 else if(pic==='jets'){
  // A collision point; along one direction a quark races off, its string snapping again and again (first and second
  // lines); two narrow sprays fly out (third).
  const go=clamp((t-at(0)-.3)/(Math.max(4,at(2)-at(0)))), an=-.3, L=Math.min(w,h)*(small?.42:.5), ux=Math.cos(an), uy=Math.sin(an);
  cfFlash(ctx,cx,cy,22,.8);
  for(const s of [1,-1]){const n=Math.floor(go*26);for(let k=0;k<n;k++){const f=.12+.88*cfRnd(k*7+(s>0?3:80))*Math.min(1,(k+1)/26/go||0), d=L*f, spread=(cfRnd(k*3+(s>0?0:50))-.5)*.42*f*L;const px=cx+s*ux*d-uy*spread, py=cy+s*uy*d+ux*spread;cfPair(ctx,px,py,3+1.5*cfRnd(k+7),an+cfRnd(k+11)*3,1);}
   ctx.save();ctx.globalAlpha=.07;ctx.fillStyle=CF.string;ctx.beginPath();ctx.moveTo(cx,cy);const ca=an+(s>0?0:Math.PI);ctx.lineTo(cx+Math.cos(ca-.2)*L,cy+Math.sin(ca-.2)*L);ctx.lineTo(cx+Math.cos(ca+.2)*L,cy+Math.sin(ca+.2)*L);ctx.closePath();ctx.fill();ctx.restore();
   const head=L*Math.min(1,go*1.05), hx=cx+s*ux*head, hy=cy+s*uy*head;if(go<.97){cfString(ctx,cx+s*ux*head*.82,cy+s*uy*head*.82,hx,hy,4);cfBall(ctx,hx,hy,rq,s>0?CF.quark:CF.anti);}}
  if(t>at(0)+.4&&t<at(1))words.push(['a quark knocked out',cx,cy-L*.62]);else if(t>=at(1)&&t<at(2))words.push(['snap after snap',cx,cy-L*.62]);else if(t>=at(2))words.push(['two jets',cx,cy-L*.62]);
 }
 else if(pic==='mass'){
  // A proton beside a bar for its mass: a sliver for the quarks (first line); the rest fills gold as the glue's energy
  // and the proton glows inside (second and third) (Physics.quarkMassShare).
  const r=Math.min(R*.65,w*.15), px=w*.28, bx=w*.46, bw=w*.46, by=cy-15, bh=30, share=Physics.quarkMassShare(), fill=smooth((t-at(1)-.2)/1.6);
  cfGlass(ctx,px,cy,r,1,fill);const tri=cfTrio(px,cy,r,t), m8=[(tri[0][0]+tri[1][0]+tri[2][0])/3,(tri[0][1]+tri[1][1]+tri[2][1])/3];tri.forEach(q=>cfString(ctx,...q,...m8,4,.5+.5*fill));tri.forEach(([x,y])=>cfBall(ctx,x,y,r*.17,CF.quark));
  ctx.save();ctx.strokeStyle=CF.ink;ctx.lineWidth=1.6;ctx.strokeRect(bx,by,bw,bh);const sl=Math.max(7,bw*share);ctx.fillStyle=CF.quark;ctx.fillRect(bx,by,sl,bh);ctx.strokeStyle=cfShade(CF.quark,.6);ctx.strokeRect(bx,by,sl,bh);ctx.fillStyle=CF.string;ctx.fillRect(bx+sl,by,(bw-sl)*fill,bh);ctx.restore();
  if(t>at(0)+.4)words.push(['quarks: about 1%',bx+half('quarks: about 1%')-8,by-22]);if(fill>.5)words.push(['energy: the other 99%',bx+bw*.55,by+bh+24]);
 }
 else{
  // A proton held together by its strings, a question over it (first and second lines); the strings glow (third).
  const r=R*.8, tri=cfTrio(cx,cy,r,t,1,.1), glow=smooth((t-at(2)-.2)/1);cfGlass(ctx,cx,cy,r);
  const mid=[(tri[0][0]+tri[1][0]+tri[2][0])/3,(tri[0][1]+tri[1][1]+tri[2][1])/3];tri.forEach(p=>cfString(ctx,...p,...mid,4,.6+.4*glow));tri.forEach(([x,y])=>cfBall(ctx,x,y,r*.16,CF.quark));
  if(t>at(0)+.4)words.push(['locked in, not proved',cx,cy-r-20]);if(t>=at(2))words.push(['the pull never fades',cx,cy+r+24]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}
// The mass gap (kind massgap): flat line art on a light stage. Seven sealed problems, one ticked and one glowing; a balance
// that reads zero for a gluon and a photon; light waves wiggling more slowly beside an energy ramp running down to zero
// (Physics.mgPhotonEV); gluon springs sticking into a glueball beside a proton; two staircases, light's reaching zero and
// glue's starting high above it, the gap shaded; the strong force's short reach; a grid refining without end; the two
// tasks of the prize; and the open question.
const GP={ink:'#22324a',soft:'rgba(34,50,74,.16)',glue:'#d9822b',light:'#e6b800',gap:'rgba(217,130,43,.18)',accent:'#2f6fd6',ok:'#2f9e5b'};
function gpSpring(ctx,x0,y0,x1,y1,a=1,turns=7,amp=5,ph=0,col=GP.glue){if(a<=0)return;const L=Math.hypot(x1-x0,y1-y0);if(L<1)return;const ux=(x1-x0)/L, uy=(y1-y0)/L;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=2.2;ctx.lineCap='round';ctx.beginPath();
 for(let i=0;i<=90;i++){const f=i/90, s=Math.sin(f*turns*TAU+ph)*amp*Math.sin(Math.PI*f);const px=x0+ux*L*f-uy*s, py=y0+uy*L*f+ux*s;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();ctx.restore();}
function gpWave(ctx,x0,x1,y,amp,cycles,a=1,ph=0,col=GP.light){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=2.6;ctx.lineCap='round';ctx.beginPath();for(let i=0;i<=160;i++){const f=i/160, x=x0+(x1-x0)*f, yy=y+Math.sin(f*cycles*TAU+ph)*amp;i?ctx.lineTo(x,yy):ctx.moveTo(x,yy);}ctx.stroke();ctx.restore();}
function gpCard(ctx,x,y,w,h,a=1,fill='#fff',edge=GP.ink){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=fill;ctx.strokeStyle=edge;ctx.lineWidth=1.8;ctx.beginPath();ctx.roundRect?ctx.roundRect(x-w/2,y-h/2,w,h,6):ctx.rect(x-w/2,y-h/2,w,h);ctx.fill();ctx.stroke();ctx.restore();}
function gpTick(ctx,x,y,s,col=GP.ok,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-s*.5,y);ctx.lineTo(x-s*.15,y+s*.35);ctx.lineTo(x+s*.5,y-s*.4);ctx.stroke();ctx.restore();}
function gpText(ctx,s,x,y,sz,col=GP.ink,a=1,w=800){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=col;ctx.font=`${w} ${Math.round(sz)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s,x,y);ctx.restore();}
// A staircase of allowed energies: steps from the floor (empty space) upward; light's steps start at the floor and get
// finer, glue's start a fixed height up (Physics.mgLadder).
function gpStairs(ctx,x,y0,w,hgt,kind,fine,a=1){if(a<=0)return;const n=Math.round(4+fine*40), top=Physics.mgK.glue*2.2, steps=Physics.mgLadder(kind,n,top);ctx.save();ctx.globalAlpha=a;
 ctx.strokeStyle=GP.ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x-6,y0);ctx.lineTo(x+w+6,y0);ctx.stroke();
 ctx.strokeStyle=kind==='light'?GP.light:GP.glue;ctx.lineWidth=2.4;for(const e of steps){if(e>top)break;const yy=y0-hgt*e/top;ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x+w,yy);ctx.stroke();}
 if(kind==='glue'){const y1=y0-hgt*steps[0]/top;ctx.fillStyle=GP.gap;ctx.fillRect(x,y1,w,y0-y1);}ctx.restore();return y0-hgt*steps[0]/top;}
function drawMassGap(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||10)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||10)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y)=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color:'rgba(30,40,56,.92)'});};
 const cx=w/2, cy=h*.54, R=Math.min(w*.34,h*.42);
 const pic=['prize','weightless','ramp','lumps','gap','reach','grid','build','matters','open'][stage]||'open';
 // The poster: two staircases, light's running down to the floor and glue's floating above it, the gap between glowing.
 if(preview){const sw=Math.min(w*.2,h*.5), y0=h*.82, hg=h*.66;gpStairs(ctx,w*.28-sw/2,y0,sw,hg,'light',.8);gpStairs(ctx,w*.72-sw/2,y0,sw,hg,'glue',.3);gpText(ctx,'$1,000,000',cx,h*.16,Math.min(w,h)*.09,GP.ink);return;}
 if(pic==='prize'){
  // Seven sealed cards (first line); one ticked (second); one glows, a spring of glue on it (third).
  const n=7, cw=Math.min(w*.1,small?w*.12:90), chh=cw*1.3, gap=cw*.28, x0=cx-(n*cw+(n-1)*gap)/2+cw/2, a1=smooth((t-.2)/1), a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8), solved=2, ours=4;
  for(let k=0;k<n;k++){const x=x0+k*(cw+gap), up=k===ours?a3*chh*.25:0;gpCard(ctx,x,cy-up,cw,chh,a1,k===ours&&a3>0?'#fff5e8':'#fff',k===ours&&a3>0?GP.glue:GP.ink);gpText(ctx,'$1M',x,cy-up-chh*.28,cw*.22,GP.ink,a1*.6,700);
   if(k===solved)gpTick(ctx,x,cy+chh*.12,cw*.4,GP.ok,a2);if(k===ours)gpSpring(ctx,x-cw*.32,cy-up+chh*.15,x+cw*.32,cy-up+chh*.15,a3,4,cw*.08,t*3);}
  if(a1>.5&&a2<.5)words.push(['seven problems, a million each',cx,cy-chh*.9]);if(a2>.5&&a3<.5)words.push(['solved: just one',x0+solved*(cw+gap),cy+chh*.5+20]);if(a3>.5)words.push(['this one: the glue',x0+ours*(cw+gap),cy-chh*1.05]);
 }
 else if(pic==='weightless'){
  // A balance: a gluon spring on the pan, the needle at zero (first and second lines); a light wave joins it, still zero (third).
  const bx=cx, by=cy+R*.35, pw=Math.min(w*.8,R*1.6), a3=smooth((t-at(2)-.2)/.8);
  ctx.save();ctx.strokeStyle=GP.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx-pw/2,by);ctx.lineTo(bx+pw/2,by);ctx.stroke();ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx,by+R*.35);ctx.stroke();ctx.beginPath();ctx.moveTo(bx-R*.4,by+R*.35);ctx.lineTo(bx+R*.4,by+R*.35);ctx.stroke();
  const dx=bx, dy=by+R*.18, dr=R*.15;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(dx,dy,dr,Math.PI,TAU);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle=GP.accent;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(dx,dy);ctx.lineTo(dx-dr*.9,dy-dr*.15);ctx.stroke();ctx.restore();
  gpText(ctx,'0',dx-dr*1.25,dy-dr*.2,dr*.5,GP.accent,1,800);
  gpSpring(ctx,bx-pw*.42,by-R*.12,bx-pw*.05,by-R*.12,1,5,R*.05,t*3);gpWave(ctx,bx+pw*.05,bx+pw*.42,by-R*.12,R*.05,3,a3,t*3);
  words.push(['gluon: weight zero',bx-pw*.26,by-R*.36]);if(a3>.5)words.push(['photon: weight zero',bx+pw*.26,by-R*.62]);
 }
 else if(pic==='ramp'){
  // Three light waves, each wiggling more slowly than the one above (first and second lines), beside an energy ramp
  // whose steps run down to zero (third).
  const lx0=small?w*.06:w*.1, lx1=small?w*.58:w*.56, ys=[cy-R*.55,cy,cy+R*.55], a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/1), sw=Math.min(w*.22,R*.7), sx=small?w*.66:w*.66, y0=cy+R*.85;
  [8,4,1.5].forEach((c,k)=>{const show=k<2?1:a2;gpWave(ctx,lx0,lx1,ys[k],R*.08,c*(k===2?1-.5*a2:1),show,t*c*.8);const e=Physics.mgPhotonEV(c*1e14), bar=Math.max(2,Math.min(sw*.5,sx-lx1-24)*e/Physics.mgPhotonEV(8e14));ctx.save();ctx.globalAlpha=show;ctx.fillStyle=GP.light;ctx.fillRect(lx1+12,ys[k]-5,bar,10);ctx.restore();});
  if(a2>.5)words.push(['slower wiggle, less energy',(lx0+lx1)/2,ys[2]+R*.26]);
  if(a3>0){gpStairs(ctx,sx,y0,sw,R*1.6,'light',(small?.15:.5)+(small?.25:.5)*a3,a3);if(a3>.5){words.push(['down toward zero',sx+sw/2,y0+24]);words.push(['light’s energies',sx+sw/2,y0-R*1.6-16]);}}
 }
 else if(pic==='lumps'){
  // Gluon springs drift (first line), then stick together and curl into a ball: a glueball (second); a proton circle of
  // about the same weight appears beside it (third).
  const stick=smooth((t-at(1)+.4)/2.2), a3=smooth((t-at(2)-.2)/.8), gx=small?cx:cx-w*.14, gr=R*(small?.3:.38), gyc=small?cy-R*.5:cy;
  for(let k=0;k<6;k++){const an=k/6*TAU+t*.3, free=[cx+Math.cos(k*2.1)*R*.9,cy+Math.sin(k*1.7)*R*.6], ring=[gx+Math.cos(an)*gr,gyc+Math.sin(an)*gr], an2=an+TAU/6, ring2=[gx+Math.cos(an2)*gr,gyc+Math.sin(an2)*gr];
   const p0=[free[0]+(ring[0]-free[0])*stick,free[1]+(ring[1]-free[1])*stick], p1=[free[0]+R*.3+(ring2[0]-free[0]-R*.3)*stick,free[1]+(ring2[1]-free[1])*stick];gpSpring(ctx,...p0,...p1,1,5,R*.04,t*3+k);}
  if(stick>.6){ctx.save();ctx.globalAlpha=(stick-.6)/.4*.25;ctx.fillStyle=GP.glue;ctx.beginPath();ctx.arc(gx,gyc,gr*1.15,0,TAU);ctx.fill();ctx.restore();}
  if(a3>0){const px=small?cx:cx+w*.2, pyc=small?cy+R*.55:cy, pr=gr;ctx.save();ctx.globalAlpha=a3;ctx.strokeStyle=GP.ink;ctx.lineWidth=2;ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(px,pyc,pr,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
   for(let k=0;k<3;k++){const an=-Math.PI/2+k*TAU/3;ctx.save();ctx.globalAlpha=a3;ctx.fillStyle=GP.accent;ctx.beginPath();ctx.arc(px+Math.cos(an)*pr*.45,pyc+Math.sin(an)*pr*.45,pr*.13,0,TAU);ctx.fill();ctx.restore();}if(a3>.5)words.push(['a proton: half as heavy',px,pyc+pr+24]);}
  if(t>at(0)+.4&&stick<.5)words.push(['gluons pull together',cx,cy-R*.95]);if(stick>=.5)words.push(['a lump of glue',gx,gyc-gr*1.15-22]);
 }
 else if(pic==='gap'){
  // Two staircases on one floor, empty space (first line); glue's starts high, the gap shaded and named (second); a
  // price tag on the lowest glue step (third).
  const sw=Math.min(w*.22,R*.8), y0=cy+R*.8, hg=R*1.6, lx=cx-sw*(small?1.6:1.25), gx=cx+sw*(small?-.1:.25), a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8);
  gpStairs(ctx,lx,y0,sw,hg,'light',.8);const yl=gpStairs(ctx,gx,y0,sw,hg,'glue',.3);
  words.push(['empty space: zero',lx+half('empty space: zero')-8,y0+24]);words.push(['light',lx+sw/2,y0-hg-14]);words.push(['glue',gx+sw/2,y0-hg-14]);
  if(a2>0){ctx.save();ctx.globalAlpha=a2;ctx.strokeStyle=GP.glue;ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(gx+sw+14,y0);ctx.lineTo(gx+sw+14,yl);ctx.stroke();ctx.restore();if(a2>.5)words.push(['the mass gap',gx+sw+14+half('the mass gap'),y0-(y0-yl)*.4]);}
  if(a3>.5)words.push(['cheapest item',gx+sw+12+half('cheapest item'),yl]);
 }
 else if(pic==='reach'){
  // A proton with the strong force's reach drawn as a short halo (first line), beside a bulb whose light spreads far
  // (second); a computer screen showing the gap found (third). Stacked on narrow stages.
  const a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8), pr=R*(small?.2:.26), px=small?cx:cx-w*.24, py=small?cy-R*.85:cy-R*.15, lx=small?w*.14:cx+w*.02, ly=small?cy+R*.05:cy-R*.15;
  ctx.save();const g=ctx.createRadialGradient(px,py,pr,px,py,pr*1.8);g.addColorStop(0,'rgba(217,130,43,.45)');g.addColorStop(1,'rgba(217,130,43,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,pr*1.8,0,TAU);ctx.fill();
  ctx.strokeStyle='rgba(217,130,43,.7)';ctx.setLineDash([4,4]);ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(px,py,pr*1.8,0,TAU);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle=GP.ink;ctx.lineWidth=2;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(px,py,pr,0,TAU);ctx.fill();ctx.stroke();
  for(let k=0;k<3;k++){const an=-Math.PI/2+k*TAU/3;ctx.fillStyle=GP.accent;ctx.beginPath();ctx.arc(px+Math.cos(an)*pr*.45,py+Math.sin(an)*pr*.45,pr*.13,0,TAU);ctx.fill();}ctx.restore();
  words.push(['short reach',px,py-pr*1.8-18]);
  if(a2>0){const reach=small?w*.08:w*.07, span=small?.4:.55;ctx.save();ctx.globalAlpha=a2;for(let k=1;k<=4;k++){ctx.strokeStyle=`rgba(230,184,0,${.6-.1*k})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(lx,ly,k*reach,-span,span);ctx.stroke();}
   ctx.fillStyle=GP.light;ctx.strokeStyle=GP.ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(lx,ly,10,0,TAU);ctx.fill();ctx.stroke();ctx.fillStyle='#9aa3ad';ctx.fillRect(lx-5,ly+9,10,7);ctx.restore();if(a2>.5)words.push(['light: reaches far',small?lx+reach*4.4+half('light: reaches far')-8:lx+reach*2,small?ly:ly-reach*.9-14]);}
  if(a3>0){const sx=small?cx:cx-w*.24, sy=small?cy+R*.9:cy+R*.7, sw2=Math.min(small?w*.36:w*.18,130), sh=sw2*.6;gpCard(ctx,sx,sy,sw2,sh,a3,'#eef4ff');gpStairs(ctx,sx-sw2*.3,sy+sh*.35,sw2*.6,sh*.7,'glue',0,a3);if(a3>.5)words.push(['computers: always a gap',sx,sy+sh/2+22]);}
 }
 else if(pic==='grid'){
  // A grid over a lump of glue, refining step by step (all three lines); the spacing halves again and again.
  const gs=Math.min(w*.5,R*1.6), gx=cx-gs/2, gy=cy-gs/2, lvl=clamp((t-at(0)-.5)/1.6,0,Math.max(1,Math.floor(Math.log2(gs/3))-2)), n=Math.pow(2,2+Math.floor(lvl)), fade=lvl%1, gone=smooth((t-at(2)-.2)/1.5);
  ctx.save();ctx.globalAlpha=1-gone;ctx.strokeStyle=GP.soft;ctx.lineWidth=1;for(let i=0;i<=n;i++){ctx.beginPath();ctx.moveTo(gx+gs*i/n,gy);ctx.lineTo(gx+gs*i/n,gy+gs);ctx.moveTo(gx,gy+gs*i/n);ctx.lineTo(gx+gs,gy+gs*i/n);ctx.stroke();}
  ctx.globalAlpha=fade*.6*(1-gone);for(let i=0;i<2*n;i+=2){ctx.beginPath();ctx.moveTo(gx+gs*(i+1)/(2*n),gy);ctx.lineTo(gx+gs*(i+1)/(2*n),gy+gs);ctx.moveTo(gx,gy+gs*(i+1)/(2*n));ctx.lineTo(gx+gs,gy+gs*(i+1)/(2*n));ctx.stroke();}ctx.restore();
  ctx.save();const g=ctx.createRadialGradient(cx,cy,0,cx,cy,gs*.28);g.addColorStop(0,'rgba(217,130,43,.6)');g.addColorStop(1,'rgba(217,130,43,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,gs*.28,0,TAU);ctx.fill();ctx.restore();
  ctx.save();ctx.strokeStyle=GP.ink;ctx.lineWidth=1.8;ctx.strokeRect(gx,gy,gs,gs);ctx.restore();
  if(t<at(1))words.push(['the computer’s grid',cx,gy-20]);else if(t<at(2))words.push(['finer, and finer, and finer',cx,gy-20]);else words.push(['real space: no grid',cx,gy-20]);
 }
 else if(pic==='build'){
  // Two task cards with empty boxes: build the theory, its dashed outline drawing itself (first and second lines), then
  // prove the gap (third).
  const cw=Math.min(w*(small?.8:.4),300), chh=Math.min(70,cw*.26), y1=cy-chh*.75, y2=cy+chh*.75, a3=smooth((t-at(2)-.2)/.8), draw=clamp((t-at(0)-.3)/3);
  const task=(y,lab,a)=>{gpCard(ctx,cx,y,cw,chh,a);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=GP.ink;ctx.lineWidth=2;const bs=chh*.36;ctx.strokeRect(cx+cw/2-bs-14,y-bs/2,bs,bs);ctx.restore();words.push([lab,cx-cw/2+16+half(lab)-8,y]);};
  task(y1,'1: build the theory',1);
  if(draw>0){const x0=cx-cw/2+10, w0=cw-chh*.36-42, y0=y1-chh/2+10, h0=chh-20, per=2*(w0+h0);ctx.save();ctx.strokeStyle=GP.accent;ctx.lineWidth=1.6;ctx.setLineDash([5,4]);ctx.beginPath();let left=per*draw;const pts=[[x0,y0],[x0+w0,y0],[x0+w0,y0+h0],[x0,y0+h0],[x0,y0]];ctx.moveTo(...pts[0]);for(let k=1;k<5&&left>0;k++){const [ax,ay]=pts[k-1],[bx,by]=pts[k], L=Math.hypot(bx-ax,by-ay), f=Math.min(1,left/L);ctx.lineTo(ax+(bx-ax)*f,ay+(by-ay)*f);left-=L;}ctx.stroke();ctx.restore();}
  const a2=smooth((t-at(1)-.2)/.8);if(a2>0){const bs=chh*.36, bx=cx+cw/2-bs-14+bs/2;ctx.save();ctx.globalAlpha=a2;ctx.setLineDash([3,3]);gpTick(ctx,bx,y1,bs*.7,'#8a94a3',a2);ctx.restore();if(a2>.5&&a3<.5)words.push(['reported, not confirmed',cx,y1-chh/2-20]);}
  if(a3>0)task(y2,'2: prove the gap',a3);
 }
 else if(pic==='matters'){
  // A proton, its glue and racing quarks (first line); a lump of glue with 'if the gap were proved' (second); an arrow to
  // where matter's weight comes from (third).
  const a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8), pr=R*.3, px=a2>0?cx-R*.75*a2:cx, py=cy, gx=cx+R*.75, gr=R*.2;
  ctx.save();ctx.fillStyle=GP.gap;ctx.beginPath();ctx.arc(px,py,pr,0,TAU);ctx.fill();ctx.strokeStyle=GP.ink;ctx.lineWidth=2;ctx.stroke();ctx.restore();
  const qs=[0,1,2].map(k=>{const an=-Math.PI/2+k*TAU/3+t*.4;return [px+Math.cos(an)*pr*.5,py+Math.sin(an)*pr*.5];});for(let k=0;k<3;k++)gpSpring(ctx,...qs[k],...qs[(k+1)%3],1,4,pr*.05,t*3);qs.forEach(([x,y])=>{ctx.save();ctx.fillStyle=GP.accent;ctx.beginPath();ctx.arc(x,y,pr*.12,0,TAU);ctx.fill();ctx.restore();});
  if(a2<.5)words.push(['a proton: mostly energy',px,py-pr-22]);
  if(a2>0){ctx.save();ctx.globalAlpha=a2;ctx.fillStyle=GP.gap;ctx.beginPath();ctx.arc(gx,py,gr*1.15,0,TAU);ctx.fill();ctx.restore();for(let k=0;k<6;k++){const an=k/6*TAU+t*.3;gpSpring(ctx,gx+Math.cos(an)*gr,py+Math.sin(an)*gr,gx+Math.cos(an+TAU/6)*gr,py+Math.sin(an+TAU/6)*gr,a2,3,R*.025,t*3);}if(a2>.5)words.push(['if the gap were proved',gx,py-gr*1.15-22]);}
  if(a3>0){const x0=gx-gr*1.3, x1=px+pr+10;ctx.save();ctx.globalAlpha=a3;ctx.strokeStyle=GP.ink;ctx.fillStyle=GP.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x0,py);ctx.lineTo(x1,py);ctx.stroke();ctx.beginPath();ctx.moveTo(x1,py);ctx.lineTo(x1+10,py-6);ctx.lineTo(x1+10,py+6);ctx.closePath();ctx.fill();ctx.restore();if(a3>.5)words.push(['where weight comes from',(x0+x1)/2,py+pr+30]);}
 }
 else{
  // The prize card, still sealed, glowing gently (first and second lines); the two staircases return, the gap named (third).
  const a3=smooth((t-at(2)-.2)/.8), cw=Math.min(w*.2,140), chh=cw*1.3, glow=.5+.5*Math.sin(t*2);
  ctx.save();ctx.globalAlpha=(1-a3)*.35*glow;ctx.fillStyle=GP.glue;ctx.beginPath();ctx.arc(cx,cy,cw*.95,0,TAU);ctx.fill();ctx.restore();gpCard(ctx,cx,cy,cw,chh,1-a3,'#fff5e8',GP.glue);gpText(ctx,'$1,000,000',cx,cy-chh*.15,cw*.15,GP.ink,1-a3);gpSpring(ctx,cx-cw*.3,cy+chh*.15,cx+cw*.3,cy+chh*.15,1-a3,4,cw*.06,t*3);
  if(a3<.5)words.push(['still waiting',cx,cy+chh/2+40]);
  if(a3>0){const sw=Math.min(w*.2,R*.7), y0=cy+R*.8, hg=R*1.5, lx=cx-sw*1.2, gx=cx+sw*.2;gpStairs(ctx,lx,y0,sw,hg,'light',.8,a3);const yl=gpStairs(ctx,gx,y0,sw,hg,'glue',.3,a3);
   ctx.save();ctx.globalAlpha=a3;ctx.strokeStyle=GP.glue;ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(gx+sw+12,y0);ctx.lineTo(gx+sw+12,yl);ctx.stroke();ctx.restore();
   if(a3>.5){words.push(['found, not yet proved',cx,y0-hg-16]);words.push(['light',lx+sw/2,y0+22]);words.push(['glue',gx+sw/2,y0+22]);}}
 }
 for(const [s,x,y] of words)tag(s,x,y);
}
// Quarks and confinement (kind quarks): flat line art on a light stage, quarks as inked discs in bold red, green and
// blue. Two protons colliding into a shower; electrons scattering off hard bits inside a proton; the proton and
// neutron and their charges; colour charge mixing to white; light ignoring light while gluons grab each other; field
// lines spreading between electric charges but squeezed into a tube between quarks; the tube stretched with a meter
// of its energy; the tube snapping into a new pair; jets; quarks loose up close beside the strength curve; the
// proton's mass, a sliver of it quarks; and the early universe's free quarks cooling into protons.
const QK={ink:'#23303f',red:'#e5484d',green:'#2f9e5b',blue:'#3b6fd8',tube:'rgba(242,170,40,.85)',soft:'rgba(35,48,63,.18)',anti:'#8b5cf6'};
function qkBall(ctx,x,y,r,fill,a=1,letter=null){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=fill;ctx.strokeStyle=QK.ink;ctx.lineWidth=Math.max(1.5,r*.12);
 ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.stroke();
 if(letter){ctx.fillStyle='#fff';ctx.font=`800 ${Math.round(r*1.05)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(letter,x,y+r*.05);}ctx.restore();}
// A proton or neutron: an inked outline holding three quarks; cols gives each quark's fill, letters their kinds.
function qkHadron(ctx,x,y,r,cols,letters=null,a=1,jig=0,t=0,body='rgba(255,255,255,.75)'){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=body;ctx.strokeStyle=QK.ink;ctx.lineWidth=2;
 ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
 for(let k=0;k<3;k++){const ang=-Math.PI/2+k*TAU/3+jig*Math.sin(t*2.1+k*2), d=r*(.42+jig*.12*Math.sin(t*3.3+k));
  qkBall(ctx,x+Math.cos(ang)*d,y+Math.sin(ang)*d,r*.22,cols[k],a,letters?letters[k]:null);}}
// A gluon: a coiled spring between two points.
function qkSpring(ctx,x0,y0,x1,y1,col,a=1,turns=7,amp=5,ph=0){if(a<=0)return;const L=Math.hypot(x1-x0,y1-y0), ux=(x1-x0)/L, uy=(y1-y0)/L;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();
 for(let i=0;i<=80;i++){const f=i/80, s=Math.sin(f*turns*TAU+ph)*amp*Math.sin(Math.PI*f);const px=x0+ux*L*f-uy*s, py=y0+uy*L*f+ux*s;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();ctx.restore();}
// The squeezed field between two quarks: a flat band, a little narrower in the middle.
function qkTube(ctx,x0,x1,y,wd,a=1){if(a<=0||x1<=x0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=QK.tube;ctx.beginPath();ctx.moveTo(x0,y-wd);
 ctx.quadraticCurveTo((x0+x1)/2,y-wd*.7,x1,y-wd);ctx.lineTo(x1,y+wd);ctx.quadraticCurveTo((x0+x1)/2,y+wd*.7,x0,y+wd);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(180,110,10,.6)';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
function qkArrow(ctx,x0,y0,x1,y1,col,lw=2.2){const a=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(a-.45)*9,y1-Math.sin(a-.45)*9);ctx.lineTo(x1-Math.cos(a+.45)*9,y1-Math.sin(a+.45)*9);ctx.closePath();ctx.fill();ctx.restore();}
const qkRnd=k=>{const s=Math.sin(k*127.1+3.7)*43758.5453;return s-Math.floor(s);};
function drawQuarks(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||12)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||12)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y,color='rgba(30,40,52,.9)')=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color});};
 const cx=w/2, cy=h*.48, R=Math.min(w*.3,h*.34), ink=QK.ink, RGB=[QK.red,QK.green,QK.blue], GREY=['#8a94a3','#8a94a3','#8a94a3'], UP='#7d8899', DN='#3f4a5a';
 const meter=(lab,v,a=1)=>{if(a<=0)return;const mx0=cx-w*.06, mx1=cx+w*.24, my=h-22;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='rgba(35,48,63,.1)';ctx.fillRect(mx0,my-4,mx1-mx0,8);ctx.fillStyle=QK.tube;ctx.fillRect(mx0,my-4,(mx1-mx0)*clamp(v),8);ctx.strokeStyle='rgba(35,48,63,.5)';ctx.lineWidth=1.2;ctx.strokeRect(mx0,my-4,mx1-mx0,8);ctx.restore();if(a>.5)words.push([lab,mx0-half(lab)-4,my]);};
 const pic=['never','inside','three','colour','glue','tube','stretch','snap','jets','close','mass','open'][stage]||'open';
 // The poster: a quark and an antiquark held by a glowing tube that is about to snap.
 if(preview){const r=Math.min(w,h)*.09;qkTube(ctx,cx-w*.22,cx+w*.22,cy,r*.45);qkBall(ctx,cx-w*.22,cy,r,QK.red);qkBall(ctx,cx+w*.22,cy,r,QK.anti);
  ctx.save();ctx.strokeStyle=QK.ink;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(cx-6,cy-r*.9);ctx.lineTo(cx+4,cy-r*.2);ctx.lineTo(cx-4,cy+r*.2);ctx.lineTo(cx+6,cy+r*.9);ctx.stroke();ctx.restore();return;}
 if(pic==='never'){
  // Two protons fly in and collide (first line); a shower of particles bursts out (second); a magnifier searches the
  // spray and finds no lone quark (third).
  const r=Math.min(R*.32,w*.07), hit=at(0)+Math.max(2.4,(at(1)-at(0))*.55), u=clamp((t-at(0)-.2)/(hit-at(0)-.2)), burst=smooth((t-hit)/1.6), x1=cx-w*.42*(1-u), x2=cx+w*.42*(1-u);
  if(burst<.3){qkHadron(ctx,x1,cy,r,[UP,UP,DN],null,1-burst*3);qkHadron(ctx,x2,cy,r,[UP,UP,DN],null,1-burst*3);if(u<.85){qkArrow(ctx,x1+r+8,cy,x1+r+8+w*.05,cy,ink);qkArrow(ctx,x2-r-8,cy,x2-r-8-w*.05,cy,ink);}}
  if(t>hit-.1){const f=smooth((t-hit+.1)/.4)*(1-smooth((t-hit-.4)/.8));ctx.save();ctx.globalAlpha=f;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,r*3);g.addColorStop(0,'rgba(255,214,120,.95)');g.addColorStop(1,'rgba(255,214,120,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,r*3,0,TAU);ctx.fill();ctx.restore();}
  const hold=smooth((t-at(2)-.1)/.9);
  if(burst>0&&hold<1)for(let k=0;k<26;k++){const ang=qkRnd(k)*TAU, d=burst*R*(.6+1.1*qkRnd(k+40));const px=cx+Math.cos(ang)*d, py=cy+Math.sin(ang)*d*.8;
   ctx.save();ctx.globalAlpha=.85*burst*(1-hold);ctx.strokeStyle=QK.soft;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(px,py);ctx.stroke();ctx.restore();qkBall(ctx,px,py,4+3*qkRnd(k+9),'#c9d1dc',burst*(1-hold));}
  const look=smooth((t-at(1)-.2)/1)*(1-hold);if(look>0){const ang=t*.7, lx=cx+Math.cos(ang)*R*.8, ly=cy+Math.sin(ang)*R*.5, lr=R*.28;ctx.save();ctx.globalAlpha=look;ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.arc(lx,ly,lr,0,TAU);ctx.fill();ctx.stroke();
   ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(lx+lr*.7,ly+lr*.7);ctx.lineTo(lx+lr*1.25,ly+lr*1.25);ctx.stroke();ctx.restore();if(look>.5)words.push(['no lone quark',cx,cy+R*1.05]);}
  if(hold>0){const hr=R*.55, qp=[0,1,2].map(k=>{const ang=-Math.PI/2+k*TAU/3;return [cx+Math.cos(ang)*hr*.42,cy+Math.sin(ang)*hr*.42];});ctx.save();ctx.globalAlpha=hold;ctx.fillStyle='rgba(255,255,255,.75)';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,hr,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
   for(let k=0;k<3;k++)qkSpring(ctx,qp[k][0],qp[k][1],qp[(k+1)%3][0],qp[(k+1)%3][1],'#c27a0a',hold,7,4,t*4);qp.forEach(([x,y],k)=>qkBall(ctx,x,y,hr*.22,k===2?DN:UP,hold,k===2?'d':'u'));if(hold>.5)words.push(['glue that grabs itself',cx,cy-hr-18]);}
  if(t>at(0)+.5&&x2-x1>r*5){words.push(['proton',x1,cy-r-18]);words.push(['proton',x2,cy-r-18]);}if(burst>.5&&look<.5&&hold<.5)words.push(['showers of particles',cx,cy+R*1.05]);
 }
 else if(pic==='inside'){
  // A proton, its inside hidden (first line); electrons stream in from the left; most pass with a small nudge, a few
  // bounce off sharply where three hidden points then light up (second and third).
  const r=R*.62, fire=smooth((t-at(1)+.2)/.6), show=smooth((t-at(2)-.4)/1.2), qp=[0,1,2].map(k=>{const ang=-Math.PI/2+k*TAU/3;return [cx+Math.cos(ang)*r*.42,cy+Math.sin(ang)*r*.42];});
  ctx.save();ctx.fillStyle='rgba(255,255,255,.7)';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
  ctx.save();ctx.globalAlpha=1-show;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,'rgba(150,160,175,.4)');g.addColorStop(1,'rgba(150,160,175,.08)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,r*.98,0,TAU);ctx.fill();ctx.restore();
  qp.forEach(([x,y])=>qkBall(ctx,x,y,r*.13,'#8a94a3',show));
  if(fire>0)for(let k=0;k<9;k++){const ph=((t-at(1))*.55+k/9)%1, y0=cy-r*.9+k/8*r*1.8, x=cx-w*.45+ph*w*.9, hard=k===2||k===6, bx=cx-r*.15;
   let px=x, py=y0;if(hard&&x>bx){const back=(x-bx);px=bx-back*.9;py=y0+(k===2?-1:1)*back*.6;}else if(x>cx-r)py=y0+(y0-cy)*.08*clamp((x-cx+r)/(2*r));
   if(hard&&x>bx&&show<.5){const hp=qp[k===2?0:2];ctx.save();ctx.globalAlpha=fire*.8*(1-smooth((x-bx)/(w*.1)));ctx.fillStyle='rgba(255,200,90,.9)';ctx.beginPath();ctx.arc(hp[0],hp[1],r*.14,0,TAU);ctx.fill();ctx.restore();}
   qkBall(ctx,px,py,3.6,'#f2b134',fire*(1-smooth((Math.abs(px-cx)-w*.42)/20)));}
  if(fire>.5&&show<.5)words.push(['electrons',cx-w*.34,cy-r-18]);if(t>at(0)+.4&&fire<.5)words.push(['a proton',cx,cy-r-18]);if(show>.5)words.push(['hard bits inside',cx,cy-r-18]);
 }
 else if(pic==='three'){
  // A proton made of two ups and a down (first line); the charges over each quark (second); and beside it a neutron,
  // one up and two downs, adding to zero (third).
  const r=Math.min(R*.55,w*.17), two=smooth((t-at(2)-.2)/1), px=cx-w*.2*two, nx=cx+w*.22, ch2=smooth((t-at(1)-.2)/.8);
  qkHadron(ctx,px,cy,r,[UP,UP,DN],['u','u','d']);
  if(two>0)qkHadron(ctx,nx,cy,r,[UP,DN,DN],['u','d','d'],two);
  const glyph=(x,y,s,a)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=ink;ctx.font=`700 ${Math.round(Math.max(11,r*.16))}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s,x,y);ctx.restore();};
  const put3=(x,ls,a)=>[0,1,2].forEach(k=>{const ang=-Math.PI/2+k*TAU/3;glyph(x+Math.cos(ang)*r*.42,cy+Math.sin(ang)*r*.42+r*.36*(k===0?-1:1),ls[k]==='u'?'+⅔':'−⅓',a);});
  put3(px,['u','u','d'],ch2);put3(nx,['u','d','d'],ch2*two);
  if(t>at(0)+.4&&ch2<.5)words.push(['up and down quarks',px,cy+r+20]);if(ch2>.5)words.push(['proton: +1',px,cy-r-18]);if(two>.5)words.push(['neutron: 0',nx,cy-r-18]);
 }
 else if(pic==='colour'){
  // Each quark gains a colour (first and second lines); their glows spread and meet, and where all three overlap the
  // light adds to white (third).
  const r=R*.62, c1=smooth((t-at(0)-.3)/1), mix=smooth((t-at(2)-.2)/1.4), qpos=[0,1,2].map(k=>{const ang=-Math.PI/2+k*TAU/3;return [cx+Math.cos(ang)*r*.4,cy+Math.sin(ang)*r*.4];});
  ctx.save();ctx.fillStyle='rgba(255,255,255,.7)';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
  // Inside the proton, a dark ground, so coloured light can be seen adding up: red, green and blue glows overlap into white.
  if(mix>0){ctx.save();ctx.globalAlpha=mix;ctx.beginPath();ctx.arc(cx,cy,r*.97,0,TAU);ctx.clip();ctx.fillStyle='#16202c';ctx.fillRect(cx-r,cy-r,2*r,2*r);ctx.globalCompositeOperation='lighter';
   ['rgba(255,60,60,.95)','rgba(60,230,110,.95)','rgba(70,120,255,.95)'].forEach((c,k)=>{const [x,y]=qpos[k], gx=x+(cx-x)*.45, gy=y+(cy-y)*.45;const g=ctx.createRadialGradient(gx,gy,0,gx,gy,r*.62);g.addColorStop(0,c);g.addColorStop(.7,c.replace('.95','.35'));g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(gx,gy,r*.62,0,TAU);ctx.fill();});
   ctx.restore();}
  qpos.forEach(([x,y],k)=>qkBall(ctx,x,y,r*.14,c1>0?RGB[k]:'#8a94a3'));
  if(t>at(0)+.4&&t<at(1))words.push(['a second charge',cx,cy-r-18]);if(t>=at(1)&&mix<.5)words.push(['red, green, blue',cx,cy-r-18]);if(mix>.5)words.push(['together: no colour',cx,cy-r-18]);
 }
 else if(pic==='glue'){
  // Gluons as springs between the three quarks (first line); two light waves crossing and passing straight through each
  // other (second); a gluon spring catching on another and pulling it (third).
  const r=R*.62, s1=smooth((t-at(0)-.2)/1), s2=smooth((t-at(1)-.1)/.8)*(1-smooth((t-at(2)+.3)/.6)), s3=smooth((t-at(2)-.1)/.8), qpos=[0,1,2].map(k=>{const ang=-Math.PI/2+k*TAU/3;return [cx+Math.cos(ang)*r*.45,cy+Math.sin(ang)*r*.45];});
  if(s2<.99){const a=1-s2;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.stroke();ctx.restore();
   for(let k=0;k<3;k++){const [x0,y0]=qpos[k], [x1,y1]=qpos[(k+1)%3];qkSpring(ctx,x0,y0,x1,y1,'#c27a0a',a*s1,8,5,t*4);}
   if(s3>0){const [ax,ay]=qpos[0], [bx,by]=qpos[1], mx=(ax+bx)/2, my=(ay+by)/2;qkSpring(ctx,mx,my,cx,cy+r*.05,'#c27a0a',a*s3,5,4,t*4);qkSpring(ctx,cx,cy+r*.05,(qpos[2][0]+ax)/2,(qpos[2][1]+ay)/2,'#c27a0a',a*s3,5,4,-t*4);
    ctx.save();ctx.globalAlpha=a*s3;ctx.fillStyle='#c27a0a';ctx.beginPath();ctx.arc(cx,cy+r*.05,5,0,TAU);ctx.fill();ctx.restore();}
   qpos.forEach(([x,y],k)=>qkBall(ctx,x,y,r*.14,RGB[k],a));}
  if(s2>0){ctx.save();ctx.globalAlpha=s2;ctx.strokeStyle='#d4a017';ctx.lineWidth=2.4;for(const dir of [1,-1]){ctx.beginPath();for(let i=0;i<=120;i++){const f=i/120, x=cx-w*.35+f*w*.7, ph=dir*(f*24-t*6);const y=cy+dir*(f-.5)*h*.35+Math.sin(ph)*8;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();}ctx.restore();if(s2>.5)words.push(['light passes through light',cx,cy-h*.3]);}
  if(s1>.5&&s2<.5&&s3<.5)words.push(['gluons: the glue',cx,cy-r-18]);if(s3>.5&&s2<.5)words.push(['gluons grab gluons',cx,cy-r-18]);
 }
 else if(pic==='tube'){
  // Left: a plus and a minus charge with field lines bowing out and spreading (first line). Right: two quarks with the
  // gluon field squeezed into a narrow band (second), the same width all along (third).
  const sp=Math.min(w*.13,R*.6), lx=w*.27, rx=w*.73, s1=smooth((t-at(0)-.2)/1), s2=smooth((t-at(1)-.2)/1);
  if(s1>0){ctx.save();ctx.globalAlpha=s1;ctx.strokeStyle='rgba(59,111,216,.55)';ctx.lineWidth=1.3;for(let k=-4;k<=4;k++){if(!k)continue;const bulge=k*sp*.28;ctx.beginPath();ctx.moveTo(lx-sp,cy);ctx.bezierCurveTo(lx-sp*.6,cy+bulge*2,lx+sp*.6,cy+bulge*2,lx+sp,cy);ctx.stroke();}
   ctx.beginPath();ctx.moveTo(lx-sp,cy);ctx.lineTo(lx+sp,cy);ctx.stroke();ctx.restore();qkBall(ctx,lx-sp,cy,12,'#e8a33a',s1,'+');qkBall(ctx,lx+sp,cy,12,'#6b7a90',s1,'−');if(s1>.5)words.push(['spreads out, fades',lx,cy+sp*1.35]);}
  if(s2>0){qkTube(ctx,rx-sp,rx+sp,cy,8,s2);qkBall(ctx,rx-sp,cy,12,QK.red,s2);qkBall(ctx,rx+sp,cy,12,QK.blue,s2);if(s2>.5)words.push([t>at(2)?'same pull all along':'squeezed into a tube',rx,cy+sp*1.35]);}
  if(s1>.5)words.push(['electric charges',lx,cy-sp*1.35]);if(s2>.5)words.push(['two quarks',rx,cy-sp*1.35]);
 }
 else if(pic==='stretch'){
  // A quark and an antiquark pulled apart: the tube lengthens at constant width while the energy meter climbs
  // (Physics.quarkStringGeV) and hands pull at each end.
  const pull=smooth((t-at(0)-.3)/(Math.max(3,at(2)-at(0)))), sep=w*(.08+.5*pull), x0=cx-sep/2, x1=cx+sep/2, rq=Math.min(14,R*.09);
  qkTube(ctx,x0,x1,cy,rq*.55);qkBall(ctx,x0,cy,rq,QK.red);qkBall(ctx,x1,cy,rq,QK.anti);
  for(const s of [-1,1]){const xe=s<0?x0-rq-4:x1+rq+4;qkArrow(ctx,xe,cy,xe+s*w*.06,cy,ink,2.4);}
  meter('energy stored',Physics.quarkStringGeV(.4+2.2*pull)/Physics.quarkStringGeV(2.6));
  if(t>at(0)+.4)words.push(['a quark and an antiquark',cx,cy-R*.6]);if(t>at(1)-.2)words.push(['pull: about 15 tonnes',cx,cy+R*.55]);
 }
 else if(pic==='snap'){
  // The stretched tube (first line); it snaps in the middle, a new pair appearing at the break (second); the two halves
  // drift apart as two particles, each a quark and an antiquark (third).
  const brk=smooth((t-at(1)-.1)/.6), drift=smooth((t-at(1)-.6)/(at(2)-at(1)+1.2)), rq=Math.min(14,R*.09), half0=w*.29, gap=w*.04+w*.2*drift;
  const L0=cx-half0-gap*.5, L1=cx-gap/2, Rr0=cx+gap/2, Rr1=cx+half0+gap*.5;
  if(brk<1)qkTube(ctx,cx-half0,cx+half0,cy,rq*.55*(1-brk*.5),1-brk);
  if(brk>0){qkTube(ctx,L0,L1-rq,cy,rq*.55,brk);qkTube(ctx,Rr0+rq,Rr1,cy,rq*.55,brk);
   ctx.save();ctx.globalAlpha=(1-drift)*brk;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,rq*3);g.addColorStop(0,'rgba(255,214,120,.95)');g.addColorStop(1,'rgba(255,214,120,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,rq*3,0,TAU);ctx.fill();ctx.restore();
   qkBall(ctx,L1,cy,rq,QK.anti,brk);qkBall(ctx,Rr0,cy,rq,QK.red,brk);}
  qkBall(ctx,brk>0?L0:cx-half0,cy,rq,QK.red);qkBall(ctx,brk>0?Rr1:cx+half0,cy,rq,QK.anti);
  if(brk>.5&&drift<.5)words.push(['the tube snaps',cx,cy-R*.5]);else if(drift>=.5)words.push(['two pairs',cx,cy-R*.5]);else if(t>at(0)+.4)words.push(['a stretched tube',cx,cy-R*.5]);
 }
 else if(pic==='jets'){
  // A collision point; two narrow sprays of particles fly out in opposite directions, each fanning a little (all three lines).
  const go=smooth((t-at(0)-.2)/1.6), ang0=-.35;
  ctx.save();ctx.fillStyle='rgba(255,214,120,.8)';ctx.beginPath();ctx.arc(cx,cy,8,0,TAU);ctx.fill();ctx.restore();
  for(const s of [0,Math.PI])for(let k=0;k<14;k++){const a=ang0+s+(qkRnd(k+s*10)-.5)*.32, d=go*Math.min(w,h)*(.22+.24*qkRnd(k+30+s));const px=cx+Math.cos(a)*d, py=cy+Math.sin(a)*d;
   ctx.save();ctx.globalAlpha=.8*go;ctx.strokeStyle=QK.soft;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(px,py);ctx.stroke();ctx.restore();qkBall(ctx,px,py,3.5+2.5*qkRnd(k+60),'#c9d1dc',go);}
  if(go>.5){const ex=cx+Math.cos(ang0)*Math.min(w,h)*.5;words.push(['a jet',Math.min(w-40,ex),cy+Math.sin(ang0)*Math.min(w,h)*.5-16]);}
  if(t>at(2)-.1)words.push(['only the sprays',cx,cy+R*.85]);
 }
 else if(pic==='close'){
  // Inside a proton the quarks jiggle loosely (first and third lines); beside it, the strong force's coupling against
  // distance: weak up close, climbing steeply toward the proton's size (second) (Physics.quarkCoupling).
  const r=Math.min(R*.6,w*.16), px=w*.28, gx=w*.52, gw=w*.4, gy=cy+R*.55, gh=R*1.05, c2=smooth((t-at(1)-.2)/1.6);
  qkHadron(ctx,px,cy,r,RGB,null,1,.5,t);
  if(c2>0){ctx.save();ctx.globalAlpha=c2;ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(gx,gy-gh);ctx.lineTo(gx,gy);ctx.lineTo(gx+gw,gy);ctx.stroke();
   ctx.strokeStyle='#c27a0a';ctx.lineWidth=3;ctx.beginPath();const n=60;for(let i=0;i<=n*c2;i++){const d=.02+.53*i/n, v=Math.tanh(2.5*Physics.quarkCoupling(d)/Physics.quarkCoupling(.55))/Math.tanh(2.5);const x=gx+gw*i/n, y=gy-gh*.9*v;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();ctx.restore();
   if(c2>.5){words.push(['distance',gx+gw*.5,gy+20]);words.push(['how strongly they interact',gx+gw*.5,gy-gh-14]);words.push(['close: weak',gx+gw*.18,gy-gh*.32]);words.push(['far: strong',gx+gw*.82,gy-gh*.72]);}}
  if(t>at(0)+.4&&c2<.5)words.push(['quarks, loose up close',px,cy-r-18]);
 }
 else if(pic==='mass'){
  // A proton beside a bar for its mass (first line): only a sliver is the quarks' own mass (Physics.quarkMassShare),
  // the rest fills in, glowing, as the energy of their motion and the gluon field (second and third).
  const r=Math.min(R*.55,w*.15), px=w*.26, bx=w*.46, bw=w*.44, by=cy-14, bh=28, share=Physics.quarkMassShare(), fill=smooth((t-at(1)-.2)/1.6);
  {const g=ctx.createRadialGradient(px,cy,0,px,cy,r);g.addColorStop(0,`rgba(242,170,40,${.25+.6*fill})`);g.addColorStop(1,`rgba(242,170,40,${.1+.35*fill})`);ctx.save();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(px,cy,r,0,TAU);ctx.fill();ctx.restore();
   ctx.save();ctx.fillStyle=g;ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,cy,r,0,TAU);ctx.fill();ctx.stroke();ctx.restore();const qq=[0,1,2].map(k=>{const a0=-Math.PI/2+k*TAU/3;return [px+Math.cos(a0)*r*.42,cy+Math.sin(a0)*r*.42];});
   if(fill>0)for(let k=0;k<3;k++)qkSpring(ctx,qq[k][0],qq[k][1],qq[(k+1)%3][0],qq[(k+1)%3][1],'#b5650a',fill,7,4,t*4);qq.forEach(([x,y],k)=>qkBall(ctx,x,y,r*.22,RGB[k]));}
  ctx.save();ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.strokeRect(bx,by,bw,bh);ctx.fillStyle=QK.blue;ctx.fillRect(bx,by,Math.max(3,bw*share),bh);ctx.fillStyle=QK.tube;ctx.globalAlpha=fill;ctx.fillRect(bx+Math.max(3,bw*share),by,(bw-Math.max(3,bw*share))*fill,bh);ctx.restore();
  if(t>at(0)+.4)words.push(['quarks: about 1%',bx+40,by-18]);if(fill>.5)words.push(['energy: the other 99%',bx+bw*.6,by+bh+20]);
 }
 else{
  // The early universe: free quarks darting in a hot glow (first line); it cools and they gather in threes into protons
  // (second); a proton and its tubes stays, a question glowing over it: proved by experiment, not yet by proof (third).
  const cool=smooth((t-at(1)+.2)/2.2), endA=smooth((t-at(2)-.2)/1);
  ctx.save();ctx.globalAlpha=(1-cool)*.9;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.6);g.addColorStop(0,'rgba(255,190,110,.75)');g.addColorStop(1,'rgba(255,190,110,.1)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.restore();
  for(let k=0;k<18;k++){const grp=Math.floor(k/3), ang=grp/6*TAU+.4, home=[cx+Math.cos(ang)*R*.95,cy+Math.sin(ang)*R*.6], free=[w*(.12+.76*qkRnd(k)),h*(.15+.65*qkRnd(k+20))];
   const ja=t*(1.3+qkRnd(k+5))+k, jx=Math.cos(ja)*14*(1-cool), jy=Math.sin(ja*1.3)*14*(1-cool), sub=k%3, sa=-Math.PI/2+sub*TAU/3, tgt=[home[0]+Math.cos(sa)*R*.09,home[1]+Math.sin(sa)*R*.09];
   const x=free[0]+(tgt[0]-free[0])*cool+jx, y=free[1]+(tgt[1]-free[1])*cool+jy;qkBall(ctx,x,y,6,RGB[sub],1-endA);}
  if(cool>.9)for(let gI=0;gI<6;gI++){const ang=gI/6*TAU+.4;ctx.save();ctx.globalAlpha=(1-endA)*smooth((cool-.9)/.1);ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(cx+Math.cos(ang)*R*.95,cy+Math.sin(ang)*R*.6,R*.17,0,TAU);ctx.stroke();ctx.restore();}
  if(endA>0){qkHadron(ctx,cx,cy,R*.32,RGB,null,endA,.3,t);ctx.save();ctx.globalAlpha=endA;const qx=cx, qy=cy-R*.55;const g2=ctx.createRadialGradient(qx,qy,0,qx,qy,22);g2.addColorStop(0,'rgba(255,214,120,.85)');g2.addColorStop(1,'rgba(255,214,120,0)');ctx.fillStyle=g2;ctx.beginPath();ctx.arc(qx,qy,22,0,TAU);ctx.fill();
   ctx.fillStyle=ink;ctx.font=`800 26px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',qx,qy+1);ctx.restore();}
  if(t>at(0)+.4&&cool<.5)words.push(['just after the Big Bang',cx,h*.1]);else if(cool>=.5&&endA<.5)words.push(['cooling into protons',cx,h*.1]);
  if(endA>.5)words.push(['seen, not yet proved',cx,cy+R*.62]);
 }
 for(const [s,x,y,c] of words)tag(s,x,y,c);
}
// The hard problem of consciousness (kind mind): bold, flat colour fields on a light stage. A tomato's light reaching
// an eye and a brain; the eye's three kinds of cone answering; the visual cortex and a patch that greys colour out; the
// easy problems ticked off, then the hard one glowing and the brain working in the dark; Mary's grey room, her walk out
// to a red rose, and the two replies; a flash seen or unseen; a broadcast hub and a network acting as one whole; the test
// they agreed in advance; a self-portrait trick against feeling in every grain of matter; and a person and a machine
// facing the same tomato.
const MIND={red:'#e0402e',redDark:'#b02a1d',leaf:'#3f8f3a',brain:'#f2c6cf',brainLine:'#c98b98',ink:'#24324a',sig:'#f2b705',grey:'#9aa0a8'};
function mindTomato(ctx,x,y,r,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;
 const g=ctx.createRadialGradient(x-r*.35,y-r*.35,r*.1,x,y,r);g.addColorStop(0,'#ff7a5c');g.addColorStop(.6,MIND.red);g.addColorStop(1,MIND.redDark);ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x,y,r*1.08,r,0,0,TAU);ctx.fill();
 ctx.fillStyle=MIND.leaf;ctx.beginPath();for(let k=0;k<10;k++){const a2=-Math.PI/2+k/10*TAU, rr=k%2?r*.12:r*.38;const px=x+Math.cos(a2)*rr, py=y-r*.86+Math.sin(a2)*rr*.45;k?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.45)';ctx.beginPath();ctx.ellipse(x-r*.42,y-r*.3,r*.16,r*.1,-.6,0,TAU);ctx.fill();ctx.restore();}
function mindEye(ctx,x,y,r,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#fff';ctx.strokeStyle=MIND.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-r,y);ctx.quadraticCurveTo(x,y-r*.9,x+r,y);ctx.quadraticCurveTo(x,y+r*.9,x-r,y);ctx.fill();ctx.stroke();
 ctx.fillStyle='#3d7ac2';ctx.beginPath();ctx.arc(x,y,r*.38,0,TAU);ctx.fill();ctx.fillStyle='#10161f';ctx.beginPath();ctx.arc(x,y,r*.17,0,TAU);ctx.fill();ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(x-r*.1,y-r*.12,r*.06,0,TAU);ctx.fill();ctx.restore();}
// A brain from the side, front to the left: a rounded cortex with folds, a cerebellum bump at the lower back and the
// stem below it, off centre. glow lists [x, y, radius, colour with A for alpha, alpha] in units of r.
function mindBrain(ctx,x,y,r,a=1,glow=null,opt={}){if(a<=0)return;ctx.save();ctx.globalAlpha=a;const dim=opt.dim||0, dk=(c,d)=>{const q=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)), A=q(c), B=q(d);return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*dim)).join(',')})`;};
 ctx.strokeStyle=dk(MIND.brainLine,'#3a4256');ctx.lineWidth=2.4;ctx.fillStyle=dk('#e9b3bf','#2a3142');
 if(opt.stem!==false){ctx.beginPath();ctx.moveTo(x+r*.1,y+r*.45);ctx.lineTo(x+r*.02,y+r*1.02);ctx.lineTo(x+r*.26,y+r*1.02);ctx.lineTo(x+r*.34,y+r*.5);ctx.closePath();ctx.fill();ctx.stroke();}
 ctx.beginPath();ctx.ellipse(x+r*.58,y+r*.5,r*.32,r*.2,.2,0,TAU);ctx.fill();ctx.stroke();
 ctx.fillStyle=dk(MIND.brain,'#323a4d');ctx.beginPath();ctx.moveTo(x-r,y+r*.1);ctx.bezierCurveTo(x-r*1.05,y-r*.75,x-r*.2,y-r*.98,x+r*.35,y-r*.82);ctx.bezierCurveTo(x+r*.95,y-r*.66,x+r*1.1,y-r*.05,x+r*.92,y+r*.3);
 ctx.bezierCurveTo(x+r*.78,y+r*.48,x+r*.4,y+r*.46,x+r*.15,y+r*.42);ctx.bezierCurveTo(x-r*.35,y+r*.6,x-r*.95,y+r*.5,x-r,y+r*.1);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.strokeStyle='rgba(160,90,105,.5)';ctx.lineWidth=1.5;
 for(const [a0,a1,b0,b1,k] of [[-.82,-.2,-.45,-.62,.1],[-.45,-.62,-.1,-.4,-.12],[-.1,-.45,.25,-.7,.12],[.25,-.7,.55,-.4,-.1],[.55,-.4,.85,-.15,.12],[-.8,.15,-.45,.05,-.1],[-.45,.05,-.05,.2,.1],[-.05,.2,.35,.1,-.1],[.35,.1,.7,.18,.1],[-.6,-.25,-.25,-.05,.12],[.05,-.15,.45,-.1,-.12]]){
  ctx.beginPath();ctx.moveTo(x+a0*r,y+a1*r);ctx.quadraticCurveTo(x+(a0+b0)/2*r,y+((a1+b1)/2+k)*r,x+b0*r,y+b1*r);ctx.stroke();}
 if(glow)for(const [gx,gy,gr,gc,ga] of glow){if(ga<=0)continue;const G=ctx.createRadialGradient(x+gx*r,y+gy*r,0,x+gx*r,y+gy*r,gr*r);G.addColorStop(0,gc.replace('A',String(ga)));G.addColorStop(1,gc.replace('A','0'));ctx.fillStyle=G;ctx.beginPath();ctx.arc(x+gx*r,y+gy*r,gr*r,0,TAU);ctx.fill();}
 ctx.restore();}
// A simple person: head, hair (bun or short) and shoulders.
function mindPerson(ctx,x,y,s,col='#5a6b85',a=1,hair=null){if(a<=0)return;ctx.save();ctx.globalAlpha=a;
 if(hair){ctx.fillStyle=hair.col;ctx.beginPath();ctx.arc(x,y-s*.66,s*.29,Math.PI,TAU);ctx.fill();if(hair.bun){ctx.beginPath();ctx.arc(x+s*.2,y-s*.92,s*.11,0,TAU);ctx.fill();}}
 ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y-s*.62,s*.25,0,TAU);ctx.fill();ctx.beginPath();ctx.moveTo(x-s*.42,y+s*.32);ctx.quadraticCurveTo(x-s*.42,y-s*.3,x,y-s*.3);ctx.quadraticCurveTo(x+s*.42,y-s*.3,x+s*.42,y+s*.32);ctx.closePath();ctx.fill();ctx.restore();}
function mindRobot(ctx,x,y,s,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#8792a6';ctx.strokeStyle=MIND.ink;ctx.lineWidth=2;
 ctx.beginPath();ctx.rect(x-s*.28,y-s*.92,s*.56,s*.5);ctx.fill();ctx.stroke();ctx.fillStyle='#e8eef7';ctx.beginPath();ctx.arc(x-s*.11,y-s*.7,s*.06,0,TAU);ctx.arc(x+s*.11,y-s*.7,s*.06,0,TAU);ctx.fill();
 ctx.beginPath();ctx.moveTo(x,y-s*.92);ctx.lineTo(x,y-s*1.06);ctx.stroke();ctx.beginPath();ctx.arc(x,y-s*1.09,s*.04,0,TAU);ctx.fillStyle=MIND.sig;ctx.fill();
 ctx.fillStyle='#8792a6';ctx.beginPath();ctx.rect(x-s*.4,y-s*.36,s*.8,s*.68);ctx.fill();ctx.stroke();ctx.restore();}
function drawMind(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?4:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], half=s=>{ctx.font=`700 ${size}px ${FONT}`;return ctx.measureText(s).width/2+8;},
  tag=(s,x,y,color='rgba(40,32,22,.88)')=>{if(!labels||!s)return;const hw=half(s);pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+12,h-size-4),{align:'center',size,weight:700,color});};
 const cx=w/2, cy=h*.5, R=Math.min(w,h)*.3, ink=MIND.ink;
 const mixc=(f,a,b)=>{const q=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)), A=q(a), B=q(b);return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*Math.max(0,Math.min(1,f)))).join(',')})`;};
 const qmark=(x,y,r,a=1)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;const g=ctx.createRadialGradient(x,y,0,x,y,r*1.6);g.addColorStop(0,'rgba(255,220,120,.85)');g.addColorStop(1,'rgba(255,220,120,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*1.6,0,TAU);ctx.fill();
  ctx.fillStyle=ink;ctx.font=`800 ${Math.round(r*1.5)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',x,y+r*.05);ctx.restore();};
 // The two theories' icons: a hub sending each message out to every part at once, and a web whose parts all influence
 // each other.
 const RR=Math.min(w*.16,R*.82), nodes=k=>{const a=k/10*TAU+.3, d=RR*(.62+.28*((k*37)%5)/4);return [Math.cos(a)*d,Math.sin(a)*d*.8];};
 const hubNet=(x,y,s,a,pulse)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;const on=pulse>0&&pulse<.55;for(let k=0;k<10;k++){const [nx,ny]=nodes(k).map(v=>v*s/RR);ctx.strokeStyle=on?'rgba(242,183,5,.9)':'rgba(36,50,74,.3)';ctx.lineWidth=on?2.6:1.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+nx,y+ny);ctx.stroke();ctx.fillStyle=on?MIND.sig:'#9fb4d0';ctx.beginPath();ctx.arc(x+nx,y+ny,s*.07,0,TAU);ctx.fill();}
  if(pulse>0&&pulse<1){ctx.strokeStyle=`rgba(242,183,5,${.6*(1-pulse)})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,s*pulse,0,TAU);ctx.stroke();}ctx.fillStyle='#3d7ac2';ctx.beginPath();ctx.arc(x,y,s*.14,0,TAU);ctx.fill();ctx.restore();};
 const web=(x,y,s,a)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;const P2=[];for(let k=0;k<9;k++){const ang=k/9*TAU+.2, d=s*(.4+.5*(((k*53)%7)/6));P2.push([x+Math.cos(ang)*d,y+Math.sin(ang)*d*.8]);}
  ctx.strokeStyle='rgba(61,122,194,.6)';ctx.lineWidth=1.5;for(let i=0;i<P2.length;i++)for(let j=i+1;j<P2.length;j++){ctx.beginPath();ctx.moveTo(P2[i][0],P2[i][1]);ctx.lineTo(P2[j][0],P2[j][1]);ctx.stroke();}
  P2.forEach(([px,py],k)=>{ctx.fillStyle=['#3d7ac2','#5b9bd5','#2a5a9a','#7fb2e5'][k%4];ctx.beginPath();ctx.arc(px,py,s*(.055+.035*((k*7)%4)/3),0,TAU);ctx.fill();});ctx.restore();};
 const pic=['tomato','cones','cortex','easy','hard','mary1','mary2','replies','flash','broadcast','whole','test','trick','machine'][stage]||'machine';
 // The poster: a tomato beside a glowing question where its redness should be.
 if(preview){mindTomato(ctx,w*.36,h*.56,Math.min(w,h)*.22);qmark(w*.68,h*.46,Math.min(w,h)*.13);return;}
 if(pic==='tomato'){
  // A tomato's light travels to an eye (first line); signals pulse to the lower back of the brain, the visual cortex,
  // and a speech bubble says red (second); a glowing question sits there, where the redness should be (third).
  const tx=w*.14, ty=cy+h*.04, tr=Math.min(w*.08,R*.42), ex=w*.38, ey=ty, er=Math.min(w*.05,R*.28), bx=w*.72, by=cy-h*.02, br=Math.min(w*.18,R*1.05);
  const lw=smooth((t-at(0)-.4)/1.4), sg=smooth((t-at(1)-.2)/(Math.max(2,at(2)-at(1))*.6)), q=smooth((t-at(2)-.3)/1), vc=[bx+br*.72,by+br*.12];
  mindTomato(ctx,tx,ty,tr);mindEye(ctx,ex,ey,er);
  mindBrain(ctx,bx,by,br,1,[[.72,.12,.36,'rgba(242,183,5,A)',.7*smooth((sg-.75)/.25)*(1-q)]]);
  if(lw>0){const x0=tx+tr*1.15, x1=x0+(ex-er*1.05-x0)*lw;ctx.save();ctx.strokeStyle='rgba(120,110,95,.85)';ctx.lineWidth=3;ctx.beginPath();for(let x=x0;x<=x1;x+=2){const y=ty+Math.sin((x-x0)/7-t*6)*6;x===x0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();ctx.restore();}
  if(sg>0){const pts=[[ex+er*1.05,ey],[ex+er*2.6,ey+br*.1],[bx-br*.2,by+br*.38],[bx+br*.35,by+br*.3],vc];ctx.save();ctx.strokeStyle='rgba(36,50,74,.35)';ctx.setLineDash([3,5]);ctx.lineWidth=2;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();ctx.restore();
   const segs=pts.slice(1).map((p,i)=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1])), L=segs.reduce((a,b)=>a+b,0);
   for(let k=0;k<4;k++){let d=((sg*L)-k*L*.12);if(d<0||d>L)continue;let i=0;while(i<segs.length-1&&d>segs[i]){d-=segs[i];i++;}const f=Math.min(1,d/segs[i]), px=pts[i][0]+(pts[i+1][0]-pts[i][0])*f, py=pts[i][1]+(pts[i+1][1]-pts[i][1])*f;
    ctx.fillStyle=MIND.sig;ctx.beginPath();ctx.arc(px,py,5,0,TAU);ctx.fill();}}
  const sb=smooth((sg-.7)/.3)*(1-q);if(sb>0){ctx.save();ctx.globalAlpha=sb;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;const sx=bx-br*.55, sy=by-br*1.12;ctx.beginPath();ctx.ellipse(sx,sy,br*.3,br*.19,0,0,TAU);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(sx+br*.1,sy+br*.17);ctx.lineTo(sx+br*.22,sy+br*.32);ctx.lineTo(sx+br*.2,sy+br*.15);ctx.fill();
   ctx.fillStyle=MIND.red;ctx.font=`800 ${Math.round(br*.18)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('red!',sx,sy);ctx.restore();}
  if(q>0)qmark(vc[0],vc[1],br*.24,q);
  if(t>at(0)+.6&&q<.5)words.push(['light',(tx+ex)/2,ty-28]);if(sg>.2&&q<.5)words.push(['signals',(ex+bx)/2-br*.1,ey+br*.22+16]);if(q>.5)words.push(['why does it look red?',vc[0]-br*.15,vc[1]-br*.5]);
 }
 else if(pic==='cones'){
  // An eye's three kinds of colour cell (first line); the tomato's light arrives and each answers, the long-wave cones a
  // little more than the medium ones, by their measured response at 610 nanometres (second); the brain compares the two,
  // and the difference points toward red (third).
  const tx=w*.12, ty=cy+h*.02, tr=Math.min(w*.07,R*.38), ex=w*.36, ey=ty, er=Math.min(w*.07,R*.42);
  const c1=smooth((t-at(0)-.2)/1), lw=smooth((t-at(1)-.1)/1.2), cmp=smooth((t-at(2)-.2)/1.2);
  mindTomato(ctx,tx,ty,tr);mindEye(ctx,ex,ey,er);
  if(lw>0){const x0=tx+tr*1.15, x1=x0+(ex-er*1.05-x0)*lw;ctx.save();ctx.strokeStyle='rgba(200,70,50,.75)';ctx.lineWidth=3;ctx.beginPath();for(let x=x0;x<=x1;x+=2){const y=ty+Math.sin((x-x0)/8-t*6)*6;x===x0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();ctx.restore();}
  const cones=[['short',420,'#4a78d0'],['medium',534,'#3f9a4a'],['long',564,'#d0503a']], bx0=w*.55, bw=Math.min(w*.07,R*.36), gap=bw*.45, base=cy+h*.22, top=Math.min(h*.42,R*1.7);
  if(c1>0){ctx.save();ctx.globalAlpha=.5*c1;ctx.fillStyle='rgba(255,255,255,.55)';ctx.strokeStyle='rgba(36,50,74,.18)';ctx.lineWidth=1.5;const px0=bx0-gap*1.6, pw=3*(bw+gap)+gap*1.2, py0=base-top*1.08-26, ph=top*1.08+62;ctx.beginPath();ctx.roundRect?ctx.roundRect(px0,py0,pw,ph,12):ctx.rect(px0,py0,pw,ph);ctx.fill();ctx.stroke();ctx.restore();}
  cones.forEach(([nm,pk,col],k)=>{const x=bx0+k*(bw+gap), a=smooth((t-at(0)-.3-k*.35)/.6);if(a<=0)return;ctx.save();ctx.globalAlpha=a;
   ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(x+bw/2,base+18,bw*.22,bw*.32,0,0,TAU);ctx.fill();
   const v=Physics.mindCone(610,pk)*lw, hh=top*v;ctx.fillStyle=col;ctx.globalAlpha=a*.85;ctx.fillRect(x,base-hh,bw,hh);ctx.restore();});
  ctx.save();ctx.strokeStyle='rgba(36,50,74,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx0-gap,base);ctx.lineTo(bx0+3*(bw+gap),base);ctx.stroke();
  // A thin callout from the back of the eye: these cells are inside it.
  if(c1>0){ctx.globalAlpha=c1;ctx.strokeStyle='rgba(36,50,74,.3)';ctx.setLineDash([3,5]);ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(ex+er*.75,ey-er*.25);ctx.lineTo(bx0-gap,base-top*.95);ctx.moveTo(ex+er*.75,ey+er*.25);ctx.lineTo(bx0-gap,base+30);ctx.stroke();}ctx.restore();
  if(cmp>0){const xm=bx0+1*(bw+gap)+bw/2, xl=bx0+2*(bw+gap)+bw/2, hm=top*Physics.mindCone(610,534), hl=top*Physics.mindCone(610,564);ctx.save();ctx.globalAlpha=cmp;ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.setLineDash([4,4]);
   ctx.beginPath();ctx.moveTo(xm-bw*.6,base-hm);ctx.lineTo(xl+bw*.6,base-hm);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle=MIND.red;ctx.lineWidth=2.5;const bxk=xl+bw*.75;ctx.beginPath();ctx.moveTo(bxk-5,base-hm);ctx.lineTo(bxk,base-hm);ctx.lineTo(bxk,base-hl);ctx.lineTo(bxk-5,base-hl);ctx.stroke();ctx.restore();
}
  if(c1>.5)words.push(['three kinds of cone',bx0+1.5*(bw+gap)-gap/2,base+58]);
  if(lw>.5&&cmp<.5)words.push(['long cones answer more',bx0+2*(bw+gap)+bw/2,base-top*Physics.mindCone(610,564)-22]);
  if(cmp>.5)words.push(['the difference: toward red',bx0+1.5*(bw+gap)-gap/2,base-top*1.08-12]);
 }
 else if(pic==='cortex'){
  // Signals run from the eye to the visual cortex at the back of the brain, which lights (first line); a small patch
  // there greys out, and the tomato the person pictures turns grey too (second); a question stays at the patch: we know
  // where colour is worked out, not why it looks like anything (third).
  const ex=w*.14, ey=cy+h*.04, er=Math.min(w*.05,R*.3), bx=w*.56, by=cy+h*.02, br=Math.min(w*.22,R*1.15), vc=[.72,.12], pc=[.46,.14];
  const sg=smooth((t-at(0)-.2)/1.6), dmg=smooth((t-at(1)-.3)/1.2), q=smooth((t-at(2)-.3)/1);
  mindEye(ctx,ex,ey,er);
  mindBrain(ctx,bx,by,br,1,[[vc[0],vc[1],.34,'rgba(242,183,5,A)',.75*smooth((sg-.6)/.4)*(1-.5*dmg)],[pc[0],pc[1],.2,'rgba(110,114,120,A)',.9*dmg]]);
  if(sg>0){const pts=[[ex+er*1.05,ey],[ex+er*3,ey+br*.18],[bx-br*.2,by+br*.38],[bx+br*.35,by+br*.3],[bx+br*vc[0],by+br*vc[1]]];ctx.save();ctx.strokeStyle='rgba(36,50,74,.35)';ctx.setLineDash([3,5]);ctx.lineWidth=2;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();ctx.restore();
   const segs=pts.slice(1).map((p,i)=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1])), L=segs.reduce((a,b)=>a+b,0);
   for(let k=0;k<4;k++){let d=(((t-at(0))*L*.35)-k*L*.18)%L;if(d<0)continue;let i=0;while(i<segs.length-1&&d>segs[i]){d-=segs[i];i++;}const f=Math.min(1,d/segs[i]);ctx.fillStyle=MIND.sig;ctx.beginPath();ctx.arc(pts[i][0]+(pts[i+1][0]-pts[i][0])*f,pts[i][1]+(pts[i+1][1]-pts[i][1])*f,5,0,TAU);ctx.fill();}}
  // The tomato the person sees, in a thought bubble above the brain, losing its colour with the damage.
  const tbr=br*.26, tbx=Math.max(tbr*1.6,bx-br*1.45), tby=by-br*.78;ctx.save();ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(tbx,tby,tbr*1.5,tbr*1.1,0,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
  for(const [k,r] of [[.35,.09],[.62,.06]]){const px=tbx+(bx-br*.55-tbx)*k, py=tby+tbr*1.1+(by-br*.62-tby-tbr*1.1)*k;ctx.save();ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(px,py,r*br,0,TAU);ctx.fill();ctx.stroke();ctx.restore();}
  mindTomato(ctx,tbx,tby+tbr*.1,tbr*.62);if(dmg>0){ctx.save();ctx.globalCompositeOperation='saturation';ctx.globalAlpha=dmg;ctx.fillStyle='#888';ctx.beginPath();ctx.ellipse(tbx,tby,tbr*1.45,tbr*1.05,0,0,TAU);ctx.fill();ctx.restore();ctx.save();ctx.globalAlpha=dmg;ctx.fillStyle='#4a4a4a';const lr=tbr*.62, ly=tby+tbr*.1-lr*.86;ctx.beginPath();for(let k=0;k<10;k++){const a2=-Math.PI/2+k/10*TAU, rr=k%2?lr*.12:lr*.38;const px=tbx+Math.cos(a2)*rr, py=ly+Math.sin(a2)*rr*.45;k?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.restore();}
  if(q>0)qmark(bx+br*vc[0],by+br*vc[1]-br*.42,br*.16,q);
  if(dmg>0){ctx.save();ctx.globalAlpha=dmg*.6;ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.setLineDash([2,4]);ctx.beginPath();ctx.arc(bx+br*pc[0],by+br*pc[1],br*.17,0,TAU);ctx.stroke();ctx.restore();}
  if(sg>.5&&dmg<.5)words.push(['visual cortex',bx+br*vc[0],by+br*vc[1]-br*.45]);
  if(dmg>.5&&q<.5)words.push(['colour area damaged: grey',bx+br*1.25,by+br*.3]);
  if(q>.5)words.push(['where, but not why',bx+br*1.25,by+br*.3]);
 }
 else if(pic==='easy'||pic==='hard'){
  // Easy: the jobs a brain does appear around it, each ticked (first two lines), then a gear inside: a mechanism would
  // answer them (third). Hard: the jobs fade; a warm glow and a question inside (first line); the brain goes dark while
  // its signals still run, the same steps with no experience (second); the glow returns: what seeing red is like (third).
  const bx=cx, by=cy+h*.02, br=Math.min(w*.2,R*1.05), H=pic==='hard';
  const gearA=H?0:smooth((t-at(2)-.2)/1), dark=H?smooth((t-at(1)-.2)/.8)*(1-smooth((t-at(2)-.2)/.8)):0, glowA=H?smooth((t-at(0)-.2)/1)*(1-dark):0;
  mindBrain(ctx,bx,by,br,1,[[.05,-.1,.6,'rgba(240,110,80,A)',.7*glowA]],{dim:.85*dark});
  if(H&&t>at(1)-.2)for(let k=0;k<6;k++){const a=(t*1.3+k/6)*TAU, px=bx+Math.cos(a)*br*.55, py=by-br*.2+Math.sin(a)*br*.3;ctx.fillStyle='rgba(242,183,5,.9)';ctx.beginPath();ctx.arc(px,py,4,0,TAU);ctx.fill();}
  const items=[['tell colours apart',1.5,-.62,at(0)+.6],['name it',-1.4,-.55,at(1)-.3],['remember it',-1.3,.75,at(1)+.3],['react',1.35,.75,at(1)+1]];
  for(const [s,dx,dy,t0] of items){const a=H?.3:smooth((t-t0)/.6);if(a<=0)continue;const x=bx+dx*br, y=by+dy*br;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(36,50,74,.3)';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(bx+dx*br*.55,by+dy*br*.55);ctx.lineTo(x-Math.sign(dx)*half(s)*.4,y);ctx.stroke();ctx.restore();
   if(a>.3){const hw=half(s), lx=clamp(x,hw,w-hw);words.push([s,lx,y,'rgba(30,110,60,.95)']);
    ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(30,130,70,.95)';ctx.lineWidth=3;ctx.lineCap='round';const kx=lx+hw+8, ky=y;ctx.beginPath();ctx.moveTo(kx-5,ky);ctx.lineTo(kx-1,ky+5);ctx.lineTo(kx+7,ky-6);ctx.stroke();ctx.restore();}}
  if(gearA>0){const gx=bx, gy=by-br*.15, gr=br*.22;ctx.save();ctx.globalAlpha=gearA;ctx.fillStyle='#6b7a92';ctx.beginPath();for(let k=0;k<16;k++){const a=k/16*TAU+t*.5, rr=k%2?gr:gr*1.25;const a2=a+TAU/32;ctx.lineTo(gx+Math.cos(a)*rr,gy+Math.sin(a)*rr);ctx.lineTo(gx+Math.cos(a2)*rr,gy+Math.sin(a2)*rr);}ctx.closePath();ctx.fill();ctx.fillStyle=MIND.brain;ctx.beginPath();ctx.arc(gx,gy,gr*.4,0,TAU);ctx.fill();ctx.restore();
   words.push(['how the parts work',bx,by-br*1.08]);}
  if(H){if(glowA>.3)qmark(bx+br*.05,by-br*.1,br*.24,glowA);
   if(glowA>.5&&t<at(2))words.push(['why the feeling?',bx,by-br*1.08]);if(dark>.5&&t<at(2)+.9)words.push(['same steps, nothing felt',bx,by-br*1.08]);if(t>=at(2)+.9)words.push(['what red is like: consciousness',bx,by-br*1.08]);}
 }
 else if(pic==='mary1'||pic==='mary2'||pic==='replies'){
  // A grey room with a doorway in its right wall. mary1: Mary, grey, at her desk under charts of the cones' answers
  // (the room, then her greyness, then every physical fact). mary2: she stands (first line), the door opens and she walks
  // out to a red rose (second), and colour reaches her (third). replies: outside, in colour, beside the rose, a thought
  // of a new fact (first line), then of a new skill, picturing a rose (second); both stay, still debated (third).
  const M2=pic==='mary2', RP=pic==='replies';
  const rx=w*.1, ry=h*.12, rw=w*.5, rh=h*.74, dy=ry+rh*.3, dh=rh*.52, dx=rx+rw;
  const walk=RP?1:M2?smooth((t-at(1))/1.4):0, door=RP?1:M2?smooth((t-at(1)-.1)/1):0, out=RP?1:M2?smooth((t-at(1)-1.4)/1.2):0, rose=RP?1:M2?smooth((t-at(1)-1.2)/1):0, redM=RP?1:M2?smooth((t-at(2)-.2)/1.4):0;
  ctx.save();ctx.globalAlpha=RP?.18:1;ctx.fillStyle='#dcdcdc';ctx.fillRect(rx,ry,rw,rh);ctx.fillStyle='#c4c4c4';ctx.fillRect(rx,ry+rh*.82,rw,rh*.18);ctx.strokeStyle='#6b6b6b';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(dx,dy);ctx.lineTo(dx,ry);ctx.lineTo(rx,ry);ctx.lineTo(rx,ry+rh);ctx.lineTo(dx,ry+rh);ctx.lineTo(dx,dy+dh);ctx.stroke();
  const sx=rx+rw*.06, sy=ry+rh*.1, sw=rw*.5, shh=rh*.22;ctx.fillStyle='#c9c9c9';ctx.fillRect(sx,sy,sw,shh);ctx.strokeStyle='#777';ctx.lineWidth=1.6;
  for(const pk of [420,534,564]){ctx.beginPath();for(let k=0;k<=60;k++){const nm=380+k*(320/60), xx=sx+sw*k/60, yy=sy+shh*.9-Physics.mindCone(nm,pk)*shh*.75;k?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();}
  const dw=Math.min(w*.08,rh*.24);ctx.fillStyle='#8a8a8a';ctx.strokeStyle='#5a5a5a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(dx,dy);ctx.lineTo(dx+dw*door,dy-dh*.05*door);ctx.lineTo(dx+dw*door,dy+dh*(1+.05*door));ctx.lineTo(dx,dy+dh);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#a8a8a8';const ms=Math.min(rh*.4,rw*.24);ctx.fillRect(rx+rw*.14,ry+rh*.62,rw*.34,ms*.1);
  // A closed door fills the doorway until it opens, and a shelf of grey books stands by the far wall.
  if(door<1){ctx.globalAlpha=(RP?.18:1)*(1-door);ctx.fillStyle='#8a8a8a';ctx.fillRect(dx-5,dy,10,dh);ctx.globalAlpha=RP?.18:1;}
  const kx=rx+rw*.74, ky=ry+rh*.18, kw=rw*.2, kh=rh*.3;ctx.strokeStyle='#777';ctx.lineWidth=2;ctx.strokeRect(kx,ky,kw,kh);for(let r=0;r<3;r++){ctx.beginPath();ctx.moveTo(kx,ky+kh*(r+1)/3);ctx.lineTo(kx+kw,ky+kh*(r+1)/3);ctx.stroke();for(let b=0;b<5;b++){ctx.fillStyle=['#9a9a9a','#7c7c7c','#b0b0b0'][(r+b)%3];ctx.fillRect(kx+4+b*kw*.18,ky+kh*r/3+kh*.06,kw*.13,kh/3-kh*.08);}}
  ctx.restore();
  const fr=Math.min(w,h)*.085, fx=Math.min(w-fr*1.2,dx+dw+ms*.45+ms*.6+fr*1.2), fy=dy+dh*.32;
  if(rose>0){ctx.save();ctx.globalAlpha=rose;ctx.strokeStyle=MIND.leaf;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(fx,fy+fr*.6);ctx.quadraticCurveTo(fx-fr*.2,fy+fr*2,fx,fy+fr*3.6);ctx.stroke();ctx.fillStyle=MIND.leaf;ctx.beginPath();ctx.ellipse(fx-fr*.35,fy+fr*1.7,fr*.35,fr*.15,-.6,0,TAU);ctx.fill();
   for(let k=0;k<6;k++){const a=k/6*TAU, px=fx+Math.cos(a)*fr*.45, py=fy+Math.sin(a)*fr*.4;ctx.fillStyle=k%2?MIND.red:MIND.redDark;ctx.beginPath();ctx.ellipse(px,py,fr*.55,fr*.42,a,0,TAU);ctx.fill();}ctx.fillStyle=MIND.redDark;ctx.beginPath();ctx.arc(fx,fy,fr*.3,0,TAU);ctx.fill();
   ctx.strokeStyle='#7d1a12';ctx.lineWidth=1.6;ctx.beginPath();for(let k=0;k<=30;k++){const a=k/30*TAU*1.6, rr=fr*.04+fr*.22*k/30;k?ctx.lineTo(fx+Math.cos(a)*rr,fy+Math.sin(a)*rr):ctx.moveTo(fx,fy);}ctx.stroke();ctx.restore();
   const g=ctx.createRadialGradient(fx,fy,0,fx,fy,fr*3);g.addColorStop(0,`rgba(224,64,46,${.18*rose})`);g.addColorStop(1,'rgba(224,64,46,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(fx,fy,fr*3,0,TAU);ctx.fill();}
  const mx0=rx+rw*.32, mx1=dx-ms*.1, mx2=dx+dw+ms*.45, mx=walk<1?mx0+(mx1-mx0)*walk:mx1+(mx2-mx1)*out, my=ry+rh*.82-ms*.32;
  if(out>0){const gy=ry+rh;ctx.save();ctx.globalAlpha=out;ctx.strokeStyle='rgba(60,90,60,.5)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(dx+4,gy);ctx.lineTo(w,gy);ctx.stroke();ctx.fillStyle=mixc(redM,'#707070','#5a6b85');ctx.beginPath();ctx.moveTo(mx-ms*.36,my+ms*.3);ctx.lineTo(mx+ms*.36,my+ms*.3);ctx.lineTo(mx+ms*.26,gy);ctx.lineTo(mx-ms*.26,gy);ctx.closePath();ctx.fill();ctx.restore();}
  mindPerson(ctx,mx,my,ms,mixc(redM,'#707070','#c98f6b'),1,{col:mixc(redM,'#505050','#5a3b2e'),bun:true});
  if(RP){// Two thoughts above Mary: a book of physical facts with a gap (a new fact?), then a pictured rose (a new skill?).
   const f1=smooth((t-at(0)-.2)/.8), f2=smooth((t-at(1)-.2)/.8), bw2=Math.min(w*.14,R*.75), bh2=bw2*.62, y0=ry+rh*.06;
   const bub=(x,y,a,draw)=>{if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y,bw2*.6,bh2*.6,0,0,TAU);ctx.fill();ctx.stroke();draw(x,y);ctx.restore();};
   const b1x=clamp(mx-bw2*.8,bw2*.65,w-bw2*1.9), b2x=b1x+bw2*1.6;
   bub(b1x,y0+bh2*.6,f1,(x,y)=>{ctx.fillStyle='#d8dde6';ctx.fillRect(x-bw2*.3,y-bh2*.28,bw2*.6,bh2*.56);ctx.strokeStyle=ink;ctx.lineWidth=1.4;for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(x-bw2*.24,y-bh2*.16+k*bh2*.12);ctx.lineTo(x+bw2*(k===2?.02:.24),y-bh2*.16+k*bh2*.12);ctx.stroke();}ctx.fillStyle=MIND.red;ctx.beginPath();ctx.arc(x+bw2*.16,y+bh2*.08,bh2*.07,0,TAU);ctx.fill();});
   bub(b2x,y0+bh2*.6,f2,(x,y)=>{ctx.fillStyle=MIND.red;for(let k=0;k<5;k++){const a=k/5*TAU;ctx.beginPath();ctx.ellipse(x+Math.cos(a)*bh2*.12,y+Math.sin(a)*bh2*.1,bh2*.15,bh2*.11,a,0,TAU);ctx.fill();}ctx.strokeStyle=MIND.leaf;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x,y+bh2*.12);ctx.lineTo(x,y+bh2*.36);ctx.stroke();});
   for(const [bx2,a] of [[b1x,f1],[b2x,f2]]){if(a<=0)continue;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=1.5;const x0=bx2+bw2*.35, y00=y0+bh2*1.1, x1=mx-ms*.2, y1=my-ms*.95;for(const [k,r] of [[.3,.055],[.58,.042],[.82,.03]]){ctx.beginPath();ctx.arc(x0+(x1-x0)*k,y00+(y1-y00)*k,r*bw2,0,TAU);ctx.fill();ctx.stroke();}ctx.restore();}
   if(f1>.5&&f2<.5)words.push(['a new fact?',b1x,y0-8]);if(f2>.5)words.push(['new fact, or new skill?',(b1x+b2x)/2,y0-8]);if(t>at(2)+.3)words.push(['still debated',mx,ry+rh+20]);}
  else if(M2){if(t>at(0)+.4&&rose<.5)words.push(['every wavelength, never red',rx+rw*.5,ry-14]);if(rose>.5&&t<at(2)+.3)words.push(['a red rose',fx,fy-fr*1.3]);if(t>at(2)+.3)words.push(['what red is like',(mx+fx)/2,fy-fr*1.5]);}
  else{if(t>at(0)+.5)words.push(['black and white',rx+rw*.72,ry-14]);if(t>at(2)-.1)words.push(['colour facts',sx+sw/2,sy-14]);if(t>at(2)+.3)words.push(['every physical fact',rx+rw*.3,ry+rh+20]);}
 }
 else if(pic==='flash'){
  // A screen flashes a tomato too fast to notice, then longer; a person watches (first line). Only the longer flash gets
  // a tick from the person, the short one a question (second). Then the two side by side, seen and unseen, each with its
  // brain: only the seen one lights, the activity that tracks the experience (third).
  const sw=Math.min(w*.3,R*1.5), sh=sw*.62, sx=w*.42-sw, sy=cy-h*.2, ps=Math.min(w*.12,R*.6,h*.16), px=w*.42+ps*1.1, py=sy+sh+h*.08;
  const per=2.6, ph=((t-at(0)-.4)%per+per)%per, long=Math.floor(Math.max(0,t-at(0)-.4)/per)%2===1, on=t>at(0)+.4&&ph<.18;
  const seen=long&&t>at(0)+.4, rep=t>at(1)-.2, two=smooth((t-at(2)-.2)/.8);
  const screen=(x,y,ww,tom,a)=>{ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#2b3140';ctx.fillRect(x-ww/2,y,ww,ww*.62);ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.strokeRect(x-ww/2,y,ww,ww*.62);ctx.fillStyle='#596273';ctx.fillRect(x-6,y+ww*.62,12,h*.03);ctx.fillStyle='#8a7560';ctx.fillRect(x-ww*.62,y+ww*.62+h*.03,ww*1.24,6);ctx.restore();if(tom)mindTomato(ctx,x,y+ww*.31,ww*.17,a);};
  const answer=(x,y,r,ok,a)=>{ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y,r*1.45,r,0,0,TAU);ctx.fill();ctx.stroke();
   if(ok===true){ctx.strokeStyle='rgba(30,130,70,.95)';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r*.5,y);ctx.lineTo(x-r*.12,y+r*.38);ctx.lineTo(x+r*.58,y-r*.45);ctx.stroke();}
   else if(ok===false){ctx.strokeStyle='rgba(190,60,50,.95)';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r*.4,y-r*.4);ctx.lineTo(x+r*.4,y+r*.4);ctx.moveTo(x+r*.4,y-r*.4);ctx.lineTo(x-r*.4,y+r*.4);ctx.stroke();}
   else{ctx.fillStyle=ink;ctx.font=`800 ${Math.round(r*1.3)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',x,y+1);}ctx.restore();};
  const one=1-two;
  if(one>0){screen(sx+sw/2,sy,sw,on,one);mindPerson(ctx,px,py,ps,'#5a6b85',one,{col:'#2c2c2c',bun:false});
   if(rep&&t>at(0)+.7)answer(px+ps*.8,py-ps*1.2,ps*.26,seen?true:false,one);
   if(t>at(0)+.8&&two<.5)words.push(['the same brief flash',sx+sw/2,sy-16]);}
  if(two>0){const sw2=Math.min(w*.2,R*1.05), br=Math.min(w*.12,R*.62), yS=h*.1, yB=yS+sw2*.62+h*.06+br*.9;
   for(const [x,ok] of [[w*.27,true],[w*.73,false]]){screen(x,yS,sw2,true,two);const ax=x+sw2*.68, ay=yB-br*.75, ar=Math.min(16,sw2*.09);ctx.save();ctx.globalAlpha=two;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(ax-ar*.6,ay+ar*.7);ctx.lineTo(x+br*.5,yB-br*.45);ctx.lineTo(ax-ar*.1,ay+ar*.9);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();answer(ax,ay,ar,ok,two);
    mindBrain(ctx,x,yB,br,two,[[.15,-.15,.8,'rgba(255,200,90,A)',ok?.8*two:0],[.72,.12,.3,'rgba(255,200,90,A)',ok?0:.45*two]]);if(two>.5)words.push([ok?'seen':'unseen: a faint trace',x,yB+br*1.2]);}
   if(two>.5)words.push(['same brief flash',w*.5,yS+sw2*.31]);
   if(two>.5)words.push(['a correlate of consciousness',w*.27+br*.15,yB-br*1.0]);}
 }
 else if(pic==='broadcast'||pic==='whole'){
  // broadcast: a hub sending each message to every part at once (first line); three parts named, memory, speech and
  // planning (second); a brain with a burst across its front (third). whole: a web whose parts all act on each other
  // (first line); beside it a camera's pixels, each alone (second); a brain with its richly linked back lit (third).
  const B=pic==='broadcast', a1=smooth((t-at(0)-.2)/.8), a2=smooth((t-at(1)-.2)/.8), a3=smooth((t-at(2)-.2)/.8), rr=Math.min(w*.17,R*.9);
  const lx=a3>0?w*.28:cx, yy=cy-h*.02;
  if(B){const pulse=((t-at(0))%2.4)/1.6;hubNet(lx,yy,rr*(1-.25*a3),a1,pulse);
   if(a2>0){const names=[['memory',0],['speech',3],['planning',6]], sc2=rr*(1-.25*a3)/RR;for(const [s,k] of names){const [nx,ny]=nodes(k).map(v=>v*sc2), d=Math.hypot(nx,ny)||1;ctx.save();ctx.globalAlpha=a2;ctx.strokeStyle='rgba(61,122,194,.9)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(lx+nx,yy+ny,rr*.12,0,TAU);ctx.stroke();ctx.restore();words.push([s,lx+nx+nx/d*(half(s)+rr*.14),yy+ny+ny/d*16]);}}
   if(a3>0){const bx=w*.73, by=cy+h*.02, br=Math.min(w*.17,R*.95);mindBrain(ctx,bx,by,br,a3,[[-.55,-.2,.55,'rgba(242,183,5,A)',.8*a3*(.6+.4*Math.sin(t*3))]]);if(a3>.5)words.push(['a burst at the front',bx-br*.55,by+br*.72]);}
   if(a1>.5&&a2<.5)words.push(['broadcast to all',lx,yy-rr-18]);}
  else{web(lx,yy,rr*(1-.25*a3),a1);
   if(a2>0){const cxm=w*.28+(w*.72-w*.28)*(1-a3)*(a2>0?1:0)+(a3>0?0:0), cym=yy+rr*(.95+.25*a3), cs=Math.min(w*.1,R*.5)*(1-.35*a3);ctx.save();ctx.globalAlpha=a2*(1-.55*a3);ctx.fillStyle='#3b4252';ctx.fillRect(cxm-cs,cym-cs*.6,cs*2,cs*1.2);ctx.fillStyle='#596273';ctx.fillRect(cxm-cs*.3,cym-cs*.8,cs*.6,cs*.22);
     ctx.fillStyle='#596273';ctx.beginPath();ctx.arc(cxm+cs*.62,cym,cs*.3,0,TAU);ctx.fill();ctx.fillStyle='#1d2433';ctx.beginPath();ctx.arc(cxm+cs*.62,cym,cs*.19,0,TAU);ctx.fill();
     const n=5, cell=cs*1.1/n;for(let i=0;i<n;i++)for(let j=0;j<4;j++){ctx.fillStyle=['#e0402e','#f2b705','#3d7ac2','#3f8f3a'][(i*3+j*5)%4];ctx.fillRect(cxm-cs*.85+i*cell+2,cym-cs*.42+j*cell*.95+2,cell-4,cell*.95-4);}ctx.restore();
     if(a3<.5){words.push(['pixels work alone',cxm,cym+cs*.6+18]);}}
   if(a3>0){const bx=w*.73, by=cy+h*.02, br=Math.min(w*.17,R*.95);mindBrain(ctx,bx,by,br,a3,[[.62,.05,.5,'rgba(61,122,194,A)',.6*a3]]);if(a3>.5)words.push(['richly linked back',bx+br*.6,by-br*1.0]);}
   if(a1>.5&&a2<.5)words.push(['acts as one whole',lx,yy-rr-18]);}
 }
 else if(pic==='test'){
  // The two theories' icons meet with a handshake line between them (first line); rows of small brains, scanned
  // (second); a balance with each idea on a pan, tipped a little toward the whole-system idea, neither proven (third).
  const a1=smooth((t-at(0)-.2)/.8), a2=smooth((t-at(1)-.2)/.8), sc=smooth((t-at(2)-.1)/1), rr=Math.min(w*.11,R*.6);
  if(sc<1){ctx.save();ctx.globalAlpha=a1*(1-sc);hubNet(w*.3,cy-h*.12,rr,1,-1);web(w*.7,cy-h*.12,rr,1);ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(w*.3+rr*1.1,cy-h*.12);ctx.lineTo(w*.7-rr*1.1,cy-h*.12);ctx.stroke();ctx.restore();
   if(a1>.5&&sc<.5)words.push(['agreed in advance',cx,cy-h*.12-rr-16]);
   if(a2>0){const n=7, bs=Math.min(w*.045,R*.24);for(let r=0;r<2;r++)for(let k=0;k<n;k++){const bx=cx+(k-(n-1)/2)*bs*2.6, by=cy+h*.16+r*bs*2.1, a=a2*(1-sc)*smooth((t-at(1)-.2-(r*n+k)*.06)/.4);if(a>0)mindBrain(ctx,bx,by,bs,a,null,{stem:false});}if(a2>.5&&sc<.5)words.push(['over 250 people recorded',cx,cy+h*.16+Math.min(w*.045,R*.24)*3.6+12]);}}
  if(sc>0){const px=cx, py=h*.42, arm=Math.min(w*.2,R*1.1), tilt=.17*sc, ends=[-1,1].map(sd=>[px+sd*Math.cos(tilt)*arm,py+sd*Math.sin(tilt)*arm]);ctx.save();ctx.globalAlpha=sc;ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(ends[0][0],ends[0][1]);ctx.lineTo(ends[1][0],ends[1][1]);ctx.moveTo(px,py);ctx.lineTo(px,py+h*.24);ctx.moveTo(px-24,py+h*.24);ctx.lineTo(px+24,py+h*.24);ctx.stroke();ctx.fillStyle=ink;ctx.beginPath();ctx.arc(px,py,4,0,TAU);ctx.fill();
   for(const e of ends){const pyy=e[1]+h*.11;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0]-arm*.3,pyy);ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0]+arm*.3,pyy);ctx.stroke();ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(e[0]-arm*.36,pyy);ctx.quadraticCurveTo(e[0],pyy+h*.04,e[0]+arm*.36,pyy);ctx.stroke();}
   ctx.restore();hubNet(ends[0][0],ends[0][1]+h*.11-arm*.1,arm*.17,sc,-1);web(ends[1][0],ends[1][1]+h*.11-arm*.1,arm*.17,sc);qmark(px,py-h*.13,Math.min(w,h)*.035,sc);
   if(sc>.5){words.push(['broadcast',ends[0][0],ends[0][1]+h*.11+h*.04+18]);words.push(['whole system: did better',ends[1][0],ends[1][1]+h*.11+h*.04+18]);words.push(['neither explains feeling',cx,py-h*.22]);}}
 }
 else if(pic==='trick'){
  // Left: a person whose thought bubble holds a little copy of themself looking at a tomato, sparkles on its redness:
  // the brain's picture of itself (first line). Right: a pebble, shaded, with a shadow, some of its grains glowing:
  // feeling in every bit of matter (second). Between them, the question no test yet decides (third).
  const lx=w*.25, rx=w*.75, yy=cy+h*.1, s=Math.min(w*.15,R*.85), a1=smooth((t-at(0)-.2)/.8), a2=smooth((t-at(1)-.2)/.8);
  const maj=smooth((t-at(2)-.2)/.9);if(a1>0){ctx.save();ctx.globalAlpha=a1*(1-.75*maj);mindPerson(ctx,lx,yy+s*.5,s,'#5a6b85',1,{col:'#2c2c2c',bun:false});for(let k=0;k<5;k++){const a=(t*1.4+k/5)*TAU;ctx.fillStyle='rgba(242,183,5,.95)';ctx.beginPath();ctx.arc(lx+Math.cos(a)*s*.13,yy+s*.5-s*.62+Math.sin(a)*s*.11,2.6,0,TAU);ctx.fill();}mindTomato(ctx,lx+s*.78,yy-s*.1,s*.14);for(const [ox,oy,r] of [[.2,-.98,.035],[.25,-1.08,.045],[.29,-1.2,.055]]){ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(lx+ox*s,yy+oy*s+s*.5,r*s,0,TAU);ctx.fill();ctx.stroke();}
   const bx=lx+s*.3, by=yy-s*1.12, bw=s*.85, bh=s*.42;ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(bx,by,bw,bh,0,0,TAU);ctx.fill();ctx.stroke();
   ctx.strokeStyle=ink;ctx.lineWidth=1.6;const fx2=bx-bw*.35, fy2=by+bh*.1;ctx.beginPath();ctx.arc(fx2,fy2-bh*.22,bh*.14,0,TAU);ctx.moveTo(fx2-bh*.22,fy2+bh*.35);ctx.quadraticCurveTo(fx2,fy2-bh*.12,fx2+bh*.22,fy2+bh*.35);ctx.stroke();
   ctx.fillStyle=MIND.red;ctx.beginPath();ctx.arc(bx+bw*.35,by+bh*.05,bh*.26,0,TAU);ctx.fill();
   for(let k=0;k<5;k++){const a=k/5*TAU+t*.8, px=bx+bw*.35+Math.cos(a)*bh*.45, py=by+bh*.05+Math.sin(a)*bh*.4, r=2.2+1.2*Math.sin(t*3+k);ctx.fillStyle='rgba(242,183,5,.95)';ctx.beginPath();ctx.arc(px,py,Math.max(.6,r),0,TAU);ctx.fill();}ctx.restore();}
  if(a2>0){ctx.save();ctx.globalAlpha=a2*(1-.75*maj);ctx.fillStyle='rgba(36,50,74,.15)';ctx.beginPath();ctx.ellipse(rx,yy+s*.3,s*.55,s*.09,0,0,TAU);ctx.fill();
   ctx.beginPath();for(let k=0;k<=24;k++){const a=k/24*TAU, rr=1+.1*Math.sin(a*3+1)+.06*Math.sin(a*5);const px=rx+Math.cos(a)*s*.5*rr, py=yy+Math.sin(a)*s*.3*rr;k?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();
   const g=ctx.createLinearGradient(0,yy-s*.3,0,yy+s*.3);g.addColorStop(0,'#c9c6c0');g.addColorStop(1,'#7d7a75');ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#5c5a56';ctx.lineWidth=1.5;ctx.stroke();ctx.save();ctx.clip();
   for(let k=0;k<30;k++){const u=nucRnd(k), v=nucRnd(k+50), a=u*TAU, d=Math.sqrt(v), px=rx+Math.cos(a)*d*s*.45, py=yy+Math.sin(a)*d*s*.26;if(k%3){ctx.fillStyle='rgba(60,58,54,.4)';ctx.beginPath();ctx.arc(px,py,1.4,0,TAU);ctx.fill();}
    if(k%4===0){const gl=.75+.25*Math.sin(t*2.6+k*1.3), G=ctx.createRadialGradient(px,py,0,px,py,s*.07);G.addColorStop(0,`rgba(255,225,150,${Math.min(1,.4+gl)})`);G.addColorStop(1,'rgba(255,190,120,0)');ctx.fillStyle=G;ctx.beginPath();ctx.arc(px,py,s*.07,0,TAU);ctx.fill();}}ctx.restore();ctx.restore();}
  if(maj>0)mindBrain(ctx,cx,yy-s*.35,Math.min(w*.12,R*.62),maj,[[.05,-.1,.6,'rgba(240,110,80,A)',.7*maj]]);
  if(a1>.5&&maj<.5)words.push(['a trick: the brain\'s sketch?',lx+s*.3,yy-s*1.12-s*.42-20]);if(a2>.5&&maj<.5)words.push(['feeling in all matter?',rx,yy-s*.3-24]);if(maj>.5)words.push(['most: real and physical',cx,yy-s*.35+Math.min(w*.12,R*.62)*1.25]);
 }
 else{
  // A person and a machine face the same tomato (first line); by the broadcast idea the machine's head lights (first
  // half of the second line), by the whole-system idea it stays dark (second half); then the three stay, with the
  // question glowing over the tomato (third).
  const fin=smooth((t-at(2)+.2)/1.2), px=w*.22, mx=w*.78, yy=cy+h*.16, s=Math.min(w*.16,R*.9,h*.18)*.88, tx=cx, ty=cy-h*.02, tr=Math.min(w*.07,R*.36);
  const mid=at(1)+(at(2)-at(1))*.5, lit=smooth((t-at(1)-.2)/.4)*(1-smooth((t-mid+.5)/.4));
  ctx.save();ctx.strokeStyle='rgba(36,50,74,.22)';ctx.setLineDash([3,6]);ctx.lineWidth=1.4;for(const [hx,hy] of [[px+s*.2,yy-s*.62],[mx-s*.2,yy-s*.67]]){ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(tx+(hx<tx?-tr:tr),ty);ctx.stroke();}ctx.restore();
  ctx.save();const g=ctx.createRadialGradient(px,yy-s*.62,0,px,yy-s*.62,s*.55);g.addColorStop(0,'rgba(255,200,90,.7)');g.addColorStop(1,'rgba(255,200,90,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,yy-s*.62,s*.55,0,TAU);ctx.fill();ctx.restore();
  mindPerson(ctx,px,yy,s,'#5a6b85',1,{col:'#3a2a20',bun:false});
  if(lit>0){const g2=ctx.createRadialGradient(mx,yy-s*.67,0,mx,yy-s*.67,s*.6);g2.addColorStop(0,`rgba(255,200,90,${.85*lit})`);g2.addColorStop(1,'rgba(255,200,90,0)');ctx.fillStyle=g2;ctx.beginPath();ctx.arc(mx,yy-s*.67,s*.6,0,TAU);ctx.fill();}
  mindRobot(ctx,mx,yy,s);mindTomato(ctx,tx,ty,tr);if(fin>.2)qmark(tx,ty-tr*2.1,tr*.6,fin);
  // Each theory's little icon beside the robot while its verdict is shown: a hub with spokes, then an all-linked mesh.
  if(t>at(1)-.2&&fin<.5){const ix=mx+s*.72, iy=yy-s*.95, ir=s*.3;ctx.save();ctx.globalAlpha=1-fin*2;if(t<mid){for(let k=0;k<8;k++){const a=k/8*TAU;ctx.strokeStyle='rgba(242,183,5,.9)';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(ix,iy);ctx.lineTo(ix+Math.cos(a)*ir,iy+Math.sin(a)*ir);ctx.stroke();}ctx.fillStyle='#3d7ac2';ctx.beginPath();ctx.arc(ix,iy,ir*.25,0,TAU);ctx.fill();}
   else{const P2=[0,1,2,3,4,5].map(k=>[ix+Math.cos(k/6*TAU)*ir,iy+Math.sin(k/6*TAU)*ir]);ctx.strokeStyle='rgba(61,122,194,.8)';ctx.lineWidth=1.3;for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){ctx.beginPath();ctx.moveTo(P2[i][0],P2[i][1]);ctx.lineTo(P2[j][0],P2[j][1]);ctx.stroke();}}ctx.restore();}
  words.push(['feels the red',px,yy+s*.5+18]);
  if(t>at(1)-.2&&fin<.5)words.push([t<mid?'if broadcast: could feel':'only richly linked chips',mx,yy+s*.5+18]);else if(fin>=.5)words.push(['depends on the theory',mx,yy+s*.5+18]);
  if(fin>.5)words.push(['why any feeling at all?',tx,ty+tr*1.6]);
 }
 for(const [s,x,y,c] of words)tag(s,x,y,c);
}

const HOLO_BITGL='#2563eb', HOLO_OFFGL='#c9d6ea';
// The film-look pilot of the holography guide (kind holography-gl, on the Drafts shelf): the same chapters on a dark
// stage, with the black holes drawn by the WebGL tracer in web/blackhole.js.
// A 3D point (u right, v away, w up) seen from yaw a and pitch p: [screen x, screen y, depth] (larger depth is nearer).
function holoViewGL(u,v,w,a=.62,p=.38){const x=u*Math.cos(a)+v*Math.sin(a), z=-u*Math.sin(a)+v*Math.cos(a);return [x,-(w*Math.cos(p)-z*Math.sin(p)),-(z*Math.cos(p)+w*Math.sin(p))];}
// A box n cells wide of bits, each a small shaded ball, 1s blue and 0s pale, flickering slowly; cell is one cell's width.
function holoCubeGL(ctx,cx,cy,cell,n,t,seed){
 const half=n/2, pts=[], P=(u,v,w)=>{const [x,y,d]=holoViewGL(u,v,w);return [cx+cell*x,cy+cell*y,d];};
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){const q=P(i+.5-half,j+.5-half,k+.5-half);pts.push([...q,hash(seed+i*31+j*7+k*3+Math.floor(t*.8+hash(i+j*5+k*11)*4))<.5]);}
 const E=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]].map(([a,b,c])=>P(a*n-half,b*n-half,c*n-half));
ctx.strokeStyle='rgba(200,215,240,.4)';ctx.lineWidth=1.2;
 for(const [a,b] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]){ctx.beginPath();ctx.moveTo(E[a][0],E[a][1]);ctx.lineTo(E[b][0],E[b][1]);ctx.stroke();}
 pts.sort((p,q)=>p[2]-q[2]);
 for(const p of pts)sphere(ctx,p[0],p[1],cell*.27,p[3]?HOLO_BITGL:HOLO_OFFGL);
 return {w:cell*n*1.25,h:cell*n*1.35};
}
// A black hole: a black ball with a faint rim of bent light. Optionally its horizon carries n bits: soft dots spread
// evenly over the sphere (a Fibonacci spiral), each lit or dim, fading toward the rim so it reads as a surface.
function holoHoleGL(ctx,x,y,R,t,{bits=0,spin=0,glow=1,seed=1,dot=0}={}){
 const halo=ctx.createRadialGradient(x,y,R*.96,x,y,R*1.35);halo.addColorStop(0,`rgba(90,130,200,${.3*glow})`);halo.addColorStop(1,'rgba(90,130,200,0)');
 ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,R*1.35,0,TAU);ctx.fill();
 const body=ctx.createRadialGradient(x-R*.3,y-R*.35,R*.05,x,y,R);body.addColorStop(0,'#1c2230');body.addColorStop(.6,'#090b11');body.addColorStop(1,'#020306');
 ctx.fillStyle=body;ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fill();
 if(bits>0){
  const golden=Math.PI*(3-Math.sqrt(5)), tilt=.3, ct=Math.cos(tilt), st=Math.sin(tilt), r0=dot||R*Math.sqrt(4/bits)*.62;
  for(let i=0;i<bits;i++){
   const Y=1-2*(i+.5)/bits, rr=Math.sqrt(1-Y*Y), ph=i*golden+spin, X=rr*Math.cos(ph), Z=rr*Math.sin(ph), y2=Y*ct-Z*st, z2=Y*st+Z*ct;
   if(z2<=.05)continue;
   const on=hash(seed+i*13.1+Math.floor(t*.9+hash(i*3.7)*6))<.5, k=Math.pow(z2,.7), px=x+R*X, py=y-R*y2, rad=r0*(.45+.55*k);
   const g=ctx.createRadialGradient(px,py,0,px,py,rad);
   if(on){g.addColorStop(0,`rgba(170,215,255,${.9*k})`);g.addColorStop(1,'rgba(120,180,255,0)');}else{g.addColorStop(0,`rgba(110,130,170,${.28*k})`);g.addColorStop(1,'rgba(110,130,170,0)');}
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,rad,0,TAU);ctx.fill();
  }
 }
 const rim=ctx.createRadialGradient(x,y,R*.8,x,y,R);rim.addColorStop(0,'rgba(0,0,0,0)');rim.addColorStop(1,'rgba(0,0,0,.6)');ctx.fillStyle=rim;ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fill();
}
// Earth: an ocean ball lit from the upper left, with continents, a few clouds and a soft night side.
function holoEarthGL(ctx,x,y,R){
 ctx.save();ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.clip();
 const sea=ctx.createRadialGradient(x-R*.35,y-R*.35,R*.1,x,y,R);sea.addColorStop(0,'#5fa3e6');sea.addColorStop(1,'#1f4f8f');ctx.fillStyle=sea;ctx.fillRect(x-R,y-R,2*R,2*R);
 ctx.fillStyle='#6fa85c';
 const blob=pts=>{ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(x+a*R,y+b*R):ctx.moveTo(x+a*R,y+b*R));ctx.closePath();ctx.fill();};
 blob([[-.12,-.62],[.12,-.6],[.18,-.42],[.08,-.3],[.22,-.18],[.3,.05],[.22,.32],[.1,.55],[0,.5],[-.05,.22],[-.2,.05],[-.3,-.12],[-.22,-.3],[-.28,-.46]]);
 blob([[.38,-.52],[.62,-.5],[.7,-.3],[.55,-.22],[.42,-.32]]);
 blob([[-.7,-.3],[-.5,-.4],[-.42,-.2],[-.55,.05],[-.72,0]]);
 ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=Math.max(1.5,R*.05);ctx.lineCap='round';
 for(const [a,b,c,d] of [[-.6,-.7,-.1,-.75],[-.1,.7,.45,.62],[.35,-.05,.75,.1],[-.75,.35,-.35,.42]]){ctx.beginPath();ctx.moveTo(x+a*R,y+b*R);ctx.quadraticCurveTo(x+(a+c)/2*R,y+((b+d)/2-.08)*R,x+c*R,y+d*R);ctx.stroke();}
 const night=ctx.createRadialGradient(x-R*.55,y-R*.5,R*.4,x-R*.2,y-R*.2,R*1.6);night.addColorStop(0,'rgba(0,10,30,0)');night.addColorStop(.55,'rgba(0,10,30,.15)');night.addColorStop(1,'rgba(0,10,30,.75)');
 ctx.fillStyle=night;ctx.fillRect(x-R,y-R,2*R,2*R);ctx.restore();
}
function drawHolographyGL(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:16};}
 const small=w<520, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)';
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16, t=since;
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,size+12,h-size),{align:'center',size,weight:700,color:ink});};
 const m=Math.min(w,h);
 // The stage: space, drawn by the WebGL tracer (web/blackhole.js) where it can run: a starfield, and black holes whose
 // light paths are traced through curved space, finished with bloom, grade and grain. Elsewhere, the 2D drawing.
 const space=holes=>{
  if(window.IntuitionGL?.blackHoles(ctx,w,h,{t,holes}))return;
  const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.max(w,h)*.7);g.addColorStop(0,'#141c33');g.addColorStop(1,'#05070d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let k=0;k<120;k++){ctx.fillStyle=`rgba(255,255,255,${.15+.5*hash(k*2.3)})`;ctx.beginPath();ctx.arc(w*hash(k*1.7),h*hash(k*3.1),.4+.9*hash(k*5.3),0,TAU);ctx.fill();}
  for(const q of holes)holoHoleGL(ctx,q.x,q.y,q.R*.62,t,{bits:q.bits||0,spin:q.spin||0,glow:1.4,seed:q.seed||5,dot:q.dot});
 };
 // The poster: a black hole with a glowing disk, its horizon covered in bits.
 if(preview){space([{x:w/2,y:h*.5,R:m*.2,disk:1,bits:600,spin:.4,elevation:.13}]);return;}
 if(stage===0){
  // A box of 8 bits, then one exactly twice as wide holding 64.
  space([]);
  const two=since>at(1)-.3, cell=Math.min(w*.9/(small?7.6:8.6),h*.62/5.6);
  if(!two){const c=holoCubeGL(ctx,w/2,h*.5,cell*1.4,2,t,3);words.push(['8 bits',w/2,h*.5+c.h*.62+16]);}
  else{const k=smooth((since-at(1)+.3)/.8), tall=h>w*1.05, cc=tall?Math.min(w*.9/5.6,h*.8/9.5):cell;
   // Side by side on wide stages; stacked on tall ones, so neither box crowds the other.
   const xa=tall?w/2:w/2-cc*3.3, ya=tall?h*.2:h*.52, xb=tall?w/2:w/2+cc*1.5, yb=tall?h*.62:h*.52;
   holoCubeGL(ctx,xa,ya,cc,2,t,3);ctx.save();ctx.globalAlpha=k;const c=holoCubeGL(ctx,xb,yb,cc,4,t,9);ctx.restore();
   words.push(['8 bits',tall?xa+cc*2.4:xa,tall?ya:ya+cc*1.6+16],['twice as wide: 64',xb,yb+c.h*.62+16]);}
 }
 else if(stage===1){
  // Earth squeezed smaller and smaller, its old size dashed, until it turns into a black hole (drawn larger than real).
  const u=smooth((since-.6)/Math.max(2,at(2)-.8)), R0=m*.3, R1=m*.045, R=R0*Math.pow(R1/R0,u), dark=smooth((u-.9)/.1), x=w/2, y=h*.52;
  space(dark>0?[{x,y,R:R*1.1,elevation:.14}]:[]);
  if(u>.02){ctx.setLineDash([5,6]);ctx.strokeStyle=`rgba(190,210,240,${.5-.2*dark})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,R0,0,TAU);ctx.stroke();ctx.setLineDash([]);}
  if(dark<1){ctx.save();ctx.globalAlpha=1-dark;holoEarthGL(ctx,x,y,R);ctx.restore();}
  words.push([dark>.5?'black hole':'Earth',x,dark>.5?y-R*1.9-16:y-Math.max(R,R0*(u>.02?1:0))-28]);
  if(u>.05)words.push(['its old size',x,y+R0+18]);
 }
 else if(stage===2){
  // A book falls and vanishes into the black hole; the hole then grows (drawn far larger than real).
  const R0=m*(small?.1:.15), x=w/2, y=h*.56, fall=smooth((since-.5)/Math.max(2,at(1)+1.2)), grow=smooth((since-at(1)-1)/1.6), R=R0*(1+.28*grow);
  space([{x,y,R,disk:.75,elevation:.12}]);
  if(fall<1){const ex=x+R*.72, ey=y-R*.72, bx=x+R0*2.6+(ex-x-R0*2.6)*fall, by=h*.1+(ey-h*.1)*fall, s=m*.08*(1-.75*smooth((fall-.6)/.4));
   ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(x,y,R,0,TAU,true);ctx.clip('evenodd');ctx.translate(bx,by);ctx.rotate(fall*2.2);
   ctx.globalAlpha=1-smooth((fall-.7)/.3);ctx.fillStyle='#c4514a';ctx.fillRect(-s*.5,-s*.65,s,s*1.3);ctx.fillStyle='#f3ead8';ctx.fillRect(s*.38,-s*.6,s*.1,s*1.2);ctx.restore();
   if(fall<.75)words.push(['a book',bx,by-m*.08-12]);}
  if(grow>0){ctx.setLineDash([5,5]);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,R0,0,TAU);ctx.stroke();ctx.setLineDash([]);}
  if(grow>.3)words.push(['black hole grows',x,Math.max(30,y-R*2.4)],['its old size',x,y+R0*.55]);
 }
 else if(stage===3){
  // The horizon covered in bits, finer and finer: in reality each is far smaller than a proton.
  const n=since<at(1)-.2?160:since<at(2)-.2?420:1100, R=m*.3, cy=h*.56;
  space([{x:w/2,y:cy,R:R*.72,bits:n,spin:since*.1,elevation:.3,disk:.45*(1-smooth((since-1)/2)),bitsOn:smooth((since-.3)/1.6)}]);
  words.push(['one bit per patch',w/2,Math.max(30,cy-R*.72-40)]);
 }
 else if(stage===4){
  // Twice as wide, bits of the same size: four times as many.
  const R=Math.min(m*(small?.15:.15),w*(small?.11:.095)), xa=w*.5-R*2.6, xb=w*.5+R*1.4, y=h*.54, dot=R*Math.sqrt(4/150)*.62;
  space([{x:xa,y,R:R*.75,bits:150,spin:since*.1,elevation:.3,dot},{x:xb,y,R:R*1.5,bits:600,spin:since*.1,elevation:.3,dot}]);
  words.push(['1× wide: 150 bits',xa,y+R*.75+24],['2× wide: 600 bits',xb,Math.min(h-14,y+R*1.5+24)]);
 }
 else{
  // A hologram: a flat film of fine fringes, and the 3D ball it shows floating just in front of it, ghostly.
  space([]);
  const fx=w*(small?.42:.44), fy=h*.52, fw=m*.42, fh=m*.56, sk=fw*.3, bx=fx+fw*.5+m*.2, by=fy-m*.02, br=m*.13, show=smooth((since-.4)/1.4);
  const film=()=>{ctx.beginPath();ctx.moveTo(fx-fw/2,fy-fh/2+sk*.3);ctx.lineTo(fx+fw/2,fy-fh/2-sk*.3);ctx.lineTo(fx+fw/2,fy+fh/2-sk*.3);ctx.lineTo(fx-fw/2,fy+fh/2+sk*.3);ctx.closePath();};
  ctx.save();film();const fg=ctx.createLinearGradient(fx-fw/2,0,fx+fw/2,0);fg.addColorStop(0,'rgba(170,195,235,.16)');fg.addColorStop(1,'rgba(210,225,250,.28)');ctx.fillStyle=fg;ctx.fill();ctx.clip();
  // Swirled interference fringes: rings around two centres, like a recorded hologram.
  for(let k=1;k<46;k++){ctx.strokeStyle=`hsla(${(200+k*7+since*25)%360},70%,70%,${.42-.006*k})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(fx+fw*.1,fy-fh*.05,k*fw*.022,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(fx-fw*.15,fy+fh*.12,k*fw*.026,0,TAU);ctx.stroke();}
  ctx.restore();ctx.strokeStyle='rgba(200,220,250,.55)';ctx.lineWidth=1.5;film();ctx.stroke();
  const glow=ctx.createRadialGradient(bx,by,0,bx,by,br*1.8);glow.addColorStop(0,`rgba(120,170,255,${.35*show})`);glow.addColorStop(1,'rgba(120,170,255,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(bx,by,br*1.8,0,TAU);ctx.fill();
  ctx.save();ctx.globalAlpha=.88*show;ctx.beginPath();ctx.arc(bx,by,br,0,TAU);const bg=ctx.createRadialGradient(bx-br*.35,by-br*.4,br*.05,bx,by,br);bg.addColorStop(0,'#e8f1ff');bg.addColorStop(.3,'#7fa8ec');bg.addColorStop(1,'#3d66b8');ctx.fillStyle=bg;ctx.fill();
  ctx.clip();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;for(let yy=by-br;yy<by+br;yy+=4){ctx.beginPath();ctx.moveTo(bx-br,yy+(since*8)%4);ctx.lineTo(bx+br,yy+(since*8)%4);ctx.stroke();}ctx.restore();
  words.push(['flat film',fx-fw*.15,fy+fh/2+sk*.3+20],['3D image',bx,by-br-20]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// Why a flame points up. A candle on a dark stage; its flame is a glowing field computed cell by cell (like a shader)
// into a small buffer and drawn smoothly scaled, added onto the dark with 'lighter'. Hot gas is lighter than room air
// (Physics.flameDensity), the cool air pushes it up, and the rising stream pulls the flame into a point; without
// gravity (Physics.flameAspect(0)) the flame is a round, dim, blue ball.
let flameBuffer=null;
const FLAME_DARK=['#0d0f15','#17120f'];
function flameStage(ctx,w,h){const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,FLAME_DARK[0]);g.addColorStop(1,FLAME_DARK[1]);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
// The flame's glow at (u, v), in units of its width, v up from the wick; gravity share g sets its shape, t its flicker.
// Returns [r, g, b] light to add, 0..255. On Earth a teardrop: a blue cup at the base, a darker zone around the wick,
// a white-yellow body and an orange edge. In free fall a dim, pale blue shell around the wick, brightest at its rim.
function flameLight(u,v,g,t,bright){
 const s=clamp(g), H=Physics.flameAspect(1), flick=1+.035*Math.sin(t*7.3)+.02*Math.sin(t*13.1+1.3), q=v/(H*flick);
 const uu=u-.07*Math.sin(q*3.2-t*4.1)*q*q-.02*Math.sin(t*9.7)*q;
 let er=0,eg=0,eb=0;
 if(s>0){
  const prof=q<.28?Math.sqrt(Math.max(0,1-Math.pow((.28-q)/.4,2))):Math.pow(Math.max(0,(1-q)/.72),.7);
  const d=q<-.14||q>1?2:Math.abs(uu)/(.5*Math.max(.02,prof)), inside=clamp(1-d), glow=Math.exp(-Math.max(0,d-1)*3.2)*.2;
  const core=clamp(1-Math.hypot(uu*2.6,(q-.16)*4.2))*.75, rim=clamp(1-Math.abs(d-.9)*5), base=rim*clamp(1-Math.abs(q-.05)/.13);
  er=255*Math.pow(inside,.35)*(1-core*.75)+255*glow+25*base;
  eg=(235*Math.pow(inside,.9)+15)*(1-core*.7)*(inside>0?1:0)+120*glow+90*base;
  eb=230*Math.pow(inside,2.2)*(1-core*.8)+30*glow+230*base+40*core*inside;
 }
 let br=0,bg=0,bb=0;
 if(s<1){
  // Seen from outside, a thin glowing shell is brightest at its rim and about half as bright across its middle.
  const below=clamp(1+v*1.6), d=Math.hypot(u,v-.3)/1.35, limb=d<1?.6+.4*Math.pow(d,4):0, edge=d<1?clamp((1-d)/.12):0, halo=Math.exp(-Math.max(0,d-1)*5)*.25;
  const I=(limb*(.35+.65*edge)+halo*(d<1?0:1))*below;br=60*I;bg=105*I;bb=210*I;}
 return [(er*s+br*(1-s))*bright,(eg*s+bg*(1-s))*bright,(eb*s+bb*(1-s))*bright];
}
// The flame drawn around its base (x, y) with width W: computed into a buffer, scaled smoothly and added on.
function drawFlame(ctx,x,y,W,g,t,bright=1){
 const asp=Math.max(1.6,Physics.flameAspect(g)), left=x-W*2.2, top=y-W*(asp+1.1), right=x+W*2.2, bottom=y+W*1.2, cell=Math.max(2,W/22);
 const cols=Math.ceil((right-left)/cell), rows=Math.ceil((bottom-top)/cell);
 flameBuffer=flameBuffer||document.createElement('canvas');
 if(flameBuffer.width!==cols||flameBuffer.height!==rows){flameBuffer.width=cols;flameBuffer.height=rows;}
 const fctx=flameBuffer.getContext('2d'), image=fctx.createImageData(cols,rows), data=image.data;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const px=left+(i+.5)*cell, py=top+(j+.5)*cell, [r,gg,b]=flameLight((px-x)/W,(y-py)/W,g,t,bright), o=4*(j*cols+i);
  data[o]=Math.min(255,r);data[o+1]=Math.min(255,gg);data[o+2]=Math.min(255,b);data[o+3]=255;
 }
 fctx.putImageData(image,0,0);
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.imageSmoothingEnabled=true;ctx.drawImage(flameBuffer,left,top,cols*cell,rows*cell);
 // A wide, faint halo of warm light around it.
 const hr=W*(3+asp), halo=ctx.createRadialGradient(x,y-W*asp*.45,0,x,y-W*asp*.45,hr), warm=g>.5?'255,150,60':'90,120,255';
 halo.addColorStop(0,`rgba(${warm},${.16*bright})`);halo.addColorStop(1,`rgba(${warm},0)`);ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y-W*asp*.45,hr,0,TAU);ctx.fill();
 ctx.restore();
}
// A candle standing at (x, y) (its base), tilted by angle a, its wax width cw and height ch, lit by a flame above.
// Returns the wick's tip, where the flame sits.
function drawCandle(ctx,x,y,cw,ch,a,lit=1){
 ctx.save();ctx.translate(x,y);ctx.scale(1,.22);const fg=ctx.createRadialGradient(0,0,0,0,0,cw*2.6);fg.addColorStop(0,`rgba(255,170,90,${.18*lit})`);fg.addColorStop(1,'rgba(255,170,90,0)');ctx.fillStyle=fg;ctx.beginPath();ctx.arc(0,0,cw*2.6,0,TAU);ctx.fill();ctx.restore();
 ctx.save();ctx.translate(x,y);ctx.rotate(a);
 const g=ctx.createLinearGradient(-cw/2,0,cw/2,0);g.addColorStop(0,'#8a7a64');g.addColorStop(.35,'#efe3cc');g.addColorStop(.6,'#f6ecd8');g.addColorStop(1,'#9c8a70');
 ctx.beginPath();ctx.moveTo(-cw/2,0);ctx.lineTo(-cw/2,-ch);ctx.ellipse(0,-ch,cw/2,cw*.13,0,Math.PI,0,false);ctx.lineTo(cw/2,0);ctx.ellipse(0,0,cw/2,cw*.13,0,0,Math.PI,false);ctx.closePath();ctx.fillStyle=g;ctx.fill();
 // The top, warm where the flame lights it, with a small pool of melted wax.
 const tg=ctx.createRadialGradient(0,-ch,0,0,-ch,cw*.55);tg.addColorStop(0,`rgba(255,214,150,${.95*lit+.2})`);tg.addColorStop(1,'rgba(214,196,168,1)');
 ctx.beginPath();ctx.ellipse(0,-ch,cw/2,cw*.13,0,0,TAU);ctx.fillStyle=tg;ctx.fill();
 ctx.beginPath();ctx.ellipse(0,-ch,cw*.3,cw*.07,0,0,TAU);ctx.fillStyle=`rgba(255,226,170,${.6*lit})`;ctx.fill();
 // A soft warm light down the front.
 const fl=ctx.createLinearGradient(0,-ch,0,0);fl.addColorStop(0,`rgba(255,170,80,${.3*lit})`);fl.addColorStop(1,'rgba(255,170,80,0)');ctx.fillStyle=fl;ctx.fillRect(-cw/2,-ch,cw,ch);
 // The wick, black and curled, its tip glowing.
 const wl=cw*.32;ctx.beginPath();ctx.moveTo(0,-ch);ctx.quadraticCurveTo(cw*.02,-ch-wl*.6,cw*.05,-ch-wl);ctx.strokeStyle='#1d1612';ctx.lineWidth=Math.max(1.5,cw*.045);ctx.lineCap='round';ctx.stroke();
 ctx.beginPath();ctx.arc(cw*.05,-ch-wl,Math.max(1.2,cw*.03),0,TAU);ctx.fillStyle=`rgba(200,70,30,${.9*clamp(lit*2-1)})`;ctx.fill();
 ctx.restore();
 const tx=cw*.05, ty=-ch-wl*.85;return [x+tx*Math.cos(a)-ty*Math.sin(a),y+tx*Math.sin(a)+ty*Math.cos(a)];
}
// Dots bouncing in a box (x, y, w, h) at time t: n dots of radius r at speed sp (box widths a second), seeded.
function flameDots(ctx,x,y,bw,bh,n,sp,t,r,colour,seed,trail=false){
 const tri=u=>{const m=((u%2)+2)%2;return m<1?m:2-m;};
 ctx.fillStyle=colour;
 for(let k=0;k<n;k++){const th=hash(seed+k*3.1)*TAU, s=sp*(.7+.6*hash(seed+k*5.7));
  const px=tri(hash(seed+k*1.7)*2+Math.cos(th)*s*t), py=tri(hash(seed+k*2.3)*2+Math.sin(th)*s*t*bw/bh);
  const X=x+2*r+(bw-4*r)*px, Y=y+2*r+(bh-4*r)*py;ctx.beginPath();ctx.arc(X,Y,r,0,TAU);ctx.fill();
  if(trail){const qx=tri(hash(seed+k*1.7)*2+Math.cos(th)*s*(t-.3)), qy=tri(hash(seed+k*2.3)*2+Math.sin(th)*s*(t-.3)*bw/bh);ctx.save();ctx.strokeStyle=colour;ctx.globalAlpha=.3;ctx.lineWidth=r*.7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(x+2*r+(bw-4*r)*qx,y+2*r+(bh-4*r)*qy);ctx.stroke();ctx.restore();}}
}
function drawFlameGuide(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:16};}
 const small=w<520, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)';
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16, t=st.t||since;
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,size,h-size),{align:'center',size,weight:700,color:ink});};
 flameStage(ctx,w,h);
 // A candle centred low on the stage, sized to the stage.
 const candle=(cx,a,g,bright=1,scale=1)=>{const cw=Math.min(w*.1,h*.11)*scale, chh=Math.min(h*.34,cw*2.6), base=h*.94, tip=drawCandle(ctx,cx,base,cw,chh,a,bright*(.4+.6*g)), W=cw*.72;drawFlame(ctx,tip[0],tip[1],W,g,t,bright);return {tip,W,cw,chh,base};};
 // The poster: a candle flame on Earth beside the round blue flame of a candle in space.
 if(preview){
  for(let k=0;k<70;k++){ctx.fillStyle=`rgba(255,255,255,${.15+.35*hash(k*4.1)})`;ctx.beginPath();ctx.arc(w*(.55+.45*hash(k*1.3)),h*hash(k*2.9)*.8,.5+hash(k*3.3),0,TAU);ctx.fill();}
  candle(w*.32,0,1,1,1.1);candle(w*.7,0,0,.9,1.1);return;
 }
 if(stage===0){
  // Upright, then tilted back and forth: the flame keeps pointing up.
  const tilt=smooth((since-at(1)+.3)/1.2)*.42*Math.sin((since-at(1))*1.1);candle(w/2,tilt,1);
 }
 else if(stage===1){
  // The same space holds about a sixth as much flame gas as room air, and its molecules move about 2.4 times faster.
  const bw=Math.min(w*(small?.4:.3),h*.5), bh=bw*1.1, gap=w*(small?.06:.08), y0=(h-bh)/2+h*.04, xl=w/2-gap/2-bw, xr=w/2+gap/2;
  const r=Math.max(2.5,bw*.022), ratio=Physics.flameDensity(Physics.flameAir.Ta)/Physics.flameDensity(Physics.flameAir.Th), n=34, sp=.12;
  ctx.fillStyle='rgba(120,150,190,.12)';ctx.strokeStyle='rgba(160,185,215,.6)';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(xl,y0,bw,bh,10);ctx.fill();ctx.stroke();
  const hot=ctx.createRadialGradient(xr+bw/2,y0+bh/2,0,xr+bw/2,y0+bh/2,bw*.75);hot.addColorStop(0,'rgba(255,140,50,.32)');hot.addColorStop(1,'rgba(255,90,30,.1)');
  ctx.fillStyle=hot;ctx.strokeStyle='rgba(255,170,90,.75)';ctx.beginPath();ctx.roundRect(xr,y0,bw,bh,10);ctx.fill();ctx.stroke();
  flameDots(ctx,xl,y0,bw,bh,n,sp,since,r,'rgba(190,210,235,.9)',11,true);
  flameDots(ctx,xr,y0,bw,bh,Math.round(n/ratio),sp*Physics.flameSpeedRatio(Physics.flameAir.Ta,Physics.flameAir.Th),since,r,'rgba(255,200,120,.95)',29,true);
  words.push(['room air, 20 °C',xl+bw/2,y0-16],['flame gas, 1400 °C',xr+bw/2,y0-16]);
 }
 else if(stage===2){
  // A pocket of hot gas among cool air: the cool air, pulled down harder, flows around it and in underneath, pushing it
  // up. Each cool-air dot follows the flow of a fluid around a moving ball (ideal flow past a circle), stepped from the
  // chapter's start, so the dots part above the pocket and close in below it.
  const top=h*.3, bot=h*.86, R=Math.min(w,h)*.13, bx=w/2, T=Math.max(2,dur-1.4), yAt=tt=>bot-(bot-top)*smooth((tt-.6)/T);
  const n=small?80:130, dt=1/30, steps=Math.round(since/dt);
  for(let k=0;k<n;k++){
   let x=w*(.06+.88*hash(k*1.9)), y=h*(.04+.92*hash(k*2.7));
   if(Math.hypot(x-bx,y-yAt(0))<R*1.25)continue;
   if(labels&&Math.abs(x-w*(small?.2:.22))<(small?44:50)&&Math.abs(y-h*.5)<20)continue;
   for(let m=0;m<steps;m++){const tt=m*dt, U=(yAt(tt)-yAt(tt+dt))/dt, cy=yAt(tt), dx=x-bx, dy=y-cy, r2=dx*dx+dy*dy, RR=R*R;
    if(U<=0||r2<RR)continue;
    // Free stream down (+y) at speed U past the pocket; the dot's own motion adds the pocket's upward speed back.
    const r=Math.sqrt(r2), cs=dy/r, sn=dx/r, vr=U*(1-RR/r2)*cs, vt=-U*(1+RR/r2)*sn;
    x+=(vr*sn+vt*cs)*dt;y+=(vr*cs-vt*sn-U)*dt;}
   // A short streak behind each moving dot shows the flow; dots closing in below the pocket are brighter.
   {const tt=since, U=(yAt(tt)-yAt(tt+dt))/dt, cy=yAt(tt), dx=x-bx, dy=y-cy, r2=dx*dx+dy*dy, RR=R*R;
    if(U>0&&r2>RR){const r=Math.sqrt(r2), cs=dy/r, sn=dx/r, vr=U*(1-RR/r2)*cs, vt=-U*(1+RR/r2)*sn, vx=vr*sn+vt*cs, vy=vr*cs-vt*sn-U, sp=Math.hypot(vx,vy);
     if(sp>U*.15){ctx.strokeStyle=`rgba(170,205,255,${Math.min(.8,sp/U*.6)})`;ctx.lineWidth=Math.max(1.5,R*.04);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-vx*.35,y-vy*.35);ctx.stroke();}}}
   ctx.fillStyle='rgba(170,195,230,.8)';ctx.beginPath();ctx.arc(x,y,Math.max(2,R*.055),0,TAU);ctx.fill();
  }
  const by=yAt(since);
  ctx.save();ctx.globalCompositeOperation='lighter';
  const blob=ctx.createRadialGradient(bx,by,0,bx,by,R);blob.addColorStop(0,'rgba(255,150,60,.6)');blob.addColorStop(.7,'rgba(255,110,40,.3)');blob.addColorStop(1,'rgba(255,90,30,0)');
  ctx.fillStyle=blob;ctx.beginPath();ctx.arc(bx,by,R,0,TAU);ctx.fill();ctx.restore();
  // Thin gas: a single fast molecule in the pocket, fewer per space than the cool air around it.
  flameDots(ctx,bx-R*.6,by-R*.6,R*1.2,R*1.2,1,.35,since,Math.max(2,R*.055),'rgba(255,200,120,.95)',29,true);
  words.push(['hot gas',bx,by-R-14],['cool air',w*(small?.2:.22),h*.5]);
 }
 else if(stage===3){
  // The rising stream: fresh air drawn in at the base, rising through the flame, streaming up as hot gas.
  const c=candle(w/2,0,1), [fx,fy]=c.tip, topY=c.base-c.chh, tipY=fy-c.W*Physics.flameAspect(1)*.92, plumeTop=h*.03;
  // The hot gas: a narrow warm shimmer above the tip that widens as it rises and fades from pale amber to nothing.
  ctx.save();ctx.globalCompositeOperation='lighter';
  const steps=48, half=k=>c.W*(.06+.8*k/steps), cxAt=k=>fx+c.W*.18*Math.sin(k*.35-since*2.2)*(k/steps), yAt=k=>tipY-(tipY-plumeTop)*k/steps;
  const pg=ctx.createLinearGradient(0,tipY,0,plumeTop);pg.addColorStop(0,'rgba(255,200,110,0)');pg.addColorStop(.07,'rgba(255,190,100,.6)');pg.addColorStop(.25,'rgba(255,170,80,.42)');pg.addColorStop(.6,'rgba(255,150,70,.18)');pg.addColorStop(1,'rgba(255,150,70,0)');
  ctx.beginPath();for(let k=0;k<=steps;k++){const y=yAt(k),x=cxAt(k)-half(k);k?ctx.lineTo(x,y):ctx.moveTo(x,y);}for(let k=steps;k>=0;k--)ctx.lineTo(cxAt(k)+half(k),yAt(k));ctx.closePath();
  ctx.filter=`blur(${Math.max(2,c.W*.12)}px)`;ctx.fillStyle=pg;ctx.fill();ctx.filter='none';
  // Moving ripples of brighter gas carried up the stream.
  for(let m=0;m<7;m++){const s0=((since*.32+m/7)%1+1)%1, k=s0*steps, y=yAt(k), x=cxAt(k), rr=half(k)*.9, wisp=ctx.createRadialGradient(x,y,0,x,y,rr);
   wisp.addColorStop(0,`rgba(255,200,120,${.45*(1-s0)})`);wisp.addColorStop(1,'rgba(255,140,60,0)');ctx.fillStyle=wisp;ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.fill();}
  ctx.restore();
  // Fresh air: two even lines of dots sliding in at the candle top's level, curving up into the flame's base, fading
  // out before they reach the wax.
  const span=Math.min(w*.4,c.cw*4.5), per=small?7:9;
  for(const side of [-1,1])for(let k=0;k<per;k++){
   const s0=((since*.22+k/per)%1+1)%1, u=smooth(s0), x=fx+side*(c.cw*.5+span*(1-u)), y=topY-c.W*.15-c.W*.5*Math.pow(u,3), fade=clamp(s0/.1)*clamp((1-s0)/.18);
   ctx.fillStyle=`rgba(150,195,255,${.9*fade})`;ctx.beginPath();ctx.arc(x,y,Math.max(2,c.W*.075),0,TAU);ctx.fill();
  }
  words.push(['fresh air in',fx-c.cw*.5-span*.55,topY+c.W*.9],['hot gas rises',fx+half(steps*.5)+Math.max(70,c.W*2),yAt(steps*.5)]);
 }
 else if(stage===4){
  // In orbit: nothing is heavier or lighter, so the flame turns round, dim and blue.
  const g=1-smooth((since-at(0)-.4)/Math.max(1.5,at(1)-at(0))), c5=candle(w/2,0,g,.75+.25*g);
  if(g<.85)words.push(['in free fall',w/2,c5.tip[1]-c5.W*Math.max(1.9,Physics.flameAspect(g))-60]);
 }
 else{
  // Up is away from gravity: tilted any way, the flame points up, away from the pull.
  const tilt=(small?.7:1)*Math.sin(since*.7);const cx6=w*(small?.56:.54), c=candle(cx6,tilt,1);
  const ax=Math.max(w*.1,cx6-Math.min(w*.3,c.cw*4.2)), ay0=h*.32, ay1=h*.62;ctx.strokeStyle='rgba(200,215,235,.9)';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(ax,ay0);ctx.lineTo(ax,ay1);ctx.moveTo(ax-9,ay1-11);ctx.lineTo(ax,ay1);ctx.lineTo(ax+9,ay1-11);ctx.stroke();
  words.push(['gravity',ax,ay1+20]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// Why time only runs forward. Particles fly in a box, bouncing off its walls and five round posts (Physics.arrowMove);
// every bounce works the same backwards, yet a box started sorted mixes, because mixed arrangements vastly outnumber
// sorted ones (Physics.arrowWays). Reversing every motion exactly sends them back; a hair's-width nudge does not.
// Bold colour fields: the box's left and right halves are two flat colours, the particles cream dots.
const ARROW={tracks:null}, ARROW_FOUR_SEED=20;
function arrowTracks(){
 if(ARROW.tracks)return ARROW.tracks;
 // The exact reversal is the forward run played back: computed afresh, the computer's own rounding errors would also
 // grow bounce by bounce. The nudged one is computed from the reversed, nudged state.
 const P=Physics, big=P.arrowTrack(P.arrowStart(200,7),12,30);
 ARROW.tracks={big,nudge:P.arrowTrack(P.arrowNudge(P.arrowReverse(big.end)),12,30),four:P.arrowTrack(P.arrowStart(4,ARROW_FOUR_SEED,true),26,30)};
 return ARROW.tracks;
}
// A glass of iced coffee seen from the side, with the particles as milk. The box is turned on its side, so milk started
// in the left half of the box starts at the top of the glass and sinks into the coffee as it spreads. The colour is a
// density field, like a shader: each particle adds a soft spot of milk to a fine grid (bent by a swirl that grows
// with depth, so the milk curls into tendrils), and each cell's milk is coloured through coffee, amber, caramel and
// cream, as thin milk looks in coffee. Light through the glass warms the dark coffee near its walls.
const COFFEE_RAMP=[[0,[24,12,7]],[.12,[96,44,16]],[.3,[176,104,48]],[.52,[214,170,120]],[.75,[238,222,198]],[1,[251,247,240]]];
function coffeeColour(k){let i=0;while(i<COFFEE_RAMP.length-2&&k>COFFEE_RAMP[i+1][0])i++;const [k0,a]=COFFEE_RAMP[i],[k1,b]=COFFEE_RAMP[i+1], f=clamp((k-k0)/(k1-k0));return a.map((c,n)=>Math.round(c+(b[n]-c)*f));}
function glassOfCoffee(ctx,cx,cy,H,frame,B,t,pour,from){
 const top=cy-H/2, bot=cy+H/2, wTop=H*.33, wBot=H*.26, surf=top+H*.09, xL=y=>cx-(wTop+(wBot-wTop)*(y-top)/H), xR=y=>2*cx-xL(y), wall=Math.max(2,H*.018);
 ctx.save();
 const sh=ctx.createRadialGradient(cx,bot+H*.03,0,cx,bot+H*.03,wBot*1.6);sh.addColorStop(0,'rgba(20,23,28,.22)');sh.addColorStop(1,'rgba(20,23,28,0)');
 ctx.fillStyle=sh;ctx.beginPath();ctx.ellipse(cx,bot+H*.03,wBot*1.6,H*.05,0,0,TAU);ctx.fill();
 // The liquid, clipped to the inside of the glass below its surface.
 ctx.beginPath();ctx.moveTo(xL(surf)+wall,surf);ctx.lineTo(xL(bot)+wall,bot-wall*1.6);ctx.lineTo(xR(bot)-wall,bot-wall*1.6);ctx.lineTo(xR(surf)-wall,surf);ctx.closePath();ctx.save();ctx.clip();
 const NX=44, NY=260, x0=cx-wTop, x1=cx+wTop, y0=surf, y1=bot, chh=(y1-y0)/NY, field=new Float32Array(NX*NY), sig=.085, reach=3*sig;
 for(let i=0;i<frame.length;i+=2){
  let u=frame[i+1]/B.h, v=frame[i]/B.w;const a=.02+.045*v;
  u+=a*(Math.sin(v*12+t*.9+u*4)+.5*Math.sin(v*27-t*1.4+u*9));v+=.6*a*(Math.sin(u*10-t*.7)+.5*Math.sin(u*23+t*1.2));
  const gx0=Math.max(0,Math.floor((u-reach)*NX)), gx1=Math.min(NX-1,Math.ceil((u+reach)*NX)), gy0=Math.max(0,Math.floor((v-reach)*NY)), gy1=Math.min(NY-1,Math.ceil((v+reach)*NY));
  for(let gy=gy0;gy<=gy1;gy++){const dv=(gy+.5)/NY-v;for(let gx=gx0;gx<=gx1;gx++){const du=((gx+.5)/NX-u)*1.25;field[gy*NX+gx]+=Math.exp(-(du*du+dv*dv)/(2*sig*sig));}}
 }
 const full=200*2*Math.PI*sig*sig*1.9;let topColour=null, mean=0;for(const f of field)mean+=Math.min(1,f/full);mean/=field.length;
 // Mixing reaches far finer scales than the drawn spots, so the longer it runs, the more each cell takes the glass's average.
 const even=clamp((t-1.2)/3.5)*.85;
 // Each row is one smooth gradient through its cells' colours; rows overlap so no seams show between them.
 for(let gy=0;gy<NY;gy++){
  const g=ctx.createLinearGradient(x0,0,x1,0);let sum=0;
  for(let gx=0;gx<NX;gx++){const m0=Math.min(1,field[gy*NX+gx]/full), m=m0+(mean-m0)*even, e=clamp((m-.04)/.86), k=e*e*(3-2*e);sum+=k;const c=coffeeColour(k);g.addColorStop((gx+.5)/NX,`rgb(${c[0]},${c[1]},${c[2]})`);}
  if(gy===0)topColour=coffeeColour(sum/NX);
  ctx.fillStyle=g;ctx.fillRect(x0,y0+gy*chh-.6,x1-x0,chh+1.2);
 }
 // Light through the glass: amber at the walls where the coffee is dark, and a soft shade down the middle.
 ctx.globalCompositeOperation='screen';
 const am=ctx.createLinearGradient(x0,0,x1,0);am.addColorStop(0,'rgba(190,96,30,.55)');am.addColorStop(.16,'rgba(190,96,30,0)');am.addColorStop(.86,'rgba(190,96,30,0)');am.addColorStop(1,'rgba(190,96,30,.45)');
 ctx.fillStyle=am;ctx.fillRect(x0,y0,x1-x0,y1-y0);ctx.globalCompositeOperation='source-over';
 const sd=ctx.createLinearGradient(x0,0,x1,0);sd.addColorStop(0,'rgba(0,0,0,.08)');sd.addColorStop(.55,'rgba(0,0,0,0)');sd.addColorStop(1,'rgba(0,0,0,.18)');ctx.fillStyle=sd;ctx.fillRect(x0,y0,x1-x0,y1-y0);
 ctx.restore();
 // The surface.
 const tc=topColour||[60,30,15];ctx.beginPath();ctx.ellipse(cx,surf,xR(surf)-cx-wall,H*.022,0,0,TAU);ctx.fillStyle=`rgba(${Math.min(255,tc[0]+14)},${Math.min(255,tc[1]+12)},${Math.min(255,tc[2]+10)},.75)`;ctx.fill();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.stroke();
 // Ice: three clear cubes floating at the top, the drink showing through them.
 for(const [dx,dy,sz,rot] of [[-.15,.02,.15,.25],[.1,.0,.17,-.18],[-.01,.1,.13,.5]]){
  ctx.save();ctx.translate(cx+H*dx,surf+H*dy);ctx.rotate(rot);const q=H*sz;
  ctx.beginPath();ctx.roundRect(-q/2,-q/2,q,q,q*.18);ctx.fillStyle='rgba(255,255,255,.22)';ctx.fill();ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=1.4;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-q*.32,-q*.3);ctx.lineTo(q*.05,-q*.34);ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=Math.max(1.5,q*.06);ctx.lineCap='round';ctx.stroke();
  ctx.beginPath();ctx.moveTo(q*.36,-q*.1);ctx.lineTo(q*.34,q*.28);ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=Math.max(1,q*.03);ctx.stroke();ctx.restore();}
 // The milk being poured in: an opaque white stream falling straight down, narrowing a little, faded in at its top
 // (or from the top edge of the poster), with a soft bloom where it lands.
 if(pour>0){const y0=from??top-H*.24, x=cx-H*.05, w0=H*.05*pour, w1=H*.03*pour, n=40, edge=[];
  for(let q=0;q<=n;q++){const f=q/n, y=y0+(surf+H*.02-y0)*f, ww=w0+(w1-w0)*f, wob=H*.003*Math.sin(f*9+t*6);edge.push([x+wob,y,ww/2]);}
  ctx.beginPath();edge.forEach(([px,py,r],q)=>q?ctx.lineTo(px-r,py):ctx.moveTo(px-r,py));for(let q=n;q>=0;q--){const [px,py,r]=edge[q];ctx.lineTo(px+r,py);}ctx.closePath();
  const fill=ctx.createLinearGradient(0,y0,0,y0+H*.06);fill.addColorStop(0,`rgba(255,250,242,${from===undefined||from>0?0:.97*pour})`);fill.addColorStop(1,`rgba(255,250,242,${.97*pour})`);
  ctx.fillStyle=fill;ctx.fill();
  ctx.beginPath();edge.forEach(([px,py,r],q)=>q?ctx.lineTo(px+r,py):ctx.moveTo(px+r,py));ctx.strokeStyle=`rgba(140,130,120,${.35*pour})`;ctx.lineWidth=1.4;ctx.stroke();
  const bl=ctx.createRadialGradient(x,surf+H*.02,0,x,surf+H*.02,H*.08);bl.addColorStop(0,`rgba(255,250,242,${.9*pour})`);bl.addColorStop(1,'rgba(255,250,242,0)');ctx.fillStyle=bl;ctx.beginPath();ctx.ellipse(x,surf+H*.02,H*.08,H*.03,0,0,TAU);ctx.fill();}
 // The glass: thick walls, a heavy base, a bright rim and reflections, and a few drops of condensation.
 const glassPath=()=>{ctx.beginPath();ctx.moveTo(xL(top),top);ctx.lineTo(xL(bot),bot);ctx.quadraticCurveTo(cx,bot+H*.03,xR(bot),bot);ctx.lineTo(xR(top),top);};
 ctx.fillStyle='rgba(225,236,242,.18)';ctx.beginPath();ctx.moveTo(xL(top),top);ctx.lineTo(xL(surf),surf);ctx.lineTo(xR(surf),surf);ctx.lineTo(xR(top),top);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(215,228,236,.55)';ctx.beginPath();ctx.moveTo(xL(bot)+wall,bot-wall*1.6);ctx.lineTo(xR(bot)-wall,bot-wall*1.6);ctx.lineTo(xR(bot),bot);ctx.quadraticCurveTo(cx,bot+H*.03,xL(bot),bot);ctx.closePath();ctx.fill();
 glassPath();ctx.strokeStyle='rgba(70,85,95,.5)';ctx.lineWidth=1.6;ctx.stroke();
 ctx.beginPath();ctx.ellipse(cx,top,wTop,H*.032,0,0,TAU);ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=2.4;ctx.stroke();ctx.strokeStyle='rgba(70,85,95,.45)';ctx.lineWidth=1;ctx.stroke();
 const hl=ctx.createLinearGradient(0,top,0,bot);hl.addColorStop(0,'rgba(255,255,255,.7)');hl.addColorStop(.6,'rgba(255,255,255,.25)');hl.addColorStop(1,'rgba(255,255,255,.05)');
 ctx.lineCap='round';ctx.strokeStyle=hl;
 ctx.lineWidth=H*.03;ctx.beginPath();ctx.moveTo(xL(top+H*.06)+H*.04,top+H*.06);ctx.lineTo(xL(bot-H*.12)+H*.035,bot-H*.12);ctx.stroke();
 ctx.lineWidth=H*.008;ctx.beginPath();ctx.moveTo(xR(top+H*.1)-H*.03,top+H*.1);ctx.lineTo(xR(bot-H*.2)-H*.028,bot-H*.2);ctx.stroke();
 ctx.restore();
}
const arrowFrame=(track,t)=>track.frames[Math.max(0,Math.min(track.frames.length-1,Math.round(t*30)))];
function drawArrow(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||6)-1,since:c?c.end-c.start:16};}
 const small=w<520, labels=st.labels, size=small?11:13, ink='rgba(20,23,28,.85)', faint='rgba(20,23,28,.4)';
 const preview=st.since===undefined, last=(st.chapters?.length||6)-1, stage=preview?0:Math.min(st.stage,last), since=preview?7.6:Math.max(0,st.since);
 // The poster: a tall glass of iced coffee with milk pouring in and curling down.
 if(preview){const T0=arrowTracks();glassOfCoffee(ctx,w/2,h*.58,h*.74,arrowFrame(T0.big,1.1),Physics.arrowBox,1.1,1,-4);return;}
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+5*i, dur=ch?ch.end-ch.start:16;
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const half=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,half,w-half),clamp(y,size,h-size),{align:'center',size,weight:700,color:ink});};
 const T=arrowTracks(), B=Physics.arrowBox, LEFT='#2e6b73', RIGHT='#3b4a7a', CREAM='#fff1d0', COFFEE='#6b4630', POST='#1b2130';
 // The box, sized to leave room for a graph below when there is one.
 const layout=graph=>{const gH=graph?h*(small?.22:.24):0, room=h*(graph?.66:.84)-gH*0, bw=Math.min(w*(small?.9:.62),(graph?h*.5:h*.74)*1.6), bh=bw/1.6, bx=(w-bw)/2, by=graph?h*.07:(h-bh)/2;
  return {bx,by,bw,bh,X:x=>bx+x/B.w*bw,Y:y=>by+y/B.h*bh,g:graph?{x0:bx,x1:bx+bw,y0:by+bh+gH+h*.09,y1:by+bh+h*.09}:null};};
 const box=(L,frame,o={})=>{
  ctx.save();ctx.beginPath();ctx.roundRect(L.bx,L.by,L.bw,L.bh,10);ctx.clip();
  if(o.coffee||o.plain){ctx.fillStyle=o.coffee?COFFEE:'#3a5468';ctx.fillRect(L.bx,L.by,L.bw,L.bh);}
  else{ctx.fillStyle=LEFT;ctx.fillRect(L.bx,L.by,L.bw/2,L.bh);ctx.fillStyle=RIGHT;ctx.fillRect(L.bx+L.bw/2,L.by,L.bw/2,L.bh);}
  if(!o.bare)for(const [cx,cy,r] of B.posts){ctx.beginPath();ctx.arc(L.X(cx),L.Y(cy),r/B.w*L.bw,0,TAU);ctx.fillStyle=o.coffee?'rgba(30,18,10,.8)':POST;ctx.fill();}
  if(frame){const r=Math.max(2,B.pr/B.w*L.bw);
   // A few particles get a soft halo so each one is easy to follow.
   if(o.halo){ctx.fillStyle='rgba(255,241,208,.28)';for(let i=0;i<frame.length;i+=2){ctx.beginPath();ctx.arc(L.X(frame[i]),L.Y(frame[i+1]),r*2.6,0,TAU);ctx.fill();}}
   ctx.fillStyle=CREAM;for(let i=0;i<frame.length;i+=2){ctx.beginPath();ctx.arc(L.X(frame[i]),L.Y(frame[i+1]),r,0,TAU);ctx.fill();}}
  ctx.restore();
  ctx.beginPath();ctx.roundRect(L.bx,L.by,L.bw,L.bh,10);ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=2;ctx.stroke();};
 // A line graph of values[0..n] (one a frame) up to frame n, on the layout's graph area.
 const plot=(L,f,tEnd,tNow,yMax,o={})=>{const g=L.g, X=t=>g.x0+(g.x1-g.x0)*t/tEnd, Y=v=>g.y0-(g.y0-g.y1)*v/yMax;
  trace(ctx,[[g.x0,g.y1],[g.x0,g.y0],[g.x1,g.y0]]);ctx.strokeStyle=faint;ctx.lineWidth=1.5;ctx.stroke();
  if(o.half!==undefined){ctx.setLineDash([4,4]);trace(ctx,[[g.x0,Y(o.half)],[g.x1,Y(o.half)]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.stroke();ctx.setLineDash([]);}
  const pts=[];for(let t=0;t<=tNow+1e-9;t+=1/15)pts.push([X(t),Y(f(t))]);if(pts.length>1){trace(ctx,pts);ctx.strokeStyle=o.color||LEFT;ctx.lineWidth=2.5;ctx.stroke();}
  return {X,Y};};
 const leftAt=(track,t)=>Physics.arrowLeft(arrowFrame(track,t));
 if(stage===0){
  const L=layout(false);
  if(since<at(1)-.1){
   // Two balls bouncing head on: played forward, then backwards, the motion looks just as natural.
   // Equal balls trading speeds at each collision: two free points in a box one diameter shorter, sorted, the right one
   // shifted by a diameter, so the balls touch but never overlap.
   const span=at(1)-at(0)-.1, mid=at(0)+span*.5, back=since>mid, t=back?2*mid-since:since, r=L.bh*.09, ru=r/L.bw*B.w, lo=ru, len=B.w-4*ru;
   const tri=u=>{const m=((u%(2*len))+2*len)%(2*len);return lo+(m<len?m:2*len-m);};
   const pts=[tri(.2+.55*t),tri(len*.8-.55*t)].sort((p,q)=>p-q), xs=[pts[0],pts[1]+2*ru];
   box(L,null,{bare:true,plain:true});[[xs[0],'#f2a65a'],[xs[1],CREAM]].forEach(([x,c])=>{ctx.beginPath();ctx.arc(L.X(x),L.Y(.5),r,0,TAU);ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=1.5;ctx.stroke();});
   words.push([back?'played backwards':'played forward',w/2,L.by-16]);
  }else{
   // Milk spreading through coffee: forward it mixes; played backwards it unmixes, which never happens.
   const span=dur-at(1), turn=at(1)+span*.5, back=since>turn, u=back?clamp(1-(since-turn)/(dur-turn-.6)):clamp((since-at(1)-.6)/(turn-at(1)-.9)), t=6*u;
   {const GH=small?Math.min(L.bh*1.05,h*.62):L.bh*.8, gcy=L.by+L.bh*.6;glassOfCoffee(ctx,w/2,gcy,GH,arrowFrame(T.big,t),B,t,back?0:clamp(1-(t-.7)/.8)*clamp((since-at(1)+.4)/.4),Math.max(gcy-GH/2-GH*.24,L.by+2));}words.push([back?'backwards: never seen':'played forward',w/2,L.by-16]);
  }
 }
 else if(stage===1){
  // Four particles: now and then all four are in the left half.
  const L=layout(false), t=Math.min(25.9,since*1.1), f=arrowFrame(T.four,t), k=Physics.arrowLeft(f);
  box(L,f,{halo:true});
  words.push(['left half',L.bx+L.bw*.25,L.by-16],['right half',L.bx+L.bw*.75,L.by-16]);
  words.push([k===4?'all four on the left':`${k} on the left`,w/2,L.by+L.bh+20]);
 }
 else if(stage===2){
  // Counting the ways: for n particles, the number of ways to have k on the left, k from 0 to n.
  const n=since<at(2)-.2?4:100, x0=w*(small?.1:.16), x1=w*(small?.9:.84), y0=h*.78, y1=h*.16, max=Physics.arrowWays(n,Math.floor(n/2));
  trace(ctx,[[x0,y1],[x0,y0],[x1,y0]]);ctx.strokeStyle=faint;ctx.lineWidth=1.5;ctx.stroke();
  const bwid=(x1-x0)/(n+1), X=k=>x0+bwid*(k+.5);
  for(let k=0;k<=n;k++){const v=Physics.arrowWays(n,k)/max, hh=(y0-y1)*v;ctx.fillStyle=k===n?'#f2a65a':LEFT;ctx.fillRect(X(k)-bwid*.4,y0-hh,Math.max(1,bwid*.8),hh);}
  ctx.beginPath();ctx.arc(X(n),y0-4,4,0,TAU);ctx.fillStyle='#f2a65a';ctx.fill();
  words.push(['on the left',(x0+x1)/2,y0+20],['ways',x0+24,y1-14],['all left: 1 way',Math.min(X(n),x1-50),y0-(y0-y1)/max-18]);
  words.push([n===4?'6 ways':'30-digit number',X(n/2),y1-14],['0',X(0),y0+20],[String(n),X(n),y0+20]);
 }
 else if(stage===3){
  // Two hundred particles, started in the left half, spread out and stay spread.
  const L=layout(true), t=12*clamp((since-.8)/Math.max(1,dur-1.6)), f=arrowFrame(T.big,t), k=Physics.arrowLeft(f);
  box(L,f);const p=plot(L,u=>leftAt(T.big,u),12,t,200,{half:100});
  const cx=clamp(p.X(t)+40,L.g.x0+80,L.bx+L.bw-60);words.push([`${k} on the left`,cx,p.Y(k)-16],['time',L.g.x1-18,L.g.y0+16]);
  // The dashed line's name, where the moving count leaves room for it.
  if(cx>L.g.x0+120||Math.abs(p.Y(k)-16-(p.Y(100)-12))>26)words.push(['half',L.g.x0+24,p.Y(100)-12]);
 }
 else if(stage===4){
  // Every motion reversed: back they go (the forward run played back). Nudged a hair's width first: they stay mixed.
  const L=layout(true), exact=since<at(1)-.1, tx=12*clamp((since-at(0)-.3)/Math.max(1,at(1)-at(0)-.8)), tn=12*clamp((since-at(1))/Math.max(1,dur-at(1)-.8));
  const back=u=>leftAt(T.big,12-u), f=exact?arrowFrame(T.big,12-tx):arrowFrame(T.nudge,tn), k=Physics.arrowLeft(f);box(L,f);
  ctx.save();if(!exact)ctx.globalAlpha=.7;const p=plot(L,back,12,tx,200,{half:100,color:'#f2a65a'});ctx.restore();
  if(!exact)plot(L,u=>leftAt(T.nudge,u),12,tn,200,{color:LEFT});
  words.push([exact?'every motion reversed':'nudged a hair’s width',w/2,L.by-16],[`${k} on the left`,clamp(p.X(exact?tx:tn)+40,L.g.x0+80,L.bx+L.bw-60),p.Y(k)+(exact?-16:18)]);
  if(!exact)words.push(['200 on the left',L.g.x1-60,p.Y(200)-14]);
 }
 else{
  // Time's direction: the number of ways to arrange the box (its digits) climbs from one way to a 59-digit number.
  const L=layout(true), t=12*clamp((since-.6)/Math.max(1,at(1)-.4)), f=arrowFrame(T.big,t);
  box(L,f);const dig=u=>Physics.arrowLog10Ways(200,leftAt(T.big,u)), p=plot(L,dig,12,t,62,{color:'#0e7490'});
  ctx.beginPath();ctx.arc(L.g.x0,L.g.y0,5,0,TAU);ctx.fillStyle='#f2a65a';ctx.fill();
  const g=L.g;ctx.beginPath();ctx.moveTo(g.x1+10,g.y0);ctx.lineTo(g.x1-2,g.y0-6);ctx.lineTo(g.x1-2,g.y0+6);ctx.closePath();ctx.fillStyle=faint;ctx.fill();
  words.push(['the start: 1 way',g.x0+62,g.y0-18],['time’s direction',(g.x0+g.x1)/2,g.y0+18]);
  if(t>3)words.push(['a 59-digit number of ways',clamp(p.X(Math.min(t,9)),g.x0+110,g.x1-110),p.Y(59)-16]);
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// Why 23 people are enough for a shared birthday to be likely. Someone shares your own birthday only about 6% of the
// time, from 22 chances; but a match can be between any two people, and 23 people make 253 pairs. As people arrive
// one at a time, each newcomer must miss every birthday already in the room, so the chance of a shared birthday
// passes one half with the 23rd person and reaches 97% with 50. Exact for 365 equally likely birthdays
// (Physics.birthdayShared); after playback the viewer sets how many people are in the room.
const BDAY={mode:'',geo:null};
// Filling the room directly: tap it to bring in one more person, tap someone to send them home, or drag the gold bar
// to a chance and the room fills to the number of people that gives it.
const bdayMass=n=>(clamp(n,1,60)-1)/59;
const BDAY_TOUCH={hint:'tap the room to bring people in, tap someone to send them home, or drag the gold bar.',
 grab(w,h,spec,st,x,y){const g=BDAY.geo;if(BDAY.mode!=='live'||!g)return null;const b=g.bar;
  if(x>b.bx-12&&x<b.bx+b.bw+12&&Math.abs(y-b.y)<b.bh/2+12)return {kind:'bar',cursor:'grab'};
  for(let k=0;k<g.n;k++){const [px,py]=g.pos(k);if(Math.hypot(x-px,y-py)<12)return {kind:'person',cursor:'pointer'};}
  return Math.hypot(x-g.cx,y-g.cy)<g.R+14?{kind:'room',cursor:'pointer'}:null;},
 move(w,h,spec,st,x,y,hd){if(hd.kind!=='bar')return null;const b=BDAY.geo.bar, f=clamp((x-b.bx)/b.bw);let best=1;
  for(let n=2;n<=60;n++)if(Math.abs(Physics.birthdayShared(n)-f)<Math.abs(Physics.birthdayShared(best)-f))best=n;return {mass:bdayMass(best)};},
 release(w,h,spec,st,x,y,hd,moved){if(hd.kind==='bar')return moved?null:BDAY_TOUCH.move(w,h,spec,st,x,y,hd);if(moved)return null;
  const n=Math.round(1+59*clamp(st.target));return {mass:bdayMass(hd.kind==='person'?n-1:n+1)};}};
function bdayPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 const last=lines.length?at(lines.length-1):3;
 if(st.since===undefined)return {mode:'thumb',n:23,arrived:23,you:0,t:0};
 if(st.live){const n=Math.max(1,Math.round(1+59*clamp(st.mass)));return {mode:'live',n,arrived:n,you:0,t:st.t||0};}
 // 1: 23 people; with the first sentence the 22 chances that someone shares your birthday, one line each.
 if(st.stage===0)return {mode:'you',n:23,arrived:23,you:clamp((t-at(0)-1.2)/2)*22,t};
 // 2: every pair is a chance: all 253 lines, then with the second sentence the count, and with the third the chance
 // that any two match.
 if(st.stage===1){const count=smooth((t-at(1)-.2)/.5);return {mode:'pairs',n:23,arrived:23,pairs:22+clamp((t-at(0)-1)/3.5)*(Physics.birthdayPairs(23)-22),you:22,count,odds:lines.length>2?smooth((t-at(2)-.2)/.5):count,t};}
 // 3: people arrive one at a time through both sentences, each with lines to everyone already there, while the
 // chance of a shared birthday grows.
 if(st.stage===2){const a=1+clamp((t-at(0)-1)/Math.max(3,last+1.5-at(0)-1))*22;return {mode:'arrive',n:23,arrived:a,you:0,bar:1,t};}
 // 4: 27 more arrive, to 50 people and 1,225 pairs.
 const n=23+clamp((t-at(0)-.8)/3.2)*27;return {mode:'more',n,arrived:n,you:0,bar:1,t};
}
function drawBirthdays(ctx,w,h,spec,st){
 const plan=bdayPlan(st), small=w<520, accent=ACCENT[spec.accent]||ACCENT.blue, gold=ACCENT.gold, ink='rgba(20,23,28,.8)', muted='rgba(20,23,28,.55)', size=small?10:12;
 BDAY.mode=plan.mode;
 // The room: people evenly around a circle; when more arrive the circle makes room for them.
 const R=small?Math.min(w*.4,h*.27):h*.37, cx=small?w/2:w*.33, cy=small?h*.33:h*.5, N=Math.max(1,plan.n), whole=Math.ceil(N-1e-9);
 // While the room fills, everyone slides from the spacing for the people already there to the spacing that includes
 // the newcomer, who fades in at their own place, so no two people ever overlap.
 const base=Math.floor(N+1e-9), part=N-base, pos=k=>{const ang=n=>-Math.PI/2+TAU*k/n, a=part>1e-9&&k<base?ang(base)+(ang(base+1)-ang(base))*part:ang(part>1e-9?base+1:base);
  return [cx+R*Math.cos(a),cy+R*Math.sin(a)];};
 const arrived=plan.arrived, newest=Math.ceil(arrived-1e-9)-1, fresh=arrived-newest;
 const lineA=whole>30?.075:whole>23?.1:.13;
 // Lines between pairs. While people arrive, a newcomer's lines to everyone already there light up, then settle.
 ctx.lineWidth=whole>30?(small?.5:.7):small?.8:1;
 if(plan.mode==='you'||plan.mode==='pairs'){const total=plan.mode==='you'?Math.ceil(plan.you-1e-9):Math.ceil(plan.pairs-1e-9);let k=0;
  for(let i=0;i<23&&k<total;i++)for(let j=i+1;j<23&&k<total;j++,k++){const [x1,y1]=pos(i),[x2,y2]=pos(j), a=plan.mode==='you'?.4:i===0?.22:lineA*1.4;
   trace(ctx,[[x1,y1],[x2,y2]]);ctx.strokeStyle=rgba(accent,a*clamp((plan.mode==='you'?plan.you:plan.pairs)-k));ctx.stroke();}}
 else{const upto=Math.min(whole,Math.ceil(arrived-1e-9));
  for(let i=0;i<upto;i++)for(let j=i+1;j<upto;j++){const [x1,y1]=pos(i),[x2,y2]=pos(j), lit=plan.mode==='arrive'&&j===newest?.5*(1-smooth(fresh*1.2))+lineA:lineA;
   const grow=j===newest&&plan.mode!=='live'&&plan.mode!=='thumb'?clamp(fresh*2.5):1;trace(ctx,[[x1,y1],[x1+(x2-x1)*grow,y1+(y2-y1)*grow]]);ctx.strokeStyle=rgba(accent,lit);ctx.stroke();}}
 // People: dark dots; not yet arrived, faint; you, in blue, while the chapters are about your own birthday.
 const youShown=plan.mode==='you'||plan.mode==='pairs';
 for(let k=0;k<whole;k++){const [x,y]=pos(k), here=plan.mode==='arrive'?clamp(arrived-k):plan.mode==='more'?clamp(arrived-k):1;
  ctx.beginPath();ctx.arc(x,y,(small?3.6:5)*(k===0&&plan.mode==='you'?1.35:1),0,TAU);
  ctx.fillStyle=k===0&&youShown&&here>=1?accent:here>=1?'rgba(20,23,28,.72)':`rgba(20,23,28,${.16+.56*here})`;ctx.fill();}
 const people=Math.min(whole,Math.ceil(arrived-1e-9)), pairs=Physics.birthdayPairs(people);
 if(st.labels){
  if(plan.mode==='you'||plan.mode==='pairs'){const [x,y]=pos(0);text(ctx,'you',x,y-(small?12:15),{align:'center',size,weight:700,color:accent});}
  const centre=plan.mode==='you'?(plan.you>21.5?'22 pairs with you':''):plan.mode==='pairs'?(plan.count>.5?`${Physics.birthdayPairs(23)} pairs`:''):`${pairs.toLocaleString('en-US')} pair${pairs===1?'':'s'}`;
  if(centre)pill(ctx,centre,cx,cy,{align:'center',size:size+1,weight:700,color:plan.mode==='you'?accent:ink});}
 // Two chances: that someone shares your own birthday, while the chapters are about you, and that any two people
 // match, which fades in with the pair count in chapter 2 and stays on its own afterwards. Each bar has a mark at one
 // half.
 const mine=plan.mode==='you'?1-Math.pow(364/365,Math.min(22,plan.you)):Physics.birthdayMine(people), shared=Physics.birthdayShared(people);
 const anyShow=plan.mode==='you'?0:plan.mode==='pairs'?plan.odds:1;
 const bx=small?w*.1:w*.62, bw=small?w*.7:w*.29, bh=small?11:15, rows=[[mine,'shares your birthday',small?h*.7:h*.4,accent,youShown?1:0],[shared,'any two match',small?h*.85:h*.6,gold,anyShow]];
 for(const [v,name,by,color,show] of rows){if(show<=0)continue;
  ctx.save();ctx.globalAlpha=show;
  ctx.fillStyle='rgba(20,23,28,.08)';ctx.beginPath();ctx.roundRect(bx,by-bh/2,bw,bh,bh/2);ctx.fill();
  if(v>0){ctx.fillStyle=rgba(color,.85);ctx.beginPath();ctx.roundRect(bx,by-bh/2,Math.max(bh,bw*v),bh,bh/2);ctx.fill();}
  trace(ctx,[[bx+bw/2,by-bh/2-4],[bx+bw/2,by+bh/2+4]]);ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=1.3;ctx.stroke();
  if(st.labels&&show>.5){text(ctx,name,bx,by-bh/2-(small?10:13),{size,weight:700,color:ink});
   text(ctx,v<.995?Math.round(v*100)+'%':(v*100).toFixed(1)+'%',bx+bw+(small?8:12),by,{size:size+1,weight:700,color});}
  ctx.restore();}
 BDAY.geo={cx,cy,R,n:whole,pos,bar:{bx,bw,bh,y:rows[1][2]}};
 const lowest=anyShow>.5?rows[1]:rows[0];
 if(st.labels&&(anyShow>.5||youShown))text(ctx,'half',bx+bw/2,lowest[2]+bh/2+(small?11:14),{align:'center',size:size-1,weight:600,color:muted});
}

// Why the sky is blue and sunsets are red. With no air, as on the Moon, the daytime sky is black. Light is a wave that
// shakes the electrons in each air molecule, and shaken electrons send light out in every direction; blue, a shorter
// wave than red, shakes them more often and is scattered about six times as much. So blue reaches you from all over the
// sky, while at sunset the light crosses so much air that most of its blue is scattered away before it arrives.
// Rayleigh scattering by clean air at sea level (Physics.skyThrough); after playback the viewer sets the Sun's height.
const SKY={mode:'',geo:null};
// Moving the Sun directly: drag it along the sky; its height is the angle between it and the horizon, seen from you.
const SKY_TOUCH={hint:'drag the Sun down to the horizon, then back up.',
 grab(w,h,spec,st,x,y){const g=SKY.geo;return SKY.mode==='live'&&g&&Math.hypot(x-g.sx,y-g.sy)<g.R*2.4+8?{cursor:'grab'}:null;},
 move(w,h,spec,st,x,y){const g=SKY.geo;return {mass:clamp(Math.atan2(g.oy-y,g.ox-x)*180/Math.PI/90)};}};
// Fixed scattered positions, so the air, the sparks and the lines to the eye are the same at every frame.
const SKY_DOTS=(()=>{let x=5;const r=()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648;};return Array.from({length:150},()=>[r(),r(),r()]);})();
function skyPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 if(st.since===undefined)return {mode:'thumb',air:1,t:2};
 if(st.live)return {mode:'live',sun:clamp(st.mass)*90,t:st.t||0};
 // 1: no air, as on the Moon: a black sky. With the second sentence the air arrives and the sky turns blue.
 if(st.stage===0)return {mode:'air',air:smooth((t-at(1)-.3)/1.5),t};
 // 2: one molecule in red light and in blue light; the blue one sends out far more, labelled with the
 // sentence that says so (the last one).
 if(st.stage===1)return {mode:'shake',more:smooth((t-at(Math.max(1,lines.length-1))-.6)/.5),t};
 // 3: sunlight crosses the sky and the air sends blue off in all directions; with the second sentence, lines show
 // blue reaching your eyes from all over the sky.
 if(st.stage===2)return {mode:'scatter',air:1,eye:clamp((t-at(1)-.4)/2.4),t};
 // 4: the noon ray crosses little air; the sunset ray, drawn with the first sentence, crosses far more, and with the
 // second sentence its colour shows the blue being scattered away along the path.
 return {mode:'sunset',noon:smooth((t-at(0)-.4)/.8),dusk:clamp((t-at(0)-1.6)/1.6),tint:smooth((t-at(1)-.3)/1.4),t};
}
// The colour of light that has crossed m air masses of clean air, as 0-255 RGB.
function skyLight(m){
 const T=nm=>Math.exp(-Physics.skyDepth(nm)*m), r=T(700);
 return [255,Math.round(255*Math.pow(T(550)/r,.45)),Math.round(255*Math.pow(T(450)/r,.45))];
}
// A landscape under the sky in the box x, y, w, h: the sky is black with stars without air, blue with it (deep overhead,
// pale at the horizon), and gold near the horizon at dusk. Without air the ground is grey and cratered, with the Earth
// hanging in the black sky; with air there are hazy hills, green ground and a tree. air and dusk run from 0 to 1; sun
// gives the Sun's place as fractions of the box; behind draws things in the sky that the hills hide. Returns the
// height of the near ground at a fraction across the box.
// The height of the near ground in a landscape box at top y and height h, at a fraction u across it.
const skyNear=(y,h)=>u=>y+h*.86-h*.022*(.6*Math.sin(.7*u*TAU+2.4)+.4*Math.sin(1.61*u*TAU+4.08));
function skyLand(ctx,x,y,w,h,{air=1,dusk=0,sun=[.12,.2],sunR=20,sunCol=[255,250,240],tree=true,behind=null}={}){
 const mix=(a,b,f)=>a.map((v,i)=>Math.round(v+(b[i]-v)*f)), c=a=>`rgb(${a})`, horizon=y+h*.74;
 const top=mix(mix([5,7,14],[44,104,196],air),[34,44,100],dusk), mid=mix(mix([9,11,20],[112,166,228],air),[154,110,150],dusk), low=mix(mix([14,16,26],[200,226,247],air),[255,160,86],dusk);
 const g=ctx.createLinearGradient(0,y,0,horizon);g.addColorStop(0,c(top));g.addColorStop(.6,c(mid));g.addColorStop(1,c(low));ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
 const stars=1-air;
 if(stars>.02){for(const [u,v,z] of SKY_DOTS.slice(60,130)){ctx.beginPath();ctx.arc(x+w*u,y+h*.66*v,z<.2?1.4:.8,0,TAU);ctx.fillStyle=`rgba(255,255,255,${stars*(.3+.6*z)})`;ctx.fill();}
  // The Earth seen from the Moon: half lit, with a white swirl of cloud.
  const ex=x+w*.8, ey=y+h*.2, er=Math.max(6,h*.05);ctx.globalAlpha=stars;
  ctx.beginPath();ctx.arc(ex,ey,er,0,TAU);ctx.fillStyle='#3b82c4';ctx.fill();
  ctx.beginPath();ctx.ellipse(ex-er*.2,ey-er*.25,er*.55,er*.18,-.4,0,TAU);ctx.fillStyle='rgba(255,255,255,.8)';ctx.fill();
  ctx.beginPath();ctx.arc(ex,ey,er,-Math.PI/2,Math.PI/2);ctx.ellipse(ex,ey,er*.35,er,0,Math.PI/2,-Math.PI/2,true);ctx.fillStyle='rgba(5,7,14,.7)';ctx.fill();ctx.globalAlpha=1;}
 // The Sun, with a glow of light scattered by air around it, so no glow without air.
 const sx=x+w*sun[0], sy=y+h*sun[1];
 if(air>0){const gc=mix([255,248,225],[255,176,96],dusk), glow=ctx.createRadialGradient(sx,sy,0,sx,sy,sunR*(4+3*dusk));
  glow.addColorStop(0,`rgba(${gc},${.9*air})`);glow.addColorStop(1,`rgba(${gc},0)`);ctx.fillStyle=glow;ctx.fillRect(sx-sunR*7,sy-sunR*7,sunR*14,sunR*14);}
 ctx.beginPath();ctx.arc(sx,sy,sunR,0,TAU);ctx.fillStyle=c(sunCol);ctx.fill();
 behind?.();
 const ridge=(base,amp,f,ph)=>u=>base-amp*(.6*Math.sin(f*u*TAU+ph)+.4*Math.sin(2.3*f*u*TAU+ph*1.7));
 const fill=(at,col)=>{ctx.beginPath();ctx.moveTo(x,y+h);for(let i=0;i<=60;i++)ctx.lineTo(x+w*i/60,at(i/60));ctx.lineTo(x+w,y+h);ctx.closePath();ctx.fillStyle=c(col);ctx.fill();};
 fill(ridge(horizon,h*.05,1.1,.8),mix(mix([62,62,68],[150,182,188],air),[112,84,108],dusk));
 const near=skyNear(y,h);
 fill(near,mix(mix([112,112,116],[126,172,100],air),[82,92,70],dusk));
 // Craters on the Moon's ground.
 if(stars>.02)for(const [u,v,z] of SKY_DOTS.slice(10,22)){const cx=x+w*u, cy=near(u)+h*(.03+.09*v), r=w*(.012+.03*z);
  ctx.beginPath();ctx.ellipse(cx,cy,r,r*.32,0,0,TAU);ctx.fillStyle=`rgba(60,60,66,${.5*stars})`;ctx.fill();
  ctx.beginPath();ctx.ellipse(cx,cy+r*.06,r*.8,r*.22,0,0,Math.PI);ctx.fillStyle=`rgba(170,170,176,${.45*stars})`;ctx.fill();}
 // A tree on the Earth's ground.
 if(tree&&air>.02){const tx=x+w*.86, ty=near(.86), s=h*.1;ctx.globalAlpha=air;
  ctx.fillStyle=c(mix([92,68,48],[60,44,40],dusk));ctx.fillRect(tx-s*.06,ty-s*.7,s*.12,s*.72);
  for(const [dx,dy,r] of [[0,-.95,.42],[-.28,-.72,.3],[.28,-.72,.3]]){ctx.beginPath();ctx.arc(tx+dx*s,ty+dy*s,r*s,0,TAU);ctx.fillStyle=c(mix([70,128,72],[56,70,52],dusk));ctx.fill();}
  ctx.globalAlpha=1;}
 return u=>near(u);
}
// A round view of what you see when the Sun is e degrees up: its colour and the sky's follow the air its light crosses.
function skyView(ctx,cx,cy,r,e,dusk,sunCol){
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.clip();
 skyLand(ctx,cx-r,cy-r,2*r,2*r,{air:1,dusk,sun:[.42,.72-.58*clamp(e/90)],sunR:r*.12,sunCol,tree:true});
 ctx.restore();ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=3;ctx.stroke();
}
function drawSky(ctx,w,h,spec,st){
 const plan=skyPlan(st), small=w<520, ink='rgba(20,23,28,.8)', muted='rgba(20,23,28,.55)', size=small?10:12, T=plan.t;
 const blue=ACCENT.blue, red='#dc2626';
 SKY.mode=plan.mode;
 if(plan.mode==='shake'){
  // One molecule, twice: a red wave and a blue wave pass at the same speed; the blue one is shorter, so it shakes the
  // electrons more often, and the rings of light they send out are about six times as bright.
  const x0=w*.08, x1=w*.92, mx=w*(small?.5:.42), speed=small?60:90, lanes=[[red,'red light',small?h*.28:h*.3,small?70:120,1],[blue,'blue light',small?h*.66:h*.66,(small?70:120)*450/700,Physics.skyScatter(450)]];
  // A pale sky behind the molecule, so this chapter sits in the same world as the others.
  const pale=ctx.createLinearGradient(0,h*.03,0,h*.97);pale.addColorStop(0,'#eaf2fd');pale.addColorStop(1,'#f6f9fe');
  ctx.beginPath();ctx.roundRect(w*.03,h*.03,w*.94,h*.94,16);ctx.fillStyle=pale;ctx.fill();
  for(const [color,name,y,len,bright] of lanes){
   const k=TAU/len, field=x=>Math.sin(k*(x-x0-speed*T));
   // Rings: one per wave, growing at the wave's speed and fading out before they reach the other lane. Sunlight
   // shakes the electrons every way across its path, so they send light out in every direction: forward and back
   // most, sideways half as much. The blue molecule's rings are brighter, thicker and reach farther, as it sends out
   // about six times as much light.
   const strong=bright>1, period=len/speed, reach=h*(strong?.22:.12);
   for(let j=0;j<6;j++){const age=(T%period)+j*period, r=age*speed;if(r<6||r>reach)continue;const a0=(strong?.9:.3)*(1-(r/reach)**2);
    for(let q=0;q<48;q++){const th=q/48*TAU, way=(1+Math.cos(th)**2)/2;
     ctx.beginPath();ctx.arc(mx,y,r,th,th+TAU/48+.005);ctx.strokeStyle=rgba(color,a0*way);ctx.lineWidth=(small?1.6:2.4)*(strong?1.8:1);ctx.stroke();}}
   const pts=[];for(let x=x0;x<=x1;x+=3)pts.push([x,y-(small?14:20)*field(x)]);
   trace(ctx,pts);ctx.strokeStyle=rgba(color,.8);ctx.lineWidth=2;ctx.stroke();
   // The molecule: a soft cloud of electrons around its nucleus, pushed up and down by the wave's field.
   const shift=(small?5:7)*field(mx), cr=small?15:24, cloud=ctx.createRadialGradient(mx,y-shift,0,mx,y-shift,cr);
   cloud.addColorStop(0,'rgba(99,102,241,.42)');cloud.addColorStop(.7,'rgba(99,102,241,.16)');cloud.addColorStop(1,'rgba(99,102,241,0)');
   ctx.beginPath();ctx.arc(mx,y-shift,cr,0,TAU);ctx.fillStyle=cloud;ctx.fill();
   ctx.beginPath();ctx.arc(mx,y,small?2.6:3.4,0,TAU);ctx.fillStyle='rgba(20,23,28,.8)';ctx.fill();
   if(st.labels)text(ctx,name,x0,y-h*.13,{size,weight:700,color});}
  if(st.labels){text(ctx,'air molecules',w/2,h*.07,{align:'center',size,weight:700,color:muted});
   if(plan.more>.5)pill(ctx,'sends out about 6× more',mx+(small?30:70),lanes[1][2]-h*.12,{size:size+1,weight:700,color:blue});}
  return;
 }
 if(plan.mode==='sunset'||plan.mode==='live'){
  // Space, and a slice of the Earth with the glow of its air. Light from the Sun crosses the air to you: from overhead
  // it crosses little; from the horizon, far more, losing its blue on the way. A round view shows what you see.
  const Re=small?h*.75:h*1.6, H=small?h*.09:h*.13, ox=small?w*.66:w/2, oy=small?h*.62:h*.74, ecx=ox, ecy=oy+Re, gapOut=small?14:110;
  const path=e=>{const a=e*Math.PI/180, d=[-Math.cos(a),-Math.sin(a)], b=Re*Math.sin(a), L=Math.sqrt((Re+H)**2-Re*Re*Math.cos(a)**2)-b;return {d,L};};
  const bx=w*.02, by=h*.03, bw=w*.96, bh=h*.94;
  ctx.save();ctx.beginPath();ctx.roundRect(bx,by,bw,bh,16);ctx.clip();
  const space=ctx.createLinearGradient(0,by,0,by+bh);space.addColorStop(0,'#090e1f');space.addColorStop(1,'#1b2648');ctx.fillStyle=space;ctx.fillRect(bx,by,bw,bh);
  for(const [u,v,z] of SKY_DOTS.slice(0,80)){ctx.beginPath();ctx.arc(bx+bw*u,by+bh*.62*v,z<.15?1.3:.7,0,TAU);ctx.fillStyle=`rgba(255,255,255,${.2+.5*z})`;ctx.fill();}
  const atm=ctx.createRadialGradient(ecx,ecy,Re,ecx,ecy,Re+H);atm.addColorStop(0,'rgba(132,190,255,.8)');atm.addColorStop(.55,'rgba(110,170,250,.35)');atm.addColorStop(1,'rgba(110,170,250,0)');
  ctx.beginPath();ctx.arc(ecx,ecy,Re+H,0,TAU);ctx.fillStyle=atm;ctx.fill();
  const sea=ctx.createLinearGradient(0,oy,0,oy+Re*.45);sea.addColorStop(0,'#3274b8');sea.addColorStop(1,'#132f5c');
  ctx.beginPath();ctx.arc(ecx,ecy,Re,0,TAU);ctx.fillStyle=sea;ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(ecx,ecy,Re,0,TAU);ctx.clip();
  ctx.beginPath();ctx.ellipse(ox+w*.03,oy+Re*.07,w*(small?.32:.2),Re*.12,0,0,TAU);ctx.fillStyle='#6d9a5a';ctx.fill();
  ctx.beginPath();ctx.ellipse(ox-w*(small?.5:.3),oy+Re*.2,w*.12,Re*.06,.2,0,TAU);ctx.fillStyle='#5f8a52';ctx.fill();ctx.restore();
  drawPerson(ctx,ox,oy,small?5:7,'#14171c');
  const ray=(e,show,tint,label)=>{if(show<=0)return;const {d,L}=path(e), m=Physics.skyAirMass(e), sx=ox+d[0]*(L+gapOut), sy=oy+d[1]*(L+gapOut), ex=ox+d[0]*L, ey=oy+d[1]*L;
   // From the Sun to the edge of the air the light is unchanged; inside the air its colour follows the air crossed.
   const steps=24, upto=show;
   ctx.lineWidth=small?4:6;ctx.lineCap='round';
   const inside=clamp(upto*2-1), tip=[ex-d[0]*L*inside,ey-d[1]*L*inside];
   trace(ctx,[[sx,sy],[sx+(ex-sx)*Math.min(1,upto*2),sy+(ey-sy)*Math.min(1,upto*2)]]);ctx.strokeStyle='rgba(255,252,240,.98)';ctx.lineWidth=small?4:6;ctx.stroke();
   // Inside the air the light's colour follows the air crossed so far, drawn as one smooth stroke.
   if(inside>0){const gr=ctx.createLinearGradient(ex,ey,tip[0],tip[1]);
    for(let i=0;i<=steps;i++){const f=i/steps, [r,g,b]=skyLight(m*(tint?f*inside:0));gr.addColorStop(f,`rgb(${r},${g},${b})`);}
    trace(ctx,[[ex,ey],tip]);ctx.strokeStyle=gr;ctx.stroke();}
   // The Sun itself, in space, gives out white light; only the light that crosses the air changes colour.
   const R=small?11:16, glow=ctx.createRadialGradient(sx,sy,0,sx,sy,R*3.4);
   glow.addColorStop(0,'rgba(255,244,214,.75)');glow.addColorStop(1,'rgba(255,244,214,0)');ctx.fillStyle=glow;ctx.fillRect(sx-R*4,sy-R*4,R*8,R*8);
   ctx.beginPath();ctx.arc(sx,sy,R,0,TAU);ctx.fillStyle='#fffaf0';ctx.fill();
   // Blue leaving the ray along its way through the air, as small rings: plenty where the light enters the air, none
   // by the time its blue has run out.
   if(tint>0)for(const [u,v,z] of SKY_DOTS.slice(0,48)){const f=u*inside, left=Math.exp(-Physics.skyDepth(450)*m*f), px=ex-d[0]*L*f, py=ey-d[1]*L*f, age=((T*.6+v+z)%1);
    ctx.beginPath();ctx.arc(px,py,Math.max(.5,age*(small?8:12)),0,TAU);ctx.strokeStyle=rgba('#7db4ff',.85*(1-age)*tint*left*clamp(m/8));ctx.lineWidth=1.2;ctx.stroke();}
   if(st.labels&&label&&inside>=1)pill(ctx,label,Math.max(sx,bx+(small?30:40)),sy+(small?20:28),{align:'center',size,weight:700,color:ink});};
  // What you see: the Sun high in a blue sky at noon. With the second sentence it sinks to the horizon, and the Sun
  // and the sky near the horizon take the colours the model gives for its height, turning gold and red.
  let view=null;
  const seen=e=>({e,dusk:1-Physics.skyThrough(450,e)/Physics.skyThrough(450,90),col:skyLight(Physics.skyAirMass(e))});
  if(plan.mode==='live')view={...seen(Math.max(0,plan.sun)),show:1};
  else view={...seen(90*(1-plan.tint)),show:plan.noon};
  if(plan.mode==='live'){const e=Math.max(0,plan.sun), {d,L}=path(e);ray(e,1,1,'');SKY.geo={ox,oy,sx:ox+d[0]*(L+gapOut),sy:oy+d[1]*(L+gapOut),R:small?11:16};}
  else{ray(90,plan.noon,plan.tint,'noon');ray(0,plan.dusk*1.0001,plan.tint,'sunset');}
  drawPerson(ctx,ox,oy,small?5:7,'#14171c');
  ctx.restore();
  const vr=small?w*.17:h*.21, vx=small?w*.25:w*.82, vy=small?h*.17:h*.31;
  if(view.show>0){ctx.globalAlpha=view.show;skyView(ctx,vx,vy,vr,view.e,view.dusk,view.col);ctx.globalAlpha=1;}
  if(st.labels){text(ctx,'you',ox+(small?10:14),oy-(small?6:9),{size,weight:700,color:'#f8fafc'});
   if(view.show>.5)text(ctx,'what you see',vx,vy+vr+(small?14:20),{align:'center',size,weight:700,color:'#f8fafc'});}
  return;
 }
 // The sky: a landscape with the Sun at the upper left and you on the ground; on the Moon, with no air, the sky is
 // black and the ground grey.
 const air=plan.air??1, edge=plan.mode==='thumb', wx=edge?0:w*.03, wy=edge?0:h*.04, ww=edge?w:w*.94, wh=edge?h:h*.9, sunF=[small?.16:.1,.2], R=small?14:20;
 const sx=wx+ww*sunF[0], sy=wy+wh*sunF[1], youF=small?.66:.62, px=wx+ww*youF, ground=skyNear(wy,wh)(youF), eyeY=ground-(small?14:20), skyLow=wy+wh*.76;
 const scatter=plan.mode==='scatter'||plan.mode==='thumb';
 // Sunlight fills the whole sky, drawn as parallel rays from the Sun's direction. All along each ray the air bounces
 // a little blue off in every direction, drawn as small blue rings growing out of the rays; the hills hide both.
 const ang=Math.atan2(eyeY-sy,px-sx), dir=[Math.cos(ang),Math.sin(ang)], nrm=[-dir[1],dir[0]], span=Math.hypot(ww,wh);
 const rays=[];for(let k=0;k<9;k++){const o=(k/8-.4)*span*.75;rays.push([sx+nrm[0]*o,sy+nrm[1]*o]);}
 const inside=([x,y])=>x>wx+8&&x<wx+ww-8&&y>wy+8&&y<skyLow-h*.06;
 const spots=SKY_DOTS.map(([u,v,z],i)=>{const [x0,y0]=rays[i%9], s=(u-.5)*span;return [x0+dir[0]*s,y0+dir[1]*s,z];}).filter(inside).slice(0,24);
 // Places on the rays that your eye sees in nine directions fanned evenly across the sky, from low on the left to low
 // on the right: where each sight line meets a ray at about the middle distance. They get rings too.
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0], from=[];
 for(let i=0;i<9;i++){const th=-2.85+2.55*i/8, look=[Math.cos(th),Math.sin(th)], want=wh*(small?.36:.42);let best=null;
  for(const [x0,y0] of rays){const den=cross(look,dir);if(Math.abs(den)<1e-6)continue;const t=cross([x0-px,y0-eyeY],dir)/den, q=[px+look[0]*t,eyeY+look[1]*t];
   if(t>0&&inside(q)&&q[1]<skyLow-h*.12&&(!best||Math.abs(t-want)<Math.abs(best[2]-want)))best=[q[0],q[1],t];}
  if(best){from.push(best);spots.push([best[0],best[1],SKY_DOTS[i][2]]);}}
 const beams=()=>{
  for(const [x0,y0] of rays){
   trace(ctx,[[x0-dir[0]*span,y0-dir[1]*span],[x0+dir[0]*span,y0+dir[1]*span]]);ctx.strokeStyle='rgba(255,250,230,.55)';ctx.lineWidth=small?1.6:2.4;ctx.stroke();}
  for(const [x,y,z] of spots){const age=(T*.45+z)%1, r=age*(small?9:14);
   ctx.beginPath();ctx.arc(x,y,Math.max(.5,r),0,TAU);ctx.strokeStyle=`rgba(29,78,216,${.85*(1-age)})`;ctx.lineWidth=1.6;ctx.stroke();}};
 ctx.save();ctx.beginPath();ctx.roundRect(wx,wy,ww,wh,edge?0:16);ctx.clip();
 skyLand(ctx,wx,wy,ww,wh,{air,sun:sunF,sunR:R,behind:scatter?beams:null});
 if(scatter){
  // Dashed lines to your eye from those places, fanned around the sky: bounced blue arrives from every part of it.
  if(plan.eye>0)from.forEach(([qx,qy],i)=>{const show=clamp(plan.eye*9-i);if(show<=0)return;
   const ex=qx+(px-qx)*show, ey=qy+(eyeY-qy)*show;
   ctx.setLineDash([4,5]);trace(ctx,[[qx,qy],[ex,ey]]);ctx.strokeStyle='rgba(30,64,175,.85)';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);});
  if(st.labels){pill(ctx,'sunlight',sx+R+(small?36:60),sy-(small?14:18),{size,weight:700,color:ink});
   if(plan.eye>.95)pill(ctx,'bounced blue',px+(small?12:18),ground+(small?16:24),{size,weight:700,color:blue});}
 }
 ctx.restore();
 drawPerson(ctx,px,ground,small?5:7,'#14171c');
 if(st.labels){text(ctx,'you',px+(small?10:14),ground-(small?16:22),{size,weight:700,color:'#14171c'});
  if(plan.mode==='air')text(ctx,air<.5?'no air, like the Moon':'with air',wx+16,wy+(small?16:20),{size,weight:700,color:'rgba(248,250,252,.92)'});}
}

// Attention, told as the story behind chatbots. A chatbot guesses the next word; the clue it needs ("France") is five
// words back; an old one-at-a-time memory lets it fade, while attention looks straight back at every earlier word and
// gives the biggest share to the one that answers what the guess needs ("which language?"). Practice sentences show
// where that match comes from. Built from attention alone, every word is worked on at once; stacked many times, that
// is the Transformer, the T in GPT. Each chapter has a fixed plan; after playback the viewer turns attention down and
// up. Shares are the exact softmax of hand-made scores (Physics.lookBack); the guesses come from a toy rule
// (Physics.lookGuess).
const ATTN={mode:'',strength:1};
function lookPlan(st){
 const c=st.chapters?.[st.stage], lines=c?.lines||[], c0=c?.start||0, at=i=>lines[i]?lines[i].start-c0:3+4*i, t=Math.max(0,st.since??0);
 // Thumbnails, and the stage before playback starts, show the whole sentence with its lines.
 if(st.since===undefined||(st.stage===0&&!st.playing&&!st.live&&(st.since??0)<.05))return {mode:'attend',typed:9,blank:1,arcs:1,strength:1,guess:1,clue:1};
 if(st.live)return {mode:'live',typed:9,arcs:1,strength:clamp(st.mass),guess:1,clue:1};
 // 1: the sentence types itself; the model guesses; with the second sentence it adds "French" and guesses again.
 if(st.stage===0){const typed=Math.min(9,Math.floor(t/.38)+1);return {mode:'type',typed,blank:smooth((t-3.6)/.4),guess:t<at(1)?smooth((t-3.9)/.6):1-smooth((t-at(1)-.6)/.5),fill:smooth((t-at(1)-.4)/.6),next:smooth((t-at(1)-1.1)/.5),strength:1};}
 // 2: the clue is marked; with the second sentence a memory reads the words one at a time, and the clue fades in it.
 if(st.stage===1)return {mode:'memory',typed:9,blank:1,clue:smooth((t-.3)/.6),mem:clamp((t-at(1)-.1)/4.2),guess:smooth((t-at(1)-4.4)/.6),strength:0};
 // 3: equal lines from the guess back to every earlier word; with the second sentence "speak fluent" is marked and
 // the guess asks which language; with the third the lines take their real shares, the clue's glows, and the guess
 // becomes clear.
 if(st.stage===2){const s=smooth((t-at(2)-.2)/1.4);return {mode:'attend',typed:9,blank:1,arcs:smooth((t-.3)/1.2),strength:s,ask:smooth((t-at(1))/.7),clue:s,answer:smooth((t-at(2)-1.2)/.6),guess:1};}
 // 4: how it knows: with the second sentence, sentences it practised on appear one by one; with the third, each
 // one's language is linked back to its country.
 if(st.stage===3)return {mode:'learn',typed:9,blank:1,arcs:1,strength:1,clue:1,guess:1-smooth(t/.6),examples:[0,1,2].map(i=>smooth((t-at(1)-.3-i*1.4)/.6)),links:smooth((t-at(2))/.8)};
 // 5: every word looks back at once; with the second sentence all the lines pulse together.
 if(st.stage===4)return {mode:'parallel',typed:9,blank:1,arcs:1,strength:1,clue:1,guess:1,web:smooth((t-.3)/1.2),pulse:t>=at(1)?t-at(1):-1};
 // 6: the web stacked in layers; with the second sentence the answer fills in.
 return {mode:'stack',typed:9,blank:1,arcs:1,strength:1,clue:1,guess:1,web:1,layers:smooth((t-.3)/1.6),fill:smooth((t-at(1))/.8)};
}
function drawAttention(ctx,w,h,spec,st){
 const accent=ACCENT[spec.accent]||ACCENT.blue, warm='#e07a2e', P=Physics, plan=lookPlan(st), ink='rgba(20,23,28,.85)';
 const words=P.lookWords, n=words.length, clue=P.lookClue, shares=P.lookBack(plan.strength??1), top1=Math.max(...shares);
 Object.assign(ATTN,{mode:plan.mode,strength:plan.strength??1});
 const guessRows=P.lookGuess(plan.mode==='memory'?0:plan.strength??1);
 const phone=w<520&&st.since!==undefined;
 // Sentences it practised on: the country and the language picked out, linked when link > 0.
 const example=([ws,ci,li],x,y,size,alpha,link)=>{if(alpha<=0)return;ctx.globalAlpha=alpha;
  const pos=[];let xx=x;ctx.font=`500 ${size}px ${FONT}`;const space=ctx.measureText(' ').width;
  ws.forEach((wd,i)=>{const key=i===ci||i===li;ctx.font=`${key?700:500} ${size}px ${FONT}`;const ww=ctx.measureText(wd).width;pos.push(xx+ww/2);
   text(ctx,wd,xx,y,{size,weight:key?700:500,color:key?warm:'rgba(20,23,28,.6)',content:true});xx+=ww+space;});
  if(link>0){const a=pos[li], b=pos[ci], top=y-size*.8;ctx.beginPath();ctx.moveTo(a,top);ctx.quadraticCurveTo((a+b)/2,top-size*.9-Math.abs(a-b)*.12,b,top);
   ctx.strokeStyle=rgba(warm,.85*link);ctx.lineWidth=Math.max(1.5,size*.13);ctx.lineCap='round';ctx.stroke();}
  ctx.globalAlpha=1;};
 const PRACTICE=[[['We','moved','to','Spain,','so','we','speak','Spanish.'],3,7],[['She','grew','up','in','Japan','and','speaks','Japanese.'],4,7],[['My','family','is','from','Brazil,','so','I','speak','Portuguese.'],4,8]];
 // The guess: the three likeliest next words, as bars.
 const guessBars=(x,y,size,alpha)=>{if(alpha<=0)return;ctx.globalAlpha=alpha;
  guessRows.forEach(([wd,v],i)=>{const yy=y+i*size*1.7, bw=v*size*9;
   text(ctx,wd,x,yy,{size,weight:i===0?700:500,color:i===0?ink:'rgba(20,23,28,.6)'});
   ctx.fillStyle=i===0?'rgba(20,23,28,.55)':'rgba(20,23,28,.18)';ctx.beginPath();ctx.roundRect(x+size*4.6,yy-size*.35,Math.max(2,bw),size*.7,size*.35);ctx.fill();});
  ctx.globalAlpha=1;};
 if(phone){
  // Phone: one row per word, bars for how much the guess looks back at each, and the guess at the bottom.
  const top=h*.17, rowH=Math.min(28,h*.56/(n+1)), xw=w*.34, bx=w*.4, bw=w*.46, fs=Math.min(15,rowH*.62);
  for(let j=0;j<n;j++){if(j>=plan.typed)continue;const y=top+j*rowH;
   if(plan.clue>0&&j===clue){ctx.globalAlpha=plan.clue;ctx.strokeStyle=warm;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(xw-fs*4.2,y-rowH*.42,fs*4.6,rowH*.84,6);ctx.stroke();ctx.globalAlpha=1;}
   if((plan.ask??0)>0&&j>=n-2){ctx.globalAlpha=plan.ask;ctx.strokeStyle='rgba(20,23,28,.55)';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(xw-fs*4.2,y-rowH*.42,fs*4.6,rowH*.84,6);ctx.stroke();ctx.globalAlpha=1;}
   text(ctx,words[j],xw,y,{align:'right',size:fs,weight:600,color:ink,content:true});
   const k=plan.mode==='memory'?0:(plan.arcs??0)*shares[j]/top1;
   if(k>0){const pulse=plan.pulse>=0?.75+.25*Math.sin(plan.pulse*6):1;ctx.fillStyle=j===clue&&plan.clue>0?rgba(warm,.85*pulse):rgba(accent,(.3+.5*k)*pulse);ctx.beginPath();ctx.roundRect(bx,y-rowH*.18,Math.max(2,k*bw),rowH*.36,4);ctx.fill();}}
  const by=top+n*rowH;
  if(plan.blank>0){ctx.globalAlpha=plan.blank;ctx.setLineDash([4,3]);ctx.strokeStyle='rgba(20,23,28,.4)';ctx.lineWidth=1.4;ctx.beginPath();ctx.roundRect(xw-fs*4.2,by-rowH*.42,fs*4.6,rowH*.84,6);ctx.stroke();ctx.setLineDash([]);
   text(ctx,(plan.fill??0)>.5?'French':'?',xw,by,{align:'right',size:fs,weight:700,color:(plan.fill??0)>.5?warm:'rgba(20,23,28,.35)',content:true});ctx.globalAlpha=1;}
  if(plan.mode==='memory'&&plan.mem>0){const j=Math.min(n-1,Math.floor(plan.mem*n)), y=top+j*rowH, mx=w*.86;
   ctx.fillStyle='#fff';ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1.2;ctx.beginPath();ctx.roundRect(mx-20,y-14,40,28,6);ctx.fill();ctx.stroke();
   for(let i=0;i<=j;i++){const keep=Math.pow(P.memoryFade,j-i+1);ctx.fillStyle=i===clue?rgba(warm,keep):rgba(accent,.7*keep);ctx.fillRect(mx-16+i*3.6,y-8,2.8,16);}
   if(st.labels)text(ctx,'memory',mx,y+24,{align:'center',size:10,weight:600});}
  if(st.labels&&(plan.ask??0)>.05){ctx.globalAlpha=plan.ask;pill(ctx,'which language?',bx,by,{size:11,weight:700,color:ink});ctx.globalAlpha=1;}
  if(st.labels&&(plan.answer??0)>.05){ctx.globalAlpha=plan.answer;pill(ctx,'French',bx+bw,top+(clue-.62)*rowH,{align:'right',size:11,weight:700,color:warm});ctx.globalAlpha=1;}
  if(plan.mode==='learn')PRACTICE.forEach((ex,i)=>example(ex,w*.08,by+rowH*1.5+i*rowH*1.15,Math.min(12,w/32),plan.examples[i],plan.links));
  if(st.labels){if(plan.mode==='parallel'&&plan.pulse>=0)pill(ctx,'all at once',bx,top-rowH*.9+rowH,{size:11,weight:700,color:accent});
   if(plan.mode==='stack'&&plan.layers>.5)pill(ctx,'Transformer',bx,top-rowH*.9+rowH,{size:11,weight:700,color:accent});}
  guessBars(w*.1,by+rowH*1.2,11,plan.guess??0);
  return;
 }
 // Wide screens (and thumbnails, scaled to fit): the sentence as a row of tiles with lines from the guess back to
 // every earlier word, thicker for a bigger share.
 const V=1240, k=Math.min(w/V,h/580);ctx.save();ctx.translate((w-V*k)/2,(h-580*k)/2);ctx.scale(k,k);
 const size=24, padX=14, gap=11, tileH=52, rowY=320;
 ctx.font=`600 ${size}px ${FONT}`;
 const widths=[...words.map(wd=>ctx.measureText(wd).width+2*padX), ctx.measureText('French').width+2*padX+8];
 let x=(V-widths.reduce((s,v)=>s+v,0)-gap*n)/2-60;
 const tiles=widths.map(tw=>{const t={x,w:tw,cx:x+tw/2};x+=tw+gap;return t;}), top=rowY-tileH/2, blank=tiles[n];
 const curve=(from,to,lift=.5)=>[[to.cx,top-2],[(to.cx+from.cx)/2,top-30-Math.abs(to.cx-from.cx)*lift],[from.cx,top-2]];
 const stroke=(c,width,col)=>{ctx.beginPath();ctx.moveTo(...c[0]);ctx.quadraticCurveTo(...c[1],...c[2]);ctx.strokeStyle=col;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();};
 // Every word looking back at the ones before it (the web), once per layer when stacked.
 const web=(alpha,dy)=>{for(let j=1;j<=n;j++)for(let i=0;i<j;i++){const c=curve(tiles[j],tiles[i],.35).map(([px,py])=>[px,py+dy]);stroke(c,1,`rgba(37,99,235,${alpha})`);}};
 const pulse=plan.pulse>=0?.7+.3*Math.sin(plan.pulse*5):1;
 if(plan.web>0){const layers=plan.layers??0;
  for(let L=2;L>=1;L--)if(layers>0)web(.06*layers*pulse,-L*34*layers);
  web(.12*plan.web*pulse,0);}
 // The guess looking back at each earlier word.
 if((plan.arcs??0)>0&&plan.mode!=='memory'){
  for(let j=0;j<n;j++){const sh=shares[j], c=curve({cx:blank.cx+blank.w*.3*(1-2*j/(n-1))},tiles[j]);
   const isClue=j===clue&&(plan.clue??0)>0;
   stroke(c,(1.5+26*sh)*(plan.arcs),isClue?rgba(warm,(.35+.6*Math.min(1,sh/.3))*plan.clue*pulse):rgba(accent,(.2+.55*Math.min(1,sh/.3))*plan.arcs*pulse));
   if(isClue&&plan.clue<1)stroke(c,(1.5+26*sh)*plan.arcs,rgba(accent,(.2+.55*Math.min(1,sh/.3))*(1-plan.clue)));}}
 // The tiles; the clue is outlined; the guess's tile is dashed until the answer fills it.
 tiles.forEach((t,j)=>{
  if(j<n&&j>=plan.typed)return;
  if(j===n){if(!(plan.blank>0))return;ctx.globalAlpha=plan.blank;}
  ctx.fillStyle='#fff';ctx.strokeStyle='rgba(20,23,28,.16)';ctx.lineWidth=1.2;
  if(j===n){ctx.setLineDash([5,4]);ctx.strokeStyle='rgba(20,23,28,.45)';}
  ctx.beginPath();ctx.roundRect(t.x,top,t.w,tileH,9);ctx.fill();ctx.stroke();ctx.setLineDash([]);
  if(j===clue&&(plan.clue??0)>0){ctx.globalAlpha=plan.clue;ctx.strokeStyle=warm;ctx.lineWidth=2.5;ctx.beginPath();ctx.roundRect(t.x-3,top-3,t.w+6,tileH+6,11);ctx.stroke();ctx.globalAlpha=1;}
  if(j<n&&j>=n-2&&(plan.ask??0)>0){ctx.globalAlpha=plan.ask;ctx.strokeStyle='rgba(20,23,28,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(t.x-3,top-3,t.w+6,tileH+6,11);ctx.stroke();ctx.globalAlpha=1;}
  if(j<n)text(ctx,words[j],t.cx,rowY,{align:'center',size,weight:600,color:ink,content:true});
  else{const filled=(plan.fill??0)>.5;text(ctx,filled?'French':'?',t.cx,rowY,{align:'center',size,weight:700,color:filled?warm:'rgba(20,23,28,.35)',content:true});ctx.globalAlpha=1;}
 });
 // Chapter 1: after "French" is added, the next guess waits.
 if((plan.next??0)>0){const t={x:blank.x+blank.w+gap,w:56};ctx.globalAlpha=plan.next;ctx.setLineDash([5,4]);ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1.2;ctx.fillStyle='#fff';
  ctx.beginPath();ctx.roundRect(t.x,top,t.w,tileH,9);ctx.fill();ctx.stroke();ctx.setLineDash([]);text(ctx,'?',t.x+t.w/2,rowY,{align:'center',size,weight:700,color:'rgba(20,23,28,.35)',content:true});ctx.globalAlpha=1;}
 // Chapter 2: a memory reads the words one at a time; each new word squeezes the older ones, and the clue fades.
 if(plan.mode==='memory'&&plan.mem>0){const pos=plan.mem*(n-.001), j=Math.floor(pos), mx=tiles[j].cx+(tiles[Math.min(n,j+1)].cx-tiles[j].cx)*smooth(pos-j), my=top+tileH+150;
  trace(ctx,[[mx,top+tileH+6],[mx,my-22]]);ctx.strokeStyle='rgba(20,23,28,.25)';ctx.lineWidth=1.2;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#fff';ctx.strokeStyle='rgba(20,23,28,.3)';ctx.lineWidth=1.4;ctx.beginPath();ctx.roundRect(mx-58,my-22,116,44,9);ctx.fill();ctx.stroke();
  for(let i=0;i<=j;i++){const keep=Math.pow(P.memoryFade,pos-i);ctx.fillStyle=i===clue?rgba(warm,Math.min(1,keep*1.1)):rgba(accent,.7*keep);ctx.fillRect(mx-50+i*11.4,my-13,8,26);}
  if(st.labels)text(ctx,'memory',mx,my+36,{align:'center',size:12,weight:600});}
 if(st.labels){
  if(plan.mode==='type'&&plan.blank>.5&&(plan.fill??0)<.5)pill(ctx,'next word?',blank.cx,top-22,{align:'center',size:13,weight:600,color:'rgba(20,23,28,.7)'});
  if(plan.mode==='memory'&&plan.clue>.5)pill(ctx,'the clue',tiles[clue].cx,top-24,{align:'center',size:13,weight:700,color:warm});
  if((plan.ask??0)>.05){const a=tiles[n-2].x, b=tiles[n-1].x+tiles[n-1].w, y=top+tileH+12;ctx.globalAlpha=plan.ask;
   trace(ctx,[[a,y-6],[a,y],[b,y],[b,y-6]]);ctx.strokeStyle='rgba(20,23,28,.45)';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.stroke();
   pill(ctx,'which language?',(a+b)/2,y+20,{align:'center',size:15,weight:700,color:ink});ctx.globalAlpha=1;}
  if((plan.answer??0)>.05){ctx.globalAlpha=plan.answer;pill(ctx,'French',tiles[clue].cx,top+tileH+28,{align:'center',size:15,weight:700,color:warm});ctx.globalAlpha=1;}
  if(plan.mode==='parallel'&&plan.pulse>=0)pill(ctx,'all at once',tiles[0].x,top-170,{size:13,weight:700,color:accent});
  if(plan.mode==='stack'&&plan.layers>.5)pill(ctx,'Transformer',tiles[0].x,top-200,{size:13,weight:700,color:accent});
 }
 if(plan.mode==='learn')PRACTICE.forEach((ex,i)=>example(ex,tiles[0].x,top+tileH+78+i*58,19,plan.examples[i],plan.links));
 guessBars(blank.x,top+tileH+36,15,plan.guess??0);
 ctx.restore();
}

// Intuition Lab: a small living world on the home page where the AI agents make the investigations, drawn as
// scientists in lab coats with an AI sparkle on the coat, each at the station of their role in the code. The
// coordinator, the program that runs the lab and is not an agent, is the room's machinery: pneumatic tubes that carry
// each piece of work to the next station, the machine that renders the frames, and the door where notes arrive. It
// follows the real run (labModel in app.js): the question arrives on the board; the researcher gathers sources; the
// scientist writes up the research; the designer sketches how the picture will show the idea; the writer writes the
// chapters on the board; the machine renders the frames; four reviewers (visual, blind viewer, beginner, accuracy)
// give their marks; a draft sent back is crumpled into the bin; a published guide drops into place on the wall, one
// frame per published investigation. Between runs they rest: a nap, tea, chess, doodling, a comic, the plants and the
// paper. When the schedule is off the lab is dark and only the cat stays. They notice a visitor arriving and react
// when clicked; a note sent from the page flies in as a paper plane to the notes board by the door. On a phone the
// view moves to where the work is. lab: {t, still, mode: closed|resting|working|done, phase: choose|research|record|
// design|write|render|review|revise|publish, since, question, rejected, reviews: [beginner, visual, accuracy, blind]
// each 0 or 1, wall, outcome, notes: [{status}], events: {arrive, note, poke: {who, at}}}. IntuitionLab.hit maps a point
// on the canvas to what is drawn there; who: 0 researcher, 1 writer, 2 scientist, 3 visual reviewer, 4 accuracy
// reviewer, 5 cat, 6 designer, 7 beginner reviewer, 8 blind viewer.
const LAB_SPOTS={choose:[[806,120]],research:[[350,90]],record:[[496,96]],design:[[660,84]],write:[[806,120]],revise:[[806,120]],
 render:[[962,80]],review:[[1024,40],[1064,40],[1104,40],[1202,48]],publish:[[1100,150]]};
const LAB_DROPS={door:1262,research:340,record:452,design:632,write:760,render:960,review:1110};
const LAB_FROM={choose:'door',research:'write',record:'research',design:'record',write:'design',render:'write',review:'render',revise:'review',publish:'review'};
let labPan=null, labXf=null, labHits=[];
function drawLab(ctx,w,h,lab={}){
 const {t=0,still=false,mode='resting',phase='',since=0,question='',rejected=0,reviews=[0,0,0,0],wall=0,outcome='',notes=[],events={}}=lab;
 const VW=1300, VH=320, phone=w/h<2.9, span=phone?560:VW, k=Math.abs(w/span-h/VH)<.02*h/VH?w/span:Math.min(w/span,h/VH);
 const working=mode==='working', open=mode!=='closed', resting=mode==='resting', T=still?5.6:t;
 const noteAge=events.note==null||still?Infinity:T-events.note, plane=noteAge<1.7?noteAge/1.7:-1;
 const aim=!phone?0:noteAge<6?740:!working?(mode==='done'?526:0):({research:130,record:250,design:400,render:700,review:740,publish:740}[phase]??526);
 labPan=still||labPan===null||!phone?aim:labPan+(aim-labPan)*.06;
 const ox=(w-span*k)/2, oy=h-VH*k;labXf={ox,oy,k,pan:labPan};labHits=[];
 ctx.save();ctx.translate(ox,oy);ctx.scale(k,k);ctx.translate(-labPan,0);
 ctx.beginPath();ctx.rect(labPan,0,span,VH);ctx.clip();
 const FL=296, bt=250, BASE=270, u=1.22, ink='#1f2937', glass='rgba(255,255,255,.72)', edge='rgba(31,41,55,.42)', wood='#a47c5b', top='#cdb08c', ai='#7c3aed';
 const at=p=>working&&phase===p, s=Math.max(0,since), busy=open&&!still;
 ctx.lineCap='round';ctx.lineJoin='round';
 const circ=(x,y,r,col)=>{ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=col;ctx.fill();};
 const box=(x,y,bw,bh,col,r=0)=>{ctx.beginPath();ctx.roundRect(x,y,bw,bh,r);ctx.fillStyle=col;ctx.fill();};
 const line=(pts,col,lw)=>{trace(ctx,pts);ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.stroke();};
 const tick=(x,y,r,col)=>{circ(x,y,r,col);line([[x-r*.45,y],[x-r*.1,y+r*.38],[x+r*.5,y-r*.38]],'#fff',Math.max(1.2,r*.3));};
 // The AI sparkle: a four-pointed star.
 const spark=(x,y,r,col,a=1)=>{if(a<=0)return;ctx.globalAlpha=a;ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.quadraticCurveTo(x,y,x,y+r);
  ctx.quadraticCurveTo(x,y,x-r,y);ctx.quadraticCurveTo(x,y,x,y-r);ctx.fillStyle=col;ctx.fill();ctx.globalAlpha=1;};
 // An agent: a white lab coat with the AI sparkle over a coloured shirt, sleeves reaching to the hands, a head with
 // hair of their own and goggles. face turns them (-1 left, 1 right, 0 to the viewer), bow bends the head forward,
 // walk swings the legs, sit puts the hips on a seat at that height, hop lifts them, phones and muffs cover the ears,
 // neck hangs the muffs around the neck.
 const person=(x,feet,{skin,hair,style=0,shirt,face=0,hands=[],bow=0,walk=null,phones=false,muffs=false,neck=false,sit=null,hop=0}={})=>{
  feet-=hop;const seat=sit===null?null:sit-hop, base=seat===null?feet:seat+15*u;
  if(seat===null){const spread=(walk===null?5:5+Math.sin(walk)*3.5)*u;
   for(const d of [-1,1]){line([[x+d*4*u,feet-18*u],[x+d*spread,feet-2.5]],'#4b5563',5*u);
    ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(x+d*spread+face*1.5*u,feet-2,4.2*u,2.1*u,0,0,TAU);ctx.fill();}}
  else for(const d of [-1,1]){const kx=face?x+face*14*u+d*1.6*u:x+d*7*u, ky=face?seat+1:seat+5*u;
   line([[x+d*3.5*u,seat],[kx,ky]],'#4b5563',5.2*u);line([[kx,ky],[kx,feet-2.5]],'#4b5563',5*u);
   ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(kx+face*2*u,feet-2,4.2*u,2.1*u,0,0,TAU);ctx.fill();}
  ctx.beginPath();ctx.moveTo(x-9*u,base-50*u);ctx.lineTo(x+9*u,base-50*u);ctx.lineTo(x+12.5*u,base-15*u);ctx.lineTo(x-12.5*u,base-15*u);ctx.closePath();
  ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='rgba(31,41,55,.32)';ctx.lineWidth=1.2;ctx.stroke();
  ctx.fillStyle=shirt;ctx.beginPath();ctx.moveTo(x-3.8*u,base-50*u);ctx.lineTo(x+3.8*u,base-50*u);ctx.lineTo(x,base-40*u);ctx.closePath();ctx.fill();
  line([[x,base-40*u],[x,base-16*u]],'rgba(31,41,55,.2)',1);
  spark(x+6*u,base-40*u,2.8*u,ai,.95);
  for(const [hx,hy] of hands){const sx=x+(hx<x?-8:8)*u, sy=base-46*u;
   line([[sx,sy],[hx,hy]],'rgba(31,41,55,.32)',6.6*u);line([[sx,sy],[hx,hy]],'#fff',5*u);circ(hx,hy,2.8*u,skin);}
  const hx0=x+face*(1.5+bow*5)*u, hy0=base-(59-bow*6)*u;
  if(neck){line([[hx0-7*u,hy0+9*u],[hx0+7*u,hy0+9*u]],'#f472b6',2.2*u);circ(hx0-7*u,hy0+9*u,3*u,'#f9a8d4');circ(hx0+7*u,hy0+9*u,3*u,'#f9a8d4');}
  if(style===2)box(hx0-9.6*u,hy0-6*u,19.2*u,17*u,hair,6*u);
  if(style===3)circ(hx0,hy0-1.5*u,11.6*u,hair);
  circ(hx0,hy0,8.6*u,skin);
  if(style<3){ctx.beginPath();ctx.arc(hx0,hy0-.8*u,9*u,Math.PI*1.04,Math.PI*1.96);ctx.fillStyle=hair;ctx.fill();}
  if(style===1)circ(hx0-face*3*u,hy0-10.5*u,4.3*u,hair);
  if(style===4){circ(hx0-7.2*u,hy0-1.5*u,3.2*u,hair);circ(hx0+7.2*u,hy0-1.5*u,3.2*u,hair);}
  if(phones){ctx.beginPath();ctx.arc(hx0,hy0-1*u,10.6*u,Math.PI*1.1,Math.PI*1.9);ctx.strokeStyle='#374151';ctx.lineWidth=1.8;ctx.stroke();
   box(hx0-11.6*u,hy0-3*u,4*u,6.5*u,'#374151',2);box(hx0+7.6*u,hy0-3*u,4*u,6.5*u,'#374151',2);}
  if(muffs){ctx.beginPath();ctx.arc(hx0,hy0-1*u,10.4*u,Math.PI*1.1,Math.PI*1.9);ctx.strokeStyle='#f472b6';ctx.lineWidth=2.2;ctx.stroke();
   circ(hx0-9.6*u,hy0+.5*u,3.6*u,'#f9a8d4');circ(hx0+9.6*u,hy0+.5*u,3.6*u,'#f9a8d4');}
  line([[hx0-8.6*u,hy0-1.2*u],[hx0+8.6*u,hy0-1.2*u]],'rgba(31,41,55,.6)',1.2);
  for(const d of [-3.5,3.5]){ctx.beginPath();ctx.arc(hx0+face*2*u+d*u,hy0-.8*u,3*u,0,TAU);ctx.fillStyle='rgba(191,219,254,.95)';ctx.fill();ctx.stroke();}
  ctx.beginPath();ctx.arc(hx0+face*2.4*u,hy0+3.4*u,2.1*u,.2*Math.PI,.8*Math.PI);ctx.strokeStyle='rgba(31,41,55,.55)';ctx.lineWidth=1.1;ctx.stroke();
  return [hx0,hy0];
 };
 // The lab's cat (not an agent): curled up asleep, or sitting with its tail swaying.
 const cat=(x,y,{sleep=false,dir=1,hop=0}={})=>{
  const fur='#e0913f', dark='#b8692a';y-=hop;
  if(sleep){ctx.fillStyle=fur;ctx.beginPath();ctx.ellipse(x,y-5,13,6.5,0,0,TAU);ctx.fill();circ(x-dir*9,y-7,5,fur);
   ctx.beginPath();ctx.moveTo(x-dir*12.5,y-10);ctx.lineTo(x-dir*11,y-15);ctx.lineTo(x-dir*7.5,y-11);ctx.closePath();ctx.fill();
   for(let j=0;j<3;j++)line([[x-4+j*4,y-10.5],[x-2.4+j*4,y-6]],dark,1.2);
   line([[x+dir*12,y-3],[x+dir*6,y+1],[x-dir*5,y+.5]],fur,3);line([[x-dir*11,y-7],[x-dir*9,y-7]],ink,1);
   labHits.push({kind:'person',who:5,x0:x-15,x1:x+15,y0:y-16,y1:y+2});return;}
  ctx.fillStyle=fur;ctx.beginPath();ctx.ellipse(x,y-8,7.5,8,0,0,TAU);ctx.fill();
  const hx=x+dir*2, hy=y-19;circ(hx,hy,5.6,fur);
  for(const e of [-1,1]){ctx.beginPath();ctx.moveTo(hx+e*5,hy-2);ctx.lineTo(hx+e*4,hy-8.5);ctx.lineTo(hx+e*1,hy-4.5);ctx.closePath();ctx.fill();}
  circ(hx-2,hy-.5,1,ink);circ(hx+2,hy-.5,1,ink);
  const sw=busy?Math.sin(T*2.2)*4:0;line([[x-dir*6,y-3],[x-dir*13,y-8+sw*.4],[x-dir*12+sw,y-18]],fur,2.6);
  for(let j=0;j<2;j++)line([[x-4+j*5,y-14],[x-3+j*5,y-10]],dark,1.1);box(x-5,y-2,4,2.5,fur,1);box(x+1,y-2,4,2.5,fur,1);
  labHits.push({kind:'person',who:5,x0:x-12,x1:x+12,y0:y-28,y1:y+2});
 };
 const bubble=(x,y,kind,a=1)=>{if(a<=0)return;ctx.globalAlpha=a;circ(x,y,7.5,'#fff');ctx.beginPath();ctx.arc(x,y,7.5,0,TAU);ctx.strokeStyle='rgba(31,41,55,.25)';ctx.lineWidth=1;ctx.stroke();
  if(kind==='!'){line([[x,y-3.8],[x,y+1.2]],'#e07a2e',2.1);circ(x,y+3.8,1.15,'#e07a2e');}
  else if(kind==='heart'){ctx.beginPath();ctx.moveTo(x,y+3.6);ctx.bezierCurveTo(x-6.2,y-1,x-2.6,y-5.6,x,y-2.2);ctx.bezierCurveTo(x+2.6,y-5.6,x+6.2,y-1,x,y+3.6);ctx.fillStyle='#ef4444';ctx.fill();}
  else if(kind==='tick'){line([[x-3.2,y],[x-.9,y+2.5],[x+3.3,y-2.7]],'#16a34a',1.9);}
  else spark(x,y,4.6,ai);
  ctx.globalAlpha=1;};
 const zzz=(x,y)=>{for(let j=0;j<3;j++){const q=still?j/3:(T*.4+j/3)%1;ctx.globalAlpha=Math.min(1,(1-q)*1.8)*.75;
  ctx.font=`700 ${7+q*6}px "Chalkboard SE","Comic Sans MS",cursive`;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#64748b';ctx.fillText('z',x+q*16,y-q*24);}ctx.globalAlpha=1;};
 const steam=(x,y,n=2)=>{if(!busy)return;for(let j=0;j<n;j++){const q=(T*.5+j/n)%1;ctx.globalAlpha=.5*(1-q);line([[x,y-q*14],[x+Math.sin(T*2+j*2+q*4)*2.5,y-q*14-5]],'#cbd5e1',1.6);}ctx.globalAlpha=1;};
 const sketch=(x,y,sw,sh,kind,col,lw=1)=>{const pts=[];
  for(let i=0;i<=18;i++){const q=i/18;pts.push(kind%4===0?[x+sw*(.12+.76*q),y+sh*(.55-.28*Math.sin(q*TAU))]:kind%4===1?[x+sw*(.12+.76*q),y+sh*(.8-2.4*q*(1-q))]:
   kind%4===2?[x+sw/2+sw*.3*Math.cos(q*TAU),y+sh/2+sh*.22*Math.sin(q*TAU)]:[x+sw*(.15+.7*q),y+sh*(.8-.5*Math.exp(-(((q-.5)/.18)**2)))]);}
  line(pts,col,lw);if(kind%4===2)circ(x+sw/2,y+sh/2,Math.max(1,sw*.06),col);};
 // How each agent reacts: noticing a visitor (everyone, a little apart), being clicked, or, for the accuracy reviewer by
 // the door, a note that has just landed.
 const react=i=>{if(still)return null;const n=events.arrive==null?-1:T-events.arrive-(i%9)*.1;if(n>=0&&n<2.6)return {q:n,kind:'!'};
  const p=events.poke&&events.poke.who===i?T-events.poke.at:-1;if(p>=0&&p<1.8)return {q:p,kind:i===5?'heart':'spark'};
  if(i===4&&noteAge>=1.6&&noteAge<3.4)return {q:noteAge-1.6,kind:'tick'};return null;};
 const hopOf=r=>r&&r.q<.36?Math.sin(r.q/.36*Math.PI)*5:0, fade=r=>r?Math.min(1,(1.5-r.q)*3):0;
 const slot=i=>[1242+(i%3)*17,64+Math.floor(i/3)*20];
 const pinned=notes.filter(n=>n.status!=='taken').slice(-6);
 const planeAt=q=>{const A=[labPan+span/2,VH+14], B=slot(Math.max(0,pinned.length-1)).map((v,j)=>v+(j?6:7)), C=[A[0]*.3+B[0]*.7,-30];
  return [(1-q)**2*A[0]+2*(1-q)*q*C[0]+q*q*B[0],(1-q)**2*A[1]+2*(1-q)*q*C[1]+q*q*B[1]];};
 const follow=x=>plane>=0?Math.sign(planeAt(plane)[0]-x)||1:null;
 // The room: a pale wall, a wooden floor, a window with the sky outside, three hanging lamps and a clock.
 ctx.fillStyle='#eef3f1';ctx.fillRect(0,0,VW,234);ctx.fillStyle='#e6eeeb';ctx.fillRect(0,184,VW,50);line([[0,184],[VW,184]],'rgba(255,255,255,.9)',1.5);
 ctx.fillStyle='#e9dfcf';ctx.fillRect(0,234,VW,VH-234);line([[0,234],[VW,234]],'rgba(120,90,60,.28)',1.5);
 for(let i=1;i<4;i++)line([[0,234+i*21],[VW,234+i*21]],'rgba(120,90,60,.07)',1);
 const clock=new Date(), hr=clock.getHours()+clock.getMinutes()/60, night=hr<6||hr>=20.5, dusk=!night&&(hr<7.5||hr>=18.5);
 const wx=40, wy=78, ww=116, wh=86, sky=ctx.createLinearGradient(0,wy,0,wy+wh);
 if(night){sky.addColorStop(0,'#1e2a4a');sky.addColorStop(1,'#3b4a7a');}else if(dusk){sky.addColorStop(0,'#9db4e6');sky.addColorStop(1,'#f7c19a');}else{sky.addColorStop(0,'#a8d8f7');sky.addColorStop(1,'#e3f3fd');}
 ctx.fillStyle=sky;ctx.fillRect(wx,wy,ww,wh);
 if(night){for(let i=0;i<10;i++)circ(wx+8+hash(i*3.1)*(ww-16),wy+6+hash(i*5.7)*wh*.55,.8+hash(i)*.8,`rgba(255,255,255,${.55+.45*Math.sin(T*1.3+i)})`);
  circ(wx+ww-30,wy+22,9,'#f8fafc');circ(wx+ww-26,wy+19,8,'#26345c');}
 else{circ(wx+ww-30,dusk?wy+wh-20:wy+22,dusk?11:9,dusk?'#fb923c':'#fde68a');
  const cx=wx+((T*3)%(ww+40))-20;ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.ellipse(cx,wy+36,14,5,0,0,TAU);ctx.ellipse(cx+8,wy+32,9,5,0,0,TAU);ctx.fill();}
 ctx.fillStyle=night?'#1a2440':dusk?'#7d8f7a':'#9cc59a';ctx.beginPath();ctx.moveTo(wx,wy+wh);ctx.quadraticCurveTo(wx+30,wy+wh-20,wx+60,wy+wh-8);
 ctx.quadraticCurveTo(wx+90,wy+wh-24,wx+ww,wy+wh-10);ctx.lineTo(wx+ww,wy+wh);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#9a6b45';ctx.lineWidth=5;ctx.strokeRect(wx,wy,ww,wh);line([[wx+ww/2,wy],[wx+ww/2,wy+wh]],'#9a6b45',3);line([[wx,wy+wh/2],[wx+ww,wy+wh/2]],'#9a6b45',3);
 box(wx-8,wy+wh+2,ww+16,5,'#9a6b45',2);line([[wx-14,wy-9],[wx+ww+14,wy-9]],'#6b4a2f',2.5);
 for(const [cx2,dir] of [[wx-8,1],[wx+ww+8,-1]]){ctx.fillStyle='rgba(224,122,46,.5)';ctx.beginPath();ctx.moveTo(cx2,wy-9);ctx.lineTo(cx2+dir*20,wy-9);
  ctx.quadraticCurveTo(cx2+dir*9,wy+wh*.5,cx2+dir*14,wy+wh+4);ctx.lineTo(cx2,wy+wh+4);ctx.closePath();ctx.fill();}
 box(126,wy+wh-8,14,10,'#c2703d',2);for(let j=0;j<4;j++){ctx.fillStyle='#4f9a6a';ctx.beginPath();ctx.ellipse(129+j*3,wy+wh-12-j%2*3,3,7,(j-1.5)*.5,0,TAU);ctx.fill();}
 const lampsOn=working||mode==='done';
 for(const lx of [486,806,1068]){
  if(lampsOn){const g=ctx.createLinearGradient(0,22,0,FL);g.addColorStop(0,'rgba(255,224,160,.3)');g.addColorStop(1,'rgba(255,224,160,0)');
   ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(lx-9,22);ctx.lineTo(lx+9,22);ctx.lineTo(lx+120,FL);ctx.lineTo(lx-120,FL);ctx.closePath();ctx.fill();}
  line([[lx,0],[lx,12]],'#4b5563',1.4);ctx.fillStyle='#374151';ctx.beginPath();ctx.moveTo(lx-5,12);ctx.lineTo(lx+5,12);ctx.lineTo(lx+11,22);ctx.lineTo(lx-11,22);ctx.closePath();ctx.fill();
  circ(lx,22.5,2.6,lampsOn?'#fde68a':'#d1d5db');}
 if(working)for(const [x,r] of LAB_SPOTS[phase]||[]){const a=.28+.06*Math.sin(T*2), g=ctx.createLinearGradient(0,0,0,FL);
  g.addColorStop(0,`rgba(255,214,120,${a})`);g.addColorStop(1,`rgba(255,214,120,${a*.4})`);
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x-r*.18,0);ctx.lineTo(x+r*.18,0);ctx.lineTo(x+r,FL);ctx.lineTo(x-r,FL);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.ellipse(x,FL-1,r*.95,7,0,0,TAU);ctx.fillStyle=`rgba(255,200,90,${a})`;ctx.fill();}
 const hrs=clock.getHours()%12+clock.getMinutes()/60, mins=clock.getMinutes()+clock.getSeconds()/60;
 circ(1186,104,13,'#fff');ctx.beginPath();ctx.arc(1186,104,13,0,TAU);ctx.strokeStyle='#4b5563';ctx.lineWidth=2;ctx.stroke();
 for(let i=0;i<12;i++){const a=i/12*TAU;line([[1186+Math.sin(a)*10.4,104-Math.cos(a)*10.4],[1186+Math.sin(a)*11.6,104-Math.cos(a)*11.6]],'rgba(31,41,55,.5)',1);}
 line([[1186,104],[1186+Math.sin(hrs/12*TAU)*6.5,104-Math.cos(hrs/12*TAU)*6.5]],ink,1.8);line([[1186,104],[1186+Math.sin(mins/60*TAU)*9.6,104-Math.cos(mins/60*TAU)*9.6]],ink,1.2);
 // The coordinator's tubes: a glass pipe along the ceiling with a drop at every station. As each phase begins, a
 // capsule carries the work from the last station to the next; at publication it carries the new guide to the wall.
 line([[322,44],[1276,44]],'#b8c2c8',7);line([[322,42.5],[1276,42.5]],'rgba(255,255,255,.6)',1.6);
 for(const x of Object.values(LAB_DROPS)){line([[x,44],[x,62]],'#b8c2c8',6);ctx.fillStyle='#9aa6ad';ctx.beginPath();ctx.moveTo(x-7,62);ctx.lineTo(x+7,62);ctx.lineTo(x+4,68);ctx.lineTo(x-4,68);ctx.closePath();ctx.fill();}
 labHits.push({kind:'machine',x0:322,x1:1276,y0:34,y1:70});
 const hanging=at('publish'), count=wall+(hanging?1:0), shownWall=Math.min(17,count), first=Math.max(0,count-17), newSlot=400+(shownWall-1)*30;
 const target=phase==='publish'?newSlot+12:LAB_DROPS[{choose:'write',revise:'write'}[phase]||phase], source=LAB_DROPS[LAB_FROM[phase]];
 if(working&&busy&&target!=null&&source!=null&&s<1.25){const q=smooth(s/1.05), cx=source+(target-source)*q, cy=44+(s>1.05?(s-1.05)/.2*18:0);
  box(cx-8,cy-4,16,8,'#f59e0b',4);box(cx-2,cy-4,4,8,'rgba(255,255,255,.65)',1);}
 // The wall of investigations: one frame for every published guide; a new one drops into place from the tube.
 for(let i=0;i<shownWall;i++){const x=400+i*30, y=84, last=i===shownWall-1, drop=hanging&&last?smooth((s-1.1)/.7):1;
  if(hanging&&last&&s<1.1)continue;const fy=44+(y-44)*drop;
  if(last&&(hanging||mode==='done'&&outcome==='published')){const g=ctx.createRadialGradient(x+12,fy+10,1,x+12,fy+10,22);g.addColorStop(0,'rgba(253,224,71,.55)');g.addColorStop(1,'rgba(253,224,71,0)');ctx.fillStyle=g;ctx.fillRect(x-12,fy-12,48,44);}
  box(x,fy,24,20,'#9a6b45',2);box(x+2,fy+2,20,16,'#fffaf0',1);sketch(x+2,fy+2,20,16,first+i,['#2563eb','#d97706','#0e9f7a','#7c3aed'][(first+i)%4],1);
  if(!(hanging&&last))labHits.push({kind:'frame',index:first+i,x0:x,x1:x+24,y0:y,y1:y+20});}
 // The notes board by the door, where the owner's guidance notes are pinned, and the door itself.
 box(1236,58,60,62,'#9a6b45',3);box(1239,61,54,56,'#d8b98f',2);labHits.push({kind:'notes',x0:1236,x1:1296,y0:58,y1:120});
 pinned.forEach((n,i)=>{if(plane>=0&&i===pinned.length-1&&n.status==='new')return;const [x,y]=slot(i);
  ctx.globalAlpha=n.status==='applied'?.75:1;box(x,y,14,12,'#fde68a',1.5);for(let j=0;j<3;j++)line([[x+3,y+4.5+j*2.6],[x+11-j*2,y+4.5+j*2.6]],'rgba(120,90,40,.45)',.8);
  circ(x+7,y+1.4,1.5,'#ef4444');if(n.status==='applied')tick(x+12,y+10,3.6,'#16a34a');ctx.globalAlpha=1;
  if(n.status==='new'&&noteAge<3.4){const q=(noteAge-1.7)/1.7;for(let j=0;j<4;j++){const a=j/4*TAU+q;spark(x+7+Math.cos(a)*12*q,y+6+Math.sin(a)*12*q,2.4*(1-q),'#f59e0b');}}});
 box(1244,144,50,90,'#c8a27a',3);box(1250,152,38,30,'rgba(255,255,255,.18)',2);box(1250,194,38,32,'rgba(255,255,255,.18)',2);
 box(1258,185,22,4,'#4b5563',1);circ(1252,204,2.4,'#6b4a2f');labHits.push({kind:'notes',x0:1244,x1:1294,y0:144,y1:234});
 // Research: shelves of books with a Newton's cradle on top; sources fly from the shelves to a growing pile.
 box(276,138,80,4,wood,1);box(276,138,5,132,wood);box(351,138,5,132,wood);
 [172,206,240,268].forEach((y,r)=>{box(276,y,80,3,wood);if(r===3)return;let x=283;
  for(let i=0;x<345;i++){const bw=Math.min(6+3*hash(i+r*7),349-x), bh=18+9*hash(i*3.7+r);if(bw<4)break;
   box(x,y-bh,bw,bh,['#5b8def','#e2a33c','#3fb58f','#d9634f','#9b7fe0','#7b8794'][(i*2+r)%6],1);x+=bw+1.5;}});
 line([[290,138],[290,118],[342,118],[342,138]],'#6b7280',1.6);
 const swing=open&&!still?.6*Math.sin(T*(working?2.6:1.2)):0;
 for(let i=0;i<5;i++){const px=303.6+i*6.2, a=i===0&&swing<0||i===4&&swing>0?swing:0, bx=px+16*Math.sin(a), by=118+16*Math.cos(a);
  line([[px,118],[bx,by]],'rgba(31,41,55,.4)',.8);circ(bx,by,3.1,'#9ca3af');circ(bx-1,by-1,1,'#f3f4f6');}
 const gathered=working?(phase==='research'?Math.min(6,Math.floor(s/1.6)):phase==='choose'?0:6):mode==='done'?6:0;
 for(let i=0;i<gathered;i++)box(386+(hash(i*2.1)-.5)*3,FL-4-i*2.6,20,2.4,i%2?'#fffaf0':'#f5efe2',.6);
 if(at('research')&&busy){const q=(s%1.6)/1.6, n=Math.floor(s/1.6), from=[286+hash(n)*58,146+hash(n*3.3)*110], to=[396,FL-6-gathered*2.6];
  const px=from[0]+(to[0]-from[0])*q, py=from[1]+(to[1]-from[1])*q-Math.sin(q*Math.PI)*34;
  ctx.save();ctx.translate(px,py);ctx.rotate(q*4);box(-6,-4,12,8,'#fffaf0',1);ctx.strokeStyle='rgba(31,41,55,.25)';ctx.lineWidth=.8;ctx.strokeRect(-6,-4,12,8);ctx.restore();}
 // The bench, where the scientist writes up the research, testing beside a bubbling burner.
 box(396,bt,190,5,top,1);box(402,bt+5,178,20,'#d9c3a3');line([[491,bt+8],[491,bt+22]],'rgba(120,90,60,.3)',1);
 box(398,bt-3,22,3,'#6b7280',1);line([[404,bt-3],[404,bt-56]],'#6b7280',2);line([[404,bt-30],[427,bt-30]],'#6b7280',1.6);
 box(421,bt-4,12,4,'#4b5563',1);box(424.5,bt-16,5,12,'#6b7280',1);
 if(open){const fh=(working?9:5)+1.6*Math.sin(T*13)+.8*Math.sin(T*29);
  for(const [s2,col] of [[1,'rgba(59,130,246,.7)'],[.55,'rgba(191,219,254,.95)']]){ctx.beginPath();ctx.moveTo(427,bt-16);
   ctx.quadraticCurveTo(427-4*s2,bt-16-fh*s2*.45,427,bt-16-fh*s2);ctx.quadraticCurveTo(427+4*s2,bt-16-fh*s2*.45,427,bt-16);ctx.fillStyle=col;ctx.fill();}}
 box(424,bt-62,6,14,glass,1);ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.strokeRect(424,bt-62,6,14);
 ctx.beginPath();ctx.arc(427,bt-40,10,0,TAU);ctx.fillStyle=glass;ctx.fill();ctx.save();ctx.clip();box(414,bt-42,26,14,'rgba(251,146,60,.8)');
 if(open)for(let i=0;i<4;i++){const q=(T*(working?1.1:.5)+hash(i*1.9))%1;circ(427+(hash(i*3.1)-.5)*12,bt-31-q*10,1.1+hash(i*4.7),'rgba(255,255,255,.85)');}
 ctx.restore();ctx.beginPath();ctx.arc(427,bt-40,10,0,TAU);ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.stroke();
 if(open)for(let i=0;i<3;i++){const q=(T*.4+i/3)%1, vx=427+q*12+Math.sin(T*1.3+i*2)*2.5, vy=bt-66-q*36, r=3+q*9, g=ctx.createRadialGradient(vx,vy,0,vx,vy,r);
  g.addColorStop(0,`rgba(148,163,184,${.5*(1-q)})`);g.addColorStop(1,'rgba(148,163,184,0)');ctx.fillStyle=g;ctx.fillRect(vx-r,vy-r,2*r,2*r);}
 const fx=462, cycle=at('record')?6:working?12:0, c6=cycle?T%cycle:0, lift=busy&&cycle?smooth((c6-.3)/.6)*(1-smooth((c6-3.7)/.6)):0, pour=busy&&cycle?smooth((c6-.9)/.5)*(1-smooth((c6-3.1)/.5)):0;
 const level=.38+(cycle?.3*smooth((c6-1.2)/2)-.3*smooth((c6-4)/2):0);
 const flask=()=>{ctx.beginPath();ctx.moveTo(fx-4,bt-36);ctx.lineTo(fx-4,bt-22);ctx.lineTo(fx-14,bt);ctx.lineTo(fx+14,bt);ctx.lineTo(fx+4,bt-22);ctx.lineTo(fx+4,bt-36);ctx.closePath();};
 flask();ctx.fillStyle=glass;ctx.fill();ctx.save();ctx.clip();box(fx-15,bt-22*level,30,22*level,'rgba(52,211,153,.78)');
 if(open)for(let i=0;i<3+Math.round(4*(level-.38)/.3);i++){const q=(T*.9+hash(i*1.7))%1;circ(fx+(hash(i*2.9)-.5)*16*(1-q*.6),bt-2-q*(22*level-3),1+hash(i*4.3),'rgba(255,255,255,.85)');}
 ctx.restore();flask();ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.stroke();
 const bk=[481-7*lift,bt-8-37*lift], tilt=-1.15*pour, lip=[bk[0]-6*Math.cos(tilt)+8*Math.sin(tilt),bk[1]-6*Math.sin(tilt)-8*Math.cos(tilt)];
 if(pour>.85)line([lip,[fx,bt-37]],'rgba(52,211,153,.85)',2);
 [['#93c5fd',534],['#c4b5fd',546],['#fca5a5',558],['#86efac',570]].forEach(([c,x],i)=>{box(x-3,bt-30,6,28,glass,2.5);box(x-2.4,bt-12-hash(i)*6,4.8,10+hash(i)*6,rgba(c,.88),2);
  ctx.beginPath();ctx.roundRect(x-3,bt-30,6,28,2.5);ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();});
 box(524,bt-14,56,3,wood,1);box(526,bt-14,3,14,wood);box(575,bt-14,3,14,wood);
 // The designer's drafting table: a tilted board where the storyboard is sketched, under a desk lamp.
 const thumbs=!open?0:resting?1:working?({choose:0,research:0,record:0,design:Math.min(4,Math.floor(s/2)+1)}[phase]??4):mode==='done'?4:0;
 ctx.save();ctx.translate(604,244);ctx.rotate(-.22);box(0,-12,64,22,'#e8dcc6',2);ctx.strokeStyle='rgba(120,90,60,.45)';ctx.lineWidth=1.2;ctx.strokeRect(0,-12,64,22);
 box(4,-10,56,18,'#fffdf7',1);for(let i=0;i<thumbs;i++){const f=at('design')&&i===thumbs-1?clamp((s-i*2)/1.2):1;ctx.globalAlpha=f;
  ctx.strokeStyle='rgba(31,41,55,.45)';ctx.lineWidth=.8;ctx.strokeRect(6+i*13.5,-8,11,9);sketch(6+i*13.5,-8,11,9,i,'#2563eb',.9);ctx.globalAlpha=1;}ctx.restore();
 line([[636,252],[636,BASE]],wood,4);ctx.fillStyle=wood;ctx.beginPath();ctx.ellipse(636,BASE,12,2.6,0,0,TAU);ctx.fill();
 line([[664,230],[672,200],[688,196]],'#4b5563',2.2);ctx.fillStyle='#4b5563';ctx.beginPath();ctx.moveTo(682,190);ctx.lineTo(696,198);ctx.lineTo(684,206);ctx.closePath();ctx.fill();
 if(open&&(at('design')||resting)){const g=ctx.createRadialGradient(676,214,2,676,214,40);g.addColorStop(0,`rgba(255,220,140,${at('design')?.4:.2})`);g.addColorStop(1,'rgba(255,220,140,0)');ctx.fillStyle=g;ctx.fillRect(636,174,80,80);}
 // The blackboard: the question arriving, the chapters the writer writes, and the guidance note in use.
 const bd={x:708,y:130,w:196,h:94};
 box(bd.x-6,bd.y-6,bd.w+12,bd.h+12,'#9a6b45',3);box(bd.x,bd.y,bd.w,bd.h,open?'#2f3e3a':'#28332f',1);box(bd.x-9,bd.y+bd.h+5,bd.w+18,4,'#9a6b45',1);
 box(bd.x+30,bd.y+bd.h+2,7,3,'#f8fafc',1);box(bd.x+44,bd.y+bd.h+2,6,3,'#fde68a',1);labHits.push({kind:'board',x0:bd.x-6,x1:bd.x+bd.w+6,y0:bd.y-6,y1:bd.y+bd.h+6});
 const taken=notes.find(n=>n.status==='taken'), chalk='rgba(255,255,255,.86)', textW=bd.w-22-(taken&&working?24:0), shown=open&&question&&k>.7;
 const reveal=at('choose')?clamp((s-1.3)/3):1;
 if(shown){ctx.font=`600 11px "Chalkboard SE","Comic Sans MS","Segoe Print",cursive`;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle=chalk;
  const words=question.split(/\s+/), lines=[''];for(const wd of words){const tryLine=(lines.at(-1)+' '+wd).trim();if(ctx.measureText(tryLine).width>textW&&lines.at(-1)){if(lines.length===3){lines[2]+='\u2026';break;}lines.push(wd);}else lines[lines.length-1]=tryLine;}
  const total=lines.join('').length;let left=Math.floor(total*reveal);
  lines.forEach((ln,i)=>{const part=ln.slice(0,Math.max(0,left));left-=ln.length;if(part)ctx.fillText(part,bd.x+11,bd.y+18+i*14);});}
 else if(open&&resting)sketch(bd.x+50,bd.y+16,100,34,0,'rgba(255,255,255,.32)',1.6);
 const blocks=!working?(mode==='done'?(outcome==='stopped'?2:4):0):({choose:0,research:0,record:0,design:0,write:Math.min(4,Math.floor(s/2.2)+1)}[phase]??4);
 const redo=at('revise')?clamp((s-1)/3):1;
 for(let i=0;i<blocks;i++){const px=bd.x+10+i*46, py=bd.y+66, f=at('write')&&i===blocks-1?clamp((s-i*2.2)/1.4):i===3&&at('revise')?redo:1;ctx.globalAlpha=f;
  line([[px,py],[px+24,py]],'rgba(255,255,255,.9)',2.4);
  for(let j=0;j<2;j++){const pts=[];for(let q=0;q<=10;q++)pts.push([px+q*3.8,py+9+j*7+Math.sin(q*1.7+i+j)*1.2]);line(pts,'rgba(255,255,255,.6)',1.1);}ctx.globalAlpha=1;}
 if(at('revise')&&s<1.2){ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(bd.x+146,bd.y+60,44,30);}
 if(mode==='done'){if(outcome==='published')line([[bd.x+bd.w-40,bd.y+58],[bd.x+bd.w-30,bd.y+70],[bd.x+bd.w-10,bd.y+42]],'rgba(134,239,172,.95)',3.4);
  else{ctx.font=`700 26px "Chalkboard SE","Comic Sans MS",cursive`;ctx.fillStyle='rgba(253,224,71,.9)';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText('?',bd.x+bd.w-24,bd.y+76);}}
 if(taken&&working){const fly=phase==='choose'&&!still?smooth(s/1.6):1, x=bd.x+bd.w-22+(slot(0)[0]-(bd.x+bd.w-22))*(1-fly), y=bd.y+4+(slot(0)[1]-(bd.y+4))*(1-fly)-Math.sin(fly*Math.PI)*24;
  box(x,y,14,12,'#fde68a',1.5);for(let j=0;j<3;j++)line([[x+3,y+4.5+j*2.6],[x+11-j*2,y+4.5+j*2.6]],'rgba(120,90,40,.45)',.8);box(x+4,y-1.5,6,3,'rgba(255,255,255,.6)',1);}
 // The render machine (the coordinator): it captures the frames in a browser on its own and prints them onto a strip.
 box(920,bt,84,5,top,1);box(924,bt+5,5,15,wood);box(995,bt+5,5,15,wood);
 box(952,bt-6,12,6,'#374151',2);box(926,194,64,52,'#1f2937',5);box(930,198,56,44,open?'#0b2a1f':'#111827',2);
 if(open&&at('render')){box(933,201,50,38,'#f7f2e8',2);ctx.save();ctx.beginPath();ctx.rect(933,201,50,38);ctx.clip();sketch(933,201,50,38,Math.floor(s/1.2)%4,'#2563eb',1.8);ctx.restore();
  if(busy){const fl=1-((s%1.2)/.25);if(fl>0){ctx.fillStyle=`rgba(255,255,255,${.85*fl})`;ctx.fillRect(930,198,56,44);}}}
 else if(open){const sc=[];for(let i=0;i<=40;i++)sc.push([932+52*i/40,220-Math.sin(i*.4-T*(working?3:.6))*9]);line(sc,'#4ade80',1.5);}
 circ(984,204,2.2,open?(at('render')&&Math.floor(T*4)%2?'#22c55e':'#86efac'):'#4b5563');
 box(988,bt-12,14,12,'#d1d5db',2);box(990,bt-10,10,2,'#6b7280',1);
 const strip=working?(phase==='render'?Math.min(1,s/4):['review','revise','publish'].includes(phase)?1:0):0;
 if(strip>0){const len=strip*34;ctx.fillStyle='#fffaf0';ctx.fillRect(990,bt-2,10,Math.min(len,40));
  for(let i=0;i*9<len-4;i++){ctx.strokeStyle='rgba(37,99,235,.55)';ctx.lineWidth=.8;ctx.strokeRect(991,bt-1+i*9,8,6);}}
 labHits.push({kind:'machine',x0:920,x1:1004,y0:190,y1:BASE});
 // The review wall screen, where the four reviewers inspect the rendered frames.
 box(1010,130,116,70,'#1f2937',5);box(1014,134,108,62,open&&(at('review')||at('revise')||at('publish')||mode==='done')?'#f7f2e8':'#141c26',3);
 if(open&&(at('review')||at('revise')||at('publish')||mode==='done'))for(let i=0;i<3;i++){ctx.strokeStyle='rgba(31,41,55,.35)';ctx.lineWidth=1;ctx.strokeRect(1020+i*34,146,30,24);sketch(1020+i*34,146,30,24,i,'#2563eb',1.3);}
 // The microscope table, for the accuracy review.
 box(1130,bt,60,5,top,1);box(1136,bt+5,5,15,wood);box(1180,bt+5,5,15,wood);
 box(1154,bt-5,24,5,'#374151',2);line([[1160,bt-4],[1161,bt-19],[1171,bt-24]],'#374151',4.5);line([[1156,bt-9],[1184,bt-9]],'#6b7280',2.4);
 line([[1170,bt-12],[1183,bt-25]],'#374151',5.5);line([[1183,bt-25],[1186,bt-28]],'#1f2937',7);line([[1170,bt-12],[1169,bt-10]],'#4b5563',3);
 line([[1168,bt-10.5],[1180,bt-10.5]],'rgba(147,197,253,.95)',1.4);circ(1161,bt-15,2.6,'#9ca3af');
 // Front furniture: the couch under the window, a floor lamp, the armchair, the chess table and stools, the designer's
 // stool, a beanbag, a potted plant, the chair by the door and the bin.
 ctx.fillStyle='#e4d4bc';ctx.beginPath();ctx.ellipse(104,FL-1,98,9,0,0,TAU);ctx.fill();
 box(24,230,152,42,'#5f8aa0',10);box(18,260,168,20,'#6f9bb1',6);line([[102,263],[102,278]],'rgba(255,255,255,.25)',1);
 box(28,278,5,14,'#4b5563',2);box(171,278,5,14,'#4b5563',2);box(40,248,30,14,'#f5efe2',6);
 line([[198,FL],[198,184]],'#4b5563',2);ctx.fillStyle='#4b5563';ctx.beginPath();ctx.ellipse(198,FL,9,2.5,0,0,TAU);ctx.fill();
 ctx.fillStyle=open&&!working?'#fde68a':'#e5e7eb';ctx.beginPath();ctx.moveTo(189,166);ctx.lineTo(207,166);ctx.lineTo(212,184);ctx.lineTo(184,184);ctx.closePath();ctx.fill();
 box(216,234,44,44,'#c27c5a',9);box(212,270,52,12,'#d08b68',5);box(218,282,4,12,'#6b4a2f',1);box(254,282,4,12,'#6b4a2f',1);
 ctx.fillStyle=wood;ctx.beginPath();ctx.ellipse(548,260,17,4,0,0,TAU);ctx.fill();line([[548,262],[548,FL-2]],'#6b4a2f',3);ctx.beginPath();ctx.ellipse(548,FL-1,9,2.4,0,0,TAU);ctx.fill();
 for(let i=0;i<6;i++)box(537+i*3.7,254.5,3.7,3.5,i%2?'#f5efe2':'#4b5563',.4);
 const move=Math.floor(T/7);for(let i=0;i<4;i++){const px=538+((i*5+move*(i%2?3:7))%20);circ(px,253,1.5,i<2?'#f8fafc':'#111827');}
 for(const sx of [522,574,688]){box(sx-8,278,16,4,'#6b4a2f',2);line([[sx,282],[sx,FL-2]],'#6b4a2f',2.4);}
 ctx.fillStyle='#8fb3c9';ctx.beginPath();ctx.ellipse(1040,FL-11,24,13,0,0,TAU);ctx.fill();ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.ellipse(1032,FL-16,10,5,-.3,0,TAU);ctx.fill();
 box(1118,FL-22,18,22,'#c2703d',3);for(let j=0;j<5;j++){ctx.fillStyle=j%2?'#3f8a5a':'#4f9a6a';ctx.beginPath();ctx.ellipse(1121+j*3,FL-30-(j%2)*6,4,11,(j-2)*.35,0,TAU);ctx.fill();}
 box(1206,278,18,4,'#6b4a2f',2);line([[1222,246],[1222,282]],'#6b4a2f',3);line([[1208,282],[1208,FL-2]],'#6b4a2f',2.2);line([[1220,282],[1220,FL-2]],'#6b4a2f',2.2);
 ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.moveTo(894,270);ctx.lineTo(914,270);ctx.lineTo(911,292);ctx.lineTo(897,292);ctx.closePath();ctx.fill();line([[893,270],[915,270]],'#6b7280',1.6);
 for(let i=0;i<Math.min(4,Math.max(0,rejected-(at('revise')&&busy&&s<1.2?1:0)));i++)circ(898+i*4.6,268-(i%2)*2.5,3.6,'#f5efe2');
 if(at('revise')&&busy&&s<1.2){const q=s/1.2;circ(884+(904-884)*q,214+(266-214)*q-Math.sin(q*Math.PI)*30,3.6,'#f5efe2');}
 // The agents.
 const thinking=i=>working&&{research:[0],record:[2],design:[6],write:[1],revise:[1],review:[3,4,7,8]}[phase]?.includes(i);
 const crown=(i,hx,hy)=>{if(!busy||!thinking(i))return;for(let j=0;j<3;j++){const q=(T*.8+j/3)%1, side=j%2?1:-1;spark(hx+side*(14+j*2),hy-8-q*16,2+1.6*Math.sin(q*Math.PI),ai,Math.sin(q*Math.PI)*.9);}};
 const tag=(i,hx,hy,r)=>{labHits.push({kind:'person',who:i,x0:hx-18,x1:hx+18,y0:hy-14,y1:FL});if(r)bubble(hx+12,hy-20,r.kind,fade(r));};
 if(open){
  // The researcher: gathers sources at the shelves; naps on the couch between runs.
  const r0=react(0), researcher={skin:'#8d5524',hair:'#2a1a12',style:3,shirt:'#34d399'};
  if(resting&&!(r0&&r0.q<2.4)){ctx.save();ctx.translate(126,262);ctx.rotate(-Math.PI/2);person(0,0,{...researcher,face:0,hands:[[-9*u,-37*u],[9*u,-37*u]]});ctx.restore();
   ctx.save();ctx.translate(86,260);ctx.rotate(-.2);box(-11,-8,22,15,'#2563eb',2);box(-10,-7,9.5,13,'#fffaf0',1);box(.5,-7,9.5,13,'#fffaf0',1);ctx.restore();
   zzz(50,240);labHits.push({kind:'person',who:0,x0:40,x1:132,y0:240,y1:280});}
  else if(resting){const [hx,hy]=person(72,FL,{...researcher,sit:270,face:0,hop:hopOf(r0),hands:[[60,260],[86,260]]});tag(0,hx,hy,r0);}
  else{const by=FL-50, flip=!busy?1:(T%(at('research')?1.1:3.2))/.8;
   const [hx,hy]=person(368,FL,{...researcher,face:r0?0:follow(368)??1,bow:r0?0:.3,hop:hopOf(r0),hands:[[359,by+5],[383,by+5]]});
   box(357,by-9,28,18,'#2563eb',2);box(358,by-8,13,16,'#fffaf0',1);box(371,by-8,13,16,'#fffaf0',1);
   for(let j=0;j<3;j++){line([[360,by-4+j*4],[369,by-4+j*4]],'rgba(31,41,55,.22)',.8);line([[373,by-4+j*4],[382,by-4+j*4]],'rgba(31,41,55,.22)',.8);}
   if(flip<1){const f=Math.cos(flip*Math.PI);ctx.beginPath();ctx.roundRect(371+Math.min(0,13*f),by-8,Math.abs(13*f)+.6,16,1);ctx.fillStyle='#fffdf7';ctx.fill();ctx.strokeStyle='rgba(31,41,55,.3)';ctx.lineWidth=.8;ctx.stroke();}
   circ(358,by+6,2.8*u,researcher.skin);circ(384,by+6,2.8*u,researcher.skin);crown(0,hx,hy);tag(0,hx,hy,r0);}
  // The writer: writes the chapters and narration on the board; has tea in the armchair between runs.
  const r1=react(1), writer={skin:'#f1c27d',hair:'#a0522d',style:1,shirt:'#fbbf24'};
  if(resting){const wave=r1&&r1.kind==='!'&&r1.q>.3&&r1.q<1.9, cup=[254,246+(busy&&!r1?Math.max(0,Math.sin(T*.7))*-6:0)];
   const [hx,hy]=person(238,FL,{...writer,sit:272,face:r1?0:follow(238)??1,hop:hopOf(r1),hands:[wave?[254,210+Math.sin(T*14)*3]:cup,[228,270]]});
   if(!wave){box(cup[0]-3,cup[1]-6,8,8,'#f8fafc',2);ctx.strokeStyle='rgba(31,41,55,.35)';ctx.lineWidth=1;ctx.strokeRect(cup[0]-3,cup[1]-6,8,8);steam(cup[0]+1,cup[1]-7);}
   tag(1,hx,hy,r1);}
  else{const writing=busy&&(at('write')||at('revise')&&redo<1), along=at('write')?Math.min(3,s/2.2):3, blockX=bd.x+10+Math.floor(along)*46;
   const sx=at('choose')?bd.x+46:at('write')||at('revise')?bd.x+44+along*46:mode==='done'?bd.x+30:bd.x+bd.w-4;
   const hand=writing?[blockX+12+Math.sin(T*6)*10,bd.y+76+Math.cos(T*5)*5]:at('choose')?[sx-6,FL-62]:[sx+(mode==='done'?13:-13),FL-46];
   const [hx,hy]=person(sx,FL,{...writer,face:r1?0:mode==='done'?1:-1,hop:hopOf(r1),walk:at('write')&&along<3&&busy?sx*.25:null,hands:[hand,[sx+12,FL-36]]});
   if(writing)for(let i=0;i<3;i++){const q=(T*1.7+hash(i*2.3))%1;circ(hand[0]+(hash(i*5.1)-.5)*5,hand[1]+q*20,1.1,`rgba(255,255,255,${.75*(1-q)})`);}
   crown(1,hx,hy);tag(1,hx,hy,r1);}
  // The scientist: writes up the research at the bench; plays chess between runs.
  const r2=react(2), scientist={skin:'#ffdbac',hair:'#d4a03c',style:2,shirt:'#f87171'};
  if(resting){const reach=busy&&!r2?smooth(((T%7)-5.2)/.5)*(1-smooth(((T%7)-6.3)/.4)):0;
   const [hx,hy]=person(522,FL,{...scientist,sit:278,face:r2?0:follow(522)??1,hop:hopOf(r2),hands:[[536+reach*8,260-reach*6],[532,272]]});tag(2,hx,hy,r2);}
  else{const [hx,hy]=person(496,FL,{...scientist,face:r2?0:follow(496)??-1,hop:hopOf(r2),hands:[[bk[0]+6,bk[1]+4],[509,FL-34]]});
   ctx.save();ctx.translate(...bk);ctx.rotate(tilt);box(-6,-8,12,16,glass,2);box(-5,0,10,7,'rgba(52,211,153,.78)',1);ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.strokeRect(-6,-8,12,16);ctx.restore();
   crown(2,hx,hy);tag(2,hx,hy,r2);}
  // The designer: sketches the storyboard at the drafting table; doodles in a sketchbook between runs.
  const r6=react(6), designer={skin:'#a16b47',hair:'#5b3a29',style:0,shirt:'#2dd4bf'};
  if(resting){const doodle=busy&&!r6?Math.sin(T*3)*3:0;
   const [hx,hy]=person(688,FL,{...designer,sit:278,face:r6?0:follow(688)??-1,bow:r6?0:.35,hop:hopOf(r6),hands:[[674+doodle,262],[682,266]]});
   box(664,258,20,13,'#fef3c7',1.5);ctx.strokeStyle='rgba(120,90,40,.5)';ctx.lineWidth=.8;ctx.strokeRect(664,258,20,13);sketch(666,259,16,10,2,'#d97706',.8);tag(6,hx,hy,r6);}
  else{const drawing=busy&&at('design'), reach=drawing?Math.min(3,s/2):2;
   const [hx,hy]=person(680,FL,{...designer,face:r6?0:follow(680)??-1,bow:r6?0:.3,hop:hopOf(r6),hands:[drawing?[612+reach*13+Math.sin(T*7)*3,236-reach*2.6]:[652,236],[668,244]]});
   crown(6,hx,hy);tag(6,hx,hy,r6);}
  // The visual reviewer: checks the frames on the wall screen with a magnifier; plays chess between runs.
  const r3=react(3), visual={skin:'#c68642',hair:'#1b130e',style:0,shirt:'#a78bfa'};
  if(resting){const think=busy&&!r3&&(T%9)<3;
   const [hx,hy]=person(574,FL,{...visual,sit:278,face:r3?0:follow(574)??-1,hop:hopOf(r3),hands:[think?[566,230]:[558,260],[566,272]]});tag(3,hx,hy,r3);}
  else{const inspecting=at('review'), mx=1046+Math.sin(T*1.5)*4, my=198+Math.cos(T*1.1)*3;
   const [hx,hy]=person(1024,FL,{...visual,face:r3?0:follow(1024)??1,hop:hopOf(r3),hands:inspecting?[[mx-6,my+8],[1012,FL-40]]:[[1012,FL-40],[1036,FL-40]]});
   if(inspecting){ctx.beginPath();ctx.arc(mx,my,7,0,TAU);ctx.fillStyle='rgba(191,219,254,.35)';ctx.fill();ctx.strokeStyle='#374151';ctx.lineWidth=2;ctx.stroke();line([[mx-5,my+5],[mx-6,my+8]],'#374151',2.4);}
   crown(3,hx,hy);tag(3,hx,hy,r3);}
  // The blind viewer: watches the frames with earmuffs on, so no words reach them; waters the plants between runs.
  const r8=react(8), blind={skin:'#f2d0b0',hair:'#3f3f46',style:2,shirt:'#fb923c'};
  if(resting){const pour=busy&&!r8?(T%8)<4:false;
   const [hx,hy]=person(1098,FL,{...blind,face:r8?0:follow(1098)??1,neck:true,hop:hopOf(r8),hands:[[1110,FL-50],[1090,FL-40]]});
   box(1106,FL-56,12,10,'#60a5fa',2);line([[1118,FL-52],[1124,FL-58]],'#60a5fa',2);
   if(pour)for(let j=0;j<3;j++){const q=(T*1.6+j/3)%1;circ(1125+q*2,FL-56+q*22,1.1,'rgba(96,165,250,.8)');}
   tag(8,hx,hy,r8);}
  else{const [hx,hy]=person(1064,FL,{...blind,face:r8?0:follow(1064)??1,muffs:true,hop:hopOf(r8),hands:[[1056,FL-30],[1072,FL-30]]});crown(8,hx,hy);tag(8,hx,hy,r8);}
  // The beginner reviewer: reads the guide on a tablet as a beginner would; reads a comic on the beanbag between runs.
  const r7=react(7), beginner={skin:'#e8b88a',hair:'#111827',style:4,shirt:'#f472b6'};
  if(resting){const [hx,hy]=person(1040,FL,{...beginner,sit:286,face:r7?0:follow(1040)??1,bow:r7?0:.3,hop:hopOf(r7),hands:[[1032,262],[1050,262]]});
   box(1030,252,22,15,'#facc15',2);box(1031,253,10,13,'#fef9c3',1);box(1042,253,9,13,'#fde68a',1);circ(1036,258,2,'#ef4444');circ(1046,260,2,'#3b82f6');tag(7,hx,hy,r7);}
  else{const reading=at('review');
   const [hx,hy]=person(1104,FL,{...beginner,face:r7?0:follow(1104)??-1,bow:r7?0:reading?.3:0,hop:hopOf(r7),hands:[[1094,FL-46],[1112,FL-46]]});
   box(1092,FL-58,22,15,'#1f2937',2);box(1094,FL-56,18,11,reading?'#f8fafc':'#cbd5e1',1);if(reading)for(let j=0;j<3;j++)line([[1096,FL-53+j*3],[1109-j*2,FL-53+j*3]],'rgba(31,41,55,.4)',.8);
   crown(7,hx,hy);tag(7,hx,hy,r7);}
  // The accuracy reviewer: checks the physics or the mathematics at the microscope; reads the paper by the door
  // between runs.
  const r4=react(4), reviewer={skin:'#e0ac69',hair:'#9ca3af',style:4,shirt:'#38bdf8'}, rvx=1202;
  if(resting){const turn=busy&&!r4?smooth(((T%9)-8.2)/.4):0;
   const [hx,hy]=person(1214,FL,{...reviewer,sit:278,face:r4?0:follow(1214)??-1,bow:r4?0:.25,hop:hopOf(r4),hands:[[1192,244],[1204,248]]});
   if(!(r4&&r4.q<2.4)){box(1182,228,26,24,'#f3f4f6',1);ctx.strokeStyle='rgba(31,41,55,.3)';ctx.lineWidth=.8;ctx.strokeRect(1182,228,26,24);
    for(let j=0;j<5;j++)line([[1185,233+j*4],[1196-(j%2)*3,233+j*4]],'rgba(31,41,55,.3)',.8);box(1198,232,7,7,'rgba(31,41,55,.18)',.5);
    if(turn>0){ctx.globalAlpha=1-turn;box(1195,228,13*(1-turn),24,'#fafafa',1);ctx.globalAlpha=1;}}
   tag(4,hx,hy,r4);}
  else{const c=T%(working?9:14), lw=at('review')?1:!busy?1:smooth(c/.6)*(1-smooth((c-(working?4.4:3.4))/.6)), look=lw>.5&&!r4, bow=at('review')&&!r4?.85+.15*Math.sin(T*2):r4?0:lw*.8;
   const [hx,hy]=person(rvx,FL,{...reviewer,face:r4?0:follow(rvx)??-1,bow,hop:hopOf(r4),hands:look?[[1174,bt-11],[1184,bt-6]]:[[rvx-14,FL-44],[rvx-6,FL-52]]});
   if(!look){box(rvx-24,FL-60,15,20,'#b08968',2);box(rvx-22.5,FL-57,12,16,'#fffdf7',1);box(rvx-19,FL-62,6,3,'#6b7280',1);
    for(let j=0;j<3;j++)line([[rvx-20.5,FL-52+j*4],[rvx-13,FL-52+j*4]],'rgba(31,41,55,.25)',.8);circ(rvx-14,FL-44,2.8*u,reviewer.skin);}
   crown(4,hx,hy);tag(4,hx,hy,r4);}
 }
 // The armrests in front of whoever sits on the couch and in the armchair.
 box(10,246,22,38,'#577f94',9);box(172,246,22,38,'#577f94',9);box(208,256,10,26,'#b06a4a',5);box(258,256,10,26,'#b06a4a',5);
 // The cat: asleep on the couch between runs and while the lab is closed, else near the work; it jumps at a note.
 const r5=react(5), chase=plane>=0&&plane>.2&&plane<.7?Math.sin((plane-.2)/.5*Math.PI)*12:0;
 if(!working&&mode!=='done'&&!r5&&chase<=0)cat(160,266,{sleep:true,dir:1});
 else{const cx=working?({choose:840,research:410,record:530,design:720,write:860,revise:860,render:960,review:1150,publish:1150}[phase]??860):mode==='done'?640:160, cy=working||mode==='done'?FL:266;
  cat(cx,cy,{dir:cx<labPan+span/2?1:-1,hop:Math.max(hopOf(r5),chase)});if(r5)bubble(cx+12,cy-36,r5.kind,fade(r5));}
 // The reviewers' marks: dots while they read, a grey tick once a review is saved, then green when the review passes or
 // orange when it sends the draft back.
 const marks=working?(phase==='review'?'reading':phase==='revise'&&s<4?'changes':phase==='publish'?'passed':''):mode==='done'?({published:'passed',draft:'changes'}[outcome]||''):'';
 if(marks&&open)[[1104,196],[1024,196],[1196,198],[1064,196]].forEach(([x,y],i)=>{
  if(marks==='reading'&&!reviews[i]){for(let d=0;d<3;d++)circ(x-5+d*5,y,1.6,`rgba(31,41,55,${.25+.5*(Math.floor(T*3)%3===d)})`);return;}
  if(marks==='passed')tick(x,y,6,'#16a34a');else if(marks==='changes'){circ(x,y,6,'#e07a2e');ctx.beginPath();ctx.arc(x,y,2.8,Math.PI*.2,Math.PI*1.7);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
   line([[x+2.6,y-2.4],[x+.6,y-1.4],[x+2.9,y]],'#fff',1.3);}else tick(x,y,6,'#9ca3af');});
 // A guidance note on its way in: a paper plane from the page to the notes board.
 if(plane>=0){const [px,py]=planeAt(plane), [qx,qy]=planeAt(Math.max(0,plane-.03)), a=Math.atan2(py-qy,px-qx);
  ctx.save();ctx.translate(px,py);ctx.rotate(a);ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-7,-5.5);ctx.lineTo(-3.5,0);ctx.lineTo(-7,5.5);ctx.closePath();
  ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='rgba(31,41,55,.45)';ctx.lineWidth=1;ctx.stroke();line([[9,0],[-3.5,0]],'rgba(31,41,55,.35)',.8);ctx.restore();}
 // Lighting: a cosy lamp between runs, dark when the schedule is off.
 if(resting){ctx.fillStyle='rgba(30,41,74,.13)';ctx.fillRect(labPan,0,span,VH);ctx.save();ctx.globalCompositeOperation='lighter';
  const g=ctx.createRadialGradient(198,184,4,198,184,150);g.addColorStop(0,'rgba(255,190,110,.24)');g.addColorStop(1,'rgba(255,190,110,0)');ctx.fillStyle=g;ctx.fillRect(40,20,330,VH);ctx.restore();}
 if(mode==='closed'){ctx.fillStyle='rgba(15,23,42,.36)';ctx.fillRect(labPan,0,span,VH);}
 ctx.restore();
}
// What the point (x, y), in CSS pixels on the canvas, falls on: an agent or the cat, a frame on the wall, the notes
// board or door, the coordinator's machinery, or the blackboard; the last drawn wins.
function labHit(x,y){
 if(!labXf)return null;const vx=(x-labXf.ox)/labXf.k+labXf.pan, vy=(y-labXf.oy)/labXf.k;
 for(let i=labHits.length-1;i>=0;i--){const hit=labHits[i];if(vx>=hit.x0&&vx<=hit.x1&&vy>=hit.y0&&vy<=hit.y1)return hit;}
 return null;
}

// Can consciousness be measured? (kind pci): a dark stage with glowing light. A head in profile with the brain seen
// through it; a brain whose patches glow as they answer a magnetic knock (Physics.pciAnswer), the glow a density field
// splatted onto a small buffer and drawn through one warm colour ramp, the knocked patch ringed; the knock's
// coil and the scalp's electrodes; the echo's on/off grid (Physics.pciRaster) and how far it shrinks when zipped
// (Physics.pciLZ); the measured scores of 200 measurements and of 43 unresponsive patients on one line (pciBench,
// pciPatients); a crowd of dots for linked and varied; an octopus and a chip the score is not tuned for.
const PZ={bg0:'#0b0f1c',bg1:'#05070d',line:'rgba(190,205,235,.34)',soft:'rgba(190,205,235,.14)',gold:'#ffc857',warm:'#ff8a5b',cool:'#5fd4e6',dim:'#56617a',green:'#7be08f',ink:'rgba(20,23,28,.88)'};
let pzBufs=[], pzSlot=0, pzMemo=null;
const pzData=()=>pzMemo||(pzMemo={nodes:Physics.pciNodes(),raster:{awake:Physics.pciRaster('awake'),sleep:Physics.pciRaster('sleep'),xenon:Physics.pciRaster('xenon')},
 lz:{awake:Physics.pciLZ(Physics.pciString('awake')),sleep:Physics.pciLZ(Physics.pciString('sleep'))},score:{awake:Physics.pciIndex('awake'),sleep:Physics.pciIndex('sleep')}});
const pzRnd=k=>{const s=Math.sin(k*127.1+311.7)*43758.5453;return s-Math.floor(s);};
// Brain units: u across from the front (0) to the back (1), v down from the top; the box is bw wide and bw*.72 tall.
const PZ_BRAIN=[[.05,.55],[.03,.38],[.1,.18],[.25,.06],[.45,.02],[.65,.04],[.83,.12],[.95,.28],[.98,.48],[.93,.64],[.8,.72],[.62,.7],[.5,.78],[.36,.8],[.22,.76],[.1,.68]];
const PZ_HEAD=[[.8,1.3],[.98,.98],[1.1,.56],[1.03,.14],[.76,-.15],[.4,-.21],[.1,-.11],[-.08,.14],[-.12,.4],[-.08,.5],[-.2,.67],[-.1,.74],[-.13,.82],[-.09,.9],[-.12,.98],[.05,1.05],[.24,1.08],[.3,1.3]];
function pzMap(B,u,v){return [B.x+u*B.w,B.y+v*B.w*.72];}
function pzSmoothPath(ctx,B,pts,closed){const P=pts.map(([u,v])=>pzMap(B,u,v)), n=P.length;ctx.beginPath();
 if(closed){const m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2], s=m(P[n-1],P[0]);ctx.moveTo(...s);for(let i=0;i<n;i++){const e=m(P[i],P[(i+1)%n]);ctx.quadraticCurveTo(P[i][0],P[i][1],e[0],e[1]);}ctx.closePath();}
 else{ctx.moveTo(...P[0]);for(let i=1;i<n-1;i++){const e=[(P[i][0]+P[i+1][0])/2,(P[i][1]+P[i+1][1])/2];ctx.quadraticCurveTo(P[i][0],P[i][1],e[0],e[1]);}ctx.lineTo(...P[n-1]);}}
// A patch's place on the stage: the toy cortex fitted inside the outline.
function pzNodeXY(B,n){return pzMap(B,.08+.84*n.u,.1+.8*n.v);}
function pzStage(ctx,w,h){const g=ctx.createRadialGradient(w*.5,h*.42,0,w*.5,h*.5,Math.max(w,h)*.75);g.addColorStop(0,PZ.bg0);g.addColorStop(1,PZ.bg1);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
// The brain's outline, its cerebellum (with folds) and stem, and faint folds on the cortex.
function pzBrain(ctx,B,a=1,lit=0){if(a<=0)return;ctx.save();ctx.globalAlpha=a;
 pzSmoothPath(ctx,B,PZ_BRAIN,true);const g=ctx.createRadialGradient(...pzMap(B,.45,.3),0,...pzMap(B,.5,.4),B.w*.6);g.addColorStop(0,'rgba(70,84,120,.32)');g.addColorStop(1,'rgba(30,38,60,.22)');ctx.fillStyle=g;ctx.fill();
 ctx.strokeStyle=PZ.line;ctx.lineWidth=1.6;ctx.stroke();
 ctx.save();pzSmoothPath(ctx,B,PZ_BRAIN,true);ctx.clip();ctx.strokeStyle='rgba(190,205,235,.2)';ctx.lineWidth=Math.max(1.2,B.w*.004);
 // Folds: short wavy grooves across the cortex, and the two deep ones (the central groove and the side groove).
 ctx.lineCap='round';ctx.lineJoin='round';for(let k=0;k<48;k++){let u=.06+.88*pzRnd(k+400), v=.06+.66*pzRnd(k+450), an=pzRnd(k+480)*TAU;ctx.beginPath();ctx.moveTo(...pzMap(B,u,v));for(let s2=0;s2<12;s2++){an+=(pzRnd(k*31+s2)-.5)*2.4;u+=Math.cos(an)*.018;v+=Math.sin(an)*.018/.72;ctx.lineTo(...pzMap(B,u,v));}ctx.stroke();}
 ctx.lineWidth=1.8;ctx.strokeStyle='rgba(190,205,235,.24)';for(const f of [[[.42,.03],[.47,.26],[.4,.5]],[[.18,.58],[.42,.5],[.68,.6]]]){ctx.beginPath();ctx.moveTo(...pzMap(B,...f[0]));ctx.quadraticCurveTo(...pzMap(B,...f[1]),...pzMap(B,...f[2]));ctx.stroke();}
 ctx.restore();
 const [sx,sy]=pzMap(B,.6,.74), [ex,ey]=pzMap(B,.57,1);ctx.strokeStyle=PZ.line;ctx.lineWidth=Math.max(6,B.w*.05);ctx.globalAlpha=a*.35;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey);ctx.stroke();ctx.globalAlpha=a;
 const [cx,cy]=pzMap(B,.8,.83);ctx.beginPath();ctx.ellipse(cx,cy,B.w*.14,B.w*.72*.1,-.1,0,TAU);ctx.fillStyle=`rgba(${Math.round(60+150*lit)},${Math.round(72+110*lit)},${Math.round(110+20*lit)},${.3+.3*lit})`;ctx.fill();ctx.strokeStyle=PZ.line;ctx.lineWidth=1.4;ctx.stroke();
 ctx.save();ctx.beginPath();ctx.ellipse(cx,cy,B.w*.14,B.w*.72*.1,-.1,0,TAU);ctx.clip();ctx.strokeStyle=PZ.soft;for(let k=-3;k<=3;k++){ctx.beginPath();ctx.ellipse(cx,cy+k*B.w*.018,B.w*.15,B.w*.02,-.1,Math.PI*1.05,Math.PI*1.95);ctx.stroke();}ctx.restore();
 ctx.restore();}
function pzHead(ctx,B,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;pzSmoothPath(ctx,B,PZ_HEAD,false);ctx.strokeStyle='rgba(215,225,245,.5)';ctx.lineWidth=2;ctx.lineCap='round';ctx.stroke();ctx.restore();}
// A pillow under the back of the head, so the head reads as lying in bed.
function pzPillow(ctx,B,a=1){if(a<=0)return;const [x0,y0]=pzMap(B,.55,1.02), [x1,y1]=pzMap(B,1.45,.95);ctx.save();ctx.globalAlpha=a*.6;ctx.strokeStyle='rgba(215,225,245,.4)';ctx.lineWidth=2;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(x0,y0);ctx.quadraticCurveTo((x0+x1)/2,y0+B.w*.12,x1,y1);ctx.quadraticCurveTo(x1+B.w*.06,y1-B.w*.2,x1-B.w*.05,y1-B.w*.32);ctx.stroke();ctx.restore();}
// The eye, its pupil moved up or down by look (-1 to 1).
function pzEye(ctx,B,a=1,look=0){if(a<=0)return;const [x,y]=pzMap(B,-.03,.53), r=B.w*.035;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(215,225,245,.7)';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x-r,y);ctx.quadraticCurveTo(x,y-r*1.1,x+r,y);ctx.quadraticCurveTo(x,y+r*1.1,x-r,y);ctx.stroke();
 ctx.fillStyle='rgba(215,225,245,.9)';ctx.beginPath();ctx.arc(x-r*.25,y+look*r*.42,r*.3,0,TAU);ctx.fill();ctx.restore();}
// Electrode discs along the top of the scalp.
const PZ_SCALP=[[-.05,.17],[.1,-.08],[.4,-.18],[.76,-.12],[1.0,.16],[1.07,.52]];
function pzElectrodes(ctx,B,a=1,lit=0){if(a<=0)return;const P=[];for(let k=0;k<13;k++){const f=k/12*(PZ_SCALP.length-1), i=Math.min(PZ_SCALP.length-2,Math.floor(f)), r=f-i, u=PZ_SCALP[i][0]+(PZ_SCALP[i+1][0]-PZ_SCALP[i][0])*r, v=PZ_SCALP[i][1]+(PZ_SCALP[i+1][1]-PZ_SCALP[i][1])*r;P.push(pzMap(B,u,v));}
 ctx.save();ctx.globalAlpha=a;for(const [x,y] of P){ctx.fillStyle=`rgba(${Math.round(150+105*lit)},${Math.round(170+60*lit)},${Math.round(200-80*lit)},.9)`;ctx.beginPath();ctx.arc(x,y,Math.max(2.5,B.w*.014),0,TAU);ctx.fill();}ctx.restore();}
// The figure-of-eight coil resting on the scalp above the front of the head, its handle rising from the join
// between its loops, flashing with each pulse.
const PZ_COIL=[.17,-.2];
function pzCoil(ctx,B,a=1,flash=0){if(a<=0)return;const [x,y]=pzMap(B,...PZ_COIL), r=B.w*.06;ctx.save();ctx.globalAlpha=a;
 if(flash>0){const g=ctx.createRadialGradient(x,y+r,0,x,y+r,r*3);g.addColorStop(0,`rgba(255,236,170,${.75*flash})`);g.addColorStop(1,'rgba(255,236,170,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y+r,r*3,0,TAU);ctx.fill();}
 const col=`rgba(${Math.round(200+55*flash)},${Math.round(190+40*flash)},150,.95)`;ctx.strokeStyle=col;ctx.lineWidth=3;for(const s of [-1,1]){ctx.beginPath();ctx.ellipse(x+s*r*.98,y,r,r*.45,0,0,TAU);ctx.stroke();}
 ctx.lineWidth=6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y-r*.3);ctx.lineTo(x,y-r*2.4);ctx.stroke();ctx.restore();}
// Each patch's answer at time ms (signed), for one state.
const pzAnswers=(state,ms)=>pzData().nodes.map((n,i)=>ms<0?0:Physics.pciAnswer(state,i,ms));
// The glow: how strongly every patch answers (either way), splatted onto a small grid over the brain and drawn through
// one warm ramp, ember red through gold to near white, clipped to the cortex and added onto the stage.
// Each glow drawn in a frame gets its own small buffer, since the browser may read a buffer only when it paints.
function pzGlow(ctx,B,vals,amp=1){const NX=72, NY=52;pzSlot=(pzSlot+1)%4;if(!pzBufs[pzSlot]){const c=document.createElement('canvas');c.width=NX;c.height=NY;pzBufs[pzSlot]=c;}
 const pzBuf=pzBufs[pzSlot], b=pzBuf.getContext('2d'), img=b.createImageData(NX,NY), N=pzData().nodes, sg=.05, inv=1/(2*sg*sg);
 const pts=N.map(n=>[.08+.84*n.u,(.1+.8*n.v)*.72]);
 for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const u=i/(NX-1), v=j/(NY-1)*.72;let m=0;
  for(let k=0;k<N.length;k++){const a=vals[k];if(!a)continue;const du=u-pts[k][0], dv=v-pts[k][1], d2=du*du+dv*dv;if(d2>.03)continue;m+=Math.exp(-d2*inv)*Math.max(0,Math.abs(a)-.15);}
  m*=amp;const p=smooth(m/1.2), hot=smooth((m-2.2)/1.2), o=(j*NX+i)*4;
  img.data[o]=255;img.data[o+1]=Math.min(255,60+165*p+30*hot);img.data[o+2]=Math.min(255,40+50*p*p+160*hot);img.data[o+3]=255*Math.min(1,p*.92);}
 b.putImageData(img,0,0);ctx.save();pzSmoothPath(ctx,B,PZ_BRAIN,true);ctx.clip();ctx.globalCompositeOperation='lighter';ctx.imageSmoothingEnabled=true;ctx.drawImage(pzBuf,B.x,B.y,B.w,B.w*.72);ctx.restore();}
// The knocked patch, marked by a small bright ring.
function pzKnock(ctx,B,a=1){if(a<=0)return;const [x,y]=pzNodeXY(B,pzData().nodes[Physics.pciK.knock]);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='#fff6d8';ctx.lineWidth=2;ctx.shadowColor='#fff6d8';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(x,y,Math.max(5,B.w*.025),0,TAU);ctx.stroke();ctx.restore();}
// The echo's on/off grid: one row per patch, one column per moment, drawn up to the moment shown, with a faint frame.
function pzRaster(ctx,x,y,W,H,R,upto,col,a=1){if(a<=0)return;const rows=R.length, cols=R[0].length, cw=W/cols, rh=H/rows;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='rgba(255,255,255,.04)';ctx.fillRect(x,y,W,H);
 ctx.fillStyle=col;for(let i=0;i<rows;i++)for(let k=0;k<Math.min(cols,upto);k++)if(R[i][k])ctx.fillRect(x+k*cw,y+i*rh,Math.max(1,cw-.4),Math.max(1,rh-.3));
 ctx.strokeStyle=PZ.soft;ctx.lineWidth=1;ctx.strokeRect(x,y,W,H);ctx.restore();}
// One knock every period seconds: the time since the last one, in milliseconds of the echo.
const pzEchoMs=(t,t0,period=5.5,rate=60)=>t<t0?-1:((t-t0)%period)*rate;
// The awake echo as seen: each patch at the strongest of its answers over the last 60 ms, so the spread leaves a short
// trail, and the knocked patch keeps a dimmer glow while the echo lasts.
const pzEcho=ms=>ms<0?pzData().nodes.map(()=>0):pzData().nodes.map((n,i)=>Math.max(...[0,30,60].map(d=>ms-d<0?0:Math.abs(Physics.pciAnswer('awake',i,ms-d))))*.9+(i===Physics.pciK.knock&&ms<330?.6+.9*Math.max(0,1-ms/80):0));
// A held, fully spread echo for chapters that sum up: each patch at the strongest of its answers at four moments a
// sixth of the echo apart, the moments drifting gently, so the whole cortex glows and keeps shifting.
const pzHeld=t=>{const m0=40+30*Math.sin(t*.7);return pzData().nodes.map((n,i)=>Math.max(...[0,90,180].map(d=>Math.abs(Physics.pciAnswer('awake',i,m0+d)))));};
// A score line from 0 to 0.7, with the 0.31 line (its label below the axis).
function pzAxis(ctx,x0,x1,y,a=1,cut=0,top=120){const X=v=>x0+(x1-x0)*v/.7;if(a<=0)return X;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=PZ.line;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();
 for(let k=0;k<=7;k++){ctx.beginPath();ctx.moveTo(X(k/10),y);ctx.lineTo(X(k/10),y+(k%7===0?7:4));ctx.stroke();}
 text(ctx,'0',X(0),y+18,{align:'center',size:11,weight:600,color:'rgba(200,210,230,.75)'});text(ctx,'0.7',X(.7),y+18,{align:'center',size:11,weight:600,color:'rgba(200,210,230,.75)'});
 if(cut>0){const xc=X(Physics.pciK.cut);ctx.globalAlpha=a*cut;ctx.shadowColor=PZ.gold;ctx.shadowBlur=10;ctx.strokeStyle=PZ.gold;ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(xc,y+6);ctx.lineTo(xc,y-top);ctx.stroke();}
 ctx.restore();return X;}
function pzDot(ctx,x,y,r,col,a=1,glow=0){if(a<=0)return;ctx.save();ctx.globalAlpha=a;if(glow>0){ctx.shadowColor=col;ctx.shadowBlur=8*glow;}ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function pzRing(ctx,x,y,r,col,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.restore();}
// The benchmark's 200 measurements as dots: [score, reported an experience, condition, key]. Dots at or below the
// line are drawn just left of it, so none sits on it.
const pzBenchDots=()=>Physics.pciBench.flatMap((g,gi)=>Array.from({length:g[1]},(_,j)=>[Physics.pciSpread(g[3],g[2],g[4],j,g[1]),g[5],g[0],gi*1000+j]));
function pzOctopus(ctx,x,y,s,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(215,225,245,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y-s*.35,s*.42,s*.5,0,Math.PI,0);ctx.lineTo(x+s*.42,y-s*.1);ctx.stroke();
 for(let k=0;k<6;k++){const x0=x-s*.38+k*s*.152;ctx.beginPath();ctx.moveTo(x0,y-s*.12);ctx.bezierCurveTo(x0+(k-2.5)*s*.08,y+s*.25,x0+(k-2.5)*s*.25,y+s*.35,x0+(k-2.5)*s*.18,y+s*.5);ctx.stroke();}
 ctx.beginPath();ctx.arc(x-s*.15,y-s*.38,s*.05,0,TAU);ctx.arc(x+s*.15,y-s*.38,s*.05,0,TAU);ctx.fillStyle='rgba(215,225,245,.7)';ctx.fill();ctx.restore();}
function pzChip(ctx,x,y,s,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(215,225,245,.7)';ctx.lineWidth=2;ctx.strokeRect(x-s*.4,y-s*.4,s*.8,s*.8);ctx.strokeRect(x-s*.2,y-s*.2,s*.4,s*.4);
 for(let k=0;k<4;k++){const o=-s*.3+k*s*.2;for(const [ax,ay,bx,by] of [[x+o,y-s*.4,x+o,y-s*.55],[x+o,y+s*.4,x+o,y+s*.55],[x-s*.4,y+o,x-s*.55,y+o],[x+s*.4,y+o,x+s*.55,y+o]]){ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();}}ctx.restore();}
// The brain's patches as dots joined to their neighbours, with pulses running along the links.
function pzNetwork(ctx,B,t,a=1,cols=null,beat=0){if(a<=0)return;const D=pzData(), P=D.nodes.map(n=>pzNodeXY(B,n));ctx.save();ctx.lineWidth=1.4;
 for(let i=0;i<48;i++)for(let j=i+1;j<48;j++){const d=Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1]);if(d>B.w*.16)continue;ctx.globalAlpha=a*.35;ctx.strokeStyle='rgba(190,215,255,1)';ctx.beginPath();ctx.moveTo(...P[i]);ctx.lineTo(...P[j]);ctx.stroke();
  const ph=(t*.6+pzRnd(i*48+j))%1;if((i+j)%5===0)pzDot(ctx,P[i][0]+(P[j][0]-P[i][0])*ph,P[i][1]+(P[j][1]-P[i][1])*ph,2,'#fff',a*.8);}
 ctx.restore();D.nodes.forEach((n,i)=>{const b=beat>0?.5+.5*Math.sin(t*(2+n.area*.45)+n.area):0, col=cols&&beat>.05?cols[n.area%cols.length]:'rgba(200,215,240,.85)';pzDot(ctx,P[i][0],P[i][1],Math.max(3,B.w*.017)*(1+.35*b*beat),col,a,beat*b);});}
const PZ_AREAS=[PZ.gold,PZ.cool,PZ.warm,'#b892ff',PZ.green,'#ff6fae','#9fd3ff','#ffe08a','#7cf0d0','#ffa94d','#c4b5fd','#f9a8d4'];
function drawPci(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||15)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||15)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 pzStage(ctx,w,h);
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const hw=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+10,h-size-6),{align:'center',size,weight:700,color:PZ.ink});};
 const D=pzData();
 // A brain box: the brain alone fits wb of the width and hb of the height, centred at (cx, cy).
 const brainBox=(cx,cy,wb,hb)=>{const bw=Math.min(w*wb,h*hb/.72);return {x:cx-bw/2,y:cy-bw*.72/2,w:bw};};
 // With the head round it: the head runs from -0.2 to 1.1 across and, with the coil, -0.5 to 1.3 down in brain units.
 const headBox=(cx,cy,wb,hb)=>{const bw=Math.min(w*wb/1.3,h*hb/(1.78*.72));return {x:cx-bw*.45,y:cy-bw*.72*.39,w:bw};};
 const pic=['bed','asked','tennis','busy','two','crowd','knock','awake','asleep','zip','line','dream','bedside','limits','open'][stage]||'open';
 // The poster: a glowing brain answering a knock, its echo spreading from the knocked patch, on a dark stage.
 if(preview){const B=brainBox(w*.5,h*.52,.62,.74);pzBrain(ctx,B,1);pzGlow(ctx,B,pzAnswers('awake',150),1.3);
  const [kx,ky]=pzNodeXY(B,D.nodes[0]);for(let k=1;k<=3;k++){ctx.save();ctx.globalAlpha=.5/k;ctx.strokeStyle=PZ.gold;ctx.lineWidth=2;ctx.beginPath();ctx.arc(kx,ky,B.w*.09*k,0,TAU);ctx.stroke();ctx.restore();}
  pzDot(ctx,kx,ky,Math.max(3,B.w*.016),'#fff6d8',1,2);return;}
 if(pic==='bed'){
  // A head in profile on a pillow, eyes open, beside a monitor's steady trace (first line); the brain inside dims and
  // brightens, unknown (second); the coil knocks at the front, and an echo spreads from there (third).
  const B=headBox(w*(small?.46:.42),h*.53,small?.78:.62,.8), a=smooth((t-.2)/1), s2=smooth((t-at(1)+.2)/1), s3=t>=at(2);
  pzPillow(ctx,B,a);pzHead(ctx,B,a);pzEye(ctx,B,a);pzBrain(ctx,B,a*(.35+.5*s2));
  if(s2>0&&!s3){const pulse=.5+.5*Math.sin(t*1.6);ctx.save();ctx.globalAlpha=s2*.35*pulse;const [gx,gy]=pzMap(B,.5,.38), g=ctx.createRadialGradient(gx,gy,0,gx,gy,B.w*.5);g.addColorStop(0,'rgba(160,180,255,.6)');g.addColorStop(1,'rgba(160,180,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(gx,gy,B.w*.5,0,TAU);ctx.fill();ctx.restore();}
  if(s3){const ms=pzEchoMs(t,at(2)+.4);pzCoil(ctx,B,smooth((t-at(2))/.6),ms>=0&&ms<40?1-ms/40:0);pzGlow(ctx,B,pzEcho(ms));pzKnock(ctx,B,smooth((t-at(2)-.3)/.5));}
  {const mw=small?Math.min(76,w*.2):Math.min(150,w*.16), mx=small?w-mw/2-12:w*.8, my=small?h*.16:h*.36, mh=mw*.62;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=PZ.line;ctx.lineWidth=1.6;ctx.strokeRect(mx-mw/2,my-mh/2,mw,mh);ctx.strokeStyle=PZ.green;ctx.lineWidth=2;ctx.beginPath();
   for(let k=0;k<=60;k++){const x=mx-mw/2+6+k*(mw-12)/60, ph=((k/60)*2+t*.8)%1, beat=ph>.45&&ph<.5?-mh*.32:ph>.5&&ph<.53?mh*.18:0;k?ctx.lineTo(x,my+beat):ctx.moveTo(x,my+beat);}ctx.stroke();ctx.restore();}
  const lx=w*(small?.42:.42), ly=small?h*.06:h*.08;
  if(a>.5&&t<at(1))words.push(['eyes open, no answer',lx,ly]);
  if(s2>.5&&!s3)words.push(['is anyone there?',lx,ly]);
  if(s3&&t>at(2)+.5)words.push(['knock, then listen',lx,ly]);
 }
 else if(pic==='asked'){
  // "Squeeze my hand": the head stays still (first line); 44 patients judged unaware, 18 of them lighting up as they
  // show faint awareness (second); a head whose pupil alone moves, up and down, with small arrows just above and
  // below the eye (third).
  const s2=t>=at(1)-.2, s3=t>=at(2)-.2;
  if(!s2||s3){const B=headBox(w*.5,h*.54,.6,.78), a=smooth((t-(s3?at(2)-.2:.2))/.8), look=s3?Math.sin((t-at(2))*2.2):0;pzHead(ctx,B,a);pzBrain(ctx,B,a*.45);pzEye(ctx,B,a,look);
   if(s3){const [ex,ey]=pzMap(B,-.03,.53), r=B.w*.035;ctx.save();ctx.globalAlpha=a*.85;ctx.strokeStyle=PZ.gold;ctx.lineWidth=2;ctx.lineCap='round';for(const s of [-1,1]){const y0=ey+s*r*1.25, y1=ey+s*r*2.1, on=.4+.6*Math.max(0,s*look);ctx.globalAlpha=a*.85*on;ctx.beginPath();ctx.moveTo(ex,y0);ctx.lineTo(ex,y1);ctx.moveTo(ex-4,y1-s*5);ctx.lineTo(ex,y1);ctx.lineTo(ex+4,y1-s*5);ctx.stroke();}ctx.restore();
    if(a>.5)words.push(['aware, moving only the eyes',w*.5,h*.08]);}
   else if(a>.5)words.push(['“squeeze my hand”',w*.5,h*.08]);}
  else{const tt=t-at(1)+.2, cols=11, gw=Math.min(w*.7,520), gx=w/2-gw/2, gy=h*.32, dx=gw/(cols-1), dy=Math.min(dx,h*.12), lit=smooth((tt-1.4)/1.6);
   const pick=new Set([...Array(44).keys()].sort((x,y)=>pzRnd(x+3)-pzRnd(y+3)).slice(0,18));
   for(let k=0;k<44;k++){const c=k%cols, r=Math.floor(k/cols), on=pick.has(k)?1:0;const x=gx+c*dx, y=gy+r*dy, a=smooth((tt-k*.02)/.6);
    pzDot(ctx,x,y,Math.max(4,dx*.18),on&&lit>0?PZ.gold:PZ.dim,a,on?lit:0);}
   words.push(['44 judged unaware',w/2,gy-34]);if(lit>.5)words.push(['18 showed faint awareness',w/2,gy+3*dy+44]);}
 }
 else if(pic==='tennis'){
  // Two brains side by side, a woman judged unaware and a healthy volunteer (first line); both light up at the top as
  // each imagines playing tennis (second); the same glow, a mind the body hid (third).
  const gap=small?0:w*.04, B1=brainBox(small?w*.5:w*.27+gap/2,small?h*.27:h*.5,small?.66:.4,small?.34:.5), B2=brainBox(small?w*.5:w*.73-gap/2,small?h*.7:h*.5,small?.66:.4,small?.34:.5);
  const a=smooth((t-.2)/.8), g=smooth((t-at(1)-.3)/1.2)*(.8+.2*Math.sin(t*3));
  for(const B of [B1,B2]){pzBrain(ctx,B,a);if(g>0){const vals=D.nodes.map(n=>{const d=Math.hypot(n.u-.42,n.v-.05);return d<.24?3.2*Math.exp(-d*d/.01):0;});pzGlow(ctx,B,vals,g);}}
  if(a>.5){words.push(['judged unaware',B1.x+B1.w/2,B1.y-18]);words.push(['healthy volunteer',B2.x+B2.w/2,B2.y-18]);}
  const ly=small?h-26:B1.y+B1.w*.72+34;
  if(g>.3&&t<at(2))words.push(['imagine tennis',w/2,ly]);
  if(t>=at(2))words.push(['a mind the body hid',w/2,ly]);
 }
 else if(pic==='busy'){
  // A brain in deep sleep, sparks of firing cells all over it (first and second lines); the cerebellum at the back,
  // packed with sparks, lit up as it holds most of the brain's nerve cells (third), labelled beside it.
  const B=brainBox(w*(small?.44:.46),h*.48,small?.7:.62,.68), a=smooth((t-.2)/.8), cb=smooth((t-at(2)-.2)/1);pzBrain(ctx,B,a,cb);
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let k=0;k<220;k++){const n=D.nodes[k%48], [x,y]=pzNodeXY(B,n), jx=(pzRnd(k)-.5)*B.w*.1, jy=(pzRnd(k+500)-.5)*B.w*.08, f=Math.pow(Math.max(0,Math.sin(t*(1.3+2.2*pzRnd(k+90))+pzRnd(k+7)*TAU)),5);
   pzDot(ctx,x+jx,y+jy,Math.max(1.5,B.w*.008),'rgba(150,200,255,.9)',a*f*(1-.5*cb));}
  const [cx,cy]=pzMap(B,.8,.83);
  if(cb>0){for(let k=0;k<120;k++){const an=pzRnd(k+1200)*TAU, rr=Math.sqrt(pzRnd(k+1300)), x=cx+Math.cos(an)*rr*B.w*.13, y=cy+Math.sin(an)*rr*B.w*.065, f=.4+.6*Math.pow(Math.max(0,Math.sin(t*(2+2*pzRnd(k+40))+k)),4);pzDot(ctx,x,y,Math.max(1.2,B.w*.006),PZ.gold,cb*f);}}
  ctx.restore();
  if(a>.5&&t<at(1))words.push(['deep sleep: still busy',w/2,B.y-22]);
  if(t>=at(1)&&cb<.5)words.push(['nothing to report',w/2,B.y-22]);
  if(cb>.5){words.push(['cerebellum: most nerve cells',Math.min(w-90,cx+B.w*.05),Math.min(h-44,cy+B.w*.12)]);words.push(['little role in awareness',Math.min(w-90,cx+B.w*.05),Math.min(h-16,cy+B.w*.12+30)]);}
 }
 else if(pic==='two'){
  // The brain's patches as dots (first line); links light up between neighbours, pulses running along them (second);
  // each area's patches pulse in their own colour and rhythm (third).
  const B=brainBox(w*.5,h*.52,.66,.7), a=smooth((t-.2)/.8), l=smooth((t-at(1)-.2)/1), vr=smooth((t-at(2)-.2)/1);pzBrain(ctx,B,a);
  if(l>0)pzNetwork(ctx,B,t,l,null,0);
  D.nodes.forEach((n,i)=>{const [x,y]=pzNodeXY(B,n), beat=vr>0?.5+.5*Math.sin(t*(2+n.area*.45)+n.area):0, col=vr>.05?PZ_AREAS[n.area%PZ_AREAS.length]:'rgba(200,215,240,.85)';pzDot(ctx,x,y,Math.max(3,B.w*.017)*(1+.35*beat*vr),col,a,vr*beat);});
  if(a>.5&&t<at(1))words.push(['how the cells work together',w/2,B.y-22]);
  else if(l>.5&&vr<=.5)words.push(['linked',w/2,B.y-22]);
  else if(vr>.5)words.push(['linked and varied',w/2,B.y-22]);
 }
 else if(pic==='crowd'){
  // A stadium crowd: people as heads and shoulders on stepped stands. All flash together, chanting one word (first
  // line); each flickers on their own (second); a wave of varied colours runs through them, linked and varied (third).
  const cols=small?10:18, rows=5, gw=Math.min(w*.8,700), dx=gw/(cols-1), dy=Math.min(dx*.85,h*.1), gx=w/2-gw/2, gy=h*.34, s2=t>=at(1), s3=t>=at(2), hr=Math.max(4,dx*.17);
  for(let r=0;r<rows;r++){const y=gy+r*dy+hr*2.2, sx=gx-dx*.6-r*dx*.08, ex=gx+gw+dx*.6+r*dx*.08;ctx.save();ctx.fillStyle='rgba(120,140,180,.10)';ctx.fillRect(sx,y,ex-sx,dy*.28);ctx.strokeStyle=PZ.soft;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(sx,y);ctx.lineTo(ex,y);ctx.stroke();ctx.restore();}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const k=r*cols+c, x=gx+c*dx+(r%2)*dx*.25, y=gy+r*dy;let on, col='rgba(225,232,248,.95)';
   if(!s2)on=.6+.4*Math.pow(.5+.5*Math.sin(t*6.3),2);
   else if(!s3){on=Math.pow(Math.max(0,Math.sin(t*(2+3*pzRnd(k))+pzRnd(k+99)*TAU)),6)*.8;col=[PZ.gold,PZ.cool,PZ.warm,'#b892ff'][k%4];}
   else{const ph=(c/cols)*TAU*1.2-(t-at(2))*3+r*.35;on=Math.pow(Math.max(0,Math.sin(ph)),3);col=[PZ.gold,PZ.cool,PZ.warm,'#b892ff'][(Math.floor(c/3)+r)%4];}
   const lift=s3?on*dy*.25:0, cc=on>.3?col:PZ.dim, al=.35+.65*on;
   ctx.save();ctx.globalAlpha=al;ctx.fillStyle=cc;if(on>.3){ctx.shadowColor=cc;ctx.shadowBlur=6*on;}ctx.beginPath();ctx.ellipse(x,y+hr*1.9-lift,hr*1.35,hr*.8,0,Math.PI,0);ctx.fill();ctx.beginPath();ctx.arc(x,y+hr*.4-lift,hr*.85,0,TAU);ctx.fill();ctx.restore();}
  const ly=gy-28;
  if(!s2)words.push(['all alike: one chant',w/2,ly]);else if(!s3)words.push(['each alone: no whole',w/2,ly]);else words.push(['linked and varied',w/2,ly]);
 }
 else if(pic==='knock'){
  // The head with the brain inside; a coil resting on the scalp above the front, pulsing (first line); the patch below
  // it lighting up (second); electrodes along the scalp lighting as they pick up the answer (third).
  const B=headBox(w*.5,h*.56,.6,.74), a=smooth((t-.2)/.8), pulse=t>=at(0)+1?((t-at(0)-1)%2.6):-1, fl=pulse>=0&&pulse<.35?1-pulse/.35:0, s2=smooth((t-at(1)-.1)/.8), s3=smooth((t-at(2)-.1)/.8);
  pzHead(ctx,B,a);pzBrain(ctx,B,a*.8);pzCoil(ctx,B,a,fl);
  if(s2>0){const vals=D.nodes.map((n,i)=>i===0?1.4*(pulse>=0?Math.max(.25,1-pulse/1.2):.25):0);pzGlow(ctx,B,vals,s2);pzKnock(ctx,B,s2);}
  pzElectrodes(ctx,B,s3,fl*.8);
  const [kx,ky]=pzMap(B,...PZ_COIL), lx=small?pzMap(B,.85,-.12)[0]:kx+B.w*.55, ly=small?pzMap(B,.85,-.12)[1]-30:ky-B.w*.1;
  if(a>.5&&t<at(1))words.push(['a magnetic pulse',lx,ly]);
  if(s2>.5&&t<at(2))words.push(['a brief current below',lx,ly]);
  if(s3>.5)words.push(['electrodes listen',lx,ly]);
 }
 else if(pic==='awake'||pic==='asleep'||pic==='open'||pic==='limits'){
  // The echo: the brain glowing as its patches answer the knock, which is marked. Awake: one knock every few seconds,
  // the echo spreading out from the knocked patch, every area ringing its own way. Asleep: deep sleep's echo stays
  // where it began (first line), xenon's is one wave everywhere alike (second), both side by side (third). The last
  // two chapters hold a fully spread echo: beside a level that fills up (how much, not what), beside an octopus and
  // a chip it is not tuned for, and with the linked network faintly over it at the end.
  const s2=t>=at(1)-.1, s3=t>=at(2)-.1, a=smooth((t-.2)/.8);
  if(pic==='asleep'&&s3){const A=smooth((t-at(2)+.1)/.8), B1=brainBox(small?w*.5:w*.28,small?h*.27:h*.48,small?.62:.4,small?.34:.56), B2=brainBox(small?w*.5:w*.72,small?h*.7:h*.48,small?.62:.4,small?.34:.56);
   pzBrain(ctx,B1,A);pzGlow(ctx,B1,pzAnswers('sleep',50),A);pzKnock(ctx,B1,A);pzBrain(ctx,B2,A);pzGlow(ctx,B2,pzAnswers('xenon',110),A);pzKnock(ctx,B2,A);
   words.push(['deep sleep: not linked',B1.x+B1.w/2,small?B1.y-16:B1.y+B1.w*.72+30]);words.push(['xenon: not varied',B2.x+B2.w/2,small?B2.y+B2.w*.72+18:B2.y+B2.w*.72+30]);}
  else{
   const side=pic==='limits'&&s2, B=brainBox(side?w*(small?.5:.34):w*.5,side&&small?h*.32:h*.5,side&&!small?.44:.64,side&&small?.4:.7);
   const state=pic==='asleep'?(s2?'xenon':'sleep'):'awake', held=pic==='limits'||pic==='open';
   const ms=held?0:pzEchoMs(t,pic==='asleep'&&s2?at(1)+.2:.4);
   pzBrain(ctx,B,a);pzGlow(ctx,B,held?pzHeld(t):state==='awake'?pzEcho(ms):pzAnswers(state,ms),held?a*.7:a);pzKnock(ctx,B,a);
   const [kx,ky]=pzNodeXY(B,D.nodes[0]);if(!held&&ms>=0&&ms<35)pzDot(ctx,kx,ky,Math.max(3,B.w*.02),'#fff6d8',1-ms/35,2);
   if(pic==='awake'){if(t<at(1))words.push(['awake',w/2,B.y-20]);else if(t<at(2))words.push(['it spreads and varies',w/2,B.y-20]);else words.push(['linked and varied',w/2,B.y-20]);}
   if(pic==='asleep'){if(!s2)words.push(['deep sleep: it stays put',w/2,B.y-20]);else words.push(['xenon: one wave, all alike',w/2,B.y-20]);}
   if(pic==='limits'){
    if(!s2){const gx=B.x+B.w+Math.min(40,w*.05), gh=B.w*.5, gy=B.y+B.w*.36+gh/2, f=smooth((t-.6)/2)*D.score.awake;ctx.save();ctx.strokeStyle=PZ.line;ctx.lineWidth=1.6;ctx.strokeRect(gx-6,gy-gh,12,gh);ctx.fillStyle=PZ.gold;ctx.shadowColor=PZ.gold;ctx.shadowBlur=8;ctx.fillRect(gx-5,gy-gh*f,10,gh*f);ctx.restore();words.push(['score',gx,gy+22]);
     words.push(['how much, not what',w/2,B.y-20]);}
    else{const s=Math.min(w*.16,h*.22), fade=s3?.35:1;pzOctopus(ctx,small?w*.3:w*.68,small?h*.74:h*.5,s,smooth((t-at(1))/.8)*fade);pzChip(ctx,small?w*.7:w*.87,small?h*.74:h*.5,s*.8,smooth((t-at(1)-.3)/.8)*fade);
     if(!s3){words.push(['tuned on human brains',B.x+B.w/2,B.y-20]);words.push(['not yet testable',small?w*.5:w*.775,small?h*.74+s*.75:h*.5+s*.75]);}
     else{words.push(['a sign, not an explanation',B.x+B.w/2,B.y-20]);words.push(['tuned on human brains',small?w*.5:w*.775,small?h*.74+s*.75:h*.5+s*.75]);}}}
   if(pic==='open'){if(t>=at(2)-.1)pzNetwork(ctx,B,t,.55*smooth((t-at(2))/1),PZ_AREAS,.8);
    if(t<at(1))words.push(['linked and varied',w/2,B.y-20]);else if(t<at(2))words.push(['measured',w/2,B.y-20]);else words.push(['why it feels: open',w/2,B.y-20]);}
  }
 }
 else if(pic==='zip'){
  // The awake echo's grid, one row per patch and one column per moment (first line); beside it deep sleep's, and under
  // each the length it zips down to, against a faint outline of its full length, the awake one barely shrinking
  // (second); a score from 0 to 1 with both marked (third).
  const s2=t>=at(1)-.1, s3=t>=at(2)-.1, col={awake:PZ.gold,sleep:PZ.cool}, name={awake:'awake',sleep:'deep sleep'};
  // Side by side on wide stages, one above the other on narrow ones; each grid named above it, its bar below it.
  const gw=small?Math.min(w*.8,320):Math.min(w*.38,300), gh=small?Math.min(h*.14,110):Math.min(h*.28,160);
  const place=small?{awake:[w/2,h*.1],sleep:[w/2,h*.5]}:{awake:[w*.29,h*.16],sleep:[w*.71,h*.16]};
  if(!s2){const W=Math.min(w*.72,560), H=Math.min(h*.3,170), y0=h*.2;pzRaster(ctx,w/2-W/2,y0,W,H,D.raster.awake,40,PZ.gold,smooth((t-.2)/.8));words.push(['awake',w/2,y0-18]);words.push(['rows: patches; across: time',w/2,y0+H+26]);}
  else{const sh=smooth((t-at(1)-.3)/1.4), full=D.lz.awake*1.12;
   for(const key of ['awake','sleep']){const [x,y0]=place[key];pzRaster(ctx,x-gw/2,y0+6,gw,gh,D.raster[key],40,col[key],1);ctx.save();ctx.strokeStyle=PZ.soft;ctx.strokeRect(x-gw/2,y0,gw,gh+12);ctx.restore();
    const by=y0+gh+26, bl=gw*(1-sh*(1-D.lz[key]/full));
    ctx.save();ctx.strokeStyle=PZ.line;ctx.lineWidth=1;ctx.strokeRect(x-gw/2,by,gw,10);ctx.fillStyle=col[key];ctx.globalAlpha=.85;ctx.shadowColor=col[key];ctx.shadowBlur=8;ctx.fillRect(x-gw/2,by,bl,10);ctx.restore();
    words.push([name[key],x,y0-16]);if(!s3)words.push([key==='awake'?'barely shrinks':'shrinks a lot',x,by+30]);}
   if(s3){const x0=w*.14, x1=w*.86, y=small?h*.86:Math.min(h-40,h*.16+gh+120), A=smooth((t-at(2)-.1)/.8);ctx.save();ctx.globalAlpha=A;ctx.strokeStyle=PZ.line;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();ctx.restore();
    text(ctx,'0',x0,y+18,{align:'center',size:11,weight:600,color:'rgba(200,210,230,.75)'});text(ctx,'1',x1,y+18,{align:'center',size:11,weight:600,color:'rgba(200,210,230,.75)'});
    pzDot(ctx,x0+(x1-x0)*D.score.awake,y,6,PZ.gold,A,1.5);pzDot(ctx,x0+(x1-x0)*D.score.sleep,y,6,PZ.cool,A,1.5);words.push(['complexity score',w/2,y-26]);}}
 }
 else if(pic==='line'||pic==='dream'){
  // The 200 benchmark measurements (each person's best score in each state) on one score line: grey at first (first
  // line), coloured by whether the person reported an experience, gold, or not, blue (second), the 0.31 line glowing
  // between them, its label below the axis (third). Dreaming: the dreamers' dots light up white (first line), then the
  // ketamine dots, white with a ring (second), then both together (third), each labelled above its own dots.
  const x0=w*.1, x1=w*.9, y=h*.74, band=Math.min(h*.42,200), A=smooth((t-.2)/.8), col=pic==='dream'?1:smooth((t-at(1)-.2)/1), cut=pic==='dream'?1:smooth((t-at(2)-.2)/.8);
  const X=pzAxis(ctx,x0,x1,y,A,cut,band+10), dots=pzBenchDots(), r=Math.max(2.4,Math.min(4,(x1-x0)/160)), cutX=X(Physics.pciK.cut);
  const hl=pic==='dream'?(t<at(1)?['dreaming']:t<at(2)?['ketamine']:['dreaming','ketamine']):[];const pos={dreaming:[],ketamine:[]};
  dots.forEach(([v,rep,name,k],i)=>{const yy=y-12-pzRnd(k)*band, ap=smooth((t-.3-i*.004)/.5), on=hl.includes(name), xx=rep?X(v):Math.min(X(v),cutX-r-8);
   if(on)pos[name].push([xx,yy]);
   const c=col<.05?PZ.dim:rep?PZ.gold:PZ.cool;pzDot(ctx,xx,yy,on?r*1.4:r,on?'#ffffff':c,pic==='dream'?(on?1:.28):ap*(.55+.45*col),on?1.5:col*.6);if(on&&name==='ketamine')pzRing(ctx,xx,yy,r*2.4,'#ffffff',.9);});
  if(pic==='line'){if(t<at(1))words.push(['200 measurements, 150 people',w/2,y-band-34]);
   else{words.push(['told of an experience',X(.55),y-band-34]);words.push(['nothing to report',X(.14),y-band-34]);}
   if(cut>.5)words.push(['0.31',cutX,y+40]);}
  else{const top=name=>{const P=pos[name];return P.length?[P.reduce((s,p)=>s+p[0],0)/P.length,Math.min(...P.map(p=>p[1]))]:[X(.45),y-band];};
   if(t<at(2)){const nm=hl[0], [cx,cy]=top(nm);words.push([nm,cx,Math.max(size+12,cy-26)]);}
   else{const all=[...pos.dreaming,...pos.ketamine], cx=all.reduce((s,p)=>s+p[0],0)/Math.max(1,all.length);words.push(['still, yet scored high',cx,y-band-34]);}
   words.push(['0.31',cutX,y+40]);}
 }
 else if(pic==='bedside'){
  // 43 patients judged unaware, as dots in a block (first line); they move onto the score line: 13 with no echo at all
  // in a neat column at 0, 21 with a simple echo below 0.31, 9 rich above it (second); six of the nine get a green ring
  // for later signs of awareness (third).
  const P=Physics.pciPatients, x0=w*.1, x1=w*.9, y=h*.74, A=smooth((t-.2)/.8), go=smooth((t-at(1)-.2)/1.6), ring=smooth((t-at(2)-.2)/1), bandH=Math.min(h*.36,170);
  const X=pzAxis(ctx,x0,x1,y,A*go,go,bandH+10), cols=small?9:11, dx=Math.min(26,(w*.6)/cols), bx=w/2-dx*(cols-1)/2, by=h*.3, rr=Math.max(3,Math.min(5,dx*.18));
  for(let i=0;i<43;i++){const grp=i<P.none?0:i<P.none+P.simple?1:2, j=grp===0?i:grp===1?i-P.none:i-P.none-P.simple;
   const v=grp===0?0:grp===1?Physics.pciSpread(.12,.24,.31,j,P.simple):Physics.pciSpread(.33,.4,.52,j,P.rich);
   const tx=grp===0?X(0)+10+(j%2)*rr*2.6:grp===1?Math.min(X(v),X(Physics.pciK.cut)-rr-8):X(v), ty=grp===0?y-12-Math.floor(j/2)*rr*2.6:y-12-pzRnd(i+77)*bandH;
   const sx=bx+(i%cols)*dx, sy=by+Math.floor(i/cols)*dx, x=sx+(tx-sx)*go, yy=sy+(ty-sy)*go, c=go<.5?'rgba(200,215,240,.85)':grp===2?PZ.gold:PZ.cool;
   pzDot(ctx,x,yy,rr,c,A,grp===2?go:0);
   if(grp===2&&j<P.richLater&&ring>0)pzRing(ctx,x,yy,rr*1.6,PZ.green,ring);}
  if(go<.5)words.push(['43 judged unaware',w/2,by-30]);
  else{words.push(['9 rich echoes',X(.48),y-bandH-34]);words.push(['no echo',X(0)+28,y-12-7*rr*2.6-24]);if(ring>.5)words.push(['6 later showed awareness',X(.45),y+44]);}
 }
 for(const [s,x,y] of words)tag(s,x,y);
}

// How fast a field hears the news (kind fieldnews): flat line art on a light stage. A rubbed balloon and a hair across
// the room; a charge with its field lines and a small charge feeling a push; lines drawn from where the charge was, so a
// charge that jumps keeps its old lines outside a circle of news growing at light speed and new lines inside, with a
// kink joining them (Physics.fnLine); a flick on a rope; a shaken charge sending out ripples; Maxwell's lab constants and
// Hertz's spark and loop; the Moon and back, and a far crash sending gravity and light; a spacetime diagram of news
// faster than light; ripples carrying energy, and a particle as a lump on a field line.
const FN={ink:'#1f2a3a',soft:'rgba(31,42,58,.18)',line:'rgba(31,42,58,.62)',charge:'#e4572e',news:'#2f6fd6',gold:'#e0a100',grav:'#7b4bd1',earth:'#3a86c8',green:'#2f9e5b'};
function fnCharge(ctx,x,y,r,a=1,sign='+'){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle=FN.charge;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1.6,r*.22);ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(x-r*.45,y);ctx.lineTo(x+r*.45,y);if(sign==='+'){ctx.moveTo(x,y-r*.45);ctx.lineTo(x,y+r*.45);}ctx.stroke();ctx.restore();}
// A charge's field lines at scene time tt for a motion (Physics.fnPos units), drawn s pixels to a unit around (ox, oy),
// the news spreading at c units a second, out to radius R units.
function fnField(ctx,ox,oy,s,motion,tt,c,R,n=16,a=1,col=FN.line,lw=1.6,phase=Math.PI/16){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.lineJoin='round';
 for(let k=0;k<n;k++){const th=phase+k/n*TAU, L=Physics.fnLine(motion,th,tt,R,c,160);ctx.beginPath();L.forEach(([x,y],i)=>{const X=ox+x*s, Y=oy-y*s;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});ctx.stroke();}
 ctx.restore();}
function fnShell(ctx,x,y,r,a=1){if(a<=0||r<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=FN.news;ctx.lineWidth=2;ctx.setLineDash([6,6]);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.restore();}
function fnArrow(ctx,x0,y0,x1,y1,col,lw=2.4,a=1){if(a<=0)return;const an=Math.atan2(y1-y0,x1-x0);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(an-.45)*10,y1-Math.sin(an-.45)*10);ctx.lineTo(x1-Math.cos(an+.45)*10,y1-Math.sin(an+.45)*10);ctx.closePath();ctx.fill();ctx.restore();}
function fnBalloon(ctx,x,y,r,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#f4a7a0';ctx.strokeStyle=FN.ink;ctx.lineWidth=1.8;ctx.beginPath();ctx.ellipse(x,y,r*.82,r,0,0,TAU);ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.moveTo(x-r*.12,y+r);ctx.lineTo(x+r*.12,y+r);ctx.lineTo(x,y+r*1.12);ctx.closePath();ctx.fillStyle=FN.ink;ctx.fill();ctx.beginPath();ctx.moveTo(x,y+r*1.12);ctx.bezierCurveTo(x-r*.3,y+r*1.5,x+r*.3,y+r*1.8,x,y+r*2.2);ctx.stroke();
 ctx.fillStyle=FN.ink;ctx.font=`700 ${Math.round(r*.42)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';for(const [dx,dy] of [[-.4,-.45],[.15,-.55],[.45,-.05],[-.35,.25],[.15,.45],[-.05,-.05]])ctx.fillText('−',x+dx*r,y+dy*r);ctx.restore();}
// A hair hanging from a small stand at (x, y), tilted by tilt radians toward the left.
function fnHair(ctx,x,y,L,tilt,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=FN.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+14,y-8);ctx.lineTo(x+14,y+L*1.15);ctx.moveTo(x-2,y-8);ctx.lineTo(x+14,y-8);ctx.moveTo(x-4,y+L*1.15);ctx.lineTo(x+32,y+L*1.15);ctx.stroke();ctx.fillStyle=FN.ink;ctx.beginPath();ctx.arc(x,y-8,3,0,TAU);ctx.fill();
 ctx.strokeStyle='#5b3a1e';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(x,y-8);ctx.quadraticCurveTo(x-Math.sin(tilt)*L*.4,y+L*.5,x-Math.sin(tilt)*L,y-8+Math.cos(tilt)*L);ctx.stroke();ctx.restore();}
function drawFieldNews(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||12)-1,since:c?c.end-c.start:14};}
 const small=w<520, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||12)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since;
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const words=[], tag=(s,x,y)=>{if(!labels||!s)return;ctx.font=`700 ${size}px ${FONT}`;const hw=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+10,h-size-6),{align:'center',size,weight:700,color:'rgba(31,42,58,.92)'});};
 const cx=w/2, cy=h*.5, s=Math.min(w,h)*.11, R=Math.hypot(w,h)/s*.6, rq=Math.max(8,Math.min(14,s*.18));
 const pic=['balloon','field','newton','jump','speed','kink','wiggle','maxwell','moon','limit','real','open'][stage]||'open';
 // The poster: a charge that has just jumped, its new lines inside a circle of news and its old lines outside, kinked
 // at the circle.
 if(preview){const c=1, m={kind:'jump',d:1.1,T:1.5*1.1/(.42*c)}, tt=m.T+1.3;fnField(ctx,cx-s*.55,cy,s,m,tt,c,R,18,1,FN.line,1.8);fnShell(ctx,cx-s*.55,cy,c*tt*s,.9);fnCharge(ctx,cx+s*.55,cy,rq*1.2);return;}
 if(pic==='balloon'){
  // A rubbed balloon and, across the room, a hair leaning toward it (first line); the balloon jerks away, the hair
  // still leaning (second); a circle of news spreads from where the balloon was, and the hair swings back only once it
  // arrives (third).
  const bx0=w*(small?.3:.32), by=h*.42, br=Math.min(w,h)*.08, hx=w*(small?.78:.72), hy=h*.3, hl=h*.32;
  const go=t>=at(1)+.8, moved=smooth((t-at(1)-.8)/.5), bx=bx0-moved*w*(small?.18:.22);
  const r=t>=at(2)?(t-at(2))*w*.12:0, reach=hx-bx0, reached=r>=reach, swing=reached?smooth((r-reach)/(w*.08)):0;
  if(moved>0){ctx.save();ctx.globalAlpha=.45*moved;ctx.strokeStyle=FN.ink;ctx.lineWidth=1.4;ctx.setLineDash([4,4]);ctx.beginPath();ctx.ellipse(bx0,by,br*.82,br,0,0,TAU);ctx.stroke();ctx.restore();}
  fnBalloon(ctx,bx,by,br);fnHair(ctx,hx,hy,hl,.32*(1-swing));
  if(swing>0){ctx.save();ctx.globalAlpha=.7*swing;ctx.strokeStyle=FN.ink;ctx.lineWidth=1.6;for(const k of [1,2]){ctx.beginPath();ctx.arc(hx,hy-8,hl*(.55+.18*k),Math.PI/2-.05,Math.PI/2+.42);ctx.stroke();}ctx.restore();}
  if(r>0)fnShell(ctx,bx0,by,r,.9*(1-smooth((r-w)/(w*.3))));
  if(t<at(1))words.push(['a rubbed balloon',bx0,by-br-26]);if(t<at(1))words.push(['a hair, leaning in',hx-hl*.2,hy+hl*1.25+24]);
  if(t>=at(1)&&t<at(2))words.push([go?'moved: has the hair heard?':'jerk it away',w/2,h*.1]);
  if(t>=at(2))words.push([reached?'news arrived: it swings':'the news, spreading',w/2,h*.1]);
 }
 else if(pic==='field'){
  // A charge appears (first line); its field lines grow out, and a small test charge moves about, its push arrow
  // pointing along the lines (second); the lines named (third).
  const a=smooth((t-.2)/.8), grow=smooth((t-at(1)+.6)/1.6), m={kind:'still'};
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,Math.max(1,grow*Math.hypot(w,h)),0,TAU);ctx.clip();fnField(ctx,cx,cy,s,m,5,1,R,16,a);ctx.restore();
  fnCharge(ctx,cx,cy,rq*1.3,a);
  if(t>=at(1)){const an=.6+(t-at(1))*.25, d=s*(2.2+.6*Math.sin((t-at(1))*.8)), px=cx+Math.cos(an)*d, py=cy-Math.sin(an)*d, f=Math.min(s*1.2,s*4.5/(d/s)**2);fnArrow(ctx,px,py,px+Math.cos(an)*f,py-Math.sin(an)*f,FN.charge,2.6,grow);fnCharge(ctx,px,py,rq*.6,grow);
   if(t<at(2))words.push(['a push at every point',w/2,h*.08]);}
  if(t<at(1)&&a>.5)words.push(['a charge',cx,cy+rq*1.3+26]);
  if(t>=at(2))words.push(['field lines',w/2,h*.08]);
 }
 else if(pic==='newton'){
  // The lines (first line); the charge jumps and, as Newton's picture would have it, every line snaps to its new place
  // at once, the old ones a fading ghost (second); the same, asking whether it is so (third).
  const a=smooth((t-.2)/.8), jumpAt=at(1)+.8, j=smooth((t-jumpAt)/.4), x=cx-s*.5+j*s;
  if(j>0&&j<1||t>=jumpAt){ctx.save();ctx.setLineDash([4,6]);fnField(ctx,cx-s*.5,cy,s,{kind:'still'},5,1,R,16,.32,FN.line,1.3);ctx.restore();ctx.save();ctx.strokeStyle='rgba(228,87,46,.55)';ctx.lineWidth=1.6;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(cx-s*.5,cy,rq*1.3,0,TAU);ctx.stroke();ctx.restore();}
  fnField(ctx,x,cy,s,{kind:'still'},5,1,R,16,a);fnCharge(ctx,x,cy,rq*1.3,a);
  if(t<at(1))words.push(['news at once?',w/2,h*.08]);else if(t<at(2))words.push(['every line redrawn at once',w/2,h*.08]);else words.push(['guess: is it instant?',w/2,h*.08]);
 }
 else if(pic==='jump'||pic==='speed'||pic==='kink'){
  // The charge jumps right and stops; lines are drawn from where it was, so inside a dashed circle of news growing at a
  // slowed light speed they point at its new place and outside at its old one (jump). The same with the circle named and
  // a 10 m scale (speed). Kink: the same lines, one of them dark, its kink ringed; then a rope below, a flick travelling.
  const dur=ch?ch.end-ch.start:14, P=Math.max(6,dur-.6), loop=0, tt=t-.6, c=pic==='kink'?(.4*Math.min(w,h)/s)/(P*.75):(.36*w/s)/P, d=small?.6:1, m={kind:'jump',d,T:1.5*d/(.42*c)};
  const ox=cx-s*d/2, rope=pic==='kink'&&t>=at(2)-.1, oy=rope?h*.36:cy;
  fnField(ctx,ox,oy,s,m,tt,c,R,16,1);
  if(pic==='kink'){const L=Physics.fnLine(m,TAU/16+Math.PI/16,tt,R,c,160);ctx.save();ctx.strokeStyle=FN.charge;ctx.lineWidth=3;ctx.beginPath();L.forEach(([x,y],i)=>{const X=ox+x*s,Y=oy-y*s;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});ctx.stroke();ctx.restore();
   const rk=c*(tt-m.T/2)*s, kx=ox+s*d/2+Math.cos(TAU/16+Math.PI/16)*rk, ky=oy-Math.sin(TAU/16+Math.PI/16)*rk;if(t>=at(1)-.1&&tt>m.T){ctx.save();ctx.strokeStyle=FN.charge;ctx.lineWidth=2;ctx.beginPath();ctx.arc(kx,ky,Math.max(14,s*.35),0,TAU);ctx.stroke();ctx.restore();}}
  if(tt>m.T*.3){ctx.save();ctx.strokeStyle='rgba(228,87,46,.55)';ctx.lineWidth=1.6;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(ox,oy,rq*1.3,0,TAU);ctx.stroke();ctx.restore();}
  const [px]=Physics.fnPos(m,tt);fnCharge(ctx,ox+px*s,oy,rq*1.3);
  if(tt>0)fnShell(ctx,ox,oy,c*tt*s,.85);
  if(rope){ctx.save();ctx.fillStyle=T.bottom;ctx.globalAlpha=.88;ctx.fillRect(0,h*.68,w,h*.32);ctx.restore();const y0=h*.84, x0=w*.12, x1=w*.88, ph=((t-at(2)+.1)*.18)%1, xp=x0+ph*(x1-x0), wd=w*.06;ctx.save();ctx.strokeStyle=FN.ink;ctx.lineWidth=2.4;ctx.beginPath();for(let k=0;k<=120;k++){const x=x0+k/120*(x1-x0), u=(x-xp)/wd;ctx[k?'lineTo':'moveTo'](x,y0-h*.07*Math.exp(-u*u));}ctx.stroke();
   ctx.fillStyle=FN.soft;ctx.fillRect(x1,y0-h*.1,8,h*.16);ctx.restore();words.push(['like a flicked rope',x0+w*.12,y0-h*.1]);}
  if(pic==='jump'){if(t<at(1))words.push(['a charge jumps, then stops',w/2,h*.08]);else if(t<at(2))words.push(['inside: pointing to now',w/2,h*.08]);else words.push(['outside: the old news',w/2,h*.08]);}
  if(pic==='speed'){words.push(['the news: light speed',w/2,h*.08]);if(t>=at(1)-.1){const sx=w*.78, sy=h*.92, sl=s*1.6;ctx.save();ctx.strokeStyle=FN.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+sl,sy);ctx.moveTo(sx,sy-5);ctx.lineTo(sx,sy+5);ctx.moveTo(sx+sl,sy-5);ctx.lineTo(sx+sl,sy+5);ctx.stroke();ctx.restore();words.push(['10 m: 33 billionths s',sx+sl/2+40,sy-22]);}}
  if(pic==='kink'&&!rope){if(t<at(1))words.push(['lines never break',w/2,h*.08]);else words.push(['a kink joins old, new',w/2,h*.08]);}
 }
 else if(pic==='wiggle'||pic==='open'||pic==='real'){
  // The charge shaken up and down, its lines carrying kinks outward one after another, a wave (wiggle and open). Real:
  // the same, the ripples warmed where they carry energy; then a single field line with a lump travelling along it.
  const c=R/10, m={kind:'wiggle',d:pic==='open'?.18:.22,T:pic==='open'?5:3.6}, tt=t+8, lump=pic==='real'&&t>=at(2)-.1;
  const rot=(motion)=>({...motion});
  if(!lump){ctx.save();ctx.translate(cx,cy);ctx.rotate(-Math.PI/2);fnField(ctx,0,0,s,rot(m),tt,c,R,18,1,FN.line,1.6);const [px]=Physics.fnPos(m,tt);fnCharge(ctx,px*s,0,rq*1.3);ctx.restore();if(pic==='wiggle'){fnArrow(ctx,cx+rq*2.6,cy,cx+rq*2.6,cy-rq*2.6,FN.charge,2,.8);fnArrow(ctx,cx+rq*2.6,cy,cx+rq*2.6,cy+rq*2.6,FN.charge,2,.8);}
   if(pic==='real'&&t>=at(1)-.1){ctx.save();ctx.globalCompositeOperation='multiply';ctx.lineWidth=8;for(let k=1;k<6;k++){const r=((tt*c+k*c*m.T)%(c*m.T*6))*s;for(let j=0;j<48;j++){const a0=j/48*TAU, sn=Math.cos(a0+TAU/96);ctx.strokeStyle=`rgba(224,161,0,${.4*sn*sn*smooth((t-at(1))/.8)})`;ctx.beginPath();ctx.arc(cx,cy,r,a0,a0+TAU/48+.01);ctx.stroke();}}ctx.restore();}}
  else{const y0=h*.55, x0=w*.08, x1=w*.92, xp=x0+((t-at(2)+.1)*.12%1)*(x1-x0), wd=w*.05;ctx.save();ctx.fillStyle=FN.grav;for(let k=0;k<=70;k++){const x=x0+k/70*(x1-x0), u=(x-xp)/wd;ctx.beginPath();ctx.arc(x,y0-h*.12*Math.exp(-u*u)*Math.cos(u*2.2),2.6,0,TAU);ctx.fill();}ctx.restore();
words.push(['a particle: a ripple',xp,y0-h*.12-34]);words.push(['a quantum field',x0+60,y0+30]);}
  if(pic==='wiggle'){if(t<at(1))words.push(['shake the charge',w/2,h*.08]);else if(t<at(2))words.push(['ripples pour out',w/2,h*.08]);else words.push(['radio waves, and light',w/2,h*.08]);}
  if(pic==='real'&&!lump){if(t<at(1))words.push(['fields: real things',w/2,h*.08]);else words.push(['carrying energy outward',w/2,h*.08]);}
  if(pic==='open'){if(t<at(1))words.push(['why this strength? open',w/2,h*.08]);else if(t<at(2))words.push(['what fields are: open',w/2,h*.08]);else words.push(['news at light speed',w/2,h*.08]);}
 }
 else if(pic==='maxwell'){
  // A capacitor (two plates) and a coil, the lab's electric and magnetic tests (first line); an arrow to a predicted
  // speed matching light's (second); Hertz's spark gap sending ripples to a wire loop across the room (third).
  const s3=t>=at(2)-.1, a=smooth((t-.2)/.8), a2=smooth((t-at(1)-.2)/.8), y=h*.45;
  if(!s3){const px=w*(small?.2:.24)+(1-a2)*w*(small?.12:.14);ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=FN.ink;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(px-12,y-h*.12);ctx.lineTo(px-12,y+h*.12);ctx.moveTo(px+12,y-h*.12);ctx.lineTo(px+12,y+h*.12);ctx.stroke();
    ctx.lineWidth=2;ctx.beginPath();const cl=w*.12, lr=h*.05;ctx.moveTo(px+w*.09,y+lr);for(let k=0;k<=240;k++){const u=k/240*6*TAU, X=px+w*.11+u/(6*TAU)*cl-Math.sin(u)*lr*.7, Y=y+Math.cos(u)*lr;ctx.lineTo(X,Y);}ctx.lineTo(px+w*.11+cl+w*.03,y+lr);ctx.stroke();ctx.restore();
   words.push(['electric and magnetic tests',px+w*.1,y+h*.2]);
   if(a2>0){fnArrow(ctx,w*(small?.52:.55),y,w*(small?.62:.66),y,FN.ink,2.6,a2);ctx.save();ctx.globalAlpha=a2;ctx.fillStyle=FN.ink;ctx.font=`700 ${small?16:22}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('300,000 km/s',w*(small?.81:.8),y);ctx.restore();words.push(['= the speed of light',w*(small?.81:.8),y+h*.12]);}}
  else{const A=smooth((t-at(2)+.1)/.8), sx=w*.2, rx=w*.8;ctx.save();ctx.globalAlpha=A;ctx.strokeStyle=FN.ink;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(sx,y-h*.18);ctx.lineTo(sx,y-6);ctx.moveTo(sx,y+6);ctx.lineTo(sx,y+h*.18);ctx.stroke();
    ctx.fillStyle=FN.ink;for(const d of [-6,6]){ctx.beginPath();ctx.arc(sx,y+d,4,0,TAU);ctx.fill();}const fl=.5+.5*Math.sin(t*12);ctx.strokeStyle=FN.gold;ctx.lineWidth=2;ctx.globalAlpha=A*fl;ctx.beginPath();ctx.moveTo(sx-3,y-4);ctx.lineTo(sx+3,y);ctx.lineTo(sx-3,y+4);ctx.stroke();ctx.globalAlpha=A;
    ctx.strokeStyle=FN.ink;ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(rx,y,h*.1,.35,TAU-.35);ctx.stroke();{const gx=rx+h*.1*Math.cos(.35), fl2=.5+.5*Math.sin(t*12+1.3);ctx.strokeStyle=FN.gold;ctx.lineWidth=2;ctx.globalAlpha=A*fl2;ctx.beginPath();ctx.moveTo(gx-2,y-h*.03);ctx.lineTo(gx+4,y);ctx.lineTo(gx-2,y+h*.03);ctx.stroke();ctx.globalAlpha=A;}
    ctx.strokeStyle=FN.news;ctx.lineWidth=2;for(let k=0;k<5;k++){const r=((t*.25+k/5)%1)*(rx-sx-h*.1);ctx.globalAlpha=A*(1-r/(rx-sx));ctx.beginPath();ctx.arc(sx,y,r,-.5,.5);ctx.stroke();}ctx.restore();
   words.push(['1888: Hertz makes the waves',w/2,h*.06]);words.push(['spark',sx,y+h*.24]);words.push(['loop',rx,y+h*.24]);}
 }
 else if(pic==='moon'){
  // Earth and the Moon, a pulse of light going out and back, a timer (first line); a far-off crash of two stars, rings
  // of gravity (dashed purple) and light (gold) setting out together (second) and arriving at Earth together (third).
  const s2=t>=at(1)-.1;
  if(!s2){const ex=w*.15, mx=w*.85, y=h*.5, er=Math.min(w,h)*.08, mr=er*.27, ph=((t-.6)/5)%1, go=ph<.5, x=go?ex+er+(mx-mr-ex-er)*ph*2:mx-mr-(mx-mr-ex-er)*(ph*2-1);
   ctx.save();ctx.fillStyle=FN.earth;ctx.beginPath();ctx.arc(ex,y,er,0,TAU);ctx.fill();ctx.fillStyle='#bcc3cc';ctx.beginPath();ctx.arc(mx,y,mr,0,TAU);ctx.fill();ctx.strokeStyle=FN.soft;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(ex+er,y);ctx.lineTo(mx-mr,y);ctx.stroke();ctx.restore();
   if(t>.6)fnLight(ctx,x,y);words.push(['Moon and back: 2.5 s',w/2,y-h*.16]);words.push(['Earth',ex,y+er+22]);words.push(['Moon',mx,y+mr+22]);}
  else{const ex=w*.86, y=h*.5, sx=w*.12, tt=t-at(1)+.1, frac=smooth(Math.min(1,tt/(at(2)-at(1)+1.6))), r=frac*(ex-sx);
   ctx.save();ctx.fillStyle=FN.earth;ctx.beginPath();ctx.arc(ex,y,Math.min(w,h)*.05,0,TAU);ctx.fill();ctx.fillStyle=FN.gold;ctx.beginPath();ctx.arc(sx,y,6,0,TAU);ctx.fill();ctx.restore();
   ctx.save();ctx.strokeStyle=FN.grav;ctx.lineWidth=2.4;ctx.setLineDash([8,6]);ctx.beginPath();ctx.arc(sx,y,r,-.5,.5);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle=FN.gold;ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(sx,y,Math.max(0,r-6),-.5,.5);ctx.stroke();ctx.restore();
   if(t>=at(2)){words.push(['arrived 2 s apart',w/2,h*.08]);words.push(['gravity',ex-w*.1,y-h*.2]);words.push(['light',ex-w*.1,y+h*.2]);}words.push(['colliding stars',sx+20,y-h*.1]);words.push(['Earth',ex,y+Math.min(w,h)*.05+22]);
   if(r>w*.25&&t<at(2)){words.push(['gravity',sx+(r+34)*Math.cos(.3),y-(r+34)*Math.sin(.3)]);words.push(['light',sx+(r-34)*Math.cos(.3),y+(r-34)*Math.sin(.3)]);}}
 }
 else if(pic==='limit'){
  // A spacetime diagram: across is place, up is time. Light's limit as two diagonal lines from the event "sent"; an
  // event "heard" outside them, reached only by news faster than light (first line); a still observer's "now" line,
  // flat, puts it after (second); a moving observer's tilted "now" line through it passes below "sent": heard before
  // sent (third).
  const ox=w*(small?.4:.36), oy=h*.62, u=Math.min(w,h)*(small?.12:.14), a=smooth((t-.2)/.8), hx=ox+u*2.4, hy=oy-u*.6, s2=t>=at(1)-.1, s3=t>=at(2)-.1;
  ctx.save();ctx.strokeStyle=FN.soft;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(w*.06,oy);ctx.lineTo(w*.94,oy);ctx.moveTo(ox,h*.94);ctx.lineTo(ox,h*.12);ctx.stroke();
  ctx.globalAlpha=a;ctx.fillStyle='rgba(224,161,0,.12)';ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(ox+u*2.6,oy-u*2.6);ctx.lineTo(ox-u*2.6,oy-u*2.6);ctx.closePath();ctx.fill();
  ctx.strokeStyle=FN.gold;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(ox-u*2.6,oy-u*2.6);ctx.lineTo(ox,oy);ctx.lineTo(ox+u*2.6,oy-u*2.6);ctx.stroke();
  ctx.setLineDash([5,5]);ctx.strokeStyle=FN.charge;ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(hx,hy);ctx.stroke();ctx.setLineDash([]);ctx.restore();
  fnDot(ctx,ox,oy,FN.ink);fnDot(ctx,hx,hy,FN.charge);
  if(s2&&!s3){ctx.save();ctx.strokeStyle=FN.news;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(w*.06,hy);ctx.lineTo(w*.94,hy);ctx.stroke();ctx.restore();}
  if(s3){const k=.5, y0=hy+k*(hx-ox);ctx.save();ctx.strokeStyle=FN.news;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(w*.06,hy+k*(hx-w*.06));ctx.lineTo(w*.94,hy-k*(w*.94-hx));ctx.stroke();ctx.restore();}
  words.push(['sent',ox-30,oy+22]);words.push(['heard?',hx+10,hy-26]);words.push(['time',ox-34,h*.18]);words.push(['space',w*.9,oy+22]);words.push(['light’s reach',ox,oy-u*2.2]);
  if(!s2)words.push(['faster than light?',w/2,h*.06]);else if(!s3)words.push(['one observer’s now: after',w/2,h*.06]);else words.push(['a mover’s now: before sent',w/2,h*.06]);
 }
 for(const [s2,x,y] of words)tag(s2,x,y);
}
// A small pulse of light: a gold dot with a soft halo.
function fnLight(ctx,x,y){ctx.save();const g=ctx.createRadialGradient(x,y,0,x,y,14);g.addColorStop(0,'rgba(224,161,0,.9)');g.addColorStop(1,'rgba(224,161,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,14,0,TAU);ctx.fill();ctx.fillStyle=FN.gold;ctx.beginPath();ctx.arc(x,y,4,0,TAU);ctx.fill();ctx.restore();}
function fnDot(ctx,x,y,col){ctx.save();ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,6,0,TAU);ctx.fill();ctx.restore();}

// A camera that sees nothing (kind iit): bold colour fields on a light stage, with switches drawn as soft shaded
// spheres. A sunset and a phone whose screen is a grid of coloured dots; one scene made of sight, sound and touch
// against a fan of other scenes; a porch lamp's light sensor; a camera chip cut in two; eight switches in a ring
// copying each other (Physics.iitNet, iitStep), a cut and what it loses (Physics.iitCut, iitPhi); a brain seen from the
// side with its cerebellum; patches against a web; the count of cuts (Physics.iitBell); a magnetic coil's knock; a grid
// of idle switches; a computer's bottleneck; a survey bar; the ring glowing as one.
const IT={ink:'#1d2b3a',teal:'#0f766e',deep:'#123c3a',coral:'#ef6f5e',gold:'#f2b134',plum:'#6b4c9a',cream:'#fbf4e6',slate:'#5d6b78',navy:'#1c2a4a',mint:'#9fd3c0'};
function itMix(a,b,u){return a.map((v,i)=>v+(b[i]-v)*u);}
function itRgb(c,a=1){return `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;}
// The sunset's colour at (u, v) in a unit panel: sky above the horizon at v = .62, sea below, the Sun on the horizon.
function itSunCol(u,v){
 const hz=.62, sx=.58;
 if(v<hz){const k=v/hz, stops=[[31,46,96],[96,62,130],[214,98,96],[246,170,80]];const f=k*3, i=Math.min(2,Math.floor(f));let c=itMix(stops[i],stops[i+1],f-i);
  const d=Math.hypot((u-sx)*1.4,(v-hz)*2.2), g=Math.exp(-d*d*18);c=itMix(c,[255,226,150],g*.9);return c;}
 const k=(v-hz)/(1-hz);let c=itMix([120,60,92],[34,32,64],Math.min(1,k*1.3));
 const col=Math.exp(-Math.pow((u-sx)/(.05+.12*k),2));c=itMix(c,[250,180,100],col*.75*(1-k*.6));return c;}
// The other scenes in the fan of everything you might be seeing instead: flat colour fields with a horizon.
const IT_SCENES=[
 {sky:[34,92,64],ground:[18,52,36],mark:'trees'},{sky:[18,24,58],ground:[10,14,34],mark:'stars'},
 {sky:[176,52,48],ground:[120,34,32],mark:'door'},{sky:[120,190,222],ground:[226,196,140],mark:'sea'},
 {sky:[214,226,236],ground:[244,248,252],mark:'hills'},{sky:[92,70,120],ground:[46,36,64],mark:'moon'}];
function itScene(ctx,x,y,w,h,sc,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w,h)*.06);ctx.clip();
 ctx.fillStyle=itRgb(sc.sky);ctx.fillRect(x,y,w,h);ctx.fillStyle=itRgb(sc.ground);ctx.fillRect(x,y+h*.66,w,h*.34);
 ctx.fillStyle=itRgb(itMix(sc.ground,[0,0,0],.3));
 if(sc.mark==='trees')for(let i=0;i<6;i++){const tx=x+w*(.1+i*.16),th=h*(.22+.08*Math.sin(i*2.1));ctx.beginPath();ctx.moveTo(tx-w*.05,y+h*.67);ctx.lineTo(tx,y+h*.67-th);ctx.lineTo(tx+w*.05,y+h*.67);ctx.fill();}
 if(sc.mark==='stars'){ctx.fillStyle='rgba(255,255,240,.9)';for(let i=0;i<14;i++){const sx=x+w*((i*.377)%1),sy=y+h*((i*.613)%.6);ctx.beginPath();ctx.arc(sx,sy,Math.max(.8,w*.008),0,TAU);ctx.fill();}}
 if(sc.mark==='door'){ctx.fillStyle=itRgb([70,22,22]);ctx.fillRect(x+w*.62,y+h*.3,w*.16,h*.36);ctx.fillStyle=itRgb([150,44,40]);ctx.fillRect(x,y+h*.64,w,h*.04);}
 if(sc.mark==='sea'){ctx.fillStyle=itRgb([40,120,170]);ctx.fillRect(x,y+h*.52,w,h*.14);}
 if(sc.mark==='hills'){ctx.fillStyle=itRgb([190,206,222]);ctx.beginPath();ctx.moveTo(x,y+h*.7);ctx.quadraticCurveTo(x+w*.3,y+h*.42,x+w*.6,y+h*.66);ctx.quadraticCurveTo(x+w*.8,y+h*.5,x+w,y+h*.62);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.fill();}
 if(sc.mark==='moon'){ctx.fillStyle='rgba(250,240,210,.95)';ctx.beginPath();ctx.arc(x+w*.7,y+h*.28,Math.min(w,h)*.09,0,TAU);ctx.fill();}
 ctx.restore();}
// A sunset drawn richly: banded sky, a glowing Sun on the horizon, soft cloud streaks and a shimmering path on the sea.
// The scenes a dark room rules out, drawn simply: 'wall' (red bricks), 'face' (an oval face), 'beach' (sky, sea, sand).
function itRuled(ctx,x,y,w,h,kind,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w,h)*.06);ctx.clip();
 if(kind==='wall'){ctx.fillStyle='#b4433a';ctx.fillRect(x,y,w,h);ctx.strokeStyle='rgba(250,226,210,.55)';ctx.lineWidth=Math.max(1,h*.02);const bh=h/6;
  for(let j=0;j<6;j++){ctx.beginPath();ctx.moveTo(x,y+j*bh);ctx.lineTo(x+w,y+j*bh);ctx.stroke();for(let i=0;i<5;i++){const bx=x+w*(i+(j%2?.5:0))/4;ctx.beginPath();ctx.moveTo(bx,y+j*bh);ctx.lineTo(bx,y+(j+1)*bh);ctx.stroke();}}}
 if(kind==='face'){ctx.fillStyle='#dfe6ec';ctx.fillRect(x,y,w,h);const fx=x+w/2, fy=y+h*.52, fr=h*.34;ctx.fillStyle='#e8b996';ctx.beginPath();ctx.ellipse(fx,fy,fr*.78,fr,0,0,TAU);ctx.fill();
  ctx.fillStyle='#4a3428';ctx.beginPath();ctx.ellipse(fx,fy-fr*.72,fr*.8,fr*.36,0,Math.PI,TAU);ctx.fill();
  ctx.fillStyle='#2b2f36';for(const sx of [-1,1]){ctx.beginPath();ctx.arc(fx+sx*fr*.3,fy-fr*.08,Math.max(1.2,fr*.08),0,TAU);ctx.fill();}
  ctx.strokeStyle='#9a5a4a';ctx.lineWidth=Math.max(1,fr*.06);ctx.lineCap='round';ctx.beginPath();ctx.arc(fx,fy+fr*.22,fr*.3,.25*Math.PI,.75*Math.PI);ctx.stroke();}
 if(kind==='beach'){ctx.fillStyle='#8fcbe8';ctx.fillRect(x,y,w,h*.5);ctx.fillStyle='#2e86b8';ctx.fillRect(x,y+h*.5,w,h*.2);ctx.fillStyle='#ecd29a';ctx.fillRect(x,y+h*.7,w,h*.3);
  ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=Math.max(1,h*.025);ctx.beginPath();for(let q=0;q<=20;q++){const xx=x+w*q/20, yy=y+h*.7+Math.sin(q*1.3)*h*.02;q?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();
  ctx.fillStyle='#ffe08a';ctx.beginPath();ctx.arc(x+w*.78,y+h*.2,h*.09,0,TAU);ctx.fill();}
 ctx.restore();}
function itSunset(ctx,x,y,w,h,t,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w,h)*.04);ctx.clip();
 const hz=y+h*.62, sx=x+w*.58, sky=ctx.createLinearGradient(0,y,0,hz);
 [[0,[31,46,96]],[.34,[96,62,130]],[.68,[214,98,96]],[1,[246,170,80]]].forEach(([k,c])=>sky.addColorStop(k,itRgb(c)));ctx.fillStyle=sky;ctx.fillRect(x,y,w,hz-y);
 const sea=ctx.createLinearGradient(0,hz,0,y+h);sea.addColorStop(0,'rgb(120,60,92)');sea.addColorStop(1,'rgb(34,32,64)');ctx.fillStyle=sea;ctx.fillRect(x,hz,w,y+h-hz);
 ctx.globalCompositeOperation='screen';
 const glow=ctx.createRadialGradient(sx,hz,0,sx,hz,w*.42);glow.addColorStop(0,'rgba(255,214,140,.95)');glow.addColorStop(.25,'rgba(255,160,90,.45)');glow.addColorStop(1,'rgba(255,120,80,0)');ctx.fillStyle=glow;ctx.fillRect(x,y,w,h);
 ctx.globalCompositeOperation='source-over';
 for(let i=0;i<5;i++){const cy=y+h*(.18+i*.085), cw=w*(.28+.1*Math.sin(i*1.7)), cx=x+w*((.2+i*.23+t*.004)%1.1)-w*.05;
  ctx.fillStyle=`rgba(${i<2?'120,80,140':'250,150,110'},${.28-.03*i})`;ctx.beginPath();ctx.ellipse(cx,cy,cw/2,h*.012+h*.006*(i%2),0,0,TAU);ctx.fill();}
 ctx.fillStyle='rgba(255,236,190,1)';ctx.beginPath();ctx.arc(sx,hz,Math.min(w,h)*.07,Math.PI,TAU);ctx.fill();
 for(let k=0;k<16;k++){const v=k/16, yy=hz+(y+h-hz)*(v*v*.9+.02), half=w*(.03+.12*v)*(.7+.3*Math.sin(t*1.3+k*1.9));
  ctx.fillStyle=`rgba(255,196,120,${.75-.6*v})`;ctx.fillRect(sx-half,yy,half*2,Math.max(1,h*.006*(1+v)));}
 ctx.restore();}
// A switch as a soft shaded sphere: warm and glowing when on, slate when off.
function itNode(ctx,x,y,r,on,a=1,col){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;const base=col||(on?[239,111,94]:[93,107,120]);
 if(on){const g=ctx.createRadialGradient(x,y,r*.4,x,y,r*2.4);g.addColorStop(0,'rgba(255,170,120,.55)');g.addColorStop(1,'rgba(255,170,120,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*2.4,0,TAU);ctx.fill();}
 const s=ctx.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);s.addColorStop(0,itRgb(itMix(base,[255,255,255],.55)));s.addColorStop(.55,itRgb(base));s.addColorStop(1,itRgb(itMix(base,[0,0,0],.38)));
 ctx.fillStyle=s;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
// A link from (x0, y0) to (x1, y1), bent by bend (a fraction of its length), with a small arrowhead short of the target.
function itLink(ctx,x0,y0,x1,y1,r,col='rgba(251,244,230,.7)',lw=2,a=1,bend=0,dash=null){if(a<=0)return;
 const dx=x1-x0, dy=y1-y0, L=Math.hypot(dx,dy)||1, mx=(x0+x1)/2-dy*bend, my=(y0+y1)/2+dx*bend;
 const q=(u)=>[(1-u)*(1-u)*x0+2*(1-u)*u*mx+u*u*x1,(1-u)*(1-u)*y0+2*(1-u)*u*my+u*u*y1], u1=1-(r*1.35)/L, u0=(r*1.15)/L;
 ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';if(dash)ctx.setLineDash(dash);
 ctx.beginPath();for(let k=0;k<=24;k++){const u=u0+(u1-u0)*k/24,[px,py]=q(u);k?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();ctx.setLineDash([]);
 const [ax,ay]=q(u1),[bx,by]=q(u1-.04), an=Math.atan2(ay-by,ax-bx), hs=Math.max(5,lw*3);
 ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax-Math.cos(an-.5)*hs,ay-Math.sin(an-.5)*hs);ctx.lineTo(ax-Math.cos(an+.5)*hs,ay-Math.sin(an+.5)*hs);ctx.closePath();ctx.fill();ctx.restore();}
function itPanel(ctx,x,y,w,h,col,a=1,r){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle='rgba(20,40,36,.12)';ctx.beginPath();ctx.roundRect(x+3,y+5,w,h,r??Math.min(w,h)*.06);ctx.fill();
 ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(x,y,w,h,r??Math.min(w,h)*.06);ctx.fill();ctx.restore();}
// Eight switches on a ring, numbered so switches 0 to 3 sit on the right half and 4 to 7 on the left.
function itRingPos(cx,cy,R,n=8){return Array.from({length:n},(_,i)=>{const an=-Math.PI/2+Math.PI/n+i*TAU/n;return [cx+R*Math.cos(an),cy+R*Math.sin(an)];});}
// A wiring drawn on positions P: each switch's inputs as links into it; links crossing the cut mask in coral.
function itWiring(ctx,net,P,r,a=1,cut=null,cutA=1,lw=2){if(a<=0)return;net.forEach((inp,i)=>inp.forEach(j=>{if(j===i)return;
 const crosses=cut!==null&&((cut>>i&1)!==(cut>>j&1));const [x0,y0]=P[j],[x1,y1]=P[i];const near=inp.length===1||Math.abs(i-j)===1||Math.abs(i-j)===net.length-1;
 itLink(ctx,x0,y0,x1,y1,r,crosses?`rgba(239,111,94,${.35+.65*cutA})`:'rgba(251,244,230,.72)',crosses?lw+1:lw,a,near?.12:0,crosses&&cutA>.5?[5,5]:null);}));}
// A brain seen from the left side, front to the left, s pixels to a unit (it spans about 2 by 1.7 units): the cerebrum
// with its folds, the cerebellum tucked under the back, the brainstem. hl names a part to light: 'cerebellum', 'back'
// or 'cortex', with strength k.
const IT_BRAIN=[[-1.0,.02],[-.93,-.36],[-.66,-.62],[-.28,-.78],[.12,-.8],[.5,-.68],[.8,-.44],[.97,-.12],[.98,.14],[.86,.3],[.6,.32],[.34,.36],[.12,.46],[-.16,.48],[-.42,.4],[-.56,.26],[-.7,.3],[-.9,.24]];
function itBrainPath(ctx,cx,cy,s){const P=IT_BRAIN.map(([x,y])=>[cx+x*s,cy+y*s]);ctx.beginPath();const n=P.length;
 for(let i=0;i<n;i++){const p0=P[(i-1+n)%n],p1=P[i],p2=P[(i+1)%n],p3=P[(i+2)%n];if(!i)ctx.moveTo(p1[0],p1[1]);
  ctx.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1]);}ctx.closePath();}
function itInBrain(x,y){let c=false;const P=IT_BRAIN;for(let i=0,j=P.length-1;i<P.length;j=i++){const [xi,yi]=P[i],[xj,yj]=P[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;}
// The direction the folds run at (x, y) in brain units: round the brain's middle, like the outline, except along the
// central groove (top to bottom) and in the temporal lobe below the lateral groove (parallel to it).
function itFoldDir(x,y){const temporal=y>.16-(x+.5)*.38&&x>-.62&&x<.62, cs=Math.abs(x-(.06-(y+.8)*.26))<.1&&y<.05;
 if(temporal)return -.36;if(cs)return Math.PI/2-.26;return Math.atan2(y-.12,x+.02)+Math.PI/2;}
function itSulcus(ctx,pts,cx,cy,s,lw){if(pts.length<3)return;const path=()=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(cx+x*s,cy+y*s):ctx.moveTo(cx+x*s,cy+y*s));};
 ctx.lineCap='round';ctx.lineJoin='round';path();ctx.strokeStyle='rgba(255,238,228,.42)';ctx.lineWidth=lw*1.9;ctx.save();ctx.translate(-lw*.5,-lw*.8);ctx.stroke();ctx.restore();
 path();ctx.strokeStyle='rgba(150,88,78,.5)';ctx.lineWidth=lw;ctx.stroke();}
function itBrain(ctx,cx,cy,s,hl,k=0,a=1,dmg=0){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;
 // Brainstem behind, short and tapering forward-down; then the cerebellum tucked under the back.
 const stem=ctx.createLinearGradient(cx+.2*s,0,cx+.44*s,0);stem.addColorStop(0,'#b98a80');stem.addColorStop(.5,'#d6aca1');stem.addColorStop(1,'#b07e74');ctx.fillStyle=stem;
 ctx.beginPath();ctx.moveTo(cx+.16*s,cy+.36*s);ctx.bezierCurveTo(cx+.2*s,cy+.56*s,cx+.2*s,cy+.7*s,cx+.17*s,cy+.84*s);ctx.quadraticCurveTo(cx+.26*s,cy+.9*s,cx+.34*s,cy+.85*s);ctx.bezierCurveTo(cx+.36*s,cy+.7*s,cx+.42*s,cy+.56*s,cx+.5*s,cy+.38*s);ctx.fill();
 const kc=hl==='cerebellum'?k:0, ex=cx+.66*s, ey=cy+.44*s, rx=.3*s, ry=.19*s;ctx.save();ctx.beginPath();ctx.ellipse(ex,ey,rx,ry,-.18,0,TAU);
 const cg=ctx.createRadialGradient(ex-rx*.3,ey-ry*.5,0,ex,ey,rx*1.1);cg.addColorStop(0,'#ecc8bc');cg.addColorStop(1,'#b8887e');ctx.fillStyle=cg;ctx.fill();ctx.clip();
 if(kc>0){const hg=ctx.createRadialGradient(ex,ey,0,ex,ey,rx*1.2);hg.addColorStop(0,`rgba(242,177,52,${.4*kc})`);hg.addColorStop(1,`rgba(242,177,52,${.22*kc})`);ctx.fillStyle=hg;ctx.fillRect(ex-rx*1.3,ey-ry*1.4,rx*2.6,ry*2.8);}
 for(let i=0;i<20;i++){const yy=ey-ry+i*ry*.105;ctx.beginPath();for(let q=0;q<=36;q++){const xx=ex-rx*1.05+q*rx*.06, bow=-Math.pow((xx-ex)/rx,2)*ry*.25;q?ctx.lineTo(xx,yy+bow+Math.sin(q*.9+i)*s*.003):ctx.moveTo(xx,yy+bow);}
  ctx.strokeStyle='rgba(255,236,226,.35)';ctx.lineWidth=Math.max(.8,s*.006);ctx.stroke();ctx.save();ctx.translate(0,Math.max(1,s*.006));ctx.strokeStyle='rgba(120,70,62,.5)';ctx.lineWidth=Math.max(.7,s*.005);ctx.stroke();ctx.restore();}
 if(dmg>0){const dg=ctx.createLinearGradient(ex,0,ex+rx,0);dg.addColorStop(0,'rgba(236,232,226,0)');dg.addColorStop(.35,`rgba(236,232,226,${.85*dmg})`);dg.addColorStop(1,`rgba(236,232,226,${.9*dmg})`);ctx.fillStyle=dg;ctx.fillRect(ex-rx*.2,ey-ry*1.4,rx*1.5,ry*2.8);}
 ctx.restore();
 if(kc>0){ctx.save();ctx.globalCompositeOperation='screen';const gg=ctx.createRadialGradient(ex,ey,rx*.5,ex,ey,rx*1.7);gg.addColorStop(0,`rgba(242,177,52,${.35*kc})`);gg.addColorStop(1,'rgba(242,177,52,0)');ctx.fillStyle=gg;ctx.beginPath();ctx.arc(ex,ey,rx*1.7,0,TAU);ctx.fill();ctx.restore();}
 // The cerebrum: shaded from above and the front, folds that follow its layout, then its two main grooves.
 itBrainPath(ctx,cx,cy,s);const g=ctx.createRadialGradient(cx-.35*s,cy-.45*s,.1*s,cx,cy,1.25*s);g.addColorStop(0,'#f4dcd2');g.addColorStop(.55,'#e4b9ab');g.addColorStop(1,'#c18b7d');ctx.fillStyle=g;ctx.fill();
 ctx.save();itBrainPath(ctx,cx,cy,s);ctx.clip();
 if(hl==='back'||hl==='cortex'){const gx=hl==='back'?cx+.72*s:cx, gy=cy-.12*s, rr=hl==='back'?.5*s:1.3*s;const hg=ctx.createRadialGradient(gx,gy,0,gx,gy,rr);hg.addColorStop(0,`rgba(15,150,130,${.7*k})`);hg.addColorStop(1,'rgba(15,150,130,0)');ctx.fillStyle=hg;ctx.fillRect(cx-1.1*s,cy-.9*s,2.2*s,1.5*s);}
 const lw=Math.max(1.1,s*.014);
 for(let i=0;i<30;i++){let x=-.92+((.5+i*.7548777)%1)*1.86, y=-.74+((.5+i*.5698403)%1)*1.2;if(!itInBrain(x,y))continue;
  const L=.2+.16*((i*.381)%1), pts=[[x,y]];let arc=0;
  for(const dir of [1,-1]){let px=x, py=y;for(let q=0;q<26&&arc<L*2;q++){const an=itFoldDir(px,py)+.32*Math.sin(arc*18+i*1.9);px+=dir*Math.cos(an)*.011;py+=dir*Math.sin(an)*.011;arc+=.011;if(!itInBrain(px,py))break;dir>0?pts.push([px,py]):pts.unshift([px,py]);}}
  itSulcus(ctx,pts,cx,cy,s,lw*(.75+.5*((i*.27)%1)));}
 const groove=(pts)=>{const n=pts.length;for(let q=0;q+1<n;q+=3){const u=(q+1.5)/n;itSulcus(ctx,pts.slice(q,Math.min(n,q+5)),cx,cy,s,lw*(.5+1.1*Math.sin(Math.PI*u)));}};
 groove(Array.from({length:30},(_,q)=>{const u=q/29;return [-.54+u*.84,.2-u*.27+Math.sin(u*TAU)*.035-Math.pow(u,3)*.08];}));
 groove(Array.from({length:30},(_,q)=>{const u=q/29;return [.09-u*.26+Math.sin(u*12)*.018,-.79+u*.82];}));
 const sh=ctx.createLinearGradient(0,cy+.05*s,0,cy+.5*s);sh.addColorStop(0,'rgba(80,40,40,0)');sh.addColorStop(1,'rgba(80,40,40,.22)');ctx.fillStyle=sh;ctx.fillRect(cx-1.1*s,cy-.9*s,2.2*s,1.5*s);
 ctx.restore();itBrainPath(ctx,cx,cy,s);ctx.strokeStyle='rgba(120,74,66,.55)';ctx.lineWidth=Math.max(1,s*.009);ctx.stroke();ctx.restore();}
// A figure-eight magnetic coil with its handle, seen from the side, above (x, y).
function itCoil(ctx,x,y,s,flash=0){ctx.save();
 if(flash>0){const g=ctx.createRadialGradient(x,y+s*.25,0,x,y+s*.25,s*1.1);g.addColorStop(0,`rgba(255,220,140,${.85*flash})`);g.addColorStop(1,'rgba(255,220,140,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y+s*.25,s*1.1,0,TAU);ctx.fill();}
 ctx.fillStyle='#46607a';ctx.beginPath();ctx.moveTo(x-s*.1,y-s*.05);ctx.lineTo(x+s*.55,y-s*1.0);ctx.lineTo(x+s*.75,y-s*.92);ctx.lineTo(x+s*.12,y);ctx.closePath();ctx.fill();
 for(const sx of [-1,1]){const ex=x+sx*s*.44;const g=ctx.createLinearGradient(0,y-s*.2,0,y+s*.2);g.addColorStop(0,'#6f8aa6');g.addColorStop(1,'#34495e');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(ex,y,s*.46,s*.17,0,0,TAU);ctx.fill();
  ctx.strokeStyle='rgba(222,160,90,.85)';ctx.lineWidth=Math.max(1,s*.025);for(const k of [.8,.6,.4]){ctx.beginPath();ctx.ellipse(ex,y-s*.01,s*.46*k,s*.17*k,0,0,TAU);ctx.stroke();}}
 ctx.restore();}
function drawIit(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||17)-1,since:c?c.end-c.start:14};}
 const small=w<520, tall=h>w*1.05, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||17)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since, fi=(t0,d=.7)=>clamp((t-t0)/d);
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const tag=(s,x,y,a=1)=>{if(!labels||!s||a<=.02)return;ctx.save();ctx.globalAlpha=Math.min(1,a*1.4);ctx.font=`700 ${size}px ${FONT}`;const hw=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+10,h-size-6),{align:'center',size,weight:700,color:'rgba(29,43,58,.94)'});ctx.restore();};
 const cx=w/2, cy=h*.5, m=Math.min(w,h), r=Math.max(7,Math.min(17,m*.034));
 const pic=['sunset','claim','experience','sensor','chip','cut','ring','weakest','varied','cerebellum','wiring','count','test','grid','computer','debate','open'][stage]||'open';
 const tick=Math.floor(t/.8), seed=[1,0,1,1,0,0,0,0];
 const chip=(x,y,cw,chh,nx,ny,img,a=1,shift=0)=>{if(a<=0)return;ctx.save();ctx.globalAlpha*=a;itPanel(ctx,x,y,cw,chh,'#20262e',1,Math.min(cw,chh)*.05);
  ctx.fillStyle=IT.gold;const pins=Math.max(4,Math.round(nx/1.5));for(let k=0;k<pins;k++){const px=x+cw*(k+.5)/pins;ctx.fillRect(px-2,y-5,4,5);ctx.fillRect(px-2,y+chh,4,5);}
  const pad=Math.min(cw,chh)*.07, gw=(cw-2*pad)/nx, gh=(chh-2*pad)/ny, cell=Math.min(gw,gh);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const u=(i+.5)/nx, v=(j+.5)/ny, c=img(u,v), px=x+pad+i*gw+(i>=nx/2?shift:0), py=y+pad+j*gh;
   const g=ctx.createLinearGradient(px,py,px,py+gh);g.addColorStop(0,itRgb(itMix(c,[255,255,255],.18)));g.addColorStop(1,itRgb(itMix(c,[0,0,0],.18)));ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(px+cell*.08,py+cell*.08,gw-cell*.16,gh-cell*.16,cell*.18);ctx.fill();}
  ctx.restore();};
 const sceneImg=k=>(u,v)=>{if(k<0)return itSunCol(u,v);const sc=IT_SCENES[k%IT_SCENES.length];if(v>.66)return sc.ground;
  if(sc.mark==='stars'&&((Math.floor(u*14)*7+Math.floor(v*9)*3)%11===0))return [240,240,220];
  if(sc.mark==='moon'&&Math.hypot(u-.7,v-.28)<.1)return [250,240,210];if(sc.mark==='door'&&u>.62&&u<.78&&v>.3)return [70,22,22];
  if(sc.mark==='sea'&&v>.52)return [40,120,170];if(sc.mark==='trees'&&v>.46&&Math.abs(((u*6.2)%1)-.5)<(v-.46)*1.2)return [14,40,28];return sc.sky;};
 // The poster: a camera chip's separate coloured dots on the left melting into one linked, glowing web on the right.
 if(preview){ctx.fillStyle=IT.deep;ctx.fillRect(0,0,w,h);const nx=22, ny=12, gw=w/nx*.9, gy=h/ny*.82, ox=w*.05, oy=h*.09, P=[];
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const u=i/(nx-1), c=itSunCol((i+.5)/nx,(j+.5)/ny), x=ox+i*gw+gw/2, y=oy+j*gy+gy/2;
   if(u<.45){ctx.fillStyle=itRgb(c);ctx.beginPath();ctx.roundRect(x-gw*.38,y-gy*.38,gw*.76,gy*.76,gw*.14);ctx.fill();}
   else{const jit=(u-.45)*1.6, jx=x+Math.sin(i*3.1+j*1.7)*gw*.45*jit, jy=y+Math.cos(i*1.3+j*2.9)*gy*.45*jit;P.push([jx,jy,c,u]);}}
  ctx.globalCompositeOperation='screen';
  P.forEach(([x,y,c,u],k)=>{for(const q of [k+1,k+ny,k+ny+1,k+3*ny-2]){const o=P[q];if(!o)continue;const d=Math.hypot(o[0]-x,o[1]-y);if(d>gw*3.2)continue;ctx.strokeStyle=itRgb(itMix(c,[255,230,190],.4),.18+.5*(u-.45));ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(o[0],o[1]);ctx.stroke();}});
  ctx.globalCompositeOperation='source-over';P.forEach(([x,y,c,u])=>itNode(ctx,x,y,Math.min(gw,gy)*(.26+.12*(u-.45)),false,1,c));return;}
 if(pic==='sunset'){
  // A sunset and, held up to it, a phone whose screen is the same sunset as a grid of dots; the dots come into focus
  // on the second line.
  const sw=tall?w*.86:w*.5, sh=tall?h*.4:h*.66, sx=tall?w*.07:w*.06, sy=tall?h*.07:h*.17;itSunset(ctx,sx,sy,sw,sh,t);
  const pw=tall?Math.min(w*.38,h*.42/1.9):Math.min(w*.22,h*.4), ph=pw*1.9, px=tall?cx-pw/2:w*.68, py=tall?h*.5:cy-ph/2, k=fi(.3,1.2);
  ctx.save();ctx.globalAlpha=k;itPanel(ctx,px,py,pw,ph,'#14181e',1,pw*.14);ctx.restore();
  const z=fi(at(1),1.2);chip(px+pw*.07,py+ph*.06,pw*.86,ph*.88,Math.round(10+6*z),Math.round(18+12*z),itSunCol,k);
  tag('millions of dots',px+pw/2,py+ph+size+6,fi(at(1)));tag('does it see?',tall?cx:sx+sw/2,tall?sy-size:sy+sh+size+8,fi(at(2)));}
 else if(pic==='claim'||pic==='open'){
  // The ring of switches glowing as one, then an outline round them all.
  const R=Math.min(m*.26,w*.26), P=itRingPos(cx,cy,R), net=Physics.iitNet(pic==='open'?'web':'ring'), s=Physics.iitRun(net,seed,tick%8);
  itPanel(ctx,cx-R*1.6,cy-R*1.5,R*3.2,R*3,IT.deep,1,R*.3);
  const one=pic==='claim'?fi(at(1),1.2):fi(.3,1.5);ctx.save();ctx.globalAlpha=one;const g=ctx.createRadialGradient(cx,cy,R*.2,cx,cy,R*1.35);g.addColorStop(0,'rgba(242,177,52,.0)');g.addColorStop(.8,'rgba(242,177,52,.22)');g.addColorStop(1,'rgba(242,177,52,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R*1.35,0,TAU);ctx.fill();
  ctx.strokeStyle='rgba(242,177,52,.85)';ctx.lineWidth=2.5;ctx.setLineDash([8,7]);ctx.beginPath();ctx.arc(cx,cy,R*1.28,0,TAU);ctx.stroke();ctx.restore();
  itWiring(ctx,net,P,r,fi(.2,1));P.forEach(([x,y],i)=>itNode(ctx,x,y,r,!!s[i],fi(.1*i,.6)));
  if(pic==='claim'){tag('acting as one',cx,cy-R*1.5-size,fi(at(1)));tag('integrated information',cx,cy+R*1.5+size+4,fi(at(2)));}
  else{tag('one whole',cx,cy-R*1.5-size,fi(.5));tag('an amount, like mass?',cx,cy+R*1.5+size+4,fi(at(1))*(t<at(2)?1:0));tag('still open',cx,cy+R*1.5+size+4,fi(at(2)));}}
 else if(pic==='experience'){
  // One scene that holds sight, sound and touch at once; then a fan of the other scenes it might have been.
  const fw=tall?w*.74:Math.min(w*.42,h*.7*1.5), fh=fw/1.5, fx=cx-fw/2, fy=cy-fh/2+fh*.12, k=fi(at(2),1.6);
  for(let i=0;i<6;i++){const ki=fi(at(2)+i*.2,.7), an=(i-2.5)*.12*ki, ox=(i-2.5)*fw*(tall?.07:.13)*ki, oy=Math.abs(i-2.5)*fh*.03*ki-fh*.16*ki, sc=.66;ctx.save();ctx.translate(cx+ox,cy+oy);ctx.rotate(an);itScene(ctx,-fw*sc/2,-fh*sc/2,fw*sc,fh*sc,IT_SCENES[i],ki*.95);ctx.restore();}
  ctx.save();ctx.translate(cx,cy+fh*.16*k);ctx.scale(1-.24*k,1-.24*k);ctx.translate(-cx,-cy);itSunset(ctx,fx,fy,fw,fh,t,1);
  const s1=fi(at(0)+1.2);ctx.save();ctx.beginPath();ctx.roundRect(fx,fy,fw,fh,fh*.04);ctx.clip();ctx.strokeStyle=`rgba(251,244,230,${.55*s1})`;ctx.lineWidth=2;
  const warm=ctx.createLinearGradient(0,fy+fh*.82,0,fy+fh);warm.addColorStop(0,'rgba(242,177,52,0)');warm.addColorStop(1,`rgba(242,177,52,${.55*s1})`);ctx.fillStyle=warm;ctx.fillRect(fx,fy+fh*.8,fw,fh*.2);ctx.restore();
  ctx.save();ctx.strokeStyle=IT.cream;ctx.lineWidth=4;ctx.globalAlpha=fi(at(1));ctx.beginPath();ctx.roundRect(fx-4,fy-4,fw+8,fh+8,fh*.05);ctx.stroke();ctx.restore();
  ctx.restore();
  tag('one scene',cx,fy-size-8,fi(at(1))*(t<at(2)?1:0));tag('one of countless',cx,fy+fh+size+16,k);}
 else if(pic==='sensor'){
  // A porch lamp with a light sensor under a sky that darkens; the lamp comes on. Then a dark room, and the scenes it
  // rules out.
  const k=fi(.6,4), left=fi(at(2),1.2), wx=tall?w*.08:w*.08+(w*.28-w*.08)*(1-left), ww=tall?w*.84:w*.44, wy=tall?h*.04:h*.14, wh=tall?h*.36:h*.72;
  itPanel(ctx,wx,wy,ww,wh,'#e9dcc4',1);const sky=ctx.createLinearGradient(0,wy,0,wy+wh*.6);sky.addColorStop(0,itRgb(itMix([110,170,220],[22,30,62],k)));sky.addColorStop(1,itRgb(itMix([190,220,240],[96,62,110],k)));
  ctx.fillStyle=sky;ctx.beginPath();ctx.roundRect(wx+ww*.1,wy+wh*.08,ww*.8,wh*.48,8);ctx.fill();if(k>.4){ctx.fillStyle=`rgba(255,250,230,${(k-.4)*1.4})`;for(let q=0;q<9;q++){ctx.beginPath();ctx.arc(wx+ww*(.16+((q*.377)%1)*.68),wy+wh*(.12+((q*.613)%1)*.3),Math.max(1,ww*.006),0,TAU);ctx.fill();}}ctx.fillStyle='#c9b48f';ctx.fillRect(wx,wy+wh*.62,ww,wh*.38);
  const lx=wx+ww*.5, ly=wy+wh*.66, on=k>.7?1:0, lr=ww*.06;
  if(on){const g=ctx.createRadialGradient(lx,ly+lr,0,lx,ly+lr,ww*.45);g.addColorStop(0,'rgba(255,214,120,.75)');g.addColorStop(1,'rgba(255,214,120,0)');ctx.fillStyle=g;ctx.fillRect(wx,wy,ww,wh);}
  ctx.fillStyle='#3b3f46';ctx.fillRect(lx-lr*.2,ly-lr*1.4,lr*.4,lr*1.1);ctx.fillRect(lx-lr*.9,ly-lr*1.6,lr*1.8,lr*.3);ctx.fillRect(lx-lr*1.2,ly-lr*.4,lr*2.4,lr*.4);ctx.fillStyle=on?'#ffe3a0':'#d8d2c4';ctx.beginPath();ctx.roundRect(lx-lr,ly,lr*2,lr*2.4,lr*.3);ctx.fill();ctx.strokeStyle='#3b3f46';ctx.lineWidth=2;ctx.stroke();
  const ex=lx+ww*.2, ey=ly+lr*.4;ctx.fillStyle='#3b3f46';ctx.beginPath();ctx.roundRect(ex-lr*.7,ey,lr*1.4,lr*.9,4);ctx.fill();ctx.fillStyle=on?'#7d8a99':'#f6f1e4';ctx.beginPath();ctx.arc(ex,ey,lr*.5,Math.PI,TAU);ctx.fill();
  tag('a light sensor',ex,ey+lr*2.2,fi(at(0)+.4)*(t<at(1)?1:0));tag('light or dark: one bit',wx+ww/2,wy+wh+size+6,fi(at(1)));
  const dx=tall?w*.2:w*.6, dw=tall?w*.6:w*.32, dh=dw/1.5, dy=tall?h*.6:cy-dh/2;
  itPanel(ctx,dx,dy+dh*.1,dw,dh,'#0d1016',left);ctx.save();ctx.globalAlpha=left;ctx.strokeStyle='rgba(120,130,150,.55)';ctx.lineWidth=2;ctx.strokeRect(dx+dw*.62,dy+dh*.4,dw*.18,dh*.62);ctx.restore();
  ['wall','face','beach'].forEach((kind,i)=>{const a=fi(at(2)+1+i*.9,.6), cw2=dw*.36, ch2=cw2/1.3, ox=dx+dw*(.18+i*.32)-cw2/2, oy=dy-ch2*.55-(i===1?ch2*.12:0);if(a<=0)return;
   ctx.save();ctx.translate(ox+cw2/2,oy+ch2/2);ctx.rotate((i-1)*.1);itRuled(ctx,-cw2/2,-ch2/2,cw2,ch2,kind,a);ctx.strokeStyle=`rgba(29,43,58,${.85*a})`;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-cw2*.42,-ch2*.42);ctx.lineTo(cw2*.42,ch2*.42);ctx.stroke();ctx.restore();});tag('you rule out countless scenes',dx+dw/2,dy+dh*1.1+size+10,left);}
 else if(pic==='chip'||pic==='cut'){
  // A camera chip: a grid of sensors showing the sunset (then, on the second line of the chip chapter, other pictures
  // in turn); cut down the middle, its halves part and each still shows its half.
  const cw=tall?w*.84:Math.min(w*.6,h*.75*1.5), chh=cw/1.5, x0=cx-cw/2, y0=cy-chh/2-(tall?h*.03:0);
  const flip=pic==='chip'&&t>at(1)+.4&&t<at(2)?Math.floor((t-at(1)-.4)/1.1)%IT_SCENES.length:-1;
  const part=pic==='cut'?fi(at(1),1.2)*cw*.08:0, nx=small?14:20, ny=small?9:13;
  if(pic==='cut'){const img=sceneImg(-1), hw=cw/2-2;chip(x0-part,y0,hw,chh,nx/2,ny,(u,v)=>img(u/2,v),1);chip(cx+2+part,y0,hw,chh,nx/2,ny,(u,v)=>img(.5+u/2,v),1);}
  else chip(x0,y0,cw,chh,nx,ny,sceneImg(flip),1);
  if(pic==='chip'){tag('a million sensors',cx,y0-size-10,fi(at(0)+.3));tag('more pictures than atoms',cx,y0+chh+size+14,fi(at(1))*(t<at(2)?1:0));tag('integration: none?',cx,y0+chh+size+14,fi(at(2)));}
  else{const a=fi(at(0)+.6,1)*(1-fi(at(1),.8));if(a>0){ctx.save();ctx.strokeStyle=IT.coral;ctx.lineWidth=3;ctx.setLineDash([9,7]);ctx.globalAlpha=a;const yy=y0-14+(chh+28)*fi(at(0)+.6,1.6);ctx.beginPath();ctx.moveTo(cx,y0-14);ctx.lineTo(cx,yy);ctx.stroke();ctx.restore();}
   tag('cut in two',cx,y0-size-10,fi(at(0)+.6)*(t<at(1)?1:0));tag('each half: same as before',cx,y0-size-10,fi(at(1)));tag('nothing lost',cx,y0+chh+size+14,fi(at(2)));}}
 else if(pic==='ring'||pic==='weakest'||pic==='varied'){
  // Eight switches on a ring. Ring: each copies the one before, the pattern moving on round the ring; a cut into two
  // halves, its two crossing links in coral. Weakest: cuts sweep through; two separate rings of four; the ring's
  // weakest cut. Varied: every switch copying one; then a web, each switch fed by three others.
  const R=Math.min(m*(tall?.28:.25),w*.25), oy=tall?-h*.02:0;itPanel(ctx,cx-R*1.75,cy+oy-R*1.55,R*3.5,R*3.1,IT.deep,1,R*.3);
  let net=Physics.iitNet('ring'), P=itRingPos(cx,cy+oy,R), cut=null, cutA=0, cutLine=null;
  if(pic==='ring'){cutA=fi(at(1),1);if(cutA>0){cut=0b1111;cutLine=1;}}
  if(pic==='weakest'){const sweep=t>at(0)+.6&&t<at(1);const pair=t>=at(1)&&t<at(2), fin=t>=at(2);
   if(sweep){const k=[2,3,1][Math.floor((t-at(0)-.6)/1.1)%3];cut=((0b1111<<k)|(0b1111>>(8-k)))&255;cutA=1;cutLine={an:-Math.PI/2+Math.PI/8+(k+1.5)*Math.PI/4+Math.PI/2};}
   if(pair){net=Physics.iitNet('pair');const q=R*.62;P=[...itRingPos(cx+R*.92,cy+oy,q,4),...itRingPos(cx-R*.92,cy+oy,q,4)];cut=0b1111;cutA=fi(at(1)+.6);cutLine=2;}
   if(fin){cut=0b1111;cutA=1;cutLine=1;const sp=fi(at(2),1.2)*R*.3;P=P.map(([x,y],i)=>[x+(i<4?sp:-sp),y]);}}
  if(pic==='varied'){if(t<at(2)){net=Physics.iitNet('alike');}else net=Physics.iitNet('web');}
  let s=pic==='varied'&&t<at(2)?Array(8).fill(tick%2):Physics.iitRun(net,seed,tick%8);
  if(pic==='varied'&&t>=at(2))s=Physics.iitRun(net,seed,Math.floor((t-at(2))/.8));
  if(pic==='varied'&&t<at(2)){const hub=P[0];P.forEach(([x,y],i)=>{if(i)itLink(ctx,hub[0],hub[1],x,y,r,'rgba(251,244,230,.72)',2,1,0);});}
  else itWiring(ctx,net,P,r,1,cut,cutA);
  if(cutLine&&cutA>0){ctx.save();ctx.strokeStyle=IT.coral;ctx.lineWidth=3;ctx.setLineDash([9,7]);ctx.globalAlpha=cutA;ctx.beginPath();
   if(cutLine.an!==undefined){const an=cutLine.an;ctx.moveTo(cx-Math.cos(an)*R*1.4,cy+oy-Math.sin(an)*R*1.4);ctx.lineTo(cx+Math.cos(an)*R*1.4,cy+oy+Math.sin(an)*R*1.4);}
   else if(cutLine===1||cutLine===2){ctx.moveTo(cx,cy+oy-R*1.4);ctx.lineTo(cx,cy+oy+R*1.4);}
   else if(cutLine==='weave'){for(let q=0;q<=40;q++){const an=-Math.PI/2+q/40*TAU, rr=R*(1+.32*Math.cos(an*8-Math.PI/8*8+Math.PI));q?ctx.lineTo(cx+rr*Math.cos(an),cy+oy+rr*Math.sin(an)):ctx.moveTo(cx+rr*Math.cos(an),cy+oy+rr*Math.sin(an));}}
   else{const an=cutLine==='tilt0'?Math.PI/4:-Math.PI/8+Math.PI/2;ctx.moveTo(cx-Math.cos(an)*R*1.4,cy+oy-Math.sin(an)*R*1.4);ctx.lineTo(cx+Math.cos(an)*R*1.4,cy+oy+Math.sin(an)*R*1.4);}
   ctx.stroke();ctx.restore();}
  P.forEach(([x,y],i)=>itNode(ctx,x,y,r,!!s[i],fi(pic==='ring'?.12*i:0,.5)));
  const top=cy+oy-R*1.55-size-6, bot=cy+oy+R*1.55+size+8;
  if(pic==='ring'){tag('each copies the one before',cx,top,fi(.6)*(t<at(1)?1:0));tag('news lost at the cut',cx,top,fi(at(1))*(t<at(2)?1:0));tag('what a cut loses: phi',cx,bot,fi(at(2)));}
  if(pic==='weakest'){const ph=Physics.iitPhi(Physics.iitNet('ring')).loss;tag('many ways to cut',cx,top,fi(at(0)+.4)*(t<at(1)?1:0));tag('never touching: phi 0',cx,bot,fi(at(1)+.6)*(t<at(2)?1:0));tag('two links cut',cx,top,fi(at(2)+.8));tag(`weakest cut: phi ${ph}`,cx,bot,fi(at(2)));}
  if(pic==='varied'){const ph=Physics.iitPhi(Physics.iitNet('web')).loss;tag('all copy one',cx,top,fi(.4)*(t<at(2)?1:0));tag('phi 0',cx,bot,fi(at(1))*(t<at(2)?1:0));tag(`linked and varied: phi ${ph}`,cx,bot,fi(at(2)));}}
 else if(pic==='cerebellum'||pic==='test'){
  // The brain from the side. Cerebellum: it lights gold. Test: 256 dots for the people, the back of the brain lit,
  // then two spots there whose rhythms drift out of step.
  const s=tall?w*.38:Math.min(w*.26,h*.42), bx=tall?cx:(pic==='test'?w*.6:cx), by=tall?(pic==='test'?h*.3:h*.42):cy-s*.08;
  itBrain(ctx,bx,by,s,pic==='cerebellum'?'cerebellum':'back',pic==='cerebellum'?fi(.4,1.2):fi(at(1),1.2),1,pic==='cerebellum'?fi(at(1)+.4,1.4)*.8:0);
  if(pic==='cerebellum'){tag('cerebellum: most nerve cells',bx+s*.62,by+s*.8,fi(.6)*(t<at(1)?1:0));tag('damaged: clumsy, still aware',bx+s*.62,by+s*.8,fi(at(1)));tag('cortex: seeing goes on',bx-s*.2,by-s*.95+12,fi(at(1)+1.4)*(t<at(2)?1:0));}
  else{const sq=tall?Math.min(w*.4,h*.3):Math.min(w*.24,h*.6), g=tall?{x:cx-sq/2,y:h-sq-size*2-18,w:sq,h:sq}:{x:w*.06,y:cy-sq/2,w:sq,h:sq}, n=16;
   for(let i=0;i<256;i++){const a=fi(i/256*1.4,.3), u=(i%n+.5)/n, v=(Math.floor(i/n)+.5)/n;itNode(ctx,g.x+u*g.w,g.y+v*g.h,Math.max(1.6,Math.min(g.w,g.h)/n*.32),false,a,[15,118,110]);}
   tag('256 people',g.x+g.w/2,g.y+g.h+size+10,fi(.6));tag('back: held what they saw',bx+s*.4,by-s*.95,fi(at(1))*(t<at(2)?1:0));
   const k=fi(at(2),1);if(k>0){const p1=[bx+s*.62,by-s*.42],p2=[bx+s*.78,by+s*.02];ctx.save();ctx.globalAlpha=k;
    for(const [p,ph] of [[p1,0],[p2,1]]){ctx.strokeStyle=ph?IT.coral:IT.gold;ctx.lineWidth=2.4;ctx.beginPath();for(let q=0;q<=40;q++){const xx=p[0]-s*.2+q*s*.01, yy=p[1]-s*.08+Math.sin(q*.5+t*4+ph*t*1.3)*s*.035;q?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();}
    ctx.restore();}
   tag('but no steady sync',bx+s*.4,by-s*.95,k);}}
 else if(pic==='wiring'){
  // Two panels: the cortex's web of cells linked near and far, and the cerebellum's small patches side by side, each
  // linked only inside itself; then one outline round the web and a small one round each patch.
  const pw=tall?w*.84:w*.4, ph=tall?h*.38:h*.62, gap=tall?h*.05:w*.06, ax=tall?cx-pw/2:cx-pw-gap/2, ay=tall?h*.06:cy-ph/2, bx=tall?ax:cx+gap/2, by=tall?ay+ph+gap:ay;
  itPanel(ctx,ax,ay,pw,ph,IT.deep,1);itPanel(ctx,bx,by,pw,ph,'#3d2f55',1);const rr=Math.max(4,r*.6), web=[], A=fi(at(1),1), B=fi(.4,1), O=fi(at(2),1.2);
  for(let i=0;i<30;i++)web.push([ax+pw*(.1+.8*((.5+i*.7548777)%1)),ay+ph*(.12+.76*((.5+i*.5698403)%1))]);
  ctx.save();ctx.globalAlpha=.35+.65*A;web.forEach((p,i)=>{for(const j of [(i*7+3)%30,(i*11+5)%30,(i+13)%30]){const q=web[j];ctx.strokeStyle='rgba(159,211,192,.55)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();}});ctx.restore();
  web.forEach(([x,y],i)=>itNode(ctx,x,y,rr,(i+tick)%3===0,.35+.65*A));
  const rows=4, cols=6;for(let q=0;q<rows;q++)for(let c=0;c<cols;c++){const px=bx+pw*(.1+.8*(c+.5)/cols), py=by+ph*(.16+.68*(q+.5)/rows), pr=Math.min(pw/cols,ph/rows)*.3;
   ctx.save();ctx.globalAlpha=.35+.65*B;ctx.strokeStyle='rgba(214,196,240,.7)';ctx.lineWidth=1.2;const pts=[[px-pr,py-pr*.4],[px,py-pr*.6],[px+pr,py-pr*.3],[px-pr*.4,py+pr*.5],[px+pr*.5,py+pr*.5]];
   pts.forEach((p,i)=>pts.slice(i+1).forEach(o=>{ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(o[0],o[1]);ctx.stroke();}));ctx.restore();
   pts.forEach(([x,y],i)=>itNode(ctx,x,y,rr*.8,(i+q+c+tick)%4===0,.35+.65*B,[150,120,200]));
   if(O>0){ctx.save();ctx.globalAlpha=O;ctx.strokeStyle=IT.gold;ctx.lineWidth=1.6;ctx.setLineDash([4,4]);ctx.beginPath();ctx.ellipse(px,py,pr*1.45,pr*1.1,0,0,TAU);ctx.stroke();ctx.restore();}}
  if(O>0){ctx.save();ctx.globalAlpha=O;ctx.strokeStyle=IT.gold;ctx.lineWidth=3;ctx.setLineDash([8,6]);ctx.beginPath();ctx.ellipse(ax+pw/2,ay+ph/2,pw*.46,ph*.45,0,0,TAU);ctx.stroke();ctx.restore();}
  tag('cerebellum: separate patches',bx+pw/2,by-size-6,B*(t<at(2)?1:0));tag('cortex: a web',ax+pw/2,ay-size-6,A*(t<at(2)?1:0));
  tag('cortex: one big whole',ax+pw/2,ay-size-6,O);tag('cerebellum: many small',bx+pw/2,by-size-6,O);}
 else if(pic==='count'){
  // Cuts flicker through the ring; bars for the ways to split 4, 8, 12, 16 and 20 things, on a scale of powers of ten,
  // three with their counts; then a magnetic coil knocks the head and the echo spreads through the cortex below the
  // scalp, and, on the last line, the same knock in deep sleep, whose echo stays small and plain.
  const stand=fi(at(1),1), b0=at(0)+2.2, bars=fi(b0,1)*(1-stand);
  if(t<b0+.6){const R=Math.min(m*.26,w*.26), P=itRingPos(cx,cy,R), a=1-fi(b0,.6);itPanel(ctx,cx-R*1.7,cy-R*1.55,R*3.4,R*3.1,IT.deep,a,R*.3);itWiring(ctx,Physics.iitNet('ring'),P,r,a);P.forEach(([x,y])=>itNode(ctx,x,y,r,false,a));
   ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=IT.coral;ctx.lineWidth=2;ctx.setLineDash([6,6]);for(let q=0;q<6;q++){const an=(Math.floor(t*2.5)*.77+q*1.31)%Math.PI, o=R*.5*Math.sin(q*2.3+Math.floor(t*2.5));ctx.beginPath();ctx.moveTo(cx-Math.cos(an)*R*1.4-Math.sin(an)*o,cy-Math.sin(an)*R*1.4+Math.cos(an)*o);ctx.lineTo(cx+Math.cos(an)*R*1.4-Math.sin(an)*o,cy+Math.sin(an)*R*1.4+Math.cos(an)*o);ctx.globalAlpha=a*(.25+.12*q);ctx.stroke();}ctx.restore();
   tag('far too many cuts',cx,cy-R*1.55-size-6,fi(.6)*a*(t<b0?1:0));}
  if(bars>0){const N=[4,8,12,16,20], C={0:'15',2:'4 million',4:'51 trillion'}, gx=w*(tall?.14:.24), gw=w*(tall?.72:.52), gy=h*.24, gh=h*.52, top=Math.log10(Physics.iitBell(20));
   itPanel(ctx,gx-w*.04,gy-h*.1,gw+w*.08,gh+h*.2,IT.deep,bars);
   N.forEach((n,i)=>{const v=Math.log10(Physics.iitBell(n))/top, bw=gw/N.length*.56, x=gx+gw*(i+.5)/N.length, gr=fi(b0+.2*i,.8), hh=gh*v*gr;ctx.save();ctx.globalAlpha=bars;
    const g=ctx.createLinearGradient(0,gy+gh-hh,0,gy+gh);g.addColorStop(0,IT.gold);g.addColorStop(1,IT.coral);ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x-bw/2,gy+gh-hh,bw,hh,4);ctx.fill();ctx.restore();
    const lb=bars*(t<at(1)?1:0);if(C[i])tag(String(n),x,gy+gh+size+4,lb);if(C[i])tag(C[i],x,gy+gh-gh*v-size-2,lb*fi(b0+.2*i+.6));});
   tag('ways to split',gx+gw*.5,gy-h*.1-size-4,bars*(t<at(1)?1:0));}
  if(stand>0){const sw=tall?w*.86:w*.62, sx=cx-sw/2, amp=h*.035, sl=fi(at(2),1), cs=Math.min(w,h)*.09, ys=[cy+h*.02-h*.12*fi(at(2),1),cy+h*.2];
   itPanel(ctx,sx-w*.02,ys[0]-h*.2,sw+w*.04,h*.36+h*.3*sl,'#f3e6dc',stand);
   ys.forEach((sy,k)=>{const a=k?sl:stand;if(a<=0)return;ctx.save();ctx.globalAlpha*=a;
    const surf=u=>sy+Math.sin(u*28+k)*amp*.35+Math.sin(u*9+1)*amp*.25, line=(off)=>{ctx.beginPath();for(let q=0;q<=120;q++){const u=q/120;q?ctx.lineTo(sx+u*sw,surf(u)+off):ctx.moveTo(sx,surf(0)+off);}};
    ctx.beginPath();ctx.moveTo(sx,sy+h*.08);for(let q=0;q<=120;q++){const u=q/120;ctx.lineTo(sx+u*sw,surf(u));}ctx.lineTo(sx+sw,sy+h*.08);ctx.closePath();
    const g=ctx.createLinearGradient(0,sy-amp,0,sy+h*.08);g.addColorStop(0,'#e7bcae');g.addColorStop(1,'#b88276');ctx.fillStyle=g;ctx.fill();
    line(-amp*1.3);ctx.strokeStyle='#f0dccb';ctx.lineWidth=amp*.9;ctx.stroke();line(-amp*1.8);ctx.strokeStyle='#c9a28c';ctx.lineWidth=1.5;ctx.stroke();
    const t0=k?at(2)+.6:at(1)+.8, tt=Math.max(0,t-t0), hit=.45;
    for(let q=0;q<=60;q++){const u=q/60, d=Math.abs(u-hit);let e, col;
     if(!k){if(d>tt*.18)continue;const ph=Math.sin(tt*6-d*30+u*17)*.5+.5;e=Math.exp(-d*1.5);col=itMix([15,118,110],[239,111,94],ph);}
     else{if(d>Math.min(.08,tt*.18))continue;e=(.4+.6*Math.exp(-tt*.8))*Math.exp(-d*8);col=[15,118,110];}
     itNode(ctx,sx+u*sw,surf(u)+amp*.6,Math.max(2.2,r*.38),false,e*.95,col);}
    itCoil(ctx,sx+hit*sw,sy-amp*2.6,cs,Math.max(0,1-Math.abs(t-t0+.1)*2.2));ctx.restore();});
   tag('knock, then score the echo',cx,ys[0]-h*.2-size,stand*(t<at(2)?1:0));tag('awake: a rich echo',cx,ys[0]-h*.2-size,sl);tag('deep sleep: a plain echo',cx,ys[1]+h*.08+size+10,sl);}}
 else if(pic==='grid'){
  // A big, plain grid of idle switches, each linked to its neighbours; then a pale, even light across it.
  const nx=small?9:16, ny=small?11:9, gw=tall?w*.84:w*.74, gh=tall?h*.6:h*.62, gx=cx-gw/2, gy=cy-gh/2+(tall?-h*.04:0), dx=gw/(nx-1), dy=gh/(ny-1), a=fi(.3,1.6), wash=fi(at(2),1.5);
  itPanel(ctx,gx-dx*.7,gy-dy*.7,gw+dx*1.4,gh+dy*1.4,'#2a3440',1);
  if(wash>0){ctx.save();ctx.globalAlpha=wash*.5;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,gw*.7);g.addColorStop(0,'rgba(240,236,220,.9)');g.addColorStop(1,'rgba(240,236,220,.25)');ctx.fillStyle=g;ctx.fillRect(gx-dx*.6,gy-dy*.6,gw+dx*1.2,gh+dy*1.2);ctx.restore();}
  ctx.save();ctx.globalAlpha=a*.6;ctx.strokeStyle='rgba(200,210,220,.6)';ctx.lineWidth=1.3;for(let i=0;i<nx;i++){ctx.beginPath();ctx.moveTo(gx+i*dx,gy);ctx.lineTo(gx+i*dx,gy+gh);ctx.stroke();}for(let j=0;j<ny;j++){ctx.beginPath();ctx.moveTo(gx,gy+j*dy);ctx.lineTo(gx+gw,gy+j*dy);ctx.stroke();}ctx.restore();
  const cu=fi(at(1)+.3,1)*(1-fi(at(2),.8)), mid=Math.floor((nx-1)/2);if(cu>0){ctx.save();ctx.globalAlpha=cu;ctx.strokeStyle=IT.coral;ctx.lineWidth=3;
   for(let j=0;j<ny;j++){ctx.beginPath();ctx.moveTo(gx+mid*dx,gy+j*dy);ctx.lineTo(gx+(mid+1)*dx,gy+j*dy);ctx.stroke();}
   ctx.setLineDash([9,7]);ctx.beginPath();ctx.moveTo(gx+(mid+.5)*dx,gy-dy*.6);ctx.lineTo(gx+(mid+.5)*dx,gy-dy*.6+(gh+dy*1.2)*fi(at(1)+.3,1));ctx.stroke();ctx.restore();}
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)itNode(ctx,gx+i*dx,gy+j*dy,Math.max(3,Math.min(dx,dy)*.2),false,fi(.3+(i+j)*.04,.5));
  tag('a grid of idle switches',cx,gy-dy*.7-size-6,fi(.8)*(t<at(1)?1:0));tag('no weak cut',cx,gy-dy*.7-size-6,fi(at(1)+.6)*(t<at(2)?1:0));tag('more phi than you?',cx,gy-dy*.7-size-6,fi(at(2)));tag('would it feel something?',cx,gy+gh+dy*.7+size+8,wash);}
 else if(pic==='computer'){
  // A computer: banks of memory cells holding the copied brain's cells, and a small processor in the middle that
  // every message must pass through, one at a time.
  const cw=tall?w*.86:Math.min(w*.62,h*.8*1.4), chh=cw/1.4, x0=cx-cw/2, y0=cy-chh/2;itPanel(ctx,x0,y0,cw,chh,'#20262e',1,cw*.04);
  const banks=[[.06,.1],[.06,.58],[.66,.1],[.66,.58]], bw=cw*.28, bh=chh*.32, pc=[cx,cy], ps=cw*.1, hot=fi(at(1),1);
  banks.forEach(([u,v],b)=>{const bx=x0+cw*u, by=y0+chh*v;ctx.fillStyle='#2f3946';ctx.beginPath();ctx.roundRect(bx,by,bw,bh,6);ctx.fill();
   for(let i=0;i<8;i++)for(let j=0;j<4;j++){const on=((i*3+j*5+b*7+tick)%9)===0;ctx.fillStyle=on?IT.coral:'#4a5868';ctx.fillRect(bx+bw*(.06+i*.115),by+bh*(.12+j*.21),bw*.08,bh*.14);}
   ctx.strokeStyle='rgba(242,177,52,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx+(u<.5?bw:0),by+bh/2);ctx.lineTo(pc[0]+(u<.5?-ps/2:ps/2),pc[1]);ctx.stroke();});
  const k=Math.floor(t/.45)%4, f=(t/.45)%1, [u,v]=banks[k], bx=x0+cw*u+(u<.5?bw:0), byy=y0+chh*v+bh/2, ex=pc[0]+(u<.5?-ps/2:ps/2), px=bx+(ex-bx)*f, py=byy+(pc[1]-byy)*f;
  itNode(ctx,px,py,Math.max(3,r*.4),true,1);
  ctx.fillStyle=itRgb(itMix([60,72,88],[242,177,52],hot*.8));ctx.beginPath();ctx.roundRect(pc[0]-ps/2,pc[1]-ps/2,ps,ps,6);ctx.fill();ctx.strokeStyle=IT.gold;ctx.lineWidth=2;ctx.stroke();
  itBrainPath(ctx,pc[0],pc[1]-ps*.04,ps*.36);ctx.fillStyle='#ecc6b8';ctx.fill();ctx.strokeStyle='rgba(120,74,66,.7)';ctx.lineWidth=1;ctx.stroke();
  tag('simulating your brain',cx,y0-size-8,fi(.6)*(t<at(2)?1:0));tag('a few narrow links',cx,y0+chh+size+10,hot);tag('acts aware, phi near zero',cx,y0-size-8,fi(at(2)));}
 else if(pic==='debate'){
  // A letter with 124 signatures; then a survey of 60 researchers as a bar of 60 squares: 5 fully agreeing, 12 not
  // at all, the rest in between.
  const lw=tall?w*.5:Math.min(w*.2,h*.5), lh=lw*1.3, lx=tall?cx-lw/2:w*.1, ly=tall?h*.08:cy-lh/2, sv=fi(at(1),1), dim=1-.7*fi(at(2),1);ctx.save();ctx.globalAlpha*=dim;
  itPanel(ctx,lx,ly,lw,lh,IT.cream,1,6);ctx.fillStyle='rgba(29,43,58,.75)';ctx.fillRect(lx+lw*.12,ly+lh*.08,lw*.6,lh*.03);for(let q=0;q<5;q++)ctx.fillRect(lx+lw*.12,ly+lh*(.16+q*.05),lw*(.76-.1*(q%2)),lh*.012);
  ctx.strokeStyle='rgba(29,43,58,.6)';ctx.lineWidth=1;for(let i=0;i<124;i++){const c=i%8, q=Math.floor(i/8), sx=lx+lw*(.1+c*.1), sy=ly+lh*(.46+q*.033);if(fi(.3+i*.012,.2)<=0)continue;const sl=.4+.3*((i*.618)%1);ctx.beginPath();ctx.moveTo(sx,sy+lh*.006);ctx.lineTo(sx+lw*.02,sy-lh*.01*sl*2);ctx.lineTo(sx+lw*.035,sy+lh*.006);ctx.lineTo(sx+lw*.05,sy-lh*.008);ctx.lineTo(sx+lw*.075*sl+lw*.02,sy+lh*.002);ctx.stroke();}
  tag('124 signatures',lx+lw/2,ly+lh+size+8,fi(.6)*(t<at(1)?1:0));
  const bx=tall?w*.08:w*.38, bw=tall?w*.84:w*.54, by=tall?h*.76:cy-h*.05, n=60, cs=bw/n;
  for(let i=0;i<n;i++){const col=i<5?[239,111,94]:i>=48?[15,118,110]:[242,177,52];ctx.save();ctx.globalAlpha=sv*fi(at(1)+i*.02,.3);ctx.fillStyle=itRgb(col);ctx.beginPath();ctx.roundRect(bx+i*cs+1,by,cs-2,h*.08,2);ctx.fill();ctx.restore();}
  ctx.restore();const lab=sv*(t<at(2)?1:0);tag('fully agree',bx+cs*2.5,by-size-4,lab);tag('not at all',bx+cs*54,by-size-4,lab);tag('in between',bx+cs*26,by+h*.08+size+8,lab);
  tag('phi is experience: untested',bx+bw/2,by+h*.08+size+10,fi(at(2)));}
}
// Relativity at a snail's pace (kind mag): bold colour fields on a light stage. Charges are flat discs (plus in
// vermilion, minus in blue), wires copper bands seen from the side, ions on the upper row and free electrons on the
// lower one.
const MG={ink:'#1d2b3a',plus:'#e4572e',minus:'#2f6fd6',copper:'#d98b3a',copperDk:'#a35a22',navy:'#16324f',cream:'#fbf4e6',gold:'#f7c948',teal:'#2a9d8f',slate:'#5d6b78',pale:'#e6f0f7',sky:'#9fd0ee'};
function mgEase(u){u=clamp(u);return u*u*(3-2*u);}
function mgCharge(ctx,x,y,r,sign,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle=sign>0?MG.plus:MG.minus;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1.4,r*.24);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r*.48,y);ctx.lineTo(x+r*.48,y);if(sign>0){ctx.moveTo(x,y-r*.48);ctx.lineTo(x,y+r*.48);}ctx.stroke();ctx.restore();}
function mgArrow(ctx,x0,y0,x1,y1,col,lw=3,a=1){if(a<=0)return;const L=Math.hypot(x1-x0,y1-y0);if(L<1)return;const an=Math.atan2(y1-y0,x1-x0), hs=Math.min(L*.6,Math.max(7,lw*3));ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1-Math.cos(an)*hs*.6,y1-Math.sin(an)*hs*.6);ctx.stroke();ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1-Math.cos(an-.45)*hs,y1-Math.sin(an-.45)*hs);ctx.lineTo(x1-Math.cos(an+.45)*hs,y1-Math.sin(an+.45)*hs);ctx.closePath();ctx.fill();ctx.restore();}
// A wire from the side: a copper band from x0 to x1 centred on y, th thick; ions spaced si and shifted by oi on the
// upper row, free electrons spaced se and shifted by oe on the lower row (shown with strength show).
function mgWire(ctx,x0,x1,y,th,si,oi,se,oe,r,a=1,show=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;
 const g=ctx.createLinearGradient(0,y-th/2,0,y+th/2);g.addColorStop(0,'#eaa75c');g.addColorStop(.55,MG.copper);g.addColorStop(1,MG.copperDk);ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x0,y-th/2,x1-x0,th,th*.2);ctx.fill();
 if(show>0){ctx.save();ctx.beginPath();ctx.roundRect(x0,y-th/2,x1-x0,th,th*.2);ctx.clip();
  const row=(sp,off,yy,sign)=>{const k0=Math.floor((x0-off)/sp)-1;for(let k=k0;off+k*sp<x1+sp;k++){const x=off+k*sp;if(x-r<x0+th*.12||x+r>x1-th*.12)continue;mgCharge(ctx,x,yy,r,sign,show);}};
  row(si,oi,y-th*.23,1);row(se,oe,y+th*.23,-1);ctx.restore();}
 ctx.restore();}
// A wire seen as a bent copper stroke from x0 to x1 at y, its middle bowed by b.
function mgBent(ctx,x0,x1,y,lw,b,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.lineCap='round';ctx.strokeStyle=MG.copperDk;ctx.lineWidth=lw+3;ctx.beginPath();ctx.moveTo(x0,y);ctx.quadraticCurveTo((x0+x1)/2,y+b*2,x1,y);ctx.stroke();
 ctx.strokeStyle=MG.copper;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(x0,y);ctx.quadraticCurveTo((x0+x1)/2,y+b*2,x1,y);ctx.stroke();ctx.restore();}
function mgCompass(ctx,x,y,R,an,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle='rgba(29,43,58,.14)';ctx.beginPath();ctx.arc(x+3,y+5,R,0,TAU);ctx.fill();
 ctx.fillStyle='#fff';ctx.strokeStyle=MG.ink;ctx.lineWidth=Math.max(2,R*.08);ctx.beginPath();ctx.arc(x,y,R,0,TAU);ctx.fill();ctx.stroke();
 ctx.strokeStyle='rgba(29,43,58,.35)';ctx.lineWidth=Math.max(1,R*.03);for(let q=0;q<8;q++){const a2=q*TAU/8;ctx.beginPath();ctx.moveTo(x+Math.sin(a2)*R*.82,y-Math.cos(a2)*R*.82);ctx.lineTo(x+Math.sin(a2)*R*.92,y-Math.cos(a2)*R*.92);ctx.stroke();}
 ctx.fillStyle=MG.ink;ctx.beginPath();ctx.moveTo(x,y-R*.96);ctx.lineTo(x+R*.08,y-R*.8);ctx.lineTo(x-R*.08,y-R*.8);ctx.closePath();ctx.fill();
 ctx.translate(x,y);ctx.rotate(an);ctx.fillStyle=MG.plus;ctx.beginPath();ctx.moveTo(0,-R*.66);ctx.lineTo(R*.13,0);ctx.lineTo(-R*.13,0);ctx.closePath();ctx.fill();
 ctx.fillStyle=MG.slate;ctx.beginPath();ctx.moveTo(0,R*.66);ctx.lineTo(R*.13,0);ctx.lineTo(-R*.13,0);ctx.closePath();ctx.fill();ctx.fillStyle=MG.ink;ctx.beginPath();ctx.arc(0,0,R*.07,0,TAU);ctx.fill();ctx.restore();}
function mgBattery(ctx,x,y,s,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle=MG.ink;ctx.beginPath();ctx.roundRect(x-s*.5,y-s*.3,s,s*.6,s*.1);ctx.fill();ctx.fillStyle=MG.gold;ctx.beginPath();ctx.roundRect(x-s*.5,y-s*.3,s*.34,s*.6,[s*.1,0,0,s*.1]);ctx.fill();ctx.fillStyle=MG.ink;ctx.fillRect(x+s*.5,y-s*.1,s*.1,s*.2);ctx.restore();}
function mgSnail(ctx,x,y,s,t,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;const sq=1+.04*Math.sin(t*3);
 ctx.fillStyle='#cdb88f';ctx.beginPath();ctx.ellipse(x+s*.05,y-s*.1,s*.95*sq,s*.14,0,0,TAU);ctx.fill();
 ctx.strokeStyle='#cdb88f';ctx.lineWidth=s*.06;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+s*.78,y-s*.18);ctx.lineTo(x+s*.98,y-s*.55);ctx.moveTo(x+s*.68,y-s*.18);ctx.lineTo(x+s*.76,y-s*.58);ctx.stroke();
 ctx.fillStyle=MG.ink;for(const [px,py] of [[s*.98,-s*.55],[s*.76,-s*.58]]){ctx.beginPath();ctx.arc(x+px,y+py,s*.045,0,TAU);ctx.fill();}
 ctx.fillStyle='#8c4f2a';ctx.beginPath();ctx.arc(x-s*.12,y-s*.5,s*.42,0,TAU);ctx.fill();ctx.strokeStyle='#e7b47a';ctx.lineWidth=s*.06;ctx.beginPath();
 for(let q=0;q<=70;q++){const an=q*.2, rr=s*.36*(1-q/76);const px=x-s*.12+Math.cos(an)*rr, py=y-s*.5+Math.sin(an)*rr;q?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();ctx.restore();}
function mgDisc(ctx,x,y,r,c0,c1,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;const g=ctx.createRadialGradient(x-r*.35,y-r*.35,r*.1,x,y,r);g.addColorStop(0,c0);g.addColorStop(1,c1);ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function mgEarth(ctx,x,y,r,spin=0,a=1){if(a<=0)return;mgDisc(ctx,x,y,r,'#6fb7e9','#1f5d9a',a);ctx.save();ctx.globalAlpha*=a;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.clip();ctx.fillStyle='#5aa469';
 for(const [u,v,s] of [[.2,-.3,.38],[-.35,.1,.3],[.3,.35,.25]]){const xx=x+((u*r+spin*r*.6)%(2.2*r)+2.2*r)%(2.2*r)-1.1*r;ctx.beginPath();ctx.ellipse(xx,y+v*r,s*r,s*r*.6,.4,0,TAU);ctx.fill();}ctx.restore();}
function mgMagnet(ctx,x,y,w,h,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle=MG.plus;ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w/2,h,[h*.15,0,0,h*.15]);ctx.fill();ctx.fillStyle=MG.minus;ctx.beginPath();ctx.roundRect(x,y-h/2,w/2,h,[0,h*.15,h*.15,0]);ctx.fill();ctx.restore();}
function mgCoil(ctx,x,y,rw,rh,front,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=front?MG.copper:MG.copperDk;ctx.lineWidth=Math.max(3,rh*.12);
 for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(x+(k-1.5)*rw*.5,y,rw*.28,rh,0,front?-Math.PI/2:Math.PI/2,front?Math.PI/2:Math.PI*1.5);ctx.stroke();}ctx.restore();}
function mgMeter(ctx,x,y,R,k,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle='#fff';ctx.strokeStyle=MG.ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,R,Math.PI,TAU);ctx.closePath();ctx.fill();ctx.stroke();
 const an=-Math.PI/2+k*.9;ctx.strokeStyle=MG.plus;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(an)*R*.85,y+Math.sin(an)*R*.85);ctx.stroke();ctx.restore();}
function drawMag(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||14)-1,since:c?c.end-c.start:14};}
 const small=w<520, tall=h>w*1.05, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||14)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since, fi=(t0,d=.7)=>clamp((t-t0)/d);
 const T=themeOf(spec), bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,T.top);bg.addColorStop(1,T.bottom);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const tag=(s,x,y,a=1)=>{if(!labels||!s||a<=.02)return;ctx.save();ctx.globalAlpha=Math.min(1,a*1.4);ctx.font=`700 ${size}px ${FONT}`;const hw=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+10,h-size-6),{align:'center',size,weight:700,color:'rgba(29,43,58,.94)'});ctx.restore();};
 const field=(x,y,fw,fh,col,a=1)=>{if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.fillStyle='rgba(20,40,60,.12)';ctx.beginPath();ctx.roundRect(x+3,y+5,fw,fh,Math.min(fw,fh)*.06);ctx.fill();ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(x,y,fw,fh,Math.min(fw,fh)*.06);ctx.fill();ctx.restore();};
 const cx=w/2, cy=h*.5, m=Math.min(w,h);
 const pic=['needle','wires','charges','drift','ride','rider','net','names','slow','giant','measure','einstein','fridge','open'][stage]||'open';
 // The shared wire: a band across the stage, its charges spaced s0; the drawn drift speed vp.
 const TH=clamp(m*.17,38,104), r=TH*.15, s0=TH*.62, vp=s0*.45, WX0=w*.04, WX1=w*.96;
 // The poster: a copper wire across a deep field, its charges inside, a snail crawling along its top and a compass
 // whose needle has swung.
 if(preview){ctx.fillStyle=MG.navy;ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w*.5,h*.55);ctx.rotate(-.12);const th=h*.22;mgWire(ctx,-w*.7,w*.7,0,th,th*.62,0,th*.62,th*.31,th*.15,1,1);mgSnail(ctx,-w*.12,-th/2,th*.62,0,1);ctx.restore();
  mgCompass(ctx,w*.8,h*.22,h*.14,1.05,1);return;}
 if(pic==='needle'){
  // From above: a wire from a battery passes just above a compass; the current comes on and the needle swings.
  const wy=tall?h*.3:cy-m*.2, R=Math.min(m*.17,w*.2), ccy=wy+TH*.9+R+16, on=fi(at(0)+1.6,.5), sw=mgEase(fi(at(1)+.2,1.8));
  field(w*.06,wy-TH*.9,w*.88,TH*1.8,MG.pale,1);mgBattery(ctx,w*.06+TH*.62,wy,TH*.9,1);
  ctx.save();ctx.lineCap='round';ctx.strokeStyle=MG.copperDk;ctx.lineWidth=TH*.32+3;ctx.beginPath();ctx.moveTo(w*.06+TH*1.1,wy);ctx.lineTo(w*.9,wy);ctx.stroke();ctx.strokeStyle=MG.copper;ctx.lineWidth=TH*.32;ctx.stroke();ctx.restore();
  if(on>0){ctx.save();ctx.globalAlpha=on;ctx.fillStyle=MG.gold;for(let k=0;k<14;k++){const x=w*.2+((k*w*.06+t*w*.05)%(w*.7));ctx.beginPath();ctx.arc(x,wy,TH*.06,0,TAU);ctx.fill();}ctx.restore();}
  mgCompass(ctx,cx,ccy,R,sw*1.05+Math.sin(t*5)*.05*sw*(1-fi(at(1)+2,1.5)),1);
  tag('current',w*.6,wy-TH*.16-size,on*(t<at(2)?1:0));tag('compass',cx,ccy+R+size+10,fi(.8)*(t<at(2)?1:0));tag('no overall charge',w*.6,wy-TH*.16-size,fi(at(2)));}
 else if(pic==='wires'){
  // Two wires side by side: currents the same way pull them together; opposite ways push them apart.
  const g=m*.13, y1=cy-g, y2=cy+g, x0=w*.12, x1=w*.88, lw=Math.max(8,TH*.28), same=t<at(1), k=same?mgEase(fi(at(0)+1.2,1.4)):1-2*mgEase(fi(at(1)+.3,1.4)), b=m*.05*k;
  field(w*.06,cy-g*2.3,w*.88,g*4.6,MG.pale,1);mgBent(ctx,x0,x1,y1,lw,b,1);mgBent(ctx,x0,x1,y2,lw,-b,1);
  const ar=fi(at(0)+.5), dir2=t<at(1)+.3?1:-1;mgArrow(ctx,cx-w*.08,y1+b-lw/2-14,cx+w*.08,y1+b-lw/2-14,MG.gold,4,ar);mgArrow(ctx,cx-w*.08*dir2,y2-b+lw/2+14,cx+w*.08*dir2,y2-b+lw/2+14,MG.gold,4,ar);
  tag('same way: pull',cx,cy-g*2.3-size-6,fi(at(0)+2)*(t<at(1)?1:0));tag('opposite ways: push',cx,cy-g*2.3-size-6,fi(at(1)+1.2)*(t<at(2)?1:0));tag('electric, seen moving',cx,cy-g*2.3-size-6,fi(at(2)));}
 else if(pic==='charges'){
  // Two kinds of charge; like kinds push, unlike kinds pull; then copper: a lattice of ions among free electrons.
  const lat=fi(at(2),1), pr=Math.max(12,m*.05), pa=1-lat;
  if(pa>0){const yA=tall?cy-m*.22:cy-m*.15, yB=tall?cy+m*.22:cy+m*.15, d1=m*.14+m*.05*mgEase(fi(at(1)+.4,1.2)), d2=m*.14-m*.05*mgEase(fi(at(1)+1.4,1.2)), show2=fi(at(1));
   field(w*.1,cy-m*.34,w*.8,m*.68,MG.pale,pa);
   if(t<at(1)){mgCharge(ctx,cx-m*.14,cy,pr,1,fi(.3)*pa);mgCharge(ctx,cx+m*.14,cy,pr,-1,fi(1)*pa);}
   else{mgCharge(ctx,cx-d1,yA,pr,1,pa);mgCharge(ctx,cx+d1,yA,pr,1,pa);mgArrow(ctx,cx-d1-pr*1.3,yA,cx-d1-pr*3,yA,MG.ink,3,show2*pa);mgArrow(ctx,cx+d1+pr*1.3,yA,cx+d1+pr*3,yA,MG.ink,3,show2*pa);
    mgCharge(ctx,cx-d2,yB,pr,1,fi(at(1)+1)*pa);mgCharge(ctx,cx+d2,yB,pr,-1,fi(at(1)+1)*pa);mgArrow(ctx,cx-d2+pr*1.3,yB,cx-d2+pr*2.4,yB,MG.ink,3,fi(at(1)+1.2)*pa);mgArrow(ctx,cx+d2-pr*1.3,yB,cx+d2-pr*2.4,yB,MG.ink,3,fi(at(1)+1.2)*pa);}
   tag('plus',cx-m*.14,cy+pr+size+8,fi(.5)*(t<at(1)?1:0));tag('minus',cx+m*.14,cy+pr+size+8,fi(1.2)*(t<at(1)?1:0));
   tag('like: push apart',cx,yA-pr-size-8,show2*(t<at(2)?1:0));tag('unlike: pull together',cx,yB+pr+size+10,fi(at(1)+1.2)*(t<at(2)?1:0));}
  if(lat>0){const fw=tall?w*.86:w*.7, fh=tall?h*.5:h*.56, fx=cx-fw/2, fy=cy-fh/2, nx=small?6:9, ny=4, ir=Math.max(9,Math.min(fw/nx,fh/ny)*.2);field(fx,fy,fw,fh,MG.navy,lat);
   for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const x=fx+fw*(i+.5)/nx, y=fy+fh*(j+.5)/ny;mgCharge(ctx,x,y,ir,1,lat);
    const ex=x+fw/nx*.5+Math.sin(t*1.7+i*2.1+j*1.3)*fw/nx*.18, ey=y+fh/ny*.5+Math.cos(t*1.3+i*1.1+j*2.7)*fh/ny*.16;if(ex<fx+fw-ir&&ey<fy+fh-ir)mgCharge(ctx,ex,ey,ir*.62,-1,lat);}
   tag('ions',cx-fw*.25,fy-size-8,lat);tag('free electrons',cx+fw*.25,fy-size-8,lat);}}
 else if(pic==='drift'){
  // A close-up of the wire: matched charges; the electrons drift slowly while the ions stay; a snail outpaces them.
  const wy=tall?cy+m*.05:cy+m*.06, go=fi(at(1),.8), oe=go>0?vp*.5*(t-at(1))*go:0, sn=fi(at(2),.8);
  field(w*.03,wy-TH*1.6,w*.94,TH*3.2,MG.navy,1);mgWire(ctx,WX0+w*.02,WX1-w*.02,wy,TH,s0,s0*.3,s0,s0*.8+oe,r,1,1);
  if(go>0)mgArrow(ctx,cx-w*.08,wy+TH*.9,cx+w*.08,wy+TH*.9,MG.sky,4,go);
  if(sn>0)mgSnail(ctx,w*.12+(t-at(2))*vp*1.4,wy-TH/2,TH*.55,t,sn);
  tag('plus and minus matched',cx,wy-TH*1.6-size-6,fi(.6)*(t<at(1)?1:0));tag('electrons drift',cx,wy+TH*1.6+size+8,go*(t<at(2)?1:0));tag('ions stay put',cx,wy-TH*1.6-size-6,go*(t<at(2)?1:0));
  tag('a metre: half a day',cx,wy+TH*1.6+size+8,sn);tag('faster than the electrons',clamp(w*.12+(t-at(2))*vp*1.4,w*.12,w*.88),wy-TH*1.6-size-6,fi(at(2)+1.5));}
 else if(pic==='ride'||pic==='rider'||pic==='net'){
  // The lab: electrons drift right and an electron outside keeps pace, then curves in. The rider: camera on the
  // outside electron, so the wire's electrons stand still and its ions slide left; the ions' spacing shrinks, then
  // the electrons' spacing relaxes wider; a stretch shows more plus; the electron is pulled in.
  const wy=tall?cy+m*.16:cy+m*.14, ey0=tall?cy-m*.3:cy-m*.24, lab=pic==='ride';
  field(w*.03,wy-TH*1.25,w*.94,TH*2.5,MG.navy,1);
  const si=pic==='rider'?s0*(1-.4*mgEase(fi(at(1)+.6,1.6))):pic==='net'?s0*.6:s0, se=pic==='net'?s0*(1+.667*mgEase(fi(at(0)+.8,1.8))):s0;
  const vl=lab?Math.min(vp,w*.64/Math.max(8,ch?ch.end-ch.start:16)):vp, oi=lab?s0*.3:s0*.3-vp*t, oe=lab?s0*.8+vl*t:s0*.8;
  mgWire(ctx,WX0+w*.02,WX1-w*.02,wy,TH,si,oi,se,oe,r,1,1);
  let ex, ey, trail=null;
  if(lab){ex=w*.14+vl*t;const pull=mgEase(fi(at(1),3.2));ey=ey0+(wy-TH*.9-ey0)*.55*pull;trail=[w*.14,ey0];}
  else{ex=cx;ey=ey0;if(pic==='net'){ey=ey0+(wy-TH*.9-ey0)*.55*mgEase(fi(at(2)+.4,2.6));}}
  if(trail&&t>.5){ctx.save();ctx.strokeStyle='rgba(47,111,214,.55)';ctx.lineWidth=2;ctx.setLineDash([5,6]);ctx.beginPath();const n=30;for(let q=0;q<=n;q++){const tt=t*q/n, xx=w*.14+vl*tt, yy=ey0+(wy-TH*.9-ey0)*.55*mgEase(clamp((tt-at(1))/3.2));q?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();ctx.restore();}
  mgCharge(ctx,ex,ey,r*1.3,-1,1);
  if(lab){mgArrow(ctx,ex+r*1.8,ey,ex+r*1.8+w*.06,ey,MG.sky,3,fi(.5));mgArrow(ctx,cx-w*.03,wy+TH*.85,cx+w*.03,wy+TH*.85,MG.sky,3,fi(.5));}
  const fk=pic==='net'?1-fi(at(1)+.3,1):1;
  if(!lab&&fk>0){ctx.save();ctx.beginPath();ctx.rect(w*.03,wy-TH*1.25,w*.94,TH*2.5);ctx.clip();ctx.globalAlpha*=fk;const br=(x0,len,y,up,col)=>{ctx.save();ctx.strokeStyle=col;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x0,y+(up?5:-5));ctx.lineTo(x0,y);ctx.lineTo(x0+len,y);ctx.lineTo(x0+len,y+(up?5:-5));ctx.stroke();ctx.restore();};
   const xi=(Math.ceil((cx-w*.18-oi)/si))*si+oi, xe=(Math.ceil((cx-w*.18-oe)/se))*se+oe;br(xi,si*5,wy-TH*.62,true,'#fff');br(xe,se*5,wy+TH*.62,false,'#fff');ctx.restore();}
  if(lab&&fi(at(2))>0){ctx.save();ctx.globalAlpha=fi(at(2));ctx.strokeStyle=MG.gold;ctx.lineWidth=3;ctx.setLineDash([6,5]);ctx.beginPath();ctx.arc(ex,ey,r*3,0,TAU);ctx.stroke();ctx.restore();}
  if(!lab){ctx.save();ctx.strokeStyle=MG.gold;ctx.lineWidth=3;ctx.setLineDash([6,5]);ctx.beginPath();ctx.arc(ex,ey,r*3,0,TAU);ctx.stroke();ctx.restore();}
  if(pic==='rider')mgArrow(ctx,cx+w*.1,wy-TH*1.05,cx-w*.1,wy-TH*1.05,'#fff',3,fi(.8)*.9);
  if(pic==='net'){const k=fi(at(1)+.3,1), bx0=cx-s0*3.2, bx1=cx+s0*3.2;if(k>0){ctx.save();ctx.globalAlpha=k;ctx.strokeStyle=MG.gold;ctx.lineWidth=3;ctx.strokeRect(bx0,wy-TH*.62,bx1-bx0,TH*1.24);ctx.restore();}
   const pa=fi(at(2),.8);if(pa>0)for(let q=-1;q<=1;q++)mgArrow(ctx,ex+q*r*3.4,ey+r*2,ex+q*r*1.6,ey+r*2+m*.07,MG.plus,3,pa*.9);}
  const top=ey0-r*3-size-6, bot=wy+TH*1.25+size+8;
  if(lab){tag('our electron',ex,top,fi(.6)*(t<at(1)?1:0));tag('neutral wire',cx,bot,fi(.8));tag('pulled in',clamp(ex,w*.2,w*.8),top,fi(at(1)+1.2)*(t<at(2)?1:0));tag('ride along',clamp(ex,w*.2,w*.8),top,fi(at(2)));}
  if(pic==='rider'){tag('the rider',cx,top,fi(.4));tag('ions slide back',cx,bot,fi(.9)*(t<at(1)?1:0));tag('moving: measures shorter',cx,bot,fi(at(1)+.4)*(t<at(2)?1:0));tag('ions crowd closer',cx,bot,fi(at(2)));}
  if(pic==='net'){tag('electrons spread',cx,bot,fi(at(0)+.8)*(t<at(1)?1:0));tag('more plus than minus',cx,bot,fi(at(1)+.4));tag('electric pull',ex+r*5+50,ey+r*2+m*.035,fi(at(2)+.4));}}
 else if(pic==='names'){
  // The lab's view and the rider's side by side: the same swerve, named magnetic and electric.
  const pw=tall?w*.9:w*.44, ph=tall?h*.4:h*.62, gx=tall?0:w*.04, gy=tall?h*.06:0, Ax=tall?cx-pw/2:cx-pw-gx/2, Ay=tall?h*.06:cy-ph/2, Bx=tall?Ax:cx+gx/2, By=tall?Ay+ph+h*.06:Ay;
  const k=mgEase(fi(at(1)+.2,2.4));
  [[Ax,Ay,1],[Bx,By,0]].forEach(([px,py,isLab])=>{field(px,py,pw,ph,MG.navy,1);ctx.save();ctx.beginPath();ctx.roundRect(px,py,pw,ph,Math.min(pw,ph)*.06);ctx.clip();
   const wy=py+ph*.72, th=Math.min(TH,ph*.26), rr=th*.15, ss=th*.62;mgWire(ctx,px+12,px+pw-12,wy,th,isLab?ss:ss*.6,isLab?ss*.3:ss*.3-vp*.6*t,isLab?ss:ss*1.667,isLab?ss*.8+vp*.6*t:ss*.8,rr,1,1);
   const e0x=px+pw*(isLab?.2:.5), e0y=py+ph*.28, ex=isLab?e0x+pw*.5*k:e0x, ey=e0y+(wy-th*.9-e0y)*.5*k;
   ctx.strokeStyle='rgba(159,208,238,.9)';ctx.lineWidth=2.5;ctx.setLineDash([5,6]);ctx.beginPath();for(let q=0;q<=20;q++){const u=k*q/20;const xx=isLab?e0x+pw*.5*u:e0x, yy=e0y+(wy-th*.9-e0y)*.5*u;q?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();ctx.setLineDash([]);
   mgCharge(ctx,ex,ey,rr*1.3,-1,1);ctx.restore();});
  tag('lab: magnetic',Ax+pw/2,Ay-size-6+(tall?size+20:0),fi(.4));tag('rider: electric',Bx+pw/2,By-size-6+(tall?size+20:0),fi(1.2));tag('one force, two names',cx,tall?h-size*2:Ay+ph+size+12,fi(at(2)));}
 else if(pic==='slow'){
  // A speed dial from standing still to light speed, its needle at the drift speed, with the tiny imbalance at the
  // needle; then the dial moves aside for two wires that pull: can a change that small give a pull we can feel?
  const R=Math.min(m*.34,w*.32), side=mgEase(fi(at(2),1)), gx=tall?cx:cx-w*.16*side, gy=tall?cy-m*.08*side+m*.02:cy+m*.2;
  field(gx-R*1.25,gy-R*1.2,R*2.5,R*1.5,MG.pale,1);
  ctx.save();ctx.lineCap='round';ctx.lineWidth=R*.12;ctx.strokeStyle=MG.sky;ctx.beginPath();ctx.arc(gx,gy,R*.9,Math.PI,TAU);ctx.stroke();ctx.restore();
  ctx.save();ctx.strokeStyle=MG.ink;ctx.lineWidth=4;ctx.lineCap='round';const an=Math.PI+.002;ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx+Math.cos(an)*R*.8,gy+Math.sin(an)*R*.8);ctx.stroke();ctx.fillStyle=MG.ink;ctx.beginPath();ctx.arc(gx,gy,6,0,TAU);ctx.fill();ctx.restore();
  tag('drift speed',gx-R*.9,gy+size+10,fi(.6));tag('light speed',gx+R*.9,gy+size+10,fi(1.2));
  tag('imbalance: 6 × 10⁻²⁷',gx-R*.35,gy-R*.42,fi(at(1)+.3));
  const ca=fi(at(2)+.4,.8);if(ca>0){const px=tall?cx:w*.8, py=tall?gy+R*.95:gy-R*.45, hw=tall?w*.36:w*.14, lw=Math.max(6,TH*.18), k=mgEase(fi(at(2)+1,1.4))*m*.012;
   mgBent(ctx,px-hw,px+hw,py-m*.05,lw,k,ca);mgBent(ctx,px-hw,px+hw,py+m*.05,lw,-k,ca);tag('a pull we can feel?',px,py+m*.05+lw+size+12,fi(at(2)+1));}}
 else if(pic==='giant'){
  // Two wires. On each, the other wire's ions pull and its electrons push, equal and opposite (two big arrows tail to
  // tail); the count of electrons; then, unbalanced, electrons alone push the wires apart, beside the Earth and Moon.
  const lone=fi(at(2),1), sl=tall?0:(1-mgEase(fi(at(2),1)))*(w*.5-w*.285), wx0=tall?w*.08:w*.07+sl, wx1=tall?w*.92:w*.5+sl, th=Math.min(TH,m*.15), rr=th*.15, L=tall?Math.min(m*.1,h*.08):Math.min(m*.13,h*.12);
  const wa=tall?h*.06+L+th/2+12:cy-m*.17, wb=tall?wa+th+L*1.6:cy+m*.17;
  field(wx0-w*.03,wa-th/2-L-12,wx1-wx0+w*.06,wb-wa+th+2*L+24,MG.navy,1);
  for(const y of [wa,wb]){mgWire(ctx,wx0,wx1,y,th,th*.62,th*.3,th*.62,th*.62,rr,1,0);ctx.save();ctx.beginPath();ctx.roundRect(wx0,y-th/2,wx1-wx0,th,th*.2);ctx.clip();
   for(let k=0;k<60;k++){const x=wx0+th*.3+k*th*.62;if(x+rr>wx1-th*.12)break;if(x-rr<wx0+th*.12)continue;mgCharge(ctx,x,y-th*.23,rr,1,1-lone);if(x+th*.31+rr<wx1-th*.12)mgCharge(ctx,x+th*.31,y+th*.23,rr,-1,1);}ctx.restore();}
  const big=fi(at(0)+1,1), mx=(wx0+wx1)/2;
  if(t<at(2)){const gapL=Math.min(L*.9,(wb-wa-th)/2-10);for(const [y,s] of [[wa,1],[wb,-1]]){mgArrow(ctx,mx,y+s*th*.55,mx,y+s*(th*.55+gapL),MG.plus,8,big);mgArrow(ctx,mx,y-s*th*.55,mx,y-s*(th*.55+L*.9),MG.minus,8,big);}}
  else{mgArrow(ctx,mx,wa-th*.55,mx,wa-th*.55-L*.95,MG.gold,9,lone);mgArrow(ctx,mx,wb+th*.55,mx,wb+th*.55+L*.95,MG.gold,9,lone);}
  const lt=wa-th/2-L-12-size-6;tag('huge, almost cancelled',mx,lt,big*(t<at(1)?1:0));tag('2.7 × 10²³ electrons per metre',mx,lt,fi(at(1)+.3)*(t<at(2)?1:0));tag('electrons alone: push apart',mx,lt,fi(at(2)+.4));
  if(lone>0){const er=Math.min(m*.12,w*.09), ex=tall?cx-m*.2:w*.66, ey=tall?wb+th/2+L+28+er:cy, mxp=tall?cx+m*.3:w*.9;mgEarth(ctx,ex,ey,er,t*.1,lone);mgDisc(ctx,mxp,ey,er*.27,'#e9e6dc','#9a978c',lone);mgArrow(ctx,mxp-er*.4,ey,ex+er*1.2,ey,MG.gold,4,fi(at(2)+.8));
   tag('a sixth of Earth–Moon pull',(ex+mxp)/2,ey+er+size+12,fi(at(2)+1));}}
 else if(pic==='measure'){
  // Two wires a metre apart, tugged gently together; above them the giant push as a long bar with its outline kept,
  // shrinking to a sliver: the tug; then the tug's size, which once defined the amp.
  const bx=w*.1, bw=w*.8, by=tall?h*.2:cy-m*.24, bh=Math.max(14,m*.06), sh=mgEase(fi(at(1)+.3,3)), len=bw*(1-sh)+8*sh;
  field(w*.06,by-bh*1.6,w*.88,bh*3.2,MG.pale,1);
  ctx.save();ctx.strokeStyle='rgba(29,43,58,.3)';ctx.lineWidth=2;ctx.setLineDash([6,5]);ctx.beginPath();ctx.roundRect(bx,by-bh/2,bw,bh,bh*.3);ctx.stroke();ctx.restore();
  ctx.save();ctx.fillStyle=MG.gold;ctx.beginPath();ctx.roundRect(bx,by-bh/2,len,bh,Math.min(bh*.3,len/2));ctx.fill();ctx.restore();
  const wy1=tall?h*.46:cy+m*.04, wy2=tall?h*.76:cy+m*.34, lw=Math.max(7,TH*.2), tw=fi(.3,1), dx=w*.2;
  field(w*.06,wy1-m*.07,w*.88,wy2-wy1+m*.14,MG.navy,tw);mgBent(ctx,w*.3,w*.88,wy1,lw,m*.004,tw);mgBent(ctx,w*.3,w*.88,wy2,lw,-m*.004,tw);
  for(const [y,s] of [[wy1,1],[wy2,-1]])mgArrow(ctx,w*.48,y-s*(lw/2+10),w*.68,y-s*(lw/2+10),MG.gold,3,tw*.9);
  mgArrow(ctx,w*.78,wy1+lw,w*.78,wy1+lw+m*.04,MG.gold,3,tw);mgArrow(ctx,w*.78,wy2-lw,w*.78,wy2-lw-m*.04,MG.gold,3,tw);
  ctx.save();ctx.globalAlpha=tw;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(dx,wy1+6);ctx.lineTo(dx,wy2-6);ctx.stroke();for(const [y,s] of [[wy1+6,1],[wy2-6,-1]]){ctx.beginPath();ctx.moveTo(dx-6,y+s*8);ctx.lineTo(dx,y);ctx.lineTo(dx+6,y+s*8);ctx.stroke();}ctx.restore();
  tag('1 metre',dx,(wy1+wy2)/2,tw);tag('giant push',cx,by-bh*1.6-size-6,fi(.4)*(t<at(1)+.3?1:0));tag('× 6 × 10⁻²⁷',cx,by-bh*1.6-size-6,fi(at(1)+.3)*(t<at(2)?1:0));
  tag('2 × 10⁻⁷ newton per metre',w*.72,(wy1+wy2)/2,fi(at(1)+2.6));tag('defined the amp until 2019',cx,by-bh*1.6-size-6,fi(at(2)+.3));}
 else if(pic==='einstein'){
  // A bar magnet and a coil with a meter: the magnet moves in, then the coil moves on, and the meter swings each
  // time; then the magnet rocks in and out while one field, shaded from electric to magnetic, lies behind them.
  const fy=tall?h*.16:cy-m*.32, fh=tall?h*.6:m*.64, ccy=fy+fh*.45, cw=Math.min(w*.26,m*.4), ch2=Math.min(fh*.26,m*.15), half=(at(2)-at(1))/2;
  const one=fi(at(2),1.2);field(w*.06,fy,w*.88,fh,MG.pale,1);
  if(one>0){ctx.save();ctx.globalAlpha=one;for(const [x,c] of [[w*.2,'rgba(228,87,46,.22)'],[w*.8,'rgba(47,111,214,.22)']]){const g=ctx.createRadialGradient(x,ccy,0,x,ccy,w*.4);g.addColorStop(0,c);g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(w*.06,fy,w*.88,fh,m*.04);ctx.fill();}ctx.restore();}
  const p1=mgEase(fi(at(1)+.2,half*.7)), p2=mgEase(fi(at(1)+half+.2,half*.7)), rock=t>at(2)?Math.sin((t-at(2))*1.6):0;
  const coilX=cx+w*.12-cw*.9*p2, magX=cx-w*.3+cw*.95*p1+(t>at(2)?cw*.4*rock-cw*.4:0);
  const v1=fi(at(1)+.2,half*.7)>0&&fi(at(1)+.2,half*.7)<1, v2=fi(at(1)+half+.2,half*.7)>0&&fi(at(1)+half+.2,half*.7)<1;
  const tEnd1=at(1)+.2+half*.7, tEnd2=at(1)+half+.2+half*.7, fade=tt=>Math.max(0,1-Math.max(0,t-tt)/1.5);
  const k=t>at(2)?.9*Math.cos((t-at(2))*1.6):v1||v2?.9:Math.max(t>tEnd1&&t<at(1)+half+.2?.9*fade(tEnd1):0,t>tEnd2?.9*fade(tEnd2):0);
  mgCoil(ctx,coilX,ccy,cw,ch2,false,1);mgMagnet(ctx,magX,ccy,cw*.9,ch2*.7,1);mgCoil(ctx,coilX,ccy,cw,ch2,true,1);
  const mr=Math.min(m*.08,fh*.14), mx=coilX+cw*.75, my=fy+fh*.9;ctx.save();ctx.strokeStyle=MG.copperDk;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(coilX+cw*.75,ccy+ch2);ctx.lineTo(mx,my-mr-4);ctx.stroke();ctx.restore();mgMeter(ctx,mx,my,mr,k,1);
  tag('magnet and wire',cx,fy-size-6,fi(.6)*(t<at(1)?1:0));tag('magnet moves',cx,fy-size-6,fi(at(1)+.2)*(t<at(1)+half?1:0));tag('wire moves',cx,fy-size-6,fi(at(1)+half+.2)*(t<at(2)?1:0));tag('same current',mx+mr+w*.08,my-mr*.4,fi(at(1)+1.2)*(t<at(2)?1:0));
  tag('one field, split by motion',cx,fy-size-6,fi(at(2)+.4));}
 else if(pic==='fridge'){
  // A fridge door, its handle and a magnet holding a note; then the door slides aside for a zoom into the magnet:
  // electrons, each with its spin arrow beside it, all lined up.
  const z=fi(at(1),1), dw=tall?w*.5:Math.min(w*.3,h*.55), dh=tall?h*.42:h*.78, dx=tall?cx-dw/2:cx-dw/2+(w*.14-(cx-dw/2))*mgEase(z), dy=tall?h*.05:cy-dh/2, mgx=dx+dw*.5, mgy=dy+dh*.36, mw=dw*.36, mh=dw*.18;
  field(dx,dy,dw,dh,'#f4f6f8',1);ctx.save();ctx.fillStyle='#c9d3dc';ctx.fillRect(dx+dw*.86,dy+dh*.2,dw*.05,dh*.25);ctx.strokeStyle='#d5dde4';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(dx,dy+dh*.62);ctx.lineTo(dx+dw,dy+dh*.62);ctx.stroke();
  ctx.fillStyle='#fff3c4';ctx.translate(mgx,mgy+mh*.9);ctx.rotate(-.06);ctx.fillRect(-dw*.24,-mh*.4,dw*.48,dw*.4);ctx.fillStyle='rgba(29,43,58,.25)';for(let q=0;q<3;q++)ctx.fillRect(-dw*.18,q*dw*.08,dw*.3,2);ctx.restore();
  mgMagnet(ctx,mgx,mgy,mw,mh,1);
  if(z>0){const zr=tall?Math.min(w*.36,h*.2):Math.min(w*.24,h*.36), zx=tall?cx:w*.64, zy=tall?h*.73:cy;ctx.save();ctx.globalAlpha=z;ctx.strokeStyle=MG.ink;ctx.lineWidth=2;ctx.setLineDash([5,5]);{const ax=mgx+mw*.5+4, ay=mgy, dxz=ax-zx, dyz=ay-zy, dl=Math.hypot(dxz,dyz)||1;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(zx+dxz/dl*zr,zy+dyz/dl*zr);ctx.stroke();}ctx.setLineDash([]);
   ctx.fillStyle=MG.navy;ctx.beginPath();ctx.arc(zx,zy,zr,0,TAU);ctx.fill();ctx.clip();const n=4, sp=zr*2/n;
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=zx-zr+sp*(i+.42), y=zy-zr+sp*(j+.5), wob=Math.sin(t*2+i*1.7+j*2.3)*.12;mgCharge(ctx,x,y,sp*.2,-1,1);ctx.save();ctx.translate(x+sp*.34,y);ctx.rotate(wob);mgArrow(ctx,0,sp*.3,0,-sp*.32,MG.gold,3,1);ctx.restore();}
   ctx.restore();ctx.save();ctx.strokeStyle=MG.ink;ctx.lineWidth=3;ctx.globalAlpha=z;ctx.beginPath();ctx.arc(zx,zy,zr,0,TAU);ctx.stroke();ctx.restore();
   tag('spin: tiny magnets',zx,zy+zr+size+10,fi(at(1)+.6)*(t<at(2)?1:0));tag('quantum, not classical',zx,zy+zr+size+10,fi(at(2)+.3));}
  tag('no current',mgx,dy+dh+size+10,fi(.6)*(t<at(1)?1:0));}
 else{
  // The main idea again, then the spinning Earth (a spin arrow round its equator, turning continents) with a satellite on
  // a polar orbit, then the open question.
  const sp=fi(at(1),1);
  if(t<at(1)+1){const a=1-fi(at(1),1), wy=tall?cy+m*.1:cy+m*.12;field(w*.03,wy-TH*1.25,w*.94,TH*2.5,MG.navy,a);mgWire(ctx,WX0+w*.02,WX1-w*.02,wy,TH,s0,s0*.3,s0,s0*.8+vp*t,r,a,1);
   const k=mgEase(fi(.6,3));mgCharge(ctx,w*.2+vp*t,cy-m*.24+(wy-TH-cy+m*.24)*.5*k,r*1.3,-1,a);tag('a current\'s pull: electric, moving',cx,cy-m*.24-r*3-size,fi(.5)*a);}
  if(sp>0){const er=Math.min(m*.19,w*.2), ex=cx, ey=tall?cy-m*.05:cy+m*.02, sa=-Math.PI/2+t*.5, sx=ex+Math.cos(sa)*er*.5, sy=ey+Math.sin(sa)*er*1.75;
   const sat=()=>{ctx.save();ctx.globalAlpha=sp;ctx.translate(sx,sy);ctx.scale(1.4,1.4);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.fillStyle=MG.ink;ctx.strokeRect(-7,-5,14,10);ctx.fillRect(-7,-5,14,10);ctx.fillStyle=MG.sky;ctx.strokeRect(-19,-3,10,6);ctx.fillRect(-19,-3,10,6);ctx.strokeRect(9,-3,10,6);ctx.fillRect(9,-3,10,6);ctx.restore();};
   if(Math.cos(sa)<0)sat();mgEarth(ctx,ex,ey,er,t*.9,sp);
   ctx.save();ctx.globalAlpha=sp;ctx.strokeStyle='rgba(29,43,58,.4)';ctx.lineWidth=2;ctx.setLineDash([4,6]);ctx.beginPath();ctx.ellipse(ex,ey,er*.5,er*1.75,0,0,TAU);ctx.stroke();ctx.setLineDash([]);
   ctx.strokeStyle=MG.gold;ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.ellipse(ex,ey+er*.15,er*1.18,er*.3,0,.12*Math.PI,.8*Math.PI);ctx.stroke();ctx.restore();
   {const a1=.12*Math.PI, a0=.18*Math.PI, p=u=>[ex+Math.cos(u)*er*1.18,ey+er*.15+Math.sin(u)*er*.3];const [x0,y0]=p(a0),[x1,y1]=p(a1);mgArrow(ctx,x0,y0,x1+(x1-x0)*.6,y1+(y1-y0)*.6,MG.gold,4,sp);}
   if(Math.cos(sa)>=0)sat();
   tag('spinning Earth drags space',ex,ey+er*1.75+size+12,fi(at(1)+.6)*(t<at(2)?1:0));tag('gravity + quantum: open',ex,ey+er*1.75+size+12,fi(at(2)+.3));}}
}
// Brighter isn't stronger (kind photon): a dark stage with glowing light. Photons are glowing points (red, or violet
// for ultraviolet, which the eye cannot see), electrons pale blue balls, a metal plate seen edge-on with a hollow for
// each electron it holds.
const PT={red:[255,72,60],uv:[178,108,255],el:[96,210,255],warm:[255,160,90],wave:[170,210,255]};
function ptC(c,a=1){return `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;}
function ptGlow(ctx,x,y,r,c,a=1){if(a<=0||r<=0)return;ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ptC(c,.5*a));g.addColorStop(.35,ptC(c,.2*a));g.addColorStop(1,ptC(c,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function ptPhoton(ctx,x,y,r,c,a=1){if(a<=0)return;ptGlow(ctx,x,y,r*3.4,c,a);ctx.save();ctx.globalAlpha*=a;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.45,ptC(c,1));g.addColorStop(1,ptC(c,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
function ptElectron(ctx,x,y,r,a=1,lit=0){if(a<=0)return;if(lit>0)ptGlow(ctx,x,y,r*3.2,PT.el,lit*a);ctx.save();ctx.globalAlpha*=a;const g=ctx.createRadialGradient(x-r*.35,y-r*.35,r*.1,x,y,r);g.addColorStop(0,'#ecfbff');g.addColorStop(.5,'#62c9f0');g.addColorStop(1,'#1d5f8a');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=Math.max(1.2,r*.2);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r*.42,y);ctx.lineTo(x+r*.42,y);ctx.stroke();ctx.restore();}
function ptWave(ctx,x0,x1,y,lam,amp,ph,c,lw=2.5,a=1){if(a<=0||x1<=x0)return;ctx.save();ctx.globalCompositeOperation='lighter';const path=()=>{ctx.beginPath();for(let x=x0;x<=x1;x+=2){const yy=y+amp*Math.sin((x-x0)/lam*TAU-ph);x===x0?ctx.moveTo(x,yy):ctx.lineTo(x,yy);}};
 path();ctx.strokeStyle=ptC(c,.2*a);ctx.lineWidth=lw*4.5;ctx.stroke();path();ctx.strokeStyle=ptC(c,.95*a);ctx.lineWidth=lw;ctx.stroke();ctx.restore();}
// The plate's surface: a level edge at y with a smooth hollow of depth d and half-width hw at each x in xs.
function ptSurf(xs,d,hw,y){return x=>y+xs.reduce((s,hx)=>s+d*Math.exp(-(((x-hx)/hw)**2)),0);}
function ptMetal(ctx,x0,x1,y,depth,xs,d,hw,a=1){const S=ptSurf(xs,d,hw,y);if(a<=0)return S;ctx.save();ctx.globalAlpha*=a;ctx.beginPath();ctx.moveTo(x0,y+depth);for(let x=x0;x<=x1;x+=2)ctx.lineTo(x,S(x));ctx.lineTo(x1,y+depth);ctx.closePath();
 const g=ctx.createLinearGradient(0,y,0,y+depth);g.addColorStop(0,'#c4cdda');g.addColorStop(.1,'#848ea0');g.addColorStop(1,'#262c38');ctx.fillStyle=g;ctx.fill();
 ctx.strokeStyle='rgba(235,242,255,.9)';ctx.lineWidth=2;ctx.beginPath();for(let x=x0;x<=x1;x+=2){x===x0?ctx.moveTo(x,S(x)):ctx.lineTo(x,S(x));}ctx.stroke();ctx.restore();return S;}
function ptLamp(ctx,x,y,w,c,a=1,cone=1,beamTo=0){if(a<=0)return;
 if(cone>0&&beamTo>y){ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createLinearGradient(0,y+w*.3,0,beamTo);g.addColorStop(0,ptC(c,.45*cone*a));g.addColorStop(1,ptC(c,.05*cone*a));ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x-w*.42,y+w*.31);ctx.lineTo(x+w*.42,y+w*.31);ctx.lineTo(x+w*.85,beamTo);ctx.lineTo(x-w*.85,beamTo);ctx.closePath();ctx.fill();ctx.restore();}
 ctx.save();ctx.globalAlpha*=a;ctx.fillStyle='#3a4256';ctx.fillRect(x-w*.05,y-w*.35,w*.1,w*.35);ctx.fillStyle='#262c3b';ctx.beginPath();ctx.roundRect(x-w/2,y,w,w*.3,w*.08);ctx.fill();
 ctx.fillStyle=ptC(c,.35+.65*cone);ctx.beginPath();ctx.roundRect(x-w*.42,y+w*.22,w*.84,w*.1,w*.05);ctx.fill();ctx.restore();ptGlow(ctx,x,y+w*.27,w*.6,c,cone*a);}
function ptSkin(ctx,x0,x1,y,h,burn=0,warm=0,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'#e9b896');g.addColorStop(1,'#b47a5c');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x0,y,x1-x0,h,h*.25);ctx.fill();
 ctx.save();ctx.beginPath();ctx.roundRect(x0,y,x1-x0,h,h*.25);ctx.clip();ctx.strokeStyle='rgba(150,90,70,.35)';ctx.lineWidth=1;const cw=Math.min(h,(x1-x0)/7)*.4;for(let q=0;q<7;q++){const xx=x0+(x1-x0)*(q+.5)/7;ctx.beginPath();ctx.moveTo(xx-cw,y+h*.35);ctx.quadraticCurveTo(xx,y+h*.25,xx+cw,y+h*.4);ctx.stroke();}ctx.restore();
 if(burn>0){ctx.globalAlpha=a*burn;const b=ctx.createRadialGradient((x0+x1)/2,y+h*.4,0,(x0+x1)/2,y+h*.4,(x1-x0)*.55);b.addColorStop(0,'rgba(222,46,52,.85)');b.addColorStop(1,'rgba(222,46,52,0)');ctx.fillStyle=b;ctx.beginPath();ctx.roundRect(x0,y,x1-x0,h,h*.25);ctx.fill();}
 ctx.restore();if(warm>0)ptGlow(ctx,(x0+x1)/2,y,(x1-x0)*.5,PT.warm,warm*a*.7);}
function ptSpectrum(ctx,x,y,w,h,a=1){if(a<=0)return;ctx.save();ctx.globalAlpha*=a;const g=ctx.createLinearGradient(x,0,x+w*.76,0);[[0,'#d8261f'],[.18,'#f07a1c'],[.34,'#f5d21e'],[.52,'#3fbf4f'],[.7,'#2f7be0'],[.88,'#5a3bd6'],[1,'#7a2fc8']].forEach(([k,c])=>g.addColorStop(k,c));ctx.fillStyle=g;ctx.fillRect(x,y,w*.76,h);
 ctx.fillStyle='#170f2c';ctx.fillRect(x+w*.76,y,w*.24,h);ctx.save();ctx.beginPath();ctx.rect(x+w*.76,y,w*.24,h);ctx.clip();ctx.strokeStyle='rgba(178,108,255,.6)';ctx.lineWidth=1.5;for(let k=0;k<14;k++){const xx=x+w*.76+k*w*.02;ctx.beginPath();ctx.moveTo(xx,y+h);ctx.lineTo(xx+h*.8,y);ctx.stroke();}ctx.restore();
 ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);ctx.restore();}
// A small molecule as a chain of six beads; the bond after bead k is broken by gap (0 to 1); warm makes it glow.
function ptMolecule(ctx,x,y,s,brk=-1,gap=0,warm=0,a=1){if(a<=0)return;const P=Array.from({length:6},(_,i)=>[x+(i-2.5)*s*.36+(i>brk&&brk>=0?gap*s*.25:0),y+(i%2?-1:1)*s*.12]);
 if(warm>0)ptGlow(ctx,x,y,s*1.3,PT.warm,warm*a*.8);ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle='#d8dde8';ctx.lineWidth=Math.max(2,s*.05);ctx.lineCap='round';
 for(let i=0;i<5;i++){if(i===brk&&gap>.05)continue;ctx.beginPath();ctx.moveTo(P[i][0],P[i][1]);ctx.lineTo(P[i+1][0],P[i+1][1]);ctx.stroke();}
 P.forEach(([px,py],i)=>{const g=ctx.createRadialGradient(px-s*.03,py-s*.03,s*.01,px,py,s*.1);g.addColorStop(0,'#ffffff');g.addColorStop(1,i%3===0?'#6f86c9':'#9aa4b8');ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,s*.09,0,TAU);ctx.fill();});ctx.restore();
 if(brk>=0&&gap>0){const mx=(P[brk][0]+P[brk+1][0])/2, my=(P[brk][1]+P[brk+1][1])/2;ptGlow(ctx,mx,my,s*.5*(1-gap*.6),PT.uv,a*(1-gap*.5));}}
function drawPhoton(ctx,w,h,spec,st){
 const still=!!st.live&&!st.touched&&st.since!==undefined;
 if(still||st.live){const c=st.chapters?.at(-1);st={...st,live:false,stage:(st.chapters?.length||13)-1,since:c?c.end-c.start:14};}
 const small=w<520, tall=h>w*1.05, labels=st.labels, size=small?11:13;
 const preview=st.since===undefined, last=(st.chapters?.length||13)-1, stage=preview?0:Math.min(st.stage,last), since=preview?3:Math.max(0,st.since);
 const ch=st.chapters?.[stage], at=i=>ch?.lines?.[i]?ch.lines[i].start-ch.start:1+4.5*i, t=since, fi=(t0,d=.7)=>clamp((t-t0)/d);
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#060a17');bg.addColorStop(1,'#121a31');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 {ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(w*.5,h*.42,0,w*.5,h*.42,Math.max(w,h)*.6);g.addColorStop(0,'rgba(120,140,220,.07)');g.addColorStop(1,'rgba(120,140,220,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.restore();
  const v=ctx.createRadialGradient(w*.5,h*.5,Math.min(w,h)*.35,w*.5,h*.5,Math.max(w,h)*.75);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.35)');ctx.fillStyle=v;ctx.fillRect(0,0,w,h);}
 const tag=(s,x,y,a=1)=>{if(!labels||!s||a<=.02)return;ctx.save();ctx.globalAlpha=Math.min(1,a*1.4);ctx.font=`700 ${size}px ${FONT}`;const hw=ctx.measureText(s).width/2+8;pill(ctx,s,clamp(x,hw,w-hw),clamp(y,size+10,h-size-6),{align:'center',size,weight:700,color:'rgba(29,43,58,.94)'});ctx.restore();};
 const cx=w/2, cy=h*.5, m=Math.min(w,h), pr=Math.max(3,m*.012), er=Math.max(6,m*.026);
 const pic=['lamps','guess','freq','metal','results','notwave','lumps','one','adding','apart','millikan','skin','close'][stage]||'close';
 const K=Physics.phK, Ered=Physics.phEnergy(K.red), Euv=Physics.phEnergy(K.uva), W=K.work;
 const hash=k=>{const s=Math.sin(k*127.1+311.7)*43758.5453;return s-Math.floor(s);};
 // A freed electron leaving with a short fading trail behind it; the same trail length for the same energy.
 const flyer=(x0,y0,dt,E,a,slow=1)=>{if(a<=0||dt<0)return;const sp=m*.14*slow*Math.sqrt(Math.max(.05,E-W)), x=x0+dt*sp*.18, y=y0-dt*sp;
  ctx.save();ctx.globalCompositeOperation='lighter';const L=Math.min(dt*sp,m*.07), g=ctx.createLinearGradient(x,y+L,x,y);g.addColorStop(0,'rgba(96,210,255,0)');g.addColorStop(1,`rgba(96,210,255,${.6*a})`);ctx.strokeStyle=g;ctx.lineWidth=er*.8;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-L*.18,y+L);ctx.lineTo(x,y);ctx.stroke();ctx.restore();ptElectron(ctx,x,y,er,a,1);};
 // The plate used in several chapters: n hollows along an edge; photons fall onto them; red kicks lift an electron
 // partway and it falls back, ultraviolet ones lift it out and it flies off, and the hollow refills.
 const plate=(opt)=>{const {n=small?5:7,y=tall?h*.6:h*.64,x0=w*.06,x1=w*.94,rate=0,col=PT.red,E=Ered,t0=0,t1=1e9,a=1,hide=-1,ps=pr,fall=.7,top0=0}=opt;
  const xs=Array.from({length:n},(_,i)=>x0+(x1-x0)*(i+.5)/n), d=Math.min(m*.11,(x1-x0)/n*.42), hw=(x1-x0)/n*.24, S=ptMetal(ctx,0,w,y,h-y,xs,d,hw,a);
  const top=Math.max(top0,y-Math.min(h*.5,y-h*.06)), hits=xs.map(()=>[]), tauV=.15;
  if(rate>0){const k1=Math.ceil((Math.min(t,t1)-t0+fall)*rate)+1;
   for(let k=0;k<=k1;k++){const tk=t0+k/rate+hash(k)*.5/rate;if(tk>t1)break;const i=Math.floor(hash(k+.37)*n);if(i===hide)continue;const x=xs[i]+(hash(k+.71)-.5)*hw*.6;
    if(t<tk&&t>tk-fall){const u=(tk-t)/fall;ptPhoton(ctx,x,S(x)-er-u*(S(x)-er-top),ps,col,a);} if(tk<=t)hits[i].push(tk);}}
  xs.forEach((hx,i)=>{if(i===hide)return;const ry=S(hx)-er, H=hits[i];
   if(E<W){const jig=Physics.phJiggle(t,H,E,tauV), up=d*Math.min(.92,jig/W);ptElectron(ctx,hx,ry-up,er,a,Math.min(1,jig/W));}
   else{const lastHit=H.length?H[H.length-1]:-1e9, back=fi(lastHit+.3,.3);ptElectron(ctx,hx,ry,er,a*(H.length?back:1),0);
    H.forEach(th=>flyer(hx+(hash(th*7.3)-.5)*hw*.6,ry-d,t-th,E,a*(1-fi(th+1.2,.4))));}});
  return {xs,S,d,y,hw};};
 const dashLine=(x0,y0,x1,y1,a=1)=>{if(a<=0)return;ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle='rgba(255,230,140,.9)';ctx.lineWidth=2;ctx.setLineDash([6,5]);ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();ctx.restore();};
 if(preview){
  // The poster: a flood of red photons raining onto a metal edge whose electrons stay put, and a single violet
  // photon diving into one hollow, its electron flying off.
  const y=h*.7, xs=[w*.12,w*.28,w*.44,w*.6,w*.76,w*.92], d=h*.06, hw=w*.035, S=ptMetal(ctx,0,w,y,h-y,xs,d,hw,1), r=h*.018;
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle='rgba(255,72,60,.3)';ctx.lineWidth=r*.7;ctx.lineCap='round';
  for(let k=0;k<70;k++){const x=w*.04+hash(k)*w*.62, yy=h*.06+hash(k+.5)*(y-h*.11);ctx.beginPath();ctx.moveTo(x,yy-h*.035);ctx.lineTo(x,yy);ctx.stroke();}ctx.restore();
  for(let k=0;k<70;k++){const x=w*.04+hash(k)*w*.62, yy=h*.06+hash(k+.5)*(y-h*.11);ptPhoton(ctx,x,yy,r*.8,PT.red,.85);}for(const q of [0,1,2])ptPhoton(ctx,xs[q]+w*.01,S(xs[q])-h*.1,r*.8,PT.red,.9);
  xs.forEach((hx,i)=>{if(i!==4)ptElectron(ctx,hx,S(hx)-h*.035,h*.035,1,0);});
  ctx.save();ctx.globalCompositeOperation='lighter';const tg=ctx.createLinearGradient(w*.73,h*.12,xs[4],S(xs[4])-h*.04);tg.addColorStop(0,'rgba(178,108,255,0)');tg.addColorStop(1,'rgba(178,108,255,.75)');ctx.strokeStyle=tg;ctx.lineWidth=r*1.4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(w*.73,h*.12);ctx.lineTo(xs[4],S(xs[4])-h*.05);ctx.stroke();
  const g=ctx.createLinearGradient(xs[4],S(xs[4]),w*.84,h*.4);g.addColorStop(0,'rgba(96,210,255,0)');g.addColorStop(1,'rgba(96,210,255,.75)');ctx.strokeStyle=g;ctx.lineWidth=h*.022;ctx.beginPath();ctx.moveTo(xs[4],S(xs[4])-h*.03);ctx.lineTo(w*.84,h*.4);ctx.stroke();ctx.restore();
  ptPhoton(ctx,xs[4]-w*.004,S(xs[4])-h*.07,r*2.4,PT.uv,1);ptElectron(ctx,w*.84,h*.4,h*.035,1,1);return;}
 if(pic==='lamps'){
  // A bright red lamp over skin that only warms; then an ultraviolet lamp, dim to the eye, over skin that reddens;
  // then the spectrum, red to violet, and past violet the dark band of ultraviolet.
  const lw=Math.min(w*.2,h*.26), lxA=w*.27, lxB=w*.73, ly=h*.1, sy=tall?h*.5:h*.58, sh=Math.max(18,h*.08), sw=Math.min(w*.36,lw*1.9), uv=fi(at(1),.8), burn=fi(at(1)+1.2,3.5);
  ptLamp(ctx,lxA,ly,lw,PT.red,1,1,sy);ptLamp(ctx,lxB,ly,lw,PT.uv,fi(at(1)-.6,.6),.3*uv,sy);
  ptSkin(ctx,lxA-sw/2,lxA+sw/2,sy,sh,0,fi(.6,2),1);ptSkin(ctx,lxB-sw/2,lxB+sw/2,sy,sh,burn,0,fi(at(1)-.6,.6));
  tag('brightest red',lxA,sy+sh+size+10,fi(.6)*(h<w*.5?1-fi(at(2),1):1));tag('warm, not burnt',lxA,sy+sh+size*3+12,fi(1.8)*(t<at(2)?1:0));
  const sp=fi(at(2),1), keep=h<w*.5?1-sp:1;tag('ultraviolet lamp',lxB,sy+sh+size+10,uv*(t<at(1)+2.2?1:0));tag('sunburnt',lxB,sy+sh+size+10,fi(at(1)+2.2)*keep);
  if(sp>0){const bx=w*.1, bw=w*.8, by=tall?h*.82:h*.84, bh=Math.max(12,h*.04);ptSpectrum(ctx,bx,by,bw,bh,sp);tag('visible',bx+bw*.38,by-size-6,fi(at(2)+.5));tag('ultraviolet',bx+bw*.88,by-size-6,fi(at(2)+.8));}}
 else if(pic==='guess'){
  // Sea waves on a shore seen from the side, a small swell and a big one breaking into foam; then a big, bright red
  // wave reaching a band of skin that only warms; then the light as lumps: small red kicks, bigger ultraviolet ones.
  const A=1-fi(at(1),.8), B=fi(at(1),.8)*(1-fi(at(2),.8)), C=fi(at(2),.8), y1=h*.36, y2=h*.64, lam=Math.min(w*.16,m*.3);
  if(A>0){const sea=(yb,amp,x0,x1)=>{ctx.save();ctx.globalAlpha=A;ctx.beginPath();ctx.moveTo(x0,yb+m*.12);for(let x=x0;x<=x1;x+=3)ctx.lineTo(x,yb-amp*Math.sin((x-x0)/lam*TAU-t*3));ctx.lineTo(x1,yb+m*.12);ctx.closePath();
    const g=ctx.createLinearGradient(0,yb-amp,0,yb+m*.12);g.addColorStop(0,'rgba(90,170,215,.75)');g.addColorStop(1,'rgba(30,80,130,.6)');ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(225,245,255,.85)';ctx.lineWidth=2;ctx.beginPath();for(let x=x0;x<=x1;x+=3){const yy=yb-amp*Math.sin((x-x0)/lam*TAU-t*3);x===x0?ctx.moveTo(x,yy):ctx.lineTo(x,yy);}ctx.stroke();ctx.restore();};
   const beach=(yb)=>{const xa=w*.74, ya=yb+m*.12, xb=w*.97, yb2=yb-m*.05;ctx.save();ctx.globalAlpha=A;ctx.fillStyle='#c9b48a';ctx.beginPath();ctx.moveTo(xa,ya);ctx.lineTo(xb,yb2);ctx.lineTo(xb,ya);ctx.closePath();ctx.fill();ctx.strokeStyle='#e2d2a8';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(xa,ya);ctx.lineTo(xb,yb2);ctx.stroke();ctx.restore();return yy=>xa+(ya-yy)/(ya-yb2)*(xb-xa);};
   sea(y1,m*.02,w*.04,w*.9);const s1=beach(y1);sea(y2,m*.07,w*.04,w*.9);const s2=beach(y2), e2=s2(y2);
   const ph=(t*3)%TAU, burst=Math.max(0,Math.sin(ph));if(burst>.15)for(let q=0;q<10;q++){const an=-Math.PI/2+(q-4.5)*.28, rr=m*.06*burst*(.6+hash(q)*.6);ptGlow(ctx,e2+Math.cos(an)*rr,y2-m*.02+Math.sin(an)*rr,m*.012,[235,248,255],A*burst);}
   tag('small wave',w*.32,y1-m*.06-size,A*(t<at(1)?1:0));tag('bigger wave, more energy',w*.32,y2+m*.14+size,A*(t<at(1)?1:0));}
  if(B>0){const sk=w*.8, sh=h*.22;ptWave(ctx,w*.06,sk,cy,lam,m*.14,t*3,PT.red,3.5,B);ptSkin(ctx,sk,w*.95,cy-sh/2,sh,0,0,B);ptGlow(ctx,sk,cy,m*.16,PT.warm,B*(.6+.3*Math.sin(t*2)));tag('bright red: no sunburn',w*.45,cy+m*.14+size*2+8,fi(at(1)+1.4)*B*(t<at(2)?1:0));}
  if(C>0){const n=9;for(let k=0;k<n;k++){const u=((k/n+t*.06)%1), x=w*.06+u*w*.86;ptPhoton(ctx,x,y1,pr*1.1,PT.red,C);}for(let k=0;k<5;k++){const u=((k/5+t*.06)%1), x=w*.06+u*w*.86;ptPhoton(ctx,x,y2,pr*2.2,PT.uv,C);}
   tag('red lumps: small kicks',cx,y1-m*.06-size,C);tag('ultraviolet lumps: bigger kicks',cx,y2+m*.08+size,C);}}
 else if(pic==='freq'){
  // A red wave and an ultraviolet wave half its wavelength, moving at the same speed past a marker; a bead rides one
  // crest of each; plain ticks tally the crests that pass, two ultraviolet ticks for every red one.
  const x0=w*.08, x1=w*.92, y1=h*.34, y2=h*.62, L=Math.min(w*.26,m*.44), v=L*.45, amp=m*.06, mk=w*.62, ph=(t*v)/L*TAU;
  ptWave(ctx,x0,x1,y1,L,amp,ph,PT.red,3,1);ptWave(ctx,x0,x1,y2,L/2,amp,ph*2,PT.uv,3,fi(.4));
  for(const [y,lam,c] of [[y1,L,PT.red],[y2,L/2,PT.uv]]){const wrap=Math.max(L,Math.floor((x1-x0-L)/L)*L), xb=x0+((t*v)%wrap)+lam*.75;ptGlow(ctx,xb,y-amp,m*.03,c,fi(at(1)));ctx.save();ctx.globalAlpha=fi(at(1));ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(xb,y-amp,3,0,TAU);ctx.fill();ctx.restore();}
  if(t>=at(1)){const a=fi(at(1));for(const y of [y1,y2]){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(mk,y-amp*1.6);ctx.lineTo(mk,y+amp*1.6);ctx.stroke();ctx.restore();}}
  const cnt=fi(at(2),.5);if(cnt>0){const tt=Math.max(0,t-at(2)), nR=Math.min(6,Math.floor(tt*v/L)), nU=2*nR, tick=(x,y,c)=>{ctx.save();ctx.globalAlpha=cnt;ctx.strokeStyle=c;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x,y-m*.016);ctx.lineTo(x,y+m*.016);ctx.stroke();ctx.restore();};
   for(let k=0;k<nR;k++)tick(mk+m*.04+k*m*.028,y1-amp*1.9,'#ff8a7a');for(let k=0;k<Math.min(nU,12);k++)tick(mk+m*.04+k*m*.028,y2-amp*1.9,'#cfa8ff');}
  tag('red',x0+m*.06,y1-amp-size-8,fi(.3));tag('ultraviolet',x0+m*.1,y2-amp-size-8,fi(.6));
  tag('same speed',mk,y2+amp*1.6+size+10,fi(at(1)+.4)*(t<at(2)?1:0));tag('twice as often',mk,y2+amp*1.6+size+10,fi(at(2)+1.5));}
 else if(pic==='metal'){
  // The plate with its electrons resting in hollows; an ultraviolet photon knocks one out and it flies off; the
  // hollow refills, and its lip is marked with the height a kick must lift the electron.
  const ni=small?5:7, i=Math.floor(ni/2), hit=at(1)+.8, gone=t>hit&&t<hit+3, P=plate({rate:0,a:1,hide:gone?i:-1}), hx=P.xs[i], ry=P.S(hx)-er;
  if(t>at(1)&&t<hit){const u=(hit-t)/.8;ptPhoton(ctx,hx,ry-u*h*.4,pr*1.8,PT.uv,1);}
  if(t>hit)flyer(hx,ry-P.d,t-hit,Euv,1-fi(hit+2.4,.5));
  if(t>hit+3){ctx.save();ctx.globalAlpha=fi(hit+3,.4);ctx.restore();}
  const lip=fi(at(2),.8);if(lip>0){dashLine(hx-P.hw*1.6,P.y-er,hx+P.hw*1.6,P.y-er,lip);ctx.save();ctx.globalAlpha=lip;ctx.strokeStyle='rgba(255,230,140,.9)';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(hx,ry-er*1.3);ctx.lineTo(hx,P.y-er+4);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(hx-5,P.y-er+10);ctx.lineTo(hx,P.y-er+3);ctx.lineTo(hx+5,P.y-er+10);ctx.stroke();ctx.restore();}
  tag('a metal plate',cx,P.y+h*.16,fi(.5));tag('electrons in hollows',cx,P.y-h*.2,fi(1.2)*(t<at(2)?1:0));tag('a hard enough kick',hx,P.y-er-size-14,lip);}
 else if(pic==='results'){
  // Bright red rains on the plate: electrons jump partway and fall back. Dim ultraviolet: few photons, each frees an
  // electron at once. Bright ultraviolet: more freed, each with the same short trail.
  const seg=t<at(1)?0:t<at(2)?1:2, t0=[0,at(1),at(2)][seg], lt=tall?h*.14:h*.12, cfg=[{rate:14,col:PT.red,E:Ered,ps:pr},{rate:1.4,col:PT.uv,E:Euv,ps:pr*1.8,fall:1},{rate:5,col:PT.uv,E:Euv,ps:pr*1.8}][seg];
  plate({...cfg,t0,a:1,top0:lt+size*2});
  tag('bright red: none freed',cx,lt,fi(.6)*(seg===0?1:0));tag('dim ultraviolet: some, at once',cx,lt,fi(at(1)+.6)*(seg===1?1:0));tag('more freed, none faster',cx,lt,fi(at(2)+.8)*(seg===2?1:0));}
 else if(pic==='notwave'){
  // What a wave would do: a dim ultraviolet wave washes the plate while the kick it should build rises slowly in a
  // bar; what happens: an ultraviolet photon frees an electron at once, again every few seconds. Then the wave
  // breaks into lumps and the bar fades.
  const piece=fi(at(2),1), hits=t>at(1)+.6?Array.from({length:6},(_,k)=>at(1)+.6+k*3).filter(k=>k<=t+.5):[], lastH=hits.length?hits[hits.length-1]:-9, gone=t>lastH&&t<lastH+.5+.5;
  const P=plate({rate:0,a:1,hide:gone?1:-1}), bx=tall?w*.84:w*.88, bt=h*.22, bb=P.y-h*.14, fill=clamp((Math.min(t,at(2))-.4)/16)*.85, lipY=bb-(bb-bt)*.92, fade=1-.6*fi(at(2),.8);
  if(piece<1)ptWave(ctx,w*.04,w*.78,h*.3,Math.min(w*.1,m*.2),m*.03,t*4,PT.uv,2.5,(1-piece)*(t<at(1)?.55:.45));
  if(piece>0){for(let k=0;k<7;k++){const u=((k/7+t*.08)%1);ptPhoton(ctx,w*.04+u*w*.72,h*.3,pr*1.8,PT.uv,piece);}}
  ctx.save();ctx.globalAlpha=fade;ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(bx-m*.025,bt,m*.05,bb-bt);ctx.fillStyle='rgba(178,108,255,.75)';ctx.fillRect(bx-m*.025,bb-(bb-bt)*fill,m*.05,(bb-bt)*fill);ctx.strokeStyle='rgba(255,230,140,.9)';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(bx-m*.045,lipY);ctx.lineTo(bx+m*.045,lipY);ctx.stroke();ctx.restore();
  const hx=P.xs[1], ry=P.S(hx)-er;hits.forEach(k=>{const dt=t-k;if(dt<0&&dt>-.5){const u=-dt/.5;ptPhoton(ctx,hx,ry-u*h*.28,pr*1.8,PT.uv,1);}if(dt>=0)flyer(hx,ry-P.d,dt,Euv,1-fi(k+1.6,.4));});
  tag('a wave: slow build-up',bx,bt-size-8,fi(.8)*fade);tag('seen: out at once',hx,P.y-h*.24,fi(at(1)+1.2)*(t<at(2)?1:0));tag('lumps of light',cx*.8,h*.18,fi(at(2)+.6));}
 else if(pic==='lumps'){
  // A beam of photons; a dim beam and a bright one, the same size of photon; red photons beside ultraviolet ones,
  // each with a bar for its energy, the ultraviolet bar twice as long.
  const A=1-fi(at(1),.6), B=fi(at(1),.6)*(1-fi(at(2),.6)), C=fi(at(2),.6), x0=w*.06, x1=w*.94, beam=(y,n,col,r,a,sp=.07)=>{for(let k=0;k<n;k++){const u=((k/n+hash(k)*.02+t*sp)%1);ptPhoton(ctx,x0+u*(x1-x0),y+(hash(k+.3)-.5)*m*.03,r,col,a);}};
  if(A>0){beam(cy,10,PT.red,pr*1.2,A);tag('photons',cx,cy-m*.1-size,A);}
  if(B>0){beam(h*.36,4,PT.red,pr*1.2,B);beam(h*.64,16,PT.red,pr*1.2,B);tag('dim: few photons',cx,h*.36-m*.08-size,B);tag('bright: more, same size',cx,h*.64+m*.08+size,B);}
  if(C>0){const r1=h*.26, r2=h*.6;beam(r1,9,PT.red,pr*1.1,C);beam(r2,9,PT.uv,pr*2,C);const bx=w*.2, bh=Math.max(8,m*.025), unit=Math.min(w*.18,m*.3);ctx.save();ctx.globalAlpha=C;ctx.fillStyle=ptC(PT.red,.9);ctx.fillRect(bx,r1+m*.06,unit*Ered/Euv,bh);ctx.fillStyle=ptC(PT.uv,.9);ctx.fillRect(bx,r2+m*.08,unit,bh);ctx.restore();
   tag('red: smaller kick',bx+unit*.25,r1+m*.06+bh+size+8,fi(at(2)+.6));tag('ultraviolet: twice the kick',bx+unit*.5,r2+m*.08+bh+size+8,fi(at(2)+1.2));}}
 else if(pic==='one'){
  // One hollow, close up, its escape line marked: a red photon lifts the electron partway and it falls back; a flood
  // of red does the same again and again; then ultraviolet photons, one every few seconds, each lift it out and it
  // flies off with its leftover kick, and the hollow refills.
  const y=tall?h*.62:h*.66, xs=[cx], d=Math.min(h*.22,m*.3), hw=Math.min(w*.16,m*.28), S=ptMetal(ctx,0,w,y,h-y,xs,d,hw,1), R=er*1.8, rest=S(cx)-R, tauV=.3, fall=.6, lipH=rest-(y-R);
  dashLine(cx-hw*1.8,y-R,cx+hw*1.8,y-R,1);
  const uvs=Array.from({length:6},(_,k)=>at(2)+.8+k*3.5), firstUV=uvs[0], reds=[.8,...(t>at(1)?Array.from({length:14},(_,k)=>at(1)+.4+k*.85):[])].filter(k=>k<firstUV-.4);
  reds.forEach(tk=>{if(t<tk&&t>tk-fall){const u=(tk-t)/fall;ptPhoton(ctx,cx+(hash(tk)-.5)*hw*.3,rest-u*h*.4,pr*1.5,PT.red,1);}});
  uvs.forEach(k=>{if(t<k&&t>k-fall){const u=(k-t)/fall;ptPhoton(ctx,cx,rest-u*h*.4,pr*2.6,PT.uv,1);}});
  const lastUV=uvs.filter(k=>k<=t).pop();
  if(lastUV===undefined){const jig=Physics.phJiggle(t,reds.filter(k=>k<=t),Ered,tauV), up=lipH*Math.min(.9,jig/W)/.9*.88;ptElectron(ctx,cx,rest-up,R,1,Math.min(1,jig/W));}
  else{const dt=t-lastUV;if(dt<2.8){const yy=dt<.35?rest-lipH*(dt/.35)*1.15:rest-lipH*1.15-(dt-.35)*m*.12, xx=cx+Math.max(0,dt-.35)*m*.05;
    ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createLinearGradient(cx,rest,xx,yy);g.addColorStop(0,'rgba(96,210,255,0)');g.addColorStop(1,`rgba(96,210,255,${.45*(1-fi(lastUV+2.3,.5))})`);ctx.strokeStyle=g;ctx.lineWidth=R*.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(cx,rest);ctx.lineTo(xx,yy);ctx.stroke();ctx.restore();
    ptElectron(ctx,xx,yy,R,1-fi(lastUV+2.3,.5),1);}
   ptElectron(ctx,cx,rest,R,fi(lastUV+1.4,.5),0);}
  tag('escape',cx+hw*1.5,y-R-size-6,fi(.5));tag('one photon at a time',cx,h*.1,fi(.6)*(t<at(1)?1:0));tag('red: too weak',cx,h*.1,fi(at(1)+.6)*(t<at(2)?1:0));tag('ultraviolet: out, with speed',cx,h*.1,fi(at(2)+1.2));}
 else if(pic==='adding'){
  // A trace of the electron's jiggle over time under the escape line: each red photon drops in at the trace's head,
  // the trace jumps and dies away long before the next one lands.
  const gx=w*.12, gw=w*.78, gy=tall?h*.24:h*.22, gh=tall?h*.46:h*.54, base=gy+gh, top=gy, Wy=base-gh*.62, scale=(base-Wy)/W, tauV=.12, span=9, T0=Math.max(0,t-span);
  const kicks=Array.from({length:30},(_,k)=>.9+k*1.7), lastK=tt=>{let l=-9;for(const k of kicks){if(k<=tt)l=k;else break;}return l;};
  ctx.save();ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(gx,top);ctx.lineTo(gx,base);ctx.lineTo(gx+gw,base);ctx.stroke();ctx.restore();dashLine(gx,Wy,gx+gw,Wy,1);
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=ptC(PT.el,.95);ctx.lineWidth=2.5;ctx.beginPath();
  for(let q=0;q<=400;q++){const tt=T0+q/400*Math.min(span,t-T0);const lk=lastK(tt), v=Physics.phJiggle(tt,kicks.filter(k=>k<=tt),Ered,tauV)*Math.abs(Math.cos((tt-lk)*18));const x=gx+(tt-T0)/span*gw, yy=Math.min(base,base-v*scale);q?ctx.lineTo(x,yy):ctx.moveTo(x,yy);}ctx.stroke();ctx.restore();
  const head=gx+(t-T0)/span*gw;kicks.forEach(k=>{if(t<k&&t>k-.45){const u=(k-t)/.45;ptPhoton(ctx,head,base-u*(gh*.9),pr*1.4,PT.red,1);}});
  kicks.forEach(k=>{if(k<=t&&k>=T0){const x=gx+(k-T0)/span*gw;ptGlow(ctx,x,base-Ered*scale,m*.02,PT.red,.7*(1-fi(k+.5,1)));}});
  tag('jiggle',gx+m*.06,top-size-4,fi(.4));tag('escape line',gx+gw*.82,Wy-size-6,fi(.5));tag('time',gx+gw-m*.04,base+size+8,fi(.5));
  tag('fades in an instant',gx+gw*.45,top+size*.6,fi(at(1)+.4)*(t<at(2)?1:0));tag('gaps between kicks',gx+gw*.45,top+size*.6,fi(at(2)+.4));}
 else if(pic==='apart'){
  // A flood of red on a long plate: photons land all over it, but one ringed electron is hit only now and then, its
  // jiggle long gone before its next kick; then two photons land on it together and it escapes.
  const n=small?7:11, ring=Math.floor(n/2), dbl=at(2)+1.4, out=t>dbl;
  const P=plate({n,rate:3.5,fall:1.1,col:PT.red,E:Ered,hide:ring}), hx=P.xs[ring], ry=P.S(hx)-er;
  const own=[1.4,5.6,9.6,13.6].filter(k=>k<dbl-.6);
  own.forEach(k=>{if(t<k&&t>k-.7){const u=(k-t)/.7;ptPhoton(ctx,hx,ry-u*(ry-h*.1),pr,PT.red,1);}});
  if(t<dbl&&t>dbl-.9){const u=(dbl-t)/.9;for(const s of [-1,1])ptPhoton(ctx,hx+s*er*.9*u,ry-u*(ry-h*.1),pr*1.1,PT.red,1);}
  if(!out){const jig=Physics.phJiggle(t,own.filter(k=>k<=t),Ered,.15), up=P.d*Math.min(.92,jig/W);ptElectron(ctx,hx,ry-up,er,1,Math.min(1,jig/W));
   ctx.save();ctx.strokeStyle='rgba(255,230,140,.85)';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.arc(hx,ry,er*2.4,0,TAU);ctx.stroke();ctx.restore();}
  else{flyer(hx,ry-P.d,t-dbl,2*Ered,1-fi(dbl+7,.5),.35);ptElectron(ctx,hx,ry,er,fi(dbl+2,.6),0);}
  tag('one electron, now and then',hx,ry-er*2.4-size-10,fi(.6)*(t<at(2)?1:0));tag('two at once: lasers only',hx,ry-er*2.4-size-10,fi(dbl+.3));}
 else if(pic==='millikan'){
  // A clean metal plate in a glass tube, lit from above on the face toward the collector, electrons crossing to it;
  // then a graph of the leftover energy against frequency: the predicted straight line, dashed, rising from the
  // threshold, then measured points for each colour landing on it.
  const tube=1-fi(at(1),.8), gr=fi(at(1),.8);
  if(tube>0){const tw=Math.min(w*.5,m*.8), th2=tw*.5, tx=cx, ty=cy+m*.04, ex=tx-tw*.28, cxr=tx+tw*.26;
   ctx.save();ctx.globalAlpha=tube;ctx.fillStyle='rgba(200,220,255,.06)';ctx.strokeStyle='rgba(220,235,255,.7)';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(tx,ty,tw/2,th2/2,0,0,TAU);ctx.fill();ctx.stroke();
   ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(tx,ty,tw/2-8,th2/2-8,0,Math.PI*1.05,Math.PI*1.35);ctx.stroke();
   ctx.fillStyle='#8e98aa';ctx.fillRect(ex-tw*.025,ty-th2*.3,tw*.05,th2*.6);ctx.fillStyle='#5a6274';ctx.fillRect(cxr,ty-th2*.25,tw*.04,th2*.5);ctx.restore();
   const lx=tx-tw*.05, ly=ty-th2*.5-Math.min(w*.1,m*.16)*.9;ptLamp(ctx,lx,ly,Math.min(w*.1,m*.16),PT.uv,tube,.6,0);
   ctx.save();ctx.translate(lx,ly+Math.min(w*.1,m*.16)*.3);const an=Math.atan2(ty-(ly+Math.min(w*.1,m*.16)*.3),ex+tw*.03-lx);ctx.rotate(an);ptWave(ctx,0,Math.hypot(ty-ly,ex+tw*.03-lx)*.92,0,m*.04,m*.012,t*5,PT.uv,2,tube);ctx.restore();
   for(let k=0;k<4;k++){const u=((t*.6+k/4)%1);ptElectron(ctx,ex+tw*.04+u*(cxr-ex-tw*.06),ty+(k-1.5)*th2*.1,er*.7,tube*(u<.92?1:0),.6);}
   tag('a plate under glass',tx,ty+th2/2+size+12,tube*fi(.6));}
  if(gr>0){const gx=w*.14, gw=w*.74, gy=h*.16, gh=h*.58, base=gy+gh, fmin=380, fmax=1050, Emax=2.6, X=f=>gx+(f-fmin)/(fmax-fmin)*gw, Y=E=>base-E/Emax*gh, f0=Physics.phFreqTHz(Physics.phThreshold());
   ctx.save();ctx.globalAlpha=gr;ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx,base);ctx.lineTo(gx+gw,base);ctx.stroke();
   ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2.5;ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(X(f0),Y(0));ctx.lineTo(X(fmax),Y(Physics.phLeft(299792.458/fmax)));ctx.stroke();ctx.setLineDash([]);
   ctx.fillStyle='rgba(255,230,140,.95)';ctx.beginPath();ctx.arc(X(f0),Y(0),4,0,TAU);ctx.fill();ctx.restore();
   const pts=[[560,[160,220,70]],[520,[80,210,90]],[450,[70,130,255]],[400,[140,90,240]],[350,[178,108,255]],[300,[178,108,255]]];
   pts.forEach(([nm,c],j)=>{const a=fi(at(1)+2.2+j*.35,.4)*gr;if(a<=0)return;const f=Physics.phFreqTHz(nm);ptPhoton(ctx,X(f),Y(Physics.phLeft(nm)),pr*1.6,c,a);});
   tag('frequency',gx+gw-m*.06,base+size+10,gr);tag('leftover energy',gx+m*.12,gy-size-4,gr);tag('threshold',X(f0),base+size+10,gr);
   tag('predicted: a straight line',gx+gw*.38,gy+size*.6,fi(at(1)+.4)*(t<at(1)+2.2?1:0));tag('measured: on the line',gx+gw*.38,gy+size*.6,fi(at(1)+2.6)*(t<at(2)?1:0));tag('Nobel Prize, 1921',gx+gw*.38,gy+size*.6,fi(at(2)+.4));}}
 else if(pic==='skin'){
  // Two molecules in a skin cell with its nucleus: an ultraviolet photon snaps a link in one with a flash; red
  // photons rain on the other, which only glows warm.
  const cellW=tall?w*.86:w*.8, cellH=tall?h*.6:h*.62;ctx.save();ctx.fillStyle='rgba(233,170,140,.22)';ctx.strokeStyle='rgba(240,190,160,.7)';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(cx,cy,cellW/2,cellH/2,0,0,TAU);ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(150,90,120,.35)';ctx.beginPath();ctx.ellipse(small?cx-cellW*.3:cx,small?cy-cellH*.02:cy-cellH*.3,small?cellW*.06:cellW*.08,small?cellH*.06:cellH*.09,0,0,TAU);ctx.fill();ctx.restore();
  const s=Math.min(small?cellW*.34:cellW*.2,m*.4), mA=small?[cx+s*.1,cy-cellH*.22]:[cx-cellW*.25,cy-cellH*.06], mB=small?[cx-s*.15,cy+cellH*.16]:[cx+cellW*.2,cy+cellH*.16], hitT=at(1)+.8, gap=fi(hitT,.6)*(small?1:1.2), reds=t>at(2)?Array.from({length:12},(_,k)=>at(2)+.4+k*.55):[];
  let warm=0;reds.forEach(tk=>{if(t<tk&&t>tk-.6){const u=(tk-t)/.6;ptPhoton(ctx,mA[0]+(hash(tk)-.5)*s*.6,mA[1]-u*cellH*.5,pr*1.3,PT.red,1);}if(tk<=t)warm=Math.max(warm,Math.exp(-(t-tk)/.5));});
  ptMolecule(ctx,mA[0],mA[1],s,-1,0,warm*.9,1);
  if(t>at(1)&&t<hitT){const u=(hitT-t)/.8;ptPhoton(ctx,mB[0],mB[1]-u*cellH*.5,pr*2.4,PT.uv,1);}
  ptMolecule(ctx,mB[0],mB[1],s,2,gap,0,1);if(t>hitT)ptGlow(ctx,mB[0]+s*.05,mB[1],s*.6,PT.uv,1-fi(hitT,.8));
  tag('molecules in a skin cell',cx,cy-cellH/2-size-4,fi(.5)*(t<at(1)?1:0));tag('ultraviolet: a broken link',mB[0],mB[1]+s*.4+size+8,fi(hitT+.4));tag('red: only warmth',mA[0],small?mA[1]-s*.36-size:mA[1]+s*.4+size+8,fi(at(2)+1.4));}
 else{
  // Red and ultraviolet lumps streaming; the old smooth-wave picture breaking up, its dashes shrinking to dots; then
  // a wave crossing to a screen, where it lands as single flashes at scattered places and times.
  const A=1-fi(at(2),.8), C=fi(at(2),.8), L=Math.min(w*.18,m*.34), x0=w*.06, x1=w*.94;
  if(A>0){for(let k=0;k<10;k++){const u=((k/10+t*.06)%1);ptPhoton(ctx,x0+u*(x1-x0),h*.32,pr*1.1,PT.red,A);}for(let k=0;k<6;k++){const u=((k/6+t*.06)%1);ptPhoton(ctx,x0+u*(x1-x0),h*.54,pr*2,PT.uv,A);}
   const cr=fi(at(1)+.4,2.4);if(t>at(1)){const wa=A*fi(at(1),.6);ptWave(ctx,x0,x1,h*.78,L,m*.03,t*2,PT.wave,2,wa*(1-cr)*.7);if(cr>0)for(let k=0;k<16;k++){const x=x0+(k+.5)/16*(x1-x0), y0=h*.78+m*.03*Math.sin((x-x0)/L*TAU-t*2), yy=y0-(y0-h*.6)*cr*(.4+.6*hash(k));ptGlow(ctx,x,yy,m*.015+m*.01*cr,PT.uv,wa*cr);}}
   tag('lumps, sized by colour',cx,h*.16,A*fi(.5));tag('the smooth wave breaks up',cx,h*.78+m*.05+size+6,A*fi(at(1)+.8));}
  if(C>0){const y=cy, amp=m*.07, sx=w*.84;ptWave(ctx,x0,sx-m*.02,y,L,amp,t*2.5,PT.uv,2.5,C*.8);ctx.save();ctx.globalAlpha=C;ctx.fillStyle='#2a3142';ctx.fillRect(sx,y-h*.3,m*.03,h*.6);ctx.restore();
   for(let k=0;k<24;k++){const tk=at(2)+.6+k*.45+hash(k)*.3;if(t<tk||t>tk+.9)continue;const fy=y+(hash(k+.4)-.5)*h*.5;ptPhoton(ctx,sx,fy,pr*2*(1-fi(tk+.2,.7)*.6),PT.uv,C*(1-fi(tk+.3,.6)));}
   tag('travels like a wave',w*.4,y-amp-size-26,fi(at(2)+.6));tag('arrives in lumps',sx-m*.02,y+h*.3+size+10,fi(at(2)+1.2));}}
}
/* AGENT-ENGINES: scene. Draw functions and helpers for engines the daily run builds from a research brief are
   spliced in above this line (lab/build_engine.py); they are top-level declarations in this closure. */

const ENGINES={
 /* AGENT-ENGINES: map. Map entries for agent-built engines are spliced in above this line. */
 'light-bending':{draw:drawLight,a:['Mass','how much mass sits nearby'],b:['Passing distance','how close the light passes','×'],
  fa:a=>a.toFixed(2),fb:b=>b.toFixed(2)+'×',
  measure:['Real bend of the nearest ray',(a,b)=>(Physics.deflection(a,b)*180/Math.PI).toFixed(2)+'°'],scale:'',disclosure:'The mesh measures distance as the time light needs to cross it, timed far away; light’s straightest line across it is the drawn path. The readout is the model value for the nearest ray, in the model’s own units. The dip is not a slope.',demoEnd:s=>Math.min(2.5,s.distance+1),
  try:'Slide Mass to zero, then back up. Now move the beam farther away. When does it bend most?',aria:'Light passing a massive object, compared with a straight path without the mass.'},
 'gravity-clocks':{draw:drawClocks,a:['Mass','how much mass sits nearby'],b:['Lower radius','gap stays 2 units',' units'],
  fa:a=>a.toFixed(2),fb:b=>b.toFixed(2)+' units',
  measure:['Lower clock runs slower by',(a,b)=>((1-Physics.clockRatio(a,b))*100).toFixed(2)+'%'],scale:'',disclosure:'The slowdown readout is the model value in arbitrary units, not an Earth figure.',demoEnd:()=>2.5,
  try:'Slide Mass to zero. Do the clocks agree? Bring it back, then move the Lower radius outward.',aria:'Two stationary clocks at different heights above a mass. The lower clock counts less time.'},
 'spacetime':{draw:drawSpacetime,a:['Speed','how fast the traveller flies'],b:['Trip','time out before turning back',''],
  fa:a=>Math.round(Physics.speed(a)*100)+'% of light',fb:b=>Physics.turnaround(b).toFixed(1)+' years out',
  measure:['Traveller comes home younger by',a=>(Physics.agingGap(a)*100).toFixed(1)+'%'],scale:'Time runs up · light moves at 45°',disclosure:'Speeds and times are exact for the model; the turnaround is treated as instant.',demoEnd:()=>2.5,
  try:'Set Speed to zero: do the twins agree? Push it up. Then make the trip longer: does the percentage change?',aria:'A spacetime diagram: a home twin stays put while a traveller goes out and back. The traveller collects fewer ticks.'},
 'interference':{draw:drawInterference,a:['Second source','strength of the second wave'],b:['Source spacing','in wavelengths',''],
  fa:a=>a<.005?'off':Math.round(a*100)+'%',fb:b=>Physics.separation(b).toFixed(1)+' λ',
  measure:['Stripe contrast',a=>(Physics.visibility(a)*100).toFixed(0)+'%'],scale:'Seen from above',disclosure:'The stripe contrast is computed exactly for two point sources.',demoEnd:()=>2.5,
  try:'Turn the second source off: what happens to the stripes? Bring it back, then spread the sources apart.',aria:'Two circular wave sources overlapping, making bright and dark stripes on a screen.'},
 'two-slit-particles':{draw:drawParticles,touch:PARTICLES_TOUCH,a:['Second slit','how open the second slit is'],b:['Slit spacing','relative distance between the slits',''],
  fa:a=>a<.005?'closed':Math.round(a*100)+'% open',fb:b=>b.toFixed(2)+'×',
  // The narration never uses the contrast, so it shows only once the guide has played.
  measure:['Stripe contrast',a=>mode==='live'?(Physics.visibility(a)*100).toFixed(0)+'%':''],scale:'',disclosure:'Each dot is a sample from the predicted pattern; the waves show where a particle may land, not a path through one slit.',demoEnd:()=>2.5,
  demo:(p,s)=>({mass:s.mass*(1-smooth((p-.06)/.08)),distance:s.distance}),
  try:'Open the second slit again and watch the stripes return. Then move the slits apart.',aria:'Particles fired one at a time at a wall with two slits land as single dots on a screen, and thousands of them build up stripes.'},
 'standing-waves':{draw:drawRope,touch:GUITAR_TOUCH,demo:false,plucks:true,
  a:['How hard you pluck','how far you pull the string'],b:['Where you press','toward the middle, a shorter string rings',''],
  fa:a=>Math.round(a*100)+'%',fb:b=>{const L=guitarLen(b);return L>.996?'open string':Math.round(L*100)+'% rings';},
  measure:[()=>GUITAR.active?'Note':'Rope swings',a=>GUITAR.active?(a>.001?Math.round(220/GUITAR.len):0)+' swings a second':ROPE.key==='pulse'||ROPE.size<.05?'':ROPE.size.toFixed(1)+'× as far as your hand'],tryAny:true,scale:'',
  disclosure:'The rope is simulated: the wave equation with a little friction, which is why an in-step swing stops growing at about 6 times the hand. Everything is slowed down, the single shake 8 times more. The rope makes no sound: at a few swings a second it is far too slow to hear. The guitar string is slowed down 220 times; its sound is a synthesized plucked string at the real pitch, 220 Hz open and 440 Hz pressed at the middle.',
  try:'Move “Where you press” toward the middle: each move plucks the string, and the shorter it rings, the higher the note.',aria:'A hand shakes one end of a rope tied to a wall. At one, two or three shakes a second the rope swings big in one, two or three loops; at other speeds it only jiggles. Then a guitar string is plucked, open and pressed at the middle.'},
 'tunneling':{draw:drawTunnel,a:['Barrier height','compared with the particle’s energy'],b:['Barrier width','how thick the barrier is',''],
  fa:a=>a<.005?'none':(2*a).toFixed(1)+'× energy',fb:b=>(.6*b/(2*Math.PI)).toFixed(2)+' wavelengths',
  measure:['Bounces back',(a,b)=>(Physics.reflected(a,b)*100).toFixed(0)+'%'],scale:'A steady stream, shown at one instant',disclosure:'Exact steady-state solution in units where ħ = 1 and 2m = 1.',demoEnd:()=>2.5,
  try:'Remove the barrier: does anything bounce back? Raise it above the energy, then make it thicker.',aria:'A quantum wave meets a barrier: part bounces back, part leaks through.'},
 'wave-packet':{draw:drawPacket,demo:false,tryAny:true,a:['Blend of speeds','how many wave lengths are mixed in'],b:['Unused','',''],
  fa:a=>{const n=Physics.blendRange(blendSk(a)).length;return n===1?'one wave':n+' waves';},fb:b=>'',
  // The modelled effect for the render checks: the blend's width (zero for one wave).
  effect:a=>blendSk(a),
  measure:[()=>BLEND.sound?'Pitches mixed in':'Spread of speeds',()=>BLEND.sound?String(BLEND.count):BLEND.sk===null?String(BLEND.count)+' waves':BLEND.sk<=.01?'none: one exact speed':(BLEND.sk/.25).toFixed(1)+'×'],scale:'',
  disclosure:'Exact sums of waves. The particle is free and in one dimension, drawn at one instant in units where ħ = 1; speed is shown as wave length, since a particle’s momentum is set by its wave length. Real beeps and clicks are messier mixtures, but the trade-off is the same: a burst short in time is a wide blend of pitches. The blend is a bell curve, the shape that makes the trade-off as small as it can be.',
  try:'Slide “Blend of speeds” down to one wave: it spreads everywhere, with one exact speed. Widen the blend and the burst gets narrower.',aria:'Waves of slightly different lengths, each in its own row, are added together. Two make a pattern that swells and fades; many make one short burst. For a particle, a narrower burst needs a wider blend of speeds.'},
 'quantum-well':{draw:drawWell,touch:TRAP_TOUCH,demo:false,tryAny:true,a:['Energy','slide it to try other energies'],b:['Trap width','a wider trap holds more allowed energies',''],
  fa:a=>{const lv=Physics.trapLevels(TRAP.L||2), n=lv.findIndex(e=>Math.abs(e-trapE(a))<.35);return n<0?'in between':`allowed energy ${n+1}`;},fb:b=>Physics.trapLevels(trapL(b)).length+' allowed',
  // The modelled effect for the render checks: how far the chosen energy sits above the trap's floor.
  effect:a=>trapE(a)+Physics.trapDepth,
  measure:[()=>({live:'This energy',atom:'Colours given off',all:'Allowed energies',sweep:'Allowed energies found'})[TRAP.mode]||'',()=>TRAP.mode==='live'?(TRAP.fits?'allowed':'not allowed'):TRAP.mode==='atom'?String(TRAP.colours):TRAP.mode==='inside'||TRAP.mode==='walls'||TRAP.mode==='corner'?'':String(TRAP.found)],scale:'',
  disclosure:'Exact one-dimensional quantum model of a particle in a square pit, in units where ħ = 1 and 2m = 1. Each wave is drawn at one instant: an allowed wave keeps its shape over time, and a wave that grows without end is not a possible state at all. The energy control clicks onto an allowed energy when it comes close. A real atom traps its electrons with a pull of a different shape, and the colours are illustrative.',
  try:'Slide “Energy” until the wave fades into both walls; it does so only at the marked energies. Then widen the trap: more energies fit, and they sit lower.',aria:'A particle’s wave in a pit. At most energies the wave grows without end in one wall, which is impossible; only at a few energies does it fade into both walls. Those are the allowed energies, and drops between them give off light of certain colours.'},
 'falling-time':{draw:drawFall,a:['Gravity','how strong gravity is'],b:['Time in the air','between leaving and meeting again',''],
  fa:a=>a<.005?'none':Math.round(a*100)+'%',fb:b=>(2+2*(b-1)).toFixed(1)+' units',
  measure:['Thrown clock gains',(a,b)=>(Physics.fallGain(a,b)*100).toFixed(1)+'%'],scale:'',disclosure:'Time effects are enormously exaggerated so they can be seen; the shape of the result is exact for weak gravity.',demoEnd:()=>2.5,
  try:'Turn gravity off: which path keeps the most time? Turn it on and give the ball longer in the air.',aria:'Clocks held at the ground and thrown upward; the path a thrown ball takes is the one that keeps the most time.'},
 'diffraction':{draw:drawGap,a:['Gap','narrower to the right; 0 removes the barrier'],b:['Wavelength','length of one wave',''],
  fa:a=>a<.005?'no barrier':Physics.gap(a,1).width.toFixed(1)+' units',fb:b=>Physics.gap(1,b).lambda.toFixed(2)+' units',
  measure:['Spreads by',(a,b)=>Physics.spreadAngle(a,b).toFixed(0)+'°'],scale:'Seen from above',disclosure:'The spreading angle is the exact single-gap value.',demoEnd:()=>2.5,
  try:'Remove the barrier: does the wave spread? Narrow the gap, then lengthen the waves.',aria:'A wave passes through a gap and spreads out, with bright and dark bands on a screen.'},
 'twin-trip':{draw:drawTwinTrip,a:['Speed','how fast the rocket flies'],b:['Trip','time out before turning back',''],
  fa:a=>Math.round(Physics.speed(a)*100)+'% of light',fb:b=>Physics.turnaround(b).toFixed(1)+' years out',
  measure:['Traveller comes home younger by',a=>(Physics.agingGap(a)*100).toFixed(1)+'%'],scale:'',demoEnd:()=>2.5,
  disclosure:'Ages and speeds are exact special relativity; the rocket turns around instantly.',
  try:'Set Speed to zero: do the twins still agree? Speed up, then make the trip longer and compare the two bars.',aria:'Twins: one stays on Earth while the other flies to a star and back. Two bars show how much each twin has aged.'},
 'light-clock':{draw:(ctx,w,h,spec,st)=>drawLightClocks(ctx,w,h,spec,st,{vplan:Physics.speed(spec.mass)}),
  demo:(p,spec)=>({mass:spec.mass+(1-spec.mass)*smooth(p/.12),distance:spec.distance}),a:['Speed','how fast the rocket flies'],b:['Unused','',''],
  fa:a=>Math.round(Physics.speed(a)*100)+'% of light',fb:b=>'',
  measure:[()=>LIGHTCLOCK.crew?'Earth clock ticks slower by':'Rocket clock ticks slower by',a=>(Physics.agingGap(a)*100).toFixed(0)+'%'],scale:'',
  disclosure:'Exact special relativity: light moves at the same speed for every observer. The rocket clock ticks normally for its crew, who find Earth’s clocks slow instead.',
  try:'Slide the speed down to zero: the clocks agree. Push it toward light speed: the slanted path grows and the rocket clock ticks less than half as fast.',aria:'Two light clocks: one on Earth with light going straight up and down, one on a moving rocket whose light must slant to hit the moving mirrors, so it ticks less often.'},
 'simultaneity':{draw:drawSimultaneity,demo:false,a:['Train speed','how fast the train moves'],b:['Train length','the train’s own length',''],
  fa:a=>Math.round(Physics.simulSpeed(a)*100)+'% of light',fb:b=>Physics.simulLength(b).toFixed(1)+' light-seconds',
  effect:(a,b)=>Physics.simulGap(Physics.simulSpeed(a),Physics.simulLength(b)),
  measure:[()=>SIMUL.gap>1e-9?'Front end struck first by':'Both ends struck',()=>!SIMUL.show?'':SIMUL.gap>1e-9?SIMUL.gap.toFixed(2)+' s':'together'],scale:'',
  disclosure:'Exact special relativity for an ideal train and instant lightning. Times are read from each side’s own clocks, set to agree using light.',
  try:'Slide the speed to zero and both ends are struck together. A faster or longer train makes the front strike come earlier.',
  aria:'A train passes a platform as lightning strikes both of its ends. Seen from the platform, the two flashes meet at its midpoint together. Seen from the train, the front end is struck first, so its flash reaches the rider first.'},
 'spacetime-paths':{draw:drawPaths,touch:PATHS_TOUCH,demo:false,a:['Speed','how fast the traveller flies'],b:['Trip','time out before turning back',''],
  fa:a=>Math.round(Physics.speed(a)*100)+'% of light',fb:b=>Physics.turnaround(b).toFixed(1)+' years out',
  measure:['Traveller’s clock counts less by',a=>(Physics.agingGap(a)*100).toFixed(1)+'%'],scale:'',
  disclosure:'Exact special relativity in years and light-years; the turnaround is instant. The light clocks are slowed down for viewing. Distances on the page are not spacetime lengths: tilted paths look longer than they hold.',
  try:'Drag the turnaround sideways: a faster trip leaves less time on the traveller’s clock. Drag it back to the home path: the twins agree again.',aria:'A spacetime diagram: the home twin’s straight path and the traveller’s bent path between the same goodbye and reunion, with one dot per year of each twin’s own time.'},
 'river':{draw:drawRiver,demo:false,tryAny:true,a:['Black hole mass','sets the size of the horizon'],b:['Light starts at','how far from the centre the light is sent',''],
  fa:a=>a<.005?'none':Math.round(clamp(a)*100)+'%',fb:b=>{const re=.6+(b-1);return re.toFixed(2)+' units out';},
  // The modelled effect for the render checks: how fast space flows in where the light starts, in light speeds.
  effect:(a,b)=>Physics.riverInflow(clamp(a),.6+(b-1)),
  measure:['Where the light starts, space flows in at',(a,b)=>RIVER.live?Math.round(Physics.riverInflow(clamp(a),.6+(b-1))*100)+'% of light speed':''],scale:'',
  disclosure:'A picture with exact numbers: for a non-rotating black hole, Einstein’s equations can be written as if space flowed inward at the speed a dropped object reaches (the river, or Painlevé–Gullstrand, picture), and light always moves at light speed through the space around it. Space is not a substance and nothing is really carried; the flowing dots only show the inflow speed. Distances are measured in units of the horizon at full mass, and motion is slowed down. The fish and the waterfall are an analogy that follows the same rule; a real river’s current depends on its shape.',
  try:'Move “Light starts at” inside the horizon: can the light get out? Then make the black hole smaller and try again.',aria:'A fish swims upstream in a river that speeds up toward a waterfall: far away it gets away, at one point it holds still, and past it it is swept over. Then space flows into a black hole the same way, and light, always moving at light speed through it, escapes from outside the horizon, stands still on it and is carried in from inside.'},
 'fall-views':{draw:drawViews,demo:false,tryAny:true,measure:null,a:['Gravity','how strong gravity is'],b:['Time in the air','between the toss and the catch',''],
  fa:a=>a<.005?'none':Math.round(a*100)+'% of Earth’s',fb:b=>Physics.views(1,b).T.toFixed(1)+' units',scale:'',
  // The modelled effect for the render checks: how fast, seen from the ball, the ground speeds up (the push on you).
  effect:(a,b)=>Physics.views(clamp(a),b).g,
  disclosure:'Air resistance is ignored, and heights and times are in made-up units. The view from the ball is exact for a short toss. The first chapter, with no gravity, uses its own height scale so the whole path fits.',
  try:'Turn gravity down to none: from the ball, the ground drifts away in a straight line, and nothing pushes you. Turn it up: the ground curves back to the ball, pushed harder.',aria:'A ball tossed up and caught, drawn on a map of height and time, first as seen from the ground and then as seen from the ball, where the ball stays still and the ground moves.'},
 'tides':{draw:drawTides,demo:false,tryAny:true,measure:null,a:['Earth’s mass','how strongly it pulls'],b:['Unused','',''],
  fa:a=>a<.005?'none':Math.round(a*100)+'% of real',fb:b=>'',scale:'',
  // The modelled effect for the render checks: how much the small falling ring has stretched by the end of its fall.
  effect:a=>Physics.tideStretch(clamp(a)),
  disclosure:'The ball is an analogy: a curved surface in space. Curved spacetime also makes straight paths come together or spread apart, but it involves time and cannot be drawn exactly. The balls follow Newton’s law of gravity exactly, which is accurate for weak gravity like the Earth’s. In three dimensions, a small falling ring stretches one way and squeezes in the other two, so at first the space it encloses stays the same.',
  try:'Set Earth’s mass to none: the small ring stays round. Give the Earth back its mass and the ring stretches again.',aria:'Two walkers heading north on a globe come together; a ring of falling balls around the Earth shrinks; a small falling ring stretches into an egg shape.'},
 'lift':{draw:drawLift,demo:false,tryAny:true,measure:null,a:['Lift speeds up','falling freely at the left, steady in the middle'],b:['Unused','',''],
  fa:liftSpeedUp,fb:b=>'',scale:'',
  // The modelled effect for the render checks: the scale's reading, in units of your weight.
  effect:a=>Physics.lift().reading(liftAccel(a)),
  disclosure:'Newtonian physics, exact for a lift on Earth: a scale reads the floor’s push, which is your weight times (g + a)/g, where g is gravity’s pull and a is how fast the lift speeds up upward. The ride’s speeds and the 70 kg person are made up for the example; air resistance is ignored, and real lifts have safety brakes. The dial’s needle eases to each reading like a real scale’s, and the fall is shown in slow motion.',
  try:'Slide to the left end: the lift falls freely and the scale reads 0 kg. Slide right of the middle: the lift speeds up upward and you weigh more.',aria:'A person stands on a bathroom scale in a lift. The dial reads their weight when parked, more or less while the lift speeds up or slows down, and zero when the cable snaps.'},
 'moon-tides':{draw:drawMoonTides,demo:false,tryAny:true,measure:null,a:['Moon’s mass','how heavy the Moon is'],b:['Unused','',''],
  fa:a=>a<.005?'no Moon':Math.round(clamp(a)*100)+'% of real',fb:b=>'',scale:'',
  // The modelled effect for the render checks: how much harder the Moon pulls the near side than the Earth's centre.
  effect:a=>Physics.moonTides(60.3,clamp(a)).tide(1,0)[0],
  disclosure:'The arrows come from Newton’s law of gravity at the real distance between the Earth and the Moon. Real tides are also shaped by coastlines and the depth of the oceans, and the Sun raises tides about half as big as the Moon’s.',
  try:'Slide the Moon’s mass down to none: its two bulges flatten away. Half the mass gives half the stretch.',aria:'The Earth with its oceans and the Moon. The Moon pulls the near side most and the far side least, so the oceans bulge toward and away from the Moon, and a place on the coast passes two high tides a day.'},
 'speed-limit':{draw:drawLimit,demo:false,tryAny:true,a:['Pushes','how many times the rocket fires the same push'],b:['Unused','',''],
  fa:a=>{const n=Math.round(clamp(a)*10);return `${n} push${n===1?'':'es'}`;},fb:b=>'',
  // The modelled effect for the render checks: the speed seen from the ground after the chosen number of pushes.
  effect:a=>Physics.limitSpeed(Math.round(clamp(a)*10)),
  measure:['Speed seen from the ground',a=>LIMIT.mode==='live'?limitPct(Physics.limitSpeed(Math.round(clamp(a)*10)))+' of light':''],scale:'',
  disclosure:'Exact special relativity for equal pushes: each push leaves the rocket moving at half light speed relative to a marker it dropped just before, so the speed seen from the ground after n pushes is tanh(0.549 n) times light speed. Motion on screen is slowed for viewing.',
  try:'Set “Pushes” to 10: the speed seen from the ground is 99.997% of light speed, never 100%.',
  aria:'A rocket fires the same push again and again. Seen from the ground, light from the moving rocket travels at the same speed as light from a lamp on the ground, and the crew see their own light pull away at full light speed after every push. So, seen from the ground, the rocket’s speed climbs to 50%, 80%, 93% of light speed, ever closer but never reaching it.'},
 'night-sky':{draw:drawNight,demo:false,tryAny:true,a:['Age of the universe','if the stars had shone, unchanged, that long'],b:['Unused','',''],
  fa:a=>nightAge(Physics.nightYears(clamp(a))),fb:b=>'',
  // The modelled effect for the render checks: the share of the sky covered by stars whose light has arrived.
  effect:a=>Physics.nightCover(Physics.nightYears(clamp(a))),
  measure:['Sky covered by stars',a=>NIGHT.mode==='live'?nightShare(Physics.nightCover(Physics.nightYears(clamp(a)))):''],scale:'',
  disclosure:'Stars are treated as Sun-like and spread evenly: about 10²² of them in today’s observable universe, a rough count (estimates run from 10²² to 10²⁴). A sight line then travels about 2 × 10²⁴ light-years, on average, before it meets a star. Within the 13.8 billion light-years that light has crossed since the beginning, stars cover about 1 part in 180 trillion of the sky. The slider imagines an unchanging universe whose stars have shone for the chosen time. The picture is a slice through space: a ring twice as far holds twice as many stars, where a full shell holds four times as many. The expansion of the universe, which stretches and dims distant light further, is left out of the numbers.',
  try:'Set the age to 13.8 billion years: stars cover about 1 part in 180 trillion of the sky. How old would an unchanging universe have to be before the whole night sky lit up?',
  aria:'You stand on a hill under a dark, starry sky. If stars filled endless, unchanging space, every shell of stars around you would add the same light and every line of sight would end on a star, so the whole sky would blaze like the Sun. But the universe began about 13.8 billion years ago, so only light from a bubble around you has had time to arrive; light from farther stars is still on its way, and the night stays dark.'},
 'eratosthenes':{draw:drawEratosthenes,demo:(p,s)=>({mass:s.mass+(.85-s.mass)*smooth((p-.06)/.3),distance:s.distance}),
  a:['Earth size','how sharply the ground curves'],b:['Unused','',''],
  fa:a=>a<.005?'flat':Math.round(40000/Physics.earthCurvature(a)).toLocaleString('en-US')+' km around',fb:b=>'',
  // The modelled effect for the render checks: how far Alexandria's stick leans (zero on flat ground).
  effect:a=>ERA_U*Physics.earthCurvature(a),
  measure:['Shadow angle in Alexandria',()=>ERA.show?(ERA.angle*180/Math.PI).toFixed(1)+'°':''],scale:'',
  disclosure:'Exact for parallel sunlight on a perfect sphere. As in the classic account, the two cities are treated as due north and south of each other, the Sun as exactly overhead at Syene, and the distance as 800 km.',
  try:'',aria:'Sunlight falls straight down on a stick in Syene, which casts no shadow, while a stick in Alexandria, 800 km away on the curved Earth, casts a short shadow at 7.2 degrees. Extended down, the two sticks meet at the Earth’s centre at the same 7.2 degrees, one fiftieth of a circle, so the Earth is 50 times 800 km around.'},
 'seasons':{draw:drawSeasons,touch:SEASONS_TOUCH,demo:false,a:['Tilt','how far the axis of the Earth is tilted'],b:['Time of year','where Earth is on its trip around the Sun',''],
  fa:a=>(clamp(a)*Physics.seasonTilt).toFixed(1)+'°',fb:b=>seasonMonth((clamp(b,1,2.5)-1)/1.5*TAU),
  // The modelled effect for the render checks: how much higher the noon Sun stands in Paris in June than in December.
  effect:a=>Physics.noonSun(Physics.seasonLat,clamp(a)*Physics.seasonTilt)-Physics.noonSun(Physics.seasonLat,-clamp(a)*Physics.seasonTilt),
  measure:null,scale:'',
  disclosure:'Paris at 48.86° north, at the June and December solstices, with Earth’s tilt of 23.44°. Sunlight is counted as it arrives at the top of the air, before air and clouds dim it, and the daily totals include Earth’s distance from the Sun.',
  try:'',aria:'Earth travels around the Sun on a nearly round orbit and is nearest in early January. With an upright axis, Paris’s day would last 12 hours all year. Its axis is tilted 23 degrees and keeps pointing the same way, so the north tilts toward the Sun in June and away in December. At noon in Paris the Sun stands 65 degrees high in June and 18 degrees in December, so the same beam of sunlight covers about three times the ground in December. June days last about 16 hours and December days about 8, so Paris gets about five times the sunlight a day in June.'},
 'doppler':{draw:drawDoppler,touch:DOPPLER_TOUCH,demo:false,tone:true,a:['Siren’s speed','how fast the ambulance drives'],b:['Unused','',''],
  fa:a=>Math.round(dopplerSpeed(a)*3.6)+' km/h',fb:b=>'',
  // The modelled effect for the render checks: how much higher the note ahead of the siren is than its own note.
  effect:a=>Physics.dopplerHeard(Physics.sirenNote,dopplerSpeed(a),0)-Physics.sirenNote,
  measure:null,scale:'',
  disclosure:'A two-tone siren whose high note squeezes the air 700 times a second and whose low note is a fourth lower, in still air at 20 °C, where sound travels 343 metres a second (1,235 km/h): on an ambulance at 30 metres a second (108 km/h), and in chapter 3 racing at half the speed of sound. The rings and the plot follow the high note, and both notes shift together. One ring is drawn for every fifteen squeezes. The pictures run much slower than real time; the rings’ spacing and the siren’s speed keep their true proportions.',
  try:'',aria:'An ambulance drives along a street seen from above. Its two-tone siren sends out rings of squeezed air that spread at the speed of sound from wherever the siren was. The rings bunch up ahead of it and spread out behind, plainly so for a siren at half the speed of sound, so for an ambulance at 108 km/h a listener ahead hears its high note of 700 as 767 and one behind as 644. As it passes a listener beside the road, the notes heard slide from high to low.'},
 'radio':{draw:drawRadio,touch:RADIO_TOUCH,demo:false,tone:true,a:['Station’s strength','how hard the transmitter pushes the electrons'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*100)+'%',fb:b=>'',
  // The modelled effect for the render checks: the push that reaches the car's antenna, relative to full strength.
  effect:a=>clamp(a)*Physics.tunedResponse(1e6,1e6),
  measure:null,scale:'',
  disclosure:'An AM station at 1,000 on the dial pushes its electrons a million times a second, so its waves are 300 m long; its steel mast is its antenna. The arrows show the push of the wave’s electric part on electrons along the ground, and the soft bands show the same push through the air above, teal where it is up and violet where it is down; the wave’s magnetic part, at right angles, is not drawn. The electrons themselves only rock about their places in the metal. A car radio picks up AM with an antenna outside the car, here a whip; most portable radios use a coil inside instead. The pictures run 1.6 million times slower than real time, except chapter 6, where a hop takes 1.5 s, about 200 times slower. Chapter 5 compares the ripple’s push, which halves when the distance doubles, with the steady push of an electron sitting still, a quarter as strong twice as far; the two are drawn equal about half a wave from the mast. In chapter 6 the charged air is drawn as a thin layer 250 km up (the ionosphere spans about 50 to 1,000 km), where it bends some radio waves back down; the hops drawn leave 8 degrees above the ground and span about 2,150 km each (a ray that leaves grazing the ground goes furthest, up to 3,500 km), and the Earth, the layer’s height and the hops keep their proportions. By day a lower charged layer soaks up AM waves before they reach it, so AM hops mainly at night. The tuner is drawn as a swing, whose rhythm depends on its length; in a radio, turning the dial changes an electric circuit’s rhythm instead. The sounds are public-domain recordings from Wikimedia Commons, heard through a radio’s narrow band: NBC’s three-note chimes and Franklin D. Roosevelt’s first fireside chat on the radio, 12 March 1933 (station 1000 and the voice chapter), and the WWV time station recorded off the air on shortwave, 15 MHz, in 2009 (station 1300 and chapter 6); the hiss between stations is made in the page. In silence the push would stay steady at a middle strength; a voice raises and lowers it, at most a few thousand times a second, so in a real station each change spans hundreds of pushes.',
  try:'',aria:'A radio station’s mast stands on the left and a car with its radio on the right. The station pushes the electrons in its mast up and down a million times a second. Their changing push travels outward on its own at the speed of light as a radio wave, drawn as arrows along the ground, 300 metres from one crest to the next. It halves when the distance doubles, much more slowly than the steady push of an electron sitting still, which falls to a quarter. Seen from space, charged air high above bends some radio waves back down, so they hop between it and the ground around the curve of the Earth. Back at the car, the wave pushes the electrons in its antenna up and down in step, a moment later. The radio’s tuner, drawn as a swing, builds up only for the station whose rhythm matches its own, so turning the dial picks one station. An AM station carries a voice by changing how hard it pushes, and the radio moves its speaker with those changes.'},
 'moon-phases':{draw:drawPhases,touch:PHASE_TOUCH,demo:false,a:['Moon’s place','how far round from new Moon to full Moon'],b:['Unused','',''],
  fa:a=>phaseName(Math.PI*clamp(a)),fb:b=>'',
  // The modelled effect for the render checks: the share of its lit half the Moon shows us.
  effect:a=>Physics.moonLit(Math.PI*clamp(a)),
  measure:null,scale:'',
  disclosure:'Seen from above Earth’s North Pole, with sunlight from the left: the Moon goes round anticlockwise once every 29.5 days from one new Moon to the next. The view from Earth is drawn as seen from Earth’s northern half, where a growing Moon is lit on its right. Earth’s shadow points away from the Sun; the Moon’s path is tilted about 5 degrees to Earth’s, so most full Moons pass above or below the shadow, and in an eclipse the Moon turns a dim red. The Moon, the Earth and their distance are drawn at sizes that fit the picture.',
  try:'',aria:'Over a month the Moon grows from a thin crescent to a full disc and shrinks again. The Sun always lights the half of the Moon that faces it. Seen from above, the Moon circles the Earth with its lit half toward the Sun; from Earth we see none of the lit half at new Moon, half of it a quarter of the way round, and all of it at full Moon, opposite the Sun. Earth’s shadow points away from the Sun, far from a crescent Moon, and reaches the Moon only at some full Moons, in a lunar eclipse.'},
 'expansion':{draw:drawExpansion,touch:EXPAND_TOUCH,demo:false,a:['Growth rate','how fast every gap between galaxies grows'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*Physics.hubbleH0)+' km/s per megaparsec',fb:b=>'',
  // The modelled effect for the render checks: how fast a galaxy one megaparsec away recedes.
  effect:a=>Physics.hubbleSpeed(1,clamp(a)*Physics.hubbleH0),
  measure:null,scale:'',
  disclosure:'The gaps are hydrogen’s, at 410, 434, 486 and 656 nanometres; chapter 1 slides them by 8%. Hubble’s plot uses a growth rate of 70 km a second for each megaparsec (3.26 million light years), with made-up scatter. The row shows galaxies far apart; nearby galaxies, and anything held together by gravity or other forces, do not spread apart. The glow we receive set off about 380,000 years after the start, when space first turned clear, at about 3,000 kelvin; stretched about 1,100 times since, it arrives at 2.7 kelvin, brightest at about 1 mm.',
  try:'',aria:'A star’s light passes through a prism and fans into a rainbow with four dark gaps where hydrogen soaked up its colours; a distant galaxy’s rainbow shows the same four gaps slid toward red. Light from a galaxy moving away arrives with longer, redder waves. Hubble’s plot shows galaxies twice as far moving away twice as fast. In a row of galaxies whose gaps all grow alike, arrows show the others moving away from one galaxy, twice as fast at twice the distance, and the same pattern around another galaxy, so none is the centre; light crossing the row is stretched as the gaps grow. Run backwards, the galaxies crowd into a hot, dense glow about 13.8 billion years ago; that glow’s waves, stretched ever since, reach a radio dish from every direction as faint microwaves.'},
 'holography':{draw:drawHolography,demo:false,a:['Mass','the black hole’s mass'],b:['Unused','',''],
  fa:a=>(clamp(a)*2).toFixed(1)+' Suns',fb:b=>'',
  // The modelled effect for the render checks: the bits a black hole of this mass holds, as a power of ten.
  effect:a=>clamp(a)>0?Math.log10(Physics.holoBits(Physics.holoK.Msun*clamp(a)*2)):0,
  measure:null,scale:'',
  disclosure:'The bits, the book’s fall and the horizon’s growth are drawn far larger than they are: each real bit takes about 2.8 Planck areas of horizon, and one book would grow a black hole’s horizon by an unmeasurably small amount, and chapter 5’s counts are a drawing’s, not a real black hole’s. The black holes are non-rotating. A black hole’s entropy is a quarter of its horizon’s area in Planck units (Bekenstein and Hawking); in bits, that is one bit per 2.8 Planck areas.',
  try:'',aria:'A box of 8 small balls standing for bits, then a box twice as wide holding 64. Earth shrinks to the size of a marble and turns into a black hole. A book falls into a black hole and its horizon grows. The horizon is covered in glowing dots, one bit each, getting finer. A black hole twice as wide carries four times as many bits of the same size. A flat holographic film shows a 3D ball floating in front of it.'},
 'atoms':{draw:drawAtoms,demo:false,a:['Squeeze','how hard two atoms are pressed together'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*100)+'% squeezed',fb:b=>'',
  // The modelled effect for the render checks: the energy it costs to press two atoms that far together.
  effect:a=>Physics.atomPushCost(clamp(a)),
  measure:null,scale:'',
  disclosure:'An atom’s electrons are drawn as soft clouds whose brightness shows where an electron is likely to be found; a real cloud has no edge, and many are not round. A real hydrogen atom is about 60,000 times as wide as its nucleus, and heavier atoms a few tens of thousands of times. The atoms beside each other and pressed together are the simplest full atom, helium: two electrons in one cloud and a nucleus of charge two, so the plus and minus signs balance and from outside it is neutral. Bigger atoms have several clouds, some larger than others, each holding at most two electrons; a third electron cannot join a full cloud and must take another, at a higher energy. The dots only count electrons: each electron is spread through its whole cloud. The wavy loop inside a cloud stands for the electron’s wave: it always has the same number of wiggles, so a squeezed cloud holds a shorter wave; this is a picture of the idea, not a computed wave. For the squeezed cloud the energy grows as one over the size squared, as the uncertainty principle requires; a string’s pitch rises as one over its length, and for an electron a faster wave means more energy. The balance of that cost with the nucleus’s pull sets an atom’s size (for hydrogen, a radius of about 0.05 nanometres). Each cloud holds at most two electrons, with opposite spins (Pauli exclusion). When two full atoms overlap, the two atoms together can hold only two of their four electrons in the lowest wave; the other two must take a wave that changes sign between the atoms, so a shorter wave. The four dots crowding into the overlap picture the crowd the rule forbids; the two extras then leave it for a fuchsia wave with many wiggles that is zero midway between the atoms. Charge drains from between the atoms, the nuclei are less shielded from each other, and they push apart: that is how the electric forces deliver the cost. The push comes from exclusion and electric forces together: exclusion makes overlap cost energy, and the electric forces deliver that cost as a push. The energy meters show the trend, not computed values: between atoms the cost is nearly zero until the clouds begin to overlap, then rises steeply. The white dwarf, a dead star about as wide as Earth, is held up by its electrons resisting being crowded; the cores of heavier dying stars are crushed further, into neutron stars or black holes.',
  try:'',aria:'A hand pressed flat on a brick wall; the view zooms into the wall, a field of faint violet clouds, atoms; then one atom, a tiny nucleus in a wide faint cloud of electrons. Two atoms drift toward each other, two minus signs in each cloud and two plus signs on each nucleus, coming close with nothing pushing them apart. A cloud squeezed from both sides, the wiggles of its wavy loop crowding as an energy meter rises; a guitar string shortened by a fingertip, vibrating faster; then the atom again, arrows pulling in and pushing out until it settles at one size. One atom with two electrons and a nucleus with two plus signs; a third electron comes close and is turned away; the wall’s atom slides in and the two are pressed together until their clouds overlap, all four electrons crowding into the overlap; two of them leave it for fuchsia wavy loops with many wiggles round each nucleus, with a gap between them in the middle, a meter fills and violet arrows push the atoms apart. A roomy field of atoms beside the same field collapsing into one dark smudge; a glowing white dwarf, violet arrows pushing out against gravity’s arrows pushing in; last, the hand pressed on the brick wall again, a soft violet glow round it.'},
 'nuclear':{draw:drawNuclear,demo:false,a:['Energy','the energy released by one split'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*200)+' MeV',fb:b=>'',
  // The modelled effect for the render checks: the energy one uranium split releases (MeV), scaled by the control.
  effect:a=>clamp(a)*Physics.nucFissionQ(),
  measure:null,scale:'',
  disclosure:'Nucleons are drawn as shaded balls, protons red with a plus and neutrons grey; a real nucleus has no hard parts, and its protons and neutrons are spread out as waves. The nuclei are drawn with far fewer nucleons than uranium’s 236, and at sizes that can be seen. The tonne of coal is drawn at its real size beside the hand, a heap about two and a half metres across and eighty centimetres high, some twenty-eight palm widths; a magnified circle shows the pellet on the fingertip. A flat picture shows only about six of the up to twelve neighbours a nucleon touches. Barely held does not mean falling apart: uranium still holds each particle by about 7.6 MeV, and uranium-238 lasts billions of years; it means that a small nudge, the roughly 6 MeV a captured neutron brings, is enough to split uranium-235. The red dashed lines show the electric push one proton feels from every other proton; the gold links show the strong force’s grip, which reaches only to touching neighbours (about two to two and a half femtometres), while the push reaches across the whole nucleus. The split is drawn as two equal halves; uranium-235 usually splits unequally, and it releases about 200 MeV, about 168 MeV of it as the halves’ motion, driven apart by their electric push. The balance exaggerates the tilt: the pieces weigh about a thousandth less (0.09%). No particles are destroyed: the Hiroshima bomb, about 15 kilotons, came from less than a kilogram of uranium splitting, and its pieces ended about 0.7 g lighter, a little less than a paperclip. The chain shows two neutrons per split for clarity (the average is about 2.4); a real bomb doubles about eighty times in about a microsecond. A reactor is kept at one more split each by control rods, which can keep up because some neutrons come out a little late. The curve is how tightly each particle is held, from the semi-empirical mass formula without its odd-even term (helium is its measured value), highest near iron; its upper part is stretched so the gentle fall can be seen: iron holds about 8.8 MeV per particle, uranium about 7.6. Uranium is thought to be forged by rapid neutron capture in neutron star collisions and perhaps rare exploding stars; which made most of it is still being worked out.',
  try:'',aria:'A tiny dark uranium pellet on a small hand’s fingertip, magnified in a circle, beside a heap of coal many times wider that grows, then flames on the coal; the view dives into the pellet to a nucleus of red and grey balls. One proton glows, red dashed lines running to every other proton; gold links join only touching neighbours; the nucleus grows larger and jitters. A grey neutron drifts in and joins; the nucleus wobbles, stretches into two lumps, gold links across the neck fade, and the halves fly apart with red arrows, a warm glow and two neutrons. A balance with the uranium nucleus on one pan and the two halves on the other; the halves’ pan rises, a warm glow rises from the pieces, and a paperclip appears on a small pan. A branching chain of splits doubling from left to right; then a single chain with grey control rods taking the spare neutrons. A curve of how tightly each particle is held, rising to iron and falling, with arrows climbing from both ends; two bright dead stars spiral together and burst; last, the pellet glowing warm, a small disc of night sky with two merging stars beside it.'},
 'learn':{draw:drawLearn,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: how far the error falls in a learning walk of up to forty steps.
  effect:a=>Physics.learnError(2.2,.2)-Physics.learnError(...Physics.learnPath(2.2,.2,.5,Math.round(clamp(a)*40)).at(-1)),
  disclosure:'The emails are 28 made-up examples placed by two clues; real spam filters weigh hundreds of clues. The sorter is a single unit, a logistic neuron, whose two weights are the knobs; it calls an email junk when the weighted sum of its clues passes a fixed threshold. The error is the average cross-entropy (log loss) over the examples, the usual measure for this kind of sorter, and the map shows it for every pair of weights, darker where it is lower; for one unit it has a single valley, while real networks have far more complicated landscapes. The ball follows plain gradient descent with a fixed step size of 0.5, worked out exactly; two borderline emails stay on the wrong side, as real data often does. The side view is a perfect bowl: a step bigger than the ideal size overshoots and bounces, one of twice the ideal size (drawn) bounces from wall to wall for ever, and a bigger one bounces ever wider. GPT-3 has 175 billion parameters. Backpropagation, popularised in 1986 by Rumelhart, Hinton and Williams, computes every slope with the chain rule. The test figure is for the MNIST handwritten digits, 60,000 for practice and 10,000 for the test, on which the best networks err on well under one in a hundred.',
  try:'',aria:'A dark stage. Glowing dots, amber diamonds for junk mail and teal circles for real mail, on a square plane, with a bright line swinging into place between them. Two dials turn and the line turns with them. A badly placed line, misread mail ringed red, and a red error bar. Beside the plane, a map of both dials, pale where the error is high and darkest in a valley where it is low. A golden ball steps down the map, leaving a dotted trail, while the line swings into place. A valley seen side on, with a ball leaping back and forth, one creeping and one settling. Layers of glowing units joined by links, a pulse running forward and an amber glow running back. Digit cards practised on and new ones ticked. A rugged landscape of many valleys with balls rolling into them.'},
 'confine':{draw:drawConfine,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the energy (GeV) stored in the gluon string between two quarks a
  // femtometre apart.
  effect:a=>clamp(a)*Physics.quarkStringGeV(1),
  disclosure:'Quarks are drawn as shaded balls inside a glassy sphere; they are not little balls, and a proton has no sharp edge. An antiquark is drawn blue. The scattering picture shows a few electrons bouncing back; the experiments at the Stanford Linear Accelerator Center from 1968 measured how often electrons scattered at large angles, far more often than a smooth proton would allow, and won the 1990 Nobel Prize. The gluon field between quarks is drawn as beads that bunch into a glowing string; the real field is a quantum field, and its narrow flux tube is seen in supercomputer calculations of the theory (lattice QCD). The string pulls the same at any length once the quarks are more than about a femtometre (roughly a proton\u2019s radius) apart, until it breaks; closer in, the pull is stronger. Its pull, about 0.9 billion electronvolts of energy per femtometre (roughly a proton\u2019s radius), comes from a string tension of about 0.18 GeV squared, inferred from the energy levels of particles made of heavy quarks and from lattice calculations, and equals about 150,000 newtons, the weight of some fifteen tonnes, acting only over the size of a proton. The magnets\u2019 arrows shrink with the square of the distance, as between two single poles; two small magnets far apart weaken even faster. When the string snaps, one new quark and antiquark come from its stored energy and each joins one end; real string breaking in a collision makes many particles, seen as jets. The quarks\u2019 own masses (up about 2.2 and down about 4.7 MeV) add to about 1% of the proton\u2019s 938 MeV; the rest is the energy of the moving quarks and the gluon field. That quarks always stay confined is supported by every experiment and by lattice calculations, but has no mathematical proof; the related Yang-Mills mass gap question is a Millennium Prize problem.',
  try:'',aria:'A warm stage with soft shaded spheres. A glassy proton holding three red balls, the quarks. Two protons fly together, flash and burst into a spray of small balls. Two quarks joined by a glowing gold string. Small blue electrons dart through a proton; a few bounce back where three hidden stones then show. Two magnets drift apart while the arrows between them shrink; below, two quarks drift apart on a string while their arrows stay the same length, and a fifteen-tonne weight hangs from the string. Gold beads flowing between two quarks bunch into a narrow glowing string. The string stretches as the quarks are pulled apart and an energy bar fills. The string snaps in a flash; a new red quark and blue antiquark appear at the break and two pairs drift apart. From a collision point two narrow sprays fly out, a quark racing ahead of each. A glowing proton beside a bar, a thin red sliver for the quarks and the rest gold. A proton held together by three glowing strings.'},
 'photon':{draw:drawPhoton,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the energy, in electronvolts, an electron leaves caesium with under 300 nm ultraviolet.
  effect:a=>clamp(a)*Physics.phLeft(300),
  disclosure:'A photon of wavelength λ carries an energy of hc/λ: 1.77 electronvolts for red light at 700 nm, 3.54 for ultraviolet at 350 nm and 4.13 at 300 nm. The plate is drawn as caesium, whose electrons need about 2 electronvolts to escape, the least of any clean metal, so red light frees none from any clean metal; most other metals, such as zinc or copper, hold their electrons harder (about 4.3 to 5 electronvolts) and free them only under ultraviolet shorter than about 290 nm. The hollows stand for that hold. The most loosely held electrons leave with the rest of the photon\'s energy (others lose a little more on the way out), and that largest energy rises in a straight line with frequency, its slope Planck\'s constant; the graph is drawn from the model for caesium, and Millikan found the same straight line for the metals he measured. The jiggle from a kick too small is drawn fading in a fraction of a second; in the model it fades in an assumed picosecond, far shorter than the gap between photons reaching one electron in ordinary light, so kicks add up only if two land together (two-photon absorption, seen only with very bright laser light). Brightness sets how many photons arrive each second, not how much energy each carries. Ultraviolet, which the eye cannot see, is drawn violet, and its photons are drawn larger to stand for their larger energy. On its own the photoelectric effect is strong but not final evidence for photons: a smooth wave acting on electrons that obey quantum rules can mimic much of it, and experiments counting single photons, in the 1970s and 1980s, settled that light itself comes in photons.',
  try:'',aria:'A dark stage with glowing light. A red lamp glowing over a band of skin, then a dim violet ultraviolet lamp over skin that reddens, and a spectrum from red to violet with a dark band beyond. Sea waves, small and big, rolling onto a sandy shore and breaking into foam; a big red wave reaching a band of skin that glows warm; rows of small red lumps and bigger violet ones. A red wave and a violet wave of half its wavelength moving past a marker, white ticks counting the crests, two violet for every red. A metal plate seen edge-on with electrons resting in hollows; a violet photon knocks one out and it flies off with a trail; a dashed lip and arrow mark the height to escape. Red photons raining on the plate while electrons jump and fall back; a few violet photons, each freeing an electron; more violet photons freeing more, each with the same trail. A violet wave washing the plate while a bar rises slowly; electrons leaving at once; the wave breaking into lumps. Streams of photons; a dim and a bright stream; red and violet photons with energy bars. One hollow close up with a dashed escape line: red photons lift the electron partway, violet ones lift it out. A trace of the jiggle, each red photon making a spike that dies away under a dashed escape line. A long plate under red rain with one ringed electron that is hit now and then, and leaves when two photons land on it together. A glass tube with a plate lit from above; a graph of leftover energy against frequency, a dashed straight line from a threshold and coloured points on it. A skin cell with two molecules: violet breaks a link in one with a flash, red warms the other. Streams of lumps; a dashed wave breaking up; a wave crossing to a screen where it lands as scattered flashes.'},
 'mag':{draw:drawMag,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the pull between two 1 A wires a metre apart, in ten-millionths of a newton per metre.
  effect:a=>clamp(a)*Physics.magAmpere(1,1)*1e7,
  disclosure:'The wire is copper, 2 mm across, carrying 1 amp: with one free electron per atom it holds about 2.7 × 10²³ free electrons per metre, which drift at about 23 micrometres a second. In the lab the wire is neutral. To a rider moving with the electrons, the ions move and their spacing shrinks by the Lorentz factor, while the electrons, at rest, take their own spacing, wider by the same factor, so the wire carries a net positive charge per metre of the electrons\' charge times (γ − 1/γ), about v²/c² of it: six parts in a billion billion billion at the drift speed. The rider\'s view draws the ions crowding to 0.6 of their spacing and the electrons spreading to 1.67, the amounts for a speed of 0.8 c. The giant push is Coulomb\'s law for two lines carrying the electrons\' charge a metre apart (about 3.3 × 10¹⁹ newtons per metre, a sixth of the Earth–Moon pull); times v²/c² it gives 2 × 10⁻⁷ newtons per metre, Ampère\'s law for 1 amp in each wire, the amp\'s definition until 2019. The argument shown is for an outside electron moving at the drift speed, alongside; other speeds and directions need the full transformation of the fields. Fridge magnets and compass needles owe their magnetism to electron spin, a quantum property. The satellite is Gravity Probe B, which in 2011 reported frame-dragging of 37.2 ± 7.2 milliarcseconds a year, agreeing with general relativity.',
  try:'',aria:'A light stage with bold colour fields. A battery and a copper wire above a compass whose needle swings. Two wires bowing together, then apart. Plus and minus discs pushing and pulling; a lattice of plus ions among minus electrons. A copper band with a row of plus ions and a row of minus electrons, the electrons drifting slowly and a snail crawling faster along the top. An electron outside the wire moving alongside and curving toward it. The same scene riding with the electron: the ions slide back and crowd closer, the electrons spread, brackets over five of each, a gold box round a stretch of wire, arrows pulling the electron in. Two panels side by side, the same swerve in each. A speed dial with its needle at zero; two wires bowing together. Two wires, each with a big red arrow and a big blue arrow tail to tail; then electrons alone, gold arrows pushing the wires apart, beside the Earth and the Moon. A long bar inside its dashed outline shrinking to a sliver; two wires a metre apart with small arrows and a measuring line. A bar magnet and a coil with a meter that swings, soft red and blue behind. A fridge door, a note held by a magnet, and a zoom showing electrons with arrows beside them all pointing one way. The Earth spinning, an arrow round its equator, with a satellite on a polar orbit.'},
 'iit':{draw:drawIit,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the toy web's phi, in bits.
  effect:a=>clamp(a)*Physics.iitPhi(Physics.iitNet('web')).loss,
  disclosure:'The switches are a toy, not a model of the brain. Each of eight switches takes, at every tick, the odd-or-even count of the switches that feed it, so every count of information can be worked out exactly: the whole carries as many bits as its next state tells about its last one, and a cut into two parts loses whatever the parts can no longer carry once the links across the cut are replaced by noise. Phi here is the loss at the weakest cut, the one that loses least for the size of its smaller part, as in Tononi\'s 2004 paper; the theory\'s current version (IIT 4.0, 2023) measures cause and effect within a system in a more elaborate way. The ring loses 2 bits at its weakest cut, the web (each switch fed by its two neighbours and the switch opposite) 6, and the camera, two separate rings and switches that all copy one lose nothing. The brain is drawn from the left side, front to the left, with the cerebellum under the back; its folds are drawn, not mapped. The cortex and cerebellum panels show the kind of wiring, not real cells. The ways to split 20 things into groups are the Bell number, 51,724,158,235,372. The 2025 test is the Cogitate Consortium\'s, published in Nature; the survey is of 60 researchers asked about the 2023 letter.',
  try:'',aria:'A light stage with bold colour panels. A sunset over the sea beside a phone whose screen shows it as a grid of coloured dots. Eight soft spheres on a ring, linked, glowing as one inside a dashed circle. A sunset scene with sound ripples and a warm band, then a fan of other scenes behind it. A porch lamp and its light sensor as the sky darkens; a dark room and crossed-out scenes. A camera chip of coloured sensors showing the sunset and other pictures, then cut down the middle into halves. The ring of switches passing a pattern round, cut in two with the crossing links in coral; other cuts; two separate small rings; switches all copying one; a web with links across. A brain from the side with the cerebellum lit gold. A web panel and a panel of small separate patches. Bars rising for the ways to split; a magnetic coil knocking a strip of cortex, an echo spreading. 256 dots and the back of the brain lit, two rhythms out of step. A grid of grey switches washed in pale light. A computer chip with memory banks and one processor. A letter with signatures and a bar of 60 squares in three colours. The web glowing as one.'},
 'fieldnews':{draw:drawFieldNews,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: light's speed from the two lab constants, in hundreds of thousands of km/s.
  effect:a=>clamp(a)*Physics.fnLightFromConstants()/1e8,
  disclosure:'The field lines are drawn with a simple slow-motion construction that puts the old lines, the new lines and the join in the right places: each line leaves the charge at a fixed angle, and each point on it moves straight out at the speed of light from where the charge was when that point set off. So a charge that slides over and stops keeps its old lines outside a circle (standing for a sphere) growing at the speed of light, has new lines inside, and a bend in each line joins the two; a shaken charge sends out one bend after another. In a real field the join turns more sideways the farther out it is, which is why the ripple fades more slowly with distance than the still charge’s pull. In the pictures the news spreads millions of times slower than light so it can be seen, and the charge always moves at under half the drawn speed of the news. A real field has a value at every point; the lines are a way to draw it, pointing the way a small positive charge would be pushed. The rubbed balloon carries extra electrons, so a negative charge, and its lines would point inward; the charge drawn after it is positive, and either sign behaves the same way here. The hair leans toward the balloon. Maxwell worked out in the 1860s that waves of electric and magnetic fields travel at one over the square root of two constants measured in the lab with charges and currents, the vacuum permittivity and permeability (Weber and Kohlrausch had measured the needed ratio in 1855 and 1856), and it matched the measured speed of light; Hertz sent and detected such waves across a room in 1886 to 1888. Laser light to the Moon and back takes about 2.5 seconds. In August 2017 gravitational waves and a burst of gamma rays from two neutron stars merging about 130 million light years away arrived 1.7 seconds apart (the gamma rays were probably given off a little after the merger), which keeps any difference between the speeds of gravity and light to a few parts in a million billion. The spacetime diagram shows place across and time up; light travels along the diagonals; the tilted line is the set of moments a moving observer counts as happening at once, which for news faster than light passes below the sending.',
  try:'',aria:'A light stage of simple line drawings. A pink rubbed balloon and, across the room, a hair leaning toward it; the balloon moves away and a dashed blue circle spreads from where it was until it reaches the hair, which swings straight. A red charge with straight lines running out from it, and a small charge moving about with an arrow along the lines. The charge jumps and every line redraws at once. Then it jumps again: inside a growing dashed circle the lines point to it, outside they point to where it was, with a sharp bend at the circle; a rope below with a bump travelling along it. The charge shaken up and down, its lines rippling outward in waves. Two plates and a coil, an arrow to 300,000 km/s; a spark gap sending ripples to a wire loop. Earth and the Moon with a pulse of light going out and back; a far-off crash sending a dashed purple ring and a gold ring toward Earth together. A spacetime diagram: a gold cone from a point marked sent, a red point outside it, a flat line then a tilted line. The rippling charge again, with warm rings strongest to the sides, then a dotted purple band with a lump moving along it.'},
 'pci':{draw:drawPci,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the toy awake echo's complexity score.
  effect:a=>clamp(a)*Physics.pciIndex('awake'),
  disclosure:'The brain is a simple outline seen from the side, not anatomy, and its glow is a toy: 48 patches of cortex answering one knock, each area at its own pace when awake, a strong answer that dies near the knock in deep sleep, and one slow wave nearly alike everywhere under the anaesthetic gas xenon, after the patterns described by Massimini and colleagues (2005) and Sarasso and colleagues (2015). The glow shows how strongly each patch answers, in either electrical direction; the ringed spot is the knocked patch. The on and off grids are that toy echo, sampled every 7.5 milliseconds for 300; the real measurement uses many electrodes, works out where in the cortex the answer comes from and keeps only answers that stand out from the background. The score is the perturbational complexity index of Casali and colleagues (2013): the grid read moment by moment and compressed by counting its new pieces (Lempel and Ziv, 1976), scaled so that a plain pattern scores near 0 and pure noise about 1; the toy scores about 0.58 awake, 0.25 in deep sleep and 0.12 under xenon. The dots on the score line are the 200 best scores (each person’s highest in each state) of 150 people in Casarotto and colleagues (2016), placed within each condition’s measured lowest, middle and highest values; their exact values are not drawn, they are scattered up and down only so they can be seen, and those at the line are drawn just left of it. Each person’s highest score was above 0.31 in every state with a report, at once or on waking, and never in one without; single knocks could score lower, so several spots were knocked. The 43 patients judged unaware (in a vegetative state) are drawn the same way: 13 with no answer to the knock, 21 with a simple echo and 9 with a rich one; six of those nine showed signs of awareness six months later, against five of the 21 with a simple echo and none of the 13 with no answer. The 18 of 44, found minimally conscious on a standard bedside scale after a clinical team had judged them vegetative, comes from Schnakers and colleagues (2009), the tennis test from Owen and colleagues (2006). The score measures the capacity for consciousness in brains like those it was tuned on; it does not say what someone experiences.',
  try:'',aria:'A dark stage. A head in profile with its eyes open and the brain seen inside it, beside a monitor with a steady heartbeat. Grey dots for 44 patients, 18 turning gold. Two brains lighting up at the top. A sleeping brain full of tiny sparks, then the cerebellum at the back glowing gold. The brain’s patches as dots, then linked by lines, then pulsing in many colours. A crowd of heads and shoulders on stepped stands flashing together, then flickering apart, then a wave of colours running through them. A coil above the head flashes, the patch below glows and electrodes along the scalp light up. Awake, a warm glow spreads from a ringed spot at the front of the brain across the whole cortex, patches brightening and fading at their own pace; in deep sleep the glow stays at the front and dies; under xenon one glow fills the brain and fades; then the two side by side. Two grids of dots, one row per patch, are zipped into bars, the awake one barely shorter, the sleep one much shorter, then marked on a scale from 0 to 1. Two hundred dots on a score line, gold above a glowing line at 0.31 and blue below it; the dreamers’ dots glow. Forty-three dots move onto the line, nine of them above it, six circled in green. A brain beside a level that fills up, then beside an octopus and a computer chip. The glowing brain again, its patches linked by faint lines.'},
 'massgap':{draw:drawMassGap,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the height of the gap, the lightest glue energy above empty space (GeV).
  effect:a=>clamp(a)*Physics.mgLadder('glue',4,5000)[0]/1000,
  disclosure:'The seven cards stand for the Clay Mathematics Institute\u2019s seven Millennium Prize Problems of 2000, a million dollars each; only one, the Poincar\u00e9 conjecture, has been declared solved. Gluons and photons weigh nothing in their theories. A photon\u2019s energy goes with how fast its wave wiggles (its frequency: E = hf), so light\u2019s column of possible energies runs down toward zero. The looped coils stand for gluons and the glowing tangle for a lump of glue (a glueball); computer calculations of glue on its own put the lightest one at about 1.7 billion electronvolts, nearly two proton masses (with quarks included, estimates run from about 1 to 1.7), and no glueball has yet been seen for certain. Glue\u2019s column starts at that height; the evenly spaced steps above it are a picture, not a list of real particles. In the real world, with quarks, the strong force\u2019s short reach is set by pions, the lightest particles made of quarks; the prize is about glue on its own. The grid stands for lattice QCD, the computer method that works on a four-dimensional grid of points and only matches real space as the spacing shrinks to nothing. The prize asks for Yang-Mills theory to be written down with full mathematical rigour (meeting the strict standards mathematicians set for such theories, such as the Wightman axioms) and for a proof that its lightest particle has weight. Wikipedia reports an AI-made proof of the first part, announced in October 2026; the lab could not check this on the institute\u2019s own pages. The mass gap is still unproved.',
  try:'',aria:'A light stage of simple line drawings. Seven cards, each worth a million dollars; one gets a green tick and one rises with an orange spring on it. A balance whose dial reads zero with a coiled orange spring on its pan, then a yellow wave. Three yellow waves, each wiggling more slowly, with shrinking energy bars, beside a staircase of fine yellow steps that runs down to the floor. Orange springs drift, then link into a ring, a glueball, beside a proton circle. Two staircases on one floor: yellow steps from the floor upward, and orange steps starting high above it, the gap between shaded and marked. A proton with a short orange halo, beside a lamp whose light spreads far, and a small screen showing the gap. A grid over a glowing lump that keeps doubling its lines. Two task cards with empty boxes: build the theory, prove the gap. A proton full of glue and racing quarks, then a ring of glue with an arrow back to it, where weight comes from. A sealed prize card glowing, then the two staircases again.'},
 'quarks':{draw:drawQuarks,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the energy (GeV) stored in the gluon tube between two quarks a
  // femtometre apart.
  effect:a=>clamp(a)*Physics.quarkStringGeV(1),
  measure:null,scale:'',
  disclosure:'Quarks are drawn as coloured discs inside a circle; they are not little balls, and a proton has no sharp edge. Up and down quarks are drawn in greys; red, green and blue stand for the three kinds of colour charge, which have nothing to do with visible colour. The scattering picture shows a few electrons bouncing back sharply; the 1968 experiment at the Stanford Linear Accelerator Center measured how often electrons scattered at large angles, far more often than a smooth proton would allow, and the 1990 Nobel Prize recognised it. Gluons are drawn as springs and the gluon field between two quarks as a flat band; the real field is a quantum field, and its narrow flux tube is seen in supercomputer calculations of the theory (lattice QCD). The tube’s pull, about 0.9 billion electronvolts of energy per femtometre (a femtometre is roughly a proton’s radius), comes from its string tension of about 0.18 GeV squared, inferred from the energy levels of particles made of heavy quarks and from lattice calculations, and equals about 150,000 newtons, the weight of some fifteen tonnes, acting only over the size of a proton. The stretched pair is a quark and an antiquark, as in particles made of a heavy quark and its antiquark, where the tube’s tension is best known. When the tube snaps, one new quark and antiquark come from its stored energy and each joins one of the original pair; real string breaking makes many particles, seen as jets. The strength curve shows the strong force’s coupling, which weakens at short distances (asymptotic freedom, found in 1973 by Gross, Wilczek and Politzer, Nobel Prize 2004), worked out from its standard one-loop formula out to about half a femtometre and squashed for display, so its levelling off is a drawing choice (the formula breaks down near one femtometre); the force between them still rises at very short range, as between electric charges, but the coupling that sets how strongly they interact is weak there. The quarks’ own masses (up about 2.2 and down about 4.7 MeV) add to about 1% of the proton’s 938 MeV; the rest is the energy of the moving quarks and the gluon field. The hot glow stands for the quark-gluon plasma above about two trillion degrees, as in the first microseconds after the Big Bang and in collisions of gold or lead nuclei. That quarks are always confined is established by every experiment and by lattice calculations, but has no mathematical proof; the related mass gap question is a Millennium Prize problem.',
  try:'',aria:'Two protons, each a circle holding three grey dots, fly together and collide in a flash; a shower of small particles bursts out, and a magnifying glass searches the spray. A proton with a hazy inside; small yellow electrons stream in from the left, most passing with a nudge while two bounce back sharply, and three hidden dots inside are revealed. A proton holding two up quarks and a down, marked plus two thirds and minus one third, beside a neutron of one up and two downs. The three quarks turn red, green and blue, and their glows overlap into white at the centre. Coiled springs link the three quarks, then two light waves cross straight through each other, then a spring catches on another spring. On the left, a plus and a minus charge with field lines bowing out; on the right, two quarks joined by a narrow golden band. A quark and an antiquark are pulled apart, the band stretching at the same width while an energy meter climbs. The band snaps in the middle, a new pair appears at the break, and two pairs drift apart. Two narrow sprays of particles fly out in opposite directions from a collision point. A proton with its quarks jiggling loosely, beside a curve rising from low at short distance to high far out. A proton beside a bar for its mass: a thin blue sliver for the quarks, the rest filling with gold. Free quarks dart in a hot glow, then gather in threes into protons; a proton with a glowing question mark above it.'},
 'mind':{draw:drawMind,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: how strongly long-wavelength cones answer red light (650 nm), the first
  // measurable step in the tomato story.
  effect:a=>clamp(a)*Physics.mindCone(650,564),
  measure:null,scale:'',
  disclosure:'The eye, the signals and the brain are drawn as simple flat shapes, not anatomy: red light excites long-wavelength cone cells in the eye most, and the signals pass along the optic nerve to the visual cortex at the back of the brain. The bars show how strongly each kind of cone answers orange-red light of 610 nanometres, from bell curves around each cone’s peak (short 420, medium 534, long 564 nanometres), a simplified model; the brain also compares the cones in other ways. The grey patch stands for cerebral achromatopsia: damage to a colour area of the cortex leaves people describing the world in shades of grey though their eyes work. The ticked items stand for the easy problems in David Chalmers’s 1995 sense: a tick means science has a clear way to explain it, not that the work is finished. The darkened brain with its signals still running pictures the thought that the same steps could happen with no experience at all; it is an imagined case, not something observed. Mary’s room is Frank Jackson’s 1982 thought experiment, drawn as a grey room; her charts show the three cone types’ answers to light, two of them close together. Jackson himself later rejected the argument; many reply that Mary gains a new ability, or a new way of knowing facts she already had. The flashing screen stands for masking experiments: a picture shown for a few hundredths of a second, often followed by another, can go unreported, while the same picture shown longer is seen; brain activity that differs between the two is a candidate neural correlate of consciousness. The two theories are each reduced to one picture: the global (neuronal) workspace, where what you are aware of is broadcast widely across the brain, and integrated information theory, where consciousness is how much a system’s parts act as one whole, beyond what they do separately (its integrated information). The glows at the front and back of the brain mark roughly where each theory looks, not exact areas. Their head-to-head test, agreed in advance by both sides, first shown in 2023 and published in Nature in April 2025, passed two of three of the integrated theory’s predictions and none of the workspace theory’s, yet challenged key claims of both; it is not a verdict, and many researchers doubt the integrated theory can be tested at all. Illusionism and panpsychism are drawn as a self-portrait and a pebble whose grains glow; most panpsychists say only the tiniest bits of matter have the simplest flicker of experience, not that a pebble feels, and how such flickers would combine into a mind is unsolved. In a 2020 survey of philosophers, about 62% said the hard problem is real and about 30% said it is not. Integrated information theory denies feeling to an ordinary computer simulating a brain, not to every machine: hardware wired with the right feedback could, by its lights, be conscious. Many other theories are not shown.',
  try:'',aria:'A tomato’s red light wave reaches an eye; yellow signals race along a dotted path to the lower back of a pink brain, a speech bubble says red, and a glowing question mark sits where the signals end. The tomato and an eye beside three coloured bars for the eye’s three kinds of cone; as the light arrives the long and medium bars rise, the long one a little higher, and a red mark shows the difference. Signals run from an eye to the back of a brain, which glows; then a patch there turns grey and a tomato in a thought bubble loses its colour, and a question mark appears. The brain with ticked labels around it for what science is working out, then a turning gear inside it. The labels fade; a warm glow and a question appear inside; the brain darkens while yellow signals keep circling, then the glow returns. A grey room with a chart of three curves and a grey woman at a desk; she walks to a doorway in the wall as the door opens, a red rose appears just outside, and she takes on colour. Outside beside the rose, two thought bubbles appear above her: a book of facts, then a pictured rose. A screen flashes a tomato, sometimes too briefly and sometimes longer, while a person watches and answers with a question mark or a tick; a brain glows only when the tomato is seen. A hub sends a pulse to every node, three of them named, then a brain glows at the front. A network whose nodes all link to each other beside a camera’s grid of separate pixels, then a brain glows at the back. The two theories’ icons joined by a dashed line, rows of small brains, then a balance holding one of each, tipped slightly toward the network. A person whose thought bubble shows a small copy of themself looking at a tomato, beside a shaded pebble whose grains glow. A person with a glowing head, a tomato and a robot whose head lights and then goes dark; last, a glowing question mark above the tomato.'},
 'quantum-gravity':{draw:drawQuantumGravity,demo:false,a:['Unused','',''],b:['Unused','',''],
  fa:a=>'',fb:b=>'',
  // The modelled effect for the render checks: the Planck length (in units of 10⁻³⁵ m), where the two theories clash.
  effect:a=>clamp(a)*Physics.qgPlanck()/1e-35,
  measure:null,scale:'',
  disclosure:'A film: the pictures are rendered, not drawn live. Space and time are drawn as a glowing grid sheet bent downward around a planet; the real curvature is of four-dimensional spacetime, and the sheet is a picture of it. Near Earth, most of gravity’s pull comes from time running slower lower down, which a bent sheet cannot show. A quantum field fills all of space in three dimensions; it is drawn as a golden sheet whose height shows its value, its lumps as bright travelling hills and a spreading ring as a ripple. The jitter of the sheets is a picture of quantum fluctuations, not a computed one, and nothing so large jitters visibly. The two metal plates stand for the Casimir effect: plates a micrometre apart feel a pressure of about a thousandth of a pascal. It was measured with a curved lens near a flat plate in 1997 and with flat plates in 2002. The same pull can also be worked out from forces between the charges in the plates, so it hints at the field’s jitter rather than proving it. The side-by-side sheets picture the sums of quantum theory: the other forces’ quantum sums give infinities too, but they can be absorbed into a few measured numbers, such as the electron’s charge, after which the electron’s magnetism is predicted and measured to agree to about twelve digits. Gravity pulls on all energy, so its strength grows with the energy involved (pulling on itself is not the problem: the strong force’s carriers pull on each other, yet its infinities can be tamed), and taming its infinities would need a new measured number at every step, so the theory stops predicting near the Planck energy. Some physicists hope a full calculation, beyond step-by-step sums, settles on its own at the highest energies (asymptotic safety); that is unproven. At everyday energies, gravity can still be treated as a quantum field. Gravitons, the lumps of gravity’s ripples, are hypothetical: none has been detected. Between two electrons the electric push is about 4.2 × 10⁴² times their gravitational pull, at any distance; the distant planet that dents the grid while the two electrons do not stands for how many particles it takes to make gravity felt. The probing wave stands for any probe: seeing finer detail takes shorter waves with more energy, and below a few times 10⁻³⁵ metres (about 3.5 Planck lengths, a rough estimate whose exact factor depends on how one counts) that energy would form a black hole larger than the detail. The Planck length itself is about 1.6 × 10⁻³⁵ metres; a proton is about 10²⁰ times wider. The black holes are traced through curved space. Infinite density at a black hole’s centre is what Einstein’s equations predict (for a spinning black hole the maths gives a ring, not a point), and inside a non-spinning black hole it is less a place at the bottom than a moment every infalling path reaches; it marks where the theory breaks, not what is there. The Big Bang was not an explosion at a point: run backward, every distance everywhere shrinks toward zero, drawn as galaxies on the grid crowding together as the grid heats, then a glow filling the frame with no centre; its gentle shimmer only suggests heat: the early universe was smooth to about one part in 100,000. The strings and the network of pieces are pictures of two proposals, string theory and loop quantum gravity, drawn hugely magnified; neither has been confirmed by experiment. String theory needs six extra dimensions of space, curled up too small to see, and the vast number of ways to curl them has kept it from a unique testable prediction; loop quantum gravity has not yet been shown to give Einstein’s smooth gravity at large scales: these are the main open problems of each. The warm rim round the shrinking black hole stands for Hawking radiation, a prediction never observed from a real black hole and hugely exaggerated here; its real waves would be many times longer than the hole is wide, so it would show as a faint blur over the dark disc and around it, not a sharp rim. A black hole of the Sun’s mass would glow at about 60 billionths of a degree, colder than the 2.7-degree sky, so today it takes in more than it gives off; only far smaller black holes, or the far future, would see one fade. The clue it gives is theoretical: what happens to the details of what fell in, since in Hawking’s calculation the glow carries none of them, which any theory of quantum gravity must explain. The ripples spreading from two orbiting neutron stars, which merge in a flash, are gravitational waves, and the bright ring travelling with them stands for the light that crossed space alongside them; waves from merging black holes were first detected in 2015. In 2017 a neutron star merger about 130 million light-years away was seen in both: its gamma rays arrived 1.7 seconds after its gravitational waves, so the two speeds agree to within a few parts in a thousand million million, assuming the gamma rays left within ten seconds of the waves. That space and time might emerge from something deeper is a serious idea, not an established result; the fine woven threads at the end are a picture of the idea, not of any theory.',
  try:'',aria:'A film. Two glowing grids side by side, blue curved by Earth and golden with bright lumps; Earth in its well with the Moon circling; the golden grid’s lumps; then the blue grid of space itself jittering. A ring of ripples spreads across the golden grid, then bright lumps travel across it. The empty golden grid jitters; two metal plates stand close together on it. Earth in its well again; then the blue grid jitters, two markers joined by a bar whose length wobbles. Side by side, the golden grid gathers finer and finer jitters and stays calm while the blue grid crumples more and more. Two glowing electrons drift apart across a flat grid without denting it. A wave train travels toward a tiny point, its waves shortening and its colour shifting toward violet, until its energy collapses into a small black hole that swallows the wave. A black hole with a glowing disk; the whole grid crowds together and heats into a boiling glow that fills the frame. Glowing loops of string vibrate, one in gold; the blue grid breaks into a network of glowing points and links; the strings and the network side by side. A black hole with a faint warm rim slowly shrinks; two glowing stars spiral in across the grid and merge in a flash, ripples spreading. The blue grid jitters once more; then Earth in its well returns, and as the camera comes close the grid resolves into fine woven threads.'},
 'qft':{draw:drawQFT,demo:false,a:['Energy','the energy given to the field'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*3)+' lumps',fb:b=>'',
  // The modelled effect for the render checks: how many whole lumps (particles) that energy makes.
  effect:a=>Physics.qftLumpHeight(clamp(a)*3),
  measure:null,scale:'',
  disclosure:'A field fills all of space in three dimensions; it is drawn here as a sheet whose height shows its value. A single photon or electron has no definite height or shape: each lump is drawn as a hill where its energy is (for one quantum, the field’s average value is zero everywhere), and every lump of one field and one colour the same size because each is one quantum. Chapter 3 shows one wave of the field swinging like a mass on a spring: the field’s points are linked to their neighbours, and each wave of one wavelength behaves like a quantum oscillator, whose energy comes in equal steps set by how fast it swings. Chapter 4 follows its three lumps as they travel side by side, so the field’s faint shimmer slides back past them. There the lumps of red (700 nanometres), blue (450) and ultraviolet (300) light are drawn taller in proportion to their energy, about 1.8, 2.8 and 4.1 electronvolts, and their waves spaced in proportion to their wavelength. In real light a brighter beam has more lumps, not bigger ones: a lump’s energy is set by its colour alone. Ultraviolet is invisible and is drawn violet. Photons are drawn far slower than light so they can be seen, but never at rest and always faster than any electron, as real ones are. Chapter 6 draws the electron’s ripple, whose size at each place sets how likely it is to be found there, spreading through two slits, and one detection at the middle bright stripe; where each single electron lands is chance, and how a detector comes to take it whole at one spot is still debated. The vacuum does not literally move: its shimmer stands for the spread of values a measurement of the field would find, a spread that grows the smaller the region measured. Chapter 8 shows the field side on, with a few of the ripples that fit between the mirrors; ‘fewer push from inside’ and ‘outside, all lengths push’ picture the pressure that comes from the field’s energy; a mirror holds the field still at its face only for ideal mirrors, while real metals let very short ripples through; for ideal mirrors 1 micrometre apart the Casimir pressure is about 1.3 thousandths of a pascal, 16 times more at half the gap. The 1997 measurement used a curved lens near a flat plate; flat parallel plates were measured, to about 15%, in 2002. The same pull can also be worked out from forces between the charges in the two mirrors; both pictures give the same answer. Between real mirrors only the longest ripples are missing; shorter ones shimmer about as much as outside. Chapter 9 shows the electron’s magnetism (g/2), predicted as 1.001159652181643 and measured in 2023 as 1.00115965218059, to the twelve digits where they agree; the prediction uses the strength of electric charge measured in other experiments, and the two differ by about one part in a trillion, about 1.4 times the prediction’s uncertainty. The extra comes from the electron’s constant interplay with light’s field, the disturbance it makes and then feels; it is often credited to the vacuum’s shimmer, a simplification. The leading 1 is what Dirac’s simpler theory gives; quantum field theory’s own part, 0.00115965218…, agrees to about one part in a billion. Unlike light’s field, the electron field has no value an instrument can read, so its sheet is only a way of drawing it. In chapter 10 the new lumps carry the crash’s energy; real collisions also keep the total charge and momentum the same, so in a crash like this a new electron comes with a positron. A positron has the same mass as an electron and the opposite charge; in chapter 10 the new positron is drawn exactly like the electrons, as a lump of the same field. The electron field differs from light’s in one way: each of its waves can hold at most two electrons, one of each spin (Pauli exclusion), which is why atoms build up in shells. Chapter 11 draws the weak field joining light’s field to show that at high energies they act as one force; in the theory they become parts of one electroweak description, which still has two separate strengths. In the last chapter space and time are drawn as a dashed sheet beneath the fields, its well only a picture of curved space (the fields live in that same bent space and time, and near Earth most of gravity’s pull comes from time running slower lower down): at low energies gravity can be treated as a quantum field, but no complete quantum theory of gravity is known. Every quantum field’s sums give infinities; for the other forces they can be absorbed into a few measured numbers, such as the electron’s charge and mass. Gravity’s strength grows with energy, so it would need an endless list of such numbers, and the theory stops predicting near the Planck energy, about ten billion billion billion electronvolts.',
  try:'',aria:'A ripple runs across a calm sheet of fine lines: light, a ripple in a field. A charge wiggles at one place on the sheet; a ring spreads out and a compass farther off swings only when the ring arrives; then the sheet rolls gently, a value at every point. One wave across the sheet swings up and down, beside a ladder of equal energy steps; then a train of identical lumps runs across, one, then two, then three; each is a photon. Lumps of red, blue and ultraviolet light sit side by side, each a short train of waves: the shorter its waves, the taller the lump. Two sheets, light’s field above and the electron field below, with three identical lumps, electrons, side by side on the lower one. One electron’s lump spreads out as a ripple, through both slits in a wall, and a screen takes it at a single glowing dot. A sheet with no lumps shimmers restlessly: the vacuum. Side on, the field’s shimmer is a jittery line held still at each mirror; two mirrors stand close together with short ripples still between them but no long swells, and arrows push them together. Two long numbers, predicted and measured, appear digit by digit, every digit matching: 1.00115965218. A soft glow links the two sheets; two lumps crash in the electron field with a flash and new lumps move out in both fields. The weak field slides down into light’s field and they become one force at high energy. Last, beneath the two fields, a dashed sheet, space and time, bends into a deep well under a small ball, and the fields dip with it.'},
 'holography-gl':{draw:drawHolographyGL,demo:false,a:['Mass','the black hole’s mass'],b:['Unused','',''],
  fa:a=>(clamp(a)*2).toFixed(1)+' Suns',fb:b=>'',
  // The modelled effect for the render checks: the bits a black hole of this mass holds, as a power of ten.
  effect:a=>clamp(a)>0?Math.log10(Physics.holoBits(Physics.holoK.Msun*clamp(a)*2)):0,
  measure:null,scale:'',
  disclosure:'The pictures are rendered as a film. The box of cells is cut open at one corner to show the cells inside; its counts are the cells in the whole box and the patches covering its surface, one per face of a cell. The black holes are drawn by tracing light along its real paths around a non-spinning black hole: the dark disc is where sightlines bent round the hole end on its horizon, which makes it look about 2.6 times wider than the horizon itself, and the bits are painted where each ray meets the horizon, left out near the disc’s edge, where its far side would show as thin rings. The glowing disk of gas is added to show how light bends; a black hole made from Earth would have none. Hawking’s glow is drawn as a faint warmth across the dark disc; the real glow would come evenly from the whole disc, and from a black hole of a star’s mass it would be far too faint, and its light far too long in wavelength, to see. The thin bright ring at the disc’s edge is light from behind the hole, bent round it. The bits, the book’s fall and the horizon’s growth are drawn far larger than they are: each real bit takes about 2.8 Planck areas of horizon, and the counts on the two black holes are made up for the drawing; a real one holds vastly more. The hologram’s light is shown as rays from a few points across the film meeting at one point of the image at a time; in a real hologram light from the whole film builds every point of the image. A black hole’s entropy is a quarter of its horizon’s area in Planck units (Bekenstein and Hawking); in bits, that is one bit per 2.8 Planck areas.',
  try:'',aria:'A single bit switches on and off, then a long ribbon of bits, then an empty glass box. A box of cells grows from 2 to 16 cells wide, cut open at one corner, its surface covered in amber patches: 4,096 cells inside, 1,536 surface patches. Earth shrinks to a marble and becomes a black hole that bends the light behind it. Gas falls into a black hole and it grows to twice its width past a ring of its old size. A book falls in and the horizon grows a little. The gas fades and glowing bits appear on the horizon, finer and finer. Two black holes, one twice as wide, hold 150 and 600 bits. Close up, a film covered in fine swirling fringes; a laser lights it, rays of light from across the film meet at each bit of a 3D box of bits that appears in front of it, and the view circles round to show its depth. A sphere covered in bits surrounds the box of bits.'},
 'expansion-film':{draw:drawExpansion,demo:false,a:['Growth rate','how fast every gap between galaxies grows'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*Physics.hubbleH0)+' km/s per megaparsec',fb:b=>'',
  // The modelled effect for the render checks: how fast a galaxy one megaparsec away recedes.
  effect:a=>Physics.hubbleSpeed(1,clamp(a)*Physics.hubbleH0),
  measure:null,scale:'',
  disclosure:'The pictures are rendered as a film. The galaxies’ trails show how far each moved, each second of film standing for hundreds of millions of years; the pictures spread every galaxy apart, but close neighbours held by gravity, like Andromeda, do not, nor does anything held together by gravity or other forces. The prism’s rainbow is widened, and the card shows hydrogen’s lines at 410, 434, 486 and 656 nanometres, sodium’s pair at 589 and fainter lines of other atoms. The galaxies’ lines are moved by 4 to 9%, far more than in Slipher’s nearby galaxies, whose lines moved by less than 1%. Hubble’s plot uses today’s growth rate, 70 km a second for each megaparsec (3.26 million light years), with made-up scatter; Hubble’s own 1929 line was about seven times steeper, because his distances were too small. Run backwards, the crowding happens everywhere at once, not toward one spot, and the galaxies are shown melting into the hot gas; in fact they formed later, from that gas. The glowing gas round Earth is only the part of the glow reaching us now; every galaxy sits inside its own, so it is no edge and we are no centre. The glow we receive set off about 380,000 years after the start, when space first turned clear, at about 3,000 degrees above absolute zero (3,000 kelvin); stretched about 1,100 times since, it arrives at 2.7 degrees above absolute zero, brightest at about 1 mm. The 1964 antenna heard only an even glow; its faint patches were mapped by satellites from 1992 on, and the map here is in false colour, its tiny differences in warmth greatly enlarged.',
  try:'',aria:'A still night sky with the Milky Way; then, seen from far away, galaxies streaming away from ours, the farther ones faster. Sunlight through a slit and a prism fans into a rainbow on a card, crossed by thin dark lines; sodium’s and hydrogen’s are marked. A tilted spiral galaxy above two rainbows: hydrogen in a lab, and the galaxy’s light with the same lines slid toward red, for one galaxy after another; a light wave stretches from blue to red. Waves spread from a moving source past you, bunched ahead and spread out behind; as light they are blue ahead and red behind. A lamp’s light passes through a square hole and spreads over four squares on a wall twice as far away. Two stars pulse, the slower one brighter; the bright one moves four times farther away and dims, a dashed ring where it was; then a pulsing star is marked in a galaxy. Hubble’s plot: dots of speed against distance along a straight line. Galaxies streaming apart around ours as every gap doubles: dashed paths show one galaxy a step away moving one step and one two steps away moving two; then the same pattern around another galaxy, ours faintly ringed among those moving away. Galaxies on a grid that stretches, with a light wave stretched from blue to red on its way to ours. Run backwards, the galaxies crowd closer everywhere at once, filling the view, until all of space glows hot; then, from inside the glow, its light streams in from every side toward a tiny Earth. A horn-shaped radio antenna under the stars; the sky fills with a faint even glow; a wave stretches from orange to too long to see; the whole sky’s glow mapped in microwaves, drawn as an oval; galaxies streaming apart.'},
 'flame':{draw:drawFlameGuide,demo:false,a:['Gravity','how strongly gravity pulls'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*100)+'% of Earth’s gravity',fb:b=>'',
  // The modelled effect for the render checks: how many times its weight the push on a litre of flame gas is.
  effect:a=>Physics.flameLift(Physics.flameAir.Th,1,clamp(a))/Physics.flameWeight(Physics.flameAir.Th,1,1),
  measure:null,scale:'',
  disclosure:'The densities assume the flame gas is at about 1400 °C and at the same pressure as the room, and weighs about as much per molecule as air. The flame’s shape and colours are drawn to match photographs of candle flames on Earth and in orbit, not computed from the chemistry; the dots and streams show where gas goes, not single molecules.',
  try:'',aria:'A candle flame stands up in a pointed teardrop and keeps pointing up when the candle tilts. Two boxes compare room air at 20 degrees with flame gas at 1400 degrees: the hot one holds about a sixth as many, faster molecules. A glowing pocket of hot gas rises as cool air slides under it and pushes it up. Around the candle, fresh air flows in at the base and hot gas streams up. In free fall, as on a space station, the flame becomes a round, dim, blue ball. A tilting candle beside a downward gravity arrow keeps its flame pointing up.'},
 'arrow-of-time':{draw:drawArrow,demo:false,a:['Particles','how many particles share the box'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*200)+' particles',fb:b=>'',
  // The modelled effect for the render checks: the digits in the number of ways to be half and half.
  effect:a=>{const n=2*Math.round(clamp(a)*100);return n?Physics.arrowLog10Ways(n,n/2):0;},
  measure:null,scale:'',
  disclosure:'The particles bounce off the walls and eleven round posts but not off each other; in a real gas they also hit each other, which mixes them the same way. Every bounce is computed from the exact bounce rule, to the computer’s full precision. The exact reversal in chapter 5 is the forward run played back, since a computer’s own rounding errors also grow bounce by bounce; the nudged run is computed afresh, with each particle moved a ten-thousandth of the box’s height. Chapter 1 shows the same particles as milk in a glass of coffee, the box turned on its side so the milk starts at the top, drawn as a smooth density with gentle swirls that evens out as it mixes, since real mixing reaches far finer scales than the drawn spots.',
  try:'',aria:'Two billiard balls colliding look natural played forward or backwards; milk spreading through coffee looks impossible played backwards. Four particles in a box are often all in the left half, but counting the ways shows that with many particles, mixed arrangements vastly outnumber sorted ones. Two hundred particles started in the left half spread out and stay mixed. Reversing every motion exactly sends them back; nudging each by a hair first leaves them mixed. A graph of the number of ways climbs from one to a 59-digit number: the direction of time.'},
 'monty-hall':{draw:drawMonty,touch:MONTY_TOUCH,demo:false,a:['Switch how often','the share of games in which you switch'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*100)+'% of games',fb:b=>'',
  // The modelled effect for the render checks: how much switching in this share of games adds to the chance of winning.
  effect:a=>Physics.montyWin(clamp(a))-1/3,
  measure:['',()=>''],scale:'',
  disclosure:'Exact for the standard rules: the car is placed at random, and the host always opens a door with a goat that you did not pick, choosing at random when he can, and always offers the switch. The 300 games are a fixed pseudo-random sample.',
  try:'',aria:'Three doors hide a car and two goats. You pick door 1; the host, who knows where the car is, opens door 3 to show a goat and offers a switch. Three rows show the three equal cases: switching wins in two of them. Scored over 300 games, switching wins about twice as often. With 100 doors the host opens 98 goats and leaves one shut. Then letters pile up for the 1990 column that gave this answer.'},
 'simpson':{draw:drawSimpson,demo:false,a:['Case mix','how lopsided the stone sizes are between treatments'],b:['Unused','',''],
  fa:a=>Math.round(clamp(a)*100)+'%',fb:b=>'',
  // The modelled effect for the render checks: how far B leads overall as A takes more of the large stones.
  effect:a=>Physics.simpsonGap(clamp(a)),
  measure:['',()=>''],scale:'',
  disclosure:'Every tile is one patient of a 1986 kidney-stone study, coloured when the treatment worked; A was open surgery and B a closed procedure. Counts as reported: small stones A 81 of 87, B 234 of 270; large stones A 192 of 263, B 55 of 80.',
  try:'',aria:'Two blocks of 350 tiles, one per patient, coloured where the treatment worked: treatment A 78%, treatment B 83%. The tiles slide into small and large stones: A wins both, 93% to 87% and 73% to 69%. A treated 263 large stones, B only 80, and large stones fail more often, which drags A’s total down.'},
 'birthdays':{draw:drawBirthdays,touch:BDAY_TOUCH,demo:false,tryAny:true,a:['People','how many people are in the room'],b:['Unused','',''],
  fa:a=>{const n=Math.max(1,Math.round(1+59*clamp(a)));return `${n} ${n===1?'person':'people'}`;},fb:b=>'',
  // The modelled effect for the render checks: the chance of a shared birthday for the chosen number of people.
  effect:a=>Physics.birthdayShared(Math.max(1,Math.round(1+59*clamp(a)))),
  measure:['Chance two share a birthday',a=>BDAY.mode==='live'?(v=>v<.995?Math.round(v*100)+'%':(v*100).toFixed(1)+'%')(Physics.birthdayShared(Math.max(1,Math.round(1+59*clamp(a))))):''],scale:'',
  disclosure:'Exact for 365 equally likely birthdays, ignoring 29 February and twins. Real birthdays are slightly uneven, which makes a match a little more likely.',
  try:'Set “People” to 40: there are 780 pairs, and a shared birthday is 89% likely.',
  aria:'People sit around a circle with a line between every pair. With 23 people there are 253 pairs, and the chance that two share a birthday passes one half; with 50 people it is 97%.'},
 'sky-colour':{draw:drawSky,touch:SKY_TOUCH,demo:false,tryAny:true,a:['Sun height','how high the Sun is above the horizon'],b:['Unused','',''],
  fa:a=>a<.006?'on the horizon':`${Math.round(clamp(a)*90)}° up`,fb:b=>'',
  // The modelled effect for the render checks: the share of the Sun's blue light that reaches you directly.
  effect:a=>a<=0?0:Physics.skyThrough(450,clamp(a)*90),
  measure:['Sunlight’s blue that gets through',a=>SKY.mode==='live'?(v=>v<.01?(v*100).toFixed(2)+'%':Math.round(v*100)+'%')(a<=0?0:Physics.skyThrough(450,clamp(a)*90)):''],scale:'',
  disclosure:'Scattering by the molecules of clean air at sea level; it grows as the inverse fourth power of the wavelength, with blue taken as 450 nm and red as 700 nm. Sunlight shakes the electrons across its path, so they send light out in all directions, most strongly forward and back. Dust and haze add to real sunsets.',
  try:'Lower the Sun to the horizon: almost none of its blue gets through, and the light that reaches you turns red.',
  aria:'On the Moon, with no air, the daytime sky is black. On Earth, sunlight shakes tiny charged specks in the air, which send light off in every direction, blue about six times as much as red. That bounced blue reaches you from all over the sky: it is the blue sky. At sunset the light crosses far more air and loses almost all its blue the same way, so what is left looks red and orange.'},
 'attention':{draw:drawAttention,demo:false,tryAny:true,a:['Attention','off: one word at a time · on: look straight back'],b:['Unused','',''],
  fa:a=>a<.02?'off':Math.round(a*100)+'%',fb:b=>'',
  measure:['Chance of “French”',a=>ATTN.mode==='live'?Math.round(Physics.lookGuess(ATTN.strength)[0][1]*100)+'%':''],
  // The modelled effect for the render checks: how much likelier "French" gets with attention on.
  effect:a=>Physics.lookGuess(a)[0][1]-Physics.lookGuess(0)[0][1],scale:'',
  disclosure:'The shares are exact attention, the softmax of scaled dot products from “Attention Is All You Need” (2017), but on one hand-made sentence with four numbers per word; real models learn theirs, split words into pieces and run many attention heads in each of dozens of layers. The guesses come from a toy rule, not a real model. The older one-at-a-time models (recurrent networks) kept more than this fading memory suggests, but long text was hard for them and they could not be trained on all words at once. Attention itself is older than 2017; the paper’s step was to build the whole model from it. The first GPT appeared in 2018.',
  try:'Turn “Attention” down: the lines thin out and the guess grows unsure. Turn it back up.',aria:'A chatbot guesses the next word of “I grew up in France, so I speak fluent”. A fading memory loses the clue “France”; attention draws lines straight back to every earlier word, thickest to “France”, and the guess “French” becomes clear. Every word looks back at once, and the step stacked in layers is the Transformer.'}
};
const engineOf=spec=>ENGINES[spec?.kind]||ENGINES['light-bending'];

// Page and stage themes. Each guide names one (scene.theme), so guides differ in colour the way magazine articles do.
// A night stage is dark, so it is offered only to pictures drawn for one (DARK_READY); any other picture falls back to
// paper. Pictures read state.dark to choose light ink on a dark stage.
const THEMES={
 paper:{page:'#ffffff',top:'#fbf8f1',bottom:'#f3eee3',accent:'#e2832b',end:'rgba(239,232,220,.92)'},
 sage:{page:'#eaf1ed',top:'#f6faf7',bottom:'#e1ebe5',accent:'#0f766e',end:'rgba(214,230,221,.92)'},
 sky:{page:'#eaf0f7',top:'#f6f9fc',bottom:'#e0e9f4',accent:'#2563eb',end:'rgba(212,225,241,.92)'},
 sand:{page:'#f5efe4',top:'#fcf8f1',bottom:'#efe5d3',accent:'#b45309',end:'rgba(236,223,201,.92)'},
 lilac:{page:'#efecf6',top:'#f9f7fc',bottom:'#e6dff2',accent:'#6d28d9',end:'rgba(224,216,240,.92)'},
 rose:{page:'#f7edec',top:'#fdf7f6',bottom:'#f1e1de',accent:'#be123c',end:'rgba(240,220,216,.92)'},
 mist:{page:'#ebf0f1',top:'#f7f9fa',bottom:'#e0e8ea',accent:'#0e7490',end:'rgba(213,228,231,.92)'},
 night:{page:'#e8edf1',top:'#162030',bottom:'#0b1119',accent:'#d97706',end:'rgba(220,228,236,.92)',dark:true},
 // A dark page as well as a dark stage, like a cinema: for film guides (never offered by the daily rotation).
 cinema:{page:'#000000',top:'#000000',bottom:'#000000',accent:'#f59e0b',end:'rgba(18,22,30,.94)',dark:true,pageDark:true},
};
const DARK_READY=new Set(['light-clock','night-sky','speed-limit','holography-gl','expansion-film','quantum-gravity']);
function themeOf(spec){const t=THEMES[spec?.theme];return t&&(!t.dark||DARK_READY.has(spec.kind))?t:THEMES.paper;}
// A film guide (spec.film: a pre-rendered video, its captions and poster) plays its video in the stage, kept on the
// guide's own clock so the subtitles stay in step, with its captions laid out as text over the picture.
const FILM={video:null,layer:null,src:'',caps:null,capsSrc:''};
function filmFrame(w,h){
 const f=spec.film, box=document.querySelector('.stage');if(!box)return;
 if(!FILM.video){const v=document.createElement('video');v.className='stage-film';v.muted=true;v.playsInline=true;v.preload='auto';v.setAttribute('playsinline','');v.setAttribute('aria-hidden','true');
  box.prepend(v);FILM.video=v;const l=document.createElement('div');l.className='film-captions';l.setAttribute('aria-hidden','true');box.append(l);FILM.layer=l;}
 const v=FILM.video;if(FILM.src!==f.video){FILM.src=f.video;v.src=f.video;if(f.poster)v.poster=f.poster;}
 v.muted=!(f.narrated&&SOUND.on);
 if(FILM.capsSrc!==f.captions){FILM.capsSrc=f.captions;FILM.caps=null;fetch(f.captions).then(r=>r.json()).then(j=>{FILM.caps=j;paint();}).catch(()=>{});}
 box.classList.add('has-film');
 const playing=mode==='playing', held=playing&&narrationHeld();
 if(playing&&held){if(!v.paused)v.pause();}
 else if(playing){if(v.paused)v.play().catch(()=>{});if(Math.abs(v.currentTime-time)>.35)v.currentTime=time;}
 else{if(!v.paused)v.pause();if(started&&Math.abs(v.currentTime-time)>.04)v.currentTime=time;}
 // Captions: the frame nearest the clock, placed over the video's picture (letterboxed in the stage).
 const c=FILM.caps;FILM.layer.replaceChildren();if(!c||!started)return;
 const ar=c.size[0]/c.size[1], bw=box.clientWidth, bh=box.clientHeight, pw=Math.min(bw,bh*ar), ph=pw/ar, px=(bw-pw)/2, py=(bh-ph)/2;
 const fr=c.frames[Math.max(0,Math.min(c.frames.length-1,Math.round(time*10)))];
 for(const it of fr?.items||[]){
  // A caption may point at something: a thin line from near the words to the point, with a dot there.
  if(it.ax!==undefined){const x0=px+it.ax*pw,y0=py+it.ay*ph,x1=px+it.x*pw,y1=py+it.y*ph,len=Math.hypot(x1-x0,y1-y0)-12,ang=Math.atan2(y1-y0,x1-x0);
   if(len>4){const l=document.createElement('i');l.className='film-pointer';l.style.left=x0+'px';l.style.top=y0+'px';l.style.width=len+'px';l.style.transform=`rotate(${ang}rad)`;l.style.opacity=it.alpha;FILM.layer.append(l);}
   const d=document.createElement('i');d.className='film-pointer-dot';d.style.left=x0+'px';d.style.top=y0+'px';d.style.opacity=it.alpha;FILM.layer.append(d);}
  const s=document.createElement('span');s.className='film-caption';s.textContent=it.text;s.style.left=(px+it.x*pw)+'px';s.style.top=(py+it.y*ph)+'px';s.style.opacity=it.alpha;FILM.layer.append(s);}
}
// With a flowing live narration on, the voice can hold a film at a section's end until it has told that section, and the
// subtitle shown is the phrase the voice is on.
const flowing=()=>!!(spec?.narration?.live&&spec.narration.flow&&SOUND.on&&window.IntuitionTalk?.hasKey());
const narrationHeld=()=>flowing()&&!!window.IntuitionTalk?.narrationHold?.();
function draw(ctx,w,h,spec,state){if(spec.film){filmFrame(w,h);return;}FILM.video?.closest('.stage')?.classList.remove('has-film');engineOf(spec).draw(ctx,w,h,spec,{...state,dark:!!themeOf(spec).dark});}
window.IntuitionDraw={draw,accent:spec=>ACCENT[spec.accent]||ACCENT.mint,disclosure:spec=>engineOf(spec).disclosure||'',theme:themeOf,themes:()=>Object.keys(THEMES),darkReady:kind=>DARK_READY.has(kind)};
window.IntuitionLab={draw:drawLab,hit:labHit,view:()=>labXf};
// Subtitle pacing: comfortable reading speed, a minimum time on screen, and a pause between sentences.
// A film read aloud live (spec.narration.live) also leaves each line time to be spoken at the voice's pace.
const READING={cps:14,minimum:2.8,pause:.9,lead:.8,tail:.8,voice:12,
 // A film whose narration flows (read a section at a time) is timed to that reading: short pauses, natural pace.
 flow:{cps:15,minimum:1.2,pause:.3,lead:.3,tail:.35}};
// A guide's timeline from its text alone: chapter and sentence start and end times, in seconds.
function timelineOf(spec){
 // A narrated guide (spec.spoken: each line's spoken length, from lab/narrate.py, or the voice's pace when it is read
 // live) keeps every line up at least as long as it is spoken, so the voice, the subtitles and the picture stay together.
 let t=0, n=0;const F=spec.narration?.live&&spec.narration.flow?READING.flow:null;
 const chapters=spec.beats.map(beat=>{
  const start=t;t+=F?F.lead:READING.lead;
  // A flowing narration is written as connected prose, with | marking where a long sentence breaks between subtitles;
  // the subtitles drop their final full stop, and the narrator is given the words as written (say).
  const parts=F?beat.body.split('|').flatMap(sentences):sentences(beat.body);
  const lines=parts.map(text=>{const said=spec.spoken?.[n++]??(spec.narration?.live?text.length/READING.voice:0), shown=F?Math.max(F.minimum,text.length/F.cps):Math.max(READING.minimum,text.length/READING.cps,said?said+.3:0),line=F?{text:text.replace(/\.$/,''),say:text,start:t,end:t+shown}:{text,start:t,end:t+shown};t+=shown+(F?F.pause:READING.pause);return line;});
  t+=F?F.tail:READING.tail;return {start,end:t,lines};
 });
 // A scene may ask for a longer duration than reading needs; stretch evenly, never compress.
 const stretch=Math.max(1,spec.duration/t);
 for(const c of chapters){c.start*=stretch;c.end*=stretch;for(const l of c.lines){l.start*=stretch;l.end*=stretch;}}
 return {chapters,total:t*stretch};
}
// Words the seasons picture shows, each tied to a named place the renderer knows how to find in its own view.
function seasonsLabels(spec,st,p){
 if(!st.labels)return [];
 const out=[], add=(id,text,anchor,tone='ink')=>out.push({id,text,anchor,tone}), P=Physics, s=p.stage, at=p.at, since=p.since, lat=P.seasonLat, T=P.seasonTilt;
 const month=()=>seasonMonth(p.f);
 const day=()=>add('day',`Paris's daylight: ${Math.round(P.dayHours(lat,seasonDec(p.f,p.tilt)))} hours`,'below-earth');
 if(p.live){const deg=Math.round(p.tilt);add('month',month(),'earth');add('tilt',deg===0?'no tilt':`tilted ${deg} degree${deg===1?'':'s'}`,'above-earth');day();return out;}
 if(s===0){add('sun','Sun','sun');if(since<at(2))add('earth','Earth','earth');
  if(since>=at(2)-.2){add('january','January: 147 million km','january');add('july','July: 152 million km','july');}}
 if(s===1||s===2){
  if(since<at(2)-.2){if(s===1&&since>=at(0)+.4)add('tilt','imagine no tilt','earth');if(s===2&&since>=at(0)+2)add('tilt','tilted 23 degrees','earth');
   if(s===1&&since>=at(1))add('paris','Paris','paris');}
  if(since>=at(2)&&!p.preview&&p.f-SEASON_AT.june>.5){add('june','June','ghost');if(since>=at(2)+2.8)add('month',month(),'earth');}
  day();}
 if(s===3||s===4){add('paris','Paris','paris');
  if(s===3){add('angle',`${Math.round(P.noonSun(lat,T*(1-2*p.turn)))}°`,'angle');add('season',p.turn<.5?'June noon':'December noon','season');}
  else{add('patch',p.turn<.5?'June patch':'December patch','patch');if(p.turn>.9)add('times','covers 3 times the ground','below-patch');}}
 if(s===5){if(since>=at(1)-.2){add('paris','Paris: winter','paris');add('australia','Australia: summer','australia');}
  if(since>=at(2)-.1)add('nearest','nearest: 7% more than July','below-earth');}
 return out;
}
// The guitar string's shape along its ringing part (u from 0 at the nut or finger to 1 at the bridge), in units of
// the pull: pulled into a bend while a finger holds it, then ringing as Physics.stringY after it is let go.
function guitarString(len,p,sign,age,pull,N=120){
 return Array.from({length:N+1},(_,i)=>{const u=i/N;
  return pull!==0?pull*(u<p?u/p:(1-u)/(1-p)):age!==null&&age!==undefined?sign*Physics.stringY(u,age,len,16,p):0;});
}
// Words the rope and guitar pictures show, at places along the rope (x from the hand to the wall, y in rope units).
function ropeLabels(st,r,y,inStep,n,A){
 if(!st.labels)return [];
 const out=[], add=(id,text,at,tone='ink')=>out.push({id,text,at,tone}), N=y.length-1, shakes=r.rate, stage=st.stage??0;
 add('rate',stage===0?'one shake, 8× slower':`${shakes%1?shakes.toFixed(1):shakes} shake${shakes===1?'':'s'} a second`,[0,-.2]);
 if(stage===0){add('hand','your hand',[0,-.14]);add('wall','wall',[1,-.14]);
  let k=4;for(let i=4;i<N;i++)if(Math.abs(y[i])>Math.abs(y[k]))k=i;
  const leg=Math.floor(Math.max(0,2*(r.t-.15)));
  if(leg<2&&Math.abs(y[k])>.25*A)add('hump',leg?'← back, upside down':'hump →',[k/N,y[k]+(y[k]>0?.05:-.05)],leg?'warm':'accent');}
 else if(inStep){add('step',`in step: ${n} loop${n>1?'s':''}`,[.5,-.2],'accent');if(n>1)add('still','still point',[1/n,-.08],'warm');}
 else if(shakes>0&&Math.abs(shakes-n)>.04&&st.since>3)add('step','out of step',[.5,-.2],'warm');
 return out;
}
function guitarLabels(st,len,pull){
 if(!st.labels)return [];
 const out=[{id:'title',text:'a guitar string',anchor:'above',tone:'ink'},
  {id:'length',text:len<.999?(len>.51?`${Math.round(len*100)}% of it rings`:'pressed at the middle'):'open string',anchor:'below',tone:len<.999?'warm':'accent'}];
 if(pull>0&&!st.live)out.push({id:'pluck',text:'pluck',anchor:'pluck',tone:'accent'});
 return out;
}
// A rope the viewer shakes in another renderer: the same damped rope as the guide, its end following the hand's
// height (in rope lengths) between one call and the next.
const ROPE_LIVE={s:null,t0:0,last:[0,0]};
// Pictures that other renderers can draw from plain state: the state at a moment, the landed dots for that state,
// and the timeline. Used by the visionOS app, which runs this file in JavaScriptCore.
const BENCHES={'two-slit-particles':{
 state(spec,st){const b=particlesBench(spec,st);return {stage:b.stage,A:b.A,known:b.known,n:b.n,
  geometry:{XB:b.XB,XS:b.XS,L:b.L,yc:b.yc,sw:b.sw,zs:b.zs,lam:b.lam},dots:`${b.A.toFixed(3)}|${b.known}|${b.stage>=6}`,
  fresh:b.slow&&!b.fly&&b.n>0,flash:b.flash,fronts:b.fronts,frontAlpha:b.frontAlpha,arcs:b.arcs,photon:b.leg&&b.leg.a>=.02?b.leg:null,
  sensor:b.sensor,up:b.up,click:b.click,dim:b.dimD,rings:b.compare?{fade:b.fade,points:b.rings}:null,labels:particlesLabels(spec,st,b)};},
 dots(spec,st,count){const b=particlesBench(spec,st);return Array.from({length:Math.max(0,Math.min(count,2400))},(_,i)=>b.dot(i));}},
 'seasons':{state(spec,st){const p=seasonsPlan(spec,st), P=Physics, s=p.stage, at=p.at, since=p.since, dec=P.seasonTilt*(1-2*p.turn);
  return {stage:s,live:p.live,view:p.live||s<=2||s===5?'orbit':'noon',tilt:p.tilt,f:p.f,lat:P.seasonLat,
   perihelion:SEASON_AT.january,ecc:.0167,rod:s>0||p.live,ghost:(s===1||s===2)&&!p.live&&!p.preview&&since>=at(2)&&p.f-SEASON_AT.june>.5?SEASON_AT.june:null,knob:p.live,
   marks:s===5&&!p.live,beam:s===4,turn:p.turn,dec,noon:P.noonSun(P.seasonLat,dec),ring:p.live||s===1||s===2,
   spin:p.live?(st.t||0)*1.4:s===1||s===2?since*1.3:0,julyMarker:s===0&&since>=at(2)-.2,labels:seasonsLabels(spec,st,p)};}},
 'standing-waves':{
  state(spec,st){const P=Physics, A=P.ropeModel.A, preview=st.since===undefined;
   if(!(st.stage>=4||st.live)){const r=preview?ropeStill():ropeAdvance(spec,st), y=Array.from(r.y), n=Math.round(r.rate);
    const inStep=r.size>3.2&&r.held>2.5&&n>=1&&Math.abs(r.rate-n)<.04;
    return {mode:'rope',stage:st.stage??0,y,A,rate:r.rate,size:r.size,inStep,loops:inStep?n:0,labels:ropeLabels(st,r,y,inStep,n,A)};}
   const m=st.live||preview?null:guitarMoment(st), p=P.stringPluckAt, len=m?m.len:1, pull=m?m.pull:0, age=m?m.age:null;
   return {mode:'guitar',stage:st.stage??4,live:!!st.live,len,pull,age,p,sign:1,plucks:m?m.plucks:[],string:guitarString(len,p,1,age,pull),
    frets:Array.from({length:12},(_,k)=>1-Math.pow(2,-(k+1)/12)),labels:guitarLabels(st,len,pull)};},
  string(len,p,sign,age,pull){return guitarString(len,p,sign,age===null||age<0?null:age,pull);},
  ropeLive(reset,t,hand){const P=Physics;if(reset||!ROPE_LIVE.s){ROPE_LIVE.s=P.ropeStart();ROPE_LIVE.t0=t;ROPE_LIVE.last=[0,hand];}
   const tau=t-ROPE_LIVE.t0, [ta,ya]=ROPE_LIVE.last;
   P.ropeStep(ROPE_LIVE.s,tau,tt=>tau>ta?ya+(hand-ya)*clamp((tt-ta)/(tau-ta)):hand);ROPE_LIVE.last=[tau,hand];
   return Array.from(ROPE_LIVE.s.y);}}};
// An engine whose picture sounds (a siren, a radio's music) calls soundTone(freq, loudness, waveform) on each frame it
// sounds; the page's sound player picks it up. Declared before the page code, so engines can draw without a page.
const TONE={want:null};
// Recorded sound an engine asks for on each frame it sounds: a clip's name (a file in audio/, or 'static', radio hiss
// made in the page), its loudness and where in it to start, in seconds. The page plays clips through a radio's narrow
// band, so recordings sound as they would from a car radio.
const CLIPS={want:new Map()};
function soundClip(name,gain,at=0){CLIPS.want.set(name,[gain,at]);}
function soundTone(freq,gain,type='square'){TONE.want=[freq,gain,type];}
window.IntuitionBench={kinds:()=>Object.keys(BENCHES),timeline:spec=>timelineOf(spec),land:()=>ERA_LAND,
 call:(kind,name,...args)=>BENCHES[kind]&&typeof BENCHES[kind][name]==='function'?BENCHES[kind][name](...args):null,
 state:(kind,spec,st)=>BENCHES[kind]?BENCHES[kind].state(spec,st):null,dots:(kind,spec,st,count)=>BENCHES[kind]?BENCHES[kind].dots(spec,st,count):[]};

const $=id=>document.getElementById(id);
const canvas=$('universe');
let timeline=null;
if(!canvas)return;
const ctx=canvas.getContext('2d');
let spec=null, time=0, mass=.7, distance=1.25, stage=2, mode='live', last=0, shown=0, started=false, ended=false, captionKey='';
const listeners=new Set(), emit=type=>listeners.forEach(fn=>fn(type));
function buildTimeline(){timeline=timelineOf(spec);}
const chapterAt=t=>{const i=timeline.chapters.findIndex(c=>t<c.end);return i<0?timeline.chapters.length-1:i;};
const target=()=>stage===0?0:mass;
const fmt=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;

// Sound: plucked strings sound at the moments an engine plucks one (playback crossing a pluck, or the viewer moving a
// control), and a siren sounds a steady tone while its picture asks for one. Nothing sounds before the viewer presses
// play.
const SOUND={ctx:null,out:null,buffers:new Map(),queue:[],on:(()=>{try{if(!localStorage.getItem('intuition-voiceover-default')){localStorage.setItem('intuition-voiceover-default','1');localStorage.removeItem('intuition-sound');}return localStorage.getItem('intuition-sound')!=='off';}catch{return true;}})()};
const sounds=e=>!!(e&&(e.plucks||e.tone));
function audioStart(){
 // iPhones send web audio through the ringer, so a phone on silent heard nothing; a page that asks for playback is
 // heard the way a video is. Browsers without the setting ignore it.
 try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(error){}
 if(SOUND.ctx||!sounds(engineOf(spec)))return SOUND.ctx?.resume?.();
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 const a=SOUND.ctx=new AC(), out=SOUND.out=a.createGain(), warm=a.createBiquadFilter();
 a.resume?.();out.gain.value=.5;warm.type='lowpass';warm.frequency.value=3200;out.connect(warm);warm.connect(a.destination);
}
// A plucked string (Karplus-Strong): a short burst of softened noise circulating in a delay line one period long,
// averaged on each pass so it mellows and fades like a real string.
function stringBuffer(freq){
 const key=Math.round(freq);if(SOUND.buffers.has(key))return SOUND.buffers.get(key);
 const a=SOUND.ctx, rate=a.sampleRate, n=Math.floor(rate*2.6), y=new Float32Array(n), N=Math.max(2,Math.floor(rate/freq)), decay=.996;
 let prev=0;for(let i=0;i<N;i++){prev=.5*prev+.5*(hash(i*1.37+freq)*2-1);y[i]=prev;}
 for(let i=N;i<n;i++)y[i]=decay*.5*(y[i-N]+y[Math.max(0,i-N-1)]);
 let peak=0;for(const v of y)peak=Math.max(peak,Math.abs(v));const fade=Math.floor(rate*.08);
 for(let i=0;i<n;i++)y[i]=y[i]/(peak||1)*(i>n-fade?(n-i)/fade:1);
 const buffer=a.createBuffer(1,n,rate);buffer.copyToChannel(y,0);SOUND.buffers.set(key,buffer);return buffer;
}
function soundPluck(freq,gain=1){SOUND.queue.push([freq,gain]);}
// The voiceover: the guide's narration read aloud live by a Gemini voice (talk.js), handed the lines and the clock, on
// a device that keeps a Gemini key, unless the sound is off.
function voiceover(){
 const on=spec?.narration?.live&&SOUND.on;
 window.IntuitionTalk?.narrate?.(on?{id:spec.film?.video||'guide:'+(spec.title||spec.opening||''),voice:spec.narration.voice,flow:!!spec.narration.flow,
  lines:timeline.chapters.flatMap((c,ci)=>c.lines.map(l=>({...l,chapter:ci,chapterEnd:c.end})))}:null,time,mode==='playing'&&started);
}
// A steady tone (a siren) fades out a moment after frames stop asking for it (a pause, another guide, a hidden tab).
function voice(){
 const a=SOUND.ctx, want=SOUND.on?TONE.want:null;TONE.want=null;
 if(a&&(want||SOUND.osc)){
  // A square wave through a soft low-pass sounds like a siren's horn speaker.
  if(want&&!SOUND.osc){const o=a.createOscillator(), soft=a.createBiquadFilter(), g=a.createGain();o.type='square';soft.type='lowpass';soft.frequency.value=2400;g.gain.value=0;o.connect(soft);soft.connect(g);g.connect(SOUND.out);o.start();SOUND.osc=o;SOUND.oscGain=g;}
  const now=a.currentTime, g=SOUND.oscGain.gain;g.cancelScheduledValues(now);
  if(want&&SOUND.osc.type!==want[2])SOUND.osc.type=want[2];
  if(want){SOUND.osc.frequency.setTargetAtTime(clamp(want[0],80,4000),now,.012);g.setTargetAtTime(.12*clamp(want[1]),now,.06);g.setTargetAtTime(0,now+.3,.1);}
  else g.setTargetAtTime(0,now,.08);}
 clips();
 if(!a||!SOUND.on){SOUND.queue.length=0;return;}
 while(SOUND.queue.length){const [f,g]=SOUND.queue.shift(), src=SOUND.ctx.createBufferSource();src.buffer=stringBuffer(f);
  if(g<.999){const v=SOUND.ctx.createGain();v.gain.value=Math.max(.08,g);src.connect(v);v.connect(SOUND.out);}else src.connect(SOUND.out);src.start();}
}
// A recording's samples, loaded once from audio/<name>.mp3 (null until it has arrived or if it cannot be had); 'static'
// is a few seconds of soft, crackling noise made here.
function clipBuffer(name){
 const a=SOUND.ctx, have=SOUND.clipBufs||(SOUND.clipBufs=new Map());if(have.has(name))return have.get(name);
 if(name==='static'){const n=Math.floor(a.sampleRate*3), b=a.createBuffer(1,n,a.sampleRate), y=b.getChannelData(0);let prev=0;
  for(let i=0;i<n;i++){prev=.6*prev+.4*(Math.random()*2-1);y[i]=.5*prev+(Math.random()<.0004?(Math.random()*2-1)*.9:0);}have.set(name,b);return b;}
 have.set(name,null);
 fetch(`audio/${name}.mp3`).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer();}).then(d=>a.decodeAudioData(d)).then(b=>have.set(name,b)).catch(()=>{});
 return null;
}
// Plays the clips asked for this frame, each looping from where it was asked to start, and fades out the rest.
function clips(){
 const a=SOUND.ctx, want=new Map(SOUND.on?CLIPS.want:[]);CLIPS.want.clear();if(!a)return;
 const playing=SOUND.clips||(SOUND.clips=new Map()), now=a.currentTime;
 if(!SOUND.radio&&want.size){const hp=a.createBiquadFilter(), lp=a.createBiquadFilter();hp.type='highpass';hp.frequency.value=280;lp.type='lowpass';lp.frequency.value=3600;hp.connect(lp);lp.connect(SOUND.out);SOUND.radio=hp;}
 for(const [name,[gain,at]] of want){let c=playing.get(name);
  if(!c){const b=clipBuffer(name);if(!b)continue;const src=a.createBufferSource(), g=a.createGain();src.buffer=b;src.loop=true;g.gain.value=0;src.connect(g);g.connect(SOUND.radio);
   src.start(0,((at%b.duration)+b.duration)%b.duration);c={src,g};playing.set(name,c);}
  c.seen=now;c.g.gain.cancelScheduledValues(now);c.g.gain.setTargetAtTime(1.6*clamp(gain),now,.06);c.g.gain.setTargetAtTime(0,now+.3,.12);}
 for(const [name,c] of playing)if(!want.has(name)){c.g.gain.cancelScheduledValues(now);c.g.gain.setTargetAtTime(0,now,.08);
  if(now-c.seen>1.2){try{c.src.stop();}catch(error){}playing.delete(name);}}
}
// A hidden tab freezes the picture, so its sound pauses too.
document.addEventListener('visibilitychange',()=>{if(!SOUND.ctx)return;if(document.hidden)SOUND.ctx.suspend?.();else SOUND.ctx.resume?.();});
function paint(){
 const poster=$('stage-poster');if(poster)poster.classList.toggle('gone',started||!poster.dataset.ready);
 if(!spec)return;
 const box=canvas.getBoundingClientRect(), w=box.width, h=box.height, dpr=window.devicePixelRatio||1;
 if(!w||!h)return;
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 // Reset drawing state as well as pixels so seeking never inherits a prior frame.
 if(ctx.reset)ctx.reset();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const since=started&&timeline?Math.max(0,time-timeline.chapters[stage].start):time;
 const live=started&&mode==='live';
 LABELS=[];
 // Engines time each chapter from the chapters passed here; previews pass none and fall back to their own frame.
 draw(ctx,w,h,spec,{t:time,since,stage,mass:shown,distance,labels:spec.show_labels,live,touched,playing:mode==='playing',chapters:timeline.chapters});
 lastLabels=LABELS;LABELS=null;
 voice();voiceover();
 const value=target();
 // An engine may leave its readout empty for a moment, hiding the pill (the rope during its single shake).
 const m=engineOf(spec).measure;
 if(m){const v=m[1](value,distance);$('bend-value').textContent=v;$('bend-value').closest('.stage-note').hidden=v==='';if(typeof m[0]==='function')$('measure-label').textContent=m[0]();}
 captions();transport();
}
// A sentence ends at . ! or ? followed by a space or the end, so decimals such as 4.8 stay whole.
function sentences(body){return body.match(/(?:[^.!?]|[.!?](?=[^\s.!?"”’)]))+[.!?]*["”’)]*(?:\s+|$)/g)?.map(s=>s.trim()).filter(Boolean)||[body];}
// A subtitle too long for one line breaks after the comma, colon or semicolon nearest its middle, when both halves fit
// on a line, so each line holds a whole phrase; otherwise the browser balances the two lines.
function phrased(text){
 const fit=44;if(text.length<=fit)return text;
 let best=-1;for(let i=0;i<text.length-1;i++)if(',:;'.includes(text[i])&&text[i+1]===' '&&(best<0||Math.abs(i-text.length/2)<Math.abs(best-text.length/2)))best=i;
 return best>=0&&best+1<=fit&&text.length-best-2<=fit?text.slice(0,best+1)+'\n'+text.slice(best+2):text;
}
// The hint on the end card. A readout label may be a function (it can change with the view), so it is called here.
function endHint(){
 const c=spec.controls||'both', e=engineOf(spec), m=e.measure?.[0], label=typeof m==='function'?m():m;
 if(!spec.next&&c!=='none'&&e.touch)return 'Now try it: '+e.touch.hint;
 return spec.next||(c==='none'?'':c==='both'||e.tryAny||!label?'Now try it: '+e.try:`Now try it: move ${(c==='first'?e.a:e.b)[0]} and watch “${label}”.`);
}
function captions(){
 let chapter, line, hint='';
 if(!started&&spec.opening){chapter=`Before you watch · ${fmt(timeline.total)}`;line=spec.opening;hint='Press play to find out.';}
 else if(!started){chapter=`${spec.beats.length} chapters · ${fmt(timeline.total)}`;line='Press play to watch the explanation.';}
 else if(ended&&mode!=='playing'){const c=spec.controls||'both', e=engineOf(spec);chapter='The idea';line=spec.takeaway||'';
  hint=endHint();}
 else{
  const beat=spec.beats[stage];chapter='';line=beat.body;
  {
   // Show the latest sentence that has started; it stays up through the pause that follows.
   const lines=timeline.chapters[stage].lines;line=(lines.filter(l=>l.start<=time).at(-1)||lines[0]).text;
   const said=flowing()&&mode==='playing'?window.IntuitionTalk?.narrationLine?.():null;if(said!=null){const all=timeline.chapters.flatMap(c=>c.lines);if(all[said]&&lines.includes(all[said]))line=all[said].text;}
  }
 }
 $('beat-title').textContent=chapter;
 $('try-hint').textContent=hint;
 const body=$('beat-body'), key=stage+'|'+chapter+'|'+line;
 if(key!==captionKey){captionKey=key;body.textContent=phrased(line);body.classList.remove('enter');if(mode==='playing'){void body.offsetWidth;body.classList.add('enter');}}
}
function transport(){
 const progress=started?clamp(time/timeline.total):0, scrub=$('scrub');
 scrub.style.setProperty('--p',progress);scrub.setAttribute('aria-valuenow',String(Math.round(progress*100)));
 document.querySelectorAll('#ticks [data-beat]').forEach((tick,i)=>tick.classList.toggle('passed',started&&time>=timeline.chapters[i+1].start));
 $('clock-time').textContent=`${fmt(started?Math.min(time,timeline.total):0)} / ${fmt(timeline.total)}`;
 const play=$('play'), playing=mode==='playing';
 play.classList.toggle('is-playing',playing);play.setAttribute('aria-label',playing?'Pause':ended?'Replay':'Play');
 $('poster').hidden=started;
 document.querySelector('.workspace')?.classList.toggle('is-playing',playing);
 document.querySelector('.workspace')?.classList.toggle('started',started);
 document.querySelector('.workspace')?.classList.toggle('ended',ended&&!playing);
 document.body.classList.toggle('idea-shown',ended&&!playing);
 // The sliders show once playback has ended, or when the viewer opens them; never while it plays.
 const exploring=!playing&&(exploreOpen??(ended&&!direct()));
 document.querySelector('.workspace')?.classList.toggle('exploring',exploring);
 $('explore').setAttribute('aria-pressed',String(exploring));
}
// null: sliders follow playback (shown at the end); true or false: the viewer opened or closed them.
let exploreOpen=null;
const direct=()=>!!(spec&&spec.controls!=='none'&&engineOf(spec)?.touch);
function syncControls(){
 const control=$('mass');control.disabled=stage===0;control.value=stage===0?0:mass;
 $('distance').value=distance;
 const shownA=stage===0?0:mass;
 $('mass-value').textContent=engineOf(spec).fa(shownA);$('mass-value').dataset.value=String(shownA);
 $('distance-value').textContent=engineOf(spec).fb(distance);
}
function setStage(n){stage=n;syncControls();}
function configure(){
 soundButton();
 const e=engineOf(spec), controls=spec.controls||'both';
 const ws=document.querySelector('.workspace');
 ws?.setAttribute('data-controls',controls);
 // A picture the viewer plays directly needs no sliders panel; it stays reachable from the keyboard.
 ws?.toggleAttribute('data-direct',direct());
 $('mass').closest('.control').hidden=!['both','first'].includes(controls);
 $('distance').closest('.control').hidden=!['both','second'].includes(controls);
 document.documentElement.style.setProperty('--accent',IntuitionDraw.accent(spec));
 document.querySelector('.workspace')?.setAttribute('data-kind',spec.kind||'light-bending');
 $('mass-label').textContent=e.a[0];$('mass-hint').textContent=e.a[1];
 $('distance-label').textContent=e.b[0];$('distance-hint').textContent=e.b[1];
 // Engines without a readout hide the readout pill.
 $('measure-label').closest('.stage-note').hidden=!e.measure;$('measure-label').textContent=typeof e.measure?.[0]==='function'?e.measure[0]():e.measure?.[0]||'';$('scale-label').textContent=e.scale;
 canvas.setAttribute('aria-label',e.aria);
}
function load(scene){
 exploreOpen=null;SOUND.queue.length=0;
 if(scene&&!scene.narration&&SOUND.on&&window.IntuitionTalk?.hasKey?.())scene={...scene,narration:{live:true,flow:true,voice:'Algenib',auto:true}};
 // Before playback the stage shows the opening frame of chapter 1.
 spec=scene;buildTimeline();
 $('ticks').replaceChildren(...timeline.chapters.slice(1).map((c,i)=>{const tick=document.createElement('button');tick.type='button';tick.dataset.beat=String(i+1);tick.style.left=`calc(12px + (100% - 24px) * ${c.start/timeline.total})`;tick.title=`Chapter ${i+2}: ${spec.beats[i+1].title}`;tick.setAttribute('aria-label',tick.title);tick.onclick=e=>{e.stopPropagation();chapter(i+1);};return tick;}));mass=scene.mass;distance=scene.distance;time=0;mode='live';started=false;ended=false;captionKey='';
 configure();setStage(0);shown=target();paint();
}
function restore(){mass=spec.mass;distance=spec.distance;demoed=false;}
function play(){
 if(!spec)return;
 if(!started||ended||time>=timeline.total){time=0;restore();setStage(0);shown=0;}
 audioStart();started=true;ended=false;mode='playing';exploreOpen=null;last=0;touched=false;emit('play');paint();
}
function pause(){if(mode==='playing'){mode='paused';paint();}}
function toggle(){mode==='playing'?pause():play();}
// Seeking shows exactly what playback shows at that moment, including the last chapter's control demo.
let demoed=false;
// Whether the viewer has moved a control since playback last started; engines may hold a finished picture until then.
let touched=false;
function seek(t,beat=chapterAt(t)){
 mode='paused';started=true;ended=false;time=t;
 const last=timeline.chapters.length-1, c=timeline.chapters[last];
 if(beat===last&&engineOf(spec).demo!==false)demo(clamp((t-c.start)/(c.end-c.start)));else if(demoed)restore();
 setStage(beat);shown=target();paint();
}
function chapter(n){
 if(!spec)return;n=clamp(n,0,spec.beats.length-1);
 const wasPlaying=mode==='playing';
 restore();started=true;ended=false;time=timeline.chapters[n].start+.001;setStage(n);shown=target();
 mode=wasPlaying?'playing':'paused';last=0;paint();
}
function demo(p){
 // The last chapter moves the controls themselves so the viewer sees what each one does.
 demoed=true;
 // An engine may script its own demo, returning both control values for progress p.
 const own=engineOf(spec).demo;if(typeof own==='function'){({mass,distance}=own(p,spec));syncControls();return;}
 // Otherwise: in the first half the first control dips and returns; in the second half the second control
 // moves to its end value. Both move whichever sliders the viewer is given, because narrations describe both.
 const end=engineOf(spec).demoEnd(spec);
 mass=p<.5?spec.mass*(1-.55*Math.sin(Math.PI*p/.5)):spec.mass;
 distance=spec.distance+(end-spec.distance)*smooth((p-.5)/.42);
 syncControls();
}
function tick(stamp){
 const dt=last?Math.min((stamp-last)/1000,.1):0;last=stamp;
 // Nothing moves until the viewer presses play or touches a control.
 if(spec&&started&&mode!=='paused'){
  if(!(mode==='playing'&&narrationHeld()))time+=dt;
  // A film guide follows its video's own clock while it plays, so picture and subtitles never drift apart.
  if(spec.film&&mode==='playing'&&FILM.video&&!FILM.video.paused&&FILM.video.readyState>=2&&!FILM.video.seeking)time=Math.min(timeline.total,FILM.video.currentTime);
  if(mode==='playing'){
   const next=chapterAt(time), last=timeline.chapters.length-1, c=timeline.chapters[last];
   if(next!==stage)setStage(next);
   if(stage===last&&engineOf(spec).demo!==false)demo(clamp((time-c.start)/(c.end-c.start)));
   if(time>=timeline.total){time=timeline.total;mode='live';ended=true;emit('ended');}
  }
  shown+=(target()-shown)*(1-Math.exp(-dt*(mode==='playing'?1.6:7)));
  paint();
 }
 requestAnimationFrame(tick);
}
// Taking control jumps to the last chapter; its scene clock starts there so trips and arrivals play out.
function explore(){if(!started){started=true;ended=true;}mode='live';const last=timeline.chapters.length-1;if(time<timeline.chapters[last].start)time=timeline.chapters[last].start;setStage(last);}
function input(id,value){
 // Touching a control before playing means exploring; during playback it hands control to the viewer.
 if(id==='mass')mass=value;else distance=value;
 touched=true;audioStart();
 explore();paint();
}

window.IntuitionScene={load,seek,play,pause,toggle,chapter,render:t=>{time=t;paint();},labels:()=>lastLabels.slice(),
 getState:()=>({time,mass,distance,stage,mode,ended,started}),
 sound:()=>({on:SOUND.on,state:SOUND.ctx?.state||null,plucked:GUITAR.plucked.slice(),rope:{rate:ROPE.rate,size:+ROPE.size.toFixed(2)}}),
 timeline:()=>timeline&&JSON.parse(JSON.stringify(timeline)),endHint:()=>spec?endHint():'',on:fn=>listeners.add(fn),
 checks:()=>Physics.checksFor(spec?.kind)};
// The size of the modelled effect at the current controls, for render checks: the readout's number unless the engine
// measures it itself (attention's readout is a share, which is not zero when focus is off).
window.IntuitionScene.effect=()=>{const e=engineOf(spec);return e.effect?e.effect(target(),distance):parseFloat($('bend-value').textContent);};
$('play').onclick=toggle;$('poster').onclick=play;
$('reset').onclick=()=>{started=false;play();};
$('sound').onclick=()=>{SOUND.on=!SOUND.on;try{localStorage.setItem('intuition-sound',SOUND.on?'on':'off');}catch{}audioStart();soundButton();paint();};
function soundButton(){const b=$('sound');b.hidden=!sounds(engineOf(spec))&&!spec?.film?.narrated&&!(spec?.narration?.live&&window.IntuitionTalk?.hasKey());b.setAttribute('aria-pressed',String(SOUND.on));b.setAttribute('aria-label',SOUND.on?'Mute the sound':'Turn the sound on');}
$('explore').onclick=()=>{exploreOpen=!document.querySelector('.workspace').classList.contains('exploring');pause();paint();};
// Scrubbing: click or drag anywhere on the bar; playback continues if it was playing.
function scrubTo(clientX){
 const box=$('scrub').getBoundingClientRect(), t=clamp((clientX-box.left-12)/(box.width-24))*timeline.total, n=chapterAt(t);
 started=true;ended=false;restore();time=t;setStage(n);shown=target();if(mode!=='playing')mode='paused';last=0;paint();
}
$('scrub').addEventListener('pointerdown',e=>{if(!spec||e.target.closest('[data-beat]'))return;$('scrub').setPointerCapture(e.pointerId);scrubTo(e.clientX);});
$('scrub').addEventListener('pointermove',e=>{if(e.buttons&&$('scrub').hasPointerCapture(e.pointerId))scrubTo(e.clientX);});
$('scrub').addEventListener('keydown',e=>{if(!spec)return;const step=e.key==='ArrowRight'?5:e.key==='ArrowLeft'?-5:0;if(!step)return;e.preventDefault();e.stopPropagation();const box=$('scrub').getBoundingClientRect();scrubTo(box.left+12+clamp((time+step)/timeline.total)*(box.width-24));});
for(const id of ['mass','distance'])$(id).addEventListener('input',e=>input(id,Number(e.target.value)));
// Page-wide keys belong to the player only while a scene is loaded and the middle of its stage is on screen, and
// never to a field or button.
document.addEventListener('keydown',e=>{
 if(!spec||e.target.closest?.('input,textarea,select,button,a,summary,[contenteditable]')||e.metaKey||e.ctrlKey||e.altKey)return;
 const box=canvas.getBoundingClientRect(), middle=(box.top+box.bottom)/2;if(!box.height||middle<0||middle>innerHeight)return;
 if(e.key===' '){e.preventDefault();toggle();}
 else if(e.key==='ArrowRight'&&started){chapter(stage+1);}
 else if(e.key==='ArrowLeft'&&started){chapter(stage-1);}
});
// Direct play: an engine with touch lets the viewer move parts of the picture itself (pull a string, drag the Sun)
// instead of using sliders, once the guide has played. touch.grab returns a handle when the pointer is on one; move
// (while dragging) and release return new control values, limited to the controls the guide offers.
let grip=null;
const at=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top,b.width,b.height];};
const dragState=()=>({stage,mass:shown,distance,since:0,t:time,target:mass});
// A guide without controls offers nothing to touch either.
const touchOf=()=>spec&&spec.controls!=='none'?engineOf(spec)?.touch:null;
const handleAt=(x,y,w,h)=>{const t=touchOf();return t&&started&&mode==='live'?t.grab(w,h,spec,dragState(),x,y):null;};
function applyTouch(v,instant){
 if(!v)return;const c=spec.controls||'both';
 if(v.mass!==undefined&&c!=='second'){mass=Math.round(clamp(v.mass)*100)/100;if(instant)shown=mass;}
 if(v.distance!==undefined&&c!=='first')distance=Math.round(v.distance*100)/100;
 touched=true;audioStart();ended=true;explore();paint();
}
canvas.addEventListener('pointerdown',e=>{const [x,y,w,h]=at(e), hd=handleAt(x,y,w,h);if(!hd)return;
 grip={hd,x,y,moved:false};try{canvas.setPointerCapture(e.pointerId);}catch(error){}canvas.style.cursor=hd.cursor==='pointer'?'pointer':'grabbing';e.preventDefault();});
canvas.addEventListener('pointermove',e=>{const t=touchOf(), [x,y,w,h]=at(e);
 if(grip&&t){if(Math.hypot(x-grip.x,y-grip.y)>6)grip.moved=true;if(grip.moved&&t.move)applyTouch(t.move(w,h,spec,dragState(),x,y,grip.hd),true);return;}
 const hd=handleAt(x,y,w,h);canvas.style.cursor=hd?hd.cursor||'grab':'';});
const letGo=(e,cancel)=>{const t=touchOf(), g=grip;grip=null;if(!g||!t)return;const [x,y,w,h]=at(e);
 if(t.release)applyTouch(t.release(w,h,spec,dragState(),x,y,g.hd,g.moved||cancel),false);canvas.style.cursor='';};
canvas.addEventListener('pointerup',e=>letGo(e,false));
canvas.addEventListener('pointercancel',e=>letGo(e,true));
// On a phone, a touch that lands on something to drag plays the picture instead of scrolling the page. Things to tap
// (cursor pointer) leave scrolling alone: a tap still works, and a scroll cancels it.
canvas.addEventListener('touchstart',e=>{const p=e.touches[0], b=canvas.getBoundingClientRect(), hd=p&&handleAt(p.clientX-b.left,p.clientY-b.top,b.width,b.height);if(hd&&hd.cursor!=='pointer')e.preventDefault();},{passive:false});
new ResizeObserver(paint).observe(canvas);requestAnimationFrame(tick);
})();
