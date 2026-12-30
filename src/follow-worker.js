// Looks up recognised items in every camera frame, away from the page's own thread (item-follow.mjs).
// One answer per message, in order. `owner` is the page's camera session: an answer for another one is
// thrown away there, and a frame of a new one starts from nothing here.
import {ItemFollower} from './item-follow.mjs';
const follower=new ItemFollower();let owner=null,canvas=null,g=null;
let draws=false;try{draws=!!new OffscreenCanvas(1,1).getContext('2d');}catch{}
function pixels({bitmap,data,width,height}){
 if(data)return {data:new Uint8ClampedArray(data),width,height};
 if(!canvas||canvas.width!==width||canvas.height!==height){canvas=new OffscreenCanvas(width,height);g=canvas.getContext('2d',{willReadFrequently:true});}
 try{g.drawImage(bitmap,0,0,width,height);}finally{bitmap.close();}return g.getImageData(0,0,width,height);
}
self.onmessage=({data:m})=>{
 try{if(m.owner!==owner){owner=m.owner;follower.reset();}
  let result=null;
  if(m.type==='frame'){const start=performance.now();follower.see(pixels(m),m.at,m.k);result={at:m.at,items:follower.all(),ms:performance.now()-start};}
  else if(m.type==='pin'){const at=follower.pin(m.at);result={at,boxes:[...follower.pinned?.boxes??[]]};}
  else if(m.type==='anchor'){const ok=follower.pinnedAt===m.at&&follower.anchor(m.items,m.held);if(!ok)follower.items.clear();result={at:follower.frames.at(-1)?.at??null,items:follower.all()};}
  self.postMessage({id:m.id,owner:m.owner,result});
 }catch(e){self.postMessage({id:m.id,owner:m.owner,error:String(e?.message||e)});}
};
self.postMessage({ready:true,draws});
