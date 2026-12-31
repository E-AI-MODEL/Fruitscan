import {ItemFollower,heldItems,movedBox,HELD_MS} from './item-follow.mjs';
import {track} from './engine.js';
// A name comes only from the real detector. The existing pixel follower can
// move a name between detections or hold it through a single miss, not invent it.
export class MirrorTracker{
 constructor(){this.follower=new ItemFollower({historyMs:2500});this.tracks=[];this.at=-Infinity;}
 reset(){this.follower.reset();this.tracks=[];this.at=-Infinity;}
 see(frame,at,k){this.at=at;this.follower.see(frame,at,k);this.place();}
 // The names of now, where they were in the picture that is being analysed.
 pinned(){return this.tracks.flatMap(({id,class:kind})=>{const bbox=this.follower.pinnedBox(id);return bbox?[{class:kind,bbox}]:[];});}
 pin(){return this.follower.pin();}
 place(){for(const t of this.tracks){const f=this.follower.now(t.id);t.unseen=!f||f.lost;if(t.unseen)continue;const from=t.bbox,to=f.bbox;if(t.surface?.box)t.surface.box=movedBox(t.surface.box,from,to);t.bbox=to;t.followedAt=this.at;}}
 accept(predictions,captured,now){
  if(this.follower.pinnedAt!==captured||now-captured>2000)return false;
  // The follower saw each of these in the very picture that was analysed. How long ago the detector last named one
  // is no reason to give it another number there; it only limits how long a name may be held without one (below).
  const previous=this.tracks.filter(t=>this.follower.pinnedBox(t.id)).map(t=>({...t,bbox:this.follower.pinnedBox(t.id),observedBox:this.follower.pinnedBox(t.id),velocity:null,seen:captured,observedAt:captured}));
  const fresh=track(previous,predictions,captured,.58).slice(0,12),prior=new Map(this.tracks.map(t=>[t.id,t]));
  const held=heldItems(this.tracks.filter(t=>!fresh.some(q=>q.id===t.id)),{pinned:id=>this.follower.pinnedBox(id),instances:fresh,withheld:[],now});
  for(const t of fresh){const p=prior.get(t.id);if(p?.class===t.class&&p.surface?.box){t.surface={...p.surface,box:movedBox(p.surface.box,p.bbox,t.bbox)};t.condition=p.condition;}if(p?.class===t.class){t.measured=p.measured;t.measuredAt=p.measuredAt;t.condition??=p.condition;}}
  if(!this.follower.anchor(fresh,held))return false;
  this.tracks=[...fresh,...held].filter(t=>now-t.seen<=HELD_MS);this.place();return true;
 }
 // Empty or old camera pictures never renew a label.
 current(now){return this.tracks.filter(t=>!t.unseen&&now-t.followedAt<=250&&now-t.seen<=HELD_MS);}
}
