// node evaluate.mjs <qualified.json> <split> <human-image-labels.csv> <report.json> name=results.json [...]
// Scores benchmark outputs, one row per system, with 95% intervals from resampling scenes.
import fs from 'node:fs';import {scoreScene,emptyCounts,summary,TARGETS} from './evaluate-core.mjs';import {sceneRows,sceneTruths,verifiedAbsent,xyxy} from './scenes.mjs';
const [list,split,labels,out,...systems]=process.argv.slice(2),absent=verifiedAbsent(labels);
const rows=sceneRows(list,split),report={split,scenes:rows.length,systems:{}};
const flat=(c,o={},p='')=>{for(const [k,v] of Object.entries(c))if(typeof v==='object')flat(v,o,p+k+'.');else o[p+k]=v;return o;};
let seed=20261230;const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const draws=Array.from({length:1000},()=>Array.from(rows,()=>Math.floor(random()*rows.length))),per={};
for(const s of systems){const [name,file]=s.split('='),R=JSON.parse(fs.readFileSync(file)),total=emptyCounts(),scenes=[],classes={},unmatched=[];
 for(const r of rows){const x=R[r.id];if(!x)throw Error('Missing scene '+r.id);const truths=sceneTruths(r);
  // Every located box counts for raw recall; admitted objects are added with their name.
  const key=b=>b.map(v=>v.toFixed(2)).join(),named=new Set(x.instances.map(p=>key(p.bbox))),proposals=[...x.instances.map(p=>({box:xyxy(p.bbox),admitted:true,label:p.class,form:p.form})),...x.located.filter(p=>!named.has(key(p.bbox))).map(p=>({box:xyxy(p.bbox),admitted:false,label:null}))];
  const one=scoreScene({truths,proposals,absent:absent[r.id]||[]},.5),f=flat(one.counts);scenes.push(f);scoreScene({truths,proposals,absent:absent[r.id]||[]},.5,total);
  // Admitted objects come first in `proposals`, in the order of x.instances.
  for(const u of one.unmatched)unmatched.push({id:r.id,system:name,bbox:x.instances[u.prediction].bbox,class:x.instances[u.prediction].class,why:u.why});
  for(const m of one.pairs)if(m.label===m.truthLabel)classes[m.label]=(classes[m.label]||0)+1;}
 per[name]=scenes;const interval=(a,b)=>{const v=draws.map(d=>{let x=0,y=0;for(const i of d){x+=a(scenes[i]);y+=b(scenes[i]);}return y?x/y:0;}).sort((p,q)=>p-q);return [v[24],v[974]].map(n=>+n.toFixed(3));};
 report.systems[name]={counts:total,rates:summary(total),correctByClass:Object.fromEntries(TARGETS.map(t=>[t,classes[t]||0])),interval95:{rawGeometryRecall:interval(s=>s.rawLocated,s=>s.targets),correctRecall:interval(s=>s.correct,s=>s.targets),conservativePrecision:interval(s=>s.correct,s=>s.admitted),verifiedPrecision:interval(s=>s.correct,s=>s.correct+s.wrongTarget+s.wrongOther+s.unmatchedInOtherGroup+s.unmatchedVerifiedAbsent)},unmatched};
 const c=total;console.log(name.padEnd(10),`raw ${c.rawLocated}/${c.targets}  accepted geometry ${c.acceptedLocated}  correct ${c.correct}  wrong ${c.wrongTarget+c.wrongOther} (target ${c.wrongTarget}, other product ${c.wrongOther})  unmatched ${c.unmatched} (same pile ${c.unmatchedInGroup}, other pile ${c.unmatchedInOtherGroup}, verified absent ${c.unmatchedVerifiedAbsent}, unknown ${c.unmatchedUnknown})  admitted ${c.admitted}`);console.log('           rates',Object.entries(report.systems[name].rates).map(([k,v])=>k+' '+v?.toFixed(3)).join('  '),'\n           form',JSON.stringify(c.form));}
const names=Object.keys(per);if(names.length===2){const [a,b]=names.map(n=>per[n]),d=draws.map(q=>q.reduce((s,i)=>s+b[i].correct-a[i].correct,0)).sort((x,y)=>x-y);report.pairedCorrectDifference={systems:names,interval95:[d[24],d[974]],scenesBetter:a.filter((x,i)=>b[i].correct>x.correct).length,scenesWorse:a.filter((x,i)=>b[i].correct<x.correct).length};console.log('paired correct difference',JSON.stringify(report.pairedCorrectDifference));}
fs.writeFileSync(out,JSON.stringify(report));
