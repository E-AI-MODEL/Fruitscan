import test from 'node:test';import assert from 'node:assert/strict';
import {produceInput,producePredictions,shippedScale,inputShape,ADMIT,CLASSES} from '../src/produce-detector.mjs';
const logit=p=>Math.log(p/(1-p)),scores=(...rows)=>Float32Array.from(rows.flatMap(r=>CLASSES.map(c=>logit(r[c]??.001))));
test('the picture keeps its shape: landscape lies, portrait stands, colours are planes from 0 to 1',()=>{
 assert.deepEqual(inputShape(640,480),[384,512]);assert.deepEqual(inputShape(360,640),[512,384]);
 const width=8,height=6,pixels=new Uint8ClampedArray(width*height*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=255;pixels[i+1]=51;pixels[i+3]=255;}
 const {data,dims}=produceInput({pixels,width,height}),n=384*512,m=192*512+256;assert.deepEqual(dims,[1,3,384,512]);assert.equal(data[m],1);assert.ok(Math.abs(data[n+m]-.2)<1e-6);assert.equal(data[2*n+m],0);
});
test('a name is admitted from the chosen score and nowhere below, and the order stays',()=>{
 assert.ok(Math.abs(shippedScale(ADMIT)-.58)<1e-9);assert.ok(shippedScale(ADMIT-.001)<.58);assert.ok(Math.abs(shippedScale(1)-1)<1e-9);assert.equal(shippedScale(0),0);
 for(let s=.01;s<1;s+=.01)assert.ok(shippedScale(s)>shippedScale(s-.01));
});
test('boxes come back in camera pixels, inside the picture',()=>{
 const [p]=producePredictions(scores({banana:.9}),Float32Array.from([.1,.5,.4,.5]),1280,720);assert.equal(p.class,'banana');assert.deepEqual(p.bbox.map(Math.round),[0,180,384,360]);
});
test('one thing has one name; two things beside each other have two',()=>{
 const one=producePredictions(scores({apple:.9,orange:.8},{orange:.85}),Float32Array.from([.5,.5,.2,.2,.51,.5,.2,.2]),100,100);assert.deepEqual(one.map(p=>p.class),['apple']);
 assert.deepEqual(producePredictions(scores({apple:.9},{banana:.8}),Float32Array.from([.3,.5,.2,.2,.6,.5,.2,.2]),100,100).map(p=>p.class),['apple','banana']);
});
test('weak, broken and empty answers name nothing',()=>{
 assert.deepEqual(producePredictions(scores({banana:.4}),Float32Array.from([.5,.5,.2,.2]),100,100),[]);
 assert.deepEqual(producePredictions(scores({banana:NaN}),Float32Array.from([.5,.5,.2,.2]),100,100),[]);
 assert.deepEqual(producePredictions(scores({banana:.9}),Float32Array.from([NaN,.5,.2,.2]),100,100),[]);
 assert.deepEqual(producePredictions(new Float32Array(0),new Float32Array(0),100,100),[]);assert.throws(()=>producePredictions(new Float32Array(3),new Float32Array(4),10,10));
});
