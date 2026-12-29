// EAI bounded temporal contour memory. Past frames only propose current-frame
// hypotheses; a visible mask is always re-derived from the current pixels.
// This is an experimental recovery branch, not an identity detector.
import {seedMotion,transportMotion} from './motion-registration.mjs';
import {adaptiveContour} from './adaptive-contour.mjs';
import {hasObservableContrast} from './surface-continuity.mjs';
export function maskAgreement(a,b){if(!a||!b||a.width!==b.width||a.height!==b.height||a.mask?.length!==b.mask?.length)return 0;let hit=0,union=0;for(let i=0;i<a.mask.length;i++){hit+=!!a.mask[i]&&!!b.mask[i];union+=!!a.mask[i]||!!b.mask[i];}return hit/(union||1);}
export class TemporalContourMemory{
 constructor({maxAgeMs=200,maxSeeds=2,minAgreement=.72,minConsensus=.78,seed=seedMotion,transport=transportMotion,cut=adaptiveContour}={}){if(maxSeeds!==2||maxAgeMs<=0||maxAgeMs>250)throw TypeError('bounded two-seed memory required');Object.assign(this,{maxAgeMs,maxSeeds,minAgreement,minConsensus,seed,transport,cut});this.clear();}
 clear(){this.key=null;this.seeds=[];this.last=null;}
 observeDirect({key,pixels,surface,at,origin='direct'}){
  if(typeof key!=='string'||!key||!Number.isFinite(at)||origin!=='direct')return false;
  if(key!==this.key){this.clear();this.key=key;}
  if(this.last!==null&&at<=this.last)return false;this.last=at;
  const seed=this.seed(pixels,surface);if(!seed)return false;
  this.seeds.unshift({at,seed});this.seeds=this.seeds.filter(x=>at-x.at<=this.maxAgeMs).slice(0,this.maxSeeds);return true;
 }
 recover({key,pixels,at,rejectIdentity=false}){
  const started=performance.now(),fail=(reason,diagnostic={})=>({surface:null,reason,ms:performance.now()-started,...diagnostic});
  if(rejectIdentity){this.clear();return fail('identity-rejected');}
  if(typeof key!=='string'||key!==this.key||!Number.isFinite(at)||this.last===null||at<this.last){this.clear();return fail('snapshot-mismatch');}
  this.seeds=this.seeds.filter(x=>at-x.at<=this.maxAgeMs);if(!this.seeds.length)return fail('no-recent-direct-observation');
  const motions=[];for(const x of this.seeds){const m=this.transport(x.seed,pixels);if(m.valid&&m.mask&&hasObservableContrast(pixels,m.mask))motions.push({m,at:x.at});}
  if(!motions.length)return fail('no-observed-motion');
  if(motions.length===2&&maskAgreement(motions[0].m.mask,motions[1].m.mask)<this.minConsensus){return fail('disagreeing-keyframes',{seeds:motions.length});}
  // Use the most recent corroborated motion as a spatial proposal. Always fit
  // the new RGB pixels; the old mask is not handed directly to the renderer.
  const q=motions[0],c=this.cut(pixels,q.m.mask.width,q.m.mask.height,q.m.mask),agreement=maskAgreement(c.surface,q.m.mask);
  if(!c.surface||agreement<this.minAgreement||!hasObservableContrast(pixels,c.surface))return fail('current-boundary-not-supported',{agreement,seeds:motions.length});
  if(motions.length===2&&maskAgreement(c.surface,motions[1].m.mask)<this.minConsensus)return fail('current-cut-disagrees-with-memory',{agreement,seeds:motions.length});
  return {surface:c.surface,reason:'current-frame-recovered',ms:performance.now()-started,seeds:motions.length,agreement,ageMs:at-q.at,origin:'recovered-current-cut'};
 }
}
