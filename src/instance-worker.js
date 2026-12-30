// Local research worker. Models are loaded only from this page's own loopback origin
// and only when their bytes match the lock file.
import lock from '../data/instance-model-lock-3.json';
import {InstanceRecognizer} from './instance-recognizer.mjs';
import {validateHeads,COCO_COUNT} from './instance-recognition.mjs';
import {loadLocked} from './model-files.mjs';
import {chooseSession} from './backend-choice.mjs';
import {detectorInput,cropInput,DETECTOR_SIDE as D,CROP_SIDE as C} from './instance-input.mjs';
let ready=null;
async function load(base){
 const url=new URL(base),forced=url.searchParams.get('backend');url.search='';if(url.origin!==self.location.origin||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local research only');
 const [d,v,h]=await loadLocked(url,lock.files,['detector.onnx','verifier.onnx','heads.json']),heads=validateHeads(JSON.parse(new TextDecoder().decode(h)));
 // GPU first, one fallback to the CPU, as Anatomiespiegel starts its trackers.
 const adapter=forced==='wasm'?null:await navigator.gpu?.requestAdapter().catch(()=>null),gpu=!!adapter&&(forced==='webgpu'||!(adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.architecture+' '+adapter.info?.description)));
 const ort=await import(/* @vite-ignore */ new URL(gpu?'ort.webgpu.min.mjs':'ort.wasm.min.mjs',url).href);ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;ort.env.wasm.wasmPaths=url.href;
 const open=(bytes,feeds,providers)=>chooseSession(provider=>ort.InferenceSession.create(bytes.slice(0),{executionProviders:[provider]}),feeds,providers);
 // The detector stays on the CPU, also when a GPU is asked for: no real GPU has yet been shown to
 // return its boxes, scores and embeddings as the same rows (DETECTOR_PARITY in backend-choice.mjs).
 // The verifier probe is as large as one live call: four crops, each colour plane at its own level,
 // so a GPU that returns the features of another crop is seen.
 const probe=new ort.Tensor('float32',Float32Array.from({length:12*C*C},(_,i)=>.1+.8*(Math.floor(i/C/C)*5%12)/11+.1*Math.sin(i*.013+(i%977)*.11)),[4,3,C,C]);
 const detector=await open(d,null,['wasm']),verifier=await open(v,{crops:probe},gpu?['webgpu','wasm']:['wasm']);
 return Object.assign(new InstanceRecognizer({heads,
  async detect({pixels,width,height}){const o=await detector.session.run({images:new ort.Tensor('float32',detectorInput(pixels,width,height),[1,3,D,D])});return {logits:o.logits.data,boxes:o.boxes.data,embeddings:o.embeddings.data,queries:o.logits.data.length/COCO_COUNT,width:o.embeddings.dims[2]};},
  async verify({pixels,width,height},boxes){const out=[];for(let k=0;k<boxes.length;k+=4){const b=boxes.slice(k,k+4),o=await verifier.session.run({crops:new ort.Tensor('float32',cropInput(pixels,width,height,b),[b.length,3,C,C])}),n=o.features.dims[1];b.forEach((_,i)=>out.push(Array.from(o.features.data.slice(i*n,(i+1)*n))));}return out;}}),{backend:{detector:detector.backend,verifier:verifier.backend}});
}
self.onmessage=async e=>{const {id,base,frame,budget,time,live,reset}=e.data;try{const r=await (ready??=load(base));if(reset)r.reset();const start=performance.now(),result=frame?await r.observe(frame,{budget,time,live}):{};self.postMessage({id,result:{...result,backend:r.backend,ms:performance.now()-start}});}catch(error){ready=null;self.postMessage({id,error:String(error?.message||error)});}};
