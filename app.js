(function(){
'use strict';
const E=window.PromptProof;
const $=id=>document.getElementById(id);
const STORE='promptproof.v1';
let state,editing=null,confirmAction=null,toastTimer;
const views=['overview','cases','chat','history'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>n===null?'—':Math.round(n)+'%';
const avg=n=>n===null?'—':n.toFixed(1);
const pretty=s=>s==='pass'?'Pass':s==='fail'?'Fail':'Pending';
const badge=e=>'<span class="badge '+e.status+'">'+(e.status==='pass'?'✓ ':e.status==='fail'?'× ':'◷ ')+pretty(e.status)+'</span>';
function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4200);}
function defaultState(){return{version:1,labelA:'Baseline A',labelB:'Challenger B',cases:E.sampleCases(),history:[]};}
function load(){try{const data=localStorage.getItem(STORE);return data?E.sanitize(JSON.parse(data)):defaultState();}catch(err){setTimeout(()=>toast('Saved data could not be loaded. A sample suite is shown; import a backup to restore it.'),100);return defaultState();}}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(state));return true;}catch(err){toast('Browser storage is full or blocked. Export your workspace to keep changes.');return false;}}
function savedMessage(message){if(persist())toast(message);}
function dataText(items){return items.length+' case'+(items.length===1?'':'s');}
function live(){return E.run(state.cases);}
function isSample(c){return c.notes.startsWith('Illustrative sample;');}
function metric(title,value,sub,symbol){return '<article class="metric"><div class="metric-top"><span class="metric-title">'+esc(title)+'</span><span class="metric-symbol" aria-hidden="true">'+esc(symbol)+'</span></div><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></article>';}
function bar(label,rate,isB){return '<div class="bar-block"><div class="bar-label"><span>'+esc(label)+'</span><b>'+pct(rate)+'</b></div><div class="bar" role="img" aria-label="'+esc(label)+' pass rate: '+pct(rate)+'"><div class="bar-fill '+(isB?'b':'')+'" style="width:'+(rate??0)+'%"></div></div></div>';}
function resultsHtml(results,labelA,labelB){
  if(!results.length)return '<div class="empty"><strong>No test cases yet</strong><p>Add a prompt and checks to start evaluating.</p><button class="primary" data-view="cases">Open test suite</button></div>';
  return '<div class="result-row header"><span>Test case</span><span>'+esc(labelA)+'</span><span>'+esc(labelB)+'</span></div>'+results.map(c=>'<div class="result-row"><div><strong>'+esc(c.title)+'</strong><small>'+esc(c.category)+'</small></div><div>'+badge(c.a)+'<small>'+esc(c.a.reason)+'</small>'+(c.sourceA?'<small class="ai-provenance">'+esc(c.sourceA)+'</small>':'')+'</div><div>'+badge(c.b)+'<small>'+esc(c.b.reason)+'</small>'+(c.sourceB?'<small class="ai-provenance">'+esc(c.sourceB)+'</small>':'')+'</div></div>').join('');
}
function renderOverview(){
  const result=live(),a=result.a,b=result.b;
  const sampleCount=state.cases.filter(isSample).length;
  $('summary-sub').textContent=state.cases.length?(sampleCount? sampleCount+' sample case'+(sampleCount===1?'':'s')+' · ':'')+dataText(state.cases)+' in current suite':'Add cases to see evaluation metrics';
  $('metrics').innerHTML=metric('Test cases',state.cases.length,'In the current suite','▤')+metric(state.labelA+' pass rate',pct(a.rate),a.passed+' passed · '+a.failed+' failed','A')+metric(state.labelB+' pass rate',pct(b.rate),b.passed+' passed · '+b.failed+' failed','B')+metric('Saved runs',state.history.length,'Compare saved snapshots','↻');
  $('compare-chart').innerHTML=bar(state.labelA,a.rate,false)+bar(state.labelB,b.rate,true);
  const delta=a.rate===null||b.rate===null?null:b.rate-a.rate;
  const headline=delta===null?'Enter both responses to compare pass rates.':Math.abs(delta)<.001?'Both systems have the same pass rate.':(delta>0?state.labelB:state.labelA)+' leads by '+Math.abs(delta).toFixed(1)+' percentage points.';
  $('compare-note').innerHTML='<strong>'+esc(headline)+'</strong><br>Pending cases excluded: '+a.pending+' A / '+b.pending+' B.<br>Average token F1: '+pct(a.meanF1)+' A / '+pct(b.meanF1)+' B. Manual rating: '+avg(a.manualAverage)+' / 5 A, '+avg(b.manualAverage)+' / 5 B.';
  $('result-list').innerHTML=resultsHtml(result.results,state.labelA,state.labelB);
  $('run-button').disabled=$('history-run').disabled=$('download-csv').disabled=!state.cases.length;
}
function checksHtml(e){
  if(!e.checks.length)return '<span class="response-details">'+esc(e.reason)+'</span>';
  return '<details class="response-details"><summary>'+esc(e.reason)+(e.overlap!==null?' · F1 '+Math.round(e.overlap)+'%':'')+(e.rating?' · rated '+e.rating+'/5':'')+'</summary>'+e.checks.map(x=>'<div class="check-'+(x.passed?'pass':'fail')+'">'+(x.passed?'✓ ':'× ')+esc(x.kind)+': '+esc(x.detail)+'</div>').join('')+'</details>';
}
function responseBlock(label,raw,e,source){return '<div><div class="response-line"><strong>'+esc(label)+'</strong>'+badge(e)+'</div><div class="response-preview">'+esc(raw||'No response entered.')+'</div>'+checksHtml(e)+(source?'<div class="ai-provenance">'+esc(source)+'</div>':'')+'</div>';}
function renderCases(){
  const selected=$('filter').value;
  const cats=[...new Set(state.cases.map(c=>c.category))].sort((a,b)=>a.localeCompare(b));
  $('filter').innerHTML='<option value="all">All categories</option>'+cats.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
  if(cats.includes(selected))$('filter').value=selected;
  const q=E.normalize($('search').value),filter=$('filter').value;
  const cases=state.cases.filter(c=>(filter==='all'||c.category===filter)&&(!q||E.normalize(c.title+' '+c.prompt+' '+c.category).includes(q)));
  $('side-count').textContent=state.cases.length;
  if(!cases.length){$('case-grid').innerHTML='<div class="empty"><strong>'+(state.cases.length?'No matching tests':'Your suite is empty')+'</strong><p>'+(state.cases.length?'Try another search or category.':'Create your first case to test your AI responses.')+'</p><button data-action="add" class="primary">＋ Add test case</button></div>';return;}
  $('case-grid').innerHTML=cases.map(c=>{
    const chips=[];const req=c.required.split(/\r?\n/).filter(s=>s.trim()).length,forb=c.forbidden.split(/\r?\n/).filter(s=>s.trim()).length;
    if(req)chips.push(req+' required');if(forb)chips.push(forb+' forbidden');if(c.minWords)chips.push(c.minWords+' min words');if(c.reference)chips.push(c.minF1?'F1 ≥ '+c.minF1+'%':'Reference F1');if(isSample(c))chips.push('Sample case');
    return '<article class="card case-card"><div class="case-top"><div><span class="tag">'+esc(c.category)+'</span><h3>'+esc(c.title)+'</h3></div></div><p class="case-prompt">'+esc(c.prompt)+'</p><div class="case-flags">'+chips.map(x=>'<span class="chip">'+esc(x)+'</span>').join('')+'</div><div class="case-response">'+responseBlock(state.labelA,c.a,E.evaluate(c,'a'),c.sourceA)+responseBlock(state.labelB,c.b,E.evaluate(c,'b'),c.sourceB)+'</div><div class="case-actions"><button class="delete-btn" data-action="delete" data-id="'+esc(c.id)+'">Delete</button><button class="secondary" data-action="edit" data-id="'+esc(c.id)+'">Edit case</button></div></article>';
  }).join('');
}
function formatRunDate(date){return new Date(date).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});}
function renderHistory(){
  if(!state.history.length){$('history-list').innerHTML='<div class="empty"><strong>No saved evaluations yet</strong><p>Run the suite to save your first comparison snapshot.</p><button class="primary" data-action="run">▶ Run evaluation</button></div>';return;}
  $('history-list').innerHTML=state.history.map((h,i)=>{
    const previous=state.history[i+1],d=E.changes(h,previous),sameLabels=previous&&h.labelA===previous.labelA&&h.labelB===previous.labelB;
    let movement=!previous?'First saved snapshot':!sameLabels?'Model labels changed; movement comparison omitted':!d.comparable?'No comparable evaluated cases':'<span class="improvement">'+d.improved+' improved</span> · <span class="regression">'+d.regressed+' regressed</span> · '+d.unchanged+' unchanged';
    return '<article class="card history-card"><div class="card-title"><div><h3>'+esc(formatRunDate(h.createdAt))+'</h3><p>'+dataText(h.results)+' · '+esc(h.labelA)+' vs '+esc(h.labelB)+'</p></div><div><button class="text-btn" data-action="run-csv" data-id="'+esc(h.id)+'">CSV</button>&nbsp; <button class="delete-btn" data-action="run-delete" data-id="'+esc(h.id)+'">Delete</button></div></div><div class="history-summary"><div class="history-stat"><small>'+esc(h.labelA)+'</small><b>'+pct(h.a.rate)+'</b><small>'+h.a.passed+' pass · '+h.a.failed+' fail · '+h.a.pending+' pending</small></div><div class="history-stat"><small>'+esc(h.labelB)+'</small><b>'+pct(h.b.rate)+'</b><small>'+h.b.passed+' pass · '+h.b.failed+' fail · '+h.b.pending+' pending</small></div><div class="history-stat"><small>Compared with previous run</small><div style="margin-top:4px;font-size:13px">'+movement+'</div></div></div><details class="history-detail"><summary>View saved case results</summary>'+resultsHtml(h.results,h.labelA,h.labelB)+'</details></article>';
  }).join('');
}
function renderAll(){renderOverview();renderCases();renderHistory();}
function switchView(name,updateHash=true){
  if(!views.includes(name))name='overview';
  for(const n of views)$(n).hidden=n!==name;
  document.querySelectorAll('.nav[data-view]').forEach(b=>{const active=b.dataset.view===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  $('top-view').textContent={overview:'Overview',cases:'Test suite',chat:'AI Chat',history:'Run history'}[name];
  if(updateHash&&location.hash!=='#'+name)location.hash=name;
  renderAll();
  if(updateHash)window.scrollTo({top:0,behavior:'instant'});
}
function runSuite(){
  if(!state.cases.length){toast('Add a test case first.');switchView('cases');return;}
  const r=live();
  state.history.unshift({id:E.unique(),createdAt:new Date().toISOString(),labelA:state.labelA,labelB:state.labelB,...r});
  let removed=false;if(state.history.length>50){state.history.pop();removed=true;}
  renderAll();savedMessage('Evaluation saved: '+dataText(state.cases)+(removed?' · oldest run removed (50-run limit)':'')+'.');
}
const fields=['title','category','prompt','required','forbidden','reference','minWords','minF1','a','b','ratingA','ratingB','notes','sourceA','sourceB'];
function openCase(id=null){
  const c=id?state.cases.find(x=>x.id===id):null;if(id&&!c)return;
  if(!id&&state.cases.length>=150){toast('Limit reached: 150 test cases per workspace.');return;}
  editing=id;
  $('dialog-title').textContent=c?'Edit test case':'Add test case';$('label-a').textContent=state.labelA+' response';$('label-b').textContent=state.labelB+' response';
  for(const f of fields)$('field-'+f).value=c?c[f]??'':f==='category'?'General':['minWords','minF1'].includes(f)?0:'';
  $('form-error').textContent='';$('case-dialog').showModal();window.dispatchEvent(new Event('promptproof:case-open'));$('field-title').focus();
}
function closeCase(){$('case-dialog').close();editing=null;}
function saveCase(e){
  e.preventDefault();
  const c={id:editing||E.unique()};
  for(const f of fields){const value=$('field-'+f).value;c[f]=['minWords','minF1'].includes(f)?Number(value):['ratingA','ratingB'].includes(f)?(value?Number(value):null):value.trim();}
  if(!c.required.trim()&&!c.forbidden.trim()&&!c.minWords&&!c.minF1){$('form-error').textContent='Add at least one required/forbidden phrase or configure a minimum-word or F1 threshold.';return;}
  if(c.minF1&&!c.reference.trim()){$('form-error').textContent='A minimum F1 threshold needs a reference answer.';$('field-reference').focus();return;}
  try{const clean=E.cleanCase(c);if(editing){state.cases=state.cases.map(x=>x.id===editing?clean:x);}else state.cases.push(clean);closeCase();renderAll();savedMessage('Test case saved.');}catch(err){$('form-error').textContent=err.message;}
}
function confirm(title,message,label,fn){$('confirm-title').textContent=title;$('confirm-message').textContent=message;$('confirm-yes').textContent=label;confirmAction=fn;$('confirm-dialog').showModal();}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const el=document.createElement('a');el.href=url;el.download=name;document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function timestamp(){return new Date().toISOString().slice(0,10);}
async function importFile(file){if(!file)return;if(file.size>10*1024*1024){toast('Workspace file is larger than 10 MB.');return;}try{const data=E.sanitize(JSON.parse(await file.text()));confirm('Import this workspace?','This replaces the current '+dataText(state.cases)+' and '+state.history.length+' saved runs with '+dataText(data.cases)+' and '+data.history.length+' imported runs. Export your current workspace first if you want to keep it.','Replace workspace',()=>{state=data;syncLabels();renderAll();savedMessage('Workspace imported.');switchView('overview');});}catch(err){toast('Import failed: '+err.message);}finally{$('file-import').value='';}}
function syncLabels(){$('model-a').value=state.labelA;$('model-b').value=state.labelB;}
function modelChange(key,input,fallback){state[key]=input.value.trim()||fallback;renderOverview();renderCases();renderHistory();persist();}
state=load();syncLabels();persist();
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-view],[data-action]');if(!b)return;
  if(b.dataset.view){e.preventDefault();switchView(b.dataset.view);return;}
  const id=b.dataset.id;switch(b.dataset.action){
    case 'add':openCase();break;
    case 'edit':openCase(id);break;
    case 'delete':{const c=state.cases.find(x=>x.id===id);if(!c)return;confirm('Delete this case?','“'+c.title+'” will be removed from the test suite. Saved run snapshots will remain.','Delete case',()=>{state.cases=state.cases.filter(x=>x.id!==id);renderAll();savedMessage('Test case deleted.');});break;}
    case 'run':runSuite();break;
    case 'run-csv':{const h=state.history.find(x=>x.id===id);if(h)download('promptproof-run-'+h.createdAt.slice(0,10)+'.csv',E.csv(h.labelA,h.labelB,h.results),'text/csv;charset=utf-8');break;}
    case 'run-delete':confirm('Delete saved run?','This removes only the selected snapshot, not your test cases.','Delete run',()=>{state.history=state.history.filter(h=>h.id!==id);renderHistory();renderOverview();savedMessage('Saved run deleted.');});break;
  }
});
$('run-button').addEventListener('click',runSuite);$('history-run').addEventListener('click',runSuite);$('results-to-suite').addEventListener('click',()=>switchView('cases'));
$('add-case').addEventListener('click',()=>openCase());$('close-dialog').addEventListener('click',closeCase);$('cancel-dialog').addEventListener('click',closeCase);$('case-form').addEventListener('submit',saveCase);
$('confirm-cancel').addEventListener('click',()=>{$('confirm-dialog').close();confirmAction=null;});$('confirm-yes').addEventListener('click',()=>{const fn=confirmAction;confirmAction=null;$('confirm-dialog').close();fn?.();});$('confirm-dialog').addEventListener('cancel',()=>{confirmAction=null;});
$('search').addEventListener('input',renderCases);$('filter').addEventListener('change',renderCases);
$('model-a').addEventListener('input',e=>modelChange('labelA',e.target,'Baseline A'));$('model-b').addEventListener('input',e=>modelChange('labelB',e.target,'Challenger B'));
$('model-a').addEventListener('blur',syncLabels);$('model-b').addEventListener('blur',syncLabels);
$('download-csv').addEventListener('click',()=>download('promptproof-results-'+timestamp()+'.csv',E.csv(state.labelA,state.labelB,live().results),'text/csv;charset=utf-8'));
$('export-workspace').addEventListener('click',()=>{download('promptproof-workspace-'+timestamp()+'.json',JSON.stringify(state,null,2),'application/json');toast('Workspace backup exported.');});
$('import-workspace').addEventListener('click',()=>$('file-import').click());$('file-import').addEventListener('change',e=>importFile(e.target.files[0]));
$('demo-reset').addEventListener('click',()=>confirm('Load sample suite?','This replaces current cases with six illustrative examples. Saved run history is retained. Export a backup first if needed.','Load samples',()=>{state.cases=E.sampleCases();$('search').value='';$('filter').value='all';renderAll();savedMessage('Six sample cases loaded.');}));
window.addEventListener('hashchange',()=>switchView(location.hash.slice(1),false));switchView(location.hash.slice(1)||'overview',false);
})();
