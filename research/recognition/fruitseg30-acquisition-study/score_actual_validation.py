"""One-to-one actual proposal/registered foreground bounding-box matching on frozen source."""
import pathlib,json,collections,numpy as np,statistics,io,pyarrow.parquet as pq
from PIL import Image
from scipy.special import softmax
R=pathlib.Path('/tmp/eai-fruitseg-vnext');C=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext/actual');M=json.load(open(C/'source-meta.json'));MR=json.load(open(C/'source-mask-receipts.json'));X={k:np.fromfile(C/f'source-{k}.f32',dtype='<f4').reshape(len(M),d) for k,d in [('clip',512),('mobile',1280),('geom',39)]};I=json.load(open(C/'source-strategy-index.json'));T={x['id']:x for x in json.load(open(C/'truth.json'))};assert set(I)==set(T)
source=pq.read_table("/tmp/eai-light-cache/source-qualification/fruitseg30.parquet",columns=["mask"]).to_pylist();MASK=np.memmap(C/"source-masks.u8",dtype=np.uint8,mode="r",shape=(len(M),160,160))
def iou(a,b):
 h=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return h/max(.001,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
report={}
for key in ('previous_actual_aligned','new_actual_aligned'):
 z=np.load(R/'heads'/f'{key}-head.npz');v=str(z['variant']);s=[X['clip']/(np.sqrt(2) if v=='fusion-geometry' else 1)]
 if v=='fusion-geometry':s.append(X['mobile']/np.sqrt(2))
 s.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)));P=softmax(np.concatenate(s,axis=1)@z['coef'].T+z['intercept'],axis=1);rows=[]
 for sid,rec in I.items():
  g=T[sid];pred=[];cost=rec['detector_ms'];raw_fit=False
  for i in rec['indices']:
   r,mask,p=M[i],MR[i],P[i];assert r['index']==mask['index']==i;raw_fit|=iou(r['bbox'],g['bbox'])>=.5;cost+=mask['ms']+mask.get('registrationMs',0)+mask.get('clipMs',0)+(mask.get('mobileMs',0) if v=='fusion-geometry' else 0)
   if not mask['valid']:continue
   order=np.argsort(p)[::-1];best=str(z['classes'][order[0]]);p1=float(p[order[0]]);margin=p1-float(p[order[1]]);ok=best!='negative' and p1>=float(z['cut']) and margin>=float(z['margin']);x,y,a,b=r['crop_box'];u,w,d,e=mask['box'];box=[x+u*(a-x),y+w*(b-y),x+d*(a-x),y+e*(b-y)];pred.append(dict(index=i,label=best,score=p1,margin=margin,box=box,accepted=ok,registered=bool(ok and mask['registration'][best]['valid'])))
  kept=[]
  for p in sorted([q for q in pred if q['accepted']],key=lambda q:q['score'],reverse=True):
   conflicts=[q for q in kept if q['accepted'] and iou(q['box'],p['box'])>=(.5 if q['label']==p['label'] else .7)]
   if not conflicts:kept.append(p);continue
   p['accepted']=p['registered']=False
   for q in conflicts:
    if q['label']!=p['label']:q['accepted']=q['registered']=False
  eligible=[x for x in kept if x['accepted']];matches=[(iou(x['box'],g['bbox']),x) for x in eligible if iou(x['box'],g['bbox'])>=.5];match=max(matches,key=lambda t:(t[0],t[1]['score']))[1] if matches else None;correct=bool(match and match['label']==g['label']);mask_iou=None
  if match:
   gt=np.asarray(Image.open(io.BytesIO(source[g['source_index']]['mask']['bytes'])).convert('L'))>0;predicted=np.zeros(gt.shape,bool);x,y,a,b=M[match['index']]['crop_box'];predicted[y:b,x:a]=np.asarray(Image.fromarray(MASK[match['index']]).resize((a-x,b-y),Image.Resampling.NEAREST))>0;mask_iou=float((gt&predicted).sum()/max(1,(gt|predicted).sum()))
  rows.append(dict(source_index=g['source_index'],source_class=g['source_class'],truth=g['label'],raw_box_coverage=bool(raw_fit),match=match,mask_iou=mask_iou,correct=correct,registered=bool(correct and match['registered']),wrong_match=bool(match and not correct),unmatched_accepted=len(eligible)-int(bool(match)),measured_component_ms=cost))
 def counts(a):
  return {'images':len(a),'raw_box_coverage':sum(x['raw_box_coverage'] for x in a),'correct':sum(x['correct'] for x in a),'registered':sum(x['registered'] for x in a),'wrong_matched':sum(x['wrong_match'] for x in a),'unmatched_accepted':sum(x['unmatched_accepted'] for x in a),'mean_matched_correct_mask_iou':float(np.mean([x['mask_iou'] for x in a if x['correct']])) if any(x['correct'] for x in a) else None,'median_component_ms':statistics.median(x['measured_component_ms'] for x in a)}
 report[key]={'all':counts(rows),'groups':{c:counts([x for x in rows if x['source_class']==c]) for c in sorted({x['source_class'] for x in rows})},'rows':rows};print(key,report[key]['all'],report[key]['groups'])
(R/'new-actual-validation-results.json').write_text(json.dumps(report,indent=2))
