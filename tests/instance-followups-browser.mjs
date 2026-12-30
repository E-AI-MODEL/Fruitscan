// Follow-up case from the independent audit, on the built page (npm run build first):
//   node tests/instance-followups-browser.mjs
// A stand-in worker answers when told to, so an analysis can finish long after its frame was
// captured. No model files are needed. Wanted: a frame from before a pause is not shown as
// current after resuming. OPEN: this exits with 1 on the frozen code and is not part of CI.
import {chromium} from 'playwright';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});let failed=true;
try{const p=await browser.newPage({viewport:{width:390,height:844}});
 await p.addInitScript(()=>{const c=document.createElement('canvas');c.width=960;c.height=720;const g=c.getContext('2d');setInterval(()=>{g.fillStyle='#889';g.fillRect(0,0,960,720);g.fillStyle='#c22';if(globalThis.present!==false){g.beginPath();g.arc(480,360,110,0,7);g.fill();}},33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
  const Real=Worker;globalThis.waiting=[];globalThis.Worker=function(u,o){if(!/instance-worker/.test(String(u)))return new Real(u,o);const t=new EventTarget();t.terminate=()=>{};t.postMessage=m=>{globalThis.waiting.push(()=>t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:[{class:'apple',score:.9,confidence:.9,form:'whole',colour:[1],bbox:[370,250,220,220]}],withheld:[],located:[],verified:1,ms:1}}})));};return t;};});
 await p.goto(`http://127.0.0.1:${server.address().port}/?instance-recognition=1`);await p.locator('#start').click();await p.waitForFunction(()=>globalThis.waiting.length===1);const captured=await p.evaluate(()=>performance.now());
 await p.evaluate(()=>document.querySelector('#freeze').click());await p.evaluate(()=>{globalThis.present=false;});await p.waitForTimeout(3000);await p.evaluate(()=>document.querySelector('#freeze').click());await p.waitForTimeout(150);
 await p.evaluate(()=>globalThis.waiting.shift()());await p.waitForTimeout(250);
 const s=await p.evaluate(()=>({now:performance.now(),stats:JSON.parse(document.querySelector('#stage').dataset.instanceStats||'null'),shown:document.querySelectorAll('.target').length}));failed=!!s.stats?.instances.length;
 console.log(failed?'OPEN: old frame admitted after resume':'fixed: old frame not admitted',JSON.stringify({frameAgeMs:Math.round(s.now-(s.stats?.at??captured)),instances:s.stats?.instances.map(i=>i.class)??[],shown:s.shown}));
}finally{await browser.close();server.close();}
process.exitCode=failed?1:0;
