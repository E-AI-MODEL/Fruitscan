// The stand-in for the shipped detector of a test, also where a build runs that detector in a worker: `load` is the source of a function
// in the page that gives {detect(canvas,most,least)}. The same picture, the same answer, in every engine. A second detector agrees with the first.
export const standInWorker=(page,load)=>page.addInitScript(load=>{
 const Before=globalThis.Worker;let last=null;
 globalThis.Worker=function(url,options){
  const other=/produce-worker/.test(String(url));if(!other&&!/mirror-detector-worker/.test(String(url)))return new Before(url,options);
  const t=new EventTarget();let model=null,gone=false;t.terminate=()=>{gone=true;};
  t.postMessage=async m=>{const say=data=>{if(!gone)t.dispatchEvent(new MessageEvent('message',{data:{id:m.id,...data}}));};
   const answer=async()=>{const {frame}=m;if(frame&&m.barcode)return {barcode:null,ms:1};if(other)return frame?last:{backend:'wasm'};model??=(0,eval)('('+load+')')();const d=await model;if(!frame)return {backend:'wasm'};
    const c=document.createElement('canvas');c.width=frame.width;c.height=frame.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.pixels),frame.width,frame.height),0,0);return {predictions:(await d.detect(c,40,.5)).filter(p=>p.score>=.5),ms:5,backend:'wasm'};};
   const p=answer();if(!other&&m.frame)last=p;p.then(result=>say({result}),e=>say({error:String(e?.message||e)}));};
  return t;
 };
},load);
