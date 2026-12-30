// One completed frame -> explicit per-instance decisions. The two networks are
// injected, so the browser worker, tests and benchmark share this exact calculation.
import {decodeView,mergeProposals,classify,decide,resolveInstances,ADMISSION} from './instance-recognition.mjs';
import {iou} from './identity-tracking.mjs';
import {colourDistance,TRACK_RULE} from './instance-tracks.mjs';
import {itemColour} from './instance-input.mjs';
export const REUSE=Object.freeze({overlap:.6,maxAgeMs:700});
export class InstanceRecognizer{
 // detect(frame) -> {logits,boxes,embeddings,queries,width}; verify(frame,boxes) -> feature per box
 constructor({detect,verify,heads,rule=ADMISSION,colour=(f,b)=>itemColour(f.pixels,f.width,f.height,b)}){Object.assign(this,{detect,verify,heads,rule,colour});this.reset();}
 reset(){this.memory=[];}
 // A crop verification costs more than a frame can spend on many items, so on live
 // video a recent feature is reused for the same located object and the rest of the
 // budget goes to unverified, then to the oldest. Unverified means abstain, not guess.
 async observe(frame,{budget=Infinity,time=0}={}){
  const {width,height}=frame,raw=await this.detect(frame);
  const located=mergeProposals(decodeView(raw,[0,0,width,height],[width,height])),
   // A proposal below the detector gate can never be admitted, so it gets no crop.
   candidates=located.filter(p=>p.score>=this.rule.detector).slice(0,this.rule.candidates);
  const memory=this.memory.filter(m=>time>=m.at&&time-m.at<=REUSE.maxAgeMs);
  for(const c of candidates){c.colour=this.colour(frame,c.bbox);const fits=memory.filter(m=>iou(m.bbox,c.bbox)>=REUSE.overlap),m=fits[0];
   if(fits.length===1&&candidates.filter(o=>iou(o.bbox,m.bbox)>=REUSE.overlap).length===1&&(colourDistance(m.colour,c.colour)??1)<=TRACK_RULE.sameItem){c.feature=m.feature;c.at=m.at;}}
  const queue=[...candidates].sort((a,b)=>(a.at??-Infinity)-(b.at??-Infinity)||b.score-a.score).filter(c=>!(c.at===time)).slice(0,budget);
  if(queue.length){const features=await this.verify(frame,queue.map(c=>c.bbox));queue.forEach((c,i)=>{c.feature=features[i];c.at=time;});}
  this.memory=candidates.filter(c=>c.feature).map(({bbox,colour,feature,at})=>({bbox,colour,feature,at}));
  const judged=candidates.map(c=>({...c,...(c.feature?decide(c,classify(c,c.feature,this.heads),this.rule):{label:null,confidence:0,form:'unknown',reason:'not verified yet'})}));
  const {instances,withheld}=resolveInstances(judged.filter(c=>c.label));
  const view=c=>({bbox:c.bbox,detectorScore:c.score,confidence:c.confidence,form:c.form,reason:c.reason??null});
  return {instances:instances.map(c=>({...view(c),class:c.label,score:c.confidence,colour:c.colour})),
   withheld:[...judged.filter(c=>!c.label),...withheld].map(view),located:located.map(p=>({bbox:p.bbox,score:p.score})),verified:queue.length};
 }
}
