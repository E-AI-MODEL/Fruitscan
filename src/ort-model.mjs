// One locked model on one CPU thread, for the workers of the product engine. The graphics card stays with the picture.
import lock from '../data/produce-model-lock.json' with {type:'json'};
import {loadLocked} from './model-files.mjs';
// A store per model: loadLocked clears what it does not know.
export async function openModel(url,name){
 const base=new URL(url);if(base.origin!==self.location.origin)throw Error('Model origin');
 const wasm='ort-wasm-simd-threaded.wasm',storage=globalThis.caches&&{open:()=>caches.open('eai-'+name)},[model,,binary]=await loadLocked(base,lock.files,[name,'ort.wasm.min.mjs',wasm],{storage});
 const ort=await import(/* @vite-ignore */ new URL('ort.wasm.min.mjs',base).href);ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=base.href;ort.env.wasm.wasmBinary=binary;
 const session=await ort.InferenceSession.create(model,{executionProviders:['wasm']});return {run:feeds=>session.run(feeds),Tensor:ort.Tensor};
}
