// A recent hand position is a search hint, not a product detection.
// The image follower must independently find the same product pixels before anything is shown.
const center=b=>[b[0]+b[2]/2,b[1]+b[3]/2],distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),size=b=>Math.hypot(b[2],b[3]);
const valid=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=0&&b[1]>=0&&b[2]>0&&b[3]>0&&b[0]+b[2]<=1.001&&b[1]+b[3]<=1.001;
const pixels=(b,w,h)=>b.map((v,i)=>v*(i%2?h:w));
const ordered=(pairs,key)=>[...pairs].sort((a,b)=>a[key]-b[key]);
export const HAND_HINT=Object.freeze({age:220,gap:260,travel:1.2,margin:.22,near:.9});
export class HandMotion {
 constructor(){this.reset();}
 reset(){this.last=null;}
 observe(snapshot,tracks,now,w,h){
  const hints=new Map();
  if(!snapshot||!Number.isFinite(snapshot.at)||now-snapshot.at<0||now-snapshot.at>HAND_HINT.age||!Array.isArray(snapshot.regions)||!(w>0&&h>0)){this.reset();return hints;}
  const hands=snapshot.regions.filter(valid).slice(0,2).map(b=>pixels(b,w,h)),previous=this.last;
  if(previous?.at===snapshot.at)return hints;
  this.last={at:snapshot.at,hands,w,h};
  if(!previous||previous.w!==w||previous.h!==h||snapshot.at<=previous.at||snapshot.at-previous.at>HAND_HINT.gap)return hints;
  // A pair must be unambiguous in both directions. Hands may enter/leave or cross; no assumed array order.
  const possible=[];for(let i=0;i<previous.hands.length;i++)for(let j=0;j<hands.length;j++){
   const a=previous.hands[i],b=hands[j],s=(size(a)+size(b))/2,cost=distance(center(a),center(b))/s;
   if(cost<=HAND_HINT.travel&&Math.abs(Math.log(size(a)/size(b)))<.5)possible.push({i,j,cost});
  }
  const pairs=possible.filter(p=>{const a=ordered(possible.filter(q=>q.i===p.i),'cost'),b=ordered(possible.filter(q=>q.j===p.j),'cost');return a[0]===p&&b[0]===p&&(!a[1]||a[1].cost-p.cost>=HAND_HINT.margin)&&(!b[1]||b[1].cost-p.cost>=HAND_HINT.margin);});
  for(const t of tracks){
   if(t.unseen||!t.bbox||!t.bbox.every(Number.isFinite)||t.bbox[2]<=0||t.bbox[3]<=0)continue;
   const near=pairs.map(p=>({p,cost:distance(center(t.bbox),center(previous.hands[p.i]))/((size(t.bbox)+size(previous.hands[p.i]))/2)})).filter(q=>q.cost<=HAND_HINT.near).sort((a,b)=>a.cost-b.cost);
   if(!near.length||near[1]&&near[1].cost-near[0].cost<HAND_HINT.margin)continue;
   const {i,j}=near[0].p,a=center(previous.hands[i]),b=center(hands[j]),v=[b[0]-a[0],b[1]-a[1]];
   if(Math.hypot(...v)>2)hints.set(t.id,v);
  }
  return hints;
 }
}
