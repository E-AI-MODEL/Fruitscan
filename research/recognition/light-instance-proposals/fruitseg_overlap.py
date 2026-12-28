"""Near-duplicate screen for additional dataset, not proof of distinct physical specimens."""
import json,pathlib,io,hashlib,collections,numpy as np,pyarrow.parquet as pq
from PIL import Image,ImageOps
from scipy.fft import dctn
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');S=pathlib.Path('/tmp/eai-ownseg');P=pathlib.Path('/tmp/3dscan-automatic');W=pathlib.Path('/tmp/eai-light-cache/source-qualification')
def sig(im):
 a=dctn(np.asarray(ImageOps.exif_transpose(im).convert('L').resize((32,32),Image.Resampling.LANCZOS),dtype=float),norm='ortho')[:8,:8].reshape(-1);return a>np.median(a[1:])
old=[]
def add(p,label):
 if p.is_file():old.append((label,hashlib.sha256(p.read_bytes()).hexdigest(),sig(Image.open(p))))
for a in json.load(open(S/'train-manifest.json')):
 if a['status']=='ok':add(S/'train'/a['file'],'train PEAR:'+a['file'])
for a in json.load(open(P/'fruits-manifest.json')):
 if 'file'in a:add(P/'fruits360'/a['file'],'train Fruits360:'+a['file'])
for a in json.load(open(S/'openimages'/'validated.json')):
 if a.get('status')=='ok':add(S/'openimages'/'selected'/a['image_id']/'image.jpg','OI:'+a['image_id'])
for a in json.load(open(V/'oi-receipts.json')):
 if a.get('status')=='ok':add(V/'oi'/a['image_id']/'image.jpg','OI:'+a['image_id'])
for a in json.load(open(S/'holdout-manifest.json')):
 if a.get('status')=='ok':add(S/'holdout'/a['file'],'old phone:'+a['file'])
for a in json.load(open(V/'phone-receipt.json')):
 if a.get('status')=='ok':add(V/'phone'/a['file'],'prior phone:'+a['file'])
for a in json.load(open(R/'phone-annotations.json')):add(R/'phone'/a['file'],'new phone:'+a['file'])
rows=pq.read_table(W/'fruitseg30.parquet',columns=['image','crop_type']).to_pylist();X=np.stack([sig(Image.open(io.BytesIO(r['image']['bytes']))) for r in rows]);Y=np.stack([r[2] for r in old]);oldhash={r[1] for r in old};cross=[];within=[];parents=list(range(len(rows)))
def find(i):
 while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
 return i
for i,r in enumerate(rows):
 h=hashlib.sha256(r['image']['bytes']).hexdigest();d=(Y!=X[i]).sum(1)
 for j in np.flatnonzero(d<=4):cross.append({'row':i,'class':r['crop_type'],'prior':old[j][0],'distance':int(d[j]),'exact':h==old[j][1]})
 if h in oldhash and not any(x['row']==i and x['exact'] for x in cross):cross.append({'row':i,'class':r['crop_type'],'exact':True})
 d=(X[:i]!=X[i]).sum(1)
 for j in np.flatnonzero(d<=4):
  within.append((i,int(j),int(d[j])));parents[find(i)]=find(int(j))
 groups={find(i) for i in range(len(rows))}
report={'source_rows':len(rows),'prior_files':len(old),'threshold_hamming':4,'cross_suspect_rows':len({r['row'] for r in cross}),'cross_pairs':cross,'within_pairs':len(within),'within_connected_groups':len(groups),'note':'Near-duplicate groups alone do not guarantee distinct physical specimens or scenes, do not split related views.'};(R/'source-qualification/fruitseg30-overlap.json').write_text(json.dumps(report,indent=2));print({k:v for k,v in report.items() if k!='cross_pairs'})
