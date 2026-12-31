import {surfaceMask,track} from '../../../src/engine.js';
import {maskGeometry} from '../../../src/xray.js';
import {registerBanana,registerSurface} from '../../../src/registration.js';
import {windows,unproject,kinds,confirmAdditional} from './instance-proposals.mjs';
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const img=async src=>{let im=new Image();im.src=src;await im.decode();return im};
function fit(source,p){
 const [x,y,w,h]=p.bbox,iw=source.naturalWidth,ih=source.naturalHeight,pad=p.class==='banana'?.13:0;
 const x0=Math.max(0,x-w*pad),y0=Math.max(0,y-h*pad),x1=Math.min(iw,x+w*(1+pad)),y1=Math.min(ih,y+h*(1+pad));
 if(w<12||h<12||x1-x0<12||y1-y0<12||p.geometryAmbiguous)return {...p,registered:false,reason:'ambiguous-or-small'};
 const crop=canvas(160,160),ctx=crop.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,x0,y0,x1-x0,y1-y0,0,0,160,160);
 const mask=surfaceMask(ctx.getImageData(0,0,160,160).data,160,160,p.class),ratio=(x1-x0)/(y1-y0),shape=maskGeometry(mask,ratio,[0,0,1,1],p.class==='banana'?42:18);
 const r=p.class==='banana'?registerBanana(mask,shape,ratio):registerSurface(mask,shape,ratio,p.class);
 const poly=r?.valid?(r.kind==='radial'?r.boundary:[...r.points.map(p=>p.left),...r.points.map(p=>p.right).reverse()]).map(([a,b])=>[(x0+a*(x1-x0))/iw,(y0+b*(y1-y0))/ih]):[];
 return {...p,registered:!!r?.valid,reason:r?.reason??null,polygon:poly};
}
try{
 await tf.ready();const model=await cocoSsd.load({base:'lite_mobilenet_v2',modelUrl:'/model/model.json'});const cases=await(await fetch('/cases.json')).json();
 const results=[];window.results=results;for(const c of cases){
  const source=await img(c.photo),w=source.naturalWidth,h=source.naturalHeight;
  const run=async(win,mode)=>{const [x,y,cw,ch]=win,k=Math.min(1,640/Math.max(cw,ch)),d=canvas(Math.round(cw*k),Math.round(ch*k));d.getContext('2d').drawImage(source,x,y,cw,ch,0,0,d.width,d.height);let t=performance.now();const sub=await model.detect(d,20,.50),ms=performance.now()-t;let predictions;
   if(mode==='central')predictions=sub.filter(p=>p.bbox[0]>2&&p.bbox[1]>2&&p.bbox[0]+p.bbox[2]<d.width-2&&p.bbox[1]+p.bbox[3]<d.height-2).map(p=>({...p,bbox:[x+p.bbox[0]*cw/d.width,y+p.bbox[1]*ch/d.height,p.bbox[2]*cw/d.width,p.bbox[3]*ch/d.height]}));
   else if(mode==='full')predictions=sub.map(p=>({...p,bbox:p.bbox.map((n,i)=>n*(i%2===0?w/d.width:h/d.height))}));
   else predictions=sub.map(p=>unproject(p,win,[d.width,d.height],w,h)).filter(Boolean);
   return {predictions:predictions.filter(x=>kinds.has(x.class)&&x.score>=.58),ms};
  };
  let full=await run([0,0,w,h],'full'),baseMs=full.ms,raw=full.predictions;
  if(!raw.length&&Math.max(w,h)>=420){const cw=w*.68,ch=h*.68,crop=await run([(w-cw)/2,(h-ch)/2,cw,ch],'central');baseMs+=crop.ms;raw=crop.predictions;}
  const primary=track([],raw,performance.now()).map(p=>fit(source,p));
  const tiles=[];let tileMs=0;for(const win of windows(w,h)){const d=await run(win,'tile');tileMs+=d.ms;tiles.push(...d.predictions.map(p=>fit(source,p)));}
  const candidate=confirmAdditional(primary,tiles);
  results.push({id:c.id,split:c.split,mode:c.mode,width:w,height:h,baseMs,tileMs,primary,tiles,candidate});document.querySelector('#status').textContent=results.length+' / '+cases.length;console.log('done',c.id,primary.length,candidate.added.length,Math.round(baseMs),Math.round(tileMs));
 }
 window.result={ok:true,backend:tf.getBackend(),results};
}catch(e){window.result={ok:false,error:String(e),stack:e.stack};}
