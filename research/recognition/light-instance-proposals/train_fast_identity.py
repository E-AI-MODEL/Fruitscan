"""Own lightweight crop classifier: original and actual matched training-only crops.
Grouped OOF gate selection; final model never sees old or fresh diagnostic/test frames.
"""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='4'
import pathlib,json,hashlib,time,random,collections,math,numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.data import Dataset,DataLoader,WeightedRandomSampler
from torchvision.models import mobilenet_v3_small
from sklearn.model_selection import StratifiedGroupKFold
R=pathlib.Path('/tmp/eai-light-proposals');W=pathlib.Path('/tmp/eai-light-cache');B=W/'single-train';A=W/'proposal-train';S=pathlib.Path('/tmp/eai-ownseg');CL=['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin'];SEED=98142;SIDE=128
class FastIdentity(nn.Module):
 def __init__(self):
  super().__init__();base=mobilenet_v3_small(weights=None);base.load_state_dict(torch.load(S/'mobilenet_v3_small.pth',weights_only=True,map_location='cpu'));self.enc=base.features[:12];self.head=nn.Sequential(nn.Linear(193,128),nn.LayerNorm(128),nn.SiLU(),nn.Dropout(.15),nn.Linear(128,len(CL)))
 def forward(self,rgb,aspect):
  mean=rgb.new_tensor([.485,.456,.406]).view(1,3,1,1);std=rgb.new_tensor([.229,.224,.225]).view(1,3,1,1);f=self.enc((rgb-mean)/std);a=F.adaptive_avg_pool2d(f,1).flatten(1);m=F.adaptive_max_pool2d(f,1).flatten(1);return self.head(torch.cat([a,m,torch.clamp(torch.log(torch.clamp(aspect,min=.02)), -3.9,3.9)],dim=1))
def corpus():
 a=json.load(open(B/'train-meta.json'));b=json.load(open(A/'actual-train-meta.json'));m=a+b;old=np.memmap(B/'train-160.rgb',dtype=np.uint8,mode='r',shape=(len(a),160,160,3));new=np.memmap(A/'actual-train-160.rgb',dtype=np.uint8,mode='r',shape=(len(b),160,160,3));x=np.concatenate([old,new]);aspect=np.array([r['aspect'] for r in m],np.float32);y=np.array([CL.index(r['label']) for r in m]);g=np.array([r['group'] for r in m]);actual=np.arange(len(m))>=len(a);return x,aspect,y,g,actual
class Data(Dataset):
 def __init__(self,x,a,y,inds,aug=False):self.x=x;self.a=a;self.y=y;self.inds=inds;self.aug=aug
 def __len__(self):return len(self.inds)
 def __getitem__(self,j):
  i=self.inds[j];x=self.x[i].copy();a=self.a[i]
  if self.aug:
   if random.random()<.5:x=x[:,::-1].copy()
   if random.random()<.25:x=x[::-1].copy()
   if random.random()<.55:x=np.clip(x.astype(np.float32)*random.uniform(.75,1.25)+random.uniform(-16,16),0,255).astype(np.uint8)
  t=torch.from_numpy(x.transpose(2,0,1).copy()).float()/255.;t=F.interpolate(t[None],(SIDE,SIDE),mode='bilinear',align_corners=False)[0];return t,torch.tensor([a],dtype=torch.float32),int(self.y[i]),int(i)
def weight(y,g,a):
 n=collections.Counter(zip(y,g));ng=collections.Counter(k[0] for k in n);w=np.array([1/(n[i,j]*ng[i]) for i,j in zip(y,g)]);w*=np.where(a,1.75,1);return w/w.mean()
def score(prob,y,cut,mg):
 o=np.argsort(prob,axis=1)[:,::-1];best=o[:,0];s=prob[np.arange(len(y)),best];margin=s-prob[np.arange(len(y)),o[:,1]];accept=(best!=CL.index('negative'))&(s>=cut)&(margin>=mg);good=accept&(best==y);neg=y==CL.index('negative');return {'precision':float(good.sum()/max(1,accept.sum())),'recall':float(good.sum()/max(1,(~neg).sum())),'negative_fpr':float((neg&accept).sum()/max(1,neg.sum())),'accepted':int(accept.sum()),'true':int(good.sum()),'false':int((accept&~good).sum()),'classes_with_correct':len(set(y[good]))}
def runfit(x,a,y,g,actual,train,val,epochs,seed):
 random.seed(seed);torch.manual_seed(seed);np.random.seed(seed);m=FastIdentity();tr=Data(x,a,y,train,True);loader=DataLoader(tr,batch_size=24,sampler=WeightedRandomSampler(weight(y[train],g[train],actual[train]),num_samples=len(train),replacement=True),num_workers=0);vl=DataLoader(Data(x,a,y,val),batch_size=32,shuffle=False) if len(val) else None;opt=torch.optim.AdamW([{'params':m.enc.parameters(),'lr':.0005},{'params':m.head.parameters(),'lr':.002}],weight_decay=1e-4);outs={};hist=[]
 for ep in range(epochs):
  m.train();t=time.time();ls=[]
  for im,aspt,label,_ in loader:
   opt.zero_grad(set_to_none=True);l=F.cross_entropy(m(im,aspt),label,label_smoothing=.03);l.backward();nn.utils.clip_grad_norm_(m.parameters(),5);opt.step();ls.append(float(l.detach()))
  if ep in (5,8):
   for q in opt.param_groups:q['lr']*=.5
  if vl is not None and ep+1 in (6,10):
   m.eval();pp=np.zeros((len(val),len(CL)));ix={int(n):i for i,n in enumerate(val)}
   with torch.no_grad():
    for im,asp,lab,inds in vl:
     p=m(im,asp).softmax(1).numpy()
     for j,i in enumerate(inds.tolist()):pp[ix[i]]=p[j]
   outs[ep+1]=pp
  row={'epoch':ep+1,'loss':float(np.mean(ls)),'sec':time.time()-t};hist.append(row);print('fold',seed,'epoch',row,flush=True)
 return m,outs,hist

def main():
 torch.set_num_threads(5);x,a,y,g,ac=corpus();f=None
 for seed in range(2026,2176):
  fold=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=seed).split(x,y,g))
  if all(set(y[i])==set(range(len(CL)))==set(y[j]) and not set(g[i])&set(g[j]) for i,j in fold):f=fold;break
 assert f;pred={6:np.zeros((len(y),len(CL))),10:np.zeros((len(y),len(CL)))};history=[]
 for k,(tr,va) in enumerate(f):
  _,out,hist=runfit(x,a,y,g,ac,tr,va,10,SEED+k);history.append(hist)
  for ep,p in out.items():pred[ep][va]=p
  (R/'fast-identity-fold-history.json').write_text(json.dumps(history,indent=2))
 results=[]
 for ep,p in pred.items():
  for cut in (.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80,.85,.90):
   for mg in (.05,.10,.15,.20,.25):results.append(dict(score(p[ac],y[ac],cut,mg),epoch=ep,cut=cut,margin=mg,oracle_oof=score(p[~ac],y[~ac],cut,mg)))
 qual=[z for z in results if z['precision']>=.92 and z['negative_fpr']<=.025 and z['accepted']>=40 and z['classes_with_correct']>=6];best=max(qual,key=lambda z:(z['recall'],z['precision'],-z['negative_fpr'])) if qual else max(results,key=lambda z:(z['precision'] if z['accepted']>=40 and z['classes_with_correct']>=6 else -1,z['recall']));report={'scope':'grouped OOF actual matched crop validation; all test frames excluded; no confidence calibration implied','train_crops':len(y),'actual_crops':int(ac.sum()),'groups':len(set(g)),'fold_seed':seed,'qualified':bool(qual),'selected':best,'candidates':results};(R/'fast-identity-training.json').write_text(json.dumps(report,indent=2));print('selected',report['qualified'],best,flush=True)
 m,_,hist=runfit(x,a,y,g,ac,np.arange(len(y)),np.array([],int),int(best['epoch']),SEED+20);m.eval();torch.save(m.state_dict(),R/'fast-identity.pth');torch.onnx.export(m,(torch.zeros(1,3,SIDE,SIDE),torch.ones(1,1)),R/'fast-identity.onnx',opset_version=17,input_names=['rgb','aspect'],output_names=['logits'],dynamo=False);print('onnx',hashlib.sha256((R/'fast-identity.onnx').read_bytes()).hexdigest(),flush=True)
if __name__=='__main__':main()
