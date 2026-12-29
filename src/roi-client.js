// Local opt-in only; lazy worker and no model request in ordinary production.
export function researchRoiEnabled(location=globalThis.location){return !!location&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('research-contour')==='1';}
export function makeRoiInfer(base){let worker=null,next=0,broken=false;return pixels=>new Promise((resolve,reject)=>{
 if(broken){reject(Error('Research worker unavailable'));return;}try{if(!worker)worker=new Worker(new URL('./roi-worker.js',import.meta.url),{type:'module'});}catch(e){broken=true;reject(e);return;}const id=++next;let timer,settled=false;
 const finish=(err,mask)=>{if(settled)return;settled=true;clearTimeout(timer);worker?.removeEventListener('message',onMessage);worker?.removeEventListener('error',onError);if(err){broken=true;worker?.terminate();worker=null;reject(err);}else resolve(mask);};
 const onMessage=e=>{if(e.data.id!==id)return;finish(e.data.error?Error(e.data.error):null,e.data.mask);};const onError=e=>finish(Error(e.message||'Worker failed'));
 worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);timer=setTimeout(()=>finish(Error('Research worker timeout')),20000);try{worker.postMessage({id,pixels,base},[pixels.buffer]);}catch(e){finish(e);}
 });}
