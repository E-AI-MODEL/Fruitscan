import {ItemFollower,heldItems,movedBox,HELD_MS} from './item-follow.mjs';
import {MirrorEvidence,contradicts,conflictsWithFollowed} from './mirror-evidence.mjs';
import {track} from './engine.js';
// A name comes only from the real detector. The existing pixel follower can
// move a name between detections or hold it through a single miss, not invent it.
export class MirrorTracker{
 constructor(){this.evidence=new MirrorEvidence();this.follower=new ItemFollower({historyMs:2500});this.tracks=[];this.at=-Infinity;}
 reset(){this.evidence.reset();this.follower.reset();this.tracks=[];this.at=-Infinity;}
 see(frame,at,k,hints=null){this.at=at;this.follower.see(frame,at,k,hints);this.place();}
 pin(){return this.follower.pin();}
 place(){for(const t of this.tracks){const f=this.follower.now(t.id);t.unseen=!f||f.lost;if(t.unseen)continue;const from=t.bbox,to=f.bbox;if(t.surface?.box)t.surface.box=movedBox(t.surface.box,from,to);t.bbox=to;t.followedAt=this.at;}}
 accept(predictions,captured,now,scope=null,contradictions=[],frame=null){
  if(this.follower.pinnedAt!==captured||now-captured>2000)return false;
  // The follower saw each of these in the very picture that was analysed. How long ago the detector last named one
  // is no reason to give it another number there; it only limits how long a name may be held without one (below).
  const previous=this.tracks.filter(t=>this.follower.pinnedBox(t.id)).map(t=>({...t,bbox:this.follower.pinnedBox(t.id),observedBox:this.follower.pinnedBox(t.id),velocity:null,seen:captured,observedAt:captured}));
  const fresh=track(previous,scope?predictions.filter(p=>(p.by!=='other'||!contradicts(p.bbox,contradictions))&&!conflictsWithFollowed(p,previous,scope,frame)):predictions,captured,.58).slice(0,12),prior=new Map(this.tracks.map(t=>[t.id,t]));
  const held=heldItems(this.tracks.filter(t=>!fresh.some(q=>q.id===t.id)&&(!scope||this.evidence.keep(t.id,this.follower.pinnedBox(t.id),scope,contradictions))),{pinned:id=>this.follower.pinnedBox(id),instances:fresh,withheld:[],now});
  for(const t of fresh){const p=prior.get(t.id);if(p?.class===t.class&&p.surface?.box){t.surface={...p.surface,box:movedBox(p.surface.box,p.bbox,t.bbox)};t.condition=p.condition;}if(p?.class===t.class)t.condition??=p.condition;}
  if(!this.follower.anchor(fresh,held))return false;
  if(scope)this.evidence.note(fresh,held,id=>this.follower.pinnedBox(id),scope);
  this.tracks=[...fresh,...held].filter(t=>now-t.seen<=HELD_MS);this.place();return true;
 }
 // Empty or old camera pictures never renew a label.
 current(now){return this.tracks.filter(t=>!t.unseen&&now-t.followedAt<=250&&now-t.seen<=HELD_MS);}
}
