// Measures contours of followed items, and draws the section that belongs to a contour, away from the page's
// own thread (surface-fit.mjs, registration.js). It keeps the reference pictures, nothing of the camera.
import {fitItem,surfaceCondition} from './surface-fit.mjs';
import {warpReferenceJob} from './registration.js';
const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):null,ctx=canvas?.getContext('2d',{willReadFrequently:true})??null,references=new Map();
// The first measurements are slow until the code has been used: some on drawn discs, for nobody.
function practise(rounds){
 const side=112,bbox=[100,100,300,300];for(let n=0;n<rounds;n++){const pixels=new Uint8ClampedArray(side*side*4);for(let y=0;y<side;y++)for(let x=0;x<side;x++){const u=(x-56)/44,v=(y-56)/47,m=9*Math.sin(x/5+n)*Math.cos(y/6);pixels.set(u*u+v*v<1?[190+m,(n%2?45:130)+m,40+m,255]:[136,136,153,255],4*(y*side+x));}
  const item={class:n%2?'apple':'orange',bbox,manual:false,neighbours:[]},surface=fitItem({side,box:bbox,key:'',mode:'live',width:960,height:720,observedFrame:1,fitTime:0,previous:null,item,pixels,crop:()=>pixels});if(!surface.lost)surfaceCondition(surface,item.class);}
}
self.onmessage=({data:{id,jobs=[],picture,draws=[],reference,rounds=0}})=>{
 const start=performance.now();
 try{
  // Told once; from then on the page cuts the pixels out itself.
  if(picture&&!ctx){picture?.close?.();return self.postMessage({id,result:{unsupported:true}});}
  if(reference)references.set(reference.kind,reference.picture);
  const cut=(b,side)=>{canvas.width=canvas.height=side;ctx.drawImage(picture,...b,0,0,side,side);return ctx.getImageData(0,0,side,side).data;};
  practise(rounds);
  const fits=jobs.map(({crops,...job})=>{const pixels=c=>c.pixels??=cut(c.box,job.side),crop=b=>pixels(crops.find(c=>c.box.every((v,i)=>v===b[i]))),surface=fitItem({...job,pixels:pixels(crops[0]),box:crops[0].box,crop});return {surface,condition:surface.lost?null:surfaceCondition(surface,job.item.class)};});
  picture?.close?.();
  const drawn=draws.map(d=>{const work=references.has(d.kind)?warpReferenceJob(references.get(d.kind),d.fit,d.width,d.height,d.options):null;work?.step(Infinity);return work?.data??null;});
  self.postMessage({id,result:{fits,drawn,ms:performance.now()-start}},drawn.filter(Boolean).map(d=>d.buffer));
 }catch(e){self.postMessage({id,error:String(e?.message||e)});}
};
