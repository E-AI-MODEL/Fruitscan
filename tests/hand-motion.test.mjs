import test from 'node:test';
import assert from 'node:assert/strict';
import {HandMotion} from '../src/hand-motion.mjs';
import {MirrorTracker} from '../src/mirror-tracker.mjs';
const a=[.17,.23,.16,.28],b=[.67,.23,.16,.28],move=(v,dx,dy=0)=>[v[0]+dx,v[1]+dy,v[2],v[3]];
const snap=(at,...regions)=>({at,regions});
const item=(id,x,y=40)=>({id,bbox:[x,y,40,40]});
test('hands reordered by the camera give only their own products a bounded search hint',()=>{
 const h=new HandMotion(),t=[item(1,35),item(2,135),item(3,95,115)];
 assert.equal(h.observe(snap(100,a,b),t,100,200,140).size,0);
 const q=h.observe(snap(180,move(b,-.05),move(a,.06,.02)),t,180,200,140);
 assert.equal(q.size,2);assert.ok(Math.abs(q.get(1)[0]-12)<1e-8);assert.ok(Math.abs(q.get(2)[0]+10)<1e-8);
 assert.equal(h.observe(snap(180,move(b,-.05),move(a,.06,.02)),t,200,200,140).size,0);
});
test('stale, ambiguous, missing and out-of-frame hand samples do not move a product',()=>{
 const h=new HandMotion(),t=[item(1,35)];
 h.observe(snap(100,a),t,100,200,140);assert.equal(h.observe(snap(200,move(a,.05)),t,500,200,140).size,0);
 h.observe(snap(600,a),t,600,200,140);assert.equal(h.observe(snap(680,move(a,.04),move(a,.05)),t,680,200,140).size,0);
 assert.equal(h.observe(snap(900,move(a,2)),t,900,200,140).size,0);
});
const W=200,H=140;
function picture(x,kind='apple'){const bytes=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let a=0;a<W;a++){const u=(a-x)/20,v=(y-68)/20,d=u*u+v*v;let q=[112,118,123];if(kind&&d<1){const c=17*Math.sin(u*6)+16*Math.cos(v*9);q=kind==='apple'?[180+c,55+c,44+c]:[50+c,90+c,180+c];}bytes.set([...q,255],(y*W+a)*4)}return {width:W,height:H,data:bytes};}
test('a moving hand starts a search, but cannot keep a product on a blank or different-colour frame',()=>{
 const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();t.accept([{class:'apple',score:.9,bbox:[40,48,40,40]}],100,100);
 const id=t.current(100)[0].id;t.see(picture(82),180,[1,1],new Map([[id,[22,0]]]));const here=t.current(180)[0];
 assert.equal(here.id,id);assert.ok(Math.abs(here.bbox[0]-62)<5);
 t.see(picture(104,'other'),260,[1,1],new Map([[id,[22,0]]]));assert.equal(t.current(260).length,0);
 t.see(picture(126,null),340,[1,1],new Map([[id,[22,0]]]));assert.equal(t.current(340).length,0);
});
test('a fast distinctive patch is recovered with the hand hint, not by inheriting the hand position',()=>{
 const setup=()=>{const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();t.accept([{class:'apple',score:.9,bbox:[40,48,40,40]}],100,100);return t;};
 const without=setup(),withHint=setup(),id=withHint.current(100)[0].id;
 without.see(picture(105),150,[1,1]);withHint.see(picture(105),150,[1,1],new Map([[id,[45,0]]]));
 assert.equal(without.current(150).length,0);assert.equal(withHint.current(150)[0].id,id);assert.ok(Math.abs(withHint.current(150)[0].bbox[0]-85)<5);
});
test('two matching patches at different places do not transfer the existing identity to the hand',()=>{
 const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();t.accept([{class:'apple',score:.9,bbox:[40,48,40,40]}],100,100);
 const id=t.current(100)[0].id,first=picture(60),second=picture(105);
 for(let y=0;y<H;y++)for(let x=85;x<125;x++)first.data.set(second.data.subarray((y*W+x)*4,(y*W+x)*4+4),(y*W+x)*4);
 t.see(first,150,[1,1],new Map([[id,[45,0]]]));assert.equal(t.current(150).length,0);
});
