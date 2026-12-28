"""EAI experimental semantic segmentation, not product runtime. Train only on named source records."""
import argparse, hashlib, json, pathlib, random, time, collections, os
import numpy as np
from PIL import Image,ImageEnhance,ImageOps
from scipy import ndimage as ndi
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models import mobilenet_v3_small

CLASSES=['background','apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']
S=224
ROOT=pathlib.Path(os.environ.get('EAI_RESEARCH_ROOT','./work')).resolve(); SOURCE=pathlib.Path(os.environ.get('EAI_SOURCE_ROOT','./sources')).resolve()

def sha(p):return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def cid(c):return 0 if c=='negative' else CLASSES.index(c)
class Block(nn.Sequential):
 def __init__(self,a,b):super().__init__(nn.Conv2d(a,b,3,padding=1,bias=False),nn.GroupNorm(4,b),nn.SiLU())
class EAIContour(nn.Module):
 def __init__(self,pretrained=False):
  super().__init__(); base=mobilenet_v3_small(weights=None)
  if pretrained:
   weights=torch.load(ROOT/'mobilenet_v3_small.pth',weights_only=True,map_location='cpu');base.load_state_dict(weights,strict=True)
  self.enc=base.features[:12];self.mid=Block(96,64);self.d16=Block(64+48,48);self.d8=Block(48+24,40);self.d4=Block(40+16,24);self.d2=Block(24+16,16);self.out=nn.Conv2d(16,len(CLASSES),1)
 def forward(self,x):
  feats={}; size=x.shape[-2:]
  for i,layer in enumerate(self.enc):
   x=layer(x)
   if i in (0,1,3,8,11):feats[i]=x
  def up(a,b):return F.interpolate(a,size=b.shape[-2:],mode='bilinear',align_corners=False)
  x=self.mid(x);x=self.d16(torch.cat([up(x,feats[8]),feats[8]],1));x=self.d8(torch.cat([up(x,feats[3]),feats[3]],1));x=self.d4(torch.cat([up(x,feats[1]),feats[1]],1));x=self.d2(torch.cat([up(x,feats[0]),feats[0]],1));return F.interpolate(self.out(x),size=size,mode='bilinear',align_corners=False)

def image_tensor(im):
 a=np.asarray(im,dtype=np.float32)/255.;a=(a-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32);return torch.from_numpy(a.transpose(2,0,1).copy())

def largest(mask):
 lab,n=ndi.label(mask);cnt=np.bincount(lab.ravel());cnt[0]=0
 if n==0:return mask
 return ndi.binary_fill_holes(lab==cnt.argmax())

def tight(im,mask):
 bbox=mask.getbbox(); return (im.crop(bbox),mask.crop(bbox)) if bbox else None

def load_sources():
 cut=collections.defaultdict(list);real=[];bg=[];sources=[]
 croprec=json.load(open(SOURCE/'crop-manifest.json'));trainrec=json.load(open(ROOT/'train-manifest.json'))
 for rec in croprec:
  if rec['split']!='train' or 'source' not in rec:continue
  im=Image.open(SOURCE/'crops'/rec['file']).convert('RGB');ma=Image.open(SOURCE/'crops'/rec['mask']).convert('L').point(lambda p:255 if p else 0);p=tight(im,ma)
  if p:cut[cid(rec['category'])].append(p);sources.append({'source':'PEAR crop','category':rec['category'],'instance':rec['instance'],'image':rec['crop_sha256'],'mask_sha256':sha(SOURCE/'crops'/rec['mask']),'raw':rec['source']})
 for rec in json.load(open(SOURCE/'fruits-manifest.json')):
  if 'file' not in rec:continue
  p=SOURCE/'fruits360'/rec['file'];assert sha(p)==rec['sha256'];im=Image.open(p).convert('RGB');a=np.asarray(im,dtype=np.int16);ma=largest((a.min(2)<224)&((a.max(2)-a.min(2)>18)|(a.min(2)<160)));m=Image.fromarray(ma.astype('uint8')*255);pair=tight(im,m)
  if pair:cut[cid(rec['category'])].append(pair);sources.append({'source':'Fruits360 white-background derived mask','category':rec['category'],'instance':rec['instance'],'image':rec['sha256'],'url':rec['url']})
 for rec in trainrec:
  if rec['status']!='ok':continue
  im=Image.open(ROOT/'train'/rec['file']).convert('RGB');m=Image.open(ROOT/'train'/rec['mask']).convert('L').point(lambda p:255 if p else 0);assert im.size==m.size; W,H=im.size
  real.append((im.resize((384,384),Image.Resampling.BILINEAR),m.resize((384,384),Image.Resampling.NEAREST),cid(rec['category'])))
  # Actual negative background tiles, strictly excluding observed specimen mask; no held-out sources.
  for xx,yy in ((0,0),(W//2,0),(0,H//2),(W//2,H//2)):
   box=(xx,yy,min(W,xx+W//2),min(H,yy+H//2))
   if not m.crop(box).getbbox():bg.append(im.crop(box).resize((S,S),Image.Resampling.BILINEAR))
  sources.append({'source':'PEAR supervised full frame','category':rec['category'],'instance':rec['instance'],'raw':rec['source']})
 return cut,real,bg,sources

def tune(im,rng):
 im=ImageEnhance.Brightness(im).enhance(rng.uniform(.65,1.35));im=ImageEnhance.Contrast(im).enhance(rng.uniform(.75,1.25));im=ImageEnhance.Color(im).enhance(rng.uniform(.6,1.25));return im

class SceneFactory:
 def __init__(self,seed=1403):self.rng=random.Random(seed);self.cut,self.real,self.bg,self.sources=load_sources();assert set(self.cut)==set(range(len(CLASSES)));assert self.real and self.bg
 def make(self):
  r=self.rng
  if r.random()<.40:
   im,m,c=r.choice(self.real); W,H=im.size
   # Real full-frame supervision plus randomized crops that include object center.
   if r.random()<.6:
    bb=m.getbbox();cx=(bb[0]+bb[2])/2;cy=(bb[1]+bb[3])/2;size=int(r.uniform(.5,1.0)*W);x=max(0,min(W-size,int(cx-size/2+r.uniform(-.12,.12)*W)));y=max(0,min(H-size,int(cy-size/2+r.uniform(-.12,.12)*H)));box=(x,y,x+size,y+size);im=im.crop(box);m=m.crop(box)
   im=im.resize((S,S),Image.Resampling.BILINEAR);m=m.resize((S,S),Image.Resampling.NEAREST);lab=np.where(np.asarray(m)>0,c,0).astype(np.int64)
   if r.random()<.5:im=ImageOps.mirror(im);lab=lab[:,::-1].copy()
  else:
   im=r.choice(self.bg).copy() if r.random()<.85 else Image.new('RGB',(S,S),tuple(r.randint(30,245) for _ in range(3)))
   labim=Image.new('L',(S,S),0)
   # Explicit synthetic compositions from real foreground masks: only training, not evidence.
   n=r.randint(0,5)
   for _ in range(n):
    c=r.choice(list(self.cut)); obj,m=r.choice(self.cut[c]); ang=r.uniform(-180,180);obj=obj.rotate(ang,Image.Resampling.BILINEAR,expand=True);m=m.rotate(ang,Image.Resampling.NEAREST,expand=True);pair=tight(obj,m)
    if not pair:continue
    obj,m=pair; maxdim=r.randint(40,160 if n>1 else 185);factor=maxdim/max(obj.size);w,h=max(1,int(obj.width*factor)),max(1,int(obj.height*factor));obj=tune(obj.resize((w,h),Image.Resampling.BILINEAR),r);m=m.resize((w,h),Image.Resampling.NEAREST);x=r.randint(-w//5,S-w*4//5);y=r.randint(-h//5,S-h*4//5);im.paste(obj,(x,y),m);labim.paste(c,(x,y,x+w,y+h),m)
   lab=np.asarray(labim,dtype=np.int64)
  return image_tensor(tune(im,r)),torch.from_numpy(lab.copy())

def loss_fn(z,y):
 weights=torch.tensor([.45]+[1.]*9,device=z.device);ce=F.cross_entropy(z,y,weight=weights);p=z.softmax(1);one=F.one_hot(y,len(CLASSES)).permute(0,3,1,2).float();inter=(p*one).sum((0,2,3));den=(p+one).sum((0,2,3));present=one.sum((0,2,3))>0;dice=1-(2*inter[present]+1)/(den[present]+1);return ce+.4*dice.mean()

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--epochs',type=int,default=5);ap.add_argument('--steps',type=int,default=65);ap.add_argument('--batch',type=int,default=8);a=ap.parse_args();torch.manual_seed(1403);torch.set_num_threads(5);factory=SceneFactory();print('Training sources',collections.Counter(x['source'] for x in factory.sources),'cutout counts',{CLASSES[k]:len(v) for k,v in factory.cut.items()},'real',len(factory.real),'bg',len(factory.bg),flush=True)
 (ROOT/'source-receipt.json').write_text(json.dumps({'classes':CLASSES,'seed':1403,'sources':factory.sources,'backbone_sha256':sha(ROOT/'mobilenet_v3_small.pth'),'train_args':vars(a)},indent=2));model=EAIContour(True);opt=torch.optim.AdamW([{'params':model.enc.parameters(),'lr':1.5e-4},{'params':[p for n,p in model.named_parameters() if not n.startswith('enc.')],'lr':1.3e-3}],weight_decay=1e-4);history=[]
 for epoch in range(a.epochs):
  model.train();start=time.time();ls=[]
  for i in range(a.steps):
   pairs=[factory.make() for _ in range(a.batch)];x=torch.stack([p[0] for p in pairs]);y=torch.stack([p[1] for p in pairs]);opt.zero_grad(set_to_none=True);l=loss_fn(model(x),y);l.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()));
   if (i+1)%20==0:print('step',epoch+1,i+1,'loss',round(np.mean(ls[-20:]),3),'elapsed',round(time.time()-start),flush=True)
  history.append({'epoch':epoch+1,'mean_training_loss':float(np.mean(ls)),'seconds':time.time()-start});torch.save(model.state_dict(),ROOT/'ownseg.pth');(ROOT/'training-history.json').write_text(json.dumps(history,indent=2));print('epoch',history[-1],flush=True)
if __name__=='__main__':main()
