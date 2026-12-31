import json,numpy as np,collections
import fit as f
from prior_features import extract_prior
R=f.R;P=f.P
base=f.rs;extra=json.load(open(R/'extra-crops.json'));X0=f.extract(base,'fit');X1=f.extract(extra,'extra');B0=extract_prior(base,'fit');B1=extract_prior(extra,'extra')
rs=base+extra;f.rs=rs
q={**f.q,**{r['name']:r for r in json.load(open(R/'extra-crop-qualification.json'))['rows']}}
eq={r['id']:r for r in json.load(open(R/'extra'/'qualification.json'))['rows']}
def label(r):
 a=q.get(r['name'],{})
 if a.get('identityOverride'):return a['identityOverride']
 if a.get('maskIdentityAmbiguous') or eq.get(r['id'],{}).get('state')=='ambiguous-identity' or r['label']=='unknown':return None
 return r['label'] if r['label'] in f.TARGETS else 'other'
y=[label(r) for r in rs];whole=[q.get(r['name'],{}).get('whole') for r in rs];whole=[a if a in ('whole','reject') else None for a in whole]
A=np.concatenate((X0,X1));B=np.concatenate((B0,B1));D={'joint-only':A,'prior-only':B,'combined':np.concatenate((A,B),1)}
models={k:{'identity':f.fit_model(x,y,f.CL),'fitness':f.fit_model(x,whole,['whole','reject'])} for k,x in D.items()}
for k,v in models.items(): print(k,'identity',v['identity']['balancedAccuracy'],'fitness',v['fitness']['balancedAccuracy'],flush=True)
# evaluate every actual validation proposal, including known reject forms without identity truth.
def infer(head,x):
 v=np.asarray(head['coef'])@((x-np.asarray(head['mean']))/head['scale'])+head['bias']
 if len(v)==1:p=np.array([1-1/(1+np.exp(-v[0])),1/(1+np.exp(-v[0]))])
 else:p=np.exp(v-v.max());p/=p.sum()
 ids=np.argsort(-p);return head['classes'][ids[0]],p[ids[0]],p[ids[0]]-p[ids[1]],dict(zip(head['classes'],p))
val=[i for i,r in enumerate(rs) if r['split']=='validation' and r['origin']=='proposal' and (y[i] is not None or whole[i] is not None)]
outputs={}
for mode in ('prior-only','combined'):
 for kind in ('identity','fitness'):outputs[(mode,kind)]={i:infer(models[mode][kind],D[mode][i]) for i in val}
grid=[]
for imode in ('prior-only','combined'):
 for fmode in ('prior-only','combined'):
  for cut in [.3,.4,.5,.6,.7,.8,.9]:
   for margin in [.02,.08,.15,.25]:
    for w in [.35,.45,.55,.65,.75,.85]:
     tp=bad=unknown=0
     for i in val:
      k,s,m,_=outputs[imode,'identity'][i];_,_,_,p=outputs[fmode,'fitness'][i]
      if k not in f.TARGETS or s<cut or m<margin or p['whole']<w:continue
      if whole[i]=='reject' or (y[i] is not None and y[i]!=k):bad+=1
      elif whole[i]=='whole' and y[i]==k:tp+=1
      else:unknown+=1
     grid.append(dict(descriptor=imode,fitnessDescriptor=fmode,cut=cut,margin=margin,wholecut=w,trueWhole=tp,wrongOrNonWhole=bad,unverified=unknown))
selected=max(grid,key=lambda x:(x['trueWhole']-3*x['wrongOrNonWhole']-x['unverified'],x['trueWhole'],-x['wrongOrNonWhole'],-x['unverified'],x['cut'],x['wholecut'],x['margin']))
receipt={'schema':'EAI isolated proposal verifier v3','sourceModelSha':f.sha(P/'joint-private.onnx'),'previousIdentitySha':f.sha(R/'prior'/'fast-identity.onnx'),'testFreezeSha':f.sha(R/'frozen-test.json'),'testInstanceQualificationSha':f.sha(R/'test-instance-qualification.json'),'descriptor':selected['descriptor'],'fitnessDescriptor':selected['fitnessDescriptor'],'identity':models[selected['descriptor']]['identity'],'fitness':models[selected['fitnessDescriptor']]['fitness'],'selected':selected,'validationGrid':grid,'modelMetrics':{k:{l:{m:v[l][m] for m in ['nTrain','nTrainScenes','nValidation','balancedAccuracy','validationCounts','validationConfusion']} for l in ['identity','fitness']} for k,v in models.items()},'trainingRows':len(rs),'validationAll':len(val),'notes':'Training and validation source groups reserved before fit. Source-qualified extra OI train captures plus previously qualified OI train only. Separate identity and overlay suitability. Validation selection penalizes wrong and unverified admits. Prospective test inference not run.'}
(R/'private-heads-v3.json').write_text(json.dumps(receipt,indent=2));print('chosen',selected,flush=True)
