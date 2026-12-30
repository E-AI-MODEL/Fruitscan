// Adapted from Anatomiespiegel arm-registration.mjs (website eadf0f0a,
// blob 94d994d8): one camera projection, shared observed orientation points,
// reject implausible fits before drawing, velocity-adaptive frame filtering.
// Fruit landmarks are 2D silhouette estimates, never hidden-tissue measurements.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const inMask=(mask,p)=>{const x=Math.floor(p[0]*mask.width),y=Math.floor(p[1]*mask.height);return x>=0&&y>=0&&x<mask.width&&y<mask.height&&!!mask.mask[y*mask.width+x];};
function ray(mask,center,normal,direction,aspect){let hit=center;
 const step=.65/Math.max(mask.width,mask.height);
 for(let d=step;d<=Math.hypot(aspect,1);d+=step){const q=[center[0]+normal[0]*direction*d/aspect,center[1]+normal[1]*direction*d];if(!inMask(mask,q))break;hit=q;}
 return hit;
}
const fail=reason=>({valid:false,reason,points:[],anchors:{}});
// Cross-section landmarks derived from silhouette, in normalized crop coordinates.
// Fit a longitudinal ribbon, not a circle on the bounding box.
export function registerBanana(mask,shape,aspect){
 if(!shape?.axis||shape.axis.length<12||!Number.isFinite(aspect)||aspect<=0||shape.elongation<2.8)return fail('compound-or-short-silhouette');
 let axis=shape.axis.filter((p,i)=>i>0&&i<shape.axis.length-1);
 if(axis.length<10)return fail('centerline-outside-mask');
 // Averages can fall on a small dark mark despite nearby observed peel.
 // Move only a local, isolated anchor to a real interior mask pixel; reject
 // larger gaps or repeated corrections rather than bridging occluded objects.
 let corrected=0;axis=axis.map(p=>{if(inMask(mask,p))return p;let best=null,cost=Infinity;const lim=Math.max(2,Math.min(7,Math.round(shape.peak*.40))),cx=Math.floor(p[0]*mask.width),cy=Math.floor(p[1]*mask.height);for(let dy=-lim;dy<=lim;dy++)for(let dx=-lim;dx<=lim;dx++){const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=mask.width||y>=mask.height||!mask.mask[y*mask.width+x])continue;const q=[(x+.5)/mask.width,(y+.5)/mask.height],d=Math.hypot(dx,dy);if(d>lim)continue;const score=d-.35*Math.min(3,shape.distance?.[y*mask.width+x]||0);if(score<cost){best=q;cost=score}}if(best)corrected++;return best||p;});
 if(corrected>Math.ceil(axis.length*.15)||axis.some(p=>!inMask(mask,p)))return fail('centerline-outside-mask');
 const physical=p=>[p[0]*aspect,p[1]];
 let length=0;for(let i=1;i<axis.length;i++)length+=dist(physical(axis[i]),physical(axis[i-1]));
 const points=[];for(let i=0;i<axis.length;i++){
  const a=physical(axis[Math.max(0,i-1)]),b=physical(axis[Math.min(axis.length-1,i+1)]),d=dist(a,b);if(d<.003)return fail('degenerate-orientation');
  const normal=[-(b[1]-a[1])/d,(b[0]-a[0])/d],center=axis[i],left=ray(mask,center,normal,-1,aspect),right=ray(mask,center,normal,1,aspect);
  const width=dist(physical(left),physical(right));points.push({center,left,right,width});
 }
 const widths=points.map(p=>p.width),median=[...widths].sort((a,b)=>a-b)[Math.floor(widths.length/2)],maximum=Math.max(...widths);
 if(length<.1||median<.012||median/length>.32||maximum/length>.44||maximum>median*2.35)return fail('width-inconsistent-with-single-fruit');
 // Center points must have an observed boundary to either side. An abrupt
 // width jump inside the ribbon usually denotes touching specimens or a hole.
 let jumps=0;for(let i=2;i<widths.length-2;i++)if(Math.abs(widths[i]-widths[i-1])>median*.7)jumps++;
 if(jumps>2)return fail('unstable-cross-section');
 return build(points,length,aspect);
}
function build(points,length,aspect){
 const mid=points[Math.floor(points.length/2)],pulp=points[Math.floor(points.length*.35)],skin=points[Math.floor(points.length*.68)];
 return {valid:true,points,length,aspect,anchors:{center:mid.center,whole:mid.center,edge:skin.left,pulp:lerp(pulp.center,pulp.right,.32),vascular:points[Math.floor(points.length*.48)].center},endpoints:[points[0].center,points.at(-1).center]};
}
export function cameraPoint(p,box,fit){return [fit.x+(box[0]+p[0]*box[2])*fit.scale,fit.y+(box[1]+p[1]*box[3])*fit.scale];}
// Same adaptive response as Anatomy: do not smooth across a stale frame,
// changed viewport, reversed identity or bad fit. Match endpoints then blend
// only when the entire fitted ribbon still lies in the *current* silhouette.
export function filterBananaFrame(current,previous,mask,time,box,previousTime,previousBox){
 if(!current.valid||!previous?.valid||!Number.isFinite(time)||!Number.isFinite(previousTime)||time<=previousTime||time-previousTime>250||current.points.length!==previous.points.length||!previousBox)return current;
 const toImage=(p,b)=>[b[0]+p[0]*b[2],b[1]+p[1]*b[3]];
 const now=current.points,old=previous.points;
 const direct=dist(toImage(now[0].center,box),toImage(old[0].center,previousBox))+dist(toImage(now.at(-1).center,box),toImage(old.at(-1).center,previousBox));
 const reverse=dist(toImage(now[0].center,box),toImage(old.at(-1).center,previousBox))+dist(toImage(now.at(-1).center,box),toImage(old[0].center,previousBox));
 // Reflected orientation changes which side is left/right.
 const ordered=reverse<direct?[...old].reverse().map(p=>({...p,left:p.right,right:p.left})):old;
 const displacement=Math.max(...now.map((p,i)=>dist(toImage(p.center,box),toImage(ordered[i].center,previousBox))));
 const scale=Math.max(box[2],box[3]),velocity=displacement/Math.max(1,time-previousTime)/scale;
 const gain=.25+.65*Math.min(1,velocity/.0011);
 const adjusted=now.map((p,i)=>{const q=ordered[i],o={width:p.width};for(const k of ['center','left','right']){const a=toImage(q[k],previousBox),b=toImage(p[k],box),c=lerp(a,b,gain);o[k]=[(c[0]-box[0])/box[2],(c[1]-box[1])/box[3]];}return o});
 // Fit trumps smoothing: do not let an attractive previous state float away.
 if(adjusted.some(p=>!inMask(mask,p.center)||!inMask(mask,p.left)||!inMask(mask,p.right)))return current;
 return build(adjusted,current.length,current.aspect);
}

// Radial micro-landmarks for other visible fruit shapes. Round objects do not
// expose unique rotation from a silhouette; we align the visible contour only.
export function registerSurface(mask,shape,aspect,kind='fruit'){
 if(!shape?.anchor||!mask||!Number.isFinite(aspect)||aspect<=0||shape.count<100)return fail('insufficient-silhouette');
 const center=shape.anchor;if(!inMask(mask,center))return fail('center-outside-mask');
 const boundary=[];const radii=[];const n=48;
 for(let i=0;i<n;i++){
  const t=2*Math.PI*i/n,normal=[Math.cos(t),Math.sin(t)],p=ray(mask,center,normal,1,aspect);
  if(!inMask(mask,p))return fail('boundary-outside-mask');
  boundary.push(p);radii.push(Math.hypot((p[0]-center[0])*aspect,p[1]-center[1]));
 }
 const median=[...radii].sort((a,b)=>a-b)[Math.floor(n/2)],min=Math.min(...radii),max=Math.max(...radii);
 if(median<.045||min<median*.12||max>median*4.5)return fail('radial-fit-incoherent');
 let area=0,jumps=0;for(let i=0;i<n;i++){const a=boundary[i],b=boundary[(i+1)%n];area+=a[0]*b[1]-a[1]*b[0];if(Math.abs(radii[i]-radii[(i+1)%n])>median*.38)jumps++;}
 const areaRatio=Math.abs(area)/2/(shape.count/(mask.width*mask.height));
 const round=kind==='apple'||kind==='orange',elongated=kind==='pear'||kind==='lemon';
 if(areaRatio<(round?.84:elongated?.78:.72)||areaRatio>1.22||jumps>(round?4:6)||round&&(shape.elongation>1.7||max/min>2.65)||elongated&&max/min>3.7)return fail('compound-or-irregular-contour');
 const ring=boundary.map(p=>lerp(center,p,.58));
 return {valid:true,kind:'radial',aspect,center,boundary,ring,anchors:{center,whole:center,pulp:ring[7],edge:boundary[31]},points:boundary.map((p,i)=>({center,left:ring[i],right:p})),endpoints:[boundary[0],boundary[24]]};
}
// Smooth inverse radial warp of the real reference, without triangle seams.
// Map reference alpha contour to the registered visible contour. This is a
// display deformation of a known model, not recovered tissue.
const textureCache=new WeakMap();
// The page makes it; a worker is given the finished one, so that both draw from the same pixels.
export function texture(img){
 if(img.raw)return img;
 const cache=textureCache.get(img);if(cache&&img.tagName!=='CANVAS')return cache;
 const c=document.createElement('canvas'),sw=Math.min(280,img.width),sh=Math.min(280,img.height);c.width=sw;c.height=sh;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,sw,sh);
 const raw=x.getImageData(0,0,sw,sh).data;let minX=sw,minY=sh,maxX=0,maxY=0,count=0;
 for(let j=0;j<sh;j++)for(let i=0;i<sw;i++)if(raw[(j*sw+i)*4+3]>35){minX=Math.min(minX,i);minY=Math.min(minY,j);maxX=Math.max(maxX,i);maxY=Math.max(maxY,j);count++;}
 if(!count)return null;
 const center=[(minX+maxX)/2,(minY+maxY)/2],radii=[];
 for(let i=0;i<48;i++){const a=i*2*Math.PI/48,dx=Math.cos(a),dy=Math.sin(a);let radius=0;
  for(let r=1;r<=Math.hypot(sw,sh);r++){const u=Math.round(center[0]+r*dx),v=Math.round(center[1]+r*dy);if(u<0||u>=sw||v<0||v>=sh)break;if(raw[(v*sw+u)*4+3]>35)radius=r;}
  radii.push(radius);
 }
 const t={raw,sw,sh,center,radii};if(img.tagName!=='CANVAS')textureCache.set(img,t);return t;
}
// X-ray display palette for optical references; contrast and normalized rim
// are visual encodings, not measured CT density or labelled tissue masks.
export function referencePalette(r,g,b,rho,part=-1,kind='apple'){const c=[r,g,b];tint(c,0,rho,part,kind);return c;}
const RIM=[156,234,222],WARM=[213,177,255],PARTS={0:[156,234,158],1:[255,225,154],2:[198,173,255],3:[241,162,121]},LEMON={2:[255,209,141],3:[156,229,245]};
// In place at data[at..at+2]: this runs for every pixel, so it makes no arrays.
function tint(data,at,rho,part,kind){
 const l=clamp((.2126*data[at]+.7152*data[at+1]+.0722*data[at+2])/255,0,1),rim=clamp((rho-.88)/.10,0,1),center=clamp((.66-rho)/.42,0,1),detail=clamp((.58-l)/.34,0,1)*center;
 // The dark contrast visible in the reference image is preserved as a warm
 // detail, rather than replaced by invented seed geometry.
 const to=part>=0&&part<=3?kind==='lemon'&&LEMON[part]||PARTS[part]:null,by=part===0?rim*.92:part===1?(1-rim)*(1-detail)*.66:part===2?center*(.2+.65*detail):detail*.90;
 for(let k=0;k<3;k++){let c=k===0?19+94*l:k===1?68+156*l:103+148*l;c=c+(RIM[k]-c)*(rim*.70);c=c+(WARM[k]-c)*(detail*.88);if(to)c=c+(to[k]-c)*by;data[at+k]=Math.round(clamp(c,0,255));}
}
export function warpReference(g,img,fit,w,h,options){const job=warpReferenceJob(img,fit,w,h,options);if(!job)return false;job.step(Infinity);g.putImageData(new ImageData(job.data,w,h),0,0);return true;}
// The same picture in pieces: step(ms) works for about that long and tells whether it is finished.
export function warpReferenceJob(img,fit,w,h,{palette=false,part=-1,kind='apple'}={}){
 if(!fit?.valid||fit.kind!=='radial'||!img?.raw&&(!img?.width||!img?.height))return null;
 const src=texture(img);if(!src)return null;
 const {raw,sw,sh,center,radii}=src,n=fit.boundary.length,data=new Uint8ClampedArray(w*h*4),bx=Float64Array.from(fit.boundary,p=>p[0]),by=Float64Array.from(fit.boundary,p=>p[1]),[fx,fy]=fit.center;
 // The fit angles were estimated in source-pixel aspect; compensate for any
 // bounded drawing-canvas aspect change before sampling neighbouring rays.
 const aspect=fit.aspect||w/h;let row=0;
 const line=y=>{for(let x=0;x<w;x++){
  const nx=(x+.5)/w-fx,ny=(y+.5)/h-fy;
  let a=Math.atan2(ny,nx*aspect);if(a<0)a+=Math.PI*2;
  const u=a*n/(2*Math.PI),whole=Math.floor(u),i=whole%n,j=(i+1)%n,f=u-whole;
  const den=Math.hypot((bx[i]+(bx[j]-bx[i])*f-fx)*aspect,by[i]+(by[j]-by[i])*f-fy);
  if(den<.002)continue;const rho=Math.hypot(nx*aspect,ny)/den;if(rho>1)continue;
  const r=(radii[i]*(1-f)+radii[j]*f)*rho;
  const sx=clamp(center[0]+Math.cos(a)*r,0,sw-1),sy=clamp(center[1]+Math.sin(a)*r,0,sh-1);
  const ix=Math.floor(sx),iy=Math.floor(sy),jx=Math.min(sw-1,ix+1),jy=Math.min(sh-1,iy+1),u1=sx-ix,v1=sy-iy,di=(y*w+x)*4,p=(iy*sw+ix)*4,q=(iy*sw+jx)*4,s=(jy*sw+ix)*4,t=(jy*sw+jx)*4;
  for(let k=0;k<4;k++)data[di+k]=(raw[p+k]*(1-u1)+raw[q+k]*u1)*(1-v1)+(raw[s+k]*(1-u1)+raw[t+k]*u1)*v1;
  if(palette&&data[di+3])tint(data,di,rho,part,kind);
  data[di+3]*=.88;
 }};
 return {data,w,h,step(ms){const end=performance.now()+ms;while(row<h){line(row++);if(performance.now()>=end)break;}return row>=h;}};
}
export function filterSurfaceFrame(current,previous,mask,time,box,previousTime,previousBox){
 if(!current?.valid||!previous?.valid||current.kind!=='radial'||previous.kind!=='radial'||time<=previousTime||time-previousTime>250||!previousBox)return current;
 const image=(p,b)=>[b[0]+p[0]*b[2],b[1]+p[1]*b[3]];
 const velocity=Math.max(...current.boundary.map((p,i)=>dist(image(p,box),image(previous.boundary[i],previousBox))))/Math.max(1,time-previousTime)/Math.max(box[2],box[3]);
 const gain=.25+.65*Math.min(1,velocity/.0011);
 const smooth=(p,q)=>{const a=lerp(image(q,previousBox),image(p,box),gain);return [(a[0]-box[0])/box[2],(a[1]-box[1])/box[3]]};
 const c=smooth(current.center,previous.center),boundary=current.boundary.map((p,i)=>smooth(p,previous.boundary[i]));
 if(!inMask(mask,c)||boundary.some(p=>!inMask(mask,p)))return current;
 // Filtering is allowed only if radial angles remain aligned to screen-space
 // directions; otherwise use the exact current fit (better than temporal drift).
 for(let i=0;i<boundary.length;i++){const a=i*2*Math.PI/boundary.length,dx=(boundary[i][0]-c[0])*current.aspect,dy=boundary[i][1]-c[1],d=Math.hypot(dx,dy);if(!d||(dx*Math.cos(a)+dy*Math.sin(a))/d<.985)return current;}
 const ring=boundary.map(p=>lerp(c,p,.58));return {...current,center:c,boundary,ring,anchors:{center:c,whole:c,pulp:ring[7],edge:boundary[31]},points:boundary.map((p,i)=>({center:c,left:ring[i],right:p})),endpoints:[boundary[0],boundary[24]]};
}

// Current-mask-constrained stabilization: preserve the important lesson of
// the Anatomiespiegel head/arm methods (locally observed anchors), not their
// face or limb-specific geometry. A previous frame can stabilize internal
// anchors; all boundary points are re-observed from the current mask.
function observedPolygonScore(fit,mask){
 const poly=fit.kind==='radial'?fit.boundary:[...fit.points.map(p=>p.left),...fit.points.map(p=>p.right).reverse()];
 let hits=0,painted=0,observed=0;const {width:w,height:h}=mask;
 for(let y=0;y<h;y++){const yy=(y+.5)/h,xs=[];
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0]);}
  xs.sort((a,b)=>a-b);
  for(let i=0;i<xs.length-1;i+=2){for(let x=Math.max(0,Math.ceil(xs[i]*w-.5));x<Math.min(w,Math.ceil(xs[i+1]*w-.5));x++){painted++;hits+=!!mask.mask[y*w+x];}}
 }
 for(const v of mask.mask)observed+=!!v;
 return painted+observed-hits?hits/(painted+observed-hits):0;
}
export function stabilizeObservedFit(current,previous,mask,time,box,previousTime,previousBox){
 if(!current?.valid||!previous?.valid||!mask||!Number.isFinite(time)||!Number.isFinite(previousTime)||time<=previousTime||time-previousTime>250||!Array.isArray(box)||!Array.isArray(previousBox)||box.some(v=>!Number.isFinite(v))||previousBox.some(v=>!Number.isFinite(v))||box[2]<=0||box[3]<=0||previousBox[2]<=0||previousBox[3]<=0||current.kind!==previous.kind||current.points.length!==previous.points.length)return current;
 const aspect=current.aspect,physical=p=>[p[0]*aspect,p[1]];
 const image=(p,b)=>[b[0]+p[0]*b[2],b[1]+p[1]*b[3]];
 const local=q=>[(q[0]-box[0])/box[2],(q[1]-box[1])/box[3]];
 const pull=(p,q,limit)=>{const a=image(p,box),b=image(q,previousBox),d=dist(a,b);if(!d)return p;
  const velocity=d/Math.max(1,time-previousTime)/Math.max(box[2],box[3]),gain=.25+.65*Math.min(1,velocity/.0011);
  const c=local(lerp(a,b,1-gain)),step=dist(physical(p),physical(c));return step>limit?lerp(p,c,limit/step):c;
 };
 let fit;
 if(current.kind==='radial'){
  const c=pull(current.center,previous.center,.025);
  if(!inMask(mask,c)||dist(physical(c),physical(current.center))<.002)return current;
  const boundary=current.boundary.map((_,i)=>ray(mask,c,[Math.cos(2*Math.PI*i/current.boundary.length),Math.sin(2*Math.PI*i/current.boundary.length)],1,aspect));
  if(boundary.some(p=>!inMask(mask,p)))return current;
  const radii=boundary.map(p=>dist(physical(p),physical(c))),median=[...radii].sort((a,b)=>a-b)[Math.floor(radii.length/2)];
  if(median<.045||Math.min(...radii)<median*.12||Math.max(...radii)>median*4.5)return current;
  const ring=boundary.map(p=>lerp(c,p,.58));
  fit={...current,center:c,boundary,ring,anchors:{center:c,whole:c,pulp:ring[7],edge:boundary[31]},points:boundary.map((p,i)=>({center:c,left:ring[i],right:p})),endpoints:[boundary[0],boundary[24]]};
 }else{
  const cur=current.points,old=previous.points,order=(p,q)=>dist(image(p[0].center,box),image(q[0].center,previousBox))+dist(image(p.at(-1).center,box),image(q.at(-1).center,previousBox));
  const reversed=[...old].reverse(),prior=order(cur,reversed)<order(cur,old)?reversed:old;
  const centers=cur.map((p,i)=>i===0||i===cur.length-1?p.center:pull(p.center,prior[i].center,Math.min(.025,p.width*.14)*Math.sin(Math.PI*i/(cur.length-1))));
  if(centers.some(p=>!inMask(mask,p))||!centers.some((p,i)=>dist(physical(p),physical(cur[i].center))>=.002))return current;
  let length=0;const points=[];
  for(let i=0;i<centers.length;i++){
   const a=physical(centers[Math.max(0,i-1)]),b=physical(centers[Math.min(centers.length-1,i+1)]),d=dist(a,b);
   if(d<.003)return current;const normal=[-(b[1]-a[1])/d,(b[0]-a[0])/d],center=centers[i],left=ray(mask,center,normal,-1,aspect),right=ray(mask,center,normal,1,aspect),width=dist(physical(left),physical(right));
   if(!inMask(mask,left)||!inMask(mask,right)||width<.55*cur[i].width||width>1.45*cur[i].width)return current;
   if(i)length+=dist(physical(centers[i-1]),physical(center));points.push({center,left,right,width});
  }
  fit=build(points,length,aspect);
 }
 // Fit and visibility trump apparent jitter reduction. No global anchor lock,
 // no shifted boundary: retain the new candidate only if its visible polygon
 // is at least as well supported by the current measured mask.
 const observed=observedPolygonScore(current,mask),candidate=observedPolygonScore(fit,mask);
 if(candidate+1e-12<observed)return current;
 return {...fit,stabilized:true,observedMaskIoU:candidate,rawMaskIoU:observed};
}
