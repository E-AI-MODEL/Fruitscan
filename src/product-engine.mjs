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
import {pairNames,conservativeNames} from './detector-pair.mjs';
import {appearanceSignature} from './identity-tracking.mjs';
export const ENGINE=typeof __PRODUCT_ENGINE__!=='undefined'?__PRODUCT_ENGINE__:'shipped',TRAINED=ENGINE!=='shipped';
export const FRAME=640,ADMIT=.58,LATE=900;
export const JOIN_GRACE=180,MIDDLE_BUDGET=500;
const KNOWN=['apple','banana','orange','carrot'];
// A name needs ADMIT every time. A lower score that kept a name that was there already left wrong names on the screen longer.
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
export function nameWorker(base,{engine=ENGINE,createWorker=null,deferSecond=false}={}){
 const open=(kind,file,make)=>{const url=new URL(file,base).href,call=workerCall(createWorker?()=>createWorker(kind):make,{timeout:12000});return {call,url,ready:()=>call({url},[],45000)};};
 const shipped=open('shipped','model/model.json',()=>new Worker(new URL('./mirror-detector-worker.js',import.meta.url),{type:'module'})),other=engine==='combined'?open('other','produce-model/',()=>new Worker(new URL('./produce-worker.js',import.meta.url),{type:'module'})):null,all=[shipped,...other?[other]:[]];
 const ask=({call,url},{data,pixels=data,width,height},barcode)=>call({url,frame:{pixels,width,height},barcode},[pixels.buffer]);
 // Both at the same time, on the same picture; the answer is as late as the slower one.
 // A worker that is new, also after restart(), gets the time to open its model before it is asked anything.
 // The second one is a gain, never a condition. While it is still being fetched, when it cannot be opened or stops, and when on a slow
 // device its answer to a moving picture takes over LATE ms, the shipped detector answers alone, by its own threshold: `second` says which.
 let opened=null,second='none',joining=null,busy=null,epoch=0;
 const join=()=>{if(joining)return joining;const e=epoch;return joining=other.ready().then(()=>{if(e===epoch)second='ready';},()=>{if(e===epoch)second='failed';});};
 const ready=()=>{if(other&&!deferSecond)join();if(opened)return opened;const e=epoch;return opened=shipped.ready().catch(error=>{if(e===epoch)opened=null;throw error;});};
 async function names(f,{live=false,deadline=performance.now()+LATE,policy='paired'}={}){
  const e=epoch,adaptive=live&&['recover','discover','off'].includes(policy);
  await ready();
  if(other&&!live){await join();await busy;}
  if(other&&adaptive&&policy!=='off'&&policy==='discover')join();
  if(e!==epoch)throw Error('Detector restarted');
  if(!other||policy==='off'&&adaptive)return {...await ask(shipped,f,false),second:other?'budget':'none'};
  const {width,height}=f;
  const beginOther=copy=>{let asked;asked=ask(other,{pixels:copy,width,height},false).catch(()=>{if(e===epoch)second='failed';return null;}).finally(()=>{if(e===epoch&&busy===asked)busy=null;});busy=asked;return asked;};
  let a,asked=null,timer;
  if(adaptive&&policy==='recover'){
   // The existing detector gets the processor to itself first; never spend a
   // second inference on an already named view. An empty view may renew the
   // stronger detector on this capture only if there is measured time left.
   const copy=(f.data??f.pixels).slice();a=await ask(shipped,f,false);
   if(e!==epoch)throw Error('Detector restarted');
   if(a.predictions?.some(p=>KNOWN.includes(p.class)&&p.score>=ADMIT))return {...a,second:'budget'};
   if(performance.now()+JOIN_GRACE>=deadline)return {...a,second:'budget'};
   if(second==='none')join();
   if(second==='ready'&&!busy)asked=beginOther(copy);
  }else if(second==='ready'&&!busy){
   const copy=(f.data??f.pixels).slice(),first=ask(shipped,f,false);asked=beginOther(copy);a=await first;
  }else a=await ask(shipped,f,false);
  if(e!==epoch)throw Error('Detector restarted');
  if(!asked)return {...a,second:busy?'late':second};
  const remaining=Math.max(0,Math.min(adaptive&&policy==='recover'?300:JOIN_GRACE,deadline-performance.now()));
  const limit=live?new Promise(ok=>{timer=setTimeout(ok,remaining,null);}):new Promise(()=>{});
  const b=await Promise.race([asked,limit]);clearTimeout(timer);
  if(e!==epoch)throw Error('Detector restarted');
  if(!b)return {...a,second:busy?'late':second};
  return {...a,rawShipped:a.predictions,ms:Math.max(a.ms,b.ms),each:[a.ms,b.ms],second,predictions:(adaptive?conservativeNames:pairNames)(a.predictions,b.predictions,width,height)};
 }

 return {ready,names,barcode:f=>ask(shipped,f,true),restart(){epoch++;opened=joining=null;second='none';busy=null;for(const w of all)w.call.restart();},dispose(){epoch++;for(const w of all)w.call.dispose();}};
}
export function contourWorker(base,options={}){
 const trained=options.trained??TRAINED,outline=trained?new URL('produce-model/',base).href:undefined,call=workerCall(options.createWorker??(()=>new Worker(new URL('./surface-worker.js',import.meta.url),{type:'module'})),{timeout:options.timeout??2500});
 // A failure costs that one answer: the next question gets a new worker, and the time to open the model again.
 // After MISSES failures in a row the caller stops asking: names go on, without colours and sections.
 let first=true;return Object.assign((message,transfer=[],limit)=>{const wait=limit??(first&&trained?45000:undefined);first=false;return call(outline?{outline,...message}:message,transfer,wait).catch(e=>{first=true;call.restart();throw e;});},{dispose:call.dispose,restart:call.restart});
}
// The same engine in the form the page's follower and tracker take (makeInstanceObserver in instance-client.mjs).
export function makeProductObserver(base,options){
 const worker=nameWorker(base,options);let deferredMiddle=false;
 return {side:FRAME,ready:worker.ready,async observe({pixels,width,height},{sourceWidth,sourceHeight,middle=null,live=false}){
  const map=(p,[x,y,w,h],fw,fh)=>({...p,bbox:[x+p.bbox[0]*w/fw,y+p.bbox[1]*h/fh,p.bbox[2]*w/fw,p.bbox[3]*h/fh]}),whole=[0,0,sourceWidth,sourceHeight],form=(p,seen,fw,fh)=>({class:p.class,score:p.score,confidence:p.score,detectorScore:p.score,form:'whole',reason:null,bbox:p.bbox,colour:itemColour(seen,fw,fh,p.bbox)});
  const started=performance.now(),deadline=started+LATE,preferMiddle=live&&middle&&deferredMiddle;
  // A slow full-frame inference can use up this capture's budget before the rescue crop. Retry the
  // rescue on a NEW frame, then return to full-frame discovery; never run two late analyses in a row.
  const input=preferMiddle?middle:{pixels,width,height},box=preferMiddle?middle.box:whole,seen=input.pixels.slice();
  let r=await worker.names(input,{live,deadline}),ms=r.ms,all=r.predictions.filter(p=>KNOWN.includes(p.class)).map(p=>map(form(p,seen,input.width,input.height),box,input.width,input.height));
  if(preferMiddle||all.some(p=>p.score>=ADMIT)||!live)deferredMiddle=false;
  if(middle&&!preferMiddle&&!all.some(p=>p.score>=ADMIT)){
   if(!live||performance.now()-started<MIDDLE_BUDGET){const m=middle,crop=m.pixels.slice(),q=await worker.names(m,{live,deadline});ms+=q.ms;const near=q.predictions.filter(p=>KNOWN.includes(p.class)).map(p=>map(form(p,crop,m.width,m.height),m.box,m.width,m.height));if(near.some(p=>p.score>=ADMIT))all=near;deferredMiddle=false;}
   else deferredMiddle=true;
  }
  return {ms,backend:r.backend,verified:0,instances:all.filter(p=>p.score>=ADMIT),withheld:all.filter(p=>p.score<ADMIT).map(p=>({...p,reason:'not sure enough'})),located:all};
 },restart(){deferredMiddle=false;worker.restart();},dispose(){deferredMiddle=false;worker.dispose();}};
}
