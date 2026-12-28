import os
"""Independent image groups not used for motion threshold development.
Ground-truth crops isolate propagation; these are synthetic motion/occlusion tests."""
import json,base64,hashlib,math
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
import numpy as np
S=160;root=Path(os.environ.get('EAI_MOTION_SOURCE','/tmp/eai-ownseg'))/'openimages';out=Path(os.environ.get('EAI_MOTION_DIR','/tmp/eai-motion-tracking'))
def b64(a):return base64.b64encode(np.asarray(a).tobytes()).decode()
def warp(im,theta,scale,dx,dy,is_mask):
 a=math.cos(theta)/scale;b=math.sin(theta)/scale;cx=cy=(S-1)/2;mat=(a,b,cx-a*(cx+dx)-b*(cy+dy),-b,a,cy+b*(cx+dx)-a*(cy+dy))
 return im.transform((S,S),Image.Transform.AFFINE,mat,Image.Resampling.NEAREST if is_mask else Image.Resampling.BILINEAR,fillcolor=0 if is_mask else (175,175,175,255))
items=[]
for r in json.load(open(root/'validated.json')):
 if r['split']!='holdout':continue
 d=root/'selected'/r['image_id'];p=d/'image.jpg';assert hashlib.sha256(p.read_bytes()).hexdigest()==r['image_sha256'];im=ImageOps.exif_transpose(Image.open(p)).convert('RGBA')
 for a in r['annotations']:
  if a['class_name']=='negative':continue
  p=d/a['MaskPath'];assert hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'];gt=Image.open(p).convert('L').resize(im.size,Image.Resampling.NEAREST).point(lambda x:255 if x else 0);bb=gt.getbbox();x,y,x1,y1=bb;w=x1-x;h=y1-y;crop=(max(0,int(x-.12*w)),max(0,int(y-.12*h)),min(im.width,int(x1+.12*w)),min(im.height,int(y1+.12*h)));src=im.crop(crop).resize((S,S),Image.Resampling.BILINEAR);gt=gt.crop(crop).resize((S,S),Image.Resampling.NEAREST);items.append((r,a,crop,src,gt))
rows=[]
for i,(r,a,bb,src,gt) in enumerate(items):
 for v,theta,scale,dx,dy in [('translate',0,1,6,-5),('rotate',-.10,1.04,10,5)]:
  dst=warp(src,theta,scale,dx,dy,False);g=warp(gt,theta,scale,dx,dy,True)
  rows.append({'scene':r['image_id'],'class':a['class_name'],'instance':a['MaskPath'],'a':0,'b':v,'box':bb,'current_gt_visible_fraction':float((np.asarray(g)>0).sum()/max(1,(np.asarray(gt)>0).sum())/scale**2),'seed_oracle':b64((np.asarray(gt)>0).astype('uint8')),'current_gt':b64((np.asarray(g)>0).astype('uint8')),'a_rgba':b64(src),'b_rgba':b64(dst),'test_kind':'positive'})
 # Different colour/texture occluder, and a distinct specimen replacement.
 gbox=gt.getbbox();dst=src.copy();d=ImageDraw.Draw(dst);d.rectangle((gbox[0],gbox[1],(gbox[0]+gbox[2])//2,gbox[3]),fill=(14,25,31,255))
 other=next(j for j in items[i+1:]+items[:i] if j[0]['image_id']!=r['image_id'])[3]
 for v,img in [('occluded',dst),('replaced',other)]:
  rows.append({'scene':r['image_id'],'class':a['class_name'],'instance':a['MaskPath'],'a':0,'b':v,'box':bb,'current_gt_visible_fraction':0,'seed_oracle':b64((np.asarray(gt)>0).astype('uint8')),'current_gt':b64(np.zeros((S,S),dtype='uint8')),'a_rgba':b64(src),'b_rgba':b64(img),'test_kind':'negative'})
(out/'oi-motion-private.json').write_text(json.dumps(rows,separators=(',',':')));print('distinct images',len({r['image_id'] for r,a,b,s,g in items}),'annotated specimens',len(items),'cases',len(rows))
