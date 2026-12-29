// Fruit identity is separate from recognition, surface registration and anatomical reference.
// All matching is between actual detections in source-pixel space. No anatomical hand-side prior.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const centre=b=>[b[0]+b[2]/2,b[1]+b[3]/2];
const diagonal=b=>Math.hypot(b[2],b[3]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const validBox=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
const area=b=>b[2]*b[3];
const translate=(b,dx,dy)=>[b[0]+dx,b[1]+dy,b[2],b[3]];
export function iou(a,b){const x=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]));const y=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));const total=area(a)+area(b)-x*y;return total?x*y/total:0;}
const SUPPORTED=new Set(['apple','banana','orange','carrot']);
const ageLimit=1100;
let nextId=0;
// Normalized opponent colour, saturation and illumination distributions. No raw image
// storage. Only pixels belonging to a connected, observed colour mask are eligible.
export function appearanceSignature(pixels,w,h,surface){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<12||h<12||pixels?.length!==4*w*h||surface?.width!==w||surface?.height!==h||surface.mask?.length!==w*h)return null;
 const hist=new Float64Array(24);let n=0,all=0;
 for(let k=0;k<w*h;k++){if(!surface.mask[k])continue;all++;const i=4*k,r=pixels[i],g=pixels[i+1],b=pixels[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  if(pixels[i+3]<128||hi<30||hi>250&&d<14||d<14)continue;
  const sum=r+g+b,hue=hi===r?60*((g-b)/d%6):hi===g?60*((b-r)/d+2):60*((r-g)/d+4),u=(hue+360)%360;
  hist[Math.min(11,Math.floor(u/30))]++;
  hist[12+Math.min(3,Math.floor(4*d/hi))]++;
  hist[16+Math.min(3,Math.floor(4*hi/256))]++;
  hist[20+Math.min(3,Math.floor(4*r/sum))]++;n++;
 }
 if(n<50||n/Math.max(1,all)<.6)return null;
 return Array.from(hist,x=>x/n);
}
export function appearanceDistance(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==24||b.length!==24||![...a,...b].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null;
 const l1=(a0,b0)=>a.slice(a0,b0).reduce((s,v,i)=>s+Math.abs(v-b[a0+i]),0)/2;
 return .60*l1(0,12)+.15*l1(12,16)+.10*l1(16,20)+.15*l1(20,24);
}
function intersectionFraction(a,b){const x=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0])),y=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));return x*y/Math.min(area(a),area(b));}
function shapeDistance(a,b){return .5*Math.abs(Math.log(area(a)/area(b)))+.5*Math.abs(Math.log((a[2]/a[3])/(b[2]/b[3])));}
function pair(old,pred,time){
 const a=old.observedBox||old.bbox,b=pred.bbox,at=Number.isFinite(pred.observedAt)?pred.observedAt:time,oldAt=Number.isFinite(old.observedAt)?old.observedAt:old.seen,dt=at-oldAt;
 if(!validBox(a)||!Number.isFinite(dt)||dt<0||dt>ageLimit)return null;
 const scale=(diagonal(a)+diagonal(b))/2;
 let expected=a;
 if(old.velocity?.length===2&&old.velocity.every(Number.isFinite)&&dt>0&&dt<=700){const dx=old.velocity[0]*dt,dy=old.velocity[1]*dt,length=Math.hypot(dx,dy),limit=.55*scale,t=length>limit?limit/length:1;expected=translate(a,dx*t,dy*t);}
 const pos=distance(centre(expected),centre(b))/scale,shape=shapeDistance(a,b),overlap=iou(expected,b),appearance=appearanceDistance(old.signature,pred.signature);
 if(pos>.95||shape>1.0||(!overlap&&pos>.65)||appearance!==null&&appearance>.72)return null;
 const geometry=.44*pos+.20*(1-overlap)+.36*clamp(shape,0,1.5);
 const cost=appearance===null?geometry:.58*geometry+.42*appearance;
 return cost>.74?null:{cost,appearance,shape,pos,dt};
}
const sort=(a,b)=>a.cost-b.cost;
// Symmetric association: no input-order-dependent greedy reservation. Reuse an ID only
// when both the old track and new observation select one another with adequate margin.
// Dense, unresolved same-kind crossings lose identity rather than transfer history.
export function matchFruitDetections(previous,predictions,time,threshold=.58,{margin=.10}={}){
 const candidates=predictions.filter(p=>SUPPORTED.has(p.class)&&Number.isFinite(p.score)&&p.score>=threshold&&validBox(p.bbox));
 const old=previous.filter(t=>SUPPORTED.has(t.class)&&Number.isFinite(t.seen)&&time-t.seen>=0&&time-t.seen<ageLimit&&validBox(t.bbox));
 const byNew=candidates.map(()=>[]),byOld=old.map(()=>[]);
 for(let i=0;i<old.length;i++)for(let j=0;j<candidates.length;j++){
  if(old[i].class!==candidates[j].class)continue;
  const q=pair(old[i],candidates[j],time);if(!q)continue;
  const entry={...q,i,j};byNew[j].push(entry);byOld[i].push(entry);
 }
 byNew.forEach(a=>a.sort(sort));byOld.forEach(a=>a.sort(sort));
 function unique(a){return a.length===1||a[1].cost-a[0].cost>=margin;}
 const reserved=new Set(old.map(x=>x.id)),fresh=()=>{while(reserved.has(++nextId));reserved.add(nextId);return nextId;};
 return candidates.map((p,j)=>{
  const choices=byNew[j],best=choices[0],forward=best&&byOld[best.i];
  // If proximity says one thing and the observed shape says another, a
  // two-observation geometry-only exchange is not evidence of continuity.
  const conflicts=best&&best.appearance===null&&[...choices.slice(1),...forward.slice(1)].some(q=>best.shape>.075&&q.shape+.04<best.shape);
  // Nested same-class detections at almost the same centre have no separate
  // visible silhouette assignment. Keep the new recognition, withhold the fit.
  const geometryAmbiguous=candidates.some((q,k)=>k!==j&&q.class===p.class&&distance(centre(q.bbox),centre(p.bbox))<=.13*Math.min(diagonal(q.bbox),diagonal(p.bbox))&&intersectionFraction(q.bbox,p.bbox)>.40);
  const keep=!!(best&&forward[0]===best&&unique(choices)&&unique(forward)&&!conflicts&&!geometryAmbiguous),prior=keep?old[best.i]:null;
  const observedAt=Number.isFinite(p.observedAt)?p.observedAt:time;
  let velocity=null;
  if(prior&&best.dt>=40&&best.dt<=700){const a=centre(prior.observedBox||prior.bbox),b=centre(p.bbox),delta=b.map((x,i)=>(x-a[i])/best.dt);if(Math.hypot(...delta)*best.dt<=diagonal(p.bbox)*.65)velocity=delta;}
  // Reacquiring starts a genuinely new identity (including when two near-equal
  // associations were withheld). It never carries an old surface or selection.
  return {...p,id:prior?prior.id:fresh(),seen:time,observedAt,observedBox:p.bbox.slice(),bbox:p.bbox.slice(),velocity,geometryAmbiguous,identityReset:!!(choices.length&&!keep),identityAssociation:prior?'continued':choices.length?'ambiguous-reacquire':'new'};
 });
}
