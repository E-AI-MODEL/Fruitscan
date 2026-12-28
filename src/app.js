import './style.css';
import data from '../data/fruit-knowledge.json';
import {coverRect,track,visibleSurface,surfaceMask} from './engine.js';
import {maskGeometry,renderSection,moleculeGlyph,peelMeter,peelColours} from './xray.js';
const $=id=>document.getElementById(id),stage=$('stage'),video=$('camera'),photo=$('photo'),overlay=$('overlay'),ctx=overlay.getContext('2d'),targetRoot=$('targets'),moleculeCanvas=$('molecule-canvas');
const detectCanvas=document.createElement('canvas'),detectCtx=detectCanvas.getContext('2d',{willReadFrequently:true});
const crop=document.createElement('canvas'),cropCtx=crop.getContext('2d',{willReadFrequently:true});
const maskCanvas=document.createElement('canvas');
let manualBox=null,manualActive=false,modelPromise=null,modelState='idle',modelProgress=0,modelError=false,waitingModel=false,stream=null,mode='idle',busy=false,generation=0,tracks=[],selected=null,layer='structure',part=0,moleculeId=null,scanOn=true,lastScan=0,lastCondition=null,photoUrl=null,projection=null,angleX=.3,angleY=.6,drag=null,spin=true;
const setStatus=t=>{$('status').textContent=t;};
function modelStatus(){if(!manualActive&&!manualBox&&(mode==='idle'||waitingModel)){if(modelState==='loading')setStatus(modelProgress===0?'Herkenning voorbereiden…':modelProgress<100?'Herkenning laden '+modelProgress+'%…':'Herkenning starten…');else if(modelState==='ready'&&mode==='idle')setStatus('Klaar');else if(modelState==='failed')setStatus('Herkenning niet beschikbaar');}$('retry').hidden=modelState!=='failed';}
const rel=p=>new URL(p,document.baseURI).href;
const getSource=()=>mode==='live'||mode==='paused'?video:mode==='photo'?photo:null;
const intrinsic=source=>source===video?[video.videoWidth,video.videoHeight]:[photo.naturalWidth,photo.naturalHeight];
const cap=(x,min,max)=>Math.max(min,Math.min(max,x));
function size(){const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2);if(overlay.width!==Math.round(w*d)||overlay.height!==Math.round(h*d)){overlay.width=Math.round(w*d);overlay.height=Math.round(h*d);}ctx.setTransform(d,0,0,d,0,0);return {w,h};}
function show(){const idle=mode==='idle';$('welcome').hidden=!idle;$('reticle').hidden=idle;video.hidden=!(mode==='live'||mode==='paused');$('feed-canvas').hidden=video.hidden;photo.hidden=mode!=='photo';for(const id of ['start','sample','upload-start'])$(id).hidden=!idle;for(const id of ['rail-camera','freeze','upload','scan-layer'])$(id).hidden=idle;$('freeze').disabled=mode==='photo';$('freeze').querySelector('span').textContent=mode==='paused'?'Verder':'Pauze';$('freeze').setAttribute('aria-label',mode==='paused'?'Beeld hervatten':'Beeld pauzeren');}
function drawFeed(){if(video.hidden||video.readyState<2)return;const c=$('feed-canvas'),w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2),cw=Math.round(w*d),ch=Math.round(h*d);if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch;}const r=coverRect(video.videoWidth,video.videoHeight,cw,ch);if(r)c.getContext('2d').drawImage(video,r.x,r.y,r.width,r.height);}
let menuClosed=false;function toggleMenu(){menuClosed=!menuClosed;stage.dataset.menuHidden=String(menuClosed);$('panel-toggle').setAttribute('aria-expanded',String(!menuClosed));$('panel-toggle').setAttribute('aria-label',menuClosed?'Menu openen':'Menu verbergen');if(menuClosed)dismiss();}
$('panel-toggle').onclick=toggleMenu;
function dismiss(){manualBox=null;$('manual-pane').hidden=true;selected=null;$('inspector').hidden=true;renderTargets();}
function clear(){$('source-panel').hidden=false;$('layer-tabs').hidden=false;manualBox=null;manualActive=false;$('manual-pane').hidden=true;tracks=[];selected=null;projection=null;lastCondition=null;targetRoot.replaceChildren();$('inspector').hidden=true;}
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
function warmModel(){if(!modelPromise&&!modelError)model().catch(e=>console.warn('Herkenning:',String(e)));}
function retryModel(){modelError=false;lastScan=0;if(manualActive||manualBox)clear();if(mode==='paused')pause();if(mode==='idle')warmModel();else detect(generation);}
async function switchCamera(){const token=++generation;stopStream();clear();if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null}mode='idle';show();setStatus('Camera openen…');try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera heeft HTTPS en toestemming nodig');const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});if(token!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(token!==generation)return;mode='live';show();setStatus('Camera actief');await detect(token);}catch(e){if(token!==generation)return;stopStream();mode='idle';show();setStatus('Camera niet beschikbaar');console.warn(e);}}
async function usePhoto(url,objectUrl=false){const token=++generation;stopStream();clear();if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=objectUrl?url:null;mode='photo';show();setStatus('Foto openen…');try{await new Promise((resolve,reject)=>{photo.onload=resolve;photo.onerror=reject;photo.src=url;if(photo.complete&&photo.naturalWidth)resolve();});if(generation!==token)return;await detect(token);}catch(e){if(generation===token){setStatus('Foto of model niet beschikbaar');console.warn(e)}}}
async function detect(token=generation){if(busy||modelError||manualActive)return;const source=getSource();if(!source||token!==generation)return;const [iw,ih]=intrinsic(source);if(!iw||!ih)return;busy=true;try{waitingModel=true;modelStatus();const m=await model();waitingModel=false;if(token!==generation||mode==='paused'||manualActive)return;setStatus('Scannen…');const scale=Math.min(1,640/Math.max(iw,ih));detectCanvas.width=Math.max(1,Math.round(iw*scale));detectCanvas.height=Math.max(1,Math.round(ih*scale));detectCtx.drawImage(source,0,0,detectCanvas.width,detectCanvas.height);const predictions=await m.detect(detectCanvas,20,.50);if(token!==generation||mode==='paused'||manualActive)return;const sx=iw/detectCanvas.width,sy=ih/detectCanvas.height;const normalized=predictions.map(p=>({...p,bbox:p.bbox.map((n,i)=>n*(i%2===0?sx:sy))}));tracks=track(tracks,normalized,performance.now(),.58);for(const t of tracks){t.surface=extractSurface(source,t);t.condition=measureSurface(source,t);}if(selected&&!tracks.some(t=>t.id===selected)){selected=null;$('inspector').hidden=true;}const t=tracks.find(t=>t.id===selected);if(t){lastCondition=t.condition;if(layer==='condition')paintCondition(t);}
 lastScan=performance.now();setStatus(tracks.length?`${tracks.length} ${tracks.length===1?'vrucht':'vruchten'}`:'Zoek appel, banaan, sinaasappel');renderTargets();
 }catch(e){if(token===generation){console.warn(e);if(!manualActive&&!manualBox)setStatus('Tik op fruit of laad opnieuw');lastScan=performance.now()+4000;}}finally{waitingModel=false;busy=false;if(token!==generation&&mode!=='idle'&&mode!=='paused')queueMicrotask(()=>detect(generation));}}
function extractSurface(source,t){const [iw,ih]=intrinsic(source);const [x,y,w,h]=t.bbox;const x0=cap(x,0,iw),y0=cap(y,0,ih),x1=cap(x+w,0,iw),y1=cap(y+h,0,ih);if(x1-x0<12||y1-y0<12||w<12||h<12)return null;const side=128;crop.width=side;crop.height=side;cropCtx.drawImage(source,x0,y0,x1-x0,y1-y0,0,0,side,side);const pixels=cropCtx.getImageData(0,0,side,side).data; const mask=surfaceMask(pixels,side,side,t.class),box=[x0,y0,x1-x0,y1-y0],shape=maskGeometry(mask,box[2]/box[3]);return {pixels,mask,side,box,shape};}
function measureSurface(source,t){const surf=t.surface||extractSurface(source,t);if(!surf||!surf.mask)return{state:'unknown',reason:'oppervlak niet betrouwbaar herkenbaar'};return visibleSurface(surf.pixels,surf.side,surf.side,t.class,surf.mask);}
function pick(id){const t=tracks.find(x=>x.id===id);if(!t)return;$('manual-pane').hidden=true;$('layer-tabs').hidden=false;selected=id;part=0;const f=data.fruits[t.class];moleculeId=f.compounds[0].compound;lastCondition=t.condition||measureSurface(getSource(),t);$('inspector').hidden=false;$('fruit-label').textContent=f.label;$('fruit-science').textContent=f.scientific+(t.manual?' · zelf gekozen':'');setLayer('structure');renderTargets();}
function setLayer(name){layer=name;for(const btn of document.querySelectorAll('[data-layer]'))btn.setAttribute('aria-pressed',String(btn.dataset.layer===name));$('structure-pane').hidden=name!=='structure';$('molecule-pane').hidden=name!=='molecules';$('condition-pane').hidden=name!=='condition';const t=tracks.find(x=>x.id===selected);if(!t)return;const f=data.fruits[t.class];if(name==='structure'){const list=$('layers');list.replaceChildren();f.layers.forEach((v,i)=>{const b=document.createElement('button');b.textContent=v;b.type='button';b.setAttribute('aria-pressed',String(part===i));b.onclick=()=>{part=i;setLayer('structure')};list.append(b)})}else if(name==='molecules'){paintMolecules(f)}else paintCondition(t);paintSources(f);}
function paintMolecules(f){const list=$('molecule-list');list.replaceChildren();for(const link of f.compounds){const c=data.compounds[link.compound],b=document.createElement('button');b.textContent=c.label;b.setAttribute('aria-pressed',String(moleculeId===link.compound));b.onclick=()=>{moleculeId=link.compound;angleX=.3;angleY=.6;paintMolecules(f);paintSources(f)};list.append(b)}const link=f.compounds.find(x=>x.compound===moleculeId)||f.compounds[0],c=data.compounds[link.compound];moleculeId=link.compound;$('molecule-name').textContent=`${c.label} · ${c.formula}`;$('molecule-quantity').textContent=link.referenceAmount?`${link.referenceAmount.amount} ${link.referenceAmount.unit} / 100 g · referentie`:'Bekende stof · hoeveelheid onbekend';}
function paintCondition(t){const c=lastCondition||{state:'unknown',reason:'onvoldoende beeld'};$('condition-label').textContent=c.label||'Onbekend';const bar=$('condition-bar');bar.replaceChildren();if(c.state==='observed')c.parts.forEach((v,i)=>{const b=document.createElement('span');b.style.background=['#8de69c','#f4e17b','#bb8c65','#a2aab0'][i];b.style.width=`${v*100}%`;bar.append(b)});$('condition-caption').textContent=c.reason;const ripe=$('ripening');ripe.hidden=t.class!=='banana';if(!ripe.hidden){const a=data.nutrientRecords.banana.nutrients.find(n=>n.name==='Starch'),b=data.nutrientRecords['banana-overripe'].nutrients.find(n=>n.name==='Starch');ripe.textContent=`Referentie: zetmeel ${a.amount} → ${b.amount} g / 100 g (rijp / overrijp).`;}}
function paintSources(f){const box=$('sources');box.replaceChildren();const a=(label,url)=>{const el=document.createElement('a');el.textContent=label;el.href=url;el.target='_blank';el.rel='noopener';box.append(el)};a('USDA FoodData Central',data.nutrientRecords[f.nutrientRecord].url);a('Botanische doorsnede','https://nickrentlab.siu.edu/PlantAnatomyWeb/LecturesDLN/Lecture24_Fruits.html');a('USDA fruitchemie','https://www.ars.usda.gov/ARSUserFiles/oc/np/commercialstorage/commercialstorage.pdf#page=148');if(layer==='molecules'&&moleculeId)a('PubChem · '+data.compounds[moleculeId].label,data.compounds[moleculeId].url);a('Fruits-360 foto’s (CC BY-SA 4.0)','https://github.com/fruits-360/fruits-360-multi');}
// The user's tap is a geometric observation, not an automated fruit label.
function offerManual(e){if(!['live','paused','photo'].includes(mode)||e.target.closest('button,#inspector,#rail,dialog,header'))return;
 const source=getSource(),[iw,ih]=intrinsic(source),r=coverRect(iw,ih,stage.clientWidth,stage.clientHeight);if(!r)return;
 const rect=stage.getBoundingClientRect(),s=r.width/iw,x=(e.clientX-rect.left-r.x)/s,y=(e.clientY-rect.top-r.y)/s;
 if(x<0||x>iw||y<0||y>ih)return;
 if(mode==='live')pause();
 const w=Math.min(iw,ih)*.53,h=w;manualBox=[cap(x-w/2,0,Math.max(0,iw-w)),cap(y-h/2,0,Math.max(0,ih-h)),w,h];
 $('inspector').hidden=false;$('fruit-label').textContent='Welke vrucht?';$('fruit-science').textContent='Zelf kiezen';$('layer-tabs').hidden=true;for(const id of ['structure-pane','molecule-pane','condition-pane'])$(id).hidden=true;$('manual-pane').hidden=false;$('source-panel').hidden=true;
}
function chooseManual(kind){if(!manualBox||!data.fruits[kind])return;manualActive=true;const t={id:-1,class:kind,bbox:manualBox,manual:true,seen:performance.now()};t.surface=extractSurface(getSource(),t);t.condition=measureSurface(getSource(),t);tracks=[t];$('source-panel').hidden=false;setStatus('Zelf gekozen');pick(t.id);}
stage.addEventListener('click',offerManual);for(const b of document.querySelectorAll('[data-manual]'))b.onclick=()=>chooseManual(b.dataset.manual);
// The compact labels live above the camera and move with each tracked crop.
// Selection is optional; the section and visible-condition indication are automatic.
function renderTargets(){
 const source=getSource();if(!source)return;
 const [iw,ih]=intrinsic(source),vw=stage.clientWidth,vh=stage.clientHeight,r=coverRect(iw,ih,vw,vh);if(!r)return;
 projection={...r,scale:r.width/iw};targetRoot.hidden=!scanOn;
 const old=new Map([...targetRoot.children].map(b=>[Number(b.dataset.id),b])),present=new Set(),occupied=[];
 const sorted=[...tracks].sort((a,b)=>a.id===selected?-1:b.id===selected?1:b.bbox[2]*b.bbox[3]-a.bbox[2]*a.bbox[3]);
 for(const t of sorted){
  const [x,y,w,h]=t.surface?.box||t.bbox,s=projection.scale,left=r.x+x*s,top=r.y+y*s,fw=w*s,fh=h*s;
  if(left+fw<0||left>vw||top+fh<0||top>vh)continue;
  const f=data.fruits[t.class],meter=peelMeter(t.condition,t.class);let el=old.get(t.id);
  if(!el){
   el=document.createElement('button');el.className='target';el.dataset.id=t.id;el.innerHTML='<span class="target-name"></span><span class="target-anatomy"></span><span class="target-compound"></span><span class="target-meter-title"><span>Versheid</span><strong></strong></span><span class="target-meter"><i></i><i></i><i></i><i></i></span>';
   el.onclick=()=>pick(t.id);targetRoot.append(el);
  }
  present.add(t.id);el.querySelector('.target-name').textContent=f.label+(t.manual?' · zelf':'');el.querySelector('.target-anatomy').textContent=t.class==='orange'?'Partjes · sapblaasjes':t.class==='apple'?'Klokhuis · pitten':'Vaatbundels · vruchtvlees';el.querySelector('.target-compound').textContent=t.class==='orange'?'Water · Citroenzuur':t.class==='apple'?'Water · Appelzuur':'Water · Fructose';
  el.querySelector('.target-meter-title strong').textContent=meter.label;el.querySelector('.target-meter').dataset.unknown=String(meter.stage===null);
  [...el.querySelectorAll('.target-meter i')].forEach((b,i)=>{b.style.flexBasis=meter.parts&&meter.stage!==null?meter.parts[i]*100+'%':'0%';b.style.background=peelColours[i]});
  el.setAttribute('aria-label',f.label+(t.manual?' zelf gekozen':'')+', versheidsindicatie: '+meter.label);el.setAttribute('aria-pressed',String(selected===t.id));
  const cw=136,ch=76,surf=t.surface;
  const inset=[cap((18-left)/fw,0,1),cap((65-top)/fh,0,1),cap((vw-18-left)/fw,0,1),cap((vh-90-top)/fh,0,1)];
  if(surf?.mask){surf.sectionShape=maskGeometry(surf.mask,fw/fh,inset);surf.visibleKey=inset.map(v=>v.toFixed(2)).join(':');}
  const a=surf?.sectionShape?.anchor||[.5,.55],anchor=[left+a[0]*fw,top+a[1]*fh];
  const radius=surf?.sectionShape?cap(Math.min(fw,fh)*surf.sectionShape.peak/surf.side,12,110):18;
  const options=[[anchor[0]+radius+cw/2+8,anchor[1]],[anchor[0]-radius-cw/2-8,anchor[1]],[anchor[0],anchor[1]+radius+ch/2+8],[anchor[0],anchor[1]-radius-ch/2-8]];
  const candidates=options.map(([a,b])=>[cap(a,cw/2+6,vw-cw/2-6),cap(b,63+ch/2,vh-82-ch/2)]);
  const cost=([a,b])=>{const dx=Math.max(0,Math.abs(a-anchor[0])-cw/2),dy=Math.max(0,Math.abs(b-anchor[1])-ch/2);return occupied.reduce((v,o)=>v+Math.max(0,cw-Math.abs(a-o[0]))*Math.max(0,ch-Math.abs(b-o[1]))*10,0)+Math.max(0,radius-Math.hypot(dx,dy))*55+Math.hypot(a-anchor[0],b-anchor[1])};
  candidates.sort((a,b)=>cost(a)-cost(b));const point=candidates[0];occupied.push(point);t.tag=point;
  el.style.left=point[0]+'px';el.style.top=point[1]+'px';
 }
 for(const [id,el] of old)if(!present.has(id))el.remove();
}
function drawOverlay(time){
 const {w,h}=size();ctx.clearRect(0,0,w,h);if(!scanOn||!projection)return;
 for(const t of tracks){
  const tagElement=targetRoot.querySelector('[data-id="'+t.id+'"]');if(mode==='live'&&time-t.seen>1250){if(tagElement)tagElement.hidden=true;continue;}if(tagElement)tagElement.hidden=false;
  const surf=t.surface,active=t.id===selected,[x,y,bw,bh]=surf?.box||t.bbox,s=projection.scale,left=projection.x+x*s,top=projection.y+y*s,fw=bw*s,fh=bh*s;
  if(fw<14||fh<14||!surf?.mask||!surf.shape)continue;
  const ew=Math.round(Math.max(28,Math.min(280,fw))),eh=Math.round(Math.max(28,Math.min(280,fh)));
  const inset=[cap((18-left)/fw,0,1),cap((65-top)/fh,0,1),cap((w-18-left)/fw,0,1),cap((h-90-top)/fh,0,1)];
  const sectionKey=[ew,eh,active,part,...inset.map(v=>v.toFixed(2))].join(':');
  if(surf.sectionKey!==sectionKey){
   const shape=surf.visibleKey===inset.map(v=>v.toFixed(2)).join(':')?surf.sectionShape:maskGeometry(surf.mask,fw/fh,inset);if(!shape)continue;
   surf.sectionShape=shape;surf.section=document.createElement('canvas');surf.section.width=ew;surf.section.height=eh;
   renderSection(surf.section.getContext('2d'),maskCanvas,surf.mask,shape,t.class,ew,eh,active,part);surf.sectionKey=sectionKey;
  }
  ctx.drawImage(surf.section,left,top,fw,fh);
  const [ax,ay]=surf.sectionShape.anchor,px=left+ax*fw,py=top+ay*fh;
  if(t.tag){ctx.save();ctx.strokeStyle='#c8f4fed0';ctx.lineWidth=1.1;ctx.beginPath();const dx=t.tag[0]-px,dy=t.tag[1]-py,n=Math.hypot(dx,dy)||1,rr=Math.min(n,Math.min(fw,fh)*surf.sectionShape.peak/surf.side*.85);ctx.moveTo(px+dx/n*rr,py+dy/n*rr);ctx.lineTo(...t.tag);ctx.stroke();ctx.fillStyle='#ddfbff';ctx.beginPath();ctx.arc(px,py,2.4,0,Math.PI*2);ctx.fill();ctx.restore();}
  // Real conformer geometry, placed as a schematic magnified overlay; never
  // a claim to have measured molecules at this location.
  if(active&&layer==='molecules'&&moleculeId){
   const radius=cap(Math.min(fw,fh)*.32,12,70);ctx.save();ctx.fillStyle='#082b3cbb';ctx.beginPath();ctx.arc(px,py,radius*1.27,0,Math.PI*2);ctx.fill();moleculeGlyph(ctx,data.compounds[moleculeId],px,py,radius,time);ctx.restore();
  }else if(Math.min(fw,fh)>65){
   const id=t.class==='orange'?'citric':t.class==='apple'?'malic':'fructose',radius=cap(Math.min(fw,fh)*.10,7,17),mx=px,my=py+Math.min(surf.sectionShape.peak/surf.side*fh*.18,14);
   ctx.save();ctx.globalAlpha=.95;moleculeGlyph(ctx,data.compounds[id],mx,my,radius,time);ctx.restore();
  }
 }
}
const colors={1:'#dce4e4',6:'#77c8a9',8:'#f16f76',7:'#73adff',15:'#ecc56f',16:'#f2df69'};
function drawMolecule(time){if($('molecule-pane').hidden||$('inspector').hidden||!moleculeId)return;const c=data.compounds[moleculeId],canvas=moleculeCanvas,w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const d=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const g=canvas.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);if(spin&&!drag)angleY=time*.00045;const n=c.atoms.length,mean=c.atoms.reduce((p,a)=>[p[0]+a.x/n,p[1]+a.y/n,p[2]+a.z/n],[0,0,0]);const range=Math.max(1,...c.atoms.map(a=>Math.hypot(a.x-mean[0],a.y-mean[1],a.z-mean[2]))),scale=Math.min(w,h)*.39/range,projection=new Map();for(const a of c.atoms){let x=a.x-mean[0],y=a.y-mean[1],z=a.z-mean[2];let tx=x*Math.cos(angleY)+z*Math.sin(angleY),tz=-x*Math.sin(angleY)+z*Math.cos(angleY);let ty=y*Math.cos(angleX)-tz*Math.sin(angleX),zz=y*Math.sin(angleX)+tz*Math.cos(angleX);projection.set(a.id,{x:w/2+tx*scale,y:h/2+ty*scale,z:zz,a})}g.lineCap='round';for(const bond of c.bonds){const a=projection.get(bond.a),b=projection.get(bond.b);if(!a||!b)continue;g.strokeStyle='#c4e6d3aa';g.lineWidth=bond.order>1?3:2;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();}for(const p of [...projection.values()].sort((a,b)=>a.z-b.z)){const color=colors[p.a.element]||'#e3d8fb',rad=cap(scale*(p.a.element===1?.20:.32),2.6,9);const gr=g.createRadialGradient(p.x-rad*.35,p.y-rad*.35,0,p.x,p.y,rad);gr.addColorStop(0,'#ffffff');gr.addColorStop(.4,color);gr.addColorStop(1,color+'80');g.fillStyle=gr;g.beginPath();g.arc(p.x,p.y,rad,0,Math.PI*2);g.fill();}}
moleculeCanvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];spin=false;moleculeCanvas.setPointerCapture?.(e.pointerId)});moleculeCanvas.addEventListener('pointermove',e=>{if(!drag)return;angleY+=(e.clientX-drag[0])*.012;angleX+=(e.clientY-drag[1])*.012;drag=[e.clientX,e.clientY]});for(const evt of ['pointerup','pointercancel','lostpointercapture'])moleculeCanvas.addEventListener(evt,()=>{drag=null});
let lastOverlay=0;function loop(t){if(mode==='live'||mode==='paused')drawFeed();if(t-lastOverlay>=32){drawOverlay(t);drawMolecule(t);lastOverlay=t;}if(mode==='live'&&!busy&&!modelError&&t-lastScan>260)detect(generation);requestAnimationFrame(loop);}
function pause(){if(mode==='paused'&&(manualActive||manualBox)){clear();}if(mode==='live'){mode='paused';video.pause();setStatus('Gepauzeerd');}else if(mode==='paused'){mode='live';video.play();lastScan=0;setStatus('Scannen…');}show();}
$('retry').onclick=retryModel;$('start').onclick=()=>{if(modelError)modelError=false;switchCamera()};$('rail-camera').onclick=switchCamera;$('freeze').onclick=pause;$('sample').onclick=()=>usePhoto(rel('fixtures/banana_orange.jpg'));$('upload').onclick=$('upload-start').onclick=()=>$('file').click();$('file').onchange=e=>{const f=e.target.files?.[0];if(f){if(f.size>20*1024*1024){setStatus('Foto maximaal 20 MB');return;}usePhoto(URL.createObjectURL(f),true)}e.target.value=''};$('scan-layer').onclick=()=>{$('scan-layer').setAttribute('aria-pressed',String(scanOn=!scanOn));targetRoot.hidden=!scanOn;renderTargets()};$('close-inspector').onclick=dismiss;for(const el of document.querySelectorAll('[data-layer]'))el.onclick=()=>setLayer(el.dataset.layer);$('info').onclick=()=>$('about').showModal();$('close-about').onclick=()=>{$('about').close();try{localStorage.setItem('eai-fruitscan-intro','1')}catch{}};
window.addEventListener('resize',()=>{renderTargets()});window.addEventListener('pagehide',()=>{++generation;stopStream()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='live')pause()});
try{if(!localStorage.getItem('eai-fruitscan-intro'))$('about').showModal()}catch{$('about').showModal()}
show();requestAnimationFrame(loop);setTimeout(warmModel,100);
