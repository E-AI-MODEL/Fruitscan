// The first integration is local opt-in. Neither the old private model nor its
// weights is imported or used by the deterministic worker.
export function adaptiveObservedEnabled(location=globalThis.location){
 return !!location&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('adaptive-observed')==='1';
}
export function makeAdaptiveInfer({createWorker=()=>new Worker(new URL('./adaptive-observation-worker.js',import.meta.url),{type:'module'}),timeout=450}={}){
 let worker=null,sequence=0,broken=false;
 return input=>new Promise((resolve,reject)=>{
  if(broken){reject(Error('Adaptive worker unavailable'));return;}
  try{if(!worker)worker=createWorker();}catch(e){broken=true;reject(e);return;}
  const id=++sequence;let timer,settled=false;
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);worker?.removeEventListener('message',onMessage);worker?.removeEventListener('error',onError);if(error){broken=true;worker?.terminate();worker=null;reject(error);}else resolve(result);};
  const onMessage=e=>{if(e.data.id!==id)return;finish(e.data.error?Error(e.data.error):null,e.data.result);};
  const onError=e=>finish(Error(e.message||'Adaptive worker failed'));
  worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);
  timer=setTimeout(()=>finish(Error('Adaptive worker timeout')),timeout);
  // Only copied crop arrays are transferred; no camera image leaves the browser.
  try{worker.postMessage({id,input},[input.pixels.buffer,input.mask.mask.buffer]);}catch(e){finish(e);}
 });
}
const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.key===b.key&&a.frame===b.frame&&a.base===b.base;
export class AdaptiveObservationScheduler{
 constructor({infer,clock=()=>performance.now(),cadenceMs=120,maxAgeMs=120,cacheLimit=3}={}){
  if(typeof infer!=='function')throw TypeError('infer');
  Object.assign(this,{infer,clock,cadenceMs,maxAgeMs,cacheLimit});this.epoch=0;this.pending=null;this.lastStart=-Infinity;this.cache=new Map();this.stats={started:0,accepted:0,withheld:0,discarded:0,errors:0,invalidated:0,expired:0,workerMs:0};
 }
 invalidate(){this.epoch++;this.cache.clear();if(this.pending)this.pending.invalid=true;this.lastStart=-Infinity;this.stats.invalidated++;}
 prune(ids){const valid=new Set(ids);for(const id of this.cache.keys())if(!valid.has(id))this.cache.delete(id);if(this.pending&&!valid.has(this.pending.snapshot.id))this.pending.invalid=true;}
 observe(s){
  if(!s)return null;
  if(this.pending?.snapshot.id===s.id&&!same(this.pending.snapshot,s))this.pending.invalid=true;
  const c=this.cache.get(s.id);
  if(!c)return null;
  if(!same(c.snapshot,s)){this.cache.delete(s.id);return null;}
  if(s.mode==='live'&&c.result&&this.clock()-c.started>this.maxAgeMs){const aged={...c,result:null};this.cache.set(s.id,aged);this.stats.expired++;return aged;}
  return c;
 }
 request(s,current){
  if(!s?.base?.registration?.valid||!s.base.mask||!s.base.pixels||typeof current!=='function'||this.pending||this.clock()-this.lastStart<this.cadenceMs||this.observe(s))return false;
  const b=s.base,p={snapshot:s,epoch:this.epoch,start:this.clock(),invalid:false};this.pending=p;this.lastStart=p.start;this.stats.started++;
  const input={pixels:new Uint8ClampedArray(b.pixels),mask:{...b.mask,mask:new Uint8Array(b.mask.mask)},fit:b.registration,ratio:b.box[2]/b.box[3],kind:s.kind,signature:s.signature,width:b.side,height:b.side};
  const fresh=()=>!p.invalid&&p.epoch===this.epoch&&same(s,current())&&(s.mode!=='live'||this.clock()-p.start<=this.maxAgeMs);
  Promise.resolve().then(()=>this.infer(input)).then(result=>{
   if(!fresh()){this.stats.discarded++;return;}
   this.stats.workerMs+=result?.ms||0;
   if(result?.mask&&result.registration?.valid)this.stats.accepted++;else this.stats.withheld++;
   this.cache.set(s.id,{snapshot:s,started:p.start,result:result??null});while(this.cache.size>this.cacheLimit)this.cache.delete(this.cache.keys().next().value);
  }).catch(()=>{this.stats.errors++;if(fresh())this.cache.set(s.id,{snapshot:s,started:p.start,result:null});}).finally(()=>{if(this.pending===p)this.pending=null;});
  return true;
 }
}
