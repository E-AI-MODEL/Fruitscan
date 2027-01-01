// A missed name is evidence only if the detector actually saw the whole
// previous box. An incompatible high-confidence class at the same place is
// a contradiction, not evidence that the object is actually that other class.
import {iou} from './identity-tracking.mjs';
const incompatible=new Set(['bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe','sports ball','frisbee','cell phone','remote','mouse','book','clock','keyboard','scissors','toothbrush']);
const valid=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
export function fullyObserved(box,view){
 if(!valid(box)||!valid(view))return false;
 const [x,y,w,h]=box,[l,t,bw,bh]=view;
 return x>=l&&y>=t&&x+w<=l+bw&&y+h<=t+bh;
}
export function contradictingBoxes(raw){
 return (raw??[]).filter(p=>incompatible.has(p.class)&&p.score>=.8&&valid(p.bbox));
}
export function contradicts(box,others=[]){
 return valid(box)&&others.some(p=>valid(p.bbox)&&iou(p.bbox,box)>=.72);
}
// Immediate naming remains possible. Only a name already independently
// observed twice can survive a genuine covered miss, and only for one miss.
// Out-of-view detector turns neither add nor erase support.
export class MirrorEvidence{
 constructor(){this.reset();}
 reset(){this.items=new Map();}
 keep(id,box,scope,others){
  if(contradicts(box,others))return false;
  const entry=this.items.get(id);
  if(!fullyObserved(box,scope))return true;
  return !!entry&&entry.count>=2&&!entry.missed;
 }
 note(fresh,held,pinned,scope){
  const next=new Map();
  for(const t of fresh){const old=this.items.get(t.id);next.set(t.id,{count:old&&!old.missed?Math.min(2,old.count+1):1,missed:false});}
  for(const t of held){const old=this.items.get(t.id);if(old)next.set(t.id,{...old,missed:old.missed||fullyObserved(pinned(t.id),scope)});}
  this.items=next;
 }
}
