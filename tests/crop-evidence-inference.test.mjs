import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cropEvidenceFeatures} from '../src/crop-evidence-features.mjs';
import {cropEvidenceScores,cropEvidenceVeto} from '../src/crop-evidence-inference.mjs';
const rgb=new Uint8Array(32*32*3);for(let i=0;i<rgb.length;i+=3){rgb[i]=255;rgb[i+1]=20;rgb[i+2]=20;}
test('descriptor is deterministic, uses measured RGB and preserves crop aspect',()=>{
 const f=cropEvidenceFeatures(rgb,1),g=cropEvidenceFeatures(rgb,2);
 assert.equal(f.length,125);assert.ok(f.every(Number.isFinite));assert.deepEqual(f.slice(1),g.slice(1));assert.equal(g[0],Math.log(2));assert.equal(cropEvidenceFeatures(rgb,0),null);
});
test('stable scoring, out of scope or disabled rules never veto',()=>{
 const params={classes:['Apple','Mango'],mean:[0],scale:[1],coef:[[0],[0]],intercept:[-1000,1000],veto:{Apple:{enabled:true,threshold:[.6,.1]}}};
 const s=cropEvidenceScores([0],params);assert.equal(s.Mango,1);assert.equal(s.Apple,0);assert.equal(cropEvidenceVeto(s,'Apple',params).label,'Mango');assert.equal(cropEvidenceVeto(s,'Carrot',params),null);assert.equal(cropEvidenceVeto(s,'Mango',params),null);
 assert.equal(cropEvidenceScores([Infinity],params),null);assert.equal(cropEvidenceScores([0],{...params,scale:[0]}),null);
});
test('malformed coefficients fail closed',()=>{
 const p={classes:['Apple'],mean:[0],scale:[1],coef:[[]],intercept:[0]};assert.equal(cropEvidenceScores([1],p),null);
});
