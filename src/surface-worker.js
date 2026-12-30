// Measures contours of followed items away from the page's own thread (surface-fit.mjs). Keeps nothing.
import {fitItem,surfaceCondition} from './surface-fit.mjs';
self.onmessage=({data:{id,jobs}})=>{
 const start=performance.now();
 try{const result=jobs.map(({crops,...job})=>{const crop=b=>crops.find(c=>c.box.every((v,i)=>v===b[i])).pixels,surface=fitItem({...job,pixels:crops[0].pixels,box:crops[0].box,crop});return {surface,condition:surface.lost?null:surfaceCondition(surface,job.item.class)};});
  self.postMessage({id,result:{fits:result,ms:performance.now()-start}});
 }catch(e){self.postMessage({id,error:String(e?.message||e)});}
};
