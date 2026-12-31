"""Private source-bound data assembly. No test scene used in fit."""
import pathlib,json,hashlib,collections,sys,math,random,os
import numpy as np
from PIL import Image,ImageOps
from scipy.ndimage import binary_erosion
ROOT=pathlib.Path(os.environ['EAI_DIRECT_DATA_ROOT']);D=pathlib.Path(os.environ['EAI_PREVIOUS_PIXEL_ROOT']);I=pathlib.Path(os.environ['EAI_PREVIOUS_IDENTITY_ROOT']);R=pathlib.Path(os.environ['EAI_PREVIOUS_REGION_ROOT']);C=pathlib.Path(os.environ['EAI_PREVIOUS_COCO_ROOT']);sys.path.insert(0,str(D))
import dense as prior
from pycocotools import mask as mask_utils
SIZE=192;G=48;CL=['apple','banana','orange','carrot'];MID=prior.prev.MID
load=lambda p:json.loads(p.read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def letterbox(w,h):
 s=min(SIZE/w,SIZE/h);nw=max(1,int(math.floor(w*s+.5)));nh=max(1,int(math.floor(h*s+.5)));return dict(width=w,height=h,size=SIZE,w=nw,h=nh,x=(SIZE-nw)//2,y=(SIZE-nh)//2)
def rgbbox(im,f):
 im=im.resize((f['w'],f['h']),Image.Resampling.BILINEAR);canvas=Image.new('RGB',(SIZE,SIZE),(114,114,114));canvas.paste(im,(f['x'],f['y']));return np.asarray(canvas).copy()
def maskbox(im,f):
 im=im.resize((f['w'],f['h']),Image.Resampling.NEAREST);canvas=Image.new('L',(SIZE,SIZE),0);canvas.paste(im,(f['x'],f['y']));return np.asarray(canvas.resize((G,G),Image.Resampling.BOX))>=128
def boxmask(m):
 y,x=np.where(m);return [float(x.min()),float(y.min()),float(x.max()+1),float(y.max()+1)] if len(x) else None
def origbox(m):
 y,x=np.where(m);h,w=m.shape;return [float(x.min()/w*64),float(y.min()/h*64),float((x.max()+1)/w*64),float((y.max()+1)/h*64)] if len(x) else None
def oi_entry(r,d,partition,form,source):
 assert sha(d/'original.jpg')==r['original_sha256'];im=Image.open(d/'input.jpg').convert('RGB');f=letterbox(*im.size);gt=[];masks=[]
 for a in r['annotations']:
  p=d/a['MaskPath'];assert sha(p)==a['sha256'];k=next((v for ky,v in MID.items() if '_'+ky+'_' in p.name),None)
  if k is None:continue
  ar=np.asarray(Image.open(p).convert('L'))>0
  if not ar.any():continue
  g=origbox(ar);m=maskbox(Image.fromarray(ar.astype(np.uint8)*255),f);gt.append(dict(kind=k,bbox=g,mask=m,area=int(m.sum())))
  if m.any():masks.append((k,m))
 return dict(id=r['id'],source=source,partition=partition,form=form,im=rgbbox(im,f),frame=f,gt=gt,masks=masks,complete=False,author=r.get('metadata',{}).get('AuthorProfileURL'),source_sha=r['original_sha256'])
def coco_entry(r,d,partition,form,source):
 assert sha(d/'original.jpg')==r['sha256'];im=Image.open(d/'input.jpg').convert('RGB');f=letterbox(*im.size);gt=[];masks=[]
 for a in r['annotations']:
  try:
   rr=mask_utils.merge(mask_utils.frPyObjects(a['segmentation'],r['height'],r['width']));ar=mask_utils.decode(rr)>0
  except Exception:continue
  if not ar.any():continue
  k=a['kind'];m=maskbox(Image.fromarray(ar.astype(np.uint8)*255),f);g=origbox(ar);gt.append(dict(kind=k,bbox=g,mask=m,area=int(m.sum())))
  if m.any():masks.append((k,m))
 return dict(id='COCO:'+r['id'],source=source,partition=partition,form=form,im=rgbbox(im,f),frame=f,gt=gt,masks=masks,complete=True,author=None,source_sha=r['sha256'])
def build():
 entries=[]
 for r,d,part,form,src in prior.rows():
  if part=='train':entries.append(oi_entry(r,d,'train',form,src))
 # Earlier tests in the same fixed cohorts are evaluation only.
 for r,d,part,form,src in prior.rows():
  if part=='heldout':entries.append(oi_entry(r,d,'regression19',form,src))
 q={r['id']:r for r in load(R/'qualification.json')['rows'] if not r['reason']}
 for r in load(R/'train-receipts.json'):
  if r['id'] in q:entries.append(oi_entry(r,R/'source'/r['id'],'regression56',q[r['id']]['form'],'prior-region'))
 # New source author groups fixed before fitting. Select an internal development set from the train partition only.
 O=ROOT/'oi';q={r['id']:r for r in load(O/'qualification.json')['rows'] if not r['reason']};rs=[r for r in load(O/'train-receipts.json') if r['id'] in q];by=collections.defaultdict(list)
 for r in rs:
  if r['split']=='train':by[r['selected_label']].append(r)
 dev=set()
 for k,a in by.items():
  a.sort(key=lambda r:hashlib.sha256(('EAI-direct-development:'+r['id']).encode()).hexdigest());dev.update(r['id'] for r in a[:max(1,round(len(a)*.18))] if len(a)>=4)
 for r in rs:
  part='fresh' if r['split']=='heldout' else 'development' if r['id'] in dev else 'train'
  entries.append(oi_entry(r,O/'source'/r['id'],part,q[r['id']]['form'],'new-OI'))
 # COCO selected whole official TRAIN images only. No new COCO test or prior COCO development test enters fitting.
 F=ROOT/'coco';q={r['id']:r for r in load(F/'qualification.json')['rows'] if not r['reason']}
 for r in load(F/'receipts.json'):
  if r['id'] in q:entries.append(coco_entry(r,F/'source'/r['id'],'train',q[r['id']]['form'],'new-COCO-train'))
 # prior old OI 69-target regression.
 V=C/'new-oi';q={r['id']:r for r in load(V/'qualification.json')['rows'] if not r['excluded']}
 for r in load(V/'receipts.json'):
  if r['id'] in q and r['status']=='ok':entries.append(oi_entry(r,V/'source'/r['id'],'regression69','U','prior-OI-test'))
 # Same source ID and exact RGB digest cannot repeat across train and held-out.
 assert len({e['id'] for e in entries})==len(entries)
 fit={e['author'] for e in entries if e['partition']=='train' and e['author']};ev={e['author'] for e in entries if e['partition'] in ('fresh','development') and e['author']};assert not fit&ev
 assert not {e['source_sha'] for e in entries if e['partition']=='train'}&{e['source_sha'] for e in entries if e['partition']!='train'}
 receipt=[{k:v for k,v in e.items() if k not in ('im','masks','gt')}|{'targets':[{k:v for k,v in g.items() if k!='mask'} for g in e['gt']]} for e in entries]
 (ROOT/'source-contract.json').write_text(json.dumps({'entries':receipt,'method':'Training/validation split by new OI author groups; COCO train-only, author group unknown cross-source; frozen prior validation never used for fit. dHash audit recorded individually.'},indent=2));print('data',collections.Counter((e['partition'],e['source']) for e in entries),flush=True)
 return entries
def targets(e,flip=False):
 mm=[(l,m[:,::-1].copy() if flip else m) for l,m in e['masks']]
 heat=np.zeros((4,G,G),np.float32);valid=np.zeros((4,G,G),bool);sem=np.full((G,G),-1,np.int64);sw=np.zeros((G,G),np.float32)
 box=np.zeros((4,G,G),np.float32);bv=np.zeros((G,G),np.float32);whole=np.full((G,G),-1,np.float32);vote=np.zeros((2,G,G),np.float32);vv=np.zeros((G,G),np.float32);count=np.zeros((G,G),np.int16)
 f=e['frame'];x0=f['x']//4;x1=math.ceil((f['x']+f['w'])/4);y0=f['y']//4;y1=math.ceil((f['y']+f['h'])/4)
 if flip:x0,x1=G-x1,G-x0
 if e['complete']:valid[:,y0:y1,x0:x1]=True;sem[y0:y1,x0:x1]=0;sw[y0:y1,x0:x1]=.25
 for l,m in mm:
  if not m.any():continue
  cl=CL.index(l)+1 if l in CL else 0
  count[m]+=1;sem[m]=cl;sw[m]=1/max(1,np.sqrt(m.sum()))*5;valid[:,m]=True
 # Ignore ambiguous overlapping masks, not label bleed.
 sem[count>1]=-1;sw[count>1]=0
 yy,xx=np.mgrid[:G,:G];occupied={}
 for l,m in mm:
  if l not in CL:continue
  b=boxmask(m)
  if b is None:continue
  x0,y0,x1,y1=b;w=x1-x0;h=y1-y0
  if w*h<2:continue
  cx=(x0+x1)/2;cy=(y0+y1)/2;x=min(G-1,int(cx));y=min(G-1,int(cy));k=CL.index(l)
  rad=np.clip(min(w,h)/6,.7,3)
  g=np.exp(-((xx-x)**2+(yy-y)**2)/(2*rad**2));heat[k]=np.maximum(heat[k],g)
  valid[k,heat[k]>.01]=True;valid[:,y,x]=True
  if (y,x) in occupied:
   bv[y,x]=0;whole[y,x]=-1
  else:
   box[:,y,x]=[cx-x,cy-y,np.log(max(1,w)/G),np.log(max(1,h)/G)];bv[y,x]=1
   if e['form'] in ('W','P'):whole[y,x]=1 if e['form']=='W' else 0
   occupied[y,x]=k
  a=m&(count==1);vote[0,a]=(cx-(xx[a]+.5))/G;vote[1,a]=(cy-(yy[a]+.5))/G;vv[a]=1/max(1,np.sqrt(a.sum()))
 return dict(heat=heat,center_valid=valid,box=box,box_valid=bv,whole=whole,sem=sem,sem_weight=sw,vote=vote,vote_valid=vv)
