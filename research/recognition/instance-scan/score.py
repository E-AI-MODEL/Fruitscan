import json,pathlib,sys,collections
from PIL import Image,ImageDraw
import numpy as np
from scipy.optimize import linear_sum_assignment
R=pathlib.Path(__file__).parent
kind={'apple','banana','orange','carrot'}
split=sys.argv[1];suffix=sys.argv[2] if len(sys.argv)>2 else ''
src={p['id']:p for p in json.load(open(R/'receipts.json'))}
results=json.load(open(R/(split+suffix+'-predictions.json')))['results']
N=320
def mask(i,a):
 return np.asarray(Image.open(R/'source'/i/a['MaskPath']).convert('L').resize((N,N),Image.Resampling.NEAREST))>0
def poly(p):
 im=Image.new('1',(N,N));q=p.get('polygon')
 if q:ImageDraw.Draw(im).polygon([(x*N,y*N) for x,y in q],fill=1)
 return np.asarray(im)>0
def boxmask(b,w,h):
 im=Image.new('1',(N,N));x,y,bw,bh=b;ImageDraw.Draw(im).rectangle((x/w*N,y/h*N,(x+bw)/w*N,(y+bh)/h*N),fill=1)
 return np.asarray(im)>0
def iou(a,b):return float((a&b).sum()/max(1,(a|b).sum()))
def score(pred,truth,gt,key,w,h):
 ps=[p for p in pred if key=='box' or p['registered']]
 arr=np.zeros((len(gt),len(ps)))
 raw=arr.copy()
 for j,p in enumerate(ps):
  z=boxmask(p['bbox'],w,h) if key=='box' else poly(p)
  for i,q in enumerate(gt):
   v=iou(z,truth[i]);raw[i,j]=v
   if q['kind']==p['class'] and q['kind'] in kind:arr[i,j]=v
 # Optimize number of matches above threshold first, overlap second.
 ri,ci=linear_sum_assignment(-(arr>=.5).astype(float)-arr*.001) if arr.size else ([],[])
 assigned=[(i,j,arr[i,j]) for i,j in zip(ri,ci) if arr[i,j]>=.5]
 matched={j for i,j,v in assigned}
 tmatched={i for i,j,v in assigned}
 bad=[j for j,p in enumerate(ps) if j not in matched and any(q['kind']!=p['class'] and raw[i,j]>=.35 for i,q in enumerate(gt))]
 duplicates=[j for j,p in enumerate(ps) if j not in matched and any(q['kind']==p['class'] and raw[i,j]>=.5 for i,q in enumerate(gt) if i in tmatched)]
 return {'pred':len(ps),'gt':sum(a['kind'] in kind for a in gt),'correct':len(assigned),'unmatched':len(ps)-len(assigned),'wrong_class_mask_overlap':len(bad),'duplicate':len(duplicates),'iou_all':sum(v for i,j,v in assigned),'matched':[{'gt':gt[i]['kind'],'iou':round(float(v),5),'prediction':int(j)} for i,j,v in assigned]}
out=[]
for r in results:
 gt=src[r['id']]['annotations'];truth=[mask(r['id'],a) for a in gt]
 for name,p in [('baseline',r['primary']),('instance',r['candidate']['combined'])]:
  out.append({'id':r['id'],'mode':r['mode'],'variant':name,'box':score(p,truth,gt,'box',r['width'],r['height']),'overlay':score(p,truth,gt,'overlay',r['width'],r['height']),'ms':r['baseMs']+(r['tileMs'] if name=='instance' else 0)})
s={}
for variant in ['baseline','instance']:
 a=[r for r in out if r['variant']==variant]
 s[variant]={key:{m:sum(r[key][m] for r in a) for m in ['pred','gt','correct','unmatched','wrong_class_mask_overlap','duplicate','iou_all']} for key in ['box','overlay']}
 s[variant]['median_ms']=round(float(np.median([r['ms'] for r in a])),2)
 s[variant]['p95_ms']=round(float(np.percentile([r['ms'] for r in a],95)),2)
 s[variant]['negative_overlay_count']=sum(r['overlay']['pred'] for r in a if r['mode']=='negative')
 print(variant,json.dumps(s[variant]))
(R/(split+suffix+'-score.json')).write_text(json.dumps({'split':split,'summary':s,'rows':out},indent=2))
