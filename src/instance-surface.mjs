// Observed surface and overlay registration for ONE accepted whole instance.
// The production colour surface and landmark fit always win when valid. Colour alone
// often fails on touching or unusually coloured fruit; only then the instance, its
// located neighbours and the background compete for the pixels along least-cost paths
// over the observed image gradient, so a boundary can settle only where the image
// shows one. No observed boundary, or inconsistent landmarks: no overlay.
import {surfaceMask} from './engine.js';
import {selectRoiSurface} from './roi-adapter.mjs';
import {boundaryEvidence} from './frontier-fusion.mjs';
import {maskGeometry} from './xray.js';
import {registerBanana,registerSurface} from './registration.js';
export const SURFACE_RULE=Object.freeze({gradient:1,minStrong:.12,context:.12});
const BACKGROUND=254;
export function surfaceBox(bbox,width,height,pad){const [x,y,w,h]=bbox,x0=Math.max(0,x-w*pad),y0=Math.max(0,y-h*pad),x1=Math.min(width,x+w*(1+pad)),y1=Math.min(height,y+h*(1+pad));return x1-x0<12||y1-y0<12?null:[x0,y0,x1-x0,y1-y0];}
export function fitSurface(mask,box,kind){const aspect=box[2]/box[3],shape=maskGeometry(mask,aspect,[0,0,1,1],kind==='banana'?42:18);return {shape,registration:kind==='banana'?registerBanana(mask,shape,aspect):registerSurface(mask,shape,aspect,kind)};}
// Owner per pixel: 0 = this instance, 1.. = neighbours, 254 = background, 255 = unreached.
export function observedOwnership(pixels,side,box,own,neighbours,{gradient}=SURFACE_RULE){
 const n=side*side,owner=new Uint8Array(n).fill(255),cost=new Float64Array(n).fill(Infinity),buckets=[],step=.25,boxes=[own,...neighbours];
 const push=(i,c)=>{(buckets[Math.floor(c/step)]??=[]).push(i);},norm=(b,x,y)=>Math.hypot((x-b[0]-b[2]/2)/(b[2]/2),(y-b[1]-b[3]/2)/(b[3]/2));
 for(let i=0;i<n;i++){const x=box[0]+(i%side+.5)/side*box[2],y=box[1]+(Math.floor(i/side)+.5)/side*box[3];let best=0,d=Infinity,second=Infinity;boxes.forEach((b,k)=>{const v=norm(b,x,y);if(v<d){second=d;d=v;best=k;}else if(v<second)second=v;});
  // Seeds are unambiguous: a clearly central core, or outside every located object.
  const outside=boxes.every(b=>x<b[0]||y<b[1]||x>b[0]+b[2]||y>b[1]+b[3]);
  const seed=d<.45&&second>d+.35?best:outside?BACKGROUND:-1;if(seed>=0){owner[i]=seed;cost[i]=0;push(i,0);}}
 const diff=(a,b)=>(Math.abs(pixels[4*a]-pixels[4*b])+Math.abs(pixels[4*a+1]-pixels[4*b+1])+Math.abs(pixels[4*a+2]-pixels[4*b+2]))/3;
 for(let q=0;q<buckets.length;q++){const list=buckets[q];if(!list)continue;for(let z=0;z<list.length;z++){const i=list[z];if(cost[i]<q*step-1e-9)continue;const x=i%side,y=(i-x)/side;
  for(const j of [x?i-1:-1,x+1<side?i+1:-1,y?i-side:-1,y+1<side?i+side:-1]){if(j<0)continue;const c=cost[i]+1+gradient*diff(i,j);if(c<cost[j]-1e-9){cost[j]=c;owner[j]=owner[i];push(j,c);}}}}
 return owner;
}
const touches=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
const withhold=reason=>({valid:false,reason,box:null,mask:null,shape:null,registration:null});
// `crop(box)` returns RGBA side*side pixels of that source rectangle of the same frame.
// `neighbours` are the boxes of every other located object, named or not.
export function registerInstance({crop,side,bbox,kind,width,height,neighbours=[]},rule=SURFACE_RULE){
 const box=surfaceBox(bbox,width,height,kind==='banana'?.13:0);if(!box)return withhold('too small');
 const pixels=crop(box),base=surfaceMask(pixels,side,side,kind);
 if(base){const fit=fitSurface(base,box,kind);if(fit.registration?.valid)return {valid:true,origin:'colour',box,pixels,mask:base,...fit};}
 const wide=surfaceBox(bbox,width,height,rule.context),near=neighbours.filter(b=>touches(b,wide)).slice(0,12),view=crop(wide),owner=observedOwnership(view,side,wide,bbox,near,rule);
 const mask=selectRoiSurface(Uint8Array.from(owner,v=>v===0?1:0),side,side,{minCoverage:.12,maxCoverage:.95,maxSecondaryRatio:.35});if(!mask)return withhold('no observed surface');
 const edge=boundaryEvidence(view,mask);if(!edge||edge.strongFraction<rule.minStrong)return withhold('no observed boundary');
 const fit=fitSurface(mask,wide,kind);return fit.registration?.valid?{valid:true,origin:'observed-boundary',box:wide,pixels:view,mask,...fit}:withhold('landmarks inconsistent');
}
