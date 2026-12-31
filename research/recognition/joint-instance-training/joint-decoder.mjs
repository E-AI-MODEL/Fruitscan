/** Semantic/whole-context consensus over the existing EAI centre-vote family.
 * Scores are model outputs, not calibrated probabilities of actual freshness.
 * No object is admitted merely because a semantic pixel predicts a label. */
export const names=['negative','apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin'];
const G=64,size=G*G,clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),sigmoid=x=>1/(1+Math.exp(-clamp(x,-30,30)));
export function voteFamilyEvidence(z,proposal,cut=.65){
 if(z.length!==17*size||!proposal?.bbox?.every(Number.isFinite)||!proposal?.anchor?.every(Number.isFinite))return null;
 const [x0,y0,x1,y1]=proposal.bbox,w=x1-x0,h=y1-y0,c=proposal.anchor;
 if(w<=0||h<=0)return null;
 const sem=new Float64Array(10),quality=new Float64Array(2);let n=0;
 for(let i=0;i<size;i++){
  const p=sigmoid(z[i]);if(p<cut)continue;
  const dx=z[size+i],dy=z[2*size+i],lw=z[3*size+i],lh=z[4*size+i];
  if(![dx,dy,lw,lh].every(Number.isFinite))continue;
  const cx=clamp(i%G+.5+dx*G,0,G-1e-4),cy=clamp(Math.floor(i/G)+.5+dy*G,0,G-1e-4);
  if(Math.hypot(cx-c[0],cy-c[1])>2.25||Math.abs(lw-Math.log(Math.max(1,w)/G))>.70||Math.abs(lh-Math.log(Math.max(1,h)/G))>.70)continue;
  for(const [offset,dest] of [[5,sem],[15,quality]]){
   const arr=Array.from({length:dest.length},(_,j)=>z[(offset+j)*size+i]);if(!arr.every(Number.isFinite))return null;
   const max=Math.max(...arr),ex=arr.map(x=>Math.exp(x-max)),sum=ex.reduce((a,b)=>a+b,0);for(let j=0;j<dest.length;j++)dest[j]+=ex[j]/sum;
  }n++;
 }
 if(n<2)return null;const rank=Array.from(sem,(p,i)=>({kind:names[i],score:p/n})).sort((a,b)=>b.score-a.score);
 return {kind:rank[0].kind,semanticScore:rank[0].score,semanticMargin:rank[0].score-rank[1].score,wholeScore:quality[1]/n,votingPixels:n};
}
export function admitJointCandidate(p,e,{requireWhole=true}={}){
 return !!(p?.accepted&&p.registered&&e&&e.kind===p.class&&e.semanticScore>=.60&&e.semanticMargin>=.05&&(!requireWhole||e.wholeScore>=.65));
}
