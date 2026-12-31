// Research path on the built page: a contour that was asked for before a newer analysis of the same item.
// node tests/late-contour-browser.mjs (npm run build first). The camera and the recogniser are stand-ins. The surface
// worker is the real one, but its answers wait until the test lets them through, one by one. No model files.
import {standInWorker} from './detector-stand-in.mjs';
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=process.env.EAI_DIST?path.resolve(process.env.EAI_DIST)+path.sep:fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||undefined}),names='abcdefghijklmnopqrstuvwxyz'.split('').map(n=>'m as '+n).join(',');
async function open(pages,{slow=1,flag=true}={}){
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.setDefaultTimeout(15000);pages.push(p);p.on('pageerror',e=>errors.push(e.message));
 // The shipped model, for the control without the flag only.
 await standInWorker(p,`async()=>({detect:async c=>[{class:'apple',score:.9,bbox:[335,245,190,190].map(v=>v*c.width/960)}]})`);
 await p.route(/\/assets\/dist-[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:'export const ready=async()=>{},io={browserHTTPRequest:()=>({})};'}));
 await p.route(/\/assets\/coco-ssd[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:`const m={load:async()=>({detect:async c=>[{class:'apple',score:.9,bbox:[335,245,190,190].map(v=>v*c.width/960)}]})};export {${names}};`}));
 await p.addInitScript(()=>{const w=globalThis;w.asked=[];w.fits=[];w.made=0;w.free=w.covered=false;w.seen={registered:0,ink:0};
  const c=Object.assign(document.createElement('canvas'),{width:960,height:720}),g=c.getContext('2d'),disc=(x,y,r,f)=>{g.fillStyle=f;g.beginPath();g.arc(x,y,r,0,7);g.fill();};
  setInterval(()=>{g.fillStyle='#889';g.fillRect(0,0,960,720);if(w.covered)return;disc(430,340,95,'#a22c22');for(const [u,v,q] of [[-.4,-.3,.16],[.25,-.45,.12],[.3,.3,.2]])disc(430+u*95,340+v*95,q*95,'#d8b060');},33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
  // The page waits 2.5 s for the surface worker and then measures by itself. Here it waits longer, so that a name can
  // grow too old first.
  const later=w.setTimeout;w.setTimeout=(f,ms,...a)=>later(f,ms===2500?30000:ms,...a);
  const Real=Worker;w.Worker=function(u,o){
   if(/surface-worker/.test(String(u))){w.made++;const real=new Real(u,o),t=new EventTarget();t.terminate=()=>real.terminate();t.postMessage=(m,x)=>real.postMessage(m,x);real.onmessage=e=>{const go=()=>t.dispatchEvent(new MessageEvent('message',{data:e.data}));if(!w.free&&e.data.result?.fits?.length)w.fits.push({go,valid:e.data.result.fits.every(f=>f.surface?.registration?.valid)});else go();};return t;}
   if(!/instance-worker/.test(String(u)))return new Real(u,o);
   w.made++;const t=new EventTarget();t.terminate=()=>{};t.postMessage=m=>{const s=m.frame.width/960;w.asked.push((form,extra=[])=>t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:[[335,245,190,190],...extra].map(b=>({class:'apple',score:.9,confidence:.9,form,colour:[1],bbox:b.map(v=>v*s)})),withheld:[],located:[],verified:1,ms:20}}})));};return t;};
  // Everything the page shows from here on: a contour given to an item, and anything drawn over the camera picture.
  w.watch=()=>{w.seen={registered:0,ink:0};const look=()=>{for(const e of document.querySelectorAll('.target'))if(e.dataset.registration==='registered')w.seen.registered++;};look();new MutationObserver(look).observe(document.querySelector('#targets'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-registration']});
   const o=document.querySelector('#overlay'),k=Object.assign(document.createElement('canvas'),{width:60,height:130}),x=k.getContext('2d',{willReadFrequently:true}),frame=()=>{x.clearRect(0,0,60,130);x.drawImage(o,0,0,60,130);const d=x.getImageData(0,0,60,130).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>40)n++;w.seen.ink=Math.max(w.seen.ink,n);requestAnimationFrame(frame);};frame();};});
 await p.goto(`http://127.0.0.1:${server.address().port}/${flag?'?instance-recognition=1':''}`);if(slow>1)await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:slow});await p.locator('#start').click();await p.locator('#layer-switch').click();await p.locator('[data-rail-layer=structure]').click();
 return {p,errors,asked:n=>p.waitForFunction(n=>globalThis.asked.length>=n,n),fits:n=>p.waitForFunction(n=>globalThis.fits.length>=n,n),wait:ms=>p.waitForTimeout(ms),
  items:()=>p.evaluate(()=>JSON.parse(document.querySelector('#stage').dataset.instanceStats).instances.map(({id,form})=>[id,form])),seen:()=>p.evaluate(()=>globalThis.seen),
  // The analysis is answered and has been taken over before anything else happens.
  answer:(n,form,extra)=>p.evaluate(async([n,form,extra])=>{const s=document.querySelector('#stage'),old=s.dataset.instanceStats;globalThis.asked[n](form,extra);while(s.dataset.instanceStats===old)await new Promise(r=>setTimeout(r,1));},[n,form,extra])};
}
// A first contour of item 1 is on its way while newer analyses of it come in.
async function late(pages,o,...later){const t=await open(pages,o);await t.asked(1);await t.answer(0,'whole');assert.deepEqual(await t.items(),[[1,'whole']]);await t.fits(1);assert.equal(await t.p.evaluate(()=>globalThis.fits[0].valid),true,'the contour itself is good');
 for(let i=0;i<later.length;i++){await t.asked(i+2);await t.answer(i+1,...[later[i]].flat(1));}await t.p.evaluate(()=>globalThis.watch());return t;}
// The contour that was held back is the one that is shown: the next one is still held. Drawing needs the worker again.
const shown=async t=>{await t.p.waitForFunction(()=>globalThis.seen.registered>0);await t.p.evaluate(()=>{globalThis.free=true;globalThis.fits.slice(1).forEach(f=>f.go());});await t.p.waitForFunction(()=>globalThis.seen.ink>50);};
const release=(t,n)=>t.p.evaluate(n=>globalThis.fits[n].go(),n),refused=async(t,ms=700)=>{await t.wait(ms);assert.deepEqual(await t.seen(),{registered:0,ink:0},'no contour given, nothing drawn');},cases={};
for(const slow of [1,6]){const page=slow>1?', page slowed '+slow+'x':'';
 for(const [name,want,...later] of [['cut, once','unknown','prepared'],['cut, twice','prepared','prepared','prepared'],['state unknown','unknown','unknown']])cases[`whole, then ${name}${page}: the late contour is refused`]=async pages=>{const t=await late(pages,{slow},...later);assert.deepEqual(await t.items(),[[1,want]],'the same item');await release(t,0);await refused(t);return t;};
 cases[`whole, then whole${page}: the late contour goes along`]=async pages=>{const t=await late(pages,{slow},'whole');assert.deepEqual(await t.items(),[[1,'whole']]);assert.equal((await t.seen()).registered,0);await release(t,0);await shown(t);return t;};
}
// Two boxes at nearly one place: whose outline is it? Such an item gets a new number, and the contour stays behind.
cases['whole, then not to be told from another: the late contour goes to neither']=async pages=>{const t=await late(pages,{},['whole',[[343,253,190,190]]]);const items=await t.items();assert.equal(items.length,2);assert.ok(items.every(i=>i[0]!==1));await release(t,0);await refused(t);return t;};
cases['whole, then out of sight: the late contour is refused, also when it is back']=async pages=>{const t=await late(pages,{},'whole');await t.p.evaluate(()=>{globalThis.covered=true;});await t.p.waitForFunction(()=>[...document.querySelectorAll('.target')].every(e=>e.hidden));await release(t,0);await refused(t,200);await t.p.evaluate(()=>{globalThis.covered=false;});await refused(t,300);return t;};
// No newer analysis: after 2.5 s at most the name goes, also when the item is still followed.
cases['whole, but too long ago: the late contour is refused']=async pages=>{const t=await late(pages,{},'whole');await t.p.waitForFunction(()=>[...document.querySelectorAll('.target')].every(e=>e.hidden));assert.deepEqual(await t.seen(),{registered:0,ink:0});await release(t,0);await refused(t,400);return t;};
cases['refused once, whole again later: a new contour is measured and shown']=async pages=>{const t=await late(pages,{},'prepared');await release(t,0);await refused(t,250);for(const n of [2,3]){await t.asked(n+1);await t.answer(n,'whole');}assert.deepEqual(await t.items(),[[1,'whole']]);await t.fits(2);assert.equal((await t.seen()).registered,0);await release(t,1);await t.p.waitForFunction(()=>globalThis.seen.registered>0);await t.p.evaluate(()=>{globalThis.free=true;globalThis.fits.slice(2).forEach(f=>f.go());});await t.p.waitForFunction(()=>globalThis.seen.ink>50);return t;};
// The shipped engine measures its contour in the page; the engines with an outline model have one worker for it. Neither has the research recogniser.
const engine=fs.existsSync(path.join(root,'product-engine.json'))?JSON.parse(fs.readFileSync(path.join(root,'product-engine.json'))).engine:'shipped',workers=engine==='shipped'?0:1;
cases[`control: without the flag the contour of the engine "${engine}" is drawn, with ${workers} such workers`]=async pages=>{const t=await open(pages,{flag:false});await t.p.evaluate(()=>{globalThis.free=true;globalThis.fits.splice(0).forEach(f=>f.go());globalThis.watch();});await t.p.waitForFunction(()=>globalThis.seen.registered>0&&globalThis.seen.ink>50);assert.equal(await t.p.evaluate(()=>globalThis.made),workers);assert.equal(await t.p.evaluate(()=>globalThis.asked.length),0);return t;};
const only=process.env.EAI_CASE,list=Object.entries(cases).filter(([n])=>!only||n.includes(only)),failed=[];
try{await Promise.all([0,1].map(async lane=>{for(const [name,run] of list.filter((_,i)=>i%2===lane)){const pages=[];try{const t=await run(pages);assert.deepEqual(t.errors,[]);console.log('ok  ',name);}catch(e){failed.push(name);console.log('FAIL',name,'|',e.message.split('\n')[0],e.actual===undefined?'':JSON.stringify(e.actual));}finally{for(const c of pages)await c.close();}}}));if(failed.length)throw Error(`${failed.length} of ${list.length} failed`);console.log(`${list.length} cases of a late contour`);
}finally{await browser.close();server.close();}
