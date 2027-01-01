import test from 'node:test';import assert from 'node:assert/strict';
import {pairNames} from '../src/detector-pair.mjs';import {makeProductObserver,nameWorker} from '../src/product-engine.mjs';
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
const stuck=(how)=>kind=>{const l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){const say=result=>l.get('message')?.({data:{id,result}});
 if(kind==='shipped')return void queueMicrotask(()=>say(frame?{ms:5,predictions:[p('apple',.8)]}:{backend:'wasm'}));if(how==='opening')return;if(how==='broken')return void queueMicrotask(()=>l.get('message')({data:{id,error:'no'}}));
 if(!frame)return void queueMicrotask(()=>say({}));if(how==='slow')setTimeout(()=>say({ms:9,predictions:[]}),1700);}};};
test('a second detector that is not there yet, broken or late never keeps the shipped one from naming; a photo waits for it',async()=>{
 const f=()=>({data:new Uint8ClampedArray(64),width:4,height:4}),n=how=>nameWorker('http://x/',{engine:'combined',createWorker:stuck(how)});
 let w=n('opening'),r=await w.names(f(),{live:true});assert.deepEqual([r.predictions.length,r.second],[1,'none']);w.dispose();
 w=n('broken');r=await w.names(f());assert.deepEqual([r.predictions.length,r.second],[1,'failed']);
 w=n('slow');await w.names(f(),{live:true});await new Promise(ok=>setTimeout(ok,5));const at=performance.now();r=await w.names(f(),{live:true});assert.deepEqual([r.predictions.length,r.second],[1,'late']);assert.ok(performance.now()-at<1600);
 r=await w.names(f(),{live:true});assert.equal(r.second,'late','not asked again while it still works on the last one');
 r=await w.names(f());assert.deepEqual([r.predictions.length,r.second],[0,'ready'],'a photo gets the answer of both');
});
test('live waits only a bounded time after the first result and never reuses a late result on another picture',async()=>{
 const messages=[],createWorker=kind=>{const listeners=new Map();return {addEventListener:(k,f)=>listeners.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){
  const say=result=>listeners.get('message')?.({data:{id,result}});if(!frame)return queueMicrotask(()=>say({backend:'wasm'}));
  const tag=frame.pixels[0];messages.push([kind,tag]);const predictions=[p(tag===1?'banana':'apple',.97)];
  if(kind==='shipped')queueMicrotask(()=>say({ms:5,backend:'wasm',predictions}));else setTimeout(()=>say({ms:650,backend:'wasm',predictions}),650);
 }};};
 const w=nameWorker('http://x/',{engine:'combined',createWorker}),f=n=>({data:new Uint8ClampedArray(64).fill(n),width:4,height:4});
 try{await w.ready();await new Promise(r=>setTimeout(r,5));const start=performance.now(),a=await w.names(f(1),{live:true});
  assert.equal(a.predictions[0].class,'banana');assert.equal(a.second,'late');assert.ok(performance.now()-start<500);
  const b=await w.names(f(2),{live:true});assert.equal(b.predictions[0].class,'apple');assert.equal(b.second,'late');
  assert.deepEqual(messages,[['shipped',1],['other',1],['shipped',2]]);
  await new Promise(r=>setTimeout(r,700));const c=await w.names(f(2));assert.equal(c.predictions[0].class,'apple');assert.equal(c.second,'ready');
 }finally{w.dispose();}
});
test('a live crop deferred by a slow whole frame is tried on a new capture, not abandoned forever',async()=>{
 const asked=[],createWorker=()=>{const l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){
  const answer=result=>l.get('message')?.({data:{id,result}});if(!frame)return queueMicrotask(()=>answer({backend:'wasm'}));
  asked.push([frame.width,frame.pixels[0]]);setTimeout(()=>answer({ms:frame.width===640?520:5,backend:'wasm',predictions:frame.width===640?[]:[p('banana',.8,[10,20,30,40])]}),frame.width===640?520:5);
 }};};
 const o=makeProductObserver('http://x/',{engine:'contour',createWorker}),f=n=>({pixels:new Uint8ClampedArray(640*480*4).fill(n),width:640,height:480}),m=n=>({pixels:new Uint8ClampedArray(320*240*4).fill(n),width:320,height:240,box:[200,150,640,480]}),opts={sourceWidth:1280,sourceHeight:960,live:true};
 try{assert.deepEqual((await o.observe(f(1),{...opts,middle:m(1)})).instances,[]);
  const r=await o.observe(f(2),{...opts,middle:m(2)});assert.equal(r.instances[0].class,'banana');assert.deepEqual(r.instances[0].bbox,[220,190,60,80]);
  await o.observe(f(3),opts);assert.deepEqual(asked,[[640,1],[320,2],[640,3]]);
 }finally{o.dispose();}
});
