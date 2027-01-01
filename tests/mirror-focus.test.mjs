import {test} from 'node:test';import assert from 'node:assert/strict';
import {mirrorRegion,sourcePrediction} from '../src/mirror-focus.mjs';
import {MirrorTracker} from '../src/mirror-tracker.mjs';
import {mirrorObservations} from '../src/mirror-observations.mjs';
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(new URL('../data/fruit-knowledge.json',import.meta.url)));
test('hand coordinates aim at both margins without losing whole-frame discovery',()=>{
 let left=[.03,.22,.11,.24],right=[.84,.22,.11,.24];
 assert.deepEqual(mirrorRegion(0,[left,right]),[0,0,1,1]);
 let a=mirrorRegion(1,[left,right]),b=mirrorRegion(4,[left,right]);assert.equal(a[0],0);assert.ok(a[2]>=.6);assert.ok(b[0]>=.39);assert.ok(b[0]+b[2]<=1);
 for(let t=0;t<45;t++){let r=mirrorRegion(t,[left,right]);assert.ok(r.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert.ok(r[0]+r[2]<=1.00001&&r[1]+r[3]<=1.00001);}
 assert.notDeepEqual(mirrorRegion(1),mirrorRegion(2));
});
test('crop projection preserves source coordinates and does not invent edge detections',()=>{
 let p={class:'banana',score:.8,bbox:[32,30,128,60]};let r=sourcePrediction(p,[.4,.1,.6,.7],1000,800,320,280);assert.deepEqual(r.bbox.map(Math.round),[460,140,240,120]);
 assert.equal(sourcePrediction({...p,bbox:[0,1,100,100]},[.4,.1,.6,.7],1000,800,320,280),null);
 assert.ok(sourcePrediction({...p,bbox:[0,1,100,100]},[0,0,.6,.7],1000,800,320,280));
});
const W=200,H=140;
function picture(x,kind='apple'){const bytes=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let a=0;a<W;a++){const u=(a-x)/20,v=(y-68)/20,d=u*u+v*v;let q=[112,118,123];if(kind&&d<1){const c=17*Math.sin(u*6)+16*Math.cos(v*9);q=kind==='apple'?[180+c,55+c,44+c]:[50+c,90+c,180+c];}bytes.set([...q,255],(y*W+a)*4)}return {width:W,height:H,data:bytes};}
const p=(x,score=.9)=>({class:'apple',score,bbox:[x-20,48,40,40]});
test('recognition holds through a missed detector turn only with current pixel evidence; never names a blank frame',()=>{
 const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();assert.ok(t.accept([p(60)],100,100));assert.equal(t.current(100).length,1);const id=t.current(100)[0].id;
 for(let at=180;at<=580;at+=80)t.see(picture(60+(at-100)/40),at,[1,1]);t.pin();assert.ok(t.accept([],580,580));assert.equal(t.current(580)[0].id,id);assert.ok(t.current(580)[0].bbox[0]>44);
 t.see(picture(90,null),660,[1,1]);assert.equal(t.current(660).length,0);assert.deepEqual(mirrorObservations(t.current(660),data,W,H,660),[]);assert.equal(t.current(1000).length,0);
});
test('an item that stayed in view keeps its number when the detector names it again after more than a second',()=>{
 const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();assert.ok(t.accept([p(60)],100,100));const id=t.current(100)[0].id;
 for(let at=180;at<=1780;at+=80)t.see(picture(60+(at-100)/40),at,[1,1]);t.pin();assert.ok(t.accept([],1780,1780));assert.equal(t.current(1780)[0].id,id);
 t.see(picture(103),1860,[1,1]);t.pin();assert.ok(t.accept([p(103)],1860,1860));assert.deepEqual(t.current(1860).map(q=>[q.id,q.seen]),[[id,1860]]);
 // Another kind at that place is another item.
 t.see(picture(103),1940,[1,1]);t.pin();assert.ok(t.accept([{...p(103),class:'orange'}],1940,1940));assert.deepEqual(t.current(1940).map(q=>[q.class,q.id!==id]),[['orange',true]]);
});
test('old inference and weak detections cannot display a product',()=>{
 const t=new MirrorTracker();t.see(picture(60),100,[1,1]);t.pin();assert.ok(!t.accept([p(60)],100,2300));assert.equal(t.current(2300).length,0);
 t.see(picture(60),2400,[1,1]);t.pin();assert.ok(t.accept([p(60,.57)],2400,2400));assert.equal(t.current(2400).length,0);
});
import {MirrorFrameClock,mirrorSurface} from '../src/mirror-frame.mjs';
test('a running media clock does not refresh a stalled presented camera frame',()=>{
 const clock=new MirrorFrameClock();assert.equal(clock.next({presented:0,count:0,mediaTime:0}),false);assert.equal(clock.next({presented:1,count:1,mediaTime:.1}),true);assert.equal(clock.next({presented:1,count:1,mediaTime:.8}),false);assert.equal(clock.next({presented:2,count:2,mediaTime:.9}),true);
 const other=new MirrorFrameClock();assert.equal(other.next({count:1,mediaTime:1}),true);assert.equal(other.next({count:1,mediaTime:2}),false);
});
test('a blank or unsupported surface cannot create geometry or a colour bar',()=>{
 const s=64,p=new Uint8ClampedArray(s*s*4).fill(128);assert.equal(mirrorSurface(p,s,'banana',[0,0,100,60],100),null);
});
test('information-only surface keeps an observed colour bar and anchored label without a trained worker',()=>{
 const side=64,p=new Uint8ClampedArray(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const on=((x-32)/25)**2+((y-32)/21)**2<1;
  p.set(on?[220,185,40,255]:[110,110,110,255],(y*side+x)*4);
 }
 const fit=mirrorSurface(p,side,'banana',[20,50,180,60],100);
 assert.ok(fit?.surface?.registration?.valid);
 assert.equal(fit.condition.state,'observed');assert.ok(fit.condition.parts[1]>.95);
 assert.ok(fit.surface.registration.anchors.center.every(x=>x>=0&&x<=1));
});
import {mirrorLabelSurface} from '../src/mirror-frame.mjs';
test('a strongly red apple information anchor needs no cutaway registration',()=>{
 const side=64,p=new Uint8ClampedArray(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const on=((x-32)/25)**2+((y-32)/21)**2<1;
  p.set(on?[180,40,25,255]:[110,110,110,255],(y*side+x)*4);
 }
 const fit=mirrorLabelSurface(p,side,'apple',[20,50,100,100],100);
 assert.ok(fit?.surface?.observedAnchor?.every(x=>x>=0&&x<=1));
 assert.equal(fit.surface.registration,undefined);assert.equal(fit.condition.state,'observed');assert.ok(fit.condition.parts[2]>.95);
 assert.equal(mirrorLabelSurface(new Uint8ClampedArray(side*side*4),side,'apple',[20,50,100,100],100),null);
 // Other products retain the existing compact validation; no widespread relaxation.
 assert.deepEqual(mirrorLabelSurface(p,side,'orange',[20,50,100,100],100),mirrorSurface(p,side,'orange',[20,50,100,100],100));
});

test('hand discovery retains the full view and covers both hands before background',()=>{
 const hands=[[.03,.22,.11,.24],[.84,.22,.11,.24]];
 for(const a of [.75,1,1.8]){
  assert.deepEqual(mirrorRegion(0,hands,[],a),[0,0,1,1]);
  const l=mirrorRegion(1,hands,[],a),r=mirrorRegion(2,hands,[],a);
  assert.ok(l[0]<=hands[0][0]&&l[0]+l[2]>=hands[0][0]+hands[0][2]);
  assert.ok(r[0]<=hands[1][0]&&r[0]+r[2]>=hands[1][0]+hands[1][2]);
  assert.ok(l[1]<=hands[0][1]&&l[1]+l[3]>=hands[0][1]+hands[0][3]);
  assert.deepEqual(mirrorRegion(3,hands,[],a),[0,0,1,1]);
  for(const v of [l,r])assert.ok(v[0]+v[2]<=1.00001&&v[1]+v[3]<=1.00001);
 }
});
