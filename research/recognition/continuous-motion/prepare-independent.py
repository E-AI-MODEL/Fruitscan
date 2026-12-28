import os
"""Private transforms of frozen actual detector crops, no training or synthetic performance claims."""
import json,base64,hashlib,math
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
S=160;root=Path(os.environ.get('EAI_MOTION_SOURCE','/tmp/eai-ownseg'))/'browser';out=Path(os.environ.get('EAI_MOTION_DIR','/tmp/eai-motion-tracking'))
cases={c['scene']:c for c in json.load(open(root/'pear/cases.json'))}
results=json.load(open(Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-recognition-broad'))/'refine-results.json'))['results']
def b64(a):return base64.b64encode(np.asarray(a).tobytes()).decode()
def data(im,box,resample):return im.crop(tuple(box)).resize((S,S),resample)
test=[];positives=[]
for r in results:
 if r['dataset']!='PEAR' or r['scene'] in ['scene_006_0','scene_020_0']:continue
 valid=[p for p in r['proposals'] if p.get('accepted') and p.get('registration_valid') and p['label']==r['expected'] and p.get('mask_iou',0)>=.5]
 if not valid:continue
 p=max(valid,key=lambda p:p['mask_iou']);info=cases[r['scene']];src=data(Image.open(root/info['photo']).convert('RGBA'),p['crop_box'],Image.Resampling.BILINEAR);gt=data(Image.open(root/info['gt']).convert('L'),p['crop_box'],Image.Resampling.NEAREST);positives.append((r,p,src,gt))
def warp(im,theta,scale,dx,dy,is_mask):
 a=math.cos(theta)/scale;b=math.sin(theta)/scale;cx=cy=(S-1)/2;mat=(a,b,cx-a*(cx+dx)-b*(cy+dy),-b,a,cy+b*(cx+dx)-a*(cy+dy))
 return im.transform((S,S),Image.Transform.AFFINE,mat,Image.Resampling.NEAREST if is_mask else Image.Resampling.BILINEAR,fillcolor=0 if is_mask else (175,175,175,255))
for i,(r,p,src,gt) in enumerate(positives):
 for v,theta,scale,dx,dy in [('translate',0,1,6,-5),('rotate',.07,1.02,-4,4),('combined',-.10,1.04,10,5)]:
  dst=warp(src,theta,scale,dx,dy,False);g=warp(gt,theta,scale,dx,dy,True)
  test.append({'scene':r['scene'],'class':r['expected'],'a':0,'b':v,'box':p['crop_box'],'current_gt_visible_fraction':float((np.asarray(g)>0).sum()/max(1,(np.asarray(gt)>0).sum())/scale**2),'seed_oracle':b64((np.asarray(gt)>0).astype('uint8')),'current_gt':b64((np.asarray(g)>0).astype('uint8')),'a_rgba':b64(src),'b_rgba':b64(dst),'test_kind':'positive'})
 # Occlusion covers half of object in its current view. An unrelated crop
 # (next specimen) is another negative, not false training data.
 bb=gt.getbbox();dst=src.copy();d=ImageDraw.Draw(dst);d.rectangle((bb[0],bb[1],(bb[0]+bb[2])//2,bb[3]),fill=(21,21,21,255))
 rep=positives[(i+1)%len(positives)][2]
 for v,img in [('occluded',dst),('replaced',rep)]:
  test.append({'scene':r['scene'],'class':r['expected'],'a':0,'b':v,'box':p['crop_box'],'current_gt_visible_fraction':0,'seed_oracle':b64((np.asarray(gt)>0).astype('uint8')),'current_gt':b64(np.zeros((S,S),dtype='uint8')),'a_rgba':b64(src),'b_rgba':b64(img),'test_kind':'negative'})
(out/'independent-private.json').write_text(json.dumps(test,separators=(',',':')));print('actual eligible distinct specimens',len(positives),'positive variants',len(positives)*3,'negative',len(positives)*2)
