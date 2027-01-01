// Two detectors on one picture, joined without giving up what the shipped one could. It is the better one for fruit that fills the picture,
// the other for small fruit near people. Neither is simply added to the other: what only one of them sees needs more.
// Numbers from development photos: research/recognition/detector-pair/PROTOCOL.md. Pure calculation.
import {iou} from './identity-tracking.mjs';
export const PAIR=Object.freeze({admit:.58,place:.5,contradicted:.2,doubtful:.5,small:.02,sure:.82});
export function pairNames(shipped,other,width,height,rule=PAIR){
 const best=(p,list)=>Math.max(0,...list.filter(q=>q.class===p.class&&iou(p.bbox,q.bbox)>=rule.place).map(q=>q.score)),under=rule.admit-.01,out=[],rest=[];
 const free=p=>out.every(q=>iou(p.bbox,q.bbox)<rule.place),strongest=list=>[...list].sort((a,b)=>b.score-a.score);
 for(const p of strongest(shipped)){const s=best(p,other);if(p.score<rule.admit)rest.push(p);else if(s>=rule.contradicted)out.push({...p,score:Math.max(p.score,s),by:s>=rule.admit?'both':'shipped'});}
 for(const p of strongest(other)){const alone=p.score>=(p.bbox[2]*p.bbox[3]<rule.small*width*height?rule.admit:rule.sure),both=p.score>=rule.doubtful&&best(p,shipped)>=rule.doubtful;
  if((alone||both)&&free(p))out.push({...p,score:Math.max(rule.admit,p.score),by:both?'both':'other'});else if(!alone&&!both)rest.push(p);}
 // Not admitted: below the threshold, whatever its score was.
 for(const p of strongest(rest))if(p.score>=rule.doubtful&&free(p))out.push({...p,score:Math.min(under,p.score),by:'none'});
 return out;
}

// Experimental live-only policy: absence of corroboration is not evidence that
// the existing detector was wrong. Preserve baseline admissions, allow new
// detections only with support or for genuinely small objects at the previously
// established .72 whole-view threshold. Never replace a large object with an
// uncorroborated second-only prediction.
export function conservativeNames(shipped,other,width,height,rule=PAIR){
 const target=p=>['apple','banana','orange','carrot'].includes(p.class);
 const out=shipped.filter(p=>target(p)&&p.score>=rule.admit).map(p=>({...p,by:'shipped'}));
 for(const p of pairNames(shipped,other,width,height,rule)){
  if(!target(p)||p.score<rule.admit)continue;
  const same=out.find(q=>q.class===p.class&&iou(q.bbox,p.bbox)>=rule.place);
  if(same){if(p.by==='both')same.by='both';continue;}
  if(out.some(q=>iou(q.bbox,p.bbox)>=rule.place))continue;
  const small=p.bbox[2]*p.bbox[3]<rule.small*width*height;
  if(p.by==='both'||p.by==='other'&&small&&p.score>=.72)out.push(p);
 }
 return out;
}
