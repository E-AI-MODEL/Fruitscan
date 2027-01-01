"""Research only: hypothetical contradictory labels on source object crops.
No detector proposal, no live optimization, no generalization claim.
"""
import json,numpy as np,sys,hashlib
from pathlib import Path
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from collections import Counter
d=Path(sys.argv[1]);r=json.loads((d/'crops.json').read_text());x=np.fromfile(d/'features.f32',dtype='<f4').reshape(len(r),-1);y=np.array([i['category'] for i in r]);s=np.array([i['split'] for i in r]);tr=s=='train';va=s=='validation';te=s=='test'
groups={a:set(i['group'] for i in r if i['split']==a) for a in ('train','validation','test')};assert not (groups['train']&groups['validation'] or groups['train']&groups['test'] or groups['validation']&groups['test'])
scale=StandardScaler().fit(x[tr]);model=LogisticRegression(C=.25,max_iter=400,class_weight='balanced',random_state=310127).fit(scale.transform(x[tr]),y[tr]);proba=model.predict_proba(scale.transform(x));classes=list(model.classes_)
def counts(mask,target,selected):
 p=proba[mask];truth=y[mask];idx=classes.index(target);others=p.copy();others[:,idx]=-1;pred=np.argmax(others,axis=1);strength=others.max(axis=1);only=(strength>=selected[0])&(p[:,idx]<=selected[1]);same=truth==target
 return {'correct_target':int(same.sum()),'other':int((~same).sum()),'false_veto':int((same&only).sum()),'other_veto':int((~same&only).sum()),'veto_by_actual':dict(Counter(truth[only&~same]))}
results={}
for target in ['Apple','Banana','Orange']:
 options=[]
 for t in [.6,.7,.8,.9,.95,.975]:
  for p in [.01,.025,.05,.1]:
   v=counts(va,target,(t,p))
   if v['correct_target']>=10 and v['false_veto']==0 and v['other_veto']>=10:options.append((v['other_veto'],t,-p,(t,p),v))
 if not options:results[target]={'enabled':False,'reason':'no selection meeting zero false-veto validation gate'};continue
 _,_,_,choice,v=max(options);results[target]={'enabled':True,'threshold':choice,'validation':v,'test':counts(te,target,choice)}
res={'source':'FruitSeg30 lab photos, previous research source; grouped dev partition, not independent','features':x.shape[1],'classes':classes,'rows':dict(Counter(s)),'groups':{k:len(v) for k,v in groups.items()},'accuracy':{k:float(np.mean(model.predict(scale.transform(x[s==k]))==y[s==k])) for k in ['validation','test']},'veto':results,'carrot':'unsupported by source: no veto'}
(d/'fit-receipt.json').write_text(json.dumps(res,indent=2));(d/'private-parameters.json').write_text(json.dumps({'classes':classes,'mean':scale.mean_.tolist(),'scale':scale.scale_.tolist(),'coef':model.coef_.tolist(),'intercept':model.intercept_.tolist(),'veto':results}));print(json.dumps(res,indent=2),flush=True)
