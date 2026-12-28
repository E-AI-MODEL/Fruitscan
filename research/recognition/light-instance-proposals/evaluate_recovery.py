"""Actual current-frame crops, geometric mask IoU and independently frozen identity.
A same-frame prior box is not a stale mask; both alternatives infer a fresh contour.
"""
import os,pathlib,json,numpy as np,collections,statistics
from scipy.special import softmax
from PIL import Image
R=pathlib.Path('/tmp/eai-light-proposals');C=pathlib.Path('/tmp/eai-light-cache/single-eval');H=pathlib.Path('/tmp/eai-light-cache/single-train');M=json.load(open(C/'recovery-meta.json'));MR=json.load(open(C/'recovery-mask-receipts.json'));A=np.memmap(C/'recovery-masks.u8',dtype=np.uint8,mode='r',shape=(len(M),160,160));X={k:np.fromfile(C/f'recovery-{k}.f32',dtype='<f4').reshape(len(M),n) for k,n in [('clip',512),('mobile',1280),('geom',39)]};cases=json.load(open(C/'recovery-cases.json'));report={}
for role in ('strongest','clip_geometry')+(('actual_aligned',) if (H/'actual_aligned-head.npz').exists() else ())+(('fast_identity',) if (C/'recovery-fast-probs.f64').exists() else ()):
 if role=='fast_identity':
  a=json.load(open(R/'fast-identity-training.json'))['selected'];z={'classes':['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin'],'cut':a['cut'],'margin':a['margin']};prob=np.fromfile(C/'recovery-fast-probs.f64',dtype='<f8').reshape(len(M),10)
 else:
  z=np.load(H/f'{role}-head.npz');variant=str(z['variant']);ss=[]
  if variant in ('clip','clip-geometry','fusion-geometry'):ss.append(X['clip']/(np.sqrt(2) if variant.startswith('fusion') else 1))
  if variant in ('mobile-geometry','fusion-geometry'):ss.append(X['mobile']/(np.sqrt(2) if variant.startswith('fusion') else 1))
  if variant.endswith('geometry'):ss.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)))
  prob=softmax(np.concatenate(ss,axis=1)@z['coef'].T+z['intercept'],axis=1)
 res=[]
 for c in cases:
  W,Hh=c['width'],c['height'];gt=np.asarray(Image.open(c['maskpath']).convert('L'))>0;assert gt.shape==(Hh,W);row={'scene':c['scene'],'frame':c['frame'],'expected':c['expected'],'prior_label':c['prior_label'],'candidate_iou_to_prior':c['candidate_iou_to_prior'],'modes':{}}
  for name in ('previous-current-crop','vote-current-crop'):
   idx=c['indices'].get(name)
   if idx is None:row['modes'][name]={'proposal':False,'accepted':False,'correct':False,'registered':False,'mask_iou':0};continue
   m=MR[idx];p=prob[idx];j=np.argsort(p)[::-1];best=str(z['classes'][j[0]]);p1=float(p[j[0]]);margin=p1-float(p[j[1]]);ok=best!='negative' and p1>=float(z['cut']) and margin>=float(z['margin']) and m['valid'];x0,y0,x1,y1=M[idx]['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;cb=(max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(Hh,int(y1+dy+.5)));pred=np.zeros((Hh,W),bool)
   if m['valid']:
    x,y,a,b=cb;pred[y:b,x:a]=np.asarray(Image.fromarray(A[idx]).resize((a-x,b-y),Image.Resampling.NEAREST))>0
   inter=np.logical_and(gt,pred).sum();union=np.logical_or(gt,pred).sum();mi=float(inter/max(1,union));correct=ok and best==c['expected'];row['modes'][name]={'proposal':True,'accepted':bool(ok),'label':best,'correct':bool(correct),'registered':bool(correct and m['registration'][best]['valid']),'mask_iou':mi}
  res.append(row)
 summary={}
 for name in ('previous-current-crop','vote-current-crop'):
  q=[r['modes'][name] for r in res];summary[name]={'pairs':len(q),'proposals':sum(x['proposal'] for x in q),'accepted':sum(x['accepted'] for x in q),'correct':sum(x['correct'] for x in q),'registered':sum(x['registered'] for x in q),'mask_iou_ge_05':sum(x['mask_iou']>=.5 for x in q),'mean_iou_all':float(np.mean([x['mask_iou'] for x in q]))}
 report[role]={'summary':summary,'rows':res};print(role,summary)
(R/'single-recovery-results.json').write_text(json.dumps(report,indent=2));(R/'single-recovery-summary.json').write_text(json.dumps({k:v['summary'] for k,v in report.items()},indent=2))
