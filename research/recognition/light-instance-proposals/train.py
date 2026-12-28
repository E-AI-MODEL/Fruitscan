"""Class-independent center proposals: actual labelled mask supervision only.
Unknown pixels are ignored. Full-frame detections do not yet imply class identity.
"""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='4'
import json,hashlib,pathlib,time,random,collections,math
import numpy as np
from PIL import Image,ImageOps
from scipy.ndimage import distance_transform_edt
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.data import Dataset,DataLoader
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');S=pathlib.Path('/tmp/eai-ownseg');SIZE=256;GRID=64;SEED=90517
sha=lambda p: hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
class Block(nn.Module):
 def __init__(self,a,b,stride=1):
  super().__init__();self.net=nn.Sequential(nn.Conv2d(a,a,3,stride,1,groups=a,bias=False),nn.BatchNorm2d(a),nn.SiLU(),nn.Conv2d(a,b,1,bias=False),nn.BatchNorm2d(b),nn.SiLU())
 def forward(self,x):return self.net(x)
class CenterNet(nn.Module):
 def __init__(self):
  super().__init__();self.s=nn.Sequential(nn.Conv2d(3,24,3,2,1,bias=False),nn.BatchNorm2d(24),nn.SiLU(),Block(24,32,2),Block(32,32));self.a=nn.Sequential(Block(32,64,2),Block(64,64),Block(64,64));self.b=nn.Sequential(Block(64,112,2),Block(112,112),Block(112,112));self.c=nn.Sequential(Block(112,144,2),Block(144,144));self.lat=nn.ModuleList([nn.Conv2d(c,40,1) for c in (32,64,112,144)]);self.fuse=nn.Sequential(Block(40,64),Block(64,48));self.cls=nn.Conv2d(48,1,1);self.reg=nn.Conv2d(48,4,1);nn.init.constant_(self.cls.bias,-2.5)
 def forward(self,x):
  a=self.s(x);b=self.a(a);c=self.b(b);d=self.c(c);f=self.lat[0](a)+F.interpolate(self.lat[1](b),size=a.shape[-2:],mode='nearest')+F.interpolate(self.lat[2](c),size=a.shape[-2:],mode='nearest')+F.interpolate(self.lat[3](d),size=a.shape[-2:],mode='nearest');f=self.fuse(f);return torch.cat((self.cls(f),self.reg(f)),dim=1)
def collect():
 data=[];receipt=[]
 for r in json.load(open(S/'train-manifest.json')):
  if r['status']!='ok':continue
  q=S/'train'/r['file'];m=S/'train'/r['mask'];im=Image.open(q).convert('RGB');ma=Image.open(m).convert('L');data.append(('PEAR:'+r['instance'],im,[(r['category'],ma)],'PEAR:'+r['file']));receipt.append({'group':'PEAR:'+r['instance'],'image':r['file'],'sha256':sha(q),'masks':[{'file':r['mask'],'sha256':sha(m),'label':r['category']}]})
 for source,manifest,root,split in [('OI',S/'openimages'/'validated.json',S/'openimages'/'selected','train'),('OI-extra',V/'oi-receipts.json',V/'oi','extra-train')]:
  for r in json.load(open(manifest)):
   if r['split']!=split or r.get('status')!='ok':continue
   q=root/r['image_id'];assert sha(q/'image.jpg')==r['image_sha256'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB');ms=[];mr=[]
   for a in r['annotations']:
    m=q/a['MaskPath'];assert sha(m)==a['sha256'];ms.append((a['class_name'],Image.open(m).convert('L')));mr.append({'file':a['MaskPath'],'sha256':a['sha256'],'label':a['class_name']})
   data.append(('OI:'+r['image_id'],im,ms,source+':'+r['image_id']));receipt.append({'group':'OI:'+r['image_id'],'image':r['image_id'],'sha256':r['image_sha256'],'masks':mr})
 groups=sorted(set(r[0] for r in data));val=set(sorted(groups,key=lambda g:hashlib.sha256(f'{SEED}:{g}'.encode()).digest())[:max(1,len(groups)//5)]);assert not val&set(g for g in groups if g not in val)
 for r in receipt:r['split']='validation' if r['group'] in val else 'train'
 (R/'train-receipt.json').write_text(json.dumps({'seed':SEED,'records':receipt,'note':'No training on historical or fresh diagnostic/test samples; unknown areas ignored. Group split frozen before inference.'},indent=2));return data,val
class Data(Dataset):
 def __init__(self,rows,aug=False):
  self.rows=[];self.aug=aug
  for g,im,masks,s in rows:
   im=im.resize((SIZE,SIZE),Image.Resampling.BILINEAR);mm=[]
   for l,m in masks:
    m=m.resize((GRID,GRID),Image.Resampling.NEAREST);a=np.asarray(m)>0
    if a.any():mm.append((l,a))
   self.rows.append((g,np.asarray(im).copy(),mm,s))
 def __len__(self):return len(self.rows)
 def __getitem__(self,i):
  g,im,mm,s=self.rows[i];im=im.copy();masks=[(l,a.copy()) for l,a in mm]
  if self.aug:
   if random.random()<.5:im=im[:,::-1].copy();masks=[(l,a[:,::-1].copy()) for l,a in masks]
   if random.random()<.25:im=im[::-1].copy();masks=[(l,a[::-1].copy()) for l,a in masks]
   if random.random()<.7:
    shiftx,shifty=random.randint(-9,9),random.randint(-9,9);dx,dy=shiftx*4,shifty*4
    def shift(a,x,y):
     z=np.roll(a,(y,x),axis=(0,1));
     if x>0:z[:,:x]=0
     elif x<0:z[:,x:]=0
     if y>0:z[:y]=0
     elif y<0:z[y:]=0
     return z
    im=shift(im,dx,dy);masks=[(l,shift(a,shiftx,shifty)) for l,a in masks]
   if random.random()<.8:im=np.clip(im.astype(np.float32)*random.uniform(.72,1.3)+random.uniform(-18,18),0,255).astype(np.uint8)
  y=np.full((GRID,GRID),-1,np.float32);reg=np.zeros((4,GRID,GRID),np.float32);pos=np.zeros((GRID,GRID),bool);targets=[];occupied=set()
  for l,a in masks:
   y[a]=0 # only annotated pixels provide negative center supervision. Unknown pixels remain -1.
  for l,a in masks:
   yy,xx=np.where(a)
   if not len(xx):continue
   x0,x1,y0,y1=xx.min(),xx.max()+1,yy.min(),yy.max()+1;b=[float(x0),float(y0),float(x1),float(y1)];targets.append({'label':l,'bbox':b})
   if l=='negative':continue
   cx=(x0+x1)/2;cy=(y0+y1)/2;w=x1-x0;h=y1-y0
   # Choose in-mask point near geometric centre and thicker than edge; stable at arbitrary shape.
   dist=distance_transform_edt(a);metric=((xx+.5-cx)/max(1,w))**2+((yy+.5-cy)/max(1,h))**2-.10*dist[yy,xx]/max(1,dist.max())
   for j in np.argsort(metric):
    ax,ay=int(xx[j]),int(yy[j]);
    if (ax,ay) not in occupied:break
   else:continue
   occupied.add((ax,ay));y[ay,ax]=1;pos[ay,ax]=True;reg[:,ay,ax]=[cx-(ax+.5),cy-(ay+.5),math.log(max(w,1)),math.log(max(h,1))]
   # nearby ambiguous center locations ignored, not negative; preserve other positives.
   for qy in range(max(0,ay-1),min(GRID,ay+2)):
    for qx in range(max(0,ax-1),min(GRID,ax+2)):
     if (qx,qy)!=(ax,ay) and y[qy,qx]==0:y[qy,qx]=-1
  return torch.from_numpy(im.transpose(2,0,1).copy()).float()/255,torch.from_numpy(y),torch.from_numpy(reg),torch.from_numpy(pos),json.dumps(targets),s

def loss(z,y,t,pos):
 logits=z[:,0];known=y>=0;pp=logits.sigmoid();positive=y==1;negative=y==0
 # Balance sparse positive centres and dense explicitly annotated negatives independently.
 p=(-(1-pp[positive])**2*F.logsigmoid(logits[positive])).sum()/positive.sum().clamp(min=1)
 n=(-(pp[negative])**2*F.logsigmoid(-logits[negative])).sum()/negative.sum().clamp(min=1)
 zz=z[:,1:].permute(0,2,3,1)[pos];tt=t.permute(0,2,3,1)[pos];box=F.smooth_l1_loss(zz,tt,reduction='mean') if len(zz) else z[:,1:].sum()*0
 return p+2*n+.35*box, [float(p.detach()),float(n.detach()),float(box.detach())]
def proposals(z,cut=.15,cap=40):
 a=z[0];p=1/(1+np.exp(-np.clip(a,-30,30)));from scipy.ndimage import maximum_filter
 yy,xx=np.where((p==maximum_filter(p,size=3))&(p>=cut));order=np.argsort(p[yy,xx])[::-1];out=[]
 for j in order:
  x,y=int(xx[j]),int(yy[j]);dx,dy,lw,lh=z[1:,y,x];w,h=np.exp(np.clip([lw,lh],0,np.log(GRID)));cx=x+.5+dx;cy=y+.5+dy;b=[float(max(0,cx-w/2)),float(max(0,cy-h/2)),float(min(GRID,cx+w/2)),float(min(GRID,cy+h/2))]
  if (b[2]-b[0])*(b[3]-b[1])<2 or b[2]<=b[0] or b[3]<=b[1] or any(iou(b,k['bbox'])>=.55 for k in out):continue
  out.append({'bbox':b,'score':float(p[y,x]),'anchor':[x,y]})
  if len(out)==cap:break
 return out
def iou(a,b):
 h=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return h/max(.01,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
def score(rows,cut,cap):
 hits=neg=miss=unknown=duplicates=smallhits=small=0;lat=[]
 for z,targets,ms in rows:
  pr=proposals(z,cut,cap);lat.append(ms);pos=[t for t in targets if t['label']!='negative'];ne=[t for t in targets if t['label']=='negative'];pairs=sorted([(iou(t['bbox'],p['bbox']),i,j) for i,t in enumerate(pos) for j,p in enumerate(pr) if iou(t['bbox'],p['bbox'])>=.5],reverse=True);u=set();v=set()
  for _,i,j in pairs:
   if i not in u and j not in v:u.add(i);v.add(j)
  hits+=len(u);miss+=len(pos)-len(u);small+=sum((t['bbox'][2]-t['bbox'][0])*(t['bbox'][3]-t['bbox'][1])<GRID*GRID*.025 for t in pos);smallhits+=sum((pos[i]['bbox'][2]-pos[i]['bbox'][0])*(pos[i]['bbox'][3]-pos[i]['bbox'][1])<GRID*GRID*.025 for i in u)
  for j,p in enumerate(pr):
   if j in v:continue
   if any(iou(t['bbox'],p['bbox'])>=.5 for t in pos):duplicates+=1
   elif any(iou(t['bbox'],p['bbox'])>=.5 for t in ne):neg+=1
   else:unknown+=1
 return dict(cut=cut,cap=cap,hits=hits,targets=hits+miss,known_negative=neg,unknown=unknown,duplicates=duplicates,small_hits=smallhits,small_targets=small,median_ms=float(np.median(lat)))
def validate(model,loader):
 model.eval();out=[]
 with torch.no_grad():
  for image,y,t,pos,targets,s in loader:
   now=time.perf_counter();z=model(image).numpy();ms=(time.perf_counter()-now)*1000/len(image)
   for i in range(len(image)):out.append((z[i],json.loads(targets[i]),ms))
 return out

def main():
 torch.manual_seed(SEED);random.seed(SEED);np.random.seed(SEED);torch.set_num_threads(5);data,val=collect();train=Data([r for r in data if r[0] not in val],True);validation=Data([r for r in data if r[0] in val]);loader=DataLoader(train,batch_size=8,shuffle=True,num_workers=0);vl=DataLoader(validation,batch_size=8,shuffle=False);model=CenterNet();opt=torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=1e-4);print('parameters',sum(p.numel() for p in model.parameters()),'train images',len(train),'val',len(validation),flush=True);history=[];best=-1
 for ep in range(18):
  model.train();ls=[];start=time.time();
  for image,y,t,pos,_,__ in loader:
   opt.zero_grad(set_to_none=True);l,parts=loss(model(image),y,t,pos);l.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()))
  if ep in (5,11,15):
   for group in opt.param_groups:group['lr']*=.5
  rows=validate(model,vl);scores=[score(rows,cut,cap) for cut in (.15,.25,.35,.45,.55,.65,.75) for cap in (8,16,24,32)];# penalize excessive explicit-negative, duplicate, and unknown proposal load. Unknown is not false.
  key=lambda a:a['hits']-2*a['known_negative']-.5*a['duplicates']-.08*a['unknown'];top=max(scores,key=key);objective=key(top);r={'epoch':ep+1,'train_loss':float(np.mean(ls)),'selected_validation':top,'objective':objective,'seconds':time.time()-start};history.append(r);print(r,flush=True)
  if objective>best:
   best=objective;torch.save(model.state_dict(),R/'center.pth');(R/'validation-selected.json').write_text(json.dumps({'epoch':ep+1,'selected':top,'all_gates':scores},indent=2))
  (R/'training-history.json').write_text(json.dumps(history,indent=2))
if __name__=='__main__':main()
