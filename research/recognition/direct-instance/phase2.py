"""Predeclared continuation based on development-only undertraining. No test result used for selection."""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='4'
import pathlib,sys,json,collections,time,hashlib,random,subprocess
import numpy as np
import torch
from torch.nn import functional as F
from torch.utils.data import DataLoader,WeightedRandomSampler
from net import Direct,loss,G,CL
from data import build,ROOT as DATA_ROOT
import train as t
ROOT=pathlib.Path(os.environ['EAI_DIRECT_OUTPUT_ROOT']);R=ROOT/'phase2';R.mkdir(exist_ok=True);SEED=20261231;EPOCHS=24;BATCH=12
def extra(z,y):
 l,parts=loss(z,y);peak=y['heat'].eq(1);unique=peak.sum(1)==1;label=peak.float().argmax(1)
 ce=F.cross_entropy(z[:,:4],label,reduction='none');cl=(ce*unique).sum()/unique.sum().clamp_min(1)
 # independent centre size accuracy, IoU between actual predicted and labelled boxes, no reference at inference.
 bv=y['box_valid'];pred=torch.cat([z[:,4:6].sigmoid(),z[:,6:8].clamp(-4,0).exp()*G],1);ref=torch.cat([y['box'][:,:2],y['box'][:,2:].exp()*G],1)
 p0=pred[:,:2]-pred[:,2:]/2;p1=pred[:,:2]+pred[:,2:]/2;r0=ref[:,:2]-ref[:,2:]/2;r1=ref[:,:2]+ref[:,2:]/2
 inter=(torch.minimum(p1,r1)-torch.maximum(p0,r0)).clamp_min(0).prod(1);union=pred[:,2:].prod(1)+ref[:,2:].prod(1)-inter
 iou=(1-inter/union.clamp_min(.001));iou=(iou*bv).sum()/bv.sum().clamp_min(1)
 fg=1-z[:,9:14].softmax(1)[:,0];known=y['sem']>=0;truth=y['sem']>0;dice=1-(2*(fg*truth*known).sum()+1)/((fg*known).sum()+truth.sum()+1)
 return l+1.5*cl+2*iou+1.0*dice,parts+[float(cl.detach()),float(iou.detach()),float(dice.detach())]
def main():
 torch.manual_seed(SEED);random.seed(SEED);np.random.seed(SEED);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 first=t.load(ROOT/'train-contract.json');base=t.load(ROOT/'best-epoch.json');assert first['source_contract_sha']==t.sha(DATA_ROOT/'source-contract.json')
 # Source contract, not first prospective results. Restrict changes to training objective and schedule.
 allrows=build();assert first['source_contract_sha']==t.sha(DATA_ROOT/'source-contract.json');train=[e for e in allrows if e['partition']=='train'];dev=[e for e in allrows if e['partition']=='development'];assert len(train)==first['fit'] and len(dev)==first['development']
 model=Direct();model.load_state_dict(torch.load(ROOT/'private-best.pth',weights_only=True,map_location='cpu'));assert t.sha(ROOT/'private-best.pth')==base['sha256']
 opt=torch.optim.AdamW(model.parameters(),lr=.001,weight_decay=.0002);sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=EPOCHS,eta_min=.00012)
 weights=[(1.6 if e['form']=='W' else .7 if e['form']=='P' else 1.0) for e in train]
 source_tot={k:sum(w for w,e in zip(weights,train) if e['complete']==k) for k in (False,True)};weights=[.5*w/source_tot[e['complete']] for w,e in zip(weights,train)];sampler=WeightedRandomSampler(weights,len(train),replacement=True,generator=torch.Generator().manual_seed(SEED));loader=DataLoader(t.Train(train),batch_size=BATCH,sampler=sampler,num_workers=0)
 t.R=R;contract={'reason':'At first-stage epoch10, development only showed 4/35 raw named targets and no admissions. Predeclared further training before reading prospective outcomes. The first fixed 12-epoch experiment is retained separately.','seed':SEED,'epochs':EPOCHS,'batch':BATCH,'base_sha256':base['sha256'],'base_epoch':base['epoch'],'source_contract_sha256':first['source_contract_sha'],'train_scenes':len(train),'development_scenes':len(dev),'objective':'original + center-class CE, differentiable bbox IoU, foreground Dice; training sample context weighting W1.6 P.7 U1; source balance 50:50 OI/COCO','dev_selection':'development raw matched correct, then raw mask fit>=.5, then fewer admitted unmatched at fixed diagnostic threshold (separate admitted-only assignment); threshold grid on development only', 'base_selection':first['selection'],'test_policy':'Same reserved author-separated fresh cohort and fixed prior cohorts; all test results withheld from model/epoch/threshold selection. Both phase candidates evaluated, no tuning on heldout.'};(R/'train-contract.json').write_text(json.dumps(contract,indent=2));print(contract,flush=True)
 hist=[];best=(-1,-1,-1);ts=time.time()
 for ep in range(EPOCHS):
  st=time.time();model.train();ls=[];parts=[]
  for x,y in loader:
   z=model(x);l,p=extra(z,y);opt.zero_grad(set_to_none=True);l.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()));parts.append(p)
  sched.step();ps=t.decode(t.infer(model,dev),dev,'dev');m=t.aggregate(ps,dev,.35,.55);k=(m['raw_correct'],m['raw_mask_fit_05'],-m['unknown_admitted']);row={'epoch':ep+1,'loss':float(np.mean(ls)),'component_losses':np.mean(parts,axis=0).tolist(),'development':m,'seconds':round(time.time()-st,2)};hist.append(row);print(row,flush=True)
  if k>best:best=k;torch.save(model.state_dict(),R/'private-best.pth');(R/'best-epoch.json').write_text(json.dumps({'epoch':ep+1,'development':m,'sha256':t.sha(R/'private-best.pth')},indent=2))
  (R/'history.json').write_text(json.dumps(hist,indent=2))
 model.load_state_dict(torch.load(R/'private-best.pth',weights_only=True,map_location='cpu'));ps=t.decode(t.infer(model,dev),dev,'dev');choice,grid,eligible=t.pick(ps,dev);(R/'threshold-lock.json').write_text(json.dumps({'eligible':eligible,'selected':choice,'grid':grid,'model_sha256':t.sha(R/'private-best.pth')},indent=2));print('locked threshold',choice,'eligible',eligible,flush=True)
 model.eval();torch.onnx.export(model,torch.zeros((1,3,192,192)),R/'private-direct.onnx',input_names=['rgb'],output_names=['result'],opset_version=17,dynamo=False)
 res=[];parity=[]
 for part in ['fresh','regression19','regression56','regression69']:
  cohort=[e for e in allrows if e['partition']==part];z=t.infer(model,cohort);ps=t.decode(z,cohort,part);m=t.aggregate(ps,cohort,choice['score'],choice['whole']);print('TEST',part,m,flush=True)
  for e,p in zip(cohort,ps):res.append(dict(id=e['id'],partition=part,truth=[{k:v for k,v in g.items() if k!='mask'} for g in e['gt']],predictions=p,scores=t.score(p,e,choice['score'],choice['whole'])))
  if part=='fresh':
   for i,e in enumerate(cohort[:3]):
    x=e['im'].astype(np.float32).transpose(2,0,1)[None]/255;x.astype('<f4').tofile(R/f'parity-input-{i}.f32');z[i].astype('<f4').tofile(R/f'parity-output-{i}.f32');parity.append({'frame':e['frame'],'predictions':ps[i]})
 (R/'results.json').write_text(json.dumps(res,indent=2));(R/'parity.json').write_text(json.dumps(parity,indent=2))
 summary={'train':len(train),'development':len(dev),'model_sha256':t.sha(R/'private-best.pth'),'onnx_sha256':t.sha(R/'private-direct.onnx'),'threshold':choice,'eligible_development':eligible,'elapsed':time.time()-ts,'results':{}}
 for part in ['fresh','regression19','regression56','regression69']:
  r=collections.Counter()
  for e in res:
   if e['partition']==part:r.update(e['scores'])
  for k in ['targets','others','proposals','located','raw_correct','raw_mask_fit_05','correct','wrong','abstained','unknown_admitted','admitted','mask_fit_05']:r[k]+=0
  summary['results'][part]=dict(r)|{'scenes':sum(e['partition']==part for e in res),'conservative_precision':r['correct']/max(1,r['admitted']),'mask_iou_correct_mean':r['mask_iou_sum']/max(1,r['correct'])}
 (R/'summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
