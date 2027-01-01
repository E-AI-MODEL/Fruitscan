import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MirrorEvidence,fullyObserved,contradictingBoxes,contradicts,conflictsWithFollowed} from '../src/mirror-evidence.mjs';
const b=[30,30,40,40], full=[0,0,100,100], partial=[50,0,50,100], item={id:1,bbox:b};
test('crop must actually observe entire product; truncated view is not a miss',()=>{
 assert.ok(fullyObserved(b,full));assert.ok(!fullyObserved(b,partial));assert.ok(!fullyObserved(null,full));
 const e=new MirrorEvidence();e.note([item],[],()=>b,full);
 assert.ok(e.keep(1,b,partial,[]));assert.ok(!e.keep(1,b,full,[]));
 e.note([],[item],()=>b,partial);e.note([item],[],()=>b,full);
 assert.ok(e.keep(1,b,full,[]));e.note([],[item],()=>b,full);
 assert.ok(!e.keep(1,b,full,[]));assert.ok(e.keep(1,b,partial,[]));
});
test('strong incompatible same-location detection is contradictory not a class assignment',()=>{
 const others=contradictingBoxes([{class:'bird',score:.9,bbox:b},{class:'person',score:.99,bbox:b},{class:'book',score:.79,bbox:b}]);
 assert.equal(others.length,1);assert.ok(contradicts(b,others));assert.ok(!contradicts([80,80,10,10],others));
 const e=new MirrorEvidence();e.note([item],[],()=>b,full);e.note([item],[],()=>b,full);assert.ok(!e.keep(1,b,full,others));e.reset();assert.ok(!e.keep(1,b,full,[]));
});

test('a local contradictory label cannot replace a currently followed product; full-view and separate products still count',()=>{
 const t={class:'banana',bbox:b},p={class:'apple',bbox:b};
 assert.ok(conflictsWithFollowed(p,[t],[0,0,80,80],full));
 assert.ok(!conflictsWithFollowed(p,[t],full,full));
 assert.ok(!conflictsWithFollowed({class:'apple',bbox:[80,80,15,15]},[t],[0,0,80,80],full));
 assert.ok(!conflictsWithFollowed(t,[t],[0,0,80,80],full));
});
