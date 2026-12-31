import json,pathlib,numpy as np,collections
from PIL import Image
from scipy.optimize import linear_sum_assignment
R=pathlib.Path('.')
rows={p['id']:p for p in json.load(open('receipts.json')) if p['status']=='ok'}
audit={p['id']:p for p in json.load(open('independence-audit.json'))['rows']}
strata={p['id']:p['stratum'] for p in json.load(open('pre-inference-strata.json'))['rows']}
target={'apple','banana','orange','carrot'}
def iou(a,b):
 x=max(0,min(a[2],b[2])-max(a[0],b[0]));y=max(0,min(a[3],b[3])-max(a[1],b[1]));h=x*y
 return h/max(1e-10,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
out={}
for name in ['old','joint']:
 data=json.load(open(name+'-votes-proposals.json'))['rows'];detail=[]
 for r in data:
  gt=[]
  for a in rows[r['id']]['annotations']:
   m=Image.open(R/'source'/r['id']/a['MaskPath']).convert('L');b=m.getbbox();gt.append((a['kind'],[b[0]/m.width*r['width'],b[1]/m.height*r['height'],b[2]/m.width*r['width'],b[3]/m.height*r['height']]))
  g=[x for x in gt if x[0] in target];p=r['proposals'];z=np.array([[iou(a[1],b['bbox']) for b in p] for a in g],np.float64).reshape(len(g),len(p))
  ri,ci=linear_sum_assignment(-(z>=.5).astype(float)-z*.001) if z.size else ([],[])
  matches=[(int(i),int(j)) for i,j in zip(ri,ci) if z[i,j]>=.5];unmatched=set(range(len(p)))-{j for i,j in matches};neg=sum(any(k not in target and iou(b,p[j]['bbox'])>=.5 for k,b in gt) for j in unmatched)
  named=sum(bool(p[j].get('evidence') and p[j]['evidence']['kind']==g[i][0]) for i,j in matches)
  detail.append({'id':r['id'],'stratum':strata[r['id']],'independent':audit[r['id']]['independent_candidate'],'targets':len(g),'matched':len(matches),'proposals':len(p),'matched_name_correct':named,'other_annotated_overlap':int(neg),'median_compute_ms':r['ms']+r['decodeMs']+r.get('semanticMs',0)})
 summary={}
 for subset in ['all','independent','whole-visible','cut-prepared-or-shaped']:
  a=[r for r in detail if subset=='all' or (r['independent'] and (subset=='independent' or r['stratum']==subset))]
  summary[subset]={k:sum(r[k] for r in a) for k in ['targets','matched','proposals','matched_name_correct','other_annotated_overlap']};summary[subset]['median_compute_ms']=float(np.median([r['median_compute_ms'] for r in a]))
 out[name]={'summary':summary,'detail':detail}
print(json.dumps({k:v['summary'] for k,v in out.items()},indent=2));(R/'proposal-score.json').write_text(json.dumps(out,indent=2))
