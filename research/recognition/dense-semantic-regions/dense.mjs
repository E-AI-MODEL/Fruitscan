/** Research-only current-frame semantic head. Never treat scores as measured composition or freshness. */
export const GRID=64,CHANNELS=64;
const N=GRID*GRID,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export function softmax(v){const max=Math.max(...v),p=v.map(x=>Math.exp(x-max)),s=p.reduce((a,b)=>a+b,0);return p.map(x=>x/s)}
export function makeFeatures(z,f,rgb){
 if(z.length!==17*N||f.length!==48*N||rgb.length!==3*256*256)throw Error('invalid frame tensors');
 const a=new Float64Array(N*CHANNELS);
 for(let i=0;i<N;i++){
  const y=Math.floor(i/GRID),x=i%GRID,b=i*CHANNELS;
  for(let c=0;c<48;c++)a[b+c]=f[c*N+i];
  let total=.03;for(let c=0;c<3;c++){let s=0;for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)s+=rgb[c*256*256+(y*4+dy)*256+x*4+dx];a[b+48+c]=s/16;total+=s/16}
  for(let c=0;c<3;c++)a[b+51+c]=a[b+48+c]/total;
  const p=softmax(Array.from({length:10},(_,k)=>z[(5+k)*N+i]));for(let c=0;c<10;c++)a[b+54+c]=p[c];
 }
 return a;
}
export function family(z,p){
 const [x0,y0,x1,y1]=p.bbox,w=x1-x0,h=y1-y0,c=p.anchor,indices=[];
 if(![...p.bbox,...c].every(Number.isFinite)||w<=0||h<=0)return indices;
 for(let i=0;i<N;i++){
  const o=1/(1+Math.exp(-clamp(z[i],-30,30)));
  const x=i%GRID+.5,y=Math.floor(i/GRID)+.5,cx=clamp(x+z[N+i]*GRID,0,GRID-1e-4),cy=clamp(y+z[2*N+i]*GRID,0,GRID-1e-4);
  if(o>=.65&&Math.hypot(cx-c[0],cy-c[1])<=2.25&&Math.abs(z[3*N+i]-Math.log(Math.max(1,w)/GRID))<=.70&&Math.abs(z[4*N+i]-Math.log(Math.max(1,h)/GRID))<=.70)indices.push(i);
 }
 return indices;
}
export function predict(h,x){
 if(x.length!==h.mean.length||!x.every(Number.isFinite))throw Error('invalid features');
 let v=h.coef.map((row,j)=>row.reduce((s,w,k)=>s+w*(x[k]-h.mean[k])/h.scale[k],h.bias[j]));
 if(v.length===1)v=[0,v[0]];return softmax(v);
}
export function assess(z,a,proposal,aspect,H){
 if(a.length!==N*CHANNELS||z.length!==17*N||!Number.isFinite(aspect)||aspect<=0)throw Error('invalid inputs');
 const ids=family(z,proposal);if(ids.length<6)return {name:null,top:null,whole:null,evidence:null};
 let mean=new Float64Array(CHANNELS),sd=new Float64Array(CHANNELS),dp=new Float64Array(H.pixel.classes.length),votes=new Uint32Array(dp.length);
 const rank=p=>p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]||a-b);
 for(const i of ids){const v=a.subarray(i*CHANNELS,(i+1)*CHANNELS);for(let c=0;c<CHANNELS;c++)mean[c]+=v[c];const p=predict(H.pixel,v);for(let c=0;c<dp.length;c++)dp[c]+=p[c];votes[rank(p)[0]]++}
 for(let c=0;c<CHANNELS;c++)mean[c]/=ids.length;
 for(const i of ids){for(let c=0;c<CHANNELS;c++){const d=a[i*CHANNELS+c]-mean[c];sd[c]+=d*d}}
 for(let c=0;c<CHANNELS;c++)sd[c]=Math.sqrt(sd[c]/ids.length);
 for(let c=0;c<dp.length;c++)dp[c]/=ids.length;
 const b=proposal.bbox,w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);
 const v=[...mean,...sd,Math.log(clamp(w*aspect/h,.05,20)),Math.log(w*h/N),clamp(ids.length/(w*h),0,1)];
 const q=predict(H.object,v),rr=rank(q),top=H.object.classes[rr[0]],ix=H.pixel.classes.indexOf(top),whole=predict(H.whole,v)[H.whole.classes.indexOf('whole')],agreement=votes[ix]/ids.length;
 const dpv=Array.from(dp),peak=H.pixel.classes[rank(dpv)[0]],target=['apple','banana','orange','carrot'].includes(top);
 const name=target&&q[rr[0]]>=.55&&q[rr[0]]-q[rr[1]]>=.15&&whole>=.60&&top===peak&&agreement>=.55&&dp[ix]>=.35?top:null;
 return {name,top,whole,evidence:{object:q,pixel:dpv,agreement,n:ids.length}};
}
