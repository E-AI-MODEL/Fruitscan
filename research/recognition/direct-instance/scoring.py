"""One-to-one geometry and admission scoring, without a model or training data."""
import collections

import numpy as np
from scipy.optimize import linear_sum_assignment


def bbox_iou(a,b):
 v=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
 return v/max(1e-8,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-v)


def assignments(ps,gt,cut,whole):
 """Return raw and admitted proposal→truth matches in the original indices.

 Maximise valid IoU>=.5 matches first, then IoU; class is not used to fit boxes.
 Rejected proposals are eligible for raw geometry only, not for admission matching.
 """
 A=np.array([[bbox_iou(g['bbox'],p['bbox']) for p in ps] for g in gt]).reshape(len(gt),len(ps))
 def match(indices):
  B=A[:,indices]
  if not B.size:return {}
  rr,cc=linear_sum_assignment(-(B>=.5).astype(float)-B*.001)
  return {indices[int(j)]:int(i) for i,j in zip(rr,cc) if B[i,j]>=.5}
 accepted=[j for j,p in enumerate(ps) if p['score']>=cut and p['whole']>=whole]
 return match(list(range(len(ps)))),match(accepted),accepted


def score_instances(ps,e,cut,whole,*,classes,grid):
 gt=e['gt'];r=collections.Counter();r['targets']=sum(g['kind'] in classes for g in gt);r['others']=sum(g['kind'] not in classes for g in gt);r['proposals']=len(ps)
 raw,admitted,accepted=assignments(ps,gt,cut,whole);admitted_set=set(accepted)
 r['located']=sum(gt[i]['kind'] in classes for i in raw.values());r['admitted']=len(accepted)
 def mask_iou(p,g):
  px=np.zeros(grid*grid,bool);px[np.asarray(p['pixels'],dtype=int)]=True;px=px.reshape(grid,grid);mask=g['mask']
  return float((px&mask).sum()/max(1,(px|mask).sum()))
 # These are proposal diagnostics, not mutually exclusive counts of targets.
 for j,i in raw.items():
  p,g=ps[j],gt[i]
  if g['kind'] in classes and p['kind']==g['kind']:
   mi=mask_iou(p,g);r['raw_correct']+=1;r['raw_mask_iou_sum']+=mi;r['raw_mask_fit_05']+=int(mi>=.5)
  if j not in admitted_set:r['abstained']+=1
 for j in accepted:
  if j not in admitted:r['unknown_admitted']+=1;continue
  p,g=ps[j],gt[admitted[j]]
  if p['kind']==g['kind']:
   mi=mask_iou(p,g);r['correct']+=1;r['mask_iou_sum']+=mi;r['mask_fit_05']+=int(mi>=.5)
  else:r['wrong']+=1
 return dict(r)
