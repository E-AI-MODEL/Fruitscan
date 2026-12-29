import pyarrow.parquet as pq,io,collections,pathlib,numpy as np
from PIL import Image,ImageDraw,ImageOps
R=pathlib.Path('/tmp/eai-fruitseg-vnext');rows=pq.read_table('/tmp/eai-light-cache/source-qualification/fruitseg30.parquet').to_pylist();cs=collections.defaultdict(list)
for i,r in enumerate(rows):cs[r['crop_type']].append((i,r))
for c in ['Apple_Gala','Apple_Golden Delicious','Avocado','Banana','Orange','White Pear','Malta']:
 z=sorted(cs[c],key=lambda t:int(pathlib.Path(t[1]['image']['path']).stem));w=100;h=105;s=Image.new('RGB',(w*10,h*((len(z)+9)//10)),'white');d=ImageDraw.Draw(s)
 for n,(i,r) in enumerate(z):
  x=n%10*w;y=n//10*h;im=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L');im=ImageOps.contain(im,(96,85));s.paste(im,(x,y+18));d.text((x+1,y+1),f"{r['image']['path']} ({i})",fill='black')
 s.save(R/(c+'.jpg'),quality=85)
