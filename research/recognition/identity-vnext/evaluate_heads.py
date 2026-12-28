"""Frozen classification candidates. Sparse points, box annotations and oracle crops remain separate."""
import os
for k in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS'):os.environ[k]='2'
import pathlib,json,collections,numpy as np,math,hashlib
from PIL import Image,ImageOps
from scipy.special import softmax
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));B=pathlib.Path(os.environ.get('EAI_PRIOR_IDENTITY','/tmp/eai-recognition-broad'));M=json.load(open(R/'eval-meta.json'));G=json.load(open(R/'eval-ground-truth.json'));MR=json.load(open(R/'eval-mask-receipts.json'));MASK=np.memmap(R/'eval-masks.u8',dtype=np.uint8,mode='r',shape=(len(M),160,160));DIM={'clip':512,'mobile':1280,'geom':39};X={k:np.fromfile(R/f'eval-{k}.f32',dtype='<f4').reshape(len(M),n) for k,n in DIM.items()};TARGET={'apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin'}
assert len(M)==len(MR) and all(r['index']==i==MR[i]['index'] for i,r in enumerate(M))
def load(role):
 if role=='previous':
  z=np.load(B/'calibrated-head.npz');return z['classes'],softmax(X['clip']@z['coef'].T+z['intercept'],axis=1),.30,.05
 z=np.load(R/f'{role}-head.npz');variant=str(z['variant']);ss=[]
 if variant in ('clip','clip-geometry','fusion-geometry'):ss.append(X['clip']/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant in ('mobile-geometry','fusion-geometry'):ss.append(X['mobile']/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant.endswith('geometry'):ss.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(DIM['geom'])))
 x=np.concatenate(ss,axis=1);return z['classes'],softmax(x@z['coef'].T+z['intercept'],axis=1),float(z['cut']),float(z['margin'])
dims={}
for r in M:
 if r['impath'] not in dims:
  im=ImageOps.exif_transpose(Image.open(r['impath']));dims[r['impath']]=im.size
def cropbox(r):
 W,H=dims[r['impath']];x0,y0,x1,y1=r['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;return (max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)))
def iou(a,b):
 z=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return z/max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-z)
def point(q,t):
 r=M[q['index']];W,H=dims[r['impath']];u=t['u']*W;v=t['v']*H;x0,y0,x1,y1=q['crop_box'];
 if not x0<=u<x1 or not y0<=v<y1:return None
 ix=min(159,int((u-x0)/(x1-x0)*160));iy=min(159,int((v-y0)/(y1-y0)*160));
 if not MASK[q['index'],iy,ix]:return None
 b=q['refined_bbox'];return math.hypot((u-(b[0]+b[2])/2)/max(1,b[2]-b[0]),(v-(b[1]+b[3])/2)/max(1,b[3]-b[1]))
def result(p,t):
 label=t['label'];return {'id':t['id'],'expected':label,'subtype':t.get('subtype'),'supported':label in TARGET,'predicted':p['label'] if p else None,'accepted':bool(p),'correct':bool(p and p['label']==label),'registered':bool(p and p['registered']),'index':p['index'] if p else None,'score':p['score'] if p else None}
def eval_role(role):
 cl,prob,cut,margin=load(role);results={}; scenes=collections.defaultdict(list)
 for r,mask,p in zip(M,MR,prob):
  i=r['index'];order=np.argsort(p)[::-1];best=str(cl[order[0]]);p1=float(p[order[0]]);m=p1-float(p[order[1]]);accept=best in TARGET and p1>=cut and m>=margin;cb=cropbox(r);row={'index':i,'proposal_index':r['proposal_index'],'original_label':r['original_label'],'detector_score':r['detector_score'],'initial_bbox':r['bbox'],'crop_box':cb,'label':best,'score':p1,'margin':m,'top3':[[str(cl[j]),float(p[j])] for j in order[:3]],'raw_accepted':bool(accept),'accepted':bool(accept and mask['valid']),'registered':bool(accept and mask['valid'] and mask['registration'][best]['valid']) if best in TARGET else False,'reason':None}
  if mask['valid']:
   x,y,z,w=cb;u,v,s,t=mask['box'];row['refined_bbox']=[x+u*(z-x),y+v*(w-y),x+s*(z-x),y+t*(w-y)];row['coverage']=mask['coverage']
  if not accept:row['reason']='identity-uncertain'
  elif not mask['valid']:row['reason']='uncertain foreground'
  scenes[r['sid']].append(row)
 # Include images with no proposals and separate oracle position from full-frame.
 for sid,g in G.items():
  if g.get('excluded'):continue
  rr=scenes.get(sid,[]);oracle=g['dataset'].startswith('oi-oracle')
  if not oracle:
   kept=[]
   for q in sorted([q for q in rr if q['accepted']],key=lambda q:q['score'],reverse=True):
    conflicts=[k for k in kept if k['accepted'] and iou(k['refined_bbox'],q['refined_bbox'])>= (.5 if k['label']==q['label'] else .70)]
    if not conflicts:kept.append(q);continue
    q['accepted']=False;q['registered']=False;q['reason']='duplicate' if all(k['label']==q['label'] for k in conflicts) else 'conflicting-overlap'
    if q['reason']=='conflicting-overlap':
     for k in conflicts:
      if k['label']!=q['label']:k['accepted']=False;k['registered']=False;k['reason']='conflicting-overlap'
  targets=g['targets'];eligible=[q for q in rr if q['accepted']];matches={};pairs=[]
  if oracle:
   assert len(rr)==len(targets);matches={i:q for i,q in enumerate(rr) if q['accepted']}
  elif g['dataset'] in ('phone-fresh','market-diag'):
   for ti,t in enumerate(targets):
    for q in eligible:
     d=point(q,t)
     if d is not None:pairs.append((d,-q['score'],ti,q))
  else:
   for ti,t in enumerate(targets):
    for q in eligible:
     v=iou(q['refined_bbox'],t['bbox'])
     if v>=.5:pairs.append((-v,-q['score'],ti,q))
  if not oracle:
   used=set()
   for _,__,i,q in sorted(pairs,key=lambda x:(x[0],x[1],x[2],x[3]['index'])):
    if i not in matches and q['index'] not in used:matches[i]=q;used.add(q['index'])
  pts=[result(matches.get(i),t) for i,t in enumerate(targets)]
  results[sid]={'dataset':g['dataset'],'scene':g['scene'],'proposals':rr,'targets':pts,'unmatched_accepted':sum(q['accepted'] for q in rr)-len(matches)}
 return results
def metrics(rows):
 targets=[t for r in rows for t in r['targets']];positive=[t for t in targets if t['supported']];negative=[t for t in targets if not t['supported']];known=[t for t in targets if t['accepted']];correct=[t for t in known if t['correct']];per={}
 for k in sorted(set(t['expected'] for t in targets)):
  s=[t for t in targets if t['expected']==k];per[k]={'n':len(s),'correct':sum(t['correct'] for t in s),'wrong':sum(t['accepted'] and not t['correct'] for t in s),'unknown':sum(not t['accepted'] for t in s),'registered_correct':sum(t['registered'] and t['correct'] for t in s)}
 return {'images_or_groups':len(rows),'supported_targets':len(positive),'negative_targets':len(negative),'correct':len(correct),'wrong_accepted':sum(t['accepted'] and not t['correct'] for t in targets),'positive_unknown':sum(not t['accepted'] for t in positive),'negative_accepted':sum(t['accepted'] for t in negative),'correct_registered':sum(t['registered'] and t['correct'] for t in targets),'matched_precision':len(correct)/max(1,len(known)),'target_recall':len(correct)/max(1,len(positive)),'unmatched_accepted':sum(r['unmatched_accepted'] for r in rows),'scene_correct':sum(any(t['correct'] for t in r['targets']) for r in rows),'class':per}
if __name__=='__main__':
 out={'scope':'previous, strongest and lightweight frozen heads evaluated on same actual new D-FINE proposals; sparse points and full annotated boxes separately, unmatched proposals not labelled false except single-object PEAR diagnostics','roles':{}}
 for role in ['previous','strongest','clip_geometry','lightweight']:
  rr=eval_role(role);ds={k:metrics([r for r in rr.values() if r['dataset']==k]) for k in sorted(set(r['dataset'] for r in rr.values()))};out['roles'][role]={'summary':ds,'scenes':rr};print(role,{k:{f:v[f] for f in ('supported_targets','negative_targets','correct','wrong_accepted','negative_accepted','correct_registered','unmatched_accepted')} for k,v in ds.items()},flush=True)
 (R/'evaluation-full.json').write_text(json.dumps(out,indent=2));(R/'evaluation-summary.json').write_text(json.dumps({'scope':out['scope'],'roles':{k:v['summary'] for k,v in out['roles'].items()}},indent=2))
