import {surfaceMask,visibleSurface} from './engine.js';
import {maskGeometry} from './xray.js';
import {registerBanana,registerSurface} from './registration.js';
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
 const aspect=box[2]/box[3],shape=maskGeometry(mask,aspect,[0,0,1,1],kind==='banana'?42:18),registration=kind==='banana'?registerBanana(mask,shape,aspect):registerSurface(mask,shape,aspect,kind);
 if(!registration?.valid)return null;
 return {surface:{box,registration,fitTime:now},condition:visibleSurface(pixels,side,side,kind,mask)};
}
