import {ROI_SIDE,sameSnapshot} from './roi-scheduler.mjs';
import {seedMotion,transportMotion} from './motion-registration.mjs';
// Separate local experimental scheduler; strict default ROI is unchanged.
// Seed-to-current matching, never previous transported mask to next frame.
export class MotionRoiScheduler{
 constructor({infer,clock=()=>performance.now(),cadenceMs=100,maxAgeMs=200,cacheLimit=3,transport=transportMotion,seed=seedMotion}={}){
  if(typeof infer!=='function')throw new TypeError('infer');Object.assign(this,{infer,clock,cadenceMs,maxAgeMs,cacheLimit,transport,seed});this.cache=new Map();this.pending=null;this.lastStart=-Infinity;this.epoch=0;this.stats={started:0,accepted:0,discarded:0,errors:0,invalidated:0,motionAccepted:0,motionRejected:0,motionMs:0};
 }
 invalidate(){this.epoch++;this.cache.clear();if(this.pending)this.pending.obsolete=true;this.lastStart=-Infinity;this.stats.invalidated++;}
 prune(ids){const valid=new Set(ids);for(const id of this.cache.keys())if(!valid.has(id))this.cache.delete(id);if(this.pending&&!valid.has(this.pending.snapshot.id))this.pending.obsolete=true;}
 clone(s){return {...s,box:[...s.box],pixels:new Uint8ClampedArray(s.pixels)};}
 advance(c,current){
  if(!current||c.seedSnapshot.id!==current.id||c.seedSnapshot.key!==current.key)return null;
  if(sameSnapshot(c.seedSnapshot,current))return {snapshot:current,mask:c.seedMask??null,origin:'roi'};
  if(c.latest&&sameSnapshot(c.latest.snapshot,current)&&this.clock()-c.started<=this.maxAgeMs)return c.latest;
  if(current.mode!=='live'||this.clock()-c.started>this.maxAgeMs||!c.seed)return null;
  const r=this.transport(c.seed,current.pixels);this.stats.motionMs+=r.ms||0;
  if(!r.valid){this.stats.motionRejected++;return null;}
  this.stats.motionAccepted++;return {snapshot:current,mask:r.mask,origin:'motion',diagnostic:{inliers:r.inliers,matched:r.matched,residual:r.medianResidual,ms:r.ms}};
 }
 observe(s){
  if(!s)return null;const p=this.pending;if(p&&p.snapshot.id===s.id&&p.snapshot.key!==s.key)p.obsolete=true;
  const c=this.cache.get(s.id);if(!c)return null;
  if(c.latest&&sameSnapshot(c.latest.snapshot,s)&&(c.latest.origin==='roi'||this.clock()-c.started<=this.maxAgeMs))return c.latest;
  const updated=this.advance(c,s);
  if(!updated){this.cache.delete(s.id);/* A separately pending newer inference must prove its OWN current correspondence. */return null;}
  c.latest=updated;return updated;
 }
 request(snapshot,current){
  if(!snapshot||typeof current!=='function'||this.pending||this.clock()-this.lastStart<this.cadenceMs)return false;
  const existing=this.observe(snapshot);if(existing?.origin==='roi')return false;
  if(snapshot.pixels.length!==ROI_SIDE*ROI_SIDE*4)throw TypeError('Invalid ROI snapshot');
  const s=this.clone(snapshot),p={snapshot:s,epoch:this.epoch,start:this.clock(),obsolete:false};this.pending=p;this.lastStart=p.start;this.stats.started++;
  Promise.resolve().then(()=>this.infer(new Uint8ClampedArray(s.pixels))).then(mask=>{
   const live=s.mode==='live',now=current();
   if(p.obsolete||p.epoch!==this.epoch||live&&this.clock()-p.start>this.maxAgeMs||!now||now.key!==s.key||now.id!==s.id){this.stats.discarded++;return;}
   const c={seedSnapshot:s,seedMask:mask??null,seed:mask?this.seed(s.pixels,mask):null,started:p.start,latest:null};
   const result=this.advance(c,now);
   if(!result){this.stats.discarded++;return;}
   c.latest=result;this.cache.set(s.id,c);while(this.cache.size>this.cacheLimit)this.cache.delete(this.cache.keys().next().value);this.stats.accepted++;
  }).catch(()=>{this.stats.errors++;if(!p.obsolete&&p.epoch===this.epoch&&sameSnapshot(s,current())){this.cache.set(s.id,{seedSnapshot:s,seedMask:null,seed:null,started:p.start,latest:{snapshot:s,mask:null,origin:'roi'}});}}).finally(()=>{if(this.pending===p)this.pending=null;});
  return true;
 }
}
