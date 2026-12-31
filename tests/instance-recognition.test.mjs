import test from 'node:test';import assert from 'node:assert/strict';
import {decodeView,mergeProposals,validateHeads,classify,decide,resolveInstances,COCO_ROWS,COCO_COUNT} from '../src/instance-recognition.mjs';
import {resample,cropRect,detectorInput,itemColour,PAD} from '../src/instance-input.mjs';
import {InstanceRecognizer,combine,handover,SIGHTINGS} from '../src/instance-recognizer.mjs';
import {instanceRecognitionEnabled,makeInstanceObserver} from '../src/instance-client.mjs';
import {colourDistance,TRACK_RULE} from '../src/instance-tracks.mjs';
import {chooseSession} from '../src/backend-choice.mjs';
import {workerCall} from '../src/worker-rpc.mjs';
const [APPLE,,ORANGE]=COCO_ROWS,size=[1000,500],full=[0,0,1000,500];
// rows: {box:[cx,cy,w,h] normalised, scores:{cocoIndex:logit}, e:embedding}
function raw(rows,width=2){const logits=new Float32Array(rows.length*COCO_COUNT).fill(-12),boxes=new Float32Array(rows.length*4),embeddings=new Float32Array(rows.length*width);
 rows.forEach((r,q)=>{boxes.set(r.box,q*4);embeddings.set(r.e??[1,0],q*width);for(const [c,v] of Object.entries(r.scores))logits[q*COCO_COUNT+Number(c)]=v;});return {logits,boxes,embeddings,queries:rows.length,width};}
const proposal=(bbox,score=.8,label=null,confidence=.9)=>({bbox,score,probabilities:[score,0,0,0],rival:0,rivalClass:-1,embedding:[1,0],label,confidence});
test('decoding returns source pixels and reports the rival class as evidence',()=>{
 const [p]=decodeView(raw([{box:[.5,.5,.2,.4],scores:{[APPLE]:2,0:1}}]),full,size);
 p.bbox.forEach((v,i)=>assert(Math.abs(v-[400,150,200,200][i])<1e-3));assert.equal(p.rivalClass,0);assert(p.score>p.rival);
 assert.deepEqual(decodeView(raw([{box:[.5,.5,.2,.4],scores:{0:9}}]),full,size),[],'another COCO class is not a candidate');
 assert.throws(()=>decodeView({...raw([]),queries:1},full,size),/detector output/);
 for(const bad of [NaN,Infinity])assert.deepEqual(decodeView(raw([{box:[.5,bad,.2,.4],scores:{[APPLE]:5}}]),full,size),[]);
});
test('an object cut by an inner tile edge is dropped, by the frame edge it is kept',()=>{
 const cut=raw([{box:[.95,.5,.1,.4],scores:{[APPLE]:4}}]);
 assert.equal(decodeView(cut,[0,0,600,500],size).length,0);assert.equal(decodeView(cut,full,size).length,1);
});
test('two names for one place become one proposal with both names as evidence',()=>{
 const m=mergeProposals(decodeView(raw([{box:[.5,.5,.2,.4],scores:{[APPLE]:1}},{box:[.505,.5,.2,.4],scores:{[ORANGE]:2}},{box:[.2,.5,.2,.4],scores:{[APPLE]:1}}]),full,size));
 assert.equal(m.length,2);assert(m[0].probabilities[0]>.7&&m[0].probabilities[2]>.8);
});
test('decisions abstain with a reason and never turn unknown into prepared',()=>{
 const p={score:.8},e=(identity,form=[.4,.35,.25])=>({identity,form});
 assert.equal(decide(p,e([.1,.1,.1,.1,.6])).reason,'other product or background');
 assert.equal(decide(p,e([.5,.1,.1,.1,.2])).reason,'identity uncertain');
 assert.equal(decide({score:.2},e([.9,.02,.02,.02,.04])).reason,'weak object evidence');
 assert.equal(decide(p,null).label,null);
 const named=form=>decide(p,e([.9,.02,.02,.02,.04],form));
 assert.equal(named([.4,.35,.25]).form,'unknown');assert.equal(named([.05,.55,.4]).form,'unknown');assert.equal(named([.05,.9,.05]).form,'prepared');assert.equal(named([.9,.05,.05]).form,'whole');
 assert.equal(named([.4,.35,.25]).label,'apple','uncertain state does not remove a certain name');
});
test('group boxes and fragments give way to members; other products are never merged',()=>{
 const a=proposal([0,0,100,100],.8,'apple'),b=proposal([110,0,100,100],.8,'apple'),group=proposal([0,0,210,100],.9,'apple'),part=proposal([10,10,40,40],.5,'apple'),inside=proposal([20,20,50,50],.7,'orange');
 const r=resolveInstances([group,part,a,b,inside]);
 assert.deepEqual(new Set(r.instances.map(x=>x.bbox)),new Set([a.bbox,b.bbox,inside.bbox]));
 assert.deepEqual(r.withheld.map(x=>x.reason).sort(),['fragment','group']);
 assert.equal(resolveInstances([a,part]).instances[0],a);
});
const width=5+2+1,row=(at,v)=>Array.from({length:width},(_,i)=>i===at?v:0);
// Crop feature f: >0 apple whole, <0 something else.
const heads={version:1,inputs:{detector:5,query:2,crop:1},identity:{classes:['apple','banana','orange','carrot','other'],bias:[0,-9,-9,-9,0],weight:[row(7,5),row(0,0),row(0,0),row(0,0),row(7,-5)]},form:{classes:['whole','prepared','unknown'],bias:[3,0,0],weight:[row(0,0),row(0,0),row(0,0)]}};
test('heads are checked before use and broken evidence gives no decision',()=>{
 assert.equal(validateHeads(heads),heads);assert.throws(()=>validateHeads({...heads,version:2}));
 assert.throws(()=>validateHeads({...heads,form:{...heads.form,weight:[[1],[1],[1]]}}));
 assert.throws(()=>validateHeads({...heads,identity:{...heads.identity,classes:['banana','apple','orange','carrot','other']}}),/heads/);
 assert.equal(classify(proposal([0,0,9,9]),[NaN],heads),null);assert.equal(classify(proposal([0,0,9,9]),[1,2],heads),null);
});
test('resampling is exact at 1:1, mean-preserving inside the frame, grey outside',()=>{
 const n=8,px=new Uint8ClampedArray(n*n*4);for(let i=0;i<n*n;i++)px.set([i*3,(i%n)*30,200,255],4*i);
 const same=resample(px,n,n,[0,0,n,n],n,n);for(let i=0;i<n*n;i++)assert.deepEqual([same[i],same[n*n+i],same[2*n*n+i]],[...px.slice(4*i,4*i+3)]);
 assert([...resample(px,n,n,[2,2,4,4],2,2).slice(8)].every(v=>v===200));
 const outside=resample(px,n,n,[-20,-20,10,10],2,2);assert(outside.every(v=>v===PAD));
 assert.deepEqual(cropRect([10,20,100,40],1),[10,-10,100,100],'the real aspect ratio is kept');
 assert.throws(()=>resample(px,n,n,[0,0,0,5],2,2));assert.throws(()=>resample(px.slice(4),n,n,[0,0,8,8],2,2));
 const d=detectorInput(px,n,n);assert.equal(d.length,3*640*640);assert(d.every(v=>v>=0&&v<=1));
});
test('item colour ignores brightness and small white-balance drift, not another colour',()=>{
 const n=40,paint=(a,b,gain=[1,1,1])=>{const p=new Uint8ClampedArray(n*n*4);for(let i=0;i<n*n;i++)p.set([...((i%n)<n/2?a:b).map((v,k)=>v*gain[k]),255],4*i);return itemColour(p,n,n,[0,0,n,n]);},red=[190,50,45],yellow=[200,180,70],green=[110,160,60],same=TRACK_RULE.sameItem,base=paint(red,yellow);
 assert(Math.abs(base.reduce((a,b)=>a+b,0)-1)<1e-9);assert.equal(colourDistance(base,base),0);
 assert(colourDistance(base,paint(red,yellow,[.85,.85,.85]))<same);assert(colourDistance(base,paint(red,yellow,[1.04,1,.96]))<same);assert(colourDistance(base,paint(green,green))>same);assert.equal(colourDistance(base,null),null);
});
const three=()=>raw([0,1,2].map(i=>({box:[.2+.3*i,.5,.1,.2],scores:{[APPLE]:2+i},e:[1,i]})));
function recogniser(feature=()=>[1],detect=three,colour=()=>[1]){const calls=[];return {calls,r:new InstanceRecognizer({heads,colour,detect:async()=>detect(),verify:async(f,b)=>{calls.push(b);return b.map(feature);}})};}
const frame={width:1000,height:500};
test('live crop budget: unverified items abstain, then the budget moves on',async()=>{
 const {calls,r}=recogniser();
 const a=await r.observe(frame,{budget:1,time:0});assert.equal(a.instances.length,1);assert.deepEqual(a.withheld.map(x=>x.reason),['not verified yet','not verified yet']);assert.equal(a.located.length,3);
 const b=await r.observe(frame,{budget:1,time:100});assert.equal(b.instances.length,2);
 assert.equal((await r.observe(frame,{budget:1,time:200})).instances.length,3);
 await r.observe(frame,{budget:1,time:300});assert.deepEqual(calls[3],calls[0],'the oldest observation is renewed first');
 assert.equal((await r.observe(frame,{budget:1,time:5000})).instances.length,1,'an expired feature is not reused');
 r.reset();assert.equal((await r.observe(frame,{budget:1,time:5001})).instances.length,1);
});
test('a crop feature is not reused for another object at the same place',async()=>{
 let look=[1,0];const {calls,r}=recogniser(()=>[1],()=>raw([{box:[.5,.5,.2,.4],scores:{[APPLE]:3}}]),()=>look);
 await r.observe(frame,{budget:0,time:0});assert.equal(calls.length,0);
 await r.observe(frame,{budget:1,time:10});assert.equal((await r.observe(frame,{budget:0,time:15})).instances.length,1);look=[0,1];
 assert.equal((await r.observe(frame,{budget:0,time:20})).withheld[0].reason,'not verified yet');
});
const one=(shift=0)=>raw([{box:[.5+shift,.5,.2,.4],scores:{[APPLE]:3}}]),live=time=>({budget:4,time,live:true});
test('live: a name is shown at the first crop and its sightings are counted',async()=>{
 const {r}=recogniser(()=>[1],()=>one());assert.equal((await r.observe(frame,live(0))).instances[0].sightings,1);assert.equal((await r.observe(frame,live(1200))).instances[0].sightings,2);
});
test('live: one deviating crop neither removes nor renames a confirmed item; lasting change does',async()=>{
 let f=[.3];const {r}=recogniser(()=>f,()=>one());let t=0;const go=()=>r.observe(frame,live(t+=1000));await go();await go();await go();
 f=[-.1];assert.equal((await go()).instances.length,1);f=[.3];assert.equal((await go()).instances.length,1);
 f=[-.6];let n=0;while((await go()).instances.length)assert(++n<4);
});
test('live: a known item is re-examined only when due, a replaced one at once and from zero',async()=>{
 let look=[1,0];const {r}=recogniser(()=>[1],()=>one(),()=>look);await r.observe(frame,live(0));
 const steady=await r.observe(frame,live(200));assert.equal(steady.verified,0);assert.equal(steady.instances.length,1);
 assert.equal((await r.observe(frame,live(1100))).verified,1);look=[0,1];const other=await r.observe(frame,live(1200));assert.equal(other.verified,1);assert.equal(other.instances[0].sightings,1);
});
test('live: visible items in a crowded, slow scene keep their name while they wait for a crop',async()=>{
 const crowd=Array.from({length:20},(_,i)=>({box:[.06+.18*(i%5),.14+.24*Math.floor(i/5),.1,.16],scores:{[APPLE]:3}})),{r}=recogniser(()=>[1],()=>raw(crowd));let t=0,out;
 for(let n=0;n<10;n++)out=await r.observe(frame,live(t+=1000));assert.equal(out.instances.length,20);
 for(let n=0;n<10;n++){out=await r.observe(frame,live(t+=1000));assert.equal(out.instances.length,20);assert.equal(out.verified,4);}
 out=await r.observe(frame,live(t+=3000));assert.deepEqual(out.instances.map(i=>i.sightings),[1,1,1,1],'not located for 3 s: evidence is gone, only the 4 new crops count');
});
const same=[1,0],mem=(...b)=>b.map(bbox=>({bbox,colour:same})),pairs=(a,b)=>Object.fromEntries(handover(a,b,SIGHTINGS));
test('camera movement does not break the history of a row of equal items',()=>{
 const row=dx=>mem(...[0,1,2,3,4].map(i=>[100+70*i+dx,200+dx*.4,60,60]));
 for(const dx of [0,12,30,-34])assert.deepEqual(pairs(row(0),row(dx)),{0:0,1:1,2:2,3:3,4:4},'shift '+dx);
 assert.deepEqual(pairs(row(0),[...row(25),...mem([500,20,60,60])]),{0:0,1:1,2:2,3:3,4:4},'a new item gets no history');
});
test('no history for another colour, for two equal rivals or for a far item',()=>{
 assert.deepEqual(pairs(mem([100,100,60,60]),[{bbox:[100,100,60,60],colour:[0,1]}]),{});
 assert.deepEqual(pairs(mem([100,100,60,60]),mem([85,100,60,60],[115,100,60,60])),{});
 assert.deepEqual(pairs(mem([100,100,60,60]),mem([400,100,60,60])),{});assert.deepEqual(pairs([],mem([0,0,9,9])),{});assert.deepEqual(pairs(mem([0,0,9,9]),[]),{});
});
test('live: one missed detection does not erase what was seen, a long absence does',async()=>{
 let on=true;const {r}=recogniser(()=>[1],()=>on?one():raw([]));await r.observe(frame,live(0));await r.observe(frame,live(500));
 on=false;assert.equal((await r.observe(frame,live(1000))).instances.length,0,'not located, so not shown');on=true;assert.equal((await r.observe(frame,live(1500))).instances[0].sightings,2);
 on=false;await r.observe(frame,live(2000));on=true;assert.equal((await r.observe(frame,live(4600))).instances[0].sightings,1);
});
test('combined evidence is a distribution, independent of the first sighting later on',()=>{
 const a={identity:[1,0,0,0,0],form:[1,0,0]},b={identity:[0,0,0,0,1],form:[0,1,0]};assert.equal(combine(null,a,1),a);let e=a;for(let k=2;k<30;k++)e=combine(e,b,k);
 assert(Math.abs(e.identity.reduce((x,y)=>x+y)-1)<1e-9);assert(e.identity[4]>.99&&e.form[1]>.99);
});
test('GPU only with the same output and a lower time; every failure means the CPU',async()=>{
 let clock=0;const session=(value,ms,fail)=>({run:async()=>{if(fail)throw Error('device lost');clock+=ms;return {o:{data:Float32Array.from(value),dims:[1,value.length]}};}}),pick=(gpu,o)=>chooseSession(async p=>{if(p==='wasm')return session([1,2,3],50);if(!gpu)throw Error('no device');return gpu;},{},['webgpu','wasm'],{now:()=>clock,...o});
 const error=console.warn;console.warn=()=>{};try{
 assert.equal((await pick(session([1,2,3.001],5))).backend,'webgpu');assert.equal((await pick(session([1,2,9],5))).backend,'wasm','other numbers');assert.equal((await pick(session([1,2,NaN],5))).backend,'wasm');
 assert.equal((await pick(session([1,2,3],80))).backend,'wasm','slower');assert.equal((await pick(session([1,2,3],5,true))).backend,'wasm');assert.equal((await pick(null)).backend,'wasm');
 assert.equal((await pick(session([3,1,2],5))).backend,'wasm','same values in another order are another output');}finally{console.warn=error;}
 let made=[];await chooseSession(async p=>{made.push(p);return session([1],1);},{},['wasm']);assert.deepEqual(made,['wasm'],'no GPU is tried without an adapter');
});
test('background crops are withheld with a reason; no proposals means no verifier call',async()=>{
 const {r}=recogniser(()=>[-1]);const x=await r.observe(frame);assert.equal(x.instances.length,0);assert(x.withheld.every(w=>w.reason==='other product or background'));
 const none=recogniser(()=>[1],()=>raw([]));assert.deepEqual((await none.r.observe(frame)).instances,[]);assert.equal(none.calls.length,0);
});
class FakeWorker{constructor(reply){this.reply=reply;this.l={message:new Set,error:new Set};this.sent=[];}addEventListener(k,f){this.l[k].add(f);}removeEventListener(k,f){this.l[k].delete(f);}terminate(){this.dead=true;}postMessage(m){this.sent.push(m);queueMicrotask(()=>{const r=this.reply(m);if(r)for(const f of [...this.l.message])f({data:{id:m.id,...r}});});}}
test('the research path needs the flag and a loopback page',()=>{
 const at=(hostname,search)=>instanceRecognitionEnabled({hostname,search});
 assert(at('127.0.0.1','?instance-recognition=1'));assert(at('localhost','?instance-recognition=1'));
 for(const [h,s] of [['127.0.0.1',''],['127.0.0.1','?instance-recognition=0'],['example.org','?instance-recognition=1'],['127.0.0.1.example.org','?instance-recognition=1'],['127.0.0.1','?adaptive-observed=1']])assert.equal(at(h,s),false);
 assert.equal(instanceRecognitionEnabled(undefined),false);
});
test('client maps boxes to source pixels and resets once per new source',async()=>{
 const box={bbox:[10,20,30,40]},w=new FakeWorker(()=>({result:{instances:[box],withheld:[box],located:[box],ms:1}})),o=makeInstanceObserver('http://127.0.0.1/',{createWorker:()=>w});
 const go=(generation,live)=>o.observe({pixels:new Uint8ClampedArray(4),width:100,height:50},{sourceWidth:200,sourceHeight:200,live,time:1,generation});
 assert.deepEqual((await go(1,true)).instances[0].bbox,[20,80,60,160]);await go(1,false);await go(2,true);
 assert.deepEqual(w.sent.map(m=>[m.reset,m.budget]),[[true,4],[false,Infinity],[true,4]]);
});
test('after a failure and a restart the client has a new worker, which starts without evidence',async()=>{
 const made=[],o=makeInstanceObserver('http://127.0.0.1/',{createWorker:()=>{const first=!made.length,w=new FakeWorker(()=>first?{error:'gone'}:{result:{instances:[],withheld:[],located:[],ms:1}});made.push(w);return w;}}),go=()=>o.observe({pixels:new Uint8ClampedArray(4),width:1,height:1},{sourceWidth:1,sourceHeight:1,live:true,time:1,generation:'1:2:3'});
 await assert.rejects(go(),/gone/);await assert.rejects(go(),/unavailable/);assert.equal(made.length,1);o.restart();await go();await go();assert.equal(made.length,2);assert.deepEqual(made[1].sent.map(m=>m.reset),[true,false]);
});
test('worker failure and timeout are visible and last until an explicit restart',async()=>{
 const w=new FakeWorker(()=>({error:'checksum'})),call=workerCall(()=>w);await assert.rejects(call({}),/checksum/);assert(w.dead);await assert.rejects(call({}),/unavailable/);
 let n=0;const flaky=workerCall(()=>new FakeWorker(()=>n++?{result:7}:{error:'offline'}));await assert.rejects(flaky({}),/offline/);await assert.rejects(flaky({}),/unavailable/);flaky.restart();assert.equal(await flaky({}),7);
 const silent=new FakeWorker(()=>null);await assert.rejects(workerCall(()=>silent,{timeout:5})({}),/timeout/);assert(silent.dead);
});
