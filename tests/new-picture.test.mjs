import test from 'node:test';import assert from 'node:assert/strict';
import {PictureClock,PICTURE_RULE} from '../src/new-picture.mjs';
// First picture that counts, in ms after the resume, or null. taken(ms after the resume) gives its time.
const first=(taken,{until=12000,from=60000,every=33,clock=new PictureClock(),source=1}={})=>{const judge=clock.resumed(from,source);for(let t=every;t<=until;t+=every)if(judge.see(from+t,taken(t,from)))return t;return null;};
test('a camera with a good clock: the first picture taken after the resume, and none before it',()=>{
 assert.equal(first((t,from)=>from+t-40),66,'one that needs 40 ms');
 for(const held of [300,1500,4000])assert.ok(first((t,from)=>t<held?from-20:from+t-10)>=held,`the same old picture for ${held} ms`);
 for(const lag of [1200,3000,4900]){const t=first((t,from)=>from+t-lag);assert.ok(t>lag&&t<=lag+33,`always ${lag} ms late`);}
 assert.equal(first((t,from)=>from,{until:4900}),null,'taken at the resume itself is not after it');
});
test('older than the last one before a long pause, and once: refused, and the clock keeps its good name',()=>{
 const clock=new PictureClock();assert.equal(first((t,from)=>t<300?from-60000+t:from+t-10,{clock}),330);assert.equal(clock.wrong,false);
});
test('no usable time: two pictures and 150 ms, never the first',()=>{
 for(const [name,taken] of [['missing',()=>undefined],['null',()=>null],['not a number',()=>NaN],['negative',()=>-5],['endless',()=>Infinity],['in the future',(t,from)=>from+t+4000]]){assert.equal(first(taken),165,name);assert.equal(first(taken,{every:400}),800,name+', slow camera: the second');}
 assert.equal(first((t,from)=>t<1500?from-20:undefined),1518+33,'an old picture is no evidence for the ones after it');
});
test('a clock that runs back is not believed, also not when the time looks new',()=>{
 const clock=new PictureClock(),judge=clock.resumed(1000,1);assert.equal(judge.see(1030,900),false);assert.equal(judge.see(1060,800),false,'back, and before the resume');assert.equal(judge.see(1200,1190),true);
 const other=new PictureClock().resumed(1000,1);assert.equal(other.see(1040,1080),true);
});
test('a wrong clock cannot keep the scan waiting, and is known at the next pause',()=>{
 for(const [name,taken,most] of [['another origin',t=>t,1200],['another origin, far behind',t=>5000+t,1200],['stands still',()=>59980,6200]]){const clock=new PictureClock(),t=first(taken,{clock});assert.ok(t!==null&&t<=most,`${name}: ${t}`);assert.equal(clock.wrong,true);
  assert.equal(first(taken,{clock,from:90000}),165,name+': at once the next time');
  assert.equal(first((t,from)=>t<1500?from-20:from+t-10,{clock,source:2}),1518,'another camera starts with a good name');}
 const clock=new PictureClock();first(t=>t,{clock});assert.ok(first((t,from)=>t<900?from-20:from+t-10,{clock,from:90000})>=900,'a clock that is right again is believed again');
});
test('without a signal for pictures the browser\'s own count is used',()=>{const j=new PictureClock().resumed(0,1);assert.equal(j.count(400,1),false);assert.equal(j.count(100,3),false);assert.equal(j.count(200,PICTURE_RULE.pictures),true);});
