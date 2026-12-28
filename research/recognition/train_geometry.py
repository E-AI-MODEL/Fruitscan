import json,sys,pathlib,time,random,hashlib,collections
import numpy as np,onnxruntime as ort
from PIL import Image,ImageOps,ImageEnhance
from sklearn.linear_model import LogisticRegression
from scipy import ndimage as ndi
R=pathlib.Path(__import__('os').environ.get('FRUITSCAN_RESEARCH_DIR','/tmp/3dscan-automatic')); rng=random.Random(9261);s=ort.SessionOptions();s.intra_op_num_threads=2;m=ort.InferenceSession(str(R/'mobile-features.onnx'),sess_options=s,providers=['CPUExecutionProvider']);
classes=['apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin','negative']
# Standardize unknown backgrounds to neutral and retain aspect ratio, consistent with camera crop.
def crop_image(im):
 a=np.array(im.convert('RGB'));m=(np.max(a,axis=2)-np.min(a,axis=2)>20)&(np.max(a,axis=2)>35);ys,xs=np.where(m)
 if len(xs)>20:im=im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
 return im

def square(im,mask=None,bg=224,angle=0):
 im=im.convert('RGB');a=np.array(im,dtype=np.int16);ma=Image.fromarray(((a.max(axis=2)-a.min(axis=2)>18)&(a.max(axis=2)>30)).astype('uint8')*255) if mask is None else mask.convert('L').point(lambda v:255 if v>0 else 0)
 if angle:
  im=im.rotate(angle,Image.Resampling.BILINEAR,expand=True,fillcolor=(bg,bg,bg));ma=ma.rotate(angle,Image.Resampling.NEAREST,expand=True,fillcolor=0)
 n=max(im.size);factor=196/n;sz=tuple(max(1,round(v*factor)) for v in im.size);im=im.resize(sz,Image.Resampling.BILINEAR);ma=ma.resize(sz,Image.Resampling.BILINEAR);sq=Image.new('RGB',(224,224),(bg,bg,bg));offset=((224-sz[0])//2,(224-sz[1])//2);sq.paste(im,offset,ma);ms=Image.new('L',(224,224),0);ms.paste(ma,offset);return sq,ms

def inf(pair):
 im,ms=pair;x=np.asarray(im,np.float32).transpose(2,0,1)[None]/127.5-1;v=m.run(None,{'pixel_values':x})[0][0];v=v/max(1e-6,np.linalg.norm(v));mask=np.asarray(ms)>128;yy,xx=np.where(mask);a=np.asarray(im.convert('HSV'),np.float32)[mask]/255
 if len(xx)<10:return np.r_[v,np.zeros(56)]
 cov=np.cov(np.stack([xx,yy])); eig=np.sqrt(np.maximum(np.linalg.eigvalsh(cov),1));ratio= eig[0]/eig[1]; fill=len(xx)/((xx.max()-xx.min()+1)*(yy.max()-yy.min()+1));per=(mask&~ndi.binary_erosion(mask)).sum();compact=4*np.pi*len(xx)/max(per*per,1);rad=np.hypot(xx-xx.mean(),yy-yy.mean());features=[ratio,fill,compact,rad.mean()/max(rad.max(),1),rad.std()/max(rad.max(),1),a[:,1].mean(),a[:,2].mean(),a[:,1].std()];
 for col,bins in [(0,24),(1,12),(2,12)]:
  hist=np.histogram(a[:,col],bins=bins,range=(0,1))[0]/len(xx);features.extend(np.sqrt(hist))
 f=np.array(features);assert len(f)==56;return np.r_[v*1.0,f*1.3]
X=[];Y=[];T=[];meta=[];start=time.time();counts=collections.Counter();
for rec in json.load(open(R/'crop-manifest.json')):
 if 'error'in rec:continue
 im=Image.open(R/'crops'/rec['file']);mask=Image.open(R/'crops'/rec['mask']);cat=rec['category'];bbox=mask.getbbox();im=im.crop(bbox);mask=mask.crop(bbox)
 if rec['split']=='test':T.append((inf(square(im,mask)),cat,rec['instance'],'PEAR heldout mask crop'));continue
 for angle,bg in [(0,224),(90,224),(-45,140),(180,190),(45,245)]:X.append(inf(square(im,mask,bg,angle)));Y.append(cat)
 counts[cat]+=1;meta.append(rec['crop_sha256'])
for rec in json.load(open(R/'fruits-manifest.json')):
 if 'error'in rec:continue
 im=crop_image(Image.open(R/'fruits360'/rec['file']));cat=rec['category'];
 for angle,bg in [(0,224),(90,224),(180,210)]:X.append(inf(square(im,None,bg,angle)));Y.append(cat)
 counts[cat]+=1;meta.append(rec['sha256'])
for p in (pathlib.Path(__file__).resolve().parents[2]/'tests/fixtures/isolated-fruits').glob('*.jpg'):
 im=crop_image(Image.open(p));T.append((inf(square(im)),p.stem,p.name,'Fruits360 isolated check; dataset family overlap possible'))
print('train source counts',counts,'elapsed',round(time.time()-start,1),flush=True);assert set(classes).issubset(set(Y)),set(classes)-set(Y)
model=LogisticRegression(C=100,max_iter=1500,class_weight='balanced').fit(np.array(X),Y);results=[]
for v,cat,id,scope in T:
 pr=model.predict_proba([v])[0];i=np.argsort(pr)[::-1];res={'expected':cat,'instance':id,'scope':scope,'predicted':model.classes_[i[0]],'score':float(pr[i[0]]),'margin':float(pr[i[0]]-pr[i[1]])};results.append(res);print(res,flush=True)
# Only a diagnostic crop classifier. Bounds and detection remain independent.
report={'training_sources':dict(counts),'training_augmented_count':len(Y),'test_results':results,'head_classes':model.classes_.tolist(),'source_digest':hashlib.sha256(''.join(sorted(meta)).encode()).hexdigest()};(R/'head-report.json').write_text(json.dumps(report,indent=2));head={'classes':model.classes_.tolist(),'weights':model.coef_.tolist(),'bias':model.intercept_.tolist(),'feature_normalization':'L2 plus geometric/color descriptors','source_digest':report['source_digest']};(R/'head.json').write_text(json.dumps(head,separators=(',',':')));print('elapsed total',round(time.time()-start,1))
