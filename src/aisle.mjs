// A detector can return one box for a whole tray. Find distinct visible patches
// of peel inside the scene. These are tap targets, not a count or new species.
const sq=x=>x*x;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const codes={apple:1,banana:2,orange:3};
const kinds=['','apple','banana','orange'];
function hue(r,g,b){
 if(r>117&&r>g*1.72&&r>b*1.42)return 1;
 if(g>103&&r>68&&r>g*.58&&g>r*.76&&Math.min(g,r)>b*1.52)return 2;
 if(r>135&&g>65&&g<r*.76&&g>b*1.7)return 3;
 return 0;
}
function contains(b,x,y){
 return x>=b[0]&&y>=b[1]&&x<=b[0]+b[2]&&y<=b[1]+b[3];
}
export function findPatches(pixels,w,h,hints,previous=[]){
 if(!(w>=12&&h>=12&&pixels.length===w*h*4)||!hints.length)return [];
 const size=w*h,short=Math.min(w,h),mask=new Uint8Array(size),d=new Uint16Array(size);
 const boxes=[[],[],[],[]];
 for(const p of hints){
  const code=codes[p.class];
  if(code&&p.score>=.50)boxes[code].push(p.bbox);
 }
 // Ignore sensor noise, dark seams, bright stickers and neutral surroundings.
 for(let i=w+1;i<size-w-1;i++){
  const k=i*4;
  mask[i]=hue(pixels[k],pixels[k+1],pixels[k+2]);
 }
 // Chamfer distance to the nearest colour boundary in thirds of a pixel.
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,c=mask[i];if(!c||!boxes[c].length)continue;
  if(mask[i-1]!==c||mask[i+1]!==c||mask[i-w]!==c||mask[i+w]!==c)continue;
  d[i]=Math.min(d[i-1]+3,d[i-w]+3,d[i-w-1]+4,d[i-w+1]+4);
 }
 for(let i=size-w-2;i>w;i--)if(d[i])d[i]=Math.min(d[i],d[i+1]+3,d[i+w]+3,d[i+w+1]+4,d[i+w-1]+4);
 const peaks=[[],[],[],[]];
 for(let i=w+1;i<size-w-1;i++){
  const c=mask[i],s=d[i];
  if(s<Math.max(9,short*(c===2?.065:.075))||s<d[i-1]||s<=d[i+1]||s<d[i-w]||s<d[i+w])continue;
  const x=i%w,y=Math.floor(i/w),r=s/3;
  const prior=previous.some(p=>p.kind===kinds[c]&&sq(p.x-x)+sq(p.y-y)<sq(r*.65));
  peaks[c].push({x,y,r,kind:kinds[c],rank:r*(prior?1.32:1)});
 }
 const out=[];
 for(let c=1;c<=3;c++){
  const group=[],banana=c===2;
  for(const p of peaks[c].sort((a,b)=>b.rank-a.rank)){
   if(p.r>short*.22)continue;
   if(group.some(q=>{
    const dx=p.x-q.x,dy=p.y-q.y;
    const spread=Math.max(short*(banana?.185:.126),(q.r+p.r)*(banana?1.52:1.04));
    return dx*dx+dy*dy*(banana?.42:1)<spread*spread;
   }))continue;
   const near=boxes[c].some(b=>contains(b,p.x,p.y));
   group.push({...p,near});
   if(group.length>=36)break;
  }
  // An isolated colour is not enough to extend a detector observation.
  if(!group.some(p=>p.near)||group.length<(banana?3:5))continue;
  const span=k=>Math.max(...group.map(p=>p[k]))-Math.min(...group.map(p=>p[k]));
  if(span('x')<short*.36||span('y')<short*.36)continue;
  const start=out.length;
  for(const p of group){
   const reach=short*(banana?.62:.35);
   if(!p.near&&!group.some(q=>q.near&&sq(p.x-q.x)+sq(p.y-q.y)<sq(reach)))continue;
   const rad=clamp(Math.round(p.r*1.6),5,Math.round(short*.18));
   let count=0,green=0;
   for(let y=Math.max(0,p.y-rad);y<=Math.min(h-1,p.y+rad);y++)for(let x=Math.max(0,p.x-rad);x<=Math.min(w-1,p.x+rad);x++){
    const i=y*w+x;
    if(mask[i]!==c||sq(x-p.x)+sq(y-p.y)>rad*rad)continue;
    count++;if(pixels[i*4+1]>pixels[i*4]*1.06)green++;
   }
   if(count<rad*rad*1.35)continue;
   p.colour=banana?(green/count>.6?'Groen':green/count>.16?'Geelgroen':'Geel'):c===1?'Rood':'Oranje';
   out.push(p);
  }
  if(out.length-start<(banana?3:5))out.length=start;
 }
 return out;
}

// Retain nearby marks, not the name of a fruit at an old position. An empty
// or differently coloured frame removes them without waiting for the model.
export function matchSpots(old,spots,short,nextId){
 const used=new Set();
 return spots.map(p=>{
  let best=null,limit=sq(short*.115);
  for(const q of old){
   if(q.kind!==p.kind||used.has(q))continue;
   const d=sq(p.x-q.x)+sq(p.y-q.y);
   if(d<limit){best=q;limit=d;}
  }
  if(!best)return {...p,id:nextId()};
  used.add(best);
  const a=limit<sq(short*.04)?.32:.87;
  return {...p,id:best.id,x:best.x+(p.x-best.x)*a,y:best.y+(p.y-best.y)*a};
 });
}
export function nearestSpot(items,x,y,limit,prior=null){
 let best=null,cost=limit;
 for(const p of items){
  const distance=Math.hypot(p.x-x,p.y-y)-(prior!=null&&p.id===prior?limit*.18:0);
  if(distance<cost){best=p;cost=distance;}
 }
 return best;
}
