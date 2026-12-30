// Per-instance recognition from one detector pass. Pure calculations, shared by the
// browser worker and the offline benchmark, so both run the same decisions.
// Boxes are [x,y,width,height] in source pixels, like every other module here.
import {iou} from './identity-tracking.mjs';
export const INSTANCE_CLASSES=Object.freeze(['apple','banana','orange','carrot']);
// Row indices in the contiguous 80-class COCO head.
export const COCO_ROWS=Object.freeze([47,46,49,51]);
export const COCO_COUNT=80;
const sigmoid=x=>1/(1+Math.exp(-x));
const area=b=>b[2]*b[3];
export function overlapFraction(a,b){const x=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0])),y=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));return x*y/area(a);}
// Decode one view. `view` is the source rectangle that was stretched to the network
// input; `source` is the frame size. A box touching an inner view edge is a cut
// observation, not an object, and is dropped here.
export function decodeView({logits,boxes,embeddings,queries,width},view,source,{floor=.05,edge=.006}={}){
 const C=COCO_COUNT,E=width??0;
 if(!Number.isInteger(queries)||queries<0||logits?.length!==queries*C||boxes?.length!==queries*4||E&&embeddings?.length!==queries*E)throw TypeError('Invalid detector output');
 if(![view,source].every(v=>Array.isArray(v)&&v.every(Number.isFinite)))throw TypeError('Invalid view');
 const out=[],[vx,vy,vw,vh]=view,[sw,sh]=source,inner=[vx>1,vy>1,vx+vw<sw-1,vy+vh<sh-1];
 for(let q=0;q<queries;q++){
  const probabilities=COCO_ROWS.map(c=>sigmoid(logits[q*C+c])),score=Math.max(...probabilities);
  if(!(score>=floor))continue;
  let rival=0,rivalClass=-1;for(let c=0;c<C;c++)if(!COCO_ROWS.includes(c)){const p=sigmoid(logits[q*C+c]);if(p>rival){rival=p;rivalClass=c;}}
  const [cx,cy,w,h]=boxes.slice(q*4,q*4+4);if(![cx,cy,w,h].every(Number.isFinite)||w<=0||h<=0)continue;
  const l=cx-w/2,t=cy-h/2,r=cx+w/2,b=cy+h/2;
  if(inner[0]&&l<edge||inner[1]&&t<edge||inner[2]&&r>1-edge||inner[3]&&b>1-edge)continue;
  const x0=Math.max(0,vx+l*vw),y0=Math.max(0,vy+t*vh),x1=Math.min(sw,vx+r*vw),y1=Math.min(sh,vy+b*vh);
  if(x1-x0<6||y1-y0<6)continue;
  out.push({bbox:[x0,y0,x1-x0,y1-y0],probabilities,score,rival,rivalClass,embedding:E?Array.from(embeddings.slice(q*E,(q+1)*E)):null});
 }
 return out;
}
// One physical object, one proposal: class-blind duplicate removal. Competing names
// at the same place are evidence about that object, so they are kept as the maximum
// per class instead of becoming two differently named objects.
export function mergeProposals(proposals,{duplicate=.6,cap=60}={}){
 const kept=[];
 for(const p of [...proposals].sort((a,b)=>b.score-a.score)){
  const same=kept.find(k=>iou(k.bbox,p.bbox)>=duplicate);
  if(same){same.probabilities=same.probabilities.map((v,i)=>Math.max(v,p.probabilities[i]));if(p.rival>same.rival){same.rival=p.rival;same.rivalClass=p.rivalClass;}continue;}
  if(kept.length<cap)kept.push({...p,probabilities:p.probabilities.slice()});
 }
 return kept;
}
// Linear heads over [5 detector logits, detector query embedding, crop feature].
const clampLogit=p=>{const q=Math.max(1e-5,Math.min(1-1e-5,p));return Math.log(q/(1-q));};
export function validateHeads(h){
 const n=h?.inputs?.detector+h?.inputs?.query+h?.inputs?.crop;
 const good=(k,c)=>{const v=h?.[k];return Array.isArray(v?.classes)&&v.classes.join()===c&&v.bias?.length===v.classes.length&&v.weight?.length===v.classes.length&&v.weight.every(r=>r.length===n&&r.every(Number.isFinite))&&v.bias.every(Number.isFinite);};
 if(h?.version!==1||h.inputs.detector!==5||!good('identity','apple,banana,orange,carrot,other')||!good('form','whole,prepared,unknown'))throw TypeError('Invalid instance heads');
 return h;
}
function softmax(z){const m=Math.max(...z),e=z.map(v=>Math.exp(v-m)),s=e.reduce((a,b)=>a+b,0);return e.map(v=>v/s);}
export function classify(proposal,cropFeature,heads){
 const x=[...proposal.probabilities.map(clampLogit),clampLogit(proposal.rival),...proposal.embedding,...cropFeature];
 if(x.length!==heads.identity.weight[0].length||!x.every(Number.isFinite))return null;
 const run=h=>softmax(h.weight.map((r,k)=>r.reduce((s,w,i)=>s+w*x[i],h.bias[k])));
 return {identity:run(heads.identity),form:run(heads.form)};
}
export const ADMISSION=Object.freeze({identity:.6,detector:.3,whole:.6,prepared:.6,candidates:24});
// Separate decisions: is this one of our products, and in which state is it?
// 'other' winning, or weak evidence, is an explicit abstention with a reason.
export function decide(proposal,evidence,rule=ADMISSION){
 const none=reason=>({label:null,confidence:0,form:'unknown',reason});
 if(proposal.score<rule.detector)return none('weak object evidence');
 if(!evidence)return none('no evidence');
 const own=evidence.identity.slice(0,4),best=Math.max(...own),label=INSTANCE_CLASSES[own.indexOf(best)],[whole,prepared]=evidence.form;
 if(evidence.identity[4]>=best)return none('other product or background');
 if(best<rule.identity)return none('identity uncertain');
 return {label,confidence:best,form:whole>=rule.whole?'whole':prepared>=rule.prepared?'prepared':'unknown',reason:null};
}
// One physical object, one instance. After naming, remove (a) boxes around several
// separately found members and (b) fragments or second boxes of a stronger instance.
// Different products may overlap or nest; those are never merged.
export function resolveInstances(named,{duplicate=.6,contained=.9,cover=.55}={}){
 const strength=p=>p.score*p.confidence,list=named.filter(p=>p.label).sort((a,b)=>strength(b)-strength(a)),drop=new Map();
 for(const c of list){
  const members=[];for(const m of list)if(m!==c&&m.label===c.label&&area(m.bbox)<.75*area(c.bbox)&&overlapFraction(m.bbox,c.bbox)>=contained&&strength(m)>=.5*strength(c)&&members.every(o=>iou(o.bbox,m.bbox)<.3&&overlapFraction(m.bbox,o.bbox)<.6&&overlapFraction(o.bbox,m.bbox)<.6))members.push(m);
  if(members.length>=2&&members.reduce((s,m)=>s+area(m.bbox),0)>=cover*area(c.bbox))drop.set(c,'group');
 }
 const kept=[];
 for(const p of list){if(drop.has(p))continue;
  const owner=kept.find(k=>k.label===p.label&&(iou(k.bbox,p.bbox)>=duplicate||overlapFraction(p.bbox,k.bbox)>=contained||overlapFraction(k.bbox,p.bbox)>=contained));
  if(owner)drop.set(p,'fragment');else kept.push(p);}
 return {instances:kept,withheld:[...drop].map(([p,reason])=>({...p,label:null,reason}))};
}
