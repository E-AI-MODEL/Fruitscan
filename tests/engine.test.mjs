import test from 'node:test';import assert from 'node:assert/strict';import {coverRect,iou,track,visibleSurface} from '../src/engine.js';import fs from 'node:fs';
test('camera pixels and overlay share cover transform',()=>assert.deepEqual(coverRect(1280,720,360,640),{x:(360-1280*640/720)/2,y:0,width:1280*640/720,height:640}));
test('tracking keeps one instance per matching crop and rejects weak/unknown candidates',()=>{const p=track([], [{class:'apple',score:.8,bbox:[0,0,100,100]},{class:'banana',score:.7,bbox:[110,0,50,100]},{class:'person',score:.9,bbox:[0,0,30,30]},{class:'orange',score:.4,bbox:[0,0,50,50]}],0);assert.equal(p.length,2);const q=track(p,[{class:'apple',score:.9,bbox:[2,1,100,100]}],300);assert.equal(p[0].id,q[0].id);assert.equal(iou([0,0,10,10],[0,0,10,10]),1);});
test('visual condition abstains for insufficient illumination, labels actual hue rather than edibility',()=>{const rgb=(r,g,b)=>new Uint8ClampedArray(Array.from({length:80*80},()=>[r,g,b,255]).flat());const full={width:80,height:80,mask:new Uint8Array(80*80).fill(255)};assert.equal(visibleSurface(rgb(0,0,0),80,80,'banana',full).state,'unknown');const c=visibleSurface(rgb(230,213,50),80,80,'banana',full);assert.equal(c.state,'observed');assert.equal(c.label,'Overwegend geel');assert.equal(visibleSurface(rgb(200,40,30),80,80,'apple',full).label,'Kleurbeeld');});
test('reference records retain exact source and links, no fabricated quantity',()=>{let d=JSON.parse(fs.readFileSync(new URL('../data/fruit-knowledge.json',import.meta.url)));assert.equal(Object.keys(d.fruits).length,9);assert.equal(Object.keys(d.compounds).length,17);for(const f of Object.values(d.fruits)){assert.ok(d.nutrientRecords[f.nutrientRecord]);for(const l of f.compounds){assert.ok(d.compounds[l.compound]);assert.ok(l.source);if(l.referenceAmount)assert.ok(Number.isFinite(l.referenceAmount.amount));}}for(const m of Object.values(d.compounds)){assert.ok(m.atoms.length);assert.ok(m.atoms.every(a=>[a.x,a.y,a.z].every(Number.isFinite)));assert.ok(m.bonds.every(b=>m.atoms.some(a=>a.id===b.a)&&m.atoms.some(a=>a.id===b.b)));}});
import {surfaceMask} from '../src/engine.js';
test('surface mask abstains on dark/background input and retains connected central colour',()=>{let n=80,d=new Uint8ClampedArray(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4;if((x-40)**2+(y-40)**2<27**2){d[i]=225;d[i+1]=205;d[i+2]=40;}d[i+3]=255;}const m=surfaceMask(d,n,n,'banana');assert.ok(m.coverage>.3&&m.coverage<.5);assert.equal(m.mask[0],0);assert.equal(m.mask[40*n+40],255);assert.equal(surfaceMask(new Uint8ClampedArray(d.length),n,n,'banana'),null);});

test('visual colour measures the displayed connected surface, not adjacent fruit',()=>{
 const n=128,d=new Uint8ClampedArray(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const p=(y*n+x)*4;d.set(x>=53&&x<=74?[0,160,0,255]:x<=50||x>=77?[200,200,0,255]:[80,80,80,255],p);
 }
 const surface=surfaceMask(d,n,n,'banana');assert(surface);assert.equal(surface.mask.filter(x=>x).length,2728);
 const c=visibleSurface(d,n,n,'banana',surface);assert.equal(c.label,'Overwegend groen');assert.deepEqual(c.parts,[1,0,0,0]);
 assert.equal(visibleSurface(d,n,n,'banana').state,'unknown');assert.equal(visibleSurface(d,n,n,'banana',{...surface,width:n-1}).state,'unknown');
 const sparse={width:n,height:n,mask:new Uint8Array(n*n)};sparse.mask[53+n*50]=255;assert.equal(visibleSurface(d,n,n,'banana',sparse).state,'unknown');
});

test('red and yellow apples give an observed distribution, not an unknown or freshness score',()=>{
 const n=80,d=new Uint8ClampedArray(n*n*4),mask=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x;mask[k]=x>=20&&x<60?255:0;d.set(x<20||x>=60?[0,210,0,255]:x<40?[210,38,27,255]:[235,204,50,255],k*4);}
 const result=visibleSurface(d,n,n,'apple',{width:n,height:n,mask});assert.equal(result.state,'observed');assert.deepEqual(result.parts,[0,.5,.5,0,0]);assert.match(result.reason,/geen meting van versheid/);
 for(const k of ['orange','pear','lemon','avocado','carrot','longpepper','pumpkin'])assert.equal(visibleSurface(d,n,n,k,{width:n,height:n,mask}).parts.length,5);
 const dark=new Uint8ClampedArray(d.length);assert.equal(visibleSurface(dark,n,n,'apple',{width:n,height:n,mask}).state,'unknown');
});
