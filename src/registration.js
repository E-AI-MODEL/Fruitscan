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
 for(let d=step;d<=.5;d+=step){const q=[center[0]+normal[0]*direction*d/aspect,center[1]+normal[1]*direction*d];if(!inMask(mask,q))break;hit=q;}
 return hit;
}
const fail=reason=>({valid:false,reason,points:[],anchors:{}});
// Cross-section landmarks derived from silhouette, in normalized crop coordinates.
// Fit a longitudinal ribbon, not a circle on the bounding box.
export function registerBanana(mask,shape,aspect){
 if(!shape?.axis||shape.axis.length<12||!Number.isFinite(aspect)||aspect<=0||shape.elongation<2.8)return fail('compound-or-short-silhouette');
 const axis=shape.axis.filter((p,i)=>i>0&&i<shape.axis.length-1);
 if(axis.length<10||axis.some(p=>!inMask(mask,p)))return fail('centerline-outside-mask');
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
