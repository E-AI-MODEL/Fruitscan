"""EAI compact current-crop model learned from documented licensed sources.
Random initialization, no pre-existing weights. Fixed holdout only for selection.
Three outputs: contour, edge, crop class. Not a whole-frame detector.
"""
import argparse,base64,collections,hashlib,json,pathlib,random,time
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
P=pathlib.Path;N=160
sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
class Conv(nn.Sequential):
 def __init__(self,a,b,stride=1):super().__init__(nn.Conv2d(a,b,3,stride,padding=1,bias=False),nn.GroupNorm(4,b),nn.SiLU())
class Sep(nn.Module):
 def __init__(self,a,b,stride=1):
  super().__init__();self.d=nn.Sequential(nn.Conv2d(a,a,3,stride,padding=1,groups=a,bias=False),nn.GroupNorm(4,a),nn.SiLU(),nn.Conv2d(a,b,1,bias=False),nn.GroupNorm(4,b),nn.SiLU());self.res=a==b and stride==1
 def forward(self,x):
  y=self.d(x);return x+y if self.res else y
class EAIFrontier(nn.Module):
 def __init__(self,ncls):
  super().__init__();self.a=nn.Sequential(Conv(3,16,2),Sep(16,16));self.b=nn.Sequential(Sep(16,24,2),Sep(24,24));self.c=nn.Sequential(Sep(24,40,2),Conv(40,40));self.d=nn.Sequential(Sep(40,64,2),Conv(64,64),Conv(64,64));self.context=nn.Sequential(Conv(64,64),nn.AdaptiveAvgPool2d(1));self.cls=nn.Sequential(nn.Flatten(),nn.Linear(64,ncls));self.u1=nn.Sequential(Conv(104,48),Sep(48,48));self.u2=nn.Sequential(Conv(72,32),Sep(32,32));self.u3=nn.Sequential(Conv(48,24),Sep(24,24));self.edge=nn.Conv2d(24,1,1);self.seg=nn.Conv2d(24,2,1)
 def forward(self,x):
  a=self.a(x);b=self.b(a);c=self.c(b);d=self.d(c);up=lambda u,v:F.interpolate(u,size=v.shape[-2:],mode='bilinear',align_corners=False)
  u=self.u1(torch.cat([up(d,c),c],1));u=self.u2(torch.cat([up(u,b),b],1));u=self.u3(torch.cat([up(u,a),a],1));return F.interpolate(self.seg(u),size=x.shape[-2:],mode='bilinear',align_corners=False),F.interpolate(self.edge(u),size=x.shape[-2:],mode='bilinear',align_corners=False),self.cls(self.context(d))
def alias(s):
 x=s.strip().lower().replace('_','-').replace(' ','-');return 'apple' if x.startswith('apple-') else 'mango' if x.startswith('mango-') else 'pear' if x=='white-pear' else x
MEAN=torch.tensor([.485,.456,.406])[None,:,None,None];STD=torch.tensor([.229,.224,.225])[None,:,None,None]
def tensors(X,Y,idx,classes,aug=False):
 x=torch.from_numpy(np.array(X[idx],copy=True)).permute(0,3,1,2).float()/255.;y=torch.from_numpy(np.array(Y[idx],copy=True)).long();c=torch.from_numpy(classes[idx]).long()
 if aug:
  for i in range(len(idx)):
   if random.random()<.5:x[i]=torch.flip(x[i],[-1]);y[i]=torch.flip(y[i],[-1]);
   if random.random()<.20:x[i]=torch.flip(x[i],[-2]);y[i]=torch.flip(y[i],[-2]);
  b=len(idx);gain=torch.empty(b,1,1,1).uniform_(.72,1.3);shift=torch.empty(b,3,1,1).uniform_(-.075,.075);contrast=torch.empty(b,1,1,1).uniform_(.8,1.2);x=((x-.5)*contrast+.5)*gain+shift;x=x.clamp(0,1)
 return (x-MEAN)/STD,y,c
def loss_fn(z,e,c,y,k):
 fg=z.softmax(1)[:,1];yy=y.float();edge=(F.max_pool2d(yy[:,None],3,1,1)-(-F.max_pool2d(-yy[:,None],3,1,1))).clamp(0,1);ce=F.cross_entropy(z,y,reduction='none');weighted=(ce*(1+1.5*edge[:,0])).mean();dice=1-(2*(fg*yy).sum()+1)/(fg.sum()+yy.sum()+1);ed=F.binary_cross_entropy_with_logits(e,edge,pos_weight=torch.tensor(5.));cl=F.cross_entropy(c,k);return weighted+.65*dice+.12*ed+.12*cl
@torch.inference_mode()
def validate(m,X,Y,idx,classes,batch=24):
 m.eval();io=[];acc=[]
 for start in range(0,len(idx),batch):
  ids=idx[start:start+batch];x,y,c=tensors(X,Y,ids,classes);z,e,k=m(x);p=z.argmax(1)>0;g=y>0;it=(p&g).sum((1,2));un=(p|g).sum((1,2));io.extend(((it+1e-8)/(un+1e-8)).tolist());acc.extend((k.argmax(1)==c).tolist())
 return {'n':len(io),'iou':float(np.mean(io)),'matched_at_05':sum(x>=.5 for x in io),'crop_class_accuracy':float(np.mean(acc))}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--data',required=True);ap.add_argument('--out',required=True);ap.add_argument('--epochs',type=int,default=16);ap.add_argument('--steps',type=int,default=100);ap.add_argument('--seed',type=int,default=39207);a=ap.parse_args();d=P(a.data);o=P(a.out);o.mkdir(parents=True,exist_ok=True);torch.manual_seed(a.seed);random.seed(a.seed);rng=np.random.default_rng(a.seed);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 X=np.load(d/'rgb.npy',mmap_mode='r');Y=np.load(d/'mask.npy',mmap_mode='r');z=np.load(d/'index.npz');labels=[alias(s) for s in z['crop_type']];vocab=sorted(set(labels));classes=np.array([vocab.index(v) for v in labels]);src=z['source'];sp=z['split'];neg=np.where((sp==0)&(z['crop_type']=='background'))[0];ind=np.where((sp==0)&(src==0)&(z['crop_type']!='background'))[0];pear=np.where((sp==0)&(src==1)&(z['crop_type']!='background'))[0];val=np.where(sp==1)[0];assert len(ind)>1000 and len(pear)>0 and len(neg)>=20 and len(val)>100 and not set(ind)&set(val);m=EAIFrontier(len(vocab));opt=torch.optim.AdamW(m.parameters(),lr=.002,weight_decay=.0002);sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs,eta_min=.0002);history=[];best=-1;receipt={'seed':a.seed,'epochs':a.epochs,'steps':a.steps,'batch_size':20,'source_manifest_sha256':sha(d/'source-manifest.json'),'index_sha256':sha(d/'index.npz'),'train_source_crops':len(ind),'pear_train_crops':len(pear),'real_background_crops':len(neg),'source_holdout_crops':len(val),'class_vocabulary':vocab,'parameters':sum(p.numel() for p in m.parameters()),'architecture':'random-start depthwise residual encoder, context crop-class head, skip decoder, edge-weighted CE + Dice + auxiliary edge and crop-class losses','gate':'Do not publish without non-regression against strongest private reference, independent real motion, negative cases and actual device latency. Source holdout labels are pseudo masks. No pretrained weights loaded.'};(o/'training-contract.json').write_text(json.dumps(receipt,indent=2)+'\n');print(receipt,flush=True)
 for e in range(a.epochs):
  start=time.perf_counter();m.train();ls=[]
  for _ in range(a.steps):
   idx=np.concatenate([rng.choice(ind,14,replace=False),rng.choice(pear,4,replace=False),rng.choice(neg,2,replace=False)]);rng.shuffle(idx);x,y,k=tensors(X,Y,idx,classes,True);p,q,c=m(x);l=loss_fn(p,q,c,y,k);opt.zero_grad(set_to_none=True);l.backward();nn.utils.clip_grad_norm_(m.parameters(),5);opt.step();ls.append(float(l.detach()))
  sched.step();v=validate(m,X,Y,val,classes);rec={'epoch':e+1,'train_loss':float(np.mean(ls)),'holdout':v,'seconds':round(time.perf_counter()-start,2)};history.append(rec);print(rec,flush=True);torch.save(m.state_dict(),o/'latest.pth');
  if v['iou']>best:best=v['iou'];torch.save(m.state_dict(),o/'best.pth');(o/'best-epoch.json').write_text(json.dumps({'epoch':e+1,'holdout':v,'weight_sha256':sha(o/'best.pth')},indent=2)+'\n')
  (o/'history.json').write_text(json.dumps(history,indent=2)+'\n')
if __name__=='__main__':main()
