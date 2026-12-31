// Same messages as the concurrent mirror's detector worker: {id,url} gets it ready, {id,url,frame} names what is in a
// picture, {id,url,frame,barcode} reads a barcode. `url` is the directory with the files of data/produce-model-lock.json.
// One CPU thread, never the graphics card: that belongs to the anatomy.
import lock from '../data/produce-model-lock.json';
import {loadLocked} from './model-files.mjs';
import {produceInput,producePredictions} from './produce-detector.mjs';
import {decodeBars} from './barcode-decode.mjs';
let ready=null;
// A store of its own: loadLocked clears what it does not know.
const storage=globalThis.caches&&{open:()=>caches.open('eai-produce-model')};
async function load(url){
 const base=new URL(url);if(base.origin!==self.location.origin)throw Error('Model origin');
 const names=Object.keys(lock.files),[model,,wasm]=await loadLocked(base,lock.files,names,{storage});
 const ort=await import(/* @vite-ignore */ new URL(names[1],base).href);ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=base.href;ort.env.wasm.wasmBinary=wasm;
 const session=await ort.InferenceSession.create(model,{executionProviders:['wasm']});
 const run=async frame=>{const {data,dims}=produceInput(frame),o=await session.run({images:new ort.Tensor('float32',data,dims)});return producePredictions(o.logits.data,o.boxes.data,frame.width,frame.height);};
 // The first run is the slow one. It belongs to getting ready, not to the first picture.
 await run({pixels:new Uint8ClampedArray(64*48*4).fill(114),width:64,height:48});return run;
}
self.onmessage=async({data:{id,url,frame,barcode}})=>{try{
 const start=performance.now();
 if(frame&&(frame.pixels?.length!==frame.width*frame.height*4||frame.width*frame.height>640*640))throw Error('Invalid frame');
 if(frame&&barcode){const {pixels,width,height}=frame;let result=null;try{result=decodeBars({width,height,getContext:()=>({getImageData:()=>({data:pixels,width,height})})});}catch{}self.postMessage({id,result:{barcode:result,ms:performance.now()-start}});return;}
 const run=await (ready??=load(url));
 self.postMessage({id,result:frame?{predictions:await run(frame),ms:performance.now()-start,backend:'wasm'}:{backend:'wasm'}});
}catch(error){if(!frame)ready=null;self.postMessage({id,error:String(error?.message||error)});}};
