// Identical source pictures and fixed detector boxes enter both views. The standalone
// measurement must retain its real trained contour; the information-only mirror must
// return a current anchored name and condition when available, without contour jobs.
// EAI_DIST: another build. EAI_PARITY_ITEMS: json [{file,kind,box:[x,y,w,h] as shares of the picture}]; EAI_PARITY_REPORT: write all pairs.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const dist=process.env.EAI_DIST||'dist';const engine=JSON.parse(fs.readFileSync(dist+'/product-engine.json')).engine;if(process.env.PRODUCT_ENGINE)assert.equal(engine,process.env.PRODUCT_ENGINE);if(engine==='shipped'){console.log('SKIP contour parity: this build has the shipped detector');process.exit(0);}
const F='public/fixtures/',items=process.env.EAI_PARITY_ITEMS?JSON.parse(fs.readFileSync(process.env.EAI_PARITY_ITEMS)):[['banana-single.jpg','banana',[.03,.1,.94,.8]],['apple_banana.jpg','apple',[.05,.2,.4,.6]],['apple_banana.jpg','banana',[.4,.1,.55,.8]],['banana_orange.jpg','orange',[.5,.2,.45,.6]],['apple_orange_1.jpg','apple',[.02,.15,.48,.7]],['apple_orange_1.jpg','orange',[.5,.15,.48,.7]]].map(([f,kind,box])=>({file:F+f,kind,box}));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.jpg':'image/jpeg','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
// Every picture is 640 by 480 with the photo in it; a whole picture is known by its shape, a part of it gets no answer.
const names=`let q=null;self.onmessage=({data:{id,frame,barcode}})=>{if(!frame)return self.postMessage({id,result:{backend:'wasm'}});if(barcode)return self.postMessage({id,result:{barcode:null,ms:1}});const p=frame.pixels,k=p[0]<8&&p[1]>240&&p[2]<8;let predictions=[];const whole=Math.abs(frame.width/frame.height-4/3)<.01;const bit=n=>{const i=4*((frame.height-3)*frame.width+Math.round((n+.5)*8*frame.width/640));return p[i]>128;};if(whole){let v=0;for(let n=0;n<44;n++)v+=bit(n)?2**n:0;const kind=v%4;v=Math.floor(v/4);const b=[];for(let n=0;n<4;n++){b.push(v%1024/1023);v=Math.floor(v/1024);}if(b[2]>0)predictions=[{class:['apple','banana','orange','carrot'][kind],score:.9,bbox:[b[0]*frame.width,b[1]*frame.height,b[2]*frame.width,b[3]*frame.height]}];}setTimeout(()=>self.postMessage({id,result:{predictions,ms:1,backend:'wasm'}}),60);};`;
const spy=()=>{const post=Worker.prototype.postMessage;(window.top===window?window:parent).pairs??=[];const out=(window.top===window?window:parent).pairs;Worker.prototype.postMessage=function(m,t){if(m?.jobs?.length){const jobs=m.jobs.map(j=>({side:j.side,box:j.box,kind:j.item.class,bbox:j.item.bbox,look:!!j.item.signature,again:!!j.previous,id:j.key})),at=performance.now();this.addEventListener('message',function f({data}){if(data.id!==m.id)return;this.removeEventListener('message',f);jobs.forEach((j,i)=>{const {surface:s,condition:c}=data.result?.fits?.[i]??{};if(!s)return;const a=s.registration?.valid?s.registration.anchors.center:null;out.push({...j,wait:performance.now()-at,ms:data.result.ms,lost:!!s.lost,surface:!!s.mask,valid:!!s.registration?.valid,reason:s.registration?.reason??'',anchor:a&&[s.box[0]+a[0]*s.box[2],s.box[1]+a[1]*s.box[3]],parts:c?.state==='observed'?c.parts:null});});});}return t===undefined?post.call(this,m):post.call(this,m,t);};
 // The camera: photo, and along the lower edge the box and the kind in black and white, for the detector above.
 if(window.top===window){const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');let im=null,bits=[];window.show=async(src,kind,box)=>{im=null;if(src){const i=new Image();i.src=src;await i.decode();let v=['apple','banana','orange','carrot'].indexOf(kind),m=4;for(const b of box){v+=Math.round(b*1023)*m;m*=1024;}bits=Array.from({length:44},(_,n)=>Math.floor(v/2**n)%2);im=i;}};
  setInterval(()=>{g.fillStyle='#777';g.fillRect(0,0,640,480);if(im)g.drawImage(im,0,0,640,468);g.fillStyle='#000';g.fillRect(0,470,640,10);if(im)bits.forEach((b,n)=>{g.fillStyle=b?'#fff':'#000';g.fillRect(n*8,470,8,10);});},40);window.camera=()=>c.captureStream(25);navigator.mediaDevices.getUserMedia=async()=>window.camera();}};
const host=`<!doctype html><video id="anatomy" muted autoplay playsinline></video><script>let frame,first=window.camera();anatomy.srcObject=first;window.state='';window.latest=[];window.eaiProductSession={version:2,borrow(w){return w===frame?.contentWindow?new MediaStream(first.getVideoTracks().map(t=>t.clone())):null;},regions:()=>[],present(w,i,s){state=s;latest=i;}};window.openScan=()=>{frame=document.createElement('iframe');frame.src='/fruitscan/?mirror=2';frame.style='width:390px;height:664px;opacity:0';document.body.append(frame);};</script>`;
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/tools/anatomie/labs/anatomiespiegel/'){r.setHeader('content-type','text/html');return r.end(host);}if(/produce-worker|mirror-detector-worker/.test(u)){r.setHeader('content-type','text/javascript');return r.end(names);}let f=u.startsWith('/item/')?items[+u.slice(6)].file:path.join(dist,u.replace(/^\/fruitscan/,''));if(f.endsWith('/')||f===dist)f=path.join(dist,'index.html');if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'image/jpeg');fs.createReadStream(f).pipe(r);});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const box=b=>[b[0]*640,b[1]*480,b[2]*640,b[3]*480];
async function run(kind){
 const p=await browser.newPage({viewport:{width:640,height:480}}),got=[],workers=[];p.setDefaultTimeout(60000);await p.addInitScript(spy);p.on('worker',w=>workers.push(w.url()));
 if(kind==='page'){await p.goto(base+'/fruitscan/');await p.waitForTimeout(500);await p.locator('#start').click();}
 else{await p.goto(base+'/tools/anatomie/labs/anatomiespiegel/');await p.evaluate(()=>openScan());await p.waitForFunction(()=>state==='ready');}
 const labels={apple:'Appel',banana:'Banaan',orange:'Sinaasappel',carrot:'Wortel'};
 for(let i=0;i<items.length;i++){
  await p.evaluate(()=>show(null));
  if(kind==='page')await p.waitForTimeout(1500);
  else await p.waitForFunction(()=>latest.length===0,null,{timeout:5000});
  await p.evaluate(([i,k,b])=>{pairs.length=0;return show('/item/'+i,k,b);},[i,items[i].kind,items[i].box]);
  if(kind==='page'){
   await p.waitForFunction(()=>pairs.length>=3,null,{timeout:6000}).catch(()=>{});
   got.push(await p.evaluate(()=>pairs.slice(0,6)));
  }else{
   const name=labels[items[i].kind];await p.waitForFunction(name=>latest.some(q=>q.name===name),name,{timeout:10000});
   const report=await p.evaluate(()=>({latest,pairs:[...pairs],state}));
   assert.equal(report.state,'ready');assert.equal(report.pairs.length,0,'information-only mirror must not request contours');
   const item=report.latest.find(q=>q.name===name);assert.ok(item,'current known name stays visible');
   assert.ok(item.properties.length&&item.properties.every(q=>q.name));
   const [x,y,w,h]=items[i].box,margin=.15*Math.max(w,h);
   assert.ok(item.anchor.every(Number.isFinite)&&item.anchor[0]>=Math.max(0,x-margin)&&item.anchor[0]<=Math.min(1,x+w+margin)&&item.anchor[1]>=Math.max(0,y-margin)&&item.anchor[1]<=Math.min(1,y+h+margin),'anchor belongs to the source box');
   const parts=item.condition.parts;assert.ok(Array.isArray(parts)&&parts.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
   if(parts.length)assert.ok(Math.abs(parts.reduce((a,b)=>a+b,0)-1)<1e-6,'visible colour distribution');
   got.push({item,contourJobs:report.pairs.length});
  }
 }
 if(kind==='mirror'){assert.ok(!workers.some(u=>u.includes('surface-worker')),'no trained reconstruction worker in the mirror');await p.evaluate(()=>show(null));await p.waitForFunction(()=>latest.length===0,null,{timeout:5000});}
 else assert.ok(workers.some(u=>u.includes('surface-worker')),'the standalone contour worker remains active');
 await p.close();return got;
}
try{
 const [page,mirror]=await Promise.all([run('page'),run('mirror')]),rows=items.map((it,i)=>({kind:it.kind,want:box(it.box),page:page[i],mirror:mirror[i]}));
 if(process.env.EAI_PARITY_REPORT)fs.writeFileSync(process.env.EAI_PARITY_REPORT,JSON.stringify(rows));
 for(const r of rows){const a=r.page[0];assert.ok(a,'standalone was measured by the real contour worker');assert.equal(a.kind,r.kind);assert.equal(r.mirror.contourJobs,0);}
 console.log('PASS distinct rendering contracts:',rows.length,'standalone contours and anchored mirror observations');
}finally{await browser.close();server.close();}
