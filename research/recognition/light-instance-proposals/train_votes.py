"""Class-independent dense center-voting candidate, real annotated mask supervision only.
This differs materially from the sparse-centre experiment: every valid interior pixel has a box target.
Negative masks are explicit supplied out-of-scope labels, all other pixels ignored.
"""
import train as b
import os,sys,pathlib,math,json,time,random,hashlib,collections
from PIL import Image,ImageOps
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.data import DataLoader
from torchvision.models import mobilenet_v3_small
from scipy.ndimage import maximum_filter, gaussian_filter
G=b.GRID;R=b.R
class VoteNet(nn.Module):
 def __init__(self):
  super().__init__();base=mobilenet_v3_small(weights=None);base.load_state_dict(torch.load(b.S/'mobilenet_v3_small.pth',weights_only=True,map_location='cpu'));self.enc=base.features[:12];self.lat=nn.ModuleList([nn.Conv2d(c,40,1) for c in (16,24,48,96)]);self.fuse=nn.Sequential(b.Block(40,64),b.Block(64,48));self.cls=nn.Conv2d(48,1,1);self.reg=nn.Conv2d(48,4,1);nn.init.constant_(self.cls.bias,-1)
 def forward(self,x):
  mean=x.new_tensor([.485,.456,.406]).view(1,3,1,1);std=x.new_tensor([.229,.224,.225]).view(1,3,1,1);x=(x-mean)/std;fs=[]
  for i,m in enumerate(self.enc):
   x=m(x)
   if i in (1,3,8,11):fs.append(x)
  s=fs[0].shape[-2:];f=sum(F.interpolate(l(x),size=s,mode='nearest') for l,x in zip(self.lat,fs));f=self.fuse(f);return torch.cat((self.cls(f),self.reg(f)),dim=1)
class Data(b.Data):
 def __getitem__(self,i):
  g,im,mm,s=self.rows[i];im=im.copy();masks=[(l,a.copy()) for l,a in mm]
  if self.aug:
   if random.random()<.5:im=im[:,::-1].copy();masks=[(l,a[:,::-1].copy()) for l,a in masks]
   if random.random()<.15:im=im[::-1].copy();masks=[(l,a[::-1].copy()) for l,a in masks]
   if random.random()<.7:
    sx,sy=random.randint(-7,7),random.randint(-7,7)
    def shift(a,x,y):
     z=np.roll(a,(y,x),axis=(0,1));
     if x>0:z[:,:x]=0
     elif x<0:z[:,x:]=0
     if y>0:z[:y]=0
     elif y<0:z[y:]=0
     return z
    im=shift(im,sx*4,sy*4);masks=[(l,shift(a,sx,sy)) for l,a in masks]
   if random.random()<.8:im=np.clip(im.astype(np.float32)*random.uniform(.72,1.30)+random.uniform(-18,18),0,255).astype(np.uint8)
  y=np.full((G,G),-1,np.float32);reg=np.zeros((4,G,G),np.float32);count=np.zeros((G,G),np.uint8);weights=np.zeros((G,G),np.float32);targets=[]
  for l,a in masks:
   if l=='negative':y[a]=0
  for l,a in masks:
   yy,xx=np.where(a)
   if not len(xx):continue
   x0,x1,y0,y1=xx.min(),xx.max()+1,yy.min(),yy.max()+1;targets.append({'label':l,'bbox':[float(x0),float(y0),float(x1),float(y1)]})
   if l=='negative':continue
   cx=(x0+x1)/2;cy=(y0+y1)/2;w=x1-x0;h=y1-y0
   y[a]=1;count[a]+=1;weights[a]=1/max(1,np.sqrt(len(xx)))
   # Pixel-to-center displacement scaled by grid; normalized width/height in logs.
   reg[0,yy,xx]=(cx-(xx+.5))/G;reg[1,yy,xx]=(cy-(yy+.5))/G;reg[2,yy,xx]=math.log(max(w,1)/G);reg[3,yy,xx]=math.log(max(h,1)/G)
  y[count>1]=-1;weights[count>1]=0
  return torch.from_numpy(im.transpose(2,0,1).copy()).float()/255,torch.from_numpy(y),torch.from_numpy(reg),torch.from_numpy(weights),json.dumps(targets),s

def loss(z,y,t,w):
 p=z[:,0];known=y>=0;fg=y==1;ng=y==0;prob=p.sigmoid();pos=(-(1-prob[fg])**2*F.logsigmoid(p[fg])).mean() if fg.any() else p.sum()*0;neg=(-(prob[ng])**2*F.logsigmoid(-p[ng])).mean() if ng.any() else p.sum()*0
 # normalized center loss (larger weight), and log size. Balance each mask approximately.
 rr=F.smooth_l1_loss(z[:,1:3],t[:,:2],reduction='none',beta=.025).sum(1)*6+F.smooth_l1_loss(z[:,3:],t[:,2:],reduction='none',beta=.25).sum(1)
 box=(rr*w).sum()/w.sum().clamp(min=1);return pos+1.5*neg+.65*box

def proposals(z,cut,cap):
 p=1/(1+np.exp(-np.clip(z[0],-30,30)));yy,xx=np.where(p>=cut);out=[]
 if not len(xx):return out
 dx,dy,lw,lh=z[1:,yy,xx];cx=np.clip(xx+.5+dx*G,0,G-1e-4);cy=np.clip(yy+.5+dy*G,0,G-1e-4);w=np.exp(np.clip(lw,-np.log(G),0))*G;h=np.exp(np.clip(lh,-np.log(G),0))*G
 weights=p[yy,xx]/np.maximum(1,np.sqrt(w*h));ix=np.floor(cx).astype(int);iy=np.floor(cy).astype(int);votes=np.zeros((G,G),float);np.add.at(votes,(iy,ix),weights);votes=gaussian_filter(votes,.8);yp,xp=np.where((votes==maximum_filter(votes,size=3))&(votes>0));order=np.argsort(votes[yp,xp])[::-1]
 for j in order:
  x,y=xp[j]+.5,yp[j]+.5;dist=np.hypot(cx-x,cy-y);idx=np.flatnonzero(dist<=2.25)
  if len(idx)<2:continue
  # Separate scale families around the same voted location to avoid combining nested objects.
  for q in sorted(idx,key=lambda q:float(p[yy[q],xx[q]]),reverse=True)[:3]:
   qidx=idx[(np.abs(np.log(np.maximum(1,w[idx])/max(1,w[q])))<.55)&(np.abs(np.log(np.maximum(1,h[idx])/max(1,h[q])))<.55)]
   if len(qidx)<2:continue
   X,Y,W,H=[float(np.median(v[qidx])) for v in (cx,cy,w,h)];b0=[max(0,X-W/2),max(0,Y-H/2),min(G,X+W/2),min(G,Y+H/2)]
   if (b0[2]-b0[0])*(b0[3]-b0[1])<2 or any(b.iou(b0,k['bbox'])>=.55 for k in out):continue
   out.append({'bbox':b0,'score':float(np.mean(p[yy[qidx],xx[qidx]])),'votes':int(len(qidx)),'anchor':[float(X),float(Y)]})
   if len(out)==cap:return out
 return out

def score(rows,cut,cap):
 old=b.proposals;b.proposals=proposals
 try:return b.score(rows,cut,cap)
 finally:b.proposals=old

def main():
 torch.manual_seed(b.SEED+1);random.seed(b.SEED+1);np.random.seed(b.SEED+1);torch.set_num_threads(5);data,val=b.collect();train=Data([r for r in data if r[0] not in val],True);validation=Data([r for r in data if r[0] in val]);loader=DataLoader(train,batch_size=8,shuffle=True,num_workers=0);vl=DataLoader(validation,batch_size=8,shuffle=False);model=VoteNet();opt=torch.optim.AdamW([{'params':model.enc.parameters(),'lr':.0003},{'params':[p for n,p in model.named_parameters() if not n.startswith('enc.')],'lr':.0015}],weight_decay=1e-4);print('parameters',sum(p.numel() for p in model.parameters()),'train images',len(train),'val',len(validation),flush=True);history=[];best=-1e9
 for epoch in range(14):
  model.train();ls=[];start=time.time();
  for image,y,t,w,_,__ in loader:
   opt.zero_grad(set_to_none=True);l=loss(model(image),y,t,w);l.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()))
  if epoch in (5,10):
   for group in opt.param_groups:group['lr']*=.5
  rows=b.validate(model,vl);scores=[score(rows,cut,cap) for cut in (.45,.55,.65,.75,.85) for cap in (8,16,24)];key=lambda a:a['hits']-2*a['known_negative']-.5*a['duplicates']-.05*a['unknown'];top=max(scores,key=key);objective=key(top);r={'epoch':epoch+1,'train_loss':float(np.mean(ls)),'selected_validation':top,'objective':objective,'seconds':time.time()-start};history.append(r);print(r,flush=True)
  if objective>best:
   best=objective;torch.save(model.state_dict(),R/'votes.pth');(R/'votes-validation-selected.json').write_text(json.dumps({'epoch':epoch+1,'selected':top,'all_gates':scores},indent=2))
  (R/'votes-training-history.json').write_text(json.dumps(history,indent=2))
if __name__=='__main__':main()
