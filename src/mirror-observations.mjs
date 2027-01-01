import {peelMeter} from './xray.js';
import {fruitLabels} from './overlay-labels.js';
import {isCurrent} from './item-follow.mjs';
// Transfer only current observations in intrinsic camera coordinates. No
// camera pixels, guessed product count, or identity from a colour patch.
export function mirrorObservations(tracks, data, width, height, now) {
 if(!(width>0&&height>0))return [];
 return tracks.filter(t=>data.fruits[t.class]&&!t.patch&&!t.manual&&!t.unseen&&
   t.identityLostAt!==t.seen&&isCurrent(t,now,1250)&&!t.geometryAmbiguous)
 .slice(0,12).flatMap(t=>{
  const [x,y,w,h]=t.surface?.box||t.bbox||[];
  if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return [];
  const measured=t.surface?.observedAnchor,a=Array.isArray(measured)&&measured.length===2&&measured.every(v=>Number.isFinite(v)&&v>=0&&v<=1)?measured:t.surface?.registration?.valid?t.surface.registration.anchors.center:[.5,.5];
  const anchor=[(x+a[0]*w)/width,(y+a[1]*h)/height];
  if(!anchor.every(v=>Number.isFinite(v)&&v>=0&&v<=1))return [];
  const meter=peelMeter(t.condition,t.class);
  return [{id:String(t.id),name:data.fruits[t.class].label,anchor,
    properties:fruitLabels(data,t.class,'nutrition',t.condition).slice(0,3).map(({name,detail})=>({name,detail})),
    condition:{label:meter.label,parts:meter.observed?meter.parts:[],colours:meter.colours}}];
 });
}
