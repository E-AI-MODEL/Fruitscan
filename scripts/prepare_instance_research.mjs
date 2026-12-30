// Run the ordinary build first. Copies checksum-locked research models into a separate
// loopback-only distribution (research-local-dist), never into public/ or dist/.
//   EAI_INSTANCE_WEIGHTS=<detector.onnx, verifier.onnx, heads.json> EAI_ORT_DIST=<onnxruntime-web/dist> node scripts/prepare_instance_research.mjs --local
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),{EAI_INSTANCE_WEIGHTS:from,EAI_ORT_DIST:ort}=process.env;
if(!from||!ort||!process.argv.includes('--local'))throw Error('Use --local with EAI_INSTANCE_WEIGHTS and EAI_ORT_DIST');
const lock=JSON.parse(fs.readFileSync(path.join(root,'data/instance-model-lock-3.json'))),source=path.join(root,'dist'),target=path.join(root,'research-local-dist'),weights=path.join(target,'research-weights');
if(!fs.existsSync(path.join(source,'index.html')))throw Error('Run the ordinary build first');if(fs.existsSync(path.join(source,'research-weights')))throw Error('The ordinary build contains research assets');
if(JSON.parse(fs.readFileSync(path.join(ort,'..','package.json'))).version!==lock.runtime['onnxruntime-web'])throw Error('Unexpected onnxruntime-web version');
const files=Object.entries(lock.files).map(([name,{sha256}])=>{const b=fs.readFileSync(path.join(from,name));if(crypto.createHash('sha256').update(b).digest('hex')!==sha256)throw Error('Checksum mismatch: '+name);return [name,b];});
fs.rmSync(target,{recursive:true,force:true});fs.cpSync(source,target,{recursive:true});fs.mkdirSync(weights);for(const [name,b] of files)fs.writeFileSync(path.join(weights,name),b);
for(const n of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','ort.webgpu.min.mjs','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'])fs.copyFileSync(path.join(ort,n),path.join(weights,n));
console.log('research-local-dist is ready. Serve it on 127.0.0.1 and open ?instance-recognition=1');
