import os
"""Fresh, source-pinned diagnostic phone dataset. No images are public artifacts."""
import json,re,hashlib,io,pathlib,urllib.request,urllib.parse,concurrent.futures,collections
from PIL import Image,ImageOps
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));pin='0e643ac3c54da713c2bce0307d6e725f35e821e2';tree=json.load(open(R/'multi-tree.json'));assert tree['sha']==pin and not tree['truncated']
old=set()
for f in ['/tmp/eai-ownseg/holdout-manifest.json','/tmp/3dscan-automatic/test-manifest.json']:
 data=json.load(open(f));old|={pathlib.Path(x.get('file','')).name.lower() for x in data if isinstance(x,dict)}
groups=collections.defaultdict(list)
for x in tree['tree']:
 p=x['path'];name=pathlib.Path(p).name
 if x['type']!='blob' or not name.lower().endswith(('.jpg','.jpeg','.png')) or name.lower() in old or x.get('size',0)>6_000_000:continue
 prefix=re.sub(r'[_ -]?\d+\.[a-zA-Z]+$','',name).lower().removesuffix('.jpg');groups[prefix].append(x)
# Class groups kept distinct, two source scenes per common target except scarce types.
# Hash choice is frozen before all model outputs; annotations follow visual inspection.
targets={'apple':2,'banana':2,'orange':2,'pear':2,'lemon':2,'avocado':1,'carrot':2,'pepper':2,'pumpkin':2,'zucchini':2,'cucumber':2,'tomato':2,'potato':2,'apple_pear_zucchini':1,'apple_carrot_lemon_watermelon':1,'banana_pear':1,'lemon_pear':1}
rows=[]
for k,n in targets.items():
 xs=sorted(groups[k],key=lambda x:hashlib.sha256(('EAI-vnext-fresh-phone:'+x['path']).encode()).hexdigest())
 for x in xs[:n]:rows.append({'group':k,'path':x['path'],'blob':x['sha'],'expected_size':x['size']})
(R/'phone-plan.json').write_text(json.dumps(rows,indent=2));(R/'phone').mkdir(exist_ok=True)
def fetch(r):
 p=r['path'];url='https://raw.githubusercontent.com/fruits-360/fruits-360-multi/'+pin+'/'+urllib.parse.quote(p);out=dict(r,url=url)
 try:
  with urllib.request.urlopen(url,timeout=18) as res:b=res.read(6_000_001)
  assert len(b)==r['expected_size'];assert hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()==r['blob'];im=Image.open(io.BytesIO(b));im.verify()
  file=R/'phone'/pathlib.Path(p).name;file.write_bytes(b);out.update(status='ok',sha256=hashlib.sha256(b).hexdigest(),bytes=len(b),file=file.name)
 except Exception as e:out.update(status='failed',error=str(e))
 return out
with concurrent.futures.ThreadPoolExecutor(4) as t:receipts=list(t.map(fetch,rows))
(R/'phone-receipt.json').write_text(json.dumps(receipts,indent=2));print('phone',collections.Counter(x['status'] for x in receipts),flush=True)
