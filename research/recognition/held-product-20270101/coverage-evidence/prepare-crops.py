import pyarrow.parquet as pq,sys,io,json,hashlib,random
import numpy as np
from PIL import Image
from scipy.ndimage import label
from pathlib import Path
src,out=map(Path,sys.argv[1:]); expected='90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211'
assert hashlib.sha256(src.read_bytes()).hexdigest()==expected
rows=pq.read_table(src).to_pylist();assert len(rows)==1969
qualified=[];seen=set()
for n,r in enumerate(rows):
 raw=r['image']['bytes'];sha=hashlib.sha256(raw).hexdigest();im=Image.open(io.BytesIO(raw)).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L')
 if sha in seen or im.size!=ma.size or min(im.size)<160:continue
 seen.add(sha);m=np.asarray(ma)>127;seg,k=label(m);cnt=np.bincount(seg.ravel());cnt[0]=0
 if not .012<=m.mean()<=.94 or not k or cnt.max()/max(1,m.sum())<.85:continue
 a=np.asarray(im.convert('L').resize((9,8),Image.Resampling.BILINEAR));dh=sum(int(v)<<i for i,v in enumerate((a[:,1:]>a[:,:-1]).ravel()))
 qualified.append((n,sha,dh))
parents=list(range(len(qualified)))
def root(i):
 while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
 return i
for i,(_,_,h) in enumerate(qualified):
 for j in range(i):
  if (h^qualified[j][2]).bit_count()<=4:
   a,b=root(i),root(j)
   if a!=b:parents[max(a,b)]=min(a,b)
groups={}
for i,v in enumerate(qualified):groups.setdefault(root(i),[]).append(v)
records=[];rng=random.Random(310127)
with (out/'crops.rgb').open('wb') as f:
 for g,items in groups.items():
  group=min(v[1] for v in items);bucket=int(hashlib.sha256(('EAI-frontier-30129:'+group).encode()).hexdigest()[:8],16)%100
  # Preserve earlier source holdout; split its remaining training groups for tune.
  split='test' if bucket<18 else 'validation' if bucket<34 else 'train'
  for n,sha,h in items:
   r=rows[n];im=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L').point(lambda v:255 if v>127 else 0);x,y,z,t=ma.getbbox();w=z-x;h=t-y
   c=r['crop_type'];category='Apple' if c.startswith('Apple_') else 'Mango' if c.startswith('Mango') else c
   for margin in ([0,.12,.25] if split=='train' else [.12]):
    box=(max(0,int(x-w*margin)),max(0,int(y-h*margin)),min(im.width,int(z+w*margin+.5)),min(im.height,int(t+h*margin+.5)))
    crop=im.crop(box);f.write(crop.resize((32,32),Image.Resampling.BILINEAR).tobytes());records.append(dict(row=n,sha=sha,group=group,split=split,category=category,aspect=crop.width/crop.height,margin=margin))
(out/'crops.json').write_text(json.dumps(records));print(len(groups),len(records),flush=True)
