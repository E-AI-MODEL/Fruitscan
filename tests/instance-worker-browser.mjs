// The real research worker source in a real browser worker, with a stand-in runtime and a
// simulated GPU: node tests/instance-worker-browser.mjs. It proves which device each model is
// given and that a refused GPU leaves a working CPU path. It says nothing about a real GPU.
import {chromium} from 'playwright';import {build} from 'esbuild';import assert from 'node:assert/strict';import http from 'node:http';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const zeros=n=>Array(n).fill(0),heads={version:1,inputs:{detector:5,query:2,crop:3},identity:{classes:['apple','banana','orange','carrot','other'],weight:[[...zeros(7),9,0,0],[...zeros(8),9,0],[...zeros(9),9],zeros(10),zeros(10)],bias:zeros(5)},form:{classes:['whole','prepared','unknown'],weight:[zeros(10),zeros(10),zeros(10)],bias:[9,0,0]}};
const files={'detector.onnx':'detector','verifier.onnx':'verifier','heads.json':JSON.stringify(heads)},lock={files:Object.fromEntries(Object.entries(files).map(([n,b])=>[n,{sha256:crypto.createHash('sha256').update(b).digest('hex')}]))};
const bundle=async gpu=>(await build({entryPoints:[fileURLToPath(new URL('../src/instance-worker.js',import.meta.url))],bundle:true,write:false,format:'esm',banner:{js:gpu?"Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>({info:{architecture:'simulated',description:''}})}});":"Object.defineProperty(navigator,'gpu',{value:undefined});"},
 plugins:[{name:'lock',setup(b){b.onLoad({filter:/instance-model-lock-3\.json$/},()=>({contents:JSON.stringify(lock),loader:'json'}));}}]})).outputFiles[0].text;
// Three coloured areas; the verifier answers per crop with its mean colour, so row order matters.
const runtime=(mode,name)=>`const made=[],T=class{constructor(type,data,dims){Object.assign(this,{data,dims});}},wait=ms=>new Promise(r=>setTimeout(r,ms));
export const env={wasm:{}},Tensor=T,InferenceSession={async create(bytes,{executionProviders:[on]}){const model=new TextDecoder().decode(bytes);made.push(model+':'+on);await fetch('/made?'+model+':'+on+':${name}');if(on==='webgpu'&&'${mode}'==='refuses')throw Error('no pipeline');
 return {async release(){},async run(input){const gpu=on==='webgpu';await wait(gpu?1:25);if(gpu&&'${mode}'==='fails')throw Error('device lost');
  if(model==='detector'){const l=new Float32Array(240).fill(-9);[47,46,49].forEach((c,q)=>{l[q*80+c]=2;});const b=Float32Array.from([.17,.5,.2,.4,.5,.5,.2,.4,.83,.5,.2,.4]);return {logits:new T('',l,[1,3,80]),boxes:new T('',b,[1,3,4]),embeddings:new T('',new Float32Array(6),[1,3,2])};}
  const x=input.crops,n=x.dims[0],s=x.data.length/n/3,out=[];for(let i=0;i<n;i++){const m=[0,1,2].map(c=>{let t=0;for(let k=0;k<s;k++)t+=x.data[(i*3+c)*s+k];return t/s;});out.push(m);}
  if(gpu&&'${mode}'==='rows')out.reverse();if(gpu&&'${mode}'==='nan')out[0][0]=NaN;return {features:new T('',Float32Array.from(out.flat()),[n,3])};}};}};`;
let mode='good',gpu=true,made=[];const server=http.createServer(async(q,r)=>{const u=new URL(q.url,'http://x'),n=u.pathname.split('/').pop(),js=t=>r.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'}).end(t);
 if(u.pathname==='/')return r.writeHead(200,{'content-type':'text/html'}).end('x');if(u.pathname==='/made'){made.push(u.search.slice(1));return r.writeHead(204).end();}if(n==='worker.js')return js(await bundle(gpu));if(/^ort\./.test(n))return js(runtime(mode,n.split('.')[1]));if(files[n])return r.writeHead(200).end(files[n]);r.writeHead(404).end();});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const origin=`http://127.0.0.1:${server.address().port}/`,browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});
async function observe(m,{device=true,query=''}={}){mode=m;gpu=device;made=[];const p=await browser.newPage();await p.goto(origin);const r=await p.evaluate(base=>new Promise((ok,no)=>{const w=new Worker('/worker.js?'+Math.random(),{type:'module'});w.onerror=e=>no(Error(e.message));w.onmessage=e=>{w.terminate();e.data.error?no(Error(e.data.error)):ok(e.data.result);};
  const width=300,height=100,pixels=new Uint8ClampedArray(4*width*height);for(let i=0;i<width*height;i++){pixels[4*i+Math.floor((i%width)/100)]=230;pixels[4*i+3]=255;}w.postMessage({id:1,base,time:0,live:false,budget:Infinity,frame:{pixels,width,height}});}),origin+'research-weights/'+query);await p.close();
 // Whatever the device: every place keeps its own name.
 assert.deepEqual(r.instances.map(i=>[i.class,Math.floor((i.bbox[0]+i.bbox[2]/2)/100)]).sort(),[['apple',0],['banana',1],['orange',2]],m);return {backend:r.backend,made:made.slice()};}
try{
 for(const query of ['','?backend=webgpu']){const r=await observe('good',{query});assert.deepEqual(r.backend,{detector:'wasm',verifier:'webgpu'},'a matching GPU serves the verifier only');assert.deepEqual(r.made.filter(x=>x.startsWith('detector')),['detector:wasm:webgpu'],'the detector is never opened on a GPU');}
 for(const m of ['rows','nan','fails','refuses']){const r=await observe(m);assert.deepEqual(r.backend,{detector:'wasm',verifier:'wasm'},m);assert(r.made.includes('verifier:webgpu:webgpu'),m+' was tried');}
 for(const o of [{device:false},{query:'?backend=wasm'}]){const r=await observe('good',o);assert.deepEqual(r.backend,{detector:'wasm',verifier:'wasm'});assert.deepEqual(r.made,['detector:wasm:wasm','verifier:wasm:wasm'],'without a GPU nothing of it is loaded');}
 console.log('instance worker: detector on the CPU always; verifier on a GPU only with equal rows; fallback works: ok');
}finally{await browser.close();server.close();}
