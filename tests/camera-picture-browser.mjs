// Every camera picture is copied and followed once, on the built page (npm run build first):
// node tests/camera-picture-browser.mjs
// A SIMULATED camera of 15 or 30 pictures a second on a screen that refreshes faster, with and without the browser's
// signal for a new picture, and with a signal that stops. Barcode reading takes its own smaller copy; that one is not counted. In some browsers the clock of a
// live video runs on between two pictures, in others it does not; both are tested, the first with a clock of our own.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=process.env.EAI_DIST?path.resolve(process.env.EAI_DIST)+path.sep:fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const url=`http://127.0.0.1:${server.address().port}/?instance-recognition=1&adaptive-metrics=1`,browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});
let failed=0;
try{for(const [rate,signal,runsOn] of [[30,'as is',true],[15,'as is',true],[30,'as is',false],[30,'absent',true],[30,'stops',true]]){
 const p=await browser.newPage({viewport:{width:390,height:844}});try{
 await p.addInitScript(([rate,signal,runsOn])=>{
  if(runsOn){const real=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');Object.defineProperty(HTMLMediaElement.prototype,'currentTime',{...real,get(){return this.paused?real.get.call(this):performance.now()/1000;}});}
  const c=Object.assign(document.createElement('canvas'),{width:960,height:720}),g=c.getContext('2d');let n=0;setInterval(()=>{n++;g.fillStyle='#889';g.fillRect(0,0,960,720);g.fillStyle=n%2?'#a22c22':'#2c22a2';g.fillRect(300+n%200,300,120,120);},1000/rate);
  navigator.mediaDevices.getUserMedia=async()=>c.captureStream(rate);const Real=Worker;globalThis.Worker=function(u,o){if(!/instance-worker/.test(String(u)))return new Real(u,o);const t=new EventTarget();t.terminate=()=>{};t.postMessage=m=>setTimeout(()=>t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:[],withheld:[],located:[],verified:0,ms:50}}})),50);return t;};
  const V=HTMLVideoElement.prototype,real=V.requestVideoFrameCallback;globalThis.shown=0;globalThis.copies=0;globalThis.mute=false;globalThis.countPictures=()=>{const v=document.querySelector('video'),f=()=>{globalThis.shown++;real.call(v,f);};real.call(v,f);};
  if(signal==='absent')delete V.requestVideoFrameCallback;if(signal==='stops')V.requestVideoFrameCallback=function(f){return real.call(this,(...a)=>{if(!globalThis.mute)f(...a);});};
  const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(i,...a){if(i instanceof HTMLVideoElement&&a.length===2)globalThis.copies++;return draw.call(this,i,...a);};
 },[rate,signal,runsOn]);
 await p.goto(url);await p.locator('#start').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.instanceStats,null,{timeout:20000});
 const row=await p.evaluate(async()=>{const v=document.querySelector('video');globalThis.countPictures();globalThis.mute=true;await new Promise(r=>setTimeout(r,400));globalThis.shown=globalThis.copies=0;let clock=0,last=-1;const end=performance.now()+2000;await new Promise(r=>{const s=()=>{if(v.currentTime!==last)clock++;last=v.currentTime;performance.now()<end?requestAnimationFrame(s):r();};s();});return {pictures:globalThis.shown,copies:globalThis.copies,clock};});
 const once=signal==='as is';let why='';try{assert.ok(row.pictures>=rate,'the camera ran');if(runsOn)assert.ok(row.clock>1.3*row.pictures,'the clock runs on between two pictures');
  if(once){assert.ok(row.copies<=row.pictures+1,'once per picture');assert.ok(row.copies>=.9*row.pictures,'no picture skipped');}else assert.ok(row.copies>=.9*row.pictures,'without the signal the clock decides');}catch(e){why=e.message;failed++;}
 console.log(why?'FAIL':'ok',`${rate} a second, signal ${signal}, clock ${runsOn?'runs on':'of this browser'}`,JSON.stringify(row),why);
 }finally{await p.close();}}
}finally{await browser.close();server.close();}
assert.equal(failed,0);
