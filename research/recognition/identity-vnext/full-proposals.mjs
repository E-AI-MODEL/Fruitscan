import fs from 'node:fs';import crypto from 'node:crypto';import * as ort from '/tmp/eai-ownseg/browser/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';
const R='/tmp/eai-identity-vnext',prefix=process.argv[2]||'full',P='/tmp/3dscan-automatic/model.onnx',model=fs.readFileSync(P);if(crypto.createHash('sha256').update(model).digest('hex')!=='6f4343599a65e57cc299980db0cca320d7fc27e92c57d682a12fe0d7daf891db')throw Error('D-FINE checksum mismatch');
ort.env.wasm.numThreads=1;const s=await ort.InferenceSession.create(model,{executionProviders:['wasm']});const labels=JSON.parse(fs.readFileSync('/tmp/dfine-config.json')).id2label;
const iou=(a,b)=>{const hit=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return hit/Math.max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-hit)};
const rows=JSON.parse(fs.readFileSync(R+'/'+prefix+'-inputs.json'));const out=[];
for(const r of rows){let a=fs.readFileSync(R+'/'+prefix+'-rgb/'+r.id+'.rgb'),x=new Float32Array(3*640*640);for(let c=0;c<3;c++)for(let i=0;i<640*640;i++)x[c*640*640+i]=a[3*i+c]/255;let time=performance.now(),z=await s.run({pixel_values:new ort.Tensor('float32',x,[1,3,640,640])}),ms=performance.now()-time;
 const l=z[s.outputNames[0]],b=z[s.outputNames[1]];if(l.dims.at(-1)!==366||b.dims.at(-1)!==4)throw Error('unexpected detector shape '+JSON.stringify([l.dims,b.dims]));let rank=[];
 for(let i=0;i<l.dims[1];i++){let max=-Infinity,j=-1;for(let k=0;k<366;k++)if(l.data[i*366+k]>max){max=l.data[i*366+k];j=k}rank.push([i,1/(1+Math.exp(-max)),j]);}
 rank.sort((a,b)=>b[1]-a[1]);let props=[];for(const [i,score,j] of rank){if(score<.25)break;const [cx,cy,w,h]=Array.from(b.data.slice(i*4,i*4+4)),box=[Math.max(0,(cx-w/2)*r.width),Math.max(0,(cy-h/2)*r.height),Math.min(r.width,(cx+w/2)*r.width),Math.min(r.height,(cy+h/2)*r.height)],area=(box[2]-box[0])*(box[3]-box[1])/(r.width*r.height);if(area<.003||area>.80||props.some(p=>iou(p.bbox,box)>.6))continue;props.push({original_label:labels[j],detector_score:score,bbox:box});if(props.length>=12)break}
 out.push({...r,detector_ms:ms,proposals:props});console.log(r.id,props.length,Math.round(ms));
}
fs.writeFileSync(R+'/'+(prefix==='full'?'fresh-proposals.json':prefix+'-proposals.json'),JSON.stringify(out,null,2));await s.release();
