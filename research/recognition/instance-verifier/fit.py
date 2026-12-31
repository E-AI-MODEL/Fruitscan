import os,sys,pathlib,json,hashlib,time,collections
from PIL import Image
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score,confusion_matrix
from make_crops import predict,R,P,sha
from features import features
TARGETS=['apple','banana','orange','carrot']
CL=['apple','banana','orange','carrot','other','background']
q={r['name']:r for r in json.load(open(R/'crop-qualification.json'))['rows']}
rs=json.load(open(R/'fit-crops.json'))
# Reference crops are positive identity only; no form labels without actual proposal qualification.
def label(r):
 a=q.get(r['name'],{});k=r['label']
 if a.get('identityOverride')=='background':return 'background'
 if a.get('maskIdentityAmbiguous') or k=='unknown':return None
 return k if k in TARGETS else 'other'
def extract(rows,mode):
 path=R/(mode+'-features.npz')
 if path.exists():
  a=np.load(path);assert list(a['names'])==[r['name'] for r in rows];return a['X']
 X=[]
 for n,r in enumerate(rows):
  im=Image.open(R/(mode+'-crops')/(r['name']+'.jpg')).convert('RGB');rgb=np.asarray(im.resize((64,64),Image.Resampling.BILINEAR));z=predict(im);X.append(features(z,rgb,r['aspect']))
  if n%50==0:print(mode,'features',n,flush=True)
 a=np.asarray(X);np.savez(path,X=a,names=[r['name'] for r in rows]);return a
def fit_model(X,labels,classes):
 idx=[i for i,r in enumerate(rs) if r['split']=='train' and labels[i] is not None];valid=[i for i,r in enumerate(rs) if r['split']=='validation' and labels[i] is not None and r['origin']=='proposal']
 # A burst of near-identical proposals from one photo cannot dominate.
 count=collections.Counter(rs[i]['id'] for i in idx);weights=np.array([1/count[rs[i]['id']] for i in idx]);weights*=len(weights)/weights.sum()
 y=np.array([labels[i] for i in idx]);sc=StandardScaler().fit(X[idx],sample_weight=weights);model=LogisticRegression(C=.25,max_iter=1000,class_weight='balanced',random_state=293).fit(sc.transform(X[idx]),y,sample_weight=weights)
 assert set(model.classes_)==set(classes)
 v=model.predict_proba(sc.transform(X[valid]));truth=np.array([labels[i] for i in valid]);order=np.argsort(-v,axis=1);name=model.classes_[order[:,0]]
 return {'classes':model.classes_.tolist(),'mean':sc.mean_.tolist(),'scale':sc.scale_.tolist(),'coef':model.coef_.tolist(),'bias':model.intercept_.tolist(),'nTrain':len(idx),'nTrainScenes':len(count),'nValidation':len(valid),'validationCounts':dict(collections.Counter(truth)),'validationConfusion':confusion_matrix(truth,name,labels=model.classes_).tolist(),'balancedAccuracy':balanced_accuracy_score(truth,name),'validationRows':[dict(name=rs[i]['name'],label=t,predicted=n,score=float(p[o[0]]),margin=float(p[o[0]]-p[o[1]])) for i,t,n,p,o in zip(valid,truth,name,v,order)]}
def gate_features(X):return X
def main():
 X=extract(rs,'fit')
 labels=[label(r) for r in rs];whole=[q.get(r['name'],{}).get('whole') for r in rs];whole=[a if a in ('whole','reject') else None for a in whole]
 ident=fit_model(X,labels,CL);fitness=fit_model(X,whole,['whole','reject'])
 # Fixed decision margins, chosen on validation ONLY: require correct admitted target >= baseline and minimize wrong admits.
 def evaluate(ident,fitness,cut,margin,wholecut):
  a={r['name']:r for r in fitness['validationRows']};out=[]
  for r in ident['validationRows']:
   t=r['label'];n=r['predicted'];q=a.get(r['name']);u=0 if not q else (q['score'] if q['predicted']=='whole' else 1-q['score'])
   admit=n in TARGETS and r['score']>=cut and r['margin']>=margin and u>=wholecut
   if admit:out.append((t,n,q['label'] if q else 'unknown'))
  return {'trueWhole':sum(t==n and w=='whole' for t,n,w in out),'wrongOrNonWhole':sum(t!=n or w!='whole' for t,n,w in out),'n':len(out)}
 settings=[]
 for cut in [.35,.45,.55,.65,.75]:
  for margin in [.02,.08,.15]:
   for w in [.45,.55,.65,.75]:
    res=evaluate(ident,fitness,cut,margin,w);settings.append(dict(cut=cut,margin=margin,wholecut=w,**res))
 selected=max(settings,key=lambda x:(x['trueWhole']-3*x['wrongOrNonWhole'],x['trueWhole'],-x['wrongOrNonWhole'],x['cut'],x['wholecut'],x['margin']))
 receipt={'schema':'EAI isolated proposal verifier v1','sourceModelSha':sha(P/'joint-private.onnx'),'testFreezeSha':sha(R/'frozen-test.json'),'identity':ident,'fitness':fitness,'selected':selected,'validationGrid':settings,'featureCount':X.shape[1],'notes':'Group-balanced logistic heads. No new prospective data used for fitting or gate selection. Identity and candidate coverage separate. Scores not calibrated probabilities.'}
 (R/'private-heads.json').write_text(json.dumps(receipt,indent=2));print('identity',ident['nTrain'],ident['nValidation'],ident['balancedAccuracy'],ident['validationCounts'],flush=True);print('fitness',fitness['nTrain'],fitness['nValidation'],fitness['balancedAccuracy'],fitness['validationCounts'],flush=True);print('selected',selected,flush=True)
if __name__=='__main__':main()
