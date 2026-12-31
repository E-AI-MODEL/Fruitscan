import test from 'node:test';
import assert from 'node:assert/strict';
import {fitChoice,replaceOne,atPoint,searchBoxes,reviewed,slideValue} from '../src/selection.mjs';

test('a valid contour cannot confirm the name of the fruit',()=>{
 const t={class:'apple',surface:{registration:{valid:true}},score:.99};
 assert.equal(reviewed(t),false);assert.equal(reviewed(t,true),false);
 assert.ok(reviewed({...t,manual:true}));assert.ok(reviewed({...t,confirmed:true}));
 assert.equal(reviewed({class:'banana'}),false);assert.ok(reviewed({class:'banana'},true));
});
test('a correction keeps the neighbouring object untouched and ambiguous taps do not overwrite it',()=>{
 const a={id:1,bbox:[0,0,50,50]},b={id:2,bbox:[40,40,50,50]};
 assert.equal(atPoint([a,b],10,10),a);assert.equal(atPoint([a,b],41,41),null);
 const c={id:1,class:'lemon'};assert.deepEqual(replaceOne([a,b],1,c),[c,b]);
 assert.equal(replaceOne([a,b],1,c)[1],b);
 assert.equal(replaceOne([a,b],null,{id:-1}).length,3);
});
const fit=(box,valid=true)=>{
 const mask=new Uint8Array(100*100);
 for(let i=0;i<mask.length;i++)mask[i]=Math.hypot(i%100-50,Math.floor(i/100)-50)<30?255:0;
 return {box,registration:{valid},mask:{width:100,height:100,mask}};
};
test('expands only until a valid contour contains the tap, without absorbing another object',()=>{
 const spec={width:100,height:100,point:[50,50],others:[],measure:b=>fit(b,b[2]>=85)};
 assert.equal(fitChoice(spec).bbox[2],85);
 assert.equal(fitChoice({...spec,others:[{bbox:[52,50,6,6]}]}).surface,null);
 assert.equal(fitChoice({...spec,point:[1,1]}).surface,null);
 for(const [x,y,w,h] of searchBoxes(63,199,[1,180],[0,45,63,38]))assert.ok(x>=0&&y>=0&&x+w<=63&&y+h<=199);
});
test('a clipped patch does not outrank a complete contour',()=>{
 const result=fitChoice({width:100,height:100,point:[50,50],others:[],measure:b=>{
  const s=fit(b);if(b[2]<70)s.mask.mask.fill(255);return s;
 }});
 assert.equal(result.bbox[2],70);
});
test('swiping is reversible and stays within the 19 source cuts',()=>{
 assert.equal(slideValue(7,300,300,1,19),19);
 assert.equal(slideValue(7,-300,300,1,19),1);
 assert.equal(slideValue(7,0,300,1,19),7);
});
