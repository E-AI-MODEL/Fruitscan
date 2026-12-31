// Searches one picture for a barcode, away from the page's own thread. Nothing is kept or sent anywhere.
import {decodeBars} from './barcode-decode.mjs';
self.onmessage=({data:{id,data,width,height}})=>{
 const start=performance.now();try{const pixels={data:new Uint8ClampedArray(data),width,height},result=decodeBars({width,height,getContext:()=>({getImageData:()=>pixels})});self.postMessage({id,result,ms:performance.now()-start});}
 catch(e){self.postMessage({id,error:String(e?.message||e)});}
};
