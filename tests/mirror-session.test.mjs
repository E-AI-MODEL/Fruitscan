import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mirrorSession} from '../src/mirror-session.mjs';
function frame(){
 const w={location:{href:'https://eaimodel.nl/fruitscan/?mirror=1',origin:'https://eaimodel.nl'}};
 const calls=[];w.parent={location:{href:'https://eaimodel.nl/tools/anatomie/labs/anatomiespiegel/'},eaiProductSession:{version:1,borrow(c){calls.push(['borrow',c]);return 'clone'},back(c){calls.push(['back',c])},stop(c){calls.push(['stop',c])}}};return [w,calls];
}
test('only exact same-origin anatomy host can supply a borrowed stream',()=>{
 const [w,calls]=frame(),s=mirrorSession(w);assert.ok(s);assert.equal(s.borrow(),'clone');s.back();s.stop();assert.deepEqual(calls.map(x=>x[0]),['borrow','back','stop']);assert.ok(calls.every(x=>x[1]===w));
 w.parent.location.href='https://other.example/tools/anatomie/labs/anatomiespiegel/';assert.equal(mirrorSession(w),null);
 w.parent.location.href='https://eaimodel.nl/';assert.equal(mirrorSession(w),null);
 w.parent=w;assert.equal(mirrorSession(w),null);
});
test('standalone and malformed bridges retain standalone behavior',()=>{
 const [w]=frame();w.location.href='https://eaimodel.nl/fruitscan/';assert.equal(mirrorSession(w),null);
 w.location.href+='?mirror=1';w.parent.eaiProductSession.version=2;assert.equal(mirrorSession(w),null);
});
test('concurrent bridge accepts only version 2 and forwards derived observations',()=>{
 const [w,calls]=frame();w.location.href='https://eaimodel.nl/fruitscan/?mirror=2';
 const b=w.parent.eaiProductSession;b.version=2;b.present=(c,items)=>calls.push(['present',c,items]);
 const s=mirrorSession(w);assert.ok(s.concurrent);assert.equal(s.borrow(),'clone');s.present([{id:'1'}]);assert.equal(calls[1][1],w);assert.deepEqual(calls[1][2],[{id:'1'}]);
 w.location.href='https://eaimodel.nl/fruitscan/?mirror=1';assert.equal(mirrorSession(w),null);
});
test('hand snapshots remain optional and originate in the same authorized host',()=>{
 const [w]=frame();w.location.href='https://eaimodel.nl/fruitscan/?mirror=2';const b=w.parent.eaiProductSession;b.version=2;b.present=()=>{};
 assert.equal(mirrorSession(w).handFrame(),null);
 const snapshot={at:100,regions:[[.1,.2,.3,.4]]};
 b.handFrame=caller=>{assert.equal(caller,w);return snapshot;};assert.equal(mirrorSession(w).handFrame(),snapshot);
});
