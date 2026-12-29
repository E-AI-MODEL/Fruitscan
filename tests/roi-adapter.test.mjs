import test from 'node:test';import assert from 'node:assert/strict';import {selectRoiSurface,roiFromLogits} from '../src/roi-adapter.mjs';
const W=20,H=20;function raster(boxes){const a=new Uint8Array(W*H);for(const [x,y,w,h] of boxes)for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)a[j*W+i]=1;return a;}
test('current foreground exact dimensions and coverage',()=>{let a=raster([[3,4,14,12]]),r=selectRoiSurface(a,W,H);assert(r);assert.equal(r.mask.filter(x=>x).length,168);assert.equal(r.coverage,168/400);assert.equal(r.mask[0],0)});
test('abstains on empty, near full and peripheral masks',()=>{for(const a of [raster([]),raster([[0,0,20,20]]),raster([[0,0,5,7]])])assert.equal(selectRoiSurface(a,W,H),null)});
test('ambiguous two objects abstain',()=>{assert.equal(selectRoiSurface(raster([[2,4,7,9],[12,4,6,9]]),W,H),null)});
test('isolated speck is ignored',()=>{let r=selectRoiSurface(raster([[3,4,14,12],[0,0,1,1]]),W,H);assert(r);assert.equal(r.mask[0],0);assert.equal(r.mask.filter(x=>x).length,168)});
test('model tensor converts argmax without claiming class',()=>{let a=raster([[3,4,14,12]]);let l=new Float32Array(2*W*H);for(let i=0;i<a.length;i++){l[i]=a[i]?0:3;l[a.length+i]=a[i]?3:0;}assert.equal(roiFromLogits(l,W,H).mask.filter(x=>x).length,168);assert.equal(roiFromLogits(l.fill(NaN),W,H),null)});
