import test from 'node:test';import assert from 'node:assert/strict';import {warpReference,warpReferenceJob} from '../src/registration.js';
test('the contour picture drawn in pieces is the picture drawn at once',()=>{
 const pix=new Uint8ClampedArray(120*120*4);for(let y=0;y<120;y++)for(let x=0;x<120;x++){const i=4*(y*120+x);pix.set([(x*37+y*11)%256,(x*y)%256,(x*5+y*91)%256,Math.hypot(x-60,y-60)<54?255:0],i);}
 const before=[globalThis.document,globalThis.ImageData];globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:pix})})})};globalThis.ImageData=class{constructor(data){this.data=data;}};
 try{const boundary=Array.from({length:48},(_,i)=>{const a=i*Math.PI/24,r=.36+.04*Math.sin(3*a);return [.5+r*Math.cos(a),.48+r*Math.sin(a)];}),fit={valid:true,kind:'radial',aspect:.9,center:[.5,.48],boundary},img={width:120,height:120,tagName:'IMG'},o={palette:true,part:2,kind:'apple'};
  let whole;assert.equal(warpReference({putImageData:d=>{whole=d.data;}},img,fit,90,100,o),true);const job=warpReferenceJob(img,fit,90,100,o);let steps=1;while(!job.step(0))steps++;assert.equal(steps,100,'one row at a time');assert.deepEqual(job.data,whole);assert.ok(whole.some(v=>v>0));
  assert.equal(warpReferenceJob(img,{valid:false},90,100,o),null);
 }finally{[globalThis.document,globalThis.ImageData]=before;}
});
