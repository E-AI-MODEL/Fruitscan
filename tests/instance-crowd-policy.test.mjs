// Written after the round 3 holdout, on request of the independent reviewer. An artificial policy test: it
// says what happens at the step from three to four objects, not how often that occurs. Real recogniser,
// tracker and follower in the order the app uses them; every known item scores a constant .80, which is
// admitted next to two others (.75) and not next to three (.90). Nothing here was used to set a limit.
import test from 'node:test';import assert from 'node:assert/strict';
import {validateHeads,COCO_COUNT,COCO_ROWS,SCENE_ADMISSION} from '../src/instance-recognition.mjs';import {InstanceRecognizer} from '../src/instance-recognizer.mjs';import {InstanceTracker} from '../src/instance-tracks.mjs';import {ItemFollower,heldItems,isCurrent,replacedItems} from '../src/item-follow.mjs';
const W=256,H=192,ORANGE=[215,125,35],PALE=[190,150,90],READY=250,row=n=>new Array(n).fill(0);
const heads=validateHeads({version:2,inputs:{detector:5,query:1,crop:2},scale:{mean:row(8),inverse:row(8).fill(1)},scene:{temperature:0,hidden:1,names:['apple','banana','orange','carrot','grapefruit'],members:[{in:[row(11)],inBias:[0],out:row(5).map(()=>[0]),outBias:[-30,-30,Math.log(.8),-30,Math.log(.2)]}]},form:{classes:['whole','prepared','unknown'],weight:[row(8),row(8),row(8)],bias:[3,0,0]}});
const disc=(x,s,c=ORANGE)=>({x,y:80,r:24,s,c,score:.9-s*.02}),THREE=[disc(40,1),disc(110,2),disc(180,3)],FOURTH={x:225,y:160,r:18,s:5,c:[120,120,128],score:.31,crop:false};
function picture(discs){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=[120+8*Math.sin(x/9),125+8*Math.sin(y/7),130];for(const d of discs){const u=(x-d.x)/d.r,v=(y-d.y)/d.r;if(u*u+v*v<1){const m=18*Math.sin(u*(5+d.s))+18*Math.cos(v*(7-d.s)+d.s);c=d.c.map(q=>q+m);}}data.set([...c,255],4*(y*W+x));}return {data,pixels:data,width:W,height:H};}
// world(t): what is in view. analyses: when a frame is taken; its answer is there READY ms later.
async function play(world,analyses,until){
 const logit=p=>Math.log(p/(1-p));let crops=[];const recognizer=new InstanceRecognizer({heads,detect:async f=>{const d=f.discs,logits=new Float32Array(d.length*COCO_COUNT).fill(-9);d.forEach((q,i)=>{logits[i*COCO_COUNT+COCO_ROWS[2]]=logit(q.score);});return {logits,boxes:Float32Array.from(d.flatMap(q=>[q.x/W,q.y/H,2*q.r/W,2*q.r/H])),embeddings:new Float32Array(d.length),queries:d.length,width:1};},
  verify:async(f,boxes)=>boxes.map(b=>{const x=(b[0]+b[2])/2,q=f.discs.reduce((a,c)=>Math.abs(c.x-x)<Math.abs(a.x-x)?c:a);crops.push(q.score);return q.crop===false?[NaN,NaN]:[0,0];})});
 assert.equal(recognizer.rule,SCENE_ADMISSION,'the frozen limits');
 const tracker=new InstanceTracker(),follower=new ItemFollower(),log=[],events=[];let tracks=[],job=null;
 for(let t=0;t<=until;t+=25){const discs=world(t),f=Object.assign(picture(discs),{discs});follower.see(f,t,[1,1]);
  for(const k of tracks){const n=follower.now(k.id);if(n){k.unseen=n.lost;if(!n.lost){k.bbox=n.bbox;k.followedAt=t;}}}
  if(job&&t>=job.at+READY){const r=await job.answer,at=job.at,named=r.instances.map(i=>({...i,observedAt:at}));job=null;
   for(const k of tracks){const b=follower.pinnedBox(k.id);if(b){k.bbox=k.observedBox=b;k.velocity=[0,0];}}
   for(const id of replacedItems([...tracks,...tracker.hidden],follower,named))tracker.forget(id);
   tracks=tracker.update(named,t,at);const held=heldItems(tracker.hidden,{pinned:id=>follower.pinnedBox(id),instances:named,withheld:r.withheld,now:t});follower.anchor(tracks,held,tracker.hidden);
   events.push({taken:at,ready:t,objects:world(at).length,fresh:named.length,held:held.map(k=>k.id).sort()});tracks=[...tracks,...held];for(const k of tracks){const n=follower.now(k.id);if(n){k.unseen=n.lost;if(!n.lost){k.bbox=n.bbox;k.followedAt=t;}}}}
  if(!job&&analyses.includes(t)){follower.pin();job={at:t,answer:recognizer.observe(f,{budget:4,time:t,live:true})};}
  const shown=tracks.filter(k=>!k.unseen&&isCurrent(k,t,1100));log.push({t,shown:shown.map(k=>({id:k.id,x:k.bbox[0]+k.bbox[2]/2,age:t-k.seen}))});}
 return {log,events,crops};
}
const line=(name,{events,log})=>console.log(name,JSON.stringify(events),'labels',log.filter((s,i)=>!i||s.shown.length!==log[i-1].shown.length).map(s=>`${s.t} ms: ${s.shown.length}`).join(', '),'oldest name',Math.max(0,...log.flatMap(s=>s.shown.map(k=>k.age))),'ms');
const between=(log,a,b)=>log.filter(s=>s.t>=a&&s.t<b),TIMES=[0,500,850,1200,1550];
test('steady 3 -> 4 -> 3: no fresh name at four, the known labels stay on their items',async()=>{
 const r=await play(t=>t>=450&&t<800?[...THREE,FOURTH]:THREE,TIMES,1800);line('steady',r);
 assert.deepEqual(r.events.map(e=>e.fresh),[3,0,3,3,3]);assert.equal(r.events[1].held.length,3);
 const ids=r.log.find(s=>s.shown.length)?.shown.map(k=>k.id).sort();for(const s of between(r.log,READY,1801)){assert.deepEqual(s.shown.map(k=>k.id).sort(),ids,`at ${s.t}`);for(const k of s.shown)assert.ok(THREE.some(d=>Math.abs(d.x-k.x)<3));}
});
test('cold start with four in view: nothing is named until three are left',async()=>{
 const r=await play(t=>t<800?[...THREE,FOURTH]:THREE,TIMES,1800);line('cold',r);
 assert.deepEqual(r.events.map(e=>e.fresh),[0,0,3,3,3]);assert.ok(r.events.every(e=>!e.held.length),'nothing to hold');assert.ok(between(r.log,0,850+READY).every(s=>!s.shown.length));assert.ok(between(r.log,850+READY,1801).every(s=>s.shown.length===3));
});
test('four that stay: held labels end, they do not live on without a fresh name',async()=>{
 const r=await play(t=>t>=450?[...THREE,FOURTH]:THREE,[0,500,850,1200,1550,1900,2250,2600,2950],3400);line('four stay',r);
 assert.deepEqual(r.events.slice(1).map(e=>e.fresh),new Array(8).fill(0));assert.ok(r.log.every(s=>s.shown.every(k=>k.age<=2500)));assert.equal(r.log.at(-1).shown.length,0);
});
for(const [name,other] of [['another colour',disc(110,2,PALE)],['the same colour, other markings',disc(110,4)]])test(`replaced while four are in view (${name}): the held label goes at once`,async()=>{
 other.score=THREE[1].score;const r=await play(t=>[THREE[0],t<600?THREE[1]:other,THREE[2],...(t>=450&&t<800?[FOURTH]:[])],TIMES,1800);line('replaced, '+name,r);
 const old=between(r.log,READY,600).at(-1).shown.find(k=>Math.abs(k.x-110)<5).id,after=between(r.log,650,850+READY);assert.ok(after.every(s=>!s.shown.some(k=>Math.abs(k.x-110)<20)),'no label on the new item before it was looked at');assert.ok(after.every(s=>s.shown.length===2));
 const fresh=r.log.at(-1).shown.find(k=>Math.abs(k.x-110)<5);assert.ok(fresh,'named again after its own analysis');assert.notEqual(fresh.id,old,'a look-alike does not continue the number');
});
