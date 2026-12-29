"""Frozen external-group evaluation from the original kitchen test dataset. No fitting."""
import json,hashlib,collections,pathlib,urllib.request,concurrent.futures as cf,io,math
from PIL import Image,ImageOps
R=pathlib.Path('.')
pin=json.load(open('kitchen-meta.json'))['sha'];assert pin=='cadb8d3cfa5d5ee46875ba9084f3eb55cee740b2'
coco=json.load(open('kitchen-annotations.json'));meta={x['file_name']:x for x in map(json.loads,open('kitchen-metadata.jsonl'))};names={a['id']:a['name'] for a in coco['categories']}
assert list(names.values())==open('kitchen-classes.txt').read().splitlines();by=collections.defaultdict(list)
for a in coco['annotations']:by[a['image_id']].append(a)
rows=[]
for r in coco['images']:
 file=pathlib.PurePosixPath(r['file_name']).name;m=meta[file];anns=by[r['id']]
 assert (r['width'],r['height'],r['location'],r['tier'],r['angle'])==(m['width'],m['height'],m['location'],m['tier'],m['angle'])
 assert [(a['category_id'],a['bbox']) for a in anns]==list(zip(m['objects']['categories'],m['objects']['bbox']))
 assert m['objects']['category_names']==[names[a['category_id']] for a in anns]
 assert all(a['bbox'][0]>=0 and a['bbox'][1]>=0 and a['bbox'][2]>0 and a['bbox'][3]>0 and a['bbox'][0]+a['bbox'][2]<=r['width']+1 and a['bbox'][1]+a['bbox'][3]<=r['height']+1 for a in anns)
 rows.append({**r,'confusing_pairs':m['confusing_pairs'],'annotations':[{'id':a['id'],'kind':names[a['category_id']],'bbox':a['bbox']} for a in anns]})
# Fixed selection using only source annotations/metadata, no inference. Prioritize carrot and orange and confusing pairs.
seed='EAI-kitchen-external-test-20261229-v1';plan=[]
for loc in sorted({x['location'] for x in rows}):
 for tier in ['simple','medium','hard']:
  pool=[x for x in rows if x['location']==loc and x['tier']==tier]
  pool.sort(key=lambda x:(-sum(a['kind'] in {'carrot','orange'} for a in x['annotations']),-len(x['confusing_pairs']),hashlib.sha256((seed+x['file_name']).encode()).hexdigest()))
  plan.append(pool[0])
remaining=[r for r in rows if r not in plan]
for kind in ['carrot','orange','apple','banana']:
 for angle in ('top-down','45-degree','side'):
  cand=[r for r in remaining if r['angle']==angle and any(a['kind']==kind for a in r['annotations'])]
  if cand:
   cand.sort(key=lambda x:(-len(x['confusing_pairs']),hashlib.sha256((seed+x['file_name']).encode()).hexdigest()));plan.append(cand[0]);remaining.remove(cand[0])
assert len(plan)==len({r['id'] for r in plan})
p={'source':'one entire capture group: same photographer, home, phone and day; test only, never training; physical specimens not disambiguated','selection':'15 location/tier cells + 12 class/angle targeted confusable photos, source annotation only; frozen before model inference','revision':pin,'rows':plan}
(R/'kitchen-frozen-plan.json').write_text(json.dumps(p,indent=2));print('plan',len(plan),collections.Counter(a['kind'] for r in plan for a in r['annotations']),flush=True)
base='https://huggingface.co/datasets/omorros/kitchen-fruit-vegetable-detection/resolve/'+pin+'/'
def fetch(r):
 id=pathlib.PurePosixPath(r['file_name']).stem;d=R/'kitchen-source'/id;d.mkdir(parents=True,exist_ok=True)
 try:
  with urllib.request.urlopen(base+r['file_name'],timeout=30) as f:b=f.read(6_000_001)
  assert len(b)<=6_000_000;im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB');assert im.size==(r['width'],r['height'])
  (d/'original.jpg').write_bytes(b);im.thumbnail((768,768),Image.Resampling.LANCZOS);im.save(d/'input.jpg',quality=94)
  return dict(r,photo_id=id,status='ok',sha256=hashlib.sha256(b).hexdigest(),bytes=len(b),input_size=im.size)
 except Exception as e:return dict(r,photo_id=id,status='failed',error=str(e))
with cf.ThreadPoolExecutor(5) as pool:
 out=[]
 for r in pool.map(fetch,plan):out.append(r);print(r['photo_id'],r['status'],len(r['annotations']),flush=True)
(R/'kitchen-receipts.json').write_text(json.dumps(out,indent=2))
