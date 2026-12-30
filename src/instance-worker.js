// Local research worker. Models are loaded only from this page's own loopback origin
// and only when their bytes match the lock file.
import lock from '../data/instance-model-lock.json';
import {InstanceRecognizer} from './instance-recognizer.mjs';
import {validateHeads,COCO_COUNT} from './instance-recognition.mjs';
import {detectorInput,cropInput,DETECTOR_SIDE as D,CROP_SIDE as C} from './instance-input.mjs';
let ready=null;
async function load(base){
 const url=new URL(base);if(url.origin!==self.location.origin||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local research only');
 const file=async name=>{const r=await fetch(new URL(name,url));if(!r.ok)throw Error('Model unavailable: '+name);const b=await r.arrayBuffer(),h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');if(h!==lock.files[name].sha256)throw Error('Model checksum mismatch: '+name);return b;};
 const ort=await import(/* @vite-ignore */ new URL('ort.wasm.min.mjs',url).href);ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;ort.env.wasm.wasmPaths=url.href;
 const [d,v,h]=await Promise.all(['detector.onnx','verifier.onnx','heads.json'].map(file)),heads=validateHeads(JSON.parse(new TextDecoder().decode(h)));
 const detector=await ort.InferenceSession.create(d,{executionProviders:['wasm']}),verifier=await ort.InferenceSession.create(v,{executionProviders:['wasm']});
 return new InstanceRecognizer({heads,
  async detect({pixels,width,height}){const o=await detector.run({images:new ort.Tensor('float32',detectorInput(pixels,width,height),[1,3,D,D])});return {logits:o.logits.data,boxes:o.boxes.data,embeddings:o.embeddings.data,queries:o.logits.data.length/COCO_COUNT,width:o.embeddings.dims[2]};},
  async verify({pixels,width,height},boxes){const out=[];for(let k=0;k<boxes.length;k+=4){const b=boxes.slice(k,k+4),o=await verifier.run({crops:new ort.Tensor('float32',cropInput(pixels,width,height,b),[b.length,3,C,C])}),n=o.features.dims[1];b.forEach((_,i)=>out.push(Array.from(o.features.data.slice(i*n,(i+1)*n))));}return out;}});
}
self.onmessage=async e=>{const {id,base,frame,budget,time,reset}=e.data;try{const r=await (ready??=load(base));if(reset)r.reset();const start=performance.now(),result=frame?await r.observe(frame,{budget,time}):{};self.postMessage({id,result:{...result,ms:performance.now()-start}});}catch(error){ready=null;self.postMessage({id,error:String(error?.message||error)});}};
