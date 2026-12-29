import {chromium} from 'playwright';
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url)),input=process.env.EAI_ADAPTIVE_NEW_SOURCE,out=process.env.EAI_ADAPTIVE_NEW_REPORT;
if(!input||!out)throw Error('source and report paths required');
const ann=JSON.parse(fs.readFileSync(path.join(input,'annotations.json')));
const port='8898',url=`http://127.0.0.1:${port}/`,server=spawn('python',['-m','http.server',port,'--bind','127.0.0.1','--directory',path.join(root,'dist-metrics')],{cwd:root,stdio:'ignore'});let browser;const rows=[],scenes=[];
function inside(p,poly){let v=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [x,y]=poly[i],[a,b]=poly[j];if((y>p[1])!==(b>p[1])&&p[0]<(a-x)*(p[1]-y)/(b-y)+x)v=!v;}return v;}
function checkPoint(p,b){return p[0]>=b[0]&&p[0]<=b[0]+b[2]&&p[1]>=b[1]&&p[1]<=b[1]+b[3]}
try{
 for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch({headless:true,executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const mode of ['baseline','adaptive']){
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});const errors=[],weights=[];
  p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(r.url().includes('research-weights')||r.url().endsWith('.onnx'))weights.push(r.url())});
  await p.goto(url+'?adaptive-metrics=1'+(mode==='adaptive'?'&adaptive-observed=1':''));
  if(await p.locator('#about').evaluate(x=>x.open))await p.locator('#close-about').click();
  for(const [name,q] of Object.entries(ann.photos)){
   const t=Date.now(),f=path.join(input,name.replace(/\.jpg$/,'-input.jpg'));
   await p.locator('#file').setInputFiles(f);
   await p.waitForFunction(()=>document.querySelector('#stage').dataset.mode==='photo'&&/^(\d+ object|Zoek fruit|Richt op één banaan)/.test(document.querySelector('#status').textContent),undefined,{timeout:90000});
   // Let the single-inflight worker visit at most three stable targets.
   await p.waitForTimeout(1000);
   const v=await p.evaluate(()=>({status:document.querySelector('#status').textContent,stats:JSON.parse(document.querySelector('#stage').dataset.adaptiveStats||'null'),targets:[...document.querySelectorAll('.target')].map(e=>({label:e.dataset.metricClass,polygon:JSON.parse(e.dataset.metricPolygon||'[]'),box:JSON.parse(e.dataset.metricBox||'[]'),origin:e.dataset.contourSource,registered:e.dataset.registration==='registered'}))}));
   const [w,h]=q.view;
   for(const [kind,x,y] of q.points){const pt=[x/w,y/h];const boxed=v.targets.filter(z=>z.box.length===4&&checkPoint(pt,z.box));const covered=v.targets.filter(z=>z.registered&&z.polygon.length>=3&&inside(pt,z.polygon));rows.push({mode,scene:q.group,kind,x,y,correct_box:boxed.some(z=>z.label===kind),any_box:boxed.length>0,correct_overlay:covered.some(z=>z.label===kind),wrong_overlay:covered.some(z=>z.label!==kind),adaptive_correct_overlay:covered.some(z=>z.label===kind&&z.origin==='adaptive-observed')});}
   scenes.push({mode,scene:q.group,status:v.status,detected:v.targets.length,registered:v.targets.filter(t=>t.registered).length,adaptive:v.targets.filter(t=>t.origin==='adaptive-observed').length,stats:v.stats,elapsed_wall_ms:Date.now()-t});
   console.log(mode,q.group,JSON.stringify(scenes.at(-1)));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(weights,[]);await p.close();
 }
}finally{await browser?.close();server.kill();const summary={};for(const mode of ['baseline','adaptive']){const a=rows.filter(x=>x.mode===mode);summary[mode]={selected_points:a.length,any_box:a.filter(x=>x.any_box).length,correct_box:a.filter(x=>x.correct_box).length,correct_overlay:a.filter(x=>x.correct_overlay).length,wrong_overlay:a.filter(x=>x.wrong_overlay).length,adaptive_correct_overlay:a.filter(x=>x.adaptive_correct_overlay).length};}fs.writeFileSync(out,JSON.stringify({method:ann.method,scenes,rows,summary},null,2));console.log(JSON.stringify(summary));}
