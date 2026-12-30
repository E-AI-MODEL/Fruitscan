// Between two analyses: where is each recognised item in the picture NOW?
// An analysis describes the frame it was taken from. By the time it is ready the camera has
// moved. Every item therefore keeps a small patch of that very frame, and the patch is looked up
// again in each new frame. The patch is never renewed in between, so errors cannot add up, and
// the fit itself is the evidence: an item that no longer looks like its own patch is not shown.
// It never names anything and never creates an item. Pure calculation on reduced frames.
import {iou} from './identity-tracking.mjs';
export const FOLLOW_SIDE=256;
export const FOLLOW_RULE=Object.freeze({grid:14,keep:.76,regain:.84,colour:46,tint:28,inner:.5,plain:7,reach:4,most:1.4,stepMs:70,historyMs:1500,scale:1.35,clash:.5});
// How long an analysis may support what is on screen. Without current evidence the released limit
// applies. An item that is measured in the newest frame may stay up to the tracker's own memory:
// it is then no older than that frame, only its name is. Never longer, and never when lost.
export const HELD_MS=2500,MEASURED_MS=250;
export function isCurrent(t,time,limit){const age=time-t.seen;return age<=limit||!t.unseen&&age<=HELD_MS&&time-(t.followedAt??-Infinity)<=MEASURED_MS;}
// The same move and zoom that took `from` to `to`, applied to another box of that item.
export function movedBox([x,y,w,h],from,to){const s=to[2]/from[2],t=to[3]/from[3];return [to[0]+(x-from[0])*s,to[1]+(y-from[1])*t,w*s,h*t];}
// One analysis that overlooks an item is weak evidence that it is gone when its own patch is still
// found in that same frame. Such an item stays, unless the analysis says something else about that
// place: another named item, or an object that was looked at and judged not to be this product.
export function heldItems(hidden,{pinned,instances,withheld,now}){
 return hidden.filter(t=>{const b=pinned(t.id);if(!b||now-t.seen>HELD_MS)return false;
  return !instances.some(i=>iou(i.bbox,b)>=.3)&&!withheld.some(w=>w.reason==='other product or background'&&iou(w.bbox,b)>=.45);});
}
// Numbers that may not go on: the item was looked for and not found, and in its place an analysis names
// something with other markings. A place that another followed item explains is only covered, not replaced.
export function replacedItems(tracks,follower,instances){
 const at=new Map(tracks.map(t=>[t.id,follower.pinnedBox(t.id)]));
 return tracks.filter(t=>!at.get(t.id)&&instances.some(i=>i.class===t.class&&iou(i.bbox,t.bbox)>=.3&&![...at.values()].some(b=>b&&iou(b,i.bbox)>=.5)&&follower.differs(t.id,i.bbox))).map(t=>t.id);
}
const cap=(v,a,b)=>Math.max(a,Math.min(b,v)),GRIDS=new Map();
// Sample places inside a rounded box: enough edge to hold on to, little of what is behind it.
function places(n){let g=GRIDS.get(n);if(!g){g=[];for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1;if(u*u+v*v<=1.25)g.push(u*.54,v*.54);}g=Float32Array.from(g);GRIDS.set(n,g);}return g;}
function sample({data,width,height},cx,cy,w,h,grid,out){
 for(let i=0,k=0;i<grid.length;i+=2,k+=3){
  let x=cx+grid[i]*w-.5,y=cy+grid[i+1]*h-.5;x=x<0?0:x>width-1.001?width-1.001:x;y=y<0?0:y>height-1.001?height-1.001:y;
  const x0=x|0,y0=y|0,a=x-x0,b=y-y0,p=(y0*width+x0)*4,q=p+width*4,s=(1-a)*(1-b),t=a*(1-b),u=(1-a)*b,v=a*b;
  for(let c=0;c<3;c++)out[k+c]=data[p+c]*s+data[p+4+c]*t+data[q+c]*u+data[q+4+c]*v;
 }return out;
}
// Zero-mean per colour plane, so light may change; `mean` keeps the colour itself for a separate check.
function describe(v){const mean=[0,0,0],n=v.length/3;for(let i=0;i<v.length;i++)mean[i%3]+=v[i]/n;let e=0;for(let i=0;i<v.length;i++){v[i]-=mean[i%3];e+=v[i]*v[i];}return {v,mean,energy:Math.sqrt(e)};}
function similarity(a,b){if(a.energy<1||b.energy<1)return 0;let s=0;for(let i=0;i<a.v.length;i++)s+=a.v[i]*b.v[i];return s/a.energy/b.energy;}
// The markings inside, apart from the outline: two apples share an outline, not their markings.
// null when the inside is plain; then it says nothing.
function markings(grid,a,b,plain){
 const ma=[0,0,0],mb=[0,0,0];let n=0;for(let i=0;i<grid.length;i+=2)if((grid[i]**2+grid[i+1]**2)/.2916<=.5){n++;for(let c=0;c<3;c++){ma[c]+=a[i/2*3+c];mb[c]+=b[i/2*3+c];}}
 let s=0,p=0,q=0;for(let i=0;i<grid.length;i+=2)if((grid[i]**2+grid[i+1]**2)/.2916<=.5)for(let c=0;c<3;c++){const u=a[i/2*3+c]-ma[c]/n,v=b[i/2*3+c]-mb[c]/n;s+=u*v;p+=u*u;q+=v*v;}
 return Math.sqrt(p/n/3)<plain?null:s/Math.sqrt(p*q||1);
}
// Light makes all colours brighter or darker together. What is left after taking that out is another colour.
function tintShift(now,then){const g=now.reduce((s,v,c)=>s+v*then[c],0)/(then.reduce((s,v)=>s+v*v,0)||1);return Math.max(...now.map((v,c)=>Math.abs(v-g*then[c])));}
export class ItemFollower{
 constructor(rule={}){this.rule={...FOLLOW_RULE,...rule};this.grid=places(this.rule.grid);this.buffer=new Float32Array(this.grid.length/2*3);this.reset();}
 reset(){this.frames=[];this.items=new Map();this.asleep=new Map();this.pinned=null;}
 // Every new camera frame. frame: {data,width,height} RGBA; k = source pixels per frame pixel.
 see(frame,at,[kx,ky]){
  const last=this.frames.at(-1);if(last&&(last.frame.width!==frame.width||last.frame.height!==frame.height||last.k[0]!==kx||last.k[1]!==ky||at<last.at))this.reset();
  if(this.frames.at(-1)?.at===at)return;const f={frame,at,k:[kx,ky]},n=this.frames.length;
  // Older frames only serve to catch up with a finished analysis: a few per second is enough.
  if(n>1&&this.frames[n-1].at-this.frames[n-2].at<this.rule.stepMs&&this.frames[n-1]!==this.pinned?.f)this.frames.pop();
  this.frames.push(f);while(this.frames[0].at<at-this.rule.historyMs)this.frames.shift();
  // An analysis that takes longer than this can no longer be brought up to date, and must not keep
  // the picture or anything after it in memory. (The app refuses its result earlier, at 1.1 s.)
  if(this.pinned&&this.pinned.f.at<at-this.rule.historyMs)this.pinned=null;
  for(const t of this.items.values())this.#move(t,f);this.#exclusive();
 }
 // An analysis starts on the newest frame: keep it, and where the known items were in it.
 pin(){const f=this.frames.at(-1);this.pinned=f?{f,boxes:new Map([...this.items].filter(([,t])=>!t.lost).map(([id,t])=>[id,this.#box(t,f)]))}:null;return f?.at??null;}
 get pinnedAt(){return this.pinned?.f.at??null;}
 // Position of a followed item in the frame under analysis, for a match on place at equal time.
 pinnedBox(id){return this.pinned?.boxes.get(id)??null;}
 // An analysis finds an item of the same product and colour where this one was, but its own patch was not
 // found anywhere in that picture. Does what is there have clearly other markings? Then it is another item,
 // or the same one turned round: nothing says which, so the old number may not go on. Plain skin says nothing.
 differs(id,[x,y,w,h]){
  const t=this.items.get(id)??this.asleep.get(id),p=this.pinned;if(!t||!p||p.boxes.has(id))return false;const [kx,ky]=p.f.k,sx=w/kx/t.w,sy=h/ky/t.h,s=Math.sqrt(sx*sy);if(!(s>.4&&s<2.5))return false;
  const r=this.#climb(t,p.f,(x+w/2)/kx,(y+h/2)/ky,cap(s,1/this.rule.scale,this.rule.scale));this.#fit(t,p.f,r.x,r.y,r.s);const inner=markings(this.grid,t.patch.v,this.buffer,this.rule.plain);
  return r.score<this.rule.keep||inner!==null&&inner<this.rule.inner||tintShift(this.mean,t.patch.mean)>this.rule.tint;
 }
 // A finished analysis: items [{id,bbox}] in source pixels of the pinned frame. Catch up to now.
 // `held` items were not in it and keep the patch they had. `hidden` ones are not looked for any more, but
 // their patch is kept to compare with whatever turns up in their place.
 anchor(items,held=[],hidden=[]){
  const asleep=new Map(hidden.map(({id})=>[id,this.items.get(id)??this.asleep.get(id)]).filter(([,t])=>t));this.asleep=asleep;
  const p=this.pinned?.f,before=new Map(this.items),kept=new Set(held.map(t=>t.id));for(const id of this.items.keys())if(!kept.has(id))this.items.delete(id);if(!p){this.items.clear();return false;}const from=this.frames.indexOf(p);if(from<0){this.items.clear();return false;}const fresh=[];
  for(const {id,bbox:[x,y,w,h]} of items){const [kx,ky]=p.k,t={id,x0:x/kx,y0:y/ky,cx:(x+w/2)/kx,cy:(y+h/2)/ky,w:w/kx,h:h/ky,s:1,vx:0,vy:0,at:p.at,found:p.at,score:1,lost:false};if(t.w<6||t.h<6)continue;t.patch=describe(Float32Array.from(sample(p.frame,t.cx,t.cy,t.w,t.h,this.grid,this.buffer)));this.items.set(id,t);fresh.push(t);}
  // An item that was followed all along is already known to be somewhere: look for the new patch there, at
  // once. It has to fit there as well as after any search. Otherwise it goes through every kept frame.
  const last=this.frames.at(-1),later=this.frames.slice(from+1);
  for(const t of fresh){const was=before.get(t.id);if(later.length>1&&was&&!was.lost){const then=this.pinned.boxes.get(t.id),b=this.#box(t,p);if(then&&iou(then,b)>=.6&&this.#jump(t,was,then,b,last))continue;}for(const f of later)this.#move(t,f);}
  this.#exclusive();return true;
 }
 // {bbox,score,lost} in source pixels of the newest frame, or null when this item is not followed.
 now(id){const t=this.items.get(id),f=this.frames.at(-1);return t&&f?{bbox:this.#box(t,f),score:t.score,lost:t.lost}:null;}
 #box(t,{k}){const w=t.w*t.s*k[0],h=t.h*t.s*k[1];return [t.cx*k[0]-w/2,t.cy*k[1]-h/2,w,h];}
 #fit(t,f,x,y,s){if(x<0||y<0||x>f.frame.width||y>f.frame.height)return -1;const d=describe(sample(f.frame,x,y,t.w*s,t.h*s,this.grid,this.buffer));this.mean=d.mean;return similarity(t.patch,d);}
 #climb(t,f,x,y,s){
  const size=Math.sqrt(t.w*t.h)*s;let best=this.#fit(t,f,x,y,s),step=Math.max(1,size*.14),zoom=.05;
  for(let n=0;n<40&&step>.2;n++){let to=null;
   for(const [a,b,c] of [[step,0,1],[-step,0,1],[0,step,1],[0,-step,1],[0,0,1+zoom],[0,0,1/(1+zoom)]]){const q=s*c;if(q>this.rule.scale||q<1/this.rule.scale)continue;const v=this.#fit(t,f,x+a,y+b,q);if(v>best+1e-4){best=v;to=[x+a,y+b,q];}}
   if(to)[x,y,s]=to;else{step/=2;zoom/=2;}}
  return {x,y,s,score:best};
 }
 // Searching starts where the item should be by now. Not there: every place it can have reached
 // since it was last found, nearest first. A second place that fits as well is no answer.
 #move(t,f){
  const gone=Math.max(1,f.at-t.found),size=Math.sqrt(t.w*t.h)*t.s,others=[...this.items.values()].filter(o=>o!==t&&!o.lost&&o.at===f.at),mid=a=>a.sort((p,q)=>p-q)[a.length>>1],{regain,keep,reach,most}=this.rule;
  let r=this.#climb(t,f,t.cx+t.vx*gone,t.cy+t.vy*gone,t.s),twin=false;
  if(r.score<regain){
   const limit=Math.min(most,.35+reach*gone/1000),starts=[[t.cx,t.cy]];if(others.length)starts.push([t.cx+mid(others.map(o=>o.vx))*gone,t.cy+mid(others.map(o=>o.vy))*gone]);
   for(let d=.35;d<=limit+1e-9;d+=.35){const n=Math.round(8*d/.35);for(let a=0;a<n;a++)starts.push([t.cx+Math.cos(a*2*Math.PI/n)*size*d,t.cy+Math.sin(a*2*Math.PI/n)*size*d]);}
   const found=starts.map(([x,y])=>({x,y,v:this.#fit(t,f,x,y,t.s)})).sort((a,b)=>b.v-a.v).slice(0,5).map(p=>this.#climb(t,f,p.x,p.y,t.s)).sort((a,b)=>b.score-a.score);
   if(found[0].score>r.score+.01)r=found[0];twin=found.some(q=>q.score>=r.score-.03&&Math.hypot(q.x-r.x,q.y-r.y)>size*.4);
  }
  this.#fit(t,f,r.x,r.y,r.s);const inner=markings(this.grid,t.patch.v,this.buffer,this.rule.plain),shift=Math.max(...this.mean.map((m,c)=>Math.abs(m-t.patch.mean[c]))),far=Math.hypot(r.x-t.cx,r.y-t.cy);
  const good=!twin&&r.score>=(t.lost||far>size*.7?regain:keep)&&shift<=this.rule.colour&&tintShift(this.mean,t.patch.mean)<=this.rule.tint&&(inner===null||inner>=this.rule.inner)&&far<=size*Math.min(most,.35+reach*gone/1000)+1;
  t.score=r.score;t.lost=!good;if(good){const a=Math.min(1,gone/80);t.vx+=a*((r.x-t.cx)/gone-t.vx);t.vy+=a*((r.y-t.cy)/gone-t.vy);t.cx=r.x;t.cy=r.y;t.s=r.s;t.found=f.at;}else if(gone>250)t.vx=t.vy=0;
  t.at=f.at;
 }
 // From the analysed frame straight to where the earlier patch of this item is now.
 #jump(t,was,then,b,f){
  const start={...t},n=this.#box(was,f),[kx,ky]=f.k,s=Math.sqrt(n[2]*n[3]/then[2]/then[3]);
  Object.assign(t,{cx:(n[0]+(b[0]-then[0])*s+b[2]*s/2)/kx,cy:(n[1]+(b[1]-then[1])*s+b[3]*s/2)/ky,s,found:f.at-1,at:f.at-1});this.#move(t,f);
  if(!t.lost&&t.score>=this.rule.regain){t.vx=was.vx;t.vy=was.vy;return true;}Object.assign(t,start);return false;
 }
 // Two items can not be in one place: the weaker fit gives way.
 #exclusive(){
  const list=[...this.items.values()].filter(t=>!t.lost).sort((a,b)=>b.score-a.score),box=t=>[t.cx-t.w*t.s/2,t.cy-t.h*t.s/2,t.w*t.s,t.h*t.s];
  list.forEach((t,i)=>{if(list.slice(0,i).some(o=>!o.lost&&iou(box(o),box(t))>=this.rule.clash&&!this.#together(o,t)))t.lost=true;});
 }
 // Boxes that already overlapped this much in the analysed frame are left as they were found.
 #together(a,b){const first=t=>[t.x0,t.y0,t.w,t.h];return iou(first(a),first(b))>=this.rule.clash;}
}
