import json,math
from PIL import Image,ImageDraw
from pathlib import Path
R=Path(__file__).parent
rows=[r for r in json.load(open(R/'extra-crops.json')) if r['origin']=='proposal']
for batch in range(0,len(rows),48):
 items=rows[batch:batch+48];sheet=Image.new('RGB',(960,math.ceil(len(items)/8)*106),'#eee');d=ImageDraw.Draw(sheet)
 for n,r in enumerate(items):
  x=(n%8)*120;y=(n//8)*106;im=Image.open(R/'extra-crops'/(r['name']+'.jpg'));im.thumbnail((116,80));sheet.paste(im,(x,y+20));d.text((x+1,y+1),f'{batch+n} {r["split"][0]} {r["label"][:6]}',fill='black')
 sheet.save(R/f'extra-proposals-{batch//48}.jpg',quality=90)
(R/'extra-proposals-index.json').write_text(json.dumps([r['name'] for r in rows]))
