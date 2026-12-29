"""New source training only. Fit grouped OOF gates on old TRAIN proposal rows, not any diagnostic.
Entire FruitSeg30 acquisition-family groups in same fold; frozen source validation excluded."""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','NUMEXPR_NUM_THREADS'):os.environ[k]='2'
import pathlib,json,collections,numpy as np,hashlib,time
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
W=pathlib.Path('/tmp/eai-light-cache');R=W/'proposal-train';B=W/'single-train';N=W/'fruitseg-vnext';OUT=pathlib.Path('/tmp/eai-fruitseg-vnext')
D={'clip':512,'mobile':1280,'geom':39};m=json.load(open(B/'train-meta.json'));n=json.load(open(R/'actual-train-meta.json'));new=json.load(open(N/'train-meta.json'));val=json.load(open(N/'validation-meta.json'));valid=np.array([r['valid'] for r in json.load(open(R/'actual-train-mask-receipts.json'))]);assert len(valid)==len(n)
assert set(x['group'] for x in new).isdisjoint(x['group'] for x in val)
assert set(x['image_sha256'] for x in new).isdisjoint(x['image_sha256'] for x in val)
def get(p,name,rows):
 return {k:np.fromfile(p/f'{name}-{k}.f32',dtype='<f4').reshape(len(rows),d) for k,d in D.items()}
X0=get(B,'train',m);X1=get(R,'actual-train',n);X2=get(N,'train',new)
M=m+[r for r,v in zip(n,valid) if v]+new;X={k:np.concatenate([X0[k],X1[k][valid],X2[k]],axis=0) for k in D};Y=np.array([r['label'] for r in M]);G=np.array([r['group'] for r in M]);A=(np.arange(len(M))>=len(m))&(np.arange(len(M))<len(m)+int(valid.sum()));F=np.arange(len(M))>=len(m)+int(valid.sum());C=sorted(set(Y));assert len(C)==10 and set(G[A])<=set(G[~A&~F]);assert set(G[F]).isdisjoint(G[~F]);folds=None
# Keep previous fold seed selection rule on class coverage only. New acquisition groups never split.
for seed in range(2026,2176):
 f=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=seed).split(X['clip'],Y,G))
 if all(set(Y[a])==set(C)==set(Y[b]) and not set(G[a])&set(G[b]) for a,b in f):folds=f;break
assert folds
def weights(y,g,actual,fruit,b1,b2):
 n=collections.Counter(zip(y,g));ng=collections.Counter(k[0] for k in n);a=np.array([1/(n[i,j]*ng[i]) for i,j in zip(y,g)]);a*=np.where(actual,b1,1)*np.where(fruit,b2,1);return a/a.mean()
def feat(x,v,sc):
 a=[x['clip']/(np.sqrt(2) if v=='fusion-geometry' else 1)]
 if v=='fusion-geometry':a.append(x['mobile']/np.sqrt(2))
 a.append(np.clip(sc.transform(x['geom']),-4,4)*(.22/np.sqrt(39)));return np.concatenate(a,axis=1)
def score(p,truth,cut,mg):
 o=np.argsort(p,axis=1)[:,::-1];best=np.array(C)[o[:,0]];a=p[np.arange(len(p)),o[:,0]];margin=a-p[np.arange(len(p)),o[:,1]];accepted=(best!='negative')&(a>=cut)&(margin>=mg);good=accepted&(best==truth);neg=truth=='negative'
 return {'precision':float(good.sum()/max(1,accepted.sum())),'recall':float(good.sum()/max(1,(~neg).sum())),'negative_fpr':float((accepted&neg).sum()/max(1,neg.sum())),'accepted':int(accepted.sum()),'true':int(good.sum()),'false':int((accepted&~good).sum()),'classes_with_correct':len(set(truth[good]))}
results=[]
for v in ('clip-geometry','fusion-geometry'):
 for boost in (1,3):
  for fruit_boost in (1,3):
   for c in (3,30):
    st=time.perf_counter();oof=np.zeros((len(Y),len(C)))
    for tr,va in folds:
     sc=StandardScaler().fit(X['geom'][tr]);model=LogisticRegression(C=c,max_iter=400,random_state=2026).fit(feat({k:x[tr] for k,x in X.items()},v,sc),Y[tr],sample_weight=weights(Y[tr],G[tr],A[tr],F[tr],boost,fruit_boost));assert list(model.classes_)==C;oof[va]=model.predict_proba(feat({k:x[va] for k,x in X.items()},v,sc))
    gates=[dict(score(oof[A],Y[A],cut,mg),cut=cut,margin=mg) for cut in (.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80) for mg in (.05,.10,.15,.20,.25)]
    qual=[r for r in gates if r['precision']>=.92 and r['negative_fpr']<=.025 and r['accepted']>=40 and r['classes_with_correct']>=6]
    best=max(qual,key=lambda x:(x['recall'],x['precision'],-x['negative_fpr'])) if qual else max(gates,key=lambda x:(x['precision'] if x['accepted']>=40 and x['classes_with_correct']>=6 else -1,x['recall']))
    row=dict(best,variant=v,boost=boost,fruit_boost=fruit_boost,C=c,qualified=bool(qual),oracle_oof=score(oof[~A&~F],Y[~A&~F],best['cut'],best['margin']),new_source_grouped_oof=score(oof[F],Y[F],best['cut'],best['margin']),elapsed_s=time.perf_counter()-st)
    results.append(row);print(row,flush=True)
qual=[r for r in results if r['qualified']];best=max(qual or results,key=lambda x:(x['recall'] if x['qualified'] else x['precision'],x['precision'],-x['negative_fpr'],-(x['variant']=='fusion-geometry')))
sc=StandardScaler().fit(X['geom']);model=LogisticRegression(C=best['C'],max_iter=400,random_state=2026).fit(feat(X,best['variant'],sc),Y,sample_weight=weights(Y,G,A,F,best['boost'],best['fruit_boost']));np.savez(N/'actual_aligned-head.npz',coef=model.coef_,intercept=model.intercept_,classes=model.classes_,mean=sc.mean_,scale=sc.scale_,variant=best['variant'],cut=best['cut'],margin=best['margin'])
report={'scope':'grouped training only; new source entire acquisition family group, admission gate only matched old TRAIN proposal OOF. Validation and old diagnostics not seen by model selection.','training_original':len(m),'training_matched_actual':int(A.sum()),'new_source_training':int(F.sum()),'new_source_labels':dict(collections.Counter(Y[F])),'new_source_groups':len(set(G[F])),'group_count':len(set(G)),'fold_seed':seed,'frozen_plan_sha256':hashlib.sha256((OUT/'frozen-source-plan.json').read_bytes()).hexdigest(),'folds':[{'train_size':len(a),'validation_size':len(b),'new_source_validation_groups':sorted(set(G[b][F[b]]))} for a,b in folds],'candidate_results':results,'selected':best}
(OUT/'training-results.json').write_text(json.dumps(report,indent=2));print('selected',best,flush=True)
