import json,time,pathlib,numpy as np,onnxruntime as ort
from PIL import Image
from regions import proposals,iou
R=pathlib.Path(__import__('os').environ.get('FRUITSCAN_RESEARCH_DIR','/tmp/3dscan-automatic'));head=json.loads((R/'head.json').read_text());W=np.array(head['weights']);bias=np.array(head['bias']);classes=head['classes'];s=ort.SessionOptions();s.intra_op_num_threads=2;m=ort.InferenceSession(str(R/'mobile-features.onnx'),sess_options=s,providers=['CPUExecutionProvider']);
# Same object normalization as training; no test mask or truth box used for proposals.
from scipy import ndimage as ndi
def square(im,mask=None,bg=224,angle=0):
 im=im.convert('RGB');a=np.array(im,dtype=np.int16);ma=Image.fromarray(((a.max(axis=2)-a.min(axis=2)>18)&(a.max(axis=2)>30)).astype('uint8')*255) if mask is None else mask.convert('L').point(lambda v:255 if v>0 else 0)
 if angle:
  im=im.rotate(angle,Image.Resampling.BILINEAR,expand=True,fillcolor=(bg,bg,bg));ma=ma.rotate(angle,Image.Resampling.NEAREST,expand=True,fillcolor=0)
 n=max(im.size);factor=196/n;sz=tuple(max(1,round(v*factor)) for v in im.size);im=im.resize(sz,Image.Resampling.BILINEAR);ma=ma.resize(sz,Image.Resampling.BILINEAR);sq=Image.new('RGB',(224,224),(bg,bg,bg));offset=((224-sz[0])//2,(224-sz[1])//2);sq.paste(im,offset,ma);ms=Image.new('L',(224,224),0);ms.paste(ma,offset);return sq,ms

def features(pair):
 im,ms=pair;x=np.asarray(im,np.float32).transpose(2,0,1)[None]/127.5-1;v=m.run(None,{'pixel_values':x})[0][0];v=v/max(1e-6,np.linalg.norm(v));mask=np.asarray(ms)>128;yy,xx=np.where(mask);a=np.asarray(im.convert('HSV'),np.float32)[mask]/255
 if len(xx)<10:return np.r_[v,np.zeros(56)]
 cov=np.cov(np.stack([xx,yy])); eig=np.sqrt(np.maximum(np.linalg.eigvalsh(cov),1));ratio= eig[0]/eig[1]; fill=len(xx)/((xx.max()-xx.min()+1)*(yy.max()-yy.min()+1));per=(mask&~ndi.binary_erosion(mask)).sum();compact=4*np.pi*len(xx)/max(per*per,1);rad=np.hypot(xx-xx.mean(),yy-yy.mean());features=[ratio,fill,compact,rad.mean()/max(rad.max(),1),rad.std()/max(rad.max(),1),a[:,1].mean(),a[:,2].mean(),a[:,1].std()];
 for col,bins in [(0,24),(1,12),(2,12)]:
  hist=np.histogram(a[:,col],bins=bins,range=(0,1))[0]/len(xx);features.extend(np.sqrt(hist))
 f=np.array(features);assert len(f)==56;return np.r_[v*1.0,f*1.3]

def infer(pair):
 v=features(pair);z=W@v+bias;z=np.exp(z-z.max());z/=z.sum();ii=np.argsort(z)[::-1];return classes[ii[0]],float(z[ii[0]]),float(z[ii[0]]-z[ii[1]])
meta=json.loads((R/'pear-manifest.json').read_text());sc={r['scene']:r for r in meta['scenes']};out=[]
paths=sorted(R.glob('test/*/rgb_frame_00000.png'));paths += list((pathlib.Path(__file__).resolve().parents[2]/'tests/fixtures/isolated-fruits').glob('*.jpg'))
for p in paths:
 im=Image.open(p).convert('RGB');mask=p.parent/'masks_frame_00000.png';truth=None
 if mask.exists():
  a=np.array(Image.open(mask));a=a[:,:,0] if a.ndim==3 else a;ys,xs=np.where(a>0);truth=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
 cat=sc.get(p.parent.name,{}).get('category',p.stem);pred=[];start=time.perf_counter()
 for box,ma,count in proposals(im):
  label,score,margin=infer(square(im.crop(box),ma));d={'label':label,'score':score,'margin':margin,'bbox':box,'iou':iou(box,truth) if truth else None};pred.append(d)
 # report all candidates and abstain based on predetermined conservative cutoff.
 accepted=[x for x in pred if x['label']!='negative' and x['score']>=.78 and x['margin']>=.45];dt=time.perf_counter()-start;print(p.parent.name,cat,round(dt,2),[(x['label'],round(x['score'],2),round(x['iou'] or 0,2)) for x in accepted],flush=True);out.append({'scene':p.parent.name,'expected':cat,'runtime_seconds':dt,'truth':truth,'candidates':pred,'accepted':accepted})
(R/'region-report.json').write_text(json.dumps(out,indent=2))
