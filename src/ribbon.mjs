// The middle line of one long fruit, along its own bend. Straightness says nothing about being one banana:
// an ordinary bent one is short along any straight line. What decides here is whether one ribbon explains
// the whole observed mask. Same result form as registerBanana, all of it from the current mask.
import {maskGeometry} from './xray.js';
import {registerBanana,registerSurface} from './registration.js';
export const RIBBON=Object.freeze({points:20,minLength:2.1,maxLength:12,explains:.86,maxWidth:1.75});
const fail=reason=>({valid:false,reason,points:[],anchors:{}});
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
// Walking distance inside the mask, in units of the crop's height.
function walk(mask,from,aspect){
 const {width:w,height:h,mask:m}=mask,sx=aspect/w,sy=1/h,sd=Math.hypot(sx,sy),d=new Float32Array(w*h).fill(Infinity),step=Math.min(sx,sy)/2,buckets=[];
 const push=(i,v)=>{if(v<d[i]-1e-7){d[i]=v;(buckets[Math.floor(v/step)]??=[]).push(i);}};for(const i of from)push(i,0);
 for(let q=0;q<buckets.length;q++){const b=buckets[q];if(!b)continue;for(let k=0;k<b.length;k++){const i=b[k],v=d[i];if(Math.floor(v/step)<q)continue;const x=i%w,y=(i-x)/w;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(!m[j])continue;push(j,v+(dx&&dy?sd:dx?sx:sy));}}}
 return d;
}
const farthest=d=>{let at=-1,far=-1;for(let i=0;i<d.length;i++)if(d[i]<Infinity&&d[i]>far){far=d[i];at=i;}return at;};
export function fitRibbon(mask,aspect,rule=RIBBON){
 if(!mask?.mask||mask.mask.length!==mask.width*mask.height||!Number.isFinite(aspect)||aspect<=0)return fail('no-mask');
 const {width:w,height:h,mask:m}=mask;let count=0,first=-1,near=Infinity;for(let i=0;i<m.length;i++)if(m[i]){count++;const e=Math.hypot(i%w-w/2,Math.floor(i/w)-h/2);if(e<near){near=e;first=i;}}if(count<60)return fail('insufficient-silhouette');
 const a=farthest(walk(mask,[first],aspect)),fromA=walk(mask,[a],aspect),b=farthest(fromA),total=fromA[b];if(!(total>0))return fail('insufficient-silhouette');const fromB=walk(mask,[b],aspect);
 // Bands across the fruit: equally far along it from both ends.
 const n=rule.points,bands=Array.from({length:n},()=>[0,0,0]),along=i=>fromA[i]/(fromA[i]+fromB[i]);let inside=0;
 for(let i=0;i<m.length;i++){if(!m[i]||!(fromA[i]<Infinity))continue;inside++;const c=bands[Math.min(n-1,Math.floor(along(i)*n))];c[0]+=(i%w+.5)/w;c[1]+=(Math.floor(i/w)+.5)/h;c[2]++;}
 if(inside<count*.9||bands.some(c=>c[2]<1))return fail('compound-or-short-silhouette');
 let line=bands.map(c=>[c[0]/c[2],c[1]/c[2]]);line=line.map((p,i)=>i&&i<n-1?[(line[i-1][0]+2*p[0]+line[i+1][0])/4,(line[i-1][1]+2*p[1]+line[i+1][1])/4]:p);
 const P=p=>[p[0]*aspect,p[1]],dist=(p,q)=>Math.hypot((p[0]-q[0])*aspect,p[1]-q[1]),at=p=>{const x=Math.floor(p[0]*w),y=Math.floor(p[1]*h);return x>=0&&y>=0&&x<w&&y<h&&!!m[y*w+x];};
 if(line.slice(1,-1).some(p=>!at(p)))return fail('centerline-outside-mask');
 const step=.4/Math.max(w,h),points=[];
 for(let i=0;i<n;i++){
  const p=P(line[Math.max(0,i-1)]),q=P(line[Math.min(n-1,i+1)]),d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<.003)return fail('degenerate-orientation');
  const nx=-(q[1]-p[1])/d,ny=(q[0]-p[0])/d,ray=s=>{let hit=line[i];for(let t=step;t<=1.5;t+=step){const r=[line[i][0]+s*nx*t/aspect,line[i][1]+s*ny*t];if(!at(r))break;hit=r;}return hit;};
  const left=ray(-1),right=ray(1);points.push({center:line[i],left,right,width:dist(left,right)});
 }
 let length=0;for(let i=1;i<n;i++)length+=dist(line[i],line[i-1]);length*=n/(n-1);
 const middle=points.slice(3,-3).map(p=>p.width).sort((p,q)=>p-q),median=middle[middle.length>>1];
 if(length<.1||median<.012||length/median<rule.minLength||length/median>rule.maxLength)return fail('compound-or-short-silhouette');
 if(middle.at(-1)>median*rule.maxWidth)return fail('width-inconsistent-with-single-fruit');
 const explained=ribbonScore(points,mask);if(explained<rule.explains)return fail('not-one-ribbon');
 const mid=points[n>>1],pulp=points[Math.floor(n*.35)],skin=points[Math.floor(n*.68)];
 // Decided on 20 points; drawn, and moved between two measurements, with the straight pieces between them cut in two.
 const fine=points.flatMap((p,i)=>i?[Object.fromEntries(['center','left','right'].map(k=>[k,lerp(points[i-1][k],p[k],.5)]).concat([['width',(points[i-1].width+p.width)/2]])),p]:[p]);
 return {valid:true,points:fine,length,aspect,explained,anchors:{center:mid.center,whole:mid.center,edge:skin.left,pulp:lerp(pulp.center,pulp.right,.32),vascular:points[Math.floor(n*.48)].center},endpoints:[points[0].center,points.at(-1).center]};
}
// Overlap of the drawn ribbon and the observed mask.
export function ribbonScore(points,{width:w,height:h,mask}){
 const poly=[...points.map(p=>p.left),...points.map(p=>p.right).reverse()];let hit=0,drawn=0,seen=0;for(const v of mask)seen+=!!v;
 for(let y=0;y<h;y++){const yy=(y+.5)/h,xs=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0]);}xs.sort((a,b)=>a-b);
  for(let i=0;i+1<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i]*w-.5));x<Math.min(w,Math.ceil(xs[i+1]*w-.5));x++){drawn++;hit+=!!mask[y*w+x];}}
 return drawn+seen-hit?hit/(drawn+seen-hit):0;
}
// The one place where an observed mask becomes a shape and a fit, for the page, its workers and the mirror alike.
// A straight banana keeps the fit it always had. A bent one is followed along its bend, but only on an outline
// that tells fruit from skin: on a mask by colour alone this was measured to add more wrong outlines than good ones.
export function fitMask(mask,box,kind,{bend=false}={}){
 const aspect=box[2]/box[3],banana=kind==='banana',shape=maskGeometry(mask,aspect,[0,0,1,1],banana?42:18);if(!banana)return {shape,registration:registerSurface(mask,shape,aspect,kind)};
 const straight=registerBanana(mask,shape,aspect);if(straight.valid||!mask||!bend)return {shape,registration:straight};
 const bent=fitRibbon(mask,aspect);return {shape,registration:bent.valid?bent:straight};
}
