"""Frozen own contour encoders, controlled scene classifier; source split fixed.
Use feature pooling, not new contour weights; no test labels until after selection.
"""
import argparse,hashlib,importlib.util,json,time
from pathlib import Path
import numpy as np,torch
from torch import nn
from torch.nn import functional as F
P=Path;sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
spec=importlib.util.spec_from_file_location('grocery',P(__file__).with_name('train-grocery-prior.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
@torch.inference_mode()
def embed(m,x):
 a=m.a(x);b=m.b(a);c=m.c(b);d=m.d(c);z,_,_=m(x);mask=z.softmax(1)[:,1:2];v=[]
 for feat in (b,c,d):
  q=F.interpolate(mask,size=feat.shape[-2:],mode='bilinear',align_corners=False);v.extend([feat.mean((2,3)),(feat*q).sum((2,3))/q.sum((2,3)).clamp_min(.01),feat.amax((2,3))]);
 return torch.cat(v,1)
def main():
 p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--phase1',required=True);p.add_argument('--phase2',required=True);p.add_argument('--out',required=True);a=p.parse_args();d=P(a.data);o=P(a.out);o.mkdir(parents=True,exist_ok=True);torch.manual_seed(51712);torch.set_num_threads(5);torch.set_num_interop_threads(1);m1,_=g.load(P(a.phase1),g.seg.EAIFrontier);m2,_=g.load(P(a.phase2),g.seg.EAIFrontier);X=np.load(d/'rgb.npy',mmap_mode='r');i=np.load(d/'index.npz');lab=i['category'];spl=i['split'];v=sorted(set(lab));y=np.array([v.index(x) for x in lab]);u=v.index('unknown');tr=np.where(spl=='train')[0];va=np.where(spl=='val')[0];te=np.where(spl=='test')[0];
 def features(ids):
  out=[]
  for n in range(0,len(ids),32):
   x=(torch.from_numpy(np.array(X[ids[n:n+32]],copy=True)).permute(0,3,1,2).float()/255-g.seg.MEAN)/g.seg.STD;out.append(torch.cat([embed(m1,x),embed(m2,x)],1))
  return torch.cat(out)
 ft=features(tr);fv=features(va);mu=ft.mean(0);sd=ft.std(0).clamp_min(.02);ft=(ft-mu)/sd;fv=(fv-mu)/sd;yt=torch.from_numpy(y[tr]).long();yv=torch.from_numpy(y[va]).long();w=torch.bincount(yt).float().reciprocal();w=w/w.mean();model=nn.Linear(ft.shape[1],len(v));opt=torch.optim.AdamW(model.parameters(),lr=.004,weight_decay=.03);rng=np.random.default_rng(51712);groups={j:np.where(y[tr]==j)[0] for j in range(len(v))};best=-1;hist=[]
 for epoch in range(24):
  model.train()
  for _ in range(24):
   ids=np.array([rng.choice(groups[j]) for j in rng.integers(len(v),size=64)]);x=ft[ids];x=x+torch.randn_like(x)*.04;loss=F.cross_entropy(model(x),yt[ids],label_smoothing=.05);opt.zero_grad(set_to_none=True);loss.backward();opt.step()
  model.eval()
  with torch.inference_mode():pr=model(fv).argmax(1);macro=float(np.mean([(pr[yv==j]==j).float().mean().item() for j in set(y[va])]));acc=float((pr==yv).float().mean());row={'epoch':epoch+1,'val_macro':macro,'val_accuracy':acc};hist.append(row);print(row,flush=True)
  if macro>best:best=macro;torch.save({'linear':model.state_dict(),'mean':mu,'std':sd},o/'best.pth');(o/'best-epoch.json').write_text(json.dumps({**row,'weight_sha256':sha(o/'best.pth')},indent=2))
 (o/'history.json').write_text(json.dumps(hist,indent=2));saved=torch.load(o/'best.pth',map_location='cpu',weights_only=True);model.load_state_dict(saved['linear']);model.eval()
 with torch.inference_mode():vp=model(fv).softmax(1).numpy()
 valpred=vp.argmax(1);t=y[va];opts=[]
 for threshold in np.linspace(0,1,101):
  ac=(valpred!=u)&(vp.max(1)>=threshold);good=ac&(valpred==t)&(t!=u);prec=float(good.sum()/max(1,ac.sum()));false=float((ac&(t==u)).sum()/max(1,(t==u).sum()));cov=float((ac&(t!=u)).sum()/max(1,(t!=u).sum()));
  if prec>=.8 and false<=.1 and ac.sum():opts.append((cov,float(threshold),prec,false,int(ac.sum())))
 chosen=max(opts,key=lambda x:(x[0],x[1])) if opts else (0.,1.01,0.,0.,0);thr=chosen[1]
 t0=time.perf_counter();fe=(features(te)-mu)/sd
 with torch.inference_mode():prob=model(fe).softmax(1).numpy()
 rows=[]
 for idx,pr in zip(te,prob):
  k=int(pr.argmax());rows.append({'source_id':str(i['source_id'][idx]),'class':v[y[idx]],'prediction':v[k],'confidence':float(pr[k]),'accepted':bool(k!=u and pr[k]>=thr),'correct':v[k]==v[y[idx]]})
 def sm(q):return {'n':len(q),'correct':sum(x['correct'] for x in q),'accepted':sum(x['accepted'] for x in q),'accepted_correct':sum(x['accepted'] and x['correct'] for x in q)}
 summary={'known':sm([x for x in rows if x['class']!='unknown']),'unknown':sm([x for x in rows if x['class']=='unknown']),'all':sm(rows),'by_class':{k:sm([x for x in rows if x['class']==k]) for k in v}};report={'method':'Fixed frozen own phase1 and phase2 feature maps; global average, mask-probability weighted average and channel maximum at three levels, standardized train-only, balanced linear classifier; 24 epochs, select val macro; threshold val-only same as prior. Whole image scene prior, not object ID.','index_sha256':sha(d/'index.npz'),'weights':[sha(P(a.phase1)/'best.pth'),sha(P(a.phase2)/'best.pth')],'classifier_sha256':sha(o/'best.pth'),'train':len(tr),'val':len(va),'test':len(te),'feature_dimensions':ft.shape[1],'threshold_selected_on_val':{'threshold':thr,'known_coverage':chosen[0],'precision':chosen[2],'unknown_acceptance':chosen[3],'accepted':chosen[4]},'test_cpu_seconds':time.perf_counter()-t0,'summary':summary,'cases':rows};(o/'test-results.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='cases'},indent=2))
if __name__=='__main__':main()
