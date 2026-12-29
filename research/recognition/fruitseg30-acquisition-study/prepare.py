"""Visual selection fixed before features/inference, no old test sample enters training."""
import pathlib,json,hashlib,io,collections,numpy as np,pyarrow.parquet as pq
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-fruitseg-vnext');W=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext');W.mkdir(exist_ok=True)
P=pathlib.Path('/tmp/eai-light-cache/source-qualification/fruitseg30.parquet');plan=json.load(open(R/'source-plan-before-visual-audit.json'));rows=pq.read_table(P).to_pylist();assert hashlib.sha256(P.read_bytes()).hexdigest()==plan['source_sha256']
# Visible QA before model execution: exclude a second overlapping object and poor complex boundary.
rejected={1481:'overlap with additional mango',711:'irregular boundary and background ambiguity',270:'stem and image boundary cropped with apparent shadow'}
plan['visual_rejected']=rejected;plan['visual_audit']='All 292 selected image/mask boundaries inspected as numbered overlay thumbnails before training; coarse inspection only. No claims of exact contours or individual specimen independence.'
plan['selected']=[r for r in plan['selected'] if r['index'] not in rejected]
assert not {x['group'] for x in plan['selected'] if x['split']=='train'} & {x['group'] for x in plan['selected'] if x['split']=='validation'}
for split in ('train','validation'):
 data=[]
 with open(W/(split+'-224.rgb'),'wb') as a,open(W/(split+'-160.rgb'),'wb') as b:
  for q in [r for r in plan['selected'] if r['split']==split]:
   r=rows[q['index']];im=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L');assert hashlib.sha256(r['image']['bytes']).hexdigest()==q['image_sha256'] and hashlib.sha256(r['mask']['bytes']).hexdigest()==q['mask_sha256'];x0,y0,x1,y1=ma.getbbox();w,h=im.size;dx=(x1-x0)*.12;dy=(y1-y0)*.12;im=im.crop((max(0,int(x0-dx)),max(0,int(y0-dy)),min(w,int(x1+dx+.5)),min(h,int(y1+dy+.5))));sq=ImageOps.contain(im,(224,224),Image.Resampling.BICUBIC);p=Image.new('RGB',(224,224),(123,117,104));ox=(224-sq.width)//2;oy=(224-sq.height)//2;p.paste(sq,(ox,oy));a.write(p.tobytes());b.write(im.resize((160,160),Image.Resampling.BILINEAR).tobytes());data.append(dict(q,index=len(data),source_index=q['index'],source='FruitSeg30',key=str(q['index']),aspect=im.width/im.height,letterbox=[ox,oy,sq.width,sq.height]))
 (W/(split+'-meta.json')).write_text(json.dumps(data,indent=2));print(split,len(data),len(set(x['group'] for x in data)),collections.Counter(x['label'] for x in data))
(R/'frozen-source-plan.json').write_text(json.dumps(plan,indent=2));print('frozen plan sha',hashlib.sha256((R/'frozen-source-plan.json').read_bytes()).hexdigest())
