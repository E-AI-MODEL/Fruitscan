// One request in flight per call, one lazy worker. A failure is visible to the caller and
// lasts until an explicit restart(); it never falls back to a guessed result.
export function workerCall(createWorker,{timeout=20000}={}){let worker=null,sequence=0,broken=false;
 return Object.assign((payload,transfer=[],limit=timeout)=>new Promise((resolve,reject)=>{
  if(broken)return reject(Error('Worker unavailable'));
  try{worker??=createWorker();}catch(e){broken=true;return reject(e);}
  const id=++sequence,w=worker;let timer;
  const finish=(error,result)=>{clearTimeout(timer);w.removeEventListener('message',onMessage);w.removeEventListener('error',onError);if(error){broken=true;w.terminate();worker=null;reject(error);}else resolve(result);};
  const onMessage=e=>{if(e.data.id===id)finish(e.data.error?Error(e.data.error):null,e.data.result);},onError=e=>finish(Error(e.message||'Worker failed'));
  w.addEventListener('message',onMessage);w.addEventListener('error',onError);timer=setTimeout(()=>finish(Error('Worker timeout')),limit);
  try{w.postMessage({id,...payload},transfer);}catch(e){finish(e);}
 }),{restart(){worker?.terminate();worker=null;broken=false;},dispose(){broken=true;worker?.terminate();worker=null;}});
}
