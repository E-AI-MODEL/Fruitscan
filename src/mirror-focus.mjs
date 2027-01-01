// Search the whole camera, also where the hand is actually seen. A region is
// only an input to the detector, never evidence of a product or its identity.
const finiteBox=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
const clip=(v,l,h)=>Math.max(l,Math.min(h,v));
function bounded(b){const x=clip(b[0],0,1),y=clip(b[1],0,1),r=clip(b[0]+b[2],0,1),d=clip(b[1]+b[3],0,1);return [x,y,r-x,d-y];}
// Alternate full coverage and one bounded crop. Without a hand, sweep both
// sides instead of retrying the centre forever. Both hands get a turn.
// The view of a hand is a square of twice its size: what is held is then large in it, and the hand still shows which way it is up.
export const HAND_VIEW=Object.freeze({size:2,least:.25});
function handView([x,y,w,h],aspect){
 const W=aspect,H=1,side=Math.min(W,H,Math.max(HAND_VIEW.size*Math.max(w*W,h*H),HAND_VIEW.least*Math.min(W,H))),sw=side/W,sh=side/H;
 return [clip(x+w/2-sw/2,0,1-sw),clip(y+h/2-sh/2,0,1-sh),sw,sh];
}
// `aspect`: width of the camera picture divided by its height.
export function mirrorRegion(turn,hands=[],tracks=[],aspect=1){
 if(turn%3===0)return [0,0,1,1];
 const near=hands.filter(finiteBox).slice(0,2).map(b=>handView(b,aspect));
 if(near.length&&turn%3===1)return near[Math.floor(turn/3)%near.length];
 // With two valid hands and no recognised item yet, inspect the other hand now. The next
 // turn still covers the full picture. A sweep of empty background should not delay the second hand.
 if(near.length>1&&turn%3===2&&!tracks.length)return near[(Math.floor(turn/3)+1)%near.length];
 // Revisit a tracked object in addition to global discovery, not instead of it.
 if(tracks.length&&turn%3===2){const [x,y,w,h]=tracks[Math.floor(turn/3)%tracks.length];const W=Math.max(.5,w*1.8),H=Math.max(.6,h*1.8);return bounded([x+w/2-W/2,y+h/2-H/2,W,H]);}
 const n=Math.floor(turn/3)+(turn%3-1);return n%2?[.35,0,.65,1]:[0,0,.65,1];
}
export function sourcePrediction(p,region,width,height,cw,ch){
 if(!finiteBox(p.bbox)||!Number.isFinite(p.score))return null;
 const [x,y,w,h]=p.bbox,[rx,ry,rw,rh]=region;
 // A truncated detection at an internal crop edge is not a second object.
 if((rx>0&&x<2)||(ry>0&&y<2)||(rx+rw<.999&&x+w>cw-2)||(ry+rh<.999&&y+h>ch-2))return null;
 const l=clip(rx+x/cw*rw,0,1),t=clip(ry+y/ch*rh,0,1),r=clip(rx+(x+w)/cw*rw,0,1),b=clip(ry+(y+h)/ch*rh,0,1);
 return r>l&&b>t?{...p,bbox:[l*width,t*height,(r-l)*width,(b-t)*height]}:null;
}
