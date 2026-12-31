import test from 'node:test';import assert from 'node:assert/strict';
import {InstanceTracker as Tracker} from '../src/instance-tracks.mjs';
// Association only: every frame here is judged the moment it is captured. Late results are
// covered by instance-followups.test.mjs.
class InstanceTracker extends Tracker{update(items,time){return super.update(items.map(i=>({...i,observedAt:time})),time);}}
// Synthetic positions with known identity: this proves association rules, not
// accuracy on real video.
const A=[1,0,0],B=[0,1,0],C=[0,0,1];
const item=(x,colour,{y=100,size=80,form='whole',cls='apple'}={})=>({class:cls,score:.9,confidence:.9,form,colour,bbox:[x,y,size,size],observedAt:0});
const run=(t,frames,step=100,start=0)=>frames.map((f,i)=>t.update(f,start+i*step));
const idOf=(tracks,colour)=>tracks.find(t=>t.colour===colour)?.id;
test('several moving items keep their own identity, whatever the detection order',()=>{
 const t=new InstanceTracker(),out=run(t,Array.from({length:12},(_,i)=>{const f=[item(20+i*8,A),item(300-i*4,B),item(500,C,{y:100+i*6})];return i%2?f.reverse():f;}));
 for(const f of [A,B,C])assert.equal(new Set(out.map(o=>idOf(o,f))).size,1);
 assert.equal(new Set(out.at(-1).map(x=>x.id)).size,3);assert.equal(out.at(-1)[0].sightings,12);
});
test('crossing: identities never swap; without unique evidence they end',()=>{
 for(const [fa,fb,label] of [[A,B,'different looks'],[A,A.slice(),'same looks']]){
  const t=new InstanceTracker(),out=run(t,Array.from({length:21},(_,i)=>[item(i*20,fa),item(400-i*20,fb,{y:110})]));
  const first=[idOf(out[0],fa),idOf(out[0],fb)];
  for(const o of out){assert.notEqual(idOf(o,fa),first[1],label+' swap');assert.notEqual(idOf(o,fb),first[0],label+' swap');assert.equal(new Set(o.map(x=>x.id)).size,o.length);}
 }
});
test('crossing with a merged frame: one detection cannot carry two histories',()=>{
 const t=new InstanceTracker(),before=run(t,[[item(100,A),item(260,B)],[item(140,A),item(220,B)]]).at(-1);
 t.update([item(180,A)],200);const after=t.update([item(220,A),item(140,B)],300);
 assert.notEqual(idOf(after,A),idOf(before,B));assert.notEqual(idOf(after,B),idOf(before,A));
});
test('replacement at the same spot gets a new identity, also after a gap',()=>{
 for(const gap of [0,3]){const t=new InstanceTracker(),[old]=t.update([item(100,A)],0);let time=100;for(let i=0;i<gap;i++,time+=500)assert.deepEqual(t.update([],time),[]);
  const [now]=t.update([item(100,B)],time);assert.notEqual(now.id,old.id);assert.equal(now.sightings,1);
  const [again]=t.update([item(100,B)],time+100);assert.equal(again.id,now.id);
  assert.notEqual(t.update([item(100,A)],time+200)[0].id,now.id);}
});
test('a different product at the same spot never inherits an identity',()=>{
 const t=new InstanceTracker(),[a]=t.update([item(100,A)],0);assert.notEqual(t.update([item(100,A,{cls:'orange'})],100)[0].id,a.id);
});
test('occlusion: hidden while unseen, back with the same identity, forgotten later',()=>{
 const t=new InstanceTracker(),[a]=run(t,[[item(100,A)],[item(104,A)]]).at(-1);
 for(const time of [200,300,400])assert.deepEqual(t.update([],time),[],'an unseen item is not drawn');
 const [back]=t.update([item(112,A)],500);assert.equal(back.id,a.id);assert(back.returned);assert.equal(t.update([item(114,A)],600)[0].returned,false);
 t.update([],700);assert.notEqual(t.update([item(114,A)],600+2500)[0].id,a.id);
});
test('slow analyses: a longer absence returns only with the same place, colour and no rival',()=>{
 const go=(later,first=[item(100,A)])=>{const t=new InstanceTracker(),before=t.update(first,0);t.update([],700);return [before,t.update(later,1500)];};
 const [[a],[same]]=go([item(104,A)]);assert.equal(same.id,a.id);assert(same.returned);
 for(const other of [[item(104,B)],[item(400,A)],[item(104,A,{cls:'orange'})]]){const [[p],[q]]=go(other);assert.notEqual(q.id,p.id);}
 const [[p],two]=go([item(90,A),item(170,A)]);assert(two.every(t=>t.id!==p.id),'two possible owners: neither inherits');
 const [old,[one]]=go([item(140,A)],[item(90,A),item(185,A)]);assert(old.every(t=>t.id!==one.id),'two possible histories: a new identity');
 // The same holds when every analysis takes longer than the matcher remembers.
 const t=new InstanceTracker(),slow=[0,1300,2600].map(time=>t.update([item(100,A),item(400,B)],time));assert.equal(new Set(slow.map(f=>idOf(f,A))).size,1);assert.equal(new Set(slow.map(f=>idOf(f,B))).size,1);
});
test('one of two occluded: the visible one is not confused with the hidden one',()=>{
 const t=new InstanceTracker(),o=t.update([item(100,A),item(300,B)],0),[a,b]=[idOf(o,A),idOf(o,B)];
 for(const time of [100,200])assert.deepEqual(t.update([item(300,B)],time).map(x=>x.id),[b]);
 const back=t.update([item(300,B),item(104,A)],300);assert.equal(idOf(back,A),a);assert.equal(idOf(back,B),b);
});
test('a single contradicting state is unknown, a repeated one is accepted',()=>{
 const t=new InstanceTracker(),form=f=>({form:f}),o=run(t,['whole','prepared','whole','whole','prepared','prepared'].map(f=>[item(100,A,form(f))]));
 assert.deepEqual(o.map(x=>x[0].form),['whole','unknown','unknown','whole','unknown','prepared']);
});
test('a new source or a clock going backwards starts without history',()=>{
 const t=new InstanceTracker(),[a]=t.update([item(100,A)],500);t.reset();assert.notEqual(t.update([item(100,A)],600)[0].id,a.id);
 const [b]=t.update([item(100,A)],700);assert.notEqual(t.update([item(100,A)],10)[0].id,b.id);
});
