// node browser-benchmark.mjs live|instance <qualified.json> <image-dir> <split> <out.json> [limit] [pages]
// EAI_INSTANCE_WEIGHTS: directory with the locked files + onnxruntime-web 1.22.0 assets (instance)
// EAI_TFJS_WASM: @tensorflow/tfjs-backend-wasm@4.22.0 package directory (live; without it the
//                production WebGL backend is used, which is ~15x slower in a headless browser)
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright';import {build} from 'esbuild';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..'),[mode,list,images,split,out,limit='0',pages='4']=process.argv.slice(2),wasm=process.env.EAI_TFJS_WASM&&path.resolve(process.env.EAI_TFJS_WASM),weights=process.env.EAI_INSTANCE_WEIGHTS&&path.resolve(process.env.EAI_INSTANCE_WEIGHTS);
if(!['live','instance'].includes(mode)||!out||mode==='instance'&&!weights)throw Error('See usage in the first lines of this file');
const entry=mode==='live'?`import * as tf from '@tensorflow/tfjs';import * as coco from '@tensorflow-models/coco-ssd';${wasm?`import {setWasmPaths} from ${JSON.stringify(wasm)};globalThis.benchWasmPaths=setWasmPaths;`:''}globalThis.benchTf=tf;globalThis.benchCoco=coco;import './benchmark-page.mjs';`:`import './benchmark-page.mjs';`;
const pack=async o=>(await build({bundle:true,write:false,format:'esm',target:'es2022',logLevel:'error',alias:{'@tensorflow/tfjs-core':path.join(root,'node_modules/@tensorflow/tfjs-core')},...o})).outputFiles[0].contents;
const page=await pack({stdin:{contents:entry,resolveDir:here,loader:'js'}}),worker=await pack({entryPoints:[path.join(root,'src/instance-worker.js')]});
const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.jpg':'image/jpeg'},dirs={'/images/':path.resolve(images),'/model/':path.join(root,'public/model'),'/tfwasm/':wasm&&path.join(wasm,'dist'),'/research-weights/':weights};
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><script type=module src=/page.js></script>');if(u==='/page.js'||u==='/worker.js')return r.writeHead(200,{'content-type':'text/javascript'}).end(u==='/page.js'?page:worker);
 for(const [k,d] of Object.entries(dirs)){const f=d&&u.startsWith(k)&&path.join(d,path.basename(u));if(f&&fs.existsSync(f)){r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});return fs.createReadStream(f).pipe(r);}}r.writeHead(404).end();});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const base=`http://127.0.0.1:${server.address().port}`,outside=[];
const all=JSON.parse(fs.readFileSync(list)).filter(r=>r.status==='ok'&&r.split===split),rows=+limit?all.slice(0,+limit):all,results={};let next=0;
const browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});
await Promise.all(Array.from({length:+pages},async()=>{const p=await browser.newPage();p.on('request',q=>{if(!/^(blob|data):/.test(q.url())&&!q.url().startsWith(base))outside.push(q.url());});p.on('pageerror',e=>{throw e;});await p.goto(base,{waitUntil:'load'});
 const want=mode==='live'?(wasm?'wasm':'webgl'):'wasm',got=await p.evaluate(([m,b])=>m==='live'?prepareLive(b):prepareInstance(),[mode,want]);if(got!==want)throw Error('Backend '+got);
 while(next<rows.length){const r=rows[next++];results[r.id]=await p.evaluate(([m,u])=>m==='live'?live(u):instance(u),[mode,`/images/${r.id}.jpg`]);}}));
await browser.close();server.close();if(outside.length)throw Error('External request '+outside[0]);
fs.writeFileSync(out,JSON.stringify(results));const ms=Object.values(results).map(r=>r.ms).sort((a,b)=>a-b);console.log(mode,split,rows.length,'scenes; per scene median',ms[ms.length>>1].toFixed(0),'ms, p95',ms[Math.floor(ms.length*.95)].toFixed(0),'ms; external requests 0');
