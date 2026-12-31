import test from 'node:test';import assert from 'node:assert/strict';import {maskGeometry,peelMeter} from '../src/xray.js';
test('reference section anchors in observed mask and follows a nonrectangular longitudinal axis',()=>{const n=80,mask=new Uint8Array(n*n);for(let y=5;y<75;y++){const c=20+17*Math.sin(y/n*Math.PI);for(let x=0;x<n;x++)if(Math.abs(x-c)<9)mask[y*n+x]=255;}const g=maskGeometry({mask,width:n,height:n},.7);assert(g.peak>4);assert(g.axis.length>10);const x=Math.floor(g.anchor[0]*n),y=Math.floor(g.anchor[1]*n);assert.equal(mask[y*n+x],255);assert.equal(g.distance[0],0);assert.notEqual(g.axis[0][0],g.axis[8][0]);});
test('meter distinguishes observed colours from unknown and never invents freshness',()=>{
 assert.equal(peelMeter({state:'unknown'},'banana').parts,null);
 assert.equal(peelMeter({state:'observed',parts:[0,1,0,0]},'banana').label,'Gele schil');
 const apple=peelMeter({state:'observed',parts:[0,.35,.65,0,0]},'apple');
 assert.equal(apple.stage,null);assert.equal(apple.observed,true);assert.equal(apple.title,'Kleurbeeld');assert.equal(apple.label,'Rood');assert.equal(apple.parts[2],.65);
 assert.equal(peelMeter({state:'observed',parts:[0,1,0,0,0]},'orange').label,'Geel/oranje');
 assert.equal(peelMeter({state:'observed',parts:[0,0,0,0,0]},'apple').observed,false);
 assert.equal(peelMeter({state:'observed',parts:[0,1,0,0]},'apple').observed,false);
 assert.deepEqual(peelMeter({state:'observed',parts:[1,2,1,0]},'banana').parts,[.25,.5,.25,0]);
});
test('the anchor on the visible part is the one a plain search over all points finds, and a cut shape is the whole one with another anchor',async()=>{
 const {visibleShape}=await import('../src/xray.js'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));let seed=5,checked=0;const rnd=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff);
 // As it was before the search was made shorter.
 const plain=({width:w,height:h,mask},{distance:d,center:[cx,cy]},bounds)=>{let peak=0,anchor=0;const eligible=i=>(i%w+.5)/w>=bounds[0]&&(i%w+.5)/w<=bounds[2]&&(Math.floor(i/w)+.5)/h>=bounds[1]&&(Math.floor(i/w)+.5)/h<=bounds[3];for(let i=0;i<d.length;i++)if(mask[i]&&d[i]>peak&&eligible(i)){peak=d[i];anchor=i;}if(!peak)return null;
  const maxPeak=peak,vx=clamp(cx,bounds[0]+(bounds[2]-bounds[0])*.25,bounds[2]-(bounds[2]-bounds[0])*.25),vy=clamp(cy,bounds[1]+(bounds[3]-bounds[1])*.25,bounds[3]-(bounds[3]-bounds[1])*.25);let best=-Infinity;
  for(let i=0;i<d.length;i++)if(d[i]>=maxPeak*.53&&eligible(i)){const x=(i%w+.5)/w,y=(Math.floor(i/w)+.5)/h,dx=(x-vx)/Math.max(.05,bounds[2]-bounds[0]),dy=(y-vy)/Math.max(.05,bounds[3]-bounds[1]),score=d[i]/maxPeak-1.6*Math.hypot(dx,dy);if(score>best){best=score;anchor=i;peak=d[i];}}
  return {peak,anchor:[(anchor%w+.5)/w,(Math.floor(anchor/w)+.5)/h]};};
 for(let n=0;n<400;n++){const w=40+Math.floor(rnd()*80),h=40+Math.floor(rnd()*80),mask=new Uint8Array(w*h),discs=Array.from({length:1+n%3},()=>[w*(.2+.6*rnd()),h*(.2+.6*rnd()),w*(.1+.35*rnd()),h*(.1+.35*rnd())]);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(discs.some(([a,b,r,s])=>((x-a)/r)**2+((y-b)/s)**2<1))mask[y*w+x]=255;
  const surface={width:w,height:h,mask},aspect=.5+rnd()*1.5,cut=n%4?[rnd()*.6,rnd()*.6,.3+rnd()*.7,.3+rnd()*.7]:[0,0,1,1],whole=maskGeometry(surface,aspect),want=plain(surface,whole,cut),{peak,anchor,...rest}=whole,now=visibleShape(surface,whole,cut);
  assert.deepEqual(now&&{peak:now.peak,anchor:now.anchor},want);assert.deepEqual(now,maskGeometry(surface,aspect,cut));if(now){assert.deepEqual({...rest,...want},now);checked++;}}
 assert.ok(checked>250);
});
