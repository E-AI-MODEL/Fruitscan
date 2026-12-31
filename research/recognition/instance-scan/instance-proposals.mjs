// Source-coordinate proposal consolidation. No new identity from geometry alone.
// This experiment deliberately preserves valid baseline registrations.
export const kinds=new Set(['apple','banana','orange','carrot']);
const intersection=(a,b)=>Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));
const area=b=>b[2]*b[3];
const overlap=(a,b)=>intersection(a,b)/Math.min(area(a),area(b));
const iou=(a,b)=>intersection(a,b)/(area(a)+area(b)-intersection(a,b));
const valid=p=>kinds.has(p.class)&&Number.isFinite(p.score)&&Array.isArray(p.bbox)&&p.bbox.length===4&&p.bbox.every(Number.isFinite)&&p.bbox[2]>0&&p.bbox[3]>0;
export function windows(w,h){
 if(!Number.isFinite(w)||!Number.isFinite(h)||Math.max(w,h)<420||Math.min(w,h)<96)return [];
 const cw=Math.round(w*.62),ch=Math.round(h*.62);
 return [[0,0,cw,ch],[w-cw,0,cw,ch],[0,h-ch,cw,ch],[w-cw,h-ch,cw,ch]];
}
// Full-frame edges may genuinely occlude fruit; synthetic tile edges must not
// truncate a detection, otherwise two tiles could report one fruit as two.
export function unproject(p,win,canvas,w,h){
 if(!p?.bbox?.every(Number.isFinite)||p.bbox.length!==4)return null;
 const [x,y,bw,bh]=p.bbox,[tx,ty,tw,th]=win;
 if(bw<=0||bh<=0||x<0||y<0||x+bw>canvas[0]+1||y+bh>canvas[1]+1)return null;
 if((tx>0&&x<3)||(ty>0&&y<3)||(tx+tw<w&&x+bw>canvas[0]-3)||(ty+th<h&&y+bh>canvas[1]-3))return null;
 const sx=tw/canvas[0],sy=th/canvas[1];
 return {...p,bbox:[tx+x*sx,ty+y*sy,bw*sx,bh*sy]};
}
// A valid primary fit is never replaced. Newly observed independent candidates
// must pass existing shape gates. Reject ambiguous overlapping proposals of
// different kinds. Reject a duplicate even when its model score is higher.
export function confirmAdditional(primary,proposals){
 const base=primary.filter(valid),found=[],withheld=[];
 for(const p of proposals.filter(valid).sort((a,b)=>b.score-a.score)){
  if(p.score<.65||!p.registered){withheld.push({...p,reason:'score-or-fit'});continue;}
  if(base.some(q=>q.registered&&(iou(p.bbox,q.bbox)>.27||overlap(p.bbox,q.bbox)>.63))||found.some(q=>iou(p.bbox,q.bbox)>.27||overlap(p.bbox,q.bbox)>.63)){
   withheld.push({...p,reason:'overlapping-instance'});continue;
  }
  if(proposals.some(q=>q!==p&&valid(q)&&q.class!==p.class&&q.score>=.58&&q.registered&&iou(p.bbox,q.bbox)>.28)){
   withheld.push({...p,reason:'label-conflict'});continue;
  }
  found.push(p);if(found.length===6)break;
 }
 // Invalid broad hypotheses may cover multiple confirmed child objects. Keep
 // primary output if no new fit intersects it; remove only same-class overlaps
 // to avoid promoting duplicate labels. No valid primary is ever discarded.
 return {combined:[...base.filter(q=>q.registered||!found.some(p=>p.class===q.class&&overlap(p.bbox,q.bbox)>.65)),...found],added:found,withheld};
}
// Two independent recognition paths, one current-frame object. An own candidate
// may recover a withheld primary fit only when the source detection directly
// supports the same identity and enough of the same visible object.
export function corroboratedRecovery(primary,own){
 return own.filter(p=>valid(p)&&p.registered&&p.score>=.90&&
   primary.some(q=>valid(q)&&q.class===p.class&&!q.registered&&q.score>=.58&&iou(q.bbox,p.bbox)>=.35)&&
   !primary.some(q=>valid(q)&&q.class!==p.class&&iou(q.bbox,p.bbox)>=.25));
}
