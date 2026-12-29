"""Frozen joint model, proposals exact existing JS decoder, supervised mask association.
Retain unknown proposals instead of treating absent segmentation as background."""
import os,sys,pathlib,hashlib,json,math,subprocess
os.environ['OMP_NUM_THREADS']='4'
import numpy as np
from PIL import Image,ImageOps,ImageDraw
sys.path.insert(0,str(pathlib.Path(__file__).parent/'deps'))
import onnxruntime as ort
R=pathlib.Path(__file__).parent.resolve();P=R.parent
S=['negative','apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
M=P/'joint-private.onnx';assert sha(M)==json.load(open(P/'joint-export.json'))['sha256']
op=ort.SessionOptions();op.intra_op_num_threads=3;op.inter_op_num_threads=1
session=ort.InferenceSession(str(M),sess_options=op,providers=['CPUExecutionProvider'])
def predict(img):
 x=np.asarray(img.resize((256,256),Image.Resampling.BILINEAR),np.float32).transpose(2,0,1)[None]/255
 return session.run(None,{'rgb':x})[0][0]
def crop_box(b,w,h):
 x0,y0,x1,y1=b;dx=(x1-x0)*.12;dy=(y1-y0)*.12;return (max(0,int(x0-dx)),max(0,int(y0-dy)),min(w,int(x1+dx+.5)),min(h,int(y1+dy+.5)))
def records(mode):
 if mode=='extra':
  q={r['id']:r for r in json.load(open(R/'extra'/'qualification.json'))['rows'] if not r['state'].startswith('exclude-')}
  return [(r,R/'extra'/'source'/r['id'],r['split']) for r in json.load(open(R/'extra'/'train-receipts.json')) if r['id'] in q and r['status']=='ok']
 if mode=='fit':
  split={a['group'][8:]:a['split'] for a in json.load(open(P/'joint-training-receipt.json'))['data'] if a['source']=='official-OI-train'}
  return [(r,P/'source'/r['id'],split[r['id']]) for r in json.load(open(P/'train-receipts.json')) if r['id'] in split and r['status']=='ok']
 qualified={r['id'] for r in json.load(open(R/'frozen-test.json'))['rows'] if not r['excluded']}
 return [(r,R/'source'/r['id'],'test') for r in json.load(open(R/'receipts.json')) if r['status']=='ok' and r['id'] in qualified]
def masks(r,d,w,h):
 out=[]
 for a in r['annotations']:
  p=d/a['MaskPath'];assert sha(p)==a['sha256']
  m=np.asarray(Image.open(p).convert('L').resize((w,h),Image.Resampling.NEAREST))>0
  if not m.any():continue
  yy,xx=np.where(m);b=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)]
  out.append((a['kind'],m,b,a['MaskPath']))
 return out
def iou(a,b):
 x0,y0,x1,y1=a;u0,v0,u1,v1=b
 n=max(0,min(x1,u1)-max(x0,u0))*max(0,min(y1,v1)-max(y0,v0));return n/max(1,(x1-x0)*(y1-y0)+(u1-u0)*(v1-v0)-n)
def main(mode):
 out=[];dest=R/(mode+'-crops');dest.mkdir(exist_ok=True)
 for r,d,split in records(mode):
  id=r['id'];assert sha(d/'original.jpg')==r['original_sha256'];im=Image.open(d/'input.jpg').convert('RGB');w,h=im.size
  m=masks(r,d,w,h);z=predict(im);tmp=R/'frame.f32';z.astype('<f4').tofile(tmp)
  ps=json.loads(subprocess.check_output(['node',str(R/'decode.mjs'),str(tmp)]))
  # Include TRUE individual objects as positive reference crops during fitting only; actual proposals separately.
  boxes=[(p['bbox'],p,'proposal') for p in ps]
  if mode in ('fit','extra'):boxes += [([b[0]/w*64,b[1]/h*64,b[2]/w*64,b[3]/h*64],None,'reference') for _,_,b,_ in m]
  for k,(b,p,origin) in enumerate(boxes):
   b=[float(x/64*(h if i%2 else w)) for i,x in enumerate(b)];bb=crop_box(b,w,h)
   if bb[2]-bb[0]<12 or bb[3]-bb[1]<12:continue
   ranked=sorted([(iou(b,g),kind,g,file) for kind,_,g,file in m],reverse=True)
   best=ranked[0] if ranked else (0,'unknown',None,None)
   label=best[1] if best[0]>=.5 and (len(ranked)<2 or best[0]-ranked[1][0]>=.15) else 'unknown'
   c=im.crop(bb);name=f'{id}-{k:02d}';c.save(dest/(name+'.jpg'),quality=94)
   row=dict(name=name,id=id,split=split,origin=origin,bbox=b,crop=bb,aspect=c.width/c.height,sourceSha=r['original_sha256'],proposal=p,label=label,best_iou=best[0],mask=best[3],other_iou=ranked[1][0] if len(ranked)>1 else 0)
   out.append(row)
  print(mode,id,len(boxes),flush=True)
 (R/(mode+'-crops.json')).write_text(json.dumps(out,indent=2))
if __name__=='__main__':main(sys.argv[1])
