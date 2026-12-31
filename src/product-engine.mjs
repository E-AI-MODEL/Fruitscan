// The product engine: one contract for the page of its own (/fruitscan) and for the mirror. Workers, each one CPU
// thread, so a name that is on its way never holds up a contour, and neither holds up the page.
//   names(frame)      which of the four kinds are where         {predictions:[{class,score,bbox}],ms,backend}
//   barcode(frame)    in the first worker, in turn with names    {barcode,ms}
//   contours(message) the surface of items the caller follows    {fits:[{surface,condition}],drawn,ms}   (surface-worker.js)
// Following is the caller's, in the page, with item-follow.mjs: it takes a millisecond and may not wait.
// Which models are in the build (scripts/product-model.mjs): 'shipped': none, names from the shipped detector and contours from colour.
// 'contour': the shipped detector and the outline model. 'combined': the same with a second detector, joined in detector-pair.mjs.
// In all three the shipped detector runs on a processor thread here, with the weights and thresholds it had.
import {workerCall} from './worker-rpc.mjs';
import {itemColour} from './instance-input.mjs';
import {MARGIN} from './outline.mjs';
import {surfaceBox} from './instance-surface.mjs';
import {surfaceMask} from './engine.js';
import {pairNames} from './detector-pair.mjs';
import {iou,appearanceSignature} from './identity-tracking.mjs';
export const ENGINE=typeof __PRODUCT_ENGINE__!=='undefined'?__PRODUCT_ENGINE__:'shipped',TRAINED=ENGINE!=='shipped';
export const FRAME=640,ADMIT=.58;
const KNOWN=['apple','banana','orange','carrot'];
// A new name needs ADMIT. A name that is there already, at that place, is confirmed by the same name from less: a hand
// that turns or a blur lowers a score without making it something else. It never makes a name or changes one.
export const CONFIRM=.5,SAME=.5;
export function confirmKnown(predictions,known){
 return predictions.map(p=>p.score>=ADMIT||p.score<CONFIRM||!known.some(k=>k.class===p.class&&iou(k.bbox,p.bbox)>=SAME)?p:{...p,score:ADMIT,confirmed:true});
}
// How far around its box an item is looked at.
export const margin=kind=>TRAINED||kind==='banana'?MARGIN:0;
// How a followed item is put to contours(), the same for both: which rectangle, how large, compared with what. The side is
// one number for a reason: at 96 and at 160 the outlines are equally good, but a shape on the edge of what allows a section
// falls either way, so two sides would give two answers about one item. 160 is what the page draws its sections with.
export const CONTOUR_SIDE=160,MISSES=3;
export function contourView(t,{width,height,epoch=[],pad=margin(t.class)}){
 if(t.bbox[2]<12||t.bbox[3]<12)return null;const box=surfaceBox(t.bbox,width,height,pad);if(!box)return null;
 // A followed crop moves with the item, so two of them compare like with like.
 return {side:CONTOUR_SIDE,box,key:JSON.stringify([...epoch,t.id,t.class,t.seen,...(t.followedAt>=t.seen?['followed']:box)]),width,height};
}
export function contourJob(view,t,{fitTime,observedFrame,mode='live'}){
 const p=t.surface;return {...view,mode,observedFrame,fitTime,previous:p?{pixels:p.pixels,mask:p.mask,registration:p.registration,box:p.box,fitTime:p.fitTime,origin:p.origin,motionSeed:p.motionSeed,identityKey:p.identityKey}:null,
  item:{class:t.class,bbox:t.bbox,signature:t.signature,manual:t.manual,neighbours:t.neighbours}};
}
// A new contour whose middle is far from the one before it belongs to something else: no section on it.
export function steadyContour(prev,next,bbox){
 if(!prev?.registration?.valid||!next.registration?.valid)return next;const at=s=>s.registration.anchors.center.map((v,i)=>s.box[i]+v*s.box[i+2]),a=at(prev),b=at(next);
 if(Math.hypot(a[0]-b[0],a[1]-b[1])>Math.max(bbox[2],bbox[3])*.32)next.registration={valid:false,reason:'identity-jump',points:[],anchors:{}};return next;
}
// What an item looks like in the analysed picture, to notice later that something else has taken its place. `g`: a canvas of 32 by 32.
export function itemLook(g,picture,{class:kind,bbox}){
 if(!KNOWN.includes(kind)||!bbox?.every(Number.isFinite)||bbox[2]<10||bbox[3]<10)return null;
 try{g.clearRect(0,0,32,32);g.drawImage(picture,...bbox,0,0,32,32);const pixels=g.getImageData(0,0,32,32).data;return appearanceSignature(pixels,32,32,surfaceMask(pixels,32,32,kind));}catch{return null;}
}
export function nameWorker(base,{engine=ENGINE,createWorker=null}={}){
 const open=(kind,file,make)=>{const url=new URL(file,base).href,call=workerCall(createWorker?()=>createWorker(kind):make,{timeout:12000});return {call,url,ready:()=>call({url},[],45000)};};
 const shipped=open('shipped','model/model.json',()=>new Worker(new URL('./mirror-detector-worker.js',import.meta.url),{type:'module'})),other=engine==='combined'?open('other','produce-model/',()=>new Worker(new URL('./produce-worker.js',import.meta.url),{type:'module'})):null,all=[shipped,...other?[other]:[]];
 const ask=({call,url},{data,pixels=data,width,height},barcode)=>call({url,frame:{pixels,width,height},barcode},[pixels.buffer]);
 // Both at the same time, on the same picture; the answer is as late as the slower one.
 // A worker that is new, also after restart(), gets the time to open its model before it is asked anything.
 let opened=null;const ready=()=>opened??=Promise.all(all.map(w=>w.ready())).then(r=>r[0],e=>{opened=null;throw e;});
 async function names(f){
  await ready();  if(!other)return ask(shipped,f,false);const {width,height}=f,copy=(f.data??f.pixels).slice(),[a,b]=await Promise.all([ask(shipped,f,false),ask(other,{pixels:copy,width,height},false)]);
  return {...a,ms:Math.max(a.ms,b.ms),each:[a.ms,b.ms],predictions:pairNames(a.predictions,b.predictions,width,height)};
 }
 return {ready,names,barcode:f=>ask(shipped,f,true),restart(){opened=null;for(const w of all)w.call.restart();},dispose(){for(const w of all)w.call.dispose();}};
}
export function contourWorker(base,options={}){
 const trained=options.trained??TRAINED,outline=trained?new URL('produce-model/',base).href:undefined,call=workerCall(options.createWorker??(()=>new Worker(new URL('./surface-worker.js',import.meta.url),{type:'module'})),{timeout:options.timeout??2500});
 // A failure costs that one answer: the next question gets a new worker, and the time to open the model again.
 // After MISSES failures in a row the caller stops asking: names go on, without colours and sections.
 let first=true;return Object.assign((message,transfer=[],limit)=>{const wait=limit??(first&&trained?45000:undefined);first=false;return call(outline?{outline,...message}:message,transfer,wait).catch(e=>{first=true;call.restart();throw e;});},{dispose:call.dispose,restart:call.restart});
}
// The same engine in the form the page's follower and tracker take (makeInstanceObserver in instance-client.mjs).
export function makeProductObserver(base,options){
 const worker=nameWorker(base,options);
 return {side:FRAME,ready:worker.ready,async observe({pixels,width,height},{sourceWidth,sourceHeight,known=()=>[],middle=null}){
  const map=(p,[x,y,w,h],fw,fh)=>({...p,bbox:[x+p.bbox[0]*w/fw,y+p.bbox[1]*h/fh,p.bbox[2]*w/fw,p.bbox[3]*h/fh]}),whole=[0,0,sourceWidth,sourceHeight],form=(p,seen,fw,fh)=>({class:p.class,score:p.score,confidence:p.score,detectorScore:p.score,form:'whole',reason:null,bbox:p.bbox,colour:itemColour(seen,fw,fh,p.bbox)});
  let seen=pixels.slice(),r=await worker.names({pixels,width,height}),ms=r.ms,all=r.predictions.filter(p=>KNOWN.includes(p.class)).map(p=>map(form(p,seen,width,height),whole,width,height));
  // As the page always did: when the whole picture gives nothing, its middle is looked at larger, where the caller gives one.
  if(middle&&!all.some(p=>p.score>=ADMIT)){const m=middle;seen=m.pixels.slice();const q=await worker.names(m);ms+=q.ms;const near=q.predictions.filter(p=>KNOWN.includes(p.class)).map(p=>map(form(p,seen,m.width,m.height),m.box,m.width,m.height));if(near.some(p=>p.score>=ADMIT))all=near;}
  all=confirmKnown(all,known());
  return {ms,backend:r.backend,verified:0,instances:all.filter(p=>p.score>=ADMIT),withheld:all.filter(p=>p.score<ADMIT).map(p=>({...p,reason:'not sure enough'})),located:all};
 },restart:worker.restart,dispose:worker.dispose};
}
