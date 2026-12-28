"""Train crop identity on observed detector proposal crops and original crop examples.
Selection is grouped, and the admission gate is evaluated on actual-proposal OOF predictions.
"""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','NUMEXPR_NUM_THREADS'):os.environ[k]='2'
import pathlib,json,collections,numpy as np,hashlib,time
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
W=pathlib.Path('/tmp/eai-light-cache');R=W/'proposal-train';B=W/'single-train';D={'clip':512,'mobile':1280,'geom':39};m=json.load(open(B/'train-meta.json'));n=json.load(open(R/'actual-train-meta.json'));valid=np.array([r['valid'] for r in json.load(open(R/'actual-train-mask-receipts.json'))]);assert len(valid)==len(n);X0={k:np.fromfile(B/f'train-{k}.f32',dtype='<f4').reshape(len(m),d) for k,d in D.items()};X1={k:np.fromfile(R/f'actual-train-{k}.f32',dtype='<f4').reshape(len(n),d)[valid] for k,d in D.items()};M=m+[r for r,v in zip(n,valid) if v];X={k:np.concatenate([X0[k],X1[k]],axis=0) for k in D};Y=np.array([r['label'] for r in M]);G=np.array([r['group'] for r in M]);A=np.arange(len(M))>=len(m);C=sorted(set(Y));assert len(C)==10 and set(G[A])<=set(G[~A]);folds=None
for seed in range(2026,2176):
 f=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=seed).split(X['clip'],Y,G))
 if all(set(Y[a])==set(C)==set(Y[b]) and not set(G[a])&set(G[b]) for a,b in f):folds=f;break
assert folds

def weights(y,g,actual,boost):
 # Equal per class and group, then deliberately vary actual-proposal emphasis (training-only selection).
 n=collections.Counter(zip(y,g));ng=collections.Counter(k[0] for k in n);a=np.array([1/(n[i,j]*ng[i]) for i,j in zip(y,g)]);a*=np.where(actual,boost,1);return a/a.mean()
def feat(x,variant,scale):
 a=[x['clip']/(np.sqrt(2) if variant=='fusion-geometry' else 1)]
 if variant=='fusion-geometry':a.append(x['mobile']/np.sqrt(2))
 a.append(np.clip(scale.transform(x['geom']),-4,4)*(.22/np.sqrt(39)));return np.concatenate(a,axis=1)
def score(p,truth,cut,mg):
 o=np.argsort(p,axis=1)[:,::-1];best=np.array(C)[o[:,0]];a=p[np.arange(len(p)),o[:,0]];m=a-p[np.arange(len(p)),o[:,1]];accepted=(best!='negative')&(a>=cut)&(m>=mg);good=accepted&(best==truth);neg=truth=='negative';return {'precision':float(good.sum()/max(1,accepted.sum())),'recall':float(good.sum()/max(1,(~neg).sum())),'negative_fpr':float((accepted&neg).sum()/max(1,neg.sum())),'accepted':int(accepted.sum()),'true':int(good.sum()),'false':int((accepted&~good).sum()),'classes_with_correct':len(set(truth[good]))}
results=[]
for v in ('clip-geometry','fusion-geometry'):
 for boost in (1,3):
  for c in (3,30):
   st=time.perf_counter();oof=np.zeros((len(Y),len(C)))
   for train,val in folds:
    sc=StandardScaler().fit(X['geom'][train]);tr=feat({k:x[train] for k,x in X.items()},v,sc);va=feat({k:x[val] for k,x in X.items()},v,sc);model=LogisticRegression(C=c,max_iter=400,random_state=2026).fit(tr,Y[train],sample_weight=weights(Y[train],G[train],A[train],boost));assert list(model.classes_)==C;oof[val]=model.predict_proba(va)
   gates=[dict(score(oof[A],Y[A],cut,mg),cut=cut,margin=mg) for cut in (.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80) for mg in (.05,.10,.15,.20,.25)];qual=[r for r in gates if r['precision']>=.92 and r['negative_fpr']<=.025 and r['accepted']>=40 and r['classes_with_correct']>=6];best=max(qual,key=lambda x:(x['recall'],x['precision'],-x['negative_fpr'])) if qual else max(gates,key=lambda x:(x['precision'] if x['accepted']>=40 and x['classes_with_correct']>=6 else -1,x['recall']));row=dict(best,variant=v,boost=boost,C=c,qualified=bool(qual),oracle_oof=score(oof[~A],Y[~A],best['cut'],best['margin']),elapsed_s=time.perf_counter()-st);results.append(row);print(row,flush=True)
qual=[r for r in results if r['qualified']];best=max(qual or results,key=lambda x:(x['recall'] if x['qualified'] else x['precision'],x['precision'],-x['negative_fpr']));sc=StandardScaler().fit(X['geom']);model=LogisticRegression(C=best['C'],max_iter=400,random_state=2026).fit(feat(X,best['variant'],sc),Y,sample_weight=weights(Y,G,A,best['boost']));np.savez(B/'actual_aligned-head.npz',coef=model.coef_,intercept=model.intercept_,classes=model.classes_,mean=sc.mean_,scale=sc.scale_,variant=best['variant'],cut=best['cut'],margin=best['margin']);report={'scope':'grouped training-only; original crop and actual matched proposal crops; gate based ONLY on actual-proposal OOF rows, final independent image test separately','training_original':len(m),'matched_actual_before_foreground_gate':len(n),'matched_actual_valid':int(valid.sum()),'actual_labels':dict(collections.Counter(Y[A])),'actual_groups':len(set(G[A])),'group_count':len(set(G)),'fold_seed':seed,'candidate_results':results,'selected':best,'actual_meta_sha256':hashlib.sha256((R/'actual-train-meta.json').read_bytes()).hexdigest()};(B/'actual-aligned-results.json').write_text(json.dumps(report,indent=2));print('selected',best)
