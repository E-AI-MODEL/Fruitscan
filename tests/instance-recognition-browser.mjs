// Real shipped page, worker and models on loopback. Photographs of real fruit are moved
// by a script, so every item's true position is known; this is a simulated camera, not a
// recording and not phone timing. Needs research-local-dist (scripts/prepare_instance_research.mjs).
import {chromium} from 'playwright';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml'};
// Cross-origin isolation gives the research worker threads; the released site is not changed.
const serve=dir=>new Promise(k=>{const s=http.createServer((q,r)=>{const f=path.join(root,dir,path.normalize(decodeURIComponent(new URL(q.url,'http://x').pathname)).replace(/\/$/,'/index.html'));if(!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cross-origin-opener-policy':'same-origin','cross-origin-embedder-policy':'require-corp'});fs.createReadStream(f).pipe(r);}).listen(0,'127.0.0.1',()=>k(s));});
const url=s=>`http://127.0.0.1:${s.address().port}/`,report={method:'moving cut-outs of real photographs through the shipped page; not physical-phone evidence',scenes:{}};
const photo=(f,dir='public/fixtures')=>'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,dir,f)).toString('base64');
const SPRITES={appleA:[photo('apple_banana.jpg'),332,590,86],appleB:[photo('apple_orange_1.jpg'),130,370,60],orange:[photo('orange.jpg','tests/fixtures/isolated-fruits'),50,50,47]};
// Scripted world: t in ms -> [{name,sprite,x,y,r,hidden?}], drawn in order.
function installCamera(sprites){
 const c=document.createElement('canvas');c.width=960;c.height=720;const g=c.getContext('2d');let images=null,start=0,script=()=>[];const history=[];globalThis.world={history,play(source){script=(0,eval)(source);start=performance.now();history.length=0;}};
 Promise.all(Object.entries(sprites).map(async([k,[src,x,y,r]])=>{const im=new Image();im.src=src;await im.decode();return [k,[im,x,y,r]];})).then(e=>images=Object.fromEntries(e));
 const draw=()=>{const now=performance.now(),items=script(now-start);const s=g.createLinearGradient(0,0,960,720);s.addColorStop(0,'#8d9298');s.addColorStop(1,'#6f757c');g.fillStyle=s;g.fillRect(0,0,960,720);
  if(images)for(const i of items){if(i.card){g.fillStyle='#e9e6df';g.fillRect(...i.card);continue;}const [im,x,y,r]=images[i.sprite];g.save();g.beginPath();g.ellipse(i.x+4,i.y+i.r*.9,i.r*.9,i.r*.2,0,0,7);g.fillStyle='#0005';g.fill();g.beginPath();g.arc(i.x,i.y,i.r,0,7);g.clip();g.drawImage(im,x-r,y-r,2*r,2*r,i.x-i.r,i.y-i.r,2*i.r,2*i.r);g.restore();}
  history.push({at:now,items});if(history.length>4000)history.shift();};
 setInterval(draw,33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);
}
async function open(browser,base,query){const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),seen={outside:[],research:[],errors:[]};p.on('request',r=>{const u=r.url();if(/^(blob|data):/.test(u))return;if(!u.startsWith(base))seen.outside.push(u);if(/research-weights|instance-worker|\.onnx/.test(u))seen.research.push(u);});p.on('pageerror',e=>seen.errors.push(String(e)));await p.addInitScript(installCamera,SPRITES);await p.goto(base+query);if(await p.locator('#about').evaluate(x=>x.open))await p.locator('#close-about').click();return {p,seen};}
// All completed analyses of a scene, each compared with where the items really were.
const watch=(p,ms)=>p.evaluate(ms=>new Promise(done=>{const stage=document.querySelector('#stage'),out=[];let last='';const look=()=>{const s=stage.dataset.instanceStats;if(s&&s!==last){last=s;out.push({...JSON.parse(s),shown:document.querySelectorAll('.target').length});}},o=new MutationObserver(look);o.observe(stage,{attributes:true});setTimeout(()=>{o.disconnect();
  done(out.map(f=>{const w=world.history.reduce((a,b)=>Math.abs(b.at-f.at+40)<Math.abs(a.at-f.at+40)?b:a).items,start=world.history[0].at;return {...f,t:Math.round(f.at-start),instances:f.instances.map(i=>{const x=i.bbox[0]+i.bbox[2]/2,y=i.bbox[1]+i.bbox[3]/2,near=w.filter(q=>!q.card&&Math.hypot(q.x-x,q.y-y)<.6*q.r);return {...i,name:near.length===1?near[0].name:null};})};}));},ms);}),ms);
const ids=(frames,name)=>[...new Set(frames.flatMap(f=>f.instances.filter(i=>i.name===name).map(i=>i.id)))];
const SCENES={
 // Two apples and an orange pass each other; appleA moves in front.
 crossing:[9000,`t=>{const k=Math.min(1,Math.max(0,(t-1500)/6000));return [{name:'B',sprite:'appleB',x:780-600*k,y:330,r:95},{name:'O',sprite:'orange',x:480,y:590,r:90},{name:'A',sprite:'appleA',x:180+600*k,y:360,r:100}]}`],
 // A card covers one apple for half a second; the other stays visible.
 occlusion:[6000,`t=>[{name:'A',sprite:'appleA',x:260,y:360,r:100},{name:'B',sprite:'appleB',x:690,y:360,r:95},...(t>2500&&t<3000?[{card:[130,220,270,300]}]:[])]`],
 // The apple is taken away and another one is put at the same place.
 replacement:[6000,`t=>[t<2800?{name:'A',sprite:'appleA',x:480,y:360,r:100}:{name:'B',sprite:'appleB',x:480,y:360,r:100}]`]};
const [plain,research]=await Promise.all([serve('dist'),serve('research-local-dist')]),browser=await chromium.launch({executablePath:process.env.EAI_CHROMIUM||process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 {const {p,seen}=await open(browser,url(plain),'');await p.locator('#sample').click();await p.locator('.target[data-registration=registered]').waitFor({timeout:60000});assert.equal(await p.locator('#stage').getAttribute('data-instance-recognition'),null);assert.deepEqual(seen,{outside:[],research:[],errors:[]},'an ordinary session never requests research assets');await p.close();}
 {const {p,seen}=await open(browser,url(plain),'?instance-recognition=1');await p.locator('#sample').click();await p.waitForFunction(()=>document.querySelector('#status').textContent==='Herkenning niet beschikbaar',undefined,{timeout:60000});assert.equal(await p.locator('.target').count(),0,'missing models are reported, never guessed');assert.deepEqual(seen.outside,[]);await p.close();}
 const {p,seen}=await open(browser,url(research),'?instance-recognition=1');await p.locator('#sample').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.instanceStats,undefined,{timeout:90000});
 report.photo=JSON.parse(await p.locator('#stage').getAttribute('data-instance-stats'));assert(report.photo.instances.some(i=>i.class==='banana'));
 await p.locator('#source-switch').click();await p.locator('#rail-camera').click();await p.waitForFunction(()=>document.querySelector('#stage').dataset.mode==='live');
 for(const [name,[ms,script]] of Object.entries(SCENES)){await p.evaluate(()=>world.play('t=>[]'));await p.waitForTimeout(2500);await p.evaluate(s=>world.play(s),script);const f=await watch(p,ms);report.scenes[name]={frames:f.length,medianMs:f.map(x=>x.ms).sort((a,b)=>a-b)[f.length>>1],samples:f};}
 if(process.env.EAI_INSTANCE_SHOT)await p.screenshot({path:process.env.EAI_INSTANCE_SHOT});
 await p.locator('#source-switch').click();await p.locator('#home').click();await p.waitForTimeout(400);assert.equal(await p.locator('.target').count(),0);assert.deepEqual([seen.outside,seen.errors],[[],[]]);
}finally{await browser.close();plain.close();research.close();if(process.env.EAI_INSTANCE_REPORT)fs.writeFileSync(process.env.EAI_INSTANCE_REPORT,JSON.stringify(report));}
for(const [n,s] of Object.entries(report.scenes))console.log(n,s.frames,'analyses, median',s.medianMs,'ms',JSON.stringify(Object.fromEntries(['A','B','O'].map(k=>[k,ids(s.samples,k)]))));
for(const [n,s] of Object.entries(report.scenes)){assert(s.frames>=8,n+': too few analyses to judge');for(const f of s.samples)assert.equal(new Set(f.instances.map(i=>i.id)).size,f.instances.length);}
const {crossing,occlusion,replacement}=report.scenes;
// No identity may ever be seen on two different physical items.
for(const s of [crossing,occlusion,replacement])for(const [a,b] of [['A','B'],['A','O'],['B','O']]){const other=new Set(ids(s.samples,b));assert(!ids(s.samples,a).some(i=>other.has(i)),`identity moved between ${a} and ${b}`);}
// Both apples are seen before and after they pass, each under its own number throughout.
for(const k of ['A','B','O']){assert.equal(ids(crossing.samples,k).length,1,`crossing: ${k} keeps one number, not ${ids(crossing.samples,k)}`);assert.ok(crossing.samples.slice(-3).some(f=>f.instances.some(i=>i.name===k)),`crossing: ${k} is recognised again`);}
assert.equal(ids(occlusion.samples,'B').length,1);assert.equal(ids(occlusion.samples,'A').length,1,'the covered apple returns as the same apple');
assert(ids(replacement.samples,'A').length&&ids(replacement.samples,'B').length,'both apples were recognised');
