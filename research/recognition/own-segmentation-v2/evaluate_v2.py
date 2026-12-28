"""Compare v1 and v2 on the same image-ID-disjoint Open Images annotated masks."""
import argparse,collections,json,statistics
from PIL import Image,ImageOps
import numpy as np
import torch
from scipy import ndimage as ndi
from train import ROOT,CLASSES,S,EAIContour,cid,sha
from evaluate import eval_mask,sparse,summarize,THRESHOLD

def score(model):
 p=ROOT/'openimages';rows=json.load(open(p/'validated.json'));train_ids={x['image_id'] for x in rows if x['split']=='train'};out=[]
 for r in rows:
  if r['split']!='holdout':continue
  assert r['image_id'] not in train_ids;q=p/'selected'/r['image_id'];assert sha(q/'image.jpg')==r['image_sha256'];im=Image.open(q/'image.jpg');pred,conf,dt=eval_mask(model,im);accept=(pred>0)&(conf>=THRESHOLD);label=np.full((S,S),255,np.uint8);covered=np.zeros((S,S),bool);conflict=np.zeros((S,S),bool);masks=[]
  for a in r['annotations']:
   assert sha(q/a['MaskPath'])==a['sha256'];gt=np.asarray(Image.open(q/a['MaskPath']).convert('L').resize((S,S),Image.Resampling.NEAREST))>0;c=cid(a['class_name']);conflict|=covered & gt & (label!=c);label[gt]=c;covered|=gt;masks.append((a,c,gt))
  label[conflict]=255;known=label!=255;target=known&(label>0);negative=known&(label==0);correct=accept&(pred==label)&target;wrong=accept&known&(pred!=label);mr=[]
  for a,c,gt in masks:
   gt=gt&~conflict
   if c==0 or gt.sum()<1:continue
   fg=(pred==c)&(conf>=THRESHOLD);cc,n=ndi.label(fg);best=0.
   for i in np.unique(cc[gt]):
    if i==0:continue
    z=cc==i;best=max(best,float((z&gt).sum()/max(1,(z|gt).sum())))
   mr.append({'mask':a['MaskPath'],'class':CLASSES[c],'pixels':int(gt.sum()),'correct_accepted_pixels':int((fg&gt).sum()),'annotated_recall':float((fg&gt).sum()/gt.sum()),'best_connected_region_iou':best})
  out.append({'image_id':r['image_id'],'image_sha256':r['image_sha256'],'target_pixels':int(target.sum()),'target_correct_accepted_pixels':int(correct.sum()),'known_wrong_accepted_pixels':int(wrong.sum()),'known_accepted_pixels':int((accept&known).sum()),'negative_pixels':int(negative.sum()),'negative_false_accepted_pixels':int((accept&negative).sum()),'masks':mr,'latency_ms':round(dt,2)})
 masks=[m for r in out for m in r['masks']];by=collections.defaultdict(list)
 for m in masks:by[m['class']].append(m)
 summary={'images':len(out),'target_masks':len(masks),'matched_regions_at_05':sum(m['best_connected_region_iou']>=.5 for m in masks),'mean_annotated_mask_recall':statistics.mean(m['annotated_recall'] for m in masks),'mean_best_connected_region_iou':statistics.mean(m['best_connected_region_iou'] for m in masks),'known_wrong_accepted_fraction':sum(r['known_wrong_accepted_pixels'] for r in out)/max(1,sum(r['known_accepted_pixels'] for r in out)),'negative_false_accept_fraction':sum(r['negative_false_accepted_pixels'] for r in out)/max(1,sum(r['negative_pixels'] for r in out)),'median_cpu_inference_ms':statistics.median(r['latency_ms'] for r in out),'per_class':{c:{'masks':len(v),'matched_regions_at_05':sum(x['best_connected_region_iou']>=.5 for x in v),'mean_recall':statistics.mean(x['annotated_recall'] for x in v),'mean_best_iou':statistics.mean(x['best_connected_region_iou'] for x in v)}for c,v in by.items()}}
 return summary,out

def main():
 torch.set_num_threads(4);r={'threshold':THRESHOLD,'description':'Known pixels only for classification errors; best connected-region IoU penalizes union with other instances. Unannotated pixels do not establish true negatives. Image-ID split frozen before training. Prior market benchmark reused for diagnosis.'}
 with torch.inference_mode():
  for n in ('ownseg.pth','ownseg-v2.pth'):
   model=EAIContour(False);model.load_state_dict(torch.load(ROOT/n,map_location='cpu',weights_only=True));model.eval();model(torch.zeros((1,3,S,S)));summary,out=score(model);m=sparse(model,ROOT/'holdout',json.load(open(ROOT/'holdout-annotations.json'))['images']);r[n]={'sha256':sha(ROOT/n),'openimages_summary':summary,'openimages_details':out,'market_diagnostic_summary':summarize(m),'market_diagnostic_details':m};print(n,json.dumps(summary,indent=2),flush=True);print('market',{k:v for k,v in summarize(m).items() if k!='per_class'},flush=True)
 (ROOT/'evaluation-v2.json').write_text(json.dumps(r,indent=2))
if __name__=='__main__':main()
