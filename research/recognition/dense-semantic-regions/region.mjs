/** Class-independent vote geometry plus mask-supervised semantic connected components.
 * Research only. No temporal reuse or source annotation in inference. */
import {predict,assess,family,GRID} from './dense.mjs';
import {decodeVotes,boxIoU} from '../dense-geometry/vote-proposals.mjs';
const N=GRID*GRID,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const rank=p=>p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]||a-b);
export function regions(z,a,H){
 if(z.length!==17*N||a.length!==64*N)throw Error('invalid image tensors');
 const labels=new Int16Array(N).fill(-1),score=new Float64Array(N),obj=new Float64Array(N);
 for(let i=0;i<N;i++){const o=1/(1+Math.exp(-clamp(z[i],-30,30)));obj[i]=o;if(o<.35)continue;
  const p=predict(H.pixel,a.subarray(i*64,(i+1)*64)),r=rank(p);if(p[r[0]]<.40||p[r[0]]-p[r[1]]<.08)continue;labels[i]=r[0];score[i]=p[r[0]];
 }
 const seen=new Uint8Array(N),out=[];
 for(let i=0;i<N;i++){if(seen[i]||labels[i]<0)continue;const ids=[i],k=labels[i];seen[i]=1;
  for(let j=0;j<ids.length;j++){let v=ids[j],x=v%GRID,y=Math.floor(v/GRID);for(const q of [x>0?v-1:-1,x<GRID-1?v+1:-1,y>0?v-GRID:-1,y<GRID-1?v+GRID:-1])if(q>=0&&!seen[q]&&labels[q]===k){seen[q]=1;ids.push(q)}}
  if(ids.length<12||ids.length>.80*N)continue;
  let x0=GRID,y0=GRID,x1=0,y1=0,s=0,o=0;for(const j of ids){const x=j%GRID,y=Math.floor(j/GRID);x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x+1,x1);y1=Math.max(y+1,y1);s+=score[j];o+=obj[j]}
  const w=x1-x0,h=y1-y0;if(w*h<12||Math.min(w,h)<2||ids.length/(w*h)<.22)continue;
  out.push({bbox:[x0,y0,x1,y1],anchor:[(x0+x1)/2,(y0+y1)/2],ids,pixelClass:H.pixel.classes[k],confidence:s/ids.length,obj:o/ids.length,origin:'semantic-region'});
 }
 return out;
}
export function assessRegion(a,p,aspect,H){
 let ids=p.ids;if(ids.length<6)return {name:null,top:null,whole:null,evidence:null};
 let mean=new Float64Array(64),sd=new Float64Array(64),dp=new Float64Array(H.pixel.classes.length),votes=new Uint32Array(dp.length);
 for(const i of ids){const v=a.subarray(i*64,(i+1)*64);for(let c=0;c<64;c++)mean[c]+=v[c];const s=predict(H.pixel,v);for(let c=0;c<dp.length;c++)dp[c]+=s[c];votes[rank(s)[0]]++}
 for(let c=0;c<64;c++)mean[c]/=ids.length;
 for(const i of ids){for(let c=0;c<64;c++){const d=a[i*64+c]-mean[c];sd[c]+=d*d}}
 for(let c=0;c<64;c++)sd[c]=Math.sqrt(sd[c]/ids.length);
 for(let c=0;c<dp.length;c++)dp[c]/=ids.length;
 const b=p.bbox,w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]),v=[...mean,...sd,Math.log(clamp(w*aspect/h,.05,20)),Math.log(w*h/N),clamp(ids.length/(w*h),0,1)];
 const q=predict(H.object,v),rr=rank(q),top=H.object.classes[rr[0]],ix=H.pixel.classes.indexOf(top),whole=predict(H.whole,v)[H.whole.classes.indexOf('whole')],agreement=votes[ix]/ids.length,dpv=Array.from(dp);
 const name=['apple','banana','orange','carrot'].includes(top)&&q[rr[0]]>=.55&&q[rr[0]]-q[rr[1]]>=.15&&whole>=.60&&top===H.pixel.classes[rank(dpv)[0]]&&agreement>=.55&&dp[ix]>=.35?top:null;
 return {name,top,whole,evidence:{object:q,pixel:dpv,agreement,n:ids.length}};
}
export function detect(z,a,aspect,H){
 const base=decodeVotes(z.subarray(0,5*N),{cut:.65,cap:8}).map(p=>({...p,origin:'vote',...assess(z,a,p,aspect,H)}));
 const reg=regions(z,a,H).map(p=>({...p,...assessRegion(a,p,aspect,H)}));
 // Do not change the cut or admission thresholds. Reserve up to four slots for geometric complements
 // that do not overlap an existing vote box. Replacing weak duplicate alternatives is explicit.
 const extra=reg.filter(p=>!base.some(q=>boxIoU(p.bbox,q.bbox)>=.50)).sort((a,b)=>(b.confidence*b.obj*Math.sqrt(b.ids.length))-(a.confidence*a.obj*Math.sqrt(a.ids.length)));
 const out=[];for(const p of extra){if(out.some(q=>boxIoU(q.bbox,p.bbox)>=.55))continue;out.push(p);if(out.length>=4)break}
 for(const p of base){if(out.length>=8)break;if(!out.some(q=>boxIoU(q.bbox,p.bbox)>=.55))out.push(p)}
 return {base,hybrid:out.map(({ids,...p})=>p),regionCount:reg.length};
}
