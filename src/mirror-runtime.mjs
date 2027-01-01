import {TRAINED,MISSES,nameWorker,contourWorker,contourView,contourJob,steadyContour,itemLook} from './product-engine.mjs';
import {movedBox} from './item-follow.mjs';
import {mirrorRegion,sourcePrediction} from './mirror-focus.mjs';
import {contradictingBoxes} from './mirror-evidence.mjs';
import {MirrorTracker} from './mirror-tracker.mjs';
import {HandMotion} from './hand-motion.mjs';
import {LiveNameBudget} from './live-name-budget.mjs';
import {mirrorObservations} from './mirror-observations.mjs';
import {MirrorFrameClock,mirrorSurface} from './mirror-frame.mjs';
import {validGTIN,lookupProduct} from './products.js';
// The concurrent view does not run the standalone app's render/CT/molecule
// loops. One reduced current picture, one worker request, no queued images.
export async function startMirrorScanner(session,video,data,base){
 const engine=nameWorker(base,{deferSecond:true}),contours=TRAINED?contourWorker(base):null;
 // Names go on without contours: an item then has no colours and no section. After MISSES failures in a row they are left out.
 let measuring=false,missed=0;
 const make=()=>{const canvas=document.createElement('canvas');return [canvas,canvas.getContext('2d',{willReadFrequently:true})];};
 const [small,sg]=make(),[large,lg]=make(),[crop,cg]=make(),[look,vg]=make();look.width=look.height=32;
 const tracker=new MirrorTracker(),handMotion=new HandMotion();let stopped=false,timer=0,stream=null,ready=false,busy=false,turn=0,last=-Infinity,lastCondition=-Infinity,conditionTurn=0,lastPicture=-Infinity,startedAt=0,presented=video.requestVideoFrameCallback?0:null,videoCallback=0,lastBarcode=-Infinity,lastLookup=null,barcodeItem=null,rest=260;
 const clock=new MirrorFrameClock(),nameBudget=new LiveNameBudget();
 const active=()=>!stopped&&stream?.active&&!document.hidden;
 const report=(state,items=[])=>{if(!stopped)session.present(items,state);};
 const stop=()=>{if(stopped)return;stopped=true;clearTimeout(timer);if(videoCallback)video.cancelVideoFrameCallback?.(videoCallback);engine.dispose();contours?.dispose();tracker.reset();handMotion.reset();stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;};
 addEventListener('pagehide',stop,{once:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{once:true});
 const countPicture=()=>{if(stopped)return;presented++;videoCallback=video.requestVideoFrameCallback(countPicture);};
 const read=(canvas,g,region,w,h,side)=>{const [x,y,rw,rh]=region,k=Math.min(1,side/Math.max(w*rw,h*rh)),cw=Math.max(1,Math.round(w*rw*k)),ch=Math.max(1,Math.round(h*rh*k));if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}g.drawImage(video,x*w,y*h,rw*w,rh*h,0,0,cw,ch);return g.getImageData(0,0,cw,ch);};
 function condition(t,w,h,now){
  const [x,y,bw,bh]=t.bbox,pad=t.class==='banana'?.13:0,l=Math.max(0,x-bw*pad),u=Math.max(0,y-bh*pad),r=Math.min(w,x+bw*(1+pad)),b=Math.min(h,y+bh*(1+pad));
  t.surface=null;t.condition=null;if(r-l<12||b-u<12)return;
  const side=64;crop.width=crop.height=side;cg.drawImage(video,l,u,r-l,b-u,0,0,side,side);
  const fit=mirrorSurface(cg.getImageData(0,0,side,side).data,side,t.class,[l,u,r-l,b-u],now);if(fit)Object.assign(t,fit);
 }
 // The same contour as on the page of its own, put to the same worker in the same way (contourView, contourJob). It belongs to
 // the picture it was cut from and moves with the item to where that is when the answer comes; an item lost meanwhile gets none.
 async function outline(tracks,w,h,now){
  const asked=tracks.slice(0,4).map(t=>{const view=contourView(t,{width:w,height:h});if(!view)return null;const {side,box}=view;crop.width=crop.height=side;cg.drawImage(video,...box,0,0,side,side);
   return {t,prev:t.surface,seen:t.seen,bbox:t.bbox,job:{...contourJob(view,t,{fitTime:now,observedFrame:now}),crops:[{box,pixels:cg.getImageData(0,0,side,side).data}]}};}).filter(Boolean);
  if(!asked.length)return;measuring=true;
  try{const {fits}=await contours({jobs:asked.map(q=>q.job)},asked.map(q=>q.job.crops[0].pixels.buffer));if(!active()||w!==video.videoWidth||h!==video.videoHeight)return;
   asked.forEach(({t:{id,class:kind},prev,bbox,seen},i)=>{const t=tracker.tracks.find(q=>q.id===id&&q.class===kind),{surface,condition}=fits[i];if(!t||t.unseen)return;
    // Something else is there now: neither name nor surface until the next analysis, as on the page of its own.
    if(surface.lost){if(t.seen===seen){t.identityLostAt=t.seen;t.surface=null;t.condition=null;}return;}
    surface.box=movedBox(surface.box,bbox,t.bbox);t.surface=steadyContour(prev,surface,t.bbox);t.condition=condition;});
   missed=0;}catch{missed++;for(const t of tracker.tracks){t.surface=null;t.condition=null;}}finally{measuring=false;}
 }
 function loop(){if(!active()){stop();return;}const now=performance.now(),w=video.videoWidth,h=video.videoHeight;
  const count=video.getVideoPlaybackQuality?.()?.totalVideoFrames??null;
  if(w&&h&&video.readyState>=2&&clock.next({presented,count,mediaTime:video.currentTime})){lastPicture=now;nameBudget.frame(now);const f=read(small,sg,[0,0,1,1],w,h,256);const hints=handMotion.observe(session.handFrame?.(),tracker.current(now),performance.timeOrigin+now,w,h);tracker.see(f,now,[w/f.width,h/f.height],hints);
   const tracks=tracker.current(now);if(contours&&nameBudget.mode(turn)!=='off'){if(tracks.length&&!measuring&&missed<MISSES&&now-lastCondition>=120){lastCondition=now;outline(tracks,w,h,now);}}else if(tracks.length&&now-lastCondition>=160){lastCondition=now;condition(tracks[conditionTurn++%Math.min(tracks.length,4)],w,h,now);}
   if(ready&&!busy&&now-last>=rest){
    const barcode=now-lastBarcode>2500&&turn>0&&turn%4===0,region=barcode?[0,0,1,1]:mirrorRegion(turn,session.regions?.()??[],tracks.map(t=>t.bbox.map((n,i)=>n/(i%2?h:w))),w/h);
    if(barcode)lastBarcode=now;else turn++;
    // Barcode runs in a separate turn, not concurrently with the detector.
    if(barcode)turn++;
    const frame=read(large,lg,region,w,h,640),captured=tracker.pin();busy=true;let started=performance.now();
    (barcode?engine.barcode(frame):engine.names(frame,{live:true,policy:nameBudget.mode(turn-1)})).then(result=>{if(result.second)video.dataset.productSecond=result.second;
     if(!active()||w!==video.videoWidth||h!==video.videoHeight)return;
     const done=performance.now();rest=Math.max(160,Math.min(800,(done-started)*.28));
     if(barcode){const r=result.barcode,code=validGTIN(r?.text);if(code&&r.bbox&&done-captured<1000){const {x,y,width,height}=r.bbox,anchor=[(x+width/2)/frame.width,(y+height/2)/frame.height];if(anchor.every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
       if(lastLookup?.code!==code){lastLookup={code,promise:lookupProduct(code).catch(()=>null)};}lastLookup.promise.then(p=>{if(p&&active()&&lastLookup?.code===code&&performance.now()-captured<950&&performance.now()-lastPicture<250)barcodeItem={at:captured,id:'barcode',name:p.name,anchor,properties:p.ingredientNames.slice(0,3).map(name=>({name,detail:'Ingrediënt'})),condition:{label:'',parts:[],colours:[]}};});
     }}}else{const predictions=(result.predictions??[]).map(p=>TRAINED?{...p,signature:itemLook(vg,large,p)}:p).map(p=>sourcePrediction(p,region,w,h,frame.width,frame.height)).filter(Boolean);const other=contradictingBoxes(result.rawShipped??result.predictions).map(p=>sourcePrediction(p,region,w,h,frame.width,frame.height)).filter(Boolean);tracker.accept(predictions,captured,done,[region[0]*w,region[1]*h,region[2]*w,region[3]*h],other);}
    }).catch(()=>{report('failed');stop();}).finally(()=>{last=performance.now();busy=false;});
   }
  }
  if(now-Math.max(startedAt,lastPicture)>5000){report('failed');stop();return;}
  const items=mirrorObservations(tracker.current(now).map(t=>t.surface&&now-t.surface.fitTime>750?{...t,surface:null,condition:null}:t),data,w,h,now);if(barcodeItem&&now-barcodeItem.at<950)items.push(barcodeItem);report(ready?'ready':'loading',items);timer=setTimeout(loop,80);
 }
 try{report('loading');stream=session.borrow();video.hidden=false;if(!stream?.active)throw Error('Camera unavailable');video.srcObject=stream;await video.play();if(!active())return stop();startedAt=performance.now();if(presented!==null)videoCallback=video.requestVideoFrameCallback(countPicture);loop();const warm=await engine.ready();if(active()){video.dataset.productBackend=warm.backend;ready=true;report('ready');}}catch{report('failed');stop();}
}
