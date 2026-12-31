import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fruit-mirror-'));
const host=path.join(root,'tools/anatomie/labs/anatomiespiegel');fs.mkdirSync(host,{recursive:true});
fs.symlinkSync(path.resolve('dist'),path.join(root,'fruitscan'),'dir');
fs.writeFileSync(path.join(host,'index.html'),`<button id="open">Producten</button><script>
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=480;const g=canvas.getContext('2d');
 setInterval(()=>{g.fillStyle='#484a47';g.fillRect(0,0,320,480);},33);
 const original=canvas.captureStream(30);let frame,clone;window.original=original;window.clones=[];window.cameraCalls=0;
 function remove(){clone?.getTracks().forEach(t=>t.stop());frame?.remove();frame=null;}
 window.eaiProductSession={version:1,borrow(c){if(c!==frame?.contentWindow)return null;clone?.getTracks().forEach(t=>t.stop());clone=new MediaStream(original.getVideoTracks().map(t=>t.clone()));window.clones.push(...clone.getTracks());return clone;},back(c){if(c===frame?.contentWindow)remove();},stop(c){if(c===frame?.contentWindow){remove();original.getTracks().forEach(t=>t.stop());}}};
 document.querySelector('#open').onclick=()=>{frame=document.createElement('iframe');frame.id='product-frame';frame.allow="camera 'none'; microphone 'none'";frame.src='/fruitscan/?mirror=1';frame.style='width:390px;height:664px';document.body.append(frame);};
 </script>`);
const server=spawn('python',['-m','http.server','8793','--bind','127.0.0.1','--directory',root],{stdio:'ignore'});const url='http://127.0.0.1:8793';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined});
 const p=await browser.newPage({viewport:{width:430,height:760},hasTouch:true});
 await p.addInitScript(()=>{if(window.parent!==window&&navigator.mediaDevices){navigator.mediaDevices.getUserMedia=async()=>{parent.cameraCalls++;throw Error('embedded scanner must borrow');};}});
 await p.goto(url+'/tools/anatomie/labs/anatomiespiegel/');await p.locator('#open').click();
 const f=p.frameLocator('#product-frame');
 await f.locator('#stage[data-mode=live][data-mirror-embedded=true]').waitFor({timeout:40000});
 assert.ok(await f.locator('#mirror-return').isVisible());assert.equal(await p.evaluate(()=>cameraCalls),0);
 await f.locator('#mirror-return').click();await p.locator('#product-frame').waitFor({state:'detached'});
 assert.ok(await p.evaluate(()=>original.active&&clones.every(t=>t.readyState==='ended')));
 await p.locator('#open').click();await f.locator('#stage[data-mode=live]').waitFor({timeout:40000});
 await f.locator('#source-switch').click();await f.locator('#home').click();await p.locator('#product-frame').waitFor({state:'detached'});
 assert.ok(await p.evaluate(()=>!original.active&&clones.every(t=>t.readyState==='ended')&&cameraCalls===0));
 console.log('PASS embedded scanner borrows camera, returns without stopping original, stop releases both');
}finally{await browser?.close();server.kill();fs.rmSync(root,{recursive:true,force:true});}
