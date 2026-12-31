/** Research crop inference on frozen own 48-channel features; no trained weights included. */
const N=64*64;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function softmax(v){let max=Math.max(...v),a=Array.from(v,x=>Math.exp(x-max)),s=a.reduce((x,y)=>x+y,0);return a.map(x=>x/s)}
export function describe(z,f,aspect){
 if(z.length!==17*N||f.length!==48*N||!Number.isFinite(aspect)||aspect<=0)throw Error('invalid crop tensors')
 const out=[],semi=new Float64Array(10*N),wh=new Float64Array(N),occ=new Float64Array(N)
 for(let i=0;i<N;i++){occ[i]=1/(1+Math.exp(-clamp(z[i],-30,30)));let ps=softmax(Array.from({length:10},(_,k)=>z[(k+5)*N+i]));for(let k=0;k<10;k++)semi[k*N+i]=ps[k];wh[i]=softmax([z[15*N+i],z[16*N+i]])[1]}
 for(let region=0;region<3;region++){let a=new Float64Array(60),sw=0,pixels=0,occSum=0;
 for(let i=0;i<N;i++){let x=i%64+.5-32,y=Math.floor(i/64)+.5-32,central=x*x+y*y<28*28;if(region===1&&!central||region===2&&central)continue;
 let w=.05+occ[i];sw+=w;pixels++;occSum+=occ[i];for(let j=0;j<48;j++)a[j]+=f[j*N+i]*w;for(let j=0;j<10;j++)a[48+j]+=semi[j*N+i]*w;a[58]+=wh[i]*w
 }
 for(let j=0;j<59;j++)a[j]/=sw;a[59]=occSum/pixels;out.push(...a);
 }
 out.push(Math.log(clamp(aspect,.1,10)));return out
}
export function predict(h,v){if(h.mean.length!==v.length||h.scale.length!==v.length)throw Error('identity feature mismatch');let x=v.map((w,i)=>(w-h.mean[i])/h.scale[i]),z=h.coef.map((a,i)=>a.reduce((s,v,j)=>s+v*x[j],h.bias[i]));return softmax(z.length===1?[0,z[0]]:z)}
export function accept(ps,classes,whole,{cut=.55,margin=.15,wholeCut=.60}={}){if(!ps.every(Number.isFinite)||!Number.isFinite(whole))return null;let ix=ps.map((_,i)=>i).sort((a,b)=>ps[b]-ps[a]),k=classes[ix[0]];return ['apple','banana','orange','carrot'].includes(k)&&ps[ix[0]]>=cut&&ps[ix[0]]-ps[ix[1]]>=margin&&whole>=wholeCut?k:null}
