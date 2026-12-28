"""Grouped classifier with existing explicit hard negatives, not new test labels.
Negative subclasses are collapsed back into one decision; never expose them as new supported products.
"""
import os
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','NUMEXPR_NUM_THREADS'):os.environ[k]='2'
import pathlib,json,csv,collections,hashlib,time,numpy as np
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
R=pathlib.Path(os.environ['EAI_IDENTITY_DIR']);V=pathlib.Path('/tmp/eai-identity-vnext');S=pathlib.Path('/tmp/eai-ownseg/openimages');P=pathlib.Path('/tmp/3dscan-automatic');labels=dict(csv.reader(open(S/'class-descriptions-boxable.csv')));meta=json.load(open(R/'train-meta.json'));baseY=np.array([r['label'] for r in meta]);G=np.array([r['group'] for r in meta]);dim={'clip':512,'mobile':1280,'geom':39};X={k:np.fromfile(R/f'train-{k}.f32',dtype='<f4').reshape(len(meta),n) for k,n in dim.items()};oi={}
for f,split in [(S/'validated.json','train'),(V/'oi-receipts.json','extra-train')]:
 for r in json.load(open(f)):
  if r['split']==split and r['status']=='ok':
   for a in r['annotations']:oi[r['image_id']+'/'+a['MaskPath']]=labels[a['LabelName']].lower()
fr={r['sha256']:r['instance'].lower() for r in json.load(open(P/'fruits-manifest.json')) if 'file'in r}
Y=[]
for r in meta:
 if r['label']!='negative':Y.append(r['label']);continue
 if r['source']=='PEAR background':sub='background'
 elif r['source']=='Fruits360':sub=fr[r['key']].split()[0]
 else:sub=oi[r['key']]
 if sub not in ('background','tomato','cucumber','zucchini'):sub='other-produce'
 Y.append('negative:'+sub)
Y=np.array(Y);subclasses=sorted(set(Y));classes=sorted(set(baseY));assert len(classes)==10 and len(subclasses)==14
folds=None
for seed in range(2026,2176):
 f=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=seed).split(X['clip'],Y,G))
 if all(set(Y[a])==set(subclasses)==set(Y[b]) and not set(G[a])&set(G[b]) for a,b in f):folds=f;break
assert folds is not None

def weights(y,g,mode):
 n=collections.Counter(zip(y,g));ng=collections.Counter(k[0] for k in n);a=np.array([1/(n[i,j]*ng[i]) for i,j in zip(y,g)]);a*=np.array([.2 if mode=='balanced-top' and k.startswith('negative:') else 1 for k in y]);return a/a.mean()
def collapse(p):
 out=np.zeros((len(p),len(classes)))
 for j,k in enumerate(subclasses):out[:,classes.index('negative' if k.startswith('negative:') else k)]+=p[:,j]
 return out

def feats(x,variant,scale):
 arr=[x['clip']/(np.sqrt(2) if variant=='fusion-geometry' else 1)];
 if variant=='fusion-geometry':arr.append(x['mobile']/np.sqrt(2))
 arr.append(np.clip(scale.transform(x['geom']),-4,4)*(.22/np.sqrt(dim['geom'])));return np.concatenate(arr,axis=1)
def score(p,cut,margin):
 order=np.argsort(p,axis=1)[:,::-1];best=np.array(classes)[order[:,0]];a=p[np.arange(len(p)),order[:,0]];b=p[np.arange(len(p)),order[:,1]];accept=(best!='negative')&(a>=cut)&(a-b>=margin);correct=accept&(best==baseY);neg=baseY=='negative';return {'precision':float(correct.sum()/max(1,accept.sum())),'recall':float(correct.sum()/max(1,(~neg).sum())),'negative_fpr':float((neg&accept).sum()/max(1,neg.sum())),'accepted':int(accept.sum()),'true':int(correct.sum()),'false':int((accept&~correct).sum()),'classes_with_correct':len(set(baseY[correct]))}
results=[]
for variant in ('clip-geometry','fusion-geometry'):
 for mode in ('balanced-top','balanced-subtypes'):
  for C in (3,30):
   st=time.perf_counter();oof=np.zeros((len(Y),len(classes)))
   for train,val in folds:
    sc=StandardScaler().fit(X['geom'][train]);a=feats({k:v[train] for k,v in X.items()},variant,sc);b=feats({k:v[val] for k,v in X.items()},variant,sc);clf=LogisticRegression(C=C,max_iter=400,random_state=2026).fit(a,Y[train],sample_weight=weights(Y[train],G[train],mode));assert list(clf.classes_)==subclasses;oof[val]=collapse(clf.predict_proba(b))
   gates=[dict(score(oof,cut,margin),cut=cut,margin=margin) for cut in (.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80) for margin in (.05,.10,.15,.20,.25)];qual=[r for r in gates if r['precision']>=.92 and r['negative_fpr']<=.025 and r['accepted']>=40 and r['classes_with_correct']>=6];best=max(qual,key=lambda x:(x['recall'],x['precision'],-x['negative_fpr'])) if qual else max(gates,key=lambda x:(x['precision'] if x['accepted']>=40 and x['classes_with_correct']>=6 else -1,x['recall']));row=dict(best,variant=variant,mode=mode,C=C,qualified=bool(qual),elapsed_s=time.perf_counter()-st);results.append(row);print(row,flush=True)
qual=[r for r in results if r['qualified']];best=max(qual or results,key=lambda x:(x['recall'] if x['qualified'] else x['precision'],x['precision'],-x['negative_fpr']));sc=StandardScaler().fit(X['geom']);clf=LogisticRegression(C=best['C'],max_iter=400,random_state=2026).fit(feats(X,best['variant'],sc),Y,sample_weight=weights(Y,G,best['mode']));np.savez(R/'negative_subtypes-head.npz',coef=clf.coef_,intercept=clf.intercept_,classes=clf.classes_,mean=sc.mean_,scale=sc.scale_,variant=best['variant'],cut=best['cut'],margin=best['margin']);out={'scope':'trained and selected only on original 771 grouped training crops; all test data excluded; output negatives collapsed','source_subtypes':dict(collections.Counter(Y)),'subtype_group_counts':{k:len(set(G[Y==k])) for k in subclasses},'fold_seed':seed,'candidate_results':results,'selected':best,'training_meta_sha256':hashlib.sha256((R/'train-meta.json').read_bytes()).hexdigest()};(R/'negative-subtype-results.json').write_text(json.dumps(out,indent=2));print('selected',best)
