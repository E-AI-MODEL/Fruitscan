"""Expand own EAIContour on rights-attributed real Open Images instance masks.
Unannotated pixels in this source are ignored, never assumed background.
"""
import argparse,collections,hashlib,json,pathlib,random,time
import numpy as np
from PIL import Image,ImageOps
import torch
from torch import nn
from torch.nn import functional as F
from train import ROOT,CLASSES,S,SceneFactory,EAIContour,cid,tight,image_tensor,tune,sha

def load_oi():
 p=ROOT/'openimages';rows=json.load(open(p/'validated.json'));by=collections.defaultdict(list);cuts=collections.defaultdict(list);records=[]
 for r in rows:
  if r['split']!='train':continue
  q=p/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB');im.thumbnail((512,512));W,H=im.size
  lab=np.full((H,W),255,np.uint8);covered=np.zeros((H,W),bool);conflict=np.zeros((H,W),bool);classes=set()
  for a in r['annotations']:
   m=Image.open(q/a['MaskPath']).convert('L').resize((W,H),Image.Resampling.NEAREST);m=m.point(lambda v:255 if v else 0);arr=np.asarray(m)>0;c=cid(a['class_name']);conflict|=covered&arr&(lab!=c);lab[arr]=c;covered|=arr;classes.add(c)
   pair=tight(im,m)
   if pair:cuts[c].append(pair)
  lab[conflict]=255;labim=Image.fromarray(lab);item=(im,labim,r['image_id'])
  for c in classes:by[c].append(item)
  records.append({'image_id':r['image_id'],'image_sha256':r['image_sha256'],'mask_hashes':[a['sha256'] for a in r['annotations']]})
 return by,cuts,records
class ExpandedFactory(SceneFactory):
 def __init__(self):
  super().__init__(seed=2403);self.oi,self.oi_cuts,self.oi_records=load_oi()
  for k,v in self.oi_cuts.items():self.cut[k]+=v
 def make(self):
  r=self.rng
  if r.random()>.52:return super().make()
  c=r.choice(list(self.oi)); im,m,_=r.choice(self.oi[c]);W,H=im.size
  if r.random()<.55:
   mask=np.asarray(m)==c;ys,xs=np.where(mask)
   if len(xs):
    idx=r.randrange(len(xs));cx,cy=xs[idx],ys[idx];ww=max(24,int(W*r.uniform(.58,1)));hh=max(24,int(H*r.uniform(.58,1)));x=max(0,min(W-ww,cx-ww//2));y=max(0,min(H-hh,cy-hh//2));box=(x,y,x+ww,y+hh);im=im.crop(box);m=m.crop(box)
  im=im.resize((S,S),Image.Resampling.BILINEAR);m=m.resize((S,S),Image.Resampling.NEAREST)
  if r.random()<.5:im=ImageOps.mirror(im);m=ImageOps.mirror(m)
  return image_tensor(tune(im,r)),torch.from_numpy(np.asarray(m,dtype=np.int64).copy())

def loss_fn(z,y):
 valid=y!=255
 if not valid.any():return z.sum()*0
 ce=F.cross_entropy(z,y,weight=torch.tensor([.45]+[1.]*9,device=z.device),ignore_index=255);p=z.softmax(1)*valid[:,None];one=F.one_hot(y.masked_fill(~valid,0),len(CLASSES)).permute(0,3,1,2).float()*valid[:,None];inter=(p*one).sum((0,2,3));den=(p+one).sum((0,2,3));present=one.sum((0,2,3))>0;return ce+.4*(1-(2*inter[present]+1)/(den[present]+1)).mean()

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--epochs',type=int,default=5);ap.add_argument('--steps',type=int,default=65);ap.add_argument('--batch',type=int,default=8);a=ap.parse_args();torch.manual_seed(2403);torch.set_num_threads(5);factory=ExpandedFactory();print('OI full images',len(factory.oi_records),'per-class scenes',{CLASSES[k]:len(v) for k,v in factory.oi.items()},'cutouts',{CLASSES[k]:len(v) for k,v in factory.cut.items()},flush=True)
 model=EAIContour(False);model.load_state_dict(torch.load(ROOT/'ownseg.pth',weights_only=True,map_location='cpu'));opt=torch.optim.AdamW([{'params':model.enc.parameters(),'lr':1.4e-4},{'params':[p for n,p in model.named_parameters() if not n.startswith('enc.')],'lr':9e-4}],weight_decay=1e-4);h=[]
 (ROOT/'v2-receipt.json').write_text(json.dumps({'seed':2403,'classes':CLASSES,'args':vars(a),'parent_model_sha256':sha(ROOT/'ownseg.pth'),'openimages_validated_sha256':sha(ROOT/'openimages'/'validated.json'),'openimages_train_records':factory.oi_records,'ignore_unannotated':True},indent=2))
 for epoch in range(a.epochs):
  model.train();start=time.time();ls=[]
  for i in range(a.steps):
   pairs=[factory.make() for _ in range(a.batch)];x=torch.stack([p[0] for p in pairs]);y=torch.stack([p[1] for p in pairs]);opt.zero_grad(set_to_none=True);l=loss_fn(model(x),y);l.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()));
   if (i+1)%20==0:print('step',epoch+1,i+1,'loss',round(np.mean(ls[-20:]),3),'elapsed',round(time.time()-start),flush=True)
  h.append({'epoch':epoch+1,'mean_training_loss':float(np.mean(ls)),'seconds':time.time()-start});torch.save(model.state_dict(),ROOT/'ownseg-v2.pth');(ROOT/'training-history-v2.json').write_text(json.dumps(h,indent=2));print('epoch',h[-1],flush=True)
if __name__=='__main__':main()
