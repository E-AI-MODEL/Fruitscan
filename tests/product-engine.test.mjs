import test from 'node:test';import assert from 'node:assert/strict';
import {confirmKnown,contourJob,contourView,contourWorker,makeProductObserver,steadyContour,ADMIT,CONTOUR_SIDE} from '../src/product-engine.mjs';
import {outlineBox,outlineInput,outlineMask,outlineSpread,SIDE,OUTLINE} from '../src/outline.mjs';
import {fitMask,fitRibbon} from '../src/ribbon.mjs';import {fitItem,surfaceCondition} from '../src/surface-fit.mjs';
const S=64,mask=f=>{const m=new Uint8Array(S*S);for(let y=0;y<S;y++)for(let x=0;x<S;x++)if(f(x-31.5,y-31.5))m[y*S+x]=255;return {mask:m,width:S,height:S};};
// A bent banana: part of a ring. Three of them side by side: a bunch.
const bent=(x,y)=>{const r=Math.hypot(x,y+14);return r>20&&r<33&&y>-14;},logits=(m,v=6)=>Float32Array.from(m.mask,q=>q?v:-v);
const picture=(m,inside,outside)=>{const p=new Uint8ClampedArray(S*S*4);for(let i=0;i<S*S;i++)p.set([...(m.mask[i]?inside:outside),255],4*i);return p;};
test('a bent banana has one middle line inside it; the straight rule refuses it',()=>{
 const m=mask(bent),fit=fitRibbon(m,1);assert.ok(fit.valid,fit.reason);assert.ok(fit.explained>.9);for(const p of fit.points)assert.ok(m.mask[Math.floor(p.center[1]*S)*S+Math.floor(p.center[0]*S)]);
 assert.equal(fitMask(m,[0,0,64,64],'banana').registration.valid,false);assert.equal(fitMask(m,[0,0,64,64],'banana',{bend:true}).registration.valid,true);
});
test('a disc, a cross, a comb and nothing are not one ribbon',()=>{
 for(const f of [(x,y)=>Math.hypot(x,y)<24,(x,y)=>Math.abs(x)<5&&Math.abs(y)<28||Math.abs(y)<5&&Math.abs(x)<28,(x,y)=>y>16&&y<27&&Math.abs(x)<28||y>-28&&y<=16&&Math.abs(x)<28&&(x+100)%14<7,()=>false])assert.equal(fitRibbon(mask(f),1).valid,false);
});
test('an outline that is not sure is no surface; a small hole is closed and a second piece left out',()=>{
 const m=mask((x,y)=>Math.hypot(x,y)<20&&!(Math.abs(x)<2&&Math.abs(y)<2)||x>27&&y>27),got=outlineMask(logits(m));assert.equal(got.mask[32*S+32],255);assert.equal(got.mask[62*S+62],0);
 assert.equal(outlineMask(logits(m,.8)),null);assert.equal(outlineMask(logits(mask(()=>true))),null);assert.equal(outlineMask(new Float32Array(9)),null);assert.ok(OUTLINE.sure>1/(1+Math.exp(-.8)));
});
test('views and answers keep their place at every size, boxes stay inside the picture',()=>{
 const side=160,p=new Uint8ClampedArray(side*side*4).fill(255);for(let y=0;y<side;y++)for(let x=0;x<80;x++)p[4*(y*side+x)]=0;const {data,dims}=outlineInput([p,p],side);assert.deepEqual(dims,[2,3,SIDE,SIDE]);assert.equal(data[32*SIDE+5],0);assert.equal(data[32*SIDE+60],1);assert.equal(data[4*SIDE*SIDE+32*SIDE+7],1);
 const up=outlineSpread(logits(mask(x=>x>0)),side);assert.ok(up[80*side+20]<0&&up[80*side+140]>0);assert.deepEqual(outlineBox([0,10,100,50],110,200),[0,3.5,110,63]);assert.equal(outlineBox([0,0,4,4],100,100),null);
});
test('visible colours need a sure surface, an overlay also a shape',()=>{
 const m=mask((x,y)=>Math.hypot(x,y)<20),pixels=picture(m,[225,190,40],[205,150,120]),item={class:'banana',bbox:[0,0,64,64],manual:false},job={pixels,side:S,box:[0,0,64,64],item,key:'a',mode:'photo',previous:null,fitTime:1,width:64,height:64,observedFrame:1,crop:()=>pixels};
 const sure=fitItem({...job,outline:outlineMask(logits(m))});assert.equal(sure.registration.valid,false);assert.equal(surfaceCondition(sure,'banana').state,'observed');
 const unsure=fitItem({...job,outline:null});assert.equal(unsure.mask,null);assert.equal(surfaceCondition(unsure,'banana').state,'unknown');
 assert.equal(surfaceCondition(fitItem(job),'banana').state,'unknown','without the model a refused shape still shows no colours');
});
test('a lower score confirms the name that is there, and makes none',()=>{
 const p=(kind,score,x=0)=>({class:kind,score,bbox:[x,0,10,10]}),known=[{class:'banana',bbox:[1,0,10,10]}],scores=confirmKnown([p('banana',.52),p('apple',.55),p('banana',.55,40),p('banana',.4),p('orange',.9,60)],known).map(q=>q.score);
 assert.deepEqual(scores,[ADMIT,.55,.55,.4,.9]);assert.deepEqual(confirmKnown([p('banana',.52)],[]).map(q=>q.score),[.52]);
});
test('the page gets names in the pixels of its own source, and what is not sure enough apart',async()=>{
 const createWorker=()=>{const l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id}){queueMicrotask(()=>l.get('message')({data:{id,result:{ms:1,backend:'wasm',predictions:[{class:'banana',score:.9,bbox:[10,10,20,20]},{class:'apple',score:.52,bbox:[40,10,20,20]}]}}}));}};};
 const r=await makeProductObserver('http://x/',{createWorker}).observe({pixels:new Uint8ClampedArray(80*60*4),width:80,height:60},{sourceWidth:160,sourceHeight:120});
 assert.deepEqual(r.instances.map(p=>[p.class,p.bbox,p.form]),[['banana',[20,20,40,40],'whole']]);assert.equal(r.withheld.length,1);assert.equal(r.located.length,2);
});
test('one way to ask for a contour: one side, one box rule, the look and the earlier contour go along',()=>{
 const t={id:3,class:'apple',bbox:[100,100,50,40],seen:5,followedAt:9,signature:[1],surface:{pixels:1,mask:2,registration:{valid:true},box:[1,2,3,4],fitTime:7,origin:'outline',motionSeed:null,identityKey:'k',section:'canvas of the page'}};
 const a=contourView(t,{width:640,height:480,pad:.13}),b=contourView({...t,bbox:t.bbox.map(v=>v*2)},{width:1280,height:960,pad:.13});assert.equal(a.side,CONTOUR_SIDE);assert.deepEqual(b.box.map(v=>v/2),a.box);assert.equal(a.key,b.key,'a followed item stays the same item where it moves');
 assert.notEqual(contourView({...t,seen:6},{width:640,height:480}).key,a.key);assert.equal(contourView({...t,bbox:[0,0,11,40]},{width:640,height:480}),null);
 const j=contourJob(a,t,{fitTime:8,observedFrame:8});assert.equal(j.mode,'live');assert.deepEqual(j.item.signature,[1]);assert.deepEqual(j.previous.box,[1,2,3,4]);assert.ok(!('section' in j.previous),'nothing of the page goes to the worker');
});
test('a contour that jumps gets no section, one that moves along keeps it',()=>{
 const at=(x,valid=true)=>({box:[x,0,100,100],registration:{valid,anchors:{center:[.5,.5]}}});assert.equal(steadyContour(at(0),at(20),[0,0,100,100]).registration.valid,true);assert.equal(steadyContour(at(0),at(40),[0,0,100,100]).registration.reason,'identity-jump');assert.equal(steadyContour(null,at(40),[0,0,100,100]).registration.valid,true);
});
test('a contour worker that failed gets the time to open its model again',async()=>{
 const waits=[],real=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>{waits.push(ms);return real(f,Math.min(ms,5),...a);};
 try{let n=0;const ask=contourWorker('http://x/',{trained:true,createWorker:()=>{const l=new Map();return {addEventListener:(k,f)=>l.set(k,f),removeEventListener(){},terminate(){},postMessage({id}){n++;if(n!==2)queueMicrotask(()=>l.get('message')({data:{id,result:{fits:[]}}}));}};}});
  await ask({jobs:[]});await assert.rejects(ask({jobs:[]}));await ask({jobs:[]});await ask({jobs:[]});}finally{globalThis.setTimeout=real;}
 assert.deepEqual(waits,[45000,2500,45000,2500]);
});
