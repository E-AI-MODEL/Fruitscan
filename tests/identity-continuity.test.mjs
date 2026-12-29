import test from 'node:test';
import assert from 'node:assert/strict';
import {matchFruitDetections,appearanceSignature,appearanceDistance} from '../src/identity-tracking.mjs';
import {checkSurfaceContinuity,hasObservableContrast} from '../src/surface-continuity.mjs';
const fruit=(bbox,signature=null)=>({class:'apple',score:.9,bbox,signature});
const ids=a=>a.map(x=>x.id);
const colourSig=rgb=>{const n=32,pixels=new Uint8ClampedArray(n*n*4),mask=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x;pixels.set(rgb.concat(255),4*k);if(x>3&&x<n-4&&y>3&&y<n-4)mask[k]=255;}return appearanceSignature(pixels,n,n,{width:n,height:n,mask});};
const red=colourSig([210,40,40]),green=colourSig([50,180,55]);
test('appearance is observed foreground only; distinct colour signatures differ',()=>{
 assert(red&&green);assert(appearanceDistance(red,red)<1e-10);assert(appearanceDistance(red,green)>.65);
 assert.equal(appearanceSignature(new Uint8ClampedArray(32*32*4),32,32,null),null);
 assert.equal(appearanceDistance(red,new Array(24).fill(NaN)),null);
});
test('association is invariant to detection order and uses exact current coordinates',()=>{
 const old=matchFruitDetections([], [fruit([10,10,80,80]),fruit([180,12,100,65])],0);
 const now=[fruit([18,18,80,80]),fruit([170,20,100,65])];
 const a=matchFruitDetections(old,now,120),b=matchFruitDetections(old,[...now].reverse(),120);
 assert.deepEqual(ids(a),ids(old));assert.deepEqual(ids(b),ids(old).reverse());assert.deepEqual(a.map(x=>x.bbox),now.map(x=>x.bbox));
 assert(a.every(t=>t.identityAssociation==='continued'));
});
test('similar or nested coincident detections cannot inherit two old identities',()=>{
 const old=matchFruitDetections([], [fruit([20,20,100,100]),fruit([200,20,100,100])],0);
 const now=matchFruitDetections(old,[fruit([110,20,100,100]),fruit([115,22,92,96])],120);
 assert(now.every(x=>x.geometryAmbiguous));assert(now.every(x=>!ids(old).includes(x.id)));assert.equal(new Set(ids(now)).size,2);
});
test('crossing with a strong appearance conflict does not swap prior identities',()=>{
 const a=fruit([15,20,100,100],red),b=fruit([155,20,100,100],green);
 const initial=matchFruitDetections([], [a,b],0);
 const near=matchFruitDetections(initial,[fruit([50,20,100,100],red),fruit([120,20,100,100],green)],120);
 assert.deepEqual(ids(near),ids(initial));
 const later=matchFruitDetections(near,[fruit([100,20,100,100],red),fruit([70,20,100,100],green)],240);
 assert.deepEqual(ids(later),ids(initial));assert(later.every(x=>x.identityAssociation==='continued'));
});
test('out-of-order, expired and unsupported observations cannot carry prior identity',()=>{
 const old=matchFruitDetections([], [fruit([0,0,90,90])],100);
 assert(!ids(old).includes(matchFruitDetections(old,[{...fruit([0,0,90,90]),observedAt:90}],120)[0].id));
 assert(!ids(old).includes(matchFruitDetections(old,[fruit([0,0,90,90])],1300)[0].id));
 assert.equal(matchFruitDetections(old,[{class:'pear',bbox:[0,0,90,90],score:.99}],120).length,0);
});
function frame(dx=0,dy=0,replace=false,occlude=false){
 const n=160,pixels=new Uint8ClampedArray(n*n*4),mask=new Uint8Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x-dx,v=y-dy,k=y*n+x,inside=((u-80)/48)**2+((v-80)/48)**2<1&&(!occlude||u>95);mask[k]=inside?255:0;const t=((u*13+v*17)%40+40)%40;pixels.set(inside?(replace?[30+t,160+t,60,255]:[170+t,70+t,30,255]):[35,45,65,255],4*k);}
 return{pixels,mask:{width:n,height:n,mask}};
}
test('visible same-colour translated surface remains available; incompatible replacement rejected',()=>{
 const a=frame(),b=frame(5,-4),c=frame(0,0,true),d=frame(0,0,false,true);
 assert.equal(checkSurfaceContinuity(a.pixels,a.mask,b.pixels,b.mask).lost,false);
 assert.equal(checkSurfaceContinuity(a.pixels,a.mask,c.pixels,c.mask).lost,true);
 assert.equal(checkSurfaceContinuity(a.pixels,a.mask,d.pixels,d.mask).lost,true);
});

test('no learned contour on a flat or almost-flat camera crop',()=>{
 const f=frame(),p=new Uint8ClampedArray(f.pixels.length);for(let i=0;i<p.length;i+=4)p.set([48+i%3,48,48,255],i);
 assert.equal(hasObservableContrast(p,f.mask),false);
 assert.equal(hasObservableContrast(f.pixels,f.mask),true);
});
