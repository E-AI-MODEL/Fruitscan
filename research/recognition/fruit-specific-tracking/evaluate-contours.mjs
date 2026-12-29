import fs from 'node:fs'; import crypto from 'node:crypto';
import {surfaceMask} from '../../../src/engine.js';
import {registerBanana,registerSurface,stabilizeObservedFit} from '../../../src/registration.js';
import {checkSurfaceContinuity,hasObservableContrast} from '../../../src/surface-continuity.mjs';
import {seedMotion,transportMotion} from '../../../src/motion-registration.mjs';
import {maskGeometry} from '../../../src/xray.js';
import {roiFromLogits} from '../../../src/roi-adapter.mjs';
import {resolve} from 'node:path'; import {pathToFileURL} from 'node:url';
const env=process.env;for(const k of ['EAI_PEARRGB_FIXTURE','EAI_OI_FIXTURE','EAI_ROI_MODEL','EAI_ORT_WASM_MODULE'])if(!env[k])throw Error('Missing '+k);
const ort=await import(pathToFileURL(resolve(env.EAI_ORT_WASM_MODULE)));ort.env.wasm.numThreads=1;
const N=160,sha=b=>crypto.createHash('sha256').update(b).digest('hex'),avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,round=n=>n===null?null:Math.round(n*1e6)/1e6;
const modelBytes=fs.readFileSync(env.EAI_ROI_MODEL);if(sha(modelBytes)!=='f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72')throw Error('wrong model');const model=await ort.InferenceSession.create(modelBytes,{executionProviders:['wasm']});
const decode=s=>new Uint8Array(Buffer.from(s,'base64'));
function input(rgba){const x=new Float32Array(N*N*3),mean=[.485,.456,.406],sd=[.229,.224,.225];for(let c=0;c<3;c++)for(let i=0;i<N*N;i++)x[c*N*N+i]=(rgba[4*i+c]/255-mean[c])/sd[c];return x;}
const predict=async b=>roiFromLogits((await model.run({rgb:new ort.Tensor('float32',input(b),[1,3,N,N])})).logits.data,N,N);
const msk=b=>({width:N,height:N,mask:b});
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function fit(mask,r){if(!mask)return null;const ratio=(r.box[2]-r.box[0])/(r.box[3]-r.box[1]);const shape=maskGeometry(mask,ratio,[0,0,1,1],r.class==='banana'?42:18);return r.class==='banana'?registerBanana(mask,shape,ratio):registerSurface(mask,shape,ratio,r.class);}
const ppoints=g=>g.kind==='radial'?g.boundary:[...g.points.map(x=>x.left),...g.points.map(x=>x.right).reverse()];
function polygonMask(g){if(!g?.valid)return new Uint8Array(N*N);const poly=ppoints(g),out=new Uint8Array(N*N);for(let y=0;y<N;y++){let yy=(y+.5)/N,xs=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>yy)!==(b[1]>yy))xs.push((b[0]-a[0])*(yy-a[1])/(b[1]-a[1])+a[0]);}xs.sort((a,b)=>a-b);for(let q=0;q<xs.length-1;q+=2){for(let x=Math.max(0,Math.ceil(xs[q]*N-.5));x<Math.min(N,Math.ceil(xs[q+1]*N-.5));x++)out[y*N+x]=1;}}return out;}
function miou(g,truth){const mask=polygonMask(g);let a=0,b=0;for(let i=0;i<mask.length;i++){a+=!!mask[i]&&!!truth[i];b+=!!mask[i]||!!truth[i];}return b?a/b:0;}
const pointInside=(m,p)=>{let x=Math.floor(p[0]*N),y=Math.floor(p[1]*N);return x>=0&&y>=0&&x<N&&y<N&&!!m.mask[y*N+x]};
let datasets=[{kind:'PEAR real consecutive actual detector crops',path:env.EAI_PEARRGB_FIXTURE,sha:'c0b73bedb899d759f2be7c44d4fd1e123743416b6f2942b9c50dfb82bdb15758'},{kind:'Open Images annotated actual images, synthetic positive transforms',path:env.EAI_OI_FIXTURE,sha:'ae196f026049ce8a7d15a041bf0976aa34895494481c48c9e6b4a1b0bd518dfc'}];let cases=[];
for(const ds of datasets){
 const raw=fs.readFileSync(ds.path);if(sha(raw)!==ds.sha)throw Error('input hash changed');const data=JSON.parse(raw);
 for(const r of data){
  const a=decode(r.a_rgba),b=decode(r.b_rgba),truth=decode(r.current_gt),oldROI=await predict(a),newROI=await predict(b);
  for(const [mode,old,newMask] of [['production-colour',surfaceMask(a,N,N,r.class),surfaceMask(b,N,N,r.class)],['research-ROI',oldROI,newROI]]){
   const prev=fit(old,r),cur=fit(newMask,r),w=r.box[2]-r.box[0],h=r.box[3]-r.box[1],box=[0,0,w,h];
   const continuity=(mode==='production-colour'?!!old:prev?.valid)&&cur?.valid?checkSurfaceContinuity(a,old,b,newMask):null;const noContrast=mode==='research-ROI'&&cur?.valid&&!hasObservableContrast(b,newMask);let candidate=continuity?.lost||noContrast?null:cur,recovered=false,attempted=false,reason=null;
   if(cur?.valid&&prev?.valid&&!continuity?.lost&&!noContrast)candidate=stabilizeObservedFit(cur,prev,newMask,120,box,0,box);
   if(mode==='production-colour'&&!cur?.valid&&prev?.valid){const s=seedMotion(a,old);if(s){attempted=true;const moved=transportMotion(s,b);reason=moved.reason||null;if(moved.valid){const reg=fit(moved.mask,r);if(reg?.valid){candidate=reg;recovered=true;}}}}
   cases.push({dataset:ds.kind,mode,kind:r.class,test_kind:r.test_kind||'positive',transform:r.test_kind?r.b:'actual',currentValid:!!cur?.valid,candidateValid:!!candidate?.valid,rawIoU:miou(cur,truth),candidateIoU:miou(candidate,truth),stabilized:!!candidate?.stabilized,continuity,noContrast:!!noContrast,recovered,attempted,reason,observedMaskIoUGain:candidate?.stabilized?candidate.observedMaskIoU-candidate.rawMaskIoU:null});
  }
 }
 console.log('completed',ds.kind,data.length);
}
function summary(rows){
 const common=rows.filter(r=>r.currentValid&&r.candidateValid);
 const onlyNew=rows.filter(r=>!r.currentValid&&r.candidateValid);
 return {cases:rows.length,currentValid:rows.filter(r=>r.currentValid).length,candidateValid:rows.filter(r=>r.candidateValid).length,common:common.length,rawIoU:round(avg(rows.map(r=>r.rawIoU))),candidateIoU:round(avg(rows.map(r=>r.candidateIoU))),continuityRejected:rows.filter(r=>r.continuity?.lost).length,noContrastRejected:rows.filter(r=>r.noContrast).length,commonRawIoU:round(avg(common.map(r=>r.rawIoU))),commonCandidateIoU:round(avg(common.map(r=>r.candidateIoU))),recoveredIoU:round(avg(onlyNew.map(r=>r.candidateIoU))),stabilized:rows.filter(r=>r.stabilized).length,recovered:rows.filter(r=>r.recovered).length,motionAttempts:rows.filter(r=>r.attempted).length,meanObservedMaskGain:round(avg(rows.filter(r=>r.stabilized).map(r=>r.observedMaskIoUGain)))};
}
const results={};for(const ds of datasets){results[ds.kind]={};for(const mode of ['production-colour','research-ROI']){results[ds.kind][mode]={};for(const kind of ['positive','negative']){const rows=cases.filter(r=>r.dataset===ds.kind&&r.mode===mode&&r.test_kind===kind);if(rows.length)results[ds.kind][mode][kind]=summary(rows);}}}
const report={method:'Development diagnostic: same pinned real PEAR consecutive detector crops and synthetic transformations of real annotated Open Images as prior calculations; given true class/crop. Current versus stabilized fit; motion fallback only when direct colour fit fails. No new identity or live-phone claim. Coverage and common-fit IoU separated. Detector-snapshot appearance descriptor gate is not reproduced by fixed-crop fixtures. Negative transform cases are synthetic occlusion/replacements, not independent samples.',sourcePins:{fruit:'6870ca2835dadad83252359f9c8007970743498c',roi:sha(modelBytes),input:datasets.map(x=>({kind:x.kind,sha:x.sha}))},results,cases};fs.writeFileSync(env.EAI_CONTOUR_REPORT||'contour-report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(results,null,2));
