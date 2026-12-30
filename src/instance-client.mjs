// Opt-in on loopback only: ?instance-recognition=1. The released detector is untouched
// and no research model is requested without this flag.
import {workerCall} from './worker-rpc.mjs';
export const FRAME_SIDE=1024,LIVE_BUDGET=4;
export function instanceRecognitionEnabled(location=globalThis.location){return !!location&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('instance-recognition')==='1';}
export function makeInstanceObserver(base,{createWorker=()=>new Worker(new URL('./instance-worker.js',import.meta.url),{type:'module'})}={}){
 const call=workerCall(createWorker,{timeout:60000});let epoch=null;
 // Boxes come back in the pixels of the original source, not of the reduced frame.
 return {async observe({pixels,width,height},{sourceWidth,sourceHeight,live,time,generation}){
   const reset=epoch!==generation;epoch=generation;const r=await call({base,reset,time,live:!!live,budget:live?LIVE_BUDGET:Infinity,frame:{pixels,width,height}},[pixels.buffer]),sx=sourceWidth/width,sy=sourceHeight/height,map=p=>({...p,bbox:p.bbox.map((v,i)=>v*(i%2?sy:sx))});
   return {...r,instances:r.instances.map(map),withheld:r.withheld.map(map),located:r.located.map(map)};
  },restart(){epoch=null;call.restart();},dispose:call.dispose};
}
