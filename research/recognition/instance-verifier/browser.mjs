import * as ort from './node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';
import {describeCrop,judgeInstance} from './verifier.mjs';
ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths='/node_modules/onnxruntime-web/dist/';
const json=async p=>await(await fetch(p)).json(),bytes=async p=>new Uint8Array(await(await fetch(p)).arrayBuffer());
function resize(raw){const S=160,N=128,x=new Float32Array(3*N*N);for(let y=0;y<N;y++)for(let u=0;u<N;u++){let xx=(u+.5)*S/N-.5,yy=(y+.5)*S/N-.5,a=Math.floor(xx),b=Math.floor(yy),fx=xx-a,fy=yy-b;for(let c=0;c<3;c++){let p=(v,w)=>raw[3*(Math.max(0,Math.min(S-1,w))*S+Math.max(0,Math.min(S-1,v)))+c]/255;x[c*N*N+y*N+u]=(1-fy)*((1-fx)*p(a,b)+fx*p(a+1,b))+fy*((1-fx)*p(a,b+1)+fx*p(a+1,b+1));}}return x}
function tensor(raw,n){const x=new Float32Array(3*n*n);for(let c=0;c<3;c++)for(let i=0;i<n*n;i++)x[c*n*n+i]=raw[3*i+c]/255;return new ort.Tensor('float32',x,[1,3,n,n]);}
function maxdiff(a,b){if(typeof a==='number')return Math.abs(a-b);if(typeof a==='object'&&a){return Math.max(0,...Object.keys(a).map(k=>maxdiff(a[k],b[k])))}if(a!==b)throw Error('decision changed');return 0}
try{
const joint=await ort.InferenceSession.create(await bytes('browser-joint.onnx'),{executionProviders:['wasm']}),prior=await ort.InferenceSession.create(await bytes('prior/fast-identity.onnx'),{executionProviders:['wasm']});
const b=await json('private-heads-v2.json'),heads={v2:{...b.variants[b.chosen],descriptor:b.chosen,fitnessDescriptor:b.chosen},v3:await json('private-heads-v3.json'),v4:await json('private-heads-v4.json')},cases=await json('browser-cases.json');const results=[];
for(const c of cases){const [x64,x160,x256]=await Promise.all([bytes(c['64']),bytes(c['160']),bytes(c['256'])]);let t=performance.now();const [p,z]=await Promise.all([prior.run({rgb:new ort.Tensor('float32',resize(x160),[1,3,128,128]),aspect:new ort.Tensor('float32',Float32Array.from([c.aspect]),[1,1])}),joint.run({rgb:tensor(x256,256)})]);const desc=describeCrop(z.predictions.data,x64,c.aspect),ms=performance.now()-t;let max=0;for(const k of Object.keys(heads)){const x=judgeInstance(desc,p.logits.data,heads[k]);max=Math.max(max,maxdiff(x,c.expected[k]))}results.push({name:c.name,ms,maxDifference:max});}
await joint.release();await prior.release();window.result={ok:true,results};document.querySelector('#status').textContent='Complete';
}catch(e){window.result={ok:false,error:String(e),stack:e.stack}}
