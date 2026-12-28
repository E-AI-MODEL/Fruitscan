"""Sum measured per-crop singleton inference+registration time with detector time.
Not end-to-end video latency: excludes decode, camera I/O, scheduling and display.
"""
import json,pathlib,statistics,collections
R=pathlib.Path('/tmp/eai-light-proposals');C=pathlib.Path('/tmp/eai-light-cache/single-eval');reports={}
for split in ('previous','fresh','oi'):
 masks=json.load(open(C/f'{split}-mask-receipts.json'));fast=json.load(open(C/f'{split}-fast-timing.json')) if (C/f'{split}-fast-timing.json').exists() else None;index=json.load(open(C/f'{split}-strategy-index.json'));result={}
 for strategy,scenes in index.items():
  rr=[]
  for scene,r in scenes.items():
   costs=[masks[i] for i in r['indices']];assert all(c['index']==i for c,i in zip(costs,r['indices']));roi=sum(c['ms']+c.get('registrationMs',0) for c in costs);clip=sum(c.get('clipMs',0) for c in costs);mobile=sum(c.get('mobileMs',0) for c in costs);fms=sum(fast[i]['ms'] for i in r['indices']) if fast is not None else None;rr.append({'scene':scene,'fast_identity_ms':fms,'fast_compute_ms':r['detector_ms']+roi+fms if fms is not None else None,'detector_ms':r['detector_ms'],'roi_registration_ms':roi,'clip_ms':clip,'mobile_ms':mobile,'full_fusion_compute_ms':r['detector_ms']+roi+clip+mobile,'clip_geometry_compute_ms':r['detector_ms']+roi+clip,'proposals':len(costs),'valid_roi':sum(c['valid'] for c in costs)})
  result[strategy]={'median':{k:statistics.median(r[k] for r in rr) for k in ('detector_ms','roi_registration_ms','clip_ms','mobile_ms','full_fusion_compute_ms','clip_geometry_compute_ms','proposals','valid_roi')+ (('fast_identity_ms','fast_compute_ms') if fast is not None else ())},'p95_full_fusion_compute_ms':sorted(r['full_fusion_compute_ms'] for r in rr)[min(len(rr)-1,round(.95*(len(rr)-1)))],'scenes':len(rr)}
 reports[split]=result
(R/'singleton-latency-summary.json').write_text(json.dumps({'scope':'sum of measured local inference/postprocess times, not end-to-end UI or physical-phone latency','splits':reports},indent=2));print(json.dumps(reports,indent=2))
