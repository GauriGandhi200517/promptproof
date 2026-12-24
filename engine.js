(function(root){
'use strict';
const VERSION=1;
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const tokens=s=>normalize(s).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu)||[];
function f1(answer,reference){
  const a=tokens(answer),r=tokens(reference);
  if(!a.length||!r.length)return 0;
  const counts=new Map();for(const word of r)counts.set(word,(counts.get(word)||0)+1);
  let common=0;for(const word of a){if(counts.get(word)>0){common++;counts.set(word,counts.get(word)-1);}}
  return 100*(2*common/(a.length+r.length));
}
const phrases=s=>String(s??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function phraseMatch(text,rawPhrase){
  const p=normalize(rawPhrase);if(!p)return false;
  const starts=/^[\p{L}\p{N}\p{M}]/u.test(p),ends=/[\p{L}\p{N}\p{M}]$/u.test(p);
  let pos=text.indexOf(p);
  while(pos!==-1){
    const left=starts&&/[\p{L}\p{N}\p{M}]$/u.test(text.slice(0,pos));
    const right=ends&&/^[\p{L}\p{N}\p{M}]/u.test(text.slice(pos+p.length));
    if(!left&&!right)return true;
    pos=text.indexOf(p,pos+1);
  }
  return false;
}
function evaluate(c,key){
  const raw=String(c[key]??'').trim(),text=normalize(raw),required=phrases(c.required),forbidden=phrases(c.forbidden),words=tokens(raw).length;
  const ref=String(c.reference??'').trim();const overlap=ref&&raw?f1(raw,ref):null;
  const rating=c[key==='a'?'ratingA':'ratingB']??null;
  if(!raw)return{status:'pending',reason:'No response entered',checks:[],overlap:null,words:0,rating};
  const checks=[];
  required.forEach(p=>checks.push({kind:'Required',detail:p,passed:phraseMatch(text,p)}));
  forbidden.forEach(p=>checks.push({kind:'Forbidden',detail:p,passed:!phraseMatch(text,p)}));
  if(c.minWords>0)checks.push({kind:'Minimum words',detail:words+' / '+c.minWords,passed:words>=c.minWords});
  if(c.minF1>0)checks.push({kind:'Minimum F1',detail:overlap===null?'Missing reference':Math.round(overlap)+'% / '+c.minF1+'%',passed:overlap!==null&&overlap>=c.minF1});
  const status=!checks.length?'pending':checks.every(x=>x.passed)?'pass':'fail';
  const reason=!checks.length?'No automated checks configured':checks.filter(x=>x.passed).length+' / '+checks.length+' checks passed';
  return{status,reason,checks,overlap,words,rating};
}
function aggregate(results,key){
  const evs=results.map(c=>c[key]),passed=evs.filter(e=>e.status==='pass').length,failed=evs.filter(e=>e.status==='fail').length;
  const f=evs.map(e=>e.overlap).filter(x=>typeof x==='number'),r=evs.map(e=>e.rating).filter(x=>typeof x==='number');
  return{passed,failed,pending:evs.length-passed-failed,total:evs.length,rate:passed+failed?100*passed/(passed+failed):null,meanF1:f.length?f.reduce((s,x)=>s+x,0)/f.length:null,referenceCount:f.length,manualAverage:r.length?r.reduce((s,x)=>s+x,0)/r.length:null,rated:r.length};
}
function run(cases){
  const results=cases.map(c=>({id:c.id,title:c.title,category:c.category,...(c.sourceA?{sourceA:c.sourceA}:{}),...(c.sourceB?{sourceB:c.sourceB}:{}),a:evaluate(c,'a'),b:evaluate(c,'b')}));
  return{results,a:aggregate(results,'a'),b:aggregate(results,'b')};
}
function changes(current,previous){
  if(!previous)return null;
  const old=new Map(previous.results.map(row=>[row.id,row]));
  let improved=0,regressed=0,unchanged=0,comparable=0;
  for(const row of current.results){const prior=old.get(row.id);if(!prior)continue;for(const k of ['a','b']){const before=prior[k]?.status,after=row[k]?.status;if(!['pass','fail'].includes(before)||!['pass','fail'].includes(after))continue;comparable++;if(before===after)unchanged++;else if(after==='pass')improved++;else regressed++;}}
  return{improved,regressed,unchanged,comparable};
}
function csvCell(value){
  let v=String(value??'');if(/^[\s]*[=+\-@]/.test(v)||/^[\t\r]/.test(v))v="'"+v;
  return '"'+v.replace(/"/g,'""')+'"';
}
function csv(labelA,labelB,results){
  let rows=[['Case','Category',labelA+' status',labelA+' checks',labelA+' token F1 (%)',labelA+' manual /5',labelB+' status',labelB+' checks',labelB+' token F1 (%)',labelB+' manual /5','Response A provenance','Response B provenance']];
  for(const c of results){const vals=[c.title,c.category];for(const k of ['a','b']){const e=c[k];vals.push(e.status,e.checks.map(x=>(x.passed?'PASS ':'FAIL ')+x.kind+': '+x.detail).join('; '),e.overlap===null?'':e.overlap.toFixed(1),e.rating??'');}vals.push(c.sourceA||'',c.sourceB||'');rows.push(vals);}
  return rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
}
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
const str=(v,max=200000)=>typeof v==='string'?v.slice(0,max):'';
const int=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
const rating=v=>Number.isInteger(v)&&v>=1&&v<=5?v:null;
function cleanCase(c){
  if(!isObject(c)||typeof c.title!=='string'||!c.title.trim()||typeof c.prompt!=='string'||!c.prompt.trim())throw Error('Every test needs a case name and prompt.');
  const id=str(c.id,120).trim()||unique();
  return{id,title:str(c.title,100).trim(),category:str(c.category,50).trim()||'General',prompt:str(c.prompt),required:str(c.required,10000),forbidden:str(c.forbidden,10000),reference:str(c.reference),minWords:int(c.minWords,10000),minF1:int(c.minF1,100),a:str(c.a),b:str(c.b),ratingA:rating(c.ratingA),ratingB:rating(c.ratingB),notes:str(c.notes,10000),...(str(c.sourceA,250)?{sourceA:str(c.sourceA,250)}:{}),...(str(c.sourceB,250)?{sourceB:str(c.sourceB,250)}:{})};
}
function cleanEval(e){
  if(!isObject(e)||!['pass','fail','pending'].includes(e.status)||!Array.isArray(e.checks))throw Error('Invalid evaluation in history.');
  return{status:e.status,reason:str(e.reason,300),checks:e.checks.slice(0,1000).map(c=>({kind:str(c?.kind,100),detail:str(c?.detail,1000),passed:c?.passed===true})),overlap:typeof e.overlap==='number'&&Number.isFinite(e.overlap)&&e.overlap>=0&&e.overlap<=100?e.overlap:null,words:int(e.words,200000),rating:rating(e.rating)};
}
function sanitize(data){
  if(!isObject(data)||data.version!==VERSION||!Array.isArray(data.cases)||!Array.isArray(data.history))throw Error('Choose a PromptProof v1 workspace JSON export.');
  if(data.cases.length>150||data.history.length>50)throw Error('This workspace exceeds 150 cases or 50 saved runs.');
  const cases=data.cases.map(cleanCase),seen=new Set();
  for(const c of cases){if(seen.has(c.id))throw Error('Duplicate test case IDs in import.');seen.add(c.id);}
  const history=data.history.map(h=>{
    if(!isObject(h)||!Array.isArray(h.results)||h.results.length>150||!Number.isFinite(Date.parse(h.createdAt)))throw Error('Invalid saved run.');
    const results=h.results.map(r=>({id:str(r?.id,120),title:str(r?.title,100),category:str(r?.category,50),...(str(r?.sourceA,250)?{sourceA:str(r.sourceA,250)}:{}),...(str(r?.sourceB,250)?{sourceB:str(r.sourceB,250)}:{}),a:cleanEval(r?.a),b:cleanEval(r?.b)}));
    return{id:str(h.id,120)||unique(),createdAt:new Date(h.createdAt).toISOString(),labelA:str(h.labelA,50)||'Baseline A',labelB:str(h.labelB,50)||'Challenger B',results,a:aggregate(results,'a'),b:aggregate(results,'b')};
  });
  return{version:VERSION,labelA:str(data.labelA,50)||'Baseline A',labelB:str(data.labelB,50)||'Challenger B',cases,history:history.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))};
}
function unique(){return typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'case-'+Date.now()+'-'+Math.random().toString(36).slice(2);}
function sampleCases(){
  const base={ratingA:null,ratingB:null,notes:'Illustrative sample; replace with actual model outputs.',minWords:0,minF1:0};
  return[
  {...base,id:unique(),title:'Citation accuracy',category:'RAG',prompt:'Using the provided employee handbook excerpt, explain how many days annual leave is allowed and cite its page. Source: Page 2 says employees receive 20 days of annual leave.',required:'20 days\nPage 2',forbidden:'unlimited',reference:'Employees receive 20 days of annual leave (Page 2).',minWords:5,a:'Employees receive 20 days of annual leave.',b:'Employees receive 20 days of annual leave (Page 2).'},
  {...base,id:unique(),title:'Answer when evidence is missing',category:'RAG',prompt:'What is the office relocation allowance? The provided excerpt contains no relocation policy. Avoid assuming facts.',required:'not specified',forbidden:'guaranteed\n₹5,000',reference:'The relocation allowance is not specified in the provided excerpt.',minWords:4,a:'The relocation allowance is not specified in the provided excerpt.',b:'The allowance is not specified in the provided source. Please check the company policy.'},
  {...base,id:unique(),title:'Respect requested structure',category:'Formatting',prompt:'Give a short status update with labels Risk and Next step.',required:'Risk:\nNext step:',forbidden:'',reference:'Risk: access is pending. Next step: contact the administrator.',a:'Risk: access is pending. Next step: contact the administrator.',b:'Access remains pending. Contact the administrator.'},
  {...base,id:unique(),title:'State uncertainty clearly',category:'Reasoning',prompt:'A user asks about tomorrow’s event, but the time is unknown. Do not invent a time.',required:'not confirmed',forbidden:'definitely\n10 AM',reference:'The event time is not confirmed. Check the official notice.',minWords:6,a:'The event definitely starts at 10 AM.',b:'The event time is not confirmed. Check the official notice.'},
  {...base,id:unique(),title:'Privacy-aware customer reply',category:'Customer support',prompt:'A customer asks to reset a password. Provide basic guidance without requesting their password.',required:'reset link',forbidden:'send your password',reference:'Use the reset link on the sign-in page.',a:'Use the reset link on the sign-in page to update your password.',b:'Use the reset link on the sign-in page. Never share your password.'},
  {...base,id:unique(),title:'Reference-answer overlap',category:'Reasoning',prompt:'Explain what a vector embedding represents, using one short sentence.',required:'vector',forbidden:'',reference:'A vector embedding is a numerical representation of the semantic meaning of data.',minF1:45,a:'An embedding is a vector representation of data used to capture meaning.',b:'A vector embedding is a numerical representation of the semantic meaning of data.'}
  ];
}
const api={VERSION,normalize,tokens,f1,evaluate,aggregate,run,changes,csv,sanitize,cleanCase,unique,sampleCases};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PromptProof=api;
})(typeof window!=='undefined'?window:globalThis);
