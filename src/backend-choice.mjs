// A GPU is used only when it is proven here and now: same output as the CPU on one probe
// input, and faster. Some mobile drivers run a network without an error and return other
// numbers, so a successful start is not enough. Any failure means the CPU session.
import {COCO_COUNT,COCO_ROWS,ADMISSION} from './instance-recognition.mjs';
const shapeOf=t=>Array.isArray(t?.dims)&&t.dims.length>1&&t.dims.every(n=>Number.isInteger(n)&&n>0)&&t.data?.length===t.dims.reduce((x,y)=>x*y,1)?t.dims:null;
// Largest difference (`abs`), or the length of the difference relative to the CPU row.
function close(x,y,from,width,{abs,relative=.02}){let d=0,s=0;for(let k=from[0],m=from[1],end=k+width;k<end;k++,m++){const e=Math.abs(x[k]-y[m]);if(abs!==undefined&&!(e<=abs))return false;d+=e*e;s+=x[k]*x[k];}return abs!==undefined||Math.sqrt(d)<=relative*Math.sqrt(s);}
// a: CPU, b: GPU, both {name:{data,dims}}; the last dimension is one row. Row i of a must equal
// row i of b. `joint`: row i is one object described by every tensor together, and the whole
// set may be listed in another order. One and the same row order must then explain all tensors:
// comparing each tensor by itself would accept boxes that belong to other scores.
// `decision(outputs,row)`: paired rows must also fall on the same side of the app's thresholds.
export function sameOutput(a,b,{limits={},joint=false,decision=()=>0}={}){
 const names=Object.keys(a??{}).sort();if(!names.length||names.join()!==Object.keys(b??{}).sort().join())return false;
 const parts=[];for(const n of names){const p=shapeOf(a[n]),q=shapeOf(b[n]);if(!p||!q||p.join()!==q.join())return false;const x=a[n].data,y=b[n].data;if(!x.every(Number.isFinite)||!y.every(Number.isFinite))return false;parts.push({x,y,width:p.at(-1),rows:x.length/p.at(-1),limit:limits[n]??{}});}
 const same=(i,j)=>parts.every(({x,y,width,limit})=>close(x,y,[i*width,j*width],width,limit))&&decision(a,i)===decision(b,j);
 const n=parts[0].rows;if(parts.some(p=>p.rows!==n))return false;
 if(!joint){for(let i=0;i<n;i++)if(!same(i,i))return false;return true;}
 // A complete one-to-one pairing, so near-equal rows cannot hide a missing or doubled one.
 const options=Array.from({length:n},(_,i)=>{const o=[];for(let j=0;j<n;j++)if(same(i,j))o.push(j);return o;}),owner=Array(n).fill(-1);
 const place=(i,tried)=>options[i].some(j=>{if(tried.has(j))return false;tried.add(j);if(owner[j]<0||place(owner[j],tried)){owner[j]=i;return true;}return false;});
 return options.every((_,i)=>place(i,new Set()));
}
// What one detector row means in the app: below the floor, a proposal, or above the gate.
const chance=x=>1/(1+Math.exp(-x));
export const DETECTOR_PARITY=Object.freeze({joint:true,limits:{logits:{abs:.05},boxes:{abs:.005},embeddings:{relative:.02}},
 decision:({logits},q)=>{const s=Math.max(...COCO_ROWS.map(c=>chance(logits.data[q*COCO_COUNT+c])));return s<.05?0:s<ADMISSION.detector?1:2;}});
export async function chooseSession(create,feeds,providers,{parity={},now=()=>performance.now()}={}){
 const cpu=await create('wasm');if(!providers.includes('webgpu'))return {session:cpu,backend:'wasm'};
 const time=async s=>{await s.run(feeds);const t=now(),out=await s.run(feeds);return [now()-t,out];};
 let gpu;try{gpu=await create('webgpu');const [slow,a]=await time(cpu),[fast,b]=await time(gpu);if(sameOutput(a,b,parity)&&fast<slow){try{await cpu.release?.();}catch{}return {session:gpu,backend:'webgpu'};}}catch(e){console.warn('GPU not used:',String(e?.message||e).slice(0,160));}
 try{await gpu?.release?.();}catch{}
 return {session:cpu,backend:'wasm'};
}
