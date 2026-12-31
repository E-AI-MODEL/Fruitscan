// Regression cases from the independent audit of round 2. They were recorded as open after the
// frozen holdout run and are repaired here. The wanted outcome of each recorded case is unchanged.
import test from 'node:test';import assert from 'node:assert/strict';import {InstanceRecognizer,SIGHTINGS} from '../src/instance-recognizer.mjs';import {InstanceTracker,TRACK_RULE} from '../src/instance-tracks.mjs';
const apple=(o={})=>({class:'apple',score:.9,form:'whole',bbox:[100,100,80,80],colour:[1,0],observedAt:0,...o});
const late=TRACK_RULE.matcherMs+1;

test('the freshness limits themselves were not stretched',()=>{assert.equal(TRACK_RULE.matcherMs,1100);assert.equal(TRACK_RULE.memoryMs,2500);assert.equal(SIGHTINGS.forgetMs,2500);});
test('old frame: an item captured too long ago is not admitted as currently seen',()=>{
 assert.deepEqual(new InstanceTracker().update([apple()],late),[]);
 const [t]=new InstanceTracker().update([apple()],late-1);assert.equal(t.seen,0,'seen is the capture, not the end of the analysis');
});
test('old frame: a result captured before a removal does not bring the item back',()=>{
 const t=new InstanceTracker();t.update([apple()],50);t.update([],3000);
 assert.deepEqual(t.update([apple({observedAt:100})],3100),[],'captured at 100, after which the item was seen to be gone');
 const u=new InstanceTracker();u.update([apple()],50);u.update([],600,500);assert.deepEqual(u.update([apple({observedAt:100})],650),[],'also when it is still recent');
});
test('old frame: a result captured before a replacement does not restore the earlier item',()=>{
 const t=new InstanceTracker();t.update([apple()],50);const [now]=t.update([apple({colour:[0,1],observedAt:3000})],3050);
 const out=t.update([apple({observedAt:100})],3100);assert.deepEqual(out.map(i=>i.id),[now.id]);assert.deepEqual(out.map(i=>i.colour),[[0,1]]);
});
test('old frame: a late empty or outdated result does not renew what was shown',()=>{
 const t=new InstanceTracker();t.update([apple({observedAt:1000})],1050);assert.equal(t.update([apple({observedAt:900})],2000)[0].seen,1000);
 assert.deepEqual(t.update([apple({observedAt:900})],2101),[],'expires from its own capture');
});
test('a slow analysis keeps the identity in memory without showing it',()=>{
 const t=new InstanceTracker();const [a]=t.update([apple()],100);assert.deepEqual(t.update([apple({observedAt:800})],800+late),[]);
 assert.equal(t.update([apple({observedAt:1500})],2000)[0].id,a.id);
});

const heads={identity:{weight:[8,0,0,0,-8].map(v=>[...Array(133).fill(0),v]),bias:Array(5).fill(0)},form:{weight:[1,0,0].map(v=>[...Array(133).fill(0),v]),bias:[0,0,0]}};
// n apples in a row, always visible, with slightly different detector scores. `place` may move them.
function apples(n,{place=(i)=>[.1+.2*i,.5],colour=()=>[1,0]}={}){const logits=new Float32Array(n*80).fill(-9),examined=[];let k=-1;for(let i=0;i<n;i++)logits[i*80+47]=3-i*.1;
 const at=i=>[...place(i,k),.12*5/n,.2];
 return {examined,recognizer:new InstanceRecognizer({heads,colour,detect:async()=>{k++;return {logits,boxes:Float32Array.from(Array.from({length:n},(_,i)=>at(i)).flat()),embeddings:new Float32Array(n*128),queries:n,width:128};},
  verify:async(_,b)=>{examined.push(b.map(x=>Array.from({length:n},(_,i)=>i).reduce((m,i)=>{const d=i=>Math.hypot(at(i)[0]*1000-x[0]-x[2]/2,at(i)[1]*1000-x[1]-x[3]/2);return d(i)<d(m)?i:m;},0)));return b.map(()=>[1]);}})};}
async function run(cadence,{n=5,frames=6,...o}={}){const {examined,recognizer}=apples(n,o),shown=[];for(let k=0;k<frames;k++)shown.push((await recognizer.observe({width:1000,height:1000},{budget:4,time:k*cadence,live:true})).instances.length);return {examined,shown,all:new Set(examined.flat()).size};}
test('crop budget: every one of five visible items gets a turn up to 2.5 s between analyses',async()=>{for(const ms of [500,1000,2500])assert.equal((await run(ms)).all,5,ms+' ms');});
test('crop budget: the fifth item also gets a turn on a very slow device',async()=>{for(const ms of [2600,4000])assert.equal((await run(ms)).all,5,ms+' ms');});
test('crop budget: no item waits longer than a full round, for more items than one spare',async()=>{
 for(const [n,ms] of [[5,4000],[9,4000],[9,60000]]){const place=i=>[(i+.5)/n,.5],{examined}=await run(ms,{n,frames:12,place}),round=Math.ceil(n/4);
  for(let k=0;k+round<=examined.length;k++)assert.equal(new Set(examined.slice(k,k+round).flat()).size,n,`${n} items, ${ms} ms, analysis ${k}`);}
});
test('crop budget: a turn is not evidence, so an expired name does not come back',async()=>{
 const {shown}=await run(4000);assert.deepEqual(shown,[4,4,4,4,4,4],'only what was examined in this very analysis has a name');
});
test('crop budget: items that cannot be recognised from one analysis to the next still take turns',async()=>{
 assert.equal((await run(4000,{colour:()=>null})).all,5,'no colour evidence');
 assert.equal((await run(4000,{place:(i,k)=>[.1+.2*i,k%2?.2:.8]})).all,5,'far away each time');
});
test('crop budget: a new source starts without earlier turns',async()=>{
 const {examined,recognizer:r}=apples(5),see=time=>r.observe({width:1000,height:1000},{budget:4,time,live:true});await see(0);r.reset();await see(100);assert.deepEqual(examined[1],examined[0]);
});
