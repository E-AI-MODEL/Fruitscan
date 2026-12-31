import test from 'node:test';import assert from 'node:assert/strict';
import {windows,unproject,confirmAdditional} from './instance-proposals.mjs';
test('four overlapping crops span the complete source',()=>{
 const w=768,h=512,r=windows(w,h);assert.equal(r.length,4);assert.deepEqual(r[0],[0,0,476,317]);assert.deepEqual(r[3],[292,195,476,317]);
 assert.equal(windows(200,100).length,0);
});
test('projection respects crop geometry and rejects artificial edge truncation',()=>{
 const p={class:'apple',score:.9,bbox:[20,30,40,50]};assert.deepEqual(unproject(p,[200,100,400,300],[200,150],600,500).bbox,[240,160,80,100]);
 assert.equal(unproject({...p,bbox:[1,30,40,50]},[200,100,400,300],[200,150],600,500),null);
 assert.notEqual(unproject({...p,bbox:[1,30,40,50]},[0,100,400,300],[200,150],600,500),null);
});
const p=(bbox,opts={})=>({class:'apple',bbox,score:.8,registered:true,...opts});
test('an accepted primary registration is preserved, tile duplicates rejected',()=>{
 const base=p([0,0,40,40]),q=p([1,1,39,39],{score:.95}),r=p([60,60,35,35]);const o=confirmAdditional([base],[q,r]);
 assert.deepEqual(o.combined,[base,r]);assert.equal(o.added.length,1);
});
test('overlapping differently classified new candidates are withheld',()=>{
 const a=p([30,30,40,40]),b=p([31,31,40,40],{class:'orange'});
 assert.deepEqual(confirmAdditional([],[a,b]).added,[]);
});
test('invalid broad primary can give way to a valid narrower same-class observation',()=>{
 const a=p([0,0,90,90],{registered:false}),b=p([20,20,30,30]);assert.deepEqual(confirmAdditional([a],[b]).combined,[b]);
});
test('low confidence or invalid shapes never create an active candidate',()=>{
 assert.deepEqual(confirmAdditional([],[p([0,0,90,90],{score:.64}),p([10,10,50,50],{registered:false})]).added,[]);
});
import {corroboratedRecovery} from './instance-proposals.mjs';
import {recoverExclusive} from './observed-ownership.mjs';
import {recoverInitial} from './initial-recovery.mjs';
test('corroboration requires an invalid same-name primary and no conflicting current class',()=>{
 const a=p([30,30,40,40],{score:.95}),b=p([28,28,44,44],{registered:false});
 assert.deepEqual(corroboratedRecovery([b],[a]),[a]);
 assert.deepEqual(corroboratedRecovery([p(b.bbox)],[a]),[]);
 assert.deepEqual(corroboratedRecovery([b,p(a.bbox,{class:'orange'})],[a]),[]);
 assert.deepEqual(corroboratedRecovery([], [a]),[]);
});
test('ownership cannot alter an already valid fit or infer a new boundary without observed neighbouring masks',()=>{
 const q={surface:{width:160,height:160,mask:new Uint8Array(160*160).fill(255)},pixels:new Uint8Array(160*160*4),kind:'apple',score:.95,box:[0,0,100,100]};
 assert.equal(recoverExclusive({...q,registration:{valid:true}},[q]),null);
 assert.equal(recoverExclusive(q,[]),null);
 assert.equal(recoverExclusive(q,[{...q,box:[20,20,20,20],registration:{valid:true}}]),null);
});
test('initial recovery never proceeds without high confidence and an observed colour foreground',()=>{
 const pixels=new Uint8Array(160*160*4);
 assert.equal(recoverInitial(pixels,'apple',1,.6),null);
 assert.equal(recoverInitial(pixels,'apple',1,.95),null);
});
