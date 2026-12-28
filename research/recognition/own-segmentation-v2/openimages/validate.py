import json,pathlib,collections,hashlib,numpy as np
from PIL import Image,ImageOps
R=pathlib.Path('.');rows=json.load(open('subset-receipt.json'));out=[];counts=collections.Counter();problems=[]
for r in rows:
 if r['status']!='ok':continue
 path=R/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(path/'image.jpg'));W,H=im.size;assert hashlib.sha256((path/'image.jpg').read_bytes()).hexdigest()==r['image_sha256']
 rr=dict(r); good=[]
 for a in r['annotations']:
  p=path/a['MaskPath'];assert hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'];m=np.asarray(Image.open(p).convert('L'))>0;h,w=m.shape;ys,xs=np.where(m);reason=None
  if not len(xs):reason='empty'
  elif abs((w/h)/(W/H)-1)>.05:reason='aspect_mismatch'
  else:
   x0,y0,x1,y1=xs.min()/w,ys.min()/h,(xs.max()+1)/w,(ys.max()+1)/h;bx0,by0,bx1,by1=map(float,(a['BoxXMin'],a['BoxYMin'],a['BoxXMax'],a['BoxYMax']));inter=max(0,min(x1,bx1)-max(x0,bx0))*max(0,min(y1,by1)-max(y0,by0));union=(x1-x0)*(y1-y0)+(bx1-bx0)*(by1-by0)-inter;iou=inter/max(union,1e-10)
   if iou<.20:reason='mask_box_mismatch'
   elif m.mean()<.0007:reason='tiny_mask'
  if reason:problems.append({'image_id':r['image_id'],'mask':a['MaskPath'],'reason':reason});continue
  good.append(dict(a,box_iou=round(float(iou),4),area_fraction=round(float(m.mean()),6)));counts[r['split'],a['class_name']]+=1
 if good:rr['annotations']=good;out.append(rr)
(R/'validated.json').write_text(json.dumps(out,indent=2));(R/'validation-summary.json').write_text(json.dumps({'images':dict(collections.Counter(r['split'] for r in out)),'valid_masks':{f'{k[0]}:{k[1]}':v for k,v in counts.items()},'excluded':problems},indent=2));print(json.dumps(json.load(open('validation-summary.json')),indent=2))
