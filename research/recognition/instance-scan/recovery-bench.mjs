import {recoverInitial} from './initial-recovery.mjs';
import {confirmAdditional} from './instance-proposals.mjs';
const dataset=await(await fetch('/input-predictions.json')).json(),results=[];
for(const r of dataset.results){
 const im=new Image();im.src='/source/'+r.id+'/input.jpg';await im.decode();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const g=canvas.getContext('2d',{willReadFrequently:true});
 const recover=p=>{if(p.registered||p.geometryAmbiguous)return p;const [x,y,w,h]=p.bbox,pad=p.class==='banana'?.13:0,x0=Math.max(0,x-w*pad),y0=Math.max(0,y-h*pad),x1=Math.min(r.width,x+w*(1+pad)),y1=Math.min(r.height,y+h*(1+pad));if(w<12||h<12||x1-x0<12||y1-y0<12)return p;
  g.drawImage(im,x0,y0,x1-x0,y1-y0,0,0,160,160);const t=performance.now(),a=recoverInitial(g.getImageData(0,0,160,160).data,p.class,(x1-x0)/(y1-y0),p.score),ms=performance.now()-t;
  if(!a)return {...p,recoveryMs:ms};const fit=a.registration,polygon=(fit.kind==='radial'?fit.boundary:[...fit.points.map(p=>p.left),...fit.points.map(p=>p.right).reverse()]).map(([a,b])=>[(x0+a*(x1-x0))/r.width,(y0+b*(y1-y0))/r.height]);return {...p,registered:true,polygon,recovered:true,recoveryMs:ms,agreement:a.agreement};
 };
 const t=performance.now(),primary=r.primary.map(recover),tiles=r.tiles.map(recover),ms=performance.now()-t;
 results.push({...r,primaryOriginal:r.primary,primary,tiles,baseMs:r.baseMs+primary.reduce((s,p)=>s+(p.recoveryMs||0),0),tileMs:r.tileMs+tiles.reduce((s,p)=>s+(p.recoveryMs||0),0),candidate:confirmAdditional(primary,tiles),recoveryMsAll:ms});console.log(r.id,primary.filter(p=>p.recovered).length,tiles.filter(p=>p.recovered).length,Math.round(ms));
}
window.result={ok:true,results};
