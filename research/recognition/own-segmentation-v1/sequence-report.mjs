import fs from 'node:fs';import {components,ContourTracker} from './contour-tracker.mjs';
const file=process.argv[2]||'sequence-predictions-private.json';const rows=JSON.parse(fs.readFileSync(file,'utf8'));const result={description:'Oracle segmentation adapter vs predicted-mask adapter on real PEAR sequences; time convention fixed 80ms per sampled frame, not source video latency',scenes:[]};
function metric(reg,gt){let hit=0,union=0;for(let i=0;i<gt.length;i++){if(gt[i]&&reg.fullMask[i])hit++;if(gt[i]||reg.fullMask[i])union++}return union?hit/union:0;}
for(const scene of [...new Set(rows.map(r=>r.scene))]){
 const rr=rows.filter(r=>r.scene===scene).sort((a,b)=>a.frame_id-b.frame_id),entry={scene,frames:rr.length,modes:{}};
 for(const mode of ['oracle','predicted']){
  const tr=new ContourTracker(),state=[];
  for(const [i,r] of rr.entries()){
   const gt=new Uint8Array(Buffer.from(r.ground_truth,'base64'));let ids,conf;
   if(mode==='oracle'){ids=gt.map(x=>x?r.classId:0);conf=new Float32Array(ids.length).fill(1);}
   else{ids=new Uint8Array(Buffer.from(r.predictions,'base64'));const buf=Buffer.from(r.confidence_f32le,'base64');conf=new Float32Array(buf.length/4);for(let n=0;n<conf.length;n++)conf[n]=buf.readFloatLE(n*4);}
   const regs=components(ids,conf,r.width,r.height);const tracks=tr.update(regs,i*80);const candidates=tracks.filter(x=>x.class===r.class).map(x=>({...x,maskIoU:metric(x,gt)})).sort((a,b)=>b.maskIoU-a.maskIoU);const best=candidates[0];state.push({frame:r.frame_id,class:r.class,expectedPixels:gt.reduce((a,b)=>a+b,0),bestIoU:best?.maskIoU??0,bestId:best?.id??null,currentRegions:tracks.length,wrongClassRegions:tracks.filter(x=>x.class!==r.class).length,source:r.source});
  }
  const valid=state.filter(x=>x.bestIoU>=.5);entry.modes[mode]={frames:state.length,matchedAt05:valid.length,ids:[...new Set(valid.map(x=>x.bestId))],meanIoU:state.reduce((s,x)=>s+x.bestIoU,0)/state.length,wrongClassRegions:state.reduce((s,x)=>s+x.wrongClassRegions,0),detail:state};
 }
 result.scenes.push(entry);
}
fs.writeFileSync('sequence-report.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result.scenes.map(s=>({scene:s.scene,frames:s.frames,modes:Object.fromEntries(Object.entries(s.modes).map(([m,{detail,...v}])=>[m,v]))})),null,2));
