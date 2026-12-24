(function(root){
'use strict';
const KEY='promptproof.appearance.v1';
const palette=Object.freeze({ocean:'#4398e0',sage:'#64ad85',lavender:'#a38dd9',rose:'#e69cba',amber:'#eab765'});
const modes=['light','dark','system'];
const defaults=()=>({mode:'system',background:'default',custom:'#4398e0'});
const validHex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const clean=(p)=>{
  const d=defaults(),v=p&&typeof p==='object'?p:{};
  return{mode:modes.includes(v.mode)?v.mode:d.mode,background:['default','custom',...Object.keys(palette)].includes(v.background)?v.background:d.background,custom:validHex(v.custom)?v.custom.toLowerCase():d.custom};
};
function resolve(mode,systemDark){return mode==='system'?(systemDark?'dark':'light'):mode;}
function blend(base,tint,weight){
  const parse=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const a=parse(base),b=parse(tint);return '#'+a.map((x,i)=>Math.round(x*(1-weight)+b[i]*weight).toString(16).padStart(2,'0')).join('');
}
function background(theme,prefs){
  const base=theme==='dark'?'#0c1524':'#f4f6f9';
  return prefs.background==='default'?base:blend(base,prefs.background==='custom'?prefs.custom:palette[prefs.background],theme==='dark'?.20:.24);
}
const api={KEY,palette,defaults,validHex,clean,resolve,blend,background};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
const doc=root.document,media=typeof root.matchMedia==='function'?root.matchMedia('(prefers-color-scheme: dark)'):null;
let prefs;
function load(){try{return clean(JSON.parse(root.localStorage.getItem(KEY)||'null'));}catch{return defaults();}}
prefs=load();
function apply(){
  const theme=resolve(prefs.mode,media?.matches);
  doc.documentElement.dataset.theme=theme;
  doc.documentElement.style.setProperty('--canvas-background',background(theme,prefs));
  const meta=doc.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',background(theme,prefs));
}
apply();
function save(){
  try{root.localStorage.setItem(KEY,JSON.stringify(prefs));return true;}
  catch{return false;}
}
function set(next,message){
  prefs=clean({...prefs,...next});apply();const persisted=save();sync();
  if(!persisted)status('Appearance changed. Browser storage is unavailable; it may reset on reload.');
  else if(message)status(message);
}
function status(text){const el=doc.getElementById('appearance-status');if(el)el.textContent=text;}
function sync(){
  doc.querySelectorAll('input[name="appearance-mode"]').forEach(r=>{r.checked=r.value===prefs.mode;});
  doc.querySelectorAll('[data-background]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.background===prefs.background)));
  const c=doc.getElementById('appearance-color'),h=doc.getElementById('appearance-hex');
  if(c)c.value=prefs.custom;if(h)h.value=prefs.custom.toUpperCase();
  if(h)h.classList.toggle('custom-active',prefs.background==='custom');
  const b=doc.getElementById('appearance-button');
  if(b)b.title='Appearance: '+prefs.mode[0].toUpperCase()+prefs.mode.slice(1)+' theme';
}
function bind(){
  const dialog=doc.getElementById('appearance-dialog'),button=doc.getElementById('appearance-button');
  if(!dialog||!button)return;
  sync();
  button.addEventListener('click',()=>{sync();status('');dialog.showModal();dialog.querySelector('input[name="appearance-mode"]:checked')?.focus();});
  const close=()=>dialog.close();
  doc.getElementById('appearance-close').addEventListener('click',close);
  doc.getElementById('appearance-done').addEventListener('click',close);
  doc.querySelectorAll('input[name="appearance-mode"]').forEach(r=>r.addEventListener('change',()=>{if(r.checked)set({mode:r.value},r.value==='system'?'Theme follows your device.':r.value[0].toUpperCase()+r.value.slice(1)+' theme applied.');}));
  doc.querySelectorAll('[data-background]').forEach(b=>b.addEventListener('click',()=>set({background:b.dataset.background},b.textContent.trim()+' background applied.')));
  const color=doc.getElementById('appearance-color'),hex=doc.getElementById('appearance-hex');
  const applyHex=()=>{const v=hex.value.trim();if(!validHex(v)){status('Enter a color like #4398E0.');hex.setAttribute('aria-invalid','true');hex.focus();return;}hex.removeAttribute('aria-invalid');set({background:'custom',custom:v},'Custom background applied.');};
  color.addEventListener('input',()=>{hex.removeAttribute('aria-invalid');set({background:'custom',custom:color.value},'Custom background applied.');});
  doc.getElementById('appearance-apply').addEventListener('click',applyHex);
  hex.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyHex();}});
  doc.getElementById('appearance-reset').addEventListener('click',()=>{prefs=defaults();apply();const ok=save();sync();hex.removeAttribute('aria-invalid');status(ok?'Appearance reset to device theme and default background.':'Appearance reset for this session.');});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
if(media){const changed=()=>{if(prefs.mode==='system')apply();};if(media.addEventListener)media.addEventListener('change',changed);else media.addListener?.(changed);}
root.addEventListener('storage',e=>{if(e.key===KEY){prefs=load();apply();sync();}});
})(typeof window!=='undefined'?window:globalThis);
