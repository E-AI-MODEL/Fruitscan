import test from 'node:test';import assert from 'node:assert/strict';
import {validateHeads,sighting,classifyScene,COCO_COUNT,COCO_ROWS,decide,ADMISSION,SCENE_ADMISSION,admissionFor} from '../src/instance-recognition.mjs';import {InstanceRecognizer,judgeTogether,combine} from '../src/instance-recognizer.mjs';
// Hand-made heads with two crop values: [looks like orange, looks like grapefruit]. An item is an
// orange when its own look plus the look of its neighbours says so.
const N=5+1+2,names=['apple','banana','orange','carrot','grapefruit'],row=(n,o)=>{const v=new Array(n).fill(0);for(const [k,x] of Object.entries(o))v[k]=x;return v;};
const heads=(around=4)=>validateHeads({version:2,inputs:{detector:5,query:1,crop:2},scale:{mean:new Array(N).fill(0),inverse:new Array(N).fill(1)},scene:{temperature:0,hidden:2,names,members:[{in:[row(N+3,{6:3,8:around}),row(N+3,{7:3,9:around})],inBias:[0,0],out:names.map((_,k)=>k===2?[2,0]:k===4?[0,2]:[0,0]),outBias:[-2,-2,0,-2,0]}]},form:{classes:['whole','prepared','unknown'],weight:[row(N,{}),row(N,{}),row(N,{})],bias:[3,0,0]}});
const proposal={probabilities:[.1,.1,.8,.1],rival:.1,embedding:[0]},look=(a,b)=>({x:sighting(proposal,[a,b],heads()),score:.8});
test('an undecided item follows the items next to it; alone it stays undecided',()=>{
 const h=heads(),[alone]=classifyScene([look(.5,.5)],h);assert.ok(Math.abs(alone.identity[2]-alone.identity[4])<1e-9);
 assert.ok(classifyScene([look(.5,.5),look(0,1),look(0,1)],h)[0].identity[4]>.9);assert.ok(classifyScene([look(.5,.5),look(1,0),look(1,0)],h)[0].identity[2]>.9);
 assert.ok(Math.abs(alone.identity.reduce((a,b)=>a+b)-1)<1e-9);assert.ok(alone.form[0]>.8);
});
test('the order of the items does not matter, and asking for one gives the same answer',()=>{const h=heads(),a=[look(.5,.4),look(0,1),look(1,.2)],all=classifyScene(a,h),back=classifyScene([...a].reverse(),h).reverse();all.forEach((v,i)=>v.identity.forEach((p,k)=>assert.ok(Math.abs(p-back[i].identity[k])<1e-12)));assert.deepEqual(classifyScene(a,h,[1])[0],all[1]);});
test('earlier looks at an item are combined, the last one judged with the neighbours of now',()=>{
 const h=heads(),a={looks:[look(1,0).x,look(.5,.5).x],score:.8},b={looks:[look(0,1).x],score:.8},[now]=judgeTogether([a,b],h),l=[look(1,0),look(0,1)],e=combine(classifyScene(l,h)[0],classifyScene([look(.5,.5),l[1]],h)[0],2);now.identity.forEach((p,k)=>assert.ok(Math.abs(p-e.identity[k])<1e-12));assert.deepEqual(judgeTogether([],h),[]);
});
test('damaged heads and damaged input are refused',()=>{const good=JSON.parse(JSON.stringify(heads(),(k,v)=>v instanceof Float64Array?[...v]:v));assert.ok(validateHeads(structuredClone(good)));
 for(const spoil of [h=>h.scene.members[0].in[0].pop(),h=>{h.scale.mean[2]=null;},h=>{h.scene.names=['banana','apple','orange','carrot','x'];},h=>{h.scene.members=[];},h=>{h.form.weight.pop();},h=>{h.scene.members[0].outBias[1]=NaN;}]){const h=structuredClone(good);spoil(h);assert.throws(()=>validateHeads(h),/Invalid instance heads/);}
 assert.equal(sighting(proposal,[NaN,1],heads()),null);assert.equal(sighting(proposal,[1],heads()),null);});
test('live: a later look at the neighbours corrects an item without a new crop of it',async()=>{
 const logit=p=>Math.log(p/(1-p)),boxes=[[.2,.5,.2,.2],[.5,.5,.2,.2],[.8,.5,.2,.2]],logits=new Float32Array(3*COCO_COUNT).fill(-9);boxes.forEach((_,q)=>{logits[q*COCO_COUNT+COCO_ROWS[2]]=logit(.9-q*.1);});
 let crops=0;const r=new InstanceRecognizer({heads:heads(),rule:ADMISSION,colour:()=>[1],detect:async()=>({logits,boxes:Float32Array.from(boxes.flat()),embeddings:new Float32Array(3),queries:3,width:1}),verify:async(f,b)=>{crops+=b.length;return b.map(v=>v[0]<200?[.6,.5]:[0,1]);}}),frame={width:1000,height:1000,pixels:null};
 const one=await r.observe(frame,{budget:1,time:0,live:true});assert.equal(one.instances.length,1,'first look, no neighbours yet');
 const two=await r.observe(frame,{budget:2,time:300,live:true});assert.equal(crops,3,'the known item got no second crop');assert.equal(two.instances.length,0,'next to two grapefruits it is not called an orange');
});
test('the scene heads ask for more certainty in a full picture; the round-2 heads never do',()=>{
 const p={score:.95},e=v=>({identity:[0,0,v,0,1-v],form:[.9,.05,.05]});
 const few=admissionFor(SCENE_ADMISSION,3),full=admissionFor(SCENE_ADMISSION,4);assert.equal(decide(p,e(.8),few).label,'orange');assert.equal(decide(p,e(.7),few).label,null);assert.equal(decide(p,e(.8),full).label,null);assert.equal(decide(p,e(.8),full).reason,'identity uncertain');assert.equal(decide(p,e(.92),full).label,'orange');
 assert.equal(admissionFor(ADMISSION,20),ADMISSION);assert.equal(decide(p,e(.65),admissionFor(ADMISSION,20)).label,'orange');
 assert.equal(new InstanceRecognizer({heads:heads()}).rule,SCENE_ADMISSION);assert.equal(new InstanceRecognizer({heads:{version:1}}).rule,ADMISSION);
});
