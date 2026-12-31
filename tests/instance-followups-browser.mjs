// Audit cases on the built page (npm run build first): node tests/instance-followups-browser.mjs
// A stand-in worker answers when told to and reports what the app photographed, so an analysis can
// finish long after its frame was captured. No model files are needed; the app code is the real one.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const url=`http://127.0.0.1:${server.address().port}/?instance-recognition=1`,browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});
// The camera shows a red disc while `present`, else only the grey table.
async function open(){const p=await browser.newPage({viewport:{width:390,height:844}});
 await p.addInitScript(()=>{globalThis.present=true;const c=document.createElement('canvas');c.width=960;c.height=720;const g=c.getContext('2d');setInterval(()=>{g.fillStyle='#889';g.fillRect(0,0,960,720);if(globalThis.present){g.fillStyle='#c22';g.beginPath();g.arc(480,360,110,0,7);g.fill();}},33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
  const Real=Worker;globalThis.asked=[];globalThis.Worker=function(u,o){if(!/instance-worker/.test(String(u)))return new Real(u,o);const t=new EventTarget();t.terminate=()=>{};
   t.postMessage=m=>{const {pixels,width,height}=m.frame,i=4*((height>>1)*width+(width>>1)),red=pixels[i]>150&&pixels[i+1]<100;globalThis.asked.push({red,reset:m.reset,live:m.live,time:m.time,done:false,answer(){this.done=true;const s=width/960;t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:red||!m.live?[{class:'apple',score:.9,confidence:.9,form:'whole',colour:[1],bbox:[370,250,220,220].map(v=>v*s)}]:[],withheld:[],located:[],verified:1,ms:1}}}));}});};return t;};});
 await p.goto(url);return p;}
const start=async p=>{await p.locator('#start').click();await asked(p,1);},asked=(p,n)=>p.waitForFunction(n=>globalThis.asked.length>=n,n),press=p=>p.evaluate(()=>document.querySelector('#freeze').click()),answer=(p,n)=>p.evaluate(n=>globalThis.asked[n].answer(),n);
const seen=p=>p.evaluate(()=>({stats:JSON.parse(document.querySelector('#stage').dataset.instanceStats||'null'),targets:document.querySelectorAll('.target').length,asked:globalThis.asked.length}));
try{
 {const p=await open();await start(p);await answer(p,0);await p.waitForTimeout(100);const s=await seen(p);assert.equal(s.stats.instances.length,1);assert.equal(s.targets,1,'a recent frame is shown');await asked(p,2);
  // The next analysis takes 1.5 s: longer than a label may live.
  await p.waitForTimeout(1500);await answer(p,1);await p.waitForTimeout(100);const late=await seen(p);assert.equal(late.stats.instances.length,0,'a frame of 1.5 s old is not shown as current');assert.equal(late.targets,0);
  await asked(p,3);await answer(p,2);await p.waitForTimeout(100);assert.equal((await seen(p)).stats.instances.length,1,'the next recent frame is');await p.close();}
 // Removed during the pause. The long pause fails on age too, the short one only on the pause itself.
 for(const ms of [3000,120]){const p=await open();await start(p);await press(p);await p.evaluate(()=>{globalThis.present=false;});await p.waitForTimeout(ms);await press(p);await answer(p,0);await p.waitForTimeout(120);
  const s=await seen(p);assert.equal(s.stats,null,`pause of ${ms} ms: the result from before it is dropped`);assert.equal(s.targets,0);
  await asked(p,2);assert.equal(await p.evaluate(()=>globalThis.asked[1].reset),true,'fresh camera epoch must reset the worker evidence after pause');const next=await p.evaluate(()=>globalThis.asked[1].red);assert.equal(next,false,`pause of ${ms} ms: the first analysis after it sees a new picture`);await p.close();}
 // A previously shown label must not persist across a pause/resume when the new frame is pending.
 {const p=await open();await start(p);await answer(p,0);await p.waitForTimeout(100);assert.equal((await seen(p)).targets,1);await asked(p,2);
  await press(p);await p.evaluate(()=>{globalThis.present=false;});await p.waitForTimeout(120);await press(p);assert.equal((await seen(p)).targets,0,'resume clears previously shown labels before a new analysis');
  await answer(p,1);await asked(p,3);assert.equal(await p.evaluate(()=>globalThis.asked[2].reset),true,'old in-flight worker state must be reset');assert.equal(await p.evaluate(()=>globalThis.asked[2].red),false);await p.close();}
 // Idle at the moment of pausing, so the first analysis after resuming starts at once. Repeated,
 // because the old picture stays on the element for only one or two frames.
 {const p=await open();await start(p);let n=0;
  for(let k=0;k<6;k++){const red=k%2>0;await p.evaluate(()=>{const f=document.querySelector('#freeze');f.click();globalThis.asked.filter(a=>!a.done).forEach(a=>a.answer());});await p.evaluate(v=>{globalThis.present=v;},red);await p.waitForTimeout(250);n=(await seen(p)).asked;await press(p);await asked(p,n+1);assert.equal(await p.evaluate(n=>globalThis.asked[n].red,n),red,'resume '+k+': new picture');}
  await p.close();}
 // Pausing again before a new frame arrives, then another source: the app does not stay waiting.
 {const p=await open();await start(p);await p.evaluate(()=>{const f=document.querySelector('#freeze');f.click();f.click();f.click();});await answer(p,0);const n=(await seen(p)).asked;await p.evaluate(()=>document.querySelector('#rail-camera').click());await asked(p,n+1);await p.close();}
 // A photo does not change while it is analysed, however long that takes.
 {const p=await open();await p.locator('#sample').click();await asked(p,1);await p.waitForTimeout(1500);await answer(p,0);await p.waitForTimeout(150);assert.equal((await seen(p)).stats.instances.length,1,'a slow photo analysis is shown');await p.close();}
 console.log('instance follow-ups in the app: late result, pause and resume, first frame after resuming, photo: ok');
}finally{await browser.close();server.close();}
