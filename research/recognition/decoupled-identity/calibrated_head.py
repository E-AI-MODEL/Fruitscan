"""Frozen vision encoder + own balanced crop classification head; no semantic full-frame labels."""
import collections,hashlib,json,pathlib,time,statistics,os
from PIL import Image,ImageOps
import numpy as np
from sklearn.linear_model import LogisticRegression
from benchmark import R,P,S,TARGET,classes,norm,vision,prep,proposal,crop,iou,eval_image
C=10;MIN_P=.65;MIN_MARGIN=.15

def embeddings(ims):
 out=[];t=time.perf_counter()
 for i in range(0,len(ims),8):out.append(vision.run(None,{'pixel_values':np.stack([prep(x) for x in ims[i:i+8]])})[0]);
 return norm(np.concatenate(out)),(time.perf_counter()-t)*1000

train=[];labels=[];receipt=[]
def add(im,label,source,key,group=None):train.append(im);labels.append(label);receipt.append({'source':source,'key':key,'label':label,'group':group or source+':'+key.split('/')[0]})
for r in json.load(open(S/'train-manifest.json')):
 if r['status']!='ok':continue
 im=Image.open(S/'train'/r['file']).convert('RGB');m=Image.open(S/'train'/r['mask']).convert('L');gt=m.getbbox();add(crop(im,gt,.12),r['category'],'PEAR',r['instance']+'/'+r['file'])
 # Sample one outside-object background crop per training frame, cap at 30.
 if sum(x['source']=='PEAR background' for x in receipt)<30:
  W,H=im.size
  for x,y in [(0,0),(W//2,0),(0,H//2),(W//2,H//2)]:
   box=(x,y,x+W//2,y+H//2)
   if not m.crop(box).getbbox():add(im.crop(box),'negative','PEAR background',r['instance']+'/'+r['file'],'PEAR:'+r['instance']);break
for r in json.load(open(P/'fruits-manifest.json')):
 if 'file' not in r:continue
 im=Image.open(P/'fruits360'/r['file']).convert('RGB');a=np.asarray(im,dtype=np.int16);mask=(a.min(2)<224)&((a.max(2)-a.min(2)>18)|(a.min(2)<160));ys,xs=np.where(mask);bb=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)] if len(xs) else [0,0,*im.size];add(crop(im,bb,.12),r['category'],'Fruits360',r['sha256'],'Fruits360:'+r['instance'])
oi=S/'openimages'
for r in json.load(open(oi/'validated.json')):
 if r['split']!='train':continue
 q=oi/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg')).convert('RGB')
 for m in r['annotations']:
  ma=Image.open(q/m['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST);bb=ma.getbbox();
  if bb:add(crop(im,bb,.12),m['class_name'],'Open Images',r['image_id']+'/'+m['MaskPath'])
print('training',collections.Counter(labels),flush=True);Y=np.asarray(labels);cache=R/'training-features-private.npz'
if cache.exists():
 cached=np.load(cache);assert np.array_equal(cached['labels'],Y);X=cached['features'];print('using frozen training embeddings',len(X),flush=True)
else:
 X,ms=embeddings(train);np.savez(cache,features=X,labels=Y);print('embeddings ms',round(ms),flush=True)
# deterministic grouped calibration: same PEAR specimen / Fruits360 type / Open Images ID stays in one group.
G=[x['group'] for x in receipt];valid=np.array([int(hashlib.sha256(('EAI-calibrate-v1:'+g).encode()).hexdigest()[:8],16)%5==0 for g in G]);assert not set(np.asarray(G)[valid])&set(np.asarray(G)[~valid]);assert set(Y[~valid])==set(Y)
# Fit several prespecified regularization strengths on calibration-training only,
# choose a threshold pair using grouped validation only. Never inspect final holdouts for selection.
choices=[]
for reg in (1,10,50):
 h=LogisticRegression(C=reg,max_iter=1500,class_weight='balanced',random_state=2026).fit(X[~valid],Y[~valid]);probmat=h.predict_proba(X[valid]);indices=np.argsort(probmat,axis=1)[:,::-1];best=h.classes_[indices[:,0]];scores=probmat[np.arange(len(probmat)),indices[:,0]];margins=scores-probmat[np.arange(len(probmat)),indices[:,1]];truth=Y[valid];raw=best==truth
 for score_cut in (.3,.4,.5,.6,.7,.8,.9):
  for margin_cut in (.05,.10,.15,.20,.25):
   accept=(best!='negative')&(scores>=score_cut)&(margins>=margin_cut);correct=accept&raw;prec=correct.sum()/max(1,accept.sum());rec=correct.sum()/max(1,(truth!='negative').sum());choices.append((float(prec),float(rec),int(accept.sum()),reg,score_cut,margin_cut,h))
qualified=[x for x in choices if x[0]>=.90 and x[2]>=10];chosen=max(qualified,key=lambda x:(x[1],x[0])) if qualified else max(choices,key=lambda x:(x[0] if x[2]>=10 else -1,x[1]));precision,recall,accepted,C,MIN_P,MIN_MARGIN,head=chosen
cal={'train_examples':int((~valid).sum()),'validation_examples':int(valid.sum()),'validation_groups':sorted(set(np.asarray(G)[valid])),'precision':precision,'recall':recall,'accepted':accepted,'C':C,'threshold_score':MIN_P,'threshold_margin':MIN_MARGIN,'qualified':bool(qualified)};print('calibration', {k:v for k,v in cal.items() if k!='validation_groups'},flush=True);(R/'calibration.json').write_text(json.dumps(cal,indent=2));np.savez(R/'calibrated-head.npz',coef=head.coef_,intercept=head.intercept_,classes=head.classes_);(R/'calibrated-source-receipt.json').write_text(json.dumps(receipt,indent=2));

def classify(imgs):
 if not imgs:return [],0
 V,ms=embeddings(imgs);probs=head.predict_proba(V);out=[]
 for p in probs:
  r=np.argsort(p)[::-1];best=str(head.classes_[r[0]]);prob=float(p[r[0]]);margin=prob-float(p[r[1]]);out.append({'label':best,'score':prob,'margin':margin,'accepted':best in TARGET and prob>=MIN_P and margin>=MIN_MARGIN,'top3':[(str(head.classes_[i]),float(p[i]))for i in r[:3]]})
 return out,ms

def full(im):
 boxes,t=proposal(im);p,ct=classify([crop(im,x['bbox'],.12) for x in boxes]);return [dict(x,**q) for x,q in zip(boxes,p)],t,ct
rep={'calibration':cal,'threshold_score':MIN_P,'threshold_margin':MIN_MARGIN,'head_C':C,'training_counts':dict(collections.Counter(labels)),'training_source_counts':dict(collections.Counter(x['source'] for x in receipt)),'head_sha256':hashlib.sha256((R/'calibrated-head.npz').read_bytes()).hexdigest(),'pear':[],'market':[],'oi_oracle':[]}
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
pear=rep['pear'];market=[q for scene in rep['market'] for q in scene['points']];support=[x for x in market if x['target'] in TARGET];oi=rep['oi_oracle'];rep['summary']={'pear_oracle_correct':sum(r['oracle']['label']==r['expected'] for r in pear),'pear_oracle_correct_accepted':sum(r['oracle']['label']==r['expected'] and r['oracle']['accepted'] for r in pear),'pear_correct_detection':sum(any(q['iou']>=.5 and q['label']==r['expected'] and q['accepted'] for q in r['proposals']) for r in pear),'pear_accepted_boxes':sum(q['accepted'] for r in pear for q in r['proposals']),'pear_wrong_accepted_boxes':sum(q['accepted'] and not(q['iou']>=.5 and q['label']==r['expected']) for r in pear for q in r['proposals']),'market_supported_points':len(support),'market_correct_accepted':sum(q['correct'] for q in support),'market_wrong_accepted':sum(q['accepted'] and not q['correct'] for q in market),'market_total_accepted':sum(q['accepted'] for q in market),'oi_target_crops':sum(r['expected'] in TARGET for r in oi),'oi_correct_accepted':sum(r['expected']==r['label'] and r['accepted'] for r in oi),'oi_wrong_accepted':sum(r['expected']!=r['label'] and r['accepted'] for r in oi),'oi_negative_crops':sum(r['expected']=='negative' for r in oi),'oi_negative_accepted':sum(r['expected']=='negative' and r['accepted'] for r in oi),'median_detector_ms':statistics.median(r['detector_ms'] for r in pear),'median_classifier_ms':statistics.median(r['classify_ms'] for r in pear)};(R/'calibrated-results.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep['summary'],indent=2),flush=True)
