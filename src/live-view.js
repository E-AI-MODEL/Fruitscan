import {findPatches,matchSpots,nearestSpot} from './aisle.mjs';

// The scan has one stable information strip. Moving markers are deliberately
// small, with larger touch areas. Only a tap opens a model or nutrition sheet.
export function liveView({stage,summary,markers,data,choose,chooseLayer=choose}){
 const sample=document.createElement('canvas'),g=sample.getContext('2d',{willReadFrequently:true});
 const number=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:1});
 const facts=new Map(),buttons=new Map();
 let hints=[],spots=[],points=[],focus=null,counter=0,stamp=-Infinity,lastFrame=null,scale=1;
 const paint=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 const name=summary.querySelector('.quick-name'),colour=summary.querySelector('.quick-colour'),fact=summary.querySelector('.quick-fact'),action=summary.querySelector('.quick-action');
 for(const [kind,f] of Object.entries(data.fruits)){
  const nutrients=data.nutrientRecords[f.nutrientRecord].nutrients;
  const amount=id=>nutrients.find(n=>n.id===id)?.amount;
  const kcal=amount(1008),fibre=amount(1079);
  facts.set(kind,Number.isFinite(kcal)&&Number.isFinite(fibre)?number.format(kcal)+' kcal · '+number.format(fibre)+' g vezels / 100 g':'Samenstelling');
 }
 summary.querySelector('.quick-info').onclick=()=>{if(focus)choose(focus,'nutrition');};
 action.onclick=()=>{if(focus)chooseLayer(focus,'structure');};
 function hide(){
  summary.hidden=markers.hidden=true;stage.removeAttribute('data-overview');
  points=[];focus=null;
 }
 function reset(){
  hide();hints=[];spots=[];stamp=-Infinity;lastFrame=null;
  buttons.clear();markers.replaceChildren();
 }
 function observe(items,now){
  // A weak detection can support a group only along with current, separate
  // regions of the same colour. It never becomes an individual track.
  hints=hints.filter(p=>now-p.at<1150);
  for(const p of items)if(p.score>=.50&&['apple','banana','orange'].includes(p.class)){
   hints.push({class:p.class,score:p.score,bbox:p.bbox,at:p.observedAt??now});
  }
  hints=hints.slice(-24);
 }
 function samplePicture(frame,frameId,view,w,h,now){
  hints=hints.filter(p=>now-p.at<1150);
  if(!hints.length){spots=[];return;}
  if(frameId===lastFrame&&sample.width&&sample.height)return;
  lastFrame=frameId;
  scale=Math.min(168/Math.min(w,h),320/Math.max(w,h));
  const width=Math.round(w*scale),height=Math.round(h*scale);
  if(width!==sample.width||height!==sample.height){
   sample.width=width;sample.height=height;spots=[];
  }
  g.drawImage(frame,view.x*scale,view.y*scale,view.width*scale,view.height*scale);
  const local=hints.map(({class:kind,score,bbox:[x,y,bw,bh]})=>({class:kind,score,
   bbox:[(x*view.scale+view.x)*scale,(y*view.scale+view.y)*scale,bw*view.scale*scale,bh*view.scale*scale]}));
  const found=findPatches(g.getImageData(0,0,width,height).data,width,height,local,spots);
  spots=matchSpots(spots,found,Math.min(width,height),()=> 'patch-'+(++counter));
 }
 function render({frame,frameId,view,w,h,now,targets,opacity}){
  if(!view||!w||!h||!frame.width)return hide();
  if(now-stamp<100&&!summary.hidden)return;
  stamp=now;
  if(frameId!==null)samplePicture(frame,frameId,view,w,h,now);
  const edges={top:47,bottom:h-(h<460?116:139)};
  const inside=p=>p.x>=9&&p.x<w-9&&p.y>edges.top&&p.y<edges.bottom;
  const allMarks=spots.map(s=>({...s,x:s.x/scale,y:s.y/scale,r:s.r/scale})).filter(inside);
  // A single colour patch must never hide an actual individually recognised fruit.
  // Keep the patch overview only where it adds coverage beyond individual tracks.
  const marks=allMarks.filter(p=>{
   const same=allMarks.filter(q=>q.kind===p.kind).length;
   const named=targets.filter(t=>t.class===p.kind).length;
   return !named||same>named;
  });
  const groups=new Set(marks.map(p=>p.kind));
  points=[...marks];
  for(const t of targets){
   const b=t.place.el;
   b.dataset.group=String(groups.has(t.class));
   if(groups.has(t.class))continue;
   const [x,y]=t.place.anchor;
   if(x<0||x>w||y<0||y>h)continue;
   points.push({id:t.id,track:true,kind:t.class,x,y,colour:t.condition?.state==='observed'?b.querySelector('.target-meter-title strong').textContent:''});
  }
  stage.dataset.overview='true';
  markers.hidden=!marks.length;markers.style.opacity=String(opacity);
  const aim=nearestSpot(points,w*.5,h*.45,Math.hypot(w,h)*.62,focus?.id);
  focus=aim;
  const used=new Set(),shown=new Set();
  for(const p of marks){
   let b=buttons.get(p.id);
   if(!b){
    b=document.createElement('button');b.type='button';b.className='peel-spot';
    const caption=document.createElement('span');b.append(caption);
    b.onclick=()=>{const current=points.find(q=>q.id===p.id);if(current)choose(current,'structure');};
    buttons.set(p.id,b);markers.append(b);
   }
   used.add(p.id);
   const main=p===focus;
   const caption=p.kind!==focus?.kind&&!shown.has(p.kind)&&p.x>54&&p.x<w-54&&p.y>85;
   if(caption)shown.add(p.kind);
   b.dataset.focus=String(main);b.dataset.kind=p.kind;
   b.style.left=p.x.toFixed(1)+'px';b.style.top=p.y.toFixed(1)+'px';
   b.setAttribute('aria-label',data.fruits[p.kind].label+' · '+p.colour+' bekijken');
   b.firstChild.hidden=!caption;paint(b.firstChild,caption?data.fruits[p.kind].label:'');
  }
  for(const [id,b] of buttons)if(!used.has(id)){b.remove();buttons.delete(id);}
  summary.hidden=!focus;
  if(!focus)return;
  summary.dataset.kind=focus.kind;
  paint(name,data.fruits[focus.kind].label);
  const tone=focus.colour||'';
  paint(colour,tone);colour.hidden=!tone;
  paint(fact,facts.get(focus.kind));
  paint(action.querySelector('span'),data.fruits[focus.kind].referenceKind==='exterior'?'Buitenkant':'Doorsnede');
 }
 return {observe,render,hide,reset,invalidate(){stamp=-Infinity;lastFrame=null;},
  get focus(){return focus;},
  at(x,y){return nearestSpot(points,x,y,43);}};
}
