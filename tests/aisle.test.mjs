import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findPatches,matchSpots,nearestSpot} from '../src/aisle.mjs';
const w=156,h=238;
function scene(rgb,list){
 const image=new Uint8ClampedArray(w*h*4);
 for(const [x,y,a,b] of list)for(let v=0;v<h;v++)for(let u=0;u<w;u++){
  if(((u-x)/a)**2+((v-y)/b)**2<1)image.set([...rgb,255],4*(u+v*w));
 }
 return image;
}
const red=[196,37,42],yellow=[220,223,45];
const tray=scene(red,Array.from({length:20},(_,i)=>[22+i%4*37,30+Math.floor(i/4)*38,17,17]));
const banana=scene(yellow,[[22,53,14,32],[86,69,13,44],[26,161,22,44],[124,162,20,45]]);
const hint=(kind,score=.77)=>[{class:kind,score,bbox:[0,0,w,h]}];
test('one detector box over a tray gives separate targets on red peel',()=>{
 const marks=findPatches(tray,w,h,hint('apple'));
 assert.equal(marks.length,20);
 for(const m of marks)assert.equal(tray[(m.y*w+m.x)*4],196);
});
test('a detector hint cannot paint another colour or a blank frame',()=>{
 assert.equal(findPatches(tray,w,h,hint('banana')).length,0);
 assert.equal(findPatches(banana,w,h,hint('apple')).length,0);
 assert.equal(findPatches(banana,w,h,[]).length,0);
 assert.equal(findPatches(banana,w,h,hint('banana',.49)).length,0);
 assert.equal(findPatches(scene(red,[]),w,h,hint('apple')).length,0);
 assert.equal(findPatches(scene(red,[[70,80,54,54]]),w,h,hint('apple')).length,0);
 assert.equal(findPatches(scene(yellow,[[74,110,65,11]]),w,h,hint('banana')).length,0);
});
test('banana clusters can be tapped with weak but colour-supported evidence',()=>{
 const marks=findPatches(banana,w,h,hint('banana',.52));
 assert.equal(marks.length,4);
 assert.ok(marks.every(m=>m.kind==='banana'&&m.colour==='Geel'));
});
test('a small movement keeps the mark. A pan clears it and a different fruit has a new id',()=>{
 let n=0;const next=()=>++n;
 const old=matchSpots([],findPatches(tray,w,h,hint('apple')),w,next);
 const moved=matchSpots(old,old.map(p=>({...p,x:p.x+2})),w,next);
 assert.deepEqual(moved.map(p=>p.id),old.map(p=>p.id));
 assert.equal(nearestSpot(moved,moved[3].x,moved[3].y,16).id,old[3].id);
 assert.equal(nearestSpot(moved,0,0,4),null);
 assert.equal(matchSpots(moved,[],w,next).length,0);
 const fresh=matchSpots(moved,findPatches(banana,w,h,hint('banana')),w,next);
 assert.ok(fresh.every(p=>p.id>old.length));
});
