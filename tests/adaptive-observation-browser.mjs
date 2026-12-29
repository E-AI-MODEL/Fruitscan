import {chromium} from 'playwright';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {spawn,execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),temp=fs.mkdtempSync(path.join(process.env.EAI_ADAPTIVE_TMP||os.tmpdir(),'adaptive-camera-')),cam=path.join(temp,'banana-motion.y4m');
// A transformed real source image gives repeatable movement, not an actual human camera recording.
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-loop','1','-i',path.join(root,'public/fixtures/banana-single.jpg'),'-vf',"scale=360:480,rotate='if(lt(t,2),0,0.12*sin(2*PI*(t-2)/4))':ow=iw:oh=ih:fillcolor=0xc6c6c6,pad=408:528:24:24:color=0xc6c6c6,crop=360:480:x='24+if(lt(t,2),0,12*sin(2*PI*(t-2)/4))':y='24+if(lt(t,2),0,12*cos(2*PI*(t-2)/4))',format=yuv420p",'-r','12','-t','8','-y',cam]);
const port=process.env.EAI_ADAPTIVE_PORT||'8897',url=`http://127.0.0.1:${port}/`,server=spawn('python',['-m','http.server',port,'--bind','127.0.0.1','--directory',path.resolve(root,'dist')],{cwd:root,stdio:'ignore'});let browser;const report={method:'Real photograph through actual shipped detector and simulated browser camera. Sample anchor-colour overlap diagnostic; not measured ground truth or physical phone latency.',modes:{}};
async function read(p){return p.evaluate(()=>{
 const stage=document.querySelector('#stage'),v=document.querySelector('#camera'),el=document.querySelector('.target[data-registration=registered]'),feed=document.querySelector('#feed-canvas'),stats=stage.dataset.adaptiveStats?JSON.parse(stage.dataset.adaptiveStats):null;
 if(!el)return {registered:false,stats,mode:stage.dataset.mode,videoTime:v.currentTime};
 const a=el.dataset.anchor?JSON.parse(el.dataset.anchor):null;let onColour=null;
 if(a&&!feed.hidden&&feed.clientWidth&&feed.clientHeight){const [x,y]=a,xx=Math.round(x*feed.width/feed.clientWidth),yy=Math.round(y*feed.height/feed.clientHeight);if(xx>=4&&yy>=4&&xx<feed.width-4&&yy<feed.height-4){const d=feed.getContext('2d',{willReadFrequently:true}).getImageData(xx-3,yy-3,7,7).data;let count=0;for(let i=0;i<d.length;i+=4){if(Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>17&&d[i+2]<Math.max(d[i],d[i+1])-12)count++}onColour=count>6}}
 return {registered:true,source:el.dataset.contourSource,name:el.querySelector('.target-name').textContent,landmarks:Number(el.dataset.landmarks),onColour,stats,mode:stage.dataset.mode,videoTime:v.currentTime};
 })}
try{
 for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch({headless:true,executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+cam,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const mode of ['baseline','adaptive']){
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,permissions:['camera']});const outside=[],errors=[],workers=[],weights=[];
  p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))outside.push(r.url());if(r.url().includes('research-weights')||r.url().endsWith('.onnx'))weights.push(r.url());if(r.url().includes('adaptive-observation-worker'))workers.push(r.url())});
  p.on('worker',w=>{if(w.url().includes('adaptive-observation-worker'))workers.push(w.url());});p.on('pageerror',e=>errors.push(String(e)));await p.goto(url+(mode==='adaptive'?'?adaptive-observed=1':''));
  if(await p.locator('#about').evaluate(x=>x.open))await p.locator('#close-about').click();
  await p.locator('#sample').click();await p.locator('.target[data-registration=registered]').waitFor({timeout:60000});
  if(mode==='adaptive')await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('#stage').dataset.adaptiveStats||'{}');return s.accepted+s.withheld+s.errors>0},undefined,{timeout:20000});
  const photo=await read(p);assert.equal(photo.name,'Banaan');
  // Count actual accepted current-frame worker results; no proof by UI colour alone.
  await p.locator('#source-switch').click();await p.locator('#rail-camera').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.mode==='live');
  const samples=[];for(let i=0;i<52;i++){samples.push(await read(p));await p.waitForTimeout(140)}
  const reg=samples.filter(x=>x.registered),on=reg.filter(x=>x.onColour===true),ad=reg.filter(x=>x.source==='adaptive-observed');
  await p.locator('#freeze').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.mode==='paused');await p.waitForTimeout(450);const paused=await read(p);
  await p.locator('#freeze').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.mode==='live');await p.waitForTimeout(250);const resumed=await read(p);
  await p.locator('#source-switch').click();await p.locator('#home').click();await p.waitForTimeout(400);assert.equal(await p.locator('.target').count(),0);
  
  const summary={sampleCount:samples.length,registered:reg.length,onColour:on.length,adaptiveVisible:ad.length,adaptiveOnColour:ad.filter(x=>x.onColour===true).length,adaptiveStats:samples.at(-1)?.stats,photo,paused,resumed,workerRequests:workers.length,homeCleared:true};report.modes[mode]={summary,samples,errors,outside,weights};console.log(mode,JSON.stringify(summary));assert.deepEqual(errors,[]);assert.deepEqual(weights,[]);assert.deepEqual(outside,[]);assert.equal(mode==='baseline',workers.length===0);if(mode==='adaptive')assert(photo.stats.accepted+photo.stats.withheld>0,'real adaptive worker returned a decision');await p.close();
 }
}finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});if(process.env.EAI_ADAPTIVE_BROWSER_REPORT)fs.writeFileSync(process.env.EAI_ADAPTIVE_BROWSER_REPORT,JSON.stringify(report,null,2))}
