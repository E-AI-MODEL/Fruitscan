import test from 'node:test';
import assert from 'node:assert/strict';
import {coverRect} from '../src/engine.js';
import {cameraPoint,registerSurface,registerBanana,stabilizeObservedFit} from '../src/registration.js';
import {maskGeometry} from '../src/xray.js';
const n=160;
function circle(cx,cy,rx=48,ry=46){const mask=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(((x-cx)/rx)**2+((y-cy)/ry)**2<=1)mask[y*n+x]=255;return {mask,width:n,height:n,coverage:mask.filter(Boolean).length/(n*n)};}
function fit(m,kind){const shape=maskGeometry(m,1,[0,0,1,1],kind==='banana'?42:18);return kind==='banana'?registerBanana(m,shape,1):registerSurface(m,shape,1,kind);}
const inside=(m,p)=>{const x=Math.floor(p[0]*n),y=Math.floor(p[1]*n);return x>=0&&y>=0&&x<n&&y<n&&m.mask[y*n+x]>0;};
test('shared camera projection for every viewport orientation and pixel fit',()=>{
 let count=0;for(const [vw,vh] of [[1920,1080],[1080,1920],[1280,960]])for(const [w,h] of [[390,844],[844,390],[320,568],[1440,900]]){
  const r=coverRect(vw,vh,w,h),scale=r.width/vw;
  for(const x of [0,.15,.5,.9,1])for(const y of [0,.15,.5,.9,1]){
   const p=cameraPoint([x,y],[0,0,vw,vh],{...r,scale});
   assert(Math.hypot(p[0]-(w/2+(x-.5)*r.width),p[1]-(h/2+(y-.5)*r.height))<1e-10);count++;
  }
 }assert.equal(count,300);
});
test('radial and ribbon current-mask stabilization never floats anchors off observation',()=>{
 for(const [kind,m1,m2] of [['apple',circle(78,79),circle(81,80)],['banana',circle(76,80,57,15),circle(81,80,57,15)]]){
  const a=fit(m1,kind),b=fit(m2,kind);assert(a.valid,kind+': '+a.reason);assert(b.valid,kind+': '+b.reason);
  const c=stabilizeObservedFit(b,a,m2,120,[0,0,160,160],0,[0,0,160,160]);assert(c.valid);
  assert(c.points.every(p=>inside(m2,p.center)&&inside(m2,p.left)&&inside(m2,p.right)));
  if(c.stabilized)assert(c.observedMaskIoU>=c.rawMaskIoU);
  if(kind==='banana')assert.deepEqual(c.endpoints,b.endpoints);
  assert.equal(stabilizeObservedFit(b,a,m2,500,[0,0,160,160],0,[0,0,160,160]),b);
 }
});
