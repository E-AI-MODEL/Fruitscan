import {workerCall} from './worker-rpc.mjs';
import {mirrorRegion,sourcePrediction} from './mirror-focus.mjs';
import {MirrorTracker} from './mirror-tracker.mjs';
import {mirrorObservations} from './mirror-observations.mjs';
import {surfaceMask,visibleSurface} from './engine.js';
import {validGTIN,lookupProduct} from './products.js';
// The concurrent view does not run the standalone app's render/CT/molecule
// loops. One reduced current picture, one worker request, no queued images.
export async function startMirrorScanner(session,video,data,base){
 const call=workerCall(()=>new Worker(new URL('./mirror-detector-worker.js',import.meta.url),{type:'module'}),{timeout:12000});
 const make=()=>{const canvas=document.createElement('canvas');return [canvas,canvas.getContext('2d',{willReadFrequently:true})];};
 const [small,sg]=make(),[large,lg]=make(),[crop,cg]=make();
 const tracker=new MirrorTracker();let stopped=false,timer=0,stream=null,ready=false,busy=false,turn=0,last=-Infinity,lastVideo=-1,lastCondition=-Infinity,lastBarcode=-Infinity,lastLookup=null,barcodeItem=null,rest=260;
 const model=new URL('model/model.json',base).href,active=()=>!stopped&&stream?.active&&!document.hidden;
 const report=(state,items=[])=>{if(!stopped)session.present(items,state);};
 const stop=()=>{if(stopped)return;stopped=true;clearTimeout(timer);call.dispose();tracker.reset();stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;};
 addEventListener('pagehide',stop,{once:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{once:true});
 const read=(canvas,g,region,w,h,side)=>{const [x,y,rw,rh]=region,k=Math.min(1,side/Math.max(w*rw,h*rh)),cw=Math.max(1,Math.round(w*rw*k)),ch=Math.max(1,Math.round(h*rh*k));if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}g.drawImage(video,x*w,y*h,rw*w,rh*h,0,0,cw,ch);return g.getImageData(0,0,cw,ch);};
 function condition(t,w,h){const [x,y,bw,bh]=t.bbox,l=Math.max(0,x),u=Math.max(0,y),r=Math.min(w,x+bw),b=Math.min(h,y+bh);if(r-l<12||b-u<12)return;crop.width=crop.height=64;cg.drawImage(video,l,u,r-l,b-u,0,0,64,64);const pixels=cg.getImageData(0,0,64,64).data,mask=surfaceMask(pixels,64,64,t.class);t.condition=visibleSurface(pixels,64,64,t.class,mask);}
 function loop(){if(!active()){stop();return;}const now=performance.now(),w=video.videoWidth,h=video.videoHeight;
  if(w&&h&&video.readyState>=2&&video.currentTime!==lastVideo){lastVideo=video.currentTime;const f=read(small,sg,[0,0,1,1],w,h,256);tracker.see(f,now,[w/f.width,h/f.height]);
   const tracks=tracker.current(now);if(now-lastCondition>=350){lastCondition=now;for(const t of tracks.slice(0,4))condition(t,w,h);}
   if(ready&&!busy&&now-last>=rest){
    const barcode=now-lastBarcode>2500&&turn>0&&turn%4===0,region=barcode?[0,0,1,1]:mirrorRegion(turn,session.regions?.()??[],tracks.map(t=>t.bbox.map((n,i)=>n/(i%2?h:w))));
    if(barcode)lastBarcode=now;else turn++;
    // Barcode runs in a separate turn, not concurrently with the detector.
    if(barcode)turn++;
    const frame=read(large,lg,region,w,h,640),captured=tracker.pin();busy=true;let started=performance.now();
    call({url:model,frame:{pixels:frame.data,width:frame.width,height:frame.height},barcode},[frame.data.buffer]).then(result=>{
     if(!active()||w!==video.videoWidth||h!==video.videoHeight)return;
     const done=performance.now();rest=Math.max(160,Math.min(800,(done-started)*.28));
     if(barcode){const r=result.barcode,code=validGTIN(r?.text);if(code&&r.bbox&&done-captured<1000){const {x,y,width,height}=r.bbox,anchor=[(x+width/2)/frame.width,(y+height/2)/frame.height];if(anchor.every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
       if(lastLookup?.code!==code){lastLookup={code,promise:lookupProduct(code).catch(()=>null)};}lastLookup.promise.then(p=>{if(p&&active()&&performance.now()-captured<950)barcodeItem={at:captured,id:'barcode',name:p.name,anchor,properties:p.ingredientNames.slice(0,3).map(name=>({name,detail:'Ingrediënt'})),condition:{label:'',parts:[],colours:[]}};});
     }}}else{const predictions=(result.predictions??[]).map(p=>sourcePrediction(p,region,w,h,frame.width,frame.height)).filter(Boolean);tracker.accept(predictions,captured,done);}
    }).catch(()=>{report('failed');stop();}).finally(()=>{last=performance.now();busy=false;});
   }
  }
  const items=mirrorObservations(tracker.current(now),data,w,h,now);if(barcodeItem&&now-barcodeItem.at<950)items.push(barcodeItem);report(ready?'ready':'loading',items);timer=setTimeout(loop,80);
 }
 try{report('loading');stream=session.borrow();video.hidden=false;if(!stream?.active)throw Error('Camera unavailable');video.srcObject=stream;await video.play();if(!active())return stop();loop();const warm=await call({url:model},[],45000);if(active()){video.dataset.productBackend=warm.backend;ready=true;report('ready');}}catch{report('failed');stop();}
}
