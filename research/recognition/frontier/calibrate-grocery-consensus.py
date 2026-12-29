"""Validation-only confidence/consensus gate for original scene-level prior.
No test labels used until decision is frozen to disk. Known prior test is diagnostic.
"""
import argparse, csv, hashlib, importlib.util, json
from pathlib import Path
import numpy as np
import torch

P=Path
sha=lambda p: hashlib.sha256(P(p).read_bytes()).hexdigest()
here=P(__file__).parent
def mod(name):
    s=importlib.util.spec_from_file_location(name,here/(name+'.py'))
    m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
g=mod('train-grocery-prior');f=mod('evaluate-grocery-frozen-features')
def stats(pred, accept, y, unknown):
    known=y!=unknown
    n=int(accept.sum()); good=int((accept&known&(pred==y)).sum())
    bad=int((accept&~known).sum())
    return dict(n=len(y),known=int(known.sum()),unknown=int((~known).sum()),accepted=n,
                accepted_correct=good,accepted_unknown=bad,
                precision=good/n if n else None,
                known_correct_coverage=good/max(1,int(known.sum())),
                unknown_acceptance=bad/max(1,int((~known).sum())))

def decisions(a,b,prior,mode,exponent,threshold,u):
    def adjust(p):
        q=p*np.power(prior,exponent);return q/q.sum(1,keepdims=True)
    a=adjust(a);b=adjust(b)
    if mode=='scene': z=a; agreement=np.ones(len(a),bool)
    elif mode=='frozen': z=b; agreement=np.ones(len(a),bool)
    elif mode=='mean': z=(a+b)/2;agreement=np.ones(len(a),bool)
    elif mode=='consensus':
        z=(a+b)/2;agreement=a.argmax(1)==b.argmax(1)
    else: raise ValueError(mode)
    pred=z.argmax(1)
    accept=agreement&(pred!=u)&(z.max(1)>=threshold)
    return pred,accept

def main():
    p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    root=P(args.root);out=P(args.out);out.mkdir(parents=True,exist_ok=True)
    cfg=json.loads((here/'grocery-consensus-contract.json').read_text())
    d=root/'grocery-source'/'qualified';sc=root/'grocery-source'/'scene-prior';fr=root/'grocery-source'/'frozen-prior'
    assert sha(d/'index.npz')==cfg['index_sha256']
    assert sha(sc/'best.pth')==cfg['scene_head_sha256'] and sha(fr/'best.pth')==cfg['frozen_head_sha256']
    torch.set_num_threads(5);torch.set_num_interop_threads(1)
    m1,_=g.load(root/'trained',g.seg.EAIFrontier);m2,_=g.load(root/'domain-mix',g.seg.EAIFrontier)
    X=np.load(d/'rgb.npy',mmap_mode='r');i=np.load(d/'index.npz');spl=i['split'];labs=i['category']
    vocab=json.loads((sc/'training-contract.json').read_text())['vocabulary'];u=vocab.index('unknown')
    tr=np.where(spl=='train')[0];va=np.where(spl=='val')[0];te=np.where(spl=='test')[0]
    assert len(tr)==2640 and len(va)==296 and len(te)==2485
    def target(ids): return np.array([vocab.index(t) for t in labs[ids]])
    prior=np.bincount(target(tr),minlength=len(vocab)).astype(float);prior/=prior.sum()
    s=g.idm.Identity(len(vocab));s.load_state_dict(torch.load(sc/'best.pth',map_location='cpu',weights_only=True));s.eval()
    saved=torch.load(fr/'best.pth',map_location='cpu',weights_only=True)
    l=torch.nn.Linear(saved['mean'].numel(),len(vocab));l.load_state_dict(saved['linear']);l.eval()
    @torch.inference_mode()
    def infer(ids):
        a=[];b=[];old=[]
        for n in range(0,len(ids),32):
            rgb=np.array(X[ids[n:n+32]],copy=True)
            x=(torch.from_numpy(rgb).permute(0,3,1,2).float()/255-g.seg.MEAN)/g.seg.STD
            z,_,c=m1(x);_,_,c2=m2(x)
            masks=z.argmax(1).numpy();rgbm=np.stack([g.prepare(im,q) for im,q in zip(rgb,masks)])
            a.append(s(torch.from_numpy(rgbm).permute(0,3,1,2).float()/255).softmax(1).numpy())
            features=torch.cat([f.embed(m1,x),f.embed(m2,x)],1)
            b.append(l((features-saved['mean'])/saved['std']).softmax(1).numpy())
        return np.concatenate(a),np.concatenate(b)
    a,b=infer(va);yv=target(va);candidates=[]
    for mode in cfg['candidate_modes']:
        for exponent in cfg['prior_exponents']:
            for threshold in cfg['thresholds']:
                pred,accept=decisions(a,b,prior,mode,exponent,threshold,u)
                q=stats(pred,accept,yv,u)
                candidates.append(dict(mode=mode,exponent=exponent,threshold=threshold,**q))
    eligible=[x for x in candidates if x['accepted']>=cfg['minimum_accepted'] and x['precision']>=cfg['min_precision'] and x['unknown_acceptance']<=cfg['max_unknown_acceptance']]
    chosen=max(eligible,key=lambda x:(x['accepted_correct'],x['precision'],-x['unknown_acceptance'],-x['accepted'])) if eligible else None
    frozen=dict(contract_sha256=sha(here/'grocery-consensus-contract.json'),prior=prior.tolist(),vocabulary=vocab,eligible_candidates=len(eligible),searched_candidates=len(candidates),chosen=chosen)
    (out/'frozen-decision.json').write_text(json.dumps(frozen,indent=2))
    (out/'grocery-consensus-val-grid.json').write_text(json.dumps(candidates,indent=2))
    print('Frozen selection:',json.dumps(frozen),flush=True)
    at,bt=infer(te)
    yt=target(te)
    def apply(a,b):
        if chosen is None:return np.full(len(a),u),np.zeros(len(a),bool)
        return decisions(a,b,prior,chosen['mode'],chosen['exponent'],chosen['threshold'],u)
    pv,av=apply(a,b);pt,act=apply(at,bt)
    def rows(split,ids,y,pred,acc,sa,fb):
        return [dict(split=split,case_id=hashlib.sha256(str(i['source_id'][ix]).encode()).hexdigest()[:16],target=int(t),prediction=int(pr),accepted=int(ac),scene=int(s.argmax()),frozen=int(q.argmax())) for ix,t,pr,ac,s,q in zip(ids,y,pred,acc,sa,fb)]
    rr=rows('validation',va,yv,pv,av,a,b)+rows('known_test_diagnostic',te,yt,pt,act,at,bt)
    rec=out/'grocery-consensus-cases.csv'
    with rec.open('w') as w:
        wr=csv.DictWriter(w,fieldnames=list(rr[0]));wr.writeheader();wr.writerows(rr)
    result={**frozen,'validation':stats(pv,av,yv,u),'known_test_diagnostic':stats(pt,act,yt,u),
            'receipt':rec.name,'receipt_sha256':sha(rec),'validation_grid_sha256':sha(out/'grocery-consensus-val-grid.json'),
            'raw_baselines':{'scene':stats(at.argmax(1),at.argmax(1)!=u,yt,u),'frozen':stats(bt.argmax(1),bt.argmax(1)!=u,yt,u)},
            'source':'original GroceryStore author-provided primary scene labels; unknown denotes other primary labels, not absence of all known items'}
    (out/'grocery-consensus-results.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))

if __name__=='__main__':main()
