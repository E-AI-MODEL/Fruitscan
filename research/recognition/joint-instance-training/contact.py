import json,pathlib,sys,collections
from PIL import Image,ImageOps,ImageDraw
import numpy as np
R=pathlib.Path(__file__).parent
kind={'apple','banana','orange','carrot'}
def make(root,name,receipt):
 rows=[p for p in json.load(open(root/receipt)) if p['status']=='ok']
 for offset in range(0,len(rows),20):
  part=rows[offset:offset+20];sheet=Image.new('RGB',(960,((len(part)+3)//4)*210),'white');draw=ImageDraw.Draw(sheet)
  for i,r in enumerate(part):
   d=root/'source'/r['id'];im=Image.open(d/'input.jpg').convert('RGB');im.thumbnail((228,176));a=np.array(im).astype(float)
   for m in r['annotations']:
    z=np.array(Image.open(d/m['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST))>0;a[z]=.75*a[z]+.25*np.array((100,230,200) if m['kind'] in kind else (255,100,100))
   x=(i%4)*240;y=(i//4)*210;sheet.paste(Image.fromarray(a.clip(0,255).astype('uint8')),(x+(240-im.width)//2,y));draw.text((x+4,y+179),f'{offset+i:02d} {r["id"]} {",".join(sorted(set(a["kind"] for a in r["annotations"])))}',fill='black')
  sheet.save(root/(name+f'-{offset//20}.jpg'))
 print(name,'images',len(rows),'masks',collections.Counter(a['kind'] for p in rows for a in p['annotations']))
if __name__=='__main__':
 make(R/'prospective','audit','receipts.json')
 if (R/'train-receipts.json').exists():make(R,'train-audit','train-receipts.json')
