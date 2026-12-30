// The page's side of follow-worker.js. Same questions as ItemFollower, but answers come later.
//   one frame at a time   look() refuses while a frame is out; the page then takes the newest one later.
//                         So nothing queues, and at most one picture is in transfer.
//   ownership             reset() starts a new session; answers for an older one are dropped.
//   failure               a worker that is missing, breaks or stays silent is given up for good;
//                         `active` turns false and the page follows items itself, as before.
export class FollowClient{
 constructor({createWorker=()=>new Worker(new URL('./follow-worker.js',import.meta.url),{type:'module'}),silence=2500,bitmap=globalThis.createImageBitmap?.bind(globalThis),clock=globalThis}={}){
  Object.assign(this,{silence,bitmap,clock});this.owner=0;this.sequence=0;this.calls=new Map();this.items=new Map();this.pinned=null;this.active=false;this.draws=false;this.frame=null;this.stats={frames:0,refused:0,dropped:0,failed:null};
  try{this.worker=createWorker();this.worker.addEventListener('message',e=>this.#answer(e.data));this.worker.addEventListener('error',e=>this.#fail(e.message||'worker error'));}catch(e){this.#fail(String(e?.message||e));}
 }
 get busy(){return this.frame!==null;}
 get pinnedAt(){return this.pinned?.at??null;}
 reset(){this.owner++;this.items=new Map();this.pinned=this.at=null;this.frame=null;for(const c of this.calls.values()){this.clock.clearTimeout(c.timer);c.resolve(null);}this.stats.dropped+=this.calls.size;this.calls.clear();}
 // source: a canvas that is left alone until the answer. read(w,h) gives its reduced pixels, for
 // browsers whose workers cannot draw. Resolves true when `now` describes this frame.
 async look({source,read,at,width,height,k}){
  if(!this.active)return false;if(this.busy){this.stats.refused++;return false;}const mark=this.frame={at},owner=this.owner;
  try{let picture;
   if(this.draws&&this.bitmap)picture={bitmap:await this.bitmap(source,{resizeWidth:width,resizeHeight:height})};else picture={data:read(width,height).data.buffer};
   if(owner!==this.owner||!this.active){picture.bitmap?.close();return false;}
   const r=await this.#call({type:'frame',at,width,height,k,...picture},[picture.bitmap??picture.data]);if(!r)return false;
   this.items=new Map(r.items);this.at=r.at;this.stats.frames++;this.stats.workMs=r.ms;return true;
  }catch(e){if(owner===this.owner)this.#fail(String(e?.message||e));return false;}finally{if(this.frame===mark)this.frame=null;}
 }
 // The analysis starts on the frame from `at`. The answer is awaited in pinReady().
 pin(at){this.pinned=null;this.pinning=this.#call({type:'pin',at}).then(r=>{this.pinned=r&&r.at===at?{at,boxes:new Map(r.boxes)}:null;},()=>{});}
 async pinReady(){await this.pinning;}
 pinnedBox(id){return this.pinned?.boxes.get(id)??null;}
 async anchor(items,held=[]){
  const at=this.pinnedAt,r=await this.#call({type:'anchor',at,items:items.map(({id,bbox})=>({id,bbox:[...bbox]})),held:held.map(({id})=>({id}))}).catch(()=>null);
  if(!r)return false;this.items=new Map(r.items);this.at=r.at;return true;
 }
 now(id){return this.items.get(id)??null;}
 dispose(){this.#fail('closed');}
 #call(message,transfer=[]){
  if(!this.worker)return Promise.resolve(null);const id=++this.sequence;
  return new Promise((resolve,reject)=>{const timer=this.clock.setTimeout(()=>this.#fail('no answer'),this.silence);this.calls.set(id,{resolve,reject,timer});
   try{this.worker.postMessage({id,owner:this.owner,...message},transfer);}catch(e){this.calls.delete(id);this.clock.clearTimeout(timer);reject(e);}});
 }
 #answer(m){
  if(m.ready){if(this.worker){this.draws=m.draws;this.active=true;}return;}
  const c=this.calls.get(m.id);if(!c)return;this.calls.delete(m.id);this.clock.clearTimeout(c.timer);
  if(m.error)this.#fail(m.error);c.resolve(m.error||m.owner!==this.owner?null:m.result);
 }
 #fail(why){if(this.stats.failed)return;this.stats.failed=why;this.active=false;this.worker?.terminate?.();this.worker=null;this.items=new Map();this.pinned=null;this.frame=null;for(const c of this.calls.values()){this.clock.clearTimeout(c.timer);c.resolve(null);}this.calls.clear();}
}
