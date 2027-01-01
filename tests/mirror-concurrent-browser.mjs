import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fruit-concurrent-'));
const host=path.join(root,'tools/anatomie/labs/anatomiespiegel');fs.mkdirSync(host,{recursive:true});
fs.symlinkSync(path.resolve('dist'),path.join(root,'fruitscan'),'dir');
fs.writeFileSync(path.join(host,'index.html'),`<button id="open">Producten</button><button id="close">Uit</button><video id="anatomy" muted autoplay playsinline></video><script>
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d');canvas.width=640;canvas.height=480;let frame,clone,original;window.blank=false;window.beats=0;setInterval(()=>beats++,40);
 const picture=new Image();picture.src='/fruitscan/fixtures/banana-single.jpg';
 picture.onload=()=>{canvas.width=picture.naturalWidth;canvas.height=picture.naturalHeight;g.drawImage(picture,0,0);original=canvas.captureStream(10);document.querySelector('#anatomy').srcObject=original;setInterval(()=>{if(blank){g.fillStyle='#777';g.fillRect(0,0,canvas.width,canvas.height);}else g.drawImage(picture,0,0)},100)};
 window.clones=[];window.cameraCalls=0;window.latest=[];window.reports=0;window.states=[];
 window.eaiProductSession={version:2,borrow(c){if(c!==frame?.contentWindow||!original)return null;clone=new MediaStream(original.getVideoTracks().map(t=>t.clone()));clones.push(...clone.getTracks());return clone;},regions(){return [[.06,.22,.15,.24]]},present(c,items,state){if(c===frame?.contentWindow){latest=items;reports++;states.push(state)}}};
 document.querySelector('#open').onclick=()=>{frame=document.createElement('iframe');frame.id='product-frame';frame.allow="camera 'none'; microphone 'none'";frame.src='/fruitscan/?mirror=2';frame.style='position:absolute;width:390px;height:664px;opacity:0;pointer-events:none';document.body.append(frame);};
 document.querySelector('#close').onclick=()=>{clone?.getTracks().forEach(t=>t.stop());frame?.remove();frame=null;latest=[]};
 </script>`);
const server=spawn('python',['-m','http.server','8794','--bind','127.0.0.1','--directory',root],{stdio:'ignore'});const url='http://127.0.0.1:8794';let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:430,height:760},hasTouch:true});const workers=[];p.on('worker',w=>workers.push(w.url()));
 await p.addInitScript(()=>{if(window.parent!==window&&navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{parent.cameraCalls++;throw Error('embedded scanner must borrow')};});
 await p.goto(url+'/tools/anatomie/labs/anatomiespiegel/');await p.waitForFunction(()=>document.querySelector('#anatomy').readyState>=2);await p.locator('#open').click();
 const beats0=await p.evaluate(()=>beats);await p.waitForFunction(()=>latest.some(o=>o.name==='Banaan'&&o.properties.length&&o.anchor.every(x=>x>=0&&x<=1)),null,{timeout:65000});
 await p.waitForFunction(()=>latest.some(o=>o.name==='Banaan'&&o.condition?.parts?.length===4&&o.condition.parts.every(Number.isFinite)),null,{timeout:20000});
 assert.ok(await p.evaluate(()=>document.querySelector('#anatomy').srcObject.active&&clones.every(t=>t.readyState==='live')&&cameraCalls===0));
 assert.ok(workers.some(x=>x.includes('mirror-detector-worker')),'recognition uses real worker');
 // The information-only mirror must never start the trained contour or standalone renderer workers.
 assert.ok(!workers.some(x=>/surface-worker/.test(x)),'mirror does not start a trained contour worker');
 assert.equal(await p.frameLocator('#product-frame').locator('#camera').getAttribute('data-product-backend'),'wasm','the combined scan does not compete for the anatomy GPU');
 assert.ok(await p.evaluate(b=>beats>b+3&&states.includes('loading')&&states.includes('ready')&&!states.includes('failed'),beats0));
 await p.evaluate(()=>blank=true);await p.waitForFunction(()=>latest.length===0,null,{timeout:3500});
 assert.ok(await p.evaluate(()=>document.querySelector('#anatomy').srcObject.active));
 await p.locator('#close').click();await p.locator('#product-frame').waitFor({state:'detached'});
 const before=await p.evaluate(()=>reports);await p.waitForTimeout(500);
 assert.ok(await p.evaluate(()=>document.querySelector('#anatomy').srcObject.active&&clones.every(t=>t.readyState==='ended')&&latest.length===0));
 assert.equal(await p.evaluate(()=>reports),before);
 assert.ok(!workers.some(x=>/surface-worker/.test(x)),'no contour worker starts later');
 console.log('PASS real worker reports banana, clears a blank picture, host timer continues, one camera, no reports after disabling');
}finally{await browser?.close();server.kill();fs.rmSync(root,{recursive:true,force:true});}
