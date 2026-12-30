// Moving camera on the built page (npm run build first): node tests/instance-follow-browser.mjs
// SIMULATED picture and a stand-in worker that needs 550 ms per analysis. It measures the real app:
// where the label's box is compared with where the item is at that moment, gaps in the label, and
// how long a label stays after its item is covered. No model files are needed.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const url=`http://127.0.0.1:${server.address().port}/?instance-recognition=1&adaptive-metrics=1`,browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{});
// At full speed and with the processor slowed four times, where frames come in jerks. The limits are
// the same for both; a speed that misses them is reported with its measured bottleneck and fails.
const speeds=(process.env.EAI_SLOW||'1,4').split(',').map(Number),failed=[],visible=l=>{let a=0,b=0;for(let i=1;i<l.length;i++){const d=l[i].t-l[i-1].t;b+=d;if(l[i-1].shown)a+=d;}return a/b;};
try{for(const slow of speeds){let row;
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];try{p.on('pageerror',e=>errors.push(String(e)));await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:slow});
 await p.addInitScript(()=>{const c=document.createElement('canvas');c.width=960;c.height=720;const g=c.getContext('2d'),R=95,at=t=>[480+190*Math.sin(t/700),360+90*Math.sin(t/900)];globalThis.at=at;globalThis.covered=false;globalThis.phases=[];globalThis.missed=false;globalThis.path=[];let count=0;
  setInterval(()=>{const t=performance.now(),[x,y]=at(t);g.fillStyle='#889';g.fillRect(0,0,960,720);g.fillStyle='#a22c22';g.beginPath();g.arc(x,y,R,0,7);g.fill();g.fillStyle='#d8b060';for(const [a,b,r] of [[-40,-30,17],[25,-45,12],[30,30,21],[-25,40,14]]){g.beginPath();g.arc(x+a,y+b,r,0,7);g.fill();}if(globalThis.covered){g.fillStyle='#c79a80';g.fillRect(x-130,y-130,260,260);}const no=count++%1024;for(let i=0;i<10;i++){g.fillStyle=no>>i&1?'#fff':'#000';g.fillRect(320+32*i,0,32,24);}globalThis.path.push([t,x,y,no]);if(globalThis.path.length>400)globalThis.path.shift();},33);
  navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);const Real=Worker;globalThis.Worker=function(u,o){if(!/instance-worker/.test(String(u)))return new Real(u,o);const t=new EventTarget();t.terminate=()=>{};
   t.postMessage=m=>{const got=performance.now(),phase={wait:got-m.time};globalThis.phases.push(phase);const {pixels,width,height}=m.frame;let x0=width,y0=height,x1=-1,y1=-1;for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){const i=4*(y*width+x);if(pixels[i]>130&&pixels[i+1]<80){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}const found=x1>x0&&!globalThis.missed;
    phase.scan=performance.now()-got;setTimeout(()=>{phase.late=performance.now()-got-phase.scan-550;phase.age=performance.now()-m.time;t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:found?[{class:'apple',score:.9,confidence:.9,form:'whole',colour:[1],bbox:[x0,y0,x1-x0,y1-y0]}]:[],withheld:[],located:[],verified:1,ms:550}}}));},550);};return t;};
  const small=Object.assign(document.createElement('canvas'),{width:10,height:1}).getContext('2d',{willReadFrequently:true});let seenAt=0;
  globalThis.watch=ms=>new Promise(done=>{let d2;const out=[],end=performance.now()+ms,step=()=>{const e=document.querySelector('.target'),shown=!!e&&!e.hidden&&getComputedStyle(e).display!=='none',s={t:performance.now(),shown,id:e?.dataset.id};if(shown&&e.dataset.metricBox){const b=JSON.parse(e.dataset.metricBox),x=(b[0]+b[2]/2)*960,y=(b[1]+b[3]/2)*720;
     // Three different questions. `now`: nearest place drawn in the last 260 ms, real time. `wall`: where
     // the item is at this very moment. `age`: how old the place is that the label shows.
     const size=190,recent=globalThis.path.filter(q=>s.t-q[0]<260),d=q=>Math.hypot(q[1]-x,q[2]-y)/size,near=Math.min(...globalThis.path.map(d));d2=d;
     s.now=Math.min(...recent.map(d));const w=globalThis.at(s.t);s.wall=Math.hypot(w[0]-x,w[1]-y)/size;s.age=s.t-globalThis.path.filter(q=>d(q)<=near+.03).at(-1)[0];}
     // Six times a second, also which camera frame is on the screen itself (it carries its number in ten
     // blocks): `picture` is its age, `off` how far the label is from the item in that very picture.
     if(shown&&s.t-seenAt>170){seenAt=s.t;const f=document.querySelector('#feed-canvas'),k=Math.max(f.width/960,f.height/720);small.drawImage(f,(f.width-960*k)/2+320*k,8*k,320*k,8*k,0,0,10,1);const d=small.getImageData(0,0,10,1).data;let n=0;for(let i=0;i<10;i++)n+=(d[i*4]>128)<<i;
      const q=globalThis.path.findLast(q=>q[3]===n);if(q&&s.age!==undefined){s.off=d2(q);s.picture=s.t-q[0];}}
     out.push(s);performance.now()<end?requestAnimationFrame(step):done(out);};step();});});
 await p.goto(url);await p.locator('#start').click();await p.waitForFunction(()=>document.querySelector('.target'),null,{timeout:15000});
 const live=await p.evaluate(()=>globalThis.watch(5000)),shown=live.filter(s=>s.shown),q=(k,f)=>{const v=shown.map(s=>s[k]).filter(v=>v!==undefined).sort((a,b)=>a-b);return v[Math.min(v.length-1,Math.floor(v.length*f))];},phases=await p.evaluate(()=>globalThis.phases),mid=k=>{const v=phases.map(f=>f[k]).filter(Number.isFinite).sort((a,b)=>a-b);return Math.round(v[v.length>>1]);};
 // Samples follow the screen, so a slow phase has few of them: also weigh each by how long it lasted.
 const share=shown.length/live.length,lasting=visible(live),p95=q('now',.95),gaps=live.slice(1).map((s,i)=>s.t-live[i].t).sort((a,b)=>a-b);
 row={processor:'1/'+slow,shownSamples:+share.toFixed(3),shownTime:+lasting.toFixed(3),p95Place:+p95?.toFixed(3),p95PlaceNow:+q('wall',.95)?.toFixed(3),p95AgeMs:Math.round(q('age',.95)),pictureOnScreen:{p95AgeMs:Math.round(q('picture',.95)),medianAgeMs:Math.round(q('picture',.5)),p95LabelOff:+q('off',.95)?.toFixed(3)},framesPerSecond:+(live.length/5).toFixed(1),longestFrameMs:Math.round(gaps.at(-1)),analysis:{captureToWorkerMs:mid('wait'),standInScanMs:mid('scan'),timerLateMs:mid('late'),ageAtAnswerMs:mid('age'),over1100:phases.filter(f=>f.age>1100).length+'/'+phases.filter(f=>f.age).length}};console.log(JSON.stringify(row));
 assert.ok(share>.98,`label on screen in ${(share*100).toFixed(1)}% of the samples`);assert.ok(lasting>.98,`label on screen ${(lasting*100).toFixed(1)}% of the time`);assert.ok(p95<.15,`p95 place error ${p95.toFixed(2)} of its size`);assert.ok(q('off',.95)<.05,`p95 distance of the label from the item in the picture on the screen ${q('off',.95).toFixed(3)} of its size`);assert.ok(q('age',.95)<260,`p95 age of the shown place ${q('age',.95).toFixed(0)} ms`);assert.equal(new Set(live.map(s=>s.id)).size,1,'one item, one identity');
 // One analysis after another overlooks it, while it is plainly there: no blinking.
 await p.evaluate(()=>{globalThis.missed=true;});const gap=await p.evaluate(()=>globalThis.watch(800));await p.evaluate(()=>{globalThis.missed=false;});assert.ok(visible(gap)>.95,'overlooked once: stays');
 const back=await p.evaluate(()=>globalThis.watch(1500));assert.equal(back.at(-1).id,live[0].id,'and keeps its identity');
 // Covered between two analyses: gone well before the next one could say so.
 await p.evaluate(()=>{globalThis.covered=true;});const cover=await p.evaluate(()=>globalThis.watch(450)),last=cover.filter(s=>s.shown).at(-1);assert.ok(!cover.at(-1).shown,'a covered item is not labelled');const after=last?last.t-cover[0].t:0;assert.ok(after<300,`label stayed ${after.toFixed(0)} ms`);
 assert.deepEqual(errors,[]);row.hiddenAfterMs=Math.round(after);row.ok=true;
}catch(e){failed.push(`processor 1/${slow}: ${e.message}`);}finally{await p.close();}}
if(failed.length)throw Error('NOT MET\n'+failed.join('\n'));console.log('instance follow in the app (simulated picture, 550 ms per analysis): all speeds ok');
}finally{await browser.close();server.close();}
