const $=id=>document.getElementById(id);
const put=(id,text)=>{const node=$(id);if(node)node.textContent=text??'';};
const el=(tag,props={},...children)=>{const node=Object.assign(document.createElement(tag),props);node.append(...children);return node;};
const TOPICS={'recoil':'Motion','amplitudes':'Quanta','oildrop':'Fields and light','gravity-clocks':'Gravity and time','light-bending':'Gravity and light','spacetime':'Space and time','twin-trip':'Space and time','interference':'Waves','standing-waves':'Waves','two-slit-particles':'Quanta','tunneling':'Quanta','wave-packet':'Quanta','quantum-well':'Quanta','falling-time':'Gravity and time','diffraction':'Waves','spacetime-paths':'Space and time','light-clock':'Space and time','river':'Black holes','fall-views':'Gravity and time','tides':'Curved spacetime','lift':'Gravity and time','moon-tides':'Gravity and time','attention':'How AI reads','speed-limit':'Space and time','birthdays':'Chance and evidence','sky-colour':'Light and colour','night-sky':'The universe','simultaneity':'Space and time','eratosthenes':'The universe','seasons':'The universe','monty-hall':'Chance and evidence','simpson':'Chance and evidence','doppler':'Waves','radio':'Waves','moon-phases':'The universe','expansion':'The universe','expansion-film':'The universe','arrow-of-time':'Heat and time','flame':'Heat and flow','holography':'Black holes','holography-gl':'Black holes','qft':'Quanta','atoms':'Matter','nuclear':'Matter','quarks':'Matter','learn':'How AI learns','confine':'Matter','massgap':'Matter','pci':'The mind','iit':'The mind','fieldnews':'Fields and light','mag':'Fields and light','photon':'Light and colour','duality':'Quanta','cat':'Curiosities','energy':'Motion and energy','heat':'Heat and flow','mind':'The mind','quantum-gravity':'The universe'};
/* AGENT-ENGINES: app-topics. Home-page category labels for engines the daily run builds from a research brief are
   spliced in below this line (lab/build_engine.py) as TOPICS['<kind>']='<category>'; statements. */
// The accuracy reviewer checks physics for physics guides and the mathematics for the others.
const REVIEWED={'attention':'accuracy','iit':'accuracy','birthdays':'maths'};
const STATUS={planning:'Choosing a question',running:'Investigating now',reviewed:'Passed review',needs_review:'Draft, not published',failed:'Attempt stopped',interrupted:'Run interrupted',idle:'Resting'};
const STEPS=['Question','Research','Design','Write','Render','Review','Publish'];
const REPO='eman2XR/intuition-lab', OWNER=REPO.split('/')[0];
// The renderer (lab/render.py) opens ?guide=capture and draws its own scene over the hand-written example.
const EXAMPLES=['example','capture'];
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const params=new URLSearchParams(location.search), requestedGuide=params.get('guide'), requestedDraft=params.get('draft'), requestedAt=parseFloat(params.get('at'));
const VIEW=requestedGuide||requestedDraft?'article':params.get('view')==='tree'?'tree':params.get('view')==='track'?'track':'home';
let current=null, entries=[], drafts=[], example=null;
const records=new Map(), loading=new Map(), thumbs=new Set();
document.body.dataset.view=VIEW;

function norm(s){return (s||'').toLowerCase().replace(/\W+/g,'');}
// Existing home cards retain home:true. New records stay in the track until the owner features them.
let trackPublished=[];
function splitPublished(list){
 const home=[], track=[];
 for(const guide of list)(guide.home===true||guide.featured?home:track).push(guide);
 return {home,track};
}
function publishedGuides(){return entries.concat(trackPublished);}
function trackGuides(){
 const published=new Set(publishedGuides().map(e=>e.id));
 return trackPublished.filter(e=>!e.archived).concat(drafts.filter(d=>!published.has(d.id)));
}
const rankOf=e=>Math.max(new Date(e.created||0).getTime()||0,new Date(e.featured||0).getTime()||0);
function newestFirst(a,b){return rankOf(b)-rankOf(a);}
const featuredLead=e=>!!e?.featured&&new Date(e.featured).getTime()>new Date(e.created).getTime();
function issueURL(label,title,body){return `https://github.com/${REPO}/issues/new?${new URLSearchParams({title,body,labels:label})}`;}
function safeURL(url){try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}}
function topicOf(data){return TOPICS[data?.scene?.kind]||TOPICS[data?.kind]||TOPICS[data?.topic]||TOPICS['light-bending'];}
function day(iso,opts={month:'short',day:'numeric'}){const d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString(undefined,opts);}

// The owner's devices: the ones where a GitHub token is saved in Settings. Only they see the learning track.
const ownerDevice=(()=>{try{return !!localStorage.getItem('intuition-github-token');}catch{return false;}})();
const watched=(()=>{try{return new Set(JSON.parse(localStorage.getItem('intuition-watched')||'[]'));}catch{return new Set();}})();
function markWatched(id){if(!id||watched.has(id))return;watched.add(id);try{localStorage.setItem('intuition-watched',JSON.stringify([...watched]));}catch{}renderCards();
 // With the GitHub token saved in Talk, the lab also hears about it, for the learning tree.
 if(!EXAMPLES.includes(id))window.IntuitionTree?.send([id],{[id]:current?.question||current?.title}).catch(()=>{});}
IntuitionScene.on(type=>{
 if(type==='ended'){markWatched(current?.id);keepMoment();}
});

// Text with the scene's links, if any, turned into safe links on their first mention.
function linked(text,links=[]){
 const parts=[text];
 for(const {text:words,url} of links||[]){const href=safeURL(url);if(!href||!words)continue;
  const i=parts.findIndex(p=>typeof p==='string'&&p.includes(words));if(i<0)continue;const at=parts[i].indexOf(words);
  parts.splice(i,1,parts[i].slice(0,at),el('a',{href,target:'_blank',rel:'noopener noreferrer',textContent:words}),parts[i].slice(at+words.length));}
 return parts.filter(p=>p!=='');
}
// Heading and why it matters for one scene.
function heading(scene){
 put('title',scene.title);$('why').replaceChildren(...linked(scene.why||scene.subtitle||'',scene.links));
}

// The guide page takes its guide's theme: page tint, stage colours, accent and end card.
function applyTheme(scene){
 const th=IntuitionDraw.theme(scene||{}), r=document.documentElement.style;
 for(const [k,v] of [['--page',th.page],['--stage-top',th.top],['--stage-bottom',th.bottom],['--theme-accent',th.accent],['--end-card',th.end]])r.setProperty(k,v);
 document.body.dataset.stage=th.dark?'dark':'light';document.body.dataset.page=th.pageDark?'dark':'light';
}
// A card shows its guide's stage colours behind the preview.
function themed(media,entry,record){const th=IntuitionDraw.theme(record?.scene||{theme:entry.theme,kind:entry.topic||entry.kind});
 media.style.setProperty('--card-top',th.top);media.style.setProperty('--card-bottom',th.bottom);return media;}
// Before playback the stage shows the same baked poster as the guide's card.
function stagePoster(data){const img=$('stage-poster');if(!img)return;delete img.dataset.ready;img.classList.add('gone');
 const draft=requestedDraft===data.id||data.provider==='draft';
 const entry=(draft?drafts:publishedGuides()).find(e=>e.id===data.id);
 const src=data.provider==='fixture'?'':(entry?.poster||(!draft&&data.id?`published/${data.id}/poster.jpg`:''));
 if(!src){img.removeAttribute('src');return;}
 img.onload=()=>{img.dataset.ready='1';if(!IntuitionScene.getState?.().started)img.classList.remove('gone');};img.onerror=()=>{delete img.dataset.ready;img.classList.add('gone');};img.src=src;}
function show(data){
 current=data;if(VIEW==='article')applyTheme(data.scene);const scene=data.scene, fixture=data.provider==='fixture', draft=data.provider==='draft';
 document.body.dataset.draft=draft?'yes':'';delete document.body.dataset.pending;
 if(scene){heading(scene);IntuitionScene.load(scene);stagePoster(data);}
 const title=(scene?.title||'').replace(/\n/g,' ');
 put('hero-topic',topicOf(data));put('readbar-title',title);
 if(title)document.title=`${title} · Intuition Lab`;
 // Published date, with the date of the last change when a guide was revised on a later day.
 const long={year:'numeric',month:'long',day:'numeric'}, made=new Date(data.created), edited=new Date(data.updated);
 put('hero-date',isNaN(made)?'':day(data.created,long)+(!isNaN(edited)&&edited.toDateString()!==made.toDateString()?` · Updated ${day(data.updated,long)}`:''));
 put('run-banner',fixture?'Hand-written example · scripted reviews':data.error?'Stopped · partial work kept as a draft':STATUS[data.status]||String(data.status||'').replaceAll('_',' '));
 $('run-banner').dataset.status=fixture?'example':data.status||'';
 if(data.provenance?.sources_retrieved===false){put('run-banner','Reviewed · sources not retrieved');$('run-banner').dataset.status='unverified';}
 if(draft){put('run-banner','Not reviewed by the lab');$('run-banner').dataset.status='draft';}
 const archived=publishedGuides().some(e=>e.id===data.id&&e.archived);
 put('draft-note',draft&&scene?IntuitionDraw.disclosure(scene):archived?'Archived — kept here and open by its link, but not shown on the home page.':'');
 renderBehind(data);renderCards();updateTalk();renderPath();
}

function renderBehind(data){
 const r=data.research, fixture=data.provider==='fixture', revisions=data.revisions||[], final=revisions.at(-1);
 const chips=[], field=REVIEWED[data.scene?.kind]||'physics';
 if(final?.physics_review&&final?.visual_review)chips.push(final.accepted?(final.learner_review?`Passed ${field}, visual and beginner review`:`Passed ${field} and visual review`):'Reviews requested changes');
 if(revisions.length>1)chips.push(`${revisions.length} drafts`);
 const checks=data.checks||[];if(checks.length)chips.push(`${checks.filter(c=>c.pass).length} of ${checks.length} checks`);
 if(fixture)chips.unshift('Scripted example');
 if(data.provenance?.sources_retrieved===false)chips.unshift('Sources not retrieved');
 put('review-summary',chips.join(' · '));
 if(!r)return;
 put('claim',r.claim);put('falsifier',r.falsifier);put('prediction',r.prediction);
 $('limits').replaceChildren(...[...(r.assumptions||[]),...(r.limitations||[])].map(x=>el('li',{textContent:x})));
 $('checks').replaceChildren(...checks.map(x=>el('li',{textContent:x.name,className:x.pass?'pass':'fail'})));
 put('history-label',fixture?'· scripted demonstration':`· ${revisions.length} saved`);
 $('history').replaceChildren(...revisions.map((rev,i)=>{
  const box=el('article',{className:'revision'});
  if(rev.frames?.length)box.append(el('img',{src:rev.frames[0],alt:`Rendered frame from draft ${i+1}`}));
  const verdict=rev.accepted?(fixture?'Fixture passed':'Passed review'):'Changes requested';
  const notes=[rev.visual_review?.summary,rev.physics_review?.summary,rev.learner_review?.summary].filter(Boolean).join(' ');
  const view=el('button',{type:'button',className:'pill',textContent:'View this draft'});
  view.onclick=()=>{IntuitionScene.load(rev.scene);heading(rev.scene);{const img=$('stage-poster');if(img){delete img.dataset.ready;img.classList.add('gone');}}
   put('run-banner',`Draft ${i+1} · ${verdict.toLowerCase()}`);scrollTo({top:0,behavior:reduceMotion?'auto':'smooth'});};
  box.append(el('div',{},el('h4',{textContent:`Draft ${i+1} · ${verdict}`}),el('p',{textContent:notes||'Waiting for review'}),view));
  return box;
 }));
 put('sources-note',data.provenance?.sources_retrieved===false?data.provenance.note:'');
 put('illustration-note',[data.scene?IntuitionDraw.disclosure(data.scene):'',data.provenance?.intro_note||''].filter(Boolean).join(' '));
 $('sources').replaceChildren(...(r.sources||[]).map(s=>{const url=safeURL(s.url), item=el('div');
  item.append(url?el('a',{href:url,target:'_blank',rel:'noopener noreferrer',textContent:s.title}):el('span',{textContent:s.title}),el('small',{textContent:s.supports}));return item;}));
 put('record',JSON.stringify(data,null,2));
}

/* Cards with small live previews drawn by the same renderer as the main stage. A card's record loads as the card
   nears the screen, so long lists stay light. */
const visible=new IntersectionObserver(items=>items.forEach(({target,isIntersecting})=>{
 target.classList.toggle('in-view',isIntersecting);
 if(isIntersecting&&!target.scene&&target.dataset.key)getRecord(target.dataset.key).then(record=>{
  if(!record.scene||target.scene)return;target.scene=record.scene;paintThumb(target,true);
  const excerpt=target.closest('.card')?.querySelector('.card-excerpt');if(excerpt&&record.scene.subtitle)excerpt.textContent=record.scene.subtitle;
 }).catch(()=>{});
}),{rootMargin:'300px'});
function keyOf(entry){return (entry.draft?'draft:':'')+entry.id;}
// A published guide's card shows its baked poster, the same picture on every screen; drafts and guides without one
// draw a live preview instead.
function preview(key,record,entry){
 if(entry?.poster)return el('img',{className:'thumb',src:entry.poster,alt:'',ariaHidden:'true',loading:'lazy',decoding:'async'});
 const canvas=el('canvas',{className:'thumb',ariaHidden:'true'});
 if(record?.scene)canvas.scene=record.scene;else if(key)canvas.dataset.key=key;
 thumbs.add(canvas);visible.observe(canvas);return canvas;
}
// A guide shows an "Updated" marker when it was revised after first publishing, within the last fortnight.
// A guide revised after the day it was published shows Updated for a few days, then the badge goes.
const UPDATED_DAYS=3;
function revisedAt(entry,record){const u=(entry&&entry.updated)||(record&&record.updated), c=entry&&new Date(entry.created), d=u&&new Date(u);
 return d&&!isNaN(d)&&c&&!isNaN(c)&&d.toDateString()!==c.toDateString()&&Date.now()-d.getTime()<UPDATED_DAYS*864e5?d:null;}
function card(entry,record){
 const isExample=entry.id==='example', id=entry.id;
 const link=el('a',{href:isExample?'?guide=example':(entry.draft?'?draft=':'?guide=')+encodeURIComponent(id),className:'card'});
 if(!isExample)link.dataset.guide=id;
 const media=themed(el('div',{className:'card-media'},preview(!isExample&&keyOf(entry),record,!isExample&&entry),el('span',{className:'mini-play',ariaHidden:'true'})),entry,record);
 const badge=el('span',{className:'badge'});
 if(current&&(current.id===id||(isExample&&current.provider==='fixture'))){badge.textContent='Now showing';badge.dataset.kind='now';}
 else if(!isExample&&revisedAt(entry,record)){badge.textContent='Updated';badge.dataset.kind='updated';}
 else if(!isExample&&!watched.has(id)&&Date.now()-new Date(entry.created).getTime()<36*3600*1000){badge.textContent='New';badge.dataset.kind='new';}
 else if(watched.has(id)){badge.textContent='Watched';badge.dataset.kind='seen';}
 const meta=el('p',{className:'card-meta'},el('span',{className:'card-go',textContent:'Watch the guide'}),el('span',{className:'card-date'},isExample?'Hand-written example':day(entry.created,{month:'long',day:'numeric'}),badge));
 const excerpt=el('p',{className:'card-excerpt',textContent:record?.scene?.subtitle||entry.question||''});
 link.append(media,el('div',{className:'card-body'},el('span',{className:'card-cat',textContent:isExample?'Example':topicOf(record||entry)}),el('h3',{textContent:(entry.title||entry.question||'').replace(/\n/g,' ')}),excerpt,meta));
 return link;
}
function thumbCard(entry,record){
 const link=el('a',{href:(entry.draft?'?draft=':'?guide=')+encodeURIComponent(entry.id),className:'thumb-card'});
 if(!entry.draft)link.dataset.guide=entry.id;
 const media=themed(el('div',{className:'card-media'},preview(keyOf(entry),record,entry)),entry,record);
 if(!entry.draft&&revisedAt(entry,record))media.append(el('span',{className:'thumb-updated',textContent:'Updated'}));
 link.append(media,
  el('span',{className:'card-cat',textContent:topicOf(record||entry)}),el('h3',{textContent:(entry.title||entry.question||'').replace(/\n/g,' ')}));
 return link;
}
function cardFor(entry){return thumbCard(entry,records.get(keyOf(entry)));}
let cardsKey='';
function renderCards(){
 const lead=VIEW==='home'?[...entries].filter(e=>!e.archived).sort(newestFirst)[0]:null;
 // Rebuilt only when what the cards show has changed, so the minute's status refresh keeps keyboard focus.
 const key=JSON.stringify([current?.id,publishedGuides().map(e=>e.id+(e.home?"!":"")+(e.archived?'~':'')+(e.featured||'')),drafts.map(d=>d.id),[...watched],records.has(lead?.id),!!example,
  VIEW==='home'&&[!!curriculum,[...picks.keys()],attempts.map(a=>[a.question,a.status,a.topic]),document.body.dataset.paused]]);
 if(key===cardsKey)return;cardsKey=key;
 thumbs.forEach(c=>visible.unobserve(c));thumbs.clear();
 if(VIEW==='track'){
  const track=trackGuides();
  $('track-wrap').hidden=false;put('track-count',track.length?`${track.length} guide${track.length>1?'s':''}`:'Nothing here yet');
  $('track').replaceChildren(...track.sort(newestFirst).map(cardFor));
 }else if(VIEW==='home'){
  // The newest published investigation leads; every other one follows in a single grid.
  const leadCard=lead?card(lead,records.get(lead.id)):example?card({id:'example',title:example.scene.title.replace(/\n/g,' ')},example):null;
  $('featured').replaceChildren(...(leadCard?[el('p',{className:'lab-latest',textContent:featuredLead(lead)?'Featured':'Latest from the lab'}),leadCard]:[]));
  const shown=entries.filter(e=>!e.archived).length;
  put('past-count',shown?`${shown} investigation${shown>1?'s':''}`:'');
  $('gallery').replaceChildren(...gallery(lead));
 }else{
  // Related first: investigations from the same chapter of the curriculum, else from the same topic, then the rest.
  const here=publishedGuides().find(e=>e.id===current?.id)||current, chapterOf=e=>String(e?.curriculum||'').split('.')[0];
  const near=e=>here?(chapterOf(here)&&chapterOf(e)===chapterOf(here)?2:0)+(topicOf(e)===topicOf(here)?1:0):0;
  const others=[...entries,...(ownerDevice?trackGuides():[])].filter(e=>e.id!==current?.id&&!e.archived).sort((a,b)=>near(b)-near(a)).slice(0,4);
  $('more-list').replaceChildren(...others.map(cardFor));
  $('more').hidden=!others.length;
 }
 paintThumbs(true);
}
let lastThumb=0;
function paintThumb(canvas,still){
 const s=canvas.scene, w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(2,devicePixelRatio||1);if(!s||!w||!h)return;
 if(canvas.width!==Math.round(w*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 // Previews hold a still frame and only animate while hovered.
 canvas.clock=still?s.duration*.3:(canvas.clock??s.duration*.3)+.033;
 IntuitionDraw.draw(ctx,w,h,s,{t:canvas.clock,stage:2,mass:s.mass,distance:s.distance,labels:false});
}
function paintThumbs(force){
 for(const canvas of thumbs)if(force||canvas.classList.contains('in-view')&&canvas.closest('.card,.thumb-card').matches(':hover'))paintThumb(canvas,force);
}
function thumbLoop(now){
 if(!reduceMotion&&now-lastThumb>33){lastThumb=now;paintThumbs(false);}
 requestAnimationFrame(thumbLoop);
}

/* Records load once each; a draft's key is 'draft:<id>'. */
function getRecord(key){
 if(records.has(key))return Promise.resolve(records.get(key));
 const draft=key.startsWith('draft:'), id=draft?key.slice(6):key;
 if(!/^[A-Za-z0-9-]+$/.test(id))return Promise.reject(Error('Invalid id'));
 if(!loading.has(key))loading.set(key,fetch(draft?`drafts/${id}.json`:`published/${id}/record.json`,{cache:draft?'no-store':'no-cache'})
  .then(r=>{if(!r.ok)throw Error('Missing record');return r.json();}).then(record=>{records.set(key,record);return record;}).finally(()=>loading.delete(key)));
 return loading.get(key);
}
function getExample(){return example?Promise.resolve(example):fetch('example.json').then(r=>{if(!r.ok)throw Error('Missing example');return r.json();}).then(record=>example=record);}
// A page whose guide or draft cannot be shown: only the heading, a line under it and, when waiting is over, a way home.
function unavailable(title,line,home){
 document.body.dataset.pending='yes';document.title=`${title.replace(/\.$/,'')} · Intuition Lab`;
 put('title',title);put('hero-date','');
 $('why').replaceChildren(line,...(home?[line&&' ',el('a',{href:'./',textContent:'See all investigations'})]:[]));
}
// A notification can arrive a few minutes before GitHub Pages serves the new guide: the page keeps the address and
// tries again every 20 seconds for about three minutes.
async function openGuide(id,tries=0){
 const record=await (EXAMPLES.includes(id)?getExample():getRecord(id)).catch(()=>null);
 if(record){if(tries)await loadEntries();show(record);openAt(requestedAt);return;}
 const waiting=tries<9&&/^[A-Za-z0-9-]+$/.test(id);
 unavailable('This guide is still being published.',waiting?'It will appear here in a minute or two.':'It is taking longer than usual.',!waiting);
 if(waiting)setTimeout(()=>openGuide(id,tries+1),20000);
}
async function loadEntries(){
 try{const response=await fetch('published/index.json',{cache:'no-store'});if(response.ok){
  const groups=splitPublished(await response.json());
  entries=groups.home;trackPublished=groups.track;
 }}catch{}
}
async function loadPublished(){
 await Promise.all([loadEntries(),fetch('drafts/index.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).then(list=>{drafts=list.map(d=>({...d,draft:true}));}).catch(()=>{})]);
 if(requestedDraft){const record=await getRecord('draft:'+requestedDraft).catch(()=>null);if(record){show(record);openAt(requestedAt);}else unavailable('This draft is no longer available.','',true);}
 else if(requestedGuide)await openGuide(requestedGuide);
 // The featured card shows its record's subtitle, so it loads first; the other previews load as they scroll in.
 else if(entries.some(e=>!e.archived))await getRecord(entries.filter(e=>!e.archived).sort(newestFirst)[0].id).catch(()=>null);
 else await getExample().catch(()=>null);
 renderCards();renderPath();
}

/* Links to a moment: ?at=seconds opens a guide paused there, and pausing or scrubbing writes the time back into the
   address without adding history, so a shared link opens the same moment. */
function openAt(seconds){
 const timeline=IntuitionScene.timeline();if(!timeline||!(seconds>=0))return;
 const t=Math.min(seconds,timeline.total);IntuitionScene.seek(t,Math.max(0,timeline.chapters.findLastIndex(c=>c.start<=t)));
}
function keepMoment(scrubbed){
 if(!current)return;
 const {mode,time}=IntuitionScene.getState(), url=new URL(location.href), at=Math.round(time);
 if(mode==='paused'||scrubbed&&mode==='playing'){if(at>0)url.searchParams.set('at',at);else url.searchParams.delete('at');}
 else if(mode==='live')url.searchParams.delete('at');
 if(url.href!==location.href)history.replaceState(history.state,'',url);
}
if(VIEW==='article')for(const type of ['click','pointerup','keyup','input'])addEventListener(type,e=>{
 const scrubbed=!!e.target.closest?.('#scrub')||/^Arrow(Left|Right)$/.test(e.key||'');setTimeout(()=>keepMoment(scrubbed));
});

/* Lab status from the published snapshot. It is not a live heartbeat. */
let schedule=null, labActive=false, labQuestion='', attempts=[], labStatus=null, labNext='';
function stepOf(state){
 if(state.status==='planning')return 0;
 if(state.status==='reviewed')return 7;
 const message=(state.events?.at(-1)?.message||'').toLowerCase();
 if(message.includes('gates passed'))return 6;
 if(message.includes('changes requested')||message.includes('writer is writing')||message.includes('director'))return 3;
 if(message.includes('designer is planning'))return 2;
 if(message.includes('review')||message.includes('inspecting'))return 5;
 if(message.includes('rendering'))return 4;
 return 1;
}
function plain(message){return (message||'').replace('physics_review','physics review').replace('visual_review','visual review').replace('learner_review','beginner review').replace(/^Revision (\d+)/,'Draft $1');}
function nextRun(s){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:s.timezone,hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 const now=+parts.hour*3600+ +parts.minute*60+ +parts.second, at=s.hour*3600;
 const wait=at>now?at-now:at-now+86400;
 const zone=new Intl.DateTimeFormat('en-US',{timeZone:s.timezone,timeZoneName:'short'}).formatToParts(new Date()).find(p=>p.type==='timeZoneName')?.value||'';
 const hour=`${s.hour%12||12}:00 ${s.hour<12?'AM':'PM'}`;
 return {label:`${at>now?'Today':'Tomorrow'} · ${hour} ${zone}`,wait};
}
function renderNext(){
 if(schedule?.enabled){
  const {label,wait}=nextRun(schedule), hours=Math.floor(wait/3600), minutes=Math.floor(wait%3600/60);
  // One short phrase; the exact time is in the tooltip.
  put('next-title',labActive?'':`Next run in ${hours?hours+' h ':''}${minutes} min`);$('next-title').title=label;
  if(labPreview)labPreview.shown='';
  put('dashboard-schedule','About one new investigation a day. Only investigations that pass physics and visual review are published.');
 }else{
  put('next-title',schedule?.state==='paused'?'Improving how investigations are made':schedule?.state==='blocked'?'Schedule paused':'No schedule confirmed');
  put('dashboard-schedule',schedule?.state==='paused'?'The lab is improving how investigations are made. Published ones stay available.':schedule?.state==='blocked'?'The background worker needs setup before daily runs resume.':'Investigations are started by hand for now.');
 }
}
async function refreshDashboard(){
 try{
  const response=await fetch('dashboard.json',{cache:'no-store'});if(!response.ok)throw Error('No status');
  const state=await response.json();schedule=state.schedule;attempts=state.attempts||[];
  // The daily check-in counts as a sign of life, so a quiet day with nothing to investigate isn't mistaken for an asleep Mac.
  const active=['running','planning'].includes(state.status), seen=Math.max(new Date(state.updated).getTime()||0,new Date(state.checked?.at).getTime()||0), age=Date.now()-seen;
  const just=!active&&age<LAB_DONE_MINUTES*60000&&{reviewed:'Just published',needs_review:'Finished as a draft',failed:'Stopped early',interrupted:'Stopped early'}[state.status];
  put('dashboard-status',active?'Investigating now':just&&schedule?.enabled?just:schedule?.enabled?'Lab resting':schedule?.state==='paused'?'New investigations paused':'Lab paused');
  $('lab').dataset.state=active?'active':schedule?.enabled?'idle':'paused';
  labActive=active;labQuestion=state.question&&state.question!=='Choosing the next question'?state.question:'';
  const outcome={reviewed:'Last investigation passed review',needs_review:'Last attempt stayed a draft',failed:'Last attempt stopped early',interrupted:'Last attempt was interrupted'};
  const latest=[...entries].filter(e=>!e.archived).sort(newestFirst)[0];
  put('now-title',active?(state.status==='planning'?'Choosing today’s question':''):latest?`Latest published: ${latest.title}`:outcome[state.status]||'');
  put('dashboard-question',active&&state.question&&state.question!=='Choosing the next question'?state.question:'');
  const step=stepOf(state);labStatus=state;drawLabStill();
  $('steps').hidden=!active;
  $('steps').replaceChildren(...STEPS.map((name,i)=>el('li',{className:i<step?'done':i===step?'active':'',textContent:name})));
  put('dashboard-phase',active?plain(state.events?.at(-1)?.message):'');if($('lab-now'))$('lab-now').hidden=!active;
  put('dashboard-freshness',active&&age>15*60*1000?'No update for a while. The Mac may be offline or unable to publish.':age>36*60*60*1000?'No update in more than a day. The Mac may be asleep or a run was missed.':'');
  document.body.dataset.paused=schedule?.enabled?'no':'yes';
  renderNext();renderPath();renderQueue();renderCards();if(labPreview)labPreview.shown='';
 }catch{
  document.body.dataset.paused='yes';labStatus=null;drawLabStill();
  put('dashboard-status','No status yet');put('now-title','No status published yet');put('next-title','—');
 }
}
// The lab at work: scientists in a small lab making the investigations, drawn above the status line on the home page.
// It shows the published status: closed when the schedule is off, the current phase during a run, the outcome for a
// few hours after a run, and resting otherwise. It moves only while on screen and in a visible tab; with reduced
// motion it shows one still frame.
const labCanvas=VIEW==='home'?el('canvas',{id:'lab-anim',className:'lab-anim'}):null;
let labVisible=true, labPreview=null;
const LAB_DONE_MINUTES=45, LAB_TEXT={closed:'The schedule is off, so the lab is closed',resting:'Resting between runs',
 published:'Just published',draft:'Finished as a draft: it did not pass review',stopped:'The run stopped early',choose:'Choosing the question',research:'Gathering sources',record:'Writing up the research',design:'Planning how the picture shows the idea',
 render:'The coordinator is rendering the frames',review:'Four reviewers are checking it',revise:'Changes requested: rewriting',write:'Writing the chapters and narration',publish:'Passed review: publishing',done:'Published'};
function labPhase(state){
 if(state.status==='planning')return 'choose';
 const message=(state.events?.at(-1)?.message||'').toLowerCase();
 if(message.includes('gates passed'))return 'publish';
 if(message.includes('changes requested'))return 'revise';
 if(message.includes('inspecting')||message.includes('review saved'))return 'review';
 if(message.includes('rendering'))return 'render';
 if(message.includes('writer is writing')||message.includes('director'))return 'write';
 if(message.includes('designer is planning'))return 'design';
 if(message.includes('scientist is preparing'))return 'record';
 return 'research';
}
function labModel(now){
 if(labPreview)return simModel(now);
 const s=labStatus, notes=noteList(), wall=entries.length;
 if(!s||document.body.dataset.paused==='yes')return {mode:'closed',wall,notes};
 const last=s.events?.at(-1), since=Math.max(0,(Date.now()-Date.parse(last?.at||s.updated))/1000);
 if(['running','planning'].includes(s.status)){
  const phase=labPhase(s), n=/Revision (\d+)/.exec(last?.message||'')?.[1];
  const reviews=['learner_review','visual_review','physics_review','blind_review'].map(r=>(s.events||[]).some(e=>e.message===`Revision ${n}: ${r} saved.`)?1:0);
  let used=s.guidance||0;
  return {mode:'working',phase,since,question:labQuestion,reviews,wall,rejected:Math.max(0,(s.revision||0)-(['review','publish'].includes(phase)?1:0)),
   notes:notes.map(x=>x.url&&x.status==='waiting'&&used-->0?{...x,status:'taken'}:x)};
 }
 const outcome={reviewed:'published',needs_review:'draft',failed:'stopped',interrupted:'stopped'}[s.status];
 if(outcome&&Date.now()-Date.parse(s.updated)<LAB_DONE_MINUTES*60000)
  return {mode:'done',outcome,question:entries.find(e=>e.id===s.id)?.question||s.question,wall,rejected:Math.max(0,(s.revision||0)-(outcome==='published'?1:0)),notes};
 return {mode:'resting',question:labNext,wall,notes};
}
// Trying the lab, simulated in the browser only: a sample run plays every phase in about a minute using the first
// pinned note, or one chosen state holds until Live. Nothing is sent or published.
const PREVIEW=[['choose',6],['research',8],['record',5],['design',7],['write',8],['render',5],['review',7],['revise',5],['render',4],['review',6],['publish',5],['done',7]];
const PHASE_LEN={choose:8,research:10,record:7,design:9,write:10,render:6,review:8,revise:6,publish:5};
const LAB_STATES=[['Live',null],['Sample run','run'],['Closed',{mode:'closed'}],['Resting',{mode:'resting'}],['Question',{mode:'working',phase:'choose'}],
 ['Research',{mode:'working',phase:'research'}],['Write-up',{mode:'working',phase:'record'}],['Design',{mode:'working',phase:'design'}],['Write',{mode:'working',phase:'write'}],
 ['Render',{mode:'working',phase:'render'}],['Review',{mode:'working',phase:'review'}],['Revise',{mode:'working',phase:'revise'}],
 ['Publish',{mode:'working',phase:'publish'}],['Published',{mode:'done',outcome:'published'}],['Draft',{mode:'done',outcome:'draft'}],['Stopped',{mode:'done',outcome:'stopped'}]];
function simModel(now){
 const sim=labPreview, t=(now-sim.start)/1000;let model, i=-1;
 if(sim.state==='run'){let from=0;i=0;
  while(i<PREVIEW.length&&t>=from+PREVIEW[i][1]){from+=PREVIEW[i][1];i++;}
  if(i>=PREVIEW.length){stopPreview();return labModel(now);}
  const [phase,length]=PREVIEW[i], again=PREVIEW.slice(0,i).some(p=>p[0]==='revise');
  model=phase==='done'?{mode:'done',outcome:'published',rejected:1}:{mode:'working',phase,since:t-from,length,rejected:again?1:0};}
 else{const length=PHASE_LEN[sim.state.phase]||10;
  model={...sim.state,since:t%length,length,rejected:sim.state.phase==='revise'||sim.state.outcome==='published'?1:sim.state.outcome==='draft'?3:0};}
 const key=model.mode==='working'?model.phase:model.outcome||model.mode;
 if(sim.shown!==key){sim.shown=key;simStrip(model,key);}
 const notes=noteList().map((n,j)=>j>0?n:model.mode==='working'?{...n,status:'taken'}:model.outcome==='published'?{...n,status:'applied'}:n);
 return {...model,question:model.mode==='closed'?'':sim.question,notes,wall:entries.length+(model.outcome==='published'?1:0),
  reviews:model.phase==='review'?[.3,.5,.7,.85].map(f=>model.since>model.length*f?1:0):[0,0,0,0]};
}
function simStrip(model,key){
 const run=labPreview.state==='run', at=model.mode==='working'?{choose:0,research:1,record:1,design:2,write:3,revise:3,render:4,review:5,publish:6}[model.phase]:model.mode==='done'?7:-1;
 put('dashboard-status',run?'Sample run':'Trying a state');$('lab').dataset.state=model.mode==='working'?'active':model.mode==='closed'?'paused':'idle';
 put('next-pick',LAB_TEXT[key]);put('next-title','');
 put('now-title',run?'A sample run, simulated in your browser':`${labPreview.label}, simulated in your browser`);
 put('dashboard-question',model.mode==='closed'?'':labPreview.question);
 if(run&&key==='published'){$('featured').classList.add('fresh');setTimeout(()=>$('featured').classList.remove('fresh'),4000);}
 $('steps').hidden=at<0;$('steps').replaceChildren(...STEPS.map((name,j)=>el('li',{className:j<at?'done':j===at?'active':'',textContent:name})));
 const note=noteList()[0];
 put('dashboard-phase',!note?'':model.mode==='working'?'Your note is taped to the board for the designer, writer and reviewers.':model.outcome==='published'?'In a real run, the lab replies on your note with what it did.':'');
 put('dashboard-freshness','');put('dashboard-schedule','Nothing here is sent or published. The real lab runs once a day.');
 markStates();
}
function stopPreview(){labPreview=null;markStates();refreshDashboard();drawLabStill();}
function markStates(){const pressed=labPreview?.label||'Live';$('lab-states')?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===pressed)));}
function tryState(label){
 const state=LAB_STATES.find(([l])=>l===label)?.[1];
 if(!state){stopPreview();return;}
 // A still frame shows a chosen phase partway through.
 const into=reduceMotion&&state.phase?(PHASE_LEN[state.phase]||10)*600:0;
 labPreview={state,label,start:performance.now()-into,shown:'',question:labNext||'Why does a moving clock tick slowly?'};markStates();drawLabStill();
}
// Guidance notes: the owner's GitHub issues labelled lab:guidance wait for the next run, which follows them where
// they fit the quality bar, replies on each and closes it. Notes pinned on this page stay in this browser until sent.
const NOTE_TAIL='\n\nA guidance note from the lab on the home page.';
// One note to the lab, routed to the label the daily run reads: a question, an idea for what to work on, or feedback.
function tellURL(kind,text){
 if(kind==='guidance')return issueURL('lab:guidance',`Guidance: ${text}`.slice(0,120),text+NOTE_TAIL);
 if(kind==='feedback')return issueURL('lab:feedback',`Feedback: ${text}`.slice(0,120),`${text}\n\nSent from the Intuition Lab home page.`);
 return issueURL('lab:question',`Question: ${text}`.slice(0,120),`${text}\n\nAsked from the Intuition Lab home page. The next daily run reads it.`);
}
let guideIssues=[];
const localNotes=()=>{try{return JSON.parse(localStorage.getItem('intuition-notes')||'[]');}catch{return [];}};
const saveNotes=list=>{try{localStorage.setItem('intuition-notes',JSON.stringify(list.slice(-6)));}catch{}};
function noteList(){
 const sent=new Set(guideIssues.map(i=>norm(i.text)));
 // A note pinned in the last few seconds is new: the picture flies it to the board.
 return [...guideIssues.map(i=>({text:i.text,url:i.url,status:i.state==='open'?'waiting':'applied'})),
  ...localNotes().filter(n=>!sent.has(norm(n.text))).map(n=>({text:n.text,id:n.id,status:Date.now()-n.at<3600?'new':'waiting'}))];
}
function renderNotes(){
 const list=$('guide-notes');if(!list)return;
 list.replaceChildren(...noteList().map(n=>{
  const item=el('li',{},el('span',{className:'note-text',textContent:n.text}));
  if(n.url)item.append(el('a',{className:'state',href:n.url,target:'_blank',rel:'noopener noreferrer',textContent:n.status==='applied'?'Used · read the reply':'Waiting for the next run'}));
  else{item.append(el('a',{className:'state',target:'_blank',rel:'noopener noreferrer',textContent:'Waiting for the next run',href:tellURL('guidance',n.text)}));
   const drop=el('button',{type:'button',className:'note-drop',textContent:'×',title:'Remove this note'});drop.setAttribute('aria-label','Remove this note');
   drop.onclick=()=>{saveNotes(localNotes().filter(x=>x.id!==n.id));renderNotes();};item.append(drop);}
  return item;}));
}
// The owner's lab issues (notes and picks) in one request, kept in this tab for five minutes:
// GitHub allows 60 requests an hour without an account.
let issuesRequest=null;
function ownerIssues(){
 return issuesRequest||=(async()=>{
  try{const saved=JSON.parse(sessionStorage.getItem('intuition-issues'));if(Date.now()-saved.at<300000)return saved.list;}catch{}
  try{
   const response=await fetch(`https://api.github.com/repos/${REPO}/issues?state=all&creator=${OWNER}&per_page=100`);if(!response.ok)return [];
   const list=(await response.json()).filter(i=>!i.pull_request).map(i=>({labels:(i.labels||[]).map(l=>l.name||l),state:i.state,title:i.title||'',body:(i.body||'').slice(0,2000),url:i.html_url,closed:i.closed_at}));
   try{sessionStorage.setItem('intuition-issues',JSON.stringify({at:Date.now(),list}));}catch{}
   return list;
  }catch{return [];}
 })();
}
async function labelled(label){return (await ownerIssues()).filter(i=>i.labels.includes(label));}
async function loadNotes(){
 guideIssues=(await labelled('lab:guidance')).filter(i=>i.state==='open'||Date.now()-Date.parse(i.closed)<3*86400000).slice(0,10)
  .map(i=>({text:(i.body||i.title).split(NOTE_TAIL)[0].trim().slice(0,400),url:i.url,state:i.state}));
 renderNotes();
}
// The agents, as the lab picture names them when pointed at: their role and what they are doing now.
const AGENTS=[{name:'Researcher',work:{research:'Gathering sources'},rest:'Napping on the couch'},
 {name:'Writer',work:{choose:'Reading the question',write:'Writing the chapters and narration',revise:'Rewriting after the review'},rest:'Having tea'},
 {name:'Scientist',work:{record:'Writing up the research'},rest:'Playing chess'},
 {name:'Visual reviewer',work:{review:'Checking the frames against the design'},rest:'Playing chess'},
 {name:'Accuracy reviewer',work:{review:'Checking the physics or mathematics'},rest:'Reading the paper'},
 null,
 {name:'Designer',work:{design:'Planning how the picture shows the idea'},rest:'Doodling'},
 {name:'Beginner reviewer',work:{review:'Reading it as a beginner would'},rest:'Reading a comic'},
 {name:'Blind viewer',work:{review:'Watching the pictures with no words'},rest:'Watering the plants'}];
function agentCard(who,model){
 const working=model.mode==='working';
 if(who==='machine')return ['The coordinator','not an AI agent',working?{choose:'Picking the next question; a planner agent chooses when you send notes',
  render:'Rendering the frames in a browser',publish:'Publishing the guide'}[model.phase]||'Passing the work to the next agent':'Runs the lab: moves the work, renders, publishes'];
 if(who===5)return ['The lab cat','not an AI agent',working?'Watching':'Asleep'];
 const a=AGENTS[who];
 return [a.name,'AI agent',working?a.work[model.phase]||'Waiting for their turn':model.mode==='done'?'Done for this run':a.rest];
}
// What the picture reacts to: a visitor arriving or coming back after a while, a click on an agent, a note sent in.
const labEvents={arrive:null,note:null,poke:null};
let labAway=0, labLast={mode:'resting'};
const labTip=el('div',{className:'lab-tip',hidden:true});
function noticeVisitor(){labEvents.arrive=performance.now()/1000+.35;}
function comeBack(){if(labAway&&performance.now()-labAway>20000)noticeVisitor();labAway=0;}
function showTip(hit,hold){
 const view=IntuitionLab.view?.();if(!view)return;const [name,kind,doing]=agentCard(hit.who,labLast);
 labTip.replaceChildren(el('strong',{textContent:name}),el('span',{className:'tip-kind',textContent:` · ${kind}`}),el('br'),el('span',{textContent:doing}));
 labTip.style.left=`${((hit.x0+hit.x1)/2-view.pan)*view.k+view.ox}px`;labTip.style.top=`${hit.y0*view.k+view.oy-6}px`;labTip.hidden=false;
 clearTimeout(showTip.timer);if(hold)showTip.timer=setTimeout(()=>{labTip.hidden=true;},2600);
}
function paintLab(now){
 if(!labCanvas||!window.IntuitionLab)return;
 const w=labCanvas.clientWidth, h=labCanvas.clientHeight, dpr=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
 if(labCanvas.width!==Math.round(w*dpr)||labCanvas.height!==Math.round(h*dpr)){labCanvas.width=Math.round(w*dpr);labCanvas.height=Math.round(h*dpr);}
 const ctx=labCanvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 labLast=labModel(now);IntuitionLab.draw(ctx,w,h,{...labLast,t:now/1000,still:reduceMotion,events:labEvents});
}
function drawLabStill(){if(reduceMotion)paintLab(performance.now());}
function startLab(){
 labCanvas.setAttribute('aria-hidden','true');document.querySelector('.lab-caption').before(el('div',{className:'lab-wrap'},labCanvas,labTip));
 new IntersectionObserver(([entry])=>{labVisible=entry.isIntersecting;if(labVisible)comeBack();else labAway=performance.now();}).observe(labCanvas);
 addEventListener('visibilitychange',()=>{if(document.hidden)labAway=performance.now();else comeBack();});
 const tick=now=>{if(labVisible&&!document.hidden){if(labEvents.arrive===null)noticeVisitor();paintLab(now);}requestAnimationFrame(tick);};
 // Pointing at an agent names them; clicking makes them react; the wall's frames open their guides; the notes board
 // and the door open the note box; the blackboard opens the run's details.
 const at=e=>{const r=labCanvas.getBoundingClientRect();return IntuitionLab.hit?.(e.clientX-r.left,e.clientY-r.top);};
 labCanvas.addEventListener('pointermove',e=>{const hit=at(e);labCanvas.style.cursor=hit&&hit.kind!=='machine'?'pointer':'';if((hit?.kind==='person'||hit?.kind==='machine')&&e.pointerType==='mouse')showTip(hit.kind==='machine'?{...hit,who:'machine'}:hit,false);else if(e.pointerType==='mouse')labTip.hidden=true;});
 labCanvas.addEventListener('pointerleave',()=>{labTip.hidden=true;});
 labCanvas.addEventListener('click',e=>{const hit=at(e);if(!hit)return;
  if(hit.kind==='person'){labEvents.poke={who:hit.who,at:performance.now()/1000};showTip(hit,true);}
  else if(hit.kind==='machine')showTip({...hit,who:'machine'},true);
  else if(hit.kind==='frame'){const guide=[...entries].sort((x,y)=>new Date(x.created)-new Date(y.created))[hit.index];if(guide)location.href='?guide='+encodeURIComponent(guide.id);}
  else if(hit.kind==='notes')openLabTalk();
  else if(hit.kind==='board'){$('lab').open=true;$('lab').scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'nearest'});}});
 // With reduced motion the picture is one still frame, painted again when its state changes; a sample run steps on
 // once a second.
 requestAnimationFrame(reduceMotion?paintLab:tick);
 if(reduceMotion)setInterval(()=>{if(labPreview?.state==='run')drawLabStill();},1000);
 addEventListener('resize',()=>paintLab(performance.now()));
 $('lab-talk').onclick=openLabTalk;
 $('lab-states')?.replaceChildren(...LAB_STATES.map(([label])=>{const b=el('button',{type:'button',className:'chip',textContent:label});b.onclick=()=>tryState(label);return b;}));
 markStates();
 // ?lab=review (or any state's name) opens the page in that state.
 const asked=norm(params.get('lab')), wanted=asked&&LAB_STATES.find(([l])=>norm(l)===asked);
 if(wanted){const p=$('lab-preview');if(p)p.open=true;tryState(wanted[0]);}
 loadNotes();loadQueue();
}
/* Up next: questions the owner has sent that wait for a round, then the lab's own queue from the learning tree
   (learning.json: the owner's asks, ideas the tree still needs, and every third guide one beyond the tree). */
let learning=null, queueFirst='';
const THEME_TAG={mind:'Mind',ai:'AI',curious:'Curious'};
async function loadQueue(){
 try{learning=await (await fetch('learning.json',{cache:'no-store'})).json();}catch{learning=null;}
 renderQueue();
 const asked=(await labelled('lab:question')).filter(i=>i.state==='open');
 waitingAsks=asked.map(i=>i.title.replace(/^Question:\s*/,'').trim()).filter(Boolean);renderQueue();
}
let waitingAsks=[];
function renderQueue(){
 const list=$('queue-list');if(!list)return;
 const branchOf=id=>learning?.branches?.find(b=>b.nodes.some(n=>n.id===id));
 const items=[...waitingAsks.map(q=>({text:q,tag:'Your question'})),
  ...(learning?.queue||[]).map(p=>p.kind==='ask'?{text:p.question,tag:'Your question'}:p.concept?{text:p.hook||p.title,tag:`Tree · ${branchOf(p.concept)?.short||'idea'}`,tree:true}
   :p.kind==='beyond'?{text:p.hook||p.title,tag:THEME_TAG[p.theme]||p.title}:{text:'Something unrelated, to mix things up',tag:'Beyond the tree'})];
 const seenText=new Set(), shown=items.filter(i=>{const k=norm(i.text);if(seenText.has(k)||(labActive&&k===norm(labQuestion)))return false;seenText.add(k);return true;}).slice(0,5);
 queueFirst=shown[0]?.text||'';
 list.replaceChildren(...(shown.length?shown.map((i,n)=>el('li',{className:n?'':'first'},el('span',{className:'q',textContent:i.text}),el('span',{className:'tag'+(i.tree?' tree':''),textContent:i.tag})))
  :[el('li',{className:'empty-q',textContent:'Nothing queued yet. Talk to the lab to add a question.'})]));
}

/* Talk: what the reader is looking at, for the live conversation with the editors (talk.js). On a guide the model gets
   the whole guide (every chapter's narration, the takeaway, the questions below the player and the note about the
   picture) and which chapter and subtitle are on screen; on the home page, the list of guides. */
function talkSection(){
 const t=IntuitionScene.timeline?.(), st=IntuitionScene.getState?.(), beats=current?.scene?.beats||[];
 if(!t||!st||!beats.length)return null;
 const i=Math.max(0,Math.min(beats.length-1,st.stage??0)), line=t.chapters?.[i]?.lines?.find(l=>st.time>=l.start&&st.time<l.end);
 return {index:i,title:beats[i].title,line:line?.text||'',started:!!st.started,time:st.time};
}
function talkContext(){
 const s=current?.scene;
 if(talkFrom==='lab'&&VIEW==='home'){const q=[...($('queue-list')?.querySelectorAll('li .q')||[])].map(n=>n.textContent);
  return {page:'lab',title:'The lab',text:['The reader opened this from the lab\'s status panel on the home page, to talk to the lab: to ask a question they would like a future guide to answer, to suggest something to investigate, or to give feedback about the site or the lab.',
   q.length?`Up next in the lab's queue: ${q.join('; ')}.`:'',`Guides already published: ${entries.filter(e=>!e.archived).map(e=>e.title||e.question).join('; ')}.`,
   'When the reader asks for a question or topic to be investigated, confirm it back in one short sentence that begins with the word "Queued:", naming the question as a guide would ask it, and say the next daily round will read it. Feedback still begins with "Noted:". You can also answer their questions directly, briefly.'].filter(Boolean).join('\n')};}
 if(VIEW!=='article'||!s)return {page:'home',title:'Intuition Lab',text:`The reader is on the home page of Intuition Lab, which lists these guides: ${entries.filter(e=>!e.archived).map(e=>e.title||e.question).join('; ')}.`};
 const sec=talkSection(), guide=current.id&&current.provider!=='fixture'?current.id:'example', title=(s.title||'').replace(/\n/g,' ');
 const lines=[`The reader is on the guide "${title}" (id ${guide}).`,s.why?`Its opening line: ${s.why}`:'',
  'Its chapters, each a picture with narration:',...(s.beats||[]).map((b,i)=>`${i+1}. ${b.title}: ${b.body.replace(/\s*\|\s*/g,' ')}`),
  s.takeaway?`Takeaway: ${s.takeaway}`:'',`About the picture: ${IntuitionDraw.disclosure(s)}`,
  (s.questions||[]).length?'Questions and answers below the player: '+s.questions.map(q=>`Q: ${q.q} A: ${q.a}`).join(' '):'',
  sec&&sec.started?`On screen now: chapter ${sec.index+1}, "${sec.title}"${sec.line?`, with the subtitle "${sec.line}"`:''}.`:'The reader has not started the guide yet.'];
 return {page:'guide',guide,title,section:sec&&sec.started?{index:sec.index,title:sec.title}:sec?{index:0,title:(s.beats||[])[0]?.title||''}:null,text:lines.filter(Boolean).join('\n')};
}
function openTalk(pinned){if(!window.IntuitionTalk)return;talkFrom='';IntuitionScene.pause?.();IntuitionTalk.open({pinned});}
// From the lab panel: a conversation about what to investigate, questions for future guides, and feedback on the lab.
let talkFrom='';
function openLabTalk(){if(!window.IntuitionTalk)return;talkFrom='lab';IntuitionTalk.open({pinned:false});}
if(window.IntuitionTalk){IntuitionTalk.setContext(talkContext);// Ask a question opens the live voice conversation (on a device without a Gemini key, it asks for one first).
 {const so=$('settings-open');if(so)so.onclick=()=>window.IntuitionTalk?.settings();}
 $('ask').addEventListener('click',e=>{e.preventDefault();openTalk(false);});$('talk-chapter').onclick=e=>openTalk(e.currentTarget.dataset.pinned==='1');IntuitionTalk.flush();}
// Under the captions: 'Ask about chapter N' while the guide plays (on a device with a Gemini key), and a prominent
// 'Ask a question' on the end card when the investigation is over.
if(VIEW==='article'){const syncAsk=()=>{const b=$('talk-chapter'), st=IntuitionScene.getState?.(), ended=!!document.querySelector('.workspace.ended'), n=(st?.stage??0)+1;
 const on=!!window.IntuitionTalk&&!!current?.scene?.beats?.length&&(ended||IntuitionTalk.hasKey()&&!!st?.started);
 b.hidden=!on;b.classList.toggle('strong',ended);b.dataset.pinned=ended?'0':'1';const text=ended?'Ask a question':`Ask about chapter ${n}`;if(on&&b.textContent!==text)b.textContent=text;};setInterval(syncAsk,400);const ws=document.querySelector('.workspace');if(ws)new MutationObserver(syncAsk).observe(ws,{attributes:true,attributeFilter:['class']});}

/* The path: the curriculum, with requests sent as GitHub issues the morning worker reads. */
let curriculum=null, picks=new Map();
function updateTalk(){
 const guide=current?.id&&current.provider!=='fixture'?current.id:'example', title=current?.scene?.title?.replace(/\n/g,' ')||'';
 $('ask').href=issueURL('lab:question','Question: ',`guide: ${guide}\n\nWhat I'm wondering (one question works best):\n\n`);
 $('feedback').href=issueURL('lab:feedback',`Feedback: ${title}`.slice(0,120),`guide: ${guide}\n\nWhat worked:\n\nWhat was confusing:\n\n`);
 // Owner-only curation: Archive hides this guide from the home page (Restore lists it again). It opens a GitHub issue
 // that a workflow applies within a few minutes; issues from anyone else are ignored.
 const link=$('archive'), real=current?.id&&current.provider!=='fixture'&&current.provider!=='draft'&&publishedGuides().some(e=>e.id===current.id), archived=publishedGuides().some(e=>e.id===current?.id&&e.archived);
 link.hidden=$('archive-sep').hidden=!real;
 // On a guide from the learning track, Feature asks for it to be published to the main page.
 const feature=$('feature'), inTrack=ownerDevice&&!!requestedDraft&&drafts.some(d=>d.id===current?.id);feature.hidden=$('feature-sep').hidden=!(real&&!archived)&&!inTrack;
 if(real&&!archived)feature.href=issueURL('lab:feature',`Feature: ${title}`.slice(0,120),`guide: ${guide}\n\nMove this guide to the top of the home page.`);
 else if(inTrack)feature.href=issueURL('lab:feature',`Feature: ${title}`.slice(0,120),`guide: ${guide}\n\nPublish this guide from my learning track to the main page.`);
 if(real){
  const trackOnly=trackPublished.some(e=>e.id===current.id);
  if(trackOnly&&!archived)link.hidden=$('archive-sep').hidden=true;
  link.textContent=archived?'Restore':'Archive';
  link.href=issueURL(archived?'lab:unarchive':'lab:archive',`${archived?'Restore':'Archive'}: ${title}`.slice(0,120),
   `guide: ${guide}\n\n${archived?'Show this guide on the home page again.':'Hide this guide from the home page. It stays here and open by its link.'}`);
 }
}
function doneItem(item){return publishedGuides().find(e=>e.curriculum===item.id||norm(e.question)===norm(item.question));}
// Requests only make sense while the daily run is on; while paused, unexplored items just say so.
function requestFor(item){
 if(document.body.dataset.paused!=='no')return el('span',{className:'state wait',textContent:'Not yet'});
 if(picks.has(item.id))return el('a',{className:'state picked',href:picks.get(item.id),target:'_blank',rel:'noopener noreferrer',textContent:'Picked'});
 // Only items whose picture meets the quality bar can be picked; the rest wait for a redesign.
 if(item.ready)return el('a',{className:'state pill pick',target:'_blank',rel:'noopener noreferrer',textContent:'Pick for tomorrow',
  href:issueURL('lab:choose',`Pick next: ${item.id} ${item.question}`.slice(0,120),`curriculum: ${item.id}\n\n${item.question}\n\nPicked on the website. The next morning's run investigates this.`)});
 return el('span',{className:'state wait',textContent:'Later'});
}
// Drafts sit with the investigations: in the slot whose model they use, else in the chapter of their topic.
function draftFor(item,used){const d=drafts.find(x=>!used.has(x.id)&&x.kind===item.model);if(d)used.add(d.id);return d;}
// The investigations open for tomorrow's run, as the daily run sees them: one picture per guide, so a question whose
// picture a guide or draft already uses is dropped; ready ones in retry order, and a count of those still waiting for
// a picture. Shared by the Next panel.
function openItems(){
 if(!curriculum)return {ready:[],later:[]};
 const used=new Set(), pictured=i=>publishedGuides().some(e=>e.topic===i.model), open=curriculum.chapters.flatMap(c=>c.items).filter(i=>!doneItem(i)&&!pictured(i)&&!draftFor(i,used));
 return {ready:retryOrder(open.filter(i=>i.ready&&!triedItem(i))),later:open.filter(i=>!i.ready)};
}
// Every other reviewed investigation in one grid, newest first. Drafts live apart, in the owner's learning track.
function gallery(lead){
 const grid=el('div',{className:'thumbs'},...entries.filter(e=>e!==lead&&!e.archived).sort(newestFirst).map(cardFor));
 const shelf=[];
 // Archived investigations are kept and still open by direct link, but sit in a closed section off the main grid.
 const gone=entries.filter(e=>e.archived).sort(newestFirst);
 const archived=gone.length?[el('details',{className:'archived-shelf'},
  el('summary',{},el('span',{className:'chapter-title'},'Archived',el('span',{textContent:`${gone.length}`}))),
  el('p',{className:'drafts-note',textContent:'Set aside from the main list. Still here, and still open by their link.'}),
  el('div',{className:'thumbs'},...gone.map(cardFor)))]:[];
 return [grid,...shelf,...archived];
}
// Like the daily run, a question tried before with the same model, or answered by a draft, is not offered again.
// Never-tried items first in teaching order, then retries, the most recent early stop first (retry_order in lab/daily.py).
function retryOrder(items){const last=i=>attempts.reduce((k,a,j)=>norm(a.question)===norm(i.question)&&(a.status==='failed'||a.status==='interrupted')?j:k,-1), key=i=>last(i)<0?-1e9:-last(i);
 return [...items].sort((x,y)=>key(x)-key(y));}
// As in the daily run: an attempt that reached review counts; one that stopped early is retried until it has stopped twice.
function triedItem(i){const tries=attempts.filter(a=>norm(a.question)===norm(i.question)&&a.topic===i.model), early=tries.filter(a=>a.status==='failed'||a.status==='interrupted').length;
 return tries.length>early||early>=3||drafts.some(d=>norm(d.question||d.title)===norm(i.question));}
function renderPath(){
 if(!curriculum)return;
 const {ready,later}=openItems(), all=curriculum.chapters.flatMap(c=>c.items);
 const pick=[...picks.keys()].map(id=>all.find(i=>i.id===id)).find(i=>i&&i.model&&!doneItem(i));
 const next=pick||ready[0];
 // When nothing has a ready picture yet, name the next question that is waiting for one, so the section is never a bare placeholder.
 const coming=!next&&later.length?later[0]:null;
 labNext=queueFirst||next?.question||coming?.question||'';
 if(schedule?.enabled){
  put('next-pick',labActive?labQuestion:next?`${pick?'Your pick':'Next'}: ${next.question}`:coming?`Coming up: ${coming.question}`:'Nothing queued right now');
 }else put('next-pick',labActive?labQuestion:schedule?.state==='paused'?'New investigations are paused':schedule?.state==='blocked'?'Daily runs need setup':'Investigations are started by hand');
 // One-tap pick for a ready item; a waiting question has no picture to run yet, so it is named without a pick button. The rest of the queue sits behind a disclosure.
 $('next-pick-action')?.replaceChildren(...(!labActive&&schedule?.enabled&&next?[requestFor(next)]:[]));
 const restReady=ready.filter(i=>i!==next), restLater=later.filter(i=>i!==coming), count=restReady.length+restLater.length, more=$('next-more');
 if(more){
  $('next-list').replaceChildren(...restReady.map(i=>el('li',{},el('span',{className:'q',textContent:i.question}),requestFor(i))),
   ...restLater.map(i=>el('li',{className:'up-later-li'},el('span',{className:'q up-later',textContent:i.question}))));
  put('next-count',count?`${count} more waiting`:'');
  more.hidden=labActive||!count;
 }
 if(labPreview)labPreview.shown='';
}
async function loadPath(){
 try{curriculum=await (await fetch('curriculum.json')).json();}catch{return;}
 for(const issue of await labelled('lab:choose'))if(issue.state==='open'){const id=/curriculum:\s*([0-9]+\.[0-9]+)/.exec(issue.body)?.[1];if(id&&!picks.has(id))picks.set(id,issue.url);}
 renderPath();renderCards();
}




/* Sticky reading bar: appears once the headline scrolls away, with reading progress; out of reach while hidden. */
const readbar=$('readbar');
new IntersectionObserver(([e])=>{const on=!e.isIntersecting&&e.boundingClientRect.top<0;readbar.classList.toggle('on',on);readbar.inert=!on;}).observe($('title'));
addEventListener('scroll',()=>{const max=document.documentElement.scrollHeight-innerHeight;readbar.style.setProperty('--read',max>0?Math.min(1,scrollY/max):0);},{passive:true});


/* Installed app: offline copy through the service worker, and the owner's new-guide notifications.
   Capture pages are served from an insecure origin, so they never register it. */
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
// Only the deployed site installs the service worker: a local preview still loads ?v=dev scripts, which it would keep serving after edits.
const deployed=!document.querySelector('script[src*="?v=dev"]');
const worker='serviceWorker' in navigator&&isSecureContext&&deployed?navigator.serviceWorker.register('sw.js').catch(()=>null):Promise.resolve(null);
// A Home Screen app is not reloaded when it comes back to the front: iOS resumes the page as it was, possibly days
// old. So whenever the page comes back after a while (or every half hour while open), it asks the server which
// version is live and reloads into it, unless a guide is playing or a conversation or settings sheet is open.
const liveVersion=()=>(document.querySelector('script[src*="app.js?v="]')?.getAttribute('src')||'').split('?v=')[1]||'';
let hiddenAt=0, checking=false;
async function checkForUpdate(){
 if(!deployed||checking||document.hidden)return;checking=true;
 try{const html=await (await fetch(location.pathname+'?fresh='+Date.now(),{cache:'no-store'})).text(), v=(html.match(/app\.js\?v=([^"&]+)/)||[])[1];
  const busy=document.querySelector('.voice-sheet')||window.IntuitionScene?.getState?.()?.mode==='playing';
  if(v&&v!==liveVersion()&&!busy)location.reload();}catch{}
 checking=false;
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(Date.now()-hiddenAt>60000)checkForUpdate();});
addEventListener('pageshow',e=>{if(e.persisted)checkForUpdate();});
setInterval(checkForUpdate,30*60*1000);
const keyBytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
function notifyPanel(message,subscription,github){
 put('notify-msg',message);
 const link=$('notify-github');link.hidden=!github;if(github)link.href=github;
 $('notify-share').hidden=!subscription;
 if(subscription){$('notify-code').value=JSON.stringify(subscription);put('notify-copy','Copy');}
 $('notify-panel').hidden=false;
}
// Seals a subscription so that only the lab's Mac can open it (web/push.json's inbox key): ECDH on P-256, HKDF-SHA256
// with the label below, then AES-256-GCM, as scripts/push.mjs unseal expects. The public issue shows only the seal.
const b64u=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function sealFor(inboxPublic,data){
 const subtle=crypto.subtle, inbox=await subtle.importKey('raw',keyBytes(inboxPublic),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const pair=await subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const bits=await subtle.deriveBits({name:'ECDH',public:inbox},pair.privateKey,256), hkdf=await subtle.importKey('raw',bits,'HKDF',false,['deriveKey']);
 const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:new TextEncoder().encode('intuition-lab inbox v1')},hkdf,{name:'AES-GCM',length:256},false,['encrypt']);
 const ct=await subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(data)));
 return {epk:b64u(await subtle.exportKey('raw',pair.publicKey)),salt:b64u(salt),iv:b64u(iv),ct:b64u(ct)};
}
// The sign-up request: a prefilled GitHub issue carrying the sealed subscription; the lab opens it, adds the device,
// sends a welcome notification and closes the issue.
const signupURL=sealed=>issueURL('lab:push','Notifications for a new device',
 `<!-- intuition-push -->\nThis asks Intuition Lab to send new-guide notifications to a device. Its details are sealed, so only the lab can read them.\n\n\`\`\`\n${JSON.stringify(sealed)}\n\`\`\``);
async function notifySetup(){
 if(!standalone||!('PushManager' in window)||!(await worker))return;
 const button=$('notify-open'),ready=navigator.serviceWorker.ready;
 if(!(await ready).pushManager)return;
 if(await (await ready).pushManager.getSubscription().catch(()=>null))button.textContent='Notifications are on';
 button.hidden=false;
 button.onclick=async()=>{
  try{
   if(await Notification.requestPermission()!=='granted')return notifyPanel('Notifications are off. Allow them for Intuition Lab in Settings, then try again.');
   const push=(await ready).pushManager;
   let subscription=await push.getSubscription();
   const keys=await (await fetch('push.json',{cache:'no-store'})).json();
   if(!subscription)subscription=await push.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(keys.publicKey)});
   button.textContent='Notifications are on';
   if(!keys.inbox||!crypto.subtle)return notifyPanel('Send this code to the lab’s owner to turn on notifications.',subscription);
   // A phone opens a new page only from a fresh tap, so GitHub opens from the panel's button.
   notifyPanel('Tap the button, then Create on GitHub. A welcome notification arrives once the lab reads it, within a few hours.',null,signupURL(await sealFor(keys.inbox,subscription.toJSON())));
  }catch(error){notifyPanel(`Notifications could not be turned on (${error.name||'error'}).`);}
 };
 $('notify-copy').onclick=async()=>{
  const code=$('notify-code');
  try{await navigator.clipboard.writeText(code.value);}catch{code.select();document.execCommand('copy');}
  put('notify-copy','Copied');
 };
}

/* Start, once everything above is declared. Guide pages need no curriculum or GitHub issues; the learning tree draws
   itself (tree.js). */
// The learning track's link shows only on the owner's devices; elsewhere its page sends you home.
if(ownerDevice)$('track-open').hidden=false;
if(VIEW==='track'){if(ownerDevice)$('track-open').setAttribute('aria-current','page');else location.replace('./');}
if(VIEW==='tree'){$('tree-open')?.setAttribute('aria-current','page');window.IntuitionTree?.show();}
else{
 requestAnimationFrame(thumbLoop);addEventListener('resize',()=>paintThumbs(true));
 loadPublished();refreshDashboard();setInterval(refreshDashboard,60000);
 if(VIEW==='home'){startLab();loadPath();setInterval(()=>{renderNext();renderPath();},30000);}
}
notifySetup().catch(()=>{});
