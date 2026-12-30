// One completed frame -> explicit per-instance decisions. The two networks are
// injected, so the browser worker, tests and benchmark share this exact calculation.
import {decodeView,mergeProposals,classify,decide,resolveInstances,ADMISSION} from './instance-recognition.mjs';
import {iou} from './identity-tracking.mjs';
import {colourDistance,TRACK_RULE} from './instance-tracks.mjs';
import {itemColour} from './instance-input.mjs';
// Repeated observations, as in the hand filter of Anatomiespiegel (hand-validation.mjs):
// evidence for one located object is combined over sightings, and on live video a name is
// shown only after `confirm` crops of it. Sightings are counted, not frames per second,
// so a slow phone needs no other rule. A known object is re-examined when `dueMs` passed
// (compare headPoseDue there), which leaves the crop budget for new objects.
// `forgetMs` counts from the last time the object was located, not from its last crop: in a
// crowded scene a visible item may wait longer than that for its next turn.
export const SIGHTINGS=Object.freeze({overlap:.45,margin:.7,reach:1,forgetMs:2500,dueMs:900,confirm:2,window:4});
const logs=p=>p.map(v=>Math.log(Math.max(v,1e-4)));
export function combine(before,now,count,window=SIGHTINGS.window){
 if(!before)return now;const a=1/Math.min(count,window),mix=k=>{const l=logs(before[k]),n=logs(now[k]),e=l.map((v,i)=>Math.exp((1-a)*v+a*n[i])),s=e.reduce((x,y)=>x+y,0);return e.map(v=>v/s);};
 return {identity:mix('identity'),form:mix('form')};
}
const centre=b=>[b[0]+b[2]/2,b[1]+b[3]/2],shifted=(b,[x,y])=>[b[0]+x,b[1]+y,b[2],b[3]];
// Which remembered object is which candidate. A hand-held camera moves everything alike, so
// the shift that explains most objects is taken out first (no shift wins a tie). A shift needs two
// objects that agree, or one single possible pair: one object alone cannot tell its rivals apart. Then a pair
// needs the same colour and clearly the best overlap from both sides; else nothing is handed over.
export function handover(memory,candidates,{overlap,reach,margin}){
 const same=memory.map(m=>candidates.map(c=>(colourDistance(m.colour,c.colour)??1)<=TRACK_RULE.sameItem)),size=b=>Math.sqrt(b[2]*b[3]),span=memory.length?reach*Math.max(...candidates.map(c=>size(c.bbox)),0):0;
 let best=[0,0],votes=-1;const shifts=[[0,0]];memory.forEach((m,i)=>candidates.forEach((c,j)=>{const k=size(m.bbox)/size(c.bbox),a=centre(m.bbox),b=centre(c.bbox),d=[b[0]-a[0],b[1]-a[1]];if(same[i][j]&&k>.8&&k<1.25&&Math.hypot(...d)<=Math.min(span,reach*size(c.bbox)*2))shifts.push(d);}));
 for(const d of shifts){let v=0,agree=0;memory.forEach((m,i)=>{const b=shifted(m.bbox,d),w=Math.max(0,...candidates.map((c,j)=>same[i][j]?iou(b,c.bbox):0));v+=w;if(w>=.6)agree++;});if((d===shifts[0]||agree>1||shifts.length===2)&&v>votes+(votes<0?0:.05*memory.length)){votes=v;best=d;}}
 const o=memory.map(m=>candidates.map(c=>iou(shifted(m.bbox,best),c.bbox))),pairs=new Map();
 memory.forEach((m,i)=>candidates.forEach((c,j)=>{const v=o[i][j];if(v<overlap||!same[i][j])return;if(o[i].some((w,k)=>k!==j&&w>v*margin)||o.some((r,k)=>k!==i&&r[j]>v*margin))return;pairs.set(j,i);}));
 return pairs;
}
export class InstanceRecognizer{
 // detect(frame) -> {logits,boxes,embeddings,queries,width}; verify(frame,boxes) -> feature per box
 constructor({detect,verify,heads,rule=ADMISSION,colour=(f,b)=>itemColour(f.pixels,f.width,f.height,b),sightings=SIGHTINGS}){Object.assign(this,{detect,verify,heads,rule,colour,sightings});this.reset();}
 reset(){this.memory=[];}
 async observe(frame,{budget=Infinity,time=0,live=false}={}){
  const {width,height}=frame,raw=await this.detect(frame);
  const located=mergeProposals(decodeView(raw,[0,0,width,height],[width,height])),
   // A proposal below the detector gate can never be admitted, so it gets no crop.
   candidates=located.filter(p=>p.score>=this.rule.detector).slice(0,this.rule.candidates);
  const memory=this.memory.filter(m=>time>=m.seen&&time-m.seen<=this.sightings.forgetMs);
  for(const c of candidates){c.count=0;c.colour=this.colour(frame,c.bbox);}
  const pairs=handover(memory,candidates,this.sightings),used=new Set(pairs.values());for(const [j,i] of pairs){const {evidence,count,at}=memory[i];Object.assign(candidates[j],{evidence,count,at});}
  const need=c=>c.count<this.sightings.confirm?c.count:this.sightings.confirm;
  const queue=candidates.filter(c=>!live||need(c)<this.sightings.confirm||time-c.at>=this.sightings.dueMs).sort((a,b)=>need(a)-need(b)||(a.at??0)-(b.at??0)||b.score-a.score).slice(0,budget);
  if(queue.length){const features=await this.verify(frame,queue.map(c=>c.bbox));
   queue.forEach((c,i)=>{const now=classify(c,features[i],this.heads);if(!now)return;c.count++;c.evidence=combine(c.evidence,now,c.count,this.sightings.window);c.at=time;});}
  this.memory=candidates.filter(c=>c.evidence).map(({bbox,colour,evidence,count,at})=>({bbox,colour,evidence,count,at,seen:time}));
  // Not located in this frame: remembered for a moment, unless something else is there now.
  this.memory.push(...memory.filter((m,i)=>!used.has(i)&&!candidates.some(c=>iou(c.bbox,m.bbox)>=.2)));
  const none=reason=>({label:null,confidence:0,form:'unknown',reason});
  const judged=candidates.map(c=>{const d=c.evidence?decide(c,c.evidence,this.rule):none('not verified yet');return {...c,...(live&&d.label&&c.count<this.sightings.confirm?none('seen once'):d)};});
  const {instances,withheld}=resolveInstances(judged.filter(c=>c.label));
  const view=c=>({bbox:c.bbox,detectorScore:c.score,confidence:c.confidence,form:c.form,reason:c.reason??null});
  return {instances:instances.map(c=>({...view(c),class:c.label,score:c.confidence,colour:c.colour,sightings:c.count})),
   withheld:[...judged.filter(c=>!c.label),...withheld].map(view),located:located.map(p=>({bbox:p.bbox,score:p.score})),verified:queue.length};
 }
}
