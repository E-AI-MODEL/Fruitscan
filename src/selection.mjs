// A colour contour says where an object is, not what it is.
export function reviewed(item,example=false){
 return !!(item.manual||item.confirmed||(example&&item.class==='banana'));
}
export function atPoint(tracks,x,y){
 const hits=tracks.filter(t=>{
  const [a,b,w,h]=t.bbox;
  return x>=a&&x<=a+w&&y>=b&&y<=b+h;
 });
 return hits.length===1?hits[0]:null;
}

export function replaceOne(tracks,id,next){
 if(id===null)return [...tracks,next];
 return tracks.map(t=>t.id===id?next:t);
}

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
export function searchBoxes(width,height,[x,y],previous){
 const boxes=[];
 const add=(left,top,w,h)=>{
  w=Math.min(w,width); h=Math.min(h,height);
  const b=[clamp(left,0,width-w),clamp(top,0,height-h),w,h];
  if(w>=12&&h>=12&&!boxes.some(a=>a.every((v,i)=>Math.abs(v-b[i])<1)))boxes.push(b);
 };
 if(previous){
  const [a,b,w,h]=previous;
  for(const pad of [0,.12,.28])add(a-pad*w,b-pad*h,w*(1+2*pad),h*(1+2*pad));
 }
 for(const factor of [.53,.7,.85,1]){
  const size=Math.min(width,height)*factor;
  add(x-size/2,y-size/2,size,size);
 }
 return boxes;
}

function contains(mask,box,[x,y]){
 const [a,b,w,h]=box;
 const u=Math.floor((x-a)*mask.width/w),v=Math.floor((y-b)*mask.height/h);
 return u>=0&&u<mask.width&&v>=0&&v<mask.height&&!!mask.mask[v*mask.width+u];
}
function clipsEdge(surface,width,height){
 const {width:w,height:h,mask}=surface.mask;
 const [x,y,bw,bh]=surface.box;
 // surfaceMask reserves two pixels on all sides. A long run there
 // often means that this patch is still inside a much larger fruit.
 const count=(n,at)=>{let hits=0;for(let i=2;i<n-2;i++)if(mask[at(i)])hits++;return hits>n*.19;};
 return x>0&&count(h,i=>i*w+2)||y>0&&count(w,i=>2*w+i)||
  x+bw<width&&count(h,i=>i*w+w-3)||y+bh<height&&count(w,i=>(h-3)*w+i);
}

// Only used on a still picture, on demand. Never widen into a neighbouring item.
export function fitChoice({width,height,point,previous,others,measure}){
 const boxes=searchBoxes(width,height,point,previous);
 for(const box of boxes){
  const surface=measure(box);
  if(!surface?.registration?.valid||!surface.mask||!contains(surface.mask,surface.box,point))continue;
  if(clipsEdge(surface,width,height))continue;
  const merged=others.some(({bbox:[x,y,w,h]})=>contains(surface.mask,surface.box,[x+w/2,y+h/2]));
  if(!merged)return {bbox:box,surface};
 }
 return {bbox:boxes[0]||[0,0,width,height],surface:null};
}

export function slideValue(start,dx,width,min,max){
 return clamp(Math.round(start+dx*(max-min)/Math.max(1,width*.74)),min,max);
}
