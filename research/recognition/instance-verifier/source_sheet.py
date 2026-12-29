import pathlib,json,math
from PIL import Image,ImageDraw,ImageOps
R=pathlib.Path(__file__).parent
rows=[x for x in json.load(open(R/'receipts.json')) if x['status']=='ok']
for batch in range(0,len(rows),20):
 items=rows[batch:batch+20];sheet=Image.new('RGB',(960,math.ceil(len(items)/4)*160),'white');d=ImageDraw.Draw(sheet)
 for n,r in enumerate(items):
  x=(n%4)*240;y=(n//4)*160;im=Image.open(R/'source'/r['id']/'input.jpg').convert('RGB');im.thumbnail((232,130));sheet.paste(im,(x,y+20));d.text((x+2,y+2),f'{batch+n} {r["id"]} {r["mode"]}',fill='black')
 sheet.save(R/f'test-source-{batch//20}.jpg',quality=90)
