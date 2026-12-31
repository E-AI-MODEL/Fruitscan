/** Class-independent current-frame proposal decoder. No identity or freshness claim. */
export const GRID=64;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function median(a){a.sort((x,y)=>x-y);let m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2}
export function boxIoU(a,b){const h=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return h/Math.max(.01,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)}
function reflect(x,n){return x<0?-x-1:x>=n?2*n-x-1:x}
export function decodeVotes(z,{cut=.65,cap=8,grid=GRID}={}){
 if(!Number.isInteger(grid)||grid<8||grid>256||!Number.isInteger(cap)||cap<1||cap>64||!Number.isFinite(cut)||cut<0||cut>1||z.length!==5*grid*grid)throw Error('invalid proposal input');
 const size=grid*grid,points=[],votes=new Float64Array(size),smooth=new Float64Array(size),temp=new Float64Array(size),sigma=.8,radius=3;let kernel=Array.from({length:7},(_,i)=>Math.exp(-((i-radius)**2)/(2*sigma*sigma)));let ksum=kernel.reduce((a,b)=>a+b,0);kernel=kernel.map(x=>x/ksum);
 for(let i=0;i<size;i++){if(!Number.isFinite(z[i]))continue;const p=1/(1+Math.exp(-clamp(z[i],-30,30)));if(p<cut)continue;const offsets=[z[size+i],z[2*size+i],z[3*size+i],z[4*size+i]];if(!offsets.every(Number.isFinite))continue;const x=i%grid,y=Math.floor(i/grid),cx=clamp(x+.5+offsets[0]*grid,0,grid-1e-4),cy=clamp(y+.5+offsets[1]*grid,0,grid-1e-4),w=Math.exp(clamp(offsets[2],-Math.log(grid),0))*grid,h=Math.exp(clamp(offsets[3],-Math.log(grid),0))*grid;points.push({p,cx,cy,w,h,index:i});votes[Math.floor(cy)*grid+Math.floor(cx)]+=p/Math.max(1,Math.sqrt(w*h));}
 // Exact separable Gaussian with reflect boundary, equivalent to scipy default for sigma=.8.
 for(let y=0;y<grid;y++)for(let x=0;x<grid;x++)for(let j=-radius;j<=radius;j++)temp[y*grid+x]+=kernel[j+radius]*votes[reflect(y+j,grid)*grid+x];
 for(let y=0;y<grid;y++)for(let x=0;x<grid;x++)for(let j=-radius;j<=radius;j++)smooth[y*grid+x]+=kernel[j+radius]*temp[y*grid+reflect(x+j,grid)];
 const peaks=[];for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){const s=smooth[y*grid+x];if(s<=0)continue;let ok=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(smooth[reflect(y+dy,grid)*grid+reflect(x+dx,grid)]>s)ok=false;if(ok)peaks.push({x:x+.5,y:y+.5,s,index:y*grid+x})}
 peaks.sort((a,b)=>b.s-a.s||a.index-b.index);const out=[];
 for(const a of peaks){const nearby=points.filter(p=>Math.hypot(p.cx-a.x,p.cy-a.y)<=2.25);if(nearby.length<2)continue;for(const seed of [...nearby].sort((a,b)=>b.p-a.p||a.index-b.index).slice(0,3)){
 const family=nearby.filter(p=>Math.abs(Math.log(Math.max(1,p.w)/Math.max(1,seed.w)))<.55&&Math.abs(Math.log(Math.max(1,p.h)/Math.max(1,seed.h)))<.55);if(family.length<2)continue;const [cx,cy,w,h]=['cx','cy','w','h'].map(k=>median(family.map(p=>p[k])));const bbox=[Math.max(0,cx-w/2),Math.max(0,cy-h/2),Math.min(grid,cx+w/2),Math.min(grid,cy+h/2)];if((bbox[2]-bbox[0])*(bbox[3]-bbox[1])<2||bbox[2]<=bbox[0]||bbox[3]<=bbox[1]||out.some(p=>boxIoU(p.bbox,bbox)>=.55))continue;out.push({bbox,score:family.reduce((s,p)=>s+p.p,0)/family.length,votes:family.length,anchor:[cx,cy]});if(out.length>=cap)return out;}}
 return out;
}
export function frameProposals(z,frame,{cut=.65,cap=8,grid=GRID}={}){
 // Bind every box to the captured frame's immutable dimensions, timestamp and generation.
 if(!frame||!Number.isInteger(frame.generation)||!Number.isInteger(frame.sequence)||frame.generation<0||frame.sequence<0||!Number.isFinite(frame.seenAt)||!(frame.width>0&&frame.height>0))throw Error('invalid frame identity');
 return decodeVotes(z,{cut,cap,grid}).map(p=>({...p,bbox:p.bbox.map((x,i)=>x/grid*(i%2?frame.height:frame.width)),anchor:p.anchor.map((x,i)=>x/grid*(i?frame.height:frame.width)),frame:{generation:frame.generation,sequence:frame.sequence,seenAt:frame.seenAt,width:frame.width,height:frame.height}}));
}
export function currentFrameProposal(p,frame){return !!p?.frame&&!!frame&&['generation','sequence','seenAt','width','height'].every(k=>p.frame[k]===frame[k])}
