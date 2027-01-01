// Deterministic detector stand-in, real camera canvas and live overview.
// A weak observation in the rescue crop must reach the current visual layer,
// rather than requiring an additional full-frame detector hit.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
const dir=process.env.FRUITSCAN_DIST??'dist';
if(JSON.parse(readFileSync(dir+'/product-engine.json','utf8')).engine!=='shipped'){console.log('SKIP shipped detector quick-layer regression (separate trained engine path)');process.exit(0);}
const server=spawn('python',['-m','http.server','8791','--bind','127.0.0.1','--directory',dir],{stdio:'ignore'}),url='http://127.0.0.1:8791/';let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await p.route(/\/assets\/dist-[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:'export const ready=async()=>{},io={browserHTTPRequest:()=>({})};'}));
 const names='abcdefghijklmnopqrstuvwxyz'.split('').map(n=>'m as '+n).join(',');
 await p.route(/\/assets\/coco-ssd[^/]*\.js$/,r=>r.fulfill({contentType:'text/javascript',body:`const m={load:async()=>({detect:async c=>{if(c.width>500||window.blank)return [];window.rescueCalls++;return [{class:'banana',score:.53,bbox:[6,6,c.width-12,c.height-12]}]}})};export {${names}};`}));
 await p.addInitScript(()=>{window.rescueCalls=0;window.blank=false;
  const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');
  function draw(){g.fillStyle='#252828';g.fillRect(0,0,c.width,c.height);if(window.blank)return;for(let i=0;i<4;i++){const x=200+i%2*190,y=160+Math.floor(i/2)*160;const fill=g.createRadialGradient(x-12,y-14,0,x,y,60);fill.addColorStop(0,'#f3ed46');fill.addColorStop(1,'#99b126');g.fillStyle=fill;g.beginPath();g.ellipse(x,y,48,57,0,0,7);g.fill();}}
  draw();setInterval(draw,33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
 });
 await p.goto(url);await p.locator('#start').click();await p.waitForFunction(()=>window.rescueCalls>0&&document.querySelectorAll('.peel-spot[data-kind=banana]').length>0,{},{timeout:20000});
 assert.ok(await p.locator('#quick').isVisible());assert.equal(await p.locator('#manual-pane').isVisible(),false);
 await p.evaluate(()=>{window.blank=true;});await p.locator('#quick').waitFor({state:'hidden',timeout:6000});
 console.log('PASS crop-only detector evidence reaches live overview and blank frame removes it');
}finally{await browser?.close();server.kill();}
