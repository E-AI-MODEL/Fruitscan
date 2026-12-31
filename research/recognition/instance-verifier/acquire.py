"""Reproducible new Open Images official test split, never use filenames as labels."""
import csv, collections, hashlib, io, json, pathlib, urllib.request, zipfile, concurrent.futures as cf
from PIL import Image,ImageOps
import numpy as np
R=pathlib.Path(__file__).parent
from official_labels import selected
M=selected(['apple','banana','orange','carrot'])
negative=selected(['cucumber','lemon','pear','pumpkin'])
meta={x['ImageID']:x for x in csv.DictReader(open(R/'images.csv')) if x['License'].startswith('https://creativecommons.org/licenses/by/2.0')}
rows=collections.defaultdict(list)
for r in csv.DictReader(open(R/'annotations.csv')):
 if r['LabelName'] in M|negative and r['ImageID'] in meta:rows[r['ImageID']].append(r)
ordered=sorted(rows,key=lambda x:hashlib.sha256(('EAI-instance-verifier-test-20261229-v1:'+x).encode()).hexdigest())
prior=json.load(open(R.parent.parent/'instance-study'/'plan.json'))+json.load(open(R.parent/'prospective'/'plan.json'))+json.load(open(R.parent/'train-plan.json'));used={r['id'] for r in prior};authors={r['metadata']['AuthorProfileURL'] for r in prior};plan=[]
for group in ('prospective',):
 for m in M:
  for mode,n in [('multi',5),('single',3)]:
   chosen=0
   for id in ordered:
    if id in used or meta[id]['AuthorProfileURL'] in authors:continue
    a=[r for r in rows[id] if r['LabelName'] in M]
    if not any(r['LabelName']==m for r in a) or (len(a)>1)!=(mode=='multi'):continue
    if len(a)>10:continue
    if not any((float(r['BoxXMax'])-float(r['BoxXMin']))*(float(r['BoxYMax'])-float(r['BoxYMin']))>.02 for r in a):continue
    plan.append(dict(id=id,split=group,mode=mode,metadata={k:meta[id][k] for k in ('OriginalLandingURL','License','Author','AuthorProfileURL','Rotation')},annotations=[dict(r,kind=(M|negative)[r['LabelName']]) for r in rows[id]]));used.add(id);authors.add(meta[id]['AuthorProfileURL']);chosen+=1
    if chosen==n:break
 for id in ordered:
  if id in used or meta[id]['AuthorProfileURL'] in authors or any(r['LabelName'] in M for r in rows[id]):continue
  if len([r for r in plan if r['split']==group and r['mode']=='negative'])>=8:break
  plan.append(dict(id=id,split=group,mode='negative',metadata={k:meta[id][k] for k in ('OriginalLandingURL','License','Author','AuthorProfileURL','Rotation')},annotations=[dict(r,kind=negative[r['LabelName']]) for r in rows[id]]));used.add(id);authors.add(meta[id]['AuthorProfileURL'])
(R/'plan.json').write_text(json.dumps(plan,indent=2));print('plan',len(plan),collections.Counter((p['split'],p['mode']) for p in plan),flush=True)
def get(url,limit):
 with urllib.request.urlopen(url,timeout=60) as f:b=f.read(limit+1)
 if len(b)>limit:raise ValueError('limit')
 return b
def arc(c):
 p=R/f'test-masks-{c}.zip'
 if not p.exists():p.write_bytes(get(f'https://storage.googleapis.com/openimages/v5/test-masks/test-masks-{c}.zip',25_000_000))
 return {'prefix':c,'size':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
with cf.ThreadPoolExecutor(5) as pool:
 receipts=list(pool.map(arc,sorted(set(p['id'][0] for p in plan))))
(R/'archives.json').write_text(json.dumps(receipts,indent=2))
def fetch(p):
 id=p['id'];d=R/'source'/id;d.mkdir(parents=True,exist_ok=True)
 try:
  b=get(f'https://open-images-dataset.s3.amazonaws.com/test/{id}.jpg',6_000_000);im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB');W,H=im.size
  (d/'original.jpg').write_bytes(b);im.thumbnail((768,768),Image.Resampling.LANCZOS);im.save(d/'input.jpg',quality=94)
  good=[];bad=[]
  with zipfile.ZipFile(R/f'test-masks-{id[0]}.zip') as z:
   for a in p['annotations']:
    n=a['MaskPath'];v=z.read(n);m=np.asarray(Image.open(io.BytesIO(v)).convert('L'))>0;h,w=m.shape;ys,xs=np.where(m);reason=None
    if not len(xs):reason='empty'
    elif abs((w/h)/(W/H)-1)>.05:reason='aspect_mismatch'
    else:
     x0,y0,x1,y1=xs.min()/w,ys.min()/h,(xs.max()+1)/w,(ys.max()+1)/h;bx0,by0,bx1,by1=map(float,(a['BoxXMin'],a['BoxYMin'],a['BoxXMax'],a['BoxYMax']));inter=max(0,min(x1,bx1)-max(x0,bx0))*max(0,min(y1,by1)-max(y0,by0));iou=inter/max((x1-x0)*(y1-y0)+(bx1-bx0)*(by1-by0)-inter,1e-10)
     if iou<.20:reason='mask_box_mismatch'
     elif m.mean()<.001:reason='tiny_mask'
    if reason:bad.append({'mask':n,'reason':reason});continue
    (d/n).write_bytes(v);good.append(dict(a,sha256=hashlib.sha256(v).hexdigest(),bytes=len(v),box_iou=round(float(iou),4),area_fraction=round(float(m.mean()),6)))
  return dict(p,status='ok' if good else 'no_valid_mask',original_sha256=hashlib.sha256(b).hexdigest(),input_size=im.size,annotations=good,excluded=bad)
 except Exception as e:return dict(p,status='failed',error=str(e))
with cf.ThreadPoolExecutor(5) as pool:
 rs=[]
 for x in pool.map(fetch,plan):rs.append(x);print(x['id'],x['split'],x['mode'],x['status'],len(x.get('annotations',[])),flush=True)
(R/'receipts.json').write_text(json.dumps(rs,indent=2))
