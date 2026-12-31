import {recoverExclusive} from './observed-ownership.mjs';
import {surfaceMask} from '../../../src/engine.js';
import {maskGeometry} from '../../../src/xray.js';
import {registerBanana,registerSurface} from '../../../src/registration.js';
const dataset=await(await fetch('/input-predictions.json')).json(),results=[];
for(const r of dataset.results){
 const im=new Image();im.src='/source/'+r.id+'/input.jpg';await im.decode();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const g=canvas.getContext('2d',{willReadFrequently:true});
 const observation=p=>{const [x,y,w,h]=p.bbox,pad=p.class==='banana'?.13:0,x0=Math.max(0,x-w*pad),y0=Math.max(0,y-h*pad),x1=Math.min(r.width,x+w*(1+pad)),y1=Math.min(r.height,y+h*(1+pad));if(w<12||h<12||x1-x0<12||y1-y0<12||p.geometryAmbiguous)return null;
  g.drawImage(im,x0,y0,x1-x0,y1-y0,0,0,160,160);const pixels=g.getImageData(0,0,160,160).data,kind=p.class,surface=surfaceMask(pixels,160,160,kind),box=[x0,y0,x1-x0,y1-y0],aspect=box[2]/box[3],shape=maskGeometry(surface,aspect,[0,0,1,1],kind==='banana'?42:18),registration=kind==='banana'?registerBanana(surface,shape,aspect):registerSurface(surface,shape,aspect,kind);
  return {pixels,box,surface,kind,score:p.score,registration};
 };
 const t=performance.now(),obs=r.primary.map(observation),primary=r.primary.map((p,i)=>{
 if(p.registered||!obs[i])return p;
 const q=recoverExclusive(obs[i],obs.filter((x,j)=>i!==j&&x?.surface));if(!q)return p;const [x,y,w,h]=obs[i].box,fit=q.registration,polygon=(fit.kind==='radial'?fit.boundary:[...fit.points.map(p=>p.left),...fit.points.map(p=>p.right).reverse()]).map(([a,b])=>[(x+a*w)/r.width,(y+b*h)/r.height]);
 return {...p,registered:true,polygon,recovered:true,removedFraction:q.removedFraction,strongFraction:q.strongFraction};
 });
 results.push({...r,tileMs:performance.now()-t,candidate:{combined:primary}});console.log(r.id,primary.filter(p=>p.recovered).length);
}
window.result={ok:true,results};
