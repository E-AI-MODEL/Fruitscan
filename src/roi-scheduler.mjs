// Research-only current-frame contract. No object detector or class inference here.
const N=160;
export const ROI_SIDE=N;
export function equalPixels(a,b){if(!a||!b||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;}
export function sameSnapshot(a,b){return !!a&&!!b&&a.key===b.key&&equalPixels(a.pixels,b.pixels);}
export class RoiScheduler{
 constructor({infer,clock=()=>performance.now(),cadenceMs=100,maxAgeMs=200,cacheLimit=3}={}){if(typeof infer!=='function')throw new TypeError('infer');this.infer=infer;this.clock=clock;this.cadenceMs=cadenceMs;this.maxAgeMs=maxAgeMs;this.cacheLimit=cacheLimit;this.cache=new Map();this.pending=null;this.lastStart=-Infinity;this.epoch=0;this.stats={started:0,accepted:0,discarded:0,errors:0,invalidated:0};}
 invalidate(){this.epoch++;this.cache.clear();if(this.pending)this.pending.obsolete=true;this.stats.invalidated++;this.lastStart=-Infinity;}
 observe(snapshot){if(!snapshot)return null;const p=this.pending;if(p&&p.snapshot.id===snapshot.id&&!sameSnapshot(p.snapshot,snapshot))p.obsolete=true;const c=this.cache.get(snapshot.id);if(!c)return null;if(!sameSnapshot(c.snapshot,snapshot)){this.cache.delete(snapshot.id);return null;}return c;}
 prune(ids){const valid=new Set(ids);for(const id of this.cache.keys())if(!valid.has(id))this.cache.delete(id);if(this.pending&&!valid.has(this.pending.snapshot.id))this.pending.obsolete=true;}
 request(snapshot,current){
  if(!snapshot||typeof current!=='function'||this.pending||this.clock()-this.lastStart<this.cadenceMs||this.observe(snapshot))return false;
  if(snapshot.pixels.length!==N*N*4)throw new TypeError('Invalid ROI snapshot');
  const s={...snapshot,box:[...snapshot.box],pixels:new Uint8ClampedArray(snapshot.pixels)};const p={snapshot:s,epoch:this.epoch,start:this.clock(),obsolete:false};this.pending=p;this.lastStart=p.start;this.stats.started++;
  Promise.resolve().then(()=>this.infer(new Uint8ClampedArray(s.pixels))).then(mask=>{
   if(p.obsolete||p.epoch!==this.epoch||(s.mode==='live'&&this.clock()-p.start>this.maxAgeMs)||!sameSnapshot(s,current())){this.stats.discarded++;return;}
   this.cache.set(s.id,{snapshot:s,mask:mask??null});while(this.cache.size>this.cacheLimit)this.cache.delete(this.cache.keys().next().value);this.stats.accepted++;
  }).catch(()=>{this.stats.errors++;if(!p.obsolete&&p.epoch===this.epoch&&sameSnapshot(s,current()))this.cache.set(s.id,{snapshot:s,mask:null});}).finally(()=>{if(this.pending===p)this.pending=null;});
  return true;
 }
}
