import pathlib,json,hashlib,collections
from PIL import Image,ImageOps,ImageDraw
from scipy.fft import dctn
import numpy as np
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');S=pathlib.Path('/tmp/eai-ownseg');P=pathlib.Path('/tmp/3dscan-automatic')
def signature(p):
 im=ImageOps.exif_transpose(Image.open(p)).convert('L').resize((32,32),Image.Resampling.LANCZOS);a=dctn(np.asarray(im,dtype=float),norm='ortho')[:8,:8].reshape(-1);return a>np.median(a[1:]),hashlib.sha256(p.read_bytes()).hexdigest()
old=[]
def add(p,label):
 if p.is_file():old.append((label,*signature(p)))
for a in json.load(open(S/'train-manifest.json')):
 if a['status']=='ok':add(S/'train'/a['file'],'train PEAR:'+a['file'])
for a in json.load(open(P/'fruits-manifest.json')):
 if 'file'in a:add(P/'fruits360'/a['file'],'train Fruits360:'+a['file'])
for a in json.load(open(S/'openimages'/'validated.json')):
 if a.get('status')=='ok':add(S/'openimages'/'selected'/a['image_id']/'image.jpg','OI:'+a['image_id'])
for a in json.load(open(V/'oi-receipts.json')):
 if a.get('status')=='ok':add(V/'oi'/a['image_id']/'image.jpg','OI:'+a['image_id'])
for a in json.load(open(S/'holdout-manifest.json')):
 if a.get('status')=='ok':add(S/'holdout'/a['file'],'old phone:'+a['file'])
for a in json.load(open(V/'phone-receipt.json')):
 if a.get('status')=='ok':add(V/'phone'/a['file'],'prior phone:'+a['file'])
rr=json.load(open(R/'phone-annotations.json'));suspects=[];within=[];nn=[]
for a in rr:
 p=R/'phone'/a['file'];h,s=signature(p);assert s==a['sha256'];
 for label,hh,ss in old:
  d=int(np.sum(h!=hh));
  if s==ss or d<=4:suspects.append({'new':a['file'],'prior':label,'distance':d,'exact':s==ss})
 for label,hh,ss in nn:
  d=int(np.sum(h!=hh));
  if s==ss or d<=4:within.append({'new':a['file'],'previous':label,'distance':d,'exact':s==ss})
 nn.append((a['file'],h,s))
exclude={x['new'] for x in suspects+within};out={'prior_image_count':len(old),'new_image_count':len(rr),'cross_suspects':suspects,'within_suspects':within,'excluded':sorted(exclude)};(R/'phone-overlap-audit.json').write_text(json.dumps(out,indent=2));print(out)
# Annotation overlay visual audit, no model output shown.
for page in range((len(rr)+8)//9):
 v=rr[page*9:page*9+9];cw,ch=355,320;sheet=Image.new('RGB',(cw*3,ch*((len(v)+2)//3)),(255,255,255));d=ImageDraw.Draw(sheet)
 for i,a in enumerate(v):
  im=ImageOps.exif_transpose(Image.open(R/'phone'/a['file'])).convert('RGB');im.thumbnail((340,290));x=(i%3)*cw+5;y=(i//3)*ch+23;sheet.paste(im,(x,y));d.text((x,y-18),a['file']+(' EXCLUDED' if a['file'] in exclude else ''),fill='black')
  for p in a['points']:
   xx=x+p['u']*im.width;yy=y+p['v']*im.height;col='cyan' if p['label'] in ('apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin') else 'yellow';d.ellipse((xx-4,yy-4,xx+4,yy+4),outline='black',fill=col,width=1);d.text((xx+5,yy-6),p['label'][:2],fill='black',stroke_width=1,stroke_fill='white')
 sheet.save(R/f'annotation-audit-{page}.jpg',quality=90)
