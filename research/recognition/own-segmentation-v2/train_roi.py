"""Class-agnostic contour candidate: a box proposal is required, never a class claim."""
import collections,json,random,time,hashlib
from PIL import Image,ImageOps
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from train import ROOT,SOURCE,EAIContour,image_tensor,tune,sha
ROI=160

def load_pairs():
 out=[];classes=collections.defaultdict(list)
 for r in json.load(open(ROOT/'train-manifest.json')):
  if r['status']!='ok':continue
  im=Image.open(ROOT/'train'/r['file']).convert('RGB');im.thumbnail((512,512));m=Image.open(ROOT/'train'/r['mask']).convert('L').resize(im.size,Image.Resampling.NEAREST);m=m.point(lambda v:255 if v else 0);classes[r['category']].append((im,m));out.append(('PEAR',r['instance'],r['file']))
 p=ROOT/'openimages'
 for r in json.load(open(p/'validated.json')):
  if r['split']!='train':continue
  q=p/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB');im.thumbnail((512,512))
  for a in r['annotations']:
   m=Image.open(q/a['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST).point(lambda v:255 if v else 0)
   if m.getbbox():classes[a['class_name']].append((im,m));out.append(('Open Images',r['image_id'],a['MaskPath']))
 return classes,out

def crop(im,m,rng=None):
 box=m.getbbox();assert box;x0,y0,x1,y1=box;w=x1-x0;h=y1-y0; W,H=im.size
 if rng:
  margins=[rng.uniform(-.06,.28) for _ in range(4)]
 else:margins=[.12]*4
 box=(max(0,int(x0-w*margins[0])),max(0,int(y0-h*margins[1])),min(W,int(x1+w*margins[2]+.5)),min(H,int(y1+h*margins[3]+.5)))
 im=im.crop(box).resize((ROI,ROI),Image.Resampling.BILINEAR);m=m.crop(box).resize((ROI,ROI),Image.Resampling.NEAREST)
 if rng and rng.random()<.5:im=ImageOps.mirror(im);m=ImageOps.mirror(m)
 return im,m,box

def model_init(parent=True):
 model=EAIContour(False)
 if parent:model.load_state_dict(torch.load(ROOT/'ownseg-v2.pth',weights_only=True,map_location='cpu'),strict=True)
 model.out=nn.Conv2d(16,2,1);return model

def main():
 torch.manual_seed(3201);torch.set_num_threads(5);rng=random.Random(3201);pairs,records=load_pairs();model=model_init();opt=torch.optim.AdamW([{'params':model.enc.parameters(),'lr':1.3e-4},{'params':[p for n,p in model.named_parameters() if not n.startswith('enc.')],'lr':9e-4}],weight_decay=1e-4);h=[];print('real training masks',len(records),{k:len(v) for k,v in pairs.items()},flush=True)
 (ROOT/'roi-receipt.json').write_text(json.dumps({'seed':3201,'parent_sha256':sha(ROOT/'ownseg-v2.pth'),'real_masks':records,'note':'No synthetic training. Uniform source class sampler; ROI box jitter only.'},indent=2))
 for ep in range(5):
  t=time.time();ls=[];model.train()
  for i in range(60):
   x=[];y=[]
   for _ in range(10):
    c=rng.choice(list(pairs));im,m=rng.choice(pairs[c]);im,m,_=crop(im,m,rng);x.append(image_tensor(tune(im,rng)));y.append(torch.from_numpy((np.asarray(m)>0).astype(np.int64)))
   xx=torch.stack(x);yy=torch.stack(y);opt.zero_grad(set_to_none=True);z=model(xx);ce=F.cross_entropy(z,yy);p=z.softmax(1)[:,1];dice=1-(2*(p*yy).sum()+1)/(p.sum()+yy.sum()+1);l=ce+.5*dice;l.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()))
  h.append({'epoch':ep+1,'mean_training_loss':float(np.mean(ls)),'seconds':time.time()-t});torch.save(model.state_dict(),ROOT/'roi.pth');(ROOT/'roi-history.json').write_text(json.dumps(h,indent=2));print(h[-1],flush=True)
if __name__=='__main__':main()
