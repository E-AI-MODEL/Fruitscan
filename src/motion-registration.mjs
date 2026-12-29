// Research-only, bounded current-pixel correspondence. This extends the
// Anatomiespiegel rule: observe and gate points before projecting geometry.
// A transported silhouette is a 2D reference hypothesis, never measured tissue.
import {selectRoiSurface} from './roi-adapter.mjs';
const N=160,PATCH=[-3,0,3],R=36,MAX_FEATURES=32;
const valid=(v)=>v?.length===N*N*4;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]};
const inside=(x,y)=>x>=4&&y>=4&&x<N-4&&y<N-4;
function pixelCost(a,b,ax,ay,bx,by){
 let d=0;for(const sy of PATCH)for(const sx of PATCH){let i=4*((ay+sy)*N+ax+sx),j=4*((by+sy)*N+bx+sx);d+=Math.abs(a[i]-b[j])+Math.abs(a[i+1]-b[j+1])+Math.abs(a[i+2]-b[j+2]);}return d/27;
}
function texture(a,x,y){let s=0;const k=(y*N+x)*4;for(const sy of PATCH)for(const sx of PATCH){let j=((y+sy)*N+x+sx)*4;s+=Math.abs(a[k]-a[j])+Math.abs(a[k+1]-a[j+1])+Math.abs(a[k+2]-a[j+2]);}return s/27}
function choose(a,mask){
 const cells=new Map();let count=0,x0=N,y0=N,x1=0,y1=0;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(mask[y*N+x]){count++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(!count||x1-x0<20||y1-y0<20)return null;
 // One high-texture point per spatial cell. Prefer boundary sites but do not
 // track neighbouring background merely because its texture is stronger.
 for(let y=Math.max(7,y0);y<=Math.min(N-8,y1);y+=2)for(let x=Math.max(7,x0);x<=Math.min(N-8,x1);x+=2){
  if(!mask[y*N+x])continue;let edge=false;
  for(const [dx,dy] of [[5,0],[-5,0],[0,5],[0,-5]])if(!mask[(y+dy)*N+x+dx])edge=true;
  const t=texture(a,x,y);if(t<8)continue;
  const key=Math.floor((x-x0)/Math.max(1,(x1-x0+1)/6))+':'+Math.floor((y-y0)/Math.max(1,(y1-y0+1)/6));
  const score=t+(edge?8:0),old=cells.get(key);
  if(!old||old.score<score)cells.set(key,{x,y,edge,score});
 }
 const features=[...cells.values()].sort((a,b)=>b.score-a.score).slice(0,MAX_FEATURES);
 return {features,bounds:[x0,y0,x1,y1],count};
}
function match(a,b,x,y,dx0,dy0){
 let best={cost:Infinity,x:0,y:0};const records=[];
 const examine=(u,v)=>{if(!inside(u,v))return;const cost=pixelCost(a,b,x,y,u,v);records.push({x:u,y:v,cost});if(cost<best.cost)best={x:u,y:v,cost};};
 for(let dy=-8;dy<=8;dy+=2)for(let dx=-8;dx<=8;dx+=2)examine(x+dx0+dx,y+dy0+dy);
 const coarse={...best};for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)examine(coarse.x+dx,coarse.y+dy);
 const second=records.filter(p=>Math.hypot(p.x-best.x,p.y-best.y)>3).reduce((s,p)=>Math.min(s,p.cost),Infinity);
 if(best.cost>22||second-best.cost<.7||Math.hypot(best.x-x,best.y-y)>R)return null;
 return best;
}
function solve3(matrix,rhs){const a=matrix.map((row,i)=>[...row,rhs[i]]);for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;if(Math.abs(a[p][i])<1e-8)return null;[a[p],a[i]]=[a[i],a[p]];let d=a[i][i];for(let j=i;j<4;j++)a[i][j]/=d;for(let k=0;k<3;k++)if(k!==i){d=a[k][i];for(let j=i;j<4;j++)a[k][j]-=d*a[i][j];}}return a.map(r=>r[3]);}
function fitModel(points){const A=[[0,0,0],[0,0,0],[0,0,0]],u=[0,0,0],v=[0,0,0];for(const p of points){const x=[p.x/80-1,p.y/80-1,1];for(let i=0;i<3;i++){u[i]+=x[i]*p.u;v[i]+=x[i]*p.v;for(let j=0;j<3;j++)A[i][j]+=x[i]*x[j]}}const a=solve3(A,u),b=solve3(A,v);if(!a||!b)return null;return {a:a[0]/80,b:a[1]/80,c:b[0]/80,d:b[1]/80,tx:a[2]-a[0]-a[1],ty:b[2]-b[0]-b[1]}}
function apply(m,x,y){return [m.a*x+m.b*y+m.tx,m.c*x+m.d*y+m.ty]}
function error(m,p){const [x,y]=apply(m,p.x,p.y);return Math.hypot(x-p.u,y-p.v)}
const det=m=>m.a*m.d-m.b*m.c;
const plausible=m=>m&&det(m)>=.72&&det(m)<=1.32&&Math.hypot(m.a,m.c)>=.82&&Math.hypot(m.a,m.c)<=1.20&&Math.hypot(m.b,m.d)>=.82&&Math.hypot(m.b,m.d)<=1.20&&Math.abs(m.a*m.b+m.c*m.d)<=.35&&m.a>.80&&m.d>.80;
export function seedMotion(pixels,mask){
 if(!valid(pixels)||mask?.width!==N||mask?.height!==N||mask?.mask?.length!==N*N)return null;
 const selection=choose(pixels,mask.mask);if(!selection||selection.features.length<8||selection.features.filter(p=>p.edge).length<4)return null;
 return {...selection,pixels:new Uint8ClampedArray(pixels),mask:new Uint8Array(mask.mask)};
}
export function transportMotion(seed,current){
 const start=performance.now(),fail=(reason,stats={})=>({valid:false,reason,ms:performance.now()-start,...stats});
 if(!seed||!valid(current))return fail('invalid-seed');
 const {pixels,mask,bounds,features,count}=seed,matched=[];
 // A coarse-to-fine robust translation from actual current image patches;
 // local correspondences subsequently estimate and validate a similarity.
 let shift={x:0,y:0,cost:Infinity};
 const cost=(dx,dy)=>{const costs=[];for(const p of features){const u=p.x+dx,v=p.y+dy;if(inside(u,v))costs.push(pixelCost(pixels,current,p.x,p.y,u,v));else costs.push(90);}costs.sort((a,b)=>a-b);return costs.slice(0,Math.ceil(costs.length*.8)).reduce((a,b)=>a+b,0)/Math.ceil(costs.length*.8);};
 for(let dy=-R;dy<=R;dy+=4)for(let dx=-R;dx<=R;dx+=4){const c=cost(dx,dy);if(c<shift.cost)shift={x:dx,y:dy,cost:c};}
 const coarse={...shift};for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const c=cost(coarse.x+dx,coarse.y+dy);if(c<shift.cost)shift={x:coarse.x+dx,y:coarse.y+dy,cost:c};}
 if(shift.cost>28)return fail('global-appearance');
 for(const p of features){const q=match(pixels,current,p.x,p.y,shift.x,shift.y);if(!q)continue;const r=match(current,pixels,q.x,q.y,-shift.x,-shift.y);if(!r||Math.hypot(r.x-p.x,r.y-p.y)>1.5)continue;matched.push({...p,u:q.x,v:q.y,cost:q.cost});}
 if(matched.length<8||matched.length/features.length<.30)return fail('insufficient-correspondence',{features:features.length,matched:matched.length});
 let best=[];
 outer:for(let i=0;i<matched.length;i++)for(let j=i+1;j<matched.length;j++)for(let k=j+1;k<matched.length;k++){const a=matched[i],b=matched[j],c=matched[k];if(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))<200)continue;const m=fitModel([a,b,c]);if(!plausible(m))continue;const inliers=matched.filter(p=>error(m,p)<=3.2);if(inliers.length>best.length)best=inliers;if(best.length>=Math.ceil(matched.length*.90))break outer;}
 if(best.length<8||best.length/matched.length<.55||best.filter(p=>p.edge).length<4)return fail('inconsistent-observed-motion',{features:features.length,matched:matched.length,inliers:best.length});
 const m=fitModel(best);if(!plausible(m)||median(best.map(p=>error(m,p)))>2.0)return fail('residual-or-transform');
 const xs=best.map(p=>p.x),ys=best.map(p=>p.y);
 if((Math.max(...xs)-Math.min(...xs))/(bounds[2]-bounds[0])<.50||(Math.max(...ys)-Math.min(...ys))/(bounds[3]-bounds[1])<.50)return fail('localized-correspondence');
 // Distributed support: a single unoccluded half must not carry the full
 // hidden outline. Require locally supported points in occupied quadrants.
 const quadrant=p=>(p.x>(bounds[0]+bounds[2])/2?1:0)+(p.y>(bounds[1]+bounds[3])/2?2:0);
 for(let q=0;q<4;q++){const possible=features.filter(p=>quadrant(p)===q).length,verified=best.filter(p=>quadrant(p)===q).length;if(possible>=4&&verified<Math.max(1,Math.ceil(possible*.25)))return fail('missing-local-support',{quadrant:q,possible,verified});}
 // The affine image of a textured seed point must still exhibit texture.
 // This catches low-colour-contrast occlusion on dark produce.
 const missing=[0,0,0,0],total=[0,0,0,0];
 for(const p of features){const q=quadrant(p),u=apply(m,p.x,p.y).map(Math.round);total[q]++;if(!inside(...u)||texture(current,...u)<Math.max(3,texture(pixels,p.x,p.y)*.28)||pixelCost(pixels,current,p.x,p.y,...u)>24)missing[q]++;}
 if(total.some((n,i)=>n>=4&&missing[i]/n>.70))return fail('local-texture-loss',{missing,total});

 const [cx,cy]=apply(m,(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2);if(Math.hypot(cx-(bounds[0]+bounds[2])/2,cy-(bounds[1]+bounds[3])/2)>R)return fail('outside-motion-budget');
 // Validate visible content patches through observed motion, not only geometry.
 // Sample many interior pixels against transformed current RGB; reject occlusion,
 // clipping or dissimilar appearance. No recursive extrapolation of masks.
 let tested=0,bad=0;
 for(let y=bounds[1];y<=bounds[3];y+=3)for(let x=bounds[0];x<=bounds[2];x+=3){if(!mask[y*N+x])continue;tested++;const [u0,v0]=apply(m,x,y),u=Math.round(u0),v=Math.round(v0);if(u<0||u>=N||v<0||v>=N){bad++;continue;}const i=4*(y*N+x),j=4*(v*N+u);if((Math.abs(pixels[i]-current[j])+Math.abs(pixels[i+1]-current[j+1])+Math.abs(pixels[i+2]-current[j+2]))/3>38)bad++;}
 if(tested<45||bad/tested>.18)return fail('appearance-or-occlusion',{tested,bad});
 const output=new Uint8Array(N*N),den=det(m);let area=0;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x-m.tx,v=y-m.ty,sx=Math.round((m.d*u-m.b*v)/den),sy=Math.round((-m.c*u+m.a*v)/den);if(sx>=0&&sx<N&&sy>=0&&sy<N&&mask[sy*N+sx]){output[y*N+x]=255;area++;}}
 if(area/(count*den)<.92)return fail('clipped-mask');
 const surface=selectRoiSurface(output,N,N);if(!surface)return fail('invalid-transported-mask');
 return {valid:true,mask:surface,ms:performance.now()-start,transform:m,features:features.length,matched:matched.length,inliers:best.length,medianResidual:median(best.map(p=>error(m,p))),appearanceBadFraction:bad/tested};
}
