// Research path on the built page: whose answer, or whose failure, is it? node tests/instance-owner-browser.mjs
// (npm run build first). The camera and the recogniser's worker are stand-ins. The worker says what is really in the
// picture it got (red: apple, blue: orange), and answers or fails only when the test says so. No model files.
import {standInWorker} from './detector-stand-in.mjs';
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=process.env.EAI_DIST?path.resolve(process.env.EAI_DIST)+path.sep:fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||undefined}),names='abcdefghijklmnopqrstuvwxyz'.split('').map(n=>'m as '+n).join(',');
const APPLE='^appel',ORANGE='^sinaasappel';
async function open(pages,flag=true){
 const p=await browser.newPage({viewport:{width:390,height:844}}),t={p,errors:[],weights:0,hold:null};p.setDefaultTimeout(9000);pages.push(p);p.on('pageerror',e=>t.errors.push(e.message));p.on('request',r=>{if(/research-weights/.test(r.url()))t.weights++;});
 // The shipped model, for the control without the flag only.
 await standInWorker(p,`async()=>({detect:async()=>{globalThis.shipped=(globalThis.shipped??0)+1;return [{class:'apple',score:.9,bbox:[230,150,180,180]}];}})`);
 await p.route(/\/assets\/dist-[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:'export const ready=async()=>{},io={browserHTTPRequest:()=>({})};'}));
 await p.route(/\/assets\/coco-ssd[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:`const m={load:async()=>({detect:async()=>{globalThis.shipped=(globalThis.shipped??0)+1;return [{class:'apple',score:.9,bbox:[230,150,180,180]}];}})};export {${names}};`}));
 await p.addInitScript(()=>{const w=globalThis;w.asked=[];w.made=0;w.most=0;w.cameras=0;w.shown=['red','red','red'];
  // What the page puts off for 100 ms at its start, for a test that wants it later than a failure.
  const later=w.setTimeout;w.late=[];w.setTimeout=(f,ms,...a)=>later(ms===100?()=>{w.late.push(f);f(...a);}:f,ms,...a);
  const Real=Worker;w.Worker=function(u,o){
   if(/barcode-worker/.test(String(u))){const b=new EventTarget();b.terminate=()=>{};b.postMessage=m=>setTimeout(()=>b.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:null,ms:1}})),5);return b;}
   if(!/instance-worker/.test(String(u)))return new Real(u,o);
   const t=new EventTarget(),worker=w.made++;let dead=false;t.terminate=()=>{dead=true;};
   t.postMessage=m=>{const {pixels:d,width:W,height:H}=m.frame,i=4*((H>>1)*W+(W>>1)),what=d[i]>140&&d[i+2]<90?'red':d[i+2]>140&&d[i]<90?'blue':'none',s=W/640,say=data=>{a.done=true;if(!dead)t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,...data}}));};
    const a={what,worker,reset:m.reset,live:m.live,done:false,answer:()=>say({result:{instances:what==='none'?[]:[{class:what==='red'?'apple':'orange',score:.9,confidence:.9,form:'whole',colour:[1],bbox:[230,150,180,180].map(v=>v*s)}],withheld:[],located:[],verified:1,ms:1}}),fail:()=>say({error:'stand-in'})};
    w.asked.push(a);w.most=Math.max(w.most,w.asked.filter(a=>!a.done).length);};return t;};delete w.BarcodeDetector;
  navigator.mediaDevices.getUserMedia=async()=>{const n=w.cameras++,c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d'),draw=()=>{g.fillStyle='#999';g.fillRect(0,0,640,480);g.fillStyle=w.shown[n]==='red'?'#d01818':'#1818d0';g.beginPath();g.arc(320,240,90,0,7);g.fill();};draw();setInterval(draw,33);return c.captureStream(30);};
 });
 // The example photo is a blue disc here, and it can be made to load slowly.
 await p.route('**/fixtures/banana-single.jpg',async r=>{if(t.hold)await t.hold;await r.fulfill({contentType:'image/png',body:t.blue});});
 await p.goto(`http://127.0.0.1:${server.address().port}/${flag?'?instance-recognition=1':''}`);
 const png=async colour=>Buffer.from(await p.evaluate(colour=>{const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');g.fillStyle='#999';g.fillRect(0,0,640,480);g.fillStyle=colour;g.beginPath();g.arc(320,240,90,0,7);g.fill();return c.toDataURL('image/png').split(',')[1];},colour),'base64');t.blue=await png('#1818d0');const red=await png('#d01818');
 return Object.assign(t,{click:(...ids)=>p.evaluate(ids=>ids.forEach(i=>document.querySelector(i).click()),ids),show:c=>p.evaluate(c=>{globalThis.shown=[c,c,c];},c),
  photo:()=>p.locator('#file').setInputFiles({name:'a.png',mimeType:'image/png',buffer:red}),asked:n=>p.waitForFunction(n=>globalThis.asked.length>=n,n),end:(n,how)=>p.evaluate(([n,how])=>globalThis.asked[n][how](),[n,how]),wait:ms=>p.waitForTimeout(ms),
  look:()=>p.evaluate(()=>({labels:[...document.querySelectorAll('.target')].filter(e=>!e.hidden).map(e=>e.textContent),status:document.querySelector('#status').textContent,retry:!!document.querySelector('#retry').offsetParent,made:globalThis.made,most:globalThis.most,asked:globalThis.asked.map(({what,worker,reset,done})=>({what,worker,reset,done}))})),
  labelled:re=>p.waitForFunction(re=>{const l=[...document.querySelectorAll('.target')].filter(e=>!e.hidden);return l.length===1&&new RegExp(re,'i').test(l[0].textContent);},re)});
}
const cases={},begin=async(t,from)=>{if(from==='camera')await t.p.locator('#start').click();else await t.photo();await t.asked(1);};
// Without a pause the page takes the camera picture that is there, so the product scan waits until the new one is.
// What comes between, and what the next analysis must see. `quick`: over before the page has drawn anything.
const between={
 'camera, product scan on and off':['camera','blue',async t=>{await t.show('blue');await t.wait(150);await t.click('#product-mode','#product-mode');}],
 'camera, product scan on and off twice':['camera','blue',async t=>{await t.show('blue');await t.wait(150);await t.click('#product-mode','#product-mode','#product-mode','#product-mode');}],
 'camera, paused and resumed':['camera','blue',async t=>{await t.show('blue');await t.click('#freeze','#freeze');}],
 'camera, opened again':['camera','blue',async t=>{await t.show('blue');await t.click('#rail-camera');await t.p.waitForFunction(()=>globalThis.cameras===2);}],
 'camera, start page and opened again':['camera','blue',async t=>{await t.show('blue');await t.click('#home','#start');await t.p.waitForFunction(()=>globalThis.cameras===2);}],
 'from camera to photo':['camera','blue',async t=>{await t.click('#sample-scan');await t.p.waitForFunction(()=>document.querySelector('#photo').complete);await t.wait(150);}],
 'photo, product scan on and off':['photo','red',t=>t.click('#product-mode','#product-mode')],
 'photo, product scan on and off twice':['photo','red',t=>t.click('#product-mode','#product-mode','#product-mode','#product-mode')],
 'photo, another photo':['photo','blue',async t=>{await t.click('#sample-scan');await t.p.waitForFunction(()=>/banana/.test(document.querySelector('#photo').currentSrc));await t.wait(150);}],
 'from photo to camera':['photo','blue',async t=>{await t.show('blue');await t.click('#rail-camera');await t.p.waitForFunction(()=>globalThis.cameras===1);await t.wait(100);}]};
for(const [name,[from,next,change]] of Object.entries(between))for(const how of ['answer','fail'])cases[`${name}: the old analysis ${how==='fail'?'fails':'answers'}`]=async pages=>{
 const t=await open(pages),still=/photo$|^photo, /.test(name);await begin(t,from);await change(t);assert.equal((await t.look()).asked.length,1,'one at a time');await t.end(0,how);await t.asked(2);
 let l=await t.look();assert.deepEqual(l.labels,[],'nothing of the old one');assert.equal(l.retry,false);assert.doesNotMatch(l.status,/niet beschikbaar/);
 assert.deepEqual(l.asked[1],{what:next,worker:how==='fail'?1:0,reset:true,done:false},'a new picture, no old evidence, and a new worker only after a failure');
 await t.end(1,'answer');await t.labelled(next==='red'?APPLE:ORANGE);if(still)await t.wait(400);l=await t.look();assert.equal(l.most,1,'never two at once');assert.equal(l.made,how==='fail'?2:1);if(still)assert.equal(l.asked.length,2,'a photo is asked again once');return t;};
for(const how of ['answer','fail']){
 cases[`photo, over while the product scan is on, which then goes off: ${how}`]=async pages=>{const t=await open(pages);await begin(t,'photo');await t.click('#product-mode');await t.end(0,how);await t.wait(200);let l=await t.look();assert.equal(l.asked.length,1,'not while the product scan is on');assert.equal(l.retry,false);await t.click('#product-mode');await t.asked(2);await t.end(1,'answer');await t.labelled(APPLE);await t.wait(300);l=await t.look();assert.equal(l.asked.length,2);assert.equal(l.asked[1].reset,true);return t;};
 cases[`camera, over while frozen: ${how}`]=async pages=>{const t=await open(pages);await begin(t,'camera');await t.click('#freeze');await t.end(0,how);await t.wait(200);let l=await t.look();assert.equal(l.asked.length,1);assert.equal(l.retry,false);await t.show('blue');await t.wait(100);await t.click('#freeze');await t.asked(2);await t.end(1,'answer');await t.labelled(ORANGE);assert.equal((await t.look()).asked[1].what,'blue');return t;};
 // The element holds the first photo until the second has loaded.
 for(const scan of [false,true])cases[`photo, over before the next one has loaded${scan?', product scan on and off meanwhile':''}: ${how}`]=async pages=>{const t=await open(pages);let loaded;t.hold=new Promise(ok=>{loaded=ok;});await begin(t,'photo');await t.click('#sample-scan',...(scan?['#product-mode','#product-mode']:[]));await t.end(0,how);await t.wait(300);let l=await t.look();assert.equal(l.asked.length,1,'the first photo is not asked for the second');assert.deepEqual(l.labels,[]);loaded();await t.asked(2);assert.equal((await t.look()).asked[1].what,'blue');await t.end(1,'answer');await t.labelled(ORANGE);await t.wait(300);assert.equal((await t.look()).asked.length,2);return t;};
}
for(const from of ['camera','photo'])cases[`${from}: a failure that counts shows the button, and the button helps`]=async pages=>{const t=await open(pages);await begin(t,from);
 for(let k=0;k<2;k++){await t.end(k,'fail');await t.p.locator('#retry').waitFor({state:'visible'});await t.wait(250);const l=await t.look();assert.equal(l.asked.length,k+1,'nothing goes on by itself');assert.match(l.status,/niet beschikbaar/);assert.equal(l.made,k+1);await t.p.locator('#retry').click();await t.asked(k+2);assert.deepEqual((await t.look()).asked[k+1],{what:'red',worker:k+1,reset:true,done:false});}
 await t.end(2,'answer');await t.labelled(APPLE);const l=await t.look();assert.equal(l.retry,false,'the button is gone');assert.equal(l.most,1);return t;};
cases['a failure before the page has finished starting: the button stays']=async pages=>{const t=await open(pages);await t.p.waitForFunction(()=>globalThis.late.length>0);await begin(t,'photo');await t.end(0,'fail');await t.p.locator('#retry').waitFor({state:'visible'});await t.p.evaluate(()=>globalThis.late.forEach(f=>f()));await t.wait(100);let l=await t.look();assert.equal(l.retry,true);assert.match(l.status,/niet beschikbaar/);await t.p.locator('#retry').click();await t.asked(2);await t.end(1,'answer');await t.labelled(APPLE);l=await t.look();assert.equal(l.retry,false);return t;};
cases['a failure that counts, then the start page and the camera: works, without the button']=async pages=>{const t=await open(pages);await begin(t,'camera');await t.end(0,'fail');await t.p.locator('#retry').waitFor({state:'visible'});await t.click('#home');await t.p.locator('#start').click();await t.asked(2);await t.end(1,'answer');await t.labelled(APPLE);const l=await t.look();assert.equal(l.retry,false);assert.equal(l.asked[1].worker,1);return t;};
cases['control: nothing in between']=async pages=>{const t=await open(pages);await begin(t,'camera');await t.end(0,'answer');await t.labelled(APPLE);await t.asked(2);const l=await t.look();assert.equal(l.asked[1].reset,false,'the same session keeps its evidence');assert.equal(l.made,1);return t;};
cases['control: without the flag there is no research worker, and the shipped recogniser works']=async pages=>{const t=await open(pages,false);await t.p.locator('#start').click();await t.labelled(APPLE);await t.click('#product-mode','#product-mode');await t.labelled(APPLE);const l=await t.look();assert.equal(l.made,0);assert.equal(t.weights,0);assert.equal(l.retry,false);assert.ok(await t.p.evaluate(()=>globalThis.shipped>=2));return t;};
const only=process.env.EAI_CASE,list=Object.entries(cases).filter(([n])=>!only||n.includes(only)),failed=[];
try{await Promise.all([0,1,2].map(async lane=>{for(const [name,run] of list.filter((_,i)=>i%3===lane)){const pages=[];try{const t=await run(pages);assert.deepEqual(t.errors,[]);console.log('ok  ',name);}catch(e){failed.push(name);console.log('FAIL',name,'|',e.message.split('\n')[0]);}finally{for(const c of pages)await c.close();}}}));if(failed.length)throw Error(`${failed.length} of ${list.length} failed`);console.log(`${list.length} cases of whose analysis it is`);
}finally{await browser.close();server.close();}
