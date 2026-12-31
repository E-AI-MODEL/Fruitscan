// Same messages as the concurrent mirror's detector worker: {id,url} gets it ready, {id,url,frame} names what is in a
// picture, {id,url,frame,barcode} reads a barcode. `url` is the directory with the files of data/produce-model-lock.json.
// One CPU thread, never the graphics card: that belongs to the anatomy.
import {openModel} from './ort-model.mjs';
import {produceInput,producePredictions} from './produce-detector.mjs';
import {decodeBars} from './barcode-decode.mjs';
// What it sees with little certainty is not a name; it can tell whether the other detector is right (detector-pair.mjs).
const LEAST=.2;let ready=null;
async function load(url){
 const model=await openModel(url,'produce.onnx');
 const run=async frame=>{const {data,dims}=produceInput(frame),o=await model.run({images:new model.Tensor('float32',data,dims)});return producePredictions(o.logits.data,o.boxes.data,frame.width,frame.height,{least:LEAST});};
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
