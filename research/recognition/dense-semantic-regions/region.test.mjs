import test from 'node:test';import assert from 'node:assert/strict';import {regions,detect} from './region.mjs';
test('no objectness yields no regions',()=>assert.deepEqual(regions(new Float32Array(17*4096).fill(-5),new Float32Array(64*4096),{}),[]));
test('invalid input shape refused',()=>assert.throws(()=>regions([],[],{})));
test('disconnected same-class masks remain independent',()=>{let z=new Float32Array(17*4096).fill(-5),a=new Float32Array(64*4096),pixel={classes:['apple','other'],mean:Array(64).fill(0),scale:Array(64).fill(1),coef:[Array(64).fill(0)],bias:[-4]};
for(let y of [5,35])for(let dy=0;dy<5;dy++)for(let dx=0;dx<5;dx++)z[(y+dy)*64+10+dx]=3;
let p=regions(z,a,{pixel});assert.equal(p.length,2);assert.deepEqual(p.map(x=>x.bbox),[[10,5,15,10],[10,35,15,40]])});
test('single isolated hot pixel ignored',()=>{let z=new Float32Array(17*4096).fill(-5),a=new Float32Array(64*4096),pixel={classes:['apple','other'],mean:Array(64).fill(0),scale:Array(64).fill(1),coef:[Array(64).fill(0)],bias:[-4]};z[0]=4;assert.deepEqual(regions(z,a,{pixel}),[])});
