"""Second own-model experiment: controlled scene composition, not research observations.
All pixels come from the already qualified source groups. Held-out groups never
enter training; the 78-mask regression is evaluated only after selection.
"""
import argparse,hashlib,importlib.util,json,pathlib,random,time
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from PIL import Image
P=pathlib.Path;N=160
spec=importlib.util.spec_from_file_location('train',P(__file__).with_name('train-frontier.py'));base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
def piece(X,Y,i):
 mask=np.asarray(Y[i])>0;ys,xs=np.where(mask);assert len(xs)>20;b=(xs.min(),ys.min(),xs.max()+1,ys.max()+1);x=np.asarray(X[i]);return Image.fromarray(x).crop(b),Image.fromarray(mask.astype(np.uint8)*255).crop(b)
def make_scene(X,Y,targets,bgs,rng):
 idx=int(rng.choice(targets));bg=int(rng.choice(bgs));im=Image.fromarray(np.array(X[bg],copy=True));
 # Existing target crop as real background or actual background-only patch.
 # No fabricated evidence: composites are strictly augmentation samples.
 if rng.random()<.30:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 foreground,mask=piece(X,Y,idx);s=int(rng.integers(88,151));aspect=float(rng.uniform(.85,1.15));w=max(52,min(155,int(s*aspect)));h=max(52,min(155,int(s/aspect)));foreground=foreground.resize((w,h),Image.Resampling.BILINEAR);mask=mask.resize((w,h),Image.Resampling.NEAREST);cx=int((N-w)//2+rng.integers(-12,13));cy=int((N-h)//2+rng.integers(-12,13));m=Image.new('L',(N,N));im.paste(foreground,(cx,cy),mask);m.paste(255,(cx,cy),mask)
 # Add partial competing fruit near the crop margin; track only target's visible pixels.
 if rng.random()<.65:
  di=int(rng.choice(targets));f,dm=piece(X,Y,di);s2=int(rng.integers(36,94));f=f.resize((s2,s2),Image.Resampling.BILINEAR);dm=dm.resize((s2,s2),Image.Resampling.NEAREST);side=int(rng.integers(0,4));pos=[(-s2//2,int(rng.integers(-20,N-20))),(N-s2//2,int(rng.integers(-20,N-20))),(int(rng.integers(-20,N-20)),-s2//2),(int(rng.integers(-20,N-20)),N-s2//2)][side];occl=Image.new('L',(N,N));occl.paste(255,pos,dm);mt=np.asarray(m)>0;oc=np.asarray(occl)>0
  if np.sum(mt&oc)/max(1,np.sum(mt))<.35:im.paste(f,pos,dm);m=Image.fromarray((mt&~oc).astype(np.uint8)*255)
 return np.asarray(im,np.uint8),np.asarray(m,np.uint8)>0,idx
def tensor_scene(scenes,classes,aug):
 x=torch.from_numpy(np.stack([v[0] for v in scenes])).permute(0,3,1,2).float()/255.;y=torch.from_numpy(np.stack([v[1] for v in scenes])).long();c=torch.from_numpy(classes[np.asarray([v[2] for v in scenes])]).long()
 if aug:
  b=len(scenes);x=((x-.5)*torch.empty(b,1,1,1).uniform_(.8,1.2)+.5)*torch.empty(b,1,1,1).uniform_(.72,1.3)+torch.empty(b,3,1,1).uniform_(-.075,.075);x=x.clamp(0,1)
 return (x-base.MEAN)/base.STD,y,c
@torch.inference_mode()
def validate_scene(m,scenes,classes):
 m.eval();io=[]
 for i in range(0,len(scenes),20):
  x,y,c=tensor_scene(scenes[i:i+20],classes,False);z,e,k=m(x);p=z.argmax(1)>0;g=y>0;io.extend((((p&g).sum((1,2))+1e-8)/((p|g).sum((1,2))+1e-8)).tolist())
 return {'n':len(io),'iou':float(np.mean(io)),'matched_at_05':sum(v>=.5 for v in io)}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--data',required=True);ap.add_argument('--parent',required=True);ap.add_argument('--out',required=True);ap.add_argument('--epochs',type=int,default=10);ap.add_argument('--steps',type=int,default=80);a=ap.parse_args();d=P(a.data);p=P(a.parent);o=P(a.out);o.mkdir(parents=True,exist_ok=True);contract=json.loads((p/'training-contract.json').read_text());best=json.loads((p/'best-epoch.json').read_text());assert len(json.loads((p/'history.json').read_text()))==contract['epochs'] and sha(p/'best.pth')==best['weight_sha256'];rng=np.random.default_rng(76304);torch.manual_seed(76304);random.seed(76304);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 X=np.load(d/'rgb.npy',mmap_mode='r');Y=np.load(d/'mask.npy',mmap_mode='r');z=np.load(d/'index.npz');labels=[base.alias(s) for s in z['crop_type']];vocab=contract['class_vocabulary'];classes=np.array([vocab.index(v) for v in labels]);src=z['source'];sp=z['split'];ind=np.where((sp==0)&(src==0)&(z['crop_type']!='background'))[0];pear=np.where((sp==0)&(src==1)&(z['crop_type']!='background'))[0];neg=np.where((sp==0)&(z['crop_type']=='background'))[0];val=np.where(sp==1)[0];targets=np.concatenate((ind,pear));bgs=np.concatenate((ind,neg,neg,neg,neg,neg));assert not set(targets)&set(val) and not set(bgs)&set(val);vrng=np.random.default_rng(76305);vscene=[make_scene(X,Y,val,val,vrng) for _ in range(160)];m=base.EAIFrontier(len(vocab));m.load_state_dict(torch.load(p/'best.pth',map_location='cpu',weights_only=True));opt=torch.optim.AdamW(m.parameters(),lr=.0009,weight_decay=.0002);sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs,eta_min=.00008)
 history=[];best_score=-1;receipt={**contract,'seed':76304,'epochs':a.epochs,'steps':a.steps,'parent_weight_sha256':best['weight_sha256'],'architecture':contract['architecture']+'; continuation from own licensed checkpoint only; 10 synthetic source composites + 6 FruitSeg30 + 2 PEAR + 2 actual background / batch; deterministic 160 held-out-group composites; selection score 0.6 actual source pseudo-mask IoU + 0.4 synthetic holdout IoU, with actual source IoU >= .94. Synthetic images are augmentations, not measured scenes.'};(o/'training-contract.json').write_text(json.dumps(receipt,indent=2)+'\n');print(receipt,flush=True)
 initial_real=base.validate(m,X,Y,val,classes);initial_mix=validate_scene(m,vscene,classes);print('parent',initial_real,initial_mix,flush=True);(o/'parent-before.json').write_text(json.dumps({'real':initial_real,'synthetic':initial_mix},indent=2)+'\n')
 for e in range(a.epochs):
  st=time.perf_counter();m.train();ls=[]
  for _ in range(a.steps):
   idx=np.concatenate([rng.choice(ind,6,replace=False),rng.choice(pear,2,replace=False),rng.choice(neg,2,replace=False)]);x,y,k=base.tensors(X,Y,idx,classes,True);sx,sy,sk=tensor_scene([make_scene(X,Y,targets,bgs,rng) for j in range(10)],classes,True);x=torch.cat((x,sx));y=torch.cat((y,sy));k=torch.cat((k,sk));pred,ed,cl=m(x);loss=base.loss_fn(pred,ed,cl,y,k);opt.zero_grad(set_to_none=True);loss.backward();nn.utils.clip_grad_norm_(m.parameters(),5);opt.step();ls.append(float(loss.detach()))
  sched.step();v=base.validate(m,X,Y,val,classes);cv=validate_scene(m,vscene,classes);score=.6*v['iou']+.4*cv['iou'];rec={'epoch':e+1,'train_loss':float(np.mean(ls)),'holdout':v,'synthetic_holdout':cv,'selection_score':score,'seconds':round(time.perf_counter()-st,2)};history.append(rec);print(rec,flush=True);torch.save(m.state_dict(),o/'latest.pth');
  if v['iou']>=.94 and score>best_score:best_score=score;torch.save(m.state_dict(),o/'best.pth');(o/'best-epoch.json').write_text(json.dumps({'epoch':e+1,'holdout':v,'synthetic_holdout':cv,'selection_score':score,'weight_sha256':sha(o/'best.pth')},indent=2)+'\n')
  (o/'history.json').write_text(json.dumps(history,indent=2)+'\n')
if __name__=='__main__':main()
