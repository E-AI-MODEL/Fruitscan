// Research-only own head functions. Feature vectors are supplied by the
// checksum-verified local model and observed contour; no model weights here.
const TARGET=new Set(['apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']);
const DIMS={clip:512,mobile:1280,geom:39};
export function identityFeatures(raw,head){
 const {variant,mean,scale}=head;
 const useClip=variant==='clip'||variant==='clip-geometry'||variant==='fusion-geometry',useMobile=variant==='mobile-geometry'||variant==='fusion-geometry',useGeom=variant.endsWith('geometry');if(!useClip&&!useMobile)throw Error('Unsupported variant');
 const out=[],k=variant==='fusion-geometry'?Math.sqrt(2):1;
 for(const type of ['clip','mobile'])if(type==='clip'?useClip:useMobile){let x=raw[type];if(x?.length!==DIMS[type]||Array.from(x).some(v=>!Number.isFinite(v)))throw Error('Invalid visual features');for(const v of x)out.push(v/k)}
 if(useGeom){const x=raw.geom;if(x?.length!==DIMS.geom||mean?.length!==DIMS.geom||scale?.length!==DIMS.geom)throw Error('Invalid contour feature shape');for(let i=0;i<DIMS.geom;i++){if(!Number.isFinite(x[i])||!Number.isFinite(mean[i])||!(scale[i]>0))throw Error('Invalid geometry standardization');out.push(Math.max(-4,Math.min(4,(x[i]-mean[i])/scale[i]))*(.22/Math.sqrt(DIMS.geom)));}}
 return out;
}
export function identify(raw,head){
 const {classes,coef,bias,cut,margin}=head,x=identityFeatures(raw,head);
 if(!Array.isArray(classes)||new Set(classes).size!==classes.length||classes.some(c=>!TARGET.has(c)&&c!=='negative')||classes.length!==10||coef?.length!==10||bias?.length!==10||!(cut>=0&&cut<=1)||!(margin>=0&&margin<=1))throw Error('Invalid head');
 const logits=coef.map((w,i)=>{if(w.length!==x.length||!Number.isFinite(bias[i]))throw Error('Head shape mismatch');let sum=bias[i];for(let j=0;j<w.length;j++){if(!Number.isFinite(w[j]))throw Error('Invalid weight');sum+=w[j]*x[j]}return sum;});
 const m=Math.max(...logits),exp=logits.map(v=>Math.exp(v-m)),d=exp.reduce((a,b)=>a+b,0),probs=exp.map(v=>v/d);
 const rank=Array.from(classes.keys()).sort((a,b)=>probs[b]-probs[a]||a-b),label=classes[rank[0]],score=probs[rank[0]],separation=score-probs[rank[1]];
 return {label,score,margin:separation,accepted:TARGET.has(label)&&score>=cut&&separation>=margin,probs};
}
// A packaging gate for visible reference information. The head's identity
// decision is distinct from registration and does not invent hidden tissue.
export function visibleIdentity(result,contour){if(!result?.accepted||!contour?.valid)return{accepted:false,reason:result?.accepted?'uncertain foreground':'identity uncertain'};return {accepted:true,label:result.label,registered:!!contour.registration?.[result.label]?.valid};}
