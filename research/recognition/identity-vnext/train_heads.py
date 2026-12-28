"""Grouped out-of-fold model selection using only original/additional training groups."""
import os
for k in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS','NUMEXPR_NUM_THREADS'):os.environ[k]='2'
import pathlib,json,hashlib,collections,time
import numpy as np
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'))
DIM={'clip':512,'mobile':1280,'geom':39}
def load(name,meta):return {k:np.fromfile(R/f'{name}-{k}.f32',dtype='<f4').reshape(len(meta),n) for k,n in DIM.items()}
M=json.load(open(R/'train-meta.json'));Y=np.array([r['label'] for r in M]);G=np.array([r['group'] for r in M]);X=load('train',M);classes=sorted(set(Y));assert len(classes)==10
def weights(y,g):
 n=collections.Counter(zip(y,g));ng=collections.Counter(k[0] for k in n);a=np.array([1/(n[(i,j)]*ng[i]) for i,j in zip(y,g)]);return a/a.mean()
# Find a deterministic grouped fold allocation with every class in every fold.
folds=None
for seed in range(2026,2076):
 f=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=seed).split(X['clip'],Y,G))
 if all(set(Y[a])==set(classes)==set(Y[b]) and not set(G[a])&set(G[b]) for a,b in f):folds=f;break
assert folds is not None
variants={'clip':('clip',),'clip-geometry':('clip','geom'),'mobile-geometry':('mobile','geom'),'fusion-geometry':('clip','mobile','geom')}
def features(x,variant,scale):
 ss=[]
 for k in variants[variant]:
  if k=='geom':ss.append(np.clip(scale.transform(x[k]),-4,4)*(.22/np.sqrt(DIM[k])))
  else:ss.append(x[k]/(np.sqrt(2) if variant.startswith('fusion') else 1))
 return np.concatenate(ss,axis=1)
def summary(pred,prob,margin,truth,cut,mg):
 accepted=(pred!='negative')&(prob>=cut)&(margin>=mg);good=accepted&(pred==truth);neg=truth=='negative'
 return {'precision':float(good.sum()/max(1,accepted.sum())),'recall':float(good.sum()/max(1,(~neg).sum())),'negative_fpr':float((accepted&neg).sum()/max(1,neg.sum())),'accepted':int(accepted.sum()),'true':int(good.sum()),'false':int((accepted&~good).sum()),'classes_with_correct':len(set(truth[good]))}
def scoring(probs):
 rank=np.argsort(probs,axis=1)[:,::-1];pr=np.array(classes)[rank[:,0]];p=probs[np.arange(len(probs)),rank[:,0]];mg=p-probs[np.arange(len(probs)),rank[:,1]];return pr,p,mg
results=[];fit_outputs={};configs=[]
for variant in variants:
 for C in (3,30):
  t=time.perf_counter();oof=np.zeros((len(Y),len(classes)))
  for train,val in folds:
   sc=StandardScaler().fit(X['geom'][train]);A=features({k:v[train] for k,v in X.items()},variant,sc);B=features({k:v[val] for k,v in X.items()},variant,sc);
   clf=LogisticRegression(C=C,max_iter=400,random_state=2026).fit(A,Y[train],sample_weight=weights(Y[train],G[train]));assert list(clf.classes_)==classes;oof[val]=clf.predict_proba(B)
  pred,p,margin=scoring(oof);gates=[]
  for cut in (.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80):
   for mg in (.05,.10,.15,.20,.25):
    s=summary(pred,p,margin,Y,cut,mg);gates.append(dict(s,cut=cut,margin=mg))
  qualified=[x for x in gates if x['precision']>=.92 and x['negative_fpr']<=.025 and x['accepted']>=40 and x['classes_with_correct']>=6]
  chosen=max(qualified,key=lambda x:(x['recall'],x['precision'],-x['negative_fpr'])) if qualified else max(gates,key=lambda x:(x['precision'] if x['accepted']>=40 and x['classes_with_correct']>=6 else -1,x['recall']))
  rec=dict(chosen,variant=variant,C=C,qualified=bool(qualified),raw_accuracy=float(np.mean(pred==Y)),elapsed_s=time.perf_counter()-t)
  results.append(rec);fit_outputs[(variant,C)]=oof;print(rec,flush=True)
qual=[x for x in results if x['qualified']];best=max(qual or results,key=lambda x:(x['recall'] if x['qualified'] else x['precision'],x['precision'], -x['negative_fpr']))
light=max([x for x in results if x['variant']=='mobile-geometry'],key=lambda x:(x['qualified'],x['recall'] if x['qualified'] else x['precision'],x['precision']))
clip_only=max([x for x in results if x['variant'].startswith('clip')],key=lambda x:(x['qualified'],x['recall'] if x['qualified'] else x['precision'],x['precision']));selected=[('strongest',best),('clip_geometry',clip_only),('lightweight',light)]
for role,r in selected:
 sc=StandardScaler().fit(X['geom']);A=features(X,r['variant'],sc);h=LogisticRegression(C=r['C'],max_iter=400,random_state=2026).fit(A,Y,sample_weight=weights(Y,G));np.savez(R/f'{role}-head.npz',coef=h.coef_,intercept=h.intercept_,classes=h.classes_,mean=sc.mean_,scale=sc.scale_,variant=r['variant'],cut=r['cut'],margin=r['margin'])
 pred,p,mg=scoring(fit_outputs[(r['variant'],r['C'])]);acc=(pred!='negative')&(p>=r['cut'])&(mg>=r['margin']);rows=[]
 for label in classes:
  ids=Y==label;rows.append({'label':label,'n':int(ids.sum()),'groups':len(set(G[ids])),'correct_accepted':int((acc&ids&(pred==Y)).sum()),'wrong_accepted':int((acc&ids&(pred!=Y)).sum()),'unknown':int((~acc&ids).sum())})
 r['per_class']=rows
res={'scope':'grouped out-of-fold training-only; fresh-test and old diagnostic rows excluded','train_examples':len(Y),'groups':len(set(G)),'fold_seed':seed,'folds':[{'train_groups':sorted(set(G[a])),'validation_groups':sorted(set(G[b])),'train_examples':len(a),'validation_examples':len(b)} for a,b in folds],'candidate_results':results,'selected':dict(selected),'training_receipt_sha256':hashlib.sha256((R/'train-meta.json').read_bytes()).hexdigest()}
(R/'train-head-results.json').write_text(json.dumps(res,indent=2));print('selected',[(q,r['variant'],r['C'],r['precision'],r['recall'],r['qualified']) for q,r in selected],flush=True)
