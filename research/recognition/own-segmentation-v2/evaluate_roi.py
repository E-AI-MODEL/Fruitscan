import json,base64,statistics,time,pathlib,collections
import numpy as np
from PIL import Image,ImageOps
import torch
from train import ROOT,SOURCE,image_tensor,sha
from train_roi import ROI,model_init,crop

def b64(x):return base64.b64encode(x.tobytes()).decode()

def main():
 torch.set_num_threads(4);model=model_init(False);model.load_state_dict(torch.load(ROOT/'roi.pth',weights_only=True,map_location='cpu'));model.eval();cases=[];private=[]
 def sample(im,m,source,kind,instance):
  if not m.getbbox():return
  im,m,_=crop(im,m,None);gt=np.asarray(m)>0;x=image_tensor(im).unsqueeze(0);t=time.perf_counter();z=model(x);pred=z.softmax(1)[0,1].numpy()>=.5;dt=(time.perf_counter()-t)*1000;hit=(pred&gt).sum();union=(pred|gt).sum();r={'source':source,'class':kind,'instance':instance,'roi_iou':float(hit/max(1,union)),'precision':float(hit/max(1,pred.sum())),'recall':float(hit/max(1,gt.sum())),'latency_ms':round(dt,2)};cases.append(r);private.append(dict(r,ground_truth=b64(gt.astype(np.uint8)),rgba=b64(np.asarray(im.convert('RGBA'),dtype=np.uint8)),prediction=b64(pred.astype(np.uint8))))
 with torch.inference_mode():
  model(torch.zeros((1,3,ROI,ROI)))
  for r in json.load(open(ROOT/'pear-holdout-manifest.json')):
   ps=[SOURCE/'test'/r['scene']/a['file'] for a in r['records']];im=Image.open(ps[0]).convert('RGB');m=Image.open(ps[1]).convert('L').point(lambda p:255 if p else 0);sample(im,m,'PEAR',r['category'],r['instance'])
  p=ROOT/'openimages'
  for r in json.load(open(p/'validated.json')):
   if r['split']!='holdout':continue
   d=p/'selected'/r['image_id'];im=ImageOps.exif_transpose(Image.open(d/'image.jpg')).convert('RGB');
   for a in r['annotations']:
    if a['class_name']=='negative':continue
    m=Image.open(d/a['MaskPath']).convert('L').resize(im.size,Image.Resampling.NEAREST).point(lambda p:255 if p else 0);sample(im,m,'Open Images',a['class_name'],r['image_id']+'/'+a['MaskPath'])
 (ROOT/'roi-comparison-private.json').write_text(json.dumps(private,separators=(',',':')));(ROOT/'roi-evaluation.json').write_text(json.dumps({'model_sha256':sha(ROOT/'roi.pth'),'cases':cases},indent=2));print({s:{'n':len(v),'iou':statistics.mean(x['roi_iou'] for x in v),'matched_at_05':sum(x['roi_iou']>=.5 for x in v),'latency':statistics.median(x['latency_ms'] for x in v)} for s in ('PEAR','Open Images') for v in [[x for x in cases if x['source']==s]]},flush=True)
if __name__=='__main__':main()
