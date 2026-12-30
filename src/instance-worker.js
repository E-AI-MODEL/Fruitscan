// Local research worker. Models are loaded only from this page's own loopback origin
// and only when their bytes match the lock file.
import lock from '../data/instance-model-lock.json';
import {InstanceRecognizer} from './instance-recognizer.mjs';
import {validateHeads,COCO_COUNT} from './instance-recognition.mjs';
import {chooseSession} from './backend-choice.mjs';
import {detectorInput,cropInput,DETECTOR_SIDE as D,CROP_SIDE as C} from './instance-input.mjs';
let ready=null;
async function load(base){
 const url=new URL(base),forced=url.searchParams.get('backend');url.search='';if(url.origin!==self.location.origin||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local research only');
 const file=async name=>{const r=await fetch(new URL(name,url));if(!r.ok)throw Error('Model unavailable: '+name);const b=await r.arrayBuffer(),h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');if(h!==lock.files[name].sha256)throw Error('Model checksum mismatch: '+name);return b;};
 const [d,v,h]=await Promise.all(['detector.onnx','verifier.onnx','heads.json'].map(file)),heads=validateHeads(JSON.parse(new TextDecoder().decode(h)));
 // GPU first, one fallback to the CPU, as Anatomiespiegel starts its trackers.
 const adapter=forced==='wasm'?null:await navigator.gpu?.requestAdapter().catch(()=>null),gpu=!!adapter&&(forced==='webgpu'||!(adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.architecture+' '+adapter.info?.description)));
 const ort=await import(/* @vite-ignore */ new URL(gpu?'ort.webgpu.min.mjs':'ort.wasm.min.mjs',url).href);ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;ort.env.wasm.wasmPaths=url.href;
 const open=(bytes,feeds,unordered)=>chooseSession(provider=>ort.InferenceSession.create(bytes.slice(0),{executionProviders:[provider]}),feeds,gpu?['webgpu','wasm']:['wasm'],{unordered});
 const probe=side=>new ort.Tensor('float32',Float32Array.from({length:3*side*side},(_,i)=>.5+.5*Math.sin(i*.013+(i%977)*.11)),[1,3,side,side]);
 const detector=await open(d,{images:probe(D)},true),verifier=await open(v,{crops:probe(C)},false);
 return Object.assign(new InstanceRecognizer({heads,
  async detect({pixels,width,height}){const o=await detector.session.run({images:new ort.Tensor('float32',detectorInput(pixels,width,height),[1,3,D,D])});return {logits:o.logits.data,boxes:o.boxes.data,embeddings:o.embeddings.data,queries:o.logits.data.length/COCO_COUNT,width:o.embeddings.dims[2]};},
  async verify({pixels,width,height},boxes){const out=[];for(let k=0;k<boxes.length;k+=4){const b=boxes.slice(k,k+4),o=await verifier.session.run({crops:new ort.Tensor('float32',cropInput(pixels,width,height,b),[b.length,3,C,C])}),n=o.features.dims[1];b.forEach((_,i)=>out.push(Array.from(o.features.data.slice(i*n,(i+1)*n))));}return out;}}),{backend:{detector:detector.backend,verifier:verifier.backend}});
}
self.onmessage=async e=>{const {id,base,frame,budget,time,live,reset}=e.data;try{const r=await (ready??=load(base));if(reset)r.reset();const start=performance.now(),result=frame?await r.observe(frame,{budget,time,live}):{};self.postMessage({id,result:{...result,backend:r.backend,ms:performance.now()-start}});}catch(error){ready=null;self.postMessage({id,error:String(error?.message||error)});}};
