// Work outside the page and what it must not change: npm test
import test from 'node:test';import assert from 'node:assert/strict';
import {ItemFollower,replacedItems} from '../src/item-follow.mjs';import {LocalBarcodeReader,BarcodeWorker} from '../src/products.js';import {fitItem,surfaceCondition,wideBox} from '../src/surface-fit.mjs';
// The real worker files, run here behind a message channel that copies like a browser does. `hold` keeps
// answers back until release(), `dead` never answers.
async function load(file){const own={};globalThis.self=own;try{own.postMessage=()=>{};await import(`../src/${file}?${Math.random()}`);}finally{delete globalThis.self;}return own;}
function thread(own,{hold=false,dead=false}={}){
 const t=new EventTarget(),held=[];t.sent=[];t.out=0;t.most=0;t.terminated=false;t.terminate=()=>{t.terminated=true;};const say=data=>t.dispatchEvent(Object.assign(new Event('message'),{data}));
 t.postMessage=(m,transfer=[])=>{const copy=structuredClone(m,{transfer});t.sent.push(copy);t.most=Math.max(t.most,++t.out);if(dead)return;const answer=()=>{let r;globalThis.self={postMessage:v=>{r=v;}};try{own.onmessage({data:copy});}finally{delete globalThis.self;}t.out--;if(!t.terminated)say(structuredClone(r));};hold?held.push(answer):queueMicrotask(answer);};
 t.release=()=>held.shift()?.();return t;
}
const tick=()=>new Promise(r=>setTimeout(r,0)),W=256,H=192,K=[5,5];
function frame(discs){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=[120+8*Math.sin(x/9),125+8*Math.sin(y/7),130];for(const d of discs){const u=(x-d.x)/d.r,v=(y-d.y)/d.r;if(u*u+v*v<1){const m=18*Math.sin(u*(5+d.s))+18*Math.cos(v*(7-d.s)+d.s);c=[190+m,50+m,40+m];}}const i=4*(y*W+x);data.set([...c,255],i);}return {data,width:W,height:H};}
const box=d=>[(d.x-d.r)*5,(d.y-d.r)*5,d.r*10,d.r*10],world=t=>[{x:60+t*.1,y:90,r:20,s:1},{x:200-t*.1,y:120,r:20,s:3}];
const follow=(discs,t0=0)=>{const f=new ItemFollower();f.see(frame(discs(t0)),t0,K);f.pin();f.anchor(discs(t0).map((d,i)=>({id:i+1,bbox:box(d)})));return f;};
test('catching up with an analysis: straight to the known place gives the place that every frame in between gives',()=>{
 const f=follow(world),g=new ItemFollower();for(let t=40;t<=400;t+=40)f.see(frame(world(t)),t,K);f.pin();g.see(frame(world(400)),400,K);g.pin();for(let t=440;t<=1000;t+=40){f.see(frame(world(t)),t,K);g.see(frame(world(t)),t,K);}
 const found=world(400).map((d,i)=>({id:i+1,bbox:box(d)}));f.anchor(found);g.anchor(found);for(const id of [1,2]){const a=f.now(id),b=g.now(id),q=box(world(1000)[id-1]);assert.equal(a.lost,false);assert.equal(b.lost,false);for(const p of [a.bbox,b.bbox])assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<.05*q[2],`${id}: ${p} ${q}`);}
});
test('something else in the known place gets no shortcut and no label',()=>{
 const at=t=>[{x:100,y:90,r:20,s:t<700?1:4}],f=follow(at);for(let t=40;t<=400;t+=40)f.see(frame(at(t)),t,K);f.pin();for(let t=440;t<=1000;t+=40)f.see(frame(at(t)),t,K);f.anchor([{id:1,bbox:box(at(400)[0])}]);assert.equal(f.now(1).lost,true);
});
const seen=d=>[{class:'apple',bbox:box(d)}],known=(id,d)=>({id,class:'apple',bbox:box(d)});
test('a look-alike in the same place, same colour and other markings, does not continue the number',()=>{
 const was={x:100,y:90,r:20,s:1},now={x:101,y:91,r:20,s:4},f=follow(()=>[was]);f.see(frame([now]),40,K);f.pin();assert.deepEqual(replacedItems([known(1,was)],f,seen(now)),[1]);
 // Also after it had been covered for a whole analysis.
 const g=follow(()=>[was]);g.see(frame([]),40,K);g.pin();g.anchor([],[],[{id:1}]);assert.equal(g.now(1),null);g.see(frame([now]),500,K);g.pin();assert.deepEqual(replacedItems([known(1,was)],g,seen(now)),[1]);
});
test('the same item that was covered, moved a little or came closer keeps its number',()=>{
 const was={x:100,y:90,r:20,s:1};for(const back of [was,{...was,x:112,y:84},{...was,r:23}]){const g=follow(()=>[was]);g.see(frame([]),40,K);g.pin();g.anchor([],[],[{id:1}]);g.see(frame([back]),500,K);g.pin();assert.deepEqual(replacedItems([known(1,was)],g,seen(back)),[]);}
});
test('an item that is covered by another known item is not replaced by it',()=>{
 const a={x:100,y:90,r:20,s:1},b={x:160,y:90,r:20,s:4},f=follow(()=>[a,b]);for(let x=160;x>=100;x-=6)f.see(frame([a,{...b,x}]),40+(160-x)*8,K);f.pin();const over={...b,x:100};assert.equal(f.pinnedBox(1),null);assert.ok(f.pinnedBox(2));assert.deepEqual(replacedItems([known(1,a),known(2,b)],f,seen(over)),[]);
});
test('memory stays bounded with sleeping patches and analyses that never end',()=>{
 const f=follow(world);for(let t=40;t<=60000;t+=40){f.see(frame([]),t,K);if(t%4000===0){f.pin();f.anchor([],[],[{id:1}]);f.pin();}}assert.ok(f.frames.length<40,`${f.frames.length}`);assert.equal(f.asleep.size,1);f.anchor([],[],[]);assert.equal(f.asleep.size,0);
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
 const own=await load('barcode-worker.js');for(const worker of [new BarcodeWorker({createWorker:()=>{throw Error('blocked');}}),new BarcodeWorker({createWorker:()=>thread(own,{dead:true}),loading:30})]){const r=new LocalBarcodeReader({worker});assert.equal((await r.read(print(A))).code,A);assert.equal(worker.broken,true);assert.equal(r.workMs,0);assert.equal((await r.read(print(B))).code,B);}
});
test('a contour measured in the worker is the one the page measures, with the same doubts',async()=>{
 const own=await load('surface-worker.js'),side=112,paint=(c,dx=0)=>{const p=new Uint8ClampedArray(side*side*4);for(let y=0;y<side;y++)for(let x=0;x<side;x++){const u=(x-56-dx)/44,v=(y-56)/47,inside=u*u+v*v<1,m=9*Math.sin(x/5)*Math.cos(y/6);p.set(inside?[...c.map(q=>q+m),255]:[136,136,153,255],4*(y*side+x));}return p;};
 const ask=job=>new Promise((ok,no)=>{const t=thread(own);t.addEventListener('message',e=>e.data.error?no(Error(e.data.error)):ok(e.data.result.fits[0]));t.postMessage({id:1,jobs:[job]});}),bbox=[100,100,300,300],base={side,box:bbox,key:'k',mode:'live',width:960,height:720,observedFrame:1};let previous=null,valid=0,lost=0;
 for(const [n,c,cls] of [[0,[190,45,40],'apple'],[1,[192,46,41],'apple'],[2,[40,60,200],'apple'],[3,[230,140,30],'orange'],[4,[120,120,125],'apple']]){
  const pixels=paint(c,n),wide=wideBox(bbox,960,720),crops=[{box:bbox,pixels},{box:wide,pixels:paint(c,n)}],item={class:cls,bbox,manual:false,neighbours:[[420,100,200,200]]},job={...base,fitTime:100+n*50,previous,item};
  const here=fitItem({...job,pixels,crop:b=>b.every((v,i)=>v===bbox[i])?pixels:crops[1].pixels}),there=await ask({...job,crops});assert.deepEqual(there.surface,structuredClone(here),`case ${n}`);if(here.lost){lost++;assert.equal(there.condition,null);previous=null;continue;}assert.deepEqual(there.condition,structuredClone(surfaceCondition(here,cls)));if(here.registration?.valid)valid++;previous=here;}
 assert.ok(valid>=2,`${valid} valid contours compared, ${lost} lost`);
});
test('a worker that breaks after the canvas was drawn anew: the first question gets no answer from the second picture',async()=>{
 const own=await load('barcode-worker.js'),a=print(A),b=print(B),shared={width:a.width,height:a.height,now:a,getContext(){return {getImageData:(...v)=>this.now.getContext('2d').getImageData(...v)};}},r=new LocalBarcodeReader({worker:new BarcodeWorker({createWorker:()=>thread(own,{dead:true}),loading:40})});
 const first=r.read(shared);await tick();shared.now=b;const second=r.read(shared);assert.equal(await first,null);assert.equal((await second).code,B);
});
