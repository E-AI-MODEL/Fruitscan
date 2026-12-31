import fs from 'node:fs';import {resample} from '/home/user/Fruitscan/src/instance-input.mjs';
const W='/tmp/claude-0/s/040202525778/scratchpad/ct/';let last=null;
export function photo(r){if(last?.id!==r.id){const b=fs.readFileSync(W+'raw/'+r.id+'.rgb'),n=r.w*r.h,p=new Uint8ClampedArray(n*4);for(let i=0;i<n;i++){p[4*i]=b[3*i];p[4*i+1]=b[3*i+1];p[4*i+2]=b[3*i+2];p[4*i+3]=255;}last={id:r.id,p};}return last.p;}
export const crop=(p,w,h,box,S)=>{const u=resample(p,w,h,box,S,S),n=S*S,o=new Uint8ClampedArray(n*4);for(let i=0;i<n;i++){o[4*i]=u[i];o[4*i+1]=u[n+i];o[4*i+2]=u[2*n+i];o[4*i+3]=255;}return o;};
export const truth=r=>fs.readFileSync(W+'raw/'+r.mask+'.m');
// Outline of a fit against the hand-made mask, in photo pixels.
export function outlineScore(fit,box,T,w,h){const poly=(fit.kind==='radial'?fit.boundary:[...fit.points.map(p=>p.left),...fit.points.map(p=>p.right).reverse()]).map(p=>[box[0]+p[0]*box[2],box[1]+p[1]*box[3]]);let hit=0,paint=0,all=0;for(const v of T)all+=v;
 for(let y=0;y<h;y++){const yy=y+.5,xs=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0]);}xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i]-.5));x<Math.min(w,Math.ceil(xs[i+1]-.5));x++){paint++;hit+=T[y*w+x];}}
 return hit/(paint+all-hit||1);}
export function maskScore(m,box,T,w,h){const S=m.width;let hit=0,a=0,b=0;for(let y=0;y<S;y++)for(let x=0;x<S;x++){const X=Math.min(w-1,Math.max(0,Math.floor(box[0]+(x+.5)/S*box[2]))),Y=Math.min(h-1,Math.max(0,Math.floor(box[1]+(y+.5)/S*box[3]))),t=T[Y*w+X],q=!!m.mask[y*S+x];hit+=t&&q;a+=q;b+=t;}return hit/(a+b-hit||1);}
