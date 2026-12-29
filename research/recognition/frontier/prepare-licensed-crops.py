"""Prepare documented FruitSeg30 (CC BY 4.0) + PEAR training crops locally.
Original/derived pixels stay local. Dataset masks are source annotations, not human-verified measurements.
"""
import argparse,collections,hashlib,io,json,random,pathlib
import numpy as np
import pyarrow.parquet as pq
from PIL import Image,ImageOps
from scipy.ndimage import label
P=pathlib.Path;N=160
EXPECTED='90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211'
sha=lambda b:hashlib.sha256(b).hexdigest()
def dhash(im):
 a=np.asarray(im.convert('L').resize((9,8),Image.Resampling.BILINEAR));q=(a[:,1:]>a[:,:-1]).ravel();return sum(int(x)<<i for i,x in enumerate(q))
def group_hash(im):return dhash(im)
def crop(im,m,margin):
 x0,y0,x1,y1=m.getbbox();w=x1-x0;h=y1-y0; W,H=im.size
 b=(max(0,int(x0-w*margin[0])),max(0,int(y0-h*margin[1])),min(W,int(x1+w*margin[2]+.5)),min(H,int(y1+h*margin[3]+.5)));assert b[2]>b[0] and b[3]>b[1]
 return np.asarray(im.crop(b).resize((N,N),Image.Resampling.BILINEAR),np.uint8),np.asarray(m.crop(b).resize((N,N),Image.Resampling.NEAREST),np.uint8)>127

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--parquet',required=True);ap.add_argument('--pear-root',required=True);ap.add_argument('--out',required=True);a=ap.parse_args();p=P(a.parquet);out=P(a.out);out.mkdir(parents=True,exist_ok=True);assert sha(p.read_bytes())==EXPECTED
 rows=pq.read_table(p).to_pylist();assert len(rows)==1969;records=[];ds=[];seen=set();rng=random.Random(30129)
 for i,r in enumerate(rows):
  b=r['image']['bytes'];mb=r['mask']['bytes'];im=Image.open(io.BytesIO(b)).convert('RGB');ma=Image.open(io.BytesIO(mb)).convert('L');rec={'source':'FruitSeg30','row':i,'class':r['crop_type'],'rgb_sha256':sha(b),'mask_sha256':sha(mb)};records.append(rec)
  if im.size!=ma.size or min(im.size)<160:rec['status']='shape';continue
  q=np.asarray(ma)>127;frac=float(q.mean());lab,n=label(q);cnt=np.bincount(lab.ravel());cnt[0]=0;largest=int(cnt.max()) if n else 0;rec.update(mask_coverage=frac,components=int(n),largest_fraction=largest/max(1,int(q.sum())))
  if rec['rgb_sha256'] in seen:rec['status']='exact-duplicate';continue
  seen.add(rec['rgb_sha256']);
  if not .012<=frac<=.94 or rec['largest_fraction']<.85:rec['status']='mask-qc';continue
  ma=Image.fromarray(q.astype(np.uint8)*255);h=group_hash(im);rec['dhash']=f'{h:016x}';rec['status']='accepted';ds.append((rec,i,h))
 # Group near-identical full-image dHashes across labels before deterministic split.
 parent=list(range(len(ds)))
 def root(x):
  while parent[x]!=x:parent[x]=parent[parent[x]];x=parent[x]
  return x
 for i,(_,_,h) in enumerate(ds):
  for j in range(i):
   if (h^ds[j][2]).bit_count()<=4:
    x,y=root(i),root(j)
    if x!=y:parent[max(x,y)]=min(x,y)
 groups=collections.defaultdict(list)
 for i in range(len(ds)):groups[root(i)].append(i)
 limit=len(rows)*4+500
 X=np.lib.format.open_memmap(out/'rgb.npy',mode='w+',dtype=np.uint8,shape=(limit,N,N,3));Y=np.lib.format.open_memmap(out/'mask.npy',mode='w+',dtype=np.uint8,shape=(limit,N,N));classes=[];source=[];split=[];rowidx=[]
 def add(im,ma,margin,c,src,sp,idx):
  x,y=crop(im,ma,margin);k=len(classes);X[k]=x;Y[k]=y;classes.append(c);source.append(src);split.append(sp);rowidx.append(idx)
 def negative(im,ma,c,idx,src=0,all_corners=False):
  W,H=im.size;cropboxes=[(0,0,W//2,H//2),(W//2,0,W,H//2),(0,H//2,W//2,H),(W//2,H//2,W,H)]
  for b in cropboxes:
   m=np.asarray(ma.crop(b))>127
   if m.mean()<.005:
    k=len(classes);X[k]=np.asarray(im.crop(b).resize((N,N),Image.Resampling.BILINEAR),np.uint8);Y[k]=0;classes.append('background');source.append(src);split.append(0);rowidx.append(idx)
    if not all_corners:return
 for k,ids in groups.items():
  identity=min(ds[i][0]['rgb_sha256'] for i in ids);sp=int(int(hashlib.sha256(('EAI-frontier-30129:'+identity).encode()).hexdigest()[:8],16)%100<18)
  for i in ids:
   rec,ri,_=ds[i];raw=rows[ri];im=Image.open(io.BytesIO(raw['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(raw['mask']['bytes'])).convert('L').point(lambda v:255 if v>127 else 0);rec['group']=identity;rec['split']='holdout' if sp else 'train';add(im,ma,[.12]*4,rec['class'],0,sp,rec['row']);
   if not sp:
    for _ in range(2):add(im,ma,[rng.uniform(-.04,.28) for j in range(4)],rec['class'],0,sp,rec['row'])
    if rng.random()<.30:negative(im,ma,rec['class'],rec['row'])
 # PEAR exact owner-authorized original instance-separated training source. No private model used.
 rootp=P(a.pear_root);pear=[]
 for rec in json.loads((rootp/'train-manifest.json').read_text()):
  if rec['status']!='ok':continue
  ip=rootp/'train'/rec['file'];mp=rootp/'train'/rec['mask'];assert sha(ip.read_bytes())==rec['source'][0]['sha256'] and sha(mp.read_bytes())==rec['source'][1]['sha256'];im=Image.open(ip).convert('RGB');ma=Image.open(mp).convert('L').point(lambda v:255 if v else 0);idx=len(pear);pear.append({'source':'PEAR','instance':rec['instance'],'class':rec['category'],'source_receipts':rec['source'],'split':'train'});
  for j in range(5):add(im,ma,[.12]*4 if j==0 else [rng.uniform(-.04,.28) for _ in range(4)],rec['category'],1,0,idx)
  negative(im,ma,rec['category'],idx,1,True)
 X.flush();Y.flush();np.savez(out/'index.npz',crop_type=np.asarray(classes),source=np.asarray(source),split=np.asarray(split),row=np.asarray(rowidx));counts=collections.Counter((r['status'],r.get('split','excluded')) for r in records);summary={'parquet_sha256':EXPECTED,'source':'Project-AgML/fruitseg30_segmentation@df9686aa504b6509ccc8365c4ffe8f4f9eb01668; original DOI 10.17632/vkht8pfsp3.3, CC BY 4.0','source_url':'https://data.mendeley.com/datasets/vkht8pfsp3/3','source_mask_limitation':'Publisher masks generated using background removal; not independently annotated or verified here. QC rejects empty/nearly full/multi-region masks; not a perfect label oracle.','split':'Full-image dHash<=4 connected groups; deterministic sha-group split. No held-out rows used in training.', 'source_rows':len(rows),'groups':len(groups),'counts':{':'.join(k):v for k,v in counts.items()},'pear_train_rows':len(pear),'crop_counts':{f'{s}:{p}':int(np.sum((np.asarray(source)==s)&(np.asarray(split)==p))) for s in (0,1) for p in (0,1)},'negative_train':classes.count('background'),'records':records,'pear':pear};(out/'source-manifest.json').write_text(json.dumps(summary,indent=2)+'\n');print({k:v for k,v in summary.items() if k not in ('records','pear')},flush=True)
if __name__=='__main__':main()
