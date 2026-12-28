import json,pathlib,base64,statistics,os
from PIL import Image,ImageOps
import numpy as np
R=pathlib.Path('.');P=pathlib.Path(os.environ.get('EAI_SOURCE_ROOT','./sources')).resolve();S=pathlib.Path(os.environ.get('EAI_RESEARCH_ROOT','./work')).resolve();rows=json.load(open('refine-selected-private.json'));out=[]
def iou(a,b):
 h=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return h/max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
def mask(q,w,h):
 x0,y0,x1,y1=q['crop_box'];m=np.frombuffer(base64.b64decode(q['mask_b64']),dtype=np.uint8).reshape((160,160));a=np.zeros((h,w),bool);a[y0:y1,x0:x1]=np.asarray(Image.fromarray(m).resize((x1-x0,y1-y0),Image.Resampling.NEAREST))>0;return a
for r in rows:
 w,h=r['size'];o={k:v for k,v in r.items() if k!='proposals'};o['proposals']=[];truth=None
 if r['dataset']=='PEAR':gt=Image.open(P/'test'/r['scene']/'masks_frame_00000.png').convert('L');truth=np.asarray(gt)>0;bb=gt.getbbox();o['truth_bbox']=bb
 for q in r['proposals']:
  x={k:v for k,v in q.items() if k!='mask_b64'}
  if truth is not None:
   x['initial_iou']=iou(q['initial_bbox'],bb)
   if q['accepted']:
    x['refined_iou']=iou(q['refined_bbox'],bb);m=mask(q,w,h);x['mask_iou']=float((m&truth).sum()/max(1,(m|truth).sum()))
  o['proposals'].append(x)
 if r['dataset']=='market':
  points=json.load(open(S/'holdout-annotations.json'))['images'][r['scene']];pr=[];masks=[(q,mask(q,w,h)) for q in r['proposals'] if q['accepted']]
  for x,y,target in points:
   opts=[q for q,m in masks if m[int(y*h),int(x*w)]];best=max(opts,key=lambda x:x['score'],default=None);pr.append({'target':target,'predicted':best['label'] if best else None,'correct':bool(best and best['label']==target),'accepted':bool(best),'registered':bool(best and best['registration_valid'])})
  o['points']=pr
 out.append(o)
p=[x for x in out if x['dataset']=='PEAR'];m=[y for x in out if x['dataset']=='market' for y in x['points']];tp=[q for x in p for q in x['proposals'] if q['accepted'] and q['label']==x['expected'] and q['refined_iou']>=.5];s={'pear_correct_detection':sum(any(q['accepted'] and q['label']==x['expected'] and q['refined_iou']>=.5 for q in x['proposals']) for x in p),'pear_accepted_boxes':sum(q['accepted'] for x in p for q in x['proposals']),'pear_wrong_accepted_boxes':sum(q['accepted'] and not(q['label']==x['expected'] and q['refined_iou']>=.5) for x in p for q in x['proposals']),'pear_correct_registered':sum(q['registration_valid'] for q in tp),'pear_mean_mask_iou_correct':statistics.mean(q['mask_iou'] for q in tp) if tp else 0,'market_correct_accepted':sum(q['correct'] for q in m),'market_wrong_accepted':sum(q['accepted'] and not q['correct'] for q in m),'market_total_accepted':sum(q['accepted'] for q in m),'market_correct_registered':sum(q['correct'] and q['registered'] for q in m)}
(R/'refine-results.json').write_text(json.dumps({'scope':'Diagnostic reuse of frozen prior PEAR and market holdouts; no tuning of trained model; selected proposals refined using exact existing research ROI adapter and registration','summary':s,'results':out},indent=2));print(json.dumps(s,indent=2));print([(x['scene'],[(q['label'],round(q.get('refined_iou',0),2),q.get('registration_valid'),q.get('reason')) for q in x['proposals'] if q['accepted']]) for x in p])
