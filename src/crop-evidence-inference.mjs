// Fixed arithmetic for private research parameter sets. No model is embedded.
// The returned values rank candidate labels; they are not calibrated certainties.
export function cropEvidenceScores(features,params){
 if(!features||features.length!==params?.mean?.length||features.some(x=>!Number.isFinite(x)))return null;
 const n=features.length;if(!Array.isArray(params.classes)||new Set(params.classes).size!==params.classes.length||params.mean.some(x=>!Number.isFinite(x))||params.scale?.length!==n||params.scale.some(x=>!Number.isFinite(x)||x<=0)||params.coef?.length!==params.classes.length||params.coef.some(r=>r?.length!==n||r.some(w=>!Number.isFinite(w)))||params.intercept?.length!==params.classes.length)return null;
 const z=features.map((v,k)=>(Math.fround(v)-params.mean[k])/params.scale[k]),logits=params.coef.map((row,j)=>row.reduce((s,w,k)=>s+w*z[k],params.intercept[j]));
 if(logits.some(x=>!Number.isFinite(x)))return null;const m=Math.max(...logits),exp=logits.map(x=>Math.exp(x-m)),den=exp.reduce((a,b)=>a+b,0);
 return Object.fromEntries(params.classes.map((c,i)=>[c,exp[i]/den]));
}
export function cropEvidenceVeto(scores,target,params){
 const rule=params?.veto?.[target],p=scores?.[target];if(!rule?.enabled||!Number.isFinite(p))return null;
 const other=Object.entries(scores).filter(([k])=>k!==target).sort((a,b)=>b[1]-a[1])[0];
 return other&&other[1]>=rule.threshold[0]&&p<=rule.threshold[1]?{label:other[0],score:other[1],targetScore:p}:null;
}
