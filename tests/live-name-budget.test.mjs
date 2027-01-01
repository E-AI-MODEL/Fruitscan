import test from 'node:test';import assert from 'node:assert/strict';
import {LiveNameBudget} from '../src/live-name-budget.mjs';import {conservativeNames} from '../src/detector-pair.mjs';import {nameWorker} from '../src/product-engine.mjs';
const p=(kind,score,bbox=[20,20,180,180])=>({class:kind,score,bbox});
test('camera cadence selects recovery/discovery and pauses the second detector under sustained congestion',()=>{
 const b=new LiveNameBudget();b.frame(0);b.frame(80);assert.equal(b.mode(3),'discover');assert.equal(b.mode(2),'recover');
 b.frame(550);b.frame(1000);b.frame(1500);assert.equal(b.mode(3),'off');
 for(let t=1580;t<3100;t+=80)b.frame(t);assert.equal(b.mode(3),'discover');
});
test('no absent-model veto or extra large uncorroborated label; small confident detections still possible',()=>{
 assert.deepEqual(conservativeNames([p('apple',.9)],[],640,480).map(x=>x.class),['apple']);
 assert.equal(conservativeNames([],[p('apple',.99)],640,480).length,0);
 assert.equal(conservativeNames([],[p('orange',.7,[5,5,50,50])],640,480).length,0);
 assert.equal(conservativeNames([],[p('orange',.74,[5,5,50,50])],640,480).length,1);
 assert.equal(conservativeNames([p('banana',.52)],[p('banana',.51)],640,480).length,1);
});
test('recover/off do not launch the second worker on a named view, while a photo still uses both',async()=>{
 const asked=[];const createWorker=kind=>{let l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id,frame}){asked.push([kind,!!frame]);queueMicrotask(()=>l.get('message')?.({data:{id,result:frame?{predictions:[p('apple',.9)],ms:1}:{backend:'wasm'}}}));}}};
 const w=nameWorker('http://x/',{engine:'combined',deferSecond:true,createWorker}),f=()=>({pixels:new Uint8ClampedArray(64),width:4,height:4});
 try{await w.ready();await w.names(f(),{live:true,policy:'off'});await w.names(f(),{live:true,policy:'recover'});assert.deepEqual(asked.map(x=>x[0]),['shipped','shipped','shipped']);await w.names(f());assert.ok(asked.some(([k,frame])=>k==='other'&&frame));}finally{w.dispose();}
});
