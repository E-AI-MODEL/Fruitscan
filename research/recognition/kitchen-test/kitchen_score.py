"""One-to-one box metrics on a single external physical-capture group.
COCO rectangles are never converted to masks; no polygon IoU is claimed."""
import json,collections,pathlib
import numpy as np
from scipy.optimize import linear_sum_assignment
R=pathlib.Path('.')
TARGET={'apple','banana','orange','carrot'}
rs={r['id']:r for r in json.load(open('receipts.json'))};pr=json.load(open('test-verifier-predictions.json'))['results']
def iou(a,b):
 x,y,u,v=a;p,q,r,s=b;inter=max(0,min(u,r)-max(x,p))*max(0,min(v,s)-max(y,q));return inter/max(1,(u-x)*(v-y)+(r-p)*(s-q)-inter)
def xyxy(b):x,y,w,h=b;return [x,y,x+w,y+h]
def score(pred,gt,kind='name'):
 raw=np.array([[iou(a['bbox'],p['bbox']) for p in pred] for a in gt]).reshape(len(gt),len(pred))
 allowed=np.zeros_like(raw)
 for i,a in enumerate(gt):
  for j,p in enumerate(pred):
   if (kind=='geometry' or (a['kind'] in TARGET and a['kind']==p['class'])):allowed[i,j]=raw[i,j]
 ri,ci=linear_sum_assignment(-(allowed>=.5).astype(float)-allowed*.001) if allowed.size else ([],[])
 matched={(int(i),int(j)) for i,j in zip(ri,ci) if allowed[i,j]>=.5}
 mi={i for i,j in matched};mj={j for i,j in matched};wrong=duplicates=unknown=0;wrong_pairs=collections.Counter()
 for j,p in enumerate(pred):
  if j in mj:continue
  if kind!='geometry':
   conflicts=[(float(raw[i,j]),a['kind']) for i,a in enumerate(gt) if a['kind']!=p['class'] and raw[i,j]>=.35]
   if conflicts:
    wrong+=1;wrong_pairs[p['class']+' <- '+max(conflicts)[1]]+=1;continue
  if any(raw[i,j]>=.5 and (kind=='geometry' or a['kind']==p['class']) and i in mi for i,a in enumerate(gt)):duplicates+=1
  else:unknown+=1
 per_class={k:{'eligible':sum(a['kind']==k for a in gt),'correct':sum(gt[i]['kind']==k for i,j in matched)} for k in sorted(TARGET)}
 return {'outputs':len(pred),'eligible':len(gt) if kind=='geometry' else sum(a['kind'] in TARGET for a in gt),'correct':len(matched),'wrong':wrong,'duplicates':duplicates,'unknown':unknown,'per_class':per_class,'wrong_pairs':dict(wrong_pairs)}
def agg(rows):
 out={k:sum(r[k] for r in rows) for k in ['outputs','eligible','correct','wrong','duplicates','unknown']};out['per_class']={k:{m:sum(r['per_class'][k][m] for r in rows) for m in ['eligible','correct']} for k in sorted(TARGET)};wrong=collections.Counter();[wrong.update(r['wrong_pairs']) for r in rows];out['wrong_pairs']=dict(wrong);return out
variants=['direct','oldConsensus','v2','v3','v4'];geometry=[];names={k:[] for k in variants};ov={k:[] for k in variants}
for id,r in rs.items():
 gt=r['annotations'];p=[x for x in pr if x['id']==id];geometry.append(score([{'bbox':x['bbox'],'class':'unknown'} for x in p],gt,'geometry'))
 for k in variants:
  names[k].append(score([{'bbox':x['bbox'],'class':x[k]['identity']['kind']} for x in p if x[k]['acceptedName']],gt))
  ov[k].append(score([{'bbox':xyxy(x[k]['fit']['bbox']),'class':x[k]['fit']['class']} for x in p if x[k]['fit'] and x[k]['fit']['registered']],gt))
out={'scope':'one original external kitchen source capture group, 27 planned, no source masks. Registered bbox metrics are not polygon alignment metrics. No policy trained or selected.','photos':len(rs),'raw_proposals':len(pr),'geometry_all_boxes':agg(geometry),'name':{k:agg(v) for k,v in names.items()},'registered_roi_box':{k:agg(v) for k,v in ov.items()},'latency_ms':{k:float(np.median([r[k] for r in pr])) for k in ['priorMs','jointMs','headMs','roiMs']}}
if (R/'combined-predictions.json').exists():
 comb=json.load(open('combined-predictions.json'))['results'];all_keys=['baseline',*variants];a={k:[] for k in all_keys}
 for r in comb:
  gt=rs[r['id']]['annotations']
  for k in all_keys:
   pp=r['primary'] if k=='baseline' else r[k]['combined'];p=[{'bbox':xyxy(x['bbox']),'class':x['class']} for x in pp if x['registered']]
   a[k].append(score(p,gt))
 out['end_to_end_registered_bbox']={k:agg(v) for k,v in a.items()};out['baseline_ms_median']=float(np.median([x['baseMs'] for x in comb]))
(R/'kitchen-score.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
