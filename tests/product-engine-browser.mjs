// The product engine as built, in both entrances, with real workers and models: public photos, a simulated camera, synthetic motion.
// Which engine is in dist is read from dist/product-engine.json. PRODUCT_ENGINE=contour or combined refuses any other.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const built=JSON.parse(fs.readFileSync('dist/product-engine.json')),trained=built.engine!=='shipped',pair=built.engine==='combined',types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.jpg':'image/jpeg','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
if(process.env.PRODUCT_ENGINE)assert.equal(built.engine,process.env.PRODUCT_ENGINE);console.log('Engine in dist:',built.engine);
// Holds back the model files as long as `hold` says, to stop a scan while it is still loading.
let hold=Promise.resolve(),asked=[];
const host=`<!doctype html><video id="anatomy" muted autoplay playsinline></video><script>
 const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d'),im=new Image();im.src='/fruitscan/fixtures/banana-single.jpg';window.scene='banana';window.beats=[];window.longest=0;let was=performance.now();setInterval(()=>{const n=performance.now();longest=Math.max(longest,n-was);was=n;beats.push(n)},40);
 const draw=()=>{const t=performance.now()/1000;g.fillStyle='#777';g.fillRect(0,0,640,480);if(scene==='banana'){const k=Math.min(520/im.width,400/im.height);g.drawImage(im,320-im.width*k/2+30*Math.sin(t*1.5),240-im.height*k/2,im.width*k,im.height*k);}};
 im.onload=()=>{draw();setInterval(draw,33);window.original=c.captureStream(30);anatomy.srcObject=original;};
 window.clones=[];window.cameraCalls=0;window.latest=[];window.reports=0;window.states=[];let frame;
 window.eaiProductSession={version:2,borrow(w){if(w!==frame?.contentWindow)return null;const s=new MediaStream(original.getVideoTracks().map(t=>t.clone()));clones.push(...s.getTracks());return s;},regions:()=>[],present(w,items,state){if(w===frame?.contentWindow){latest=items;reports++;states.push(state);}}};
 window.openScan=()=>{frame=document.createElement('iframe');frame.id='product-frame';frame.src='/fruitscan/?mirror=2';frame.style='position:absolute;width:390px;height:664px;opacity:0';document.body.append(frame);};
 window.closeScan=()=>{frame.remove();frame=null;latest=[];};
</script>`;
const server=http.createServer(async(q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/tools/anatomie/labs/anatomiespiegel/'){r.setHeader('content-type','text/html');return r.end(host);}
 let f=path.join('dist',u.replace(/^\/fruitscan/,''));if(f.endsWith('/'))f+='index.html';if(f==='dist')f='dist/index.html';if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}if(/produce-model|\/model\//.test(u)){asked.push(u);await hold;}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const watch=(p,seen)=>{p.on('worker',w=>seen.workers.push(w.url()));p.on('pageerror',e=>seen.errors.push(e.message));p.on('request',q=>{if(/^http/.test(q.url())&&!q.url().startsWith(base))seen.outside.push(q.url());});p.setDefaultTimeout(60000);};
const count=(seen,name)=>seen.workers.filter(w=>w.includes(name)).length;
try{
 // The page of its own.
 {const seen={workers:[],errors:[],outside:[]},p=await browser.newPage({viewport:{width:390,height:844}});watch(p,seen);
  await p.addInitScript(()=>{window.calls=0;window.scene='both';navigator.mediaDevices.getUserMedia=async()=>{calls++;const load=async s=>{const i=new Image();i.src=s;await i.decode();return i;},one=await load('/fruitscan/fixtures/banana-single.jpg'),two=await load('/fruitscan/fixtures/banana_orange.jpg');const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');
   const draw=()=>{const t=performance.now()/1000;g.fillStyle='#777';g.fillRect(0,0,640,480);const i=scene==='both'?two:scene==='one'?one:null;if(i){const k=Math.min(520/i.width,400/i.height);g.drawImage(i,320-i.width*k/2+25*Math.sin(t*1.5),240-i.height*k/2,i.width*k,i.height*k);}};draw();setInterval(draw,33);return c.captureStream(30);};});
  await p.goto(base+'/fruitscan/');const names=()=>p.evaluate(()=>[...document.querySelectorAll('.target')].filter(e=>!e.hidden).map(e=>e.querySelector('.target-name').textContent));
  assert.equal(await p.locator('#stage').getAttribute('data-product-engine'),trained?'enabled':null);await p.locator('#start').click();
  if(trained){
   await p.waitForFunction(()=>{const n=[...document.querySelectorAll('.target')].filter(e=>!e.hidden).map(e=>e.textContent);return n.some(t=>t.includes('Banaan'))&&n.some(t=>t.includes('Sinaasappel'));});
   await p.waitForFunction(()=>[...document.querySelectorAll('.target')].some(e=>!e.hidden&&e.dataset.contourSource==='outline'&&e.querySelector('.target-meter').dataset.unknown==='false'));
   // Name and reference value are there without a tap: no choice is asked and the camera goes on.
   await p.waitForFunction(()=>/kcal.*100 g/.test(document.querySelector('.quick-fact').innerText));assert.ok(await p.evaluate(()=>!document.querySelector('#camera').paused&&document.querySelector('#manual-pane').hidden),'no confirmation asked');
   assert.equal(count(seen,'produce-worker'),pair?1:0);assert.equal(count(seen,'surface-worker'),1);assert.equal(count(seen,'mirror-detector-worker'),1);assert.equal(asked.some(u=>u.includes('produce.onnx')),pair,'a second detector is only fetched where it is used');
   await p.evaluate(()=>scene='none');await p.waitForFunction(()=>![...document.querySelectorAll('.target')].some(e=>!e.hidden),null,{timeout:4000});await p.waitForTimeout(1500);assert.deepEqual(await names(),[]);
   // Away while an analysis is on its way: its answer shows nothing on the start page, and the camera is off.
   await p.evaluate(()=>scene='one');await p.waitForFunction(()=>[...document.querySelectorAll('.target')].some(e=>!e.hidden));const track=await p.evaluateHandle(()=>document.querySelector('#camera').srcObject.getTracks()[0]);await p.evaluate(()=>document.querySelector('#home').click());await p.waitForTimeout(1200);
   assert.deepEqual(await names(),[]);assert.equal(await track.evaluate(t=>t.readyState),'ended');assert.equal(await p.evaluate(()=>calls),1);
   await p.locator('#start').click();await p.waitForFunction(()=>[...document.querySelectorAll('.target')].some(e=>!e.hidden&&e.textContent.includes('Banaan')));
  }
  if(trained){const p2=await browser.newPage({viewport:{width:390,height:844}}),s2={workers:[],errors:[],outside:[]};watch(p2,s2);await p2.route('**/surface-worker*',r=>r.fulfill({contentType:'text/javascript',body:"self.onmessage=({data})=>self.postMessage({id:data.id,error:'gone'})"}));
   await p2.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{const i=new Image();i.src='/fruitscan/fixtures/banana-single.jpg';await i.decode();const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');setInterval(()=>{g.fillStyle='#777';g.fillRect(0,0,640,480);g.drawImage(i,60,40,520,400);},33);return c.captureStream(30);};});
   await p2.goto(base+'/fruitscan/');await p2.locator('#start').click();await p2.waitForFunction(()=>[...document.querySelectorAll('.target')].some(e=>!e.hidden&&e.textContent.includes('Banaan')));await p2.waitForTimeout(2500);
   assert.deepEqual(await p2.evaluate(()=>[...document.querySelectorAll('.target')].filter(e=>!e.hidden).map(e=>[e.dataset.contourSource,e.querySelector('.target-meter').dataset.unknown])),[['none','true']],'the name stays, without colours or a second opinion');assert.deepEqual(s2.errors,[]);await p2.close();}
  assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.outside,[]);await p.close();console.log('PASS page of its own');}
 // The mirror.
 {const seen={workers:[],errors:[],outside:[]},p=await browser.newPage({viewport:{width:430,height:760}});watch(p,seen);await p.addInitScript(()=>{if(window.parent!==window)navigator.mediaDevices.getUserMedia=async()=>{parent.cameraCalls++;throw Error('must borrow');};});
  await p.goto(base+'/tools/anatomie/labs/anatomiespiegel/');await p.waitForFunction(()=>window.original&&anatomy.readyState>=2);
  const off=async why=>{const n=await p.evaluate(()=>reports);await p.waitForTimeout(1500);assert.ok(await p.evaluate(n=>reports===n&&latest.length===0&&clones.length>0&&clones.every(t=>t.readyState==='ended')&&original.active&&!anatomy.paused,n),why);assert.equal(p.workers().length,0,why+': no worker left');};
  // Stopped while the models are still loading.
  let go;asked=[];hold=new Promise(r=>go=r);await p.evaluate(()=>openScan());for(let i=0;i<200&&!asked.length;i++)await p.waitForTimeout(50);assert.ok(asked.length,'the model was asked for');await p.waitForFunction(()=>states.includes('loading'));await p.evaluate(()=>closeScan());go();await off('stopped while loading');
  // Stopped with a request on its way; started again.
  await p.evaluate(()=>{longest=0;openScan();});await p.waitForFunction(()=>latest.some(o=>o.name==='Banaan'&&o.condition?.parts?.length));assert.ok(await p.evaluate(()=>cameraCalls===0&&!states.includes('failed')));
  assert.equal(count(seen,'produce-worker')>0,pair);assert.ok(count(seen,'mirror-detector-worker')>0);assert.equal(count(seen,'surface-worker'),0,'no reconstruction worker in the mirror');
  const longest=await p.evaluate(()=>longest);await p.evaluate(()=>closeScan());await off('stopped while scanning');
  await p.evaluate(()=>openScan());await p.waitForFunction(()=>latest.some(o=>o.name==='Banaan'));await p.evaluate(()=>scene='none');await p.waitForFunction(()=>!latest.length,null,{timeout:4000});await p.waitForTimeout(1500);assert.equal(await p.evaluate(()=>latest.length),0);
  // Information-only mirror: neither labels nor observed colour depends on the standalone contour worker.
  if(trained){await p.evaluate(()=>closeScan());await off('stopped on an empty picture');await p.route('**/surface-worker*',r=>r.fulfill({contentType:'text/javascript',body:"self.onmessage=({data})=>self.postMessage({id:data.id,error:'gone'})"}));await p.evaluate(()=>{scene='banana';states.length=0;openScan();});await p.waitForFunction(()=>latest.some(o=>o.name==='Banaan'&&o.condition?.parts?.length),null,{timeout:20000});assert.ok(await p.evaluate(()=>!states.includes('failed')&&latest.some(o=>o.name==='Banaan'&&o.condition?.parts?.length)));assert.equal(count(seen,'surface-worker'),0,'information mode never starts the contour worker');}
  assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.outside,[]);await p.close();console.log('PASS mirror; host timer waited at most',Math.round(longest),'ms while loading and scanning');}
}finally{await browser.close();server.close();}
