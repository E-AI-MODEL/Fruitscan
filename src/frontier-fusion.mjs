// Candidate admission for a future worker-based contour pipeline. The released
// camera path is not changed. All masks are observed-current-pixel hypotheses.
import {maskAgreement} from './temporal-contour.mjs';
import {hasObservableContrast} from './surface-continuity.mjs';
import {seedMotion,transportMotion} from './motion-registration.mjs';
export function boundaryEvidence(pixels,mask){
 const w=mask?.width,h=mask?.height;if(!w||!h||pixels?.length!==4*w*h||mask.mask?.length!==w*h)return null;
 const strengths=[];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(!mask.mask[i])continue;let best=0,n=0;for(const j of [i-1,i+1,i-w,i+w])if(!mask.mask[j]){n++;const k=i*4,l=j*4;best=Math.max(best,(Math.abs(pixels[k]-pixels[l])+Math.abs(pixels[k+1]-pixels[l+1])+Math.abs(pixels[k+2]-pixels[l+2]))/3);}if(n)strengths.push(best);}
 if(strengths.length<40)return null;strengths.sort((a,b)=>a-b);return {median:strengths[Math.floor(strengths.length*.5)],p25:strengths[Math.floor(strengths.length*.25)],strongFraction:strengths.filter(x=>x>=12).length/strengths.length,count:strengths.length};
}
export function chooseObservedCandidate({pixels,previousPixels,baselineMask,candidateMask,previousDirectMask,baselineFit,candidateFit,priorIdentityRejected=false,candidateIdentityRejected=false}){
 const fallback={fit:baselineFit?.valid?baselineFit:null,mask:baselineFit?.valid?baselineMask:null,origin:'baseline',reason:'baseline-preserved'};
 if(priorIdentityRejected)return {fit:null,mask:null,origin:null,reason:'identity-rejected'};
 if(!candidateFit?.valid||candidateIdentityRejected||!candidateMask||!hasObservableContrast(pixels,candidateMask))return fallback;
 if(baselineFit?.valid&&baselineMask){
  const agreement=maskAgreement(baselineMask,candidateMask),old=boundaryEvidence(pixels,baselineMask),next=boundaryEvidence(pixels,candidateMask);
  if(agreement<.70||!old||!next||next.median+1<old.median*.85||next.strongFraction+.05<old.strongFraction*.85)return {...fallback,reason:'insufficient-agreement-or-edge-support',agreement};
  return {fit:candidateFit,mask:candidateMask,origin:'learned-current-consensus',reason:'coherent-observed-boundary',agreement};
 }
 // An improvement in coverage is allowed only with independent distributed
 // motion evidence, not merely a plausible learned mask in an old detection box.
 if(!previousPixels||!previousDirectMask)return {...fallback,reason:'missing-direct-seed'};
 const seed=seedMotion(previousPixels,previousDirectMask),motion=seed&&transportMotion(seed,pixels);
 if(!motion?.valid)return {...fallback,reason:'motion-unverified'};
 const agreement=maskAgreement(motion.mask,candidateMask),edge=boundaryEvidence(pixels,candidateMask);
 if(agreement<.72||!edge||edge.strongFraction<.12)return {...fallback,reason:'current-recovery-unverified',agreement};
 return {fit:candidateFit,mask:candidateMask,origin:'learned-current-recovery',reason:'current-boundary-and-observed-motion',agreement};
}
