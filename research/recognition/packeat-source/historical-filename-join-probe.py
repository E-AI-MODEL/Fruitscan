"""Historical rejected filename-join hypothesis. NOT a valid species or capture-group import."""
import csv,json,pathlib,collections,hashlib,urllib.request,urllib.parse,concurrent.futures as cf,io
import numpy as np
from PIL import Image,ImageOps,ImageDraw
R=pathlib.Path('.')
m={int(pathlib.Path(x['variety_image_path']).stem):x for x in csv.DictReader(open('packeat-probe/variety_classification.csv'))}
files=json.load(open('packeat-list-files.json'));candidates=[]
for p,n in files.items():
 path=pathlib.PurePosixPath(p)
 if path.suffix!='.jpg' or not path.stem.isdigit() or 'segmentation_test/' not in p or n>4_000_000:continue
 id=int(path.stem);q=str(path.with_suffix('.txt'))
 if q not in files or id not in m:continue
 r=m[id]
 if r['packed']!='0':continue
 # Primary metadata explicitly gives the exact image's variety and layout, not inferred file name.
 candidates.append(dict(id=id,imagePath=p,annotationPath=q,imageBytes=n,annotationBytes=files[q],species=r['species'],variety=r['variety'],layout=r['layout_id'],amount=r['amount'],uniform_background=r['uniform_background'],camera=r['cam'],shop=r['shop'],city=r['city'],classification_subset=r['subset']))
seed='EAI-PackEat-frozen-20261229';plan=[];layouts=set();capture=set()
def choose(species,n,multi):
 target=[x for x in candidates if x['species']==species and (int(x['amount'])>1)==multi]
 # prefer complex background and coverage across camera/shop pairs
 target.sort(key=lambda x:(x['uniform_background']=='1',hashlib.sha256((seed+str(x['id'])).encode()).hexdigest()))
 chosen=0
 for strict in (True,False):
  for x in target:
   cap=(x['camera'],x['shop'],x['city'])
   if x['layout'] in layouts or (strict and cap in capture):continue
   plan.append(x);layouts.add(x['layout']);capture.add(cap);chosen+=1
   if chosen>=n:return
for s in ('apple','banana','orange'):
 choose(s,4,True);choose(s,2,False)
choose('carrot',2,True);choose('carrot',2,False)
for s in ('cucumber','lemon','pear','pumpkin','pepper','tomato','avocado','pomelo'):choose(s,1,True)
assert len({x['layout'] for x in plan})==len(plan)
(R/'packeat-frozen-plan.json').write_text(json.dumps({'selection':'Only listed segmentation_test image/annotation pairs, unpacked, distinct physical layout IDs, prefer complex background and camera/shop/city diversity. No model evaluated. One object-class per scene from metadata; numeric annotation IDs checked for consistency, not guessed.','rows':plan},indent=2))
print('plan',len(plan),collections.Counter(x['species'] for x in plan),flush=True)
base='https://www.kaggle.com/api/v1/datasets/download/sergeynesteruk/packed-fruits-and-vegetables-recognition-benchmark/'
def get(p,n):
 u=base+urllib.parse.quote(p,safe='')+'?datasetVersionNumber=6'
 with urllib.request.urlopen(u,timeout=30) as f:b=f.read(n+1);status=f.status
 assert status==200 and len(b)==n,(p,n,len(b))
 return b,hashlib.sha256(b).hexdigest()
def acquire(r):
 id=str(r['id']);d=R/'packeat-source'/id;d.mkdir(parents=True,exist_ok=True)
 try:
  b,sha=get(r['imagePath'],r['imageBytes']);t,tsha=get(r['annotationPath'],r['annotationBytes'])
  im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB');w,h=im.size
  ann=[];ids=set()
  for i,line in enumerate(t.decode().splitlines()):
   if not line.strip():continue
   p=line.split();c=int(p[0]);v=list(map(float,p[1:]));assert len(v)>=6 and len(v)%2==0 and all(np.isfinite(v)) and all(0<=x<=1 for x in v)
   ids.add(c);poly=list(zip(v[::2],v[1::2]));mask=Image.new('L',(768,768),0);ImageDraw.Draw(mask).polygon([(x*767,y*767) for x,y in poly],fill=255)
   ar=np.asarray(mask)>0;yy,xx=np.where(ar);assert len(xx)>0
   # Write normalized polygon mask at source-preserving aspect ratio below; retain actual original polygon.
   ann.append(dict(index=i,numericClass=c,polygon=poly,area=float(ar.mean()),bbox=[float(xx.min()/768),float(yy.min()/768),float((xx.max()+1)/768),float((yy.max()+1)/768)]))
  assert len(ids)==1 and ann, 'mixed or invalid numeric classes; not assign from scene metadata'
  assert len(ann)==int(r['amount']), 'segmentation object count differs from source metadata'
  (d/'original.jpg').write_bytes(b);(d/'annotation.txt').write_bytes(t);im.thumbnail((768,768),Image.Resampling.LANCZOS);im.save(d/'input.jpg',quality=94)
  for a in ann:
   mask=Image.new('L',im.size,0);ImageDraw.Draw(mask).polygon([(x*(im.width-1),y*(im.height-1)) for x,y in a['polygon']],fill=255);p=d/f"mask-{a['index']:02d}.png";mask.save(p);a['mask']=p.name;a['maskSha']=hashlib.sha256(p.read_bytes()).hexdigest()
  return dict(r,status='ok',sourceSha=sha,annotationSha=tsha,originalSize=[w,h],inputSize=im.size,numericClass=next(iter(ids)),annotations=ann)
 except Exception as e:return dict(r,status='failed',error=str(e))
with cf.ThreadPoolExecutor(5) as pool:
 out=[]
 for r in pool.map(acquire,plan):out.append(r);print(r['id'],r['species'],r['status'],len(r.get('annotations',[])),r.get('error',''),flush=True)
(R/'packeat-acquisition.json').write_text(json.dumps(out,indent=2))
