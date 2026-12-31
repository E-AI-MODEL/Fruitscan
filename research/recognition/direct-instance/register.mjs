/** Research adapter: a direct instance's own predicted pixels into the unchanged
 * Anatomiespiegel-derived Fruitscan registration. No source truth enters the fit. */
import {selectRoiSurface} from '../../../src/roi-adapter.mjs';
import {maskGeometry} from '../../../src/xray.js';
import {registerBanana,registerSurface} from '../../../src/registration.js';
const G=48,N=160;
function polygon(f){return f?.valid?(f.kind==='radial'?f.boundary:[...f.points.map(x=>x.left),...f.points.map(x=>x.right).reverse()]):null}
export function registerPrediction(p,frame){
 if(!p?.name||!Array.isArray(p?.pixels)||!p.pixels.length)return null;
 const [x0,y0,x1,y1]=[Math.max(p.raw[0],frame.x/4),Math.max(p.raw[1],frame.y/4),Math.min(p.raw[2],(frame.x+frame.w)/4),Math.min(p.raw[3],(frame.y+frame.h)/4)],w=x1-x0,h=y1-y0;
 if(!(w>0&&h>0))return null;
 const own=new Set(p.pixels),binary=new Uint8Array(N*N);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const gx=Math.max(0,Math.min(G-1,Math.floor(x0+(x+.5)/N*w))),gy=Math.max(0,Math.min(G-1,Math.floor(y0+(y+.5)/N*h)));binary[y*N+x]=own.has(gy*G+gx)?1:0}
 const mask=selectRoiSurface(binary,N,N);if(!mask)return null;
 const ratio=w/h,shape=maskGeometry(mask,ratio,[0,0,1,1],p.name==='banana'?42:18);
 if(!shape)return null;
 const fit=p.name==='banana'?registerBanana(mask,shape,ratio):registerSurface(mask,shape,ratio,p.name),poly=polygon(fit);if(!poly)return null;
 const transformed=poly.map(q=>[x0+q[0]*w,y0+q[1]*h]);const pixels=[];
 for(let y=0;y<G;y++){const yy=y+.5,xs=[];for(let i=0,j=transformed.length-1;i<transformed.length;j=i++){const a=transformed[i],b=transformed[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0])}xs.sort((a,b)=>a-b);for(let q=0;q<xs.length-1;q+=2)for(let x=Math.max(0,Math.ceil(xs[q]-.5));x<Math.min(G,Math.ceil(xs[q+1]-.5));x++)pixels.push(y*G+x)}
 return {valid:true,pixels,coverage:mask.coverage,kind:fit.kind,polygon:transformed};
}
