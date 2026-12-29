import json,pathlib,urllib.request,hashlib,concurrent.futures as cf,re
from PIL import Image,ImageOps,ImageDraw
R=pathlib.Path(__file__).parent
d=json.load(open(R/'meta.json'));base='https://huggingface.co/datasets/johnatanvq/fruits-dataset/resolve/'+d['sha']+'/';paths=[x['rfilename'] for x in d['siblings']]
def get(p,limit=8_000_000):
 with urllib.request.urlopen(base+p,timeout=35) as f:b=f.read(limit+1)
 if len(b)>limit:raise ValueError('limit')
 return b
for p in ['README.md','fruitsData/classes.txt','fruitsData/notes.json']:
 try:
  b=get(p,500_000);(R/pathlib.Path(p).name).write_bytes(b);print(p,len(b),flush=True)
 except Exception as e:print(p,e,flush=True)
jpg=sorted([p for p in paths if '/images/' in p and p.lower().endswith('.jpg')],key=lambda p:int(re.search(r'fruit_(\d+)',p).group(1)))
# Systematic sequence coverage for visual qualification; no model outputs consulted.
idx=sorted(set(round(i*(len(jpg)-1)/23) for i in range(24)));plan=[jpg[i] for i in idx]
(R/'plan.json').write_text(json.dumps({'sha':d['sha'],'selected':plan,'method':'24 evenly spaced original camera sequence filenames across 160 images, source qualification only'},indent=2))
def fetch(p):
 q=p.replace('/images/','/labels/').rsplit('.',1)[0]+'.txt';assert q in paths
 a=R/'source'/pathlib.Path(p).name;a.parent.mkdir(exist_ok=True)
 try:
  b=get(p);a.write_bytes(b);lb=get(q,100_000);(a.with_suffix('.txt')).write_bytes(lb);im=ImageOps.exif_transpose(Image.open(a));im.verify() if hasattr(im,'verify') else None
  return {'path':p,'label':q,'sha256':hashlib.sha256(b).hexdigest(),'label_sha256':hashlib.sha256(lb).hexdigest(),'size':len(b),'image_size':im.size,'status':'ok','boxes':len(lb.decode().strip().splitlines())}
 except Exception as e:return {'path':p,'label':q,'status':'failed','error':str(e)}
with cf.ThreadPoolExecutor(5) as pool:
 rs=[]
 for x in pool.map(fetch,plan):rs.append(x);print(x['path'],x['status'],x.get('boxes'),x.get('error',''),flush=True)
(R/'receipt.json').write_text(json.dumps(rs,indent=2))
