import {adaptiveContour} from './adaptive-contour.mjs';
import {chooseObservedCandidate} from './frontier-fusion.mjs';
import {maskGeometry} from './xray.js';
import {registerBanana,registerSurface} from './registration.js';
import {appearanceSignature,appearanceDistance} from './identity-tracking.mjs';

// This is a refinement of a valid current baseline, never a new detector or
// a missing-registration recovery. The existing identity/geometry path wins.
export function refineObservedContour({pixels,mask,fit,ratio,kind,signature,width=160,height=160}){
 const started=performance.now(),finish=(reason,extra={})=>({reason,ms:performance.now()-started,...extra});
 if(!fit?.valid||!mask||!(ratio>0)||pixels?.length!==4*width*height)return finish('baseline-required');
 const candidate=adaptiveContour(pixels,width,height,mask);
 if(!candidate.surface)return finish(candidate.reason);
 const next=candidate.surface,shape=maskGeometry(next,ratio,[0,0,1,1],kind==='banana'?42:18);
 const registration=kind==='banana'?registerBanana(next,shape,ratio):registerSurface(next,shape,ratio,kind);
 const distance=appearanceDistance(signature,appearanceSignature(pixels,width,height,next));
 const decision=chooseObservedCandidate({pixels,baselineMask:mask,baselineFit:fit,candidateMask:next,candidateFit:registration,candidateIdentityRejected:distance!==null&&distance>.65});
 if(decision.origin!=='learned-current-consensus')return finish(decision.reason,{agreement:decision.agreement??null});
 // No newly inferred identity or hidden content and no propagation.
 return finish(decision.reason,{mask:next,shape,registration,agreement:decision.agreement});
}
