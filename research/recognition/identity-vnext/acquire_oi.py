import os
"""Bounded new Open Images validation subset; isolate image-ID train and holdout."""
import csv,collections,hashlib,io,json,pathlib,urllib.request,zipfile,concurrent.futures as cf
from PIL import Image,ImageOps
import numpy as np
S=pathlib.Path('/tmp/eai-ownseg/openimages');R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));out=R/'oi';out.mkdir(exist_ok=True)
mids={'/m/014j1m':'apple','/m/09qck':'banana','/m/0cyhj_':'orange','/m/061_f':'pear','/m/09k_b':'lemon','/m/0fj52s':'carrot','/m/0jg57':'longpepper','/m/05zsy':'pumpkin','/m/015x4r':'negative','/m/05vtc':'negative','/m/07j87':'negative','/m/027pcv':'negative','/m/0hkxq':'negative','/m/0fbw6':'negative','/m/0388q':'negative','/m/0dj6p':'negative'}
select={'/m/014j1m':(6,2),'/m/0cyhj_':(7,4),'/m/09k_b':(10,15),'/m/027pcv':(7,8),'/m/015x4r':(6,5),'/m/07j87':(5,5),'/m/05vtc':(4,2),'/m/0hkxq':(3,3),'/m/0fbw6':(3,2),'/m/0388q':(3,3),'/m/0dj6p':(3,2)}
meta={x['ImageID']:x for x in csv.DictReader(open(S/'validation-images-with-rotation.csv')) if x['License'].startswith('https://creativecommons.org/licenses/by/2.0')};old={x['image_id'] for x in json.load(open(S/'subset-plan.json'))};rows=collections.defaultdict(list);bycls=collections.defaultdict(set)
for v in csv.DictReader(open(S/'validation-annotations-object-segmentation.csv')):
 if v['LabelName'] in mids and v['ImageID'] in meta and v['ImageID'] not in old:rows[v['ImageID']].append(v);bycls[v['LabelName']].add(v['ImageID'])
part={};order=lambda x:hashlib.sha256(('EAI-vnext-OI:'+x).encode()).hexdigest()
for m,(test,train) in select.items():
 for x in sorted(bycls[m],key=order)[:test]:part[x]='fresh-test'
for m,(test,train) in select.items():
 for x in [x for x in sorted(bycls[m],key=order) if x not in part][:train]:part[x]='extra-train'
assert not set(part)&old
plan=[]
for img,split in sorted(part.items()):
 md=meta[img];plan.append({'image_id':img,'split':split,'metadata':{k:md[k] for k in ('OriginalLandingURL','License','Author','AuthorProfileURL','Rotation')},'url':f'https://open-images-dataset.s3.amazonaws.com/validation/{img}.jpg','annotations':[dict(x,class_name=mids[x['LabelName']]) for x in rows[img]]})
(R/'oi-plan.json').write_text(json.dumps(plan,indent=2));print('plan',len(plan),collections.Counter(x['split'] for x in plan),flush=True)
def fetch(rec):
 img=rec['image_id'];d=out/img;d.mkdir(exist_ok=True);p=d/'image.jpg';rsp=dict(rec)
 try:
  with urllib.request.urlopen(rec['url'],timeout=20) as res:b=res.read(6_000_001)
  assert len(b)<=6_000_000; im=Image.open(io.BytesIO(b));im.verify();p.write_bytes(b);rsp['image_sha256']=hashlib.sha256(b).hexdigest();rsp['image_bytes']=len(b)
  good=[];bad=[];im=ImageOps.exif_transpose(Image.open(p));W,H=im.size
  with zipfile.ZipFile(S/f'validation-masks-{img[0]}.zip') as z:
   for a in rec['annotations']:
    n=a['MaskPath'];v=z.read(n);m=np.asarray(Image.open(io.BytesIO(v)).convert('L'))>0;h,w=m.shape;ys,xs=np.where(m);reason=None
    if not len(xs):reason='empty'
    elif abs((w/h)/(W/H)-1)>.05:reason='aspect_mismatch'
    else:
     x0,y0,x1,y1=xs.min()/w,ys.min()/h,(xs.max()+1)/w,(ys.max()+1)/h;bx0,by0,bx1,by1=map(float,(a['BoxXMin'],a['BoxYMin'],a['BoxXMax'],a['BoxYMax']));inter=max(0,min(x1,bx1)-max(x0,bx0))*max(0,min(y1,by1)-max(y0,by0));union=(x1-x0)*(y1-y0)+(bx1-bx0)*(by1-by0)-inter;iou=inter/max(union,1e-10)
     if iou<.20:reason='mask_box_mismatch'
     elif m.mean()<.0007:reason='tiny_mask'
    if reason:bad.append({'mask':n,'reason':reason});continue
    (d/n).write_bytes(v);good.append(dict(a,sha256=hashlib.sha256(v).hexdigest(),bytes=len(v),box_iou=round(float(iou),4),area_fraction=round(float(m.mean()),6)))
  rsp['annotations']=good;rsp['excluded']=bad;rsp['status']='ok' if good else 'no_valid_mask'
 except Exception as e:rsp['status']='failed';rsp['error']=str(e)
 return rsp
with cf.ThreadPoolExecutor(5) as pool:
 rs=[]
 for r in pool.map(fetch,plan):rs.append(r);print(r['image_id'],r['split'],r['status'],r.get('error',''),flush=True)
(R/'oi-receipts.json').write_text(json.dumps(rs,indent=2));print('done',collections.Counter((x['split'],x['status']) for x in rs),flush=True)
