// A pause between a barcode picture and its answer, or between the answer and the product: nothing from before the
// pause may start a lookup, switch to the product scan or appear. node tests/barcode-pause-browser.mjs
// The camera, the barcode worker's answer and the product source are stand-ins that wait for the test. A picture
// shows its own barcode as a coloured field, so the stand-in answers what was really in the picture it got.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=process.env.EAI_DIST?path.resolve(process.env.EAI_DIST)+path.sep:fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const A='3017620422003',B='4006381333931',C='5000112637922',browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||process.env.FRUITSCAN_CHROMIUM_BIN||undefined});
async function open({explicit,research,pages,first=A}){
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[],asked=[],waiting=[];p.setDefaultTimeout(9000);pages?.push(p);p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://world.openfoodfacts.org/**',async r=>{const code=/product\/(\d+)/.exec(r.request().url())[1];asked.push(code);const answer=()=>r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify({status:'success',code,product:{code,product_name:'Product '+code,product_type:'food',nutriments:{}}})}).catch(()=>{});if(p.hold)waiting.push(answer);else await answer();});
 // The fruit model never arrives: compiling it would only take time from what is tested here.
 await p.route('**/model/**',()=>{});
 await p.addInitScript(({A,B,first})=>{const w=globalThis;w.shown=first;w.reads=[];w.holdReads=true;delete w.BarcodeDetector;const c=document.createElement('canvas');c.width=640;c.height=480;const g=c.getContext('2d');setInterval(()=>{g.fillStyle=w.shown===A?'#e01010':w.shown===B?'#1010e0':'#777';g.fillRect(0,0,640,480);},33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
  const Real=Worker;w.Worker=function(u,o){const t=new EventTarget();t.terminate=()=>{};
   if(/instance-worker/.test(String(u))){t.postMessage=m=>setTimeout(()=>t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:[],withheld:[],located:[],verified:0,ms:50}}})),50);return t;}
   if(!/barcode-worker/.test(String(u)))return new Real(u,o);
   t.postMessage=m=>{const d=new Uint8ClampedArray(m.data),i=4*(Math.floor(m.height/2)*m.width+Math.floor(m.width/2)),text=d[i]>150&&d[i+2]<90?A:d[i+2]>150&&d[i]<90?B:null,read={text,answer(){t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:text&&{text,bbox:{x:200,y:180,width:200,height:90}},ms:1}}));}};if(w.holdReads)w.reads.push(read);else setTimeout(read.answer,5);};return t;};
 },{A,B,first});
 await p.goto(`http://127.0.0.1:${server.address().port}/${research?'?instance-recognition=1':''}`);await p.locator('#start').click();if(explicit)await p.locator('#product-mode').click();
 await p.waitForFunction(()=>globalThis.reads.length>0,null,{timeout:15000});
 return {p,errors,asked,release:()=>waiting.splice(0).forEach(f=>f()),waiting,
  // Every picture of A that was taken, also one that still waits for its turn behind another.
  answer:async()=>{for(let i=0;i<5;i++){await p.evaluate(A=>{const w=globalThis,old=w.reads.filter(r=>r.text===A);w.reads=w.reads.filter(r=>r.text!==A);old.forEach(r=>r.answer());},A);await p.waitForTimeout(40);}},freeze:()=>p.locator('#freeze').click(),
  look:()=>p.evaluate(()=>({product:document.querySelector('#stage,.stage')?.classList.contains('product-active')??document.querySelector('.product-active')!==null,pane:!document.querySelector('#product-pane').hidden,name:document.querySelector('#fruit-label').textContent,tag:!document.querySelector('#product-tag').hidden,tagText:document.querySelector('#product-tag').textContent,input:document.querySelector('#barcode-input').value,status:document.querySelector('#product-status').textContent})),
  // From here on every reading is answered at once.
  flow:()=>p.evaluate(()=>{globalThis.holdReads=false;globalThis.reads.splice(0).forEach(r=>r.answer());}),named:code=>p.waitForFunction(n=>document.querySelector('#fruit-label').textContent===n&&document.querySelector('#product-status').textContent.startsWith('Bron'),'Product '+code,{timeout:9000})};
}
const until=async f=>{for(let i=0;i<180&&!f();i++)await new Promise(ok=>setTimeout(ok,50));assert.ok(f(),'it did not happen');};
const clean=(s,explicit,when)=>{assert.equal(s.product,explicit,`${when}: product scan switched`);assert.ok(!s.name.includes(A),`${when}: ${s.name}`);assert.ok(!s.tag,`${when}: label ${s.tagText}`);assert.notEqual(s.input,A,`${when}: code filled in`);},cases={};
for(const research of [false,true])for(const explicit of [true,false]){const kind=(explicit?'explicit':'automatic')+(research?', research path':'');
 cases[`${kind}: read before the pause, answered while frozen`]=async pages=>{const t=await open({explicit,research,pages});await t.freeze();await t.answer();await t.p.waitForTimeout(300);clean(await t.look(),explicit,'frozen');assert.deepEqual(t.asked,[]);
  await t.p.evaluate(B=>{globalThis.shown=B;},B);await t.p.waitForTimeout(120);await t.freeze();await t.flow();await t.named(B);assert.deepEqual(t.asked,[B]);return t;};
 cases[`${kind}: read before the pause, answered after a quick resume`]=async pages=>{const t=await open({explicit,research,pages});await t.p.evaluate(B=>{const f=document.querySelector('#freeze');f.click();globalThis.shown=B;f.click();},B);await t.answer();await t.p.waitForTimeout(150);clean(await t.look(),explicit,'resumed');assert.deepEqual(t.asked,[]);
  await t.flow();await t.named(B);assert.deepEqual(t.asked,[B]);return t;};
 cases[`${kind}: looked up before the pause, product arrives while frozen`]=async pages=>{const t=await open({explicit,research,pages});t.p.hold=true;await t.answer();await until(()=>t.waiting.length);assert.deepEqual(t.asked,[A]);await t.freeze();t.release();await t.p.waitForTimeout(300);clean(await t.look(),true,'frozen');assert.ok(!/ophalen/.test((await t.look()).status),'it does not say it is still looking');
  t.p.hold=false;await t.p.evaluate(B=>{globalThis.shown=B;},B);await t.p.waitForTimeout(120);await t.freeze();await t.flow();await t.named(B);assert.deepEqual(t.asked,[A,B]);return t;};
 cases[`${kind}: looked up before the pause, product arrives after a quick resume`]=async pages=>{const t=await open({explicit,research,pages});t.p.hold=true;await t.answer();await until(()=>t.waiting.length);assert.deepEqual(t.asked,[A]);await t.p.evaluate(B=>{const f=document.querySelector('#freeze');f.click();globalThis.shown=B;f.click();},B);t.release();await t.p.waitForTimeout(150);clean(await t.look(),true,'resumed');
  t.p.hold=false;await t.flow();await t.named(B);assert.deepEqual(t.asked,[A,B]);return t;};
}
const type=async(t,code)=>{await t.p.locator('#barcode-input').fill(code);await t.p.locator('#barcode-form').evaluate(f=>f.requestSubmit());};
cases['typed in while frozen: looked up and shown']=async pages=>{const t=await open({explicit:true,pages});await t.freeze();await type(t,C);await t.named(C);await t.answer();await t.p.waitForTimeout(200);assert.equal((await t.look()).name,'Product '+C);assert.deepEqual(t.asked,[C]);return t;};
cases['typed in, then paused and resumed: the answer still counts']=async pages=>{const t=await open({explicit:true,pages});t.p.hold=true;await type(t,C);await until(()=>t.waiting.length);await t.freeze();await t.freeze();await t.p.waitForTimeout(150);t.release();await t.named(C);assert.deepEqual(t.asked,[C]);return t;};
for(const explicit of [true,false])cases[`photo with a barcode, ${explicit?'explicit':'automatic'}: looked up as before`]=async pages=>{const t=await open({explicit,pages,first:''});const png=await t.p.evaluate(()=>{const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');g.fillStyle='#1010e0';g.fillRect(0,0,640,480);return c.toDataURL('image/png').split(',')[1];});
 await t.flow();await t.p.locator('#file').setInputFiles({name:'b.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await t.named(B);assert.deepEqual(t.asked,[B]);assert.equal((await t.look()).product,true);return t;};
const only=process.env.EAI_CASE,list=Object.entries(cases).filter(([n])=>!only||n.includes(only)),failed=[];
try{await Promise.all([0,1,2].map(async lane=>{for(const [name,run] of list.filter((_,i)=>i%3===lane)){const pages=[];try{const t=await run(pages);assert.deepEqual(t.errors,[]);console.log('ok  ',name);}catch(e){failed.push(name);console.log('FAIL',name,'|',e.message.split('\n')[0]);}finally{for(const c of pages)await c.close();}}}));if(failed.length)throw Error(`${failed.length} of ${list.length} failed`);console.log(`${list.length} barcode pause cases`);
}finally{await browser.close();server.close();}
