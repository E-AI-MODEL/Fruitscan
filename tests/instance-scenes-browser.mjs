// Scenes in the real app on the built page (npm run build first), with the real contour and barcode workers.
// Camera and recogniser are simulated: the recogniser says what was in the picture it was given (every
// picture carries its number) 550 ms later. So this tests the app and its workers, not recognition.
import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const root=process.env.EAI_DIST?path.resolve(process.env.EAI_DIST)+path.sep:fileURLToPath(new URL('../dist/',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(k=>server.listen(0,'127.0.0.1',k));const url=`http://127.0.0.1:${server.address().port}/?instance-recognition=1&adaptive-metrics=1`,browser=await chromium.launch(process.env.EAI_CHROMIUM?{executablePath:process.env.EAI_CHROMIUM}:{}),only=process.env.EAI_SCENE;
// fault: {surface|barcode: 'blocked'|'silent'|'broken'}. A disc is {x,y,r,s,c}: s its markings, c its colour.
async function open(discs,fault={}){const p=await browser.newPage({viewport:{width:800,height:600}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({discs,fault})=>{const w=globalThis;Object.assign(w,{discs,cover:null,states:[],answers:[],traffic:{},holdSurface:false,held:[]});const c=document.createElement('canvas');c.width=960;c.height=720;const g=c.getContext('2d');let count=0;w.world=()=>w.discs;
  // Which larger jobs began in which frame of the page: a frame read for the analysis, for contours, for a barcode.
  w.starts=[];let frame=0;const next=w.requestAnimationFrame.bind(w),begun=k=>w.starts.push([frame,k]),bitmap=w.createImageBitmap.bind(w);const tick=()=>{frame++;next(tick);};next(tick);w.createImageBitmap=(...a)=>{begun('surface');return bitmap(...a);};
  setInterval(()=>{const now=performance.now(),list=w.world(now),no=count++%1024;g.fillStyle='#889';g.fillRect(0,0,960,720);for(const d of list){g.fillStyle=d.c;g.beginPath();g.arc(d.x,d.y,d.r,0,7);g.fill();g.fillStyle='#7a3a10';for(let k=0;k<5;k++){const a=d.s*1.7+k*(1.1+d.s*.23),q=d.r*(.25+.11*((k*d.s)%4));g.beginPath();g.arc(d.x+q*Math.cos(a),d.y+q*Math.sin(a),d.r*(.1+.03*((k+d.s)%3)),0,7);g.fill();}}
   if(w.cover){g.fillStyle='#c79a80';g.fillRect(...w.cover);}for(let i=0;i<10;i++){g.fillStyle=no>>i&1?'#fff':'#000';g.fillRect(320+32*i,0,32,24);}w.states[no]={t:now,discs:list.map(d=>({...d})),cover:w.cover};},33);
  navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);const Real=Worker;
  w.Worker=function(u,o){const name=/(surface|barcode|instance)-worker/.exec(String(u))?.[1];
   if(name!=='instance'){const f=fault[name];if(f==='blocked')throw Error('blocked');const real=new Real(u,o),row=w.traffic[name]??={sent:0,out:0,most:0,answers:0},post=real.postMessage.bind(real);real.addEventListener('message',e=>{row.answers++;row.out--;if(name==='surface'&&w.holdSurface&&!e.again){e.stopImmediatePropagation();w.held.push(()=>{const again=new MessageEvent('message',{data:e.data});again.again=true;row.answers--;row.out++;real.dispatchEvent(again);});}});
    real.postMessage=(m,t)=>{if(name==='barcode')begun('barcode');row.sent++;row.most=Math.max(row.most,++row.out);if(f==='silent')return;if(f==='broken'&&row.sent>1){real.dispatchEvent(new ErrorEvent('error',{message:'broken'}));return;}post(m,t);};return real;}
   const t=new EventTarget();t.terminate=()=>{};t.postMessage=m=>{begun('analysis');const {pixels,width}=m.frame,k=width/960;let no=0;for(let i=0;i<10;i++)no+=(pixels[4*(Math.round(12*k)*width+Math.round((336+32*i)*k))]>128)<<i;const s=w.states[no],free=s.discs.filter(d=>!d.unknown&&!(s.cover&&d.x>s.cover[0]&&d.x<s.cover[0]+s.cover[2]&&d.y>s.cover[1]&&d.y<s.cover[1]+s.cover[3])&&!s.discs.some(o=>o!==d&&s.discs.indexOf(o)>s.discs.indexOf(d)&&Math.hypot(o.x-d.x,o.y-d.y)<d.r)),crowd=s.discs.length>3,box=d=>[d.x-d.r,d.y-d.r,2*d.r,2*d.r].map(v=>v*k),row={taken:s.t,captured:m.time,fresh:crowd?0:free.length};if(crowd)w.crowds=(w.crowds||0)+1;
    setTimeout(()=>{row.ready=performance.now();w.answers.push(row);t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,result:{instances:crowd?[]:free.map(d=>({class:'orange',score:.8,confidence:.8,form:'whole',colour:d.c==='#e08a20'?[1,0]:[0,1],bbox:box(d)})),withheld:crowd?s.discs.map(d=>({bbox:box(d),reason:'uncertain',detectorScore:.5,confidence:.8})):[],located:[],verified:1,ms:550}}}));},550);};return t;};
  w.look=()=>({t:performance.now(),labels:[...document.querySelectorAll('.target')].filter(e=>!e.hidden&&e.dataset.metricBox).map(e=>{const b=JSON.parse(e.dataset.metricBox);return {id:+e.dataset.id,x:(b[0]+b[2]/2)*960,y:(b[1]+b[3]/2)*720,contour:e.dataset.registration==='registered'};})});
  w.watch=(ms,act,until)=>new Promise((done,fail)=>{const out=[],from=performance.now();if(act)new Function(act)();const ready=until&&new Function('from','return '+until),step=()=>{let ok;try{out.push(w.look());ok=!!ready?.(from);}catch(e){return fail(e);}performance.now()-from<ms&&!ok?requestAnimationFrame(step):done({from,out,done:ok,earlier:w.answers.filter(a=>a.ready<from),answers:w.answers.filter(a=>a.ready>=from)});};step();});
 },{discs,fault});
 if(process.env.EAI_SLOW)await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:+process.env.EAI_SLOW});
 await p.goto(url);await p.locator('#start').click();const n=discs.filter(d=>!d.unknown).length;if(discs.length<4)await p.waitForFunction(n=>globalThis.look().labels.filter(l=>l.contour).length>=n,n,{timeout:15000});return {p,errors,watch:(ms,act,until)=>p.evaluate(([ms,act,until])=>globalThis.watch(ms,act,until),[ms,act,until]),traffic:()=>p.evaluate(()=>globalThis.traffic)};}
const O='#e08a20',disc=(x,y,s,c=O,r=80)=>({x,y,r,s,c}),near=(s,d,far=30)=>s.labels.find(l=>Math.hypot(l.x-d.x,l.y-d.y)<far),failed=[];
const scenes={
 async 'crossing: two alike items pass in front of each other'(){
  const {p,errors,watch}=await open([disc(250,330,1),disc(710,400,4)]);const [a,b]=await p.evaluate(()=>globalThis.look().labels.sort((a,b)=>a.x-b.x).map(l=>l.id));
  const r=await watch(6000,"const s=performance.now(),d=discs.map(d=>({...d}));world=t=>{const f=Math.min(1,(t-s)/3000);return [{...d[0],x:250+460*f},{...d[1],x:710-460*f}];};"),end=r.out.at(-1);
  // Never one item's number on the other, and in the end each has its own, also the one that was covered.
  const wrong=r.out.filter(s=>{const f=Math.min(1,(s.t-r.from-60)/3000),pa=250+460*f,pb=710-460*f;return Math.abs(pa-pb)>170&&s.labels.some(l=>l.id===a&&Math.abs(l.x-pb)<40||l.id===b&&Math.abs(l.x-pa)<40);});
  assert.equal(wrong.length,0,`${wrong.length} samples with swapped numbers`);assert.equal(end.labels.length,2,'both are labelled in the end');assert.equal(near(end,{x:250,y:400})?.id,b,'the one in front keeps its number');assert.equal(near(end,{x:710,y:330})?.id,a,'the covered one gets its own number back');assert.ok(r.out.some(s=>s.labels.length===1),'it was really covered');assert.deepEqual(errors,[]);await p.close();return {numbers:[a,b],end:end.labels.map(l=>[l.id,Math.round(l.x)])};
 },
 async 'another of the same colour comes out from behind'(){
  const {p,errors,watch}=await open([disc(250,330,1),disc(710,400,4)]);const [a,b]=await p.evaluate(()=>globalThis.look().labels.sort((a,b)=>a.x-b.x).map(l=>l.id));
  const r=await watch(6000,"const s=performance.now(),d=discs.map(d=>({...d}));world=t=>{const f=Math.min(1,(t-s)/3000);return [{...d[0],s:f<.5?1:2,x:250+460*f},{...d[1],x:710-460*f,r:92}];};"),end=r.out.at(-1);
  assert.equal(near(end,{x:250,y:400})?.id,b,'the one in front keeps its number');const other=near(end,{x:710,y:330})?.id;assert.ok(other,'the other one is named');assert.ok(![a,b].includes(other),'under a number of its own');assert.ok(r.out.every(s=>s.t-r.from<1700||!s.labels.some(l=>l.id===a)),'the old number does not come back');assert.deepEqual(errors,[]);await p.close();return {numbers:[a,b],other};
 },
 // Driven by what happened, not by moments: the fourth object leaves once `n` analyses have seen it, and the
 // scene lasts until two analyses after that have named the three again. Every sample is judged both ways, with
 // the app's own limit: a name younger than 2.5 s has to be there on a found item, an older one has to be gone.
 async '3 -> 4 -> 3: fresh and held names'(){
  const three=[disc(200,360,1),disc(480,360,2),disc(760,360,3)],{p,errors,watch}=await open(three),ids=(await p.evaluate(()=>globalThis.look().labels.map(l=>l.id))).sort(),result={};
  const act=n=>`const all=discs,four=[...discs,{x:480,y:600,r:55,s:5,c:'#777788',unknown:true}];crowds=0;world=()=>crowds<${n}?four:all;`;
  for(const n of [1,2]){const until="crowds>="+n+"&&answers.at(-1)?.fresh===3&&answers.at(-2)?.fresh===3&&answers.at(-2).ready>=from&&answers.some(a=>a.ready>=from&&!a.fresh)",r=await watch(20000,act(n),until),all=r.earlier.concat(r.answers),fresh=r.answers.map(a=>a.fresh);
   assert.ok(r.done,'the three are named again');assert.ok(fresh.filter(f=>!f).length>=n,'the four were seen');let must=0,none=0;
   r.out.forEach((s,k)=>{const names=s.labels.map(l=>l.id).sort(),gap=Math.max(s.t-(r.out[k-1]?.t??s.t),(r.out[k+1]?.t??s.t)-s.t,17)*2,last=all.filter(a=>a.fresh===3&&a.ready<=s.t-gap).at(-1),newer=all.filter(a=>a.fresh===3&&a.ready<=s.t+gap).at(-1),age=s.t-last.captured;
    assert.ok(names.every(id=>ids.includes(id))&&new Set(names).size===names.length,`other numbers: ${names} instead of ${ids}`);
    if(age<2500-gap){must++;assert.deepEqual(names,ids,`the same three labels at ${Math.round(s.t-r.from)} ms, name ${Math.round(age)} ms old`);}else if(s.t-newer.captured>2500+gap)assert.equal(names.length,0,`a name of ${Math.round(age)} ms old is still shown`);if(!names.length)none++;});
   assert.deepEqual(r.out.at(-1).labels.map(l=>l.id).sort(),ids,'the same items, the same numbers');assert.ok(must>0);result[n]={fresh,withoutLabels:+(none/r.out.length).toFixed(3),analysisEveryMs:Math.round((r.answers.at(-1).captured-r.answers[0].captured)/(r.answers.length-1))};}
  assert.deepEqual(errors,[]);await p.close();return result;
 },
 async 'start with four: nothing is named'(){
  const {p,watch}=await open([disc(200,360,1),disc(480,360,2),disc(760,360,3),{...disc(480,600,5,'#777788',55),unknown:true}]),r=await watch(2500);assert.ok(r.answers.length>=2);assert.ok(r.out.every(s=>!s.labels.length));const after=await watch(2200,'discs=discs.slice(0,3);');assert.equal(after.out.at(-1).labels.length,3);await p.close();return {namedAfterMs:Math.round(after.out.find(s=>s.labels.length).t-after.from)};
 },
 async 'four that stay: held names end'(){
  const {p,watch}=await open([disc(200,360,1),disc(480,360,2),disc(760,360,3)]),r=await watch(4200,"discs=[...discs,{x:480,y:600,r:55,s:5,c:'#777788',unknown:true}];"),last=r.out.filter(s=>s.labels.length).at(-1);assert.equal(r.out.at(-1).labels.length,0);assert.ok(last.t-r.from<=2600,`${last.t-r.from} ms`);await p.close();return {heldForMs:Math.round(last.t-r.from)};
 },
 async 'replaced by one of the same colour'(){
  const {p,errors,watch}=await open([disc(480,360,1)]),id=await p.evaluate(()=>globalThis.look().labels[0].id),r=await watch(2600,'discs=[{...discs[0],s:4}];'),old=r.out.filter(s=>s.labels.some(l=>l.id===id)).at(-1),fresh=r.out.find(s=>s.t>old.t&&s.labels.length);
  assert.ok(old.t-r.from<300,`old name stayed ${old.t-r.from} ms`);assert.ok(fresh,'the new one is named');assert.ok(r.answers.some(a=>a.taken>=r.from&&a.ready<=fresh.t),'only after an analysis of its own');assert.equal(r.out.at(-1).labels.length,1);assert.deepEqual(errors,[]);await p.close();return {oldGoneMs:Math.round(old.t-r.from),newNamedMs:Math.round(fresh.t-r.from),number:[id,fresh.labels[0].id]};
 },
 async 'covered and back: same item, same number'(){
  const {p,watch}=await open([disc(300,360,1),disc(660,360,3)]),id=await p.evaluate(()=>globalThis.look().labels.sort((a,b)=>a.x-b.x)[0].id),c=await watch(900,'cover=[200,260,200,200];'),b=await watch(1500,'cover=null;'),gone=c.out.find(s=>!near(s,{x:300,y:360})),again=b.out.find(s=>near(s,{x:300,y:360}));
  assert.ok(gone&&gone.t-c.from<300,'hidden while covered');assert.ok(!near(c.out.at(-1),{x:300,y:360}));assert.equal(again?.labels.find(l=>Math.abs(l.x-300)<30).id,id);assert.equal(near(b.out.at(-1),{x:300,y:360})?.id,id);await p.close();return {hiddenMs:Math.round(gone.t-c.from),backMs:Math.round(again.t-b.from)};
 },
 async 'a contour that comes back after a pause is dropped; nothing piles up'(){
  const {p,errors,watch,traffic}=await open([disc(480,360,1)]);await p.evaluate(()=>{globalThis.holdSurface=true;});await p.waitForFunction(()=>globalThis.held.length===1);const sent=(await traffic()).surface.sent;await watch(500);assert.equal((await traffic()).surface.sent,sent,'no second request while one is out');
  await p.evaluate(()=>{const f=document.querySelector('#freeze');f.click();f.click();discs=[];});const r=await watch(300,'holdSurface=false;held.splice(0).forEach(f=>f());');assert.ok(r.out.every(s=>!s.labels.length),'nothing from before the pause');await watch(900);assert.equal((await p.evaluate(()=>globalThis.look())).labels.length,0);const t=await traffic();assert.ok(t.surface.most<=1&&t.barcode.most<=1,JSON.stringify(t));assert.deepEqual(errors,[]);await p.close();return t;
 },
 async 'analysis, contours and barcode never begin in the same frame, and each gets its turn'(){
  const {p,errors,watch}=await open([disc(200,360,1),disc(480,360,2),disc(760,360,3)]);await p.evaluate(()=>{globalThis.starts.length=0;});await watch(6000);const starts=await p.evaluate(()=>globalThis.starts),count=k=>starts.filter(s=>s[1]===k).length,frames=new Set(starts.map(s=>s[0]));
  assert.equal(frames.size,starts.length,'two in one frame: '+JSON.stringify(starts.filter((s,i)=>starts.some((o,j)=>j!==i&&o[0]===s[0]))));for(const [k,n] of [['analysis',4],['surface',6],['barcode',2]])assert.ok(count(k)>=n,`${k} began ${count(k)} times`);assert.deepEqual(errors,[]);await p.close();return {analysis:count('analysis'),surface:count('surface'),barcode:count('barcode')};
 },
 ...Object.fromEntries(['blocked','silent','broken'].map(f=>[`workers ${f}: the page does the work itself`,async()=>{
  const {p,errors,watch}=await open([disc(480,360,1)],{surface:f,barcode:f}),r=await watch(f==='silent'?5500:2500,"const s=performance.now(),d=discs[0];world=t=>[{...d,x:480+120*Math.sin((t-s)/500)}];"),shown=r.out.filter(s=>s.labels.length).length/r.out.length;
  assert.ok(shown>.98,`label shown ${shown}`);assert.ok(r.out.at(-1).labels[0].contour,'with its contour');assert.equal(new Set(r.out.flatMap(s=>s.labels.map(l=>l.id))).size,1);assert.deepEqual(errors,[]);await p.close();return {shown:+shown.toFixed(3)};}])),
};
try{await Promise.all([0,1].map(async lane=>{for(const [name,run] of Object.entries(scenes).filter((_,i)=>only||i%2===lane)){if(only&&(lane||!name.includes(only)))continue;try{console.log('ok  ',name,JSON.stringify(await run()));}catch(e){failed.push(name);console.log('FAIL',name,'|',e.message.split('\n')[0]);}}}));
 if(failed.length)throw Error(`${failed.length} scenes failed`);
}finally{await browser.close();server.close();}
