import json,re,hashlib,io,pathlib,urllib.request,urllib.parse,concurrent.futures,collections
from PIL import Image,ImageOps,ImageDraw
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');pin='0e643ac3c54da713c2bce0307d6e725f35e821e2';tree=json.load(open(V/'multi-tree.json'));assert tree['sha']==pin and not tree['truncated']
old={x['file'].lower() for x in json.load(open(V/'phone-receipt.json')) if x.get('status')=='ok'}
for f in ['/tmp/eai-ownseg/holdout-manifest.json','/tmp/3dscan-automatic/test-manifest.json']:
 old|={pathlib.Path(x.get('file','')).name.lower() for x in json.load(open(f)) if isinstance(x,dict)}
groups=collections.defaultdict(list)
for x in tree['tree']:
 p=x['path'];name=pathlib.Path(p).name
 if x['type']!='blob' or not name.lower().endswith(('.jpg','.jpeg','.png')) or name.lower() in old or x.get('size',0)>6_000_000:continue
 prefix=re.sub(r'[_ -]?\d+\.[a-zA-Z]+$','',name).lower().removesuffix('.jpg');groups[prefix].append(x)
print('groups',sorted(groups),flush=True)
# independent files not necessarily physical specimens. Freeze selection before inference.
keys=['apple_banana_lemon','apple_orange','apple_pear_pumpkin','apple_pepper_grapefruit','banana_orange','banana_pepper_tomato','cabbage_carrot_cucumber_onion','cucumber_pear_tomato','garlic_lemon_nectarine_orange_tomato','orange_watermelon_cantaloupe','pear_plum','pepper_zucchini']
rows=[]
for k in keys:
 xs=sorted(groups[k],key=lambda x:hashlib.sha256(('EAI-light-v1:'+x['path']).encode()).hexdigest())
 for x in xs[:1]:rows.append({'group':k,'path':x['path'],'blob':x['sha'],'expected_size':x['size']})
(R/'phone-mixed-plan.json').write_text(json.dumps(rows,indent=2));(R/'phone').mkdir(exist_ok=True)
def fetch(r):
 p=r['path'];url='https://raw.githubusercontent.com/fruits-360/fruits-360-multi/'+pin+'/'+urllib.parse.quote(p);out=dict(r,url=url)
 try:
  with urllib.request.urlopen(url,timeout=18) as res:b=res.read(6_000_001)
  assert len(b)==r['expected_size'];assert hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()==r['blob'];im=Image.open(io.BytesIO(b));im.verify()
  file=R/'phone'/pathlib.Path(p).name;file.write_bytes(b);out.update(status='ok',sha256=hashlib.sha256(b).hexdigest(),bytes=len(b),file=file.name)
 except Exception as e:out.update(status='failed',error=str(e))
 return out
with concurrent.futures.ThreadPoolExecutor(4) as t:receipts=list(t.map(fetch,rows))
(R/'phone-mixed-receipt.json').write_text(json.dumps(receipts,indent=2));print('phone',collections.Counter(x['status'] for x in receipts),flush=True)
# Contact sheet uses aspect-preserving placement; coordinate grid in actual normalized image.
valid=[x for x in receipts if x['status']=='ok'];cw,ch=330,300;sheet=Image.new('RGB',(cw*3,ch*((len(valid)+2)//3)),(255,255,255));d=ImageDraw.Draw(sheet)
for i,r in enumerate(valid):
 im=ImageOps.exif_transpose(Image.open(R/'phone'/r['file'])).convert('RGB');im.thumbnail((320,260));x=(i%3)*cw+5;y=(i//3)*ch+25;sheet.paste(im,(x,y));d.text((x,y-20),f'{i}: {r["file"]}',fill=(0,0,0))
 for t in range(1,10):
  xx=x+im.width*t/10;yy=y+im.height*t/10;d.line((xx,y,xx,y+im.height),fill=(160,160,160),width=1);d.line((x,yy,x+im.width,yy),fill=(160,160,160),width=1)
sheet.save(R/'phone-mixed-contact.jpg',quality=90)
