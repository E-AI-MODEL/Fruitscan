// EAI experimental semantic-mask adapter; no detector assumptions or camera side effects.
// A connected foreground region is not necessarily a physical single instance.
const NAMES=['background','apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin'];
const finite=Number.isFinite;
export function components(ids,scores,width,height,{threshold=.6,minPixels=32,maxFraction=.82}={}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>1024*1024||ids?.length!==width*height||scores?.length!==ids.length||!finite(threshold)||threshold<0||threshold>1||!Number.isInteger(minPixels)||minPixels<1||!finite(maxFraction)||maxFraction<=0||maxFraction>1)throw new TypeError('Invalid semantic frame');
 const size=ids.length,seen=new Uint8Array(size),regions=[];
 const good=i=>Number.isInteger(ids[i])&&ids[i]>0&&ids[i]<NAMES.length&&finite(scores[i])&&scores[i]>=threshold&&scores[i]<=1;
 for(let k=0;k<size;k++){
  if(seen[k]||!good(k))continue;
  const cls=ids[k],stack=[k],pixels=[];seen[k]=1;
  let x0=width,y0=height,x1=0,y1=0,sx=0,sy=0,conf=0;
  while(stack.length){const i=stack.pop(),x=i%width,y=Math.floor(i/width);pixels.push(i);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);sx+=x+.5;sy+=y+.5;conf+=scores[i];
   for(const j of [x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1])if(j>=0&&!seen[j]&&ids[j]===cls&&good(j)){seen[j]=1;stack.push(j)}
  }
  if(pixels.length<minPixels||pixels.length>maxFraction*size)continue;
  const w=x1-x0+1,h=y1-y0+1,mask=new Uint8Array(w*h),full=new Uint8Array(size);for(const i of pixels){const x=i%width,y=Math.floor(i/width);mask[(y-y0)*w+x-x0]=255;full[i]=1;}
  regions.push({class:NAMES[cls],classId:cls,score:conf/pixels.length,area:pixels.length,center:[sx/pixels.length/width,sy/pixels.length/height],bbox:[x0,y0,w,h],frameWidth:width,frameHeight:height,surface:{mask,width:w,height:h,coverage:pixels.length/(w*h)},fullMask:full,instanceStatus:'connected-region'});
 }
 return regions.sort((a,b)=>b.area-a.area||a.classId-b.classId||a.bbox[0]-b.bbox[0]||a.bbox[1]-b.bbox[1]);
}
function overlap(a,b){if(a.frameWidth!==b.frameWidth||a.frameHeight!==b.frameHeight)return 0;let hit=0;for(let i=0;i<a.fullMask.length;i++)if(a.fullMask[i]&&b.fullMask[i])hit++;return hit/Math.max(1,a.area+b.area-hit)}
export class ContourTracker{
 constructor({ttlMs=400,minIoU=.18,ambiguityMargin=.06}={}){this.ttlMs=ttlMs;this.minIoU=minIoU;this.ambiguityMargin=ambiguityMargin;this.previous=[];this.nextId=1;this.lastTime=-Infinity;}
 reset(){this.previous=[];this.lastTime=-Infinity;}
 update(regions,time){
  if(!finite(time)||time<=this.lastTime)throw new TypeError('Frame timestamps must increase');
  if(time-this.lastTime>this.ttlMs)this.previous=[];
  const old=this.previous,edges=[];
  for(let i=0;i<regions.length;i++)for(let j=0;j<old.length;j++){let a=regions[i],b=old[j];if(a.class!==b.class)continue;let iou=overlap(a,b);if(iou>=this.minIoU)edges.push({i,j,iou});}
  // Refuse ambiguous merges/splits rather than assigning a potentially wrong identity.
  const ambiguity=e=>edges.some(o=>o!==e&&(o.i===e.i||o.j===e.j)&&o.iou>=e.iou-this.ambiguityMargin);
  edges.sort((a,b)=>b.iou-a.iou);const used=new Set(),matches=new Map();for(const e of edges){if(matches.has(e.i)||used.has(e.j)||ambiguity(e))continue;matches.set(e.i,old[e.j].id);used.add(e.j);}
  const current=regions.map((r,i)=>({...r,id:matches.get(i)??this.nextId++,seen:time}));
  // A lost track is not returned or resurrected. All current geometry is observed now.
  this.previous=current;this.lastTime=time;return current;
 }
}
