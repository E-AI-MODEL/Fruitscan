import json,math
from PIL import Image,ImageDraw
from pathlib import Path
import numpy as np
R=Path(__file__).parent
q={r['id'] for r in json.load(open(R/'frozen-test.json'))['rows'] if not r['excluded']}
rows=[]
for r in json.load(open(R/'receipts.json')):
 if r['id'] not in q:continue
 im=Image.open(R/'source'/r['id']/'input.jpg').convert('RGB')
 for a in r['annotations']:
  m=np.array(Image.open(R/'source'/r['id']/a['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST))>0;yy,xx=np.where(m)
  if not len(xx):continue
  b=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)];d=np.array(im);d[~m]=(d[~m]*.25).astype(np.uint8);c=Image.fromarray(d).crop(b);rows.append((r['id'],a['MaskPath'],a['kind'],c))
for batch in range(0,len(rows),48):
 its=rows[batch:batch+48];s=Image.new('RGB',(960,math.ceil(len(its)/8)*106),'#eee');d=ImageDraw.Draw(s)
 for n,(id,k,l,im) in enumerate(its):
  x=n%8*120;y=n//8*106;im.thumbnail((116,80));s.paste(im,(x,y+20));d.text((x+1,y+1),f'{batch+n} {l}',fill='black')
 s.save(R/f'test-masks-audit-{batch//48}.jpg',quality=90)
(R/'test-masks-index.json').write_text(json.dumps([{'id':i,'mask':k,'label':l} for i,k,l,_ in rows]))
print(len(rows))
