import test from 'node:test';import assert from 'node:assert/strict';import {describe,predict,accept} from './identity.mjs';
test('exact feature dimensions and finite uniform tensor',()=>{let v=describe(new Float32Array(17*4096),new Float32Array(48*4096),1);assert.equal(v.length,181);assert(v.every(Number.isFinite));assert.equal(v[59],.5);assert.equal(v[180],0);});
test('reject invalid size',()=>assert.throws(()=>describe([],[],1)));
test('non-target does not become an overlay',()=>assert.equal(accept([.9,.1],['peach','apple'],.9),null));
test('weak or nonwhole abstains',()=>{assert.equal(accept([.57,.43],['apple','banana'],.9),null);assert.equal(accept([.9,.1],['apple','banana'],.4),null)});
test('proper strong identity admitted',()=>assert.equal(accept([.9,.1],['apple','banana'],.9),'apple'));
test('binary logit handles sklearn intercept',()=>assert.deepEqual(predict({mean:[0],scale:[1],coef:[[0]],bias:[0]},[1]),[.5,.5]));
