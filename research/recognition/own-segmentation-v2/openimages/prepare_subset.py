import csv,collections,hashlib,io,json,pathlib,urllib.request,zipfile,concurrent.futures as cf
from PIL import Image,ImageOps
import numpy as np
R=pathlib.Path('.');out=R/'selected';out.mkdir(exist_ok=True)
MIDS={'/m/014j1m':'apple','/m/09qck':'banana','/m/0cyhj_':'orange','/m/061_f':'pear','/m/09k_b':'lemon','/m/0fj52s':'carrot','/m/0jg57':'longpepper','/m/05zsy':'pumpkin','/m/015x4r':'negative','/m/05vtc':'negative','/m/07j87':'negative'}
meta={x['ImageID']:x for x in csv.DictReader(open(R/'validation-images-with-rotation.csv')) if x['License'].startswith('https://creativecommons.org/licenses/by/2.0')};rows=collections.defaultdict(list);bycls=collections.defaultdict(set)
for v in csv.DictReader(open(R/'validation-annotations-object-segmentation.csv')):
 if v['LabelName'] in MIDS and v['ImageID'] in meta:
  rows[v['ImageID']].append(v);bycls[MIDS[v['LabelName']]].add(v['ImageID'])
# Deterministic image-ID partition: no specimen/scene grouping beyond image ID available.
# Allocate all small-class images, limit large classes to 20 train / 6 heldout.
def order(x):return hashlib.sha256(('EAI-openimages-v1:'+x).encode()).hexdigest()
part={};
for cl,ids in bycls.items():
 ids=sorted(ids,key=order); nt=max(1,min(6,round(len(ids)*.22))); held=ids[:nt]
 for x in held:part[x]='holdout'
# Heldout wins on cross-class images, never leaks into training.
for cl,ids in bycls.items():
 candidates=[x for x in sorted(ids,key=order) if x not in part or part[x]=='train']
 for x in candidates[:20 if cl!='negative' else 24]:part.setdefault(x,'train')
plan=[]
for img,split in sorted(part.items()):
 md=meta[img];plan.append({'image_id':img,'split':split,'metadata':{k:md[k] for k in ('OriginalLandingURL','License','Author','AuthorProfileURL','Rotation')},'url':f'https://open-images-dataset.s3.amazonaws.com/validation/{img}.jpg','annotations':[dict(x,class_name=MIDS[x['LabelName']]) for x in rows[img]]})
(R/'subset-plan.json').write_text(json.dumps(plan,indent=2));print('plan',len(plan),collections.Counter(x['split'] for x in plan),flush=True)
# Validated raw image plus exact source masks. Store bounded original downloads locally; no public images committed.
def fetch(rec):
 img=rec['image_id'];d=out/img;d.mkdir(exist_ok=True);p=d/'image.jpg';rsp=dict(rec)
 try:
  with urllib.request.urlopen(rec['url'],timeout=20) as res:b=res.read(6000001)
  assert len(b)<=6000000;im=Image.open(io.BytesIO(b));im.verify();p.write_bytes(b);rsp['image_sha256']=hashlib.sha256(b).hexdigest();rsp['image_bytes']=len(b)
  zip_path=R/f'validation-masks-{img[0]}.zip';oks=[]
  with zipfile.ZipFile(zip_path) as z:
   for a in rec['annotations']:
    n=a['MaskPath'];v=z.read(n);m=Image.open(io.BytesIO(v));m.verify();(d/n).write_bytes(v);oks.append(dict(a,sha256=hashlib.sha256(v).hexdigest(),bytes=len(v)))
  rsp['annotations']=oks;rsp['status']='ok'
 except Exception as e:rsp['status']='failed';rsp['error']=str(e)
 return rsp
with cf.ThreadPoolExecutor(6) as pool:
 rs=[]
 for r in pool.map(fetch,plan):rs.append(r);print(r['image_id'],r['split'],r['status'],r.get('error',''),flush=True)
(R/'subset-receipt.json').write_text(json.dumps(rs,indent=2));print('done',collections.Counter((x['split'],x['status']) for x in rs),flush=True)
