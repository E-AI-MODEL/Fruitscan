import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)), port=process.env.FRUITSCAN_INTERFACE_PORT||'8776',url=`http://127.0.0.1:${port}/`;
const server=spawn('python',['-m','http.server',port,'--bind','127.0.0.1','--directory',path.join(root,'dist')],{cwd:root,stdio:'ignore'});let browser;
const shots=process.env.FRUITSCAN_SCREENSHOTS;
const check=async(p,id)=>{
 await p.waitForFunction(id=>{const el=document.querySelector(id);return !el.hidden&&getComputedStyle(el).visibility==='visible'},id);
 const report=await p.evaluate(id=>{const dock=document.querySelector(id),rail=document.querySelector('#rail'),logo=document.querySelector('#panel-toggle'),r=rail.getBoundingClientRect(),l=logo.getBoundingClientRect();return {width:innerWidth,rail:r.toJSON(),logo:l.toJSON(),overflow:document.documentElement.scrollWidth>innerWidth,visible:[...document.querySelectorAll('.dock-row')].filter(el=>!el.hidden&&getComputedStyle(el).visibility!=='hidden').length,buttons:[...dock.querySelectorAll('button:not([hidden])')].map(b=>{const q=b.getBoundingClientRect(),span=b.querySelector('span');return {id:b.id||b.dataset.railLayer,width:q.width,height:q.height,contained:q.left>=r.left&&q.right<=l.left,clipped:span&&span.scrollWidth>span.clientWidth+1}})}},id);
 assert.equal(report.overflow,false);assert.equal(report.visible,1);assert(report.rail.left>=0&&report.rail.right<=report.width+1);for(const b of report.buttons){assert(b.contained,`${id} ${b.id} intersects logo ${JSON.stringify(report)}`);assert(b.height>=44,`${id} ${b.id} touch height`);assert(b.width>=23,`${id} ${b.id} touch width`);assert(!b.clipped,`${id} ${b.id} clipped label`);}return report;
};
try{
 for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 const options={headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']};if(process.env.FRUITSCAN_CHROMIUM_BIN)options.executablePath=process.env.FRUITSCAN_CHROMIUM_BIN;
 browser=await chromium.launch(options);
 for(const [w,h] of [[320,568],[390,664],[430,932],[844,390],[1440,900]]){
  const p=await browser.newPage({viewport:{width:w,height:h},isMobile:w<850,hasTouch:w<850,deviceScaleFactor:1});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/model/model.json',r=>r.abort('failed'));await p.goto(url);await p.locator('#welcome').waitFor({state:'visible'});assert.equal(await p.locator('#rail').isVisible(),false);assert.equal(await p.locator('#camera').evaluate(v=>v.srcObject),null);
  for(const id of ['#welcome-title','#start','#upload-start','#sample','#start-info']){const el=p.locator(id);const b=await el.boundingBox();assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=w+1&&b.y+b.height<=h+1,`${w}x${h}: ${id} offscreen ${JSON.stringify(b)}`);}
  if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`landing-${w}x${h}.png`)});}
  await p.locator('#sample').click();await p.locator('#photo').waitFor({state:'visible'});await p.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0);await check(p,'#dock-bar');
  await p.locator('#layer-switch').click();await check(p,'#layer-dock');if(shots)await p.screenshot({path:path.join(shots,`rail-layers-${w}x${h}.png`)});await p.locator('[data-rail-layer=nutrition]').click();await p.locator('#layer-switch').click();assert.equal(await p.locator('[data-rail-layer=nutrition]').getAttribute('aria-pressed'),'true');await p.locator('#layer-back').click();
  await p.locator('#scan-layer').click();await check(p,'#view-dock');await p.locator('#xray-opacity').fill('0.25');assert.equal(await p.locator('#xray-value').textContent(),'25%');assert.equal(await p.locator('#overlay').evaluate(x=>x.style.opacity),'0.25');await p.locator('#real-opacity').fill('0');assert.equal(await p.locator('#photo').evaluate(x=>x.style.opacity),'0');await p.locator('#real-opacity').fill('1');await p.locator('#view-back').click();
  await p.locator('#source-switch').click();await check(p,'#source-dock');if(shots)await p.screenshot({path:path.join(shots,`rail-source-${w}x${h}.png`)});await p.locator('#panel-toggle').click();await p.waitForFunction(()=>getComputedStyle(document.querySelector('#dock-bar')).visibility==='hidden');assert.equal(await p.locator('#panel-toggle').getAttribute('aria-expanded'),'false');await p.locator('#panel-toggle').click();await check(p,'#dock-bar');await p.locator('#source-switch').click();await p.locator('#home').click();assert.equal(await p.locator('#welcome').isVisible(),true);assert.equal(await p.locator('#rail').isVisible(),false);assert.deepEqual(errors,[]);await p.close();console.log(`PASS interface ${w}x${h}`);
 }
}finally{await browser?.close();server.kill();}
