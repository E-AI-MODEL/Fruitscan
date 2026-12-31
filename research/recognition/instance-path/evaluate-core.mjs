// Scene scoring for per-instance recognition. Three questions, never mixed:
//   raw geometry       which annotated objects does ANY proposal localise?
//   accepted geometry  which annotated objects does an ADMITTED object localise?
//   semantics          given the accepted-only pairs, is the name / whole-state right?
// Pairing sees boxes only. It never receives a class, score or state, so a wrong
// class cannot change a pair, and a rejected proposal cannot take a pair away from
// an admitted one because it is not in that assignment at all.
export const TARGETS=Object.freeze(['apple','banana','orange','carrot']);
export const FORMS=Object.freeze(['whole','prepared','unknown']);
export function iou(a,b){const x=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),y=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])),n=x*y,u=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-n;return u>0?n/u:0;}
const inside=(a,b)=>{const x=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),y=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])),s=(a[2]-a[0])*(a[3]-a[1]);return s>0?x*y/s:0;};
const box=b=>{if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[2]<=b[0]||b[3]<=b[1])throw TypeError('Invalid xyxy box');return b;};
// Shortest augmenting path assignment (minimum cost, rows<=columns).
function hungarian(cost){const n=cost.length,m=cost[0].length,u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 for(let i=1;i<=n;i++){p[0]=i;let j0=0;const min=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
  do{used[j0]=true;const i0=p[j0];let d=Infinity,j1=0;for(let j=1;j<=m;j++)if(!used[j]){const c=cost[i0-1][j-1]-u[i0]-v[j];if(c<min[j]){min[j]=c;way[j]=j0;}if(min[j]<d){d=min[j];j1=j;}}
   for(let j=0;j<=m;j++)if(used[j]){u[p[j]]+=d;v[j]-=d;}else min[j]-=d;j0=j1;}while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0);}
 const out=Array(n).fill(-1);for(let j=1;j<=m;j++)if(p[j])out[p[j]-1]=j-1;return out;}
// One-to-one: most pairs at IoU>=threshold first, then largest total IoU.
export function matchBoxes(truthBoxes,predictionBoxes,threshold=.5){
 if(!(threshold>0&&threshold<=1))throw RangeError('threshold');truthBoxes.forEach(box);predictionBoxes.forEach(box);
 const T=truthBoxes.length,P=predictionBoxes.length;if(!T||!P)return [];
 const flip=T>P,A=flip?predictionBoxes:truthBoxes,B=flip?truthBoxes:predictionBoxes,o=A.map(a=>B.map(b=>iou(a,b))),big=Math.min(T,P)+1;
 return hungarian(o.map(r=>r.map(v=>v>=threshold?-(big+v):0))).flatMap((j,i)=>j>=0&&o[i][j]>=threshold?[{truth:flip?j:i,prediction:flip?i:j,iou:o[i][j]}]:[]).sort((a,b)=>a.truth-b.truth);
}
export function emptyCounts(){return {scenes:0,targets:0,others:0,proposals:0,rawLocated:0,rawLocatedOthers:0,admitted:0,acceptedLocated:0,acceptedLocatedOthers:0,correct:0,wrongTarget:0,wrongOther:0,unmatched:0,unmatchedInGroup:0,unmatchedInOtherGroup:0,unmatchedVerifiedAbsent:0,unmatchedUnknown:0,falseScenes:0,
 form:{truth:{whole:0,prepared:0,unknown:0},pairs:{}}};}
// truths: {label,box,ignore?,form?}. `ignore` marks group/depiction regions: they are
// never targets and never pairs, only an explanation for an unmatched admission:
// inside a pile of the same product (plausible) or only inside a pile of another one
// (wrong). `absent` lists supported classes a human verified as absent from the scene.
// proposals: {box,admitted,label,form?}. label is null when identity is withheld.
export function scoreScene({truths,proposals,absent=[]},threshold=.5,into=emptyCounts()){
 const c=into,real=truths.filter(t=>!t.ignore),regions=truths.filter(t=>t.ignore),target=t=>TARGETS.includes(t.label),accepted=proposals.filter(p=>p.admitted);
 for(const p of accepted)if(!TARGETS.includes(p.label))throw TypeError('An admitted object needs an explicit supported label');
 for(const x of [...truths,...proposals])if(x.form!=null&&!FORMS.includes(x.form))throw TypeError('Unknown form label');
 c.scenes++;c.targets+=real.filter(target).length;c.others+=real.filter(t=>!target(t)).length;c.proposals+=proposals.length;c.admitted+=accepted.length;
 for(const m of matchBoxes(real.map(t=>t.box),proposals.map(p=>p.box),threshold))target(real[m.truth])?c.rawLocated++:c.rawLocatedOthers++;
 const pairs=matchBoxes(real.map(t=>t.box),accepted.map(p=>p.box),threshold),used=new Set(),loose=[];let bad=0;
 for(const m of pairs){const t=real[m.truth],p=accepted[m.prediction];used.add(m.prediction);
  if(target(t)){c.acceptedLocated++;if(p.label===t.label){c.correct++;const k=`${t.form??'unknown'}>${p.form??'unknown'}`;c.form.pairs[k]=(c.form.pairs[k]??0)+1;}else{c.wrongTarget++;bad++;}}
  else{c.acceptedLocatedOthers++;c.wrongOther++;bad++;}}
 for(const t of real)if(target(t))c.form.truth[t.form??'unknown']++;
 accepted.forEach((p,i)=>{if(used.has(i))return;c.unmatched++;
  const g=regions.filter(r=>inside(p.box,r.box)>=.5);
  const why=g.some(r=>r.label===p.label)?'group':g.length?'other group':absent.includes(p.label)?'verified absent':'unknown';loose.push({prediction:i,why});
  c[{group:'unmatchedInGroup','other group':'unmatchedInOtherGroup','verified absent':'unmatchedVerifiedAbsent',unknown:'unmatchedUnknown'}[why]]++;if(why==='other group'||why==='verified absent')bad++;});
 if(bad)c.falseScenes++;return {counts:c,pairs:pairs.map(m=>({...m,label:accepted[m.prediction].label,truthLabel:real[m.truth].label})),unmatched:loose};
}
export function summary(c){const d=(a,b)=>b?a/b:null;return {rawGeometryRecall:d(c.rawLocated,c.targets),acceptedGeometryRecall:d(c.acceptedLocated,c.targets),correctRecall:d(c.correct,c.targets),nameAccuracyGivenLocated:d(c.correct,c.acceptedLocated),conservativePrecision:d(c.correct,c.admitted),
 verifiedPrecision:d(c.correct,c.correct+c.wrongTarget+c.wrongOther+c.unmatchedInOtherGroup+c.unmatchedVerifiedAbsent)};}
