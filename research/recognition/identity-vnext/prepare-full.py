import os
"""Fresh full-frame detector inputs; annotation coordinates held apart until evaluation."""
import pathlib,json,hashlib
from PIL import Image,ImageOps
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));raw=R/'full-rgb';raw.mkdir(exist_ok=True);data=[]
for a in json.load(open(R/'phone-annotations.json')):
 if not a['points']:continue
 p=R/'phone'/a['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'];im=ImageOps.exif_transpose(Image.open(p)).convert('RGB');i=f'phone-{len(data):03}';im.resize((640,640),Image.Resampling.BILINEAR).tobytes();(raw/(i+'.rgb')).write_bytes(im.resize((640,640),Image.Resampling.BILINEAR).tobytes());data.append({'id':i,'dataset':'phone','file':a['file'],'width':im.width,'height':im.height})
for a in json.load(open(R/'oi-receipts.json')):
 if a['split']!='fresh-test' or a['status']!='ok':continue
 p=R/'oi'/a['image_id']/'image.jpg';assert hashlib.sha256(p.read_bytes()).hexdigest()==a['image_sha256'];im=ImageOps.exif_transpose(Image.open(p)).convert('RGB');i=f'oi-{len(data):03}';(raw/(i+'.rgb')).write_bytes(im.resize((640,640),Image.Resampling.BILINEAR).tobytes());data.append({'id':i,'dataset':'oi','file':a['image_id'],'width':im.width,'height':im.height})
(R/'full-inputs.json').write_text(json.dumps(data,indent=2));print('fresh photos',len(data))
