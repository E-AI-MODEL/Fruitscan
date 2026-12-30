// Bundled into a blank page by browser-benchmark.mjs. Both functions run shipped code:
// `live` repeats detect() of src/app.js in its order and constants; `instance` calls
// the research worker through its client. Overlays use the same registration modules.
import {track,surfaceMask} from '../../../src/engine.js';
import {surfaceBox,fitSurface,registerInstance} from '../../../src/instance-surface.mjs';
import {makeInstanceObserver,FRAME_SIDE} from '../../../src/instance-client.mjs';
const SIDE=160,OWN=['apple','banana','orange','carrot'];
async function open(url){const im=new Image();im.src=url;await im.decode();return im;}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d',{willReadFrequently:true})];};
function cropper(im){const [,g]=canvas(SIDE,SIDE);return b=>{g.drawImage(im,...b,0,0,SIDE,SIDE);return g.getImageData(0,0,SIDE,SIDE).data;};}
function outline(box,f){if(!f?.valid)return null;const p=f.kind==='radial'?f.boundary:[...f.points.map(x=>x.left),...f.points.map(x=>x.right).reverse()];return p.map(q=>[box[0]+q[0]*box[2],box[1]+q[1]*box[3]]);}
let model,observer;
globalThis.prepareLive=async backend=>{const [tf,coco]=[globalThis.benchTf,globalThis.benchCoco];if(backend==='wasm')globalThis.benchWasmPaths('/tfwasm/');await tf.setBackend(backend);await tf.ready();model=await coco.load({base:'lite_mobilenet_v2',modelUrl:'/model/model.json'});return tf.getBackend();};
globalThis.live=async url=>{const im=await open(url),iw=im.naturalWidth,ih=im.naturalHeight,k=Math.min(1,640/Math.max(iw,ih));let [c,g]=canvas(Math.max(1,Math.round(iw*k)),Math.max(1,Math.round(ih*k)));g.drawImage(im,0,0,c.width,c.height);const start=performance.now();
 let found=(await model.detect(c,20,.5)).map(p=>({...p,bbox:p.bbox.map((n,i)=>n*(i%2?ih/c.height:iw/c.width))})),crop=false;
 if(!found.some(p=>OWN.includes(p.class)&&p.score>=.58)&&Math.max(iw,ih)>=420){crop=true;const cw=iw*.68,ch=ih*.68,cx=(iw-cw)/2,cy=(ih-ch)/2,s=Math.min(1,640/Math.max(cw,ch));[c,g]=canvas(Math.round(cw*s),Math.round(ch*s));g.drawImage(im,cx,cy,cw,ch,0,0,c.width,c.height);const rx=cw/c.width,ry=ch/c.height;
  found=(await model.detect(c,20,.5)).filter(p=>p.bbox[0]>2&&p.bbox[1]>2&&p.bbox[0]+p.bbox[2]<c.width-2&&p.bbox[1]+p.bbox[3]<c.height-2).map(p=>({...p,bbox:[cx+p.bbox[0]*rx,cy+p.bbox[1]*ry,p.bbox[2]*rx,p.bbox[3]*ry]}));}
 const ms=performance.now()-start,pixels=cropper(im),tracks=track([],found,performance.now(),.58);
 return {ms,crop,located:found.map(p=>({bbox:p.bbox,score:p.score})),instances:tracks.map(t=>{const box=t.geometryAmbiguous?null:surfaceBox(t.bbox,iw,ih,t.class==='banana'?.13:0),mask=box&&surfaceMask(pixels(box),SIDE,SIDE,t.class);return {class:t.class,confidence:t.score,form:'unknown',bbox:t.bbox,overlay:mask?outline(box,fitSurface(mask,box,t.class).registration):null,origin:'colour'};})};};
globalThis.prepareInstance=()=>{observer=makeInstanceObserver(new URL('/research-weights/',location.href).href,{createWorker:()=>new Worker('/worker.js',{type:'module'})});return 'wasm';};
globalThis.instance=async url=>{const im=await open(url),iw=im.naturalWidth,ih=im.naturalHeight,k=Math.min(1,FRAME_SIDE/Math.max(iw,ih)),[c,g]=canvas(Math.max(1,Math.round(iw*k)),Math.max(1,Math.round(ih*k)));g.drawImage(im,0,0,c.width,c.height);
 const r=await observer.observe({pixels:g.getImageData(0,0,c.width,c.height).data,width:c.width,height:c.height},{sourceWidth:iw,sourceHeight:ih,live:false,time:performance.now(),generation:url}),crop=cropper(im),others=[...r.instances,...r.withheld.filter(p=>p.detectorScore>=.3)].map(p=>p.bbox);
 return {ms:r.ms,verified:r.verified,located:r.located,withheld:r.withheld,instances:r.instances.map(({colour,...t})=>{const f=t.form==='whole'?registerInstance({crop,side:SIDE,bbox:t.bbox,kind:t.class,width:iw,height:ih,neighbours:others.filter(b=>b!==t.bbox)}):null;return {...t,overlay:f?.valid?outline(f.box,f.registration):null,origin:f?.origin??f?.reason??null};})};};
// The same photo as a short hand-held clip: slow shift, zoom and exposure change, live crop
// budget. Boxes of each frame are mapped back to the photo, so published boxes stay valid.
// `video` keeps evidence between frames; `single` judges the last frame on its own.
globalThis.video=async(url,frames=6,step=500)=>{const im=await open(url),iw=im.naturalWidth,ih=im.naturalHeight,k=Math.min(1,FRAME_SIDE/Math.max(iw,ih)),w=Math.max(1,Math.round(iw*k)),h=Math.max(1,Math.round(ih*k)),[c,g]=canvas(w,h),runs=[];let seed=0;for(const z of url)seed=(seed*31+z.charCodeAt(0))>>>0;const phase=seed%628/100;
 const shoot=async(n,live,generation)=>{const s=1.06+.04*Math.sin(phase+n*.7),x=(w-s*w)/2+.025*w*Math.sin(phase+n*.9),y=(h-s*h)/2+.025*h*Math.cos(phase+n*.8);g.filter=`brightness(${(1+.12*Math.sin(phase+n*1.3)).toFixed(3)}) blur(${(.35+.35*Math.sin(phase+n*2.1)).toFixed(2)}px)`;g.fillStyle='#727272';g.fillRect(0,0,w,h);g.drawImage(im,x,y,s*w,s*h);g.filter='none';
  const r=await observer.observe({pixels:g.getImageData(0,0,w,h).data,width:w,height:h},{sourceWidth:w,sourceHeight:h,live,time:n*step,generation}),back=p=>({class:p.class,form:p.form,confidence:p.confidence,score:p.score,bbox:[(p.bbox[0]-x)/s/w*iw,(p.bbox[1]-y)/s/h*ih,p.bbox[2]/s/w*iw,p.bbox[3]/s/h*ih]});return {ms:r.ms,verified:r.verified,located:r.located.map(back),instances:r.instances.map(back)};};
 for(let n=0;n<frames;n++)runs.push(await shoot(n,true,url));const single=await shoot(frames-1,false,url+'#single');
 return {...runs.at(-1),ms:runs.reduce((a,r)=>a+r.ms,0)/frames,verified:runs.map(r=>r.verified),single,perFrame:runs.map(r=>r.instances)};};
