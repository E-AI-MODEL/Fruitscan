"""Final validation-only selection: choose identity first, then whole-instance suitability.
The prior classifier is a serious baseline, not forced out by our fitted head."""
import json,numpy as np,collections
import fit as f
from prior_features import extract_prior,names
R=f.R;P=f.P
base=f.rs;extra=json.load(open(R/'extra-crops.json'));A=np.concatenate((f.extract(base,'fit'),f.extract(extra,'extra')));B=np.concatenate((extract_prior(base,'fit'),extract_prior(extra,'extra')))
rs=base+extra;f.rs=rs
q={**f.q,**{r['name']:r for r in json.load(open(R/'extra-crop-qualification.json'))['rows']}}
eq={r['id']:r for r in json.load(open(R/'extra'/'qualification.json'))['rows']}
def label(r):
 a=q.get(r['name'],{})
 if a.get('identityOverride'):return a['identityOverride']
 if a.get('maskIdentityAmbiguous') or eq.get(r['id'],{}).get('state')=='ambiguous-identity' or r['label']=='unknown':return None
 return r['label'] if r['label'] in f.TARGETS else 'other'
y=[label(r) for r in rs];whole=[q.get(r['name'],{}).get('whole') for r in rs];whole=[a if a in ('whole','reject') else None for a in whole]
D={'joint-only':A,'prior-only':B,'combined':np.concatenate((A,B),1)}
models={k:{'identity':f.fit_model(x,y,f.CL),'fitness':f.fit_model(x,whole,['whole','reject'])} for k,x in D.items()}
def prob(z):
 p=np.exp(z-z.max());return p/p.sum()
def out(p,classes):
 order=np.argsort(-p);return classes[order[0]],p[order[0]],p[order[0]]-p[order[1]],dict(zip(classes,p))
def infer(head,x):
 v=np.asarray(head['coef'])@((x-np.asarray(head['mean']))/head['scale'])+head['bias']
 p=np.array([1-1/(1+np.exp(-v[0])),1/(1+np.exp(-v[0]))]) if len(v)==1 else prob(v)
 return out(p,head['classes'])
ids=[i for i,r in enumerate(rs) if r['split']=='validation' and r['origin']=='proposal' and (y[i] is not None or whole[i] is not None)]
outputs={(m,l):{i:infer(models[m][l],D[m][i]) for i in ids} for m in D for l in ['identity','fitness']};outputs[('direct-prior','identity')]={i:out(prob(B[i]),names) for i in ids}
def name_admit(m,cut,margin,i):
 k,s,d,_=outputs[m,'identity'][i];return k if k in f.TARGETS and s>=cut and d>=margin else None
def namescore(m,cut,margin):
 true=wrong=unknown=0
 for i in ids:
  k=name_admit(m,cut,margin,i)
  if not k:continue
  if y[i] is None:unknown+=1
  elif y[i]==k:true+=1
  else:wrong+=1
 return dict(descriptor=m,cut=cut,margin=margin,correct=true,wrong=wrong,unknown=unknown)
baseline=namescore('direct-prior',.90,.05);grid=[baseline]
for m in ['prior-only','combined','direct-prior']:
 for c in [.45,.60,.75,.9]:
  for mm in [.05,.15]:grid.append(namescore(m,c,mm))
# retain high-confidence baseline unless validation indicates more correct names without more explicit errors;
# unreviewed labels are recorded as unknown but not reclassified as false.
viable=[g for g in grid if g['wrong']<=baseline['wrong'] and g['correct']>=baseline['correct']]
selected=max(viable,key=lambda x:(x['correct'],-x['wrong'],-x['unknown'],x['descriptor']=='direct-prior',x['cut'],x['margin']))
def fit_score(m,w):
 tp=bad=unknown=0
 for i in ids:
  k=name_admit(selected['descriptor'],selected['cut'],selected['margin'],i)
  if not k or outputs[m,'fitness'][i][3]['whole']<w:continue
  if whole[i]=='reject' or (y[i] is not None and y[i]!=k):bad+=1
  elif whole[i]=='whole' and y[i]==k:tp+=1
  else:unknown+=1
 return dict(fitnessDescriptor=m,wholecut=w,correctWhole=tp,wrongOrNonWhole=bad,unverified=unknown)
fg=[fit_score(m,w) for m in D for w in [.4,.55,.7,.85]]
# Compare risk-ranked alternatives, allow no acceptable candidate rather than force selection.
best=max(fg,key=lambda x:(x['correctWhole']-3*x['wrongOrNonWhole']-x['unverified'],x['correctWhole'],-x['wrongOrNonWhole'],-x['unverified'],x['wholecut']))
if best['correctWhole']-3*best['wrongOrNonWhole']-best['unverified']<0:
 best=dict(fitnessDescriptor='joint-only',wholecut=1.01,correctWhole=0,wrongOrNonWhole=0,unverified=0)
receipt={'schema':'EAI isolated proposal verifier v4','sourceModelSha':f.sha(P/'joint-private.onnx'),'previousIdentitySha':f.sha(R/'prior'/'fast-identity.onnx'),'testFreezeSha':f.sha(R/'frozen-test.json'),'testInstanceQualificationSha':f.sha(R/'test-instance-qualification.json'),'descriptor':selected['descriptor'],'fitnessDescriptor':best['fitnessDescriptor'],'identity':models[selected['descriptor']]['identity'] if selected['descriptor']!='direct-prior' else None,'fitness':models[best['fitnessDescriptor']]['fitness'],'selected':{**selected,**best},'nameBaseline':baseline,'nameGrid':grid,'fitnessGrid':fg,'trainScenes':len(set(rs[i]['id'] for i in range(len(rs)) if rs[i]['split']=='train')),'validationScenes':len(set(rs[i]['id'] for i in ids)),'validationProposals':len(ids),'notes':'Selection on pre-reserved validation only. Identity may inform label even when whole geometry unsuitable; whole overlay gate separate. Candidate never replaces live baseline.'}
(R/'private-heads-v4.json').write_text(json.dumps(receipt,indent=2));print('baseline',baseline,'selected',selected,'fitness',best,flush=True)
