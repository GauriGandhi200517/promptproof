(function(){
'use strict';
const $=id=>document.getElementById(id);
const MODEL='SmolLM2-135M-Instruct';
const CHAT_KEY='promptproof.ai.chat.v1';
const MAX_PROMPT=2400;
const variants={focused:'Focused (greedy decoding)',creative:'Creative (temperature 0.75, top-p 0.9)'};
let worker=null,ready=false,job=null,serial=0,editorEpoch=0,candidates={a:null,b:null};
let messages=loadHistory();
function loadHistory(){
 try{const x=JSON.parse(localStorage.getItem(CHAT_KEY)||'[]');return Array.isArray(x)?x.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.trim()).slice(-40).map(m=>({role:m.role,content:m.content.slice(0,12000),variant:variants[m.variant]?m.variant:undefined})):[];}catch{return [];}
}
function saveHistory(){try{localStorage.setItem(CHAT_KEY,JSON.stringify(messages.slice(-40)));}catch{setStatus('Chat is usable for this session, but browser storage could not save the history.');}}
function uiText(s){return String(s??'');}
function setStatus(msg,kind='normal'){
 for(const id of ['ai-status','editor-ai-status']){const e=$(id);if(e){e.textContent=msg;e.dataset.state=kind;}}
}
function progress(file,pct){
 const el=$('ai-progress'),inner=$('ai-progress-fill');if(el){el.hidden=false;el.setAttribute('aria-valuetext',file+' '+(pct===null?'loading':Math.round(pct)+'%'));if(pct===null){el.removeAttribute('aria-valuenow');inner.style.width='30%';el.classList.add('indeterminate');}else{el.classList.remove('indeterminate');el.setAttribute('aria-valuenow',String(Math.round(pct)));inner.style.width=Math.max(0,Math.min(100,pct))+'%';}}
}
function hideProgress(){const x=$('ai-progress');if(x)x.hidden=true;}
function syncControls(){
 const busy=!!job;const buttons=['ai-load','ai-send','ai-new-chat','generate-a','generate-b','generate-both'];
 for(const id of buttons){const b=$(id);if(b)b.disabled=busy||(id==='ai-load'&&ready);}
 for(const id of ['ai-stop','editor-ai-stop']){const b=$(id);if(b)b.hidden=!busy;}
 const badge=$('ai-runtime-badge');if(badge){badge.textContent=ready?'Model ready · CPU/WASM':busy?'Working locally':'Not loaded';badge.classList.toggle('ready',ready);}
 $('ai-load').textContent=ready?'Model ready':'Load AI model';
}
function renderChat(stream=''){
 const list=$('ai-chat-log');list.replaceChildren();
 if(messages.length===0&&!stream){const empty=document.createElement('div');empty.className='ai-empty';empty.innerHTML='<span class="ai-empty-icon">✦</span><h3>Ask something to get started</h3><p>The compact language model runs on your device. No API key, no sign-in, no pasted model output.</p>';list.append(empty);}
 for(const m of messages){const row=document.createElement('article');row.className='ai-message '+m.role;const title=document.createElement('span');title.className='ai-role';title.textContent=m.role==='user'?'You':MODEL+(m.variant?' · '+(m.variant==='creative'?'Creative':'Focused'):'');const content=document.createElement('div');content.className='ai-bubble';content.textContent=m.content;row.append(title,content);list.append(row);}
 if(stream){const row=document.createElement('article');row.className='ai-message assistant generating';const role=document.createElement('span');role.className='ai-role';role.textContent=MODEL+' · generating';const body=document.createElement('div');body.className='ai-bubble';body.textContent=stream;row.append(role,body);list.append(row);}
 list.scrollTop=list.scrollHeight;
}
function cleanWorker(){if(worker){worker.terminate();worker=null;}ready=false;}
function stop(){
 if(!job)return;
 const current=job;job=null;cleanWorker();hideProgress();current.reject(new Error('Stopped by you.'));setStatus('Stopped. You can retry; completed model files may be cached.','normal');syncControls();
}
function ensureWorker(){
 if(worker)return worker;
 if(!window.Worker||!window.WebAssembly)throw Error('This browser does not support Web Workers or WebAssembly. Try an updated desktop browser.');
 worker=new Worker(new URL('ai-worker.js',document.baseURI),{type:'module'});
 worker.onmessage=({data:m})=>{
   if(!job||m?.id!==job.id)return;
   if(m.type==='stage'){setStatus(m.message);if(!ready)progress('AI setup',null);}
   if(m.type==='progress'){
     const name=m.file.split('/').pop();
     let pct=Number.isFinite(m.progress)?m.progress:m.total?m.loaded/m.total*100:null;
     if(m.status==='progress'||m.status==='download'){const mb=m.total?(' · '+Math.round(m.loaded/1048576)+' / '+Math.round(m.total/1048576)+' MiB'):'';setStatus('Loading '+name+(pct!==null?' · '+Math.round(pct)+'%':'')+mb);progress(name,pct);}
   }
   if(m.type==='ready'){ready=true;hideProgress();setStatus('Model ready. Generation runs on your device.');syncControls();}
   if(m.type==='token'&&job.kind==='chat'){job.stream+=m.text;renderChat(job.stream);}
   if(m.type==='complete'){const current=job;job=null;ready=true;hideProgress();syncControls();setStatus('Model ready. Generation runs on your device.');current.resolve(m);}
   if(m.type==='error'){const current=job;job=null;if(!ready)cleanWorker();hideProgress();syncControls();setStatus('Local AI error: '+m.message+' Try again or use manual responses.','error');current.reject(new Error(m.message));}
 };
 worker.onerror=e=>{
   if(!job)return;
   const current=job;job=null;cleanWorker();hideProgress();syncControls();const detail=e.message||'Could not start the inference worker.';setStatus('Local AI could not start: '+detail+' Try a recent browser and stable connection.','error');current.reject(Error(detail));
 };
 worker.onmessageerror=()=>{if(!job)return;const current=job;job=null;cleanWorker();hideProgress();syncControls();setStatus('Local AI worker communication failed. Retry.','error');current.reject(Error('Worker communication failed.'));};
 return worker;
}
function request(type,data={},kind='generic'){
 if(job)return Promise.reject(Error('The local model is busy.'));
 return new Promise((resolve,reject)=>{
  try{const w=ensureWorker();const id='request-'+(++serial);job={id,kind,resolve,reject,stream:''};syncControls();setStatus(type==='load'?'Starting model download…':'Preparing local generation…');w.postMessage({id,type,...data});}
  catch(err){job=null;syncControls();setStatus(uiText(err.message||err),'error');reject(err);}
 });
}
const variantFrom=id=>variants[$(id).value]?$(id).value:'focused';
function contextWith(prompt){
 const out=[{role:'user',content:prompt}];let chars=prompt.length;
 for(let i=messages.length-2;i>=0&&out.length<7;i--){const m=messages[i];if(chars+m.content.length>6400)break;out.unshift({role:m.role,content:m.content});chars+=m.content.length;}
 // Ensure the shortened sequence starts with a user message.
 while(out.length>1&&out[0].role!=='user')out.shift();
 return out;
}
async function sendChat(e){
 e.preventDefault();if(job)return;
 const input=$('ai-input'),prompt=input.value.trim();if(!prompt){setStatus('Enter a question first.');input.focus();return;}
 if(prompt.length>MAX_PROMPT){setStatus('Please shorten the question to 2,400 characters.','error');return;}
 const variant=variantFrom('ai-variant');
 messages.push({role:'user',content:prompt});messages=messages.slice(-40);saveHistory();input.value='';renderChat();
 try{const result=await request('generate',{messages:contextWith(prompt),variant,maxTokens:112},'chat');messages.push({role:'assistant',content:result.text,variant});messages=messages.slice(-40);saveHistory();renderChat();setStatus('Response generated locally. Review it for accuracy.');}
 catch(err){if(messages.at(-1)?.role==='user'&&messages.at(-1)?.content===prompt){messages.pop();saveHistory();}renderChat();if(!input.value)input.value=prompt;if(err.message!=='Stopped by you.'){setStatus('AI generation did not finish: '+uiText(err.message)+' Review your connection or try again.','error');}}
}
function syncSource(side){
 const source=$('field-source'+side.toUpperCase()).value;
 const label=$('source-'+side);label.textContent=source?'Source: '+source:'Source: manual / unspecified';
}
function setCandidate(side,text,variant,prompt){
 candidates[side]={text,variant,prompt};const block=$('candidate-'+side);
 block.hidden=false;$('candidate-text-'+side).textContent=text;$('candidate-caption-'+side).textContent=MODEL+' · '+variants[variant]+' · q8 CPU';
}
function resetCandidate(side){candidates[side]=null;$('candidate-'+side).hidden=true;$('candidate-text-'+side).textContent='';}
function resetEditor(){
 editorEpoch++;for(const side of ['a','b']){resetCandidate(side);syncSource(side);}
 $('editor-ai-status').textContent=ready?'Model ready. Select Generate.':'First use downloads about 137 MB of weights, plus runtime/tokenizer files.';
}
function applyCandidate(side){
 const c=candidates[side];if(!c)return;
 if($('field-prompt').value.trim()!==c.prompt){setStatus('Prompt changed since generation. Generate again for this prompt.','error');return;}
 $('field-'+side).value=c.text;
 $('field-source'+side.toUpperCase()).value=MODEL+' · '+variants[c.variant]+' · q8 WASM · local';
 syncSource(side);resetCandidate(side);setStatus('AI response '+side.toUpperCase()+' placed in the editor. Save the case to keep it.');
}
async function generateSides(sides){
 if(job)return;
 if(!$('case-dialog').open)return;
 const prompt=$('field-prompt').value.trim();
 if(!prompt){setStatus('Enter the test prompt before generating AI responses.','error');$('field-prompt').focus();return;}
 if(prompt.length>MAX_PROMPT){setStatus('The local model accepts a test prompt up to 2,400 characters. Shorten it or use manual input.','error');return;}
 const epoch=editorEpoch;
 for(const side of sides){
  if(editorEpoch!==epoch||!$('case-dialog').open)return;
  const variant=variantFrom('variant-'+side);
  resetCandidate(side);
  try{
   // ONLY the prompt is provided to the model. Reference answers, rules,
   // expected phrases, ratings and other cases never enter inference.
   const result=await request('generate',{messages:[{role:'user',content:prompt}],variant,maxTokens:96},'editor');
   if(editorEpoch!==epoch||!$('case-dialog').open)return;
   setCandidate(side,result.text,variant,prompt);
   setStatus('Response '+side.toUpperCase()+' generated. Review it and select Use response to keep it.');
  }catch(err){if(err.message!=='Stopped by you.')setStatus('No response was generated: '+uiText(err.message)+'. Manual responses still work.','error');return;}
 }
}
$('ai-load').addEventListener('click',()=>request('load').catch(()=>{}));
$('ai-chat-form').addEventListener('submit',sendChat);
$('ai-new-chat').addEventListener('click',()=>{if(job)return;if(messages.length&& !window.confirm('Clear chat history on this device?'))return;messages=[];saveHistory();renderChat();setStatus(ready?'Chat cleared. Model ready.':'Chat cleared.');});
$('ai-stop').addEventListener('click',stop);$('editor-ai-stop').addEventListener('click',stop);
$('generate-a').addEventListener('click',()=>generateSides(['a']));$('generate-b').addEventListener('click',()=>generateSides(['b']));$('generate-both').addEventListener('click',()=>generateSides(['a','b']));
for(const side of ['a','b']){
 $('use-'+side).addEventListener('click',()=>applyCandidate(side));
 $('discard-'+side).addEventListener('click',()=>resetCandidate(side));
 $('field-'+side).addEventListener('input',()=>{if($('field-source'+side.toUpperCase()).value){$('field-source'+side.toUpperCase()).value='';syncSource(side);}});
}
$('case-dialog').addEventListener('close',()=>{editorEpoch++;for(const side of ['a','b'])resetCandidate(side);});
window.addEventListener('promptproof:case-open',resetEditor);
renderChat();syncControls();
})();
