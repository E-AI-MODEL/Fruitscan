"""One fixed direct instance training round. Heldouts are not decoded until the model is locked."""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[k]='4'
import pathlib,sys,json,collections,time,hashlib,random,subprocess
import numpy as np
import torch
from torch.utils.data import DataLoader,Dataset,WeightedRandomSampler
from scipy.optimize import linear_sum_assignment
from net import Direct,loss,G,CL
from data import build,targets,ROOT as DATA_ROOT
CODE=pathlib.Path(__file__).parent;R=pathlib.Path(os.environ['EAI_DIRECT_OUTPUT_ROOT']);R.mkdir(parents=True,exist_ok=True);SEED=20261230;EPOCHS=12;BATCH=12
load=lambda p:json.loads(p.read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class Train(Dataset):
 def __init__(self,entries):self.entries=entries
 def __len__(self):return len(self.entries)
 def __getitem__(self,i):
  e=self.entries[i];flip=random.random()<.5;im=e['im'][:,::-1].copy() if flip else e['im'].copy()
  x=im.astype(np.float32)/255
  if random.random()<.8:x=np.clip((x-.5)*random.uniform(.75,1.25)+.5+np.random.uniform(-.06,.06,(1,1,3)),0,1)
  t=targets(e,flip);return torch.from_numpy(x.transpose(2,0,1).astype(np.float32)),{k:torch.from_numpy(v) for k,v in t.items()}
def bbox_iou(a,b):
 v=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
 return v/max(1e-8,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-v)
def score(ps,e,cut,whole):
 gt=e['gt'];r=collections.Counter();r['targets']=sum(g['kind'] in CL for g in gt);r['others']=sum(g['kind'] not in CL for g in gt);r['proposals']=len(ps)
 A=np.array([[bbox_iou(g['bbox'],p['bbox']) for p in ps] for g in gt]).reshape(len(gt),len(ps))
 rr,cc=linear_sum_assignment(-(A>=.5).astype(float)-A*.001) if A.size else ([],[]);match={int(j):int(i) for i,j in zip(rr,cc) if A[i,j]>=.5}
 r['located']=sum(gt[i]['kind'] in CL for i in match.values())
 for j,p in enumerate(ps):
  accept=p['score']>=cut and p['whole']>=whole;name=p['kind'] if accept else None
  if accept:r['admitted']+=1
  if j not in match:
   if accept:r['unknown_admitted']+=1
   continue
  g=gt[match[j]];k=g['kind'];px=np.zeros(G*G,bool);px[np.asarray(p['pixels'],dtype=int)]=True;px=px.reshape(G,G);mask=g['mask'];mi=float((px&mask).sum()/max(1,(px|mask).sum()))
  if k in CL and p['kind']==k:r['raw_correct']+=1;r['raw_mask_iou_sum']+=mi;r['raw_mask_fit_05']+=int(mi>=.5)
  if name is None:r['abstained']+=1
  elif name==k:r['correct']+=1;r['mask_iou_sum']+=mi;r['mask_fit_05']+=int(mi>=.5)
  else:r['wrong']+=1
 return dict(r)
def aggregate(ps,entries,cut,whole):
 out=collections.Counter()
 for p,e in zip(ps,entries):out.update(score(p,e,cut,whole))
 for k in ['targets','others','proposals','located','raw_correct','raw_mask_fit_05','correct','wrong','abstained','unknown_admitted','admitted','mask_fit_05']:out[k]+=0
 out['conservative_precision']=out['correct']/max(1,out['admitted']);out['recall']=out['correct']/max(1,out['targets']);out['mask_iou_correct_mean']=out['mask_iou_sum']/max(1,out['correct']);return dict(out)
@torch.inference_mode()
def infer(model,entries):
 model.eval();out=[]
 for start in range(0,len(entries),BATCH):
  x=np.stack([e['im'] for e in entries[start:start+BATCH]]).astype(np.float32).transpose(0,3,1,2)/255.;z=model(torch.from_numpy(x)).numpy().astype('<f4');out.append(z)
 return np.concatenate(out)
def decode(z,entries,name):
 z.astype('<f4').tofile(R/'decode-batch.f32');(R/'decode-frames.json').write_text(json.dumps([e['frame'] for e in entries]));return json.loads(subprocess.check_output(['node',str(CODE/'decode-batch.mjs'),str(R/'decode-batch.f32'),str(R/'decode-frames.json'),'0','0']))
def pick(ps,entries):
 rows=[]
 for cut in [.15,.25,.35,.45,.55,.65,.75]:
  for whole in [.45,.55,.65]:
   m=aggregate(ps,entries,cut,whole);rows.append({'score':cut,'whole':whole,**m})
 good=[r for r in rows if r['admitted']>=8 and r['conservative_precision']>=.80]
 if good:return max(good,key=lambda r:(r['correct'],r['mask_fit_05'],r['conservative_precision'],-r['admitted'])),rows,True
 # Unqualified diagnostic threshold fixed before fit, not a deployment decision.
 return next(r for r in rows if r['score']==.35 and r['whole']==.55),rows,False
def main():
 torch.manual_seed(SEED);random.seed(SEED);np.random.seed(SEED);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 allrows=build();train=[e for e in allrows if e['partition']=='train'];dev=[e for e in allrows if e['partition']=='development'];assert len(train)>=150 and len(dev)>=12
 model=Direct();opt=torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=.0002);sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=EPOCHS,eta_min=.0002)
 counts=collections.Counter(e['complete'] for e in train);w=[.50/counts[e['complete']] for e in train];sampler=WeightedRandomSampler(w,len(train),replacement=True,generator=torch.Generator().manual_seed(SEED));loader=DataLoader(Train(train),batch_size=BATCH,sampler=sampler,num_workers=0)
 contract={'seed':SEED,'epochs':EPOCHS,'batch':BATCH,'parameters':sum(p.numel() for p in model.parameters()),'architecture':'random-start own multiscale depthwise encoder+FPN, class-specific heatmap direct centre, explicit centre box, whole-context, semantic and instance offset losses; no pretrained weights or previous weak decoder','input':'192 square letterbox, 48x48 output, exact map back to source','fit':len(train),'development':len(dev),'source_contract_sha':sha(DATA_ROOT/'source-contract.json'),'selection':'development raw matched correct, then raw mask fit>=.5, then fewer admitted unmatched at fixed diagnostic threshold; eligibility precision >= .80 on >=8 admissions, frozen fallback .35/.55 only diagnostic. No prior or fresh test selection.','fresh_partition_frozen':True,'cap':8,'geometry_cut':.10,'confidence_grid':[.15,.25,.35,.45,.55,.65,.75],'whole_grid':[.45,.55,.65]}
 (R/'train-contract.json').write_text(json.dumps(contract,indent=2));print(contract,flush=True)
 hist=[];best=(-1,-1,-1);t=time.time()
 for epoch in range(EPOCHS):
  st=time.time();model.train();ls=[];parts=[]
  for x,y in loader:
   z=model(x);l,p=loss(z,y);opt.zero_grad(set_to_none=True);l.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(l.detach()));parts.append(p)
  sched.step();z=infer(model,dev);ps=decode(z,dev,'dev');m=aggregate(ps,dev,.35,.55);k=(m['raw_correct'],m['raw_mask_fit_05'],-m['unknown_admitted']);row={'epoch':epoch+1,'loss':float(np.mean(ls)),'component_losses':np.mean(parts,axis=0).tolist(),'development':m,'seconds':round(time.time()-st,2)};hist.append(row);print(row,flush=True)
  if k>best:best=k;torch.save(model.state_dict(),R/'private-best.pth');(R/'best-epoch.json').write_text(json.dumps({'epoch':epoch+1,'development':m,'sha256':sha(R/'private-best.pth')},indent=2))
  (R/'history.json').write_text(json.dumps(hist,indent=2))
 model.load_state_dict(torch.load(R/'private-best.pth',weights_only=True,map_location='cpu'));ps=decode(infer(model,dev),dev,'dev');choice,grid,eligible=pick(ps,dev);(R/'threshold-lock.json').write_text(json.dumps({'eligible':eligible,'selected':choice,'grid':grid,'model_sha256':sha(R/'private-best.pth')},indent=2));print('locked threshold',choice,'eligible',eligible,flush=True)
 # Export exactly the selected model before testing.
 model.eval();dummy=torch.zeros((1,3,192,192));torch.onnx.export(model,dummy,R/'private-direct.onnx',input_names=['rgb'],output_names=['result'],opset_version=17,dynamo=False)
 res=[];parity=[]
 for part in ['fresh','regression19','regression56','regression69']:
  cohort=[e for e in allrows if e['partition']==part];z=infer(model,cohort);ps=decode(z,cohort,part);m=aggregate(ps,cohort,choice['score'],choice['whole']);print('TEST',part,m,flush=True)
  for e,p in zip(cohort,ps):res.append(dict(id=e['id'],partition=part,truth=[{k:v for k,v in g.items() if k!='mask'} for g in e['gt']],predictions=p,scores=score(p,e,choice['score'],choice['whole'])))
  if part=='fresh':
   for i,e in enumerate(cohort[:3]):
    x=e['im'].astype(np.float32).transpose(2,0,1)[None]/255;x.astype('<f4').tofile(R/f'parity-input-{i}.f32');z[i].astype('<f4').tofile(R/f'parity-output-{i}.f32');parity.append({'frame':e['frame'],'predictions':ps[i]})
 (R/'results.json').write_text(json.dumps(res,indent=2));(R/'parity.json').write_text(json.dumps(parity,indent=2))
 summary={'train':len(train),'development':len(dev),'model_sha256':sha(R/'private-best.pth'),'onnx_sha256':sha(R/'private-direct.onnx'),'threshold':choice,'eligible_development':eligible,'elapsed':time.time()-t,'results':{}}
 for part in ['fresh','regression19','regression56','regression69']:
  r=collections.Counter()
  for e in res:
   if e['partition']==part:r.update(e['scores'])
  for k in ['targets','others','proposals','located','raw_correct','raw_mask_fit_05','correct','wrong','abstained','unknown_admitted','admitted','mask_fit_05']:r[k]+=0
  summary['results'][part]=dict(r)|{'scenes':sum(e['partition']==part for e in res),'conservative_precision':r['correct']/max(1,r['admitted']),'mask_iou_correct_mean':r['mask_iou_sum']/max(1,r['correct'])}
 (R/'summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
