import test from 'node:test';import assert from 'node:assert/strict';
import {ItemFollower} from '../src/item-follow.mjs';import {FollowClient} from '../src/follow-client.mjs';import {LocalBarcodeReader,BarcodeWorker} from '../src/products.js';import {fitItem,surfaceCondition,wideBox} from '../src/surface-fit.mjs';
// The real worker files, run here behind a message channel that copies like a browser does. `hold` keeps
// answers back until release(), `dead` never answers.
async function load(file){const own={};globalThis.self=own;try{own.postMessage=()=>{};await import(`../src/${file}?${Math.random()}`);}finally{delete globalThis.self;}return own;}
function thread(own,{hold=false,dead=false,ready=false}={}){
 const t=new EventTarget(),held=[];t.sent=[];t.out=0;t.most=0;t.terminated=false;t.terminate=()=>{t.terminated=true;};const say=data=>t.dispatchEvent(Object.assign(new Event('message'),{data}));
 t.postMessage=(m,transfer=[])=>{const copy=structuredClone(m,{transfer});t.sent.push(copy);t.most=Math.max(t.most,++t.out);if(dead)return;const answer=()=>{let r;globalThis.self={postMessage:v=>{r=v;}};try{own.onmessage({data:copy});}finally{delete globalThis.self;}t.out--;if(!t.terminated)say(structuredClone(r));};hold?held.push(answer):queueMicrotask(answer);};
 t.release=()=>held.shift()?.();t.held=held;if(ready)queueMicrotask(()=>say({ready:true,draws:false}));return t;
}
const tick=()=>new Promise(r=>setTimeout(r,0)),W=256,H=192,K=[5,5];
function frame(discs){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=[120+8*Math.sin(x/9),125+8*Math.sin(y/7),130];for(const d of discs){const u=(x-d.x)/d.r,v=(y-d.y)/d.r;if(u*u+v*v<1){const m=18*Math.sin(u*(5+d.s))+18*Math.cos(v*(7-d.s)+d.s);c=[190+m,50+m,40+m];}}const i=4*(y*W+x);data.set([...c,255],i);}return {data,width:W,height:H};}
const box=d=>[(d.x-d.r)*5,(d.y-d.r)*5,d.r*10,d.r*10],world=t=>[{x:60+t*.1,y:90,r:20,s:1},{x:200-t*.1,y:120,r:20,s:3}];
const look=(c,t,discs=world(t))=>c.look({source:null,read:()=>frame(discs),at:t,width:W,height:H,k:K});
test('following in the worker gives exactly the places the page would give',async()=>{
 const own=await load('follow-worker.js'),c=new FollowClient({createWorker:()=>thread(own,{ready:true}),bitmap:null}),f=new ItemFollower();await tick();assert.equal(c.active,true);const items=world(0).map((d,i)=>({id:i+1,bbox:box(d)}));
 assert.equal(await look(c,0),true);f.see(frame(world(0)),0,K);c.pin(0);await c.pinReady();f.pin();assert.equal(c.pinnedAt,0);
 for(let t=40;t<=1000;t+=40){assert.equal(await look(c,t),true);f.see(frame(world(t)),t,K);if(t===600){assert.equal(await c.anchor(items),true);f.anchor(items);assert.equal(c.at,600,'the answer says which picture it is about');}if(t===760){c.pin(t);await c.pinReady();f.pin();for(const id of [1,2])assert.deepEqual(c.pinnedBox(id),f.pinnedBox(id));}
  if(t>=600)for(const id of [1,2])assert.deepEqual(c.now(id),f.now(id),`item ${id} at ${t}`);}
 c.dispose();
});
test('an analysis may start on the picture on the screen, one behind the newest',async()=>{
 const f=new ItemFollower();for(let t=0;t<=400;t+=20)f.see(frame(world(t)),t,K);assert.equal(f.pin(380),380);assert.equal(f.pin(100),null,'but not on one that is long gone');assert.equal(f.pinnedAt,null);
 f.pin(380);f.see(frame(world(420)),420,K);assert.equal(f.anchor(world(380).map((d,i)=>({id:i+1,bbox:box(d)}))),true);const p=f.now(1).bbox,q=box(world(420)[0]);assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<12);
 // Order and bound of the memory do not depend on which frame was asked for.
 for(let t=440;t<=60000;t+=20){f.see(frame([]),t,K);if(t%700===0)f.pin(t-20);}assert.deepEqual(f.frames.map(g=>g.at),f.frames.map(g=>g.at).sort((a,b)=>a-b));assert.ok(f.frames.length+f.recent.length<40,`${f.frames.length} frames`);
});
test('one picture is out at a time; meanwhile nothing is copied and nothing queues',async()=>{
 const own=await load('follow-worker.js'),t=thread(own,{hold:true,ready:true});const c=new FollowClient({createWorker:()=>t,bitmap:null});await tick();let read=0;const ask=at=>c.look({source:null,read:()=>{read++;return frame(world(at));},at,width:W,height:H,k:K});
 const first=ask(0);for(let at=20;at<=2000;at+=20)assert.equal(await ask(at),false);assert.equal(read,1);assert.equal(t.sent.length,1);assert.equal(c.stats.refused,100);t.release();assert.equal(await first,true);const next=ask(2020);t.release();assert.equal(await next,true);assert.equal(c.at,2020,'then the newest');assert.equal(t.most,1);c.dispose();
});
test('an answer for an earlier camera session is dropped, also when it was still being copied',async()=>{
 const own=await load('follow-worker.js'),t=thread(own,{hold:true,ready:true}),c=new FollowClient({createWorker:()=>t,bitmap:null});await tick();const old=look(c,0);c.reset();assert.equal(await old,false);const now=look(c,50);t.release();await tick();assert.equal(c.at,null,'the old answer changes nothing');t.release();assert.equal(await now,true);assert.equal(c.at,50);
 let closed=0,done;const slow=new FollowClient({createWorker:()=>{const q=thread(own);queueMicrotask(()=>q.dispatchEvent(Object.assign(new Event('message'),{data:{ready:true,draws:true}})));return q;},bitmap:()=>new Promise(r=>{done=()=>r({close:()=>closed++});})});await tick();const late=look(slow,0);slow.reset();done();assert.equal(await late,false);assert.equal(closed,1,'its picture is released');c.dispose();slow.dispose();
});
test('a worker that is missing, breaks or stays silent is given up once, and nobody keeps waiting',async()=>{
 const own=await load('follow-worker.js');const none=new FollowClient({createWorker:()=>{throw Error('blocked');}});assert.equal(none.active,false);assert.equal(await look(none,0),false);
 const dead=thread(own,{dead:true,ready:true}),c=new FollowClient({createWorker:()=>dead,bitmap:null,silence:30});await tick();const waiting=look(c,0);c.pin(0);const anchored=c.anchor([]);assert.equal(await waiting,false);assert.equal(await anchored,false);await c.pinReady();assert.equal(c.active,false);assert.equal(c.pinnedAt,null);assert.equal(dead.terminated,true);assert.equal(c.calls.size,0);
});
// A printed EAN-13, drawn as pixels; `code` null gives an empty table.
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'],P=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
function print(code,{w=480,h=320,x0=90,y0=80}={}){const data=new Uint8ClampedArray(w*h*4).fill(245);if(code){let bits='101';for(let i=1;i<7;i++)bits+=(P[+code[0]][i-1]==='L'?L:G)[+code[i]];bits+='01010';for(let i=7;i<13;i++)bits+=L[+code[i]].replace(/./g,b=>b==='0'?'1':'0');bits+='101';for(let i=0;i<bits.length;i++)if(bits[i]==='1')for(let y=y0;y<y0+130;y++)for(let x=x0+i*3;x<x0+i*3+3;x++)data.set([10,10,10],(y*w+x)*4);}return {width:w,height:h,getContext:()=>({getImageData:()=>({data:data.slice(),width:w,height:h})})};}
const A='3017620422003',B='5449000000996';
test('the barcode worker answers what the page answers: same code, same place, same silence',async()=>{
 const own=await load('barcode-worker.js'),t=thread(own),far=new LocalBarcodeReader({worker:new BarcodeWorker({createWorker:()=>t})}),near=new LocalBarcodeReader({worker:null});
 for(const c of [print(A),print(B,{x0:40,y0:20}),print(null)]){const a=await far.read(c),b=await near.read(c);assert.deepEqual(a,b);}assert.equal((await far.read(print(A))).code,A);assert.equal(far.decoder,null,'the page decoded nothing itself');assert.ok(far.workMs>0);
});
test('of the pictures that wait for the barcode worker only the newest is read',async()=>{
 const own=await load('barcode-worker.js'),t=thread(own,{hold:true}),r=new LocalBarcodeReader({worker:new BarcodeWorker({createWorker:()=>t})}),reads=[A,null,null,null,B].map(c=>r.read(print(c)));await tick();assert.equal(t.sent.length,1);
 t.release();await tick();assert.equal(t.sent.length,2,'one was read, one is being read');t.release();const got=await Promise.all(reads);assert.deepEqual(got.map(v=>v?.code??null),[A,null,null,null,B]);assert.equal(t.sent.length,2);assert.equal(t.most,1);
});
test('without a barcode worker, or when it breaks halfway, the same picture is still read',async()=>{
 const own=await load('barcode-worker.js');for(const worker of [new BarcodeWorker({createWorker:()=>{throw Error('blocked');}}),new BarcodeWorker({createWorker:()=>thread(own,{dead:true}),silence:30})]){const r=new LocalBarcodeReader({worker});assert.equal((await r.read(print(A))).code,A);assert.equal(worker.broken,true);assert.equal(r.workMs,0);assert.equal((await r.read(print(B))).code,B);}
});
test('a contour measured in the worker is the one the page measures, with the same doubts',async()=>{
 const own=await load('surface-worker.js'),side=112,paint=(c,dx=0)=>{const p=new Uint8ClampedArray(side*side*4);for(let y=0;y<side;y++)for(let x=0;x<side;x++){const u=(x-56-dx)/44,v=(y-56)/47,inside=u*u+v*v<1,m=9*Math.sin(x/5)*Math.cos(y/6);p.set(inside?[...c.map(q=>q+m),255]:[136,136,153,255],4*(y*side+x));}return p;};
 const ask=job=>new Promise((ok,no)=>{const t=thread(own);t.addEventListener('message',e=>e.data.error?no(Error(e.data.error)):ok(e.data.result.fits[0]));t.postMessage({id:1,jobs:[job]});}),bbox=[100,100,300,300],base={side,box:bbox,key:'k',mode:'live',width:960,height:720,observedFrame:1};let previous=null,valid=0,lost=0;
 for(const [n,c,cls] of [[0,[190,45,40],'apple'],[1,[192,46,41],'apple'],[2,[40,60,200],'apple'],[3,[230,140,30],'orange'],[4,[120,120,125],'apple']]){
  const pixels=paint(c,n),wide=wideBox(bbox,960,720),crops=[{box:bbox,pixels},{box:wide,pixels:paint(c,n)}],item={class:cls,bbox,manual:false,neighbours:[[420,100,200,200]]},job={...base,fitTime:100+n*50,previous,item};
  const here=fitItem({...job,pixels,crop:b=>b.every((v,i)=>v===bbox[i])?pixels:crops[1].pixels}),there=await ask({...job,crops});assert.deepEqual(there.surface,structuredClone(here),`case ${n}`);if(here.lost){lost++;assert.equal(there.condition,null);previous=null;continue;}assert.deepEqual(there.condition,structuredClone(surfaceCondition(here,cls)));if(here.registration?.valid)valid++;previous=here;}
 assert.ok(valid>=2,`${valid} valid contours compared, ${lost} lost`);
});
