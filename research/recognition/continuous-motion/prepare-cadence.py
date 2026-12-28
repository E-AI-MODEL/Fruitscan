import os
"""Actual COCO detections on the same real PEAR sequences; no oracle seed box."""
import json,base64,hashlib
from pathlib import Path
from PIL import Image
import numpy as np
R=Path(os.environ.get('EAI_MOTION_SOURCE','/tmp/eai-ownseg'));out=Path(os.environ.get('EAI_MOTION_DIR','/tmp/eai-motion-tracking'));S=160
def b64(a):return base64.b64encode(a.tobytes()).decode()
def read(r):
 ps=[R/'sequence'/r['scene']/v['file'] for v in r['source']]
 assert all(hashlib.sha256(p.read_bytes()).hexdigest()==v['sha256'] for p,v in zip(ps,r['source']))
 return Image.open(ps[0]).convert('RGB'),Image.open(ps[1]).convert('L').point(lambda p:255 if p else 0)
def crop(im,b,mask=False):return np.array(im.crop(b).resize((S,S),Image.Resampling.NEAREST if mask else Image.Resampling.BILINEAR))
def pad(box,w,h,z=.12):
 x,y,bw,bh=box;return tuple(map(int,[max(0,x-bw*z),max(0,y-bh*z),min(w,x+bw*(1+z)),min(h,y+bh*(1+z))]))
def iou(box,gt):
 x,y,w,h=box;a,b,c,d=gt;inter=max(0,min(x+w,c)-max(x,a))*max(0,min(y+h,d)-max(y,b));return inter/max(1,w*h+(c-a)*(d-b)-inter)
r=json.load(open(R/'sequence-manifest.json'));det=json.load(open(out/'actual-browser/actual-results.json'))['results'];det={(x['scene'],x['frame_id']):x for x in det};pairs=[];receipts=[]
for a in r:
 for b in r:
  if a['frame_id']%3 or a['scene']!=b['scene'] or not 1<=b['frame_id']-a['frame_id']<=2:continue
  if not all((a['scene'],fid) in det for fid in range(a['frame_id'],b['frame_id']+1)):continue
  ia,ma=read(a);ib,mb=read(b)
  ds=det[(a['scene'],a['frame_id'])]['predictions'];best=max(ds,key=lambda p:p['score']) if ds else None
  correct=bool(best and best['class']==a['class'] and iou(best['bbox'],ma.getbbox())>=.5)
  receipts.append({'scene':a['scene'],'a':a['frame_id'],'b':b['frame_id'],'eligible':correct,'label':best['class'] if best else None,'score':best['score'] if best else None,'iou':iou(best['bbox'],ma.getbbox()) if best else None})
  if not correct:continue
  bb=pad(best['bbox'],*ia.size);p=crop(ia.convert('RGBA'),bb);q=crop(ib.convert('RGBA'),bb);g=(crop(ma,bb,True)>0).astype('uint8');h=(crop(mb,bb,True)>0).astype('uint8')
  pairs.append({'scene':a['scene'],'class':a['class'],'a':a['frame_id'],'b':b['frame_id'],'box':bb,'width':ia.width,'height':ia.height,'seed_oracle':b64(g),'current_gt':b64(h),'a_rgba':b64(p),'b_rgba':b64(q),'current_gt_visible_fraction':np.sum(h)*((bb[2]-bb[0])*(bb[3]-bb[1]))/S**2/np.sum(np.array(mb)>0)})
(out/'cadence-private.json').write_text(json.dumps(pairs,separators=(',',':')));(out/'cadence-receipts.json').write_text(json.dumps(receipts,indent=2));print('actual eligible initial detector results',len(pairs),'of',len(receipts))
