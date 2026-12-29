import fs from 'node:fs'; import crypto from 'node:crypto';
import {surfaceMask} from '../../../src/engine.js';import {refineObservedContour} from '../../../src/adaptive-observation.mjs';import {maskGeometry} from '../../../src/xray.js';import {registerBanana,registerSurface,stabilizeObservedFit} from '../../../src/registration.js';import {checkSurfaceContinuity} from '../../../src/surface-continuity.mjs';import {appearanceSignature,appearanceDistance} from '../../../src/identity-tracking.mjs';import {seedMotion,transportMotion} from '../../../src/motion-registration.mjs';
const N=160,sha=b=>crypto.createHash('sha256').update(b).digest('hex'),decode=x=>new Uint8Array(Buffer.from(x,'base64')),avg=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length);
function fit(m,r){if(!m)return null;let ratio=(r.box[2]-r.box[0])/(r.box[3]-r.box[1]),s=maskGeometry(m,ratio,[0,0,1,1],r.class==='banana'?42:18);return r.class==='banana'?registerBanana(m,s,ratio):registerSurface(m,s,ratio,r.class);}
function polygonMask(g){if(!g?.valid)return new Uint8Array(N*N);const poly=g.kind==='radial'?g.boundary:[...g.points.map(x=>x.left),...g.points.map(x=>x.right).reverse()],out=new Uint8Array(N*N);for(let y=0;y<N;y++){let yy=(y+.5)/N,xs=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0]);}xs.sort((a,b)=>a-b);for(let q=0;q<xs.length-1;q+=2){for(let x=Math.max(0,Math.ceil(xs[q]*N-.5));x<Math.min(N,Math.ceil(xs[q+1]*N-.5));x++)out[y*N+x]=1;}}return out;}
function iou(g,truth){const mask=polygonMask(g);let a=0,b=0;for(let i=0;i<mask.length;i++){a+=!!mask[i]&&!!truth[i];b+=!!mask[i]||!!truth[i];}return b?a/b:0;}
function maskIou(m,n){if(!m||!n)return 0;let a=0,b=0;for(let i=0;i<m.mask.length;i++){a+=!!m.mask[i]&&!!n.mask[i];b+=!!m.mask[i]||!!n.mask[i];}return a/(b||1);}
function direct(a,b,am,bm,r){let ap=fit(am,r),bp=fit(bm,r);const loss=!!am&&!!bm&&bp?.valid&&checkSurfaceContinuity(a,am,b,bm).lost;let reject=loss||bp?.valid&&appearanceDistance(appearanceSignature(a,N,N,am),appearanceSignature(b,N,N,bm))>.65;let c=reject?null:bp,origin=bp?.valid&&!reject?'direct':null;if(!reject&&bp?.valid&&ap?.valid){const box=[0,0,r.box[2]-r.box[0],r.box[3]-r.box[1]];c=stabilizeObservedFit(bp,ap,bm,120,box,0,box);}if(!bp?.valid&&ap?.valid){let s=seedMotion(a,am);if(s){let q=transportMotion(s,b);if(q.valid){let f=fit(q.mask,r);if(f?.valid){c=f;origin='motion';}}}}return {fit:c,origin,rejected:!!reject};}

const inputs=process.argv.slice(2);if(inputs.length!==2)throw Error('real detector-pair and synthetic comparison inputs required');
const cases=[],sourcePins=[];
for(const [i,p] of inputs.entries()){
 const bytes=fs.readFileSync(p),rows=JSON.parse(bytes),dataset=i===0?'real-consecutive-detector-crops':'synthetic-transforms';sourcePins.push({dataset,sha256:sha(bytes),cases:rows.length});
 for(const r of rows){
  const a=decode(r.a_rgba),b=decode(r.b_rgba),truth=decode(r.current_gt),am=surfaceMask(a,N,N,r.class),bm=surfaceMask(b,N,N,r.class);
  const base=direct(a,b,am,bm,r);
  const ratio=(r.box[2]-r.box[0])/(r.box[3]-r.box[1]);
  // This matches the shipping candidate contract: never invoke the worker for
  // a missing direct fit, a rejected identity or a transported baseline.
  const offered=base.origin==='direct'&&base.fit?.valid&&!base.rejected&&!!bm;
  const candidate=offered?refineObservedContour({pixels:b,mask:bm,fit:base.fit,ratio,kind:r.class,signature:appearanceSignature(a,N,N,am),width:N,height:N}):{reason:'baseline-not-eligible'};
  const accepted=!!candidate.mask&&!!candidate.registration?.valid;
  const final=accepted?candidate.registration:base.fit;
  cases.push({dataset,case_id:sha(Buffer.from(JSON.stringify([r.scene,r.instance??'',r.a,r.b]))).slice(0,16),class:r.class,test_kind:r.test_kind||'positive',baseline_valid:!!base.fit?.valid,adaptive_valid:!!final?.valid,offered,accepted,baseline_iou:iou(base.fit,truth),adaptive_iou:iou(final,truth),ms:candidate.ms??null,reason:candidate.reason});
 }
}
const summary={};for(const dataset of [...new Set(cases.map(x=>x.dataset))]){summary[dataset]={};for(const kind of ['positive','negative']){const a=cases.filter(x=>x.dataset===dataset&&x.test_kind===kind);if(!a.length)continue;const ms=a.filter(x=>x.offered).map(x=>x.ms).sort((a,b)=>a-b);summary[dataset][kind]={cases:a.length,offered:a.filter(x=>x.offered).length,accepted:a.filter(x=>x.accepted).length,baseline_valid:a.filter(x=>x.baseline_valid).length,adaptive_valid:a.filter(x=>x.adaptive_valid).length,baseline_iou_all:avg(a.map(x=>x.baseline_iou)),adaptive_iou_all:avg(a.map(x=>x.adaptive_iou)),baseline_incorrect_continuations:kind==='negative'?a.filter(x=>x.baseline_valid).length:0,adaptive_incorrect_continuations:kind==='negative'?a.filter(x=>x.adaptive_valid).length:0,worker_compute_median_ms:ms.length?ms[Math.floor(ms.length*.5)]:null,worker_compute_p95_ms:ms.length?ms[Math.floor((ms.length-1)*.95)]:null};}}
const out=process.env.EAI_ADAPTIVE_REPORT||'/tmp/adaptive-observed-report.json';
fs.writeFileSync(out,JSON.stringify({method:'Known-class, fixed-crop exact current-frame diagnostic, shared pure worker calculation; existing colour continuity/motion unchanged; included cases are old diagnostics, not independent samples or browser/phone latency. No new candidates from lost identity or invalid baseline.',sourcePins,summary,cases},null,2));
console.log(JSON.stringify(summary,null,2));
