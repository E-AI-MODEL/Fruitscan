// Who is who after something was covered: rebind(), the follower and the tracker together, on drawn pictures.
import test from 'node:test';import assert from 'node:assert/strict';
import {ItemFollower} from '../src/item-follow.mjs';import {InstanceTracker} from '../src/instance-tracks.mjs';import {rebind,verdict,REBIND} from '../src/item-identity.mjs';
const W=256,H=192,K=[4,4],RED=[185,60,45],disc=(x,y,s,r=26,c=RED)=>({x,y,r,s,c}),box=d=>[d.x-d.r,d.y-d.r,2*d.r,2*d.r].map(v=>v*4);
// Later discs are in front. s: the markings; 0 is plain skin.
function frame(discs,card){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=[120+8*Math.sin(x/9),125+8*Math.sin(y/7),130];for(const d of discs){const u=(x-d.x)/d.r,v=(y-d.y)/d.r;if(u*u+v*v<1){const m=d.s?26*Math.sin(u*(4+d.s)+d.s)+26*Math.cos(v*(8-d.s)+2*d.s):0;c=d.c.map(q=>q+m);}}if(card&&x>card[0]&&x<card[2]&&y>card[1]&&y<card[3])c=[205,160,130];data.set([...c,255],4*(y*W+x));}return {data,width:W,height:H};}
// One analysis per step: `at(n)` gives {discs,card,found}. Returns the numbers per step, in the order of `found`.
function play(at,steps,ms=600){const f=new ItemFollower(),t=new InstanceTracker(),out=[];let shown=[];for(let n=0;n<steps;n++){const now=n*ms,{discs,card,found=discs,cut}=at(n);
  for(const k of [.4,.2])if(n)f.see(frame(at(n-k).discs,at(n-k).card),now-k*ms,K);f.see(frame(discs,card),now,K);f.pin();const named=found.map((d,i)=>({class:'apple',score:.8,form:'whole',colour:[1],bbox:cut?.[i]??box(d),observedAt:now})),links=rebind({known:[...shown,...t.hidden],instances:named,follower:f,time:now});
  for(const k of shown){const b=f.pinnedBox(k.id);if(b){k.bbox=k.observedBox=b;k.velocity=[0,0];}}shown=t.update(named,now,now,links);f.anchor(shown,[],t.hidden);
  assert.equal(new Set(shown.map(k=>k.id)).size,shown.length,'one number, one item');out.push(found.map((d,i)=>shown.find(k=>k.observedBox.every((v,j)=>v===named[i].bbox[j]))?.id??null));}return {out,f,t};}
test('crossing: the covered item and the one in front both keep their number',()=>{
 const at=n=>{const f=Math.max(0,Math.min(1,(n-1)/6)),a=disc(60+130*f,100,1),b=disc(190-130*f,92,3),apart=Math.abs(a.x-b.x)>40;return {discs:[b,a],found:apart?[b,a]:[a]};},{out}=play(at,9);
 assert.ok(out.some(o=>o.length===1),'one of them was really covered');assert.deepEqual(out.at(-1),out[0]);
});
test('two that change places under one cover: the number goes with the item, not with the place',()=>{
 const card=[20,40,235,150],at=n=>n<2?{discs:[disc(70,95,1),disc(170,95,3)]}:n<4?{discs:[disc(70,95,1),disc(170,95,3)],card,found:[]}:{discs:[disc(170,95,1),disc(70,95,3)]},{out}=play(at,6);assert.deepEqual(out.at(-1),out[0]);
});
test('replaced while covered by another of the same colour: a new number, and the other item keeps its own',()=>{
 const card=[30,55,110,135],at=n=>({discs:[disc(70,95,n<3?1:4),disc(180,95,2)],...(n===2||n===3?{card,found:[disc(180,95,2)]}:{})}),{out}=play(at,6);assert.equal(out.at(-1)[1],out[0][1]);assert.ok(out.at(-1)[0]);assert.notEqual(out.at(-1)[0],out[0][0]);
});
test('look-alikes that cannot be told apart: neither gets the number of the other',()=>{
 const card=[20,40,235,150],at=n=>n<2?{discs:[disc(70,95,1),disc(170,95,1)]}:n<4?{discs:[disc(70,95,1),disc(170,95,1)],card,found:[]}:{discs:[disc(115,95,1),disc(175,95,1)]},{out}=play(at,5);assert.equal(out.at(-1).filter(id=>out[0].includes(id)).length,0);
});
test('mostly covered: no number yet; free again: its own',()=>{
 const a=disc(100,95,1),front=disc(134,95,3,30),cut=[72*4,69*4,34*4,52*4],at=n=>n<2?{discs:[a,disc(200,95,3,30)]}:n===2?{discs:[a,disc(112,95,3,34)],found:[disc(112,95,3,34)]}:n===3?{discs:[a,front],found:[a,front],cut:[cut,box(front)]}:{discs:[a,disc(200,95,3,30)]},{out}=play(at,6);
 assert.ok([null,out[0][0]].includes(out[3][0]),'never a number of its own in between');assert.deepEqual(out.at(-1),out[0]);
});
test('a memory ends: after five seconds even the same item starts anew',()=>{
 const card=[60,55,140,135],one=[disc(100,95,1)],{out}=play(n=>n&&n<REBIND.memoryMs/600+1?{discs:one,card,found:[]}:{discs:one},11);assert.notEqual(out.at(-1)[0],out[0][0]);
});
test('verdicts: plain skin says nothing, too little in view says wait',()=>{
 const r={score:.97,plain:20,tint:3,share:1};assert.equal(verdict(r),'same');assert.equal(verdict({...r,score:.8}),'other');assert.equal(verdict({...r,tint:40}),'other');assert.equal(verdict({...r,plain:2,score:.3}),null);assert.equal(verdict({...r,share:.4}),'part');assert.equal(verdict({...r,share:.7,score:.8}),'part');assert.equal(verdict(null),null);
});
test('without evidence the tracker decides as before',()=>{
 const t=new InstanceTracker(),p=(x,at)=>({class:'apple',score:.8,form:'whole',colour:[1],bbox:[x,100,80,80],observedAt:at}),a=t.update([p(100,0)],0)[0].id;t.update([],600,600);assert.equal(t.update([p(105,1200)],1200,1200,{bound:new Map(),wait:new Set(),refuted:new Set()})[0].id,a);
 t.update([],1800,1800);assert.notEqual(t.update([p(105,2400)],2400,2400,{bound:new Map(),wait:new Set(),refuted:new Set([a+':0'])})[0].id,a);assert.ok(t.hidden.some(h=>h.id===a),'the memory of the other one stays');
});
// Decisions against position. `looks`: 'number:instance' -> score, for what the pictures say.
const at=(x,seen,c='apple')=>({class:c,score:.8,form:'whole',colour:[1],bbox:[x,100,80,80],observedAt:seen}),eyes=looks=>({pinnedBox:()=>null,resemble:(id,b)=>{const s=looks[id+':'+b[0]];return s===undefined?null:{score:s,plain:20,tint:1,share:s<0?.3:1};}});
const lost=(...x)=>{const t=new InstanceTracker(),ids=t.update(x.map(v=>at(v,0)),0).map(k=>k.id);t.update([],600,600);return {t,ids};},judge=(t,found,looks,time)=>{const l=rebind({known:[...t.active,...t.hidden],instances:found,follower:eyes(looks),time});return {l,out:t.update(found,time,time,l)};};
test('a decision to start anew holds against position: no old number, not even one nobody disputed',()=>{
 const {t,ids:[a,b]}=lost(100,300),{l,out}=judge(t,[at(110,1200),at(290,1200)],{[a+':110']:.95,[a+':290']:.95},1200);assert.deepEqual([...l.fresh].sort(),[0,1]);assert.deepEqual([...l.ended],[a]);assert.ok(out.length===2&&out.every(k=>![a,b].includes(k.id)),JSON.stringify(out.map(k=>k.id)));
 assert.ok(!t.hidden.some(h=>h.id===a),'a disputed number has ended');const later=judge(t,[at(110,1800),at(290,1800),at(200,1800)],{[a+':200']:.99},1800).out;assert.ok(later.every(k=>k.id!==a),'also for a perfect likeness later');
});
test('a chain of likenesses ends as a whole',()=>{
 const {t,ids:[a,b]}=lost(100,300),{l,out}=judge(t,[at(120,1200),at(280,1200)],{[a+':120']:.99,[a+':280']:.97,[b+':280']:.93},1200);assert.deepEqual([...l.fresh].sort(),[0,1]);assert.deepEqual([...l.ended].sort(),[a,b].sort());assert.ok(out.every(k=>![a,b].includes(k.id)));
});
test('an item that waits still competes: its neighbour does not get the number for want of a rival',()=>{
 const {t,ids:[a]}=lost(200),{l,out}=judge(t,[at(170,1200),at(232,1200)],{[a+':170']:-1},1200);assert.deepEqual([...l.wait],[0]);assert.ok(out.every(k=>k.id!==a),'not by position alone');assert.equal(out.length,1);
});
test('evidence for a number that has expired is no reason to give another one',()=>{
 const {t,ids:[a,b]}=lost(100,300),found=[at(290,1200)],out=t.update(found,1200,1200,{bound:new Map([[0,99999]]),wait:new Set(),refuted:new Set(),fresh:new Set(),ended:new Set()});assert.ok(![a,b,99999].includes(out[0].id));
});
test('whatever is decided is what comes out: 4000 drawn situations',()=>{
 let seed=11;const rnd=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff),count={fresh:0,wait:0,refuted:0,bound:0};
 for(let n=0;n<4000;n++){const t=new InstanceTracker(),xs=Array.from({length:1+Math.floor(rnd()*4)},()=>Math.round(rnd()*500)),ids=t.update([...new Set(xs)].map(x=>at(x,0)),0).map(k=>k.id);if(rnd()<.7)t.update([],600,600);
  const found=[...new Set(Array.from({length:1+Math.floor(rnd()*4)},()=>Math.round(rnd()*500)))].map(x=>at(x,1200)),looks={};for(const id of ids)for(const p of found)if(rnd()<.6)looks[id+':'+p.bbox[0]]=[.99,.95,.94,.6,-1][Math.floor(rnd()*5)];
  const {l,out}=judge(t,found,looks,1200),of=i=>out.find(k=>k.observedBox[0]===found[i].bbox[0]);assert.equal(new Set(out.map(k=>k.id)).size,out.length,'one number, one item');
  for(const i of l.fresh){count.fresh++;assert.ok(of(i)&&!ids.includes(of(i).id),'fresh is new');}for(const i of l.wait){count.wait++;assert.equal(of(i),undefined,'waiting has no number');}for(const r of l.refuted){count.refuted++;const [id,i]=r.split(':').map(Number);assert.notEqual(of(i)?.id,id,'refuted');}for(const [i,id] of l.bound){count.bound++;assert.equal(of(i)?.id,id,'bound');}
  for(const id of l.ended){assert.ok(!t.hidden.some(h=>h.id===id)&&!out.some(k=>k.id===id),'ended');}}
 for(const [k,v] of Object.entries(count))assert.ok(v>500,`${k} came up ${v} times`);
});
