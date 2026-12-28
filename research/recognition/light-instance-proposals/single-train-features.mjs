import fs from 'node:fs';import crypto from 'node:crypto';import * as ort from '/tmp/eai-ownseg/browser/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';import {roiFromLogits} from '/tmp/eai-motion-tracking/src/roi-adapter.mjs';
const R=process.env.EAI_IDENTITY_DIR||'/tmp/eai-identity-vnext',name=process.argv[2]||'train',cached=0;ort.env.wasm.numThreads=1;
function checked(p,hash){let b=fs.readFileSync(p);if(crypto.createHash('sha256').update(b).digest('hex')!==hash)throw Error('wrong model '+p);return b}
const clip=await ort.InferenceSession.create(checked('/tmp/eai-recognition-broad/vision_model_quantized.onnx','583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'),{executionProviders:['wasm']});
const mobile=await ort.InferenceSession.create(checked('/tmp/3dscan-automatic/mobile-features.onnx','671b895a158d226a648091b733152fb13c61214657405ed2fe046e7609447c56'),{executionProviders:['wasm']});
const roi=await ort.InferenceSession.create(checked('/tmp/eai-ownseg/browser/roi.onnx','f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72'),{executionProviders:['wasm']});
const rs=JSON.parse(fs.readFileSync(R+'/'+name+'-meta.json')),raw224=fs.readFileSync(R+'/'+name+'-224.rgb'),raw160=fs.readFileSync(R+'/'+name+'-160.rgb');
if(raw224.length!==rs.length*224*224*3||raw160.length!==rs.length*160*160*3)throw Error('invalid raw data size');
const CM=[.48145466,.4578275,.40821073],CS=[.26862954,.26130258,.27577711],RM=[.485,.456,.406],RS=[.229,.224,.225];const norm=a=>{let s=0;for(let x of a)s+=x*x;s=Math.sqrt(s)||1;return Float32Array.from(a,x=>x/s)};
function input(images,n,mean,sd){const size=n*n,arr=new Float32Array(images.length*3*size);for(let b=0;b<images.length;b++)for(let c=0;c<3;c++)for(let i=0;i<size;i++)arr[(b*3+c)*size+i]=(images[b][i*3+c]/255-mean[c])/sd[c];return new ort.Tensor('float32',arr,[images.length,3,n,n]);}
function geometry(rgb,m,aspect){let out=new Float32Array(39);if(!m)return out;const N=160;let k=0,sx=0,sy=0,xx=0,yy=0,xy=0,minX=N,minY=N,maxX=0,maxY=0,per=0,gr=0;let c=[0,0,0],c2=[0,0,0],hue=new Float64Array(12),sv=[0,0],bins=new Float64Array(8),w=0;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let i=y*N+x;if(!m.mask[i])continue;k++;sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);if(x===0||x===N-1||y===0||y===N-1||!m.mask[i-1]||!m.mask[i+1]||!m.mask[i-N]||!m.mask[i+N])per++;
 let r=rgb[i*3]/255,g=rgb[i*3+1]/255,b=rgb[i*3+2]/255,hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo,sat=hi?delta/hi:0,t=0;
 if(delta)t=(hi===r?(g-b)/delta:hi===g?(b-r)/delta+2:(r-g)/delta+4+6)%6;t=(t+6)%6;
 hue[Math.min(11,Math.floor(t*2))]+=sat;w+=sat;sv[0]+=sat;sv[1]+=hi;bins[Math.min(7,Math.floor(hi*8))]++;
 [r,g,b].forEach((v,j)=>{c[j]+=v;c2[j]+=v*v});
 if(x<N-1&&m.mask[i+1])gr+=(Math.abs(r-rgb[(i+1)*3]/255)+Math.abs(g-rgb[(i+1)*3+1]/255)+Math.abs(b-rgb[(i+1)*3+2]/255))/3;
 }
 if(k<20)return out;let a=(xx/k-(sx/k)**2)*aspect*aspect,b=(yy/k-(sy/k)**2),v=(xy/k-(sx/k)*(sy/k))*aspect,tr=a+b,d=Math.sqrt((a-b)**2+4*v*v),elong=Math.sqrt(Math.max(1,(tr+d)/Math.max(1,tr-d)));const vals=[1,k/(N*N),Math.log(Math.max(.02,Math.min(50,(maxX-minX+1)*aspect/(maxY-minY+1)))),Math.log(elong),k/((maxX-minX+1)*(maxY-minY+1)),per/Math.sqrt(k),Math.log(Math.max(.02,aspect)),(sx/k)/N,(sy/k)/N,gr/k,...c.map(x=>x/k),...c2.map((x,i)=>Math.sqrt(Math.max(0,x/k-(c[i]/k)**2))),sv[0]/k,sv[1]/k,...hue.map(x=>x/Math.max(1,w)),...bins.map(x=>x/k)];out.set(vals);return out;
}
function masked(raw,mask,box){if(!mask)return new Uint8Array(raw);const out=new Uint8Array(raw),[x0,y0,w,h]=box;for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){let u=Math.min(159,Math.floor((x-x0)/w*160)),v=Math.min(159,Math.floor((y-y0)/h*160));if(!mask.mask[v*160+u])out.set([123,117,104],(y*224+x)*3)}return out}
const result={clip:new Float32Array(rs.length*512),mobile:new Float32Array(rs.length*1280),geom:new Float32Array(rs.length*39)};
const old=cached?new Float32Array(fs.readFileSync(R+'/old-clip.f32').buffer.slice(0)):null;
// Buffer backing arrays may allocate larger than their logical size; exact known size is required.
if(cached){const b=fs.readFileSync(R+'/old-clip.f32');if(b.length!==cached*512*4)throw Error('cached size');result.clip.set(new Float32Array(b.buffer,b.byteOffset,b.byteLength/4));}
const batch=1;let checks=[],timings={roi:0,clip:0,mobile:0};
for(let i=0;i<rs.length;i+=batch){let group=rs.slice(i,i+batch),imgs=group.map(r=>raw224.subarray(r.index*224*224*3,(r.index+1)*224*224*3)),smalls=group.map(r=>raw160.subarray(r.index*160*160*3,(r.index+1)*160*160*3)),masks=[];
 let st=performance.now();for(let j=0;j<group.length;j++){let q=await roi.run({rgb:input([smalls[j]],160,RM,RS)});masks.push(roiFromLogits(q.logits.data,160,160));result.geom.set(geometry(smalls[j],masks[j],group[j].aspect),(i+j)*39);}timings.roi+=performance.now()-st;
 const ims=imgs.map((a,j)=>masked(a,masks[j],group[j].letterbox));
 st=performance.now();let vm=await mobile.run({pixel_values:input(ims,224,[.5,.5,.5],[.5,.5,.5])});let d=vm[mobile.outputNames[0]].data;for(let j=0;j<group.length;j++)result.mobile.set(norm(d.subarray(j*1280,(j+1)*1280)),(i+j)*1280);timings.mobile+=performance.now()-st;
 // The original CLIP crop embedding is reused byte-exact from the prior
 // verified experiment. Numerically compare the first batch before trusting it.
 st=performance.now();
 if(i===0||i+group.length>cached||!cached){let q=await clip.run({pixel_values:input(imgs,224,CM,CS)});let v=q.image_embeds.data;for(let j=0;j<group.length;j++){let vec=norm(v.subarray(j*512,(j+1)*512));if(i+j<cached){let dot=0;for(let t=0;t<512;t++)dot+=vec[t]*result.clip[(i+j)*512+t];checks.push(dot);if(dot<.985)throw Error('cached embeddings differ '+dot)}else result.clip.set(vec,(i+j)*512);}}
 timings.clip+=performance.now()-st;
 if(i%30===0)console.log(name,i+group.length,rs.length,JSON.stringify(timings),checks.slice(0,6));
}
for(const [k,v] of Object.entries(result))fs.writeFileSync(R+'/'+name+'-'+k+'.f32',Buffer.from(v.buffer));
fs.writeFileSync(R+'/'+name+'-features-receipt.json',JSON.stringify({name,count:rs.length,dimensions:{clip:512,mobile:1280,geom:39},cachedChecks:checks,timings},null,2));await Promise.all([roi.release(),mobile.release(),clip.release()]);
