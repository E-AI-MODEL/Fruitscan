import json,collections, numpy as np
from fit import R,P,sha,rs,q,label,fit_model,extract,TARGETS,CL
from prior_features import extract_prior,names
# Test has not run. Compare prior identity outputs and crop verifier variants on the same validation groups.
a=extract(rs,'fit');b=extract_prior(rs,'fit');y=[label(r) for r in rs];whole=[q.get(r['name'],{}).get('whole') for r in rs];whole=[u if u in ('whole','reject') else None for u in whole]
def eval_gate(ident,fitness,cut,margin,wholecut):
 fq={r['name']:r for r in fitness['validationRows']};out=[]
 for r in ident['validationRows']:
  t=r['label'];n=r['predicted'];q=fq.get(r['name']);u=0 if not q else (q['score'] if q['predicted']=='whole' else 1-q['score'])
  admit=n in TARGETS and r['score']>=cut and r['margin']>=margin and u>=wholecut
  if admit:out.append((t,n,q['label'] if q else 'unknown'))
 return {'trueWhole':sum(t==n and w=='whole' for t,n,w in out),'wrongOrNonWhole':sum(t!=n or w!='whole' for t,n,w in out),'n':len(out)}
# Prior-only logits and joint crop evidence; fit only train, choose on validation.
variants={}
for variant,X in [('prior-only',b),('combined',np.concatenate((a,b),1))]:
 ident=fit_model(X,y,CL);fitness=fit_model(X,whole,['whole','reject']);grid=[]
 for cut in [.25,.35,.45,.55,.65,.75]:
  for margin in [.02,.08,.15]:
   for w in [.35,.45,.55,.65,.75]:
    res=eval_gate(ident,fitness,cut,margin,w);grid.append(dict(cut=cut,margin=margin,wholecut=w,**res))
 selected=max(grid,key=lambda x:(x['trueWhole']-3*x['wrongOrNonWhole'],x['trueWhole'],-x['wrongOrNonWhole'],x['cut'],x['wholecut'],x['margin']))
 variants[variant]={'identity':ident,'fitness':fitness,'selected':selected,'validationGrid':grid,'featureCount':X.shape[1]}
 print(variant,'identity',ident['balancedAccuracy'],'fitness',fitness['balancedAccuracy'],'gate',selected,flush=True)
chosen=max(variants,key=lambda v:(variants[v]['selected']['trueWhole']-3*variants[v]['selected']['wrongOrNonWhole'],variants[v]['selected']['trueWhole'],variants[v]['identity']['balancedAccuracy']))
out={'schema':'EAI isolated proposal verifier v2','sourceModelSha':sha(P/'joint-private.onnx'),'previousIdentitySha':sha(R/'prior'/'fast-identity.onnx'),'testFreezeSha':sha(R/'frozen-test.json'),'testInstanceQualificationSha':sha(R/'test-instance-qualification.json'),'chosen':chosen,'variants':variants,'notes':'Fit with prior EAI identity logits in isolation plus optional joint crop descriptors. Group-weighted; validation-only choice. No test proposals extracted yet.'}
(R/'private-heads-v2.json').write_text(json.dumps(out,indent=2));print('chosen',chosen,flush=True)
