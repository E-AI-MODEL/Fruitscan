import fs from 'node:fs';import crypto from 'node:crypto';import * as ort from 'onnxruntime-web/wasm';
import {describeCrop,judgeInstance} from './verifier.mjs';
import {roiFromLogits} from '../../fruitscan-contour-integration/src/roi-adapter.mjs';import {maskGeometry} from '../../fruitscan-contour-integration/src/xray.js';import {registerBanana,registerSurface} from '../../fruitscan-contour-integration/src/registration.js';
function checked(p,hash){const b=fs.readFileSync(p);if(crypto.createHash('sha256').update(b).digest('hex')!==hash)throw Error('wrong weights');return b}
ort.env.wasm.numThreads=1;
const joint=await ort.InferenceSession.create(checked('../joint-private.onnx','ee692ec7d5d628a50999da996a5f28d60bc8b4b1048df54b9c26568fa8bc5db1'),{executionProviders:['wasm']});
const roi=await ort.InferenceSession.create(checked('prior/roi.onnx','f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72'),{executionProviders:['wasm']});
const prior=await ort.InferenceSession.create(checked('prior/fast-identity.onnx','4786c8032c3e7c198b5be372313db4dda59bd5f2cd2519a91868e5088e543166'),{executionProviders:['wasm']});
const names=['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin'],target=new Set(['apple','banana','orange','carrot']);
const baseV2=JSON.parse(fs.readFileSync('private-heads-v2.json')),v2={...baseV2.variants[baseV2.chosen],descriptor:baseV2.chosen,fitnessDescriptor:baseV2.chosen},v3=JSON.parse(fs.readFileSync('private-heads-v3.json')),v4=JSON.parse(fs.readFileSync('private-heads-v4.json'));
const rows=JSON.parse(fs.readFileSync('test-crops.json')),rgb=Object.fromEntries([64,160,256].map(n=>[n,fs.readFileSync('test-'+n+'.rgb')])),sources=new Map(JSON.parse(fs.readFileSync('receipts.json')).filter(r=>r.status==='ok').map(r=>[r.id,r]));
function softmax(logits,names){const m=Math.max(...logits),ex=Array.from(logits,z=>Math.exp(z-m)),s=ex.reduce((a,b)=>a+b),rank=ex.map((p,i)=>({kind:names[i],score:p/s})).sort((a,b)=>b.score-a.score);return {kind:rank[0].kind,score:rank[0].score,margin:rank[0].score-rank[1].score};}
function priorResize(raw){const S=160,N=128,x=new Float32Array(3*N*N);for(let y=0;y<N;y++)for(let u=0;u<N;u++){let xx=(u+.5)*S/N-.5,yy=(y+.5)*S/N-.5,a=Math.floor(xx),b=Math.floor(yy),fx=xx-a,fy=yy-b;for(let c=0;c<3;c++){let p=(v,w)=>raw[3*(Math.max(0,Math.min(S-1,w))*S+Math.max(0,Math.min(S-1,v)))+c]/255;x[c*N*N+y*N+u]=(1-fy)*((1-fx)*p(a,b)+fx*p(a+1,b))+fy*((1-fx)*p(a,b+1)+fx*p(a+1,b+1));}}return x}
function tensor(raw,n,normalize=false){const x=new Float32Array(3*n*n),mean=[.485,.456,.406],std=[.229,.224,.225];for(let c=0;c<3;c++)for(let i=0;i<n*n;i++)x[c*n*n+i]=normalize?(raw[3*i+c]/255-mean[c])/std[c]:raw[3*i+c]/255;return new ort.Tensor('float32',x,[1,3,n,n]);}
function policy(h,desc,p,raw){return judgeInstance(desc,p,h)}
function fit(m,r,k,score){const S=160;if(!m||!target.has(k))return {registered:false,polygon:[],reason:'invalid-roi-or-class'};const [w,h]=sources.get(r.id).input_size;const shape=maskGeometry(m,r.aspect,[0,0,1,1],k==='banana'?42:18),fit=k==='banana'?registerBanana(m,shape,r.aspect):registerSurface(m,shape,r.aspect,k);const [x0,y0,x1,y1]=r.crop,polygon=fit?.valid?(fit.kind==='radial'?fit.boundary:[...fit.points.map(p=>p.left),...fit.points.map(p=>p.right).reverse()]).map(([a,b])=>[(x0+a*(x1-x0))/w,(y0+b*(y1-y0))/h]):[];
 let minX=S,minY=S,maxX=0,maxY=0;for(let i=0;i<S*S;i++)if(m.mask[i]){minX=Math.min(minX,i%S);maxX=Math.max(maxX,i%S);minY=Math.min(minY,Math.floor(i/S));maxY=Math.max(maxY,Math.floor(i/S))}
 const bbox=[x0+minX/S*(x1-x0),y0+minY/S*(y1-y0),(maxX-minX+1)/S*(x1-x0),(maxY-minY+1)/S*(y1-y0)];return{class:k,score,bbox,registered:!!fit?.valid,polygon,reason:fit?.reason??null,name:r.name};
}
const results=[];
for(let i=0;i<rows.length;i++){
 const r=rows[i],take=n=>rgb[n].subarray(i*3*n*n,(i+1)*3*n*n);let t=performance.now();
 const p=(await prior.run({rgb:new ort.Tensor('float32',priorResize(take(160)),[1,3,128,128]),aspect:new ort.Tensor('float32',Float32Array.from([r.aspect]),[1,1])})).logits.data,priorMs=performance.now()-t,identity=softmax(p,names);t=performance.now();
 const z=(await joint.run({rgb:tensor(take(256),256)})).predictions.data,jointMs=performance.now()-t;t=performance.now();const desc=describeCrop(z,take(64),r.aspect),a=policy(v2,desc,p,identity),b=policy(v3,desc,p,identity),c=policy(v4,desc,p,identity),headMs=performance.now()-t;t=performance.now();
 const mr=(await roi.run({rgb:tensor(take(160),160,true)})).logits.data,m=roiFromLogits(mr,160,160),roiMs=performance.now()-t;
 const baseAccepted=target.has(identity.kind)&&identity.score>=.9&&identity.margin>=.05;
 const direct={identity,acceptedName:baseAccepted,acceptedWhole:baseAccepted,fit:baseAccepted?fit(m,r,identity.kind,identity.score):null};
 const ev=r.proposal.evidence,consensus=baseAccepted&&ev&&ev.kind===identity.kind&&ev.semanticScore>=.60&&ev.semanticMargin>=.05&&ev.wholeScore>=.65;
 const oldConsensus={...direct,acceptedWhole:!!consensus,fit:consensus?direct.fit:null};
 for(const x of [a,b,c])x.fit=x.acceptedWhole?fit(m,r,x.identity.kind,x.identity.score):null;
 results.push({name:r.name,id:r.id,bbox:r.bbox,label:r.label,best_iou:r.best_iou,mask:r.mask,direct,oldConsensus,v2:a,v3:b,v4:c,priorMs,jointMs,headMs,roiMs});
 if(i%40===0)console.log(i,rows.length);
}
fs.writeFileSync('test-verifier-predictions.json',JSON.stringify({results},null,2));await Promise.all([roi.release(),joint.release(),prior.release()]);console.log('finished',results.length);
