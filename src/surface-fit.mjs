// The observed surface of one item and the overlay's place on it, from pixels alone: no page, no canvas.
// Used by the page itself and by surface-worker.js alike, so both give the same answer.
import {surfaceMask,visibleSurface} from './engine.js';
import {appearanceSignature,appearanceDistance} from './identity-tracking.mjs';
import {checkSurfaceContinuity} from './surface-continuity.mjs';
import {seedMotion,transportMotion} from './motion-registration.mjs';
import {stabilizeObservedFit} from './registration.js';
import {fitMask} from './ribbon.mjs';
import {registerInstance,surfaceBox,SURFACE_RULE} from './instance-surface.mjs';
// item: {class,bbox,signature,manual,neighbours}. box: the source rectangle `pixels` came from.
// previous: an earlier result, or null. crop(box): pixels of another rectangle of the same picture.
// Returns {lost:true} when the item was replaced or is mostly covered.
export function fitItem({pixels,side,box,item:t,key,mode,previous,fitTime,width,height,observedFrame,crop,outline}){
 // With the outline model its answer decides, also when that is that there is no sure surface: null.
 const learned=outline!==undefined,own=learned?'outline':'colour',makeFit=mask=>fitMask(mask,box,t.class,{bend:learned});
 let mask=learned?outline:surfaceMask(pixels,side,side,t.class),{shape,registration}=makeFit(mask),origin=own,seed=null;const oldSeed=previous?.motionSeed;
 // An observed replacement or gross visibility loss invalidates the current
 // detector observation until a fresh recognition can assign a new track.
 const signature=mask&&appearanceSignature(pixels,side,side,mask),appearance=appearanceDistance(t.signature,signature);
 const continuity=previous?.identityKey===key&&fitTime-previous.fitTime<=200&&previous.origin===own&&previous.mask&&mask?checkSurfaceContinuity(previous.pixels,previous.mask,pixels,mask):null;
 if((mode==='live'||mode==='paused')&&!t.manual&&registration?.valid&&(continuity?.lost||appearance!==null&&appearance>.65))return {lost:true};
 // Between detections: prefer the actual current fit; only recover a missing fit
 // from a recent direct mask with observed, distributed pixel correspondences.
 // Do not seed from a transported result or a differently observed detector box.
 if(registration?.valid){
  if(previous?.registration?.valid&&previous.origin===own)registration=stabilizeObservedFit(registration,previous.registration,mask,fitTime,box,previous.fitTime,previous.box);
  if(mode==='live'&&!t.manual){const direct=seedMotion(pixels,mask);if(direct)seed={key,at:fitTime,direct};}
 }else if(mode==='live'&&!t.manual&&oldSeed?.key===key&&fitTime-oldSeed.at<=200){
  const moved=transportMotion(oldSeed.direct,pixels);
  if(moved.valid){const fit=makeFit(moved.mask);if(fit.registration?.valid){mask=moved.mask;shape=fit.shape;registration=fit.registration;origin=own+'-motion';seed=oldSeed;}}
 }
 if(!learned&&t.neighbours&&!registration?.valid){
  const fit=registerInstance({side,bbox:t.bbox,kind:t.class,width,height,neighbours:t.neighbours,crop});
  if(fit.valid)return {pixels:fit.pixels,mask:fit.mask,side,box:fit.box,shape:fit.shape,registration:fit.registration,fitTime,origin:fit.origin,motionSeed:null,identityKey:key,observedFrame};
 }
 return {pixels,mask,side,box,shape,registration,fitTime,origin,motionSeed:seed,identityKey:key,observedFrame};
}
// The second rectangle registerInstance can ask for, known beforehand.
export const wideBox=(bbox,width,height)=>surfaceBox(bbox,width,height,SURFACE_RULE.context);
// Colours need a surface that was told apart from what is around it. By colour alone only the shape shows that;
// the outline model says so itself, and then a shape that does not allow an overlay is no reason to hide them.
export const measured=surf=>!!surf?.mask&&(!!surf.registration?.valid||surf.origin==='outline');
export function surfaceCondition(surf,kind){return !measured(surf)?{state:'unknown',reason:'oppervlak niet betrouwbaar herkenbaar'}:visibleSurface(surf.pixels,surf.side,surf.side,kind,surf.mask);}
