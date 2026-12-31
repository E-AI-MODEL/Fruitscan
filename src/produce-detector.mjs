// Apple, banana, orange and carrot by D-FINE-N (COCO only, Apache-2.0) on the whole camera picture at once.
// Pure calculation; the worker beside it runs the model. The answer has the form and the score scale of the
// shipped detector, so a tracker that admits a name from .58 needs no other number.
import {resample} from './instance-input.mjs';
export const CLASSES=['apple','banana','orange','carrot'];
// In the shape of the camera, not squashed to a square: half the work for nearly the same answers.
export const LONG=512,SHORT=384;
// From here on this model made no more wrong names than the shipped one from .58 on the development photos.
// Chosen there by that rule, before the test photos were looked at.
export const ADMIT=.72,SHIPPED_ADMIT=.58,SHIPPED_LEAST=.5,SAME_PLACE=.6;
export const inputShape=(width,height)=>height>width?[LONG,SHORT]:[SHORT,LONG];
export function produceInput({pixels,width,height}){
 const [h,w]=inputShape(width,height),u=resample(pixels,width,height,[0,0,width,height],w,h),data=new Float32Array(u.length);
 for(let i=0;i<u.length;i++)data[i]=u[i]/255;return {data,dims:[1,3,h,w]};
}
// Two straight pieces that meet where a name is admitted. The order of the scores stays as it was.
export const shippedScale=s=>s<ADMIT?s*SHIPPED_ADMIT/ADMIT:SHIPPED_ADMIT+(s-ADMIT)*(1-SHIPPED_ADMIT)/(1-ADMIT);
const overlap=(a,b)=>{const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);if(w<=0||h<=0)return 0;const i=w*h;return i/(a[2]*a[3]+b[2]*b[3]-i);};
export function producePredictions(logits,boxes,width,height,{least=SHIPPED_LEAST,most=40}={}){
 const n=boxes.length/4,k=CLASSES.length,all=[];if(!Number.isInteger(n)||logits.length!==n*k)throw TypeError('Invalid model output');
 for(let i=0;i<n;i++)for(let c=0;c<k;c++){
  const score=shippedScale(1/(1+Math.exp(-logits[i*k+c])));if(!(score>=least))continue;
  const [x,y,w,h]=boxes.slice(i*4,i*4+4),l=Math.max(0,x-w/2),t=Math.max(0,y-h/2),r=Math.min(1,x+w/2),b=Math.min(1,y+h/2);
  if(r>l&&b>t)all.push({class:CLASSES[c],score,bbox:[l*width,t*height,(r-l)*width,(b-t)*height]});
 }
 // One thing, one name: also when two of the four names fit the same place.
 const out=[];for(const p of all.sort((a,b)=>b.score-a.score))if(out.length<most&&out.every(q=>overlap(p.bbox,q.bbox)<SAME_PLACE))out.push(p);return out;
}
