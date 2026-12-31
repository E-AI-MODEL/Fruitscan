import json,pathlib,numpy as np
from PIL import Image
R=pathlib.Path('.')
rows=json.load(open('test-crops.json'))
for n in (64,160,256):
 with open(f'test-{n}.rgb','wb') as f:
  for r in rows:
   im=Image.open(R/'test-crops'/(r['name']+'.jpg')).convert('RGB');f.write(im.resize((n,n),Image.Resampling.BILINEAR).tobytes())
print('prepared',len(rows))
