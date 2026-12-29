// EAI current-frame contour hypothesis. Coarse graph cut + current-pixel boundary
// refinement. No learned weights, no stale mask propagation, no recognition claim.
import {selectRoiSurface} from './roi-adapter.mjs';
import {hasObservableContrast} from './surface-continuity.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function metric(a,i,b,j){const k=i*3,l=j*3;return (a[k]-b[l])**2+(a[k+1]-b[l+1])**2+(a[k+2]-b[l+2])**2;}
function features(rgba,w,h,step){
 const W=Math.ceil(w/step),H=Math.ceil(h/step),a=new Float32Array(W*H*3);let i=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++,i++){let r=0,g=0,b=0,n=0;for(let yy=y*step;yy<Math.min(h,(y+1)*step);yy++)for(let xx=x*step;xx<Math.min(w,(x+1)*step);xx++){const k=(yy*w+xx)*4;r+=rgba[k];g+=rgba[k+1];b+=rgba[k+2];n++;}r/=n;g/=n;b/=n;
  // Opponent chroma plus attenuated luminance: tolerate lighting, preserve peel/edge contrast.
  a[3*i]=.72*(.2126*r+.7152*g+.0722*b);a[3*i+1]=.9*(r-g);a[3*i+2]=.75*(b-g);}
 return {a,W,H};
}
function mixture(a,ids,K=5){
 if(ids.length<40)return null;const stride=Math.max(1,Math.floor(ids.length/1200)),sample=ids.filter((_,i)=>i%stride===0),centers=new Float32Array(K*3);let next=sample[0];
 for(let k=0;k<K;k++){for(let c=0;c<3;c++)centers[k*3+c]=a[next*3+c];let far=-1;for(const i of sample){let d=Infinity;for(let j=0;j<=k;j++)d=Math.min(d,metric(a,i,centers,j));if(d>far){far=d;next=i;}}}
 let counts,vars;
 for(let iter=0;iter<5;iter++){counts=new Int32Array(K);const sums=new Float64Array(K*3),ss=new Float64Array(K*3);for(const i of sample){let best=0,cost=Infinity;for(let k=0;k<K;k++){const d=metric(a,i,centers,k);if(d<cost){best=k;cost=d;}}counts[best]++;for(let c=0;c<3;c++){const value=a[i*3+c];sums[best*3+c]+=value;ss[best*3+c]+=value*value;}}
  vars=new Float32Array(K*3);for(let k=0;k<K;k++)if(counts[k])for(let c=0;c<3;c++){const j=k*3+c;centers[j]=sums[j]/counts[k];vars[j]=Math.max(100,ss[j]/counts[k]-centers[j]**2);}}
 return {centers,vars,counts,total:sample.length};
}
function loss(a,i,m){let best=Infinity;for(let k=0;k<m.counts.length;k++){if(!m.counts[k])continue;let d=-2*Math.log(m.counts[k]/m.total);for(let c=0;c<3;c++){const j=k*3+c,v=m.vars[j],e=a[i*3+c]-m.centers[j];d+=e*e/v+Math.log(v);}best=Math.min(best,d);}return best*.5;}
// Integer-capacity residual graph. Planar 4-neighbour lattice, one source and sink.
function mincut(W,H,unary,a){const n=W*H,S=n,T=n+1,V=n+2,head=new Int32Array(V).fill(-1),to=[],cap=[],next=[];
 const edge=(u,v,c,reverse=0)=>{let i=to.length;to.push(v,u);cap.push(c,reverse);next.push(head[u],head[v]);head[u]=i;head[v]=i+1;};
 let sum=0,count=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;if(x+1<W){sum+=metric(a,i,a,i+1);count++;}if(y+1<H){sum+=metric(a,i,a,i+W);count++;}}
 const beta=1/Math.max(20,2*sum/count),smooth=(i,j)=>Math.max(1,Math.round(100*(.15+2.8*Math.exp(-beta*metric(a,i,a,j)))));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;const d=clamp(unary[i],-16,16);edge(S,i,Math.round(Math.max(0,d)*100));edge(i,T,Math.round(Math.max(0,-d)*100));if(x+1<W){let c=smooth(i,i+1);edge(i,i+1,c,c);}if(y+1<H){let c=smooth(i,i+W);edge(i,i+W,c,c);}}
 const levels=new Int32Array(V),q=new Int32Array(V),cursor=new Int32Array(V);
 function bfs(){levels.fill(-1);let l=0,r=0;q[r++]=S;levels[S]=0;while(l<r){let u=q[l++];for(let e=head[u];e!==-1;e=next[e])if(cap[e]>0&&levels[to[e]]<0){levels[to[e]]=levels[u]+1;q[r++]=to[e];}}return levels[T]>=0;}
 function dfs(u,f){if(u===T)return f;for(let e=cursor[u];e!==-1;e=next[e]){cursor[u]=e;let v=to[e];if(cap[e]>0&&levels[v]===levels[u]+1){let g=dfs(v,Math.min(f,cap[e]));if(g){cap[e]-=g;cap[e^1]+=g;return g;}}cursor[u]=next[e];}return 0;}
 let phases=0;while(bfs()){if(++phases>128)return null;cursor.set(head);while(dfs(S,1e9));}
 const r=new Uint8Array(n);for(let i=0;i<n;i++)r[i]=levels[i]>=0?255:0;return r;
}
function dilateDistance(mask,W,H,side){const n=W*H,d=new Uint16Array(n).fill(W+H);const q=new Int32Array(n);let t=0,b=0;for(let i=0;i<n;i++)if(!!mask[i]===side){d[i]=0;q[t++]=i;}while(b<t){let i=q[b++],x=i%W,y=(i-x)/W;for(const j of [x?i-1:-1,x+1<W?i+1:-1,y?i-W:-1,y+1<H?i+W:-1])if(j>=0&&d[j]>d[i]+1){d[j]=d[i]+1;q[t++]=j;}}return d;}
function shrinkPrior(mask,w,h,W,H,step){const q=new Uint8Array(W*H);if(!mask)return q;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=Math.min(h-1,y*step+Math.floor(step/2))*w+Math.min(w-1,x*step+Math.floor(step/2));q[y*W+x]=mask.mask[i]?255:0;}return q;}
export function adaptiveContour(rgba,w,h,initial=null){
 const started=performance.now(),fail=reason=>({surface:null,reason,ms:performance.now()-started});if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w>256||h>256||rgba?.length!==4*w*h||initial&&(initial.width!==w||initial.height!==h||initial.mask?.length!==w*h))return fail('input');
 const step=Math.max(2,Math.ceil(Math.max(w,h)/80)),{a,W,H}=features(rgba,w,h,step),n=W*H,prior=shrinkPrior(initial,w,h,W,H,step),foreground=[],background=[];
 const di=dilateDistance(prior,W,H,false),do_=dilateDistance(prior,W,H,true);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;const nx=(x+.5)/W-.5,ny=(y+.5)/H-.5,rad=Math.hypot(nx,ny),border=Math.min(x,y,W-1-x,H-1-y);
  if(initial?(prior[i]&&di[i]>=2&&rad<.53):(rad<.19))foreground.push(i);
  if(!prior[i]&&(border<=3||initial&&do_[i]>=7&&rad>.33||!initial&&rad>.57))background.push(i);
 }
 const fg=mixture(a,foreground),bg=mixture(a,background);if(!fg||!bg)return fail('insufficient-seeds');const u=new Float32Array(n);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,rad=Math.hypot((x+.5)/W-.5,(y+.5)/H-.5),border=Math.min(x,y,W-1-x,H-1-y);let d=loss(a,i,bg)-loss(a,i,fg);d=clamp(d,-9,9);
  // Soft spatial prior is never a foreground measurement; force only the outer strip.
  d+=initial?(prior[i]?1.3: -Math.min(1.7,do_[i]*.10)):(1.25-4*rad);if(border===0)d-=12;else if(border<3)d-=3;
  u[i]=d;}
 const coarse=mincut(W,H,u,a);if(!coarse)return fail('solver-budget');const coarseSurface=selectRoiSurface(coarse,W,H,{minCoverage:.10,maxCoverage:.95,maxSecondaryRatio:.30});if(!coarseSurface)return fail('ambiguous-region');
 // The coarse label is only a proposal. At native crop resolution, re-evaluate
 // boundary pixels against the colour likelihood and 4-neighbour smoothness.
 const full=features(rgba,w,h,1).a,out=new Uint8Array(w*h),distF=dilateDistance(coarseSurface.mask,W,H,true),distB=dilateDistance(coarseSurface.mask,W,H,false);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let j=Math.min(H-1,Math.floor(y/step))*W+Math.min(W-1,Math.floor(x/step)),k=y*w+x;out[k]=coarseSurface.mask[j];if(Math.min(distF[j],distB[j])<=1){let d=clamp(loss(full,k,bg)-loss(full,k,fg),-9,9);if(coarseSurface.mask[j])d+=1.2;else d-=1.2;out[k]=d>=0?255:0;}}
 const surface=selectRoiSurface(out,w,h,{minCoverage:.10,maxCoverage:.95,maxSecondaryRatio:.30});if(!surface||!hasObservableContrast(rgba,surface))return fail('no-observed-surface');
 return {surface,reason:'observed-cut',ms:performance.now()-started,coarseSize:W*H,coverage:surface.coverage,initialCoverage:initial?.coverage??null};
}
