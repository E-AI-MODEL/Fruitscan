"""One-to-one instance metrics; ambiguity is not negative evidence."""
import json,pathlib,collections,sys
from PIL import Image,ImageDraw
import numpy as np

from scipy.optimize import linear_sum_assignment
R=pathlib.Path('.')
qualified={r['id'] for r in json.load(open('frozen-test.json'))['rows'] if not r['excluded']};q={(r['id'],r['mask']):r for r in json.load(open('test-instance-qualification.json'))['rows']}
rs={r['id']:r for r in json.load(open('receipts.json')) if r['id'] in qualified and r['status']=='ok'}
pr=json.load(open('test-verifier-predictions.json'))['results'];target={'apple','banana','orange','carrot'}
canonical='--canonical-cucumber' in sys.argv
N=256
def iou(a,b):return float((a&b).sum()/max(1,(a|b).sum()))
def rect(b,w,h,x1y1=False):
 x,y,bw,bh=b
 if not x1y1:bw+=x;bh+=y
 im=Image.new('1',(N,N));ImageDraw.Draw(im).rectangle((x/w*N,y/h*N,bw/w*N,bh/h*N),fill=1);return np.asarray(im)>0
def poly(p):
 im=Image.new('1',(N,N))
 if p:ImageDraw.Draw(im).polygon([(x*N,y*N) for x,y in p],fill=1)
 return np.asarray(im)>0
def mask(i,a):
 return np.asarray(Image.open(R/'source'/i/a['MaskPath']).convert('L').resize((N,N),Image.Resampling.NEAREST))>0
def bbox_mask(m):
 yy,xx=np.where(m);out=np.zeros_like(m)
 if len(yy):out[yy.min():yy.max()+1,xx.min():xx.max()+1]=True
 return out
def one_to_one(pred,gt,id,kind='name',whole_only=False):
 masks=[mask(id,x) for x in gt];meta=[q[(id,a['MaskPath'])] for a in gt]
 if kind!='overlay':masks=[bbox_mask(m) for m in masks]
 arr=np.array([[iou(z,m) for z,k in pred] for m in masks]).reshape(len(masks),len(pred))
 allowed=np.zeros_like(arr)
 for i,a in enumerate(gt):
  for j,(z,k) in enumerate(pred):
   qualifies=not meta[i]['classAmbiguous'] and a['kind'] in target and (not whole_only or meta[i]['form']=='whole-visible')
   if qualifies and (k==a['kind'] or kind=='localization'):allowed[i,j]=arr[i,j]
 ri,ci=linear_sum_assignment(-(allowed>=.5).astype(float)-allowed*.001) if allowed.size else ([],[])
 matched={(int(i),int(j)) for i,j in zip(ri,ci) if allowed[i,j]>=.5}
 matched_j={j for i,j in matched};matched_i={i for i,j in matched}
 wrong=duplicate=ambiguous=unknown=nonwhole=0
 for j,(_,k) in enumerate(pred):
  if j in matched_j:continue
  # Ambiguous labels are not exact truth; do not score them as a wrong identity.
  if any(meta[i]['classAmbiguous'] and arr[i,j]>=.35 for i in range(len(gt))):ambiguous+=1
  elif kind!='localization' and any(a['kind']!=k and arr[i,j]>=.35 for i,a in enumerate(gt)):wrong+=1
  elif any(a['kind']==k and arr[i,j]>=.5 and i in matched_i for i,a in enumerate(gt)):duplicate+=1
  elif whole_only and any(a['kind']==k and arr[i,j]>=.5 and meta[i]['form']!='whole-visible' for i,a in enumerate(gt)):nonwhole+=1
  else:unknown+=1
 return dict(outputs=len(pred),eligible=sum(a['kind'] in target and not meta[i]['classAmbiguous'] and (not whole_only or meta[i]['form']=='whole-visible') for i,a in enumerate(gt)),correct=len(matched),wrong=wrong,duplicate=duplicate,ambiguous=ambiguous,unknown=unknown,nonwhole=nonwhole)
def aggregate(rows):
 return {k:int(sum(r[k] for r in rows)) for k in rows[0]} if rows else {}
name_rows={k:[] for k in ['direct','oldConsensus','v2','v3','v4']};whole_rows={k:[] for k in name_rows};loc=[];loc_all=[];detail=[]
for id,r in rs.items():
 gt=r['annotations'];w,h=r['input_size'];p=[x for x in pr if x['id']==id]
 raw=[(rect(x['bbox'],w,h,True),'any') for x in p];loc.append(one_to_one(raw,gt,id,'localization'))
 mm=[bbox_mask(mask(id,a)) for a in gt];matrix=np.array([[iou(z,g) for z,_ in raw] for g in mm]).reshape(len(mm),len(raw));ri,ci=linear_sum_assignment(-(matrix>=.5).astype(float)-matrix*.001) if matrix.size else ([],[]);loc_all.append({'targets':len(mm),'proposals':len(raw),'matched':sum(matrix[i,j]>=.5 for i,j in zip(ri,ci))})
 for k in name_rows:
  pred=[(rect(x['bbox'],w,h,True),x[k]['identity']['kind']) for x in p if x[k]['acceptedName']]
  n=one_to_one(pred,gt,id);name_rows[k].append(n)
  fit=[(poly(x[k]['fit']['polygon']),x[k]['fit']['class']) for x in p if x[k]['fit'] and x[k]['fit']['registered']]
  o=one_to_one(fit,gt,id,'overlay',True);whole_rows[k].append(o);detail.append(dict(id=id,variant=k,name=n,whole_overlay=o))
out={'scope':'26 source-reviewed PackEat test photos (no verified specimen grouping), one-to-one at >=0.5 IoU; source ambiguity excluded from exact identity, all unknown retained separately. Raw proposals named independent of overlay. Whole-instance overlays scored separately.','photos':len(rs),'raw_proposals':len(pr),'localization':aggregate(loc),'localization_all_mask_boxes':aggregate(loc_all),'name':{k:aggregate(v) for k,v in name_rows.items()},'whole_overlay':{k:aggregate(v) for k,v in whole_rows.items()},'latency_ms':{k:float(np.median([r[k] for r in pr])) for k in ['priorMs','jointMs','headMs','roiMs']},'details':detail}
if (R/'combined-predictions.json').exists():
 comb=json.load(open('combined-predictions.json'))['results'];all_keys=['baseline','direct','oldConsensus','v2','v3','v4'];metrics={k:[] for k in all_keys};whole={k:[] for k in all_keys}
 for r in comb:
  id=r['id'];gt=rs[id]['annotations']
  for k in all_keys:
   pp=r['primary'] if k=='baseline' else r[k]['combined'];p=[(poly(x['polygon']),x['class']) for x in pp if x['registered']]
   metrics[k].append(one_to_one(p,gt,id,'overlay'));whole[k].append(one_to_one(p,gt,id,'overlay',True))
 out['end_to_end']={k:aggregate(v) for k,v in metrics.items()};out['end_to_end_whole']={k:aggregate(v) for k,v in whole.items()};out['baseline_ms_median']=float(np.median([r['baseMs'] for r in comb]))
(R/('test-score-canonical-cucumber.json' if canonical else 'test-score.json')).write_text(json.dumps(out,indent=2));print(json.dumps({k:v for k,v in out.items() if k!='details'},indent=2))
