import json,pathlib,hashlib
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');rows=json.load(open(R/'tile-inputs.json'));count=len(rows)
for a in json.load(open(V/'oi-receipts.json')):
 if a['status']!='ok' or a['split']!='fresh-test':continue
 p=V/'oi'/a['image_id']/'image.jpg';assert hashlib.sha256(p.read_bytes()).hexdigest()==a['image_sha256'];im=ImageOps.exif_transpose(Image.open(p)).convert('RGB');W,H=im.size
 for N in (480,640):
  id=f'frame-{len(rows):04d}';(R/'tile-rgb'/(id+'.rgb')).write_bytes(im.resize((N,N),Image.Resampling.BILINEAR).tobytes());rows.append({'id':id,'scene':'oi:'+a['image_id'],'strategy':f'full{N}','n':N,'tile':0,'width':W,'height':H,'file':a['image_id'],'box':[0,0,W,H],'full_width':W,'full_height':H})
(R/'tile-inputs.json').write_text(json.dumps(rows,indent=2));print('OI full frames',len(rows)-count)
