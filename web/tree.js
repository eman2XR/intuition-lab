/* The learning tree (?view=tree): the owner's knowledge tree (learning.json) drawn as a tree. Mathematics is the roots,
   the fields of physics are the boughs (foundations low, the cosmos high), each idea is a leaf, and buds at the crown
   stand for where it all leads. A leaf fills partway when a guide that teaches it has been watched, and all the way
   once the owner has shown they understand it (the daily round records that in learning.json).
   Watching is remembered on each device (council-watched, kept by app.js); with the GitHub token saved in Talk, a
   watched guide is also sent as a council:watched issue so the lab can plan around it. */
(()=>{
'use strict';
const NS='http://www.w3.org/2000/svg', REPO='eman2XR/intuition-lab';
const BASE={good:1,partial:.5,gap:0,new:0};
const SAY={good:'Understood',partial:'Partly understood',gap:'A gap to fill',new:'Not yet explored'};
const LEAF='M0 0C.24-.34.7-.31 1 0C.7.31.24.34 0 0Z';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const token=()=>{try{return localStorage.getItem('council-github-token')||'';}catch{return '';}};
function node(tag,attrs={},parent){const n=document.createElementNS(NS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);if(parent)parent.appendChild(n);return n;}
function html(tag,props={},...kids){const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n;}

/* Progress sent to the lab. Each watched guide goes once, as an issue the next round reads (lab tree sync). */
const SENT='council-watched-sent', MARK='<!-- council-watched -->';
async function send(ids,titles={}){
 const sent=new Set(read(SENT,[])), list=[...ids].filter(id=>id&&!sent.has(id)&&!/^(example|capture)$/.test(id));
 if(!list.length||!token())return false;
 const title=list.length===1?`Watched: ${titles[list[0]]||list[0]}`.slice(0,120):`Watched ${list.length} guides`;
 try{
  const r=await fetch(`https://api.github.com/repos/${REPO}/issues`,{method:'POST',headers:{Authorization:`Bearer ${token()}`,Accept:'application/vnd.github+json'},
   body:JSON.stringify({title,body:`${MARK}\nguides:\n${list.map(id=>`- ${id}`).join('\n')}\n`,labels:['council:watched']})});
  if(!r.ok)return false;
  write(SENT,[...sent,...list]);return true;
 }catch{return false;}
}
const issueLink=ids=>`https://github.com/${REPO}/issues/new?${new URLSearchParams({title:`Watched ${ids.length} guide${ids.length===1?'':'s'}`,
 body:`${MARK}\nguides:\n${ids.map(id=>`- ${id}`).join('\n')}\n`,labels:'council:watched'})}`;

/* Geometry */
function rng(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const bz=(p,t)=>{const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return [a*p[0][0]+b*p[1][0]+c*p[2][0]+d*p[3][0],a*p[0][1]+b*p[1][1]+c*p[2][1]+d*p[3][1]];};
const bzd=(p,t)=>{const u=1-t,a=3*u*u,b=6*u*t,c=3*t*t;return [a*(p[1][0]-p[0][0])+b*(p[2][0]-p[1][0])+c*(p[3][0]-p[2][0]),a*(p[1][1]-p[0][1])+b*(p[2][1]-p[1][1])+c*(p[3][1]-p[2][1])];};
const f1=v=>v.toFixed(1);
// A filled outline round a curve, tapering from width w0 to w1, with a rounded end.
function taper(p,w0,w1,n=30){
 const L=[],R=[];
 for(let i=0;i<=n;i++){const t=i/n,[x,y]=bz(p,t),[dx,dy]=bzd(p,t),l=Math.hypot(dx,dy)||1,w=(w0+(w1-w0)*Math.pow(t,.8))/2;L.push([x-dy/l*w,y+dx/l*w]);R.push([x+dy/l*w,y-dx/l*w]);}
 const r=w1/2;return 'M'+L.map(q=>q.map(f1).join(' ')).join('L')+`A${f1(r)} ${f1(r)} 0 0 1 `+R.reverse().map(q=>q.map(f1).join(' ')).join('L')+'Z';
}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const at=(o,ang,m)=>[o[0]+Math.cos(ang)*m,o[1]+Math.sin(ang)*m];

// The whole tree for a figure W pixels wide. Angles are screen angles (y down), so "up" is -π/2.
function layout(doc,W){
 const narrow=W<620, rand=rng(11);
 const H=Math.round(narrow?W*1.6:Math.min(W*.74,820));
 const k=narrow?W/390:Math.min(W,1080)/1000;
 const cx=W/2, ground=H*(narrow?.84:.81), top=H*(narrow?.09:.1);
 const leafL=narrow?Math.max(13,16*k):Math.max(16,24*k);
 const out={W,H,narrow,k,leafL,ground,cx,wood:[],curves:[],twigs:[],leaves:[],seeds:[],buds:[],labels:[],branches:[]};
 const trunk=[[cx,ground+2],[cx-9*k,ground-(ground-top)*.38],[cx+11*k,ground-(ground-top)*.72],[cx+2*k,top+34*k]];
 const trunkW=t=>(narrow?18:24)*k*(1-t)+4*k*t;
 out.wood.push(taper(trunk,trunkW(0),trunkW(1)));out.curves.push({p:trunk,w:trunkW(0)});
 // Root flare where the trunk meets the ground.
 for(const s of [-1,1])out.wood.push(taper([[cx+s*3*k,ground-9*k],[cx+s*8*k,ground-2*k],[cx+s*14*k,ground+1],[cx+s*21*k,ground+3]],9*k,2.5*k,10));
 const boughs=doc.branches.filter(b=>b.place!=='roots');
 boughs.forEach((b,i)=>{
  const s=i%2?1:-1, n=b.nodes.length, f=i/Math.max(1,boughs.length-1), t=.17+.6*f, base=bz(trunk,t);
  const up=(narrow?20+36*f:10+44*f)*Math.PI/180, L=(narrow?W*.37:W*.3)*(.74+.3*Math.min(1,n/12))*(1-.16*f);
  const dir=(ang,m)=>[s*Math.cos(ang)*m,-Math.sin(ang)*m];
  const P0=[base[0]+s*trunkW(t)*.25,base[1]], P=[P0,add(P0,dir(up*.45,L*.36)),add(P0,dir(up*.95,L*.72)),add(P0,dir(up*1.12,L))];
  out.wood.push(taper(P,trunkW(t)*.62,2*k,26));out.curves.push({p:P,w:trunkW(t)*.62});
  const branch={id:b.id,side:s,tip:P[3],leaves:[]};out.branches.push(branch);
  // Twigs along the outer part of the bough, alternately above and below it; the last continues from the tip.
  const m=Math.max(1,Math.ceil(n/3)), per=[];for(let j=0;j<m;j++)per.push(Math.floor(n/m)+(j<n%m?1:0));
  let q0=0;
  for(let j=0;j<m;j++){
   const u=j===m-1?1:.26+.7*(j+1)/m, p=bz(P,u), d=bzd(P,u), th=Math.atan2(d[1],d[0]);
   const side=j===m-1?0:(j%2?1:-1), ta=th+(side<0?-s*.62:side>0?s*.5:0)+(rand()-.5)*.12;
   const TL=Math.min(L*.3,(narrow?42:62)*k)*(j===m-1?.8:1)*(1-.15*j/m);
   const tw=[p,at(p,ta,TL*.35),at(p,ta+s*.06,TL*.7),at(p,ta+s*.1,TL)];
   out.twigs.push(tw);
   const c=per[j];
   for(let q=0;q<c;q++){
    const v=c===1?1:.32+.68*q/(c-1), a=bz(tw,v), td=bzd(tw,v), tt=Math.atan2(td[1],td[0]);
    let ang=q===c-1?tt:tt+(q%2?.78:-.78);
    // Leaves turn toward the light: anything pointing down is turned up a little.
    if(Math.sin(ang)>.35)ang-=Math.sign(Math.cos(ang)||1)*.5;
    const leaf={node:b.nodes[q0+q],branch:b,anchor:a,ang,x:0,y:0};
    leaf.x=a[0]+Math.cos(ang)*leafL*.15;leaf.y=a[1]+Math.sin(ang)*leafL*.15;
    out.leaves.push(leaf);branch.leaves.push(leaf);
   }
   q0+=c;
  }
  out.labels.push({text:narrow?b.short||b.title:b.title,branch});
 });
 // Leaves gently pushed apart so none hides another, each staying near its twig.
 const L=out.leaves, cen=l=>[l.x+Math.cos(l.ang)*leafL*.5,l.y+Math.sin(l.ang)*leafL*.5];
 for(let it=0;it<60;it++){
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){
   const a=cen(L[i]),b=cen(L[j]),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.01,min=leafL*.82;
   if(d<min){const push=(min-d)/2/d;L[i].x-=dx*push;L[i].y-=dy*push;L[j].x+=dx*push;L[j].y+=dy*push;}
  }
  for(const l of L){const dx=l.x-l.anchor[0],dy=l.y-l.anchor[1],d=Math.hypot(dx,dy),max=leafL*.75;if(d>max){l.x=l.anchor[0]+dx/d*max;l.y=l.anchor[1]+dy/d*max;}
   const c=cen(l);if(c[0]<leafL*.6)l.x+=leafL*.6-c[0];if(c[0]>W-leafL*.6)l.x-=c[0]-(W-leafL*.6);}
 }
 // Roots: mathematics, with each idea a seed on a rootlet.
 const math=doc.branches.find(b=>b.place==='roots');
 if(math){
  const n=math.nodes.length, strands=[[-1,.42],[-1,.12],[1,.12],[1,.42]], depth=H-ground;
  const per=[];for(let j=0;j<4;j++)per.push(Math.floor(n/4)+(j<n%4?1:0));
  let q0=0;const rootR=Math.max(5,leafL*.33);
  strands.forEach(([s,lift],j)=>{
   const reach=(narrow?W*.36:Math.min(W*.3,360))*(1-lift*.4), R0=[cx+s*6*k,ground+4*k];
   const R=[R0,[cx+s*reach*.3,ground+depth*(.36-lift*.25)],[cx+s*reach*.7,ground+depth*(.5-lift*.3)],[cx+s*reach,ground+depth*(.62-lift*.4)]];
   out.wood.push(taper(R,(narrow?6:8)*k*(1-lift*.3),1.3*k,20));
   for(let q=0;q<per[j];q++){
    const v=per[j]===1?.86:.5+.4*q/(per[j]-1), p=bz(R,v), off=(q%2?1:-1)*rootR*1.7;
    const sp=[p[0],p[1]+Math.abs(off)+rootR*.4];
    out.twigs.push([p,[p[0],p[1]+rootR*.6],[sp[0],sp[1]-rootR*1.2],[sp[0],sp[1]-rootR]]);
    out.seeds.push({node:math.nodes[q0+q],branch:math,x:sp[0],y:sp[1],r:rootR});
   }
   q0+=per[j];
  });
  out.labels.push({text:narrow?math.short||math.title:math.title,roots:true});
 }
 // Buds at the crown: where it leads.
 const crown=doc.crown||[], tipT=trunk[3];
 crown.forEach((name,i)=>{
  const a=-Math.PI/2+(i-(crown.length-1)/2)*.42, p=at([tipT[0],tipT[1]+6*k],a,(narrow?20:26)*k);
  out.twigs.push([[tipT[0],tipT[1]+6*k],at([tipT[0],tipT[1]+6*k],a,8*k),at([tipT[0],tipT[1]+6*k],a,14*k),p]);
  out.buds.push({name,x:p[0],y:p[1],ang:a,size:leafL*.8});
 });
 out.crownTip=[tipT[0],tipT[1]-(narrow?26:34)*k];
 // Keep the whole crown inside the picture: if anything reaches above the top, the picture grows taller.
 const ys=[...out.leaves.map(l=>Math.min(l.y,l.y+Math.sin(l.ang)*leafL)-leafL*.4),...out.twigs.map(t=>Math.min(t[0][1],t[3][1])),...out.buds.map(b=>b.y-b.size),out.crownTip[1]-16];
 out.dy=Math.max(0,(narrow?10:14)-Math.min(...ys));out.H+=out.dy;
 return out;
}

/* Fill: how far a leaf has filled. Watching a guide that teaches it fills it partway; only understanding shown fills
   it completely, as the owner's profile asks (familiarity is not mastery). */
function fillOf(n,seen){return n.level==='good'?1:Math.min(.85,BASE[n.level]+(n.guides.some(g=>seen.has(g))?.35:0));}
function statusOf(n,seen){const w=n.guides.some(g=>seen.has(g));return SAY[n.level]+(w&&n.level!=='good'?' · watched':'');}

let doc=null, titles={}, seen=new Set(), drawnW=0, tipFor=null;
function render(){
 const fig=$('tree-figure');if(!fig||!doc)return;
 const W=Math.round(Math.min(fig.clientWidth||900,1100));if(W===drawnW)return;drawnW=W;
 const lay=layout(doc,W), s=$('tree-svg');
 s.replaceChildren();s.setAttribute('viewBox',`0 0 ${W} ${lay.H}`);s.setAttribute('width',W);s.setAttribute('height',lay.H);
 const defs=node('defs',{},s);
 node('path',{d:LEAF},node('clipPath',{id:'tree-leaf-clip',clipPathUnits:'userSpaceOnUse'},defs));
 node('circle',{cx:0,cy:0,r:1},node('clipPath',{id:'tree-seed-clip',clipPathUnits:'userSpaceOnUse'},defs));
 const bark=node('linearGradient',{id:'tree-bark',x1:0,y1:0,x2:0,y2:1},defs);
 node('stop',{offset:0,'stop-color':'#a08f7e'},bark);node('stop',{offset:1,'stop-color':'#7c6957'},bark);
 const soil=node('radialGradient',{id:'tree-soil',cx:.5,cy:0,r:.62},defs);
 node('stop',{offset:0,'stop-color':'#efe7d8'},soil);node('stop',{offset:.7,'stop-color':'#f6f1e8'},soil);node('stop',{offset:1,'stop-color':'#f6f1e8','stop-opacity':0},soil);
 const blur=node('filter',{id:'tree-soft',x:'-20%',y:'-20%',width:'140%',height:'140%'},defs);node('feGaussianBlur',{stdDeviation:f1(lay.leafL*.45)},blur);
 const all=node('g',{transform:`translate(0 ${f1(lay.dy)})`},s);
 // Soil under the tree, fading out to the sides, and a soft line of ground.
 const gy=lay.ground+3, spread=Math.min(W/2,lay.narrow?W*.5:W*.42);
 const ry=lay.H-lay.dy-gy+6;node('path',{class:'soil',d:`M${f1(lay.cx-spread)} ${f1(gy+2)}Q${f1(lay.cx)} ${f1(gy-8*lay.k)} ${f1(lay.cx+spread)} ${f1(gy+2)}A${f1(spread)} ${f1(ry)} 0 0 1 ${f1(lay.cx-spread)} ${f1(gy+2)}Z`,fill:'url(#tree-soil)'},all);
 node('path',{class:'ground',d:`M${f1(lay.cx-spread)} ${f1(gy+2)}Q${f1(lay.cx)} ${f1(gy-8*lay.k)} ${f1(lay.cx+spread)} ${f1(gy+2)}`},all);
 // A faint canopy behind each bough's leaves, greener as more of that branch is understood.
 const canopy=node('g',{class:'canopy',filter:'url(#tree-soft)'},all);
 for(const b of lay.branches){const fs=b.leaves.map(l=>fillOf(l.node,seen)), avg=fs.reduce((a,v)=>a+v,0)/Math.max(1,fs.length);
  const cg=node('g',{opacity:(.14+.26*avg).toFixed(3)},canopy);
  for(const l of b.leaves)node('circle',{cx:f1(l.x+Math.cos(l.ang)*lay.leafL*.45),cy:f1(l.y+Math.sin(l.ang)*lay.leafL*.45),r:f1(lay.leafL*1.05)},cg);}
 const wood=node('g',{class:'wood',fill:'url(#tree-bark)'},all);for(const d of lay.wood)node('path',{d},wood);
 const twigs=node('g',{class:'twigs'},all);
 for(const t of lay.twigs)node('path',{d:`M${t[0].map(f1).join(' ')}C${t[1].map(f1).join(' ')} ${t[2].map(f1).join(' ')} ${t[3].map(f1).join(' ')}`,'stroke-width':f1(Math.max(1.1,1.5*lay.k))},twigs);
 const prev=read('council-tree-seen',null), now={}, grow=[];
 const next=doc.next?.concept;
 const leaves=node('g',{class:'leaves'},all);
 const petioles=node('g',{class:'petioles'},leaves);
 lay.leaves.forEach((l,i)=>{
  const n=l.node,f=fillOf(n,seen);now[n.id]=f;
  node('line',{x1:f1(l.anchor[0]),y1:f1(l.anchor[1]),x2:f1(l.x),y2:f1(l.y)},petioles);
  if(n.id===next){const c=[l.x+Math.cos(l.ang)*lay.leafL*.5,l.y+Math.sin(l.ang)*lay.leafL*.5];node('circle',{class:'next-halo',cx:f1(c[0]),cy:f1(c[1]),r:f1(lay.leafL*.95)},leaves);}
  const g=node('g',{class:`leaf ${n.level}${f>=1?' full':''}`,transform:`translate(${f1(l.x)} ${f1(l.y)}) rotate(${f1(l.ang*180/Math.PI)}) scale(${f1(lay.leafL)})`,
   tabindex:0,role:'button','aria-label':`${n.title}: ${statusOf(n,seen)}`,'data-id':n.id},leaves);
  node('path',{d:LEAF,class:'leaf-bg'},g);
  const from=prev?(prev[n.id]??0):0, r=node('rect',{x:0,y:-.4,height:.8,width:reduce?f:from,class:'leaf-fill','clip-path':'url(#tree-leaf-clip)'},g);
  node('path',{d:'M.04 0L.88 0',class:'leaf-rib','vector-effect':'non-scaling-stroke'},g);
  node('path',{d:LEAF,class:'leaf-line','vector-effect':'non-scaling-stroke'},g);
  if(!reduce&&from!==f)grow.push({el:r,from,to:f,delay:prev?120:i*14,attr:'width'});
  hook(g,n,l.branch);
 });
 const seeds=node('g',{class:'leaves seeds'},all);
 lay.seeds.forEach((d,i)=>{
  const n=d.node,f=fillOf(n,seen);now[n.id]=f;
  if(n.id===next)node('circle',{class:'next-halo',cx:f1(d.x),cy:f1(d.y),r:f1(d.r*2.1)},seeds);
  const g=node('g',{class:`leaf seed ${n.level}${f>=1?' full':''}`,transform:`translate(${f1(d.x)} ${f1(d.y)}) scale(${f1(d.r)})`,tabindex:0,role:'button','aria-label':`${n.title}: ${statusOf(n,seen)}`,'data-id':n.id},seeds);
  node('circle',{r:1,class:'leaf-bg'},g);
  const from=prev?(prev[n.id]??0):0, r=node('rect',{x:-1,width:2,y:reduce?1-2*f:1-2*from,height:reduce?2*f:2*from,class:'leaf-fill','clip-path':'url(#tree-seed-clip)'},g);
  node('circle',{r:1,class:'leaf-line','vector-effect':'non-scaling-stroke'},g);
  if(!reduce&&from!==f)grow.push({el:r,from,to:f,delay:prev?120:(lay.leaves.length+i)*14,attr:'seed'});
  hook(g,n,d.branch);
 });
 const buds=node('g',{class:'buds'},all);
 for(const b of lay.buds){const g=node('g',{class:'bud',transform:`translate(${f1(b.x)} ${f1(b.y)}) rotate(${f1(b.ang*180/Math.PI+90)}) scale(${f1(b.size)})`,tabindex:0,role:'button','aria-label':`${b.name}: where this leads`},buds);
  node('path',{d:'M0 0C-.38-.28-.34-.78 0-1C.34-.78.38-.28 0 0Z','vector-effect':'non-scaling-stroke'},g);hookBud(g,b.name);}
 placeLabels(all,lay);
 write('council-tree-seen',now);
 if(grow.length)animate(grow);
}

// Branch names beyond the outermost leaves of each bough, kept inside the picture and off the leaves; on a phone a
// name that cannot find room is left to the list below.
function placeLabels(s,lay){
 const g=node('g',{class:'labels'},s), size=lay.narrow?10:12, boxes=[];
 const leafBoxes=[...lay.leaves.map(l=>{const c=[l.x+Math.cos(l.ang)*lay.leafL*.5,l.y+Math.sin(l.ang)*lay.leafL*.5],r=lay.leafL*.5;return [c[0]-r,c[1]-r*.6,c[0]+r,c[1]+r*.6];}),
  ...lay.seeds.map(d=>[d.x-d.r,d.y-d.r,d.x+d.r,d.y+d.r]),...lay.buds.map(b=>[b.x-b.size*.6,b.y-b.size*.9,b.x+b.size*.6,b.y+b.size*.6]),
  ...lay.curves.flatMap(c=>Array.from({length:24},(_,i)=>{const [x,y]=bz(c.p,i/23),r=Math.max(3,c.w*(1-i/23*.85)/2+2);return [x-r,y-r,x+r,y+r];}))];
 const hit=b=>[...leafBoxes,...boxes].some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
 const widthOf=t=>t.length*size*.62+size*1.2;
 for(const lab of lay.labels){
  const w=widthOf(lab.text), h=size*1.4, tries=[];
  if(lab.roots){const y=lay.H-lay.dy-size*1.2;tries.push([lay.cx-w/2,y-h]);tries.push([8,y-h]);}
  else{const L=lab.branch.leaves, s=lab.branch.side, ext=s>0?Math.max(...L.map(l=>l.x+lay.leafL)):Math.min(...L.map(l=>l.x-lay.leafL)), tip=lab.branch.tip;
   const ys=L.map(l=>l.y), mid=(Math.min(...ys)+Math.max(...ys))/2;
   for(const y of [tip[1]-h/2,mid-h/2,Math.min(...ys)-h-4,Math.max(...ys)+6]){const x=s>0?ext+6:ext-6-w;tries.push([Math.max(6,Math.min(lay.W-6-w,x)),y]);}
   tries.push([Math.max(6,Math.min(lay.W-6-w,tip[0]-w/2)),Math.min(...ys)-h-8]);
   const xs=L.map(l=>l.x), lo=Math.max(...ys)+lay.leafL*.6, hi=Math.min(...ys)-h-lay.leafL*.5;
   for(const y of [lo,hi,lo+h*.6,hi-h*.6])for(const x of [s>0?Math.max(...xs)-w:Math.min(...xs),(Math.min(...xs)+Math.max(...xs)-w)/2,s>0?lay.W-6-w:6])tries.push([Math.max(6,Math.min(lay.W-6-w,x)),y]);}
  const spot=tries.find(([x,y])=>!hit([x,y,x+w,y+h])&&y+lay.dy>4)||(lay.narrow?null:tries[0]);
  if(!spot)continue;
  boxes.push([spot[0],spot[1],spot[0]+w,spot[1]+h]);
  const t=node('text',{x:f1(spot[0]+size*.6),y:f1(spot[1]+h*.72),'font-size':size,class:lab.roots?'label roots':'label'},g);t.textContent=lab.text;
  if(lab.branch)t.dataset.branch=lab.branch.id;
 }
 if(lay.buds.length){const w=widthOf('Where it leads'),h=size*1.4,c=lay.crownTip;
  const spot=[[c[0]-w/2,c[1]-h],[c[0]-w/2,c[1]-h*2],[c[0]+lay.leafL,c[1]-h/2],[c[0]-lay.leafL-w,c[1]-h/2],[c[0]-w/2,c[1]-h*3],[c[0]+lay.leafL*.4,c[1]-h*1.6],[c[0]-lay.leafL*.4-w,c[1]-h*1.6]].find(([x,y])=>!hit([x,y,x+w,y+h])&&y+lay.dy>2);
  if(spot){const t=node('text',{x:f1(spot[0]+w/2),y:f1(spot[1]+h*.72),'font-size':size-1,class:'label crown','text-anchor':'middle'},g);t.textContent='Where it leads';}}
}

function animate(list){
 const t0=performance.now(), ease=x=>1-Math.pow(1-x,3);
 const step=now=>{let busy=false;
  for(const a of list){const x=Math.min(1,Math.max(0,(now-t0-a.delay)/1100));if(x<1)busy=true;const v=a.from+(a.to-a.from)*ease(x);
   if(a.attr==='width')a.el.setAttribute('width',v.toFixed(3));else{a.el.setAttribute('y',(1-2*v).toFixed(3));a.el.setAttribute('height',(2*v).toFixed(3));}}
  if(busy)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}

/* A small card for the leaf under the pointer or finger: the idea, how far it has come, and the guides that teach it. */
function tipCard(target,content){
 const tip=$('tree-tip'), fig=$('tree-figure');if(!tip||!fig)return;
 tip.replaceChildren(...content);tip.hidden=false;
 const a=target.getBoundingClientRect(), b=fig.getBoundingClientRect();
 const x=a.left+a.width/2-b.left, y=a.top-b.top;
 tip.style.left=`${Math.max(8,Math.min(b.width-tip.offsetWidth-8,x-tip.offsetWidth/2))}px`;
 tip.style.top=`${y-tip.offsetHeight-10<0?y+a.height+10:y-tip.offsetHeight-10}px`;
 tipFor=target;
}
function hideTip(){const tip=$('tree-tip');if(tip)tip.hidden=true;tipFor=null;}
function guideLinks(n){return n.guides.filter(g=>titles[g]).map(g=>html('a',{href:`?guide=${encodeURIComponent(g)}`,textContent:titles[g]+(seen.has(g)?' ✓':'')}));}
function leafCard(n,b){
 const links=guideLinks(n), next=doc.next?.concept===n.id;
 return [html('p',{className:'tip-branch',textContent:b.title}),html('p',{className:'tip-title',textContent:n.title}),
  html('p',{className:'tip-status',textContent:statusOf(n,seen)+(next?' · next up':'')}),
  ...(n.question&&!n.guides.length?[html('p',{className:'tip-hook',textContent:n.question})]:[]),
  ...(links.length?[html('p',{className:'tip-guides'},'Taught in ',...links.flatMap((a,i)=>i?[', ',a]:[a]))]:[html('p',{className:'tip-guides muted',textContent:next?'The next investigation aims here.':'No guide yet.'})])];
}
function hook(g,n,b){
 const show=()=>tipCard(g,leafCard(n,b));
 g.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show();});
 g.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setTimeout(()=>{if(tipFor===g&&!$('tree-tip').matches(':hover'))hideTip();},250);});
 g.addEventListener('focus',show);g.addEventListener('blur',()=>setTimeout(()=>{if(tipFor===g&&!$('tree-tip').contains(document.activeElement))hideTip();},150));
 g.addEventListener('click',e=>{e.stopPropagation();tipFor===g&&e.pointerType!=='mouse'?hideTip():show();});
 g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}else if(e.key==='Escape')hideTip();});
}
function hookBud(g,name){
 const show=()=>tipCard(g,[html('p',{className:'tip-branch',textContent:'Where it leads'}),html('p',{className:'tip-title',textContent:name}),html('p',{className:'tip-status',textContent:'The long-term goal, once the branches below it have grown.'})]);
 g.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show();});g.addEventListener('pointerleave',()=>setTimeout(()=>{if(tipFor===g)hideTip();},250));
 g.addEventListener('focus',show);g.addEventListener('blur',hideTip);g.addEventListener('click',e=>{e.stopPropagation();show();});
}

/* Beyond the tree: the owner's other interests (consciousness, AI, fun why questions), each a small plant whose leaves
   are its guides, filled once watched, with a bud for the question waiting next. */
function plant(theme,next){
 const s=node('svg',{viewBox:'0 0 140 100',width:140,height:100,'aria-hidden':'true',class:'plant'});
 const id='p'+theme.id;node('path',{d:LEAF},node('clipPath',{id:`${id}-clip`,clipPathUnits:'userSpaceOnUse'},node('defs',{},s)));
 node('path',{class:'plant-soil',d:'M28 92Q70 84 112 92Z'},s);
 const guides=(theme.guides||[]).filter(g=>titles[g]).slice(0,12), n=guides.length, top=n?Math.max(24,82-n*6):62;
 const stem=[[70,91],[66,75],[75,top+18],[71,top]];
 node('path',{class:'plant-stem',d:`M${stem[0].join(' ')}C${stem[1].join(' ')} ${stem[2].join(' ')} ${stem[3].join(' ')}`},s);
 guides.forEach((g,i)=>{const u=.22+.72*(n===1?.5:i/(n-1)), [x,y]=bz(stem,u), side=i%2?1:-1, ang=-Math.PI/2+side*(1.05-.35*u), f=seen.has(g)?1:0;
  const lg=node('g',{class:`leaf${f?' full':''}`,transform:`translate(${f1(x)} ${f1(y)}) rotate(${f1(ang*180/Math.PI)}) scale(15)`},s);
  node('path',{d:LEAF,class:'leaf-bg'},lg);node('rect',{x:0,y:-.4,width:f,height:.8,class:'leaf-fill','clip-path':`url(#${id}-clip)`},lg);
  node('path',{d:LEAF,class:'leaf-line','vector-effect':'non-scaling-stroke'},lg);
  node('title',{},lg).textContent=titles[g];});
 if((theme.questions||[]).length){if(next)node('circle',{class:'next-halo',cx:stem[3][0],cy:stem[3][1]-6,r:11},s);
  node('path',{class:'bud-shape',transform:`translate(${stem[3][0]} ${stem[3][1]}) scale(11)`,d:'M0 0C-.38-.28-.34-.78 0-1C.34-.78.38-.28 0 0Z','vector-effect':'non-scaling-stroke'},s);}
 return s;
}
function beyond(){
 const box=$('tree-beyond'), themes=doc.beyond||[];if(!box)return;box.hidden=!themes.length;if(!themes.length)return;
 box.replaceChildren(html('div',{className:'section-head'},html('h2',{textContent:'Beyond the tree'}),html('span',{className:'muted',textContent:'Other things worth wondering about'})),
  html('div',{className:'beyond-row'},...themes.map(t=>{
   const next=doc.next?.kind==='beyond'&&doc.next.theme===t.id, guides=(t.guides||[]).filter(g=>titles[g]), q=(t.questions||[])[0];
   const links=guides.map(g=>html('a',{href:`?guide=${encodeURIComponent(g)}`,textContent:titles[g]}));
   return html('section',{className:'beyond-card'+(next?' is-next':'')},plant(t,next),
    html('h3',{textContent:t.title}),
    html('p',{className:'state',textContent:guides.length?`${guides.length} guide${guides.length===1?'':'s'}, ${guides.filter(g=>seen.has(g)).length} watched`:'No guides yet'}),
    ...(links.length?[html('p',{className:'guides'},...links.flatMap((a,i)=>i?[' · ',a]:[a]))]:[]),
    ...(q?[html('p',{className:'waiting'},html('span',{className:'label small',textContent:next?'Next up':'Waiting'}),' ',q)]:[]));
  })));
}

/* The text around the picture: a summary, what comes next, the legend and every branch as a list. */
function mini(f,level){
 const s=node('svg',{viewBox:'-.08 -.4 1.16 .8',width:22,height:15,'aria-hidden':'true',class:`mini leaf ${level}${f>=1?' full':''}`});
 const id='m'+Math.random().toString(36).slice(2,8);node('path',{d:LEAF},node('clipPath',{id},s));
 node('path',{d:LEAF,class:'leaf-bg'},s);node('rect',{x:0,y:-.4,width:f,height:.8,class:'leaf-fill','clip-path':`url(#${id})`},s);node('path',{d:LEAF,class:'leaf-line','vector-effect':'non-scaling-stroke'},s);
 return s;
}
function text(){
 const all=doc.branches.flatMap(b=>b.nodes), fills=all.map(n=>fillOf(n,seen));
 const good=all.filter(n=>n.level==='good').length, gaps=all.filter(n=>n.level==='gap').length, part=fills.filter(f=>f>0&&f<1).length;
 $('tree-goal').textContent=doc.goal||'';
 $('tree-stats').textContent=`${good} of ${all.length} ideas understood, ${part} partly, ${gaps} gap${gaps===1?'':'s'} to fill.`;
 const nx=doc.next, target=nx?.concept&&all.find(n=>n.id===nx.concept), branch=target&&doc.branches.find(b=>b.nodes.includes(target));
 const every=doc.mix_every||3, word=n=>['one','two','three','four','five','six'][n-1]||String(n), mix=`${word(every-1).replace(/^./,c=>c.toUpperCase())} guides in every ${word(every)} grow the tree, and one goes beyond it.`;
 $('tree-next').replaceChildren(html('p',{className:'label small',textContent:'Next investigation'}),
  html('p',{className:'next-what',textContent:nx?.kind==='beyond'||nx?.kind==='ask'?(nx.question||nx.title):nx?.kind==='unrelated'?'Something unrelated, to mix things up':target?(target.question||target.title):'Chosen at the next daily round'}),
  html('p',{className:'fine',textContent:nx?.kind==='ask'?`Your question, first in line. ${mix}`:nx?.kind==='beyond'?`Beyond the tree: ${nx.title.toLowerCase()}. ${mix}`:nx?.kind==='unrelated'?'The last few guides all grew the tree.':target?`${target.title}: ${SAY[target.level].toLowerCase()} in ${branch.title.toLowerCase()}. ${target.bigger?target.bigger+' ':''}${mix}`:''}));
 beyond();
 $('tree-legend').replaceChildren(...[[0,'new','Not yet explored'],[0,'gap','A gap to fill'],[.5,'partial','Partly understood, or watched'],[1,'good','Understood']]
  .map(([f,l,t])=>html('span',{className:'key'},mini(f,l),t)),
  html('p',{className:'fine',textContent:'A leaf fills partway when you watch a guide about it, and all the way once you’ve shown you understand it, for example by explaining it in Talk.'}));
 $('tree-branches').replaceChildren(...doc.branches.map(b=>{
  const f=b.nodes.map(n=>fillOf(n,seen)), avg=f.reduce((a,v)=>a+v,0)/f.length;
  const bar=html('span',{className:'branch-bar'},html('i'));bar.firstChild.style.width=`${Math.round(avg*100)}%`;
  return html('section',{className:'branch-card',id:`branch-${b.id}`},
   html('header',{},html('h3',{textContent:b.title}),html('span',{className:'muted',textContent:`${b.nodes.filter(n=>n.level==='good').length}/${b.nodes.length}`}),bar),
   html('ul',{},...b.nodes.map((n,i)=>{const links=guideLinks(n);
    return html('li',{className:doc.next?.concept===n.id?'is-next':''},mini(f[i],n.level),
     html('span',{className:'concept'},html('span',{className:'name',textContent:n.title}),html('span',{className:'state',textContent:statusOf(n,seen)+(doc.next?.concept===n.id?' · next up':'')}),
      ...(links.length?[html('span',{className:'guides'},...links.flatMap((a,j)=>j?[' · ',a]:[a]))]:[])));})));
 }));
 // What this device has watched that the lab has not heard about yet.
 const known=new Set((doc.watched||[]).map(w=>w.guide)), sent=new Set(read(SENT,[])), local=[...seen].filter(id=>titles[id]&&!known.has(id)&&!sent.has(id));
 const sync=$('tree-sync');
 if(local.length&&token())send(local,titles).then(ok=>{sync.textContent=ok?'What you watched on this device was sent to the lab.':'';});
 else if(local.length)sync.replaceChildren(`${local.length} guide${local.length===1?'':'s'} watched on this device ${local.length===1?'is':'are'} not known to the lab yet. `,
  html('a',{href:issueLink(local),target:'_blank',rel:'noopener noreferrer',textContent:'Send them'}),' (opens a GitHub issue).');
 else sync.textContent='';
}

async function show(){
 document.title='Learning tree — Intuition Lab';
 try{
  const [d,idx]=await Promise.all([fetch('learning.json',{cache:'no-store'}).then(r=>r.json()),fetch('published/index.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[])]);
  doc=d;for(const e of idx)if(!e.archived)titles[e.id]=e.title||e.question;
 }catch{$('tree-stats').textContent='The learning tree could not be loaded.';return;}
 seen=new Set([...read('council-watched',[]),...(doc.watched||[]).map(w=>w.guide)]);
 // Guides that are no longer listed do not count.
 for(const b of doc.branches)for(const n of b.nodes)n.guides=n.guides||[];
 text();render();
 addEventListener('resize',()=>{clearTimeout(show.t);show.t=setTimeout(()=>{hideTip();render();},150);});
 document.addEventListener('click',e=>{if(!$('tree-tip').contains(e.target))hideTip();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();});
}

window.CouncilTree={show,send};
})();
