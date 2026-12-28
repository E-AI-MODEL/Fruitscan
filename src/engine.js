export const FRUITS=new Set(['apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']);
const RECOGNIZED=new Set(['apple','banana','orange','carrot']);
// Camera registration uses the same cover-coordinate relation as our Anatomiespiegel.
export function coverRect(vw,vh,w,h){if(![vw,vh,w,h].every(n=>Number.isFinite(n)&&n>0))return null;const ratio=Math.max(w/vw,h/vh);return{x:(w-vw*ratio)/2,y:(h-vh*ratio)/2,width:vw*ratio,height:vh*ratio};}
export function iou(a,b){const x=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]));const y=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));const total=a[2]*a[3]+b[2]*b[3]-x*y;return total?x*y/total:0;}
let idCounter=0;
export function track(previous,predictions,time,threshold=.58){const taken=new Set();return predictions.filter(p=>RECOGNIZED.has(p.class)&&Number.isFinite(p.score)&&p.score>=threshold&&p.bbox?.length===4&&p.bbox.every(Number.isFinite)&&p.bbox[2]>0&&p.bbox[3]>0).map(p=>{const best=previous.filter(t=>t.class===p.class&&!taken.has(t.id)&&time-t.seen<1100).sort((a,b)=>iou(b.bbox,p.bbox)-iou(a.bbox,p.bbox))[0];const keep=best&&iou(best.bbox,p.bbox)>.24;if(keep)taken.add(best.id);return {...p,id:keep?best.id:++idCounter,seen:time,bbox:keep?best.bbox.map((n,i)=>n*.36+p.bbox[i]*.64):p.bbox};});}
// Use exactly the connected mask that the renderer displays. Never fall back to
// the centre of the detection box: neighbouring fruit or background can dominate it.
export function visibleSurface(data,w,h,kind,surface){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<12||h<12||data?.length!==w*h*4||!FRUITS.has(kind)||surface?.width!==w||surface?.height!==h||surface.mask?.length!==w*h)return{state:'unknown',reason:'oppervlak niet betrouwbaar herkenbaar'};
 let green=0,yellow=0,brown=0,other=0,used=0,invalid=0;
 for(let k=0;k<surface.mask.length;k++){
  if(!surface.mask[k])continue;
  const i=k*4,r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
  const m=Math.max(r,g,b),n=Math.min(r,g,b),d=m-n;
  if(a<128||m<35||m>247&&d<14||d<18){invalid++;continue;}
  const sat=d/m;let hue=d===0?0:m===r?60*((g-b)/d%6):m===g?60*((b-r)/d+2):60*((r-g)/d+4);if(hue<0)hue+=360;
  if(sat<.23){invalid++;continue;}
  used++;if(hue>=65&&hue<=165&&m>65)green++;else if(hue>=32&&hue<65&&m>=105)yellow++;else if(hue>=12&&hue<58&&m<135)brown++;else other++;
 }
 if(used<70||used/(used+invalid)<.52)return{state:'unknown',reason:'licht of oppervlak onzeker'};
 const parts=[green,yellow,brown,other].map(n=>n/used);
 if(kind!=='banana')return{state:'observed',label:'Kleurbeeld',parts,reason:'kleur is geen rijpheidsmaat voor deze soort'};
 if(parts[3]>.35)return{state:'unknown',reason:'schilkleur niet duidelijk'};
 const largest=parts.indexOf(Math.max(...parts));return{state:'observed',label:['Overwegend groen','Overwegend geel','Overwegend bruin','Gemengd'][largest],parts,reason:'Kleuren binnen de zichtbare scanlaag'};
}
export function resolveSelection(previous,tracks){return tracks.find(t=>t.id===previous)||tracks[0]||null;}
// A conservative mask selects visible coloured pixels inside the detection. It is
// deliberately not a depth map or inferred internal geometry. If the central
// connected region cannot be separated from its context, return unknown.
export function surfaceMask(data,w,h,kind){if(!data||w<12||h<12||!FRUITS.has(kind))return null;const allowed=new Uint8Array(w*h),out=new Uint8Array(w*h),score=(r,g,b)=>{const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;if(max<35||d<22||d/max<.20)return false;let hue=max===r?60*((g-b)/d%6):max===g?60*((b-r)/d+2):60*((r-g)/d+4);if(hue<0)hue+=360;return ['orange','carrot','pumpkin'].includes(kind)?hue>=5&&hue<=70:kind==='longpepper'?(hue<=65||hue>=335||hue>=70&&hue<=170):kind==='lemon'?hue>=15&&hue<=80:kind==='avocado'?hue>=48&&hue<=180:kind==='banana'?hue>=14&&hue<=168:(hue<=175||hue>=340);};for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const i=(y*w+x)*4;if(score(data[i],data[i+1],data[i+2]))allowed[y*w+x]=1;}let best=null;const seen=new Uint8Array(w*h);for(let i=0;i<allowed.length;i++)if(allowed[i]&&!seen[i]){const stack=[i],component=[];seen[i]=1;let central=0;while(stack.length){let k=stack.pop(),x=k%w,y=Math.floor(k/w);component.push(k);if(Math.abs(x-w/2)<w*.26&&Math.abs(y-h/2)<h*.26)central++;for(const j of [k-1,k+1,k-w,k+w])if(j>=0&&j<allowed.length&&allowed[j]&&!seen[j]&&Math.abs(j%w-x)+Math.abs(Math.floor(j/w)-y)===1){seen[j]=1;stack.push(j)}}if(central>15&&(!best||central>best.central))best={component,central};}if(!best||best.component.length<w*h*.12||best.component.length>w*h*.94)return null;for(const k of best.component)out[k]=255;return {mask:out,width:w,height:h,coverage:best.component.length/(w*h)};}
