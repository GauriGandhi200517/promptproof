/* Real local inference. No prompts are transmitted to a hosted model API. */
const MODEL='HuggingFaceTB/SmolLM2-135M-Instruct';
const REVISION='83212e1e2b3cfd6958f3707877bb878945dea8ee';
const CDN='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
let library=null,generator=null,loading=null,active=false;
let runtime='wasm';
const send=(id,type,extra={})=>self.postMessage({id,type,...extra});
function messageOf(error){return String(error?.message||error||'Unknown local model error').slice(0,450);}
async function load(id){
  if(generator)return generator;
  if(loading)return loading;
  loading=(async()=>{
    send(id,'stage',{message:'Loading AI runtime…'});
    library=await import(CDN);
    const {env,pipeline}=library;
    env.allowLocalModels=false;
    env.allowRemoteModels=true;
    env.useBrowserCache=true;
    // GitHub Pages does not provide cross-origin isolation. One WASM thread
    // avoids the unavailable SharedArrayBuffer / threaded-worker requirement.
    if(env.backends?.onnx?.wasm){env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;}
    const progress_callback=p=>{
      if(!p||typeof p!=='object')return;
      send(id,'progress',{status:String(p.status||''),file:String(p.file||p.name||'model file'),loaded:Number(p.loaded)||0,total:Number(p.total)||0,progress:Number.isFinite(p.progress)?p.progress:null});
    };
    send(id,'stage',{message:'Downloading model files or reading browser cache…'});
    // CPU/WASM by default: no need for WebGPU availability or GPU drivers.
    const options={revision:REVISION,dtype:'q8',device:'wasm',progress_callback};
    const instance=await pipeline('text-generation',MODEL,options);
    generator=instance;
    send(id,'ready',{model:MODEL,device:runtime,dtype:'q8'});
    return instance;
  })();
  try{return await loading;}finally{loading=null;}
}
function cleanMessages(messages){
  if(!Array.isArray(messages)||!messages.length||messages.length>9)throw Error('Invalid conversation.');
  const allowed=new Set(['user','assistant']);
  let chars=0;
  return messages.map(m=>{
    if(!m||!allowed.has(m.role)||typeof m.content!=='string'||!m.content.trim())throw Error('Invalid message.');
    chars+=m.content.length;if(chars>10000)throw Error('The conversation is too long for this small model.');
    return{role:m.role,content:m.content};
  });
}
self.onmessage=async({data})=>{
  const id=data?.id;
  if(!id||!['load','generate'].includes(data?.type))return;
  if(active){send(id,'error',{message:'The local model is busy.'});return;}
  active=true;
  try{
    const model=await load(id);
    if(data.type==='load'){send(id,'complete',{model:MODEL,device:runtime,dtype:'q8'});return;}
    const messages=cleanMessages(data.messages);
    const variant=data.variant==='creative'?'creative':'focused';
    const max_new_tokens=Math.max(8,Math.min(112,Number(data.maxTokens)||96));
    send(id,'stage',{message:'Generating on this device…'});
    let streamed='';
    const streamer=new library.TextStreamer(model.tokenizer,{
      skip_prompt:true,skip_special_tokens:true,
      callback_function:text=>{if(typeof text==='string'&&text){streamed+=text;send(id,'token',{text});}}
    });
    const options={max_new_tokens,do_sample:variant==='creative',repetition_penalty:1.1,streamer};
    if(variant==='creative'){options.temperature=.75;options.top_p=.9;}
    const result=await model(messages,options);
    const generated=result?.[0]?.generated_text;
    const last=Array.isArray(generated)?generated[generated.length-1]:null;
    const text=(last?.role==='assistant'&&typeof last.content==='string'?last.content:streamed).trim();
    if(!text)throw Error('The model returned an empty response. Try a shorter prompt or another decoding variant.');
    send(id,'complete',{text,variant,model:MODEL,device:runtime,dtype:'q8'});
  }catch(error){send(id,'error',{message:messageOf(error)});}
  finally{active=false;}
};
