// Which known item is each thing an analysis found? Decided on evidence in the analysed picture itself:
//   place   the follower found the item's own patch in that very picture, and the found box lies there
//   look    an item that was lost (covered, overlooked) has the look it had while nothing was in front of it
// One item gets one number and one number goes to one item. Two that fit about equally well are no answer:
// both start anew. Clearly another look is another item. Too little in view to tell: no number yet.
import {iou} from './identity-tracking.mjs';
export const REBIND=Object.freeze({place:.5,rival:.7,memoryMs:5000,same:.92,plain:7,tint:28,margin:.1,part:.5,clear:.85,reach:2,most:4});
// 'same', 'other', 'part' (too much is covered to tell) or null (nothing to compare, or plain skin).
export function verdict(r,rule=REBIND){
 if(!r)return null;if(r.share<rule.part)return 'part';
 if(r.score>=rule.same&&r.tint<=rule.tint&&r.plain>=rule.plain)return 'same';
 return r.share<rule.clear?'part':r.plain<rule.plain&&r.tint<=rule.tint?null:'other';
}
const middle=b=>[b[0]+b[2]/2,b[1]+b[3]/2];
// Pairs that choose each other, each clearly before its next best.
function mutual(pairs,clearly){
 const best=(k,v)=>pairs.filter(p=>p[k]===v).sort((a,b)=>b.v-a.v),sure=[],unsure=[];
 for(const p of pairs){const a=best('i',p.i),b=best('id',p.id);if(a[0]!==p||b[0]!==p)continue;(clearly(p.v,a[1]?.v??-1)&&clearly(p.v,b[1]?.v??-1)?sure:unsure).push(p);}return {sure,unsure};
}
// known: every item with a number, shown or hidden. instances: what the analysis of the pinned frame named.
// bound: instance -> number. wait: instances not to be numbered yet. refuted: 'number:instance' that cannot be.
// fresh: instances that get a new number whatever else fits. ended: numbers that were disputed; nobody gets them again.
export function rebind({known,instances,follower,time,rule=REBIND}){
 const bound=new Map(),wait=new Set(),refuted=new Set(),fresh=new Set(),ended=new Set(),taken=new Set(),items=[...new Map(known.map(t=>[t.id,t])).values()],at=new Map(items.map(t=>[t.id,follower.pinnedBox(t.id)])),pairs=[];
 for(const t of items){const b=at.get(t.id);if(b)instances.forEach((p,i)=>{const v=p.class===t.class?iou(b,p.bbox):0;if(v>=rule.place)pairs.push({id:t.id,i,v});});}
 for(const p of mutual(pairs,(a,b)=>b<rule.rival*a).sure){bound.set(p.i,p.id);taken.add(p.id);}
 const covers=items.filter(t=>at.get(t.id)).map(t=>({id:t.id,box:at.get(t.id)})),looks=[];
 for(const t of items){if(taken.has(t.id)||time-t.seen>rule.memoryMs||time<t.seen)continue;
  const size=Math.sqrt(t.bbox[2]*t.bbox[3]),far=size*Math.min(rule.most,1+rule.reach*(time-t.seen)/1000),[x,y]=middle(t.bbox);
  instances.forEach((p,i)=>{if(bound.has(i)||p.class!==t.class)return;const [u,v]=middle(p.bbox);if(Math.hypot(u-x,v-y)>far)return;
   const r=follower.resemble(t.id,p.bbox,[...covers.filter(c=>c.id!==t.id).map(c=>c.box),...instances.filter(q=>q!==p).map(q=>q.bbox)].filter(b=>iou(b,p.bbox)<.7)),is=verdict(r,rule);
   if(is==='same')looks.push({id:t.id,i,v:r.score});else if(is==='part')wait.add(i);else if(is==='other')refuted.add(t.id+':'+i);});}
 const {sure,unsure}=mutual(looks,(a,b)=>a-b>=rule.margin);
 for(const p of sure){bound.set(p.i,p.id);taken.add(p.id);wait.delete(p.i);}
 // Alike to two, or two alike to one: neither continues it, nor does anything connected with them. One of the
 // numbers is certainly the wrong one, and which one stays unknown, so those numbers end here.
 const open=looks.filter(p=>!bound.has(p.i)&&!taken.has(p.id));for(const p of unsure){fresh.add(p.i);ended.add(p.id);}
 for(let more=true;more;){more=false;for(const p of open)if(fresh.has(p.i)!==ended.has(p.id)){fresh.add(p.i);ended.add(p.id);more=true;}}
 for(const i of fresh)wait.delete(i);
 return {bound,wait,refuted,fresh,ended};
}
