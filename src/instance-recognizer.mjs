// One completed frame -> explicit per-instance decisions. The two networks are
// injected, so the browser worker, tests and benchmark share this exact calculation.
import {decodeView,mergeProposals,classify,sighting,classifyScene,decide,resolveInstances,ADMISSION,SCENE_ADMISSION,admissionFor} from './instance-recognition.mjs';
import {iou} from './identity-tracking.mjs';
import {colourDistance,TRACK_RULE} from './instance-tracks.mjs';
import {itemColour} from './instance-input.mjs';
// Repeated observations, after the hand filter of Anatomiespiegel (hand-validation.mjs):
// evidence for one located object is combined over sightings, so live video needs few crops
// per frame. A known object is re-examined when `dueMs` passed (compare headPoseDue there),
// which leaves the crop budget for new objects. Waiting for a second sighting before showing
// a name was measured and dropped: fewer correct names and no better precision.
// `forgetMs` counts from the last time the object was located, not from its last crop: in a
// crowded scene a visible item may wait longer than that for its next turn.
// Whose turn it is for a crop is kept apart from this evidence (see `turns`): it may be older,
// because it only orders the work and never supports a name.
export const SIGHTINGS=Object.freeze({overlap:.45,margin:.7,reach:1,forgetMs:2500,dueMs:900,window:4,missed:3});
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
// All observations of the present items, judged together: the k-th latest look at each item is
// judged next to the latest look at the others, then combined per item as above.
export function judgeTogether(items,heads){
 const latest=items.map(c=>({x:c.looks.at(-1),score:c.score})),first=classifyScene(latest,heads),deepest=Math.max(0,...items.map(c=>c.looks.length));
 const all=items.map((c,i)=>[first[i]]);for(let k=2;k<=deepest;k++)items.forEach((c,i)=>{if(c.looks.length<k)return;const view=latest.slice();view[i]={x:c.looks.at(-k),score:c.score};all[i].unshift(classifyScene(view,heads,[i])[0]);});
 return all.map(list=>list.reduce((e,now,n)=>combine(e,now,n+1),null));
}
export class InstanceRecognizer{
 // detect(frame) -> {logits,boxes,embeddings,queries,width}; verify(frame,boxes) -> feature per box
 constructor({detect,verify,heads,rule=heads?.version===2?SCENE_ADMISSION:ADMISSION,colour=(f,b)=>itemColour(f.pixels,f.width,f.height,b),sightings=SIGHTINGS}){Object.assign(this,{detect,verify,heads,rule,colour,sightings});this.reset();}
 // turns: for each located object the number of the analysis in which it last got a crop.
 reset(){this.memory=[];this.turns=[];this.analysis=0;this.served=0;}
 async observe(frame,{budget=Infinity,time=0,live=false}={}){
  const {width,height}=frame,raw=await this.detect(frame);
  const located=mergeProposals(decodeView(raw,[0,0,width,height],[width,height])),
   // A proposal below the detector gate can never be admitted, so it gets no crop.
   candidates=located.filter(p=>p.score>=this.rule.detector).slice(0,this.rule.candidates);
  const memory=this.memory.filter(m=>time>=m.seen&&time-m.seen<=this.sightings.forgetMs);
  for(const c of candidates){c.count=0;c.colour=this.colour(frame,c.bbox);}
  const pairs=handover(memory,candidates,this.sightings),used=new Set(pairs.values());for(const [j,i] of pairs){const {evidence,count,at,turn,looks}=memory[i];Object.assign(candidates[j],{evidence,count,at,turn,looks});}
  const owed=handover(this.turns,candidates,this.sightings),analysis=++this.analysis;candidates.forEach((c,j)=>c.turn??=this.turns[owed.get(j)]?.turn??0);
  const queue=candidates.filter(c=>!live||!c.count||time-c.at>=this.sightings.dueMs).sort((a,b)=>a.turn-b.turn||b.score-a.score);
  // Nothing recognised from the previous analysis: go round, or the best scores win every time.
  if(!pairs.size&&!owed.size&&queue.length>budget)queue.push(...queue.splice(0,this.served%queue.length));
  queue.splice(budget);this.served+=queue.length;for(const c of queue)c.turn=analysis;
  if(queue.length){const features=await this.verify(frame,queue.map(c=>c.bbox));
   queue.forEach((c,i)=>{if(this.heads.version===2){const x=sighting(c,features[i],this.heads);if(x){c.count++;c.at=time;c.looks=[...(c.looks??[]),x].slice(-this.sightings.window);}return;}const now=classify(c,features[i],this.heads);if(!now)return;c.count++;c.evidence=combine(c.evidence,now,c.count,this.sightings.window);c.at=time;});}
  if(this.heads.version===2){const known=candidates.filter(c=>c.looks);judgeTogether(known,this.heads).forEach((e,i)=>{known[i].evidence=e;});}
  this.memory=candidates.filter(c=>c.evidence).map(({bbox,colour,evidence,count,at,turn,looks})=>({bbox,colour,evidence,count,at,turn,looks,seen:time}));
  // Not located in this frame: remembered for a moment, unless something else is there now.
  this.memory.push(...memory.filter((m,i)=>!used.has(i)&&!candidates.some(c=>iou(c.bbox,m.bbox)>=.2)));
  const owned=new Set(owed.values());this.turns=[...candidates.filter(c=>c.turn).map(({bbox,colour,turn})=>({bbox,colour,turn,missed:0})),
   ...this.turns.filter((t,i)=>!owned.has(i)&&++t.missed<=this.sightings.missed&&!candidates.some(c=>iou(c.bbox,t.bbox)>=.2))];
  const none=reason=>({label:null,confidence:0,form:'unknown',reason});
  const rule=admissionFor(this.rule,candidates.length),judged=candidates.map(c=>{return {...c,...(c.evidence?decide(c,c.evidence,rule):none('not verified yet'))};});
  const {instances,withheld}=resolveInstances(judged.filter(c=>c.label));
  const view=c=>({bbox:c.bbox,detectorScore:c.score,confidence:c.confidence,form:c.form,reason:c.reason??null});
  return {instances:instances.map(c=>({...view(c),class:c.label,score:c.confidence,colour:c.colour,sightings:c.count})),
   withheld:[...judged.filter(c=>!c.label),...withheld].map(view),located:located.map(p=>({bbox:p.bbox,score:p.score})),verified:queue.length};
 }
}
