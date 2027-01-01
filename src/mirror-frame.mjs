import {surfaceMask,visibleSurface} from './engine.js';
import {fitMask} from './ribbon.mjs';
// Prefer actual presented frames. A running media clock alone is not proof of
// a new picture, particularly in a hidden or overloaded camera view.
export class MirrorFrameClock{
 constructor(){this.last=null;}
 next({presented=null,count=null,mediaTime}){
  const key=presented!==null&&presented>0?'frame:'+presented:count!==null&&count>0?'count:'+count:presented===null&&count===null&&Number.isFinite(mediaTime)?'media:'+mediaTime:null;
  if(key===null||key===this.last)return false;this.last=key;return true;
 }
}
// Condition and position are admitted from exactly the same observed mask.
// A loose name can survive a missing shape; a colour bar cannot.
export function mirrorSurface(pixels,side,kind,box,now){
 const mask=surfaceMask(pixels,side,side,kind);if(!mask)return null;
 const {registration}=fitMask(mask,box,kind);
 if(!registration?.valid)return null;
 return {surface:{box,registration,fitTime:now},condition:visibleSurface(pixels,side,side,kind,mask)};
}

// A name and colour marker need an observed surface, not a reconstruction
// that fits the complete radial outline. For a strongly red/green visible
// apple patch, the existing connected mask and interior anchor suffice.
// This is a conservative development gate for colour only, never a new
// fruit identity decision. Other varieties and long fruit retain the
// existing compact surface validation, including ambiguous exposed flesh.
import {maskGeometry} from './xray.js';
export function mirrorLabelSurface(pixels,side,kind,box,now){
 if(kind!=='apple')return mirrorSurface(pixels,side,kind,box,now);
 if(!Array.isArray(box)||box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)return null;
 const mask=surfaceMask(pixels,side,side,kind);if(!mask)return null;
 const shape=maskGeometry(mask,box[2]/box[3]);
 if(!shape||shape.count<70||shape.peak<3||shape.center.some(v=>v<.18||v>.82)||shape.elongation>2.8)return mirrorSurface(pixels,side,kind,box,now);
 const condition=visibleSurface(pixels,side,side,kind,mask);
 if(condition.state!=='observed'||condition.parts[0]+condition.parts[2]<.75)return mirrorSurface(pixels,side,kind,box,now);
 return {surface:{box:box.slice(),observedAnchor:shape.anchor.slice(),fitTime:now},condition};
}
