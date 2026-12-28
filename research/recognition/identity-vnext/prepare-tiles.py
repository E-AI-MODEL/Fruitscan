import os
"""Fixed overlapping tiles, evaluated separately as a development diagnostic."""
import pathlib,json,hashlib
from PIL import Image,ImageOps
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));raw=R/'tile-rgb';raw.mkdir(exist_ok=True);data=[]
for a in json.load(open(R/'phone-annotations.json')):
 if not a['points']:continue
 p=R/'phone'/a['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'];im=ImageOps.exif_transpose(Image.open(p)).convert('RGB');W,H=im.size
 for u,v in [(0,0),(.38,0),(0,.38),(.38,.38)]:
  b=(round(u*W),round(v*H),round((u+.62)*W),round((v+.62)*H));i=f'tile-{len(data):03}';crop=im.crop(b);(raw/(i+'.rgb')).write_bytes(crop.resize((640,640),Image.Resampling.BILINEAR).tobytes());data.append({'id':i,'dataset':'phone','file':a['file'],'width':crop.width,'height':crop.height,'tile_box':b,'full_width':W,'full_height':H})
(R/'tile-inputs.json').write_text(json.dumps(data,indent=2));print('tile crops',len(data))
