import {components,ContourTracker} from './contour-tracker.mjs';
const SIZE=224,CLASSES=10;
export function decodeLogits(logits,width=SIZE,height=SIZE){
 const size=width*height;if(logits?.length!==CLASSES*size)throw new TypeError('Unexpected model tensor');const ids=new Uint8Array(size),scores=new Float32Array(size);
 for(let k=0;k<size;k++){let max=-Infinity,best=0;for(let c=0;c<CLASSES;c++){let v=logits[c*size+k];if(!Number.isFinite(v))throw new TypeError('Nonfinite model tensor');if(v>max){max=v;best=c;}}let sum=0;for(let c=0;c<CLASSES;c++)sum+=Math.exp(logits[c*size+k]-max);ids[k]=best;scores[k]=1/sum;}
 return {ids,scores,width,height};
}
export function frameInput(canvas){const ctx=canvas.getContext('2d',{willReadFrequently:true});const rgba=ctx.getImageData(0,0,SIZE,SIZE).data;const x=new Float32Array(3*SIZE*SIZE),means=[.485,.456,.406],stds=[.229,.224,.225];for(let c=0;c<3;c++)for(let i=0;i<SIZE*SIZE;i++)x[c*SIZE*SIZE+i]=(rgba[4*i+c]/255-means[c])/stds[c];return x;}
export class EAIWorkerModel{
 constructor(session,ort){this.session=session;this.ort=ort;this.tracker=new ContourTracker();}
 async run(x,ts){let t=new this.ort.Tensor('float32',x,[1,3,SIZE,SIZE]);let out=await this.session.run({rgb:t});const logits=out.logits.data,{ids,scores}=decodeLogits(logits);return {logits,regions:this.tracker.update(components(ids,scores,SIZE,SIZE),ts)};}
}
