// Stable identity per physical item. Association itself is the production matcher
// (mutual best, ambiguity withheld). Added here, all conservative:
//   memory       a missed or occluded item is hidden, not shown, and may return; past
//                the matcher's own limit only at the same place, with the same colour,
//                and only when exactly one item and one memory fit each other
//   same item    a match must also have the same colour distribution, so a
//                replacement at the same spot gets a new identity
//   ambiguity    items that crossed without a unique match never regain their id later
//   evidence     what item-identity.mjs decided from the picture itself goes before all of this;
//                a memory lives longer for that, but is never shown and never matched by place alone
import {matchFruitDetections,iou} from './identity-tracking.mjs';
export const TRACK_RULE=Object.freeze({memoryMs:2500,evidenceMs:5000,mostHidden:12,matcherMs:1100,sameItem:.3});
// 0 = same colour distribution, 1 = no colour in common; null = no evidence.
export function colourDistance(a,b){return a&&b&&a.length===b.length&&a.length?a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/2:null;}
const near=(a,b)=>iou(a,b)>0||Math.hypot(a[0]+a[2]/2-b[0]-b[2]/2,a[1]+a[3]/2-b[1]-b[3]/2)<.65*(Math.hypot(a[2],a[3])+Math.hypot(b[2],b[3]))/2;
export class InstanceTracker{
 constructor({match=matchFruitDetections,...rule}={}){this.match=match;this.rule={...TRACK_RULE,...rule};this.reset();}
 reset(){this.active=[];this.hidden=[];this.captured=this.completed=-Infinity;}
 // Never continue this number: what is there now is not known to be the same item.
 forget(id){this.active=this.active.filter(t=>t.id!==id);this.hidden=this.hidden.filter(t=>t.id!==id);}
 // instances: named instances of one completed frame, {class,score,bbox,form,colour,observedAt,signature?}
 // completed: now. time: when that frame was captured. Everything remembered runs on capture time, so
 // `seen` never says more than the picture shows. What is returned as visible now must also be
 // recent now: a slow analysis can keep an identity, but cannot make an old picture current.
 // links: {bound,wait,refuted,fresh,ended} of rebind() for these instances. Without it the rules above decide
 // alone. What waits or starts anew still competes below: taken out, it would make another match look sure.
 update(all,completed,time=Math.min(completed,...all.map(i=>i.observedAt??completed)),links=null){
  if(completed<this.completed)this.reset();this.completed=completed;
  const current=()=>this.active.filter(t=>completed-t.seen<=this.rule.matcherMs);
  // Older than a frame that was already judged: it says nothing about the present.
  if(time<this.captured)return current();this.captured=time;
  const memory=[...this.active,...this.hidden].filter(t=>!links?.ended?.has(t.id)&&time>=t.seen&&time-t.seen<(links?this.rule.evidenceMs:this.rule.memoryMs)),known=new Set(memory.map(t=>t.id));
  const bound=new Map([...links?.bound??[]].filter(([,id])=>known.has(id)).map(([i,id])=>[all[i],id])),named=new Set(bound.values()),instances=all.filter(p=>!bound.has(p)),index=t=>all.findIndex(p=>p.class===t.class&&p.bbox.every((v,k)=>v===t.observedBox[k])),no=(id,t)=>!!links?.refuted.size&&links.refuted.has(id+':'+index(t));
  // Evidence for a number that has ended is evidence against every other number.
  const waits=t=>!!links?.wait.has(index(t)),anew=t=>!!links&&(!!links.fresh?.has(index(t))||links.bound.has(index(t)));
  const alive=memory.filter(t=>!named.has(t.id)&&time-t.seen<this.rule.memoryMs);
  let previous=alive,out,replaced=[];
  for(;;){
   out=this.match(previous,instances,time,0);const by=new Map(previous.map(t=>[t.id,t]));
   const bad=new Set(out.filter(t=>{const p=by.get(t.id),d=p&&colourDistance(p.colour,t.colour);return p&&no(t.id,t)||d!=null&&d>this.rule.sameItem;}).map(t=>t.id));
   if(!bad.size)break;replaced.push(...previous.filter(t=>bad.has(t.id)));previous=previous.filter(t=>!bad.has(t.id));
  }
  const gone=previous.filter(t=>time-t.seen>=this.rule.matcherMs),fits=(o,t)=>o.class===t.class&&!no(o.id,t)&&near(o.bbox,t.bbox)&&(colourDistance(o.colour,t.colour)??1)<=this.rule.sameItem;
  for(const t of out){if(t.identityAssociation!=='new'||t.geometryAmbiguous||waits(t)||anew(t))continue;const o=gone.filter(g=>fits(g,t));if(o.length===1&&out.filter(q=>q.class===t.class&&near(o[0].bbox,q.bbox)).length===1){t.id=o[0].id;t.identityAssociation='returned';}}
  out=out.filter(t=>!waits(t)).map(t=>anew(t)&&memory.some(m=>m.id===t.id)?{...t,id:this.match([],[all[index(t)]],time,0)[0].id,velocity:null,identityAssociation:'new'}:t);
  for(const [p,id] of bound)out.push({...p,id,seen:time,observedAt:p.observedAt??time,observedBox:p.bbox.slice(),bbox:p.bbox.slice(),velocity:null,geometryAmbiguous:false,identityReset:false,identityAssociation:'evidence'});
  const by=new Map(memory.map(t=>[t.id,t])),other=new Set(replaced.map(t=>t.id));
  for(const t of out){const p=other.has(t.id)?null:by.get(t.id);
   t.observedForm=t.form;t.sightings=(p?.sightings??0)+1;t.returned=!!p&&this.hidden.includes(p);
   // The last picture that was judged in time. Only that may keep a name on the screen; null: never yet.
   t.timely=completed-time<=this.rule.matcherMs?time:p?.timely??null;
   // One contradicting state observation is not a state change.
   if(p&&p.observedForm!==t.form)t.form='unknown';
  }
  const kept=new Set(out.map(t=>t.id)),unclear=out.filter(t=>t.identityAssociation==='ambiguous-reacquire');
  const left=links?[...new Map([...previous,...memory].map(t=>[t.id,t])).values()]:previous;
  this.hidden=left.filter(t=>!kept.has(t.id)&&!unclear.some(u=>u.class===t.class&&near(u.bbox,t.bbox))).sort((a,b)=>b.seen-a.seen).slice(0,this.rule.mostHidden);
  this.active=out;return current();
 }
}
