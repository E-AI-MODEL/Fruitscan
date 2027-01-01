import {TRAINED,nameWorker,itemLook} from './product-engine.mjs';
import {mirrorRegion,sourcePrediction} from './mirror-focus.mjs';
import {contradictingBoxes} from './mirror-evidence.mjs';
import {MirrorTracker} from './mirror-tracker.mjs';
import {HandMotion} from './hand-motion.mjs';
import {MirrorWorkBudget} from './mirror-work-budget.mjs';
import {mirrorObservations} from './mirror-observations.mjs';
import {MirrorFrameClock,mirrorLabelSurface} from './mirror-frame.mjs';
import {validGTIN,lookupProduct} from './products.js';
// The concurrent view does not run the standalone app's render/CT/molecule
// loops. One reduced current picture, one worker request, no queued images.
export async function startMirrorScanner(session,video,data,base){
 // Product mode here displays anchored facts, never a reconstructed section.
 // Keep the released detector, its current-frame follower and a small visible-
 // colour measurement. Do not initialize a second contour inference worker.
 const engine=nameWorker(base,{deferSecond:true});
 const make=()=>{const canvas=document.createElement('canvas');return [canvas,canvas.getContext('2d',{willReadFrequently:true})];};
 const [small,sg]=make(),[large,lg]=make(),[crop,cg]=make(),[look,vg]=make();look.width=look.height=32;
 const tracker=new MirrorTracker(),handMotion=new HandMotion(),budget=new MirrorWorkBudget();let stopped=false,timer=0,stream=null,ready=false,busy=false,turn=0,lastBarcodeTurn=-1,last=-Infinity,lastCondition=-Infinity,conditionTurn=0,lastPicture=-Infinity,startedAt=0,presented=video.requestVideoFrameCallback?0:null,videoCallback=0,lastBarcode=-Infinity,lastLookup=null,barcodeItem=null,rest=260;
 const clock=new MirrorFrameClock();
 const active=()=>!stopped&&stream?.active&&!document.hidden;
 const report=(state,items=[])=>{if(!stopped)session.present(items,state);};
 const stop=()=>{if(stopped)return;stopped=true;clearTimeout(timer);if(videoCallback)video.cancelVideoFrameCallback?.(videoCallback);engine.dispose();tracker.reset();handMotion.reset();budget.reset();stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;};
 addEventListener('pagehide',stop,{once:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{once:true});
 const countPicture=()=>{if(stopped)return;presented++;videoCallback=video.requestVideoFrameCallback(countPicture);};
 const read=(canvas,g,region,w,h,side)=>{const [x,y,rw,rh]=region,k=Math.min(1,side/Math.max(w*rw,h*rh)),cw=Math.max(1,Math.round(w*rw*k)),ch=Math.max(1,Math.round(h*rh*k));if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}g.drawImage(video,x*w,y*h,rw*w,rh*h,0,0,cw,ch);return g.getImageData(0,0,cw,ch);};
 // One 64-pixel crop at a time; the existing connected mask and measured interior anchor still
 // decides whether a visible surface can support the colour bar.
 function condition(t,w,h,now){
  const [x,y,bw,bh]=t.bbox,pad=t.class==='banana'?.13:0,l=Math.max(0,x-bw*pad),u=Math.max(0,y-bh*pad),r=Math.min(w,x+bw*(1+pad)),b=Math.min(h,y+bh*(1+pad));
  t.surface=null;t.condition=null;if(r-l<12||b-u<12)return;
  const side=64;if(crop.width!==side||crop.height!==side){crop.width=crop.height=side;}cg.drawImage(video,l,u,r-l,b-u,0,0,side,side);
  const fit=mirrorLabelSurface(cg.getImageData(0,0,side,side).data,side,t.class,[l,u,r-l,b-u],now);if(fit)Object.assign(t,fit);
 }
 function loop(){if(!active()){stop();return;}const now=performance.now(),w=video.videoWidth,h=video.videoHeight;
  const count=video.getVideoPlaybackQuality?.()?.totalVideoFrames??null;
  if(w&&h&&video.readyState>=2&&clock.next({presented,count,mediaTime:video.currentTime})){lastPicture=now;budget.frame(now);const f=read(small,sg,[0,0,1,1],w,h,256);
   const hints=handMotion.observe(session.handFrame?.(),tracker.current(now),performance.timeOrigin+now,w,h);tracker.see(f,now,[w/f.width,h/f.height],hints);
   const tracks=tracker.current(now);if(tracks.length&&budget.conditionDue(now,lastCondition,busy)){lastCondition=now;condition(tracks[conditionTurn++%tracks.length],w,h,now);}
   if(ready&&!busy&&now-last>=rest){
    const barcode=now-lastBarcode>2500&&turn>0&&turn%4===0&&turn!==lastBarcodeTurn,region=barcode?[0,0,1,1]:mirrorRegion(turn,session.regions?.()??[],tracks.map(t=>t.bbox.map((n,i)=>n/(i%2?h:w))),w/h);
    if(barcode){lastBarcode=now;lastBarcodeTurn=turn;}else turn++;
    // Barcode gets a separate turn. It never consumes a full-frame discovery index.
    const frame=read(large,lg,region,w,h,640),captured=tracker.pin();busy=true;let started=performance.now();
    (barcode?engine.barcode(frame):engine.names(frame,{live:true,policy:budget.secondaryPolicy(turn-1,tracks.length)})).then(result=>{
     if(!active()||w!==video.videoWidth||h!==video.videoHeight)return;
     const done=performance.now();rest=budget.detectorRest(done-started);
     if(barcode){const r=result.barcode,code=validGTIN(r?.text);if(code&&r.bbox&&done-captured<1000){const {x,y,width,height}=r.bbox,anchor=[(x+width/2)/frame.width,(y+height/2)/frame.height];if(anchor.every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
       if(lastLookup?.code!==code){lastLookup={code,promise:lookupProduct(code).catch(()=>null)};}lastLookup.promise.then(p=>{if(p&&active()&&lastLookup?.code===code&&performance.now()-captured<950&&performance.now()-lastPicture<250)barcodeItem={at:captured,id:'barcode',name:p.name,anchor,properties:p.ingredientNames.slice(0,3).map(name=>({name,detail:'Ingrediënt'})),condition:{label:'',parts:[],colours:[]}};});
     }}}else{const predictions=(result.predictions??[]).map(p=>TRAINED?{...p,signature:itemLook(vg,large,p)}:p).map(p=>sourcePrediction(p,region,w,h,frame.width,frame.height)).filter(Boolean);const contradictions=contradictingBoxes(result.rawShipped??result.predictions).map(p=>sourcePrediction(p,region,w,h,frame.width,frame.height)).filter(Boolean);tracker.accept(predictions,captured,done,[region[0]*w,region[1]*h,region[2]*w,region[3]*h],contradictions,[0,0,w,h]);}
    }).catch(()=>{report('failed');stop();}).finally(()=>{last=performance.now();busy=false;});
   }
  }
  if(now-Math.max(startedAt,lastPicture)>5000){report('failed');stop();return;}
  const items=mirrorObservations(tracker.current(now).map(t=>t.surface&&now-t.surface.fitTime>750?{...t,surface:null,condition:null}:t),data,w,h,now);if(barcodeItem&&now-barcodeItem.at<950)items.push(barcodeItem);report(ready?'ready':'loading',items);timer=setTimeout(loop,80);
 }
 try{report('loading');stream=session.borrow();video.hidden=false;if(!stream?.active)throw Error('Camera unavailable');video.srcObject=stream;await video.play();if(!active())return stop();startedAt=performance.now();if(presented!==null)videoCallback=video.requestVideoFrameCallback(countPicture);loop();const warm=await engine.ready();if(active()){video.dataset.productBackend=warm.backend;ready=true;report('ready');}}catch{report('failed');stop();}
}
