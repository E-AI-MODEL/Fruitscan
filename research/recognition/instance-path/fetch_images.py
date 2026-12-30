#!/usr/bin/env python3
"""python3 -I fetch_images.py <plan.json> <image-dir> <qualified.json>
Fetch the frozen plan from the official Open Images and COCO buckets. A technical gate only
(decodes, RGB, no declared rotation); no model output and no manual picking."""
import sys,json,hashlib,io,pathlib,urllib.request,concurrent.futures as cf,collections,time
from PIL import Image
plan,out,rec=map(pathlib.Path,sys.argv[1:4]);P=json.loads(plan.read_text());out.mkdir(parents=True,exist_ok=True)
def one(r):
    p=out/f"{r['id']}.jpg"
    if r['rotation'] not in('0.0','0','',None):return dict(r,status='declared rotation')
    if not p.exists():
        for k in range(4):
            try:
                with urllib.request.urlopen(f"https://s3.amazonaws.com/{'images.cocodataset.org' if r['split']=='final-coco' else 'open-images-dataset'}/{r.get('partition',r['split'])}/{r['id']}.jpg",timeout=40) as q:b=q.read(20_000_000)
                p.write_bytes(b);break
            except Exception as e:
                if k==3:return dict(r,status='retrieval '+type(e).__name__)
                time.sleep(1+k)
    b=p.read_bytes()
    try:im=Image.open(io.BytesIO(b));im.load()
    except Exception:return dict(r,status='undecodable')
    if im.getexif().get(274,1)!=1:return dict(r,status='exif orientation')
    if im.mode!='RGB':return dict(r,status='not RGB')
    return dict(r,status='ok',width=im.width,height=im.height,sha256=hashlib.sha256(b).hexdigest())
rows=[r for s in P['splits'].values() for r in s]
with cf.ThreadPoolExecutor(32) as ex:res=list(ex.map(one,rows))
seen={}
for r in sorted(res,key=lambda r:['test','holdout2','final-oi','final-coco','validation','train','extra','extra3'].index(r['split'])):
    if r['status']!='ok':continue
    if r['sha256'] in seen:r['status']='duplicate bytes'
    seen[r['sha256']]=1
rec.write_text(json.dumps(res));print(collections.Counter((r['split'],r['status']) for r in res));print('qualified sha256',hashlib.sha256(rec.read_bytes()).hexdigest())
