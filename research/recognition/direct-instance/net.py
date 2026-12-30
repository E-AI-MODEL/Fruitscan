"""EAI direct centre heatmap + independent mask/offset supervision, no imported weights."""
import torch
from torch import nn
from torch.nn import functional as F
SIZE=192;G=48;CL=['apple','banana','orange','carrot']
class Conv(nn.Sequential):
 def __init__(self,a,b,s=1):super().__init__(nn.Conv2d(a,b,3,s,padding=1,bias=False),nn.GroupNorm(4,b),nn.SiLU())
class Sep(nn.Module):
 def __init__(self,a,b,s=1):
  super().__init__();self.res=a==b and s==1;self.d=nn.Sequential(nn.Conv2d(a,a,3,s,padding=1,groups=a,bias=False),nn.GroupNorm(4,a),nn.SiLU(),nn.Conv2d(a,b,1,bias=False),nn.GroupNorm(4,b),nn.SiLU())
 def forward(self,x):
  y=self.d(x);return x+y if self.res else y
class Direct(nn.Module):
 def __init__(self):
  super().__init__();self.a=nn.Sequential(Conv(3,24,2),Sep(24,24));self.b=nn.Sequential(Sep(24,32,2),Sep(32,32),Sep(32,32));self.c=nn.Sequential(Sep(32,48,2),Conv(48,48),Sep(48,48));self.d=nn.Sequential(Sep(48,72,2),Conv(72,72),Sep(72,72));self.lat=nn.ModuleList(nn.Conv2d(c,32,1) for c in (32,48,72));self.fuse=nn.Sequential(Conv(96,48),Sep(48,48),Conv(48,48));self.center=nn.Sequential(Conv(48,32),nn.Conv2d(32,4,1));self.box=nn.Sequential(Conv(48,32),nn.Conv2d(32,4,1));self.whole=nn.Sequential(Sep(48,32),nn.Conv2d(32,1,1));self.seg=nn.Sequential(Conv(48,32),nn.Conv2d(32,5,1));self.vote=nn.Sequential(Sep(48,32),nn.Conv2d(32,2,1));nn.init.constant_(self.center[-1].bias,-2.19)
 def forward(self,rgb):
  x=(rgb-rgb.new_tensor([.485,.456,.406])[None,:,None,None])/rgb.new_tensor([.229,.224,.225])[None,:,None,None]
  a=self.a(x);b=self.b(a);c=self.c(b);d=self.d(c);f=self.fuse(torch.cat([l(x) if x.shape[-2:]==b.shape[-2:] else F.interpolate(l(x),size=b.shape[-2:],mode='nearest') for l,x in zip(self.lat,[b,c,d])],dim=1))
  return torch.cat([self.center(f),self.box(f),self.whole(f),self.seg(f),self.vote(f)],dim=1)
def loss(z,t):
 h,cm=t['heat'],t['center_valid'];logit=z[:,:4];p=logit.sigmoid().clamp(1e-5,1-1e-5)
 pos=h.eq(1);neg=(h<1)&cm.bool();focal=(-(1-p).pow(2)*p.log()*pos-p.pow(2)*(1-p).log()*(1-h).pow(4)*neg).sum()/pos.sum().clamp_min(1)
 c=t['box_valid'];off=torch.cat([z[:,4:6].sigmoid(),z[:,6:8]],1);raw=F.smooth_l1_loss(off,t['box'],reduction='none',beta=.15);box=(raw*c[:,None]).sum()/c.sum().clamp_min(1)
 wh=t['whole'];wm=wh>=0;whole=(F.binary_cross_entropy_with_logits(z[:,8],wh.clamp(0,1),reduction='none')*wm).sum()/wm.sum().clamp_min(1)
 sem=t['sem'];w=t['sem_weight'];s=(F.cross_entropy(z[:,9:14],sem,ignore_index=-1,reduction='none')*w).sum()/w.sum().clamp_min(1)
 vv=t['vote_valid'];v=(F.smooth_l1_loss(z[:,14:16],t['vote'],reduction='none',beta=.05)*vv[:,None]).sum()/vv.sum().clamp_min(1)
 return focal+2*box+.4*whole+1.5*s+2*v, [float(x.detach()) for x in (focal,box,whole,s,v)]
