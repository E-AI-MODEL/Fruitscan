// Follow-up regression cases from the independent audit of round 2, recorded after the frozen
// holdout run. They describe the wanted behaviour and FAIL on the frozen code: each is marked
// `todo`, so the suite reports them as open without hiding them. Nothing in src/ was changed
// for them. Remove `todo` in the change that fixes a case.
import test from 'node:test';import assert from 'node:assert/strict';import {InstanceRecognizer} from '../src/instance-recognizer.mjs';import {InstanceTracker,TRACK_RULE} from '../src/instance-tracks.mjs';
const open=reason=>({todo:'open audit finding: '+reason});
const apple=(o={})=>({class:'apple',score:.9,form:'whole',bbox:[100,100,80,80],colour:[1,0],observedAt:0,...o});
const late=TRACK_RULE.matcherMs+1;

test('old frame: an item captured too long ago is not admitted as currently seen',open('completion time is stored as `seen`; the age of the captured frame is not checked'),()=>{
 assert.deepEqual(new InstanceTracker().update([apple()],late),[]);
});
test('old frame: a result captured before a removal does not bring the item back',open('same cause'),()=>{
 const t=new InstanceTracker();t.update([apple()],50);t.update([],3000);
 assert.deepEqual(t.update([apple({observedAt:100})],3100),[],'captured at 100, after which the item was seen to be gone');
});
test('old frame: a result captured before a replacement does not restore the earlier item',open('same cause'),()=>{
 const t=new InstanceTracker();t.update([apple()],50);const [now]=t.update([apple({colour:[0,1],observedAt:3000})],3050);
 const out=t.update([apple({observedAt:100})],3100);assert.deepEqual(out.map(i=>i.id),[now.id]);assert.deepEqual(out.map(i=>i.colour),[[0,1]]);
});

const heads={identity:{weight:[8,0,0,0,-8].map(v=>[...Array(133).fill(0),v]),bias:Array(5).fill(0)},form:{weight:[1,0,0].map(v=>[...Array(133).fill(0),v]),bias:[0,0,0]}};
// Five apples in a row, always visible, with slightly different detector scores.
function fiveApples(){const n=5,logits=new Float32Array(n*80).fill(-9),boxes=new Float32Array(n*4),examined=new Set();for(let i=0;i<n;i++){logits[i*80+47]=3-i*.1;boxes.set([.1+.2*i,.5,.12,.2],i*4);}
 return {examined,recognizer:new InstanceRecognizer({heads,colour:()=>[1,0],detect:async()=>({logits,boxes,embeddings:new Float32Array(n*128),queries:n,width:128}),verify:async(_,b)=>{for(const x of b)examined.add(Math.round(x[0]));return b.map(()=>[1]);}})};}
async function run(cadence,frames=6){const {examined,recognizer}=fiveApples();for(let k=0;k<frames;k++)await recognizer.observe({width:1000,height:1000},{budget:4,time:k*cadence,live:true});return examined.size;}
test('crop budget: every one of five visible items gets a turn up to 2.5 s between analyses',async()=>{for(const ms of [500,1000,2500])assert.equal(await run(ms),5,ms+' ms');});
test('crop budget: the fifth item also gets a turn on a very slow device',open('memory expires between analyses, so the same four best-scored items are chosen again'),async()=>{for(const ms of [2600,4000])assert.equal(await run(ms),5,ms+' ms');});
