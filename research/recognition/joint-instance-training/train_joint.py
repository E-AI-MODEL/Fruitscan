"""Warm-start EAI instance centre voting with an observed-pixel semantic head.
Train only on archived training source + new official TRAIN photographs.
New validation author groups are reserved before fitting; prospective TEST
sources are never loaded by this script.
"""
import os,sys,pathlib,json,random,hashlib,time,collections,math
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='4'
import numpy as np
from PIL import Image,ImageOps
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.data import DataLoader,Dataset
sys.path.insert(0,os.environ.get('EAI_PRIOR_VOTE_DIR','/tmp/eai-light-proposals'))
import train as b
import train_votes as v
R=pathlib.Path(__file__).parent
G=64;SIZE=256;SEED=906271
CL=['negative','apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def load_data():
 prior=json.load(open(b.R/'train-receipt.json'))['records']
 replay=[];receipt=[]
 for r in prior:
  if r['split']!='train':continue
  if r['group'].startswith('PEAR:'):
   im=b.S/'train'/r['image'];root=b.S/'train'
  else:
   root=b.S/'openimages'/'selected'/r['image'];root2=b.V/'oi'/r['image'];root=root if (root/'image.jpg').exists() else root2
   im=root/'image.jpg'
  if not im.exists() or sha(im)!=r['sha256']:continue
  masks=[]
  for a in r['masks']:
   p=root/a['file']
   if not p.exists() or sha(p)!=a['sha256']:continue
   kind=a['label'] if a['label'] in CL else 'negative';masks.append((kind,Image.open(p).convert('L')))
  if not masks:continue
  replay.append((r['group'],ImageOps.exif_transpose(Image.open(im)).convert('RGB'),masks,r['image']))
  receipt.append({'group':r['group'],'source':'previous-train-only','sha256':r['sha256'],'split':'train'})
 # Balanced replay, no prior validation.
 ordered=sorted(range(len(replay)),key=lambda i:hashlib.sha256(('EAI-replay:'+replay[i][0]+replay[i][3]).encode()).digest())
 selected=ordered[:120]
 replay=[replay[i] for i in selected];receipt=[receipt[i] for i in selected]
 new=[];strata={r['id']:r['stratum'] for r in json.load(open(R/'train-pre-inference-strata.json'))['rows']};qualified=[p for p in json.load(open(R/'train-receipts.json')) if p['status']=='ok' and not strata[p['id']].startswith('exclude-')]
 # Stratify the new validation on selected source label/form, unique capture author.
 by=collections.defaultdict(list)
 for r in qualified:by[(r['selected_label'],r['form'])].append(r)
 validation=set()
 for key,rs in by.items():
  rs=sorted(rs,key=lambda r:hashlib.sha256(('EAI-joint-val:'+r['id']).encode()).digest())
  if len(rs)>=3:validation.update(r['id'] for r in rs[:max(1,round(len(rs)*.24))])
 train_auth={r['metadata']['AuthorProfileURL'] for r in qualified if r['id'] not in validation}
 val_auth={r['metadata']['AuthorProfileURL'] for r in qualified if r['id'] in validation};assert not train_auth&val_auth
 for r in qualified:
  d=R/'source'/r['id'];p=d/'original.jpg';assert sha(p)==r['original_sha256'];masks=[]
  for a in r['annotations']:
   q=d/a['MaskPath'];assert sha(q)==a['sha256'];kind=a['kind'] if a['kind'] in CL else 'negative';masks.append((kind,Image.open(q).convert('L')))
  new.append(('OItrain:'+r['id'],ImageOps.exif_transpose(Image.open(p)).convert('RGB'),masks,r['id']))
  receipt.append({'group':'OItrain:'+r['id'],'source':'official-OI-train','sha256':r['original_sha256'],'split':'validation' if r['id'] in validation else 'train','author_group':r['metadata']['AuthorProfileURL'],'masks':[{'sha256':a['sha256'],'kind':a['kind']} for a in r['annotations']]})
 val=['OItrain:'+i for i in validation]
 assert set(x[0] for x in replay).isdisjoint(val)
 (R/'joint-training-receipt.json').write_text(json.dumps({'seed':SEED,'parent_pth_sha256':sha(b.R/'votes.pth'),'data':receipt,'validation_group_count':len(val),'semantic_classes':CL,'notes':'Previous train-only replay, new official TRAIN ranges and held-out author groups. Unknown pixels ignored, overlapping conflicting masks ignored. No prospective TEST source loaded.'},indent=2))
 return replay+[x for x in new if x[0] not in val], [x for x in new if x[0] in val]
class Data(Dataset):
 def __init__(self,rows,aug):
  self.aug=aug;self.rows=[];self.strata={r['id']:r['stratum'] for r in json.load(open(R/'train-pre-inference-strata.json'))['rows']}
  for g,im,masks,s in rows:
   im=np.asarray(im.resize((SIZE,SIZE),Image.Resampling.BILINEAR)).copy();mm=[]
   for l,m in masks:
    a=np.asarray(m.resize((G,G),Image.Resampling.NEAREST))>0
    if a.any():mm.append((l,a))
   self.rows.append((g,im,mm,s))
 def __len__(self):return len(self.rows)
 def __getitem__(self,i):
  g,im,mm,s=self.rows[i];im=im.copy();masks=[(l,a.copy()) for l,a in mm]
  if self.aug:
   if random.random()<.5:im=im[:,::-1].copy();masks=[(l,a[:,::-1].copy()) for l,a in masks]
   if random.random()<.12:im=im[::-1].copy();masks=[(l,a[::-1].copy()) for l,a in masks]
   if random.random()<.7:
    sx,sy=random.randint(-5,5),random.randint(-5,5)
    def shift(a,x,y):
     z=np.roll(a,(y,x),axis=(0,1))
     if x>0:z[:,:x]=0
     elif x<0:z[:,x:]=0
     if y>0:z[:y]=0
     elif y<0:z[y:]=0
     return z
    im=shift(im,sx*4,sy*4);masks=[(l,shift(a,sx,sy)) for l,a in masks]
   if random.random()<.8:im=np.clip(im.astype(np.float32)*random.uniform(.72,1.30)+random.uniform(-18,18),0,255).astype(np.uint8)
  y=np.full((G,G),-1,np.float32);reg=np.zeros((4,G,G),np.float32);count=np.zeros((G,G),np.uint8);weights=np.zeros((G,G),np.float32);sem=np.full((G,G),-1,np.int64);sw=np.zeros((G,G),np.float32);conflict=np.zeros((G,G),bool);targets=[]
  for l,a in masks:
   label=CL.index(l);conflict|=a&(sem>=0)&(sem!=label);sem[a]=label;sw[a]=1/max(1,np.sqrt(a.sum()))
   if l=='negative':y[a]=0
  for l,a in masks:
   yy,xx=np.where(a)
   if not len(xx):continue
   x0,x1,y0,y1=xx.min(),xx.max()+1,yy.min(),yy.max()+1
   targets.append({'label':l,'bbox':[float(x0),float(y0),float(x1),float(y1)]})
   if l=='negative':continue
   cx=(x0+x1)/2;cy=(y0+y1)/2;w=x1-x0;h=y1-y0;y[a]=1;count[a]+=1;weights[a]=1/max(1,np.sqrt(len(xx)))
   reg[0,yy,xx]=(cx-(xx+.5))/G;reg[1,yy,xx]=(cy-(yy+.5))/G;reg[2,yy,xx]=math.log(max(w,1)/G);reg[3,yy,xx]=math.log(max(h,1)/G)
  y[(count>1)|conflict]=-1;weights[(count>1)|conflict]=0;sem[conflict]=-1;sw[conflict]=0
  whole=np.full((G,G),-1,np.int64);context=self.strata.get(s,'');valid=(sem>0)&(~conflict)
  if context=='whole-visible':whole[valid]=1
  elif context=='prepared-or-peel-removed':whole[valid]=0
  return torch.from_numpy(im.transpose(2,0,1).copy()).float()/255,torch.from_numpy(y),torch.from_numpy(reg),torch.from_numpy(weights),torch.from_numpy(sem),torch.from_numpy(sw),torch.from_numpy(whole),json.dumps(targets),s
class Joint(v.VoteNet):
 def __init__(self):
  super().__init__();self.load_state_dict(torch.load(b.R/'votes.pth',weights_only=True,map_location='cpu'));self.semantic=nn.Conv2d(48,len(CL),1);self.whole=nn.Conv2d(48,2,1)
 def forward(self,x):
  mean=x.new_tensor([.485,.456,.406]).view(1,3,1,1);std=x.new_tensor([.229,.224,.225]).view(1,3,1,1);x=(x-mean)/std;fs=[]
  for i,m in enumerate(self.enc):
   x=m(x)
   if i in (1,3,8,11):fs.append(x)
  s=fs[0].shape[-2:];f=sum(F.interpolate(l(x),size=s,mode='nearest') for l,x in zip(self.lat,fs));f=self.fuse(f)
  return torch.cat((self.cls(f),self.reg(f),self.semantic(f),self.whole(f)),dim=1)
def eval_rows(model,loader):
 model.eval();out=[]
 with torch.inference_mode():
  for im,y,t,w,sem,sw,whole,targets,src in loader:
   st=time.perf_counter();z=model(im).numpy();ms=(time.perf_counter()-st)*1000/len(im)
   for i in range(len(im)):out.append((z[i],json.loads(targets[i]),ms))
 return out

def validate(model,loader):
 rows=eval_rows(model,loader);q=v.score([(z[:5],gt,ms) for z,gt,ms in rows],.65,8)
 # semantic accuracy measured from annotated rectangular crop-associated interior is not used as proof;
 # here we aggregate only actual pixel votes associated with a decoded proposal.
 hits=0;named=0
 for z,gt,ms in rows:
  if z.shape[0]<=5:continue
  for p in v.proposals(z[:5],.65,8):
   # nearest observed vote family, same centre + size relation.
   yy,xx=np.where(1/(1+np.exp(-np.clip(z[0],-30,30)))>=.65)
   if not len(xx):continue
   dx,dy,lw,lh=z[1:5,yy,xx];cx=np.clip(xx+.5+dx*G,0,G-1e-4);cy=np.clip(yy+.5+dy*G,0,G-1e-4);bx=p['bbox'];c=p['anchor'];w=bx[2]-bx[0];h=bx[3]-bx[1]
   ids=(np.hypot(cx-c[0],cy-c[1])<=2.25)&(np.abs(lw-np.log(max(1,w)/G))<.70)&(np.abs(lh-np.log(max(1,h)/G))<.70)
   if not ids.any():continue
   zz=z[5:15,yy[ids],xx[ids]];ex=np.exp(zz-zz.max(0,keepdims=True));prob=(ex/ex.sum(0,keepdims=True)).mean(1);kind=CL[int(prob.argmax())]
   match=max(gt,key=lambda t:b.iou(t['bbox'],bx),default=None)
   if match and b.iou(match['bbox'],bx)>=.5:hits+=1;named+=kind==match['label']
 q['matched_name_correct']=int(named);q['matched_name_assessed']=hits
 return q

def main():
 torch.manual_seed(SEED);random.seed(SEED);np.random.seed(SEED);torch.set_num_threads(5)
 train,val=load_data();t=Data(train,True);vl=DataLoader(Data(val,False),batch_size=8,shuffle=False);loader=DataLoader(t,batch_size=8,shuffle=True)
 old=v.VoteNet();old.load_state_dict(torch.load(b.R/'votes.pth',weights_only=True,map_location='cpu'));baseline=validate(old,vl);print('baseline',baseline,'train',len(t),'val',len(val),flush=True)
 model=Joint();opt=torch.optim.AdamW([{'params':model.enc.parameters(),'lr':0.00006},{'params':[p for n,p in model.named_parameters() if not n.startswith('enc.') and not n.startswith('semantic.') and not n.startswith('whole.')],'lr':0.0003},{'params':model.semantic.parameters(),'lr':0.002},{'params':model.whole.parameters(),'lr':0.002}],weight_decay=1e-4);history=[];best=-1e9
 for ep in range(4):
  model.train();st=time.time();losses=[]
  # Freeze running statistics in the prior encoder under a small new corpus.
  for m in model.enc.modules():
   if isinstance(m,nn.BatchNorm2d):m.eval()
  for im,y,reg,w,sem,sw,whole,_,__ in loader:
   opt.zero_grad(set_to_none=True);z=model(im);geom=v.loss(z[:,:5],y,reg,w);ce=F.cross_entropy(z[:,5:15],sem,ignore_index=-1,reduction='none');semantic=(ce*sw).sum()/sw.sum().clamp(min=1);quality=F.cross_entropy(z[:,15:],whole,ignore_index=-1,reduction='none');valid=(whole>=0)*sw;quality=(quality*valid).sum()/valid.sum().clamp(min=1);loss=geom+.55*semantic+.25*quality;loss.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();losses.append(float(loss.detach()))
  q=validate(model,vl);obj=q['hits']-2*q['known_negative']-.5*q['duplicates']-.05*q['unknown']+.2*q['matched_name_correct'];r={'epoch':ep+1,'loss':float(np.mean(losses)),'validation':q,'objective':obj,'seconds':time.time()-st};history.append(r);print(r,flush=True)
  if obj>best:
   best=obj;torch.save(model.state_dict(),R/'joint-best.pth');selected=r
  (R/'joint-history.json').write_text(json.dumps({'baseline':baseline,'history':history,'selected':selected,'train_images':len(t),'validation_images':len(val),'gate':{'cut':.65,'cap':8}},indent=2))
 model.load_state_dict(torch.load(R/'joint-best.pth',weights_only=True,map_location='cpu'));model.eval()
 torch.onnx.export(model,torch.zeros(1,3,256,256),R/'joint-private.onnx',opset_version=17,input_names=['rgb'],output_names=['predictions'],dynamo=False)
 import onnx
 onnx.checker.check_model(onnx.load(R/'joint-private.onnx'))
 (R/'joint-export.json').write_text(json.dumps({'sha256':sha(R/'joint-private.onnx'),'bytes':(R/'joint-private.onnx').stat().st_size,'input':[1,3,256,256],'output':[1,17,64,64],'private':True,'parent_model':sha(b.R/'votes.pth')},indent=2));print('export',sha(R/'joint-private.onnx'),flush=True)
if __name__=='__main__':main()
