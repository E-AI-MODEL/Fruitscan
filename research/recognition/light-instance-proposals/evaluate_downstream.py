"""Frozen classification and actual contour registration, one-to-one matching.
All boxes arise from image-only proposals. Unknown unmatched predictions stay unknown.
"""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='2'
import json,pathlib,math,numpy as np,collections,statistics
from scipy.special import softmax
import score_strategies as sc
R=sc.R;V=sc.V;CACHE=pathlib.Path(os.environ.get('EAI_EVAL_DIR','/tmp/eai-light-cache/downstream'));HEAD=pathlib.Path(os.environ.get('EAI_HEAD_DIR',str(V)));TAG=os.environ.get('EAI_EVAL_TAG','downstream');T=sc.T

def evaluate(split):
 M=json.load(open(CACHE/f'{split}-meta.json'));MR=json.load(open(CACHE/f'{split}-mask-receipts.json'));A=np.memmap(CACHE/f'{split}-masks.u8',dtype=np.uint8,mode='r',shape=(len(M),160,160));X={k:np.fromfile(CACHE/f'{split}-{k}.f32',dtype='<f4').reshape(len(M),n) for k,n in [('clip',512),('mobile',1280),('geom',39)]};assert len(M)==len(MR) and all(r['index']==i==MR[i]['index'] for i,r in enumerate(M));strategies=json.load(open(CACHE/f'{split}-strategy-index.json'))
 if split=='oi':ann={r['scene']:dict(width=r['width'],height=r['height'],points=r['targets']) for r in json.load(open(R/'own-evaluation.json'))['votes']['rows'] if r['dataset']=='oi'}
 else:ann={split+':'+a['file']:a for a in json.load(open((V if split=='previous' else R)/'phone-annotations.json')) if a['points'] and not a.get('excluded')}
 def cropbox(r):
  g=ann[r['sid']];W,H=g['width'],g['height'];x0,y0,x1,y1=r['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;return (max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)))
 def head(role):
  if role=='fast_negative_prefilter':role='actual_aligned'
  if role=='fast_identity':
   a=json.load(open(R/'fast-identity-training.json'))['selected'];classes=np.array(['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin']);p=np.fromfile(CACHE/f'{split}-fast-probs.f64',dtype='<f8').reshape(len(M),10);return classes,p,float(a['cut']),float(a['margin'])
  z=np.load(HEAD/f'{role}-head.npz');variant=str(z['variant']);ss=[]
  if variant in ('clip','clip-geometry','fusion-geometry'):ss.append(X['clip']/(np.sqrt(2) if variant.startswith('fusion') else 1))
  if variant in ('mobile-geometry','fusion-geometry'):ss.append(X['mobile']/(np.sqrt(2) if variant.startswith('fusion') else 1))
  if variant.endswith('geometry'):ss.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)))
  classes=z['classes'];p=softmax(np.concatenate(ss,axis=1)@z['coef'].T+z['intercept'],axis=1)
  if any(k.startswith('negative:') for k in classes):
   main=sorted({'negative' if k.startswith('negative:') else k for k in classes});collapsed=np.zeros((len(p),len(main)))
   for j,k in enumerate(classes):collapsed[:,main.index('negative' if k.startswith('negative:') else k)]+=p[:,j]
   classes=np.array(main);p=collapsed
  return classes,p,float(z['cut']),float(z['margin'])
 out={}
 for role in ('strongest','clip_geometry')+tuple(role for role in ('negative_subtypes','actual_aligned') if (HEAD/f'{role}-head.npz').exists())+(('fast_identity','fast_negative_prefilter') if (CACHE/f'{split}-fast-probs.f64').exists() else ()):
  cls,probs,cut,margin=head(role);pred=[];fast=np.fromfile(CACHE/f'{split}-fast-probs.f64',dtype='<f8').reshape(len(M),10) if role=='fast_negative_prefilter' else None
  for i,(r,m,p) in enumerate(zip(M,MR,probs)):
   order=np.argsort(p)[::-1];best=str(cls[order[0]]);p1=float(p[order[0]]);delta=p1-float(p[order[1]]);cb=cropbox(r);rejected_fast=bool(fast is not None and m['valid'] and int(fast[i].argmax())==6 and fast[i,6]>=.90);ok=best in T and p1>=cut and delta>=margin and m['valid'] and not rejected_fast;q={'index':i,'origin':r['origin'],'label':best,'score':p1,'margin':delta,'crop_box':cb,'initial_bbox':r['bbox'],'fast_negative_veto':rejected_fast,'accepted':bool(ok),'registered':bool(ok and m['registration'][best]['valid'])}
   if m['valid']:
    x,y,z,w=cb;u,v,s,t=m['box'];q['bbox']=[x+u*(z-x),y+v*(w-y),x+s*(z-x),y+t*(w-y)]
   pred.append(q)
  out[role]={}
  for strategy,scenes in strategies.items():
   count=collections.Counter();details=[]
   for scene,rec in scenes.items():
    g=ann[scene];W,H=g['width'],g['height'];targets=g['points'];rows=[dict(pred[i]) for i in rec['indices']];kept=[]
    for q in sorted([q for q in rows if q['accepted']],key=lambda q:q['score'],reverse=True):
     conflicts=[k for k in kept if k['accepted'] and sc.iou(k['bbox'],q['bbox'])>=(.5 if k['label']==q['label'] else .70)]
     if not conflicts:kept.append(q);continue
     q['accepted']=q['registered']=False
     for k in conflicts:
      if k['label']!=q['label']:k['accepted']=k['registered']=False
    eligible=[q for q in rows if q['accepted']];pairs=[]
    for i,t in enumerate(targets):
     for j,q in enumerate(eligible):
      if 'bbox' in t:
       iv=sc.iou(t['bbox'],q['bbox']);
       if iv>=.5:pairs.append((-iv,-q['score'],i,j))
      else:
       u,v=t['u']*W,t['v']*H;x0,y0,x1,y1=q['crop_box'];
       if not x0<=u<x1 or not y0<=v<y1:continue
       ix=min(159,int((u-x0)/(x1-x0)*160));iy=min(159,int((v-y0)/(y1-y0)*160));
       if not A[q['index'],iy,ix]:continue
       b=q['bbox'];d=math.hypot((u-(b[0]+b[2])/2)/max(1,b[2]-b[0]),(v-(b[1]+b[3])/2)/max(1,b[3]-b[1]));pairs.append((d,-q['score'],i,j))
    matched={};used=set()
    for _,__,i,j in sorted(pairs):
     if i not in matched and j not in used:matched[i]=eligible[j];used.add(j)
    results=[];count['images']+=1;count['fast_negative_vetoes']+=sum(q.get('fast_negative_veto',False) for q in rows);count['accepted_proposals']+=len(eligible);count['unmatched_accepted']+=len(eligible)-len(matched)
    for i,t in enumerate(targets):
     p=matched.get(i);supported=t['label']in T;correct=bool(p and p['label']==t['label']);count['supported' if supported else 'negative']+=1;count['correct']+=int(correct);count['correct_registered']+=int(correct and p['registered']);count['wrong_matched']+=int(bool(p) and not correct);count['negative_accepted']+=int(not supported and bool(p));count['supported_unknown']+=int(supported and not p);results.append({'id':t['id'],'expected':t['label'],'predicted':p['label'] if p else None,'registered':bool(p and p['registered']),'origin':p['origin'] if p else None})
    details.append({'scene':scene,'targets':results,'unmatched_accepted':len(eligible)-len(matched),'detector_ms':rec['detector_ms']})
   out[role][strategy]={'summary':dict(count,matched_precision=count['correct']/max(1,count['correct']+count['wrong_matched']),supported_recall=count['correct']/max(1,count['supported'])),'details':details};print(split,role,strategy,out[role][strategy]['summary'],flush=True)
 (R/f'{TAG}-{split}-results.json').write_text(json.dumps(out,indent=2));(R/f'{TAG}-{split}-summary.json').write_text(json.dumps({role:{k:v['summary'] for k,v in c.items()} for role,c in out.items()},indent=2))
if __name__=='__main__':
 import sys;evaluate(sys.argv[1])
