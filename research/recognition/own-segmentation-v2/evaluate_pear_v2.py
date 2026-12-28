"""Frozen checkpoint evaluation. Full-frame masks + selected real-image points; no training on holdouts."""
import collections, hashlib, json, pathlib,time,statistics,os
from PIL import Image,ImageOps
import numpy as np
import torch
from train import EAIContour,CLASSES,ROOT,SOURCE,S,image_tensor,sha
THRESHOLD=.60

def eval_mask(model,im):
 im=ImageOps.exif_transpose(im).convert('RGB');i=image_tensor(im.resize((S,S),Image.Resampling.BILINEAR)).unsqueeze(0)
 t=time.perf_counter();z=model(i);p,c=z.softmax(1).max(1);return c[0].numpy(),p[0].numpy(),(time.perf_counter()-t)*1000

def sparse(model,images,annotations,legacy=False):
 rows=[]
 for name,points in annotations.items():
  if legacy:points=points['points']
  path=images/name;c,p,dt=eval_mask(model,Image.open(path));results=[]
  for px,py,target in points:
   target={'pepper':'longpepper'}.get(target,target);target=target if target in CLASSES else 'unknown';pred=int(c[int(py*S),int(px*S)]);conf=float(p[int(py*S),int(px*S)]);accepted=(pred!=0 and conf>=THRESHOLD);label=CLASSES[pred];results.append({'point':[px,py],'expected':target,'predicted':label,'score':round(conf,4),'accepted':accepted,'correct':label==target})
  rows.append({'file':name,'sha256':sha(path),'latency_ms':round(dt,2),'points':results})
 return rows

def summarize(rows):
 pp=[p for r in rows for p in r['points']];support=[p for p in pp if p['expected'] in CLASSES[1:]];other=[p for p in pp if p['expected'] not in CLASSES[1:]];per=collections.defaultdict(collections.Counter)
 for p in pp:
  q=per[p['expected']];q['points']+=1;q['raw_correct']+=int(p['correct']);q['correct_accepted']+=int(p['correct'] and p['accepted']);q['wrong_accepted']+=int(not p['correct'] and p['accepted']);q['abstained']+=int(not p['accepted'])
 return {'total_points':len(pp),'supported_points':len(support),'supported_raw_correct':sum(p['correct'] for p in support),'supported_correct_accepted':sum(p['correct'] and p['accepted'] for p in support),'accepted_total':sum(p['accepted'] for p in pp),'wrong_accepted':sum(p['accepted'] and not p['correct'] for p in pp),'other_points':len(other),'other_false_accepts':sum(p['accepted'] for p in other),'median_cpu_inference_ms':statistics.median(r['latency_ms'] for r in rows),'per_class':dict(per)}

def main():
 torch.set_num_threads(4);model=EAIContour(False);model.load_state_dict(torch.load(ROOT/'ownseg-v2.pth',weights_only=True,map_location='cpu'),strict=True);model.eval();r={'model_sha256':sha(ROOT/'ownseg-v2.pth'),'training_receipt_sha256':sha(ROOT/'source-receipt.json'),'fixed_acceptance_threshold':THRESHOLD,'train_classes':CLASSES,'heldout_pear':[],'benchmark_policy':{'min_supported_point_recall':.70,'max_wrong_fraction_of_accepts':.10,'min_pear_mean_mask_iou':.45,'note':'diagnostic minimum gate only; not sufficient for product deployment or physical-phone tracking'}}
 train_receipt=json.load(open(ROOT/'source-receipt.json'));train_instances={x['instance'] for x in train_receipt['sources'] if x['source'].startswith('PEAR')}
 with torch.inference_mode():
  model(torch.zeros((1,3,S,S)))
  for m in json.load(open(ROOT/'pear-holdout-manifest.json')):
   assert m['instance'] not in train_instances
   recs=m['records'];paths=[SOURCE/'test'/m['scene']/v['file'] for v in recs];assert all(sha(p)==v['sha256'] for p,v in zip(paths,recs)),m['scene'];im=Image.open(paths[0]);ma=Image.open(paths[1]).convert('L');gt=np.asarray(ma.resize((S,S),Image.Resampling.NEAREST))>0;label=CLASSES.index(m['category']);pred,conf,dt=eval_mask(model,im);actual=(pred==label)&(conf>=THRESHOLD);inter=(actual&gt).sum();union=(actual|gt).sum();anymask=(pred!=0)&(conf>=THRESHOLD);binary_union=(anymask|gt).sum();r['heldout_pear'].append({'scene':m['scene'],'instance':m['instance'],'class':m['category'],'class_iou':float(inter/union) if union else 0,'foreground_iou':float((anymask&gt).sum()/binary_union) if binary_union else 0,'accepted_mask_precision':float(inter/max(1,actual.sum())),'accepted_mask_recall':float(inter/max(1,gt.sum())),'confident_wrong_background_pixels':int((anymask&~gt).sum()),'latency_ms':round(dt,2),'source':recs})
  fresh=json.load(open(ROOT/'holdout-annotations.json'))['images'];legacy=json.load(open(pathlib.Path(os.environ.get('EAI_PRIOR_BENCHMARK','./prior-benchmark'))/'annotations.json'))['images'];r['fresh_market']=sparse(model,ROOT/'holdout',fresh);r['prior_diagnostic_market']=sparse(model,pathlib.Path(os.environ.get('EAI_PRIOR_BENCHMARK','./prior-benchmark')),legacy,True)
 r['fresh_market_summary']=summarize(r['fresh_market']);r['prior_diagnostic_summary']=summarize(r['prior_diagnostic_market']);r['pear_summary']={'instances':len(r['heldout_pear']),'mean_class_iou':statistics.mean(x['class_iou'] for x in r['heldout_pear']),'mean_foreground_iou':statistics.mean(x['foreground_iou'] for x in r['heldout_pear']),'mean_recall':statistics.mean(x['accepted_mask_recall'] for x in r['heldout_pear'])};s=r['fresh_market_summary'];p=r['pear_summary'];r['gate_passed']=s['supported_correct_accepted']/s['supported_points']>=.7 and s['wrong_accepted']/max(1,s['accepted_total'])<=.1 and p['mean_class_iou']>=.45
 (ROOT/'evaluation-pear-v2.json').write_text(json.dumps(r,indent=2));print(json.dumps({k:r[k] for k in ('fresh_market_summary','prior_diagnostic_summary','pear_summary','gate_passed')},indent=2),flush=True)
if __name__=='__main__':main()
