import test from 'node:test';import assert from 'node:assert/strict';
import {registerInstance,observedOwnership,surfaceBox} from '../src/instance-surface.mjs';
// Analytic scene, sampled like a canvas crop: discs with known owners on a plain table.
const W=400,H=300,SIDE=160,TABLE=[96,98,104];
function scene(discs,background=()=>TABLE){return box=>{const o=new Uint8ClampedArray(SIDE*SIDE*4);for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){const x=box[0]+(i+.5)/SIDE*box[2],y=box[1]+(j+.5)/SIDE*box[3];let c=background(x,y);for(const d of discs){const r=Math.hypot(x-d.x,y-d.y);if(r<d.r)c=d.rgb.map(v=>v*(r>d.r-1?.6:1));}o.set([...c,255],4*(j*SIDE+i));}return o;};}
const disc=(x,y,r,rgb)=>({x,y,r,rgb}),box=d=>[d.x-d.r,d.y-d.r,2*d.r,2*d.r],RED=[205,40,38],GREY=[176,172,168];
const run=(discs,k,extra={})=>registerInstance({crop:scene(discs,extra.background),side:SIDE,bbox:box(discs[k]),kind:'apple',width:W,height:H,neighbours:discs.filter((_,i)=>i!==k).map(box),...extra.input});
function truthIoU(f,d){let n=0,u=0;for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){const a=Math.hypot(f.box[0]+(i+.5)/SIDE*f.box[2]-d.x,f.box[1]+(j+.5)/SIDE*f.box[3]-d.y)<d.r,b=!!f.mask.mask[j*SIDE+i];n+=a&&b;u+=a||b;}return n/u;}
test('a valid production fit is always kept, with or without neighbours',()=>{
 const a=disc(120,150,60,RED),b=disc(300,150,60,RED),alone=run([a],0),pair=run([a,b],0);
 assert(alone.valid);assert.equal(alone.origin,'colour');assert.equal(pair.origin,'colour');assert.deepEqual(pair.registration,alone.registration);
});
test('a fruit without usable colour is recovered from its observed boundary',()=>{
 const d=disc(200,150,70,GREY),f=run([d],0);assert(f.valid,f.reason);assert.equal(f.origin,'observed-boundary');assert(truthIoU(f,d)>.9);
});
test('touching fruit: each pixel has at most one owner and the seam is the observed one',()=>{
 const a=disc(140,150,60,GREY),b=disc(258,150,60,GREY),all=[a,b],crop=scene(all),view=surfaceBox(box(a),W,H,.12),own=observedOwnership(crop(view),SIDE,view,box(a),[box(b)]);
 assert(own.every(v=>v===0||v===1||v===254));const f=run(all,0),g=run(all,1);assert(f.valid&&g.valid,`${f.reason} ${g.reason}`);assert(truthIoU(f,a)>.9);assert(truthIoU(g,b)>.9);
});
test('no observed boundary means no overlay',()=>{
 const flat=registerInstance({crop:scene([],()=>GREY),side:SIDE,bbox:[130,80,140,140],kind:'apple',width:W,height:H});assert.equal(flat.valid,false);assert.equal(flat.registration,null);assert.equal(flat.reason,'no observed boundary');
 assert.equal(registerInstance({crop:scene([]),side:SIDE,bbox:[1,1,4,4],kind:'apple',width:W,height:H}).reason,'too small');
});
