import {mirrorSession} from './mirror-session.mjs';
import {liveView} from './live-view.js';
import {reviewed,atPoint,replaceOne,fitChoice,slideValue} from './selection.mjs';
import './style.css';
import './interface.css';
import data from '../data/fruit-knowledge.json';
import {texture,registerBanana,cameraPoint,registerSurface,warpReference,warpReferenceJob,stabilizeObservedFit} from './registration.js';
import {coverRect,track,visibleSurface} from './engine.js';
import {appearanceDistance} from './identity-tracking.mjs';
import {checkSurfaceContinuity,hasObservableContrast} from './surface-continuity.mjs';
import {seedMotion,transportMotion} from './motion-registration.mjs';
import {maskGeometry,visibleShape,renderSection,moleculeGlyph,peelMeter} from './xray.js';
import {references,exteriorReferences,referenceImage,referenceName,ReferenceViewer} from './references.js';
import {layerNames,partColours,fruitLabels,anchorPoint,placeLabel} from './overlay-labels.js';
import {validGTIN,lookupProduct,labelledCompounds,LocalBarcodeReader} from './products.js';
import {RoiScheduler,ROI_SIDE} from './roi-scheduler.mjs';
import {MotionRoiScheduler} from './motion-scheduler.mjs';
import {researchRoiEnabled,makeRoiInfer} from './roi-client.js';
import {instanceRecognitionEnabled,makeInstanceObserver,FRAME_SIDE} from './instance-client.mjs';
import {InstanceTracker} from './instance-tracks.mjs';
import {PictureClock,PICTURE_RULE} from './new-picture.mjs';
import {fitItem,wideBox,surfaceCondition,measured} from './surface-fit.mjs';
import {KINDS} from './outline.mjs';
import {TRAINED,MISSES,makeProductObserver,contourWorker,contourView,contourJob,steadyContour,itemLook} from './product-engine.mjs';
import {workerCall} from './worker-rpc.mjs';
import {rebind} from './item-identity.mjs';
import {ItemFollower,FOLLOW_SIDE,movedBox,isCurrent,heldItems,Streaks,lateItems,replacedItems,mayHaveContour} from './item-follow.mjs';
import {adaptiveObservedEnabled,makeAdaptiveInfer,AdaptiveObservationScheduler} from './adaptive-observation-client.mjs';
const $=id=>document.getElementById(id),stage=$('stage'),video=$('camera'),photo=$('photo'),overlay=$('overlay'),ctx=overlay.getContext('2d'),targetRoot=$('targets'),moleculeCanvas=$('molecule-canvas');
const mirror=mirrorSession();
const propertyRoot=document.createElement('div');propertyRoot.id='property-labels';stage.append(propertyRoot);
const detectCanvas=document.createElement('canvas'),detectCtx=detectCanvas.getContext('2d',{willReadFrequently:true});
const appearanceCanvas=document.createElement('canvas'),appearanceCtx=appearanceCanvas.getContext('2d',{willReadFrequently:true});appearanceCanvas.width=appearanceCanvas.height=32;
const crop=document.createElement('canvas'),cropCtx=crop.getContext('2d',{willReadFrequently:true});
const maskCanvas=document.createElement('canvas');
const refViewer=new ReferenceViewer($('reference-view'),$('reference-canvas'),$('reference-label'),$('ct-depth'),$('ct-projection'),$('reference-variant'));
const galleryViewer=new ReferenceViewer($('model-gallery'),$('gallery-canvas'),$('gallery-label'),$('gallery-depth'),$('gallery-projection'));
const galleryNames={apple:'Appel',avocado:'Avocado',banana:'Banaan',carrot:'Wortel',lemon:'Citroen',longpepper:'Puntpaprika',pear:'Peer',pumpkin:'Pompoen'};
function selectGallery(kind){$('gallery-name').textContent=galleryNames[kind];for(const b of $('gallery-choices').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));galleryViewer.show(kind,'exterior');}
for(const kind of Object.keys(exteriorReferences)){const b=document.createElement('button');b.type='button';b.dataset.kind=kind;b.textContent=galleryNames[kind];b.onclick=()=>selectGallery(kind);$('gallery-choices').append(b);}
$('models-start').onclick=()=>selectGallery('carrot');$('models-back').onclick=()=>galleryViewer.hide();
let automaticProduct=false,autoBarcodeBusy=null,autoBarcodeAt=0,autoBarcodeDisabledUntil=0;
// A read belongs to the camera or photo, and the mode, it was started in; another one need not wait for it.
// What a barcode picture belongs to: this source, this product scan and this stretch between two pauses. Both
// the reading and the lookup that follows from it count only while that is still the same.
const pictureOwner=()=>generation+':'+productGeneration+':'+pauses;
const stretch=()=>generation+':'+pauses,pictureClock=new PictureClock(),awaiting=()=>awaitingPicture!==null&&awaitingPicture===stretch();
let cameraLookup=false,awaitingPicture=null;
const sessionProducts=new Map();
let productMode=false,product=null,productGeneration=0,productBusy=false,barcodeReader=null,barcodeAt=0,productBox=null,productCode=null,productSeen=0;
const barcodeCanvas=document.createElement('canvas'),barcodeCtx=barcodeCanvas.getContext('2d',{willReadFrequently:true});
const productTag=document.createElement('button');productTag.id='product-tag';productTag.hidden=true;stage.append(productTag);productTag.onclick=()=>{$('inspector').hidden=false;};
const moleculeRoles={water:'Oplosmiddel en bestanddeel van cellen.',glucose:'Monosacharide; energiebron.',fructose:'Monosacharide; geeft zoete smaak.',sucrose:'Disacharide van glucose en fructose.',malic:'Organisch zuur; draagt bij aan zure smaak.',citric:'Organisch zuur; draagt bij aan zure smaak.',ascorbic:'Vitamine C; antioxidant.',oxalic:'Organisch zuur dat mineralen kan binden.',ethylene:'Plantengas; signaalstof bij rijping.',limonene:'Vluchtige terpeen; citrusaroma.','isoamyl-acetate':'Vluchtige ester; banaanaroma.','ethyl-butanoate':'Vluchtige ester; fruitaroma.',glycerol:'Polyol; kan vocht vasthouden.',sorbitol:'Suikeralcohol; zoetstof en vochtvasthouder.',lactose:'Disacharide; melksuiker.',caffeine:'Alkaloïde; stimuleert het centrale zenuwstelsel.',vanillin:'Aromastof met vanillegeur.'};
const anatomyText={apple:'Klokhuis · pitten',banana:'Vaatbundels · vruchtvlees',orange:'Partjes · sapblaasjes',pear:'Klokhuis · pitten',lemon:'Partjes · sapblaasjes',avocado:'Pit · vruchtvlees',carrot:'Buitenkant',pumpkin:'Buitenkant',longpepper:'Buitenkant'};
let lastCropScan=-Infinity;
let photoFill=false,example=false,manualId=0;
// The separate localhost benchmark measures raw detector output.
const suggested=t=>!verifier&&!reviewed(t,example);
const canDescribe=t=>!suggested(t)||!!t.preview;
// A recognised current object can receive species-level reference information without
// a human approval. This does not certify identity or spatial registration.
const liveReference=t=>mode==='live'&&!t.unseen&&t.identityLostAt!==t.seen&&isCurrent(t,performance.now(),1250);
const canVisualize=t=>canDescribe(t)||liveReference(t);
let returnToLive=false;
const quick=liveView({stage,summary:$('quick'),markers:$('peel-spots'),data,choose:openDetail,chooseLayer:(point,next)=>{if(mode==='live')setLayer(next);else openDetail(point,next);}});
const labelFor=kind=>data.fruits[kind].label;
const sectionName=kind=>data.fruits[kind]?.referenceKind==='exterior'?'Buitenkant':'Doorsnede';
function resetSource(demo=false){
 quick.reset();returnToLive=false;
 example=demo;
 if(automaticProduct||demo){
  automaticProduct=false;productMode=false;stage.classList.remove('product-active');
  $('product-mode').setAttribute('aria-pressed','false');
 }
 photoFill=false;photo.style.objectFit='contain';
 $('fit-photo').setAttribute('aria-pressed','false');$('fit-photo').textContent='Vul beeld';
 $('photo-matte').style.backgroundImage='none';
}
let manualBox=null,manualActive=false,modelPromise=null,modelState='idle',modelProgress=0,modelError=false,waitingModel=false,stream=null,mode='idle',busy=false,generation=0,tracks=[],selected=null,layer='scan',part=-1,moleculeId=null,scanOn=true,lastScan=0,lastCondition=null,photoUrl=null,projection=null,angleX=.3,angleY=.6,drag=null,spin=true;
const setStatus=t=>{$('status').textContent=t;stage.dataset.statusAlert=String(t==='Camera niet beschikbaar'||t==='Foto maximaal 20 MB');};
function modelStatus(){if(!productMode&&!manualActive&&!manualBox&&(mode==='idle'||waitingModel)){if(modelState==='loading')setStatus(modelProgress===0?'Herkenning voorbereiden…':modelProgress<100?'Herkenning laden '+modelProgress+'%…':'Herkenning starten…');else if(modelState==='ready'&&mode==='idle')setStatus('Klaar');else if(modelState==='failed')setStatus('Herkenning niet beschikbaar');}$('retry').hidden=modelState!=='failed';}
const rel=p=>new URL(p,document.baseURI).href;
// Research alternative for the detector call below; null in every ordinary session.
const verifier=instanceRecognitionEnabled(),engine=TRAINED&&!verifier&&!adaptiveObservedEnabled()&&!researchRoiEnabled();
// The product engine (product-engine.mjs) and the research recogniser give the same answers in form, so what follows an
// item, keeps it through a hand and measures it is one and the same.
const instanceObserver=verifier?makeInstanceObserver(rel('research-weights/')):engine?makeProductObserver(document.baseURI):null,instanceTracker=instanceObserver?new InstanceTracker():null,follower=instanceObserver?new ItemFollower():null,streaks=new Streaks(),followCanvas=follower?document.createElement('canvas'):null;let scanPause=260,pauses=0;
if(verifier)stage.dataset.instanceRecognition='enabled';if(engine)stage.dataset.productEngine='enabled';
const adaptiveObserved=!instanceObserver&&adaptiveObservedEnabled();
const adaptiveScheduler=adaptiveObserved?new AdaptiveObservationScheduler({infer:makeAdaptiveInfer(),cadenceMs:120,maxAgeMs:120}):null;
if(adaptiveObserved)stage.dataset.adaptiveObserved='enabled';
let adaptiveCursor=0;
const roiResearch=!instanceObserver&&!adaptiveObserved&&researchRoiEnabled();
const motionResearch=roiResearch&&new URLSearchParams(location.search).get('research-motion')!=='0';
const RoiClass=motionResearch?MotionRoiScheduler:RoiScheduler;
const roiScheduler=roiResearch?new RoiClass({infer:makeRoiInfer(rel('research-weights/')),cadenceMs:100,maxAgeMs:200}):null;
const roiFrame=document.createElement('canvas');let roiFrameGeneration=-1,roiFrameTimestamp=-1,roiFrameAt=-Infinity;
const roiCrop=roiResearch?document.createElement('canvas'):null;
const roiCtx=roiCrop?.getContext('2d',{willReadFrequently:true});
if(roiCrop)roiCrop.width=roiCrop.height=ROI_SIDE;
let roiCursor=0;
if(roiResearch)stage.dataset.contourResearch='enabled';if(motionResearch)stage.dataset.motionResearch='enabled';
const getSource=()=>mode==='live'||mode==='paused'?video:mode==='photo'?photo:null;
const intrinsic=source=>source===video?[video.videoWidth,video.videoHeight]:[photo.naturalWidth,photo.naturalHeight];
function sourceRect(source,w,h){const [iw,ih]=intrinsic(source);if(!iw||!ih||!w||!h)return null;if(source===video||photoFill)return coverRect(iw,ih,w,h);const scale=Math.min(w/iw,h/ih);return {x:(w-iw*scale)/2,y:(h-ih*scale)/2,width:iw*scale,height:ih*scale};}

const cap=(x,min,max)=>Math.max(min,Math.min(max,x));
// The stage is measured once per animation frame. Asking again after labels have moved makes the browser
// lay the page out again, for the same answer.
let frameSize=null;const stageSize=()=>frameSize??[stage.clientWidth,stage.clientHeight];
function size(){const [w,h]=stageSize(),d=Math.min(devicePixelRatio||1,2);if(overlay.width!==Math.round(w*d)||overlay.height!==Math.round(h*d)){overlay.width=Math.round(w*d);overlay.height=Math.round(h*d);}ctx.setTransform(d,0,0,d,0,0);return {w,h};}
function show(){
 const idle=mode==='idle';$('fit-photo').hidden=mode!=='photo';if(!idle){try{localStorage.setItem('eai-fruitscan-intro','1')}catch{}}stage.dataset.mode=mode;$('welcome').hidden=!idle;$('rail').hidden=idle;$('reticle').hidden=idle||mode==='opening';video.hidden=!(mode==='live'||mode==='paused');$('feed-canvas').hidden=video.hidden;photo.hidden=mode!=='photo';$('photo-matte').hidden=photo.hidden;
 $('freeze').hidden=mode!=='live'&&mode!=='paused';$('freeze').disabled=false;$('freeze').querySelector('span').textContent=mode==='paused'?'Verder':'Pauze';$('freeze').setAttribute('aria-label',mode==='paused'?'Beeld hervatten':'Beeld pauzeren');
 $('freeze').setAttribute('aria-pressed',String(mode==='paused'));$('freeze').querySelector('path').setAttribute('d',mode==='paused'?'m8 5 12 7-12 7z':'M9 5v14M15 5v14');
}
// Following itself stays in the page. In a worker it was measured to cost freshness: the work takes about
// a millisecond, but its answer waits for the busy page, so every picture was shown a frame later.
// Contours and barcodes, whose answer may come a little later, are worked out in workers where possible.
let surfaceCall=follower&&typeof Worker==='function'?engine?contourWorker(document.baseURI):workerCall(()=>new Worker(new URL('./surface-worker.js',import.meta.url),{type:'module'}),{timeout:2500}):null;
let feedKey=null;
// A camera picture covers its canvas and has nothing behind it; an opaque canvas need not be blended.
const PICTURE=follower?{alpha:false}:undefined;
function drawFeed(){if(video.hidden||video.readyState<2)return;const c=$('feed-canvas'),[w,h]=stageSize(),d=Math.min(devicePixelRatio||1,2),cw=Math.round(w*d),ch=Math.round(h*d);if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch;}const r=coverRect(video.videoWidth,video.videoHeight,cw,ch);if(!r)return;
 snapshotFrame();
 // Between two camera pictures the one on the screen is still right.
 if(follower){const key=[roiFrameAt,cw,ch].join();if(key===feedKey)return;feedKey=key;}
 c.getContext('2d',PICTURE).drawImage(roiFrame,r.x,r.y,r.width,r.height);
}
// The clock of a live camera runs on between two pictures, so at 60 refreshes a second currentTime makes every
// picture of a 30-a-second camera look new twice. The research path counts the pictures really presented. Without
// that signal, or when it stays away for 200 ms while the clock runs, the clock decides as before.
let presented=0,presentedAt=-Infinity,taken=-1;
if(follower&&video.requestVideoFrameCallback){const count=()=>{presented++;presentedAt=performance.now();video.requestVideoFrameCallback(count);};video.requestVideoFrameCallback(count);}
const samePicture=()=>roiFrameTimestamp===video.currentTime||taken===presented&&performance.now()-presentedAt<200;
function snapshotFrame(){
 const changed=roiFrame.width!==video.videoWidth||roiFrame.height!==video.videoHeight;
 if(changed){roiFrame.width=video.videoWidth;roiFrame.height=video.videoHeight;}
 // A single native snapshot serves both the displayed frame and its measurements.
 // Reuse it for repeated RAFs within one camera frame (including a freeze).
 if(!awaiting()&&(changed||roiFrameGeneration!==generation||!samePicture())){taken=presented;roiFrame.getContext('2d',PICTURE).drawImage(video,0,0);roiFrameGeneration=generation;roiFrameTimestamp=video.currentTime;roiFrameAt=performance.now();if(follower)followItems();}
}
let realOpacity=1,xrayOpacity=1;function applyView(){
 const active=xrayOpacity>0;overlay.style.opacity=String(xrayOpacity);$('feed-canvas').style.opacity=String(realOpacity);photo.style.opacity=String(realOpacity);$('photo-matte').style.opacity=String(realOpacity);
 targetRoot.style.opacity=String(xrayOpacity);propertyRoot.style.opacity=String(xrayOpacity);productTag.style.opacity=String(xrayOpacity);
 scanOn=active;targetRoot.hidden=!active;propertyRoot.hidden=!active;$('scan-layer').dataset.scanVisible=String(active);$('real-value').textContent=Math.round(realOpacity*100)+'%';$('xray-value').textContent=Math.round(xrayOpacity*100)+'%';if(productMode)positionProductTag();else renderTargets();
}
const dockNames=['dock-bar','source-dock','layer-dock','view-dock'];
let activeDock='dock-bar',menuClosed=false;
function openDock(name='dock-bar'){
 activeDock=name;for(const id of dockNames)$(id).hidden=id!==name;
 for(const [id,dock] of [['source-switch','source-dock'],['layer-switch','layer-dock'],['scan-layer','view-dock']])$(id).setAttribute('aria-expanded',String(name===dock&&!menuClosed));
}
function hideViewDock(){openDock();}
$('fit-photo').onclick=()=>{
 if(mode!=='photo')return;
 photoFill=!photoFill;
 photo.style.objectFit=photoFill?'cover':'contain';
 $('fit-photo').setAttribute('aria-pressed',String(photoFill));
 $('fit-photo').textContent=photoFill?'Hele foto':'Vul beeld';
 if(productMode){positionProductTag();renderProductProperties();}else renderTargets();
};
$('real-opacity').oninput=e=>{realOpacity=Number(e.target.value);applyView();};$('xray-opacity').oninput=e=>{xrayOpacity=Number(e.target.value);applyView();};
$('view-back').onclick=hideViewDock;$('source-switch').onclick=()=>openDock('source-dock');$('source-back').onclick=()=>openDock();
function setMenu(closed){menuClosed=closed;stage.dataset.menuHidden=String(closed);$('panel-toggle').setAttribute('aria-expanded',String(!closed));$('panel-toggle').setAttribute('aria-label',closed?'Menu openen':'Menu verbergen');openDock();}
$('panel-toggle').onclick=()=>setMenu(!menuClosed);
function closeDetails(){
 const play=returnToLive;
 returnToLive=false;
 dismiss();
 if(play&&mode==='paused'){clear();pause();}
}
function dismiss(){
 if(tracks.some(t=>t.preview||t.patch)){
  tracks=tracks.filter(t=>!t.patch);
  for(const t of tracks)delete t.preview;
  layer='scan';syncLayerRail();stage.dataset.swipe='false';
 }
 const resumePhoto=manualBox&&mode==='photo'&&!manualActive&&!tracks.length&&!modelError;stage.dataset.inspectorTop='false';refViewer.hide();manualBox=null;$('manual-pane').hidden=true;selected=null;$('inspector').hidden=true;renderTargets();if(resumePhoto)detect();}
function clear(){
 quick.reset();returnToLive=false;
 $('scan-note').hidden=$('change-kind').hidden=true;
 stage.dataset.inspectorTop='false';
 instanceTracker?.reset();streaks.reset();follower?.reset();adaptiveScheduler?.invalidate();roiScheduler?.invalidate();lastCropScan=-Infinity;propertyRoot.replaceChildren();layer=productMode?'nutrition':'scan';productLines=[];syncLayerRail();refViewer.hide();productGeneration++;productBusy=false;product=null;productBox=null;productCode=null;productTag.hidden=true;$('product-pane').hidden=true;$('source-panel').hidden=false;$('layer-tabs').hidden=false;manualBox=null;manualActive=false;$('manual-pane').hidden=true;tracks=[];selected=null;projection=null;lastCondition=null;targetRoot.replaceChildren();$('inspector').hidden=true;}
function stopStream(){if(stream)for(const track of stream.getTracks())track.stop();stream=null;video.srcObject=null;}
function model(){
 if(modelPromise)return modelPromise;
 modelState='loading'; modelError=false;modelProgress=0;modelStatus();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),45000);
 modelPromise=(async()=>{
   const [tf,cocoSsd]=await Promise.all([import('@tensorflow/tfjs'),import('@tensorflow-models/coco-ssd')]);
   await tf.ready();
   const io=tf.io.browserHTTPRequest(rel('model/model.json'),{requestInit:{signal:controller.signal,cache:'force-cache'},onProgress:p=>{modelProgress=Math.round(p*100);modelStatus();}});
   // COCO's loader forwards the IOHandler to loadGraphModel. Reuse its exact
   // model and post-processing; the UI and source-bound logic remain independent.
   const detector=await cocoSsd.load({base:'lite_mobilenet_v2',modelUrl:io});
   modelState='ready';modelStatus();return detector;
 })().catch(e=>{modelPromise=null;modelState='failed';modelError=true;modelStatus();throw e;}).finally(()=>clearTimeout(timeout));
 return modelPromise;
}
// The engine is opened when it is first needed, as the shipped detector is, not when somebody opens the page.
async function openEngine(){
 busy=waitingModel=true;modelError=false;modelState='loading';modelStatus();
 try{await instanceObserver.ready();modelState='ready';practise();}catch(e){console.warn('Herkenning:',String(e));modelError=true;modelState='failed';}
 modelStatus();busy=waitingModel=false;if(!modelError&&!['idle','paused'].includes(mode))detect(generation);
}
function warmModel(){if(engine){if(modelState!=='ready'&&!waitingModel)openEngine();return;}if(instanceObserver){if(!modelError){modelState='ready';modelStatus();}return;}if(!modelPromise&&!modelError)model().catch(e=>console.warn('Herkenning:',String(e)));}
// Research path: a worker that failed stays broken until it is replaced. The button goes at once, so that a second
// press cannot end the new worker while it is at work.
function recoverObserver(){modelError=false;if(!instanceObserver)return;instanceObserver.restart();modelState=engine?'idle':'ready';modelStatus();}
function retryModel(){recoverObserver();lastScan=0;if(manualActive||manualBox)clear();if(mode==='paused')pause();if(mode==='idle')warmModel();else detect(generation);}
// While the first analysis is still on its way the surface worker gets its code ready.
let practised=false;function practise(){if(practised||!surfaceCall)return;practised=true;surfaceCall({rounds:6},[],20000).catch(e=>{contourFailed(e);});}
async function openCamera(){if(mirror){const media=mirror.borrow();if(!media?.active)throw Error('Camera niet beschikbaar');return media;}if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera heeft HTTPS en toestemming nodig');return navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});}
function cameraFailed(e){stopStream();mode='idle';show();setStatus('Camera niet beschikbaar');if(productMode)openProduct();console.warn(e);}
async function switchCamera(){const token=++generation;resetSource();stopStream();clear();if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null}mode='opening';setMenu(false);show();setStatus('Camera openen…');try{const s=await openCamera();if(token!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(token!==generation)return;mode='live';show();setStatus('Camera actief');if(productMode)openProduct();else if(modelError)recoverObserver();if(!engine)practise();await detect(token);}catch(e){if(token!==generation)return;cameraFailed(e);}}
function setPhotoMatte(){const c=document.createElement('canvas');c.width=c.height=12;const g=c.getContext('2d',{willReadFrequently:true});try{g.drawImage(photo,0,0,12,12);const a=g.getImageData(0,0,12,12).data,tot=[0,0,0];let n=0;for(let y=0;y<12;y++)for(let x=0;x<12;x++)if(x===0||x===11||y===0||y===11){const i=(y*12+x)*4;if(a[i+3]<128)continue;for(let j=0;j<3;j++)tot[j]+=a[i+j];n++;}if(n)$('photo-matte').style.backgroundColor='rgb('+tot.map(v=>Math.round(v/n)).join(',')+')';}catch{$('photo-matte').style.backgroundColor='#222a2e';}}
async function usePhoto(url,objectUrl=false){const token=++generation;resetSource(url===rel('fixtures/banana-single.jpg'));stopStream();clear();if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=objectUrl?url:null;mode='photo';setMenu(false);show();setStatus('Foto openen…');try{await new Promise((resolve,reject)=>{photo.onload=resolve;photo.onerror=reject;photo.src=url;if(photo.complete&&photo.naturalWidth)resolve();});if(generation!==token)return;setPhotoMatte();
 $('photo-matte').style.backgroundImage='url("'+photo.src+'")';
 if(productMode){openProduct();setStatus('Zoek een barcode');await scanBarcode();}
 else{
  await discoverBarcode();
  if(token!==generation||productMode||manualActive||manualBox)return;
  if(modelError){setStatus('Tik op de foto om zelf te kiezen');return;}
  await detect(token);
 }}catch(e){if(generation===token){setStatus('Foto of model niet beschikbaar');console.warn(e)}}}
// Crop from the exact immutable detector canvas that produced the observation.
function detectionSource(source,iw,ih){return source===video&&roiFrameGeneration===generation&&roiFrame.width===iw&&roiFrame.height===ih?roiFrame:source;}
// Research path only: every new camera frame moves the recognised items to where they are in it.
function followItems(){
 if(productMode||awaiting()||!['live','paused'].includes(mode))return;const iw=roiFrame.width,ih=roiFrame.height,k=Math.min(1,FOLLOW_SIDE/Math.max(iw,ih)),w=Math.max(1,Math.round(iw*k)),h=Math.max(1,Math.round(ih*k));if(!iw||!ih)return;
 if(followCanvas.width!==w||followCanvas.height!==h){followCanvas.width=w;followCanvas.height=h;}
 const g=followCanvas.getContext('2d',{willReadFrequently:true});g.drawImage(roiFrame,0,0,w,h);follower.see(g.getImageData(0,0,w,h),roiFrameAt,[iw/w,ih/h]);for(const t of tracks)placeFollowed(t);
}
function placeFollowed(t){
 const f=t.manual?null:follower.now(t.id);if(!f)return;t.unseen=f.lost;if(f.lost)return;t.followedAt=roiFrameAt;const from=t.bbox,to=f.bbox;
 if(t.surface?.box)t.surface.box=movedBox(t.surface.box,from,to);if(t.neighbours)t.neighbours=t.neighbours.map(b=>movedBox(b,from,to));t.bbox=to;
}
const detectedAppearance=p=>itemLook(appearanceCtx,detectCanvas,p);
// Research path: the photo that was asked for while another analysis was still on its way.
let photoDue=null;
async function detect(token=generation){if(productMode){scanBarcode();return;}if(instanceObserver&&busy&&mode==='photo')photoDue=pictureOwner();if(busy||modelError||manualActive||mode==='photo'&&manualBox)return;if(instanceObserver)return detectInstances(token);const source=getSource();if(!source||token!==generation)return;const [startW,startH]=intrinsic(source);if(!startW||!startH||awaiting()&&source===video)return;busy=true;let taken=null;try{waitingModel=true;modelStatus();const m=await model();waitingModel=false;if(token!==generation||mode==='paused'||manualActive||mode==='photo'&&manualBox||productMode||awaiting()&&source===video)return;const [iw,ih]=intrinsic(source);if(!iw||!ih)return;
 // From here on there is a picture. What it shows counts only while nothing came between: no pause, other source,
 // product scan or choice by hand, also when that is already over again.
 taken=pictureOwner();const over=()=>taken!==pictureOwner()||mode==='paused'||manualActive||mode==='photo'&&manualBox||productMode||intrinsic(source)[0]!==iw||intrinsic(source)[1]!==ih;if(mode==='photo')setStatus('Scannen…');const scale=Math.min(1,640/Math.max(iw,ih));detectCanvas.width=Math.max(1,Math.round(iw*scale));detectCanvas.height=Math.max(1,Math.round(ih*scale));let shown=detectionSource(source,iw,ih);detectCtx.drawImage(shown,0,0,detectCanvas.width,detectCanvas.height);let observedAt=shown===roiFrame?roiFrameAt:performance.now();const predictions=await m.detect(detectCanvas,mode==='live'?40:20,.50);if(over())return;const sx=iw/detectCanvas.width,sy=ih/detectCanvas.height;let normalized=predictions.map(p=>({...p,observedAt,signature:detectedAppearance(p),bbox:p.bbox.map((n,i)=>n*(i%2===0?sx:sy))}));
 if(mode==='live')quick.observe(normalized,performance.now());
 // Only when the full frame has no confident supported fruit, try a bounded
 // central crop with the same model. Keep source-pixel coordinates; a cropped
 // visual prior never creates an identity without an actual model detection.
 if(!normalized.some(p=>['apple','banana','orange','carrot'].includes(p.class)&&p.score>=.58)&&Math.max(iw,ih)>=420&&(mode!=='live'||performance.now()-lastCropScan>=1000)){lastCropScan=performance.now();const cw=iw*.68,ch=ih*.68,cx=(iw-cw)/2,cy=(ih-ch)/2,k=Math.min(1,640/Math.max(cw,ch));detectCanvas.width=Math.round(cw*k);detectCanvas.height=Math.round(ch*k);shown=detectionSource(source,iw,ih);detectCtx.drawImage(shown,cx,cy,cw,ch,0,0,detectCanvas.width,detectCanvas.height);observedAt=shown===roiFrame?roiFrameAt:performance.now();const cropped=await m.detect(detectCanvas,20,.50);if(over())return;const rx=cw/detectCanvas.width,ry=ch/detectCanvas.height;normalized=cropped.filter(p=>p.bbox[0]>2&&p.bbox[1]>2&&p.bbox[0]+p.bbox[2]<detectCanvas.width-2&&p.bbox[1]+p.bbox[3]<detectCanvas.height-2).map(p=>({...p,observedAt,signature:detectedAppearance(p),bbox:[cx+p.bbox[0]*rx,cy+p.bbox[1]*ry,p.bbox[2]*rx,p.bbox[3]*ry]}));
  // The rescue crop has its own current observation: the quick layer must see it too.
  if(mode==='live')quick.observe(normalized,performance.now());
 }
 const prior=new Map(tracks.map(t=>[t.id,t.adaptiveBase||t.surface]));const approvals=new Set(tracks.filter(t=>t.confirmed&&t.identityLostAt!==t.seen&&!t.unseen).map(t=>t.id));
 tracks=track(tracks,normalized,performance.now(),.58);
 for(const t of tracks){
  t.surface=extractSurface(source,t,prior.get(t.id));t.condition=measureSurface(source,t);
  t.confirmed=approvals.has(t.id)&&t.identityAssociation==='continued'&&!t.geometryAmbiguous&&t.identityLostAt!==t.seen;
 }
 if(manualBox?.id!=null&&!tracks.some(t=>t.id===manualBox.id&&t.identityLostAt!==t.seen))dismiss();if(selected&&!tracks.some(t=>t.id===selected&&canVisualize(t)&&t.identityLostAt!==t.seen)){selected=null;refViewer.hide();$('inspector').hidden=true;}const t=tracks.find(t=>t.id===selected);if(t){lastCondition=t.condition;if(layer==='condition')paintCondition(t);}
 lastScan=performance.now();
 setStatus(mode==='live'?'Live':tracks.length?'Herkend':'Tik op een vrucht');
 renderTargets();
 }catch(e){if(token===generation&&(taken===null||taken===pictureOwner())){console.warn(e);if(!manualActive&&!manualBox)setStatus('Tik op een object of laad opnieuw');lastScan=performance.now()+4000;}}finally{waitingModel=false;busy=false;
 // The camera asks again by itself, a photo does not.
 if(token!==generation&&mode!=='idle'&&mode!=='paused'||mode==='photo'&&!productMode&&!manualActive&&!manualBox&&taken!==null&&taken!==pictureOwner())queueMicrotask(()=>detect(generation));}}
// Same frame snapshot, guards and track contract as detect(); only the recogniser and
// the identity memory differ. Items that are not whole keep their name without a fit.
// The middle of the same picture, larger, for when the whole gives nothing: cut now, because the camera goes on. Live at most once
// a second and only while there is no name.
let middleAt=-Infinity;const middleCanvas=document.createElement('canvas');
function middleOf(shown,iw,ih){
 if(!engine||tracks.length||Math.max(iw,ih)<420||mode==='live'&&performance.now()-middleAt<1000)return null;middleAt=performance.now();
 const w=iw*.68,h=ih*.68,box=[(iw-w)/2,(ih-h)/2,w,h],k=Math.min(1,640/Math.max(w,h)),width=middleCanvas.width=Math.round(w*k),height=middleCanvas.height=Math.round(h*k),g=middleCanvas.getContext('2d',{willReadFrequently:true});
 g.drawImage(shown,...box,0,0,width,height);return {pixels:g.getImageData(0,0,width,height).data,width,height,box};
}
async function detectInstances(token){
 if(engine&&modelState!=='ready')return openEngine();
 const source=getSource(),owner=pictureOwner();if(!source||token!==generation||awaiting()&&source===video)return;
 // Until a new photo has loaded, the element still holds the one before it; usePhoto asks again when it is there.
 if(source===photo&&!photo.complete)return;const [iw,ih]=intrinsic(source);if(!iw||!ih)return;busy=true;
 try{setStatus('Scannen…');const scale=Math.min(1,(instanceObserver.side??FRAME_SIDE)/Math.max(iw,ih)),width=Math.max(1,Math.round(iw*scale)),height=Math.max(1,Math.round(ih*scale));detectCanvas.width=width;detectCanvas.height=height;
  // The very first analysis needs a frame of its own too, or its items cannot be followed.
  if(source===video&&detectionSource(source,iw,ih)!==roiFrame)drawFeed();
  const shown=detectionSource(source,iw,ih);detectCtx.drawImage(shown,0,0,width,height);const observedAt=shown===roiFrame?roiFrameAt:performance.now(),pixels=detectCtx.getImageData(0,0,width,height).data;if(shown===roiFrame)follower.pin();
  const r=await instanceObserver.observe({pixels,width,height},{sourceWidth:iw,sourceHeight:ih,live:mode==='live',time:observedAt,generation:owner,middle:middleOf(shown,iw,ih)});
  // A picture from before a pause, another source or the product scan says nothing about what is there after it.
  if(owner!==pictureOwner()||mode==='paused'||manualActive||productMode||intrinsic(source)[0]!==iw||intrinsic(source)[1]!==ih)return;
  const named=r.instances.map(p=>({...p,observedAt,signature:detectedAppearance({class:p.class,bbox:p.bbox.map((v,i)=>v*(i%2?height/ih:width/iw))})})),prior=new Map(tracks.map(t=>[t.id,t.surface])),others=[...named,...r.withheld.filter(p=>p.detectorScore>=.3)].map(p=>p.bbox);
  if(engine&&mode==='live')quick.observe(r.located.map(p=>({...p,observedAt})),performance.now());
  // A photo does not age; a camera frame counts from its capture, not from the end of the analysis.
  const done=performance.now(),known=source===video&&follower.pinnedAt===observedAt;
  const placed=new Map(tracks.map(t=>[t.id,{class:t.class,bbox:t.bbox,askedAt:t.askedAt,box:measured(t.surface)&&!t.unseen&&t.identityLostAt!==t.seen?t.surface.box:null,condition:t.condition}]));
  // Match place with place at the same moment: where was each known item in the analysed frame?
  if(known)for(const t of tracks){const b=follower.pinnedBox(t.id);if(b){t.bbox=t.observedBox=b;t.velocity=[0,0];}}
  // Who is who, on what the analysed picture itself shows; only items that were never seen free of others,
  // and so have no look to compare, are left to the older rule.
  const links=known?rebind({known:[...tracks,...instanceTracker.hidden],instances:named,follower,time:observedAt}):null;
  if(known)for(const id of replacedItems([...tracks,...instanceTracker.hidden].filter(t=>!follower.known(t.id)),follower,named))instanceTracker.forget(id);
  tracks=instanceTracker.update(named,done,source===video?observedAt:done,links);for(const t of tracks)t.neighbours=others.filter(b=>b.some((v,i)=>v!==t.bbox[i]));
  // The picture has moved on since the analysed frame: go to where each item is now.
  if(known){const lost=instanceTracker.hidden,held=heldItems(engine?lost.filter(t=>streaks.firm(t.id)):lost,{pinned:id=>follower.pinnedBox(id),instances:named,withheld:r.withheld,now:done}).concat(lateItems(instanceTracker.active,tracks,{pinned:id=>follower.pinnedBox(id),now:done}));streaks.note(tracks,lost);follower.anchor(tracks,held,instanceTracker.hidden);tracks=[...tracks,...held];for(const t of tracks)placeFollowed(t);}
  if(source===video)answerAge=done-observedAt;
  // While names are only held, the next analysis is what they wait for.
  const waiting=known&&(tracks.some(t=>t.seen<observedAt)||!!links.wait.size);
  // With a worker the page measures no contour itself: seven new items at once would stop the picture for a
  // second on a slow phone. A name is there at once, its contour as soon as it has been measured.
  let carried=0;for(const t of tracks){const old=prior.get(t.id),on=known&&surfaceCall?placed.get(t.id):null;
   if(on?.class===t.class)t.askedAt=on.askedAt;
   if(on?.box&&on.class===t.class&&t.form==='whole'&&!t.geometryAmbiguous&&!t.unseen){t.surface=old;t.condition=on.condition;old.box=movedBox(on.box,on.bbox,t.bbox);carried++;continue;}
   if(known&&surfaceCall){t.surface=null;t.condition=surfaceCondition(null);carried++;continue;}
   if(engine&&surfaceCall){t.surface=null;t.condition=surfaceCondition(null);continue;}
   t.surface=extractSurface(source,t,old);t.condition=measureSurface(source,t);if(known&&old?.section&&t.surface)keepPicture(t.surface,old);}
  if(engine&&source===photo&&!await measurePhoto(source,owner))return;
  if(selected&&!tracks.some(t=>t.id===selected&&canVisualize(t)&&t.identityLostAt!==t.seen)){selected=null;refViewer.hide();$('inspector').hidden=true;}const t=tracks.find(t=>t.id===selected);if(t){lastCondition=t.condition;if(layer==='condition')paintCondition(t);}
  if(known)lastGeometry=carried?-Infinity:performance.now();
  // Rest in proportion to the measured load, as the Anatomiespiegel frame scheduler does.
  scanPause=waiting?0:Math.min(260,Math.max(30,r.ms*.25));stage.dataset.instanceStats=JSON.stringify({backend:r.backend,at:Math.round(known?roiFrameAt:observedAt),captured:Math.round(observedAt),ms:Math.round(r.ms),verified:r.verified,located:r.located.length,withheld:r.withheld.length,reasons:r.withheld.filter(p=>p.detectorScore>=.3).map(p=>[p.reason,+p.confidence.toFixed(2),...p.bbox.map(Math.round)]),instances:tracks.filter(t=>!t.unseen).map(t=>({id:t.id,class:t.class,form:t.form,confidence:+t.confidence.toFixed(3),bbox:t.bbox.map(Math.round),overlay:t.surface?.origin??null}))});
  lastScan=performance.now();setStatus(engine?mode==='live'?'Live':tracks.length?'Herkend':'Tik op een vrucht':tracks.length?`${tracks.length} ${tracks.length===1?'object':'objecten'}`:'Zoek fruit of groente');renderSoon();
 }catch(e){console.warn(e);
  // The failure of an analysis that no longer counts is not one of what is on the screen now: that gets a new worker.
  if(owner!==pictureOwner())instanceObserver.restart();else{modelError=true;modelState='failed';modelStatus();setStatus('Herkenning niet beschikbaar');}
 }finally{busy=false;
  // The camera asks again by itself. A photo does not: the same one once more, or the next one if it had to wait.
  const again=mode==='photo'?!productMode&&!manualActive&&!manualBox&&owner!==pictureOwner()&&(token===generation||photoDue===pictureOwner()):token!==generation&&mode!=='idle'&&mode!=='paused';
  photoDue=null;if(again)queueMicrotask(()=>detect(generation));}
}
// A photo stands still: all its contours at once, by the same worker as in the camera. False: overtaken.
async function measurePhoto(source,owner){
 const asked=tracks.map(t=>({t,view:surfaceView(source,t)})).filter(q=>q.view).slice(0,12);if(!asked.length||!surfaceCall)return true;
 try{const jobs=asked.map(({t,view:{crop,...rest}})=>({...contourJob(rest,{...t,surface:null},{...rest,fitTime:performance.now()}),crops:[{box:rest.box,pixels:crop(rest.box)}]})),{fits}=await surfaceCall({jobs},jobs.map(j=>j.crops[0].pixels.buffer));
  if(owner!==pictureOwner())return false;asked.forEach(({t},i)=>{const {surface,condition}=fits[i];if(!surface.lost){t.surface=surface;t.condition=condition;}});
 }catch(e){contourFailed(e);return owner===pictureOwner();}
 return true;
}
// What a contour is measured from: the pixels of the item in the picture on the screen.
function surfaceView(source,t){
 if(!source||!mayHaveContour(t))return null;
 const [iw,ih]=intrinsic(source),view=contourView(t,{width:iw,height:ih,epoch:[generation,productGeneration,mode],...(engine?{}:{pad:t.class==='banana'?.13:0})});if(!view)return null;const {side}=view;
 const shown=source===video?roiFrameGeneration===generation&&roiFrame.width===iw&&roiFrame.height===ih?roiFrame:null:source;
 if(!shown)return null;
 const pixels=b=>{crop.width=side;crop.height=side;cropCtx.drawImage(shown,...b,0,0,side,side);return cropCtx.getImageData(0,0,side,side).data;};
 return {...view,crop:pixels,mode,observedFrame:source===video?roiFrameTimestamp:generation};
}
function extractSurface(source,t,previous=null){
 // The page itself has only the colour rule. For what the outline model knows that is no second opinion.
 if(engine&&!t.manual&&KINDS.includes(t.class))return null;
 const view=surfaceView(source,t);if(!view)return null;const pixels=view.crop(view.box),fit=fitItem({...view,pixels,item:t,previous,fitTime:performance.now()});
 if(fit.lost){t.identityLostAt=t.seen;return null;}return fit;
}
// The optional learned contour is conditioned on an existing detector track only.
// Pixel snapshots are recaptured before admission and before each overlay draw.
function roiSnapshot(t,now=performance.now()){
 if(!roiScheduler||productMode||manualActive||t?.manual||t?.geometryAmbiguous||t?.identityLostAt===t?.seen||!t||!['live','photo','paused'].includes(mode)||mode==='live'&&now-t.seen>1100)return null;
 const source=getSource();if(!source)return null;const [iw,ih]=intrinsic(source);if(!iw||!ih)return null;
 const [x,y,w,h]=t.bbox,pad=.12,x0=cap(x-w*pad,0,iw),y0=cap(y-h*pad,0,ih),x1=cap(x+w*(1+pad),0,iw),y1=cap(y+h*(1+pad),0,ih);
 if(x1-x0<12||y1-y0<12||w<12||h<12)return null;const box=[x0,y0,x1-x0,y1-y0];
 if(source===video&&(roiFrameGeneration!==generation||roiFrame.width!==iw||roiFrame.height!==ih))return null;
 try{roiCtx.drawImage(source===video?roiFrame:source,...box,0,0,ROI_SIDE,ROI_SIDE);const pixels=roiCtx.getImageData(0,0,ROI_SIDE,ROI_SIDE).data;return {id:t.id,mode,box,pixels,key:JSON.stringify([generation,productGeneration,mode,t.id,t.class,t.seen,iw,ih,...box])};}catch{return null;}
}
function roiSurface(s,mask,kind,origin='roi',previous=null){if(!hasObservableContrast(s.pixels,mask))return {identityLost:true};const {box,pixels}=s,side=ROI_SIDE,shape=maskGeometry(mask,box[2]/box[3],[0,0,1,1],kind==='banana'?42:18),fitTime=performance.now();let registration=kind==='banana'?registerBanana(mask,shape,box[2]/box[3]):registerSurface(mask,shape,box[2]/box[3],kind);if(origin==='roi'&&previous?.origin==='roi'&&previous.identityKey===s.key&&registration?.valid){
  if(s.mode==='live'&&fitTime-previous.fitTime<=200&&checkSurfaceContinuity(previous.pixels,previous.mask,pixels,mask).lost)return {identityLost:true};
  registration=stabilizeObservedFit(registration,previous.registration,mask,fitTime,box,previous.fitTime,previous.box);
 }return registration?.valid?{pixels,mask,side,box,shape,registration,fitTime,origin,identityKey:s.key}:null;}
function resetResearchContour(){if(!roiScheduler)return;roiScheduler.invalidate();const source=getSource();let changed=false;for(const t of tracks){t.roiEntry=null;t.lastDirectRoi=null;if(['roi','motion'].includes(t.surface?.origin)){t.surface=source?extractSurface(source,t):null;t.condition=source?measureSurface(source,t):null;changed=true;}}if(changed)renderTargets();}
function refreshResearchContours(time){
 if(!roiScheduler)return;const source=getSource(),eligible=tracks.slice(0,3).filter(t=>source&&!productMode&&!manualActive&&!t.manual&&!t.geometryAmbiguous&&t.identityLostAt!==t.seen&&['live','photo','paused'].includes(mode)&&!(mode==='live'&&time-t.seen>1100));roiScheduler.prune(eligible.map(t=>t.id));
 let changed=false;const requests=[];
 for(const t of tracks){
  const s=eligible.includes(t)?roiSnapshot(t,time):null,c=s?roiScheduler.observe(s):null;
  if(['roi','motion'].includes(t.surface?.origin)&&(!c||t.roiEntry!==c)){t.surface=s?extractSurface(source,t):null;t.condition=s?measureSurface(source,t):null;t.roiEntry=null;changed=true;}
  if(c&&c.mask&&(t.roiEntry!==c||!['roi','motion'].includes(t.surface?.origin)&&t.roiFitValid)){
   const surf=roiSurface(c.snapshot,c.mask,t.class,c.origin||'roi',t.lastDirectRoi);t.roiEntry=c;t.roiFitValid=!!surf&&!surf.identityLost;
   if(surf?.identityLost){t.identityLostAt=t.seen;t.surface=null;if(selected===t.id){selected=null;refViewer.hide();$('inspector').hidden=true;}t.condition={state:'unknown',reason:'waarneming veranderd'};changed=true;continue;}
   if(surf){if(surf.origin==='roi')t.lastDirectRoi=surf;t.surface=surf;t.condition=measureSurface(source,t);changed=true;}
  }else if(c&&!c.mask){t.roiEntry=c;t.roiFitValid=false;}
  if(s&&(!c||c.origin==='motion'))requests.push(s);
 }
 // A single in-flight job; no queued frames. Round-robin among current eligible tracks.
 if(requests.length){const s=requests[roiCursor%requests.length];if(roiScheduler.request(s,()=>{const t=tracks.find(t=>t.id===s.id);return roiSnapshot(t);}))roiCursor++;}
 if(changed){const t=tracks.find(t=>t.id===selected);if(t){lastCondition=t.condition;if(layer==='condition')paintCondition(t);}if(tracks.length===1&&['roi','motion'].includes(tracks[0].surface?.origin)&&$('status').textContent==='Richt op één banaan')setStatus('1 object');renderTargets();}
 stage.dataset.roiStats=JSON.stringify(roiScheduler.stats);
}

// A current-frame refinement may temporarily replace only the displayed surface.
// The original colour surface always remains the baseline used for identity and
// motion. A changed frame, detector observation or source restores that baseline.
function restoreAdaptiveDisplay(t){
 if(!t.adaptiveBase)return false;
 t.surface=t.adaptiveBase;t.condition=t.adaptiveBaseCondition;t.adaptiveBase=null;t.adaptiveBaseCondition=null;t.adaptiveEntry=null;return true;
}
function resetAdaptiveContour(){
 if(!adaptiveScheduler)return;
 adaptiveScheduler.invalidate();let changed=false;for(const t of tracks)if(restoreAdaptiveDisplay(t))changed=true;
 if(changed)renderTargets();
}
function adaptiveSnapshot(t){
 if(!adaptiveScheduler||!t||productMode||manualActive||t.manual||t.geometryAmbiguous||t.identityLostAt===t.seen||!['photo','paused','live'].includes(mode)||mode==='live'&&performance.now()-t.seen>1100)return null;
 const source=getSource(),base=t.adaptiveBase||t.surface,frame=source===video?roiFrameTimestamp:generation;
 if(!source||base?.origin!=='colour'||!base.registration?.valid||!base.mask||!base.pixels||base.observedFrame!==frame||source===video&&roiFrameGeneration!==generation)return null;
 return {id:t.id,key:JSON.stringify([generation,productGeneration,mode,t.id,t.class,t.seen,base.identityKey]),frame,mode,kind:t.class,signature:t.signature,base};
}
function refreshAdaptiveContours(){
 if(!adaptiveScheduler)return;
 let changed=false;const requests=[],eligible=tracks.slice(0,3).map(t=>[t,adaptiveSnapshot(t)]).filter(x=>x[1]);
 adaptiveScheduler.prune(eligible.map(x=>x[0].id));
 for(const t of tracks){
  const pair=eligible.find(x=>x[0]===t),s=pair?.[1],c=s?adaptiveScheduler.observe(s):null;
  if(t.adaptiveBase&&(!c||t.adaptiveEntry!==c)){if(restoreAdaptiveDisplay(t))changed=true;}
  if(c?.result?.mask&&c.result.registration?.valid&&t.adaptiveEntry!==c){
   t.adaptiveBase=s.base;t.adaptiveBaseCondition=t.condition;t.adaptiveEntry=c;
   t.surface={...s.base,mask:c.result.mask,shape:c.result.shape,registration:c.result.registration,origin:'adaptive-observed',motionSeed:null};
   t.condition=measureSurface(getSource(),t);changed=true;
  }
  if(s&&!c)requests.push(s);
 }
 if(requests.length){const s=requests[adaptiveCursor%requests.length];if(adaptiveScheduler.request(s,()=>adaptiveSnapshot(tracks.find(t=>t.id===s.id))))adaptiveCursor++;}
 if(changed){const t=tracks.find(t=>t.id===selected);if(t){lastCondition=t.condition;if(layer==='condition')paintCondition(t);}renderTargets();}
 stage.dataset.adaptiveStats=JSON.stringify(adaptiveScheduler.stats);
}

function measureSurface(source,t){return surfaceCondition(t.surface||extractSurface(source,t),t.class);}
// A tap opens a clearly labelled reference. It never certifies the proposed
// name or carries it over to the next camera picture.
function openDetail(point,next='structure'){
 if(!point||productMode||mode==='idle'||mode==='opening')return;
 const live=mode==='live';
 if(live){pause();returnToLive=true;}
 let item;
 if(point.track){
  item=tracks.find(t=>t.id===point.id&&!t.unseen&&t.identityLostAt!==t.seen);
 }else if(projection&&mode==='paused'){
  const {x,y,scale}=projection;
  const [iw,ih]=intrinsic(video);
  const cx=(point.x-x)/scale,cy=(point.y-y)/scale;
  const side=Math.min(iw,ih,Math.max(32,point.r*3.1)/scale);
  const box=[cap(cx-side/2,0,iw-side),cap(cy-side/2,0,ih-side),side,side];
  // A patch may be part of a bunch. Do not warp an interior over it.
  item={id:--manualId,class:point.kind,seen:performance.now(),bbox:box,tag:[point.x,point.y],
   condition:{state:'unknown',reason:'Kleur op deze plek · '+point.colour},patch:true};
  tracks=tracks.filter(t=>!t.patch).concat(item);
 }
 if(!item){if(live){returnToLive=false;pause();}return;}
 item.preview=true;
 layer=next;openDock();quick.hide();pick(item.id);
}
function pick(id){
 if(productMode)return;
 const t=tracks.find(x=>x.id===id);
 if(!t||t.unseen||t.identityLostAt===t.seen)return;
 if(!canDescribe(t)){openDetail({track:true,id},layer==='scan'?'structure':layer);return;}
 manualBox=null;$('change-kind').hidden=false;$('inspector').scrollTop=0;$('manual-pane').hidden=true;$('product-pane').hidden=true;$('layer-tabs').hidden=false;selected=id;part=-1;const f=data.fruits[t.class];moleculeId=f.compounds[0].compound;lastCondition=t.condition||measureSurface(getSource(),t);$('source-panel').hidden=false;$('inspector').hidden=false;const rect=stage.getBoundingClientRect();const tag=t.tag;stage.dataset.inspectorTop=String(!!tag&&tag[1]>rect.height*.52&&rect.width<850);$('fruit-label').textContent=f.label;$('fruit-science').textContent=suggested(t)?'Voorbeeld · '+f.scientific:f.scientific+(t.manual?' · zelf gekozen':'');setLayer(layer);renderTargets();}
function setLayer(name){
 stage.dataset.swipe=String(name==='structure');
 layer=name;syncLayerRail();
 if(manualBox&&!productMode){renderTargets();return;}if(productMode){renderProductProperties();return;}if(name!=='structure')refViewer.hide();for(const btn of document.querySelectorAll('[data-layer]'))btn.setAttribute('aria-pressed',String(btn.dataset.layer===name));$('structure-pane').hidden=name!=='structure';$('molecule-pane').hidden=name!=='molecules';$('condition-pane').hidden=name!=='condition';$('nutrition-pane').hidden=name!=='nutrition';
 $('scan-note').hidden=true;const t=tracks.find(x=>x.id===selected);if(!t||!canDescribe(t)){renderTargets();return;}
 const f=data.fruits[t.class];
 if(name==='scan'){
  $('scan-note').hidden=false;
  $('scan-note').textContent=t.surface?.registration?.valid?'Tik op een onderdeel voor uitleg.':'Geen duidelijke rand. Breng één vrucht helemaal in beeld.';
 }else if(name==='structure'){
  $('part-note').hidden=part<0&&t.class!=='banana';
  $('part-note').textContent=part>=0?partInfo[f.layers[part]]||f.layers[part]:t.class==='banana'?'Banaan · schematische doorsnede':'';if((references[t.class]||exteriorReferences[t.class])&&($('reference-view').hidden||$('reference-view').dataset.kind!==t.class)){$('reference-view').dataset.kind=t.class;refViewer.show(t.class,data.fruits[t.class].referenceKind==='exterior'?'exterior':'interior');}const list=$('layers');list.replaceChildren();f.layers.forEach((v,i)=>{const b=document.createElement('button');b.textContent=v;b.type='button';b.style.setProperty('--part-colour',partColours[v]||'#e4f3f5');b.setAttribute('aria-pressed',String(part===i));b.onclick=()=>{part=i;setLayer('structure')};list.append(b)})}else if(name==='molecules'){paintMolecules(f)}else if(name==='nutrition'){paintNutrition(f)}else paintCondition(t);paintSources(f);renderTargets();}
function paintMolecules(f){const list=$('molecule-list');list.replaceChildren();for(const link of f.compounds){const c=data.compounds[link.compound],b=document.createElement('button');b.textContent=c.label;b.setAttribute('aria-pressed',String(moleculeId===link.compound));b.onclick=()=>{moleculeId=link.compound;angleX=.3;angleY=.6;paintMolecules(f);paintSources(f)};list.append(b)}const link=f.compounds.find(x=>x.compound===moleculeId)||f.compounds[0],c=data.compounds[link.compound];moleculeId=link.compound;$('molecule-name').textContent=`${c.label} · ${c.formula}`;$('molecule-role').textContent=moleculeRoles[moleculeId]||'';$('molecule-quantity').textContent=link.referenceAmount?`${link.referenceAmount.amount} ${link.referenceAmount.unit} / 100 g · referentie`:'Bekende stof · hoeveelheid onbekend';}
function paintCondition(t){const c=t.condition||{state:'unknown',reason:'onvoldoende beeld'},meter=peelMeter(c,t.class);$('condition-label').textContent=meter.label;const bar=$('condition-bar');bar.replaceChildren();if(meter.observed)meter.parts.forEach((v,i)=>{const b=document.createElement('span');b.style.background=meter.colours[i];b.style.width=`${v*100}%`;b.title=meter.names[i];bar.append(b)});$('condition-caption').textContent=c.reason;const ripe=$('ripening');ripe.hidden=t.class!=='banana';if(!ripe.hidden){const a=data.nutrientRecords.banana.nutrients.find(n=>n.name==='Starch'),b=data.nutrientRecords['banana-overripe'].nutrients.find(n=>n.name==='Starch');ripe.textContent=`Referentie: zetmeel ${a.amount} → ${b.amount} g / 100 g (rijp / overrijp).`;}}
function paintNutrition(f){const r=data.nutrientRecords[f.nutrientRecord];const labels={'Water':'Water','Energy':'Energie','Protein':'Eiwit','Total lipid (fat)':'Vet','Carbohydrate, by difference':'Koolhydraten','Fiber, total dietary':'Vezels','Vitamin C, total ascorbic acid':'Vitamine C','Sugars, total including NLEA':'Suikers'};function fill(el,rows){el.replaceChildren();const dl=document.createElement('dl');dl.className='nutrients';for(const n of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=labels[n.name]||n.name;dd.textContent=n.amount+' '+n.unit;dl.append(dt,dd)}el.append(dl)};fill($('nutrition-summary'),r.nutrients.filter(n=>labels[n.name]));fill($('nutrition-all'),r.nutrients);const box=$('nutrition-summary');const label=document.createElement('small');label.textContent=f.nutrientQualifier||'USDA · per 100 g eetbaar deel';box.prepend(label)}
function paintSources(f){const box=$('sources');box.replaceChildren();const a=(label,url)=>{const el=document.createElement('a');el.textContent=label;el.href=url;el.target='_blank';el.rel='noopener';box.append(el)};a('USDA FoodData Central',data.nutrientRecords[f.nutrientRecord].url);if(references[Object.keys(data.fruits).find(k=>data.fruits[k]===f)]){const r=references[Object.keys(data.fruits).find(k=>data.fruits[k]===f)];a(r.attribution||'3D-model, CC BY 4.0',r.source);if(r.kind==='ct'&&r.mesh)a('Vinish 3D-referentie (CC BY 4.0)','https://vinish.dev/free-3d-models/fruits');const kind=Object.keys(data.fruits).find(k=>data.fruits[k]===f);if(exteriorReferences[kind])a('PEAR/SEED · buitenoppervlak (CC BY 4.0)',exteriorReferences[kind].source);}if(f.referenceKind==='exterior'){const kind=Object.keys(data.fruits).find(k=>data.fruits[k]===f);a('PEAR/SEED · buitenoppervlak (CC BY 4.0)',exteriorReferences[kind].source);}else a('Botanische doorsnede','https://nickrentlab.siu.edu/PlantAnatomyWeb/LecturesDLN/Lecture24_Fruits.html');a('USDA fruitchemie','https://www.ars.usda.gov/ARSUserFiles/oc/np/commercialstorage/commercialstorage.pdf#page=148');if(layer==='molecules'&&moleculeId)a('PubChem · '+data.compounds[moleculeId].label,data.compounds[moleculeId].url);if(layer==='condition'&&f.label==='Banaan')a('BananaID · rijpheidsreferenties (CC BY 4.0)','https://data.mendeley.com/datasets/h6n5srjjyw/1');a('Fruits-360 foto’s (CC BY-SA 4.0)','https://github.com/fruits-360/fruits-360-multi');}
const partInfo={
 Schil:'De schil beschermt het vruchtvlees.',
 Vruchtvlees:'De cellen van het vruchtvlees bevatten water en opgeloste stoffen.',
 Klokhuis:'In het klokhuis zitten de kamers waarin de pitten groeien.',
 Pitten:'Uit een pit kan een nieuwe plant groeien.',
 Pit:'De grote pit van de avocado is één zaad.',
 Vaatbundels:'Door de vaatbundels komen water en suikers bij de groeiende vrucht.',
 'Witte laag':'De witte, sponsachtige laag zit tussen de gekleurde schil en de partjes.',
 Partjes:'Dunne vliesjes scheiden de partjes van elkaar.',
 Sapblaasjes:'De kleine blaasjes in een partje bevatten het sap.',
 Buitenkant:'Dit model toont de vorm van de buitenkant.'
};
function beginChoice(t,point){
 const tapped=!!point;
 if(productMode)return;
 if(t&&!point){const [x,y,w,h]=t.bbox;point=[x+w/2,y+h/2];}
 if(!point)return;
 refViewer.hide();selected=null;part=-1;
 manualBox={id:t?.id??null,point,tapped};
 $('inspector').hidden=false;$('inspector').scrollTop=0;
 stage.dataset.inspectorTop=String(!!t?.tag&&t.tag[1]>stage.clientHeight*.52&&stage.clientWidth<850);
 $('fruit-label').textContent='Welke soort?';
 $('fruit-science').textContent=t?'Voorstel · '+labelFor(t.class):'Zelf kiezen';
 for(const id of ['change-kind','layer-tabs','structure-pane','molecule-pane','condition-pane','nutrition-pane','scan-note','product-pane','source-panel'])$(id).hidden=true;
 $('manual-pane').hidden=false;
 for(const b of $('manual-pane').querySelectorAll('[data-manual]'))b.classList.toggle('proposed',b.dataset.manual===t?.class);
 renderTargets();
}
$('change-kind').onclick=()=>beginChoice(tracks.find(t=>t.id===selected));
function offerManual(e){
 if(productMode||!['live','paused','photo'].includes(mode)||e.target.closest('button,#inspector,#rail,dialog,header'))return;
 const source=getSource(),[iw,ih]=intrinsic(source),r=sourceRect(source,stage.clientWidth,stage.clientHeight);
 if(!r)return;
 const rect=stage.getBoundingClientRect(),s=r.width/iw,x=(e.clientX-rect.left-r.x)/s,y=(e.clientY-rect.top-r.y)/s;
 if(x<0||x>iw||y<0||y>ih)return;
 const tap=quick.at(e.clientX-rect.left,e.clientY-rect.top);
 if(tap){openDetail(tap);return;}
 const visible=tracks.filter(t=>!t.unseen&&t.identityLostAt!==t.seen&&(!t.place||t.place.el.dataset.group!=='true'));
 const hit=atPoint(visible,x,y);
 if(hit){pick(hit.id);return;}
 if(mode==='live')pause();
 beginChoice(null,[x,y]);
}
function chooseManual(kind){
 if(!manualBox||!data.fruits[kind]||productMode)return;
 const {id,point,tapped}=manualBox,previous=tracks.find(t=>t.id===id);
 if(id!==null&&(!previous||previous.unseen||previous.identityLostAt===previous.seen)){dismiss();return;}
 if(mode==='live'&&previous&&!isCurrent(previous,performance.now(),1100)){dismiss();return;}
 if(mode==='live'&&previous?.class===kind&&!previous.geometryAmbiguous){
  previous.confirmed=true;manualBox=null;$('source-panel').hidden=false;
  pick(id);return;
 }
 if(mode==='live')pause();
 resetAdaptiveContour();roiScheduler?.invalidate();
 const source=getSource(),[width,height]=intrinsic(source);
 const t={id:id??--manualId,class:kind,manual:true,seen:performance.now()};
 // On a moving picture use the current box after pausing, not an old tap.
 const box=previous?.bbox;
 const center=!tapped&&box&&mode==='paused'?[box[0]+box[2]/2,box[1]+box[3]/2]:point;
 const fit=fitChoice({width,height,point:center,previous:box,others:tracks.filter(x=>x.id!==id&&!x.unseen),
  measure:bbox=>extractSurface(source,{...t,bbox})});
 Object.assign(t,fit);t.condition=surfaceCondition(t.surface,kind);
 manualActive=true;manualBox=null;
 tracks=replaceOne(tracks,id,t);
 $('source-panel').hidden=false;setStatus(t.surface?'Zelf gekozen':'Geen duidelijke rand');pick(t.id);
}
// The same slider drives the reference canvas and the registered picture.
let swipe=null,ignoreTapUntil=0;
function canSwipe(){
 return layer==='structure'&&!refViewer.root.hidden&&refViewer.variant==='interior'&&
  refViewer.canvas.dataset.mode==='slices'&&scanOn;
}
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||!e.isPrimary||!canSwipe()||e.target.closest('button,#inspector,#rail,dialog,header'))return;
 const t=tracks.find(t=>t.id===selected),b=t?.surface?.box;
 if(!b||!t.surface.registration?.valid||!projection)return;
 const [x,y,w,h]=b,s=projection.scale,r=stage.getBoundingClientRect();
 const u=e.clientX-r.left-projection.x-x*s,v=e.clientY-r.top-projection.y-y*s;
 if(u<0||u>w*s||v<0||v>h*s)return;
 swipe={id:e.pointerId,x:e.clientX,from:+refViewer.slider.value,width:Math.min(w*s,r.width),serial:refViewer.serial};
 stage.setPointerCapture?.(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
 if(!swipe||swipe.id!==e.pointerId||swipe.serial!==refViewer.serial||!canSwipe())return;
 const dx=e.clientX-swipe.x;
 if(Math.abs(dx)<6&&!swipe.moved)return;
 swipe.moved=true;
 const bar=refViewer.slider,value=slideValue(swipe.from,dx,swipe.width,+bar.min,+bar.max);
 if(+bar.value!==value){bar.value=String(value);refViewer.render?.();}
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,e=>{
 if(swipe?.id!==e.pointerId)return;
 if(swipe.moved)ignoreTapUntil=performance.now()+350;
 swipe=null;
});
stage.addEventListener('click',e=>{if(performance.now()>=ignoreTapUntil)offerManual(e);});
for(const b of document.querySelectorAll('[data-manual]'))b.onclick=()=>chooseManual(b.dataset.manual);
// The compact labels live above the camera and move with each tracked crop.
// Selection is optional; the visible-condition indication is automatic, cross-sections are opt-in.
function hideLayerDock(){openDock();}
function syncLayerRail(){
 const current=tracks.find(t=>t.id===selected)??(tracks.length===1?tracks[0]:null);
 const title=current&&canDescribe(current)?sectionName(current.class):'Doorsnede';
 const rail=document.querySelector('[data-rail-layer=structure]');
 rail.querySelector('span').textContent=title;rail.setAttribute('aria-label',title);rail.title=title;
 document.querySelector('[data-layer=structure]').textContent=title;
 $('layer-switch').querySelector('span').textContent='Lagen';$('layer-switch').setAttribute('aria-label','Laag kiezen: '+layerNames[layer]);
 for(const b of document.querySelectorAll('[data-rail-layer]')){
  b.setAttribute('aria-pressed',String(b.dataset.railLayer===layer));
  b.hidden=productMode&&!['nutrition','molecules'].includes(b.dataset.railLayer);
 }
}
$('layer-switch').onclick=()=>{openDock('layer-dock');syncLayerRail();};
$('layer-back').onclick=hideLayerDock;
for(const b of document.querySelectorAll('[data-rail-layer]'))b.onclick=()=>{
 const next=b.dataset.railLayer;part=-1;hideLayerDock();
 if(manualBox){dismiss();}
 if(mode==='live'&&!productMode){setLayer(next);return;}
 if(!productMode&&next!=='scan'&&$('inspector').hidden){
  if(quick.focus){openDetail(quick.focus,next);return;}
  if(tracks.length===1&&!canDescribe(tracks[0])){openDetail({track:true,id:tracks[0].id},next);return;}
 }
 setLayer(next);
};
function updateProperties(items){
 const old=new Map([...propertyRoot.children].map(el=>[el.dataset.key,el]));const present=new Set();
 for(const item of items){
  let b=old.get(item.key);if(!b){b=document.createElement('button');b.type='button';b.className='property-label';b.dataset.key=item.key;b.append(document.createElement('span'),document.createElement('small'));propertyRoot.append(b);}
  present.add(item.key);b.dataset.track=String(item.track??'product');b.style.setProperty('--property',item.colour);b.style.translate='';b.style.left=item.point[0]+'px';b.style.top=item.point[1]+'px';say(b.firstChild,item.name);say(b.lastChild,item.detail??'');b.lastChild.hidden=!item.detail;b.onclick=item.onClick;b.setAttribute('aria-label',item.name+(item.detail?', '+item.detail:''));
 }
 for(const [key,b] of old)if(!present.has(key))b.remove();
 propertyRoot.hidden=!scanOn;
}
function renderFruitProperties(vw,vh){
 const occupied=tracks.filter(t=>t.tag).map(t=>({x:t.tag[0],y:t.tag[1],width:136,height:mode==='live'?66:52})),items=[];
 for(const t of [...tracks].sort((a,b)=>a.id===selected?-1:b.id===selected?1:0)){
  t.propertyLines=[];
  if(!t.tag||!projection||t.unseen||t.identityLostAt===t.seen)continue;
  const registered=!!(t.surface?.sectionShape&&t.surface.registration?.valid),live=liveReference(t);
  if(!registered&&(!live||layer==='structure'||layer==='condition'))continue;
  if(!canDescribe(t)&&!live&&layer!=='condition')continue;
  // Live Scan is the immediate overview: composition, not the cutaway.
  // Species-level values can point to the whole tracked item even if its contour is uncertain.
  if(live&&layer==='scan'&&t.place?.el.dataset.group==='true')continue;
  const shown=live&&layer==='scan'?'nutrition':layer;
  const labels=fruitLabels(data,t.class,shown,t.condition);
  const limit=tracks.length===1||selected===t.id? (live&&shown==='nutrition'?3:5):2;
  // Do not lay out labels underneath the inspector.
  const ins=$('inspector');if(!ins.hidden){const rect=stage.getBoundingClientRect(),r=ins.getBoundingClientRect();occupied.push({x:r.left-rect.left+r.width/2,y:r.top-rect.top+r.height/2,width:r.width,height:r.height})}
  for(const label of labels.slice(0,limit)){
   const a=registered?cameraPoint(t.surface.registration.anchors[label.anchor]||t.surface.registration.anchors.center,t.surface.box,projection):t.place?.anchor;
   if(!a)continue;
   if(a[0]<5||a[0]>vw-5||a[1]<55||a[1]>vh-78)continue;
   const point=placeLabel(a,vw,vh,occupied);if(!point)continue;
   const v={...label,key:t.id+':'+label.key,track:t.id,point,anchor:a,onClick:()=>{
    if(mode==='live'){
     if(!liveReference(t))return;
     if(shown==='structure'){part=label.part;selected=t.id;setLayer('structure');}
     else if(shown==='molecules'){selected=t.id;moleculeId=label.compound;setLayer('molecules');}
     else setLayer(shown);
     return;
    }
    if(selected!==t.id){pick(t.id);if(manualBox)return;}
    if(layer==='structure'||layer==='scan'){part=label.part;setLayer('structure');}
    else if(layer==='molecules'){moleculeId=label.compound;setLayer('molecules');}
    else setLayer(layer);
   }};items.push(v);t.propertyLines.push(v);
  }
 }
 updateProperties(items);
}
function leader(g,a,p,colour){
 const edge=[p[0]+(a[0]<p[0]?-56:56),p[1]];g.save();g.strokeStyle=colour;g.fillStyle=colour;g.lineWidth=1.2;g.beginPath();g.moveTo(...a);g.lineTo(...edge);g.stroke();g.beginPath();g.arc(...a,2.4,0,Math.PI*2);g.fill();g.restore();
}
// The research path lays labels out at most once per frame, however many answers came in.
let layoutDue=false;
function renderSoon(){if(follower&&mode==='live')layoutDue=true;else renderTargets();}
// The research path has the measured shape already and only looks for the best point that is on the screen.
function cutShape(t,surf,aspect,inset,key){return follower&&t.class!=='banana'&&surf.shape?key==='0.00:0.00:1.00:1.00'?surf.shape:visibleShape(surf.mask,surf.shape,inset):maskGeometry(surf.mask,aspect,inset);}
// Writing the same words again would still make the browser lay out the page again.
const say=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
function renderTargets(){
 layoutDue=false;overlayOpen=true;const source=getSource();if(!source)return;
 const [iw,ih]=intrinsic(source),[vw,vh]=stageSize(),r=sourceRect(source,vw,vh);if(!r)return;
 projection={...r,scale:r.width/iw};targetRoot.hidden=!scanOn;
 const old=new Map([...targetRoot.children].map(b=>[Number(b.dataset.id),b])),present=new Set(),occupied=[];
 const sorted=[...tracks].sort((a,b)=>a.id===selected?-1:b.id===selected?1:b.bbox[2]*b.bbox[3]-a.bbox[2]*a.bbox[3]);
 for(const t of sorted){
  if(t.identityLostAt===t.seen){t.tag=null;continue;}
  const [x,y,w,h]=t.surface?.box||t.bbox,s=projection.scale,left=r.x+x*s,top=r.y+y*s,fw=w*s,fh=h*s;
  t.tag=null;if(left+fw<0||left>vw||top+fh<0||top>vh)continue;
  const f=data.fruits[t.class],meter=peelMeter(t.condition,t.class);let el=old.get(t.id);
  if(!el){
   el=document.createElement('button');el.className='target';el.dataset.id=t.id;el.innerHTML='<span class="target-name"></span><span class="target-anatomy"></span><span class="target-compound"></span><span class="target-meter-title"><span>Kleur</span><strong></strong></span><span class="target-meter"><i></i><i></i><i></i><i></i><i></i></span>';
   el.onclick=()=>pick(t.id);targetRoot.append(el);
  }
  present.add(t.id);el.dataset.preview=String(!!t.preview);el.dataset.proposal=String(suggested(t));el.dataset.contourSource=t.surface?.origin||'none';el.dataset.identityAssociation=t.identityAssociation||'manual';el.dataset.registration=t.surface?.registration?.valid?'registered':'uncertain';el.dataset.registrationReason=t.surface?.registration?.reason||'';el.dataset.landmarks=String(t.surface?.registration?.valid?t.surface.registration.points.length*3:0);say(el.querySelector('.target-name'),f.label+(t.manual?' · zelf':''));say(el.querySelector('.target-anatomy'),anatomyText[t.class]||'Structuur');say(el.querySelector('.target-compound'),(f.referenceKind==='exterior'?'3D-buitenkant':referenceName(t.class))+' · '+(t.class==='orange'?'Citroenzuur':t.class==='apple'?'Appelzuur':'Water'));
  say(el.querySelector('.target-meter-title span'),meter.title);say(el.querySelector('.target-meter-title strong'),meter.label);el.querySelector('.target-meter').dataset.unknown=String(!meter.observed);
  [...el.querySelectorAll('.target-meter i')].forEach((b,i)=>{b.style.flexBasis=meter.observed&&i<meter.parts.length?meter.parts[i]*100+'%':'0%';b.style.background=meter.colours[i]||'transparent'});
  el.setAttribute('aria-label',f.label+(suggested(t)?' voorgesteld, bekijk voorbeeld':t.manual?' zelf gekozen':'')+', '+meter.title.toLowerCase()+': '+meter.label);el.setAttribute('aria-pressed',String(selected===t.id));
  const cw=136,ch=mode==='live'?66:52,surf=t.surface;
  // Local test instrumentation. Only derived coordinates, not photographs.
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('adaptive-metrics')==='1'){
   const f=surf?.registration,poly=f?.valid?(f.kind==='radial'?f.boundary:[...f.points.map(v=>v.left),...f.points.map(v=>v.right).reverse()]):null;
   el.dataset.metricPolygon=JSON.stringify(poly?.map(([u,v])=>[(surf.box[0]+u*surf.box[2])/iw,(surf.box[1]+v*surf.box[3])/ih])||[]);
   el.dataset.metricBox=JSON.stringify(t.bbox.map((v,i)=>v/(i%2===0?iw:ih)));
   el.dataset.metricClass=t.class;
  }
  const inset=[cap((18-left)/fw,0,1),cap((65-top)/fh,0,1),cap((vw-18-left)/fw,0,1),cap((vh-90-top)/fh,0,1)];
  // The same contour in the same view has the same shape; only a new one or another cut-off is worked out.
  if(surf?.mask){const key=inset.map(v=>v.toFixed(2)).join(':');if(!follower||!surf.sectionShape||surf.visibleKey!==key)surf.sectionShape=cutShape(t,surf,fw/fh,inset,key);surf.visibleKey=key;}
  const a=surf?.registration?.valid?surf.registration.anchors.center:surf?.sectionShape?.anchor||[.5,.55],anchor=[left+a[0]*fw,top+a[1]*fh];
  const radius=surf?.sectionShape?cap(Math.min(fw,fh)*surf.sectionShape.peak/surf.side,12,110):18;
  const options=[[anchor[0]+radius+cw/2+8,anchor[1]],[anchor[0]-radius-cw/2-8,anchor[1]],[anchor[0],anchor[1]+radius+ch/2+8],[anchor[0],anchor[1]-radius-ch/2-8]];
  const candidates=options.map(([a,b])=>[cap(a,cw/2+6,vw-cw/2-6),cap(b,63+ch/2,vh-(!example&&!verifier&&layer==='scan'&&$('inspector').hidden?154:82)-ch/2)]);
  const cost=([a,b])=>{const dx=Math.max(0,Math.abs(a-anchor[0])-cw/2),dy=Math.max(0,Math.abs(b-anchor[1])-ch/2);return occupied.reduce((v,o)=>v+Math.max(0,cw-Math.abs(a-o[0]))*Math.max(0,ch-Math.abs(b-o[1]))*10,0)+Math.max(0,radius-Math.hypot(dx,dy))*55+Math.hypot(a-anchor[0],b-anchor[1])};
  // A followed label keeps its side of the item unless another one is clearly better.
  const usual=follower&&t.side!==undefined?candidates[t.side]:null,ranked=[...candidates].sort((a,b)=>cost(a)-(a===usual?30:0)-cost(b)+(b===usual?30:0)),point=ranked[0];if(follower)t.side=candidates.indexOf(point);occupied.push(point);t.tag=point;
  t.place={anchor,a,point,el,lines:null};el.style.translate='';el.style.left=point[0]+'px';el.style.top=point[1]+'px';if(surf?.registration?.valid){el.dataset.anchor=JSON.stringify(cameraPoint(surf.registration.anchors.center,surf.box,projection));el.dataset.endpoints=JSON.stringify(surf.registration.endpoints.map(p=>cameraPoint(p,surf.box,projection)));}else{delete el.dataset.anchor;delete el.dataset.endpoints;}
 }
 for(const [id,el] of old)if(!present.has(id))el.remove();
 renderFruitProperties(vw,vh);
 quick.invalidate();updateQuick(performance.now());
}
function updateQuick(time){
 if(verifier||example||productMode||!scanOn||manualBox||!$('inspector').hidden||
    layer!=='scan'||!projection||awaiting()||!['photo','paused','live'].includes(mode))return quick.hide();
 const [w,h]=stageSize();
 const targets=tracks.filter(t=>t.place&&t.tag&&!t.unseen&&t.identityLostAt!==t.seen&&
   (mode!=='live'||isCurrent(t,time,1250)));
 const isPhoto=mode==='photo';
 quick.render({frame:isPhoto?photo:roiFrame,frameId:isPhoto?null:roiFrameAt,view:projection,w,h,now:time,targets,opacity:xrayOpacity});
}
// Between two layouts: labels, lines and contour go with the item in every new camera frame, so
// nothing on the screen is older than the picture under it. No new layout, no new decision.
function moveLabels(){
 if(!projection||productMode)return;const source=getSource(),[iw,ih]=intrinsic(source),[vw,vh]=stageSize();
 for(const t of tracks){const p=t.place;if(!p||!t.tag||t.unseen||!(t.followedAt>=t.seen))continue;
  const [x,y,w,h]=t.surface?.box||t.bbox,s=projection.scale,dx=projection.x+(x+p.a[0]*w)*s-p.anchor[0],dy=projection.y+(y+p.a[1]*h)*s-p.anchor[1];
  t.tag=[cap(p.point[0]+dx,74,vw-74),cap(p.point[1]+dy,85,vh-104)];p.el.style.translate=`${(t.tag[0]-p.point[0]).toFixed(1)}px ${(t.tag[1]-p.point[1]).toFixed(1)}px`;
  if(p.el.dataset.metricBox)p.el.dataset.metricBox=JSON.stringify(t.bbox.map((v,i)=>v/(i%2===0?iw:ih)));
  p.lines??=(t.propertyLines||[]).map(v=>({v,point:v.point,anchor:v.anchor,el:[...propertyRoot.children].find(b=>b.dataset.key===v.key)}));
  for(const l of p.lines){l.v.point=[l.point[0]+dx,l.point[1]+dy];l.v.anchor=[l.anchor[0]+dx,l.anchor[1]+dy];if(l.el)l.el.style.translate=`${dx.toFixed(1)}px ${dy.toFixed(1)}px`;}
 }
}
function drawOverlay(time){
 const {w,h}=size();ctx.clearRect(0,0,w,h);if(!scanOn)return;if(productMode){if(productBox)for(const v of productLines)leader(ctx,v.anchor,v.point,v.colour);return;}if(!projection)return;
 // On a slow device a frame begins long before it is drawn: the age of a name counts by the clock.
 const now=follower?Math.max(time,performance.now()):time,drawUntil=performance.now()+PIECE_MS,wanted=[];let finished=0;
 for(const t of tracks){
  const tagElement=targetRoot.querySelector('[data-id="'+t.id+'"]');const stale=t.identityLostAt===t.seen||t.unseen||mode==='live'&&!isCurrent(t,now,1250);for(const b of propertyRoot.querySelectorAll('[data-track="'+t.id+'"]'))b.hidden=stale;if(stale){if(tagElement)tagElement.hidden=true;continue;}if(tagElement)tagElement.hidden=false;
  const surf=t.surface,active=t.id===selected,[x,y,bw,bh]=surf?.box||t.bbox,s=projection.scale,left=projection.x+x*s,top=projection.y+y*s,fw=bw*s,fh=bh*s;
  if(left+fw<0||left>w||top+fh<0||top>h)continue;
  if(stage.hasAttribute('data-overview')&&tagElement?.dataset.group==='true')continue;
  if(fw<14||fh<14)continue;
  if(!surf?.mask||!surf.shape||!surf.registration?.valid){
   // Do not invent an outline. Whole-item reference labels remain useful.
   for(const v of t.propertyLines||[])leader(ctx,v.anchor,v.point,v.colour);
   continue;
  }
  // A followed contour moves every frame. Its picture is drawn once per measured contour and then
  // only placed and scaled; drawing it anew for each pixel of movement costs more than the rest.
  if(!canVisualize(t)||mode==='live'&&layer==='scan'){
   // The observed outline can be shown before the species is known.
   const fit=surf.registration;
   const pts=fit.boundary||fit.points.map(p=>p.left).concat(fit.points.map(p=>p.right).reverse());
   ctx.save();ctx.strokeStyle='#c2eff6ed';ctx.lineWidth=2.6;ctx.beginPath();
   for(const [i,[u,v]] of pts.entries())i?ctx.lineTo(left+u*fw,top+v*fh):ctx.moveTo(left+u*fw,top+v*fh);
   ctx.closePath();ctx.stroke();ctx.restore();
  }else if(layer==='structure'){
  let raster=t.followedAt>=t.seen&&Math.abs(fw/surf.raster?.fw-1)<.1?surf.raster:null;
  if(!raster)raster=surf.raster={fw,ew:Math.round(Math.max(28,Math.min(280,fw))),eh:Math.round(Math.max(28,Math.min(280,fh))),inset:[cap((18-left)/fw,0,1),cap((65-top)/fh,0,1),cap((w-18-left)/fw,0,1),cap((h-90-top)/fh,0,1)]};
  const {ew,eh,inset}=raster;
  const interactive=t.class!=='banana'&&active&&layer==='structure'&&!refViewer.root.hidden&&['ct','slices','mesh'].includes(refViewer.canvas.dataset.mode)&&refViewer.render&&refViewer.root.dataset.kind===t.class;const img=interactive?refViewer.canvas:referenceImage(t.class,()=>{for(const t1 of tracks)if(t1.surface)t1.surface.sectionKey=null;});const tinted=['apple','pear','lemon'].includes(t.class);const sectionKey=[ew,eh,active,part,!!img,interactive?refViewer.version:0,...inset.map(v=>v.toFixed(2))].join(':');
  // Followed items: a new picture takes several frames in small pieces, meanwhile the one from the
  // previous measurement stays on the item. Following never waits for drawing.
  const sliced=follower&&t.followedAt>=t.seen&&(surf.section||surfaceCall)&&surf.sectionShape&&!interactive&&img&&t.class!=='banana'&&!(!tinted&&active&&layer==='structure'&&part>=0)&&data.fruits[t.class].referenceKind!=='exterior';let ready=true;
  if(sliced&&surf.sectionKey!==sectionKey&&surfaceCall&&!(surf.job?.key===sectionKey&&surf.job.work)){ready=false;wanted.push({surf,key:sectionKey,image:img,kind:t.class,fit:surf.registration,width:ew,height:eh,options:{palette:tinted,part:active&&layer==='structure'?part:-1,kind:t.class}});}
  else if(sliced&&surf.sectionKey!==sectionKey&&(finished||drawUntil<=performance.now()))ready=false;else if(sliced&&surf.sectionKey!==sectionKey){if(surf.job?.key!==sectionKey)surf.job={key:sectionKey,work:warpReferenceJob(img,surf.registration,ew,eh,{palette:tinted,part:active&&layer==='structure'?part:-1,kind:t.class})};ready=!surf.job.work||surf.job.work.step(Math.max(1,drawUntil-performance.now()));}
  if(!ready)overlayOpen=true;
  if(surf.sectionKey!==sectionKey&&ready){finished++;
   const shape=surf.visibleKey===inset.map(v=>v.toFixed(2)).join(':')?surf.sectionShape:cutShape(t,surf,fw/fh,inset);if(!shape)continue;
   surf.sectionShape=shape;surf.section=document.createElement('canvas');surf.section.width=ew;surf.section.height=eh;
   const g=surf.section.getContext('2d');if(data.fruits[t.class].referenceKind==='exterior'){g.clearRect(0,0,ew,eh);g.strokeStyle='#c2eff6dc';g.lineWidth=1.5;const pts=surf.registration.boundary||surf.registration.points.map(p=>p.left).concat([...surf.registration.points].reverse().map(p=>p.right));if(pts.length){g.beginPath();for(let i=0;i<pts.length;i++){const [x,y]=pts[i];if(i===0)g.moveTo(x*ew,y*eh);else g.lineTo(x*ew,y*eh);}g.closePath();g.stroke();}}else if((t.class==='banana'||!img||(!tinted&&active&&layer==='structure'&&part>=0))&&data.fruits[t.class])renderSection(g,maskCanvas,surf.mask,shape,t.class,ew,eh,active,part,surf.registration);else if(img){
    g.globalAlpha=.88;if(sliced&&surf.job?.work)g.putImageData(new ImageData(surf.job.work.data,ew,eh),0,0);else warpReference(g,img,surf.registration,ew,eh,{palette:tinted,part:active&&layer==='structure'?part:-1,kind:t.class});g.globalAlpha=1;
    maskCanvas.width=surf.side;maskCanvas.height=surf.side;const alpha=new Uint8ClampedArray(surf.side*surf.side*4);for(let i=0;i<surf.mask.mask.length;i++)alpha[i*4+3]=surf.mask.mask[i];maskCanvas.getContext('2d').putImageData(new ImageData(alpha,surf.side,surf.side),0,0);g.globalCompositeOperation='destination-in';g.drawImage(maskCanvas,0,0,ew,eh);g.globalCompositeOperation='source-over';
   }surf.sectionKey=sectionKey;surf.job=null;surf.drawn=surf.registration;
  }
  if(surf.section&&surf.sectionShape)ctx.drawImage(surf.section,left,top,fw,fh);
  }
  if(!surf.sectionShape)continue;
  const [ax,ay]=surf.registration?.valid?surf.registration.anchors.center:surf.sectionShape.anchor,px=left+ax*fw,py=top+ay*fh;
  for(const v of t.propertyLines||[])leader(ctx,v.anchor,v.point,v.colour);
  if(t.tag){ctx.save();ctx.strokeStyle='#c8f4fed0';ctx.lineWidth=1.1;ctx.beginPath();const dx=t.tag[0]-px,dy=t.tag[1]-py,n=Math.hypot(dx,dy)||1,rr=Math.min(n,Math.min(fw,fh)*surf.sectionShape.peak/surf.side*.85);ctx.moveTo(px+dx/n*rr,py+dy/n*rr);ctx.lineTo(...t.tag);ctx.stroke();ctx.fillStyle='#ddfbff';ctx.beginPath();ctx.arc(px,py,2.4,0,Math.PI*2);ctx.fill();ctx.restore();}
  // Real conformer geometry, placed as a schematic magnified overlay; never
  // a claim to have measured molecules at this location.
  if(canVisualize(t)&&active&&layer==='molecules'&&moleculeId){
   const radius=cap(Math.min(fw,fh)*.32,12,70);ctx.save();ctx.fillStyle='#082b3cbb';ctx.beginPath();ctx.arc(px,py,radius*1.27,0,Math.PI*2);ctx.fill();moleculeGlyph(ctx,data.compounds[moleculeId],px,py,radius,time);ctx.restore();
  }else if(canVisualize(t)&&layer==='molecules'&&Math.min(fw,fh)>65){
   const id=t.class==='orange'?'citric':t.class==='apple'?'malic':t.class==='banana'?'fructose':data.fruits[t.class].compounds[0].compound,radius=cap(Math.min(fw,fh)*.10,7,17),mx=px,my=py+Math.min(surf.sectionShape.peak/surf.side*fh*.18,14);
   ctx.save();ctx.globalAlpha=.95;moleculeGlyph(ctx,data.compounds[id],mx,my,radius,time);ctx.restore();
  }
 }
 if(wanted.length&&!unmeasured())drawApart(wanted);
}
// Sections are drawn by the same worker as the contours, with one request out for both together.
// `workerDraws`: the worker can cut the items out of one copy of the picture.
let workerDraws=typeof createImageBitmap==='function'&&typeof OffscreenCanvas==='function';const sentReferences=new Set();
// An item on the screen without any contour yet goes before the drawing of others.
const unmeasured=()=>!!surfaceCall&&tracks.some(k=>k.askedAt===undefined&&!k.surface&&!k.unseen&&isCurrent(k,performance.now(),1100)&&inSight(k,getSource()));
async function drawApart(wanted){
 if(surfaceOut||!surfaceCall)return;const token=generation,since=pauses,draws=wanted.slice(0,3),kind=draws[0].kind,first=!sentReferences.has(kind);surfaceOut=true;
 // A reference picture is sent once; what needs another one waits for the next request.
 const now=draws.filter(d=>d.kind===kind||sentReferences.has(d.kind));
 try{const picture=first?texture(now[0].image):null,answer=await surfaceCall({draws:now.map(({fit,width,height,options,kind})=>({fit,width,height,options,kind})),...(picture?{reference:{kind,picture}}:{})});
  sentReferences.add(kind);if(token!==generation||since!==pauses)return;
  now.forEach((d,i)=>{const data=answer.drawn[i];d.surf.job={key:d.key,work:data?{data,step:()=>true}:null};if(!data)d.surf.sectionKey=d.key;});
 }catch(e){contourFailed(e);}finally{surfaceOut=false;}
}
function openProduct(){
 $('scan-note').hidden=$('change-kind').hidden=true;
 stage.dataset.inspectorTop='false';refViewer.hide();$('inspector').hidden=false;$('fruit-label').textContent=product?.name||'Product';$('fruit-science').textContent=product?.brand||'Barcode';$('manual-pane').hidden=true;$('layer-tabs').hidden=true;$('structure-pane').hidden=true;$('molecule-pane').hidden=true;$('condition-pane').hidden=true;$('nutrition-pane').hidden=true;$('product-pane').hidden=false;$('source-panel').hidden=true;$('product-status').textContent=product?'Bron: Open*Facts':'Richt de camera op de barcode of voer deze in.';if(!product)$('product-details').hidden=true;}
function toggleProduct(auto=false){quick.reset();returnToLive=false;manualBox=null;manualActive=false;resetAdaptiveContour();roiScheduler?.invalidate();automaticProduct=auto===true&&!productMode;if(!automaticProduct)autoBarcodeDisabledUntil=performance.now()+2000;productMode=!productMode;productLines=[];propertyRoot.replaceChildren();layer=productMode?'nutrition':'scan';syncLayerRail();productGeneration++;productBusy=false;product=null;productCode=null;productBox=null;productTag.hidden=true;stage.classList.toggle('product-active',productMode);$('product-mode').setAttribute('aria-pressed',String(productMode));tracks=[];selected=null;targetRoot.replaceChildren();if(productMode){openProduct();setStatus('Productscan');if(!automaticProduct&&(mode==='photo'||mode==='live'))scanBarcode();}else{clear();setStatus(mode==='idle'?'Klaar':'Scannen…');if(mode==='paused')pause();if(mode==='live'||mode==='photo')detect(generation);}}
async function scanBarcode(){if(!productMode||productBusy||autoBarcodeBusy===pictureOwner()||mode==='idle'||mode==='paused')return;const source=getSource();if(!source||awaiting()&&source===video)return;const [iw,ih]=intrinsic(source);if(!iw||!ih)return;barcodeAt=performance.now();productBusy=cameraLookup=true;const owner=pictureOwner();try{const scale=Math.min(1,1000/Math.max(iw,ih));barcodeCanvas.width=Math.round(iw*scale);barcodeCanvas.height=Math.round(ih*scale);barcodeCtx.drawImage(source,0,0,barcodeCanvas.width,barcodeCanvas.height);barcodeReader??=new LocalBarcodeReader();const result=await barcodeReader.read(barcodeCanvas);if(owner!==pictureOwner()||!productMode||!result)return;const b=result.bbox,box=b?{x:(b.x+b.width/2)/scale,y:(b.y+b.height/2)/scale}:null;if(result.code===productCode&&product){productBox=box;productSeen=performance.now();positionProductTag();renderProductProperties();}else if(result.code!==productCode){await loadProduct(result.code,box,true);}}finally{if(owner===pictureOwner())productBusy=false;}}
// Barcodes are read without a mode switch. A verified identity wins over a
// generic produce detector; failed/unknown codes never invent product records.
async function discoverBarcode(){if(productMode||autoBarcodeBusy===pictureOwner()||manualActive||manualBox||performance.now()<autoBarcodeDisabledUntil||!['live','photo'].includes(mode))return;const source=getSource();if(!source||awaiting()&&source===video)return;const [iw,ih]=intrinsic(source);if(!iw||!ih)return;autoBarcodeAt=performance.now();const owner=pictureOwner();autoBarcodeBusy=owner;try{const scale=Math.min(1,1000/Math.max(iw,ih));barcodeCanvas.width=Math.round(iw*scale);barcodeCanvas.height=Math.round(ih*scale);barcodeCtx.drawImage(source,0,0,barcodeCanvas.width,barcodeCanvas.height);barcodeReader??=new LocalBarcodeReader();const result=await barcodeReader.read(barcodeCanvas);if(owner!==pictureOwner()||productMode||manualActive||manualBox||!result)return;const b=result.bbox,box=b?{x:(b.x+b.width/2)/scale,y:(b.y+b.height/2)/scale}:null;toggleProduct(true);await loadProduct(result.code,box,true);}finally{if(autoBarcodeBusy===owner)autoBarcodeBusy=null;}}
// fromCamera: a pause ends it (dropCameraLookup). A code typed in by hand does not depend on the camera.
async function loadProduct(code,box,fromCamera=false){if(!productMode)return;const tok=++productGeneration;productBusy=true;cameraLookup=fromCamera;productCode=code;product=null;productLines=[];propertyRoot.replaceChildren();productBox=box;productSeen=performance.now();$('barcode-input').value=code;openProduct();$('product-status').textContent='Productgegevens ophalen…';setStatus('Barcode '+code);productTag.hidden=true;try{const cached=automaticProduct?sessionProducts.get(code):undefined,result=cached??await lookupProduct(code);if(result&&automaticProduct){sessionProducts.set(code,result);if(sessionProducts.size>20)sessionProducts.delete(sessionProducts.keys().next().value)}if(tok!==productGeneration||!productMode)return;if(!result){$('product-status').textContent='Geen bijpassend bronrecord';return;}product=result;setStatus('Product gevonden');openProduct();paintProduct(result);productTag.replaceChildren();const a=document.createElement('span');a.className='product-label-name';a.textContent=result.name;const b=document.createElement('span');b.className='product-label-meta';b.textContent=(productBox?'Barcode gelezen':'Barcode ingevoerd')+' · '+([result.brand,result.quantity].filter(Boolean).join(' · ')||'Open*Facts');productTag.append(a,b);productTag.hidden=false;positionProductTag();renderProductProperties();}catch(e){if(tok===productGeneration){$('product-status').textContent='Productbron niet beschikbaar. Probeer opnieuw.';}}finally{if(tok===productGeneration)productBusy=false;}}
// At a pause: what the camera was still reading or looking up is over. A product already found stays.
function dropCameraLookup(){
 if(!productMode||!productBusy||!cameraLookup)return;productGeneration++;productBusy=cameraLookup=false;
 if(!product&&productCode){if($('barcode-input').value===productCode)$('barcode-input').value='';productCode=null;productBox=null;$('product-status').textContent='Richt de camera op de barcode of voer deze in.';}
}
// After a resume the element first holds the picture from before the pause while its clock already runs. Nothing is
// read, recognised or followed until a picture was taken after it; see new-picture.mjs for how that is known.
// How many pictures the browser says it handled, or null when it does not count them. The clock of the element is no
// substitute: it can run on while the camera gives nothing.
const pictureCount=()=>{const n=video.getVideoPlaybackQuality?.()?.totalVideoFrames;return n>0?n:null;};
function awaitPicture(){
 const from=performance.now(),mine=awaitingPicture=stretch(),judge=pictureClock.resumed(from,video.srcObject);
 let heard=video.requestVideoFrameCallback?from:-Infinity,counted=pictureCount()??0;
 const waits=()=>awaitingPicture===mine&&mine===stretch(),done=()=>{awaitingPicture=null;roiFrameGeneration=-1;follower?.reset();};
 const see=(_,meta)=>{if(!waits())return;heard=performance.now();counted=pictureCount()??0;if(judge.see(heard,meta?.captureTime))done();else video.requestVideoFrameCallback(see);};
 // Without that signal, or when it stays away for a second, the pictures the browser counts are what there is.
 // Without a count too, nothing on this camera can show that a picture is new: it is opened again, once.
 const poll=()=>{if(!waits())return;const now=performance.now();if(now-heard>PICTURE_RULE.silentMs){const n=pictureCount();if(n===null||!stream?.active){reopenCamera(waits,done);return;}if(judge.count(now,n-counted)){done();return;}}setTimeout(poll,50);};
 video.requestVideoFrameCallback?.(see);setTimeout(poll,50);
}
// A new source holds no picture from before it was opened, so its first one will do, also of a scene that stands still.
// Product, typed code and choice stay. Until that picture is there nothing is read; no camera or no picture is said so.
async function reopenCamera(waits,done){
 setStatus('Camera openen…');for(const t of stream?.getTracks()??[])t.stop();let timer;
 try{const s=await openCamera();if(!waits()){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;video.srcObject=s;await Promise.race([video.play(),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Camera geeft geen beeld')),PICTURE_RULE.openMs);})]);
  if(!waits())return;if(video.readyState<2)throw Error('Camera geeft geen beeld');done();lastScan=0;setStatus('Scannen…');
 }catch(e){if(waits()){clear();cameraFailed(e);}}finally{clearTimeout(timer);}
}
function positionProductTag(){if(productMode&&productBox&&mode==='live'&&performance.now()-productSeen>950){productBox=null;productLines=[];propertyRoot.replaceChildren();}if(!productMode||!product||!scanOn){productTag.hidden=true;return;}productTag.hidden=false;const w=stage.clientWidth,h=stage.clientHeight,source=getSource();let x=w/2,y=100;if(productBox&&source){const [iw,ih]=intrinsic(source),r=sourceRect(source,w,h);if(r){x=r.x+productBox.x*r.width/iw;y=r.y+productBox.y*r.height/ih-36;}}productTag.hidden=!productBox&&mode==='live';productTag.style.left=cap(x,115,w-115)+'px';productTag.style.top=cap(y,85,h*.43)+'px';}
function resetProduct(){productLines=[];propertyRoot.replaceChildren();productGeneration++;productBusy=false;productCode=null;product=null;productBox=null;productTag.hidden=true;$('barcode-input').value='';openProduct();scanBarcode()}
let productLines=[];
function renderProductProperties(){
 if(!productMode||!product){productLines=[];updateProperties([]);return;}
 const w=stage.clientWidth,h=stage.clientHeight,source=getSource(),r=source&&sourceRect(source,w,h);
 const a=productBox&&r?[r.x+productBox.x*r.width/intrinsic(source)[0],r.y+productBox.y*r.height/intrinsic(source)[1]]:[w/2,120];
 const occupied=[{x:parseFloat(productTag.style.left)||w/2,y:parseFloat(productTag.style.top)||100,width:220,height:48}];
 if(!$('inspector').hidden){const b=$('inspector').getBoundingClientRect(),st=stage.getBoundingClientRect();occupied.push({x:b.left-st.left+b.width/2,y:b.top-st.top+b.height/2,width:b.width,height:b.height});}
 const namedNutrients={'energy-kcal':'Energie','fat':'Vet','sugars':'Suikers','proteins':'Eiwit','fiber':'Vezels','salt':'Zout'};
 const list=layer==='molecules'?labelledCompounds(product,data.compounds).map(id=>({key:id,name:data.compounds[id].label,detail:data.compounds[id].formula,colour:'#b9dfff',compound:id})):
 [...(product.ingredientNames||[]).slice(0,3).map((name,i)=>({key:'ingredient'+i,name,detail:'Ingrediënt'})),...Object.entries(namedNutrients).filter(([k])=>Number.isFinite(product.nutrients[k+'_100g'])).map(([k,name])=>({key:k,name,detail:String(product.nutrients[k+'_100g'])+' '+(product.nutrients[k+'_unit']||'')+'/100 g/ml'})),product.brand&&{key:'brand',name:'Merk',detail:product.brand},product.quantity&&{key:'quantity',name:'Inhoud',detail:product.quantity}].filter(Boolean).map(x=>({...x,colour:'#f4d38a'}));
 const result=[];if(!productBox){productLines=[];updateProperties([]);return;}for(const item of list.slice(0,5)){const point=placeLabel(a,w,h,occupied);if(!point)continue;result.push({...item,key:'product:'+item.key,point,anchor:a,onClick:()=>{$('inspector').hidden=false;if(item.compound){[...$('product-details').querySelectorAll('button.product-compound')].find(b=>b.textContent===item.name)?.click();}}});}
 productLines=productBox?result:[];updateProperties(result);
}
function paintProduct(p){const box=$('product-details');box.hidden=false;box.replaceChildren();const dl=document.createElement('dl');const add=(name,value)=>{if(!value)return;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;dl.append(dt,dd)};add('Merk',p.brand);add('Inhoud',p.quantity);add('Barcode',p.code);add('Type',({food:'Voeding',beauty:'Verzorging',petfood:'Diervoeding',product:'Product'})[p.type]);box.append(dl);const detail=(title,value)=>{if(!value?.length)return;const d=document.createElement('details'),s=document.createElement('summary'),v=document.createElement('div');s.textContent=title;v.textContent=Array.isArray(value)?value.join(', '):value;d.append(s,v);box.append(d);return d;};const ing=detail('Ingrediënten',p.ingredients);if(ing)ing.open=true;else detail('Ingrediënten','Niet beschikbaar in bron');detail('Allergenen',p.allergens);detail('Sporen',p.traces);detail('Additieven',p.additives);detail('Categorieën',p.categories);detail('Keurmerken',p.labels);detail('Herkomst',p.origins);detail('Verkooplanden',p.countries);detail('Productie',p.manufacturing);detail('Verpakking',p.packaging);detail('Portie',p.serving);const nutrientKeys=Object.keys(p.nutrients).filter(k=>/_100g$/.test(k));if(nutrientKeys.length){const d=document.createElement('details'),summary=document.createElement('summary'),tbl=document.createElement('table');summary.textContent='Voedingswaarden · per 100 g/ml volgens bron';for(const k of nutrientKeys){const tr=document.createElement('tr'),a=document.createElement('td'),b=document.createElement('td'),name=k.slice(0,-5);a.textContent=name.replaceAll('-',' ');b.textContent=String(p.nutrients[k])+' '+String(p.nutrients[name+'_unit']||'');tr.append(a,b);tbl.append(tr)}d.append(summary,tbl);box.append(d);}const known=labelledCompounds(p,data.compounds);if(known.length){const m=document.createElement('div');m.className='product-molecules';for(const id of known){const b=document.createElement('button');b.type='button';b.className='product-compound';b.textContent=data.compounds[id].label;b.onclick=()=>{moleculeId=id;angleX=.3;angleY=.6;$('molecule-pane').hidden=false;$('molecule-list').replaceChildren();$('molecule-name').textContent=data.compounds[id].label+' · '+data.compounds[id].formula;$('molecule-quantity').textContent='Vermeld op ingrediëntlijst · hoeveelheid onbekend';$('molecule-role').textContent=moleculeRoles[id]||'';};m.append(b);}box.append(m);} const src=document.createElement('a');src.href=p.sourceUrl;src.target='_blank';src.rel='noopener';src.textContent='Open*Facts · ODbL 1.0';src.style.color='var(--green)';box.append(src);const again=document.createElement('button');again.className='product-compound';again.type='button';again.textContent='Nieuwe barcode';again.onclick=resetProduct;box.append(again);}
const colors={1:'#dce4e4',6:'#77c8a9',8:'#f16f76',7:'#73adff',15:'#ecc56f',16:'#f2df69'};
function drawMolecule(time){if($('molecule-pane').hidden||$('inspector').hidden||!moleculeId)return;const c=data.compounds[moleculeId],canvas=moleculeCanvas,w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const d=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const g=canvas.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);if(spin&&!drag)angleY=time*.00045;const n=c.atoms.length,mean=c.atoms.reduce((p,a)=>[p[0]+a.x/n,p[1]+a.y/n,p[2]+a.z/n],[0,0,0]);const range=Math.max(1,...c.atoms.map(a=>Math.hypot(a.x-mean[0],a.y-mean[1],a.z-mean[2]))),scale=Math.min(w,h)*.39/range,projection=new Map();for(const a of c.atoms){let x=a.x-mean[0],y=a.y-mean[1],z=a.z-mean[2];let tx=x*Math.cos(angleY)+z*Math.sin(angleY),tz=-x*Math.sin(angleY)+z*Math.cos(angleY);let ty=y*Math.cos(angleX)-tz*Math.sin(angleX),zz=y*Math.sin(angleX)+tz*Math.cos(angleX);projection.set(a.id,{x:w/2+tx*scale,y:h/2+ty*scale,z:zz,a})}g.lineCap='round';for(const bond of c.bonds){const a=projection.get(bond.a),b=projection.get(bond.b);if(!a||!b)continue;g.strokeStyle='#c4e6d3aa';g.lineWidth=bond.order>1?3:2;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();}for(const p of [...projection.values()].sort((a,b)=>a.z-b.z)){const color=colors[p.a.element]||'#e3d8fb',rad=cap(scale*(p.a.element===1?.20:.32),2.6,9);const gr=g.createRadialGradient(p.x-rad*.35,p.y-rad*.35,0,p.x,p.y,rad);gr.addColorStop(0,'#ffffff');gr.addColorStop(.4,color);gr.addColorStop(1,color+'80');g.fillStyle=gr;g.beginPath();g.arc(p.x,p.y,rad,0,Math.PI*2);g.fill();}}
moleculeCanvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];spin=false;moleculeCanvas.setPointerCapture?.(e.pointerId)});moleculeCanvas.addEventListener('pointermove',e=>{if(!drag)return;angleY+=(e.clientX-drag[0])*.012;angleX+=(e.clientY-drag[1])*.012;drag=[e.clientX,e.clientY]});for(const evt of ['pointerup','pointercancel','lostpointercapture'])moleculeCanvas.addEventListener(evt,()=>{drag=null});
let lastGeometry=0;
function refreshGeometry(time){
 if(mode!=='live'||productMode||time-lastGeometry<geometryRest)return;
 if(surfaceCall)return measureApart(time);
 lastGeometry=time;const source=getSource();if(!source||busy&&tracks.length===0)return;
 let touched=false;for(const t of tracks.slice(0,3)){
  if(!isCurrent(t,time,1100))continue;
  restoreAdaptiveDisplay(t);const prev=t.surface,newSurf=extractSurface(source,t,prev);placeSurface(t,prev,newSurf,newSurf&&(()=>measureSurface(source,t)));touched=true;
 }
 if(touched)renderTargets();
}
function placeSurface(t,prev,newSurf,condition){
 if(!newSurf){if(t.identityLostAt===t.seen)t.confirmed=false;t.surface=null;t.condition={state:'unknown',reason:'oppervlak niet betrouwbaar herkenbaar'};if(t.identityLostAt===t.seen&&selected===t.id){selected=null;refViewer.hide();$('inspector').hidden=true;}return;}
 steadyContour(prev,newSurf,t.bbox);
 if(follower&&prev?.section&&t.followedAt>=t.seen)keepPicture(newSurf,prev);
 t.surface=newSurf;t.condition=condition();
}
function inSight(t,source){const [w,h]=stageSize(),r=sourceRect(source,w,h),[iw]=intrinsic(source),[x,y,bw,bh]=t.bbox,s=r?.width/iw;return !r||r.x+(x+bw)*s>=0&&r.x+x*s<=w&&r.y+(y+bh)*s>=0&&r.y+y*s<=h;}
// The same measurement in a worker, one at a time. Its answer belongs to the picture it was taken from:
// the contour moves with the item to where that is by now. It is dropped when the item has been analysed
// anew, lost or measured otherwise in the meantime, or after a pause or another source.
let surfaceOut=false,contoursMissed=0;
// The engine asks again, in a new worker without the reference pictures; elsewhere the page measures by itself from here on.
function contourFailed(e){console.warn(e);sentReferences.clear();if(!engine||++contoursMissed>=MISSES)surfaceCall=null;}
async function measureApart(time){
 if(surfaceOut)return;const source=getSource(),token=generation,since=pauses,jobs=[];if(source!==video||busy&&!tracks.length)return;const began=performance.now();lastGeometry=time;
 // In turns, the longest ago first. What lies outside the visible part of the picture can wait.
 const due=tracks.filter(t=>isCurrent(t,time,1100)&&!t.unseen&&inSight(t,source)).sort((a,b)=>(a.askedAt??-1)-(b.askedAt??-1)),most=workerDraws?Math.max(3,due.filter(t=>t.askedAt===undefined).length):3;due.length=Math.min(due.length,most);
 for(const t of due){t.askedAt=time;const prev=t.surface,view=surfaceView(source,t);if(!view){placeSurface(t,prev,null);jobs.push({t,gone:true});continue;}
  const {crop,...rest}=view,wide=t.neighbours&&wideBox(t.bbox,view.width,view.height),crops=[view.box,...wide?[wide]:[]].map(box=>workerDraws?{box}:{box,pixels:crop(box)});
  jobs.push({t,prev,seen:t.seen,bbox:t.bbox,job:{...contourJob(rest,t,{...rest,fitTime:performance.now()}),crops}});
 }
 if(jobs.some(j=>j.gone))renderSoon();const asked=jobs.filter(j=>j.job);if(!asked.length)return;surfaceOut=true;
 // One copy of the picture as it is now, taken before anything can change it; the worker cuts the items out.
 try{const picture=workerDraws?createImageBitmap(roiFrame):null,sent=performance.now()-began,image=await picture,answer=await surfaceCall({jobs:asked.map(j=>j.job),...(image?{picture:image}:{})},image?[image]:asked.flatMap(j=>j.job.crops.map(c=>c.pixels.buffer)));
  contoursMissed=0;if(answer.unsupported){workerDraws=false;lastGeometry=-Infinity;return;}const {fits,ms}=answer;if(token!==generation||since!==pauses||mode!=='live'||productMode)return;
  // One new contour per frame: each brings a layout and a first drawing. What changed meanwhile is asked again.
  let spent=0;for(let i=0;i<asked.length;i++){let {t,prev,seen,bbox}=asked[i];
   if(i){await new Promise(requestAnimationFrame);if(token!==generation||since!==pauses||mode!=='live'||productMode)return;}
   // Overtaken by a newer analysis. If the item was in view all along and still has no contour under its number,
   // this one goes along to where the item is now, as a contour already shown does. Otherwise it is dropped, also
   // when the newer analysis no longer calls the item whole, or cannot tell its outline from another's.
   if(!tracks.includes(t)&&!prev&&!t.unseen){const next=tracks.find(k=>k.id===t.id);if(next&&!next.surface&&next.class===t.class&&mayHaveContour(next)&&isCurrent(next,performance.now(),1100)){t=next;seen=t.seen;}}
   if(!tracks.includes(t)||t.seen!==seen||(t.surface??null)!==(prev??null)||t.unseen){const next=tracks.find(k=>k.id===t.id);if(next&&!next.surface)next.askedAt=undefined;continue;}const start=performance.now(),{surface,condition}=fits[i];
   if(surface.lost){t.identityLostAt=t.seen;placeSurface(t,prev,null);}
   else{surface.box=movedBox(surface.box,bbox,t.bbox);placeSurface(t,prev,surface,()=>measured(surface)?condition:surfaceCondition(null));}
   renderSoon();spent+=performance.now()-start;
  }
  geometryRest=measureRest(Math.max(sent+spent,ms/2));
 }catch(e){contourFailed(e);}finally{surfaceOut=false;}
}
// Followed contours stay in place without being measured anew, so on a slow phone measuring takes at
// most about a quarter of the time and leaves the rest to following. Other paths keep 120 ms.
// Looking for a barcode is a block of work while a fruit is followed. It keeps its 650 ms where that is
// quick, and otherwise rests fifteen times what it cost the page or five times what it cost a worker,
// which shares the processor with everything else. At most 4 s.
let barcodeRest=650;
// A new measurement of a followed item starts with the picture it had. Where the contour is the same
// to within 1.5% of the item, that picture also remains: drawing it again would show nothing new.
function keepPicture(next,old){
 next.section=old.section;next.sectionShape??=old.sectionShape;const a=next.registration,b=old.drawn;next.drawn=b;
 if(a?.kind==='radial'&&b?.kind==='radial'&&old.raster&&old.sectionKey&&[a.center,...a.boundary].every((p,i)=>{const q=i?b.boundary[i-1]:b.center;return Math.hypot(p[0]-q[0],p[1]-q[1])<.015;})){next.raster=old.raster;next.sectionKey=old.sectionKey;next.visibleKey=old.visibleKey;}
}
const PIECE_MS=6;let geometryRest=120;const measureRest=ms=>cap(.5*geometryRest+.5*ms*4,120,600);
let lastOverlay=0,placedFrame=-1;function loop(t){frameSize=[stage.clientWidth,stage.clientHeight];if(mode==='live'||mode==='paused')drawFeed();if(follower&&mode==='live'&&!productMode&&!awaiting())return followLoop(t);
 if(t-lastOverlay>=32){if(!awaiting()){refreshGeometry(t);refreshResearchContours(t);refreshAdaptiveContours();}updateQuick(t);drawOverlay(t);drawMolecule(t);if(productMode)positionProductTag();lastOverlay=t;}if(productMode&&mode==='live'){if(automaticProduct&&!productBusy&&productSeen&&t-productSeen>2500){toggleProduct(false);autoBarcodeDisabledUntil=t+400;}else if(t-barcodeAt>450)scanBarcode();}else if(!productMode&&mode==='live'){if(t-autoBarcodeAt>barcodeRest)discoverBarcode();if(!busy&&!modelError&&t-lastScan>scanPause)detect(generation);}frameSize=null;requestAnimationFrame(loop);}
// The research path, live. First what keeps the picture right: labels and contours on the newest frame. Then at
// most ONE larger piece of work: reading a frame for the analysis, for contours or for a barcode. They never
// meet in one frame, and the one that has waited longest beyond its own rest goes first, so none starves.
// On a slow device a frame without any larger work follows each one with, except for an analysis that names
// on the screen are waiting for.
let heavyAt=0,frameCost=0,previousFrame=0,answerAge=0;
// overlayOpen: a section still has to be drawn, or the labels were placed anew.
let overlayOpen=true,overlayDrawn='',lastMolecule=0;
function overlayState(){const now=performance.now();let s=scanOn+'|'+layer+'|'+part+'|'+selected+'|'+stageSize().join('x');for(const t of tracks)s+='|'+t.id+(t.identityLostAt===t.seen||t.unseen||!isCurrent(t,now,1250)?'-':'+')+(t.surface?.section?t.surface.sectionKey:'')+(t.surface?.registration?.valid?'r':'');return s;}
const toRead=['apple','orange','carrot'].filter(k=>references[k]?.fallback);
function followLoop(t){
 const begun=performance.now(),fresh=roiFrameAt!==placedFrame;frameCost+=(Math.min(400,t-previousFrame)-frameCost)*.2;previousFrame=t;
 if(layoutDue){renderTargets();placedFrame=roiFrameAt;}else if(fresh){placedFrame=roiFrameAt;moveLabels();}
 // Between two camera pictures the drawing on the screen is still right, unless something else in it changed. Whether
 // a name is still recent enough is looked at in every frame.
 if(fresh||t-lastOverlay>=32&&(overlayOpen||layer==='molecules'||!refViewer.root.hidden||overlayState()!==overlayDrawn)){overlayOpen=false;drawOverlay(t);overlayDrawn=overlayState();lastOverlay=t;}
 if(t-lastMolecule>=32){drawMolecule(t);lastMolecule=t;}
 const jobs=[];
 // The reference pictures are read once. Before the first name there is time for it; afterwards it holds up a frame.
 if(toRead.length&&surfaceCall&&!tracks.length){const img=referenceImage(toRead[0]);if(img){toRead.shift();texture(img);}}
 // An answer describes a picture that is `answerAge` old by then. On a slow device the next analysis therefore
 // starts at once: a name must be confirmed well before it is too old to be shown.
 const oldest=Math.max(0,...tracks.map(k=>t-k.seen)),urgent=!scanPause||oldest>=900||!!tracks.length&&oldest+answerAge>1200;if(!busy&&!modelError&&(urgent||t-lastScan>scanPause))jobs.push({late:urgent?9.5:.5+(t-lastScan-scanPause)/300,run:()=>{detect(generation);}});
 // A contour moves with its item, so measuring it again can wait; where the item is cannot. When frames take
 // longer than a camera picture lasts, the rest between two measurements grows with them, up to 1.2 s.
 const first=unmeasured(),rest=Math.min(1200,geometryRest*Math.max(1,(frameCost/40)**2));
 // Without an item there is nothing to measure, and nothing that may hold up the search for a barcode.
 if(!surfaceOut&&tracks.length&&(first||t-lastGeometry>=rest))jobs.push({late:first?1.5:(t-lastGeometry-rest)/Math.max(120,rest),run(){const before=lastGeometry;if(first)lastGeometry=-Infinity;refreshGeometry(t);if(!surfaceCall&&lastGeometry!==before)geometryRest=measureRest(performance.now()-begun);}});
 if(t-autoBarcodeAt>barcodeRest)jobs.push({late:(t-autoBarcodeAt-barcodeRest)/barcodeRest,run(){const start=performance.now();discoverBarcode();barcodeRest=cap(Math.max((performance.now()-start)*15,(barcodeReader?.workMs??0)*5),650,4000);}});
 jobs.sort((a,b)=>b.late-a.late);const job=jobs[0];if(job&&(frameCost<50||heavyAt!==1||job.late>=9)){job.run();heavyAt=1;}else heavyAt=0;
 frameSize=null;requestAnimationFrame(loop);
}
function pause(){resetAdaptiveContour();resetResearchContour();for(const t of tracks){t.lastDirectRoi=null;if(t.surface)t.surface.motionSeed=null;}if(mode==='paused'&&(manualActive||manualBox||tracks.some(t=>t.confirmed||t.preview||t.patch))){clear();}if(mode==='live'){mode='paused';pauses++;dropCameraLookup();video.pause();drawFeed();
 // The engine's contours moved with the picture that now stands still; measuring them by colour would replace them by worse.
 if(!productMode){if(!engine)for(const t of tracks){t.surface=extractSurface(video,t);t.condition=measureSurface(video,t);}if(selected&&!tracks.some(t=>t.id===selected&&t.identityLostAt!==t.seen)){selected=null;refViewer.hide();$('inspector').hidden=true;}renderTargets();}
 setStatus('Gepauzeerd');}else if(mode==='paused'){if(productMode)productBox=null;productLines=[];renderProductProperties();mode='live';quick.reset();if(instanceObserver)follower.reset();if(instanceObserver&&!productMode){instanceTracker.reset();tracks=[];selected=null;lastCondition=null;projection=null;refViewer.hide();$('inspector').hidden=true;stage.dataset.inspectorTop='false';targetRoot.replaceChildren();propertyRoot.replaceChildren();delete stage.dataset.instanceStats;}awaitPicture();video.play().catch(()=>{});lastScan=0;setStatus('Scannen…');}show();}
$('product-mode').onclick=()=>toggleProduct(false); $('barcode-reset').onclick=resetProduct; $('barcode-form').onsubmit=e=>{e.preventDefault();const code=validGTIN($('barcode-input').value); if(!code){$('product-status').textContent='Controleer de barcode';return;}loadProduct(code,null);};
$('retry').onclick=retryModel;$('start').onclick=()=>{if(modelError)recoverObserver();switchCamera()};$('rail-camera').onclick=switchCamera;$('freeze').onclick=pause;$('sample').onclick=$('sample-scan').onclick=()=>usePhoto(rel('fixtures/banana-single.jpg'));$('upload').onclick=$('upload-start').onclick=()=>$('file').click();$('file').onchange=e=>{const f=e.target.files?.[0];if(f){if(f.size>20*1024*1024){setStatus('Foto maximaal 20 MB');return;}usePhoto(URL.createObjectURL(f),true)}e.target.value=''};$('scan-layer').onclick=()=>openDock('view-dock');$('close-inspector').onclick=()=>{if(productMode){$('inspector').hidden=true;renderProductProperties();return;}closeDetails()};for(const el of document.querySelectorAll('[data-layer]'))el.onclick=()=>setLayer(el.dataset.layer);$('info').onclick=$('start-info').onclick=()=>$('about').showModal();$('close-about').onclick=()=>{$('about').close();try{localStorage.setItem('eai-fruitscan-intro','1')}catch{}};
window.addEventListener('resize',()=>{if(productMode){positionProductTag();renderProductProperties()}else renderTargets()});window.addEventListener('pagehide',()=>{++generation;adaptiveScheduler?.invalidate();roiScheduler?.invalidate();stopStream()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='live')pause()});
$('home').onclick=()=>{resetSource();automaticProduct=false;sessionProducts.clear();++generation;stopStream();if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null;}productMode=false;stage.classList.remove('product-active');$('product-mode').setAttribute('aria-pressed','false');clear();mode='idle';photo.removeAttribute('src');realOpacity=xrayOpacity=1;$('real-opacity').value=$('xray-opacity').value='1';applyView();setMenu(false);show();setStatus('Klaar');modelStatus();};
// Source and camera information remain available from the discreet info button.
show();if(!mirror?.concurrent)requestAnimationFrame(loop);
// The opt-in localhost observer still initializes its readiness indicator.
// Production fetches COCO only after a camera / photo action.
if(instanceObserver&&!engine)setTimeout(warmModel,100);
// Embed only in the same-origin Anatomiespiegel host. The standalone app
// keeps its normal camera, photo, gallery and barcode controls.
if(mirror?.concurrent){
 stage.dataset.mirrorConcurrent='true';
 import('./mirror-runtime.mjs').then(({startMirrorScanner})=>startMirrorScanner(mirror,video,data,document.baseURI)).catch(()=>mirror.present([], 'failed'));
}else if(mirror){
 stage.dataset.mirrorEmbedded='true';
 const btn=document.createElement('button');btn.type='button';btn.id='mirror-return';btn.setAttribute('aria-label','Terug naar anatomie');
 btn.innerHTML='<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 8v7m-6-4 6-2 6 2m-6 4-4 6m4-6 4 6"/></svg><span>Anatomie</span>';
 btn.onclick=()=>mirror.back();$('dock-bar').prepend(btn);
 const back=document.createElement('button');back.type='button';back.id='mirror-return-start';back.textContent='Terug naar anatomie';back.onclick=()=>mirror.back();
 document.querySelector('.start-controls').append(back);
 // The parent owns the camera while this view is mounted. A photo or gallery
 // mode would otherwise keep an unseen camera open, so use standalone for those.
 for(const id of ['upload','sample-scan','upload-start','sample','models-start'])$(id).hidden=true;
 $('home').querySelector('span').textContent='Stop';$('home').setAttribute('aria-label','Camera stoppen');$('home').onclick=()=>mirror.stop();
 switchCamera();
}
