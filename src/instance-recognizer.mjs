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
export const SIGHTINGS=Object.freeze({overlap:.45,forgetMs:2500,dueMs:900,confirm:2,window:4});
const logs=p=>p.map(v=>Math.log(Math.max(v,1e-4)));
export function combine(before,now,count,window=SIGHTINGS.window){
 if(!before)return now;const a=1/Math.min(count,window),mix=k=>{const l=logs(before[k]),n=logs(now[k]),e=l.map((v,i)=>Math.exp((1-a)*v+a*n[i])),s=e.reduce((x,y)=>x+y,0);return e.map(v=>v/s);};
 return {identity:mix('identity'),form:mix('form')};
}
export class InstanceRecognizer{
 // detect(frame) -> {logits,boxes,embeddings,queries,width}; verify(frame,boxes) -> feature per box
 constructor({detect,verify,heads,rule=ADMISSION,colour=(f,b)=>itemColour(f.pixels,f.width,f.height,b)}){Object.assign(this,{detect,verify,heads,rule,colour});this.reset();}
 reset(){this.memory=[];}
 async observe(frame,{budget=Infinity,time=0,live=false}={}){
  const {width,height}=frame,raw=await this.detect(frame);
  const located=mergeProposals(decodeView(raw,[0,0,width,height],[width,height])),
   // A proposal below the detector gate can never be admitted, so it gets no crop.
   candidates=located.filter(p=>p.score>=this.rule.detector).slice(0,this.rule.candidates);
  const memory=this.memory.filter(m=>time>=m.seen&&time-m.seen<=SIGHTINGS.forgetMs),near=(a,b)=>iou(a.bbox,b.bbox)>=SIGHTINGS.overlap;
  // Earlier evidence belongs to a candidate only when place and colour agree and neither
  // side has a rival. A replaced or crossing item therefore starts without evidence.
  for(const c of candidates){c.count=0;c.colour=this.colour(frame,c.bbox);const fits=memory.filter(m=>near(m,c)),m=fits[0];
   if(fits.length===1&&candidates.filter(o=>near(o,m)).length===1&&(colourDistance(m.colour,c.colour)??1)<=TRACK_RULE.sameItem)Object.assign(c,{evidence:m.evidence,count:m.count,at:m.at});}
  const need=c=>c.count<SIGHTINGS.confirm?c.count:SIGHTINGS.confirm;
  const queue=candidates.filter(c=>!live||need(c)<SIGHTINGS.confirm||time-c.at>=SIGHTINGS.dueMs).sort((a,b)=>need(a)-need(b)||(a.at??0)-(b.at??0)||b.score-a.score).slice(0,budget);
  if(queue.length){const features=await this.verify(frame,queue.map(c=>c.bbox));
   queue.forEach((c,i)=>{const now=classify(c,features[i],this.heads);if(!now)return;c.count++;c.evidence=combine(c.evidence,now,c.count);c.at=time;});}
  this.memory=candidates.filter(c=>c.evidence).map(({bbox,colour,evidence,count,at})=>({bbox,colour,evidence,count,at,seen:time}));
  const none=reason=>({label:null,confidence:0,form:'unknown',reason});
  const judged=candidates.map(c=>{const d=c.evidence?decide(c,c.evidence,this.rule):none('not verified yet');return {...c,...(live&&d.label&&c.count<SIGHTINGS.confirm?none('seen once'):d)};});
  const {instances,withheld}=resolveInstances(judged.filter(c=>c.label));
  const view=c=>({bbox:c.bbox,detectorScore:c.score,confidence:c.confidence,form:c.form,reason:c.reason??null});
  return {instances:instances.map(c=>({...view(c),class:c.label,score:c.confidence,colour:c.colour,sightings:c.count})),
   withheld:[...judged.filter(c=>!c.label),...withheld].map(view),located:located.map(p=>({bbox:p.bbox,score:p.score})),verified:queue.length};
 }
}
