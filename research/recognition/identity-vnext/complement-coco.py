import os
"""COCO high-confidence direct proposals can only enter ensemble after own-head agreement.
Conflict / duplicate resolution occurs before any target matching."""
import importlib.util,json,pathlib,numpy as np,collections,math
from PIL import Image,ImageOps
from scipy.special import softmax
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));s=importlib.util.spec_from_file_location('base',R/'evaluate_heads.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
M=json.load(open(R/'coco-eval-meta.json'));MR=json.load(open(R/'coco-eval-mask-receipts.json'));A=np.memmap(R/'coco-eval-masks.u8',dtype=np.uint8,mode='r',shape=(len(M),160,160));X={k:np.fromfile(R/f'coco-eval-{k}.f32',dtype='<f4').reshape(len(M),n) for k,n in b.DIM.items()};dims={}
for r in M:
 if r['impath'] not in dims:dims[r['impath']]=ImageOps.exif_transpose(Image.open(r['impath'])).size
def cropbox(r):
 W,H=dims[r['impath']];x0,y0,x1,y1=r['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;return (max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)))
def load(role):
 z=np.load(R/f'{role}-head.npz');variant=str(z['variant']);ss=[]
 if variant in ('clip','clip-geometry','fusion-geometry'):ss.append(X['clip']/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant in ('mobile-geometry','fusion-geometry'):ss.append(X['mobile']/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant.endswith('geometry'):ss.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(b.DIM['geom'])))
 x=np.concatenate(ss,axis=1);return z['classes'],softmax(x@z['coef'].T+z['intercept'],axis=1),float(z['cut']),float(z['margin'])
def produce(role):
 cl,prob,cut,margin=load('strongest' if role=='direct' else role);scenes=collections.defaultdict(list)
 for r,mask,p in zip(M,MR,prob):
  i=r['index'];order=np.argsort(p)[::-1];best=str(cl[order[0]]);p1=float(p[order[0]]);m=p1-float(p[order[1]]);direct=r['original_label'];cb=cropbox(r)
  good=r['detector_score']>=.75 and mask['valid'] and (role=='direct' or (best==direct and p1>=cut and m>=margin));reg=bool(mask['valid'] and mask['registration'][direct]['valid'])
  if role!='direct':good=good and reg
  q={'index':i,'proposal_index':r['proposal_index'],'source':'coco','original_label':direct,'detector_score':r['detector_score'],'initial_bbox':r['bbox'],'crop_box':cb,'label':direct,'score':float(r['detector_score'] if role=='direct' else min(r['detector_score'],p1)),'own_label':best,'own_score':p1,'margin':m,'accepted':bool(good),'registered':bool(good and reg)}
  if mask['valid']:
   x,y,z,w=cb;u,v,s,t=mask['box'];q['refined_bbox']=[x+u*(z-x),y+v*(w-y),x+s*(z-x),y+t*(w-y)]
  scenes[r['sid']].append(q)
 return scenes
def point(q,t):
 if q.get('source')!='coco':return b.point(q,t)
 r=M[q['index']];W,H=dims[r['impath']];u=t['u']*W;v=t['v']*H;x0,y0,x1,y1=q['crop_box']
 if not x0<=u<x1 or not y0<=v<y1:return None
 ix=min(159,int((u-x0)/(x1-x0)*160));iy=min(159,int((v-y0)/(y1-y0)*160))
 if not A[q['index'],iy,ix]:return None
 box=q['refined_bbox'];return math.hypot((u-(box[0]+box[2])/2)/max(1,box[2]-box[0]),(v-(box[1]+box[3])/2)/max(1,box[3]-box[1]))
def eval_scenes(proposals,baseline=None):
 results={}
 for sid,g in b.G.items():
  if g.get('excluded') or g['dataset'] not in ('pear-diag','phone-fresh','oi-fresh'):continue
  rows=[dict(q) for q in (baseline or {}).get(sid,{}).get('proposals',[])]+[dict(q) for q in proposals.get(sid,[])]
  # Resolution uses only pre-matching proposal scores/geometry. If competing classes
  # occupy the same refined box as a direct COCO proposal, abstain on both.
  kept=[]
  for q in sorted([q for q in rows if q['accepted']],key=lambda q:q['score'],reverse=True):
   conflicts=[k for k in kept if k['accepted'] and b.iou(k['refined_bbox'],q['refined_bbox'])>= (.5 if k['label']==q['label'] else .50)]
   if not conflicts:kept.append(q);continue
   q['accepted']=False;q['registered']=False;q['reason']='duplicate-or-conflict'
   for k in conflicts:
    if k['label']!=q['label']:k['accepted']=False;k['registered']=False;k['reason']='conflicting-direct-evidence'
  targets=g['targets'];eligible=[q for q in rows if q['accepted']];pairs=[]
  for i,t in enumerate(targets):
   for j,q in enumerate(eligible):
    if 'bbox'in t:
     v=b.iou(q['refined_bbox'],t['bbox']);cost=-v if v>=.5 else None
    else:cost=point(q,t)
    if cost is not None:pairs.append((cost,-q['score'],i,j))
  hit={};used=set()
  for _,__,i,j in sorted(pairs):
   if i not in hit and j not in used:hit[i]=eligible[j];used.add(j)
  results[sid]={'dataset':g['dataset'],'scene':g['scene'],'proposals':rows,'targets':[b.result(hit.get(i),t) for i,t in enumerate(targets)],'unmatched_accepted':len(eligible)-len(hit)}
 return results
full=json.load(open(R/'evaluation-full.json'))['roles'];report={}
for role in ('direct','strongest','clip_geometry'):
 proposals=produce(role);res=eval_scenes(proposals,full[role]['scenes'] if role!='direct' else None);report[role]={'summary':{k:b.metrics([r for r in res.values() if r['dataset']==k]) for k in ['pear-diag','oi-fresh','phone-fresh']},'added_proposals':sum(q['accepted'] for s in proposals.values() for q in s),'scenes':res}
 print(role,{k:{m:v[m] for m in ['correct','wrong_accepted','negative_accepted','correct_registered','unmatched_accepted']} for k,v in report[role]['summary'].items()})
(R/'coco-complement-full.json').write_text(json.dumps(report,indent=2));(R/'coco-complement-summary.json').write_text(json.dumps({k:{'summary':v['summary'],'added_proposals':v['added_proposals']} for k,v in report.items()},indent=2))
