import * as ort from './node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';import {EAIWorkerModel,frameInput} from './adapter.mjs';
ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=new URL('./node_modules/onnxruntime-web/dist/',location.href).href;
const canvas=document.querySelector('#scene'),ctx=canvas.getContext('2d',{willReadFrequently:true}),status=document.querySelector('#status');
try{
 const s=await ort.InferenceSession.create('./candidate.onnx',{executionProviders:['wasm']});const model=new EAIWorkerModel(s,ort);
 const source=new Float32Array(await (await fetch('./test-input.f32')).arrayBuffer());const expected=new Float32Array(await (await fetch('./expected-logits.f32')).arrayBuffer());await model.run(source,0);const t=performance.now();const run=await model.run(source,1);const duration=performance.now()-t;let maxError=0;for(let i=0;i<expected.length;i++)maxError=Math.max(maxError,Math.abs(expected[i]-run.logits[i]));
 const im=new Image();im.src='./preview.jpg';await im.decode();ctx.drawImage(im,0,0,224,224);const live=await model.run(frameInput(canvas),2);const overlay=ctx.getImageData(0,0,224,224);for(const r of live.regions)for(let k=0;k<r.fullMask.length;k++)if(r.fullMask[k]){const i=k*4;overlay.data[i]=Math.round(overlay.data[i]*.55+35);overlay.data[i+1]=Math.min(255,Math.round(overlay.data[i+1]*.55+110));overlay.data[i+2]=Math.min(255,Math.round(overlay.data[i+2]*.55+125));}ctx.putImageData(overlay,0,0);status.textContent=`${live.regions.length} regio’s · ${duration.toFixed(1)} ms`;
 window.result={ok:true,maxError,duration,regions:live.regions.map(r=>({class:r.class,bbox:r.bbox,id:r.id,area:r.area,score:r.score}))};
}catch(e){window.result={ok:false,error:String(e)};status.textContent='Proef niet geladen';}
