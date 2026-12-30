// GPU against CPU for the detector: one row is one object described by boxes, logits and
// embeddings together. All outputs here are synthetic, so this proves the check, not a GPU.
import test from 'node:test';import assert from 'node:assert/strict';import {sameOutput,chooseSession,DETECTOR_PARITY} from '../src/backend-choice.mjs';import {decodeView} from '../src/instance-recognition.mjs';
const Q=12,W={logits:80,boxes:4,embeddings:8},APPLE=47;
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
const base=Object.fromEntries(Object.entries(W).map(([n,w])=>[n,Array.from({length:Q},(_,q)=>Array.from({length:w},(_,k)=>n==='logits'?(k===APPLE?2-q*.4:-6-random()):n==='boxes'?.2+.5*random():random()*2-1))]));
const pack=rows=>Object.fromEntries(Object.entries(rows).map(([n,r])=>[n,{data:Float32Array.from(r.flat()),dims:[1,r.length,r[0].length]}]));
const cpu=pack(base),order=[5,0,7,1,2,11,3,4,10,6,9,8],moved=(names,o=order)=>pack(Object.fromEntries(Object.entries(base).map(([n,r])=>[n,names.includes(n)?o.map(i=>r[i]):r])));
const same=(b,a=cpu)=>sameOutput(a,b,DETECTOR_PARITY),change=(n,q,k,f)=>{const c=structuredClone(base);c[n][q][k]=f(c[n][q][k]);return pack(c);};
const all=Object.keys(W);
test('the same rows in another order are the same output',()=>{assert(same(cpu));assert(same(moved(all)));});
test('reordering any one or two tensors alone is another output',()=>{
 for(const names of [...all.map(n=>[n]),...all.map(n=>all.filter(m=>m!==n))]){assert(!same(moved(names)),names+' permuted');const swap=[1,0,...order.map((_,i)=>i).slice(2)];assert(!same(moved(names,swap)),names+' two rows swapped');}
});
test('why: with swapped boxes a correct score points at another place',()=>{
 const read=o=>decodeView({logits:o.logits.data,boxes:o.boxes.data,embeddings:o.embeddings.data,queries:Q,width:W.embeddings},[0,0,640,480],[640,480])[0].bbox;
 assert.notDeepEqual(read(moved(['boxes'])),read(cpu));
 for(const n of all)assert.deepEqual([...moved([n])[n].data].sort(),[...cpu[n].data].sort(),'each tensor holds the same numbers, so a check per tensor cannot see it');
});
test('a missing row replaced by a second copy of another is another output',()=>{
 const doubled=pack(Object.fromEntries(Object.entries(base).map(([n,r])=>[n,r.map((x,i)=>i===3?r[2]:x)])));assert(!same(doubled));assert(!same(cpu,doubled));
});
test('near-equal rows need a complete pairing, whatever the order',()=>{
 // On the GPU both rows fit CPU row 0, only one of them fits CPU row 1.
 const rows=v=>pack({logits:v.map(x=>base.logits[0].map((l,k)=>k===3?-6+x:l)),boxes:v.map(()=>base.boxes[0]),embeddings:v.map(()=>base.embeddings[0])});
 assert(same(rows([0,-.03]),rows([0,.04])));assert(same(rows([-.03,0]),rows([0,.04])));assert(!same(rows([.06,.08]),rows([0,.04])));
});
test('shape, names and type of numbers',()=>{
 const without=n=>{const c={...cpu};delete c[n];return c;},shaped=(n,dims)=>({...cpu,[n]:{...cpu[n],dims}});
 for(const n of all){assert(!same(without(n)),'missing '+n);assert(!same(cpu,without(n)),'extra '+n);assert(!same(shaped(n,[Q,1,W[n]])));assert(!same(shaped(n,[1,W[n],Q])));assert(!same(shaped(n,undefined)));assert(!same({...cpu,[n]:{data:cpu[n].data.slice(1),dims:cpu[n].dims}}));
  for(const v of [NaN,Infinity,-Infinity]){const bad=change(n,Q-1,1,()=>v);assert(!same(bad));assert(!same(cpu,bad));assert(!same(bad,bad),'broken on both sides is not agreement');}}
 const short=pack(Object.fromEntries(Object.entries(base).map(([n,r])=>[n,n==='boxes'?r.slice(1):r])));assert(!same(short,short),'tensors with another number of rows');
 for(const v of [{},null,undefined])assert(!same(v,v));
});
test('just inside each limit passes, just outside fails',()=>{
 for(const [n,limit] of [['logits',.05],['boxes',.005]]){assert(same(change(n,4,1,x=>x+limit*.98)),n);assert(!same(change(n,4,1,x=>x+limit*1.02)),n);assert(!same(change(n,4,1,x=>x-limit*1.02)),n);}
 const size=Math.hypot(...base.embeddings[4]);assert(same(change('embeddings',4,1,x=>x+.0196*size)));assert(!same(change('embeddings',4,1,x=>x+.0204*size)),'one wrong row is not averaged away');
});
test('a tolerated difference that crosses an app threshold is another output',()=>{
 const logit=p=>Math.log(p/(1-p));for(const p of [.05,.3]){const at=d=>change('logits',4,APPLE,()=>logit(p)+d);assert(same(at(.03),at(.01)));assert(!same(at(.01),at(-.01)),'around '+p);assert(!same(at(-.01),at(.01)));}
});
test('every failed check falls back to a working CPU session and releases the GPU',async()=>{
 const quiet=console.warn;console.warn=()=>{};try{
 let clock=0;const make=(out,ms,o={})=>({released:0,async run(){if(o.fail)throw Error('device lost');clock+=ms;return out;},async release(){this.released++;if(o.stuck)throw Error('release');}});
 const pick=async(gpu,providers=['webgpu','wasm'])=>{const c=make(cpu,50),r=await chooseSession(async p=>{if(p==='wasm')return c;if(!gpu)throw Error('no device');return gpu;},{},providers,{parity:DETECTOR_PARITY,now:()=>clock});return {...r,c};};
 const good=await pick(make(moved(all),5));assert.equal(good.backend,'webgpu');assert.equal(good.c.released,1);
 const bad=[...all.map(n=>make(moved([n]),5)),make(change('boxes',0,0,()=>NaN),5),make({},5),make(undefined,5),make(cpu,80),make(cpu,5,{fail:true}),make(moved(['boxes']),5,{stuck:true})];
 for(const g of bad){const r=await pick(g);assert.equal(r.backend,'wasm');assert.equal(r.session,r.c);assert.equal(r.c.released,0);assert.equal(g.released,1);assert.equal(await r.session.run(),cpu);}
 assert.equal((await pick(null)).backend,'wasm');
 }finally{console.warn=quiet;}
});
