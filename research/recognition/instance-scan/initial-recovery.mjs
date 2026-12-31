// Test initial registration of a real high-confidence detector hypothesis.
// No extrapolation across time or recovered identities: two current-pixel
// graph cuts must agree, with independent seeds and real boundary support.
import {adaptiveContour} from '../../../src/adaptive-contour.mjs';
import {surfaceMask} from '../../../src/engine.js';
import {maskAgreement} from '../../../src/temporal-contour.mjs';
import {boundaryEvidence} from '../../../src/frontier-fusion.mjs';
import {maskGeometry} from '../../../src/xray.js';
import {registerBanana,registerSurface} from '../../../src/registration.js';
export function recoverInitial(pixels,kind,ratio,score){
 if(score<.70||!Number.isFinite(score)||!Number.isFinite(ratio)||ratio<=0||pixels?.length!==160*160*4)return null;
 const colour=surfaceMask(pixels,160,160,kind);if(!colour)return null;
 const seeded=adaptiveContour(pixels,160,160,colour),unseeded=adaptiveContour(pixels,160,160,null);
 if(!seeded.surface||!unseeded.surface)return null;
 const agreement=maskAgreement(seeded.surface,unseeded.surface),edge=boundaryEvidence(pixels,seeded.surface);
 if(agreement<.82||!edge||edge.strongFraction<.25||edge.median<8)return null;
 const register=surface=>{const shape=maskGeometry(surface,ratio,[0,0,1,1],kind==='banana'?42:18);return kind==='banana'?registerBanana(surface,shape,ratio):registerSurface(surface,shape,ratio,kind)};
 const registration=register(seeded.surface),other=register(unseeded.surface);
 if(!registration?.valid||!other?.valid)return null;
 return {registration,mask:seeded.surface,agreement,edge};
}
