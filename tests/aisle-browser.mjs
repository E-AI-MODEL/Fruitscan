// Exercise a pan from a crate to a bunch, without putting anyone's camera
// recording into the repository. The browser supplies a synthetic feed and
// detector boxes, including weak frames. The colour and touch code is real.
import {standInWorker} from './detector-stand-in.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const server=spawn('python',['-m','http.server','8792','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const url='http://127.0.0.1:8792/',shots=process.env.FRUITSCAN_SCREENSHOTS;
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined});
 const p=await browser.newPage({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 const errors=[];p.setDefaultTimeout(16000);p.on('pageerror',e=>errors.push(e.message));
 const shot=async n=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:shots+'/'+n+'.png'});}};
 await standInWorker(p,`async()=>({detect:async c=>window.frameKind==='blank'?[]:[{class:window.frameKind,score:window.frameKind==='banana'?.53:.82,bbox:[0,0,c.width,c.height]}]})`);
 await p.route(/\/assets\/dist-[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:'export const ready=async()=>{},io={browserHTTPRequest:()=>({})};'}));
 const names='abcdefghijklmnopqrstuvwxyz'.split('').map(n=>'m as '+n).join(',');
 await p.route(/\/assets\/coco-ssd[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:`const m={load:async()=>({detect:async c=>window.frameKind==='blank'?[]:[{class:window.frameKind,score:window.frameKind==='banana'?.53:.82,bbox:[0,0,c.width,c.height]}]})};export {${names}};`}));
 await p.addInitScript(()=>{
  window.frameKind='apple';
  const c=Object.assign(document.createElement('canvas'),{width:390,height:664}),g=c.getContext('2d');
  const fruit=(x,y,w,h,top,bottom)=>{
   const fill=g.createRadialGradient(x-.32*w,y-.4*h,0,x,y,Math.max(w,h));
   fill.addColorStop(0,top);fill.addColorStop(1,bottom);g.fillStyle=fill;
   g.beginPath();g.ellipse(x,y,w,h,0,0,7);g.fill();
  };
  setInterval(()=>{
   g.fillStyle='#252828';g.fillRect(0,0,c.width,c.height);
   if(window.frameKind==='apple'){
    for(let i=0;i<20;i++)fruit(58+i%4*91,88+Math.floor(i/4)*91,43,44,'#ec4f32','#871826');
   }else if(window.frameKind==='banana'){
    for(let i=0;i<6;i++)fruit(78+i%2*204,118+Math.floor(i/2)*164,57,78,'#f3ed46','#99b126');
   }
  },33);
  navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
 });
 await p.goto(url);await p.locator('#start').tap();
 const check=async(kind,min)=>{
  await p.waitForFunction(([k,n])=>document.querySelectorAll('.peel-spot[data-kind="'+k+'"]').length>=n&&document.querySelector('#quick').dataset.kind===k,[kind,min]);
  assert.equal(await p.locator('#manual-pane').isVisible(),false);
  assert.equal(await p.locator('.target-meter-title:visible').count(),0);
  assert.equal(await p.locator('.peel-spot[data-focus=true]').count(),1);
  assert.match(await p.locator('.quick-fact').innerText(),/kcal.*100 g/);
  const a=await p.locator('#quick').boundingBox(),b=await p.locator('#rail').boundingBox();
  assert.ok(a.y+a.height<=b.y&&a.x>=0&&a.x+a.width<=390);
  await shot('shelf-'+kind);
 };
 await check('apple',15);
 await p.evaluate(()=>{window.frameKind='banana';});
 await check('banana',4);
 assert.equal(await p.locator('.peel-spot[data-kind=apple]').count(),0);
 await p.locator('.peel-spot[data-focus=true]').tap();
 assert.equal(await p.locator('#fruit-label').innerText(),'Banaan');
 assert.ok(await p.locator('#manual-pane').isHidden());
 assert.equal(await p.locator('[data-layer=structure]').getAttribute('aria-pressed'),'true');
 assert.ok(await p.locator('#camera').evaluate(v=>v.paused));
 await shot('shelf-tap');
 await p.locator('#close-inspector').tap();await check('banana',4);
 assert.equal(await p.locator('#camera').evaluate(v=>v.paused),false);
 await p.locator('.quick-info').tap();
 assert.ok(await p.locator('#nutrition-pane').isVisible());
 await p.locator('#change-kind').tap();await p.locator('[data-manual=pear]').tap();
 assert.equal(await p.locator('#fruit-label').innerText(),'Peer');
 await p.locator('#close-inspector').tap();
 await p.evaluate(()=>{window.frameKind='blank';});
 await p.locator('#quick').waitFor({state:'hidden'});await p.waitForTimeout(1400);
 assert.equal(await p.locator('.peel-spot:visible').count(),0);
 assert.ok(await p.locator('#quick').isHidden());assert.deepEqual(errors,[]);
 console.log('PASS multiple markers, no confirmation, tap, resume, correction and empty scene');
}finally{await browser?.close();server.kill();}
