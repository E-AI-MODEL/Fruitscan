import test from 'node:test';import assert from 'node:assert/strict';
import {pairNames,conservativeNames} from '../src/detector-pair.mjs';import {makeProductObserver,nameWorker} from '../src/product-engine.mjs';
const p=(kind,score,bbox=[100,100,200,200])=>({class:kind,score,bbox}),names=(a,b)=>pairNames(a,b,640,480).filter(q=>q.score>=.58).map(q=>[q.class,q.by]);
test('what the shipped detector names stays, unless the other sees nothing of it there',()=>{
 assert.deepEqual(names([p('apple',.6)],[p('apple',.25)]),[['apple','shipped']]);assert.deepEqual(names([p('apple',.9)],[p('apple',.9)]),[['apple','both']]);
 assert.deepEqual(names([p('apple',.9)],[]),[]);assert.deepEqual(names([p('apple',.9)],[p('apple',.9,[400,100,200,200])]),[['apple','other']],'elsewhere is not there');assert.deepEqual(names([p('apple',.7)],[p('apple',.3),p('orange',.9,[105,100,200,200])]),[['apple','shipped']],'one name for one place');
});
test('the other detector alone names small fruit, or what it is very sure of; two doubts at one place are a name',()=>{
 const small=[10,10,60,60];assert.deepEqual(names([],[p('orange',.6,small)]),[['orange','other']]);assert.deepEqual(names([],[p('orange',.7)]),[]);assert.deepEqual(names([],[p('orange',.83)]),[['orange','other']]);
 assert.deepEqual(names([p('banana',.52)],[p('banana',.51)]),[['banana','both']]);assert.deepEqual(names([p('banana',.52)],[p('apple',.51)]),[]);assert.deepEqual(names([p('banana',.52)],[p('banana',.45)]),[]);
});
test('what is not admitted never reaches the threshold',()=>{
 const r=pairNames([],[p('orange',.7)],640,480);assert.equal(r.length,1);assert.ok(r[0].score<.58);assert.deepEqual(pairNames([p('apple',.9)],[p('apple',.1)],640,480),[],'a contradicted name is gone');
});
const worker=answer=>kind=>{const l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){queueMicrotask(()=>l.get('message')({data:{id,result:frame?{ms:5,backend:'wasm',predictions:answer(kind,frame)}:{backend:'wasm'}}}));}};};
test('the shipped detector alone where only the contour model is in the build; both on the same picture otherwise',async()=>{
 const asked=[],createWorker=worker((kind,f)=>{asked.push([kind,f.pixels[0],f.pixels.length]);return kind==='shipped'?[p('apple',.8)]:[];});const f=()=>({data:new Uint8ClampedArray(640*480*4).fill(9),width:640,height:480});
 assert.equal((await nameWorker('http://x/',{engine:'contour',createWorker}).names(f())).predictions.length,1);assert.deepEqual(asked,[['shipped',9,1228800]]);asked.length=0;
 assert.equal((await nameWorker('http://x/',{engine:'combined',createWorker}).names(f())).predictions.length,0);assert.deepEqual(asked,[['shipped',9,1228800],['other',9,1228800]]);
});
test('the middle of the picture is only looked at when the whole gives no name, and lands in its own place',async()=>{
 let n=0;const at=first=>makeProductObserver('http://x/',{engine:'contour',createWorker:worker((_,f)=>{n++;return f.width===640?first:[p('banana',.7,[10,20,30,40]),p('person',.9)];})}),frame=()=>({pixels:new Uint8ClampedArray(640*480*4),width:640,height:480}),middle=()=>({pixels:new Uint8ClampedArray(320*240*4),width:320,height:240,box:[200,150,640,480]}),o={sourceWidth:1280,sourceHeight:960};
 const r=await at([]).observe(frame(),{...o,middle:middle()});assert.equal(n,2);assert.deepEqual(r.instances.map(q=>[q.class,q.bbox]),[['banana',[220,190,60,80]]]);n=0;
 assert.deepEqual((await at([p('apple',.7,[1,1,20,20])]).observe(frame(),{...o,middle:middle()})).instances.map(q=>q.bbox),[[2,2,40,40]]);assert.equal(n,1);await at([]).observe(frame(),o);assert.equal(n,2);
});

test('mirror budget leaves the primary detector available and never opens the second when off',async()=>{
 const calls=[];const createWorker=kind=>{const listeners=new Map();return {addEventListener:(k,f)=>listeners.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){calls.push([kind,frame?'frame':'open',frame?.pixels[0]]);const result=frame?{predictions:[p('apple',.9)],ms:5}:{backend:'wasm'};queueMicrotask(()=>listeners.get('message')?.({data:{id,result}}));}};};
 const w=nameWorker('http://x/',{engine:'combined',deferSecond:true,createWorker}),f=n=>({data:new Uint8ClampedArray(64).fill(n),width:4,height:4});
 try{await w.ready();const a=await w.names(f(1),{live:true,policy:'off'});assert.equal(a.predictions[0].class,'apple');assert.equal(a.second,'budget');assert.ok(calls.every(x=>x[0]==='shipped'));
  const b=await w.names(f(2),{live:true,policy:'recover'});assert.equal(b.predictions[0].class,'apple');assert.ok(calls.every(x=>x[0]==='shipped'));
  await w.names(f(3),{live:true,policy:'discover'});await new Promise(r=>setTimeout(r,5));const c=await w.names(f(4),{live:true,policy:'discover'});assert.equal(c.predictions[0].class,'apple');assert.ok(calls.some(x=>x[0]==='other'&&x[1]==='frame'&&x[2]===4));
 }finally{w.dispose();}
});
test('late mirror-only inference never replaces the next frames primary result',async()=>{
 const calls=[],createWorker=kind=>{const listeners=new Map();return {addEventListener:(k,f)=>listeners.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){const say=result=>listeners.get('message')?.({data:{id,result}});if(!frame)return queueMicrotask(()=>say({backend:'wasm'}));const tag=frame.pixels[0];calls.push([kind,tag]);const predictions=[p(tag===1?'banana':'apple',.97)];if(kind==='other')setTimeout(()=>say({ms:650,predictions}),650);else queueMicrotask(()=>say({ms:5,predictions}));}};};
 const w=nameWorker('http://x/',{engine:'combined',deferSecond:true,createWorker}),f=n=>({data:new Uint8ClampedArray(64).fill(n),width:4,height:4});
 try{await w.ready();await w.names(f(0),{live:true,policy:'discover'});await new Promise(r=>setTimeout(r,5));const start=performance.now(),a=await w.names(f(1),{live:true,policy:'discover'});assert.equal(a.predictions[0].class,'banana');assert.equal(a.second,'late');assert.ok(performance.now()-start<550);
  const b=await w.names(f(2),{live:true,policy:'discover'});assert.equal(b.predictions[0].class,'apple');assert.equal(b.second,'late');assert.ok(!calls.some(x=>x[0]==='other'&&x[1]===2));
 }finally{w.dispose();}
});

test('live fusion preserves a primary name and accepts only corroborated or clear small new objects',()=>{
 const base=[p('banana',.83)],different=[p('apple',.97,[100,100,200,200])],small=[p('orange',.85,[420,30,40,40])];
 assert.deepEqual(conservativeNames(base,[],640,480).map(q=>q.class),['banana']);
 assert.deepEqual(conservativeNames(base,different,640,480).map(q=>q.class),['banana']);
 assert.deepEqual(conservativeNames(base,small,640,480).map(q=>q.class),['banana','orange']);
 assert.deepEqual(conservativeNames([], [p('apple',.99)],640,480),[]);
});
