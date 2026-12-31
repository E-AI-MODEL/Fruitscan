// The product engine: one contract for the page of its own (/fruitscan) and for the mirror. Two workers, each one CPU
// thread, so a name that is on its way never holds up a contour, and neither holds up the page.
//   names(frame)      which of the four fruits are where        {predictions:[{class,score,bbox}],ms,backend}
//   barcode(frame)    in the first worker, in turn with names    {barcode,ms}
//   contours(message) the surface of items the caller follows    {fits:[{surface,condition}],drawn,ms}   (surface-worker.js)
// Following is the caller's, in the page, with item-follow.mjs: it takes a millisecond and may not wait.
// The two models are in a build only when their files are in public/produce-model. Without them names come from the
// shipped detector, on a processor thread as well, and contours from colour.
import {workerCall} from './worker-rpc.mjs';
import {itemColour} from './instance-input.mjs';
import {MARGIN} from './outline.mjs';
import {iou} from './identity-tracking.mjs';
export const TRAINED=typeof __PRODUCE_MODEL__!=='undefined'&&__PRODUCE_MODEL__;
export const FRAME=640,ADMIT=.58;
// A new name needs ADMIT. A name that is there already, at that place, is confirmed by the same name from less: a hand
// that turns or a blur lowers a score without making it something else. It never makes a name or changes one.
export const CONFIRM=.5,SAME=.5;
export function confirmKnown(predictions,known){
 return predictions.map(p=>p.score>=ADMIT||p.score<CONFIRM||!known.some(k=>k.class===p.class&&iou(k.bbox,p.bbox)>=SAME)?p:{...p,score:ADMIT,confirmed:true});
}
// How far around its box an item is looked at.
export const margin=kind=>TRAINED||kind==='banana'?MARGIN:0;
export function nameWorker(base,options={}){
 const url=new URL(TRAINED?'produce-model/':'model/model.json',base).href,call=workerCall(options.createWorker??(()=>TRAINED?new Worker(new URL('./produce-worker.js',import.meta.url),{type:'module'}):new Worker(new URL('./mirror-detector-worker.js',import.meta.url),{type:'module'})),{timeout:12000});
 const ask=(frame,barcode)=>call({url,frame:{pixels:frame.data??frame.pixels,width:frame.width,height:frame.height},barcode},[(frame.data??frame.pixels).buffer]);
 return {ready:()=>call({url},[],45000),names:f=>ask(f,false),barcode:f=>ask(f,true),restart:call.restart,dispose:call.dispose};
}
export function contourWorker(base,options={}){
 const outline=TRAINED?new URL('produce-model/',base).href:undefined,call=workerCall(options.createWorker??(()=>new Worker(new URL('./surface-worker.js',import.meta.url),{type:'module'})),{timeout:options.timeout??2500});
 let first=true;return Object.assign((message,transfer=[],limit)=>{const wait=limit??(first&&TRAINED?45000:undefined);first=false;return call(outline?{outline,...message}:message,transfer,wait);},{dispose:call.dispose,restart:call.restart});
}
// The same engine in the form the page's follower and tracker take (makeInstanceObserver in instance-client.mjs).
export function makeProductObserver(base,options){
 const worker=nameWorker(base,options);
 return {side:FRAME,ready:worker.ready,async observe({pixels,width,height},{sourceWidth,sourceHeight,known=()=>[]}){
  const seen=pixels.slice(),r=await worker.names({pixels,width,height}),sx=sourceWidth/width,sy=sourceHeight/height,map=p=>({...p,bbox:p.bbox.map((v,i)=>v*(i%2?sy:sx))}),back=p=>({...p,bbox:p.bbox.map((v,i)=>v/(i%2?sy:sx))});
  const all=confirmKnown(r.predictions,known().map(back)).map(p=>({class:p.class,score:p.score,confidence:p.score,detectorScore:p.score,form:'whole',reason:null,bbox:p.bbox,colour:itemColour(seen,width,height,p.bbox)}));
  return {ms:r.ms,backend:r.backend,verified:0,instances:all.filter(p=>p.score>=ADMIT).map(map),withheld:all.filter(p=>p.score<ADMIT).map(p=>({...map(p),reason:'not sure enough'})),located:all.map(map)};
 },restart:worker.restart,dispose:worker.dispose};
}
