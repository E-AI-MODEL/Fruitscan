import os
"""Frozen classification for fixed tiling on the same crowded phone scenes (development diagnostic)."""
import importlib.util,json,pathlib,numpy as np,math,collections
from PIL import Image,ImageOps
from scipy.special import softmax
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));s=importlib.util.spec_from_file_location('base',R/'evaluate_heads.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
M=json.load(open(R/'tile-eval-meta.json'));MR=json.load(open(R/'tile-eval-mask-receipts.json'));A=np.memmap(R/'tile-eval-masks.u8',dtype=np.uint8,mode='r',shape=(len(M),160,160));X={k:np.fromfile(R/f'tile-eval-{k}.f32',dtype='<f4').reshape(len(M),n) for k,n in b.DIM.items()};dims={}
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
 cl,prob,cut,margin=load(role);scenes=collections.defaultdict(list)
 for r,mask,p in zip(M,MR,prob):
  i=r['index'];order=np.argsort(p)[::-1];best=str(cl[order[0]]);p1=float(p[order[0]]);m=p1-float(p[order[1]]);cb=cropbox(r);good=best in b.TARGET and p1>=cut and m>=margin and mask['valid'];reg=bool(mask['valid'] and best in b.TARGET and mask['registration'][best]['valid'])
  q={'index':i,'proposal_index':r['proposal_index'],'source':'tile','original_label':r['original_label'],'detector_score':r['detector_score'],'initial_bbox':r['bbox'],'crop_box':cb,'label':best,'score':p1,'margin':m,'accepted':bool(good),'registered':bool(good and reg)}
  if mask['valid']:
   x,y,z,w=cb;u,v,s,t=mask['box'];q['refined_bbox']=[x+u*(z-x),y+v*(w-y),x+s*(z-x),y+t*(w-y)]
  scenes[r['sid']].append(q)
 return scenes
def point(q,t):
 if q.get('source')!='tile':return b.point(q,t)
 r=M[q['index']];W,H=dims[r['impath']];u=t['u']*W;v=t['v']*H;x0,y0,x1,y1=q['crop_box']
 if not x0<=u<x1 or not y0<=v<y1:return None
 ix=min(159,int((u-x0)/(x1-x0)*160));iy=min(159,int((v-y0)/(y1-y0)*160))
 if not A[q['index'],iy,ix]:return None
 box=q['refined_bbox'];return math.hypot((u-(box[0]+box[2])/2)/max(1,box[2]-box[0]),(v-(box[1]+box[3])/2)/max(1,box[3]-box[1]))
def eval_scenes(proposals,baseline):
 results={}
 for sid,g in b.G.items():
  if g.get('excluded') or g['dataset']!='phone-fresh':continue
  rows=[dict(q) for q in baseline.get(sid,{}).get('proposals',[])]+[dict(q) for q in proposals.get(sid,[])]
  kept=[]
  for q in sorted([q for q in rows if q['accepted']],key=lambda q:q['score'],reverse=True):
   conflicts=[k for k in kept if k['accepted'] and b.iou(k['refined_bbox'],q['refined_bbox'])>= (.5 if k['label']==q['label'] else .70)]
   if not conflicts:kept.append(q);continue
   q['accepted']=False;q['registered']=False;q['reason']='duplicate-or-conflict'
   for k in conflicts:
    if k['label']!=q['label']:k['accepted']=False;k['registered']=False;k['reason']='conflicting-tile-evidence'
  targets=g['targets'];eligible=[q for q in rows if q['accepted']];pairs=[]
  for i,t in enumerate(targets):
   for j,q in enumerate(eligible):
    cost=point(q,t)
    if cost is not None:pairs.append((cost,-q['score'],i,j))
  hit={};used=set()
  for _,__,i,j in sorted(pairs):
   if i not in hit and j not in used:hit[i]=eligible[j];used.add(j)
  results[sid]={'dataset':g['dataset'],'scene':g['scene'],'proposals':rows,'targets':[b.result(hit.get(i),t) for i,t in enumerate(targets)],'unmatched_accepted':len(eligible)-len(hit)}
 return results
full=json.load(open(R/'evaluation-full.json'))['roles'];report={}
for role in ('strongest','clip_geometry'):
 proposals=produce(role);res=eval_scenes(proposals,full[role]['scenes']);report[role]={'summary':b.metrics(list(res.values())),'added_proposals':sum(q['accepted'] for s in proposals.values() for q in s),'scenes':res};print(role,{k:report[role]['summary'][k] for k in ['correct','wrong_accepted','negative_accepted','correct_registered','unmatched_accepted']})
(R/'tile-evaluation-full.json').write_text(json.dumps(report,indent=2));(R/'tile-evaluation-summary.json').write_text(json.dumps({k:{'summary':v['summary'],'added_proposals':v['added_proposals']} for k,v in report.items()},indent=2))
