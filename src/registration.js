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
function texture(img){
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
export function referencePalette(r,g,b,rho,part=-1,kind='apple'){
 const l=clamp((.2126*r+.7152*g+.0722*b)/255,0,1),rim=clamp((rho-.88)/.10,0,1),center=clamp((.66-rho)/.42,0,1),detail=clamp((.58-l)/.34,0,1)*center;
 const base=[19+94*l,68+156*l,103+148*l];let c=lerp(base,[156,234,222],rim*.70);
 // The dark contrast visible in the reference image is preserved as a warm
 // detail, rather than replaced by invented seed geometry.
 c=lerp(c,[213,177,255],detail*.88);
 if(part===0)c=lerp(c,[156,234,158],rim*.92);
 else if(part===1)c=lerp(c,[255,225,154],(1-rim)*(1-detail)*.66);
 else if(part===2)c=lerp(c,kind==='lemon'?[255,209,141]:[198,173,255],center*(.2+.65*detail));
 else if(part===3)c=lerp(c,kind==='lemon'?[156,229,245]:[241,162,121],detail*.90);
 return c.map(v=>Math.round(clamp(v,0,255)));
}
export function warpReference(g,img,fit,w,h,{palette=false,part=-1,kind='apple'}={}){
 if(!fit?.valid||fit.kind!=='radial'||!img?.width||!img?.height)return false;
 const src=texture(img);if(!src)return false;
 const {raw,sw,sh,center,radii}=src,n=fit.boundary.length,dc=[fit.center[0]*w,fit.center[1]*h];
 const output=g.createImageData(w,h),data=output.data;
 // The fit angles were estimated in source-pixel aspect; compensate for any
 // bounded drawing-canvas aspect change before sampling neighbouring rays.
 const aspect=fit.aspect||w/h;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const nx=(x+.5)/w-fit.center[0],ny=(y+.5)/h-fit.center[1];
  let a=Math.atan2(ny,nx*aspect);if(a<0)a+=Math.PI*2;
  const u=a*n/(2*Math.PI),i=Math.floor(u)%n,j=(i+1)%n,f=u-Math.floor(u);
  const boundary=lerp(fit.boundary[i],fit.boundary[j],f),den=Math.hypot((boundary[0]-fit.center[0])*aspect,boundary[1]-fit.center[1]);
  if(den<.002)continue;const rho=Math.hypot(nx*aspect,ny)/den;if(rho>1)continue;
  const r=(radii[i]*(1-f)+radii[j]*f)*rho;
  const sx=clamp(center[0]+Math.cos(a)*r,0,sw-1),sy=clamp(center[1]+Math.sin(a)*r,0,sh-1);
  const ix=Math.floor(sx),iy=Math.floor(sy),jx=Math.min(sw-1,ix+1),jy=Math.min(sh-1,iy+1),u1=sx-ix,v1=sy-iy,di=(y*w+x)*4;
  for(let k=0;k<4;k++){const a0=raw[(iy*sw+ix)*4+k],b0=raw[(iy*sw+jx)*4+k],a1=raw[(jy*sw+ix)*4+k],b1=raw[(jy*sw+jx)*4+k];data[di+k]=(a0*(1-u1)+b0*u1)*(1-v1)+(a1*(1-u1)+b1*u1)*v1;}
  if(palette&&data[di+3]){const c=referencePalette(data[di],data[di+1],data[di+2],rho,part,kind);data[di]=c[0];data[di+1]=c[1];data[di+2]=c[2];}
  data[di+3]*=.88;
 }
 g.putImageData(output,0,0);return true;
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
