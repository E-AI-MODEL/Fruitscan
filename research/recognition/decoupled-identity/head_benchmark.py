"""Frozen vision encoder + own balanced crop classification head; no semantic full-frame labels."""
import collections,hashlib,json,pathlib,time,statistics,os
from PIL import Image,ImageOps
import numpy as np
from sklearn.linear_model import LogisticRegression
from benchmark import R,P,S,TARGET,classes,norm,vision,prep,proposal,crop,iou,eval_image
C=.8;MIN_P=.65;MIN_MARGIN=.15

def embeddings(ims):
 out=[];t=time.perf_counter()
 for i in range(0,len(ims),8):out.append(vision.run(None,{'pixel_values':np.stack([prep(x) for x in ims[i:i+8]])})[0]);
 return norm(np.concatenate(out)),(time.perf_counter()-t)*1000

train=[];labels=[];receipt=[]
def add(im,label,source,key):train.append(im);labels.append(label);receipt.append({'source':source,'key':key,'label':label})
for r in json.load(open(S/'train-manifest.json')):
 if r['status']!='ok':continue
 im=Image.open(S/'train'/r['file']).convert('RGB');m=Image.open(S/'train'/r['mask']).convert('L');gt=m.getbbox();add(crop(im,gt,.12),r['category'],'PEAR',r['instance']+'/'+r['file'])
 # Sample one outside-object background crop per training frame, cap at 30.
 if sum(x['source']=='PEAR background' for x in receipt)<30:
  W,H=im.size
  for x,y in [(0,0),(W//2,0),(0,H//2),(W//2,H//2)]:
   box=(x,y,x+W//2,y+H//2)
   if not m.crop(box).getbbox():add(im.crop(box),'negative','PEAR background',r['instance']+'/'+r['file']);break
for r in json.load(open(P/'fruits-manifest.json')):
 if 'file' not in r:continue
 im=Image.open(P/'fruits360'/r['file']).convert('RGB');a=np.asarray(im,dtype=np.int16);mask=(a.min(2)<224)&((a.max(2)-a.min(2)>18)|(a.min(2)<160));ys,xs=np.where(mask);bb=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)] if len(xs) else [0,0,*im.size];add(crop(im,bb,.12),r['category'],'Fruits360',r['sha256'])
oi=S/'openimages'
for r in json.load(open(oi/'validated.json')):
 if r['split']!='train':continue
 q=oi/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB')
 for m in r['annotations']:
  ma=Image.open(q/m['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST);bb=ma.getbbox();
  if bb:add(crop(im,bb,.12),m['class_name'],'Open Images',r['image_id']+'/'+m['MaskPath'])
print('training',collections.Counter(labels),flush=True);X,ms=embeddings(train);print('embeddings ms',round(ms),flush=True);head=LogisticRegression(C=C,max_iter=1500,class_weight='balanced',random_state=2026).fit(X,np.asarray(labels));np.savez(R/'head.npz',coef=head.coef_,intercept=head.intercept_,classes=head.classes_);(R/'head-source-receipt.json').write_text(json.dumps(receipt,indent=2));
def classify(imgs):
 if not imgs:return [],0
 V,ms=embeddings(imgs);probs=head.predict_proba(V);out=[]
 for p in probs:
  r=np.argsort(p)[::-1];best=str(head.classes_[r[0]]);prob=float(p[r[0]]);margin=prob-float(p[r[1]]);out.append({'label':best,'score':prob,'margin':margin,'accepted':best in TARGET and prob>=MIN_P and margin>=MIN_MARGIN,'top3':[(str(head.classes_[i]),float(p[i]))for i in r[:3]]})
 return out,ms

def full(im):
 boxes,t=proposal(im);p,ct=classify([crop(im,x['bbox'],.12) for x in boxes]);return [dict(x,**q) for x,q in zip(boxes,p)],t,ct
rep={'threshold_score':MIN_P,'threshold_margin':MIN_MARGIN,'head_C':C,'training_counts':dict(collections.Counter(labels)),'training_source_counts':dict(collections.Counter(x['source'] for x in receipt)),'head_sha256':hashlib.sha256((R/'head.npz').read_bytes()).hexdigest(),'pear':[],'market':[],'oi_oracle':[]}
for pair in json.load(open(S/'pear-holdout-manifest.json')):
 scene=pair['scene'];im=Image.open(P/'test'/scene/pair['records'][0]['file']).convert('RGB');proposals,dms,cms=full(im);gt=Image.open(P/'test'/scene/pair['records'][1]['file']).convert('L').getbbox();oracle,oms=classify([crop(im,gt,.12)]);oracle=oracle[0];r={'scene':scene,'expected':pair['category'],'oracle':oracle,'detector_ms':dms,'classify_ms':cms,'proposals':[dict(q,iou=iou(q['bbox'],gt)) for q in proposals]};rep['pear'].append(r);print(scene,r['expected'],oracle['label'],round(oracle['score'],2),[(q['label'],round(q['score'],2),round(q['iou'],2)) for q in r['proposals'] if q['accepted']],flush=True)
for name,points in json.load(open(S/'holdout-annotations.json'))['images'].items():
 im=ImageOps.exif_transpose(Image.open(S/'holdout'/name)).convert('RGB');boxes,dms,cms=full(im);w,h=im.size;pr=[]
 for x,y,expected in points:
  opts=[q for q in boxes if q['accepted'] and q['bbox'][0]<=x*w<=q['bbox'][2] and q['bbox'][1]<=y*h<=q['bbox'][3]];best=max(opts,key=lambda q:q['score'],default=None);pr.append({'target':expected,'predicted':best['label'] if best else None,'correct':bool(best and best['label']==expected),'accepted':bool(best)})
 rep['market'].append({'file':name,'detector_ms':dms,'classify_ms':cms,'proposals':boxes,'points':pr});print(name,'correct',sum(q['correct'] for q in pr),'wrong',sum(q['accepted'] and not q['correct'] for q in pr),flush=True)
# Freshly computed same-source holdout IDs, not trained, diagnostic crop-only.
for r in json.load(open(oi/'validated.json')):
 if r['split']!='holdout':continue
 q=oi/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB');img=[];labs=[]
 for m in r['annotations']:
  bb=Image.open(q/m['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST).getbbox()
  if bb:img.append(crop(im,bb,.12));labs.append(m['class_name'])
 p,_=classify(img);rep['oi_oracle'].extend(dict(q,expected=l,image_id=r['image_id']) for q,l in zip(p,labs))
pear=rep['pear'];market=[q for scene in rep['market'] for q in scene['points']];support=[x for x in market if x['target'] in TARGET];oi=rep['oi_oracle'];rep['summary']={'pear_oracle_correct':sum(r['oracle']['label']==r['expected'] for r in pear),'pear_oracle_correct_accepted':sum(r['oracle']['label']==r['expected'] and r['oracle']['accepted'] for r in pear),'pear_correct_detection':sum(any(q['iou']>=.5 and q['label']==r['expected'] and q['accepted'] for q in r['proposals']) for r in pear),'pear_accepted_boxes':sum(q['accepted'] for r in pear for q in r['proposals']),'pear_wrong_accepted_boxes':sum(q['accepted'] and not(q['iou']>=.5 and q['label']==r['expected']) for r in pear for q in r['proposals']),'market_supported_points':len(support),'market_correct_accepted':sum(q['correct'] for q in support),'market_wrong_accepted':sum(q['accepted'] and not q['correct'] for q in market),'market_total_accepted':sum(q['accepted'] for q in market),'oi_target_crops':sum(r['expected'] in TARGET for r in oi),'oi_correct_accepted':sum(r['expected']==r['label'] and r['accepted'] for r in oi),'oi_wrong_accepted':sum(r['expected']!=r['label'] and r['accepted'] for r in oi),'oi_negative_crops':sum(r['expected']=='negative' for r in oi),'oi_negative_accepted':sum(r['expected']=='negative' and r['accepted'] for r in oi),'median_detector_ms':statistics.median(r['detector_ms'] for r in pear),'median_classifier_ms':statistics.median(r['classify_ms'] for r in pear)};(R/'head-results.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep['summary'],indent=2),flush=True)
