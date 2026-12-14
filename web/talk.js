// Talk: a live voice conversation with the lab's editors through the Gemini Live API. The browser talks to Gemini
// directly; the Gemini key (and an optional GitHub token for sending conversations) stays on this device. The model is
// told what is on screen, and every conversation is kept in this browser as it grows and then sent to the lab as a
// GitHub issue labelled lab:talk, which the daily round reads as questions and feedback on the guide.
(()=>{
const HOST='generativelanguage.googleapis.com';
const SOCKET=`wss://${HOST}/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent`;
const REPO='eman2XR/intuition-lab';
const KEYS={gemini:'intuition-gemini-key',github:'intuition-github-token',model:'intuition-gemini-model',narrator:'intuition-narrator-model',voice:'intuition-narrator-voice',outbox:'intuition-talks'};
const MARK='<!-- intuition-talk -->';
const RULES=`You are one of the editors of Intuition Lab, a small website of short animated guides that explain physics and other science to curious adults, mostly beginners. You are talking with a reader live, by voice, about the guide they are watching.
- Answer in plain spoken English, briefly (two or three sentences), unless they ask for more.
- Start from things people can see, feel or measure. Say what any technical word means the first time you use it.
- Answer why, not only what. Build on the guide's own pictures and chapters when that helps.
- Avoid stock comparisons such as balloons or raisin bread.
- If you are not sure of a fact, say so. Never invent one.
- If they give feedback about the guide, its pictures, its words or the site (something confusing, wrong, missing, or something they liked or want changed), confirm it back in one short sentence that begins with the word "Noted:", and say the lab will look at it. Begin with "Noted:" only for feedback.`;

const get=k=>{try{return localStorage.getItem(k)||'';}catch{return '';}};
const put=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k);}catch{}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

// A one-time setup link (#gemini=KEY, #github=TOKEN) saves them on this device and removes them from the address.
function readSetupLink(){
 const h=new URLSearchParams(location.hash.slice(1));let used=false;
 for(const [name,key] of [['gemini',KEYS.gemini],['github',KEYS.github]])if(h.get(name)){put(key,h.get(name).trim());h.delete(name);used=true;}
 if(used){put(KEYS.model,'');const rest=h.toString();history.replaceState(null,'',location.pathname+location.search+(rest?'#'+rest:''));}
}

// What the page says is on screen: {page, guide, title, section:{index,title}, text}. app.js registers it.
let contextFn=()=>({page:'home',text:'The reader is on the home page of Intuition Lab.'});

// The newest model that supports live conversation, preferring native audio, or a readable error.
async function findModel(key){
 let res;try{res=await fetch(`https://${HOST}/v1beta/models?pageSize=200`,{headers:{'x-goog-api-key':key}});}catch{throw new Error('Gemini could not be reached.');}
 if(!res.ok)throw new Error(res.status===400||res.status===403?'Gemini did not accept this key.':`Gemini answered ${res.status}.`);
 const models=((await res.json()).models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('bidiGenerateContent'));
 if(!models.length)throw new Error('This key has no live-conversation model.');
 const rank=m=>(/native-audio/.test(m.name)?2:0)+(/preview/.test(m.name)?0:1);
 models.sort((a,b)=>rank(b)-rank(a)||b.name.localeCompare(a.name));
 return models[0].name.replace(/^models\//,'');
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s);}
// Averages microphone samples down to 16 kHz, 16-bit, as Gemini expects.
function toPcm16(samples,rate){
 const step=rate/16000, out=new Int16Array(Math.floor(samples.length/step));
 for(let i=0;i<out.length;i++){let sum=0,n=0;for(let j=Math.floor(i*step);j<Math.floor((i+1)*step)&&j<samples.length;j++,n++)sum+=samples[j];
  const v=Math.max(-1,Math.min(1,n?sum/n:0));out[i]=v<0?v*0x8000:v*0x7fff;}
 return new Uint8Array(out.buffer);
}

/* The outbox: conversations kept in this browser until the lab has them. */
const outbox=()=>{try{return JSON.parse(localStorage.getItem(KEYS.outbox)||'[]');}catch{return [];}};
const saveOutbox=list=>{try{localStorage.setItem(KEYS.outbox,JSON.stringify(list.slice(-20)));}catch{}};
function keep(talk){const list=outbox().filter(t=>t.talkId!==talk.talkId);list.push(talk);saveOutbox(list);}
const drop=id=>saveOutbox(outbox().filter(t=>t.talkId!==id));
// Waiting conversations: finished, or left open more than 90 seconds ago (a reload or a closed tab).
const waiting=()=>outbox().filter(t=>!t.sent&&(!t.liveUntil||t.liveUntil<Date.now()));
function kindOf(turns){const fb=turns.some(t=>t.who==='editor'&&/^\s*noted\b/i.test(t.text)), q=turns.some(t=>t.who==='you'&&/\?\s*$/.test(t.text));return fb?(q?'mixed':'feedback'):'question';}
function issueOf(talk){
 const where=talk.section?` · chapter ${talk.section.index+1}`:'';
 const title=`Talk: ${talk.title||'Intuition Lab'}${where}`.slice(0,120);
 const head=`${MARK}\nA voice conversation with the editors (${talk.kind}), from ${talk.page==='guide'?`the guide page${where}`:'the home page'}.\n\n`;
 return {title,head,json:t=>'```json\n'+JSON.stringify(t,null,1)+'\n```'};
}
// Without a token, a prefilled GitHub issue the owner sends; long conversations keep their latest turns.
function issueLink(talk){
 const {title,head,json}=issueOf(talk);let t={...talk},body=head+json(t);
 while(body.length>5500&&t.turns.length>2){t={...t,turns:t.turns.slice(1),trimmed:(t.trimmed||0)+1};body=head+json(t);}
 if(body.length>5500)body=body.slice(0,5490)+'\n```';
 return `https://github.com/${REPO}/issues/new?${new URLSearchParams({title,body,labels:'lab:talk'})}`;
}
async function post(talk){
 const token=get(KEYS.github);if(!token)return false;
 const {title,head,json}=issueOf(talk);
 try{const r=await fetch(`https://api.github.com/repos/${REPO}/issues`,{method:'POST',headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json'},body:JSON.stringify({title,body:head+json(talk),labels:['lab:talk']})});
  if(!r.ok)return false;drop(talk.talkId);return true;}catch{return false;}
}
// Sends waiting conversations when this device has a token.
async function flush(){if(!get(KEYS.github))return;for(const t of waiting())await post(t);}

function modelLine(c){return [c.text,c.pinned?`\nThe reader opened this conversation from the button on chapter ${c.section.index+1}, "${c.section.title}", so take their words as being about that chapter unless they say otherwise.`:''].join('');}

// Opens the conversation sheet. Call it from a tap, so the microphone and sound can start.
function open(opts={}){
 if(document.querySelector('.voice-sheet'))return;
 readSetupLink();
 const context={...contextFn(),pinned:!!opts.pinned};
 if(context.pinned&&!context.section)context.pinned=false;
 const sheet=document.createElement('div');sheet.className='voice-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','Talk to the editors');
 const about=context.pinned?`Chapter ${context.section.index+1}: ${context.section.title}`:context.title||'Intuition Lab';
 sheet.innerHTML=`<div class="voice-head"><div><p class="voice-title">Talk to the editors</p><p class="voice-about">${esc(about)}</p></div><span class="voice-status">Connecting…</span></div>
  <p class="voice-hint">${context.pinned?'Ask about this chapter, or say what to change in it.':context.page==='lab'?'Ask a question, suggest something to investigate, or give feedback.':'Ask a question about the guide, or tell us what to improve.'} Voices nearby can be picked up too.</p>
  <div class="voice-log" aria-live="polite"></div>
  <form class="voice-form" autocomplete="off"><input name="t" type="text" enterkeyhint="send" placeholder="Speak, or type here" aria-label="Type a question or feedback"><button type="submit" class="pill">Send</button></form>
  <div class="voice-actions"><button type="button" class="pill voice-mute" aria-pressed="false">Mute mic</button><button type="button" class="pill send voice-end">End</button></div>`;
 document.body.appendChild(sheet);
 const status=sheet.querySelector('.voice-status'), log=sheet.querySelector('.voice-log'), mute=sheet.querySelector('.voice-mute');
 const turns=[], talkId=`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`, startedAt=new Date().toISOString();
 let live=null, ended=false, lastSection=context.section?.index;
 const note=html=>log.insertAdjacentHTML('beforeend',`<p class="voice-note">${html}</p>`);
 const record=open=>{
  const said=turns.filter(t=>t.text.trim());if(!said.length)return null;
  const now=contextFn(), talk={talkId,startedAt,endedAt:open?null:new Date().toISOString(),device:/iPhone|iPad|Android/.test(navigator.userAgent)?'phone or tablet':'computer',
   page:context.page,guide:context.guide||null,title:context.title||null,url:location.origin+location.pathname+location.search,
   section:context.section?{index:context.section.index,title:context.section.title}:null,pinned:context.pinned,endSection:now.section?{index:now.section.index,title:now.section.title}:null,
   kind:kindOf(said),model:live?.model||null,turns:said.map(({who,text,chapter})=>({who,text:text.trim(),chapter}))};
  if(open)talk.liveUntil=Date.now()+90000;keep(talk);return talk;};
 const onHide=()=>record(false);window.addEventListener('pagehide',onHide);
 function say(who,text){
  if(!text)return;const last=turns[turns.length-1];
  if(last&&last.who===who&&!last.done)last.text+=text;else turns.push({who,text,done:false,chapter:(contextFn().section?.index??-1)+1||null});
  const t=turns[turns.length-1];let line=log.querySelector(`[data-i="${turns.length-1}"]`);
  if(!line){line=document.createElement('p');line.className=`voice-line ${who}`;line.dataset.i=String(turns.length-1);log.appendChild(line);}
  line.innerHTML=`<b>${who==='you'?'You':'Editor'}</b> ${esc(t.text.trim())}`;log.scrollTop=log.scrollHeight;
 }
 const closeTurns=()=>{turns.forEach(t=>t.done=true);if(!ended)record(true);};
 // When the reader moves to another chapter, the model hears where they are now, without being asked to answer.
 const watch=setInterval(()=>{const c=contextFn();if(!live?.ready||ended||context.pinned||c.section?.index===lastSection)return;lastSection=c.section?.index;
  live.context(`[Screen update, do not reply to this] The reader is now on ${c.section?`chapter ${c.section.index+1}, "${c.section.title}"`:'another part of the page'}.`);},1000);
 async function end(){
  if(ended)return;ended=true;clearInterval(watch);live?.close();window.removeEventListener('pagehide',onHide);
  const talk=record(false);
  if(!talk){sheet.remove();return;}
  if(await post(talk)){sheet.remove();return;}
  // No token on this device: the reader sends it with one tap on GitHub, or it waits here for later.
  status.textContent='Ended';sheet.querySelector('.voice-form').remove();sheet.querySelector('.voice-actions').innerHTML=
   `<a class="pill send voice-send" target="_blank" rel="noopener noreferrer" href="${esc(issueLink(talk))}">Send to the lab</a><button type="button" class="pill voice-close">Not now</button>`;
  note('Sending opens a GitHub issue with this conversation; the next daily round reads it.');
  sheet.querySelector('.voice-send').addEventListener('click',()=>{const list=outbox();const t=list.find(x=>x.talkId===talk.talkId);if(t){t.sent=true;saveOutbox(list);}setTimeout(()=>sheet.remove(),300);});
  sheet.querySelector('.voice-close').addEventListener('click',()=>sheet.remove());
  // Saving a GitHub token once here sends this conversation, any waiting ones, and every later one when End is tapped.
  const tf=document.createElement('form');tf.className='voice-keys voice-token';tf.autocomplete='off';
  tf.innerHTML=`<label>Or send it from here, now and from now on<input name="h" type="password" autocomplete="off" placeholder="GitHub token"><small>A token that can create issues in ${REPO}, saved on this device only. After that, End sends each conversation for you.</small></label><button type="submit" class="pill">Save token and send</button>`;
  sheet.querySelector('.voice-actions').before(tf);
  tf.addEventListener('submit',async e=>{e.preventDefault();const h=tf.h.value.trim();if(!h)return;put(KEYS.github,h);
   if(await post(talk)){tf.remove();note('Sent. From now on, End sends each conversation for you.');flush();setTimeout(()=>sheet.remove(),1500);}
   else{put(KEYS.github,'');note('GitHub did not accept that token. Check that it can create issues in this repository.');}});
 }
 sheet.querySelector('.voice-end').addEventListener('click',end);
 sheet.addEventListener('keydown',e=>{if(e.key==='Escape')end();});
 mute.addEventListener('click',()=>{const on=mute.getAttribute('aria-pressed')!=='true';mute.setAttribute('aria-pressed',String(on));mute.textContent=on?'Unmute mic':'Mute mic';live?.mute(on);});
 sheet.querySelector('.voice-form').addEventListener('submit',e=>{
  e.preventDefault();const text=e.target.t.value.trim();if(!text||!live?.ready)return;e.target.t.value='';closeTurns();say('you',text);closeTurns();live.text(text);});
 // Conversations an earlier visit did not send.
 const left=waiting();
 if(left.length&&!get(KEYS.github))note(`${left.length===1?'One earlier conversation was':`${left.length} earlier conversations were`} not sent. `+left.map(t=>`<a target="_blank" rel="noopener noreferrer" href="${esc(issueLink(t))}" data-talk="${esc(t.talkId)}">Send ${esc(t.title||'it')}</a>`).join(' · '));
 log.querySelectorAll('a[data-talk]').forEach(a=>a.addEventListener('click',()=>{const list=outbox();const t=list.find(x=>x.talkId===a.dataset.talk);if(t){t.sent=true;saveOutbox(list);}a.replaceWith('sent');}));
 const key=get(KEYS.gemini);
 if(!key){status.textContent='Needs a key';askKey(sheet,note,()=>{sheet.remove();open(opts);});return end;}
 flush();
 // Ask for the microphone at once, while the tap that opened the sheet still counts as the reader's own action:
 // browsers only show their permission prompt for a page action they can tie to a tap. The stream waits for the
 // connection.
 // The page's audio starts on the tap too, so iPhones let it play.
 // A guide that played sound set the iPhone's audio to playback only, which cannot record; a conversation needs both.
 try{if(navigator.audioSession)navigator.audioSession.type='play-and-record';}catch{}
 const audioCtx=new AC();audioCtx.resume().catch(()=>{});
 const micAsk=navigator.mediaDevices?.getUserMedia?navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}}).catch(e=>e):Promise.resolve(new Error('unsupported'));
 connect(key,`${RULES}\n\nWhat the reader is looking at:\n${modelLine(context)}`,{
  status:s=>status.textContent=s, heard:t=>say('you',t), spoke:t=>say('editor',t), turnDone:closeTurns,
  note:m=>note(esc(m)), micAsk, ctx:audioCtx, failed:m=>{status.textContent='Not connected';note(esc(m));micAsk.then(x=>x?.getTracks?.().forEach(t=>t.stop()));audioCtx.close().catch(()=>{});}
 }).then(l=>{live=l;if(ended)l?.close();});
 return end;
}

// Asks for the Gemini key (and an optional GitHub token) inside the sheet, and tests the key before saving it.
function askKey(sheet,note,done){
 sheet.querySelector('.voice-form').remove();sheet.querySelector('.voice-mute').remove();
 const form=document.createElement('form');form.className='voice-keys';form.autocomplete='off';
 form.innerHTML=`<label>Gemini API key<input name="g" type="password" required autocomplete="off"></label>
  <label>GitHub token, optional<input name="h" type="password" autocomplete="off"><small>With a token that can create issues in ${REPO}, conversations are sent for you. Without one, you send each with a tap on GitHub.</small></label>
  <button type="submit" class="pill send">Save and test</button>`;
 sheet.querySelector('.voice-log').after(form);
 note('Both stay on this device only. Restrict the key to this site’s address in the Google Cloud console. You can change them later in Settings, at the foot of the page.');
 form.addEventListener('submit',async e=>{e.preventDefault();const g=form.g.value.trim(), h=form.h.value.trim();
  try{const model=await findModel(g);put(KEYS.gemini,g);put(KEYS.model,model);if(h)put(KEYS.github,h);done();}catch(err){note(esc(err.message));}});
}

const AC=window.AudioContext||window.webkitAudioContext;
// Talk answers and narration are levelled to one loudness, since Gemini's conversational voice comes out louder than
// its narration: each stream keeps a running measure of its spoken level (silence ignored), and a gain brings it to
// the same target.
const SPEECH_LEVEL=.1;
function leveller(ctx){
 const g=ctx.createGain();g.connect(ctx.destination);let energy=0,count=0;
 return {node:g,feed(ch){
  let sum=0,n=0;for(let i=0;i<ch.length;i++){const v=ch[i];if(v>.01||v<-.01){sum+=v*v;n++;}}
  if(n<200)return;energy+=sum;count+=n;if(count>24000*20){energy/=2;count/=2;}
  const k=Math.min(3,Math.max(.2,SPEECH_LEVEL/Math.sqrt(energy/count)));g.gain.setTargetAtTime(k,ctx.currentTime,.05);}};
}
async function connect(key,instruction,on){
 let model;try{model=get(KEYS.model)||await findModel(key);put(KEYS.model,model);}catch(err){on.failed(err.message);return null;}
 const ctx=on.ctx||new AC();ctx.resume();
 let playAt=0, mic=null, muted=false, captureCtx=null;const playing=new Set(), out=leveller(ctx);
 const ws=new WebSocket(`${SOCKET}?key=${encodeURIComponent(key)}`);
 const send=m=>{if(ws.readyState===1)ws.send(JSON.stringify(m));};
 const live={model,ready:false,
  text(t){send({clientContent:{turns:[{role:'user',parts:[{text:t}]}],turnComplete:true}});},
  context(t){send({clientContent:{turns:[{role:'user',parts:[{text:t}]}],turnComplete:false}});},
  mute(on){muted=on;},
  close(){mic?.getTracks().forEach(t=>t.stop());captureCtx?.close().catch(()=>{});try{if(navigator.audioSession)navigator.audioSession.type='auto';}catch{}playing.forEach(s=>{try{s.stop();}catch{}});if(ws.readyState<=1)ws.close();ctx.close().catch(()=>{});}};
 function playPcm(b64){
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)), pcm=new Int16Array(bytes.buffer,0,Math.floor(bytes.length/2));
  const buf=ctx.createBuffer(1,pcm.length,24000), ch=buf.getChannelData(0);for(let i=0;i<pcm.length;i++)ch[i]=pcm[i]/0x8000;
  out.feed(ch);const src=ctx.createBufferSource();src.buffer=buf;src.connect(out.node);playAt=Math.max(playAt,ctx.currentTime+.05);src.start(playAt);playAt+=buf.duration;
  playing.add(src);src.onended=()=>playing.delete(src);
 }
 async function startMic(){
  on.status('Allow the microphone, or type');
  try{
   const got=await (on.micAsk||navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}}));if(got instanceof Error)throw got;mic=got;
   // Some phones run the microphone at a different rate from the page's audio, which a single context cannot mix;
   // then the microphone gets a context of its own at its own rate.
   let cap=ctx,src;
   try{src=cap.createMediaStreamSource(mic);}catch{const rate=mic.getAudioTracks()[0]?.getSettings?.().sampleRate;cap=new AC(rate?{sampleRate:rate}:undefined);captureCtx=cap;await cap.resume().catch(()=>{});src=cap.createMediaStreamSource(mic);}
   let chunks=[],count=0;
   const take=data=>{chunks.push(data);count+=data.length;if(count<cap.sampleRate/10)return;
    const all=new Float32Array(count);let at=0;for(const c of chunks){all.set(c,at);at+=c.length;}chunks=[];count=0;
    if(!muted)send({realtimeInput:{audio:{data:base64(toPcm16(all,cap.sampleRate)),mimeType:'audio/pcm;rate=16000'}}});};
   // An audio worklet where it works; otherwise the older script processor, which every browser still runs.
   try{await cap.audioWorklet.addModule('pcm-capture.js');const node=new AudioWorkletNode(cap,'intuition-capture');node.port.onmessage=e=>take(e.data);src.connect(node);}
   catch{const sp=cap.createScriptProcessor(4096,1,1),quiet=cap.createGain();quiet.gain.value=0;sp.onaudioprocess=e=>take(new Float32Array(e.inputBuffer.getChannelData(0)));src.connect(sp);sp.connect(quiet);quiet.connect(cap.destination);}
   on.status('Listening');
  }catch(err){
   // Safari remembers a refusal for the site and does not ask again, so say where to turn it back on.
   const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1), app=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
   const how=err?.name==='NotAllowedError'?(ios?(app?'The microphone is blocked for this app. In the iPhone’s Settings, open Apps, then Safari, then Microphone, and choose Ask or Allow; then end and reopen this conversation.':'The microphone is blocked for this site. Tap the page menu (aA, or the icon left of the address), choose Website Settings, set Microphone to Ask or Allow, then end and reopen this conversation.'):'The microphone is blocked for this site. Allow it from the icon by the address bar, then end and reopen this conversation.'):err?.name==='NotReadableError'||err?.name==='NotFoundError'?'The microphone is in use by another app, or not available. Close any call or recording and try again.':`This browser could not start the microphone (${String(err?.name||'error')}: ${String(err?.message||'').slice(0,120)}).`;
   on.note(how+' You can type instead.');on.status('Type your question');}
 }
 ws.onopen=()=>send({setup:{model:`models/${model}`,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:get(KEYS.voice)||'Algenib'}}}},systemInstruction:{parts:[{text:instruction}]},inputAudioTranscription:{},outputAudioTranscription:{}}});
 ws.onmessage=async e=>{
  let msg;try{msg=JSON.parse(typeof e.data==='string'?e.data:await e.data.text());}catch{return;}
  if(msg.setupComplete){live.ready=true;startMic();return;}
  const sc=msg.serverContent;if(!sc)return;
  if(sc.inputTranscription?.text)on.heard(sc.inputTranscription.text);
  if(sc.outputTranscription?.text)on.spoke(sc.outputTranscription.text);
  for(const p of sc.modelTurn?.parts||[])if(p.inlineData?.data){playPcm(p.inlineData.data);on.status('Speaking');}
  if(sc.interrupted){playing.forEach(s=>{try{s.stop();}catch{}});playAt=0;}
  if(sc.turnComplete){on.turnDone();on.status(mic?'Listening':'Type your question');}
 };
 ws.onclose=e=>{if(!live.ready){put(KEYS.model,'');on.failed(e.reason||'Gemini closed the connection. Check the key.');}else on.status('Ended');};
 return live;
}

// Narration: a film guide's subtitles read aloud live by a Gemini voice, on a device that keeps a Gemini key. A film
// whose narration flows (narration.flow) is read a section at a time, as one passage, so it is told like a story rather
// than as a list of separate statements; the audio is cut back into sentences at its pauses, and each sentence starts
// when the film reaches its subtitle, or straight after the one before if that one runs long. Other films are read a
// line at a time. The quickest live model is used, on two connections so the reading keeps ahead of the film; the audio
// is kept for replays. Pausing the film pauses the voice, and a jump starts again from the next line.
const NARRATOR='You are the narrator of a science documentary, telling it like a story to someone you want to keep listening: warm, engaged and unhurried, with natural, varied intonation and gentle emphasis on the words that matter, a natural pause at each full stop and a shorter one at commas, each sentence flowing on from the one before. Never flat or sing-song, never surprised or excited. Read each passage exactly as written, word for word. Never add, drop or change a word, never answer or comment, and say nothing else.';
// For a narration read a line at a time: one line per message, and nothing more.
const LINE_NARRATOR='You are the narrator of a calm science documentary film. Each message you receive is the next line of the script. Read it aloud exactly as written, word for word, in an even, clear, unhurried voice. Never add, drop or change a word, never continue the story, never answer or comment, and say nothing else.';
const RATE=24000;
// Words in a text; curly apostrophes count as straight ones, so a transcript's "don’t" is one word, as in the script.
const wordsOf=t=>(t.replace(/[’‘]/g,"'").match(/[\p{L}\p{N}']+/gu)||[]).length;
// How many more words than the script the transcript may hold before the voice counts as going on past it: numbers
// are spoken as several words ("0.31", "150"), so the allowance grows with the passage.
const overrun=n=>n+4+Math.ceil(n*.2);
async function narratorModel(key){
 let res;try{res=await fetch(`https://${HOST}/v1beta/models?pageSize=200`,{headers:{'x-goog-api-key':key}});}catch{throw new Error('Gemini could not be reached.');}
 if(!res.ok)throw new Error(`Gemini answered ${res.status}.`);
 const live=((await res.json()).models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('bidiGenerateContent')).map(m=>m.name.replace(/^models\//,'')).filter(n=>/flash-live/.test(n));
 live.sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
 return live[0]||findModel(key);
}
function narrator({id,voice,lines,flow}){
 const key=get(KEYS.gemini), clips=lines.map(()=>({parts:[],asked:false,done:false})), sources=new Set(), log=[];
 // A passage is a whole section when the narration flows, otherwise one line.
 const passageEnd=i=>{let j=i+1;if(flow)while(j<lines.length&&lines[j].chapter===lines[i].chapter)j++;return j;};
 const expect=i=>(lines[i].say||lines[i].text).length/16;
 const AHEAD=flow?2:4, LATE=flow?6:2, socks=[];
 let want=0, closed=false, tries=0, model=null, ctx=null, lv=null, playAt=0, on=-1, played=-1, last=null, paused=true, pausedAt=0;
 const pcmOf=b64=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Int16Array(bytes.buffer,0,bytes.length>>1);};
 const lineAt=t=>{let i=-1;for(let k=0;k<lines.length&&lines[k].start<=t;k++)i=k;return i;};
 function queue(pcm){
  const buf=ctx.createBuffer(1,pcm.length,RATE), ch=buf.getChannelData(0);for(let i=0;i<pcm.length;i++)ch[i]=pcm[i]/0x8000;
  if(lv?.ctx!==ctx)lv={ctx,...leveller(ctx)};lv.feed(ch);const src=ctx.createBufferSource();src.buffer=buf;src.connect(lv.node);playAt=Math.max(playAt,ctx.currentTime+.03);src.start(playAt);playAt+=buf.duration;
  sources.add(src);src.onended=()=>sources.delete(src);
 }
 const add=(i,pcm)=>{if(!pcm.length)return;clips[i].parts.push(pcm);if(on===i&&ctx)queue(pcm);};
 // Splits a passage's audio into its sentences as it arrives: a sentence ends at a pause of at least a quarter of a
 // second once it has run most of its expected length, and the cut falls in the middle of the pause.
 function take(job,pcm){
  for(let o=0;o<pcm.length;o+=480){const w=pcm.subarray(o,Math.min(o+480,pcm.length));let pk=0;for(let k=0;k<w.length;k++){const v=w[k]<0?-w[k]:w[k];if(v>pk)pk=v;}
   job.peak=Math.max(job.peak,pk);
   if(pk<Math.max(300,.06*job.peak)){job.pend.push(w);job.quiet+=w.length/RATE;continue;}
   if(job.pend.length){const n=job.pend.reduce((a,b)=>a+b.length,0),q=new Int16Array(n);let at=0;for(const b of job.pend){q.set(b,at);at+=b.length;}job.pend=[];
    if(job.quiet>=.25&&job.speech>=.6*expect(job.cur)&&job.cur<job.to-1){const h=q.length>>1;add(job.cur,q.subarray(0,h));clips[job.cur].done=true;log.push({line:job.cur,said:+job.speech.toFixed(2)});job.cur++;job.speech=0;add(job.cur,q.subarray(h));}
    else add(job.cur,q);
    job.quiet=0;}
   job.speech+=w.length/RATE;add(job.cur,w);}
 }
 function finish(job){for(const b of job.pend)add(job.cur,b);job.pend=[];log.push({line:job.cur,said:+job.speech.toFixed(2)});for(let i=job.from;i<job.to;i++)clips[i].done=true;}
 // Gives each idle connection the next passage still to be read, from the line the film is at.
 function pump(){
  for(const s of socks){if(!s.ready||s.job)continue;
   let i=want;while(i<lines.length&&clips[i].asked)i++;
   if(i>=lines.length)return;
   // No further ahead than AHEAD passages past the one the film is in.
   let lim=want;for(let k=0;k<AHEAD;k++)lim=passageEnd(lim);if(i>=lim)return;
   let to=passageEnd(i);for(let k=i;k<to;k++)if(clips[k].asked){to=k;break;}
   for(let k=i;k<to;k++)clips[k].asked=true;
   s.job={from:i,to,cur:i,speech:0,quiet:0,pend:[],peak:1,words:wordsOf(lines.slice(i,to).map(l=>l.say||l.text).join(' '))};
   s.ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text:lines.slice(i,to).map(l=>l.say||l.text).join(' ')}]}],turnComplete:true}}));}
 }
 async function connect(){
  tries++;try{model=model||get(KEYS.narrator)||await narratorModel(key);put(KEYS.narrator,model);}catch{return;}
  if(closed)return;
  const s={ws:new WebSocket(`${SOCKET}?key=${encodeURIComponent(key)}`),ready:false,job:null};socks.push(s);
  s.ws.onopen=()=>s.ws.send(JSON.stringify({setup:{model:`models/${model}`,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice||'Algenib'}}}},systemInstruction:{parts:[{text:flow?NARRATOR:LINE_NARRATOR}]},outputAudioTranscription:{}}}));
  s.ws.onmessage=async e=>{
   let msg;try{msg=JSON.parse(typeof e.data==='string'?e.data:await e.data.text());}catch{return;}
   if(msg.setupComplete){s.ready=true;tries=0;pump();return;}
   const sc=msg.serverContent;if(!sc||!s.job)return;
   // Anything said past the words asked for is dropped.
   if(sc.outputTranscription?.text){s.job.heard=(s.job.heard||'')+sc.outputTranscription.text;if(wordsOf(s.job.heard)>overrun(s.job.words))s.job.over=true;}
   if(!s.job.over)for(const p of sc.modelTurn?.parts||[])if(p.inlineData?.data)take(s.job,pcmOf(p.inlineData.data));
   if(sc.turnComplete){finish(s.job);s.job=null;pump();}
  };
  // A connection that ends (its time limit, the network) is opened again when the film next needs a line.
  s.ws.onclose=()=>{if(!s.ready){put(KEYS.narrator,'');model=null;}
   if(s.job){for(let i=s.job.cur;i<s.job.to;i++)if(!clips[i].parts.length&&on!==i)clips[i].asked=false;s.job=null;}
   const k=socks.indexOf(s);if(k>=0)socks.splice(k,1);};
 }
 function reset(time){
  sources.forEach(x=>{try{x.stop();}catch{}});sources.clear();playAt=0;on=-1;
  const cur=lineAt(time);played=Math.max(-1,cur>=0&&time-lines[cur].start>.6?cur:cur-1);
 }
 for(let k=0;k<(flow?2:1);k++)connect();
 return {id,log,
  step(time,playing){
   const cur=lineAt(time);want=Math.max(0,cur);
   if(socks.length<(flow?2:1)&&!closed&&playing&&tries<4)connect();
   pump();
   if(!playing){if(!paused){paused=true;pausedAt=time;ctx?.suspend?.().catch(()=>{});}return;}
   // The audio context is made on the tap that starts the film, so phones let it play.
   if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();}
   if(paused){paused=false;if(last===null||Math.abs(time-pausedAt)>.3)reset(time);ctx.resume?.().catch(()=>{});}
   else if(time<last-.05||time>last+1)reset(time);
   last=time;
   // The next line to speak once the film has reached it; in a flowing passage, it follows on from the one before.
   const nx=played+1;
   const lead=flow&&nx>0&&played===nx-1&&lines[nx].chapter===lines[nx-1].chapter?.5:0;
   if(nx>=0&&nx<lines.length&&lines[nx].start-lead<=time){const c=clips[nx],late=time-lines[nx].start;
    if(c.parts.length&&(!flow||nx===0||clips[nx-1].done||!clips[nx-1].asked||played<nx-1)){played=on=nx;if(!flow&&playAt>ctx.currentTime)playAt+=.15;
     log.push({line:nx,film:+time.toFixed(2),at:+(time+Math.max(0,playAt-ctx.currentTime)).toFixed(2)});for(const p of c.parts)queue(p);}
    else if(late>LATE&&(!c.asked||c.done))played=nx;}
   if(cur>played+1&&!flow)played=cur-1;
  },
  stop(){closed=true;for(const s of socks)try{s.ws.close();}catch{}sources.forEach(x=>{try{x.stop();}catch{}});ctx?.close?.().catch(()=>{});}};
}
// A flowing narration (narration.flow): each section is read as one passage and played straight through, as told, so it
// sounds like a story rather than a list of statements. The subtitle shown is the phrase the voice is on, which the
// speech's own transcript places (snapped to the nearest pause); the film keeps its own pace, and if the voice is still
// telling a section when the film reaches that section's end, the picture holds there (up to 8 s) until it has finished.
// Two connections read ahead of the film; the audio is kept for replays.
function flowNarrator({id,voice,lines}){
 const key=get(KEYS.gemini), sources=new Set(), log=[], socks=[], passages=[];
 const secEnd=i=>{let j=i+1;while(j<lines.length&&lines[j].chapter===lines[i].chapter)j++;return j;};
 let want=0, closed=false, tries=0, model=null, ctx=null, lv=null, playAt=0, cur=null, last=null, paused=true, pausedAt=0, lag=0, voiceLine=null, hold=false, heldFor=0;
 const pcmOf=b64=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Int16Array(bytes.buffer,0,bytes.length>>1);};
 const lineAt=t=>{let i=-1;for(let k=0;k<lines.length&&lines[k].start<=t;k++)i=k;return i;};
 function queue(pcm){
  const buf=ctx.createBuffer(1,pcm.length,RATE), ch=buf.getChannelData(0);for(let i=0;i<pcm.length;i++)ch[i]=pcm[i]/0x8000;
  if(lv?.ctx!==ctx)lv={ctx,...leveller(ctx)};lv.feed(ch);const src=ctx.createBufferSource();src.buffer=buf;src.connect(lv.node);playAt=Math.max(playAt,ctx.currentTime+.03);src.start(playAt);playAt+=buf.duration;
  sources.add(src);src.onended=()=>sources.delete(src);
 }
 // A passage: the lines from one line to the end of its section, with where each phrase starts in the audio.
 function passageFrom(from){let p=passages.find(q=>q.from===from);if(p)return p;
  const to=secEnd(from),cum=[];let w=0;for(let k=from;k<to;k++){w+=wordsOf(lines[k].say||lines[k].text);cum.push(w);}
  p={from,to,cum,parts:[],samples:0,marks:[0],gaps:[],heard:'',quiet:0,peak:1,asked:false,done:false,start:null};passages.push(p);return p;}
 const covering=i=>passages.find(q=>q.from<=i&&i<q.to&&q.asked);
 function take(p,pcm){
  for(let o=0;o<pcm.length;o+=480){const w=pcm.subarray(o,Math.min(o+480,pcm.length));let pk=0;for(let k=0;k<w.length;k++){const v=w[k]<0?-w[k]:w[k];if(v>pk)pk=v;}
   p.peak=Math.max(p.peak,pk);const at=(p.samples+o)/RATE;
   if(pk<Math.max(300,.06*p.peak))p.quiet+=w.length/RATE;else{if(p.quiet>=.12)p.gaps.push(at-p.quiet/2);p.quiet=0;}}
  p.parts.push(pcm);p.samples+=pcm.length;if(cur===p&&ctx)queue(pcm);
 }
 // A phrase has begun once the transcript holds more words than the phrases before it; its start is put at the nearest
 // pause just before that point.
 function heard(p,text){p.heard+=text;const n=wordsOf(p.heard),now=p.samples/RATE;
  while(p.marks.length<p.cum.length&&n>p.cum[p.marks.length-1]){let m=Math.max(0,now-.25);const g=p.gaps.filter(x=>x>m-1.2&&x<=m+.2).pop();p.marks.push(g??m);}}
 function finish(p){p.done=true;const d=p.samples/RATE,all=p.cum[p.cum.length-1]||1;while(p.marks.length<p.cum.length)p.marks.push(d*p.cum[p.marks.length-1]/all);p.marks=p.marks.map((m,k)=>k?Math.max(m,p.marks[k-1]):0);log.push({passage:p.from,seconds:+d.toFixed(1),marks:p.marks.map(m=>+m.toFixed(1))});}
 // What to read next: the passage the film is in (from where it is), then the next section's.
 function pump(){
  for(const s of socks){if(!s.ready||s.job)continue;
   const c=Math.max(0,want),here=covering(c);let p=null;
   if(!here)p=passageFrom(c);else{const n=secEnd(c);if(n<lines.length&&!covering(n))p=passageFrom(n);}
   if(!p||p.asked)return;
   p.asked=true;s.job=p;
   s.ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text:lines.slice(p.from,p.to).map(l=>l.say||l.text).join(' ')}]}],turnComplete:true}}));}
 }
 async function connect(){
  tries++;try{model=model||get(KEYS.narrator)||await narratorModel(key);put(KEYS.narrator,model);}catch{return;}
  if(closed)return;
  const s={ws:new WebSocket(`${SOCKET}?key=${encodeURIComponent(key)}`),ready:false,job:null};socks.push(s);
  s.ws.onopen=()=>s.ws.send(JSON.stringify({setup:{model:`models/${model}`,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice||'Algenib'}}}},systemInstruction:{parts:[{text:NARRATOR}]},outputAudioTranscription:{}}}));
  s.ws.onmessage=async e=>{
   let msg;try{msg=JSON.parse(typeof e.data==='string'?e.data:await e.data.text());}catch{return;}
   if(msg.setupComplete){s.ready=true;tries=0;pump();return;}
   const sc=msg.serverContent;if(!sc||!s.job)return;
   if(sc.outputTranscription?.text)heard(s.job,sc.outputTranscription.text);
   if(wordsOf(s.job.heard)<=overrun(s.job.cum[s.job.cum.length-1]))for(const p of sc.modelTurn?.parts||[])if(p.inlineData?.data)take(s.job,pcmOf(p.inlineData.data));
   if(sc.turnComplete){finish(s.job);s.job=null;pump();}
  };
  s.ws.onclose=()=>{if(!s.ready){put(KEYS.narrator,'');model=null;}if(s.job&&!s.job.done&&s.job!==cur){const k=passages.indexOf(s.job);if(k>=0)passages.splice(k,1);}s.job=null;const k=socks.indexOf(s);if(k>=0)socks.splice(k,1);};
 }
 function reset(time){sources.forEach(x=>{try{x.stop();}catch{}});sources.clear();playAt=0;cur=null;hold=false;heldFor=0;
  for(const p of passages)p.start=null;
  const c=Math.max(0,lineAt(time));want=c;
  // Readings still under way for places the film has left are dropped, so the new place is read at once.
  const next=secEnd(c);for(const s of socks)if(s.job&&!(s.job.from<=c&&c<s.job.to)&&s.job.from!==next)try{s.ws.close();}catch{}}
 connect();connect();
 return {id,log,
  line:()=>voiceLine,held:()=>hold,
  step(time,playing){
   if(!cur)want=Math.max(0,lineAt(time));
   if(socks.length<2&&!closed&&playing&&tries<4)connect();
   pump();
   if(!playing){if(!paused){paused=true;pausedAt=time;ctx?.suspend?.().catch(()=>{});}hold=false;return;}
   if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();}
   if(paused){paused=false;if(last===null||Math.abs(time-pausedAt)>.3)reset(time);ctx.resume?.().catch(()=>{});}
   else if(time<last-.05||time>last+1.5)reset(time);
   last=time;
   // Start the next passage once the film reaches its first line and the one before has been told.
   const done=cur&&cur.done&&ctx.currentTime>=cur.start+cur.samples/RATE+.35;
   // (After a jump into a section, from the phrase the film is on, once the voice has reached it.)
   if(!cur||done){const c=lineAt(time);
    // A passage still being read starts once a few seconds of it are in hand, so the voice never runs dry.
    const ready=q=>q.done||q.samples/RATE>=1.5;
    // The next section's voice may begin a moment early, so the pause between sections is a natural one.
    const p=passages.find(q=>q.asked&&q.start===null&&q.parts.length&&ready(q)&&q.from>=want&&lines[q.from].start<=time+(cur?.4:.05))
     ||passages.find(q=>q.asked&&q.start===null&&q.from<c&&c<q.to&&q.marks.length>c-q.from&&q.samples/RATE>q.marks[c-q.from]+.5);
    if(p){const off=p.from<c&&c<p.to&&lines[p.from].start<=time-1?p.marks[c-p.from]:0;cur=p;
     p.start=Math.max(ctx.currentTime+.03,playAt)-off;want=p.from;log.push({start:p.from,film:+time.toFixed(2),from:+off.toFixed(2)});
     let skip=Math.round(off*RATE);for(const x of p.parts){if(skip>=x.length){skip-=x.length;continue;}queue(skip?x.subarray(skip):x);skip=0;}}
    else if(done){want=cur.to;cur=null;}}
   // The phrase the voice is on; and, if the voice is still telling a section the film has reached the end of, a hold.
   voiceLine=null;hold=false;
   if(cur&&cur.start!==null){const pos=ctx.currentTime-cur.start,dur=cur.samples/RATE;
    if(pos>=0&&pos<=dur+.05){let k=0;while(k+1<cur.marks.length&&cur.marks[k+1]<=pos)k++;voiceLine=cur.from+k;lag=time-(lines[voiceLine].start+pos-cur.marks[k]);}
    const telling=!cur.done||pos<dur;
    if(telling&&time>=lines[cur.from].chapterEnd-.35){heldFor+=1/60;hold=heldFor<8;}else heldFor=0;}
   if(log.length<4000&&Math.random()<.02)log.push({t:+time.toFixed(2),line:voiceLine,lag:+lag.toFixed(2),hold});
  },
  stop(){closed=true;for(const s of socks)try{s.ws.close();}catch{}sources.forEach(x=>{try{x.stop();}catch{}});ctx?.close?.().catch(()=>{});}};
}
let N=null;
// The narrator voices offered in Settings (Gemini's prebuilt voices), with Google's one-word descriptions.
const VOICES=[['Algenib','Gravelly'],['Charon','Informative'],['Sadaltager','Knowledgeable'],['Iapetus','Clear'],['Umbriel','Easy-going'],['Orus','Firm'],['Gacrux','Mature']];
function narrate(film,time=0,playing=false){
 if(film&&get(KEYS.voice))film={...film,voice:get(KEYS.voice),id:film.id+'|'+get(KEYS.voice)};
 if(!film||!get(KEYS.gemini)){N?.stop();N=null;return;}
 if(N?.id!==film.id){N?.stop();N=film.flow?flowNarrator(film):narrator(film);}
 N.step(time,playing);
}

readSetupLink();

// Settings: the keys and tokens this device keeps, the voice model, sound, waiting conversations, and a setup link
// that carries the keys to another device. Everything here stays in this browser's storage.
async function testGithub(token){
 let res;try{res=await fetch(`https://api.github.com/repos/${REPO}`,{headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json'}});}catch{throw new Error('GitHub could not be reached.');}
 if(res.status===401)throw new Error('GitHub did not accept that token.');
 if(!res.ok)throw new Error(`That token cannot see ${REPO}.`);
}
function openSettings(){
 document.querySelector('.settings-sheet')?.remove();
 const sheet=document.createElement('div');sheet.className='voice-sheet settings-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','Settings');
 const tail=v=>v?`Saved, ending ${esc(v.slice(-4))}`:'Not set';
 const render=()=>{
  const g=get(KEYS.gemini), h=get(KEYS.github), m=get(KEYS.model), w=waiting().length, sound=(()=>{try{return localStorage.getItem('intuition-sound')!=='off';}catch{return true;}})();
  sheet.innerHTML=`<div class="voice-head"><div><p class="voice-title">Settings</p><p class="voice-about">Saved in this browser only. Each phone, browser and Home Screen app keeps its own.</p></div><button type="button" class="pill voice-close settings-done">Done</button></div>
  <div class="settings-body">
   <form class="voice-keys" data-k="gemini" autocomplete="off"><label>Gemini API key <small>${tail(g)}</small><input name="v" type="password" autocomplete="off" placeholder="${g?'Paste a new key to replace it':'Paste your key'}"></label>
    <div class="settings-row"><button type="submit" class="pill send">Save and test</button>${g?'<button type="button" class="pill" data-clear="gemini">Remove</button>':''}</div></form>
   <form class="voice-keys" data-k="github" autocomplete="off"><label>GitHub token <small>${tail(h)}. With a token that can create issues in ${REPO}, End sends each conversation for you.</small><input name="v" type="password" autocomplete="off" placeholder="${h?'Paste a new token to replace it':'Paste a token'}"></label>
    <div class="settings-row"><button type="submit" class="pill send">Save and test</button>${h?'<button type="button" class="pill" data-clear="github">Remove</button>':''}</div></form>
   <div class="voice-keys"><span>Voice model <small>${m?esc(m):'chosen when you next talk'}</small></span>${g?'<div class="settings-row"><button type="button" class="pill" data-act="model">Find the newest again</button></div>':''}</div>
   <div class="voice-keys"><span>Narrator voice <small>The Gemini voice that reads guides aloud and answers when you talk to the editors, on this device. ${esc(get(KEYS.voice)||'Algenib')}${get(KEYS.voice)?'':' (the film’s own)'}.</small></span><div class="settings-row">${VOICES.map(([v,d])=>`<button type="button" class="pill${(get(KEYS.voice)||'Algenib')===v?' send':''}" data-voice="${v}" title="${d}">${v}</button>`).join('')}</div></div>
   <div class="voice-keys"><span>Sound in guides <small>${sound?'on':'off'}</small></span><div class="settings-row"><button type="button" class="pill" data-act="sound">${sound?'Turn off':'Turn on'}</button></div></div>
   <div class="voice-keys"><span>Waiting conversations <small>${w?`${w} not sent yet`:'none'}</small></span>${w?`<div class="settings-row">${h?'<button type="button" class="pill" data-act="send">Send now</button>':''}<button type="button" class="pill" data-act="drop">Discard</button></div>`:''}</div>
   ${g||h?`<div class="voice-keys"><span>Set up another device <small>Copies a link that saves these keys when opened once. It contains the keys, so send it only to yourself.</small></span><div class="settings-row"><button type="button" class="pill" data-act="link">Copy setup link</button></div></div>`:''}
   <div class="voice-keys"><span>Watched marks <small>The ticks on guides you have finished.</small></span><div class="settings-row"><button type="button" class="pill" data-act="watched">Clear</button></div></div>
  </div><p class="voice-note" aria-live="polite"></p>`;
  const note=t=>{sheet.querySelector('.voice-note').textContent=t;};
  sheet.querySelector('.settings-done').onclick=()=>sheet.remove();
  sheet.querySelectorAll('form[data-k]').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();const v=f.v.value.trim();if(!v)return;note('Testing…');
   try{if(f.dataset.k==='gemini'){const model=await findModel(v);put(KEYS.gemini,v);put(KEYS.model,model);render();note(`Saved. Voice model: ${model}.`);}
    else{await testGithub(v);put(KEYS.github,v);await flush();render();note('Saved. Conversations will be sent for you.');}}catch(err){note(err.message);}}));
  sheet.querySelectorAll('[data-voice]').forEach(b=>b.onclick=()=>{put(KEYS.voice,b.dataset.voice==='Algenib'?'':b.dataset.voice);render();note(`Narrator voice: ${b.dataset.voice}. Applies from the next guide you open or conversation you start.`);});
  sheet.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{put(KEYS[b.dataset.clear],'');if(b.dataset.clear==='gemini'){put(KEYS.model,'');put(KEYS.narrator,'');}render();note('Removed.');});
  sheet.querySelectorAll('[data-act]').forEach(b=>b.onclick=async()=>{const a=b.dataset.act;
   if(a==='model'){note('Looking…');put(KEYS.narrator,'');try{const model=await findModel(get(KEYS.gemini));put(KEYS.model,model);render();note(`Voice model: ${model}.`);}catch(err){note(err.message);}}
   if(a==='sound'){try{localStorage.setItem('intuition-sound',localStorage.getItem('intuition-sound')==='off'?'on':'off');}catch{}render();note('Applies from the next guide you open.');}
   if(a==='send'){note('Sending…');await flush();render();note(waiting().length?'Some could not be sent; check the token.':'Sent.');}
   if(a==='drop'){saveOutbox([]);render();note('Discarded.');}
   if(a==='watched'){try{localStorage.removeItem('intuition-watched');}catch{}render();note('Cleared. Reload to see it on the cards.');}
   if(a==='link'){const p=new URLSearchParams();if(get(KEYS.gemini))p.set('gemini',get(KEYS.gemini));if(get(KEYS.github))p.set('github',get(KEYS.github));
    const url=`${location.origin}${location.pathname}#${p.toString()}`;try{await navigator.clipboard.writeText(url);note('Copied. Open it once in the other browser, then delete it from wherever you pasted it.');}catch{note(url);}}
  });
 };
 render();document.body.append(sheet);
 sheet.addEventListener('keydown',e=>{if(e.key==='Escape')sheet.remove();});
}
// A link to #settings opens it, on load or later.
const settingsHash=()=>{if(location.hash==='#settings'){history.replaceState(null,'',location.pathname+location.search);setTimeout(openSettings,0);}};
settingsHash();addEventListener('hashchange',settingsHash);
window.IntuitionTalk={open,setContext(fn){contextFn=fn;},flush,waiting,issueLink,hasKey:()=>!!get(KEYS.gemini),settings:openSettings,narrate,narrationLog:()=>N?.log||[],narrationLine:()=>N?.line?.()??null,narrationHold:()=>!!N?.held?.()};
})();
