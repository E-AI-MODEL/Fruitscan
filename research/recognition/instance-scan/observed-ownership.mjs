import {selectRoiSurface} from '../../../src/roi-adapter.mjs';
import {boundaryEvidence} from '../../../src/frontier-fusion.mjs';
import {maskGeometry} from '../../../src/xray.js';
import {registerBanana,registerSurface} from '../../../src/registration.js';
const inside=(q,x,y)=>x>=q.box[0]&&y>=q.box[1]&&x<q.box[0]+q.box[2]&&y<q.box[1]+q.box[3];
const finiteBox=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
function present(q,x,y){if(!inside(q,x,y))return false;const {width:w,height:h,mask}=q.surface;return !!mask[Math.min(h-1,Math.floor((y-q.box[1])/q.box[3]*h))*w+Math.min(w-1,Math.floor((x-q.box[0])/q.box[2]*w))];}
// Current observed ownership only. Other valid objects can exclude their own
// pixels from an otherwise withheld registration. Never invent a boundary via
// nearest-centre assignment, never remove a valid baseline registration.
export function recoverExclusive(current,neighbours){
 const {surface,box,pixels,kind,score}=current;
 if(current.registration?.valid||score<.65||!surface||!finiteBox(box)||pixels?.length!==surface.width*surface.height*4)return null;
 const n=neighbours.filter(q=>q.registration?.valid&&q.score>=.65&&finiteBox(q.box)&&q.surface?.mask?.length===q.surface.width*q.surface.height&&q.box[0]<box[0]+box[2]&&q.box[0]+q.box[2]>box[0]&&q.box[1]<box[1]+box[3]&&q.box[1]+q.box[3]>box[1]);
 if(!n.length)return null;
 const w=surface.width,h=surface.height,bin=new Uint8Array(surface.mask),removed=new Uint8Array(w*h);let count=0,taken=0;
 for(let i=0;i<bin.length;i++){if(!bin[i])continue;count++;const x=box[0]+((i%w)+.5)/w*box[2],y=box[1]+(Math.floor(i/w)+.5)/h*box[3];if(n.some(q=>present(q,x,y))){bin[i]=0;removed[i]=1;taken++;}}
 if(!count||taken/count<.05||taken/count>.40)return null;
 const candidate=selectRoiSurface(bin,w,h,{minCoverage:.10,maxCoverage:.95,maxSecondaryRatio:.30});if(!candidate)return null;
 // New exclusion boundary needs observed contrast; avoid a synthetic shape
 // from the geometric overlap of similarly coloured touching fruit alone.
 let strong=0,edgeCount=0;for(let i=0;i<bin.length;i++){if(!candidate.mask[i])continue;
  const x=i%w,y=Math.floor(i/w);for(const j of [x?i-1:-1,x+1<w?i+1:-1,y?i-w:-1,y+1<h?i+w:-1])if(j>=0&&removed[j]){edgeCount++;let d=0;for(let c=0;c<3;c++)d+=Math.abs(pixels[4*i+c]-pixels[4*j+c]);if(d/3>=12)strong++;}}
 if(edgeCount<16||strong/edgeCount<.25)return null;
 const edge=boundaryEvidence(pixels,candidate);if(!edge||edge.strongFraction<.25)return null;
 const aspect=box[2]/box[3],shape=maskGeometry(candidate,aspect,[0,0,1,1],kind==='banana'?42:18),registration=kind==='banana'?registerBanana(candidate,shape,aspect):registerSurface(candidate,shape,aspect,kind);
 return registration?.valid?{surface:candidate,registration,removedFraction:taken/count,strongFraction:strong/edgeCount}:null;
}
