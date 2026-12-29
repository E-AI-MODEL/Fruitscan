"""Independent whole-scene class prior on authors' real smartphone images.
No claim of instance labels, tracking, or mask accuracy. Frozen old own contour model.
Store-separated author test remains untouched during fit/threshold selection.
"""
import argparse,hashlib,importlib.util,json,random,time
from pathlib import Path
import cv2,numpy as np,torch
from torch import nn
P=Path;sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
def mod(name):
 s=importlib.util.spec_from_file_location(name,P(__file__).with_name(name+'.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
seg=mod('train-frontier');idm=mod('train-foreground-identity');N=96
cv2.setNumThreads(1)
def load(d,cls):
 ct=json.loads((d/'training-contract.json').read_text());v=ct.get('class_vocabulary',ct.get('vocabulary'));assert sha(d/'best.pth')==json.loads((d/'best-epoch.json').read_text())['weight_sha256'];m=cls(len(v));m.load_state_dict(torch.load(d/'best.pth',map_location='cpu',weights_only=True));return m.eval(),v
def prepare(rgb,mask):
 return np.concatenate([cv2.resize(rgb,(N,N),interpolation=cv2.INTER_AREA),(cv2.resize(mask.astype(np.uint8),(N,N),interpolation=cv2.INTER_NEAREST)*255)[:,:,None]],axis=2)
def main():
 p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--phase1',required=True);p.add_argument('--phase2',required=True);p.add_argument('--identity',required=True);p.add_argument('--out',required=True);p.add_argument('--epochs',type=int,default=10);a=p.parse_args();d=P(a.data);o=P(a.out);o.mkdir(parents=True,exist_ok=True);torch.manual_seed(45027);random.seed(45027);rng=np.random.default_rng(45027);torch.set_num_threads(5);torch.set_num_interop_threads(1)
 X=np.load(d/'rgb.npy',mmap_mode='r');i=np.load(d/'index.npz');labels=i['category'];spl=i['split'];v=sorted(set(labels));y=np.array([v.index(x) for x in labels]);tr=np.where(spl=='train')[0];va=np.where(spl=='val')[0];te=np.where(spl=='test')[0];assert not set(tr)&set(te) and not set(va)&set(te);assert len(set(i['source_id']))==len(y);u=v.index('unknown');m1,oldv=load(P(a.phase1),seg.EAIFrontier);m2,v2=load(P(a.phase2),seg.EAIFrontier);mid,vi=load(P(a.identity),idm.Identity);assert oldv==v2==vi
 # Compute features on train/validation only before selection, test after weights frozen.
 def features(ids):
  F=[];base=[]
  with torch.inference_mode():
   for k in range(0,len(ids),32):
    rgb=np.array(X[ids[k:k+32]],copy=True);xx=(torch.from_numpy(rgb).permute(0,3,1,2).float()/255-seg.MEAN)/seg.STD;z,_,c=m1(xx);_,_,c2=m2(xx);masks=z.argmax(1).numpy();f=np.stack([prepare(p,q) for p,q in zip(rgb,masks)]);F.extend(f);fg=torch.from_numpy(np.stack([idm.foreground(p,q) for p,q in zip(rgb,masks)])).permute(0,3,1,2).float()/255;p1=c.softmax(1).numpy();p2=c2.softmax(1).numpy();p3=mid(fg).softmax(1).numpy();base.extend(zip(p1,p2,p3))
  return np.stack(F),base
 trainF,_=features(tr);valF,_=features(va);groups={j:np.where(y[tr]==j)[0] for j in range(len(v))};assert all(len(a)>0 for a in groups.values());model=idm.Identity(len(v));opt=torch.optim.AdamW(model.parameters(),lr=.0015,weight_decay=.0003);schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs);best=-1;hist=[]
 cfg={'seed':45027,'epochs':a.epochs,'steps':100,'batch_size':32,'vocabulary':v,'parameters':sum(p.numel() for p in model.parameters()),'index_sha256':sha(d/'index.npz'),'source_manifest_sha256':sha(d/'source-manifest.json'),'source_qualification_sha256':sha(d/'qualification.json'),'phase1_weight':sha(P(a.phase1)/'best.pth'),'train':len(tr),'val':len(va),'test':len(te),'method':'Random-start independent whole-scene prior, 96x96 RGB + frozen phase1 predicted mask. Class-balanced sampling, flip and colour augmentation. Source unknown label aggregates out-of-vocabulary primary grocery items; not an empty scene. Selection by validation macro class accuracy; validation threshold rule max coverage subject known accepted precision≥.8 and unknown acceptance≤.1; no test cases in selection. No instance localisation.'};(o/'training-contract.json').write_text(json.dumps(cfg,indent=2));print(cfg,flush=True)
 def inp(f):return torch.from_numpy(f.copy()).permute(0,3,1,2).float()/255
 @torch.inference_mode()
 def predict(F):
  model.eval();return np.concatenate([model(inp(F[k:k+64])).softmax(1).numpy() for k in range(0,len(F),64)])
 def macro(pred,t):return float(np.mean([(pred[t==j]==j).mean() for j in set(t)]))
 for ep in range(a.epochs):
  start=time.perf_counter();model.train();ls=[]
  for _ in range(100):
   ids=np.array([rng.choice(groups[j]) for j in rng.integers(len(v),size=32)]);x=inp(trainF[ids]);target=torch.from_numpy(y[tr][ids]).long();
   if random.random()<.5:x=torch.flip(x,[-1])
   gain=torch.empty(len(ids),3,1,1).uniform_(.75,1.25);x[:,:3]=(x[:,:3]*gain).clamp(0,1);loss=nn.functional.cross_entropy(model(x),target,label_smoothing=.05);opt.zero_grad(set_to_none=True);loss.backward();nn.utils.clip_grad_norm_(model.parameters(),5);opt.step();ls.append(float(loss.detach()))
  schedule.step();pred=predict(valF).argmax(1);m=macro(pred,y[va]);row={'epoch':ep+1,'val_accuracy':float((pred==y[va]).mean()),'val_macro_accuracy':m,'loss':float(np.mean(ls)),'seconds':round(time.perf_counter()-start,2)};hist.append(row);print(row,flush=True);(o/'history.json').write_text(json.dumps(hist,indent=2));
  if m>best:best=m;torch.save(model.state_dict(),o/'best.pth');(o/'best-epoch.json').write_text(json.dumps({**row,'weight_sha256':sha(o/'best.pth')},indent=2))
 model.load_state_dict(torch.load(o/'best.pth',map_location='cpu',weights_only=True));vp=predict(valF);valpred=vp.argmax(1);t=y[va];thresholds=[]
 for threshold in np.linspace(.0,1,101):
  accept=(valpred!=u)&(vp.max(1)>=threshold);good=accept&(valpred==t)&(t!=u);prec=float(good.sum()/max(1,accept.sum()));false=float((accept&(t==u)).sum()/max(1,(t==u).sum()));coverage=float((accept&(t!=u)).sum()/max(1,(t!=u).sum()));thresholds.append((coverage,float(threshold),prec,false,int(accept.sum())))
 ok=[x for x in thresholds if x[2]>=.80 and x[3]<=.10 and x[4]>0];chosen=max(ok,key=lambda x:(x[0],x[1])) if ok else (0.,1.01,0.,0.,0);thr=chosen[1];t0=time.perf_counter();testF,bases=features(te);elapsed=time.perf_counter()-t0;probs=predict(testF);rows=[]
 for j,(idx,p,base) in enumerate(zip(te,probs,bases)):
  target=v[y[idx]];k=int(p.argmax());row={'source_id':str(i['source_id'][idx]),'class':target,'prediction':v[k],'confidence':float(p[k]),'accepted':bool(k!=u and p[k]>=thr),'correct':v[k]==target}
  for name,z in zip(('phase1','phase2','foreground'),base):pr=oldv[int(z.argmax())];row[name]=pr if pr in v else 'unknown';row[name+'_raw']=pr
  rows.append(row)
 def report(q):
  ans={'n':len(q)}
  for m in ['phase1','phase2','foreground','prediction']:
   ans[m+'_correct']=sum(x[m]==x['class'] for x in q)
  ans['accepted']=sum(x['accepted'] for x in q);ans['accepted_correct']=sum(x['accepted'] and x['correct'] for x in q);return ans
 summary={k:report([x for x in rows if (x['class']!='unknown')==flag]) for k,flag in [('known',True),('unknown',False)]};summary['all']=report(rows);summary['by_class']={k:report([x for x in rows if x['class']==k]) for k in v};result={'weight_sha256':sha(o/'best.pth'),'threshold_selected_on_val':{'threshold':thr,'known_coverage':chosen[0],'precision':chosen[2],'unknown_acceptance':chosen[3],'accepted':chosen[4]},'test_feature_extraction_cpu_seconds':elapsed,'summary':summary,'cases':rows};(o/'test-results.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='cases'},indent=2),flush=True)
if __name__=='__main__':main()
