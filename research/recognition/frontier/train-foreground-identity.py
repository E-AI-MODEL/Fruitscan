"""Own foreground-only crop identity; separate from frozen contour quality.
Source group split only for model selection. No external weights, no camera diagnostics in training.
"""
import argparse,hashlib,importlib.util,json,random,time
from pathlib import Path
import cv2,numpy as np,torch
from torch import nn
P=Path;sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest();spec=importlib.util.spec_from_file_location('train',P(__file__).with_name('train-frontier.py'));tm=importlib.util.module_from_spec(spec);spec.loader.exec_module(tm)
N=96
cv2.setNumThreads(1)
def foreground(rgb,mask):
 mask=(mask>0).astype(np.uint8)
 if not mask.any():return np.zeros((N,N,4),np.uint8)
 x,y,w,h=cv2.boundingRect(mask);rgb=rgb[y:y+h,x:x+w];mask=mask[y:y+h,x:x+w];scale=80/max(w,h);u,v=max(1,round(w*scale)),max(1,round(h*scale));rgb=cv2.resize(rgb,(u,v),interpolation=cv2.INTER_AREA if scale<1 else cv2.INTER_LINEAR);mask=cv2.resize(mask,(u,v),interpolation=cv2.INTER_NEAREST);out=np.zeros((N,N,4),np.uint8);dx,dy=(N-u)//2,(N-v)//2;out[dy:dy+v,dx:dx+u,:3]=rgb*mask[:,:,None];out[dy:dy+v,dx:dx+u,3]=mask*255;return out
class Identity(nn.Module):
 def __init__(self,n):
  super().__init__();self.net=nn.Sequential(tm.Conv(4,24,2),tm.Sep(24,32,2),tm.Conv(32,32),tm.Sep(32,48,2),tm.Conv(48,48),tm.Sep(48,64,2),tm.Conv(64,64),nn.AdaptiveAvgPool2d((3,3)),nn.Flatten(),nn.Linear(576,128),nn.SiLU(),nn.Dropout(.15),nn.Linear(128,n))
 def forward(self,x):return self.net(x)
def main():
 p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--out',required=True);p.add_argument('--epochs',type=int,default=10);a=p.parse_args();d=P(a.data);o=P(a.out);o.mkdir(parents=True,exist_ok=True);torch.manual_seed(42716);random.seed(42716);rng=np.random.default_rng(42716);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 X=np.load(d/'rgb.npy',mmap_mode='r');Y=np.load(d/'mask.npy',mmap_mode='r');idx=np.load(d/'index.npz');labels=[tm.alias(s) for s in idx['crop_type']];vocab=sorted(set(labels));classes=np.array([vocab.index(v) for v in labels]);tr=np.where(idx['split']==0)[0];val=np.where(idx['split']==1)[0];assert not set(tr)&set(val);F=np.stack([foreground(x,y) for x,y in zip(X,Y)]);groups={i:tr[classes[tr]==i] for i in range(len(vocab))};assert all(len(x)>0 for x in groups.values());model=Identity(len(vocab));opt=torch.optim.AdamW(model.parameters(),lr=.0015,weight_decay=.0003);scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs);history=[];best=-1
 receipt={'seed':42716,'epochs':a.epochs,'steps':100,'batch_size':32,'vocabulary':vocab,'parameters':sum(p.numel() for p in model.parameters()),'source_manifest_sha256':sha(d/'source-manifest.json'),'index_sha256':sha(d/'index.npz'),'train':len(tr),'source_holdout':len(val),'method':'Separate foreground-only classification, preserve shape aspect via reference mask, random-start weights, class-balanced label sampling, ± colour gain, flips; source group split only. Camera contour model untouched.'};(o/'training-contract.json').write_text(json.dumps(receipt,indent=2));print(receipt,flush=True)
 def batch(ids,augment):
  fp=torch.from_numpy(F[ids].copy()).permute(0,3,1,2).float()/255.;target=torch.from_numpy(classes[ids]).long()
  if augment:
   for i in range(len(ids)):
    if random.random()<.5:fp[i]=torch.flip(fp[i],[-1])
    if random.random()<.25:fp[i]=torch.flip(fp[i],[-2])
    if random.random()<.25:fp[i]=torch.rot90(fp[i],random.randint(1,3),[-2,-1])
   gain=torch.empty(len(ids),3,1,1).uniform_(.75,1.25);fp[:,:3]=(fp[:,:3]*gain).clamp(0,1)
  return fp,target
 for ep in range(a.epochs):
  model.train();start=time.perf_counter();losses=[]
  for _ in range(100):
   ids=np.array([rng.choice(groups[i]) for i in rng.integers(len(vocab),size=32)]);x,y=batch(ids,True);p=model(x);loss=nn.functional.cross_entropy(p,y,label_smoothing=.05);opt.zero_grad(set_to_none=True);loss.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();losses.append(float(loss.detach()))
  scheduler.step();model.eval();pred=[]
  with torch.inference_mode():
   for ids in np.array_split(val,max(1,len(val)//32)):
    x,y=batch(ids,False);pred.extend((model(x).argmax(1)==y).tolist())
  acc=float(np.mean(pred));z={'epoch':ep+1,'loss':float(np.mean(losses)),'holdout_accuracy':acc,'seconds':round(time.perf_counter()-start,2)};history.append(z);print(z,flush=True);(o/'history.json').write_text(json.dumps(history,indent=2));
  if acc>best:best=acc;torch.save(model.state_dict(),o/'best.pth');(o/'best-epoch.json').write_text(json.dumps({**z,'weight_sha256':sha(o/'best.pth')},indent=2))
if __name__=='__main__':main()
