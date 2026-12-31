"""Decode exact selected ZIP members by central directory offset, CRC and size."""
import pathlib,json,urllib.request,struct,zlib,hashlib,concurrent.futures as cf,collections,io
import numpy as np
from PIL import Image,ImageOps
from qualify_oi_train import request_range,BASE
R=pathlib.Path(__file__).parent
PLAN=json.load(open(R/'train-plan.json'))
# Remove authors reserved in the new prospective test group, before inference.
test=json.load(open(R/'prospective'/'plan.json'));reserved={x['metadata']['AuthorProfileURL'] for x in test}
def get(url,limit):
 with urllib.request.urlopen(url,timeout=35) as f:b=f.read(limit+1)
 assert len(b)<=limit
 return b
def retrieve(a):
 assert a['compressed']<2_000_000 and a['uncompressed']<4_000_000
 u=BASE+f"v5/train-masks/train-masks-{a['prefix']}.zip"
 # local file header + bounded extra/name fields, followed by compressed payload
 data,r=request_range(u,a['offset'],a['offset']+a['compressed']+4095,2_004_096)
 sig,v,flag,method,tm,dt,crc0,compressed0,raw0,nl,xl=struct.unpack_from('<4s5H3L2H',data,0)
 assert sig==b'PK\x03\x04' and method==a['method'] and nl+xl+30<=4096
 assert data[30:30+nl].decode('utf-8')==a['name']
 b=data[30+nl+xl:30+nl+xl+a['compressed']];assert len(b)==a['compressed']
 if method==8:b=zlib.decompress(b,-15)
 elif method!=0:raise ValueError('unsupported ZIP method')
 assert len(b)==a['uncompressed'] and zlib.crc32(b)&0xffffffff==a['crc']
 return b,r
def fetch(p):
 id=p['id'];d=R/'source'/id;d.mkdir(parents=True,exist_ok=True)
 if p['metadata']['AuthorProfileURL'] in reserved:return dict(p,status='excluded-prospective-author')
 try:
  b=get(f'https://open-images-dataset.s3.amazonaws.com/train/{id}.jpg',6_000_000);im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB');W,H=im.size
  (d/'original.jpg').write_bytes(b);im.thumbnail((768,768),Image.Resampling.LANCZOS);im.save(d/'input.jpg',quality=94)
  good=[];bad=[]
  for a in p['masks']:
   try:
    v,r=retrieve(a);m=np.asarray(Image.open(io.BytesIO(v)).convert('L'))>0;h,w=m.shape;ys,xs=np.where(m)
    if not len(xs):raise ValueError('empty mask')
    if abs((w/h)/(W/H)-1)>.05:raise ValueError('mask aspect differs from EXIF-oriented photo')
    if m.mean()<.001:raise ValueError('tiny mask')
    n=pathlib.PurePosixPath(a['name']).name;(d/n).write_bytes(v)
    good.append(dict(a,MaskPath=n,kind=a['label'],sha256=hashlib.sha256(v).hexdigest(),bytes=len(v),range_receipt=r,area_fraction=round(float(m.mean()),6),bbox=[float(xs.min()/w),float(ys.min()/h),float((xs.max()+1)/w),float((ys.max()+1)/h)]))
   except Exception as e:bad.append({'name':a['name'],'reason':str(e)})
  return dict(p,status='ok' if good else 'no_valid_mask',original_sha256=hashlib.sha256(b).hexdigest(),input_size=im.size,annotations=good,excluded=bad)
 except Exception as e:return dict(p,status='failed',error=str(e))
with cf.ThreadPoolExecutor(5) as pool:
 rs=[]
 for x in pool.map(fetch,PLAN):rs.append(x);print(x['id'],x['form'],x['status'],len(x.get('annotations',[])),x.get('error',''),flush=True)
 (R/'train-receipts.json').write_text(json.dumps(rs,indent=2))
