import os,json,hashlib,base64,sys,time,pathlib
from PIL import Image
import numpy as np
R=pathlib.Path(os.environ.get('EAI_MOTION_SOURCE','/tmp/eai-ownseg'));out=pathlib.Path(os.environ.get('EAI_MOTION_DIR','/tmp/eai-motion-tracking'));S=160
def b64(a):return base64.b64encode(a.tobytes()).decode()
def read(r):
 ps=[R/'sequence'/r['scene']/v['file'] for v in r['source']]
 assert all(hashlib.sha256(p.read_bytes()).hexdigest()==v['sha256'] for p,v in zip(ps,r['source']))
 return Image.open(ps[0]).convert('RGB'),Image.open(ps[1]).convert('L').point(lambda p:255 if p else 0)
def crop(im,b,mask=False):return np.array(im.crop(b).resize((S,S),Image.Resampling.NEAREST if mask else Image.Resampling.BILINEAR))
def pad(box,w,h,z=.12):
 x,y,x1,y1=box;bw=x1-x;bh=y1-y;return tuple(map(int,[max(0,x-bw*z),max(0,y-bh*z),min(w,x1+bw*z),min(h,y1+bh*z)]))
model=R/'browser/roi.onnx';assert hashlib.sha256(model.read_bytes()).hexdigest()=='f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72'
r=json.load(open(R/'sequence-manifest.json'));pairs=[]
for i in range(len(r)-1):
 a,b=r[i:i+2]
 if a['scene']!=b['scene'] or b['frame_id']!=a['frame_id']+1:continue
 ia,ma=read(a);ib,mb=read(b)
 for padding in [.12]:
  bb=pad(ma.getbbox(),*ia.size,padding);p=crop(ia.convert('RGBA'),bb);q=crop(ib.convert('RGBA'),bb);g=(crop(ma,bb,True)>0).astype('uint8');h=(crop(mb,bb,True)>0).astype('uint8')
  pairs.append({'scene':a['scene'],'class':a['class'],'a':a['frame_id'],'b':b['frame_id'],'box':bb,'width':ia.width,'height':ia.height,'seed_oracle':b64(g),'current_gt':b64(h),'a_rgba':b64(p),'b_rgba':b64(q),'current_gt_visible_fraction':np.sum(h)*((bb[2]-bb[0])*(bb[3]-bb[1]))/S**2/np.sum(np.array(mb)>0)})
(out/'pairs-private.json').write_text(json.dumps(pairs,separators=(',',':')));print('pairs',len(pairs))
