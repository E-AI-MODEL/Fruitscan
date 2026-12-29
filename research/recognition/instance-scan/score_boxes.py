import json,sys,numpy as np
suffix=sys.argv[1] if len(sys.argv)>1 else ''
from scipy.optimize import linear_sum_assignment
R=json.load(open('receipts.json'));gt={r['id']:r['labels'] for r in R}
def iou(a,b):
 x=max(0,min(a[2],b[2])-max(a[0],b[0]));y=max(0,min(a[3],b[3])-max(a[1],b[1]));h=x*y
 return h/max(1e-10,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
def score(r,ps,key):
 g=gt[r['id']];ps=[p for p in ps if key=='detector' or p['registered']]
 a=np.zeros((len(g),len(ps)));raw=a.copy()
 for j,p in enumerate(ps):
  if key=='detector':x,y,w,h=p['bbox'];b=[x/r['width'],y/r['height'],(x+w)/r['width'],(y+h)/r['height']]
  else:
   if not p['polygon']:continue
   v=np.array(p['polygon']);b=[*v.min(0),*v.max(0)]
  for i,q in enumerate(g):
   raw[i,j]=iou(b,q['box']);a[i,j]=raw[i,j] if q['kind']==p['class'] else 0
 ri,ci=linear_sum_assignment(-(a>=.5).astype(float)-a*.001) if a.size else ([],[])
 matched={int(j) for i,j in zip(ri,ci) if a[i,j]>=.5}
 wrong=[j for j,p in enumerate(ps) if j not in matched and any(q['kind']!=p['class'] and raw[i,j]>=.35 for i,q in enumerate(g))]
 return {'targets':len(g),'predicted':len(ps),'correct':len(matched),'unmatched':len(ps)-len(matched),'wrong_class_overlap':len(wrong)}
rows=[]
for r in json.load(open('whole-produce'+suffix+'-predictions.json'))['results']:
 for v,p in [('baseline',r['primary']),('instance',r['candidate']['combined'])]:
  rows.append({'id':r['id'],'mode':r['mode'],'variant':v,'detector':score(r,p,'detector'),'registered_bbox':score(r,p,'registered'),'ms':r['baseMs']+(r['tileMs'] if v=='instance' else 0)})
s={}
for v in ['baseline','instance']:
 a=[r for r in rows if r['variant']==v];s[v]={k:{m:sum(r[k][m] for r in a) for m in ['targets','predicted','correct','unmatched','wrong_class_overlap']} for k in ['detector','registered_bbox']};s[v]['median_ms']=round(float(np.median([r['ms'] for r in a])),2)
 print(v,s[v])
open('whole-produce'+suffix+'-score.json','w').write(json.dumps({'method':'Named bbox IoU >=.5 for detector or enclosing box of registered polygon, not an actual mask/overlay IoU. Whole produce photo source, cannot establish independent physical specimens across photos.', 'summary':s,'rows':rows},indent=2))
