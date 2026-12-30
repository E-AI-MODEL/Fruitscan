// node build_table.mjs <qualified.json> <raw-dir> <split> <human-image-labels.csv> <out-prefix>
// Merged proposals with a training label from published boxes. Rows without a clear
// label (two products at one place, a pile, no annotation) stay unlabelled. `name` is the published
// product name behind the label; `kind` tells an individually boxed item from one inside a pile.
import fs from 'node:fs';import {decodeView,mergeProposals,overlapFraction,COCO_COUNT as C,INSTANCE_CLASSES} from '../../../src/instance-recognition.mjs';
import {matchBoxes,iou,TARGETS} from './evaluate-core.mjs';import {sceneRows,sceneTruths,verifiedAbsent,xyxy} from './scenes.mjs';
const [list,raw,split,labels,out]=process.argv.slice(2),E=128,S=C+4+E,absent=verifiedAbsent(labels),meta=[],count={},fd=fs.openSync(out+'.f32','w'),kindOf=l=>TARGETS.includes(l)?l:'other',xywh=b=>[b[0],b[1],b[2]-b[0],b[3]-b[1]];
for(const r of sceneRows(list,split)){const b=fs.readFileSync(`${raw}/${r.id}.bin`),f=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),queries=f.length/S,part=(a,n)=>{const o=new Float32Array(queries*n);for(let q=0;q<queries;q++)o.set(f.subarray(q*S+a,q*S+a+n),q*n);return o;},size=[r.width,r.height];
 const found=mergeProposals(decodeView({logits:part(0,C),boxes:part(C,4),embeddings:part(C+4,E),queries,width:E},[0,0,...size],size)),truths=sceneTruths(r),real=truths.filter(t=>!t.ignore),piles=truths.filter(t=>t.ignore),boxes=found.map(p=>xyxy(p.bbox)),pairs=new Map(matchBoxes(real.map(t=>t.box),boxes).map(m=>[m.prediction,m])),any=truths.some(t=>TARGETS.includes(t.label));
 found.forEach((p,i)=>{let label=null,kind='',name=null;const near=new Set(real.filter(t=>iou(t.box,boxes[i])>=.5).map(t=>kindOf(t.label)));
  if(pairs.has(i)&&near.size===1){label=kindOf(real[pairs.get(i).truth].label);kind='match';name=real.filter(t=>iou(t.box,boxes[i])>=.5).sort((a,b)=>iou(b.box,boxes[i])-iou(a.box,boxes[i]))[0].label;}
  else if(!near.size){const g=new Set(piles.filter(t=>overlapFraction(p.bbox,xywh(t.box))>=.8).map(t=>kindOf(t.label)));if(g.size===1){label=[...g][0];kind='group';name=piles.find(t=>overlapFraction(p.bbox,xywh(t.box))>=.8).label;}else if(!g.size&&!any&&(absent[r.id]||[]).includes(INSTANCE_CLASSES[p.probabilities.indexOf(p.score)])){label='other';kind='absent';name='absent:other';}}
  // Open Images often calls one fruit both orange and grapefruit. Such a name is only a sure 'not an
  // orange' where people looked for an orange in this photo and found none; otherwise it stays unknown.
  if(name==='Grapefruit'||name==='grapefruit')if(!(absent[r.id]||[]).includes('orange'))name=null;
  count[`${kind}:${label}`]=(count[`${kind}:${label}`]||0)+1;meta.push({id:r.id,author:r.author,i,box:boxes[i].map(v=>Math.round(v*10)/10),p:p.probabilities,rival:p.rival,label,kind,name});fs.writeSync(fd,Buffer.from(Float32Array.from(p.embedding).buffer));});}
fs.writeFileSync(out+'.json',JSON.stringify(meta));console.log(split,meta.length,count);
