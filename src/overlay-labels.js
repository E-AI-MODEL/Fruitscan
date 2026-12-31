import {peelMeter} from './xray.js';
// Source-bound property labels. The geometry is that of a reference drawing,
// never a claim that the camera localized a molecule or a tissue.
export const layerNames={scan:'Scan',structure:'Doorsnede',nutrition:'Samenstelling',molecules:'Moleculen',condition:'Versheid'};
export const partColours={'Schil':'#9cea9e','Vruchtvlees':'#ffe19a','Klokhuis':'#c6adff','Pitten':'#f1a279','Pit':'#f1a279','Vaatbundels':'#80dfff','Witte laag':'#eee9d5','Partjes':'#ffd18d','Sapblaasjes':'#9ce5f5'};
const nfmt=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2});
const nutrientNames={1051:'Water',1162:'Vitamine C',1079:'Vezels',1092:'Kalium',1003:'Eiwit',2000:'Suikers',1009:'Zetmeel'};
export function fruitLabels(data,kind,layer,condition){
 const f=data.fruits[kind];if(!f)return [];
 if(layer==='scan'||layer==='structure')return f.layers.map((name,index)=>({key:'s'+index,name,detail:'',colour:partColours[name]||'#e4f3f5',part:index,anchor:index===0?'edge':index===1?'pulp':kind==='banana'&&name==='Vaatbundels'?'vascular':'center'}));
 if(layer==='nutrition'){const ns=data.nutrientRecords[f.nutrientRecord].nutrients;return Object.keys(nutrientNames).map(Number).map(id=>ns.find(n=>n.id===id)).filter(n=>n&&Number.isFinite(n.amount)).map(n=>({key:'n'+n.id,name:nutrientNames[n.id],detail:nfmt.format(n.amount)+' '+n.unit+'/100 g · ref.',colour:'#f4d38a',anchor:'whole'}))}
 if(layer==='molecules')return f.compounds.map(x=>({key:'m'+x.compound,name:data.compounds[x.compound].label,detail:data.compounds[x.compound].formula,colour:'#b9dfff',compound:x.compound,anchor:'whole'}));
 if(layer==='condition'){const meter=peelMeter(condition,kind);if(meter.observed)return meter.names.map((name,i)=>({key:'c'+i,name,detail:nfmt.format(meter.parts[i]*100)+'% zichtbare kleur',colour:meter.colours[i],anchor:'edge',share:meter.parts[i]})).filter(x=>x.share>0).sort((a,b)=>b.share-a.share);}
 return [];
}
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export function anchorPoint(shape,mask,kind,left,top,w,h,role){
 const a=shape?.anchor||[.5,.5];if(!shape||!mask||role==='center'||role==='whole')return [left+a[0]*w,top+a[1]*h];
 // Pick an actual mask pixel in the expected zone of the reference rather
 // than a guessed bounding-box corner. The tissue labels remain schematic.
 const max=shape.peak;let best=null,score=Infinity,desired=role==='edge'?.12:.56;
 for(let i=0;i<mask.mask.length;i++)if(mask.mask[i]){const x=(i%mask.width+.5)/mask.width,y=(Math.floor(i/mask.width)+.5)/mask.height,dist=shape.distance[i]/max;const cost=Math.abs(dist-desired)*2+Math.hypot(x-a[0]+.12,y-a[1]-.08);if(cost<score){score=cost;best=[x,y]}}
 return best?[left+best[0]*w,top+best[1]*h]:[left+a[0]*w,top+a[1]*h];
}
export function placeLabel(anchor,w,h,occupied,width=112,height=35,bounds={top:56,bottom:h-78,left:5,right:w-5}){
 if(w<width+10||bounds.bottom-bounds.top<height)return null;
 const candidates=[];for(const dx of [-1,1])for(const dy of [-1,0,1,-2,2,-3,3]){const x=clamp(anchor[0]+dx*(width/2+26),bounds.left+width/2,bounds.right-width/2),y=clamp(anchor[1]+dy*(height+8),bounds.top+height/2,bounds.bottom-height/2);candidates.push([x,y])}
 const score=([x,y])=>occupied.reduce((v,o)=>v+Math.max(0,(width+o.width)/2+5-Math.abs(x-o.x))*Math.max(0,(height+o.height)/2+5-Math.abs(y-o.y))*12,0)+Math.hypot(x-anchor[0],y-anchor[1]);
 candidates.sort((a,b)=>score(a)-score(b));const p=candidates[0];
 if(occupied.some(o=>Math.abs(p[0]-o.x)<(width+o.width)/2+3&&Math.abs(p[1]-o.y)<(height+o.height)/2+3))return null;
 occupied.push({x:p[0],y:p[1],width,height});return p;
}
