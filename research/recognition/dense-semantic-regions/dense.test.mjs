import test from 'node:test';import assert from 'node:assert/strict';import {makeFeatures,softmax,family,predict,assess} from './dense.mjs';
test('stable softmax',()=>assert.deepEqual(softmax([1000,1000]),[.5,.5]));
test('reject invalid frame shapes',()=>assert.throws(()=>makeFeatures([],[],[])));
test('RGB exact mean and no reference mask',()=>{let z=new Float32Array(17*4096),f=new Float32Array(48*4096),x=new Float32Array(3*256*256).fill(.5);let a=makeFeatures(z,f,x);assert.equal(a.length,64*4096);assert.equal(a[48],.5);assert.ok(Math.abs(a[51]-.5/1.53)<1e-9);assert.equal(a[54],.1)});
test('negative and zero-area proposals do not create evidence',()=>{let z=new Float32Array(17*4096);assert.deepEqual(family(z,{bbox:[1,1,1,1],anchor:[1,1]}),[]);assert.deepEqual(family(z,{bbox:[0,0,64,64],anchor:[32,32]}),[])});
test('binary logistic semantics match offline',()=>{let h={mean:[0],scale:[1],coef:[[1]],bias:[0]};let p=predict(h,[1]);assert.ok(Math.abs(p[1]-1/(1+Math.exp(-1)))<1e-12)});
test('no geometry support abstains before classifier',()=>{let z=new Float32Array(17*4096);assert.deepEqual(assess(z,new Float64Array(64*4096),{bbox:[1,1,4,4],anchor:[2,2]},1,{}),{name:null,top:null,whole:null,evidence:null})});
