// The production COCO model, separately scheduled from anatomy's WebGL and
// MediaPipe calls. CPU fallback stays in the worker; never block the UI thread.
import * as tf from '@tensorflow/tfjs';
import * as coco from '@tensorflow-models/coco-ssd';
import {setWasmPaths,setThreadsCount} from '@tensorflow/tfjs-backend-wasm';
import wasm from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import simd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import threaded from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url';
import {decodeBars} from './barcode-decode.mjs';
let ready=null;
async function load(url){
 const u=new URL(url);if(u.origin!==self.location.origin)throw Error('Model origin');
 // SIMD on one CPU thread; do not compete for the anatomy renderer's GPU.
 setThreadsCount(1);setWasmPaths({'tfjs-backend-wasm.wasm':wasm,'tfjs-backend-wasm-simd.wasm':simd,'tfjs-backend-wasm-threaded-simd.wasm':threaded});
 try{if(!await tf.setBackend('wasm'))throw Error('WASM unavailable');await tf.ready();}catch{await tf.setBackend('cpu');await tf.ready();}
 const open=()=>coco.load({base:'lite_mobilenet_v2',modelUrl:tf.io.browserHTTPRequest(u.href,{requestInit:{cache:'force-cache'}})});
 try{return await open();}catch(e){if(tf.getBackend()==='cpu')throw e;await tf.setBackend('cpu');await tf.ready();return open();}
}
self.onmessage=async({data:{id,url,frame,barcode}})=>{try{
 if(!frame){await (ready??=load(url));self.postMessage({id,result:{backend:tf.getBackend()}});return;}
 const {pixels,width,height}=frame,start=performance.now();
 if(pixels.length!==width*height*4||width<1||height<1||width*height>640*640)throw Error('Invalid frame');
 if(barcode){let result=null;try{result=decodeBars({width,height,getContext:()=>({getImageData:()=>({data:pixels,width,height})})});}catch{}self.postMessage({id,result:{barcode:result,ms:performance.now()-start}});return;}
 const m=await (ready??=load(url)),rgb=new Uint8Array(width*height*3);for(let i=0,k=0;i<pixels.length;i+=4,k+=3){rgb[k]=pixels[i];rgb[k+1]=pixels[i+1];rgb[k+2]=pixels[i+2];}
 const tensor=tf.tensor3d(rgb,[height,width,3],'int32');let predictions;try{predictions=await m.detect(tensor,40,.50);}finally{tensor.dispose();}
 self.postMessage({id,result:{predictions,ms:performance.now()-start,backend:tf.getBackend()}});
 }catch(e){self.postMessage({id,error:String(e?.message||e)});}};
