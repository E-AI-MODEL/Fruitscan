/** EAI per-instance verifier, evaluated on captured crops only.
 * Learned parameters supplied explicitly; this module exposes no model weights. */
const G=64,N=G*G,clip=(x,a,b)=>Math.max(a,Math.min(b,x));
function soft(values){const m=Math.max(...values), e=values.map(v=>Math.exp(v-m)),den=e.reduce((a,b)=>a+b,0);return e.map(v=>v/den)}
export function describeCrop(z,rgb,aspect){
 if(z.length!==17*N||rgb.length!==3*N||!Number.isFinite(aspect)||aspect<=0||!z.every(Number.isFinite))throw Error('invalid crop input');
 const sem=Array.from({length:10},()=>new Float64Array(N)),occ=new Float64Array(N),whole=new Float64Array(N);
 for(let i=0;i<N;i++){occ[i]=1/(1+Math.exp(-clip(z[i],-30,30)));const p=soft(Array.from({length:10},(_,k)=>z[(5+k)*N+i]));for(let k=0;k<10;k++)sem[k][i]=p[k];whole[i]=soft([z[15*N+i],z[16*N+i]])[1]}
 const result=[];
 for(const test of [()=>true,(x,y)=>((x+.5-32)/32)**2+((y+.5-32)/32)**2<.5,(x,y)=>((x+.5-32)/32)**2+((y+.5-32)/32)**2>=.5]){
  let s=new Float64Array(10),n=0,w=0,o=0,q=0;
  for(let i=0;i<N;i++)if(test(i%G,Math.floor(i/G))){let t=.05+occ[i];w+=t;n++;o+=occ[i];q+=whole[i]*t;for(let k=0;k<10;k++)s[k]+=sem[k][i]*t}
  result.push(...Array.from(s,v=>v/w),o/n,q/w);
 }
 for(const [y0,x0] of [[0,0],[0,32],[32,0],[32,32]]){
  let s=new Float64Array(10),w=0;for(let y=y0;y<y0+32;y++)for(let x=x0;x<x0+32;x++){let i=y*G+x,t=.05+occ[i];w+=t;for(let k=0;k<10;k++)s[k]+=sem[k][i]*t}result.push(...Array.from(s,v=>v/w))
 }
 for(let c=0;c<3;c++){let a=0,b=0,h=new Float64Array(8);for(let i=0;i<N;i++){const v=rgb[3*i+c]/255;a+=v;b+=v*v;h[Math.min(7,Math.floor(v*8))]++}a/=N;result.push(a,Math.sqrt(Math.max(0,b/N-a*a)),...Array.from(h,v=>v/N))}
 let dx=0,dy=0;for(let y=0;y<G;y++)for(let x=0;x<G;x++)for(let c=0;c<3;c++){let i=3*(y*G+x)+c;if(y<G-1)dy+=Math.abs(rgb[i+3*G]-rgb[i])/255;if(x<G-1)dx+=Math.abs(rgb[i+3]-rgb[i])/255}
 result.push(dy/((G-1)*G*3),dx/((G-1)*G*3),Math.log(clip(aspect,.1,10)));return result
}
export function predictLinear(head,x){
 if(!head||x.length!==head.mean.length||!x.every(Number.isFinite)||head.scale.some(v=>!Number.isFinite(v)||v<=0))throw Error('invalid feature contract');
 const standardized=x.map((v,i)=>(v-head.mean[i])/head.scale[i]);const z=head.coef.map((c,i)=>c.reduce((s,v,j)=>s+v*standardized[j],head.bias[i]));
 const p=z.length===1?[1-1/(1+Math.exp(-z[0])),1/(1+Math.exp(-z[0]))]:soft(z);
 if(p.length!==head.classes.length||p.some(x=>!Number.isFinite(x)))throw Error('invalid head output');
 const rank=p.map((v,i)=>({kind:head.classes[i],score:v})).sort((a,b)=>b.score-a.score);
 return {kind:rank[0].kind,score:rank[0].score,margin:rank[0].score-rank[1].score,probabilities:Object.fromEntries(head.classes.map((c,i)=>[c,p[i]]))}
}
export function judgeInstance(desc,prior,head){
 const names=['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin'];
 if(prior.length!==names.length||!Array.from(prior).every(Number.isFinite)||!desc.every(Number.isFinite))throw Error('invalid isolated evidence');
 const select=kind=>kind==='prior-only'?Array.from(prior):kind==='joint-only'?desc:kind==='combined'?[...desc,...prior]:(()=>{throw Error('invalid descriptor')})();
 let identity;
 if(head.descriptor==='direct-prior'){const p=soft(Array.from(prior)),rank=p.map((v,i)=>({kind:names[i],score:v})).sort((a,b)=>b.score-a.score);identity={kind:rank[0].kind,score:rank[0].score,margin:rank[0].score-rank[1].score};}
 else identity=predictLinear(head.identity,select(head.descriptor));
 const fitness=predictLinear(head.fitness,select(head.fitnessDescriptor)),gate=head.selected;
 if(![gate.cut,gate.margin,gate.wholecut].every(Number.isFinite))throw Error('invalid decision gate');
 const acceptedName=['apple','banana','orange','carrot'].includes(identity.kind)&&identity.score>=gate.cut&&identity.margin>=gate.margin;
 return {identity,fitness,acceptedName,acceptedWhole:acceptedName&&fitness.probabilities.whole>=gate.wholecut};
}
